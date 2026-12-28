-- Local review only. Aggregates, no credentials, no individual records.
begin read only;
set local statement_timeout = '15s';
set local lock_timeout = '1s';
with checks(label, issues) as (
  select 'catalogue_mismatch', count(*) from (
    select * from (values
      ('fundador','annual',11880), ('fundador','monthly',1990),
      ('standard','annual',17880), ('standard','monthly',2490),
      ('plus','annual',29880), ('plus','monthly',3990),
      ('premium','annual',47880), ('premium','monthly',5990)
    ) expected(plan,period,cents)
    full join public.classfy_prices using(plan,period,cents)
    where expected.plan is null or classfy_prices.plan is null
  ) q
  union all select 'duplicate_pending_creators',count(*) from (
    select user_id from public.creator_requests where status='pending' group by user_id having count(*)>1
  ) q
  union all select 'multiple_current_memberships',count(*) from (
    select subscriber_id from public.classfy_memberships where superseded_at is null group by subscriber_id having count(*)>1
  ) q
  union all select 'missing_invoice_ledger',count(*) from public.classfy_invoices i
    left join public.classfy_creator_ledger l on l.event_id=i.invoice_id and l.subscription_id=i.subscription_id
    where l.event_id is null or l.kind<>'subscription' or l.base_cents<>i.net_cents
  union all select 'missing_invoice_revenue',count(*) from public.classfy_invoices i
    left join public.revenue_entries r on r.source_id=i.invoice_id
    where r.id is null or r.net_eligible_amount<>i.net_cents/100.0
  union all select 'access_expiry_drift',count(*) from public.classfy_memberships m
    join public.profiles p on p.id=m.subscriber_id
    where m.superseded_at is null and m.paid_until>now() and
      (p.plan='free' or p.plan_expires_at is distinct from m.paid_until)
  union all select 'points_over_fund',count(*) from (
    select year_month from public.classfy_point_awards group by year_month
      having sum(points)>floor((public.calculate_eligible_revenue_v1(year_month)->>'eligible_net_revenue')::numeric*25)
  ) q
  union all select 'royalties_over_fund',count(*) from public.classfy_royalty_closures where paid_cents>fund_cents
  union all select 'missing_points_credit',count(*) from public.classfy_point_awards a
    left join public.wallet_transactions t on t.idempotency_key='classfy-points:'||a.category||':'||a.evidence
    left join public.wallets w on w.id=t.wallet_id where t.id is null or w.user_id<>a.user_id or t.amount<>a.points/100.0
  union all select 'wallet_balance_drift',count(*) from public.wallets w
    where w.balance<>coalesce((select sum(t.amount) from public.wallet_transactions t where t.wallet_id=w.id and t.status='posted'),0)
      or w.reserved_balance<>coalesce((select sum(r.amount) from public.withdraw_requests r where r.wallet_id=w.id and r.status='pending'),0)
  union all select 'unverified_pending_pix',count(*) from public.withdraw_requests w
    where w.status='pending' and (w.amount<10 or not exists(select 1 from public.classfy_identity_checks i
      where i.user_id=w.user_id and i.revoked_at is null and i.verified_at<=w.created_at))
  union all select 'classfy_tables_without_rls',count(*) from pg_class where relnamespace='public'::regnamespace
    and relkind='r' and relname like 'classfy_%' and not relrowsecurity
  union all select 'unsafe_rpc_grants',count(*) from pg_proc where pronamespace='public'::regnamespace
    and proname in ('classfy_settle_invoice','classfy_paid_invoice','classfy_award_points','classfy_internal_award',
       'classfy_record_subscription','classfy_close_royalties','classfy_cancel','process_referral_commission_v1')
    and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute'))
  union all select 'legacy_commission_enabled',has_function_privilege('service_role',
    'public.process_referral_commission_v1(uuid,numeric,text,text)','execute')::int
  union all select 'invalid_free_masterclasses',count(*) from public.contents where visibility='free' and content_type='aula'
  union all select 'invalid_free_courses',count(*) from public.courses where visibility='free'
)
select label,issues from checks order by label;
rollback;
