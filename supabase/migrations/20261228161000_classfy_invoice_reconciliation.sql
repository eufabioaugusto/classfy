-- Real payment references and compensating entries. The original invoice, credits
-- and closed snapshots remain immutable. All amounts in these tables are cents.
create table public.classfy_invoice_payments (
  invoice_id text primary key references public.classfy_invoices(invoice_id),
  payment_id text not null unique check (btrim(payment_id)<>'')
);
create table public.classfy_invoice_reversals (
  event_id text primary key,
  invoice_id text not null references public.classfy_invoice_payments(invoice_id),
  kind text not null check(kind in ('refund','chargeback')),
  reported_cents integer not null check(reported_cents>0),
  gross_delta integer not null check(gross_delta>=0),
  net_delta integer not null check(net_delta>=0),
  creator_delta integer not null check(creator_delta>=0),
  points_delta integer not null check(points_delta>=0),
  created_at timestamptz not null default now()
);
create index classfy_reversals_invoice on public.classfy_invoice_reversals(invoice_id);
create table public.classfy_royalty_reversals (
  event_id text not null references public.classfy_invoice_reversals(event_id),
  ledger_id text not null references public.classfy_creator_ledger(event_id),
  cents integer not null check(cents>0),
  primary key(event_id,ledger_id)
);
alter table public.classfy_invoice_payments enable row level security;
alter table public.classfy_invoice_reversals enable row level security;
alter table public.classfy_royalty_reversals enable row level security;
revoke all on public.classfy_invoice_payments,public.classfy_invoice_reversals,
  public.classfy_royalty_reversals from public,anon,authenticated,service_role;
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
