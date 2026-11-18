begin;
\ir _helpers.psql
select * from no_plan();

-- make the household "old" so yesterday counts
update public.households set created_at = '2025-01-01';

-- November 2025 deposits, due on the 5th
select tests.as('anis@one.test');
select public.set_deposit_targets(tests.h('Home One'), '2025-11-01', jsonb_build_array(
  jsonb_build_object('member_id', tests.member('bina@one.test'), 'amount', 900000),
  jsonb_build_object('member_id', tests.member('chandra@one.test'), 'amount', 900000)));
select tests.as('chandra@one.test');
select public.record_payment(tests.h('Home One'), 'contribution', 900000, '2025-11-02', 'cash',
  p_from => tests.member('chandra@one.test')) as dep \gset
select tests.as('anis@one.test');
select public.decide_payment(:'dep', true);
select tests.as_postgres();

select cmp_ok(public.run_daily_reminders('2025-11-03'), '>', 0, 'reminders are created');
select is(
  (select title || ': ' || body from public.notifications
   where type = 'deposit_due' and member_id = tests.member('bina@one.test')),
  'Your deposit is due: ৳9,000 still to put into the fund, due 5 Nov.', 'Bina is reminded two days before');
select is(
  (select count(*)::int from public.notifications where type = 'deposit_due' and member_id = tests.member('chandra@one.test')),
  0, 'Chandra has paid, so no reminder');
select is(
  (select count(*)::int from public.notifications where type = 'missing_meals'
     and household_id = tests.h('Home One') and data ->> 'href' = '/meals?date=2025-11-02'),
  3, 'everyone with no meals for yesterday is told');

select is(public.run_daily_reminders('2025-11-03'), 0, 'running it again the same day adds nothing');
select is(public.run_daily_reminders('2025-11-04') - 0 >= 0, true, 'the next day runs fine');
select is(
  (select count(*)::int from public.notifications where type = 'deposit_due' and member_id = tests.member('bina@one.test')),
  1, 'no deposit reminder on the 4th (not a reminder day)');
select public.run_daily_reminders('2025-11-08');
select is(
  (select title from public.notifications where type = 'deposit_due' and member_id = tests.member('bina@one.test')
     and data ->> 'key' like '%@2025-11-08'),
  'Your deposit is overdue', 'three days after the due date it says overdue');

-- phone delivery is queued only for people with a phone subscribed
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (tests.uid('bina@one.test'), 'https://push.example/abc', 'k', 'a');
select tests.as('chandra@one.test');
set local role authenticated;
select public.record_payment(tests.h('Home One'), 'settlement', 100, '2025-11-08', 'cash',
  p_from => tests.member('chandra@one.test'), p_to => tests.member('bina@one.test'));
reset role;
select tests.as_postgres();
select is(
  (select push_status::text from public.notifications where type = 'payment_to_confirm' and member_id = tests.member('bina@one.test')),
  'queued', 'Bina has a phone subscribed: queued for sending');
select is(
  (select push_status::text from public.notifications where type = 'payment_decided' limit 1),
  'none', 'without a phone, in-app only');

select tests.as('bina@one.test');
set local role authenticated;
select throws_ok($$select public.run_daily_reminders()$$, '42501', null, 'residents can''t run the reminder job');

select * from finish();
rollback;
