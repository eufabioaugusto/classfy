-- Rascunho de expansão. Aplicar apenas no ensaio isolado.

begin;
set local lock_timeout = '2s';
set local statement_timeout = '30s';

alter table public.waitlist add column pitch text;
alter table public.creator_requests add column waitlist_id uuid, add column modality text;
alter table public.contents add column sample_format text, add column minimum_tier text;
alter table public.courses add column minimum_tier text;

create table public.classfy_devices (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  credential_hash bytea not null,
  registered_at timestamptz not null default clock_timestamp(),
  unique (subscriber_id, credential_hash)
);
alter table public.classfy_devices enable row level security;
revoke all on public.classfy_devices from public,anon,authenticated,service_role;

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

create table public.classfy_profile_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge text not null check (badge ~ '^[a-z][a-z0-9_]{0,49}$'),
  granted_at timestamptz not null default now(),
  subscription_id text references public.classfy_memberships(subscription_id),
  primary key (user_id, badge),
  check (badge <> 'fundador' or subscription_id is not null)
);
alter table public.classfy_profile_badges enable row level security;
revoke all on public.classfy_profile_badges from public,anon,authenticated,service_role;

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

create table public.classfy_points_reserves (
  funding_reference text primary key check (btrim(funding_reference)<>''),
  year_month text not null check (year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cents bigint not null check (cents>0),
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.classfy_points_reserves enable row level security;
revoke all on public.classfy_points_reserves from public,anon,authenticated,service_role;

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

commit;
