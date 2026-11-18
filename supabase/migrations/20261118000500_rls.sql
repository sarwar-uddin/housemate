-- Row Level Security and table privileges.
--
-- Two layers, both required:
--   1. GRANTs say which columns a signed-in user may touch at all (e.g. nobody
--      can write period_id, created_by or the activity log directly).
--   2. RLS policies say which rows: only rows of households you are an active
--      member of. Anonymous visitors get nothing, anywhere.
-- Finer rules (who may confirm a payment, finalized months) are in triggers.

-- Start from zero: Supabase grants everything to anon/authenticated by default.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, public;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, public;

grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.invite_member(uuid, text, text, public.member_role)
  to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;

create function private.can_edit_expense(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.expenses e
    where e.id = eid and private.is_member(e.household_id)
      and (e.created_by = (select auth.uid()) or private.is_admin(e.household_id))
  )
$$;
revoke all on function private.can_edit_expense(uuid) from public, anon;
grant execute on function private.can_edit_expense(uuid) to authenticated;

-- Enable RLS everywhere (a table without policies is closed to clients).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- profiles: yourself and people you share a household with
grant select, update (display_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_household(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- app_creators: no client access at all (RLS on, no policies, no grants)

-- households
grant select, update (name, uses_fund, fund_keeper_member_id, deposit_due_day)
  on public.households to authenticated;
create policy households_select on public.households for select to authenticated
  using (private.is_member(id));
create policy households_update on public.households for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));

-- members (created through invite_member / accept_invitation)
grant select, update (display_name, role, status, left_on)
  on public.household_members to authenticated;
create policy members_select on public.household_members for select to authenticated
  using (private.is_member(household_id));
create policy members_update on public.household_members for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));

-- invitations: admins of the household, and the invited person themselves
grant select, update (revoked_at, expires_at) on public.invitations to authenticated;
create policy invitations_select on public.invitations for select to authenticated
  using (private.is_admin(household_id) or email = private.my_email());
create policy invitations_update on public.invitations for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));

-- periods: read-only for clients (state changes go through finalize/reopen RPCs)
grant select on public.accounting_periods to authenticated;
create policy periods_select on public.accounting_periods for select to authenticated
  using (private.is_member(household_id));

grant select, insert, update (weight), delete on public.period_members to authenticated;
create policy period_members_select on public.period_members for select to authenticated
  using (private.is_member(household_id));
create policy period_members_insert on public.period_members for insert to authenticated
  with check (private.is_admin(household_id));
create policy period_members_update on public.period_members for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));
create policy period_members_delete on public.period_members for delete to authenticated
  using (private.is_admin(household_id));

-- categories, recurring bills and their rules: everyone reads, admins write
grant select, insert, update (name, in_meal_pool, active, sort_order)
  on public.expense_categories to authenticated;
create policy categories_select on public.expense_categories for select to authenticated
  using (private.is_member(household_id));
create policy categories_insert on public.expense_categories for insert to authenticated
  with check (private.is_admin(household_id));
create policy categories_update on public.expense_categories for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));

grant select, insert,
  update (category_id, name, expected_amount, due_day, interval_months, active, notes)
  on public.recurring_expenses to authenticated;
create policy recurring_select on public.recurring_expenses for select to authenticated
  using (private.is_member(household_id));
create policy recurring_insert on public.recurring_expenses for insert to authenticated
  with check (private.is_admin(household_id));
create policy recurring_update on public.recurring_expenses for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));

grant select, insert, update (effective_from, method), delete
  on public.recurring_expense_rules to authenticated;
create policy rules_select on public.recurring_expense_rules for select to authenticated
  using (private.is_member(household_id));
create policy rules_insert on public.recurring_expense_rules for insert to authenticated
  with check (private.is_admin(household_id));
create policy rules_update on public.recurring_expense_rules for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));
create policy rules_delete on public.recurring_expense_rules for delete to authenticated
  using (private.is_admin(household_id));

grant select, insert, update (amount, basis_points), delete
  on public.recurring_expense_rule_shares to authenticated;
create policy rule_shares_select on public.recurring_expense_rule_shares
  for select to authenticated using (private.is_member(household_id));
create policy rule_shares_insert on public.recurring_expense_rule_shares
  for insert to authenticated with check (private.is_admin(household_id));
create policy rule_shares_update on public.recurring_expense_rule_shares
  for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));
create policy rule_shares_delete on public.recurring_expense_rule_shares
  for delete to authenticated using (private.is_admin(household_id));

-- expenses: any member adds; the person who added it (or an admin) edits/voids.
-- No deletes: a mistake is voided, and stays visible.
grant select, insert,
  update (category_id, description, amount, expense_date, due_date, for_month, payer_type,
          paid_by_member_id, paid_on, allocation_method, needs_allocation, reference, notes,
          voided_at, void_reason)
  on public.expenses to authenticated;
create policy expenses_select on public.expenses for select to authenticated
  using (private.is_member(household_id));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (private.is_member(household_id));
