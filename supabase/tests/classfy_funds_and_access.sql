begin;
-- Simulated evidence confined to the rolled-back test.
insert into public.classfy_points_reserves(funding_reference,year_month,cents)
values ('qa-classfy_funds_and_access','2024-05',500);
do $$
declare
  student uuid:=gen_random_uuid(); author uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
  start_at timestamptz:='2024-05-10 12:00:00+00';
  course uuid; module uuid; lesson uuid; result jsonb; amount int; awarded int;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (student,'student-funds@example.invalid','{"display_name":"Aluno"}'),
    (author,'author-funds@example.invalid','{"display_name":"Creator"}'),
    (other,'other-funds@example.invalid','{"display_name":"Outro"}');
  perform set_config('request.jwt.claim.role','service_role',true);
  insert into public.classfy_creator_terms values(author,'curado',start_at-interval '1 day');
  insert into public.revenue_entries(year_month,revenue_type,amount,source_id,status,is_pool_eligible,gross_amount,classfy_amount,net_eligible_amount,confirmed_at)
  values('2024-05','subscription_pro',10.19,'funds-qa','confirmed',true,10.19,10.19,10.19,start_at),
        ('2024-05','boost',1000,'boost-qa','confirmed',true,1000,1000,1000,start_at);
  insert into public.courses(creator_id,title,visibility,status) values(author,'Curso','pro','approved') returning id into course;
  insert into public.course_modules(course_id,title,order_index) values(course,'Módulo',0) returning id into module;
  insert into public.course_lessons(course_id,module_id,title,order_index) values(course,module,'Lição',0) returning id into lesson;
  insert into public.course_lesson_progress(user_id,course_id,lesson_id,completed,completed_at,progress_percent)
  values(student,course,lesson,true,start_at,100),(other,course,lesson,true,start_at,100),
        (author,course,lesson,true,start_at,100);
  if (select sum(points) from public.classfy_point_awards where year_month='2024-05')<>200 then raise exception 'mission'; end if;
  amount:=public.classfy_award_points(student,'prize','qa-prize',start_at);
  if amount<>54 or public.classfy_award_points(student,'prize','qa-prize',start_at)<>54 then raise exception 'fund_cap'; end if;
  awarded:=public.classfy_award_points(other,'prize','qa-other',start_at);
  if awarded<>0 or (select sum(points) from public.classfy_point_awards where year_month='2024-05')<>254 then raise exception 'overflow'; end if;
  if (select balance from public.wallets where user_id=student)<>1.54 then raise exception 'conversion'; end if;
  result:=public.close_economic_cycle_v1('2024-05');
  if (result->>'distributed_amount')::numeric<>2.54 or (result->'royalties'->>'paid_cents')::int<>50
    or (result->'royalties'->>'completions')::int<>2 then raise exception 'royalty_close'; end if;
  if (select count(*) from public.classfy_creator_ledger where creator_id=author and kind='royalty')<>2 then raise exception 'royalty_count'; end if;
  if (public.run_reconciliation_v1('2024-05')->>'cycles_drift')::int<>0 then raise exception 'reconciliation'; end if;
  if public.classfy_award_points(other,'prize','qa-after-close',start_at)<>0 then raise exception 'closed_cycle'; end if;
  if has_function_privilege('authenticated','public.classfy_award_points(uuid,text,text,timestamptz)','execute') or
     has_function_privilege('anon','public.classfy_settle_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer)','execute')
  then raise exception 'privilege_leak'; end if;
  perform public.sync_subscription_state_v1(student,'active','pro',now()+interval '1 day','legacy-test',null);
  if not public.classfy_can_watch(course,student) or public.classfy_can_watch(course,student,now()+interval '2 days')
  then raise exception 'legacy_access'; end if;
end $$;
rollback;
