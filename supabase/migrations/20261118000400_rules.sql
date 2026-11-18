-- Business rules the database enforces on its own, so a bug in the app can't
-- break them: period locks, exact allocations, payment confirmation rules,
-- immutable voided/confirmed records. Plus the membership RPCs.

-- True for server-side maintenance (a direct postgres session or the service
-- role): no signed-in user, and not an anonymous API request. Judged from the
-- request's JWT, not current_user, because inside security definer functions
-- current_user is always the owner.
create function private.is_privileged() returns boolean
language sql stable set search_path = '' as $$
  select (select auth.uid()) is null
    and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')
        not in ('anon', 'authenticated')
$$;

-- ---------------------------------------------------------------------------
-- Periods: find or create the period for a date, with its participant snapshot
-- ---------------------------------------------------------------------------

create function private.ensure_period(hid uuid, d date) returns public.accounting_periods
language plpgsql security definer set search_path = '' as $$
declare
  m date := date_trunc('month', d)::date;
  p public.accounting_periods;
begin
  if d is null then
    raise exception 'A date is required' using errcode = 'not_null_violation';
  end if;
  if not private.is_privileged() and not private.is_member(hid) then
    raise exception 'Not a member of this household' using errcode = 'insufficient_privilege';
  end if;

  select * into p from public.accounting_periods where household_id = hid and month = m;
  if found then
    return p;
  end if;

  insert into public.accounting_periods (household_id, month) values (hid, m)
    on conflict (household_id, month) do nothing
    returning * into p;
  if p.id is null then -- created concurrently by someone else
    select * into p from public.accounting_periods where household_id = hid and month = m;
    return p;
  end if;

  insert into public.period_members (period_id, household_id, member_id)
  select p.id, hid, hm.id from public.household_members hm
  where hm.household_id = hid and hm.status = 'active';

  select * into p from public.accounting_periods where id = p.id;
  return p;
end $$;

create function private.locked_message(p public.accounting_periods) returns text
language sql immutable set search_path = '' as $$
  select format('%s is finalized. An admin must reopen the month before anything in it can change.',
    to_char(p.month, 'FMMonth YYYY'))
$$;

-- For tables with a date column that decides the period (argument: column name).
-- Sets period_id, rejects changes to finalized periods, bumps the revision.
create function private.guard_dated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.accounting_periods;
  old_p public.accounting_periods;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    select * into old_p from public.accounting_periods where id = old.period_id for update;
    if old_p.status = 'finalized' then
      raise exception '%', private.locked_message(old_p) using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'DELETE' then
    update public.accounting_periods set revision = revision + 1 where id = old_p.id;
    return old;
  end if;

  if tg_op = 'UPDATE' and new.household_id <> old.household_id then
    raise exception 'Records cannot move between households' using errcode = 'check_violation';
  end if;

  p := private.ensure_period(new.household_id, (to_jsonb(new) ->> tg_argv[0])::date);
  select * into p from public.accounting_periods where id = p.id for update;
  if p.status = 'finalized' then
    raise exception '%', private.locked_message(p) using errcode = 'check_violation';
  end if;

  new.period_id := p.id;
  update public.accounting_periods set revision = revision + 1
    where id = p.id or id = old_p.id;
  return new;
end $$;

-- For tables keyed directly by period_id.
create function private.guard_period_id() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.accounting_periods;
begin
  for p in
    select * from public.accounting_periods
    where id in (
      case when tg_op <> 'INSERT' then old.period_id end,
      case when tg_op <> 'DELETE' then new.period_id end
    )
    for update
  loop
    if p.status = 'finalized' then
      raise exception '%', private.locked_message(p) using errcode = 'check_violation';
    end if;
    update public.accounting_periods set revision = revision + 1 where id = p.id;
  end loop;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

-- Allocations follow their expense's period.
create function private.guard_allocation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.accounting_periods;
begin
  for p in
    select ap.* from public.accounting_periods ap
    join public.expenses e on e.period_id = ap.id
    where e.id in (
      case when tg_op <> 'INSERT' then old.expense_id end,
      case when tg_op <> 'DELETE' then new.expense_id end
    )
    for update of ap
  loop
    if p.status = 'finalized' then
      raise exception '%', private.locked_message(p) using errcode = 'check_violation';
    end if;
    update public.accounting_periods set revision = revision + 1 where id = p.id;
  end loop;
  if tg_op <> 'INSERT' and exists (
    select 1 from public.expenses e where e.id = old.expense_id and e.voided_at is not null
  ) then
    raise exception 'A voided expense cannot be changed' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create trigger a_period_guard before insert or update or delete on public.expenses
  for each row execute function private.guard_dated('expense_date');
