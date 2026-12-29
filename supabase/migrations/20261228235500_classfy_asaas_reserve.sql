-- Serialize payment creation by subscriber, even across tabs and retries.
create function public.classfy_asaas_reserve(p_checkout uuid, p_subscriber uuid)
returns void language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
  perform 1 from public.profiles where id=p_subscriber for update;
  if not found or not exists(select 1 from public.classfy_checkouts where id=p_checkout and subscriber_id=p_subscriber)
    then raise exception 'invalid_checkout'; end if;
  if exists(select 1 from public.classfy_memberships where subscriber_id=p_subscriber and superseded_at is null and paid_until>now())
    or exists(select 1 from public.classfy_asaas_orders o join public.classfy_checkouts q on q.id=o.checkout_id
      where q.subscriber_id=p_subscriber and o.created_at>now()-interval '1 hour'
        and not exists(select 1 from public.classfy_memberships m where m.checkout_id=o.checkout_id))
    then raise exception 'pending_checkout'; end if;
  insert into public.classfy_asaas_orders(checkout_id,session_id) values(p_checkout,'modal:'||p_checkout);
end;
$$;
revoke all on function public.classfy_asaas_reserve(uuid,uuid) from public,anon,authenticated;
grant execute on function public.classfy_asaas_reserve(uuid,uuid) to service_role;
