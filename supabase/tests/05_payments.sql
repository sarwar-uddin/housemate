begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('bina@one.test');
set local role authenticated;

-- Bina pays Chandra ৳500 by bKash, and tries to mark it confirmed herself.
insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on,
                             method, reference, status)
values (tests.h('Home One'), 'settlement', tests.member('bina@one.test'),
        tests.member('chandra@one.test'), 50000, '2026-11-18', 'bkash', 'TXN123', 'confirmed');

select is((select status::text from public.payments), 'pending',
  'a new payment always starts as pending, whatever the client sends');

select lives_ok($$update public.payments set amount = 55000, reference = 'TXN124'$$,
  'the sender can fix a typo while the payment is pending');
select throws_ok($$update public.payments set status = 'confirmed'$$, '42501', null,
  'the sender cannot confirm her own payment');

select tests.as('chandra@one.test');
select throws_ok($$update public.payments set amount = 1$$, '42501', null,
  'the recipient cannot edit someone else''s pending payment');
select throws_ok($$update public.payments set status = 'confirmed', amount = 1$$, '23514', null,
  'confirming cannot change the amount at the same time');
select throws_ok($$update public.payments set status = 'rejected'$$, '23514', null,
  'rejecting needs a reason');
select lives_ok($$update public.payments set status = 'confirmed'$$,
  'the recipient confirms the payment');
select is((select decided_by from public.payments), tests.uid('chandra@one.test'),
  'the database records who confirmed it');

select throws_like($$update public.payments set amount = 1$$,
  'A confirmed payment cannot be changed. Record a reversal instead.',
  'a confirmed payment is frozen');
select throws_like($$update public.payments set status = 'pending'$$,
  'A confirmed payment cannot be changed%', 'a confirmed payment cannot be un-confirmed');
select throws_ok($$delete from public.payments$$, '42501', null, 'payments can never be deleted');

-- Who may record what ---------------------------------------------------------

select throws_like(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method) values (%L, 'settlement', %L, %L, 100, '2026-11-18', 'cash')$$,
         tests.h('Home One'), tests.member('anis@one.test'), tests.member('bina@one.test')),
  'You can only record payments you sent or received',
  'Chandra cannot record a payment between Anis and Bina');
select throws_ok(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method) values (%L, 'settlement', %L, %L, 100, '2026-11-18', 'cash')$$,
         tests.h('Home One'), tests.member('chandra@one.test'), tests.member('chandra@one.test')),
  '23514', null, 'nobody can pay themselves');

-- Reversals -------------------------------------------------------------------

select id as settlement_id from public.payments \gset
select throws_like(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method, reversal_of_id) values (%L, 'settlement', %L, %L, 55000, '2026-11-19',
            'bkash', %L)$$,
         tests.h('Home One'), tests.member('bina@one.test'), tests.member('chandra@one.test'),
         :'settlement_id'),
  'A reversal must be the same amount in the opposite direction',
  'a reversal in the same direction is rejected');
select throws_like(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method, reversal_of_id) values (%L, 'settlement', %L, %L, 100, '2026-11-19',
            'bkash', %L)$$,
         tests.h('Home One'), tests.member('chandra@one.test'), tests.member('bina@one.test'),
         :'settlement_id'),
  'A reversal must be the same amount%', 'a reversal for a different amount is rejected');
select lives_ok(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method, description, reversal_of_id) values (%L, 'settlement', %L, %L, 55000,
            '2026-11-19', 'bkash', 'Sent to the wrong person', %L)$$,
         tests.h('Home One'), tests.member('chandra@one.test'), tests.member('bina@one.test'),
         :'settlement_id'),
  'Chandra reverses the payment by sending the same amount back');
select throws_ok(
  format($$insert into public.payments (household_id, kind, from_member_id, to_member_id, amount,
            paid_on, method, reversal_of_id) values (%L, 'settlement', %L, %L, 55000,
            '2026-11-19', 'bkash', %L)$$,
         tests.h('Home One'), tests.member('chandra@one.test'), tests.member('bina@one.test'),
         :'settlement_id'),
  '23505', null, 'a payment can only be reversed once');

-- Contributions to the fund: confirmed by the Manager (or an admin) ----------

select tests.as('bina@one.test');
insert into public.payments (household_id, kind, from_member_id, amount, paid_on, method)
values (tests.h('Home One'), 'contribution', tests.member('bina@one.test'), 1000000,
        '2026-11-02', 'cash');
select throws_ok($$update public.payments set status = 'confirmed' where kind = 'contribution'$$,
  '42501', null, 'a resident cannot confirm her own deposit into the fund');

select tests.as('chandra@one.test');
select throws_ok($$update public.payments set status = 'confirmed' where kind = 'contribution'$$,
  '42501', null, 'another resident who is not the Manager cannot confirm a deposit either');

select tests.as('anis@one.test');
select lives_ok(
  $$update public.payments set status = 'rejected', rejection_reason = 'Not received yet'
    where kind = 'contribution'$$,
  'the Manager can reject a deposit, with a reason');

-- The Manager role moves to Chandra; Anis stays admin
update public.households set fund_keeper_member_id = tests.member('chandra@one.test');
select tests.as('bina@one.test');
insert into public.payments (household_id, kind, from_member_id, amount, paid_on, method)
values (tests.h('Home One'), 'contribution', tests.member('bina@one.test'), 1000000,
        '2026-11-03', 'bkash');
select tests.as('chandra@one.test');
select lives_ok(
  $$update public.payments set status = 'confirmed'
    where kind = 'contribution' and status = 'pending'$$,
  'the new Manager confirms the deposit');

-- Fund payouts: the recipient confirms receiving the cash
insert into public.payments (household_id, kind, to_member_id, amount, paid_on, method)
values (tests.h('Home One'), 'fund_payout', tests.member('bina@one.test'), 20000,
        '2026-11-30', 'cash');
select throws_ok($$update public.payments set status = 'confirmed' where kind = 'fund_payout'$$,
  '42501', null, 'the Manager cannot confirm a payout on the recipient''s behalf');
select tests.as('bina@one.test');
select lives_ok($$update public.payments set status = 'confirmed' where kind = 'fund_payout'$$,
  'the recipient confirms she got the payout');

-- Monthly deposits are set by the Manager ------------------------------------

select throws_ok(
  format($$insert into public.deposit_targets (period_id, household_id, member_id, amount, due_date)
          select id, household_id, %L, 1, '2026-11-05' from public.accounting_periods$$,
         tests.member('bina@one.test')),
  '42501', null, 'a resident cannot set her own deposit');
select tests.as('chandra@one.test');
select lives_ok(
  format($$insert into public.deposit_targets (period_id, household_id, member_id, amount, due_date)
          select id, household_id, %L, 1200000, '2026-11-05' from public.accounting_periods$$,
         tests.member('bina@one.test')),
  'the Manager sets Bina''s November deposit to ৳12 000');

select * from finish();
rollback;
