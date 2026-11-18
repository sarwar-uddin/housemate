begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('anis@one.test');
set local role authenticated;

select public.save_bill(tests.h('Home One'), null, tests.category('Home One', 'Rent'), 'Rent',
  1500000, 7::smallint, true, 'fixed_amount', '2026-11-01',
  jsonb_build_array(
    jsonb_build_object('member_id', tests.member('anis@one.test'), 'amount', 600000),
    jsonb_build_object('member_id', tests.member('bina@one.test'), 'amount', 450000),
    jsonb_build_object('member_id', tests.member('chandra@one.test'), 'amount', 450000))) as rent \gset

select is((select count(*)::int from public.recurring_expense_rule_shares), 3, 'the bill and its rule are saved');
select is(
  (select summary from public.activity_logs where entity_type = 'recurring_expenses' order by id desc limit 1),
  'Anis set up the Rent bill: ৳15,000, due on the 7th', 'with a readable log line');

-- the "adds up" checks run at the end of the transaction, as in the app
select throws_like(
  format($q$do $b$ begin perform public.save_bill(%L, %L, %L, 'Rent', 1500000, 7::smallint, true, 'percentage', '2026-12-01',
          jsonb_build_array(jsonb_build_object('member_id', %L::uuid, 'basis_points', 9000)));
          set constraints all immediate; set constraints all deferred; end $b$$q$,
         tests.h('Home One'), :'rent', tests.category('Home One', 'Rent'), tests.member('anis@one.test')),
  'Percentages must add up to exactly 100%', 'a rule that doesn''t add up is refused');

select lives_ok(
  format($$select public.record_bill(%L, 1500000, '2026-11-07', 'fund', 'fixed_amount', false,
          jsonb_build_array(
            jsonb_build_object('member_id', %L::uuid, 'amount', 600000, 'weight', 600000),
            jsonb_build_object('member_id', %L::uuid, 'amount', 450000, 'weight', 450000),
            jsonb_build_object('member_id', %L::uuid, 'amount', 450000, 'weight', 450000)),
          p_for_month => '2026-10-01')$$,
         :'rent', tests.member('anis@one.test'), tests.member('bina@one.test'), tests.member('chandra@one.test')),
  'October''s rent is recorded as paid in November');
select is(
  (select summary from public.activity_logs where entity_type = 'expenses' order by id desc limit 1),
  'Anis recorded Rent for October: ৳15,000 paid from the fund', 'logged in words');
select is((select due_date from public.expenses where recurring_expense_id = :'rent'), '2026-11-07'::date,
  'due on the 7th of the month it counts in');
select throws_ok(
  format($$select public.record_bill(%L, 1500000, '2026-11-08', 'fund', 'equal', false, '[]'::jsonb)$$, :'rent'),
  '23505', null, 'a bill can only be recorded once a month');

-- WiFi came in higher than expected: recorded, flagged, then re-split
select public.save_bill(tests.h('Home One'), null, tests.category('Home One', 'WiFi'), 'WiFi',
  120000, 10::smallint, true, 'fixed_amount', '2026-11-01',
  jsonb_build_array(
    jsonb_build_object('member_id', tests.member('anis@one.test'), 'amount', 60000),
    jsonb_build_object('member_id', tests.member('bina@one.test'), 'amount', 60000))) as wifi \gset
select public.record_bill(:'wifi', 130000, '2026-11-10', 'member', 'fixed_amount', true, '[]'::jsonb,
  p_paid_by => tests.member('bina@one.test')) as wifi_nov \gset
select is((select needs_allocation from public.expenses where id = :'wifi_nov'), true,
  'a fixed bill with a different amount is flagged for re-splitting');

select tests.as('bina@one.test');
select throws_ok(
  format($$select public.resplit_bill(%L, '[]'::jsonb)$$, :'wifi_nov'), '42501', null,
  'only an admin re-splits');
select throws_ok(
  format($$select public.save_bill(%L, null, %L, 'Maid', 300000, 1::smallint, true, 'equal', '2026-11-01', '[]'::jsonb)$$,
         tests.h('Home One'), tests.category('Home One', 'Maid')),
  '42501', null, 'only an admin sets up bills');

select tests.as('anis@one.test');
select lives_ok(
  format($$select public.resplit_bill(%L, jsonb_build_array(
            jsonb_build_object('member_id', %L::uuid, 'amount', 65000, 'weight', 65000),
            jsonb_build_object('member_id', %L::uuid, 'amount', 65000, 'weight', 65000)))$$,
         :'wifi_nov', tests.member('anis@one.test'), tests.member('bina@one.test')),
  'the admin re-splits ৳1 300 as ৳650 each');
select is((select needs_allocation from public.expenses where id = :'wifi_nov'), false, 'no longer flagged');

-- changing the rule from December doesn't touch November
select public.save_bill(tests.h('Home One'), :'rent', tests.category('Home One', 'Rent'), 'Rent',
  1500000, 7::smallint, true, 'equal', '2026-12-01', '[]'::jsonb);
select is((select count(*)::int from public.recurring_expense_rules where recurring_expense_id = :'rent'), 2,
  'a new rule from December sits beside November''s');
select is(
  (select array_agg(a.amount::bigint order by a.amount) from public.expense_allocations a
   join public.expenses e on e.id = a.expense_id where e.recurring_expense_id = :'rent'),
  array[450000, 450000, 600000]::bigint[], 'November''s recorded rent keeps its own shares');

select * from finish();
rollback;
