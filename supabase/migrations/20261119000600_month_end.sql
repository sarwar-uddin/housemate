-- Month end: review, finalize (one transaction writing the statement snapshot),
-- reopen, and the "mark remaining days as no meals" helper.
-- security definer because clients have no write access to periods or
-- snapshots at all; each function checks the caller is an admin itself.

-- Snapshots are audited too, so a reopened month's old numbers stay on record.
create trigger audit after insert or delete on public.period_statements
  for each row execute function private.audit();
create trigger audit after insert or delete on public.period_statement_lines
  for each row execute function private.audit();

create function private.require_admin(hid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin(hid) then
    raise exception 'Only an admin can do this' using errcode = 'insufficient_privilege';
  end if;
end $$;

create function public.set_period_review(p_household_id uuid, p_month date, p_review boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  per public.accounting_periods;
begin
  perform private.require_admin(p_household_id);
  per := private.ensure_period(p_household_id, p_month);
  if per.status = 'finalized' then
    raise exception '% is already finalized', to_char(p_month, 'FMMonth YYYY') using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s %s %s',
    private.member_name(private.my_member_id(p_household_id)),
    case when p_review then 'started the month-end review of' else 'reopened for changes:' end,
    to_char(p_month, 'FMMonth YYYY')), true);
  update public.accounting_periods
    set status = case when p_review then 'review'::public.period_status else 'open' end
    where id = per.id;
  perform set_config('housemate.summary', '', true);
end $$;

