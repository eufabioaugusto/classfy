begin;
-- Simulated evidence confined to the rolled-back test.
insert into public.classfy_points_reserves(funding_reference,year_month,cents)
values ('qa-classfy_invoice_reconciliation','2024-03',100);
do $$
declare
 creator uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); q uuid:=gen_random_uuid();
 paid timestamptz:='2024-03-04 12:00:00+00'; result jsonb; course uuid; module uuid; lesson uuid;
begin
 insert into auth.users(id,email,raw_user_meta_data) values
   (creator,'qa-refund-creator@example.invalid','{"display_name":"QA Creator"}'),
   (buyer,'qa-refund-buyer@example.invalid','{"display_name":"QA Buyer"}');
 perform set_config('request.jwt.claim.role','service_role',true);
 insert into public.classfy_creator_terms values(creator,'curado',paid-interval '1 day');
 insert into public.referral_links(user_id,referral_code) values(creator,'QA_REFUND');
 insert into public.classfy_checkouts(id,subscriber_id,plan,period,price_cents,installments,code,created_at)
 values(q,buyer,'fundador','annual',11880,1,'QA_REFUND',paid);
 if (public.classfy_reverse_invoice('qa-pay',null,'qa-early','refund',2970)->>'matched')::boolean
 then raise exception 'unknown payment'; end if;
 result:=public.classfy_settle_payment(q,'qa-sub','qa-invoice',paid,paid+interval '1 year',11880,10000,'qa-pay');
 if (result->>'creator_cents')::int<>3000 or (result->>'points')::int<>1000 then raise exception 'initial credit'; end if;
 if not (public.classfy_settle_payment(q,'qa-sub','qa-invoice',paid,paid+interval '1 year',11880,10000,'qa-pay')->>'duplicate')::boolean
 then raise exception 'duplicate invoice'; end if;
 begin
   perform public.classfy_settle_payment(q,'qa-sub','qa-invoice',paid,paid+interval '1 year',11880,10000,'another-payment');
   raise exception 'unbound duplicate';
 exception when raise_exception then if sqlerrm<>'payment_conflict' then raise; end if; end;
 result:=public.classfy_reverse_invoice('qa-pay','qa-invoice','qa-early','refund',2970);
 if (result->>'net_delta')::int<>2500 or (result->>'creator_delta')::int<>750 or (result->>'points_delta')::int<>250
 then raise exception 'partial refund'; end if;
 if not (public.classfy_reverse_invoice('qa-pay',null,'qa-early','refund',2970)->>'duplicate')::boolean
 then raise exception 'replay'; end if;
 if (public.classfy_reverse_invoice('qa-pay',null,'qa-late','refund',1000)->>'gross_delta')::int<>0
 then raise exception 'out of order'; end if;
 begin
   perform public.classfy_reverse_invoice('qa-pay','qa-invoice','qa-early','refund',500);
   raise exception 'event reused';
 exception when raise_exception then if sqlerrm<>'reversal_event_conflict' then raise; end if; end;
 begin
   perform public.classfy_reverse_invoice('qa-pay','wrong-invoice','qa-invalid','refund',100);
   raise exception 'wrong invoice';
 exception when raise_exception then if sqlerrm<>'reversal_invoice_conflict' then raise; end if; end;
 insert into public.courses(creator_id,title,visibility,status) values(creator,'QA','pro','approved') returning id into course;
 insert into public.course_modules(course_id,title,order_index) values(course,'QA',0) returning id into module;
 insert into public.course_lessons(course_id,module_id,title,order_index) values(course,module,'QA',0) returning id into lesson;
 insert into public.course_lesson_progress(user_id,course_id,lesson_id,completed,completed_at,progress_percent)
 values(buyer,course,lesson,true,paid,100);
 result:=public.close_economic_cycle_v1('2024-03');
 if (result->>'distributed_amount')::numeric<>8.50 or (result->'royalties'->>'paid_cents')::int<>375
 then raise exception 'close after partial'; end if;
 result:=public.classfy_reverse_invoice('qa-pay',null,'qa-second','refund',5940);
 if exists(select 1 from public.classfy_fund_reconciliation where year_month='2024-03'
    and (points_net>points_cap or reserve_used<>0 or points_net<>600))
 then raise exception 'partial fund'; end if;
 if (result->>'creator_delta')::int<>750 or (select royalty_net from public.classfy_fund_reconciliation where year_month='2024-03')<>250
 then raise exception 'post close adjustment'; end if;
 if (select sum(creator_cents) from public.classfy_creator_monthly_report where creator_id=creator)<>1750 then raise exception 'monthly report'; end if;
 if (select balance from public.wallets where user_id=creator)<>5 then raise exception 'wallet'; end if;
 result:=public.classfy_reverse_invoice('qa-pay',null,'qa-dispute','chargeback',11880);
 if (result->>'review_required')::boolean then raise exception 'reserve shortfall'; end if;
 if (select sum(creator_cents) from public.classfy_creator_monthly_report where creator_id=creator)<>0 then raise exception 'net zero'; end if;
 if (select sum(points) from public.classfy_wallet_points where user_id=creator)<>0 then raise exception 'points zero'; end if;
 if (select balance from public.wallets where user_id=creator)<>0 then raise exception 'wallet zero'; end if;
 if not exists(select 1 from public.classfy_fund_reconciliation where year_month='2024-03'
   and points_deficit=0 and subscription_cap=0 and reserve_used=100 and points_net=100 and points_cap=100)
 then raise exception 'protected mission'; end if;
 if (select balance from public.wallets where user_id=buyer)<>1 or
    (select sum(points) from public.classfy_wallet_points where user_id=buyer)<>100
 then raise exception 'mission changed'; end if;
 if not (public.classfy_reverse_invoice('qa-pay',null,'qa-dispute','chargeback',11880)->>'duplicate')::boolean
 then raise exception 'duplicate total'; end if;
 if (select count(*) from public.wallet_transactions where wallet_id=(select id from public.wallets where user_id=buyer))<>1
 then raise exception 'unexpected mission debit'; end if;
 if (select creator_cents from public.classfy_creator_ledger where event_id='qa-invoice')<>3000 then raise exception 'mutated original'; end if;
 if (select paid_cents from public.classfy_royalty_closures where year_month='2024-03')<>375 then raise exception 'mutated closing'; end if;
 if (public.run_reconciliation_v1('2024-03')->>'cycles_drift')::int<>0 then raise exception 'closed reconciliation'; end if;
 if has_function_privilege('authenticated','public.classfy_reverse_invoice(text,text,text,text,integer)','execute') then raise exception 'privilege'; end if;
 perform set_config('request.jwt.claim.sub',creator::text,true);
 execute 'set local role authenticated';
 if (select count(*) from public.classfy_invoice_reversals)<>4 then raise exception 'creator visibility'; end if;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 if exists(select 1 from public.classfy_invoice_reversals) then raise exception 'private reversal'; end if;
end $$;
rollback;
