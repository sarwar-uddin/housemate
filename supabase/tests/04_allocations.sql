begin;
\ir _helpers.psql
select * from no_plan();

-- Allocation sums are deferred: checked at commit, after the expense and its
-- shares are all written (separate statements, one transaction, like the app).
-- Each case below runs as a block that writes everything, then forces the
-- deferred checks with SET CONSTRAINTS ALL IMMEDIATE, then switches back.

create function pg_temp.split(p_amount bigint, p_shares bigint[], p_category text default 'Cleaning',
                              p_method text default 'equal') returns text
language sql as $$
  select format($q$
    do $b$
    declare eid uuid;
    begin
      insert into public.expenses (household_id, category_id, amount, expense_date, payer_type,
                                   paid_on, allocation_method)
      values (%1$L, %2$L, %3$s, '2026-11-18', 'fund', '2026-11-18', %4$L)
      returning id into eid;
      insert into public.expense_allocations (expense_id, household_id, member_id, amount, weight)
      select eid, %1$L, m.id, s.amount, 1
      from unnest(%5$L::bigint[]) with ordinality as s(amount, n)
      join public.household_members m on m.sort_order = s.n - 1 and m.household_id = %1$L;
      set constraints all immediate;
      set constraints all deferred;
    end $b$
  $q$, tests.h('Home One'), tests.category('Home One', p_category), p_amount, p_method, p_shares)
$$;

-- Run any SQL, then force deferred checks.
create function pg_temp.checked(p_sql text) returns text
language sql as $$
  select format('do $b$ begin %s; set constraints all immediate; set constraints all deferred; end $b$',
                p_sql)
$$;

create function pg_temp.rule(p_method text, p_col text, p_values bigint[]) returns text
language sql as $$
  select format($q$
    do $b$
    declare rid uuid;
    begin
      insert into public.recurring_expense_rules (household_id, recurring_expense_id,
                                                  effective_from, method)
      select household_id, id, '2026-11-01', %2$L from public.recurring_expenses
      returning id into rid;
      insert into public.recurring_expense_rule_shares (rule_id, household_id, member_id, %3$I)
      select rid, %1$L, m.id, v.val
      from unnest(%4$L::bigint[]) with ordinality as v(val, n)
      join public.household_members m on m.sort_order = v.n - 1 and m.household_id = %1$L;
      set constraints all immediate;
      set constraints all deferred;
    end $b$
  $q$, tests.h('Home One'), p_method, p_col, p_values)
$$;
select tests.as('anis@one.test');
set local role authenticated;

select lives_ok(pg_temp.split(10000, '{3334,3333,3333}'),
  '৳100 split 33.34 / 33.33 / 33.33 is accepted');
select throws_like(pg_temp.split(10000, '{3333,3333,3333}'),
  'Shares add up to 9999 poisha but the expense is 10000 poisha',
  'shares one poisha short are rejected');
select throws_like(pg_temp.split(10000, '{5000,5000,5000}'),
  'Shares add up to 15000%', 'shares that add up to too much are rejected');
select throws_like(pg_temp.checked(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 10000, '2026-11-18', 'fund', '2026-11-18', 'equal')$$,
         tests.h('Home One'), tests.category('Home One', 'Cleaning'))),
  'Shares add up to 0 poisha%', 'an equal-split expense without any shares is rejected');
select throws_like(pg_temp.split(9000, '{3000,3000,3000}', 'Groceries', 'meal_pool'),
  'This expense is shared at month end%', 'a meal-pool expense cannot carry its own shares');

-- Methods must fit the category ---------------------------------------------------

select throws_like(pg_temp.split(150000, '{50000,50000,50000}', 'Electricity', 'equal'),
  'Electricity is always split equally%', 'electricity cannot use a per-expense split');
select throws_like(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 10000, '2026-11-18', 'fund', '2026-11-18', 'period_equal')$$,
         tests.h('Home One'), tests.category('Home One', 'Groceries')),
  'Electricity is always split equally%', 'only electricity uses the monthly equal split');
select throws_like(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 10000, '2026-11-18', 'fund', '2026-11-18', 'meal_pool')$$,
         tests.h('Home One'), tests.category('Home One', 'Repairs')),
  'The Repairs category is not part of the meal pool',
  'repairs do not go into the meal pool unless an admin adds the category');
select lives_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_by_member_id, paid_on, allocation_method)
          values (%L, %L, 100000, '2026-11-18', 'member', %L, '2026-11-18', 'period_equal')$$,
         tests.h('Home One'), tests.category('Home One', 'Electricity'), tests.member('anis@one.test')),
  'an electricity recharge paid by a resident is accepted');
select throws_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method, needs_allocation)
          values (%L, %L, 10000, '2026-11-18', 'fund', '2026-11-18', 'fixed_amount', true)$$,
         tests.h('Home One'), tests.category('Home One', 'Cleaning')),
  '23514', null, 'only a recurring bill may be marked "needs a new split"');
select throws_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 0, '2026-11-18', 'fund', '2026-11-18', 'meal_pool')$$,
         tests.h('Home One'), tests.category('Home One', 'Groceries')),
  '23514', null, 'a zero amount is rejected');
select throws_ok(
  format($$insert into public.expenses (household_id, category_id, amount, expense_date,
            payer_type, paid_on, allocation_method)
          values (%L, %L, 200000000000, '2026-11-18', 'fund', '2026-11-18', 'meal_pool')$$,
         tests.h('Home One'), tests.category('Home One', 'Groceries')),
  '23514', null, 'an absurdly large amount (over ৳1 billion) is rejected');

-- Editing and voiding --------------------------------------------------------------

select tests.as('bina@one.test');
with u as (update public.expenses set description = 'mine now' returning 1)
select is(count(*)::int, 0, 'a member cannot edit an expense someone else added') from u;

select tests.as('anis@one.test');
select lives_ok(
  $$update public.expenses set voided_at = now(), void_reason = 'entered twice'
    where amount = 100000$$,
  'the person who added an expense can void it');
select is(
  (select voided_by from public.expenses where amount = 100000), tests.uid('anis@one.test'),
  'the database records who voided it');
select throws_like(
  $$update public.expenses set amount = 5 where amount = 100000$$,
  'A voided expense cannot be changed', 'a voided expense is frozen');

-- Recurring bill rules ---------------------------------------------------------------

insert into public.recurring_expenses (household_id, category_id, name, expected_amount, due_day)
values (tests.h('Home One'), tests.category('Home One', 'Rent'), 'Rent', 1500000, 7);


select throws_like(pg_temp.rule('percentage', 'basis_points', '{4000,3000,2000}'),
  'Percentages must add up to exactly 100% (they add up to 90.00%)',
  'percentages totalling 90% are rejected');
select throws_like(pg_temp.rule('fixed_amount', 'amount', '{600000,450000,400000}'),
  'Fixed shares add up to 1450000 poisha but the bill is 1500000 poisha',
  'fixed rent shares that miss the bill amount are rejected');
select lives_ok(pg_temp.rule('fixed_amount', 'amount', '{600000,450000,450000}'),
  'rent split ৳6 000 / ৳4 500 / ৳4 500 is accepted');
select throws_like(pg_temp.checked(
  $$update public.recurring_expense_rule_shares set amount = 500000
    where amount = 600000$$),
  'Fixed shares add up to 1400000%', 'editing one share so the total breaks is rejected');

select tests.as('bina@one.test');
with u as (update public.recurring_expense_rule_shares set amount = 0 returning 1)
select is(count(*)::int, 0, 'a member cannot change rent shares') from u;

select * from finish();
rollback;