create trigger a_period_guard before insert or update or delete on public.meal_entries
  for each row execute function private.guard_dated('meal_date');
create trigger a_period_guard before insert or update or delete on public.payments
  for each row execute function private.guard_dated('paid_on');
create trigger a_period_guard before insert or update or delete on public.deposit_targets
  for each row execute function private.guard_period_id();
create trigger a_period_guard before insert or update or delete on public.period_members
  for each row execute function private.guard_period_id();
create trigger a_period_guard before insert or update or delete on public.expense_allocations
  for each row execute function private.guard_allocation();

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------

create function private.expense_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  cat public.expense_categories;
begin
  if tg_op = 'UPDATE' and old.voided_at is not null then
    raise exception 'A voided expense cannot be changed' using errcode = 'check_violation';
  end if;

  select * into cat from public.expense_categories
    where id = new.category_id and household_id = new.household_id;
  if (cat.kind = 'electricity') <> (new.allocation_method = 'period_equal') then
    raise exception 'Electricity is always split equally for the month, and only electricity is'
      using errcode = 'check_violation';
  end if;
  if new.allocation_method = 'meal_pool' and not cat.in_meal_pool then
    raise exception 'The % category is not part of the meal pool', cat.name
      using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce((select auth.uid()), new.created_by);
    if new.voided_at is not null then
      raise exception 'A new expense cannot start out voided' using errcode = 'check_violation';
    end if;
  elsif new.voided_at is not null then
    new.voided_by := coalesce((select auth.uid()), new.voided_by);
  end if;
  return new;
end $$;

create trigger b_expense_rules before insert or update on public.expenses
  for each row execute function private.expense_rules();

-- Deferred (checked at commit): an expense and its allocations are written in
-- one transaction, so the sum can only be judged at the end.
create function private.check_expense_allocations() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  eid uuid;
  e public.expenses;
  total bigint;
  n integer;
begin
  if tg_table_name = 'expenses' then
    eid := case when tg_op = 'DELETE' then old.id else new.id end;
  else
    eid := case when tg_op = 'DELETE' then old.expense_id else new.expense_id end;
  end if;

  select * into e from public.expenses where id = eid;
  if not found or e.voided_at is not null then
    return null;
  end if;
  select coalesce(sum(a.amount), 0), count(*) into total, n
    from public.expense_allocations a where a.expense_id = eid;

  if e.allocation_method in ('meal_pool', 'period_equal') then
    if n > 0 then
      raise exception 'This expense is shared at month end (%), so it cannot have its own shares',
        e.allocation_method using errcode = 'check_violation';
    end if;
  elsif not e.needs_allocation and (n = 0 or total <> e.amount) then
    raise exception 'Shares add up to % poisha but the expense is % poisha', total, e.amount
      using errcode = 'check_violation';
  end if;
  return null;
end $$;

create constraint trigger allocations_balance
  after insert or update or delete on public.expense_allocations
  deferrable initially deferred
  for each row execute function private.check_expense_allocations();
create constraint trigger allocations_balance
  after insert or update of amount, allocation_method, needs_allocation, voided_at
  on public.expenses
  deferrable initially deferred
  for each row execute function private.check_expense_allocations();

-- Recurring rule shares: percentages total 100%, fixed amounts total the
-- expected amount, equal rules have no shares.
create function private.check_rule_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rid uuid;
  r public.recurring_expense_rules;
  expected bigint;
  n integer;
  n_amount integer;
  n_bp integer;
  sum_amount bigint;
  sum_bp bigint;
begin
  if tg_table_name = 'recurring_expense_rules' then
    rid := case when tg_op = 'DELETE' then old.id else new.id end;
  else
    rid := case when tg_op = 'DELETE' then old.rule_id else new.rule_id end;
  end if;
  select * into r from public.recurring_expense_rules where id = rid;
  if not found then
    return null;
  end if;
  select re.expected_amount into expected from public.recurring_expenses re
    where re.id = r.recurring_expense_id;
  select count(*), count(s.amount), count(s.basis_points),
         coalesce(sum(s.amount), 0), coalesce(sum(s.basis_points), 0)
    into n, n_amount, n_bp, sum_amount, sum_bp
    from public.recurring_expense_rule_shares s where s.rule_id = rid;

  if r.method = 'equal' and n > 0 then
    raise exception 'An equal split has no individual shares' using errcode = 'check_violation';
  elsif r.method = 'percentage' and (n = 0 or n_bp <> n or sum_bp <> 10000) then
    raise exception 'Percentages must add up to exactly 100%% (they add up to %)',
      round(sum_bp / 100.0, 2)::text || '%' using errcode = 'check_violation';
  elsif r.method = 'fixed_amount' and (n = 0 or n_amount <> n or sum_amount <> expected) then
    raise exception 'Fixed shares add up to % poisha but the bill is % poisha', sum_amount, expected
      using errcode = 'check_violation';
  end if;
  return null;
