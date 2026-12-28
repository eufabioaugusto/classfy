alter table public.creator_requests add column waitlist_id uuid unique references public.waitlist(id);
alter table public.creator_requests add column modality text check(modality in ('curado','perfil_creator'));
create unique index classfy_one_pending_creator on public.creator_requests(user_id) where status='pending';
create table public.classfy_creator_pieces(
 creator_id uuid not null references public.classfy_creator_terms(creator_id),
 piece_id uuid not null unique,
 kind text not null check(kind in ('episode','probation','long')),
 approved_at timestamptz not null default now(),
 reviewer uuid not null references public.profiles(id),
 expires_at timestamptz,
 primary key(creator_id,piece_id)
);
alter table public.classfy_creator_pieces enable row level security;
revoke all on public.classfy_creator_pieces from public,anon,authenticated,service_role;
grant select on public.classfy_creator_pieces to authenticated,service_role;
create policy classfy_pieces_read on public.classfy_creator_pieces for select to authenticated
 using(creator_id=auth.uid() or public.has_role(auth.uid(),'admin'));

create function public.classfy_link_application(p_user uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare candidate public.waitlist; request_id uuid; identity_email text;
begin
 select lower(btrim(email)) into identity_email from auth.users where id=p_user and email_confirmed_at is not null;
 if identity_email is null then return null; end if;
 perform 1 from public.profiles where id=p_user for update;
 if not found then return null; end if;
 select * into candidate from public.waitlist w where w.type='creator' and lower(btrim(w.email))=identity_email
   and w.pitch is not null and not exists(select 1 from public.creator_requests r where r.waitlist_id=w.id)
 order by w.created_at desc,w.id limit 1;
 if not found or exists(select 1 from public.creator_requests where user_id=p_user and status in ('pending','approved'))
   then return null; end if;
 insert into public.creator_requests(user_id,channel_name,bio,waitlist_id)
 values(p_user,candidate.name,candidate.pitch,candidate.id) returning id into request_id;
 perform set_config('classfy.authorized_profile_operation','on',true);
 update public.profiles set creator_status='pending' where id=p_user;
 return request_id;
end;
$$;
revoke all on function public.classfy_link_application(uuid) from public,anon,authenticated;
grant execute on function public.classfy_link_application(uuid) to service_role;

create function public.classfy_application_trigger() returns trigger
language plpgsql security definer set search_path=public as $$
declare owner_id uuid;
begin
 if tg_table_name='waitlist' then
   if new.type<>'creator' then return new; end if;
   select id into owner_id from auth.users where lower(btrim(email))=lower(btrim(new.email)) and email_confirmed_at is not null;
 else owner_id:=new.id; end if;
 if owner_id is not null then perform public.classfy_link_application(owner_id); end if;
 return new;
end;
$$;
create trigger classfy_application_after_signup after insert or update of email_confirmed_at on auth.users
 for each row execute function public.classfy_application_trigger();
create trigger classfy_application_after_form after insert on public.waitlist
 for each row execute function public.classfy_application_trigger();

create function public.classfy_review_creator(p_request uuid,p_modality text,p_reason text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'admin_required'; end if;
 if p_modality not in ('curado','perfil_creator') or p_modality is null then raise exception 'modality_required'; end if;
 result:=public.review_creator_request_v1(p_request,true,p_reason);
 update public.creator_requests set modality=p_modality where id=p_request;
 insert into public.classfy_creator_terms values((result->>'user_id')::uuid,p_modality,now());
 return result||jsonb_build_object('modality',p_modality);
end;
$$;
revoke all on function public.classfy_review_creator(uuid,text,text) from public,anon;
grant execute on function public.classfy_review_creator(uuid,text,text) to authenticated;

create function public.classfy_approve_piece(p_piece uuid,p_kind text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare owner_id uuid; tier text; trials integer; episode boolean; expiry timestamptz;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'admin_required'; end if;
 select creator_id into owner_id from public.contents where id=p_piece and status='pending' for update;
 if not found then select creator_id into owner_id from public.courses where id=p_piece and status='pending' for update; end if;
 if owner_id is null then raise exception 'pending_piece_required'; end if;
 select modality into strict tier from public.classfy_creator_terms where creator_id=owner_id for update;
 select count(*) filter(where kind='probation'),coalesce(bool_or(kind='episode'),false)
 into trials,episode from public.classfy_creator_pieces where creator_id=owner_id;
 if tier='perfil_creator' then
   if not episode and p_kind<>'episode' then raise exception 'episode_required'; end if;
   if episode and trials<3 and p_kind<>'probation' then raise exception 'probation_required'; end if;
   if trials>=3 and p_kind<>'long' then raise exception 'probation_complete'; end if;
 else
   if p_kind<>'long' then raise exception 'curated_long_required'; end if;
 end if;
 if p_kind='long' then expiry:=now()+interval '12 months'; end if;
 insert into public.classfy_creator_pieces(creator_id,piece_id,kind,reviewer,expires_at)
 values(owner_id,p_piece,p_kind,auth.uid(),expiry);
 update public.contents set status='approved',published_at=now() where id=p_piece;
 update public.courses set status='approved',published_at=now() where id=p_piece;
 return jsonb_build_object('kind',p_kind,'probation',trials+case when p_kind='probation' then 1 else 0 end,'expires_at',expiry);
end;
$$;
revoke all on function public.classfy_approve_piece(uuid,text) from public,anon;
grant execute on function public.classfy_approve_piece(uuid,text) to authenticated;

alter table public.contents add column sample_format text check(sample_format in ('trailer','vlog','cut','podcast'));
alter table public.contents add constraint classfy_free_format check(
 visibility<>'free' or content_type in ('short','podcast') or sample_format in ('vlog','trailer') and sample_format is not null
) not valid;
alter table public.contents add constraint classfy_sample_format check(
 sample_format is null or (content_type='short' and sample_format in ('cut','vlog','trailer')) or
 (content_type='podcast' and sample_format='podcast')
);
alter table public.contents add column minimum_tier text check(minimum_tier in ('fundador','standard','plus','premium'));
alter table public.courses add column minimum_tier text check(minimum_tier in ('fundador','standard','plus','premium'));
create function public.classfy_can_watch(p_item uuid,p_user uuid,p_at timestamptz default now())
returns boolean language plpgsql stable security definer set search_path=public as $$
declare item record; tier text; required text; access_rank int; minimum_rank int;
begin
 select id,creator_id,visibility,status,minimum_tier,content_type::text as kind,false as course into item
 from public.contents where id=p_item;
 if not found then
   select id,creator_id,visibility,status,minimum_tier,'curso' as kind,true as course into item from public.courses where id=p_item;
   if not found then return false; end if;
 end if;
 if p_user=item.creator_id or public.has_role(p_user,'admin') then return true; end if;
 if item.status<>'approved' or exists(select 1 from public.classfy_creator_pieces where piece_id=p_item and expires_at<=p_at)
 then return false; end if;
 if item.visibility='free' and item.kind in ('short','podcast') then return true; end if;
 if p_user is null then return false; end if;
 if item.visibility='paid' then
   if item.course then return exists(select 1 from public.course_enrollments where course_id=p_item and user_id=p_user); end if;
   return exists(select 1 from public.purchased_contents where content_id=p_item and user_id=p_user and status in ('confirmed','legacy_confirmed'));
 end if;
 select plan into tier from public.classfy_memberships where subscriber_id=p_user and superseded_at is null and paid_until>p_at;
 if not found then
   select plan::text into tier from public.profiles where id=p_user and (plan_expires_at is null or plan_expires_at>p_at);
   if tier='pro' then return item.visibility<>'premium' and item.minimum_tier is distinct from 'premium'; end if;
 end if;
 required:=coalesce(item.minimum_tier,case when item.visibility='premium' then 'premium' else 'fundador' end);
 access_rank:=array_position(array['fundador','standard','plus','premium'],tier);
 minimum_rank:=array_position(array['fundador','standard','plus','premium'],required);
 return coalesce(access_rank>=minimum_rank,false);
end;
$$;
revoke all on function public.classfy_can_watch(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.classfy_can_watch(uuid,uuid,timestamptz) to service_role;
