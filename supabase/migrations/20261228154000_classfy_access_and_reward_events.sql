-- Apply classification supplied by the Studio draft when the submission is created.
create function public.classfy_submission_formats() returns trigger language plpgsql security definer set search_path=public as $$
declare format text; tier text;
begin
 format:=new.snapshot->>'sampleFormat';
 tier:=new.snapshot->>'minimumTier';
 if new.source_type='content' then
   update public.contents set sample_format=case when new.kind='short' then coalesce(format,'cut') when new.kind='podcast' then 'podcast' end,
     minimum_tier=case when visibility='pro' then tier end
   where id=new.source_id and creator_id=new.owner_id and status='pending';
 else
   update public.courses set minimum_tier=case when visibility='pro' then tier end
   where id=new.source_id and creator_id=new.owner_id and status='pending';
 end if;
 return new;
end;
$$;
create trigger classfy_submission_formats after insert on public.publication_submissions
 for each row execute function public.classfy_submission_formats();

-- Do not expose a paid video through a short-format flag or stale legacy plan.
create function public.classfy_playback_allowed(p_item uuid,p_user uuid,p_preview boolean)
returns boolean language plpgsql stable security definer set search_path=public as $$
begin
 if p_preview and p_user is not null and exists(select 1 from public.courses where id=p_item and status='approved')
   and not exists(select 1 from public.classfy_creator_pieces where piece_id=p_item and expires_at<=now())
 then return true; end if;
 return public.classfy_can_watch(p_item,p_user);
end;
$$;
revoke all on function public.classfy_playback_allowed(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.classfy_playback_allowed(uuid,uuid,boolean) to service_role;

create function public.classfy_my_access(p_item uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select public.classfy_can_watch(p_item,auth.uid());
$$;
revoke all on function public.classfy_my_access(uuid) from public,anon;
grant execute on function public.classfy_my_access(uuid) to authenticated;

create function public.classfy_base_award() returns integer
language plpgsql security definer set search_path=public as $$
declare owner_id uuid:=auth.uid(); today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if owner_id is null then raise exception 'login_required'; end if;
 perform set_config('request.jwt.claim.role','service_role',true);
 return public.classfy_award_points(owner_id,'base',owner_id::text||':'||today::text,now());
end;
$$;
revoke all on function public.classfy_base_award() from public,anon;
grant execute on function public.classfy_base_award() to authenticated;

create function public.classfy_complete_mission() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.completed and new.completed_at is not null and exists(
   select 1 from public.courses where id=new.course_id and status='approved' and creator_id<>new.user_id
 ) then
   perform set_config('request.jwt.claim.role','service_role',true);
   perform public.classfy_award_points(new.user_id,'mission',new.id::text,new.completed_at);
 end if;
 return new;
end;
$$;
create trigger classfy_complete_mission after insert or update of completed on public.course_lesson_progress
 for each row when (new.completed) execute function public.classfy_complete_mission();

create function public.classfy_prize(p_user uuid,p_reference text) returns integer
language plpgsql security definer set search_path=public as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'admin_required'; end if;
 perform set_config('request.jwt.claim.role','service_role',true);
 return public.classfy_award_points(p_user,'prize',p_reference,now());
end;
$$;
revoke all on function public.classfy_prize(uuid,text) from public,anon;
grant execute on function public.classfy_prize(uuid,text) to authenticated;

-- Reconcile the credited Points at closing, without a second distribution.
create function public.classfy_close_funds() returns trigger language plpgsql security definer set search_path=public as $$
declare paid numeric; royalty jsonb;
begin
 if old.status='closed' or new.status<>'closed' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||new.year_month,0));
 select coalesce(sum(points),0)/100.0 into paid from public.classfy_point_awards where year_month=new.year_month;
 if paid>new.prm then raise exception 'points_over_fund'; end if;
 new.distributed_amount:=paid;
 royalty:=public.classfy_close_royalties(new.year_month);
 new.settings_snapshot:=jsonb_build_object('pool_percentage',25,'distribution','verified_events','royalties',royalty);
 return new;
end;
$$;
create trigger classfy_close_funds before update of status on public.economic_cycles
 for each row execute function public.classfy_close_funds();
