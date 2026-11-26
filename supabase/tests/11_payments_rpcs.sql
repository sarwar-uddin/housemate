begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('bina@one.test');
set local role authenticated;

select public.record_payment(tests.h('Home One'), 'contribution', 1000000, '2026-11-02', 'bkash',
  p_from => tests.member('bina@one.test'), p_reference => 'TRX9') as dep \gset
select is(
  (select summary from public.activity_logs where entity_type = 'payments' order by id desc limit 1),
  'Bina recorded ৳10,000 from Bina into the fund (bKash), waiting to be confirmed', 'recorded and logged in words');
select is((select count(*)::int from public.activity_logs where entity_type = 'payments'), 1, 'one log line, no extra');

select throws_like(format($$select public.decide_payment(%L, false, ' ')$$, :'dep'),
  'Please say why you are rejecting it', 'rejecting needs a reason');

select tests.as('anis@one.test'); -- the Manager
select lives_ok(format($$select public.decide_payment(%L, true)$$, :'dep'), 'the Manager confirms the deposit');
select is(
  (select summary from public.activity_logs where entity_type = 'payments' order by id desc limit 1),
  'Anis confirmed ৳10,000 from Bina into the fund (bKash)', 'logged');

select public.reverse_payment(:'dep', 'counted twice') as rev \gset
select is(
  (select kind::text || ' ' || status::text || ' ' || amount from public.payments where id = :'rev'),
  'fund_payout pending 1000000', 'a reversal is the same amount going back, waiting to be confirmed');
select is(
  (select summary from public.activity_logs where entity_type = 'payments' order by id desc limit 1),
  'Anis reversed ৳10,000 from Bina into the fund (bKash): counted twice', 'and says why');

-- Bina rejects that reversal by mistake: the deposit can still be reversed.
select tests.as('bina@one.test');
select lives_ok(format($$select public.decide_payment(%L, false, 'oops')$$, :'rev'),
  'Bina rejects the reversal');
select public.reverse_payment(:'dep', 'counted twice') as rev2 \gset
select is(
  (select kind::text || ' ' || status::text from public.payments where id = :'rev2'),
  'fund_payout confirmed',
  'after a rejected reversal she can reverse it again, and her own undo needs no confirming');
select throws_ok(format($$select public.reverse_payment(%L, 'again')$$, :'dep'),
  '23505', null, 'but only one live reversal per payment');
select tests.as('anis@one.test');

select lives_ok(
  format($$select public.set_deposit_targets(%L, '2026-11-01', jsonb_build_array(
    jsonb_build_object('member_id', %L::uuid, 'amount', 1200000),
    jsonb_build_object('member_id', %L::uuid, 'amount', 900000)))$$,
    tests.h('Home One'), tests.member('anis@one.test'), tests.member('bina@one.test')),
  'the Manager sets November''s deposits');
select is((select due_date from public.deposit_targets limit 1), '2026-11-05'::date, 'due on the 5th');
select lives_ok(
  format($$select public.set_deposit_targets(%L, '2026-11-01', jsonb_build_array(
    jsonb_build_object('member_id', %L::uuid, 'amount', 1000000)))$$,
    tests.h('Home One'), tests.member('bina@one.test')),
  'and can change one later');
select is((select amount::bigint from public.deposit_targets where member_id = tests.member('bina@one.test')),
  1000000::bigint, 'the new amount replaces the old');

select tests.as('chandra@one.test');
select throws_ok(
  format($$select public.set_deposit_targets(%L, '2026-11-01', '[]'::jsonb)$$, tests.h('Home One')),
  '42501', null, 'other residents can''t set deposits');

select * from finish();
rollback;