-- p_statement: {engine_version, inputs_digest, total_expenses, meal_pool, meal_units,
--   electricity_total, fund_cash_opening, fund_cash_closing, unpaid_bills,
--   lines: [{member_id, opening, fixed_share, electricity_share, meal_units, meal_share,
--            other_share, paid_expenses, contributions, settlements_sent,
--            settlements_received, payouts_received, closing}],
--   origins: [{member_id, origin_month, amount}],
--   suggestions: [{seq, from_member_id, to_member_id, amount}]}
create function public.finalize_period(
  p_household_id uuid, p_month date, p_revision bigint, p_statement jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  per public.accounting_periods;
begin
  perform private.require_admin(p_household_id);
  if p_month >= date_trunc('month', private.today_dhaka())::date then
    raise exception '% isn''t over yet', to_char(p_month, 'FMMonth YYYY') using errcode = 'check_violation';
  end if;

  select * into per from public.accounting_periods
    where household_id = p_household_id and month = p_month for update;
  if not found or per.status <> 'review' then
    raise exception 'Start the review before finalizing' using errcode = 'check_violation';
  end if;
  if per.revision <> p_revision then
    raise exception 'Something changed in % since you checked it. Please review it again.',
      to_char(p_month, 'FMMonth YYYY') using errcode = 'serialization_failure';
  end if;
  if exists (select 1 from public.accounting_periods p
             where p.household_id = p_household_id and p.month < p_month and p.status <> 'finalized') then
    raise exception 'Finalize the earlier months first' using errcode = 'check_violation';
  end if;

  insert into public.period_statements (period_id, household_id, engine_version, computed_revision,
    inputs_digest, total_expenses, meal_pool, meal_units, electricity_total, fund_cash_opening,
    fund_cash_closing, unpaid_bills)
  values (per.id, p_household_id, p_statement ->> 'engine_version', p_revision,
    p_statement ->> 'inputs_digest', (p_statement ->> 'total_expenses')::bigint,
    (p_statement ->> 'meal_pool')::bigint, (p_statement ->> 'meal_units')::int,
    (p_statement ->> 'electricity_total')::bigint, (p_statement ->> 'fund_cash_opening')::bigint,
    (p_statement ->> 'fund_cash_closing')::bigint, (p_statement ->> 'unpaid_bills')::bigint);

  insert into public.period_statement_lines (period_id, household_id, member_id, opening, fixed_share,
    electricity_share, meal_units, meal_share, other_share, paid_expenses, contributions,
    settlements_sent, settlements_received, payouts_received, closing)
  select per.id, p_household_id, l.member_id, l.opening, l.fixed_share, l.electricity_share,
    l.meal_units, l.meal_share, l.other_share, l.paid_expenses, l.contributions,
    l.settlements_sent, l.settlements_received, l.payouts_received, l.closing
  from jsonb_to_recordset(p_statement -> 'lines') as l(member_id uuid, opening bigint,
    fixed_share bigint, electricity_share bigint, meal_units int, meal_share bigint,
    other_share bigint, paid_expenses bigint, contributions bigint, settlements_sent bigint,
    settlements_received bigint, payouts_received bigint, closing bigint);

  insert into public.balance_origins (period_id, household_id, member_id, origin_month, amount)
  select per.id, p_household_id, o.member_id, o.origin_month, o.amount
  from jsonb_to_recordset(p_statement -> 'origins') as o(member_id uuid, origin_month date, amount bigint);

  insert into public.settlement_suggestions (period_id, household_id, seq, from_member_id, to_member_id, amount)
  select per.id, p_household_id, s.seq, s.from_member_id, s.to_member_id, s.amount
  from jsonb_to_recordset(p_statement -> 'suggestions')
    as s(seq smallint, from_member_id uuid, to_member_id uuid, amount bigint);

  -- the snapshot must reconcile on its own: balances = fund cash − unpaid bills
  if (select coalesce(sum(closing), 0) from public.period_statement_lines where period_id = per.id)
     <> (p_statement ->> 'fund_cash_closing')::bigint - (p_statement ->> 'unpaid_bills')::bigint then
    raise exception 'The statement doesn''t reconcile; nothing was finalized' using errcode = 'check_violation';
  end if;

  perform set_config('housemate.summary', format('%s finalized %s',
    private.member_name(private.my_member_id(p_household_id)), to_char(p_month, 'FMMonth YYYY')), true);
  update public.accounting_periods
    set status = 'finalized', finalized_at = now(), finalized_by = auth.uid()
    where id = per.id;
  perform set_config('housemate.summary', '', true);
end $$;

create function public.reopen_period(p_household_id uuid, p_month date, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  per public.accounting_periods;
begin
  perform private.require_admin(p_household_id);
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please say why the month is being reopened' using errcode = 'check_violation';
  end if;
  select * into per from public.accounting_periods
    where household_id = p_household_id and month = p_month for update;
  if not found or per.status <> 'finalized' then
    raise exception 'That month isn''t finalized' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.accounting_periods p
             where p.household_id = p_household_id and p.month > p_month and p.status = 'finalized') then
    raise exception 'A later month is finalized. Only the most recent finalized month can be reopened.'
      using errcode = 'check_violation';
  end if;

  perform set_config('housemate.summary', format('%s reopened %s: %s',
    private.member_name(private.my_member_id(p_household_id)), to_char(p_month, 'FMMonth YYYY'),
    btrim(p_reason)), true);
  delete from public.settlement_suggestions where period_id = per.id;
  delete from public.balance_origins where period_id = per.id;
  delete from public.period_statement_lines where period_id = per.id;
  delete from public.period_statements where period_id = per.id;
  update public.accounting_periods
    set status = 'review', finalized_at = null, finalized_by = null, reopen_count = reopen_count + 1
    where id = per.id;
  perform set_config('housemate.summary', '', true);
end $$;

-- Q-8: "mark the remaining days as no meals" for one resident, in one step.
create function public.fill_missing_meals(
  p_household_id uuid, p_member_id uuid, p_from date, p_to date
) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  n int;
begin
  perform private.require_admin(p_household_id);
  select count(*) into n
  from generate_series(p_from, p_to, interval '1 day') d
  where not exists (select 1 from public.meal_entries m where m.member_id = p_member_id and m.meal_date = d::date);
  if n = 0 then
    return 0;
  end if;
  perform set_config('housemate.summary', format('%s marked %s unrecorded day%s as no meals for %s (%s to %s)',
    private.member_name(private.my_member_id(p_household_id)), n, case when n = 1 then '' else 's' end,
    private.member_name(p_member_id), to_char(p_from, 'FMDD Mon'), to_char(p_to, 'FMDD Mon')), true);
  insert into public.meal_entries (household_id, member_id, meal_date, personal, guests)
  select p_household_id, p_member_id, d::date, 0, 0
  from generate_series(p_from, p_to, interval '1 day') d
  where not exists (select 1 from public.meal_entries m where m.member_id = p_member_id and m.meal_date = d::date);
  perform set_config('housemate.summary', '', true);
  return n;
end $$;

revoke all on function private.require_admin(uuid) from public, anon;
grant execute on function private.require_admin(uuid) to authenticated;
revoke all on function public.set_period_review(uuid, date, boolean) from public, anon;
revoke all on function public.finalize_period(uuid, date, bigint, jsonb) from public, anon;
revoke all on function public.reopen_period(uuid, date, text) from public, anon;
revoke all on function public.fill_missing_meals(uuid, uuid, date, date) from public, anon;
grant execute on function public.set_period_review(uuid, date, boolean) to authenticated;
grant execute on function public.finalize_period(uuid, date, bigint, jsonb) to authenticated;
grant execute on function public.reopen_period(uuid, date, text) to authenticated;
grant execute on function public.fill_missing_meals(uuid, uuid, date, date) to authenticated;
