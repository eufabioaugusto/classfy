-- Keep historical cycles intact. Until the award rules are set, reserve the
-- subscription fund without distributing it by the old ranking.
update public.platform_settings
set value = jsonb_set(value, '{pool_percentage}', '25'::jsonb)
where key = 'economic_v1';

alter table public.economic_cycles alter column pool_percentage set default 25;
update public.economic_cycles set pool_percentage = 25 where status = 'open';

create or replace function public.calculate_eligible_revenue_v1(p_year_month text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare gross numeric; net numeric;
begin
  if p_year_month !~ '^\d{4}-\d{2}$' then raise exception 'invalid_year_month'; end if;
  select coalesce(sum(gross_amount), 0), coalesce(sum(net_eligible_amount), 0)
    into gross, net from public.revenue_entries
    where year_month = p_year_month and status = 'confirmed' and is_pool_eligible
      and revenue_type in ('subscription_pro', 'subscription_premium');
  return jsonb_build_object('gross_revenue', gross, 'affiliate_deductions', 0,
    'eligible_net_revenue', round(greatest(0, net), 2));
end;
$$;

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
    where id = cycle.id;
  return revenue || jsonb_build_object('success', true, 'year_month', p_year_month,
    'pool_percentage', 25, 'pool_amount', fund, 'distributed_amount', cycle.distributed_amount,
    'distribution', 'pending_rules');
end;
$$;

-- No legacy payout or first-purchase referral commissions during homologation.
revoke execute on function public.distribute_cycle_payout(uuid,uuid,numeric,text,numeric,numeric)
  from public, anon, authenticated, service_role;
revoke execute on function public.process_referral_commission_v1(uuid,numeric,text,text)
  from public, anon, authenticated, service_role;
