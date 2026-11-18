-- Phone (Web Push) delivery and daily reminders.
--
-- A notification is marked push_status = 'queued' when its recipient has a
-- phone subscribed and hasn't turned phone notifications off for that type.
-- The app's dispatcher (server-side, service role) sends queued ones and records
-- 'accepted' (the push service took it) or 'failed'. "Accepted" is not
-- "delivered": browsers don't report that, so the app never claims it.

alter table public.notification_preferences alter column push set default true;

drop function private.notify(uuid, uuid, text, text, text, text);
create function private.notify(
  hid uuid, mid uuid, ntype text, ntitle text, nbody text, href text, rkey text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pref public.notification_preferences;
  wants_push boolean;
begin
  if mid is null or mid = private.my_member_id(hid) then
    return; -- nobody to tell, or they did it themselves
  end if;
  select * into pref from public.notification_preferences p where p.member_id = mid and p.type = ntype;
  if found and not pref.in_app then
    return;
  end if;
  wants_push := coalesce(pref.push, true) and exists (
    select 1 from public.push_subscriptions s
    join public.household_members m on m.user_id = s.user_id
    where m.id = mid and s.disabled_at is null
  );
  insert into public.notifications (household_id, member_id, type, title, body, data, push_status)
  values (hid, mid, ntype, ntitle, coalesce(nbody, ''),
          jsonb_strip_nulls(jsonb_build_object('href', href, 'key', rkey)),
          case when wants_push then 'queued'::public.push_status else 'none' end);
end $$;

-- One reminder per (person, kind, subject, day): the key includes the day.
create function private.remind(
  hid uuid, mid uuid, ntype text, rkey text, ntitle text, nbody text, href text, today date
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  full_key text := rkey || '@' || today;
begin
  if exists (select 1 from public.notifications n where n.member_id = mid and n.data ->> 'key' = full_key) then
    return;
  end if;
  perform private.notify(hid, mid, ntype, ntitle, nbody, href, full_key);
end $$;

-- Daily reminders for every household. Run by the scheduled job (service role).
create function public.run_daily_reminders(p_today date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := coalesce(p_today, private.today_dhaka());
  v_month date := date_trunc('month', v_today)::date;
  v_yesterday date := v_today - 1;
  before_count int;
  r record;
begin
  select count(*) into before_count from public.notifications;

  -- Deposits: two days before the due date, on it, then every 3 days while unpaid.
  for r in
    select t.household_id, t.member_id, t.amount, t.due_date,
           t.amount - coalesce((select sum(p.amount) from public.payments p
                                where p.household_id = t.household_id and p.kind = 'contribution'
                                  and p.status = 'confirmed' and p.from_member_id = t.member_id
                                  and p.paid_on >= v_month and p.paid_on < (v_month + interval '1 month')::date), 0) as remaining
    from public.deposit_targets t
    join public.accounting_periods per on per.id = t.period_id
    where per.month = v_month
  loop
    if r.remaining > 0 and (v_today = r.due_date - 2 or v_today = r.due_date
                            or (v_today > r.due_date and (v_today - r.due_date) % 3 = 0)) then
      perform private.remind(r.household_id, r.member_id, 'deposit_due', 'deposit:' || v_month,
        case when v_today > r.due_date then 'Your deposit is overdue' else 'Your deposit is due' end,
        private.taka(r.remaining::bigint) || ' still to put into the fund, due ' || to_char(r.due_date, 'FMDD Mon') || '.',
        '/money/pay?kind=contribution', v_today);
    end if;
  end loop;

  -- Meals: anyone with no record for v_yesterday (once the household existed).
  for r in
    select m.household_id, m.id as member_id
    from public.household_members m
    join public.households h on h.id = m.household_id
    where m.status = 'active'
      and (h.created_at at time zone 'Asia/Dhaka')::date <= v_yesterday
      and not exists (select 1 from public.meal_entries e where e.member_id = m.id and e.meal_date = v_yesterday)
      and not exists (select 1 from public.accounting_periods per
                      where per.household_id = m.household_id
                        and per.month = date_trunc('month', v_yesterday)::date and per.status = 'finalized')
  loop
    perform private.remind(r.household_id, r.member_id, 'missing_meals', 'meals:' || v_yesterday,
      'Meals not recorded', 'Nothing is recorded for ' || to_char(v_yesterday, 'FMDy DD Mon') || ' yet. Not recorded is not the same as zero.',
      '/meals?date=' || v_yesterday, v_today);
  end loop;

  -- Bills: the day before and on the due day, while not recorded this v_month.
  -- Told to the Manager and the admins.
  for r in
    select b.household_id, b.id, b.name, b.due_day, m.id as member_id
    from public.recurring_expenses b
    join public.household_members m on m.household_id = b.household_id and m.status = 'active'
    join public.households h on h.id = b.household_id
    where b.active
      and (m.role = 'admin' or h.fund_keeper_member_id = m.id)
      and extract(day from v_today)::int in (b.due_day - 1, b.due_day)
      and not exists (select 1 from public.expenses e
                      where e.recurring_expense_id = b.id and e.voided_at is null
                        and e.expense_date >= v_month and e.expense_date < (v_month + interval '1 month')::date)
  loop
    perform private.remind(r.household_id, r.member_id, 'bill_due', 'bill:' || r.id || ':' || v_month,
      r.name || ' is due ' || case when extract(day from v_today)::int = r.due_day then 'today' else 'tomorrow' end,
      'It isn''t recorded for this month yet.', '/expenses/bills/' || r.id || '/record', v_today);
  end loop;

  return (select count(*) from public.notifications) - before_count;
end $$;

revoke all on function private.remind(uuid, uuid, text, text, text, text, text, date) from public, anon, authenticated;
revoke all on function private.notify(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.run_daily_reminders(date) from public, anon, authenticated;
grant execute on function public.run_daily_reminders(date) to service_role;

-- The dispatcher (service role) reads queued notifications and subscriptions
-- and writes back the outcome.
grant select, update (push_status) on public.notifications to service_role;
grant select, update (last_success_at, failure_count, disabled_at) on public.push_subscriptions to service_role;
grant select on public.household_members to service_role;
