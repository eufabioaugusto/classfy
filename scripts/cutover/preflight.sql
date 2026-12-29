-- Local review only. Aggregates, no credentials, no individual records.
begin read only;
set local statement_timeout = '15s';
set local lock_timeout = '1s';
with checks(label, issues) as (
  select 'catalogue_mismatch', count(*) from (
    select * from (values
      ('fundador','annual',9900), ('fundador','monthly',990),
      ('standard','annual',9900), ('standard','monthly',990),
      ('plus','annual',19900), ('plus','monthly',1990),
      ('premium','annual',39900), ('premium','monthly',3990)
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
  union all select 'unbound_non_mock_invoice',count(*) from public.classfy_invoices i
    left join public.classfy_invoice_payments p using(invoice_id)
    where p.invoice_id is null and i.invoice_id not like 'mock-%'
  union all select 'missing_invoice_ledger',count(*) from public.classfy_invoices i
    left join public.classfy_creator_ledger l on l.event_id=i.invoice_id and l.subscription_id=i.subscription_id
    where l.event_id is null or l.kind<>'subscription' or l.base_cents<>i.net_cents
  union all select 'missing_invoice_revenue',count(*) from public.classfy_invoices i
    left join public.revenue_entries r on r.source_id=i.invoice_id
    where r.id is null or r.net_eligible_amount<>(i.net_cents-coalesce((select sum(v.net_delta)
      from public.classfy_invoice_reversals v where v.invoice_id=i.invoice_id),0))/100.0
  union all select 'access_expiry_drift',count(*) from public.classfy_memberships m
    join public.profiles p on p.id=m.subscriber_id
    where m.superseded_at is null and m.paid_until>now() and
      (p.plan='free' or p.plan_expires_at is distinct from m.paid_until)
  union all select 'points_referral_without_invoice',count(*) from public.classfy_point_awards a
    where a.category='referral' and not exists(select 1 from public.classfy_subscription_attribution t
      join public.classfy_invoices i on i.subscription_id=t.subscription_id and i.paid_at=t.started_at
      join public.revenue_entries r on r.source_id=i.invoice_id and r.year_month=a.year_month
      where t.subscription_id=a.evidence and t.creator_id=a.user_id and t.started_at=a.awarded_at)
  union all select 'points_wallet_drift',count(*) from public.classfy_fund_reconciliation f
    where f.points_net<>coalesce((select sum(w.points) from public.classfy_wallet_points w where w.year_month=f.year_month),0)
      or f.points_net>f.points_cap or f.reserve_used>least(f.protected_points,f.reserve_points)
      or f.subscription_cap<>floor(f.net_revenue*25)
  union all select 'points_unbacked',count(*) from public.classfy_fund_reconciliation
    where protected_points>reserve_points or points_net<0
  union all select 'points_reserve_writers',count(*) from pg_roles
    where rolname in ('anon','authenticated','service_role')
      and has_table_privilege(rolname,'public.classfy_points_reserves','insert,update,delete,truncate')
  union all select 'points_over_fund',count(*) from public.classfy_fund_reconciliation where points_deficit>0
  union all select 'royalties_over_fund',count(*) from public.classfy_fund_reconciliation where royalty_net>royalty_cap
  union all select 'invoice_reversal_drift',count(*) from (
    select i.invoice_id from public.classfy_invoices i join public.classfy_invoice_reversals v using(invoice_id)
      join public.classfy_creator_ledger l on l.event_id=i.invoice_id
    group by i.invoice_id,i.gross_cents,i.net_cents,l.creator_cents
    having sum(v.gross_delta)>i.gross_cents or sum(v.net_delta)>i.net_cents or sum(v.creator_delta)>l.creator_cents
  ) q
  union all select 'missing_reversal_debit',count(*) from public.classfy_invoice_reversals v
      left join public.wallet_transactions t on t.idempotency_key='classfy-points-reversal:'||v.event_id
    where v.points_delta>0 and (t.id is null or t.amount<>-v.points_delta/100.0)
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
       'classfy_settle_payment','classfy_reverse_invoice','classfy_record_subscription','classfy_close_royalties','classfy_cancel','process_referral_commission_v1')
    and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute'))
  union all select 'legacy_commission_enabled',has_function_privilege('service_role',
    'public.process_referral_commission_v1(uuid,numeric,text,text)','execute')::int
  union all select 'missing_publication_guards',3-count(*) from pg_constraint
    where (conrelid='public.contents'::regclass and conname in ('classfy_free_format','full_lessons_paid_access'))
      or (conrelid='public.courses'::regclass and conname='courses_paid_access')
  union all select 'invalid_free_masterclasses',count(*) from public.contents
    where visibility='free' and status='approved' and content_type not in ('short','podcast','aula')
  union all select 'invalid_free_courses',count(*) from public.courses where visibility='free' and status<>'approved'
)
select label,issues from checks order by label;
rollback;
