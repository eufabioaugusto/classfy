-- Independent awards can coexist. The founder badge always has a paid subscription as its origin.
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
