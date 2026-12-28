create or replace function public.classfy_award_points(p_user uuid,p_category text,p_evidence text,p_at timestamptz)
returns integer language plpgsql security definer set search_path=public as $$
declare rule public.classfy_point_rules; month_key text; day_key date; used bigint; available bigint;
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
 if p_category='referral' and not exists (
   select 1 from public.classfy_subscription_attribution a
   join public.classfy_invoices i on i.subscription_id=a.subscription_id
   where a.subscription_id=p_evidence and a.creator_id=p_user and a.subscriber_id<>p_user and a.started_at=p_at
 ) then raise exception 'conversion_required'; end if;
 if p_category='base' and p_evidence<>p_user::text||':'||day_key::text then raise exception 'invalid_daily_base'; end if;
 if exists(select 1 from public.economic_cycles where year_month=month_key and status='closed') then return 0; end if;
 if (select count(*) from public.classfy_point_awards where user_id=p_user and category=p_category
   and (awarded_at at time zone 'America/Sao_Paulo')::date=day_key)>=rule.daily_limit then return 0; end if;
 select coalesce(points_net,0) into used from public.classfy_fund_reconciliation where year_month=month_key;
 used:=coalesce(used,0);
 available:=floor((public.calculate_eligible_revenue_v1(month_key)->>'eligible_net_revenue')::numeric*25) - used;
 awarded:=least(rule.points,available);
 if awarded<=0 then return 0; end if;
 insert into public.classfy_point_awards values(p_category,p_evidence,p_user,p_at,month_key,awarded);
 perform public.increment_wallet(p_user,awarded/100.0,'points','Points · '||p_category,
   'classfy-points:'||p_category||':'||p_evidence);
 return awarded;
end;
$$;
create or replace function public.classfy_close_funds() returns trigger language plpgsql security definer set search_path=public as $$
declare paid numeric; royalty jsonb;
begin
 if old.status='closed' or new.status<>'closed' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||new.year_month,0));
 select points_net/100.0 into paid from public.classfy_fund_reconciliation where year_month=new.year_month;
 paid:=coalesce(paid,0);
 if paid>new.prm then raise exception 'points_over_fund'; end if;
 new.distributed_amount:=paid;
 royalty:=public.classfy_close_royalties(new.year_month);
 new.settings_snapshot:=jsonb_build_object('pool_percentage',25,'distribution','verified_events','royalties',royalty);
 return new;