create policy expenses_update on public.expenses for update to authenticated
  using (private.is_member(household_id)
         and (created_by = (select auth.uid()) or private.is_admin(household_id)))
  with check (private.is_member(household_id));

grant select, insert, update (amount, weight), delete
  on public.expense_allocations to authenticated;
create policy allocations_select on public.expense_allocations for select to authenticated
  using (private.is_member(household_id));
create policy allocations_insert on public.expense_allocations for insert to authenticated
  with check (private.can_edit_expense(expense_id));
create policy allocations_update on public.expense_allocations for update to authenticated
  using (private.can_edit_expense(expense_id)) with check (private.can_edit_expense(expense_id));
create policy allocations_delete on public.expense_allocations for delete to authenticated
  using (private.can_edit_expense(expense_id));

-- meals: any member can log for anyone (decision Q-13); every change is audited
grant select, insert, update (personal, guests), delete on public.meal_entries to authenticated;
create policy meals_select on public.meal_entries for select to authenticated
  using (private.is_member(household_id));
create policy meals_insert on public.meal_entries for insert to authenticated
  with check (private.is_member(household_id));
create policy meals_update on public.meal_entries for update to authenticated
  using (private.is_member(household_id)) with check (private.is_member(household_id));
create policy meals_delete on public.meal_entries for delete to authenticated
  using (private.is_member(household_id));

-- payments: members record and decide; the trigger checks who may do what
grant select, insert,
  update (amount, paid_on, method, reference, description, status, rejection_reason)
  on public.payments to authenticated;
create policy payments_select on public.payments for select to authenticated
  using (private.is_member(household_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (private.is_member(household_id));
create policy payments_update on public.payments for update to authenticated
  using (private.is_member(household_id)) with check (private.is_member(household_id));

-- deposits: the Manager (or an admin) sets them
grant select, insert, update (amount, due_date), delete on public.deposit_targets to authenticated;
create policy deposits_select on public.deposit_targets for select to authenticated
  using (private.is_member(household_id));
create policy deposits_insert on public.deposit_targets for insert to authenticated
  with check (private.is_manager(household_id) or private.is_admin(household_id));
create policy deposits_update on public.deposit_targets for update to authenticated
  using (private.is_manager(household_id) or private.is_admin(household_id))
  with check (private.is_manager(household_id) or private.is_admin(household_id));
create policy deposits_delete on public.deposit_targets for delete to authenticated
  using (private.is_manager(household_id) or private.is_admin(household_id));

-- to-buy list: everyone
grant select, insert,
  update (name, quantity, note, category_id, assigned_to_member_id, status, bought_at,
          bought_by_member_id, expense_id),
  delete on public.shopping_items to authenticated;
create policy shopping_select on public.shopping_items for select to authenticated
  using (private.is_member(household_id));
create policy shopping_insert on public.shopping_items for insert to authenticated
  with check (private.is_member(household_id));
create policy shopping_update on public.shopping_items for update to authenticated
  using (private.is_member(household_id)) with check (private.is_member(household_id));
create policy shopping_delete on public.shopping_items for delete to authenticated
  using (private.is_member(household_id));

-- starting balances: admins
grant select, insert, update (amount, note), delete on public.starting_balances to authenticated;
create policy starting_select on public.starting_balances for select to authenticated
  using (private.is_member(household_id));
create policy starting_insert on public.starting_balances for insert to authenticated
  with check (private.is_admin(household_id));
create policy starting_update on public.starting_balances for update to authenticated
  using (private.is_admin(household_id)) with check (private.is_admin(household_id));
create policy starting_delete on public.starting_balances for delete to authenticated
  using (private.is_admin(household_id));

-- finalize snapshots: read-only (written by the finalize RPC)
grant select on public.period_statements, public.period_statement_lines,
  public.balance_origins, public.settlement_suggestions to authenticated;
create policy statements_select on public.period_statements for select to authenticated
  using (private.is_member(household_id));
create policy statement_lines_select on public.period_statement_lines
  for select to authenticated using (private.is_member(household_id));
create policy balance_origins_select on public.balance_origins for select to authenticated
  using (private.is_member(household_id));
create policy suggestions_select on public.settlement_suggestions for select to authenticated
  using (private.is_member(household_id));

-- notifications: your own only; you can only mark them read
grant select, update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated
  using (member_id = private.my_member_id(household_id));
create policy notifications_update on public.notifications for update to authenticated
  using (member_id = private.my_member_id(household_id))
  with check (member_id = private.my_member_id(household_id));

grant select, insert, update (in_app, push, frequency), delete
  on public.notification_preferences to authenticated;
create policy prefs_all on public.notification_preferences for all to authenticated
  using (member_id = private.my_member_id(household_id))
  with check (member_id = private.my_member_id(household_id));

grant select, insert, delete on public.push_subscriptions to authenticated;
create policy push_all on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- activity log: read-only for members
grant select on public.activity_logs to authenticated;
create policy activity_select on public.activity_logs for select to authenticated
  using (private.is_member(household_id));
