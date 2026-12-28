begin;
do $$
declare
  owner_id uuid:=gen_random_uuid();
  buyer uuid:=gen_random_uuid();
  q uuid:=gen_random_uuid();
  q2 uuid:=gen_random_uuid();
  paid timestamptz:='2024-07-05 15:00:00+00';
  result jsonb;
  fund public.classfy_fund_reconciliation;
  amount integer;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (owner_id,'reserve-creator@example.invalid','{"display_name":"Creator"}'),
    (buyer,'reserve-buyer@example.invalid','{"display_name":"Buyer"}');
  perform set_config('request.jwt.claim.role','service_role',true);
  insert into public.classfy_creator_terms values(owner_id,'curado',paid-interval '1 day');
  insert into public.referral_links(user_id,referral_code) values(owner_id,'RESERVE_QA');
  insert into public.classfy_checkouts(id,subscriber_id,plan,period,price_cents,installments,code,created_at)
  values(q,buyer,'standard','monthly',2490,1,'RESERVE_QA',paid);
  result:=public.classfy_settle_payment(q,'reserve-sub','reserve-invoice',paid,paid+interval '1 month',2490,2490,'reserve-pay');
  if (result->>'points')::int<>622 then raise exception 'per-invoice ceiling'; end if;
  if public.classfy_award_points(buyer,'mission','unfunded',paid)<>0 then raise exception 'unfunded mission'; end if;
  -- A second receipt supplies room in the ordinary 25% pool, but no guarantee.
  insert into public.classfy_checkouts(id,subscriber_id,plan,period,price_cents,installments,created_at)
    values(q2,owner_id,'standard','monthly',2490,1,paid);
  perform public.classfy_settle_payment(q2,'reserve-sub-2','reserve-second',paid,
    paid+interval '1 month',2490,2490,'reserve-pay-2');
  if public.classfy_award_points(buyer,'mission','unfunded',paid)<>0 then raise exception 'missing backing'; end if;
  insert into public.classfy_points_reserves(funding_reference,year_month,cents) values('qa-hold','2024-07',100);
  if public.classfy_award_points(buyer,'mission','protected',paid)<>100 or
     public.classfy_award_points(buyer,'mission','protected',paid)<>100 or
     public.classfy_award_points(buyer,'mission','excess',paid)<>0 then raise exception 'reservation limit'; end if;
  perform public.classfy_reverse_invoice('reserve-pay-2',null,'reserve-all-2','refund',2490);
  foreach amount in array array[1,2,3,4,1234,2487,2488,2489,2490] loop
    result:=public.classfy_reverse_invoice('reserve-pay',null,'reserve-'||amount,'refund',amount);
    if (result->>'review_required')::boolean then raise exception 'review at %',amount; end if;
    result:=public.classfy_reverse_invoice('reserve-pay',null,'reserve-'||amount,'refund',amount);
    if not (result->>'duplicate')::boolean then raise exception 'duplicate at %',amount; end if;
    select * into strict fund from public.classfy_fund_reconciliation where year_month='2024-07';
    if fund.points_net>fund.points_cap or fund.points_deficit<>0 or fund.reserve_used>100
       or fund.subscription_cap<>floor((2490-amount)/4.0)
       or fund.points_net<>100+floor((2490-amount)/4.0)
       or fund.reserve_used<>100 then raise exception 'fund at %',amount; end if;
    if (select balance from public.wallets where user_id=buyer)<>1
       or (select balance from public.wallets where user_id=owner_id)<>(fund.points_net-100)/100.0
       then raise exception 'balance at %',amount; end if;
  end loop;
  if public.classfy_award_points(buyer,'prize','after-refund',paid)<>0 then raise exception 'reused reserve'; end if;
  if has_table_privilege('service_role','public.classfy_points_reserves','insert,update,delete')
    or has_table_privilege('authenticated','public.classfy_points_reserves','select,insert')
    then raise exception 'reserve privileges'; end if;
end $$;
rollback;
