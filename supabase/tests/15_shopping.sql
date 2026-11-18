begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('anis@one.test');
set local role authenticated;

select public.add_shopping_item(tests.h('Home One'), 'Eggs', '2 dozen', null, tests.member('bina@one.test')) as eggs \gset
select public.add_shopping_item(tests.h('Home One'), 'Onions', '1 kg') as onions \gset
select is(
  (select summary from public.activity_logs where entity_type = 'shopping_items' order by id desc limit 1),
  'Anis added Onions (1 kg) to the to-buy list', 'adding is logged in words');

select tests.as('bina@one.test');
select is((select title || ' · ' || body from public.notifications), 'Please buy Eggs · 2 dozen',
  'Bina is told she''s been asked to buy eggs');

select public.mark_shopping_bought(tests.h('Home One'), array[:'eggs', :'onions']::uuid[]);
select is((select count(*)::int from public.shopping_items where status = 'bought' and bought_by_member_id = tests.member('bina@one.test')),
  2, 'both are marked bought by Bina');
select is(
  (select summary from public.activity_logs where entity_type = 'shopping_items' order by id desc limit 1),
  'Bina bought Eggs, Onions', 'one log line for the trip');

select public.add_shopping_item(tests.h('Home One'), 'Gas cylinder') as gas \gset
select public.remove_shopping_item(:'gas');
select is((select status::text from public.shopping_items where id = :'gas'), 'cancelled', 'removed items are kept as cancelled');

select tests.as('xena@two.test');
select is((select count(*)::int from public.shopping_items), 0, 'another household sees none of it');
select throws_ok(format($$select public.add_shopping_item(%L, 'Rice')$$, tests.h('Home One')), '42501', null,
  'and can''t add to it');

select * from finish();
rollback;
