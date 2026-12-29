-- The browser keeps a random credential. Only its hash is stored on the server.
create table public.classfy_devices (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  credential_hash bytea not null,
  registered_at timestamptz not null default clock_timestamp(),
  unique (subscriber_id, credential_hash)
);
alter table public.classfy_devices enable row level security;
revoke all on public.classfy_devices from public,anon,authenticated,service_role;

create function public.classfy_device_session(
  p_user uuid, p_key text, p_register boolean, p_remove uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  tier text;
  expires timestamptz;
  slots int;
  fingerprint bytea;
  current_id uuid;
  entries jsonb;
begin
  if p_user is null or p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_device' using errcode='22023';
  end if;
  -- Serialize registrations, revocations and billing changes per subscriber.
  perform 1 from public.profiles where id=p_user for update;
  if not found then raise exception 'unknown_profile'; end if;
  select plan,paid_until into tier,expires from public.classfy_memberships
    where subscriber_id=p_user and superseded_at is null and paid_until>clock_timestamp();
  if not found then
    select plan::text,plan_expires_at into tier,expires from public.profiles
      where id=p_user and (plan_expires_at is null or plan_expires_at>clock_timestamp());
  end if;
  slots:=case tier when 'premium' then 4 when 'plus' then 2
    when 'standard' then 1 when 'fundador' then 1 when 'pro' then 2 else 0 end;
  fingerprint:=sha256(convert_to(p_key,'UTF8'));
  if p_remove is not null then
    delete from public.classfy_devices where subscriber_id=p_user and id=p_remove;
  end if;
  -- Keep the oldest registrations on downgrade. Never revive a removed key.
  delete from public.classfy_devices where id in (
    select id from public.classfy_devices where subscriber_id=p_user
    order by registered_at,id offset slots
  );
  select id into current_id from public.classfy_devices
    where subscriber_id=p_user and credential_hash=fingerprint;
  if p_register and p_remove is null and current_id is null and
      (select count(*) from public.classfy_devices where subscriber_id=p_user)<slots then
    insert into public.classfy_devices(subscriber_id,credential_hash)
      values(p_user,fingerprint) returning id into current_id;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'since',registered_at)
    order by registered_at,id),'[]'::jsonb) into entries from public.classfy_devices where subscriber_id=p_user;
  return jsonb_build_object('limit',slots,'current',current_id,'devices',entries,
    'allowed',slots=0 or current_id is not null,
    'offlineUntil',case when tier='premium' and current_id is not null
      then least(expires,clock_timestamp()+interval '24 hours') end);
end;
$$;
revoke all on function public.classfy_device_session(uuid,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.classfy_device_session(uuid,text,boolean,uuid) to service_role;

create function public.classfy_my_devices(p_key text,p_register boolean default false,p_remove uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog,public as $$
  select public.classfy_device_session(auth.uid(),p_key,p_register,p_remove);
$$;
revoke all on function public.classfy_my_devices(text,boolean,uuid) from public,anon;
grant execute on function public.classfy_my_devices(text,boolean,uuid) to authenticated;