end;
$$;
CREATE OR REPLACE FUNCTION public.run_reconciliation_v1(p_period text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_run_id uuid; v_status text := 'ok'; v_wallets_ok integer := 0;
  v_wallets_drift integer := 0; v_total_drift numeric := 0; v_wallet_issues jsonb := '[]'::jsonb;
  v_cycles_ok integer := 0; v_cycles_drift integer := 0; v_cycle_issues jsonb := '[]'::jsonb;
  v_result jsonb; r record;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
    THEN RAISE EXCEPTION 'admin_required'; END IF;
  FOR r IN
    SELECT w.user_id, w.id wallet_id, w.balance stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted'), 0) from_ledger,
      w.pending_balance pending_stored,
      COALESCE((SELECT sum(wp.amount - wp.reversed_amount) FROM public.wallet_pending wp
        WHERE wp.wallet_id = w.id AND wp.status = 'pending' AND wp.matured_at IS NULL), 0) pending_from_table,
      w.total_earned earned_stored,
      COALESCE((SELECT sum(wt.amount) FROM public.wallet_transactions wt
        WHERE wt.wallet_id = w.id AND wt.status = 'posted' AND wt.amount > 0), 0) earned_from_ledger,
      w.reserved_balance reserved_stored,
      COALESCE((SELECT sum(wr.amount) FROM public.withdraw_requests wr
        WHERE wr.wallet_id = w.id AND wr.status = 'pending'), 0) reserved_from_requests
    FROM public.wallets w
  LOOP
    IF abs(r.stored-r.from_ledger) > 0.01 OR abs(r.pending_stored-r.pending_from_table) > 0.01
       OR abs(r.earned_stored-r.earned_from_ledger) > 0.01
       OR abs(r.reserved_stored-r.reserved_from_requests) > 0.01 THEN
      v_wallets_drift := v_wallets_drift + 1;
      v_total_drift := v_total_drift + abs(r.stored-r.from_ledger)
        + abs(r.pending_stored-r.pending_from_table) + abs(r.earned_stored-r.earned_from_ledger)
        + abs(r.reserved_stored-r.reserved_from_requests);
      v_wallet_issues := v_wallet_issues || jsonb_build_object('user_id', r.user_id,
        'wallet_id', r.wallet_id, 'balance_stored', r.stored, 'balance_ledger', r.from_ledger,
        'drift', r.stored-r.from_ledger, 'pending_drift', r.pending_stored-r.pending_from_table,
        'total_earned_drift', r.earned_stored-r.earned_from_ledger,
        'reserved_drift', r.reserved_stored-r.reserved_from_requests);
    ELSE v_wallets_ok := v_wallets_ok + 1; END IF;
  END LOOP;

  FOR r IN
    SELECT ec.id, ec.year_month, ec.distributed_amount stored,
      COALESCE((SELECT sum(wp.amount) FROM public.wallet_pending wp WHERE wp.cycle_id = ec.id), 0)
      + COALESCE((SELECT sum(a.points)/100.0 FROM public.classfy_point_awards a WHERE a.year_month=ec.year_month),0)
      - COALESCE((SELECT sum(v.points_delta)/100.0 FROM public.classfy_invoice_reversals v
          JOIN public.revenue_entries e ON e.source_id=v.invoice_id
          WHERE e.year_month=ec.year_month AND v.created_at<=ec.closed_at),0) accounted
    FROM public.economic_cycles ec WHERE ec.status = 'closed'
      AND (p_period IS NULL OR ec.year_month = p_period)
  LOOP
    IF abs(r.stored-r.accounted) > 0.01 THEN
      v_cycles_drift := v_cycles_drift + 1;
      v_cycle_issues := v_cycle_issues || jsonb_build_object('cycle_id', r.id,
        'year_month', r.year_month, 'distributed_stored', r.stored,
        'distributed_from_pending_records', r.accounted, 'drift', r.stored-r.accounted);
    ELSE v_cycles_ok := v_cycles_ok + 1; END IF;
  END LOOP;
  IF v_wallets_drift > 0 OR v_cycles_drift > 0 THEN
    v_status := CASE WHEN v_total_drift > 1 THEN 'error' ELSE 'warning' END;
  END IF;
  v_result := jsonb_build_object('status', v_status, 'period', p_period,
    'wallets_ok', v_wallets_ok, 'wallets_drift', v_wallets_drift,
    'total_drift', v_total_drift, 'cycles_ok', v_cycles_ok,
    'cycles_drift', v_cycles_drift, 'wallet_issues', v_wallet_issues,
    'cycle_issues', v_cycle_issues, 'run_at', now());
  INSERT INTO public.reconciliation_runs(period, wallets_ok, wallets_drift, total_drift,
    cycles_ok, cycles_drift, status, details)
  VALUES (p_period, v_wallets_ok, v_wallets_drift, v_total_drift,
    v_cycles_ok, v_cycles_drift, v_status, v_result) RETURNING id INTO v_run_id;
  RETURN v_result || jsonb_build_object('run_id', v_run_id);
END;
$$;

-- An award already paid to an unrelated user is not reversed against that user.
-- A shortfall must be investigated before closing; no additional issuance above the cap.
create view public.classfy_wallet_points with (security_invoker=true) as
select a.user_id,a.category,a.evidence,a.awarded_at,a.year_month,
  a.points-coalesce((select sum(v.points_delta) from public.classfy_invoice_reversals v
   join public.classfy_invoices i using(invoice_id) where i.subscription_id=a.evidence
   and a.category='referral' and v.points_delta>0),0) as points
from public.classfy_point_awards a;
revoke all on public.classfy_wallet_points from public,anon;
grant select on public.classfy_wallet_points to authenticated,service_role;
