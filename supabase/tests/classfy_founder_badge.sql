begin;
do $$
declare
  account uuid:=gen_random_uuid();
  other uuid:=gen_random_uuid();
  quote public.classfy_checkouts;
  current_plan text;
  price int;
  paid timestamptz:=now()-interval '3 months';
  expires timestamptz;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (account,'qa-founder-badge@example.invalid','{"display_name":"Fundador"}'),
    (other,'qa-founder-other@example.invalid','{"display_name":"Outro"}');
  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claim.sub',account::text,true);
  insert into public.classfy_profile_badges(user_id,badge) values(account,'outro');
  for current_plan,price in select * from (values ('standard',990),('plus',1990),('premium',3990)) t loop
    quote:=public.classfy_checkout(current_plan,'monthly',1);
    if current_plan='standard' and 'fundador'=any(public.classfy_visible_badges(account))
    then raise exception 'unpaid checkout'; end if;
    update public.classfy_checkouts set created_at=paid where id=quote.id;
    expires:=paid+interval '1 month';
    perform public.classfy_settle_payment(quote.id,'badge-'||current_plan,'inv-'||current_plan,
      paid,expires,price,price,'pay-'||current_plan);
    if not public.classfy_visible_badges(account) @> array['fundador','outro'] then raise exception 'missing %', current_plan; end if;
    paid:=expires;
  end loop;
  perform set_config('request.jwt.claim.sub',other::text,true);
  if cardinality(public.classfy_visible_badges(account))<>0 or cardinality(public.classfy_visible_badges(other))<>0
  then raise exception 'cross account'; end if;
  perform set_config('request.jwt.claim.sub',account::text,true);
  perform public.classfy_cancel('badge-premium',account);
  if public.classfy_visible_badges(account)<>array['outro'] then raise exception 'cancellation'; end if;
  if has_table_privilege('authenticated','public.classfy_profile_badges','INSERT') or
    has_function_privilege('authenticated','public.classfy_grant_founder(text)','EXECUTE')
  then raise exception 'forged badge'; end if;
end;
$$;
rollback;
