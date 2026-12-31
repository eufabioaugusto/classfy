alter type public.plan_type add value if not exists 'standard';

create or replace function public.admin_active_plans()
returns table(user_id uuid, plan text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'admin_required';
  end if;
  return query select m.subscriber_id, m.plan::text
    from public.classfy_memberships m
    where m.superseded_at is null and m.paid_until > now();
end;
$$;
revoke all on function public.admin_active_plans() from public, anon;
grant execute on function public.admin_active_plans() to authenticated;

create or replace function public.get_study_limits(p_plan public.plan_type)
returns jsonb language sql stable set search_path = public
as $$
  select jsonb_build_object(
    'max_studies', case when p_plan = 'premium' then 999999 when p_plan::text in ('pro','standard') then 50 else 5 end,
    'max_messages', case when p_plan = 'premium' then 999999 when p_plan::text in ('pro','standard') then 30 else 5 end,
    'max_deviations', case when p_plan = 'premium' then 999999 when p_plan::text in ('pro','standard') then 20 else 3 end
  )
$$;

create or replace function public.enforce_study_total_limit()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_plan public.plan_type;
  v_count integer;
begin
  if auth.role() <> 'service_role' and (auth.uid() is null or auth.uid() <> new.user_id) then
    raise exception 'user_identity_mismatch';
  end if;
  select plan into v_plan from public.profiles where id = new.user_id;
  new.plan_at_creation := coalesce(v_plan, 'free');
  if v_plan = 'premium' then return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  select count(*) into v_count from public.studies where user_id = new.user_id;
  if v_count >= (public.get_study_limits(new.plan_at_creation)->>'max_studies')::integer then
    raise exception 'study_total_limit_reached';
  end if;
  return new;
end;
$$;
