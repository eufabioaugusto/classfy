create or replace function public.studio_set_access(p_id uuid, p_kind text, p_access text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  access_level public.content_visibility;
  tier text;
  changed_at timestamptz;
begin
  if owner_id is null or not (
    public.has_role(owner_id, 'admin') or
    (public.has_role(owner_id, 'creator') and exists (
      select 1 from public.profiles where id = owner_id and creator_status = 'approved'
    ))
  ) then
    raise exception 'studio_access_denied' using errcode = '42501';
  end if;
  if p_access is null or p_access not in ('free','standard','plus','premium') then
    raise exception 'invalid_access';
  end if;
  if p_access in ('standard','plus') then
    access_level := 'pro';
    tier := p_access;
  else
    access_level := p_access::public.content_visibility;
  end if;
  if p_kind = 'course' then
    update public.courses
    set visibility = access_level, minimum_tier = tier, updated_at = now()
    where id = p_id and creator_id = owner_id
    returning updated_at into changed_at;
  elsif p_kind = 'content' then
    update public.contents
    set visibility = access_level, minimum_tier = tier, is_free = (access_level = 'free'), updated_at = now()
    where id = p_id and creator_id = owner_id
    returning updated_at into changed_at;
  end if;
  if changed_at is null then
    raise exception 'studio_access_not_saved';
  end if;
  return changed_at;
end;
$$;
revoke all on function public.studio_set_access(uuid,text,text) from public, anon;
grant execute on function public.studio_set_access(uuid,text,text) to authenticated;
