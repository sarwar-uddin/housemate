begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('bina@one.test');
set local role authenticated;

-- Bina pays in; Anis is the Manager
select public.record_payment(tests.h('Home One'), 'contribution', 500000, '2026-11-02', 'bkash',
  p_from => tests.member('bina@one.test')) as dep \gset
select is((select count(*)::int from public.notifications), 0, 'Bina sees no notification for her own action');

select tests.as('anis@one.test');
select is(
  (select title || ': ' || body from public.notifications),
  'A deposit to confirm: ৳5,000 from Bina into the fund (bKash)', 'the Manager is told there is a deposit to confirm');
select is((select data ->> 'href' from public.notifications), '/money/payments', 'with a link to where it''s confirmed');

select public.decide_payment(:'dep', false, 'not in the bKash account');
select tests.as('bina@one.test');
select is(
  (select title || ': ' || body from public.notifications order by created_at desc limit 1),
  'Payment not accepted: ৳5,000 from Bina into the fund (bKash): not in the bKash account', 'Bina hears it was rejected, and why');

-- preferences: Chandra turns off payment requests
select tests.as('chandra@one.test');
insert into public.notification_preferences (household_id, member_id, type, in_app)
values (tests.h('Home One'), tests.member('chandra@one.test'), 'payment_to_confirm', false);
select tests.as('bina@one.test');
select public.record_payment(tests.h('Home One'), 'settlement', 10000, '2026-11-02', 'cash',
  p_from => tests.member('bina@one.test'), p_to => tests.member('chandra@one.test'));
select tests.as('chandra@one.test');
select is((select count(*)::int from public.notifications), 0, 'someone who turned a type off doesn''t get it');

-- nobody can read anyone else's notifications, or write their own
select tests.as('xena@two.test');
select is((select count(*)::int from public.notifications), 0, 'another household sees none');
select throws_ok(
  format($$insert into public.notifications (household_id, member_id, type, title) values (%L, %L, 'month_review', 'x')$$,
         tests.h('Home Two'), tests.member('xena@two.test')),
  '42501', null, 'notifications can''t be written by clients');

-- marking read is allowed, nothing else
select tests.as('anis@one.test');
select lives_ok($$update public.notifications set read_at = now()$$, 'you can mark yours as read');
select throws_ok($$update public.notifications set title = 'changed'$$, '42501', null, 'but not change them');

-- month review tells everyone else
select public.set_period_review(tests.h('Home One'), '2025-01-01', true);
select tests.as('chandra@one.test');
select is(
  (select title from public.notifications where type = 'month_review'),
  'January 2025 is being closed', 'starting a review tells the household');

select * from finish();
rollback;
