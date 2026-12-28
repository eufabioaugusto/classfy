create or replace function public.close_economic_cycle_v1(p_year_month text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare revenue jsonb; fund numeric; cycle public.economic_cycles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_role_required'; end if;
  if p_year_month !~ '^\d{4}-\d{2}$' or p_year_month >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    then raise exception 'invalid_or_open_cycle'; end if;
  insert into public.economic_cycles(year_month, pool_percentage, economy_version)
    values (p_year_month, 25, 1) on conflict (year_month) do nothing;
  select * into cycle from public.economic_cycles where year_month = p_year_month for update;
  if cycle.status = 'closed' then
    return jsonb_build_object('success', true, 'idempotent', true, 'pool_amount', cycle.prm,
      'distributed_amount', cycle.distributed_amount, 'year_month', p_year_month);
  end if;
  revenue := public.calculate_eligible_revenue_v1(p_year_month);
  fund := round((revenue->>'eligible_net_revenue')::numeric * 0.25, 2);
  update public.economic_cycles set
    gross_revenue = (revenue->>'gross_revenue')::numeric,
    eligible_net_revenue = (revenue->>'eligible_net_revenue')::numeric,
    rbm = (revenue->>'eligible_net_revenue')::numeric, pool_percentage = 25, prm = fund,
    settings_snapshot = jsonb_build_object('pool_percentage',25,'distribution','pending_rules'),
    status = 'closed', closed_at = now(), updated_at = now()
    where id = cycle.id returning * into cycle;
  return revenue || jsonb_build_object('success', true, 'year_month', p_year_month,
    'pool_percentage', 25, 'pool_amount', fund, 'distributed_amount', cycle.distributed_amount,
    'distribution', 'verified_events', 'royalties',cycle.settings_snapshot->'royalties');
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
      + COALESCE((SELECT sum(a.points)/100.0 FROM public.classfy_point_awards a WHERE a.year_month=ec.year_month),0) accounted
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

-- Prevent legacy commission calls from being used to bypass the new ledger.
revoke execute on function public.process_referral_commission_v1(uuid,numeric,text,text) from public,anon,authenticated,service_role;
revoke execute on function public.classfy_record_lesson_royalty(uuid,bigint) from public,anon,authenticated,service_role;
