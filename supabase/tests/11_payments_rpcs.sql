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
  'Anis undid ৳10,000 from Bina into the fund (bKash): counted twice', 'and says why');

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

-- Editing a payment that is still waiting ------------------------------------
select tests.as('chandra@one.test');
select public.record_payment(tests.h('Home One'), 'settlement', 5000, '2026-11-10', 'cash',
  p_from => tests.member('chandra@one.test'), p_to => tests.member('bina@one.test')) as pay \gset
select lives_ok(format($$select public.edit_payment(%L, 6000, '2026-11-08', 'cash', null, 'groceries')$$, :'pay'),
  'Chandra fixes the date and amount of her waiting payment');
select is(
  (select amount || ' ' || paid_on || ' ' || status || ' ' || description from public.payments where id = :'pay'),
  '6000 2026-11-08 pending groceries', 'the payment changes and still waits for Bina');
select is(
  (select summary from public.activity_logs where entity_type = 'payments' order by id desc limit 1),
  'Chandra changed ৳50 from Chandra to Bina (cash): date 10 Nov → 8 Nov, amount ৳50 → ৳60, note',
  'logged in words, with the before and after');
select is(
  (select (before ->> 'paid_on') || ' → ' || (after ->> 'paid_on') from public.activity_logs
   where entity_type = 'payments' order by id desc limit 1),
  '2026-11-10 → 2026-11-08', 'and the full before/after is kept');
select throws_like(format($$select public.edit_payment(%L, 6000, '2099-01-01', 'cash')$$, :'pay'),
  'The date can''t be in the future.', 'not to a future date');

select tests.as('bina@one.test');
select throws_ok(format($$select public.edit_payment(%L, 1, '2026-11-08', 'cash')$$, :'pay'),
  '42501', null, 'Bina can''t edit a payment Chandra recorded');
select lives_ok(format($$select public.decide_payment(%L, true)$$, :'pay'), 'Bina confirms it');

-- Fixing a confirmed payment --------------------------------------------------
select tests.as('chandra@one.test');
select throws_like(format($$select public.edit_payment(%L, 6000, '2026-11-09', 'cash')$$, :'pay'),
  'Only a payment waiting to be confirmed can be edited%', 'a confirmed payment can''t be edited');
select throws_like(
  format($$select public.correct_payment(%L, 6000, '2026-11-08', 'cash', null, 'groceries')$$, :'pay'),
  'Nothing was changed.', 'fixing needs an actual change');
select public.correct_payment(:'pay', 6000, '2026-11-09', 'cash', null, 'groceries') as fixed \gset
select is(
  (select status::text || ' ' || description from public.payments where reversal_of_id = :'pay'),
  'confirmed Undo: fixed date 8 Nov → 9 Nov',
  'the old payment is undone, and the payback counts at once (it comes back to Chandra)');
select is(
  (select kind || ' ' || amount || ' ' || paid_on || ' ' || status from public.payments where id = :'fixed'),
  'settlement 6000 2026-11-09 pending', 'the corrected payment waits for Bina like any new payment');
select throws_ok(format($$select public.correct_payment(%L, 7000, '2026-11-09', 'cash')$$, :'pay'),
  '23505', null, 'an undone payment can''t be fixed twice');
select throws_like(
  format($$select public.correct_payment((select id from public.payments where reversal_of_id = %L), 1, '2026-11-09', 'cash')$$, :'pay'),
  'This is an undo of another payment%', 'a payback itself isn''t fixed this way');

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
