-- In-app notifications, written by the database when something happens that a
-- resident needs to know about, in the same transaction as the change itself.
-- Time-based reminders (deposit due, missing meals…) come from a daily job.

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'deposit_due', 'outstanding_balance', 'bill_due', 'missing_meals', 'payment_to_confirm',
  'payment_decided', 'month_review', 'month_finalized', 'needs_split', 'item_assigned'
));

-- Insert one notification unless the person turned this type off (or is the
-- one who caused it). Defaults: everything on.
create function private.notify(
  hid uuid, mid uuid, ntype text, ntitle text, nbody text, href text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if mid is null or mid = private.my_member_id(hid) then
    return; -- nobody to tell, or they did it themselves
  end if;
  if exists (select 1 from public.notification_preferences p
             where p.member_id = mid and p.type = ntype and not p.in_app) then
    return;
  end if;
  insert into public.notifications (household_id, member_id, type, title, body, data)
  values (hid, mid, ntype, ntitle, coalesce(nbody, ''), jsonb_build_object('href', href));
end $$;

create function private.on_payment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  what text := private.payment_text(new.kind, new.from_member_id, new.to_member_id, new.amount, new.method);
  decider uuid;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    if new.kind = 'contribution' then
      -- the Manager confirms deposits (or the admins, if there is no Manager)
      select fund_keeper_member_id into decider from public.households where id = new.household_id;
      if decider is not null then
        perform private.notify(new.household_id, decider, 'payment_to_confirm',
          'A deposit to confirm', what, '/money/payments');
      else
        perform private.notify(new.household_id, m.id, 'payment_to_confirm', 'A deposit to confirm', what, '/money/payments')
        from public.household_members m
        where m.household_id = new.household_id and m.role = 'admin' and m.status = 'active';
      end if;
    else
      perform private.notify(new.household_id, new.to_member_id, 'payment_to_confirm',
        'A payment to confirm', what, '/money/payments');
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    perform private.notify(new.household_id,
      (select m.id from public.household_members m where m.household_id = new.household_id and m.user_id = new.created_by),
      'payment_decided',
      case when new.status = 'confirmed' then 'Payment confirmed' else 'Payment not accepted' end,
      what || case when new.status = 'rejected' then ': ' || coalesce(new.rejection_reason, '') else '' end,
      '/money/payments');
  end if;
  return null;
end $$;

create trigger notify after insert or update of status on public.payments
  for each row execute function private.on_payment_change();

create function private.on_period_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  label text := to_char(new.month, 'FMMonth YYYY');
begin
  if new.status = 'review' and old.status = 'open' then
    for m in select id from public.household_members
             where household_id = new.household_id and status = 'active' loop
      perform private.notify(new.household_id, m.id, 'month_review', label || ' is being closed',
        'Please check your meals and payments for ' || label || ' are complete.',
        '/money/close?m=' || to_char(new.month, 'YYYY-MM'));
    end loop;
  elsif new.status = 'finalized' and old.status <> 'finalized' then
    for m in select l.member_id, l.closing from public.period_statement_lines l where l.period_id = new.id loop
      perform private.notify(new.household_id, m.member_id, 'month_finalized', label || ' is closed',
        case when m.closing < 0 then 'You owe ' || private.taka(-m.closing)
             when m.closing > 0 then 'You are owed ' || private.taka(m.closing)
             else 'You are settled' end || '. It carries into next month.',
        '/money/history');
    end loop;
  end if;
  return null;
end $$;

create trigger notify after update of status on public.accounting_periods
  for each row execute function private.on_period_change();

create function private.on_expense_needs_split() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.needs_allocation and (tg_op = 'INSERT' or not old.needs_allocation) then
    perform private.notify(new.household_id, m.id, 'needs_split', new.description || ' needs splitting',
      private.taka(new.amount) || ' isn''t the usual amount, so an admin needs to split it.',
      '/expenses/' || new.id)
    from public.household_members m
    where m.household_id = new.household_id and m.role = 'admin' and m.status = 'active';
  end if;
  return null;
end $$;

create trigger notify after insert or update of needs_allocation on public.expenses
  for each row execute function private.on_expense_needs_split();

revoke all on function private.notify(uuid, uuid, text, text, text, text) from public, anon, authenticated;
