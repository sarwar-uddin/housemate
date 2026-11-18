begin;
\ir _helpers.psql
select * from no_plan();

-- months safely in the past, whatever today is
\set jan '2025-01-01'
\set feb '2025-02-01'

select tests.as('anis@one.test');
set local role authenticated;

create function pg_temp.statement(fund_closing bigint, closings bigint[]) returns jsonb
language sql security definer as $$
  select jsonb_build_object(
    'engine_version', '1', 'inputs_digest', 'test', 'total_expenses', 0, 'meal_pool', 0, 'meal_units', 0,
    'electricity_total', 0, 'fund_cash_opening', 0, 'fund_cash_closing', fund_closing, 'unpaid_bills', 0,
    'lines', (select jsonb_agg(jsonb_build_object('member_id', m.id, 'opening', 0, 'fixed_share', 0,
                'electricity_share', 0, 'meal_units', 0, 'meal_share', 0, 'other_share', 0,
                'paid_expenses', 0, 'contributions', c, 'settlements_sent', 0, 'settlements_received', 0,
                'payouts_received', 0, 'closing', c))
              from unnest(closings) with ordinality as x(c, n)
              join public.household_members m on m.sort_order = x.n - 1 and m.household_id = tests.h('Home One')),
    'origins', '[]'::jsonb,
    'suggestions', '[]'::jsonb)
$$;

select public.set_period_review(tests.h('Home One'), :'jan', true);
select is((select status::text from public.accounting_periods where month = :'jan'), 'review', 'January is in review');
select revision as rev from public.accounting_periods where month = :'jan' \gset

select throws_ok(
  format($$select public.finalize_period(%L, %L, %s, pg_temp.statement(0, array[0,0,0]::bigint[]))$$,
         tests.h('Home One'), :'jan', :rev + 1),
  '40001', null, 'a stale preview (revision moved on) is refused');
select throws_like(
  format($$select public.finalize_period(%L, %L, %s, pg_temp.statement(100, array[0,0,0]::bigint[]))$$,
         tests.h('Home One'), :'jan', :rev),
  'The statement doesn''t reconcile%', 'a snapshot whose balances don''t match the fund is refused');
select is((select count(*)::int from public.period_statements), 0, '...and nothing was written');

select tests.as('bina@one.test');
select throws_ok(
  format($$select public.finalize_period(%L, %L, %s, pg_temp.statement(0, array[0,0,0]::bigint[]))$$,
         tests.h('Home One'), :'jan', :rev),
  '42501', null, 'only an admin finalizes');

select tests.as('anis@one.test');
select lives_ok(
  format($$select public.finalize_period(%L, %L, %s, pg_temp.statement(300, array[100,200,0]::bigint[]))$$,
         tests.h('Home One'), :'jan', :rev),
  'January is finalized');
select is((select status::text from public.accounting_periods where month = :'jan'), 'finalized', 'locked');
select is((select count(*)::int from public.period_statement_lines), 3, 'everyone''s line is in the snapshot');
select is(
  (select summary from public.activity_logs where entity_type = 'accounting_periods' order by id desc limit 1),
  'Anis finalized January 2025', 'logged');

select throws_like(
  format($$select public.set_period_review(%L, date_trunc('month', now())::date, true);
           select public.finalize_period(%L, date_trunc('month', now())::date, 0, pg_temp.statement(0, array[0,0,0]::bigint[]))$$,
         tests.h('Home One'), tests.h('Home One')),
  '%isn''t over yet', 'the current month can''t be finalized');

-- March before February: refused
select public.set_period_review(tests.h('Home One'), :'feb', true);
select public.set_period_review(tests.h('Home One'), '2025-03-01', true);
select throws_like(
  format($$select public.finalize_period(%L, '2025-03-01', (select revision from public.accounting_periods where month = '2025-03-01'),
           pg_temp.statement(0, array[0,0,0]::bigint[]))$$, tests.h('Home One')),
  'Finalize the earlier months first', 'months are closed in order');

-- Reopening
select throws_like(format($$select public.reopen_period(%L, %L, ' ')$$, tests.h('Home One'), :'jan'),
  'Please say why%', 'reopening needs a reason');
select lives_ok(format($$select public.reopen_period(%L, %L, 'Bina''s bKash deposit was missing')$$, tests.h('Home One'), :'jan'),
  'the admin reopens January');
select is((select status::text from public.accounting_periods where month = :'jan'), 'review', 'back in review');
select is((select count(*)::int from public.period_statements), 0, 'the snapshot is removed…');
select is(
  (select count(*)::int from public.activity_logs where entity_type = 'period_statement_lines' and action = 'delete'),
  3, '…but its old lines stay in the activity log');
select is(
  (select summary from public.activity_logs where entity_type = 'accounting_periods' order by id desc limit 1),
  'Anis reopened January 2025: Bina''s bKash deposit was missing', 'the reason is logged');

-- Filling in "no meals"
select is(public.fill_missing_meals(tests.h('Home One'), tests.member('bina@one.test'), '2025-02-01', '2025-02-05'), 5,
  'five unrecorded days are marked as no meals');
select is(public.fill_missing_meals(tests.h('Home One'), tests.member('bina@one.test'), '2025-02-01', '2025-02-05'), 0,
  'running it again changes nothing');
select is(
  (select summary from public.activity_logs where entity_type = 'meal_entries' and summary is not null order by id desc limit 1),
  'Anis marked 5 unrecorded days as no meals for Bina (1 Feb to 5 Feb)', 'one log line for the lot');
select tests.as('bina@one.test');
select throws_ok(
  format($$select public.fill_missing_meals(%L, %L, '2025-02-06', '2025-02-07')$$, tests.h('Home One'), tests.member('bina@one.test')),
  '42501', null, 'only an admin can fill in missing days');

select * from finish();
rollback;
