-- Reversal fixes.
--
-- 1. A rejected reversal no longer blocks the payment for good. Before, the
--    unique constraint on reversal_of_id counted rejected reversals too, so a
--    reversal that was rejected by mistake left the original "reversed" with no
--    way to try again. Now only one *live* (pending or confirmed) reversal may
--    exist per payment.
-- 2. A reversal recorded by the person who would have to confirm it (the one
--    getting the money back, or the Manager/admin for a deposit into the fund)
--    is confirmed at once, instead of asking them to confirm their own undo.

alter table public.payments drop constraint payments_reversal_of_id_key;
create unique index payments_one_live_reversal on public.payments (reversal_of_id)
  where reversal_of_id is not null and status <> 'rejected';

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
    raise exception 'Please say why it is being reversed' using errcode = 'check_violation';
  end if;
  perform set_config('housemate.summary', format('%s reversed %s: %s',
    coalesce(private.member_name(private.my_member_id(p.household_id)), 'Someone'),
    private.payment_text(p.kind, p.from_member_id, p.to_member_id, p.amount, p.method), btrim(p_reason)), true);
  insert into public.payments (household_id, kind, from_member_id, to_member_id, amount, paid_on, method,
    description, reversal_of_id)
  values (p.household_id,
    case p.kind when 'contribution' then 'fund_payout'::public.payment_kind
                when 'fund_payout' then 'contribution' else 'settlement' end,
    p.to_member_id, p.from_member_id, p.amount, private.today_dhaka(), p.method,
    'Reversal: ' || btrim(p_reason), p.id)
  returning * into r;

  -- The same test the payments trigger uses for who may confirm.
  me := private.my_member_id(r.household_id);
  if (r.kind in ('settlement', 'fund_payout') and me is not distinct from r.to_member_id)
     or (r.kind = 'contribution'
         and (private.is_manager(r.household_id) or private.is_admin(r.household_id))) then
    perform set_config('housemate.summary', format('%s confirmed the reversal',
      coalesce(private.member_name(me), 'Someone')), true);
    update public.payments set status = 'confirmed' where id = r.id;
  end if;

  perform set_config('housemate.summary', '', true);
  return r.id;
end $$;
