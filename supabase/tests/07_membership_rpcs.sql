begin;
\ir _helpers.psql
select * from no_plan();

select tests.as('anis@one.test');
set local role authenticated;

select is(public.can_create_household(), true, 'an app creator may create a household');
select public.invite_member(tests.h('Home One'), 'Dina', 'dina@one.test') as dina_inv \gset

select tests.as('bina@one.test');
select is(public.can_create_household(), false, 'an ordinary member may not');
select is((select count(*)::int from public.my_invitations()), 0,
  'Bina has no invitations waiting');
select throws_ok(format('select public.revoke_invitation(%L)', :'dina_inv'), '42501', null,
  'a member cannot cancel an invitation');

reset role;
select tests.new_user('dina@one.test');
set local role authenticated;
select tests.as('dina@one.test');
select is((select household_name || ' / ' || invited_as || ' / ' || invited_by
           from public.my_invitations()),
  'Home One / Dina / Anis', 'Dina sees the household name and who invited her before joining');
select is((select count(*)::int from public.households), 0,
  'but she still cannot read the household itself until she joins');

select tests.as('anis@one.test');
select lives_ok(format('select public.revoke_invitation(%L)', :'dina_inv'),
  'the admin cancels Dina''s invitation');
select is((select status::text from public.household_members where display_name = 'Dina'),
  'left', 'the placeholder member is retired');
select throws_ok(format('select public.revoke_invitation(%L)', :'dina_inv'), '23514', null,
  'an invitation cannot be cancelled twice');

select tests.as('dina@one.test');
select is((select count(*)::int from public.my_invitations()), 0,
  'a cancelled invitation no longer shows');
select throws_ok(format('select public.accept_invitation(%L)', :'dina_inv'), '42501', null,
  'and cannot be accepted');

-- The Manager can't leave until someone else is Manager
select tests.as('anis@one.test');
update public.household_members set role = 'admin' where id = tests.member('bina@one.test');
select throws_like(
  format($$update public.household_members set status = 'left', left_on = '2026-11-19'
          where id = %L$$, tests.member('anis@one.test')),
  'Anis is the Manager. Choose a new Manager first.', 'the Manager cannot be removed');
update public.households set fund_keeper_member_id = tests.member('bina@one.test');
select lives_ok(
  format($$update public.household_members set status = 'left', left_on = '2026-11-19'
          where id = %L$$, tests.member('chandra@one.test')),
  'someone who is not the Manager can be removed');

select * from finish();
rollback;
