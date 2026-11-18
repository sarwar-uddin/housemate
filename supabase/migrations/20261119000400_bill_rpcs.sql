-- Recurring bills (rent, WiFi, water, maid): setting a bill up with its split
-- rule, recording each month's payment, and re-splitting a fixed-amount bill
-- whose actual amount differs from the expected one. Shares are computed by
-- the app's accounting code; the database checks they add up.

create function private.ordinal(n int) returns text
language sql immutable set search_path = '' as $$
  select n || case when n % 100 between 11 and 13 then 'th'
                   when n % 10 = 1 then 'st' when n % 10 = 2 then 'nd'
                   when n % 10 = 3 then 'rd' else 'th' end
$$;

-- p_shares: [{member_id, amount}] for fixed_amount, [{member_id, basis_points}]
-- for percentage, [] for equal.
create function public.save_bill(
  p_household_id uuid, p_bill_id uuid, p_category_id uuid, p_name text, p_expected bigint,
  p_due_day smallint, p_active boolean, p_method public.allocation_method,
  p_effective_from date, p_shares jsonb, p_notes text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  bid uuid := p_bill_id;
  rid uuid;
  actor text := coalesce(private.member_name(private.my_member_id(p_household_id)), 'Someone');
begin
  if not private.is_admin(p_household_id) then
    raise exception 'Only an admin can set up bills' using errcode = 'insufficient_privilege';
  end if;

  if bid is null then
    perform set_config('housemate.summary', format('%s set up the %s bill: %s, due on the %s',
      actor, btrim(p_name), private.taka(p_expected), private.ordinal(p_due_day)), true);
    insert into public.recurring_expenses (household_id, category_id, name, expected_amount, due_day, active, notes)
    values (p_household_id, p_category_id, btrim(p_name), p_expected, p_due_day, p_active, nullif(btrim(p_notes), ''))
    returning id into bid;
  else
    perform set_config('housemate.summary', format('%s changed the %s bill', actor, btrim(p_name)), true);
    update public.recurring_expenses set category_id = p_category_id, name = btrim(p_name),
      expected_amount = p_expected, due_day = p_due_day, active = p_active, notes = nullif(btrim(p_notes), '')
    where id = bid and household_id = p_household_id;
    if not found then
      raise exception 'Bill not found' using errcode = 'no_data_found';
    end if;
  end if;
  perform set_config('housemate.summary', '', true);

  -- one rule per starting month: replace it if it exists (months already
  -- recorded keep their own copy of the shares, so history doesn't change)
  delete from public.recurring_expense_rules where recurring_expense_id = bid and effective_from = p_effective_from;
  insert into public.recurring_expense_rules (household_id, recurring_expense_id, effective_from, method)
  values (p_household_id, bid, p_effective_from, p_method) returning id into rid;
  insert into public.recurring_expense_rule_shares (rule_id, household_id, member_id, amount, basis_points)
  select rid, p_household_id, s.member_id, s.amount, s.basis_points
  from jsonb_to_recordset(coalesce(p_shares, '[]'::jsonb)) as s(member_id uuid, amount bigint, basis_points int);
  return bid;
end $$;

create function public.record_bill(
  p_bill_id uuid, p_amount bigint, p_paid_on date, p_payer_type public.payer_type,
  p_method public.allocation_method, p_needs_allocation boolean, p_shares jsonb,
  p_paid_by uuid default null, p_for_month date default null, p_reference text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  bill public.recurring_expenses;
  eid uuid;
begin
  select * into bill from public.recurring_expenses where id = p_bill_id;
  if not found then
    raise exception 'Bill not found' using errcode = 'no_data_found';
  end if;
  perform set_config('housemate.summary', format('%s recorded %s%s: %s %s',
    coalesce(private.member_name(private.my_member_id(bill.household_id)), 'Someone'), bill.name,
    case when p_for_month is null then '' else ' for ' || to_char(p_for_month, 'FMMonth') end,
    private.taka(p_amount),
    case when p_payer_type = 'fund' then 'paid from the fund'
         else 'paid by ' || coalesce(private.member_name(p_paid_by), 'someone') end), true);

  insert into public.expenses (household_id, category_id, recurring_expense_id, description, amount,
    expense_date, due_date, for_month, payer_type, paid_by_member_id, paid_on, allocation_method,
    needs_allocation, reference)
  values (bill.household_id, bill.category_id, bill.id, bill.name, p_amount,
    p_paid_on, date_trunc('month', p_paid_on)::date + (bill.due_day - 1), p_for_month,
    p_payer_type, case when p_payer_type = 'member' then p_paid_by end, p_paid_on, p_method,
    p_needs_allocation, nullif(btrim(p_reference), ''))
  returning id into eid;

  perform set_config('housemate.summary', '', true);
  perform private.write_shares(bill.household_id, eid, p_shares);
  return eid;
end $$;

-- Admin re-splits a fixed-amount bill whose actual amount came in different.
create function public.resplit_bill(p_expense_id uuid, p_shares jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  e public.expenses;
begin
  select * into e from public.expenses where id = p_expense_id;
  if not found or not private.is_admin(e.household_id) then
    raise exception 'Only an admin can re-split a bill' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('housemate.summary', format('%s re-split %s (%s)',
    coalesce(private.member_name(private.my_member_id(e.household_id)), 'Someone'),
    e.description, private.taka(e.amount)), true);
  update public.expenses set needs_allocation = false where id = e.id;
  perform set_config('housemate.summary', '', true);
  delete from public.expense_allocations where expense_id = e.id;
  perform private.write_shares(e.household_id, e.id, p_shares);
end $$;

revoke all on function private.ordinal(int) from public, anon;
grant execute on function private.ordinal(int) to authenticated;
revoke all on function public.save_bill(uuid, uuid, uuid, text, bigint, smallint, boolean,
  public.allocation_method, date, jsonb, text) from public, anon;
revoke all on function public.record_bill(uuid, bigint, date, public.payer_type, public.allocation_method,
  boolean, jsonb, uuid, date, text) from public, anon;
revoke all on function public.resplit_bill(uuid, jsonb) from public, anon;
grant execute on function public.save_bill(uuid, uuid, uuid, text, bigint, smallint, boolean,
  public.allocation_method, date, jsonb, text) to authenticated;
grant execute on function public.record_bill(uuid, bigint, date, public.payer_type, public.allocation_method,
  boolean, jsonb, uuid, date, text) to authenticated;
grant execute on function public.resplit_bill(uuid, jsonb) to authenticated;
