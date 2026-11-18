begin;
\ir _helpers.psql
select * from no_plan();

-- Some Home One data, written as Anis.
select tests.as('anis@one.test');
set local role authenticated;

insert into public.expenses (household_id, category_id, description, amount, expense_date,
                             payer_type, paid_on, allocation_method)
values (tests.h('Home One'), tests.category('Home One', 'Groceries'), 'Bazar', 85000,
        '2026-11-18', 'fund', '2026-11-18', 'meal_pool');
insert into public.meal_entries (household_id, member_id, meal_date, personal, guests)
values (tests.h('Home One'), tests.member('anis@one.test'), '2026-11-18', 2, 2);

reset role;
insert into public.notifications (household_id, member_id, type, title)
values (tests.h('Home One'), tests.member('anis@one.test'), 'deposit_due', 'Deposit due');
set local role authenticated;

-- Members of Home One see Home One ----------------------------------------------

select tests.as('bina@one.test');
select is((select count(*)::int from public.households), 1, 'Bina sees exactly her household');
select is((select count(*)::int from public.household_members), 3, 'Bina sees her 3 housemates');
select is((select count(*)::int from public.expenses), 1, 'Bina sees the household expense');
select is((select count(*)::int from public.meal_entries), 1, 'Bina sees the meal entry');
select is((select count(*)::int from public.profiles), 3, 'Bina sees her housemates'' profiles');
select is((select count(*)::int from public.notifications), 0,
  'Bina cannot see Anis''s notifications');

-- Home Two sees none of it -------------------------------------------------------

select tests.as('xena@two.test');
select is((select count(*)::int from public.households), 1, 'Xena sees only her own household');
select is((select count(*)::int from public.household_members), 1, 'Xena sees only her own member');
select is((select count(*)::int from public.expenses), 0, 'Xena sees no Home One expenses');
select is((select count(*)::int from public.meal_entries), 0, 'Xena sees no Home One meals');
select is((select count(*)::int from public.accounting_periods), 0, 'Xena sees no Home One periods');
select is((select count(*)::int from public.activity_logs
           where household_id = tests.h('Home One')), 0, 'Xena sees no Home One activity');
select is((select count(*)::int from public.profiles), 1, 'Xena sees only her own profile');

select throws_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 100, '2026-11-18', 'fund', '2026-11-18', 'meal_pool')$$,
         tests.h('Home One'), tests.category('Home One', 'Groceries')),
  '42501', null, 'Xena cannot add an expense to Home One');
select throws_ok(
  format($$insert into public.meal_entries (household_id, member_id, meal_date, personal)
          values (%L, %L, '2026-11-19', 5)$$, tests.h('Home One'), tests.member('anis@one.test')),
  '42501', null, 'Xena cannot log meals in Home One');
select throws_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_by_member_id, paid_on, allocation_method)
          values (%L, %L, 100, '2026-11-18', 'member', %L, '2026-11-18', 'meal_pool')$$,
         tests.h('Home Two'), tests.category('Home Two', 'Groceries'), tests.member('anis@one.test')),
  '23503', null, 'Xena cannot name a Home One member as the payer of her own expense');
select throws_ok(
  format($$insert into public.payments (household_id, kind, from_member_id, amount, paid_on, method)
          values (%L, 'contribution', %L, 100, '2026-11-18', 'cash')$$,
         tests.h('Home One'), tests.member('xena@two.test')),
  '42501', null, 'Xena cannot record a payment in Home One');

with u as (
  update public.expenses set amount = 1 where household_id = tests.h('Home One') returning 1
) select is(count(*)::int, 0, 'Xena''s update of a Home One expense touches nothing') from u;
with u as (
  update public.households set name = 'Hacked' where id = tests.h('Home One') returning 1
) select is(count(*)::int, 0, 'Xena cannot rename Home One') from u;

-- Admin-only tables ---------------------------------------------------------------

select tests.as('bina@one.test');
with u as (
  update public.expense_categories set in_meal_pool = true
  where id = tests.category('Home One', 'Miscellaneous') returning 1
) select is(count(*)::int, 0, 'a member cannot change which categories are in the meal pool') from u;
select throws_ok(
  format($$insert into public.recurring_expenses (household_id, category_id, name,
            expected_amount, due_day) values (%L, %L, 'Rent', 1500000, 7)$$,
         tests.h('Home One'), tests.category('Home One', 'Rent')),
  '42501', null, 'a member cannot create recurring bills');
with u as (
  update public.household_members set role = 'admin'
  where id = tests.member('bina@one.test') returning 1
) select is(count(*)::int, 0, 'a member cannot make herself admin') from u;
select throws_ok(
  format($$update public.household_members set user_id = %L where id = %L$$,
         tests.uid('bina@one.test'), tests.member('chandra@one.test')),
  '42501', null, 'nobody can re-point a member to another account');

-- Columns nobody may write directly ------------------------------------------------

select throws_ok(
  $$insert into public.activity_logs (household_id, action, entity_type)
    select id, 'insert', 'fake' from public.households$$,
  '42501', null, 'nobody can write to the activity log directly');
select throws_ok(
  $$update public.accounting_periods set status = 'finalized'$$,
  '42501', null, 'members cannot change a period''s state directly');
select throws_ok(
  $$update public.expenses set period_id = gen_random_uuid()$$,
  '42501', null, 'period_id is set by the database, not by clients');
select throws_ok(
  $$delete from public.expenses$$,
  '42501', null, 'expenses cannot be deleted (they are voided instead)');
select throws_ok(
  $$insert into public.period_statements (period_id, household_id, engine_version,
    computed_revision, inputs_digest, total_expenses, meal_pool, meal_units, electricity_total,
    fund_cash_opening, fund_cash_closing, unpaid_bills)
    select id, household_id, 'x', 0, 'x', 0, 0, 0, 0, 0, 0, 0 from public.accounting_periods$$,
  '42501', null, 'finalize snapshots cannot be written by clients');
select throws_ok(
  $$select count(*) from public.app_creators$$,
  '42501', null, 'the app creator list is not readable by clients');

select * from finish();
rollback;
