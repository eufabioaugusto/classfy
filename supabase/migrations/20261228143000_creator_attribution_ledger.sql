-- Trusted payment events only. Per-subscription attribution is immutable.
create table public.classfy_creator_terms (
  creator_id uuid primary key references public.profiles(id),
  modality text not null check (modality in ('curado','perfil_creator')),
  approved_at timestamptz not null
);

create table public.classfy_subscription_attribution (
  subscription_id text primary key,
  subscriber_id uuid not null references public.profiles(id),
  creator_id uuid references public.classfy_creator_terms(creator_id),
  modality text check (modality in ('curado','perfil_creator')),
  referral_code text,
  started_at timestamptz not null,
  check (subscriber_id <> creator_id),
  check ((creator_id is null) = (referral_code is null) and (creator_id is null) = (modality is null))
);

create table public.classfy_creator_ledger (
  event_id text primary key,
  subscription_id text references public.classfy_subscription_attribution(subscription_id),
  creator_id uuid references public.classfy_creator_terms(creator_id),
  kind text not null check (kind in ('subscription','royalty','product','single')),
  occurred_at timestamptz not null,
  base_cents bigint not null check (base_cents > 0),
  rate_percent integer not null check (rate_percent in (0,5,10,15,20,30,80)),
  creator_cents bigint generated always as (round(base_cents::numeric * rate_percent / 100)) stored,
  check ((kind = 'subscription') = (subscription_id is not null)),
  check (creator_id is not null or (kind='subscription' and rate_percent=0))
);

alter table public.classfy_creator_terms enable row level security;
alter table public.classfy_subscription_attribution enable row level security;
alter table public.classfy_creator_ledger enable row level security;
revoke all on public.classfy_creator_terms, public.classfy_subscription_attribution,
  public.classfy_creator_ledger from public, anon, authenticated, service_role;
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
