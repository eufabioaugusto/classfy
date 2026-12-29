begin;
do $$
declare
 owner uuid:=gen_random_uuid(); reviewer uuid; request_id uuid; piece uuid; result jsonb;
 email_addr text:='qa-'||owner||'@example.invalid';
begin
 reviewer:=gen_random_uuid();
 insert into auth.users(id,email,raw_user_meta_data) values(reviewer,'qa-review-'||reviewer||'@example.invalid','{"display_name":"QA Reviewer"}');
 insert into public.user_roles(user_id,role) values(reviewer,'admin');
 insert into public.waitlist(name,email,type,niche,followers_range,social_url,pitch)
 values('QA Creator',email_addr,'creator','Educação','Até 1k','https://example.invalid/qa','Teste de aprovação');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(owner,email_addr,now(),'{"display_name":"QA Creator"}');
 select id into strict request_id from public.creator_requests where user_id=owner and waitlist_id is not null and status='pending';
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform public.classfy_review_creator(request_id,'perfil_creator','Homologação reversível');
 if not exists(select 1 from public.classfy_creator_terms where creator_id=owner and modality='perfil_creator') then raise exception 'approval_failed'; end if;
 for i in 0..4 loop
   insert into public.contents(creator_id,title,content_type,visibility,status) values(owner,'QA '||i,'aula','pro','pending') returning id into piece;
   if i=0 or i=3 then
     begin
       perform public.classfy_approve_piece(piece,'long');
       raise exception 'early_masterclass';
     exception when others then
       if sqlerrm not in ('episode_required','probation_required') then raise; end if;
     end;
   end if;
   result:=public.classfy_approve_piece(piece,case when i=0 then 'episode' when i=4 then 'long' else 'probation' end);
   if i between 1 and 3 and (result->>'probation')::int<>i then raise exception 'probation_count'; end if;
 end loop;
 if (result->>'expires_at')::timestamptz<>now()+interval '12 months' or not exists(select 1 from public.contents where id=piece and status='approved') then raise exception 'window'; end if;
end $$;
rollback;
