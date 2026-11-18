begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('anis@one.test');
set local role authenticated;

select set_config('housemate.summary', 'Anis added ৳850 of groceries', true);
insert into public.expenses (household_id, category_id, description, amount, expense_date,
                             payer_type, paid_on, allocation_method)
values (tests.h('Home One'), tests.category('Home One', 'Groceries'), 'Bazar', 85000,
        '2026-11-18', 'fund', '2026-11-18', 'meal_pool');
select set_config('housemate.summary', '', true);

select is(
  (select actor_member_id from public.activity_logs
   where entity_type = 'expenses' and action = 'insert'),
  tests.member('anis@one.test'), 'adding an expense is logged with who did it');
select is(
  (select summary from public.activity_logs where entity_type = 'expenses'),
  'Anis added ৳850 of groceries', 'the log keeps the sentence the app gave');
select is(
  (select (after ->> 'amount')::bigint from public.activity_logs where entity_type = 'expenses'),
  85000::bigint, 'the log keeps the values written');

select tests.as('bina@one.test');
insert into public.meal_entries (household_id, member_id, meal_date, personal, guests)
values (tests.h('Home One'), tests.member('chandra@one.test'), '2026-11-17', 2, 0);
update public.meal_entries set personal = 3;

select is(
  (select (before ->> 'personal') || ' -> ' || (after ->> 'personal') from public.activity_logs
   where entity_type = 'meal_entries' and action = 'update'),
  '2 -> 3', 'a meal correction is logged with the old and new count');
select is(
  (select actor_user_id from public.activity_logs
   where entity_type = 'meal_entries' and action = 'update'),
  tests.uid('bina@one.test'), 'the log shows Bina made the correction for Chandra');
select is(
  (select count(*)::int from public.activity_logs where entity_type = 'accounting_periods'),
  1, 'the period''s creation is logged, but its internal revision counter is not');

-- Append-only, even for the database owner -----------------------------------

reset role;
select tests.as_postgres();
select throws_like($$update public.activity_logs set summary = 'nothing happened'$$,
  'activity_logs rows cannot be changed or deleted', 'log rows cannot be edited, even by the owner');
select throws_like($$delete from public.activity_logs$$,
  'activity_logs rows cannot be changed or deleted', 'log rows cannot be deleted, even by the owner');
select throws_like($$truncate public.activity_logs cascade$$,
  'activity_logs rows cannot be changed or deleted', 'the log cannot be truncated');

-- Membership safety -------------------------------------------------------------

select tests.as('anis@one.test');
set local role authenticated;
select throws_like(
  format($$update public.household_members set role = 'member' where id = %L$$,
         tests.member('anis@one.test')),
  'A household needs at least one admin%', 'the only admin cannot step down');
select lives_ok(
  format($$update public.household_members set role = 'admin' where id = %L$$,
         tests.member('bina@one.test')),
  'the admin can make Bina an admin');
select lives_ok(
  format($$update public.household_members set role = 'member' where id = %L$$,
         tests.member('anis@one.test')),
  'with another admin in place, Anis can step down');

select tests.as('bina@one.test');
select public.invite_member(tests.h('Home One'), 'Dina', 'dina@one.test');
select throws_like(
  $$update public.households set fund_keeper_member_id =
    (select id from public.household_members where status = 'invited')$$,
  'The Manager must be an active member', 'someone who has not joined cannot be the Manager');

select * from finish();
rollback;
