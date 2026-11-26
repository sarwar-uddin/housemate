-- Fixing a payment's date or amount in one step.
--
-- 1. edit_payment: the person who recorded a payment (or an admin) changes its
--    date, amount, method, reference or note while it is still waiting to be
--    confirmed. The payments trigger already allows exactly these people to
--    edit a pending payment, the period guard moves it to the right month and
--    refuses finalized ones, and the audit trigger keeps before/after. This
--    adds a log line in words ("date 19 Nov → 5 Nov").
-- 2. correct_payment: for a confirmed payment, which can't be edited. In one
--    transaction it undoes the payment (reverse_payment: the payback counts at
--    once when the caller is the one who would confirm it) and records the
--    corrected payment, which is then confirmed like any new payment.
-- 3. Plain words: paybacks are noted "Undo: …" and logged as "undid".

-- What changed between two versions of a payment, in words.
create function private.payment_changes(
  a public.payments, b_amount bigint, b_paid_on date, b_method public.payment_method,
  b_reference text, b_description text
) returns text
language sql stable set search_path = '' as $$
  select nullif(concat_ws(', ',
    case when a.paid_on <> b_paid_on then
      format('date %s → %s', to_char(a.paid_on, 'FMDD Mon'), to_char(b_paid_on, 'FMDD Mon')) end,
    case when a.amount <> b_amount then
      format('amount %s → %s', private.taka(a.amount), private.taka(b_amount)) end,
    case when a.method <> b_method then format('method %s → %s', a.method, b_method) end,
    case when coalesce(a.reference, '') <> coalesce(b_reference, '') then 'reference' end,
    case when coalesce(a.description, '') <> coalesce(b_description, '') then 'note' end
  ), '')
$$;

create function public.edit_payment(
  p_payment_id uuid, p_amount bigint, p_paid_on date, p_method public.payment_method,
  p_reference text default null, p_description text default null
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  p public.payments;
  changes text;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found then
    raise exception 'Payment not found' using errcode = 'no_data_found';
  end if;
  if p.status <> 'pending' then
    raise exception 'Only a payment waiting to be confirmed can be edited. Fix a confirmed one instead.'
      using errcode = 'check_violation';
  end if;
  if p_paid_on > private.today_dhaka() then
    raise exception 'The date can''t be in the future.' using errcode = 'check_violation';
  end if;
  changes := private.payment_changes(p, p_amount, p_paid_on, p_method,
    nullif(btrim(p_reference), ''), nullif(btrim(p_description), ''));
  if changes is null then
    return; -- nothing to change
  end if;
  perform set_config('housemate.summary', format('%s changed %s: %s',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p.amount, p.method), changes), true);
  update public.payments
    set amount = p_amount, paid_on = p_paid_on, method = p_method,
        reference = nullif(btrim(p_reference), ''), description = nullif(btrim(p_description), '')
    where id = p_payment_id;
  perform set_config('housemate.summary', '', true);
end $$;

-- Undo, now noted and logged in plain words. Otherwise as before.
create or replace function public.reverse_payment(p_payment_id uuid, p_reason text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  p public.payments;
  r public.payments;
  me uuid;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found then
    raise exception 'Payment not found' using errcode = 'no_data_found';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please say why you''re undoing it' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s undid %s: %s',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p.amount, p.method), btrim(p_reason)), true);
  insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on, method,
    description, reversal_of_id)
  values (p.household_id,
    case p.kind when 'contribution' then 'fund_payout'::public.payment_kind
                when 'fund_payout' then 'contribution' else 'settlement' end,
    p.to_member_id, p.from_member_id, p.amount, private.today_dhaka(), p.method,
    'Undo: ' || btrim(p_reason), p.id)
  returning * into r;

  -- The same test the payments trigger uses for who may confirm.
  me := private.my_member_id(r.household_id);
  if (r.kind in ('settlement', 'fund_payout') and me is not distinct from r.to_member_id)
     or (r.kind = 'contribution'
         and (private.is_manager(r.household_id) or private.is_admin(r.household_id))) then
    perform set_config('housemate.summary', format('%s confirmed the undo',
      coalesce(private.member_name(me), 'Someone')), true);
    update public.payments set status = 'confirmed' where id = r.id;
  end if;

  perform set_config('housemate.summary', '', true);
  return r.id;
end $$;

-- Fix a confirmed payment: undo it and record the corrected one. Returns the
-- corrected payment's id.
create function public.correct_payment(
  p_payment_id uuid, p_amount bigint, p_paid_on date, p_method public.payment_method,
  p_reference text default null, p_description text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  p public.payments;
  changes text;
  nid uuid;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found then
    raise exception 'Payment not found' using errcode = 'no_data_found';
  end if;
  if p.status <> 'confirmed' then
    raise exception 'Only a confirmed payment needs fixing this way. Edit a waiting one instead.'
      using errcode = 'check_violation';
  end if;
  if p.reversal_of_id is not null then
    raise exception 'This is an undo of another payment. Undo that one instead.'
      using errcode = 'check_violation';
  end if;
  if p_paid_on > private.today_dhaka() then
    raise exception 'The date can''t be in the future.' using errcode = 'check_violation';
  end if;
  changes := private.payment_changes(p, p_amount, p_paid_on, p_method,
    nullif(btrim(p_reference), ''), nullif(btrim(p_description), ''));
  if changes is null then
    raise exception 'Nothing was changed.' using errcode = 'check_violation';
  end if;

  perform public.reverse_payment(p_payment_id, 'fixed ' || changes);

  perform set_config('housemate.summary', format('%s recorded %s to replace it, waiting to be confirmed',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p_amount, p_method)), true);
  insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on, method,
    reference, description)
  values (p.household_id, p.kind, p.from_member_id, p.to_member_id, p_amount, p_paid_on, p_method,
    nullif(btrim(p_reference), ''), nullif(btrim(p_description), ''))
  returning id into nid;
  perform set_config('housemate.summary', '', true);
  return nid;
end $$;

revoke all on function private.payment_changes(public.payments, bigint, date, public.payment_method, text, text)
  from public, anon;
grant execute on function private.payment_changes(public.payments, bigint, date, public.payment_method, text, text)
  to authenticated;
revoke all on function public.edit_payment(uuid, bigint, date, public.payment_method, text, text) from public, anon;
revoke all on function public.correct_payment(uuid, bigint, date, public.payment_method, text, text)
  from public, anon;
grant execute on function public.edit_payment(uuid, bigint, date, public.payment_method, text, text)
  to authenticated;
grant execute on function public.correct_payment(uuid, bigint, date, public.payment_method, text, text)
  to authenticated;
