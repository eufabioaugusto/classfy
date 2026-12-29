-- Published subscription content uses the viewer tier, including on the creator account.
create or replace function public.classfy_can_watch(p_item uuid,p_user uuid,p_at timestamptz default now())
returns boolean language plpgsql stable security definer set search_path=public as $$
declare item record; tier text; required text; access_rank int; minimum_rank int;
begin
 select id,creator_id,visibility,status,minimum_tier,content_type::text as kind,false as course into item
 from public.contents where id=p_item;
 if not found then
   select id,creator_id,visibility,status,minimum_tier,'curso' as kind,true as course into item from public.courses where id=p_item;
   if not found then return false; end if;
 end if;
 if item.status<>'approved' then
   return coalesce(p_user=item.creator_id or public.has_role(p_user,'admin'),false);
 end if;
 if exists(select 1 from public.classfy_creator_pieces where piece_id=p_item and expires_at<=p_at)
 then return false; end if;
 if item.visibility='free' and item.minimum_tier is null and item.kind in ('short','podcast') then return true; end if;
 if p_user is null then return false; end if;
 -- The NOT VALID publication constraints prevent new free full lessons and courses.
 -- Retain the original signed-in access for published legacy items only.
 if item.visibility='free' and item.minimum_tier is null then return true; end if;
 if item.visibility='paid' then
   if p_user=item.creator_id then return true; end if;
   if item.course then return exists(select 1 from public.course_enrollments where course_id=p_item and user_id=p_user); end if;
   return exists(select 1 from public.purchased_contents where content_id=p_item and user_id=p_user and status in ('confirmed','legacy_confirmed'));
 end if;
 select plan into tier from public.classfy_memberships where subscriber_id=p_user and superseded_at is null and paid_until>p_at;
 if not found then
   select plan::text into tier from public.profiles where id=p_user and (plan_expires_at is null or plan_expires_at>p_at);
   if tier='pro' then tier:='plus'; end if;
 end if;
 required:=coalesce(item.minimum_tier,case when item.visibility='premium' then 'premium' else 'standard' end);
 -- Preserve the original billing key and normalize legacy content thresholds.
 if tier='fundador' then tier:='standard'; end if;
 if required='fundador' then required:='standard'; end if;
 access_rank:=array_position(array['standard','plus','premium'],tier);
 minimum_rank:=array_position(array['standard','plus','premium'],required);
 return coalesce(access_rank>=minimum_rank,false);
end;
$$;
revoke all on function public.classfy_can_watch(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.classfy_can_watch(uuid,uuid,timestamptz) to service_role;
