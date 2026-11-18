-- Lets the app ask "may this account create a household?" without exposing the
-- app_creators list itself.
create function public.can_create_household() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_creators c where c.email = private.my_email())
$$;

revoke all on function public.can_create_household() from public, anon;
grant execute on function public.can_create_household() to authenticated;

-- Invitations waiting for the signed-in person, with the household's name
-- (which they can't read through RLS until they join).
create function public.my_invitations()
returns table (id uuid, household_name text, invited_as text, invited_by text,
               expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, h.name, m.display_name, coalesce(p.display_name, 'An admin'), i.expires_at
  from public.invitations i
  join public.households h on h.id = i.household_id
  join public.household_members m on m.id = i.member_id
  left join public.profiles p on p.id = i.created_by
  where i.email = private.my_email()
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.created_at
$$;

-- Cancel an invitation and retire its placeholder member in one step.
create function public.revoke_invitation(p_invitation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
begin
  select * into inv from public.invitations where id = p_invitation_id for update;
  if not found or not private.is_admin(inv.household_id) then
    raise exception 'Only an admin can cancel invitations' using errcode = 'insufficient_privilege';
  end if;
  if inv.accepted_at is not null or inv.revoked_at is not null then
    raise exception 'This invitation is no longer pending' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s cancelled the invitation for %s',
    private.member_name(private.my_member_id(inv.household_id)), private.member_name(inv.member_id)), true);
  update public.invitations set revoked_at = now() where id = inv.id;
  update public.household_members set status = 'left', left_on = private.today_dhaka()
    where id = inv.member_id and status = 'invited';
  perform set_config('housemate.summary', '', true);
end $$;

-- The Manager can't leave or be removed until someone else is Manager.
create function private.keep_the_manager() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'active' and new.status <> 'active' and exists (
    select 1 from public.households h
    where h.id = old.household_id and h.fund_keeper_member_id = old.id
  ) then
    raise exception '% is the Manager. Choose a new Manager first.', old.display_name
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger household_members_keep_manager before update on public.household_members
  for each row execute function private.keep_the_manager();

revoke all on function public.my_invitations() from public, anon;
revoke all on function public.revoke_invitation(uuid) from public, anon;
grant execute on function public.my_invitations() to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