end $$;

create constraint trigger rule_shares_balance
  after insert or update or delete on public.recurring_expense_rule_shares
  deferrable initially deferred
  for each row execute function private.check_rule_shares();
create constraint trigger rule_shares_balance
  after insert or update on public.recurring_expense_rules
  deferrable initially deferred
  for each row execute function private.check_rule_shares();

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create function private.payment_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid;
  priv boolean := private.is_privileged();
  orig public.payments;
  decision_cols text[] := array['status', 'decided_by', 'decided_at', 'rejection_reason',
                                'updated_at', 'period_id'];
begin
  if not priv then
    me := private.my_member_id(new.household_id);
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.decided_by := null;
    new.decided_at := null;
    new.rejection_reason := null;
    new.created_by := coalesce((select auth.uid()), new.created_by);

    if not priv and not (
      me is not distinct from new.from_member_id
      or me is not distinct from new.to_member_id
      or (new.kind in ('contribution', 'fund_payout')
          and (private.is_manager(new.household_id) or private.is_admin(new.household_id)))
    ) then
      raise exception 'You can only record payments you sent or received'
        using errcode = 'insufficient_privilege';
    end if;

    if new.reversal_of_id is not null then
      select * into orig from public.payments where id = new.reversal_of_id;
      if orig.household_id <> new.household_id or orig.status <> 'confirmed' then
        raise exception 'Only a confirmed payment can be reversed' using errcode = 'check_violation';
      end if;
      if new.amount <> orig.amount
         or new.from_member_id is distinct from orig.to_member_id
         or new.to_member_id is distinct from orig.from_member_id then
        raise exception 'A reversal must be the same amount in the opposite direction'
          using errcode = 'check_violation';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status <> 'pending' then
    raise exception 'A % payment cannot be changed. Record a reversal instead.', old.status
      using errcode = 'check_violation';
  end if;
  if new.reversal_of_id is distinct from old.reversal_of_id
     or new.created_by <> old.created_by then
    raise exception 'These payment details cannot be changed' using errcode = 'check_violation';
  end if;

  if new.status <> old.status then
    if not priv and not (
      (new.kind in ('settlement', 'fund_payout') and me is not distinct from new.to_member_id)
      or (new.kind = 'contribution'
          and (private.is_manager(new.household_id) or private.is_admin(new.household_id)))
    ) then
      raise exception 'Only the person who received this payment can confirm or reject it'
        using errcode = 'insufficient_privilege';
    end if;
    if (to_jsonb(new) - decision_cols) <> (to_jsonb(old) - decision_cols) then
      raise exception 'Confirming or rejecting cannot also change the payment'
        using errcode = 'check_violation';
    end if;
    new.decided_by := coalesce((select auth.uid()), new.decided_by);
    new.decided_at := now();
    if new.status = 'confirmed' then
      new.rejection_reason := null;
    end if;
  else
    if not priv and old.created_by <> (select auth.uid())
       and not private.is_admin(new.household_id) then
      raise exception 'Only the person who recorded this payment can edit it'
        using errcode = 'insufficient_privilege';
    end if;
    if new.decided_by is not null or new.decided_at is not null then
      raise exception 'Use confirm or reject to decide a payment' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger b_payment_rules before insert or update on public.payments
  for each row execute function private.payment_rules();

-- ---------------------------------------------------------------------------
-- Small rules
-- ---------------------------------------------------------------------------

create function private.meal_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end $$;

create trigger b_meal_rules before insert or update on public.meal_entries
  for each row execute function private.meal_rules();

create function private.starting_balance_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := case when tg_op = 'DELETE' then old.household_id else new.household_id end;
begin
  if exists (select 1 from public.accounting_periods p
             where p.household_id = hid and p.status = 'finalized') then
    raise exception 'Starting balances are fixed once the first month is finalized'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  new.set_by := coalesce((select auth.uid()), new.set_by);
  return new;
end $$;

create trigger a_starting_balance_rules before insert or update or delete
  on public.starting_balances
  for each row execute function private.starting_balance_rules();

