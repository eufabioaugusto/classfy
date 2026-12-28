-- A cent is one redeemable Point. Historical performance scores remain separate.
create table public.classfy_point_rules (
  category text primary key check(category in ('referral','mission','prize','base')),
  points integer not null check(points>0),
  daily_limit integer not null check(daily_limit>0)
);
-- Local calibration. A converted subscription is worth more than routine activity.
insert into public.classfy_point_rules values ('referral',1000,3),('mission',100,3),('prize',500,1),('base',5,1);
create table public.classfy_point_awards (
  category text not null references public.classfy_point_rules(category),
  evidence text not null,
  user_id uuid not null references public.profiles(id),
  awarded_at timestamptz not null,
  year_month text not null,
  points integer not null check(points>0),
  primary key(category,evidence)
);
create table public.classfy_identity_checks (
  user_id uuid primary key references public.profiles(id),
  verified_at timestamptz not null,
  revoked_at timestamptz,
  verification_reference text not null unique
);
create table public.classfy_royalty_closures (
  year_month text primary key,
  fund_cents bigint not null,
  paid_cents bigint not null check(paid_cents between 0 and fund_cents),
  completions bigint not null
);
alter table public.classfy_point_rules enable row level security;
alter table public.classfy_point_awards enable row level security;
alter table public.classfy_identity_checks enable row level security;
alter table public.classfy_royalty_closures enable row level security;
revoke all on public.classfy_point_rules,public.classfy_point_awards,public.classfy_identity_checks,
 public.classfy_royalty_closures from public,anon,authenticated,service_role;
grant select on public.classfy_point_awards,public.classfy_identity_checks to authenticated;
grant select,insert,update on public.classfy_identity_checks to service_role;
grant select on public.classfy_point_awards,public.classfy_royalty_closures to service_role;
create policy my_point_awards on public.classfy_point_awards for select to authenticated using(user_id=auth.uid());
create policy my_identity on public.classfy_identity_checks for select to authenticated using(user_id=auth.uid());

create function public.classfy_award_points(p_user uuid,p_category text,p_evidence text,p_at timestamptz)
returns integer language plpgsql security definer set search_path=public as $$
declare rule public.classfy_point_rules; month_key text; day_key date; used bigint; available bigint;
 awarded integer; prior public.classfy_point_awards;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 if nullif(btrim(p_evidence),'') is null or p_at is null then raise exception 'missing_evidence'; end if;
 month_key:=to_char(p_at at time zone 'America/Sao_Paulo','YYYY-MM');
 day_key:=(p_at at time zone 'America/Sao_Paulo')::date;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||month_key,0));
 select * into prior from public.classfy_point_awards where category=p_category and evidence=p_evidence;
 if found then
   if prior.user_id<>p_user then raise exception 'evidence_conflict'; end if;
   return prior.points;
 end if;
 select * into strict rule from public.classfy_point_rules where category=p_category;
 if p_category='referral' and not exists (
   select 1 from public.classfy_subscription_attribution a
   join public.classfy_invoices i on i.subscription_id=a.subscription_id
   where a.subscription_id=p_evidence and a.creator_id=p_user and a.subscriber_id<>p_user and a.started_at=p_at
 ) then raise exception 'conversion_required'; end if;
 if p_category='base' and p_evidence<>p_user::text||':'||day_key::text then raise exception 'invalid_daily_base'; end if;
 if exists(select 1 from public.economic_cycles where year_month=month_key and status='closed') then return 0; end if;
 if (select count(*) from public.classfy_point_awards where user_id=p_user and category=p_category
   and (awarded_at at time zone 'America/Sao_Paulo')::date=day_key)>=rule.daily_limit then return 0; end if;
 select coalesce(sum(points),0) into used from public.classfy_point_awards where year_month=month_key;
 available:=floor((public.calculate_eligible_revenue_v1(month_key)->>'eligible_net_revenue')::numeric*25) - used;
 awarded:=least(rule.points,available);
 if awarded<=0 then return 0; end if;
 insert into public.classfy_point_awards values(p_category,p_evidence,p_user,p_at,month_key,awarded);
 perform public.increment_wallet(p_user,awarded/100.0,'points','Points · '||p_category,
   'classfy-points:'||p_category||':'||p_evidence);
 return awarded;
end;
$$;
revoke all on function public.classfy_award_points(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.classfy_award_points(uuid,text,text,timestamptz) to service_role;

create function public.classfy_require_identity() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.amount<10 then raise exception 'minimum_pix_10'; end if;
 if not exists(select 1 from public.classfy_identity_checks where user_id=new.user_id
    and verified_at<=now() and revoked_at is null) then raise exception 'identity_required'; end if;
 return new;
end;
$$;
create trigger classfy_verified_pix before insert on public.withdraw_requests for each row execute function public.classfy_require_identity();

-- Close the royalty fund once, allocating whole cents deterministically by completion.
create function public.classfy_close_royalties(p_month text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare fund bigint; total bigint; paid bigint; result public.classfy_royalty_closures;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 if p_month !~ '^\d{4}-\d{2}$' or p_month>=to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM')
 then raise exception 'invalid_or_open_cycle'; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-royalty:'||p_month,0));
 select * into result from public.classfy_royalty_closures where year_month=p_month;
 if found then return to_jsonb(result); end if;
 fund:=floor((public.calculate_eligible_revenue_v1(p_month)->>'eligible_net_revenue')::numeric*5);
 with completed as (
   select p.id,p.completed_at,c.creator_id,row_number() over(order by p.completed_at,p.id) as pos,count(*) over() as n
   from public.course_lesson_progress p join public.courses c on c.id=p.course_id
   join public.course_lessons l on l.id=p.lesson_id and l.course_id=c.id
   join public.classfy_creator_terms t on t.creator_id=c.creator_id
   where p.completed and p.completed_at>=t.approved_at and p.user_id<>c.creator_id and c.status='approved'
     and to_char(p.completed_at at time zone 'America/Sao_Paulo','YYYY-MM')=p_month
 ), shares as (
   select *,fund/n+case when pos<=fund%n then 1 else 0 end as cents from completed
 ), credited as (
   insert into public.classfy_creator_ledger(event_id,creator_id,kind,occurred_at,base_cents,rate_percent)
   select 'lesson:'||id,creator_id,'royalty',completed_at,cents*20,5 from shares where cents>0
   returning creator_cents
 )
 select (select count(*) from completed),coalesce(sum(creator_cents),0) into total,paid from credited;
 insert into public.classfy_royalty_closures values(p_month,fund,paid,total) returning * into result;
 return to_jsonb(result);
end;
$$;
revoke all on function public.classfy_close_royalties(text) from public,anon,authenticated;
grant execute on function public.classfy_close_royalties(text) to service_role;
revoke execute on function public.classfy_record_lesson_royalty(uuid,bigint) from service_role;
