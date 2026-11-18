begin;
\ir _helpers.psql
select * from no_plan();

-- The sign-up hook ------------------------------------------------------------

select is(
  private.hook_before_user_created('{"user":{"email":"random@example.com"}}') -> 'error' ->> 'http_code',
  '403', 'sign-up hook rejects an email nobody invited');
select is(
  private.hook_before_user_created('{"user":{}}') -> 'error' ->> 'http_code',
  '403', 'sign-up hook rejects a sign-up without an email');
select is(
  private.hook_before_user_created('{"user":{"email":"anis@one.test"}}'),
  '{}'::jsonb, 'sign-up hook allows an app creator');

select tests.as('anis@one.test');
select public.invite_member(tests.h('Home One'), 'Dina', 'dina@one.test');
select tests.as_postgres();
select is(
  private.hook_before_user_created('{"user":{"email":"Dina@One.TEST "}}'),
  '{}'::jsonb, 'sign-up hook allows an invited email, ignoring case and spaces');

update public.invitations set revoked_at = now() where email = 'dina@one.test';
select is(
  private.hook_before_user_created('{"user":{"email":"dina@one.test"}}') -> 'error' ->> 'http_code',
  '403', 'a revoked invitation no longer allows sign-up');

select tests.as('anis@one.test');
select public.invite_member(tests.h('Home One'), 'Emon', 'emon@one.test');
select tests.as_postgres();
update public.invitations set expires_at = now() - interval '1 minute' where email = 'emon@one.test';
select is(
  private.hook_before_user_created('{"user":{"email":"emon@one.test"}}') -> 'error' ->> 'http_code',
  '403', 'an expired invitation no longer allows sign-up');

-- Invitations -----------------------------------------------------------------

select is(
  (select status::text from public.household_members where id = tests.member('bina@one.test')),
  'active', 'accepting an invitation makes the person an active member');
select is(
  (select count(*)::int from public.period_members where household_id = tests.h('Home One')), 0,
  'no periods exist yet, so nobody was added to one');

select tests.as('anis@one.test');
select public.invite_member(tests.h('Home One'), 'Faria', 'faria@one.test') as faria_inv \gset
select tests.as('stranger@nowhere.test');
set local role authenticated;

select throws_ok(
  format('select public.accept_invitation(%L)', :'faria_inv'), '42501', null,
  'someone cannot accept an invitation sent to a different email');
select throws_ok(
  $$select public.create_household('Mine', 'Me')$$, '42501', null,
  'a signed-in stranger cannot create a household');

-- A stranger sees nothing ------------------------------------------------------

select is((select count(*)::int from public.households), 0, 'stranger sees no households');
select is((select count(*)::int from public.household_members), 0, 'stranger sees no members');
select is((select count(*)::int from public.expense_categories), 0, 'stranger sees no categories');
select is((select count(*)::int from public.invitations), 0, 'stranger sees no invitations');
select is((select count(*)::int from public.activity_logs), 0, 'stranger sees no activity');
select is((select count(*)::int from public.profiles where id <> tests.uid('stranger@nowhere.test')),
  0, 'stranger sees no one else''s profile');

-- Members cannot invite --------------------------------------------------------

select tests.as('bina@one.test');
select throws_ok(
  format('select public.invite_member(%L, %L, %L)', tests.h('Home One'), 'Gopal', 'gopal@x.test'),
  '42501', null, 'a member who is not an admin cannot invite people');

-- Anonymous visitors get no access at all --------------------------------------

reset role;
select tests.as_postgres();
set local role anon;
select throws_ok('select count(*) from public.households', '42501', null,
  'anonymous visitors cannot read households');
select throws_ok('select count(*) from public.expenses', '42501', null,
  'anonymous visitors cannot read expenses');
select throws_ok($$select public.create_household('x', 'y')$$, '42501', null,
  'anonymous visitors cannot call create_household');

select * from finish();
rollback;