create function private.household_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.fund_keeper_member_id is not null and not exists (
    select 1 from public.household_members m
    where m.id = new.fund_keeper_member_id and m.status = 'active'
  ) then
    raise exception 'The Manager must be an active member' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger b_household_rules before update of fund_keeper_member_id on public.households
  for each row execute function private.household_rules();

-- ---------------------------------------------------------------------------
-- Membership RPCs (called from the app; security definer because they create
-- the very rows that RLS checks)
-- ---------------------------------------------------------------------------

create function public.create_household(p_name text, p_my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
  mid uuid;
begin
  if uid is null or not exists (
    select 1 from public.app_creators c where c.email = private.my_email()
  ) then
    raise exception 'This account is not allowed to create a household'
      using errcode = 'insufficient_privilege';
  end if;

  perform set_config('housemate.summary', format('%s set up %s', btrim(p_my_name), btrim(p_name)), true);
  insert into public.households (name, created_by) values (btrim(p_name), uid)
    returning id into hid;
  insert into public.household_members
    (household_id, user_id, display_name, role, status, joined_on, sort_order)
  values (hid, uid, btrim(p_my_name), 'admin', 'active', private.today_dhaka(), 0)
    returning id into mid;
  update public.households set fund_keeper_member_id = mid where id = hid;
  perform set_config('housemate.summary', '', true);

  insert into public.expense_categories (household_id, name, kind, in_meal_pool, sort_order)
  values
    (hid, 'Rent', 'fixed', false, 10),
    (hid, 'Water & Waste', 'fixed', false, 20),
    (hid, 'WiFi', 'fixed', false, 30),
    (hid, 'Maid', 'fixed', false, 40),
    (hid, 'Electricity', 'electricity', false, 50),
    (hid, 'Groceries', 'grocery', true, 60),
    (hid, 'Cooking gas', 'other', false, 70),
    (hid, 'Water purifier', 'other', false, 80),
    (hid, 'Cleaning', 'other', false, 90),
    (hid, 'Repairs', 'other', false, 100),
    (hid, 'Kitchen', 'other', false, 110),
    (hid, 'Miscellaneous', 'other', false, 120);
  return hid;
end $$;

create function public.invite_member(
  p_household_id uuid, p_display_name text, p_email text,
  p_role public.member_role default 'member'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
  iid uuid;
begin
  if not private.is_admin(p_household_id) then
    raise exception 'Only an admin can invite people' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('housemate.summary', format('%s invited %s',
    private.member_name(private.my_member_id(p_household_id)), btrim(p_display_name)), true);
  insert into public.household_members (household_id, display_name, role, status, sort_order)
  values (
    p_household_id, btrim(p_display_name), p_role, 'invited',
    (select coalesce(max(m.sort_order), -1) + 1 from public.household_members m
     where m.household_id = p_household_id)
  ) returning id into mid;
  insert into public.invitations (household_id, member_id, email)
  values (p_household_id, mid, lower(btrim(p_email)))
  returning id into iid;
  perform set_config('housemate.summary', '', true);
  return iid;
end $$;

create function public.accept_invitation(p_invitation_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
begin
  select * into inv from public.invitations where id = p_invitation_id for update;
  if not found or inv.email is distinct from private.my_email()
     or inv.accepted_at is not null or inv.revoked_at is not null
     or inv.expires_at <= now() then
    raise exception 'This invitation is not valid for your account'
      using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.household_members m
             where m.household_id = inv.household_id and m.user_id = (select auth.uid())) then
    raise exception 'You are already in this household' using errcode = 'unique_violation';
  end if;

  perform set_config('housemate.summary', format('%s joined', private.member_name(inv.member_id)), true);
  update public.household_members
    set user_id = (select auth.uid()), status = 'active', joined_on = private.today_dhaka()
    where id = inv.member_id and status = 'invited';
  if not found then
    raise exception 'This invitation is no longer valid' using errcode = 'check_violation';
  end if;
  update public.invitations set accepted_at = now(), accepted_by = (select auth.uid())
    where id = inv.id;
  perform set_config('housemate.summary', '', true);

  -- join any period that is still open
  insert into public.period_members (period_id, household_id, member_id)
  select p.id, p.household_id, inv.member_id from public.accounting_periods p
  where p.household_id = inv.household_id and p.status = 'open'
  on conflict do nothing;
  return inv.household_id;
end $$;

revoke all on function public.create_household(text, text) from public, anon;
revoke all on function public.invite_member(uuid, text, text, public.member_role) from public, anon;
revoke all on function public.accept_invitation(uuid) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.invite_member(uuid, text, text, public.member_role) to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
