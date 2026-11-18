-- Logging meals: one call writes the day's count and a readable activity-log
-- line in the same transaction. security invoker: RLS, column grants and the
-- period lock all still apply to the caller.

create function private.member_name(mid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select display_name from public.household_members where id = mid
$$;

create function private.meal_text(personal smallint, guests smallint) returns text
language sql immutable set search_path = '' as $$
  select personal::text
    || case when guests = 0 then ''
            when guests = 1 then ' + 1 guest'
            else ' + ' || guests || ' guests' end
$$;

create function public.set_meal_entry(
  p_household_id uuid, p_member_id uuid, p_date date, p_personal smallint, p_guests smallint
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  before public.meal_entries;
  actor text := private.member_name(private.my_member_id(p_household_id));
  who text := private.member_name(p_member_id);
  whose text;
begin
  select * into before from public.meal_entries
    where member_id = p_member_id and meal_date = p_date;
  if found and before.personal = p_personal and before.guests = p_guests then
    return; -- nothing changed, nothing to log
  end if;

  whose := case when actor = who then 'their own' else who || '''s' end;
  perform set_config('housemate.summary', format('%s set %s meals for %s: %s%s',
    coalesce(actor, 'Someone'), whose, to_char(p_date, 'FMDD Mon'),
    private.meal_text(p_personal, p_guests),
    case when found then ' (was ' || private.meal_text(before.personal, before.guests) || ')'
         else '' end), true);

  insert into public.meal_entries (household_id, member_id, meal_date, personal, guests)
  values (p_household_id, p_member_id, p_date, p_personal, p_guests)
  on conflict (member_id, meal_date)
  do update set personal = excluded.personal, guests = excluded.guests;

  perform set_config('housemate.summary', '', true);
end $$;

-- Back to "not recorded" (deletes the row; the log keeps what it was).
create function public.clear_meal_entry(p_member_id uuid, p_date date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  before public.meal_entries;
begin
  select * into before from public.meal_entries
    where member_id = p_member_id and meal_date = p_date;
  if not found then
    return;
  end if;
  perform set_config('housemate.summary', format('%s cleared %s meals for %s (was %s)',
    coalesce(private.member_name(private.my_member_id(before.household_id)), 'Someone'),
    private.member_name(p_member_id) || '''s', to_char(p_date, 'FMDD Mon'),
    private.meal_text(before.personal, before.guests)), true);
  delete from public.meal_entries where id = before.id;
  perform set_config('housemate.summary', '', true);
end $$;

revoke all on function public.set_meal_entry(uuid, uuid, date, smallint, smallint) from public, anon;
revoke all on function public.clear_meal_entry(uuid, date) from public, anon;
grant execute on function public.set_meal_entry(uuid, uuid, date, smallint, smallint) to authenticated;
grant execute on function public.clear_meal_entry(uuid, date) to authenticated;
revoke all on function private.member_name(uuid) from public, anon;
grant execute on function private.member_name(uuid) to authenticated;
