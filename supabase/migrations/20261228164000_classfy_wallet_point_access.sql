-- Use the creator's own RLS-protected ledger to identify the subscription.
-- Reading the balance does not require a grant on the private invoices table.
create or replace view public.classfy_wallet_points with (security_invoker=true) as
select a.user_id,a.category,a.evidence,a.awarded_at,a.year_month,
  a.points-coalesce((select sum(v.points_delta) from public.classfy_invoice_reversals v
    join public.classfy_creator_ledger l on l.event_id=v.invoice_id
    where l.subscription_id=a.evidence and l.creator_id=a.user_id
      and a.category='referral' and v.points_delta>0),0) as points
from public.classfy_point_awards a;
