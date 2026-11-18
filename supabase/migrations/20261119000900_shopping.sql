-- The shared to-buy list: add, assign, mark bought (optionally linked to the
-- expense that paid for it), remove. Each writes one readable log line; an
-- assigned person is notified.

create function public.add_shopping_item(
  p_household_id uuid, p_name text, p_quantity text default null, p_note text default null,
  p_assigned_to uuid default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  iid uuid;
begin
  perform set_config('housemate.summary', format('%s added %s%s to the to-buy list%s',
    coalesce(private.member_name(private.my_member_id(p_household_id)), 'Someone'), btrim(p_name),
    case when nullif(btrim(p_quantity), '') is null then '' else ' (' || btrim(p_quantity) || ')' end,
    case when p_assigned_to is null then '' else ' for ' || private.member_name(p_assigned_to) end), true);
  insert into public.shopping_items (household_id, name, quantity, note, assigned_to_member_id)
  values (p_household_id, btrim(p_name), nullif(btrim(p_quantity), ''), nullif(btrim(p_note), ''), p_assigned_to)
  returning id into iid;
  perform set_config('housemate.summary', '', true);
  return iid;
end $$;

create function public.assign_shopping_item(p_item_id uuid, p_assigned_to uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  it public.shopping_items;
begin
  select * into it from public.shopping_items where id = p_item_id;
  if not found then
    raise exception 'Item not found' using errcode = 'no_data_found';
  end if;
  perform set_config('housemate.summary', format('%s asked %s to buy %s',
    coalesce(private.member_name(private.my_member_id(it.household_id)), 'Someone'),
    coalesce(private.member_name(p_assigned_to), 'anyone'), it.name), true);
  update public.shopping_items set assigned_to_member_id = p_assigned_to where id = p_item_id;
  perform set_config('housemate.summary', '', true);
end $$;

-- Mark one or more items bought, optionally linked to the expense that paid.
create function public.mark_shopping_bought(p_household_id uuid, p_item_ids uuid[], p_expense_id uuid default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := private.my_member_id(p_household_id);
  names text;
begin
  select string_agg(name, ', ' order by name) into names
  from public.shopping_items where id = any(p_item_ids) and household_id = p_household_id and status = 'open';
  if names is null then
    return;
  end if;
  perform set_config('housemate.summary', format('%s bought %s', coalesce(private.member_name(me), 'Someone'), names), true);
  update public.shopping_items
    set status = 'bought', bought_at = now(), bought_by_member_id = me, expense_id = p_expense_id
    where id = any(p_item_ids) and household_id = p_household_id and status = 'open';
  perform set_config('housemate.summary', '', true);
end $$;

create function public.remove_shopping_item(p_item_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  it public.shopping_items;
begin
  select * into it from public.shopping_items where id = p_item_id;
  if not found then
    return;
  end if;
  perform set_config('housemate.summary', format('%s took %s off the to-buy list',
    coalesce(private.member_name(private.my_member_id(it.household_id)), 'Someone'), it.name), true);
  update public.shopping_items set status = 'cancelled' where id = p_item_id and status = 'open';
  perform set_config('housemate.summary', '', true);
end $$;

-- Tell someone when they're asked to buy something.
create function private.on_item_assigned() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to_member_id is not null and new.status = 'open'
     and (tg_op = 'INSERT' or new.assigned_to_member_id is distinct from old.assigned_to_member_id) then
    perform private.notify(new.household_id, new.assigned_to_member_id, 'item_assigned',
      'Please buy ' || new.name, coalesce(new.quantity, '') ||
        case when new.note is null then '' else case when new.quantity is null then '' else ' · ' end || new.note end,
      '/shopping');
  end if;
  return null;
end $$;

create trigger notify after insert or update of assigned_to_member_id on public.shopping_items
  for each row execute function private.on_item_assigned();

revoke all on function public.add_shopping_item(uuid, text, text, text, uuid) from public, anon;
revoke all on function public.assign_shopping_item(uuid, uuid) from public, anon;
revoke all on function public.mark_shopping_bought(uuid, uuid[], uuid) from public, anon;
revoke all on function public.remove_shopping_item(uuid) from public, anon;
grant execute on function public.add_shopping_item(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.assign_shopping_item(uuid, uuid) to authenticated;
grant execute on function public.mark_shopping_bought(uuid, uuid[], uuid) to authenticated;
grant execute on function public.remove_shopping_item(uuid) to authenticated;
