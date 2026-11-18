begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('bina@one.test');
set local role authenticated;

select lives_ok(
  format($$select public.set_meal_entry(%L, %L, '2026-11-17', 2::smallint, 1::smallint)$$,
         tests.h('Home One'), tests.member('chandra@one.test')),
  'Bina logs Chandra''s meals for a day');
select is(
  (select personal || '+' || guests from public.meal_entries), '2+1', 'the counts are saved');
select is(
  (select summary from public.activity_logs where entity_type = 'meal_entries' order by id desc limit 1),
  'Bina set Chandra''s meals for 17 Nov: 2 + 1 guest', 'the log says who did what, in words');

select public.set_meal_entry(tests.h('Home One'), tests.member('chandra@one.test'),
  '2026-11-17', 3::smallint, 0::smallint);
select is((select count(*)::int from public.meal_entries), 1, 'a second change updates the same day');
select is(
  (select summary from public.activity_logs where entity_type = 'meal_entries' order by id desc limit 1),
  'Bina set Chandra''s meals for 17 Nov: 3 (was 2 + 1 guest)', 'a correction shows the old value');

select public.set_meal_entry(tests.h('Home One'), tests.member('bina@one.test'),
  '2026-11-17', 0::smallint, 0::smallint);
select is(
  (select summary from public.activity_logs where entity_type = 'meal_entries' order by id desc limit 1),
  'Bina set their own meals for 17 Nov: 0', 'recording zero is a real record');

select count(*)::int as logs_before from public.activity_logs \gset
select public.set_meal_entry(tests.h('Home One'), tests.member('bina@one.test'),
  '2026-11-17', 0::smallint, 0::smallint);
select is((select count(*)::int from public.activity_logs), :logs_before,
  'saving the same numbers again logs nothing');

select public.clear_meal_entry(tests.member('chandra@one.test'), '2026-11-17');
select is(
  (select count(*)::int from public.meal_entries where member_id = tests.member('chandra@one.test')),
  0, 'clearing makes the day "not recorded" again');
select is(
  (select summary from public.activity_logs where entity_type = 'meal_entries' order by id desc limit 1),
  'Bina cleared Chandra''s meals for 17 Nov (was 3)', 'and the log keeps what it was');

select throws_ok(
  format($$select public.set_meal_entry(%L, %L, '2026-11-18', 21::smallint, 0::smallint)$$,
         tests.h('Home One'), tests.member('bina@one.test')),
  '23514', null, 'more than 20 meals in a day is refused');

select tests.as('xena@two.test');
select throws_ok(
  format($$select public.set_meal_entry(%L, %L, '2026-11-18', 1::smallint, 0::smallint)$$,
         tests.h('Home One'), tests.member('bina@one.test')),
  '42501', null, 'another household cannot log meals here');
select lives_ok(
  format($$select public.clear_meal_entry(%L, '2026-11-17')$$, tests.member('bina@one.test')),
  'clearing someone else''s household''s entry does nothing (it is invisible)');
select tests.as('bina@one.test');
select is(
  (select count(*)::int from public.meal_entries where member_id = tests.member('bina@one.test')),
  1, 'Bina''s entry is untouched');

reset role;
update public.accounting_periods set status = 'finalized', finalized_at = now();
set local role authenticated;
select throws_like(
  format($$select public.set_meal_entry(%L, %L, '2026-11-17', 5::smallint, 0::smallint)$$,
         tests.h('Home One'), tests.member('bina@one.test')),
  'November 2026 is finalized%', 'a finalized month cannot be changed');

select * from finish();
rollback;
