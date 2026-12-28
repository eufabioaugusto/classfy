-- The legacy plan field remains a compatibility projection for existing clients.
create table public.classfy_prices (
  plan text not null check (plan in ('fundador','standard','plus','premium')),
  period text not null check (period in ('annual','monthly')),
  cents integer not null check (cents>0),
  primary key(plan,period)
);
insert into public.classfy_prices values
 ('fundador','annual',11880), ('fundador','monthly',1990),
 ('standard','annual',17880), ('standard','monthly',2490),
 ('plus','annual',29880), ('plus','monthly',3990),
 ('premium','annual',47880), ('premium','monthly',5990);

create table public.classfy_checkouts (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.profiles(id),
  plan text not null,
  period text not null,
  price_cents integer not null,
  installments integer not null check (installments between 1 and 12 and (period='annual' or installments=1)),
  code text,
  clicked_code text,
  clicked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key(plan,period) references public.classfy_prices(plan,period)
);
create table public.classfy_memberships (
  subscription_id text primary key,
  checkout_id uuid not null unique references public.classfy_checkouts(id),
  subscriber_id uuid not null references public.profiles(id),
  plan text not null,
  period text not null,
  paid_until timestamptz not null,
  canceled_at timestamptz,
  superseded_at timestamptz,
  foreign key(plan,period) references public.classfy_prices(plan,period)
);
create unique index classfy_membership_current on public.classfy_memberships(subscriber_id) where superseded_at is null;
create table public.classfy_invoices (
  invoice_id text primary key,
  subscription_id text not null references public.classfy_memberships(subscription_id),
  paid_at timestamptz not null,
  period_end timestamptz not null,
  gross_cents integer not null,
  net_cents integer not null check (net_cents between 1 and gross_cents),
  unique(subscription_id,period_end)
);
alter table public.classfy_prices enable row level security;
alter table public.classfy_checkouts enable row level security;
alter table public.classfy_memberships enable row level security;
alter table public.classfy_invoices enable row level security;
revoke all on public.classfy_prices, public.classfy_checkouts, public.classfy_memberships,
 public.classfy_invoices from public,anon,authenticated,service_role;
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
