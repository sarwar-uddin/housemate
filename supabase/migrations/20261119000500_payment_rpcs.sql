-- Payments (deposits into the fund, payments between residents, payouts from
-- the fund), their confirmation, reversals, and the Manager's monthly deposit
-- targets. The rules about who may record or decide what live in the
-- payments trigger (private.payment_rules); these functions add the readable
-- log lines and keep multi-row changes in one transaction.

create function private.payment_text(
  kind public.payment_kind, from_member uuid, to_member uuid, amount bigint, method public.payment_method
) returns text
language sql stable security definer set search_path = '' as $$
  select private.taka(amount) || ' '
    || case kind
         when 'contribution' then 'from ' || private.member_name(from_member) || ' into the fund'
         when 'fund_payout' then 'from the fund to ' || private.member_name(to_member)
         else 'from ' || private.member_name(from_member) || ' to ' || private.member_name(to_member)
       end
    || ' (' || case method when 'bkash' then 'bKash' when 'nagad' then 'Nagad' when 'bank' then 'bank'
                           when 'cash' then 'cash' else 'other' end || ')'
$$;

create function public.record_payment(
  p_household_id uuid, p_kind public.payment_kind, p_amount bigint, p_paid_on date,
  p_method public.payment_method, p_from uuid default null, p_to uuid default null,
  p_reference text default null, p_description text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid;
begin
  perform set_config('housemate.summary', format('%s recorded %s, waiting to be confirmed',
    coalesce(private.member_name(private.my_member_id(p_household_id)), 'Someone'),
    private.payment_text(p_kind, p_from, p_to, p_amount, p_method)), true);
  insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on, method,
    reference, description)
  values (p_household_id, p_kind, p_from, p_to, p_amount, p_paid_on, p_method,
    nullif(btrim(p_reference), ''), nullif(btrim(p_description), ''))
  returning id into pid;
  perform set_config('housemate.summary', '', true);
  return pid;
end $$;

create function public.decide_payment(p_payment_id uuid, p_confirm boolean, p_reason text default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  p public.payments;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found then
    raise exception 'Payment not found' using errcode = 'no_data_found';
  end if;
  if not p_confirm and length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please say why you are rejecting it' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s %s %s%s',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    case when p_confirm then 'confirmed' else 'rejected' end,
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p.amount, p.method),
    case when p_confirm then '' else ': ' || btrim(p_reason) end), true);
  update public.payments
    set status = case when p_confirm then 'confirmed'::public.payment_status else 'rejected' end,
        rejection_reason = case when p_confirm then null else btrim(p_reason) end
    where id = p_payment_id;
  perform set_config('housemate.summary', '', true);
end $$;

-- A confirmed payment can't be edited; a mistake is undone by the same amount
-- going back the other way (it then needs confirming like any payment).
create function public.reverse_payment(p_payment_id uuid, p_reason text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  p public.payments;
  rid uuid;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found then
    raise exception 'Payment not found' using errcode = 'no_data_found';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please say why it is being reversed' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s reversed %s: %s',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p.amount, p.method), btrim(p_reason)), true);
  insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on, method,
    description, reversal_of_id)
  values (p.household_id,
    case p.kind when 'contribution' then 'fund_payout'::public.payment_kind
                when 'fund_payout' then 'contribution' else 'settlement' end,
    p.to_member_id, p.from_member_id, p.amount, private.today_dhaka(), p.method,
    'Reversal: ' || btrim(p_reason), p.id)
  returning id into rid;
  perform set_config('housemate.summary', '', true);
  return rid;
end $$;

-- The Manager's deposit targets for a month: [{member_id, amount}]
create function public.set_deposit_targets(p_household_id uuid, p_month date, p_targets jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  per public.accounting_periods;
  due date;
begin
  if not (private.is_manager(p_household_id) or private.is_admin(p_household_id)) then
    raise exception 'Only the Manager or an admin sets deposits' using errcode = 'insufficient_privilege';
  end if;
  per := private.ensure_period(p_household_id, p_month);
  select p_month + (h.deposit_due_day - 1) into due from public.households h where h.id = p_household_id;
  perform set_config('housemate.summary', format('%s set the deposits for %s',
    coalesce(private.member_name(private.my_member_id(p_household_id)), 'Someone'),
    to_char(p_month, 'FMMonth YYYY')), true);
  insert into public.deposit_targets (period_id, household_id, member_id, amount, due_date)
  select per.id, p_household_id, t.member_id, t.amount, due
  from jsonb_to_recordset(p_targets) as t(member_id uuid, amount bigint)
  on conflict (period_id, member_id) do update set amount = excluded.amount, due_date = excluded.due_date;
  perform set_config('housemate.summary', '', true);
end $$;

revoke all on function private.payment_text(public.payment_kind, uuid, uuid, bigint, public.payment_method) from public, anon;
grant execute on function private.payment_text(public.payment_kind, uuid, uuid, bigint, public.payment_method) to authenticated;
revoke all on function public.record_payment(uuid, public.payment_kind, bigint, date, public.payment_method, uuid, uuid, text, text) from public, anon;
revoke all on function public.decide_payment(uuid, boolean, text) from public, anon;
revoke all on function public.reverse_payment(uuid, text) from public, anon;
revoke all on function public.set_deposit_targets(uuid, date, jsonb) from public, anon;
grant execute on function public.record_payment(uuid, public.payment_kind, bigint, date, public.payment_method, uuid, uuid, text, text) to authenticated;
grant execute on function public.decide_payment(uuid, boolean, text) to authenticated;
grant execute on function public.reverse_payment(uuid, text) to authenticated;
grant execute on function public.set_deposit_targets(uuid, date, jsonb) to authenticated;
