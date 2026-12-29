-- The order maps a trusted quote to a single hosted checkout. No client writes.
create table public.classfy_asaas_orders (
  checkout_id uuid primary key references public.classfy_checkouts(id),
  session_id text unique,
  subscription_ref text unique,
  created_at timestamptz not null default now()
);
alter table public.classfy_asaas_orders enable row level security;
revoke all on public.classfy_asaas_orders from public,anon,authenticated,service_role;
grant select,insert,update on public.classfy_asaas_orders to service_role;

create function public.classfy_asaas_post(
  p_session text, p_subscription text, p_charge text, p_paid timestamptz,
  p_gross integer, p_net integer, p_refunded integer
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare
  o public.classfy_asaas_orders;
  q public.classfy_checkouts;
  m public.classfy_memberships;
  i public.classfy_invoices;
  invoice_key text := 'asaas:' || p_charge;
  subscription_key text := 'asaas:' || p_subscription;
  previous_refund bigint;
  result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
  if nullif(p_charge,'') is null or nullif(p_subscription,'') is null
     or p_refunded not between 0 and p_gross then raise exception 'invalid_payment'; end if;
  select * into strict o from public.classfy_asaas_orders where session_id=p_session for update;
  select * into strict q from public.classfy_checkouts where id=o.checkout_id;
  if q.price_cents<>p_gross or (o.subscription_ref is not null and o.subscription_ref<>p_subscription)
     or (q.period='annual' and p_subscription<>p_session) then raise exception 'order_mismatch'; end if;
  update public.classfy_asaas_orders set subscription_ref=p_subscription where checkout_id=o.checkout_id;
  select * into i from public.classfy_invoices where invoice_id=invoice_key;
  if not found then
    if p_refunded>0 then raise exception 'awaiting_payment'; end if;
    result:=public.classfy_settle_payment(q.id,subscription_key,invoice_key,p_paid,
      p_paid+case when q.period='annual' then interval '1 year' else interval '1 month' end,
      p_gross,p_net,invoice_key);
  elsif i.subscription_id<>subscription_key or i.gross_cents<>p_gross then
    raise exception 'invoice_mismatch';
  else
    result:=jsonb_build_object('duplicate',true);
  end if;
  if p_refunded>0 then
    select coalesce(sum(gross_delta),0) into previous_refund from public.classfy_invoice_reversals where invoice_id=invoice_key;
    if p_refunded>previous_refund then
      result:=public.classfy_reverse_invoice(invoice_key,invoice_key,invoice_key||':refund:'||p_refunded,'refund',p_refunded);
      if p_refunded=p_gross then
        select * into strict m from public.classfy_memberships where subscription_id=subscription_key;
        -- Refunds for older periods must not revoke a newer paid period or plan.
        if m.superseded_at is null and m.paid_until=i.period_end then
          update public.classfy_memberships set paid_until=least(now(),paid_until),canceled_at=coalesce(canceled_at,now())
            where subscription_id=subscription_key;
          perform public.sync_subscription_state_v1(q.subscriber_id,'expired','free',null,null,null,null,null,now());
        end if;
      end if;
    end if;
  end if;
  return result;
end;
$$;
revoke all on function public.classfy_asaas_post(text,text,text,timestamptz,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.classfy_asaas_post(text,text,text,timestamptz,integer,integer,integer) to service_role;
