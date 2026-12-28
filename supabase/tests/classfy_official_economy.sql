begin;
-- Simulated evidence confined to the rolled-back test.
insert into public.classfy_points_reserves(funding_reference,year_month,cents)
values ('qa-classfy_official_economy','2025-01',100);
do $$
declare
  curado uuid := gen_random_uuid();
  remoto uuid := gen_random_uuid();
  aluno uuid := gen_random_uuid();
  output jsonb;
  course uuid; module uuid; lesson uuid; progress uuid;
  when_paid timestamptz := '2025-01-02 12:00:00+00';
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (curado,'curado@example.invalid','{"display_name":"Curado"}'),
    (remoto,'remoto@example.invalid','{"display_name":"Remoto"}'),
    (aluno,'aluno@example.invalid','{"display_name":"Aluno"}');
  insert into public.classfy_creator_terms values (curado,'curado',when_paid-interval '1 day'),(remoto,'perfil_creator',when_paid-interval '1 day');
  insert into public.referral_links(user_id,referral_code) values (curado,'CURADO1'),(remoto,'REMOTO1');
  if public.classfy_record_subscription('invoice1','sub1',aluno,10000,when_paid,'CURADO1','REMOTO1',when_paid-interval '1 day') <> 3000 then raise exception 'code precedence'; end if;
  if public.classfy_record_subscription('invoice1','sub1',aluno,10000,when_paid) <> 3000 then raise exception 'duplicate'; end if;
  if public.classfy_record_subscription('invoice2','sub1',aluno,10000,when_paid+interval '1 year','REMOTO1') <> 1500 then raise exception 'renewal curado'; end if;
  if public.classfy_record_subscription('invoice3','sub2',aluno,10000,when_paid,null,'REMOTO1',when_paid-interval '29 days') <> 2000 then raise exception 'click'; end if;
  if public.classfy_record_subscription('invoice4','sub2',aluno,10000,when_paid+interval '1 year') <> 1000 then raise exception 'renewal remote'; end if;
  if public.classfy_record_subscription('invoice5','sub3',aluno,10000,when_paid,null,'REMOTO1',when_paid-interval '30 days') <> 0 then raise exception 'expiry'; end if;
  if (select count(*) from public.classfy_creator_ledger where creator_id in (curado,remoto) or subscription_id='sub3') <> 5 then raise exception 'ledger idempotency'; end if;
  if (select sum(creator_cents) from public.classfy_creator_monthly_report where year_month='2025-01' and creator_id in (curado,remoto)) <> 5000 then raise exception 'monthly report'; end if;
  insert into public.revenue_entries(year_month,revenue_type,amount,source_id,status,is_pool_eligible,gross_amount,classfy_amount,net_eligible_amount,confirmed_at)
    values ('2025-01','subscription_pro',100,'test-sub','confirmed',true,120,100,100,when_paid),
           ('2025-01','boost',50,'test-boost','confirmed',true,50,50,50,when_paid);
  perform set_config('request.jwt.claim.role','service_role',true);
  insert into public.courses(creator_id,title,visibility,status)
    values(curado,'Curso local','pro','approved') returning id into course;
  insert into public.course_modules(course_id,title,order_index) values(course,'Módulo',0) returning id into module;
  insert into public.course_lessons(course_id,module_id,title,order_index,is_preview)
    values(course,module,'Primeira',0,false) returning id into lesson;
  insert into public.course_lessons(course_id,module_id,title,order_index,is_preview)
    values(course,module,'Segunda',1,true);
  if (select count(*) from public.course_lessons where course_id=course and is_preview) <> 1
    or not (select is_preview from public.course_lessons where id=lesson) then raise exception 'preview'; end if;
  insert into public.course_lesson_progress(user_id,course_id,lesson_id,completed,completed_at,progress_percent)
    values(aluno,course,lesson,true,when_paid,100) returning id into progress;
  output := public.close_economic_cycle_v1('2025-01');
  if (output->>'pool_amount')::numeric <> 25 or (select distributed_amount from public.economic_cycles where year_month='2025-01') <> 1 then raise exception 'fund'; end if;
  if (public.close_economic_cycle_v1('2025-01')->>'idempotent')::boolean is distinct from true then raise exception 'closure idempotency'; end if;
  if has_function_privilege('anon','public.classfy_record_subscription(text,text,uuid,bigint,timestamptz,text,text,timestamptz)','execute') then raise exception 'public permission'; end if;
  if (public.classfy_close_royalties('2025-01')->>'paid_cents')::int<>500 then raise exception 'royalty'; end if;
  if (select count(*) from public.classfy_creator_ledger where kind='royalty' and creator_id=curado)<>1 then raise exception 'duplicate royalty'; end if;
  perform set_config('request.jwt.claim.sub',curado::text,true);
  execute 'set local role authenticated';
  if (select count(*) from public.classfy_creator_monthly_report) <> 3 then raise exception 'creator isolation'; end if;
end $$;
rollback;
