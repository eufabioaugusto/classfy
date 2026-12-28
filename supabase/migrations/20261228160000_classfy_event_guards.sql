-- Scope privileged reward writes to the specific event, not to the caller's transaction.
create function public.classfy_internal_award(p_user uuid,p_kind text,p_key text,p_at timestamptz)
returns integer language plpgsql security definer set search_path=public as $$
declare old_role text:=current_setting('request.jwt.claim.role',true); result integer;
begin
 perform set_config('request.jwt.claim.role','service_role',true);
 result:=public.classfy_award_points(p_user,p_kind,p_key,p_at);
 perform set_config('request.jwt.claim.role',coalesce(old_role,''),true);
 return result;
end;
$$;
revoke all on function public.classfy_internal_award(uuid,text,text,timestamptz) from public,anon,authenticated,service_role;

create or replace function public.classfy_base_award() returns integer
language plpgsql security definer set search_path=public as $$
declare owner_id uuid:=auth.uid(); today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if owner_id is null then raise exception 'login_required'; end if;
 return public.classfy_internal_award(owner_id,'base',owner_id::text||':'||today::text,now());
end;
$$;
create or replace function public.classfy_prize(p_user uuid,p_reference text) returns integer
language plpgsql security definer set search_path=public as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'admin_required'; end if;
 return public.classfy_internal_award(p_user,'prize',p_reference,now());
end;
$$;
create or replace function public.classfy_complete_mission() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.completed and new.completed_at is not null and exists(
   select 1 from public.courses where id=new.course_id and status='approved' and creator_id<>new.user_id
 ) then
   perform public.classfy_internal_award(new.user_id,'mission',new.id::text,new.completed_at);
 end if;
 return new;
end;
$$;

-- Only a valid, approved creator may occupy the first-touch slot.
create function public.classfy_valid_referral(p_code text) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.referral_links l join public.classfy_creator_terms t on l.user_id=t.creator_id
   where l.referral_code=p_code and t.approved_at<=now() and l.user_id is distinct from auth.uid());
$$;
revoke all on function public.classfy_valid_referral(text) from public;
grant execute on function public.classfy_valid_referral(text) to anon,authenticated;
