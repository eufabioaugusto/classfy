-- Revisar o alvo antes de qualquer execução. Este lote exige a expansão anterior.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '30s';
do $$
begin
  if (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'
       and relname like 'classfy_%' and relrowsecurity) <> 18
    or (select count(*) from public.classfy_prices) <> 8
    or (select count(*) from public.classfy_point_rules) <> 4
    or exists(select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r'
      and relname like 'classfy_%' and (has_table_privilege('anon',oid,'select,insert,update,delete')
      or has_table_privilege('authenticated',oid,'select,insert,update,delete')
      or has_table_privilege('service_role',oid,'select,insert,update,delete')))
  then raise exception 'expansion_missing_or_already_active'; end if;
  if exists (select 1 from public.creator_requests where status='pending' group by user_id having count(*)>1)
    then raise exception 'duplicate_pending_creators'; end if;
  if exists(select 1 from public.courses where visibility='free' and status<>'approved')
    or exists(select 1 from public.contents where visibility='free' and content_type not in ('short','podcast','aula')
      and status='approved')
    then raise exception 'legacy_free_catalog_requires_review'; end if;
  if exists(select 1 from public.economic_cycles where status='distributing')
    or exists(
      select 1 from public.economic_cycles c
      join (
        select cycle_id,user_id,cycle_points as balance,0::numeric as events from public.economic_cycle_users
        union all
        select cycle_id,user_id,0::numeric,cycle_points from public.reward_events
      ) entries on entries.cycle_id=c.id
      where c.status='open'
      group by c.id,entries.user_id
      having sum(balance)<>sum(events))
    then raise exception 'legacy_cycle_requires_reconciliation'; end if;
  if exists(select 1 from public.withdraw_requests where status='pending')
    then raise exception 'legacy_pix_requires_reconciliation'; end if;
end;
$$;

-- 20261228140000
alter table public.waitlist add constraint waitlist_creator_application_valid
check (
  type <> 'creator' or (
    length(btrim(name)) between 1 and 150
    and email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    and nullif(btrim(niche), '') is not null
    and nullif(btrim(followers_range), '') is not null
    and social_url ~* '^https?://[^[:space:]]+$'
    and social_url is not null
    and length(btrim(pitch)) between 1 and 3000
    and pitch is not null
  )
) not valid;

-- 20261228141000
-- New publications must use paid access for full lessons and courses.
alter table public.courses add constraint courses_paid_access
  check (visibility <> 'free') not valid;
alter table public.contents add constraint full_lessons_paid_access
  check (content_type <> 'aula' or visibility <> 'free') not valid;

create function public.classfy_first_lesson_preview()
returns trigger language plpgsql set search_path = public as $$
begin
  new.is_preview := new.order_index = 0 and exists (
    select 1 from public.course_modules
    where id = new.module_id and course_id = new.course_id and order_index = 0
  );
  return new;
end;
$$;
create trigger classfy_first_lesson_preview
before insert or update of order_index, module_id, course_id, is_preview on public.course_lessons
for each row execute function public.classfy_first_lesson_preview();

-- 20261228142000
-- Keep historical cycles intact. Until the award rules are set, reserve the
-- subscription fund without distributing it by the old ranking.
update public.platform_settings
set value = jsonb_set(value, '{pool_percentage}', '25'::jsonb)
where key = 'economic_v1';

alter table public.economic_cycles alter column pool_percentage set default 25;
update public.economic_cycles set pool_percentage = 25 where status = 'open';

