-- Notifications, push subscriptions and the append-only activity log.

create type public.push_status as enum ('none', 'queued', 'accepted', 'failed');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  member_id uuid not null,
  type text not null check (type in (
    'deposit_due', 'outstanding_balance', 'bill_due', 'missing_meals',
    'payment_to_confirm', 'month_review', 'item_assigned'
  )),
  title text not null check (length(title) <= 120),
  body text not null default '' check (length(body) <= 500),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- "accepted" = the push service took it. Browsers don't confirm display, so
  -- nothing in the app may claim a notification was delivered or seen.
  push_status public.push_status not null default 'none',
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);
create index notifications_member_unread on public.notifications (member_id, created_at desc);

create table public.notification_preferences (
  household_id uuid not null,
  member_id uuid not null,
  type text not null,
  in_app boolean not null default true,
  push boolean not null default false,
  frequency text not null default 'immediate' check (frequency in ('immediate', 'daily', 'off')),
  primary key (member_id, type),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  user_agent text check (length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failure_count integer not null default 0,
  disabled_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Activity log. Written only by the audit trigger (security definer), never by
-- clients; no one can update or delete a row, not even the table owner.
-- ---------------------------------------------------------------------------

create table public.activity_logs (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id),
  actor_user_id uuid references auth.users (id),
  actor_member_id uuid,
  action text not null, -- insert | update | delete
  entity_type text not null, -- table name
  entity_id uuid,
  period_id uuid,
  -- optional sentence set by the app for this transaction:
  --   select set_config('housemate.summary', 'Rahim corrected 17 Nov meals', true)
  summary text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index activity_logs_household_time on public.activity_logs (household_id, created_at desc);
create index activity_logs_entity on public.activity_logs (entity_type, entity_id);

create function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% rows cannot be changed or deleted', tg_table_name
    using errcode = 'insufficient_privilege';
end $$;

create trigger activity_logs_append_only before update or delete on public.activity_logs
  for each row execute function private.forbid_change();
create trigger activity_logs_no_truncate before truncate on public.activity_logs
  for each statement execute function private.forbid_change();

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  hid uuid := (rec ->> 'household_id')::uuid;
  uid uuid := (select auth.uid());
begin
  -- households has no household_id column; its id is the household
  if tg_table_name = 'households' then
    hid := (rec ->> 'id')::uuid;
  end if;
  insert into public.activity_logs
    (household_id, actor_user_id, actor_member_id, action, entity_type, entity_id,
     period_id, summary, before, after)
  values (
    hid,
    uid,
    (select m.id from public.household_members m
      where m.household_id = hid and m.user_id = uid),
    lower(tg_op),
    tg_table_name,
    case when rec ? 'id' then (rec ->> 'id')::uuid end,
    (rec ->> 'period_id')::uuid,
    nullif(current_setting('housemate.summary', true), ''),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end $$;

-- Audited tables. accounting_periods only when its status changes (not on the
-- revision counter, which moves on every edit).
create trigger audit after insert or update or delete on public.households
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.household_members
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.invitations
  for each row execute function private.audit();
create trigger audit after insert or delete on public.accounting_periods
  for each row execute function private.audit();
create trigger audit_status after update on public.accounting_periods
  for each row when (old.status is distinct from new.status)
  execute function private.audit();
create trigger audit after insert or update or delete on public.period_members
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.expense_categories
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.recurring_expenses
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.recurring_expense_rules
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.recurring_expense_rule_shares
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.expenses
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.expense_allocations
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.meal_entries
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.payments
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.deposit_targets
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.shopping_items
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.starting_balances
  for each row execute function private.audit();
