begin;
\ir _helpers.psql
select * from no_plan();

select is(private.taka(15000000), '৳1,50,000', 'taka formatting uses Bangladeshi grouping');
select is(private.taka(85050), '৳850.50', 'and shows poisha when there are some');
select is(private.taka(-48000), '−৳480', 'and a real minus sign');

select tests.as('bina@one.test');
set local role authenticated;

select public.create_expense(tests.h('Home One'), tests.category('Home One', 'Cleaning'),
  'Mop and soap', 30000, '2026-11-18', 'member', 'equal', p_paid_by => tests.member('bina@one.test'),
  p_shares => jsonb_build_array(
    jsonb_build_object('member_id', tests.member('anis@one.test'), 'amount', 10000, 'weight', 1),
    jsonb_build_object('member_id', tests.member('bina@one.test'), 'amount', 10000, 'weight', 1),
    jsonb_build_object('member_id', tests.member('chandra@one.test'), 'amount', 10000, 'weight', 1)))
  as mop \gset
set constraints all immediate;
set constraints all deferred;

select is((select count(*)::int from public.expense_allocations where expense_id = :'mop'), 3,
  'the expense and its three shares are saved together');
select is((select paid_on from public.expenses where id = :'mop'), '2026-11-18'::date,
  'paid on the expense date');
select is(
  (select summary from public.activity_logs where entity_type = 'expenses' order by id desc limit 1),
  'Bina added ৳300 for Mop and soap', 'one readable log line');
select is(
  (select count(*)::int from public.activity_logs where entity_type = 'expense_allocations' and summary is not null),
  0, 'shares are logged without repeating the sentence');

select throws_like(
  format($$select public.create_expense(%L, %L, 'Broom', 10000, '2026-11-18', 'fund', 'equal',
          '[{"member_id": "%s", "amount": 9000, "weight": 1}]'::jsonb);
          set constraints all immediate$$,
         tests.h('Home One'), tests.category('Home One', 'Cleaning'), tests.member('bina@one.test')),
  'Shares add up to 9000 poisha but the expense is 10000 poisha',
  'shares that don''t add up are refused, even through the function');

select lives_ok(
  format($$select public.create_expense(%L, %L, 'Bazar', 85000, '2026-11-18', 'fund', 'meal_pool',
          '[]'::jsonb)$$, tests.h('Home One'), tests.category('Home One', 'Groceries')),
  'groceries go into the meal pool with no shares of their own');
select lives_ok(
  format($$select public.create_expense(%L, %L, 'Recharge', 100000, '2026-11-18', 'member',
          'period_equal', '[]'::jsonb, %L, 'TOKEN-1234')$$,
         tests.h('Home One'), tests.category('Home One', 'Electricity'), tests.member('bina@one.test')),
  'an electricity recharge with its token number');

-- Editing --------------------------------------------------------------------

select lives_ok(
  format($$select public.update_expense(%L, %L, 'Mop and soap', 36000, '2026-11-18', 'member',
          'percentage', p_paid_by => %L, p_shares => jsonb_build_array(
            jsonb_build_object('member_id', %L::uuid, 'amount', 18000, 'weight', 5000),
            jsonb_build_object('member_id', %L::uuid, 'amount', 18000, 'weight', 5000)));
          set constraints all immediate; set constraints all deferred$$,
         :'mop', tests.category('Home One', 'Cleaning'), tests.member('bina@one.test'),
         tests.member('anis@one.test'), tests.member('bina@one.test')),
  'the person who added it can change the amount and the split');
select is((select count(*)::int from public.expense_allocations where expense_id = :'mop'), 2,
  'old shares are replaced, not added to');
select is(
  (select summary from public.activity_logs where entity_type = 'expenses' order by id desc limit 1),
  'Bina edited “Mop and soap”: ৳300 → ৳360', 'the edit is logged with the old and new amount');

select tests.as('chandra@one.test');
select throws_ok(
  format($$select public.update_expense(%L, %L, 'Mine', 1, '2026-11-18', 'fund', 'meal_pool',
          '[]'::jsonb)$$, :'mop', tests.category('Home One', 'Groceries')),
  '42501', null, 'someone else can''t change it');
select throws_ok(format($$select public.void_expense(%L, 'no')$$, :'mop'), '42501', null,
  'or void it');

-- Voiding --------------------------------------------------------------------

select tests.as('bina@one.test');
select throws_like(format($$select public.void_expense(%L, '  ')$$, :'mop'),
  'Please say why it is being voided', 'voiding needs a reason');
select lives_ok(format($$select public.void_expense(%L, 'entered twice')$$, :'mop'),
  'the person who added it voids it');
select is(
  (select summary from public.activity_logs where entity_type = 'expenses' order by id desc limit 1),
  'Bina voided “Mop and soap” (৳360): entered twice', 'and the log says why');
select is((select count(*)::int from public.expenses where id = :'mop'), 1,
  'a voided expense is kept, not deleted');
select throws_like(format($$select public.void_expense(%L, 'again')$$, :'mop'),
  'This expense is already voided', 'and stays as it is');
select throws_like(
  format($$select public.update_expense(%L, %L, 'x', 1, '2026-11-18', 'fund', 'meal_pool',
          '[]'::jsonb)$$, :'mop', tests.category('Home One', 'Groceries')),
  'A voided expense cannot be changed', 'a voided expense can''t be edited either');

select * from finish();
rollback;
