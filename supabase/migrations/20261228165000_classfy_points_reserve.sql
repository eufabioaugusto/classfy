-- Only the database owner may record independently verified, segregated backing.
-- Each reference covers one month only. No funding is created by this migration.
create table public.classfy_points_reserves (
  funding_reference text primary key check (btrim(funding_reference)<>''),
  year_month text not null check (year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cents bigint not null check (cents>0),
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.classfy_points_reserves enable row level security;
revoke all on public.classfy_points_reserves from public,anon,authenticated,service_role;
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