create or replace function public.calculate_eligible_revenue_v1(p_year_month text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare gross numeric; net numeric;
begin
  if p_year_month !~ '^\d{4}-\d{2}$' then raise exception 'invalid_year_month'; end if;
  select coalesce(sum(gross_amount), 0), coalesce(sum(net_eligible_amount), 0)
    into gross, net from public.revenue_entries
    where year_month = p_year_month and status = 'confirmed' and is_pool_eligible
      and revenue_type in ('subscription_pro', 'subscription_premium');
  return jsonb_build_object('gross_revenue', gross, 'affiliate_deductions', 0,
    'eligible_net_revenue', round(greatest(0, net), 2));
end;
$$;

create or replace function public.close_economic_cycle_v1(p_year_month text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare revenue jsonb; fund numeric; cycle public.economic_cycles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_role_required'; end if;
  if p_year_month !~ '^\d{4}-\d{2}$' or p_year_month >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    then raise exception 'invalid_or_open_cycle'; end if;
  insert into public.economic_cycles(year_month, pool_percentage, economy_version)
    values (p_year_month, 25, 1) on conflict (year_month) do nothing;
  select * into cycle from public.economic_cycles where year_month = p_year_month for update;
  if cycle.status = 'closed' then
    return jsonb_build_object('success', true, 'idempotent', true, 'pool_amount', cycle.prm,
      'distributed_amount', cycle.distributed_amount, 'year_month', p_year_month);
  end if;
  revenue := public.calculate_eligible_revenue_v1(p_year_month);
  fund := round((revenue->>'eligible_net_revenue')::numeric * 0.25, 2);
  update public.economic_cycles set
    gross_revenue = (revenue->>'gross_revenue')::numeric,
    eligible_net_revenue = (revenue->>'eligible_net_revenue')::numeric,
    rbm = (revenue->>'eligible_net_revenue')::numeric, pool_percentage = 25, prm = fund,
    settings_snapshot = jsonb_build_object('pool_percentage',25,'distribution','pending_rules'),
    status = 'closed', closed_at = now(), updated_at = now()
    where id = cycle.id;
  return revenue || jsonb_build_object('success', true, 'year_month', p_year_month,
    'pool_percentage', 25, 'pool_amount', fund, 'distributed_amount', cycle.distributed_amount,
    'distribution', 'pending_rules');
end;
$$;

-- No legacy payout or first-purchase referral commissions during homologation.
revoke execute on function public.distribute_cycle_payout(uuid,uuid,numeric,text,numeric,numeric)
  from public, anon, authenticated, service_role;
revoke execute on function public.process_referral_commission_v1(uuid,numeric,text,text)
  from public, anon, authenticated, service_role;

-- 20261228143000
-- Trusted payment events only. Per-subscription attribution is immutable.

grant select, insert on public.classfy_creator_terms, public.classfy_subscription_attribution,
  public.classfy_creator_ledger to service_role;
grant select on public.classfy_creator_ledger to authenticated;
create policy own_creator_ledger on public.classfy_creator_ledger for select to authenticated
  using (creator_id = auth.uid());

create function public.classfy_record_subscription(
  p_event text, p_subscription text, p_subscriber uuid, p_net_cents bigint,
  p_paid_at timestamptz, p_code text default null, p_clicked_code text default null,
  p_clicked_at timestamptz default null
) returns bigint language plpgsql security invoker set search_path = public as $$
declare attribution public.classfy_subscription_attribution%rowtype;
  chosen_code text; partner uuid; tier text; rate integer; amount bigint;
begin
  if nullif(btrim(p_event),'') is null or nullif(btrim(p_subscription),'') is null
    then raise exception 'missing_payment_reference'; end if;
  select * into attribution from public.classfy_subscription_attribution where subscription_id=p_subscription;
  if not found then
    chosen_code := nullif(btrim(p_code),'');
    if chosen_code is null and p_clicked_at <= p_paid_at and p_clicked_at > p_paid_at - interval '30 days'
      then chosen_code := p_clicked_code; end if;
    if chosen_code is not null then
      select l.user_id,t.modality into partner,tier
      from public.referral_links l join public.classfy_creator_terms t on t.creator_id=l.user_id
      where l.referral_code=chosen_code and t.approved_at<=p_paid_at and l.user_id<>p_subscriber;
      if not found then raise exception 'invalid_creator_code'; end if;
    end if;
    insert into public.classfy_subscription_attribution
      (subscription_id,subscriber_id,creator_id,modality,referral_code,started_at)
      values (p_subscription,p_subscriber,partner,tier,chosen_code,p_paid_at)
      on conflict (subscription_id) do nothing;
    select * into strict attribution from public.classfy_subscription_attribution where subscription_id=p_subscription;
  end if;
  if attribution.subscriber_id <> p_subscriber or p_paid_at < attribution.started_at
    then raise exception 'inconsistent_subscription'; end if;
  rate := case
    when attribution.creator_id is null then 0
    when attribution.modality='curado' then
      case when p_paid_at < attribution.started_at + interval '1 year' then 30 else 15 end
    else case when p_paid_at < attribution.started_at + interval '1 year' then 20 else 10 end
  end;
  insert into public.classfy_creator_ledger
    (event_id,subscription_id,creator_id,kind,occurred_at,base_cents,rate_percent)
    values (p_event,p_subscription,attribution.creator_id,'subscription',p_paid_at,p_net_cents,rate)
    on conflict (event_id) do nothing;
  select creator_cents into amount from public.classfy_creator_ledger
    where event_id=p_event and subscription_id=p_subscription and base_cents=p_net_cents and occurred_at=p_paid_at;
  if not found then raise exception 'payment_reference_conflict'; end if;
  return amount;
end;
$$;
revoke all on function public.classfy_record_subscription(text,text,uuid,bigint,timestamptz,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.classfy_record_subscription(text,text,uuid,bigint,timestamptz,text,text,timestamptz)
  to service_role;

create view public.classfy_creator_monthly_report with (security_invoker=true) as
select creator_id, to_char(occurred_at at time zone 'America/Sao_Paulo','YYYY-MM') as year_month,
  kind, count(*) as events, sum(base_cents) as base_cents, sum(creator_cents) as creator_cents
from public.classfy_creator_ledger where creator_id is not null
group by creator_id, year_month, kind;
revoke all on public.classfy_creator_monthly_report from public,anon;
grant select on public.classfy_creator_monthly_report to authenticated,service_role;

-- 20261228144000
-- A trusted caller supplies the approved royalty base. No automatic valuation
-- from views, watch time or the subscription pool.
create function public.classfy_record_lesson_royalty(p_progress uuid, p_base_cents bigint)
returns bigint language plpgsql security invoker set search_path=public as $$
declare beneficiary uuid; completed_on timestamptz; credit bigint;
begin
  select c.creator_id, p.completed_at into beneficiary, completed_on
    from public.course_lesson_progress p
    join public.courses c on c.id=p.course_id
    join public.course_lessons l on l.id=p.lesson_id and l.course_id=c.id
    join public.classfy_creator_terms t on t.creator_id=c.creator_id
    where p.id=p_progress and p.completed and p.completed_at is not null
      and c.status='approved' and p.user_id<>c.creator_id and p.completed_at>=t.approved_at;
  if not found then raise exception 'eligible_completion_required'; end if;
  insert into public.classfy_creator_ledger(event_id,creator_id,kind,occurred_at,base_cents,rate_percent)
    values ('lesson:'||p_progress, beneficiary, 'royalty', completed_on, p_base_cents, 5)
    on conflict(event_id) do nothing;
  select creator_cents into credit from public.classfy_creator_ledger
    where event_id='lesson:'||p_progress and creator_id=beneficiary and base_cents=p_base_cents;
  if not found then raise exception 'royalty_reference_conflict'; end if;
  return credit;
end;
$$;
revoke all on function public.classfy_record_lesson_royalty(uuid,bigint) from public,anon,authenticated;
grant execute on function public.classfy_record_lesson_royalty(uuid,bigint) to service_role;

-- 20261228150000
-- The legacy plan field remains a compatibility projection for existing clients.

grant select on public.classfy_prices to anon,authenticated,service_role;
grant select on public.classfy_memberships, public.classfy_checkouts to authenticated;
grant select on public.classfy_memberships,public.classfy_checkouts,public.classfy_invoices to service_role;
create policy public_catalog on public.classfy_prices for select using(true);
create policy my_membership on public.classfy_memberships for select to authenticated using(subscriber_id=auth.uid());
create policy my_checkout on public.classfy_checkouts for select to authenticated using(subscriber_id=auth.uid());

create function public.classfy_checkout(p_plan text,p_period text,p_installments integer,
  p_code text default null,p_click text default null,p_clicked_at timestamptz default null)
returns public.classfy_checkouts language plpgsql security definer set search_path=public as $$
declare quote public.classfy_checkouts; chosen text;
begin
 if auth.uid() is null then raise exception 'login_required'; end if;
 chosen := nullif(btrim(p_code),'');
 if chosen is not null and not exists(
   select 1 from public.referral_links l join public.classfy_creator_terms t on l.user_id=t.creator_id
   where l.referral_code=chosen and l.user_id<>auth.uid() and t.approved_at<=now()
 ) then raise exception 'invalid_creator_code'; end if;
 if chosen is not null or p_clicked_at is null or p_clicked_at>now() or p_clicked_at<=now()-interval '30 days'
   or not exists(select 1 from public.referral_links l join public.classfy_creator_terms t on l.user_id=t.creator_id
                 where l.referral_code=p_click and l.user_id<>auth.uid() and t.approved_at<=p_clicked_at)
 then p_click:=null; p_clicked_at:=null; end if;
 insert into public.classfy_checkouts(subscriber_id,plan,period,price_cents,installments,code,clicked_code,clicked_at)
 select auth.uid(),plan,period,cents,p_installments,chosen,p_click,p_clicked_at
 from public.classfy_prices where plan=p_plan and period=p_period returning * into quote;
 if not found then raise exception 'invalid_price'; end if;
 return quote;
end;
$$;
revoke all on function public.classfy_checkout(text,text,integer,text,text,timestamptz) from public,anon;
grant execute on function public.classfy_checkout(text,text,integer,text,text,timestamptz) to authenticated;

create function public.classfy_paid_invoice(p_checkout uuid,p_subscription text,p_invoice text,
 p_paid_at timestamptz,p_period_end timestamptz,p_gross integer,p_net integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare q public.classfy_checkouts; m public.classfy_memberships; old_invoice public.classfy_invoices;
 legacy public.plan_type; credit bigint; first_payment boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 select * into strict q from public.classfy_checkouts where id=p_checkout;
 perform 1 from public.profiles where id=q.subscriber_id for update;
 if p_gross<>q.price_cents or p_net not between 1 and p_gross or p_paid_at<q.created_at-interval '1 minute'
   or p_period_end<=p_paid_at or p_subscription is null or p_invoice is null then raise exception 'invalid_invoice'; end if;
 select * into old_invoice from public.classfy_invoices where invoice_id=p_invoice;
 if found then
   if old_invoice.subscription_id<>p_subscription or old_invoice.net_cents<>p_net or old_invoice.paid_at<>p_paid_at
     or old_invoice.period_end<>p_period_end or not exists(select 1 from public.classfy_memberships where subscription_id=p_subscription and checkout_id=p_checkout)
   then raise exception 'invoice_conflict'; end if;
   return jsonb_build_object('duplicate',true,'plan',q.plan,'paid_until',p_period_end);
 end if;
 select * into m from public.classfy_memberships where subscription_id=p_subscription;
 first_payment:=not found;
 if first_payment then
   if exists(select 1 from public.classfy_memberships where subscriber_id=q.subscriber_id and superseded_at is null and paid_until>p_paid_at)
   then raise exception 'active_membership'; end if;
   update public.classfy_memberships set superseded_at=p_paid_at where subscriber_id=q.subscriber_id and superseded_at is null;
   insert into public.classfy_memberships(subscription_id,checkout_id,subscriber_id,plan,period,paid_until)
   values(p_subscription,q.id,q.subscriber_id,q.plan,q.period,p_period_end);
 else
   if m.checkout_id<>q.id or m.canceled_at is not null or m.superseded_at is not null or p_period_end<=m.paid_until
     or p_paid_at<m.paid_until-interval '1 day' then raise exception 'invalid_renewal'; end if;
   update public.classfy_memberships set paid_until=p_period_end where subscription_id=p_subscription;
 end if;
 insert into public.classfy_invoices values(p_invoice,p_subscription,p_paid_at,p_period_end,p_gross,p_net);
 credit:=public.classfy_record_subscription(p_invoice,p_subscription,q.subscriber_id,p_net,p_paid_at,q.code,q.clicked_code,q.clicked_at);
 legacy:=case when q.plan='premium' then 'premium'::public.plan_type else 'pro'::public.plan_type end;
 perform public.sync_subscription_state_v1(q.subscriber_id,'active',legacy,p_period_end,p_subscription,null,null,null,p_paid_at);
 insert into public.revenue_entries(year_month,revenue_type,amount,source_id,user_id,metadata,status,is_pool_eligible,
   gross_amount,classfy_amount,net_eligible_amount,confirmed_at)
 values(to_char(p_paid_at at time zone 'America/Sao_Paulo','YYYY-MM'),'subscription_'||legacy,p_net/100.0,p_invoice,
   q.subscriber_id,jsonb_build_object('plan',q.plan,'period',q.period),'confirmed',true,p_gross/100.0,p_net/100.0,p_net/100.0,p_paid_at);
 return jsonb_build_object('plan',q.plan,'paid_until',p_period_end,'creator_cents',credit,'duplicate',false);
end;
$$;
revoke all on function public.classfy_paid_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function public.classfy_paid_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) to service_role;

create function public.classfy_cancel(p_subscription text,p_subscriber uuid)
returns timestamptz language plpgsql security definer set search_path=public as $$
declare m public.classfy_memberships;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 perform 1 from public.profiles where id=p_subscriber for update;
 update public.classfy_memberships set canceled_at=coalesce(canceled_at,now())
 where subscription_id=p_subscription and subscriber_id=p_subscriber and superseded_at is null returning * into strict m;
 perform public.sync_subscription_state_v1(p_subscriber,'canceled',case when m.plan='premium' then 'premium'::public.plan_type else 'pro'::public.plan_type end,
   m.paid_until,p_subscription,null,null,null,now());
 return m.paid_until;
end;
$$;
revoke all on function public.classfy_cancel(text,uuid) from public,anon,authenticated;
grant execute on function public.classfy_cancel(text,uuid) to service_role;

-- 20261228151000
-- A cent is one redeemable Point. Historical performance scores remain separate.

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

-- 20261228152000
-- Use the same transaction for the paid invoice, attribution and converted referral.
-- Revenue is inserted last, so it must exist before checking the cap.
create function public.classfy_settle_invoice(p_checkout uuid,p_subscription text,p_invoice text,
 p_paid_at timestamptz,p_period_end timestamptz,p_gross integer,p_net integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb; a public.classfy_subscription_attribution;
begin
 result:=public.classfy_paid_invoice(p_checkout,p_subscription,p_invoice,p_paid_at,p_period_end,p_gross,p_net);
 select * into a from public.classfy_subscription_attribution where subscription_id=p_subscription;
 if a.creator_id is not null and a.started_at=p_paid_at and not (result->>'duplicate')::boolean then
   result:=result||jsonb_build_object('points',public.classfy_award_points(a.creator_id,'referral',p_subscription,p_paid_at));
 end if;
 return result;
end;
$$;
revoke all on function public.classfy_settle_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function public.classfy_settle_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) to service_role;
revoke execute on function public.classfy_paid_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) from service_role;

-- 20261228153000
alter table public.creator_requests add unique(waitlist_id), add foreign key(waitlist_id) references public.waitlist(id);
alter table public.creator_requests add constraint creator_requests_modality_check check(modality in ('curado','perfil_creator'));
create unique index classfy_one_pending_creator on public.creator_requests(user_id) where status='pending';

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

alter table public.contents add constraint contents_sample_format_check check(sample_format in ('trailer','vlog','cut','podcast'));
alter table public.contents add constraint classfy_free_format check(
 visibility<>'free' or content_type in ('short','podcast') or sample_format in ('vlog','trailer') and sample_format is not null
) not valid;
alter table public.contents add constraint classfy_sample_format check(
 sample_format is null or (content_type='short' and sample_format in ('cut','vlog','trailer')) or
 (content_type='podcast' and sample_format='podcast')
);
alter table public.contents add constraint contents_minimum_tier_check check(minimum_tier in ('fundador','standard','plus','premium'));
alter table public.courses add constraint courses_minimum_tier_check check(minimum_tier in ('fundador','standard','plus','premium'));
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

-- 20261228154000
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

-- 20261228155000
create or replace function public.close_economic_cycle_v1(p_year_month text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare revenue jsonb; fund numeric; cycle public.economic_cycles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_role_required'; end if;
  if p_year_month !~ '^\d{4}-\d{2}$' or p_year_month >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    then raise exception 'invalid_or_open_cycle'; end if;
  insert into public.economic_cycles(year_month, pool_percentage, economy_version)
    values (p_year_month, 25, 1) on conflict (year_month) do nothing;
  select * into cycle from public.economic_cycles where year_month = p_year_month for update;
  if cycle.status = 'closed' then
    return jsonb_build_object('success', true, 'idempotent', true, 'pool_amount', cycle.prm,
      'distributed_amount', cycle.distributed_amount, 'year_month', p_year_month);
  end if;
  revenue := public.calculate_eligible_revenue_v1(p_year_month);
  fund := round((revenue->>'eligible_net_revenue')::numeric * 0.25, 2);
  update public.economic_cycles set
    gross_revenue = (revenue->>'gross_revenue')::numeric,
    eligible_net_revenue = (revenue->>'eligible_net_revenue')::numeric,
    rbm = (revenue->>'eligible_net_revenue')::numeric, pool_percentage = 25, prm = fund,
    settings_snapshot = jsonb_build_object('pool_percentage',25,'distribution','pending_rules'),
    status = 'closed', closed_at = now(), updated_at = now()
    where id = cycle.id returning * into cycle;
  return revenue || jsonb_build_object('success', true, 'year_month', p_year_month,
    'pool_percentage', 25, 'pool_amount', fund, 'distributed_amount', cycle.distributed_amount,
    'distribution', 'verified_events', 'royalties',cycle.settings_snapshot->'royalties');
end;
$$;

CREATE OR REPLACE FUNCTION public.run_reconciliation_v1(p_period text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_run_id uuid; v_status text := 'ok'; v_wallets_ok integer := 0;
  v_wallets_drift integer := 0; v_total_drift numeric := 0; v_wallet_issues jsonb := '[]'::jsonb;
  v_cycles_ok integer := 0; v_cycles_drift integer := 0; v_cycle_issues jsonb := '[]'::jsonb;
  v_result jsonb; r record;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
    THEN RAISE EXCEPTION 'admin_required'; END IF;
  FOR r IN
    SELECT w.user_id, w.id wallet_id, w.balance stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted'), 0) from_ledger,
      w.pending_balance pending_stored,
      COALESCE((SELECT sum(wp.amount - wp.reversed_amount) FROM public.wallet_pending wp
        WHERE wp.wallet_id = w.id AND wp.status = 'pending' AND wp.matured_at IS NULL), 0) pending_from_table,
      w.total_earned earned_stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted' AND wt.amount > 0), 0) earned_from_ledger,
      w.reserved_balance reserved_stored,
      COALESCE((SELECT sum(wr.amount) FROM public.withdraw_requests wr
        WHERE wr.wallet_id = w.id AND wr.status = 'pending'), 0) reserved_from_requests
    FROM public.wallets w
  LOOP
    IF abs(r.stored-r.from_ledger) > 0.01 OR abs(r.pending_stored-r.pending_from_table) > 0.01
       OR abs(r.earned_stored-r.earned_from_ledger) > 0.01
       OR abs(r.reserved_stored-r.reserved_from_requests) > 0.01 THEN
      v_wallets_drift := v_wallets_drift + 1;
      v_total_drift := v_total_drift + abs(r.stored-r.from_ledger)
        + abs(r.pending_stored-r.pending_from_table) + abs(r.earned_stored-r.earned_from_ledger)
        + abs(r.reserved_stored-r.reserved_from_requests);
      v_wallet_issues := v_wallet_issues || jsonb_build_object('user_id', r.user_id,
        'wallet_id', r.wallet_id, 'balance_stored', r.stored, 'balance_ledger', r.from_ledger,
        'drift', r.stored-r.from_ledger, 'pending_drift', r.pending_stored-r.pending_from_table,
        'total_earned_drift', r.earned_stored-r.earned_from_ledger,
        'reserved_drift', r.reserved_stored-r.reserved_from_requests);
    ELSE v_wallets_ok := v_wallets_ok + 1; END IF;
  END LOOP;

  FOR r IN
    SELECT ec.id, ec.year_month, ec.distributed_amount stored,
      COALESCE((SELECT sum(wp.amount) FROM public.wallet_pending wp WHERE wp.cycle_id = ec.id), 0)
      + COALESCE((SELECT sum(a.points)/100.0 FROM public.classfy_point_awards a WHERE a.year_month=ec.year_month),0) accounted
    FROM public.economic_cycles ec WHERE ec.status = 'closed'
      AND (p_period IS NULL OR ec.year_month = p_period)
  LOOP
    IF abs(r.stored-r.accounted) > 0.01 THEN
      v_cycles_drift := v_cycles_drift + 1;
      v_cycle_issues := v_cycle_issues || jsonb_build_object('cycle_id', r.id,
        'year_month', r.year_month, 'distributed_stored', r.stored,
        'distributed_from_pending_records', r.accounted, 'drift', r.stored-r.accounted);
    ELSE v_cycles_ok := v_cycles_ok + 1; END IF;
  END LOOP;
  IF v_wallets_drift > 0 OR v_cycles_drift > 0 THEN
    v_status := CASE WHEN v_total_drift > 1 THEN 'error' ELSE 'warning' END;
  END IF;
  v_result := jsonb_build_object('status', v_status, 'period', p_period,
    'wallets_ok', v_wallets_ok, 'wallets_drift', v_wallets_drift,
    'total_drift', v_total_drift, 'cycles_ok', v_cycles_ok,
    'cycles_drift', v_cycles_drift, 'wallet_issues', v_wallet_issues,
    'cycle_issues', v_cycle_issues, 'run_at', now());
  INSERT INTO public.reconciliation_runs(period, wallets_ok, wallets_drift, total_drift,
    cycles_ok, cycles_drift, status, details)
  VALUES (p_period, v_wallets_ok, v_wallets_drift, v_total_drift,
    v_cycles_ok, v_cycles_drift, v_status, v_result) RETURNING id INTO v_run_id;
  RETURN v_result || jsonb_build_object('run_id', v_run_id);
END;
$$;

-- Prevent legacy commission calls from being used to bypass the new ledger.
revoke execute on function public.process_referral_commission_v1(uuid,numeric,text,text) from public,anon,authenticated,service_role;
revoke execute on function public.classfy_record_lesson_royalty(uuid,bigint) from public,anon,authenticated,service_role;

-- 20261228160000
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

-- 20261228161000
-- Real payment references and compensating entries. The original invoice, credits
-- and closed snapshots remain immutable. All amounts in these tables are cents.

grant select on public.classfy_invoice_payments,public.classfy_invoice_reversals,
  public.classfy_royalty_reversals to service_role;
grant select on public.classfy_invoice_reversals,public.classfy_royalty_reversals to authenticated;
create policy own_invoice_reversals on public.classfy_invoice_reversals for select to authenticated
  using (exists(select 1 from public.classfy_creator_ledger l where l.event_id=invoice_id and l.creator_id=auth.uid()));
create policy own_royalty_reversals on public.classfy_royalty_reversals for select to authenticated
  using (exists(select 1 from public.classfy_creator_ledger l where l.event_id=ledger_id and l.creator_id=auth.uid()));

create or replace view public.classfy_creator_monthly_report with (security_invoker=true) as
select l.creator_id,to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM') as year_month,
  l.kind,count(*) as events,
  sum(l.base_cents-coalesce(s.net_delta,0)-coalesce(r.cents,0)*20) as base_cents,
  sum(l.creator_cents-coalesce(s.creator_delta,0)-coalesce(r.cents,0)) as creator_cents
from public.classfy_creator_ledger l
left join (select invoice_id,sum(net_delta) net_delta,sum(creator_delta) creator_delta
  from public.classfy_invoice_reversals group by invoice_id) s on s.invoice_id=l.event_id and l.kind='subscription'
left join (select ledger_id,sum(cents) cents from public.classfy_royalty_reversals group by ledger_id) r
  on r.ledger_id=l.event_id and l.kind='royalty'
where l.creator_id is not null
group by l.creator_id,year_month,l.kind;

-- A single transaction binds the payment to the invoice and posts its original credit.
create function public.classfy_settle_payment(p_checkout uuid,p_subscription text,p_invoice text,
 p_paid_at timestamptz,p_period_end timestamptz,p_gross integer,p_net integer,p_payment text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 if nullif(btrim(p_payment),'') is null then raise exception 'payment_required'; end if;
 result:=public.classfy_settle_invoice(p_checkout,p_subscription,p_invoice,p_paid_at,p_period_end,p_gross,p_net);
 insert into public.classfy_invoice_payments values(p_invoice,p_payment) on conflict(invoice_id) do nothing;
 if not exists(select 1 from public.classfy_invoice_payments where invoice_id=p_invoice and payment_id=p_payment)
 then raise exception 'payment_conflict'; end if;
 return result;
end;
$$;
revoke all on function public.classfy_settle_payment(uuid,text,text,timestamptz,timestamptz,integer,integer,text)
 from public,anon,authenticated;
grant execute on function public.classfy_settle_payment(uuid,text,text,timestamptz,timestamptz,integer,integer,text)
 to service_role;

-- The active fund uses the net amount after reversals. A closed month retains
-- its original snapshot; this view exposes the adjusted balance and any deficit.
create view public.classfy_fund_reconciliation with (security_invoker=true) as
with revenues as (
 select year_month,sum(net_eligible_amount) net from public.revenue_entries
 where status='confirmed' and is_pool_eligible and revenue_type in ('subscription_pro','subscription_premium')
 group by year_month
), points as (
 select year_month,sum(points) issued from public.classfy_point_awards group by year_month
), reversals as (
 select r.year_month,sum(v.points_delta) reversed from public.classfy_invoice_reversals v
 join public.revenue_entries r on r.source_id=v.invoice_id group by r.year_month
), royalties as (
 select to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM') year_month,sum(a.cents) reversed
 from public.classfy_royalty_reversals a join public.classfy_creator_ledger l on l.event_id=a.ledger_id group by 1
)
select m.year_month,coalesce(r.net,0) net_revenue,
 floor(coalesce(r.net,0)*25) points_cap,
 coalesce(p.issued,0)-coalesce(v.reversed,0) points_net,
 greatest(0,coalesce(p.issued,0)-coalesce(v.reversed,0)-floor(coalesce(r.net,0)*25)) points_deficit,
 floor(coalesce(r.net,0)*5) royalty_cap,
 coalesce(c.paid_cents,0)-coalesce(a.reversed,0) royalty_net
from (select year_month from revenues union select year_month from points union
      select year_month from public.classfy_royalty_closures) m
left join revenues r using(year_month) left join points p using(year_month)
left join reversals v using(year_month) left join public.classfy_royalty_closures c using(year_month)
left join royalties a using(year_month);
revoke all on public.classfy_fund_reconciliation from public,anon,authenticated;
grant select on public.classfy_fund_reconciliation to service_role;

create function public.classfy_reverse_invoice(p_payment text,p_invoice text,p_event text,p_kind text,p_amount integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  invoice public.classfy_invoices; source public.revenue_entries; credit public.classfy_creator_ledger;
  existing public.classfy_invoice_reversals; award public.classfy_point_awards;
  prior_gross bigint; prior_net bigint; prior_credit bigint; prior_points bigint;
  refunds bigint; disputes bigint; target_gross bigint; target_net bigint; target_credit bigint;
  debit integer:=0; new_net bigint; new_fund bigint; old_royalty bigint;
  month_key text; requires_review boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 if nullif(btrim(p_payment),'') is null or nullif(btrim(p_event),'') is null or p_kind not in ('refund','chargeback')
   or p_amount is null or p_amount<=0 then raise exception 'invalid_reversal'; end if;
 select i.* into invoice from public.classfy_invoice_payments b join public.classfy_invoices i using(invoice_id)
 where b.payment_id=p_payment for update of i;
 if not found then
   if p_invoice is not null and exists(select 1 from public.classfy_invoices where invoice_id=p_invoice)
     then raise exception 'missing_payment_binding'; end if;
   return jsonb_build_object('matched',false);
 end if;
 if p_invoice is not null and p_invoice<>invoice.invoice_id then raise exception 'reversal_invoice_conflict'; end if;
 if p_amount>invoice.gross_cents then raise exception 'reversal_exceeds_invoice'; end if;
 select * into existing from public.classfy_invoice_reversals where event_id=p_event;
 if found then
   if existing.invoice_id<>invoice.invoice_id or existing.kind<>p_kind or existing.reported_cents<>p_amount
     then raise exception 'reversal_event_conflict'; end if;
   return jsonb_build_object('matched',true,'duplicate',true,'gross_delta',0);
 end if;
 select * into strict source from public.revenue_entries where source_id=invoice.invoice_id for update;
 month_key:=source.year_month;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||month_key,0));
 perform pg_advisory_xact_lock(hashtextextended('classfy-royalty:'||month_key,0));
 select * into strict credit from public.classfy_creator_ledger
   where event_id=invoice.invoice_id and subscription_id=invoice.subscription_id and kind='subscription';
 select coalesce(sum(gross_delta),0),coalesce(sum(net_delta),0),coalesce(sum(creator_delta),0),
   coalesce(sum(points_delta),0),coalesce(max(reported_cents) filter(where kind='refund'),0),
   coalesce(max(reported_cents) filter(where kind='chargeback'),0)
 into prior_gross,prior_net,prior_credit,prior_points,refunds,disputes
 from public.classfy_invoice_reversals where invoice_id=invoice.invoice_id;
 -- Stripe sends cumulative refunds. A dispute is a separate exposure, capped at the original charge.
 if p_kind='refund' then refunds:=greatest(refunds,p_amount); else disputes:=greatest(disputes,p_amount); end if;
 target_gross:=least(invoice.gross_cents,refunds+disputes);
 target_net:=round(invoice.net_cents::numeric*target_gross/invoice.gross_cents);
 new_net:=invoice.net_cents-target_net;
 target_credit:=credit.creator_cents-round(new_net::numeric*credit.rate_percent/100);
 if source.net_eligible_amount*100<>invoice.net_cents-prior_net then raise exception 'revenue_drift'; end if;
 if credit.creator_id is not null and exists(select 1 from public.classfy_subscription_attribution
   where subscription_id=invoice.subscription_id and started_at=invoice.paid_at) then
   select * into award from public.classfy_point_awards where category='referral'
     and evidence=invoice.subscription_id and user_id=credit.creator_id;
   if found then
     debit:=award.points-round(award.points::numeric*new_net/invoice.net_cents)-prior_points;
   end if;
 end if;
 insert into public.classfy_invoice_reversals(event_id,invoice_id,kind,reported_cents,gross_delta,net_delta,creator_delta,points_delta)
 values(p_event,invoice.invoice_id,p_kind,p_amount,target_gross-prior_gross,target_net-prior_net,target_credit-prior_credit,debit);
 update public.revenue_entries set refund_amount=least(refunds,target_gross)/100.0,
   chargeback_amount=(target_gross-least(refunds,target_gross))/100.0,
   net_eligible_amount=new_net/100.0, amount=new_net/100.0,classfy_amount=new_net/100.0,
   status=case when new_net>0 then 'confirmed' when disputes>0 then 'chargeback' else 'refunded' end
 where id=source.id;
 if debit>0 then
   perform public.increment_wallet(credit.creator_id,-debit/100.0,'points_reversal','Estorno de indicação',
     'classfy-points-reversal:'||p_event,null,null,p_event);
 end if;
 -- Recalculate the *net* royalty pool, without altering the original closing.
 select royalty_cap,royalty_net into new_fund,old_royalty from public.classfy_fund_reconciliation where year_month=month_key;
 if old_royalty>new_fund then
   with credits as (
     select l.event_id,l.creator_cents-coalesce((select sum(v.cents) from public.classfy_royalty_reversals v
       where v.ledger_id=l.event_id),0) available
     from public.classfy_creator_ledger l where l.kind='royalty'
       and to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM')=month_key
   ), shares as (
     select *,floor(available*(old_royalty-new_fund)/old_royalty) as portion,
       mod(available*(old_royalty-new_fund),old_royalty) as remainder from credits where available>0
   ), allocations as (
     select event_id,portion+case when row_number() over(order by remainder desc,event_id)
       <=old_royalty-new_fund-sum(portion) over() then 1 else 0 end as cents from shares
   )
   insert into public.classfy_royalty_reversals select p_event,event_id,cents from allocations where cents>0;
 end if;
 select points_deficit>0 or royalty_net>royalty_cap into requires_review from public.classfy_fund_reconciliation where year_month=month_key;
 return jsonb_build_object('matched',true,'duplicate',false,'gross_delta',target_gross-prior_gross,
   'net_delta',target_net-prior_net,'creator_delta',target_credit-prior_credit,'points_delta',debit,
   'review_required',coalesce(requires_review,false));
end;
$$;
revoke all on function public.classfy_reverse_invoice(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.classfy_reverse_invoice(text,text,text,text,integer) to service_role;

-- 20261228162000
create or replace function public.classfy_award_points(p_user uuid,p_category text,p_evidence text,p_at timestamptz)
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
 select coalesce(points_net,0) into used from public.classfy_fund_reconciliation where year_month=month_key;
 used:=coalesce(used,0);
 available:=floor((public.calculate_eligible_revenue_v1(month_key)->>'eligible_net_revenue')::numeric*25) - used;
 awarded:=least(rule.points,available);
 if awarded<=0 then return 0; end if;
 insert into public.classfy_point_awards values(p_category,p_evidence,p_user,p_at,month_key,awarded);
 perform public.increment_wallet(p_user,awarded/100.0,'points','Points · '||p_category,
   'classfy-points:'||p_category||':'||p_evidence);
 return awarded;
end;
$$;
create or replace function public.classfy_close_funds() returns trigger language plpgsql security definer set search_path=public as $$
declare paid numeric; royalty jsonb;
begin
 if old.status='closed' or new.status<>'closed' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||new.year_month,0));
 select points_net/100.0 into paid from public.classfy_fund_reconciliation where year_month=new.year_month;
 paid:=coalesce(paid,0);
 if paid>new.prm then raise exception 'points_over_fund'; end if;
 new.distributed_amount:=paid;
 royalty:=public.classfy_close_royalties(new.year_month);
 new.settings_snapshot:=jsonb_build_object('pool_percentage',25,'distribution','verified_events','royalties',royalty);
 return new;
end;
$$;
CREATE OR REPLACE FUNCTION public.run_reconciliation_v1(p_period text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_run_id uuid; v_status text := 'ok'; v_wallets_ok integer := 0;
  v_wallets_drift integer := 0; v_total_drift numeric := 0; v_wallet_issues jsonb := '[]'::jsonb;
  v_cycles_ok integer := 0; v_cycles_drift integer := 0; v_cycle_issues jsonb := '[]'::jsonb;
  v_result jsonb; r record;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
    THEN RAISE EXCEPTION 'admin_required'; END IF;
  FOR r IN
    SELECT w.user_id, w.id wallet_id, w.balance stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted'), 0) from_ledger,
      w.pending_balance pending_stored,
      COALESCE((SELECT sum(wp.amount - wp.reversed_amount) FROM public.wallet_pending wp
        WHERE wp.wallet_id = w.id AND wp.status = 'pending' AND wp.matured_at IS NULL), 0) pending_from_table,
      w.total_earned earned_stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted' AND wt.amount > 0), 0) earned_from_ledger,
      w.reserved_balance reserved_stored,
      COALESCE((SELECT sum(wr.amount) FROM public.withdraw_requests wr
        WHERE wr.wallet_id = w.id AND wr.status = 'pending'), 0) reserved_from_requests
    FROM public.wallets w
  LOOP
    IF abs(r.stored-r.from_ledger) > 0.01 OR abs(r.pending_stored-r.pending_from_table) > 0.01
       OR abs(r.earned_stored-r.earned_from_ledger) > 0.01
       OR abs(r.reserved_stored-r.reserved_from_requests) > 0.01 THEN
      v_wallets_drift := v_wallets_drift + 1;
      v_total_drift := v_total_drift + abs(r.stored-r.from_ledger)
        + abs(r.pending_stored-r.pending_from_table) + abs(r.earned_stored-r.earned_from_ledger)
        + abs(r.reserved_stored-r.reserved_from_requests);
      v_wallet_issues := v_wallet_issues || jsonb_build_object('user_id', r.user_id,
        'wallet_id', r.wallet_id, 'balance_stored', r.stored, 'balance_ledger', r.from_ledger,
        'drift', r.stored-r.from_ledger, 'pending_drift', r.pending_stored-r.pending_from_table,
        'total_earned_drift', r.earned_stored-r.earned_from_ledger,
        'reserved_drift', r.reserved_stored-r.reserved_from_requests);
    ELSE v_wallets_ok := v_wallets_ok + 1; END IF;
  END LOOP;

  FOR r IN
    SELECT ec.id, ec.year_month, ec.distributed_amount stored,
      COALESCE((SELECT sum(wp.amount) FROM public.wallet_pending wp WHERE wp.cycle_id = ec.id), 0)
      + COALESCE((SELECT sum(a.points)/100.0 FROM public.classfy_point_awards a WHERE a.year_month=ec.year_month),0)
      - COALESCE((SELECT sum(v.points_delta)/100.0 FROM public.classfy_invoice_reversals v
          JOIN public.revenue_entries e ON e.source_id=v.invoice_id
          WHERE e.year_month=ec.year_month AND v.created_at<=ec.closed_at),0) accounted
    FROM public.economic_cycles ec WHERE ec.status = 'closed'
      AND (p_period IS NULL OR ec.year_month = p_period)
  LOOP
    IF abs(r.stored-r.accounted) > 0.01 THEN
      v_cycles_drift := v_cycles_drift + 1;
      v_cycle_issues := v_cycle_issues || jsonb_build_object('cycle_id', r.id,
        'year_month', r.year_month, 'distributed_stored', r.stored,
        'distributed_from_pending_records', r.accounted, 'drift', r.stored-r.accounted);
    ELSE v_cycles_ok := v_cycles_ok + 1; END IF;
  END LOOP;
  IF v_wallets_drift > 0 OR v_cycles_drift > 0 THEN
    v_status := CASE WHEN v_total_drift > 1 THEN 'error' ELSE 'warning' END;
  END IF;
  v_result := jsonb_build_object('status', v_status, 'period', p_period,
    'wallets_ok', v_wallets_ok, 'wallets_drift', v_wallets_drift,
    'total_drift', v_total_drift, 'cycles_ok', v_cycles_ok,
    'cycles_drift', v_cycles_drift, 'wallet_issues', v_wallet_issues,
    'cycle_issues', v_cycle_issues, 'run_at', now());
  INSERT INTO public.reconciliation_runs(period, wallets_ok, wallets_drift, total_drift,
    cycles_ok, cycles_drift, status, details)
  VALUES (p_period, v_wallets_ok, v_wallets_drift, v_total_drift,
    v_cycles_ok, v_cycles_drift, v_status, v_result) RETURNING id INTO v_run_id;
  RETURN v_result || jsonb_build_object('run_id', v_run_id);
END;
$$;

-- An award already paid to an unrelated user is not reversed against that user.
-- A shortfall must be investigated before closing; no additional issuance above the cap.
create view public.classfy_wallet_points with (security_invoker=true) as
select a.user_id,a.category,a.evidence,a.awarded_at,a.year_month,
  a.points-coalesce((select sum(v.points_delta) from public.classfy_invoice_reversals v
   join public.classfy_invoices i using(invoice_id) where i.subscription_id=a.evidence
   and a.category='referral' and v.points_delta>0),0) as points
from public.classfy_point_awards a;
revoke all on public.classfy_wallet_points from public,anon;
grant select on public.classfy_wallet_points to authenticated,service_role;

-- 20261228163000
-- Distinguish events in the same database transaction for closed-cycle reconciliation.
alter table public.classfy_invoice_reversals alter column created_at set default clock_timestamp();
create or replace function public.classfy_close_funds() returns trigger language plpgsql security definer set search_path=public as $$
declare paid numeric; royalty jsonb;
begin
 if old.status='closed' or new.status<>'closed' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||new.year_month,0));
 select points_net/100.0 into paid from public.classfy_fund_reconciliation where year_month=new.year_month;
 paid:=coalesce(paid,0);
 if paid>new.prm then raise exception 'points_over_fund'; end if;
 new.closed_at:=clock_timestamp();
 new.distributed_amount:=paid;
 royalty:=public.classfy_close_royalties(new.year_month);
 new.settings_snapshot:=jsonb_build_object('pool_percentage',25,'distribution','verified_events','royalties',royalty);
 return new;
end;
$$;

-- 20261228164000
-- Use the creator's own RLS-protected ledger to identify the subscription.
-- Reading the balance does not require a grant on the private invoices table.
create or replace view public.classfy_wallet_points with (security_invoker=true) as
select a.user_id,a.category,a.evidence,a.awarded_at,a.year_month,
  a.points-coalesce((select sum(v.points_delta) from public.classfy_invoice_reversals v
    join public.classfy_creator_ledger l on l.event_id=v.invoice_id
    where l.subscription_id=a.evidence and l.creator_id=a.user_id
      and a.category='referral' and v.points_delta>0),0) as points
from public.classfy_point_awards a;

-- 20261228165000
-- Only the database owner may record independently verified, segregated backing.
-- Each reference covers one month only. No funding is created by this migration.

grant select on public.classfy_points_reserves to service_role;

-- Keep the subscription cap visible. The reserve can only cover already issued,
-- non-reversible awards or legacy referral exposure and cannot increase the budget for fresh issuance.
create or replace view public.classfy_fund_reconciliation with (security_invoker=true) as
with revenues as (
 select year_month,sum(net_eligible_amount) net from public.revenue_entries
 where status='confirmed' and is_pool_eligible and revenue_type in ('subscription_pro','subscription_premium')
 group by year_month
), points as (
 select a.year_month,sum(a.points) issued,
   sum(case when a.category<>'referral' then a.points else
     greatest(0,a.points-coalesce(v.reversed,0)-coalesce(floor(r.net_eligible_amount*25),0))
   end) protected
 from public.classfy_point_awards a
 left join public.classfy_subscription_attribution t on a.category='referral' and t.subscription_id=a.evidence
 left join public.classfy_invoices i on i.subscription_id=t.subscription_id and i.paid_at=t.started_at
 left join public.revenue_entries r on r.source_id=i.invoice_id and r.year_month=a.year_month
   and r.status='confirmed' and r.is_pool_eligible and r.revenue_type in ('subscription_pro','subscription_premium')
 left join (select invoice_id,sum(points_delta) reversed from public.classfy_invoice_reversals group by invoice_id) v
   on v.invoice_id=i.invoice_id
 group by a.year_month
), reserves as (
 select year_month,sum(cents) backing from public.classfy_points_reserves group by year_month
), reversals as (
 select r.year_month,sum(v.points_delta) reversed from public.classfy_invoice_reversals v
 join public.revenue_entries r on r.source_id=v.invoice_id group by r.year_month
), royalties as (
 select to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM') year_month,sum(a.cents) reversed
 from public.classfy_royalty_reversals a join public.classfy_creator_ledger l on l.event_id=a.ledger_id group by 1
), totals as (
 select m.year_month,coalesce(r.net,0) net_revenue,
   floor(coalesce(r.net,0)*25) subscription_cap,
   coalesce(p.issued,0)-coalesce(v.reversed,0) points_net,
   coalesce(p.protected,0) protected_points,coalesce(b.backing,0) reserve_points,
   floor(coalesce(r.net,0)*5) royalty_cap,
   coalesce(c.paid_cents,0)-coalesce(a.reversed,0) royalty_net
 from (select year_month from revenues union select year_month from points union
       select year_month from public.classfy_royalty_closures union select year_month from reserves) m
 left join revenues r using(year_month) left join points p using(year_month)
 left join reversals v using(year_month) left join public.classfy_royalty_closures c using(year_month)
 left join royalties a using(year_month) left join reserves b using(year_month)
), covered as (
 select *,least(reserve_points,protected_points,greatest(0,points_net-subscription_cap)) reserve_used
 from totals
)
select year_month,net_revenue,subscription_cap+reserve_used points_cap,points_net,
 greatest(0,points_net-subscription_cap-reserve_used) points_deficit,royalty_cap,royalty_net,
 subscription_cap,protected_points,reserve_points,reserve_used
from covered;

create or replace function public.classfy_award_points(p_user uuid,p_category text,p_evidence text,p_at timestamptz)
returns integer language plpgsql security definer set search_path=public as $$
declare rule public.classfy_point_rules; month_key text; day_key date; fund public.classfy_fund_reconciliation; available bigint; invoice_cap bigint;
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
 if p_category='referral' then
   select floor(r.net_eligible_amount*25) into invoice_cap
   from public.classfy_subscription_attribution a
   join public.classfy_invoices i on i.subscription_id=a.subscription_id and i.paid_at=a.started_at
   join public.revenue_entries r on r.source_id=i.invoice_id and r.year_month=month_key
   where a.subscription_id=p_evidence and a.creator_id=p_user and a.subscriber_id<>p_user
     and a.started_at=p_at and r.status='confirmed' and r.is_pool_eligible
     and r.revenue_type in ('subscription_pro','subscription_premium');
   if not found then raise exception 'conversion_required'; end if;
 end if;
 if p_category='base' and p_evidence<>p_user::text||':'||day_key::text then raise exception 'invalid_daily_base'; end if;
 if exists(select 1 from public.economic_cycles where year_month=month_key and status='closed') then return 0; end if;
 if (select count(*) from public.classfy_point_awards where user_id=p_user and category=p_category
   and (awarded_at at time zone 'America/Sao_Paulo')::date=day_key)>=rule.daily_limit then return 0; end if;
 select * into fund from public.classfy_fund_reconciliation where year_month=month_key;
 if not found or fund.protected_points>fund.reserve_points then return 0; end if;
 available:=fund.subscription_cap-fund.points_net;
 if p_category='referral' then
   available:=least(available,invoice_cap);
 else
   available:=least(available,fund.reserve_points-fund.protected_points);
 end if;
 awarded:=least(rule.points,available);
 if awarded<=0 then return 0; end if;
 insert into public.classfy_point_awards values(p_category,p_evidence,p_user,p_at,month_key,awarded);
 perform public.increment_wallet(p_user,awarded/100.0,'points','Points · '||p_category,
   'classfy-points:'||p_category||':'||p_evidence);
 return awarded;
end;
$$;
create or replace function public.classfy_reverse_invoice(p_payment text,p_invoice text,p_event text,p_kind text,p_amount integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  invoice public.classfy_invoices; source public.revenue_entries; credit public.classfy_creator_ledger;
  existing public.classfy_invoice_reversals; award public.classfy_point_awards;
  prior_gross bigint; prior_net bigint; prior_credit bigint; prior_points bigint;
  refunds bigint; disputes bigint; target_gross bigint; target_net bigint; target_credit bigint;
  debit integer:=0; new_net bigint; new_fund bigint; old_royalty bigint;
  month_key text; requires_review boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_required'; end if;
 if nullif(btrim(p_payment),'') is null or nullif(btrim(p_event),'') is null or p_kind not in ('refund','chargeback')
   or p_amount is null or p_amount<=0 then raise exception 'invalid_reversal'; end if;
 select i.* into invoice from public.classfy_invoice_payments b join public.classfy_invoices i using(invoice_id)
 where b.payment_id=p_payment for update of i;
 if not found then
   if p_invoice is not null and exists(select 1 from public.classfy_invoices where invoice_id=p_invoice)
     then raise exception 'missing_payment_binding'; end if;
   return jsonb_build_object('matched',false);
 end if;
 if p_invoice is not null and p_invoice<>invoice.invoice_id then raise exception 'reversal_invoice_conflict'; end if;
 if p_amount>invoice.gross_cents then raise exception 'reversal_exceeds_invoice'; end if;
 select * into existing from public.classfy_invoice_reversals where event_id=p_event;
 if found then
   if existing.invoice_id<>invoice.invoice_id or existing.kind<>p_kind or existing.reported_cents<>p_amount
     then raise exception 'reversal_event_conflict'; end if;
   return jsonb_build_object('matched',true,'duplicate',true,'gross_delta',0);
 end if;
 select * into strict source from public.revenue_entries where source_id=invoice.invoice_id for update;
 month_key:=source.year_month;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||month_key,0));
 perform pg_advisory_xact_lock(hashtextextended('classfy-royalty:'||month_key,0));
 select * into strict credit from public.classfy_creator_ledger
   where event_id=invoice.invoice_id and subscription_id=invoice.subscription_id and kind='subscription';
 select coalesce(sum(gross_delta),0),coalesce(sum(net_delta),0),coalesce(sum(creator_delta),0),
   coalesce(sum(points_delta),0),coalesce(max(reported_cents) filter(where kind='refund'),0),
   coalesce(max(reported_cents) filter(where kind='chargeback'),0)
 into prior_gross,prior_net,prior_credit,prior_points,refunds,disputes
 from public.classfy_invoice_reversals where invoice_id=invoice.invoice_id;
 -- Stripe sends cumulative refunds. A dispute is a separate exposure, capped at the original charge.
 if p_kind='refund' then refunds:=greatest(refunds,p_amount); else disputes:=greatest(disputes,p_amount); end if;
 target_gross:=least(invoice.gross_cents,refunds+disputes);
 target_net:=round(invoice.net_cents::numeric*target_gross/invoice.gross_cents);
 new_net:=invoice.net_cents-target_net;
 target_credit:=credit.creator_cents-round(new_net::numeric*credit.rate_percent/100);
 if source.net_eligible_amount*100<>invoice.net_cents-prior_net then raise exception 'revenue_drift'; end if;
 if credit.creator_id is not null and exists(select 1 from public.classfy_subscription_attribution
   where subscription_id=invoice.subscription_id and started_at=invoice.paid_at) then
   select * into award from public.classfy_point_awards where category='referral'
     and evidence=invoice.subscription_id and user_id=credit.creator_id;
   if found then
     debit:=award.points-least(round(award.points::numeric*new_net/invoice.net_cents),
       floor(new_net::numeric/4))-prior_points;
   end if;
 end if;
 insert into public.classfy_invoice_reversals(event_id,invoice_id,kind,reported_cents,gross_delta,net_delta,creator_delta,points_delta)
 values(p_event,invoice.invoice_id,p_kind,p_amount,target_gross-prior_gross,target_net-prior_net,target_credit-prior_credit,debit);
 update public.revenue_entries set refund_amount=least(refunds,target_gross)/100.0,
   chargeback_amount=(target_gross-least(refunds,target_gross))/100.0,
   net_eligible_amount=new_net/100.0, amount=new_net/100.0,classfy_amount=new_net/100.0,
   status=case when new_net>0 then 'confirmed' when disputes>0 then 'chargeback' else 'refunded' end
 where id=source.id;
 if debit>0 then
   perform public.increment_wallet(credit.creator_id,-debit/100.0,'points_reversal','Estorno de indicação',
     'classfy-points-reversal:'||p_event,null,null,p_event);
 end if;
 -- Recalculate the *net* royalty pool, without altering the original closing.
 select royalty_cap,royalty_net into new_fund,old_royalty from public.classfy_fund_reconciliation where year_month=month_key;
 if old_royalty>new_fund then
   with credits as (
     select l.event_id,l.creator_cents-coalesce((select sum(v.cents) from public.classfy_royalty_reversals v
       where v.ledger_id=l.event_id),0) available
     from public.classfy_creator_ledger l where l.kind='royalty'
       and to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM')=month_key
   ), shares as (
     select *,floor(available*(old_royalty-new_fund)/old_royalty) as portion,
       mod(available*(old_royalty-new_fund),old_royalty) as remainder from credits where available>0
   ), allocations as (
     select event_id,portion+case when row_number() over(order by remainder desc,event_id)
       <=old_royalty-new_fund-sum(portion) over() then 1 else 0 end as cents from shares
   )
   insert into public.classfy_royalty_reversals select p_event,event_id,cents from allocations where cents>0;
 end if;
 select points_deficit>0 or royalty_net>royalty_cap into requires_review from public.classfy_fund_reconciliation where year_month=month_key;
 return jsonb_build_object('matched',true,'duplicate',false,'gross_delta',target_gross-prior_gross,
   'net_delta',target_net-prior_net,'creator_delta',target_credit-prior_credit,'points_delta',debit,
   'review_required',coalesce(requires_review,false));
end;
$$;

-- 20261228170000
-- Fundador is a Standard launch price. No historical payments or subscriptions are rewritten.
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
 if p_user=item.creator_id or public.has_role(p_user,'admin') then return true; end if;
 if item.status<>'approved' or exists(select 1 from public.classfy_creator_pieces where piece_id=p_item and expires_at<=p_at)
 then return false; end if;
 if item.visibility='free' and item.kind in ('short','podcast') then return true; end if;
 if p_user is null then return false; end if;
 -- The NOT VALID publication constraints prevent new free full lessons and courses.
 -- Retain the original signed-in access for published legacy items only.
 if item.visibility='free' and (item.course or item.kind='aula') then return true; end if;
 if item.visibility='paid' then
   if item.course then return exists(select 1 from public.course_enrollments where course_id=p_item and user_id=p_user); end if;
   return exists(select 1 from public.purchased_contents where content_id=p_item and user_id=p_user and status in ('confirmed','legacy_confirmed'));
 end if;
 select plan into tier from public.classfy_memberships where subscriber_id=p_user and superseded_at is null and paid_until>p_at;
 if not found then
   select plan::text into tier from public.profiles where id=p_user and (plan_expires_at is null or plan_expires_at>p_at);
   if tier='pro' then return item.visibility<>'premium' and item.minimum_tier is distinct from 'premium'; end if;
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

-- 20261228171000
-- Existing checkouts retain their original price and invoice history.
update public.classfy_prices set cents = monthly.cents * 10
from public.classfy_prices monthly
where classfy_prices.plan = monthly.plan and classfy_prices.period = 'annual' and monthly.period = 'monthly';

-- Report only the signed-in creator's totals. Membership rows are private to subscribers.
create function public.classfy_creator_plan_report()
returns table(year_month text, plan text, creator_cents bigint)
language sql stable security definer set search_path = ''
as $$
  select to_char(l.occurred_at at time zone 'America/Sao_Paulo','YYYY-MM'),
         m.plan, sum(l.creator_cents - coalesce(r.delta,0))::bigint
  from public.classfy_creator_ledger l
  join public.classfy_memberships m on m.subscription_id = l.subscription_id
  left join lateral (
    select sum(x.creator_delta) as delta
    from public.classfy_invoice_reversals x where x.invoice_id = l.event_id
  ) r on true
  where l.kind = 'subscription' and l.creator_id = auth.uid()
  group by 1,2
  order by 1 desc,2;
$$;
revoke all on function public.classfy_creator_plan_report() from public,anon;
grant execute on function public.classfy_creator_plan_report() to authenticated;

-- 20261228172000
-- Only the catalogue changes. Existing checkouts and invoices retain their original totals.
update public.classfy_prices
set cents = (case plan when 'fundador' then 990 when 'standard' then 990 when 'plus' then 1990 when 'premium' then 3990 end)
          * (case period when 'annual' then 10 else 1 end)
where plan in ('fundador','standard','plus','premium');

-- 20261228173000
-- The browser keeps a random credential. Only its hash is stored on the server.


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

-- 20261228174000
-- Independent awards can coexist. The founder badge always has a paid subscription as its origin.


-- Match the immutable checkout snapshot, including the original Fundador offer.
create function public.classfy_grant_founder(p_invoice text)
returns void language sql security definer set search_path=pg_catalog,public as $$
  insert into public.classfy_profile_badges(user_id,badge,granted_at,subscription_id)
  select m.subscriber_id,'fundador',i.paid_at,m.subscription_id
  from public.classfy_invoice_payments p
  join public.classfy_invoices i on i.invoice_id=p.invoice_id
  join public.classfy_memberships m on m.subscription_id=i.subscription_id
  join public.classfy_checkouts q on q.id=m.checkout_id and q.subscriber_id=m.subscriber_id
  where p.invoice_id=p_invoice
    and (q.plan='fundador' or (q.plan='standard' and
      (q.period,q.price_cents) in (('monthly',990),('annual',9900))))
  on conflict(user_id,badge) do update
    set subscription_id=excluded.subscription_id,granted_at=excluded.granted_at
    where classfy_profile_badges.subscription_id is distinct from excluded.subscription_id
      and classfy_profile_badges.granted_at <= excluded.granted_at;
$$;
revoke all on function public.classfy_grant_founder(text) from public,anon,authenticated,service_role;

create function public.classfy_founder_payment()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform public.classfy_grant_founder(new.invoice_id);
  return new;
end;
$$;
revoke all on function public.classfy_founder_payment() from public,anon,authenticated,service_role;
create trigger classfy_grant_founder_on_payment after insert on public.classfy_invoice_payments
for each row execute function public.classfy_founder_payment();

-- Backfill only linked payments. The visibility check also covers prior cancellations.
do $$
declare payment record;
begin
  for payment in
    select distinct on (m.subscription_id) i.invoice_id
    from public.classfy_memberships m
    join public.classfy_invoices i using(subscription_id)
    join public.classfy_invoice_payments p using(invoice_id)
    where m.plan in ('fundador','standard')
    order by m.subscription_id,i.paid_at,i.invoice_id
  loop
    perform public.classfy_grant_founder(payment.invoice_id);
  end loop;
end;
$$;

create function public.classfy_visible_badges(p_user uuid)
returns text[] language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(array_agg(b.badge order by b.granted_at,b.badge),array[]::text[])
  from public.classfy_profile_badges b
  where b.user_id=p_user
    and (auth.uid()=p_user or exists(select 1 from public.profiles p where p.id=p_user and p.creator_status='approved'))
    -- A plan change supersedes a subscription. Only a cancellation ends the badge.
    and (b.badge<>'fundador' or not exists(
      select 1 from public.classfy_memberships m
      where m.subscriber_id=b.user_id and m.canceled_at>=b.granted_at
    ));
$$;
revoke all on function public.classfy_visible_badges(uuid) from public,anon;
grant execute on function public.classfy_visible_badges(uuid) to authenticated;

commit;
