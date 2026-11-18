begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('anis@one.test');
set local role authenticated;

insert into public.expenses (household_id, category_id, description, amount, expense_date,
                             payer_type, paid_on, allocation_method)
values (tests.h('Home One'), tests.category('Home One', 'Groceries'), 'Bazar', 85000,
        '2026-11-18', 'fund', '2026-11-18', 'meal_pool');

select is(
  (select month from public.accounting_periods), '2026-11-01'::date,
  'the first expense creates its month''s period');
select is(
  (select e.period_id = p.id from public.expenses e, public.accounting_periods p),
  true, 'the expense is filed in that period by the database');
select is(
  (select count(*)::int from public.period_members), 3,
  'the period snapshots the 3 active members');
select cmp_ok(
  (select revision from public.accounting_periods), '>', 0::bigint,
  'the period revision counts the change');

select revision as rev_before from public.accounting_periods \gset
insert into public.meal_entries (household_id, member_id, meal_date, personal)
values (tests.h('Home One'), tests.member('bina@one.test'), '2026-11-18', 3);
select cmp_ok(
  (select revision from public.accounting_periods), '>', :'rev_before'::bigint,
  'every change bumps the revision');

-- an invited (not yet joined) member is not in the snapshot
select public.invite_member(tests.h('Home One'), 'Dina', 'dina@one.test');
insert into public.meal_entries (household_id, member_id, meal_date, personal)
values (tests.h('Home One'), tests.member('anis@one.test'), '2026-12-01', 2);
select is(
  (select count(*)::int from public.period_members pm
   join public.accounting_periods p on p.id = pm.period_id where p.month = '2026-12-01'),
  3, 'invited people who have not joined are not counted in a new period');

-- Finalize November (the real finalize RPC comes in slice 12) --------------------
reset role;
update public.accounting_periods set status = 'finalized', finalized_at = now()
where month = '2026-11-01';
set local role authenticated;

select throws_like(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 100, '2026-11-30', 'fund', '2026-11-30', 'meal_pool')$$,
         tests.h('Home One'), tests.category('Home One', 'Groceries')),
  'November 2026 is finalized%', 'no new expense can be added to a finalized month');
select throws_ok(
  $$update public.expenses set amount = 90000$$, '23514', null,
  'an expense in a finalized month cannot be edited');
select throws_ok(
  $$update public.expenses set voided_at = now(), void_reason = 'oops'$$, '23514', null,
  'an expense in a finalized month cannot be voided');
select throws_ok(
  format($$insert into public.meal_entries (household_id, member_id, meal_date, personal)
          values (%L, %L, '2026-11-20', 1)$$, tests.h('Home One'), tests.member('anis@one.test')),
  '23514', null, 'meals cannot be logged in a finalized month');
select throws_ok(
  $$update public.meal_entries set personal = 0 where meal_date = '2026-11-18'$$, '23514', null,
  'meals in a finalized month cannot be corrected');
select throws_ok(
  $$delete from public.meal_entries where meal_date = '2026-11-18'$$, '23514', null,
  'meals in a finalized month cannot be deleted');
select throws_ok(
  format($$insert into public.deposit_targets (period_id, household_id, member_id, amount, due_date)
          select id, household_id, %L, 1000000, '2026-11-05' from public.accounting_periods
          where month = '2026-11-01'$$, tests.member('bina@one.test')),
  '23514', null, 'deposits of a finalized month cannot be changed');
select throws_ok(
  format($$insert into public.starting_balances (household_id, member_id, amount)
          values (%L, %L, -200000)$$, tests.h('Home One'), tests.member('bina@one.test')),
  '23514', null, 'starting balances are fixed once a month is finalized');
select throws_ok(
  format($$insert into public.payments (household_id, kind, from_member_id, amount, paid_on, method)
          values (%L, 'contribution', %L, 100, '2026-11-30', 'cash')$$,
         tests.h('Home One'), tests.member('anis@one.test')),
  '23514', null, 'payments cannot be added to a finalized month');

-- December is still open, but nothing can be moved back into November
select lives_ok(
  $$update public.meal_entries set personal = 3 where meal_date = '2026-12-01'$$,
  'meals in the open month can still be corrected');
select throws_ok(
  $$update public.expenses set expense_date = '2026-12-02', paid_on = '2026-12-02'$$, '23514', null,
  'an expense cannot be moved out of a finalized month');

select * from finish();
rollback;
