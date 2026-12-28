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
