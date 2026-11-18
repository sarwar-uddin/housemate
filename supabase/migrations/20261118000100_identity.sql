-- Identity, households, membership, invite-only access.
--
-- Conventions for every migration in this project:
--   * money is bigint poisha (৳1 = 100), never numeric/float
--   * every household-owned row carries household_id, and references to members,
--     categories or periods use composite (household_id, id) foreign keys, so a row
--     can never point at another household's data even by mistake
--   * helper functions that RLS policies call live in the `private` schema, which
--     the API does not expose

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- "Today" in the household's timezone. Everything is Asia/Dhaka for now.
create function private.today_dhaka() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Dhaka')::date
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create type public.member_role as enum ('admin', 'member');
create type public.member_status as enum ('invited', 'active', 'left');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- People allowed to sign up without an invitation and to create a household.
-- Filled in by hand (SQL), never through the app.
create table public.app_creators (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  note text,
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  timezone text not null default 'Asia/Dhaka',
  currency char(3) not null default 'BDT',
  uses_fund boolean not null default true,
  -- The "Manager": keeps the fund, sets monthly deposits, confirms contributions.
  fund_keeper_member_id uuid,
  deposit_due_day smallint not null default 5 check (deposit_due_day between 1 and 28),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete restrict,
  -- null until the person accepts their invitation
  user_id uuid references auth.users (id),
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  role public.member_role not null default 'member',
  status public.member_status not null default 'invited',
  joined_on date,
  left_on date,
  -- Fixed order; breaks rounding ties deterministically. Never reused.
  sort_order smallint not null check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, user_id),
  unique (household_id, sort_order),
  unique (household_id, id),
  check (status <> 'invited' or user_id is null),
  check (status <> 'active' or (user_id is not null and joined_on is not null)),
  check (status <> 'left' or left_on is not null)
);

alter table public.households
  add constraint households_fund_keeper_fk
  foreign key (id, fund_keeper_member_id)
  references public.household_members (household_id, id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  member_id uuid not null,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  revoked_at timestamptz,
  foreign key (household_id, member_id) references public.household_members (household_id, id),
  check ((accepted_at is null) = (accepted_by is null))
);

create unique index invitations_one_pending_per_email
  on public.invitations (household_id, email)
  where accepted_at is null and revoked_at is null;
create index invitations_email on public.invitations (email);
create index household_members_user on public.household_members (user_id);

create trigger profiles_updated before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger households_updated before update on public.households
  for each row execute function private.set_updated_at();
create trigger household_members_updated before update on public.household_members
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membership helpers used by RLS (security definer: they read household_members
-- without recursing into its own policies)
-- ---------------------------------------------------------------------------

create function private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;

create function private.my_member_id(hid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.household_members m
  where m.household_id = hid and m.user_id = (select auth.uid()) and m.status = 'active'
$$;

create function private.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid()) and m.status = 'active'
  )
$$;

create function private.is_admin(hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'admin'
  )
$$;

create function private.is_manager(hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.households h
    join public.household_members m on m.id = h.fund_keeper_member_id
    where h.id = hid and m.user_id = (select auth.uid()) and m.status = 'active'
  )
$$;

-- Does the signed-in user share any household with this user? (for profiles)
create function private.shares_household(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members a
    join public.household_members b on b.household_id = a.household_id
    where a.user_id = (select auth.uid()) and a.status = 'active'
      and b.user_id = other
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- A household must always keep at least one active admin.
create function private.keep_an_admin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.role = 'admin' and old.status = 'active'
     and (new.role <> 'admin' or new.status <> 'active')
     and not exists (
       select 1 from public.household_members m
       where m.household_id = old.household_id and m.id <> old.id
         and m.role = 'admin' and m.status = 'active'
     ) then
    raise exception 'A household needs at least one admin. Make someone else admin first.'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger household_members_keep_admin before update on public.household_members
  for each row execute function private.keep_an_admin();

-- ---------------------------------------------------------------------------
-- Invite-only sign-up
-- ---------------------------------------------------------------------------

-- Supabase Auth calls this before creating any new account (configured in
-- config.toml as the before_user_created hook). Only invited emails and
-- app_creators may get an account at all.
create function private.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if e <> '' and (
    exists (select 1 from public.app_creators c where c.email = e)
    or exists (
      select 1 from public.invitations i
      where i.email = e and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > now()
    )
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Housemate is invite-only. Ask your household admin to invite this Google account.'
  ));
end $$;

revoke execute on function private.hook_before_user_created(jsonb) from authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Every new account gets a profile, named from Google's full name if present.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(new.email, 'Resident'), '@', 1)
    ), 80)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.create_profile();
