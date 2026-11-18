-- Adding, editing and voiding expenses. Each writes the expense, its shares and
-- one readable activity-log line in a single transaction. security invoker:
-- RLS, column grants, period locks and the deferred "shares add up" check all
-- apply. Shares are computed by the app's accounting code (src/domain), not here.

-- ৳1,50,000.50 style, matching formatTaka() in src/domain/money.ts
create function private.taka(p bigint) returns text
language plpgsql immutable set search_path = '' as $$
declare
  digits text := (abs(p) / 100)::text;
  fraction int := (abs(p) % 100)::int;
  grouped text;
begin
  if length(digits) <= 3 then
    grouped := digits;
  else
    grouped := regexp_replace(left(digits, length(digits) - 3), '(\d)(?=(\d{2})+$)', '\1,', 'g')
      || ',' || right(digits, 3);
  end if;
  return case when p < 0 then '−' else '' end || '৳' || grouped
    || case when fraction > 0 then '.' || lpad(fraction::text, 2, '0') else '' end;
end $$;

create function private.write_shares(p_household_id uuid, p_expense_id uuid, p_shares jsonb)
returns void
language sql security invoker set search_path = '' as $$
  insert into public.expense_allocations (expense_id, household_id, member_id, amount, weight)
  select p_expense_id, p_household_id, s.member_id, s.amount, s.weight
  from jsonb_to_recordset(coalesce(p_shares, '[]'::jsonb))
    as s(member_id uuid, amount bigint, weight bigint)
$$;

create function public.create_expense(
  p_household_id uuid, p_category_id uuid, p_description text, p_amount bigint,
  p_expense_date date, p_payer_type public.payer_type,
  p_method public.allocation_method, p_shares jsonb,
  p_paid_by uuid default null, p_reference text default null, p_notes text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  eid uuid;
begin
  perform set_config('housemate.summary', format('%s added %s for %s',
    coalesce(private.member_name(private.my_member_id(p_household_id)), 'Someone'),
    private.taka(p_amount), btrim(p_description)), true);

  insert into public.expenses (household_id, category_id, description, amount, expense_date,
    payer_type, paid_by_member_id, paid_on, allocation_method, reference, notes)
  values (p_household_id, p_category_id, btrim(p_description), p_amount, p_expense_date,
    p_payer_type, case when p_payer_type = 'member' then p_paid_by end,
    case when p_payer_type <> 'unpaid' then p_expense_date end,
    p_method, nullif(btrim(p_reference), ''), nullif(btrim(p_notes), ''))
  returning id into eid;

  -- the shares themselves aren't separate log lines
  perform set_config('housemate.summary', '', true);
  perform private.write_shares(p_household_id, eid, p_shares);
  return eid;
end $$;

create function public.update_expense(
  p_expense_id uuid, p_category_id uuid, p_description text, p_amount bigint,
  p_expense_date date, p_payer_type public.payer_type,
  p_method public.allocation_method, p_shares jsonb,
  p_paid_by uuid default null, p_reference text default null, p_notes text default null
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  before public.expenses;
begin
  select * into before from public.expenses where id = p_expense_id;
  if not found then
    raise exception 'Expense not found' using errcode = 'no_data_found';
  end if;

  delete from public.expense_allocations where expense_id = p_expense_id;

  perform set_config('housemate.summary', format('%s edited “%s”%s',
    coalesce(private.member_name(private.my_member_id(before.household_id)), 'Someone'),
    before.description,
    case when before.amount <> p_amount
         then ': ' || private.taka(before.amount) || ' → ' || private.taka(p_amount) else '' end),
    true);

  update public.expenses set
    category_id = p_category_id,
    description = btrim(p_description),
    amount = p_amount,
    expense_date = p_expense_date,
    payer_type = p_payer_type,
    paid_by_member_id = case when p_payer_type = 'member' then p_paid_by end,
    paid_on = case when p_payer_type <> 'unpaid' then p_expense_date end,
    allocation_method = p_method,
    reference = nullif(btrim(p_reference), ''),
    notes = nullif(btrim(p_notes), '')
  where id = p_expense_id;
  if not found then
    raise exception 'Only the person who added this expense, or an admin, can change it'
      using errcode = 'insufficient_privilege';
  end if;

  perform set_config('housemate.summary', '', true);
  perform private.write_shares(before.household_id, p_expense_id, p_shares);
end $$;

create function public.void_expense(p_expense_id uuid, p_reason text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  e public.expenses;
begin
  select * into e from public.expenses where id = p_expense_id;
  if not found then
    raise exception 'Expense not found' using errcode = 'no_data_found';
  end if;
  if e.voided_at is not null then
    raise exception 'This expense is already voided' using errcode = 'check_violation';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please say why it is being voided' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s voided “%s” (%s): %s',
    coalesce(private.member_name(private.my_member_id(e.household_id)), 'Someone'),
    e.description, private.taka(e.amount), btrim(p_reason)), true);
  update public.expenses set voided_at = now(), void_reason = btrim(p_reason)
    where id = p_expense_id and voided_at is null;
  if not found then
    raise exception 'Only the person who added this expense, or an admin, can void it'
      using errcode = 'insufficient_privilege';
  end if;
  perform set_config('housemate.summary', '', true);
end $$;

revoke all on function private.taka(bigint) from public, anon;
grant execute on function private.taka(bigint) to authenticated;
revoke all on function private.write_shares(uuid, uuid, jsonb) from public, anon;
grant execute on function private.write_shares(uuid, uuid, jsonb) to authenticated;
revoke all on function public.create_expense(uuid, uuid, text, bigint, date, public.payer_type,
  public.allocation_method, jsonb, uuid, text, text) from public, anon;
revoke all on function public.update_expense(uuid, uuid, text, bigint, date, public.payer_type,
  public.allocation_method, jsonb, uuid, text, text) from public, anon;
revoke all on function public.void_expense(uuid, text) from public, anon;
grant execute on function public.create_expense(uuid, uuid, text, bigint, date, public.payer_type,
  public.allocation_method, jsonb, uuid, text, text) to authenticated;
grant execute on function public.update_expense(uuid, uuid, text, bigint, date, public.payer_type,
  public.allocation_method, jsonb, uuid, text, text) to authenticated;
grant execute on function public.void_expense(uuid, text) to authenticated;
