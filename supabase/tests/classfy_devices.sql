begin;
do $$
declare
  account uuid:=gen_random_uuid();
  other uuid:=gen_random_uuid();
  quote public.classfy_checkouts;
  result jsonb;
  device uuid;
  tier text;
  slots int;
  price int;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (account,'qa-device@example.invalid','{"display_name":"Teste"}'),
    (other,'qa-device-other@example.invalid','{"display_name":"Teste"}');
  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claim.sub',account::text,true);
  result:=public.classfy_my_devices(repeat('a',64),true);
  if result->>'limit'<>'0' or result->>'offlineUntil' is not null then raise exception 'free'; end if;
  for tier,slots,price in select * from (values ('fundador',1,990),('standard',1,990),('plus',2,1990),('premium',4,3990)) t loop
    account:=gen_random_uuid();
    insert into auth.users(id,email,raw_user_meta_data)
      values(account,'qa-device-'||tier||'@example.invalid','{"display_name":"Teste"}');
    perform set_config('request.jwt.claim.sub',account::text,true);
    quote:=public.classfy_checkout(tier,'monthly',1);
    perform public.classfy_settle_payment(quote.id,'mock-sub-'||tier,'mock-inv-'||tier,
      now(),now()+interval '1 month',price,price,'mock-payment-'||tier);
    for i in 1..slots+1 loop
      result:=public.classfy_my_devices(repeat(i::text,64),true);
      if (result->>'limit')::int<>slots or (result->>'allowed')::boolean<>(i<=slots)
        or (result->>'offlineUntil' is not null)<>(tier='premium' and i<=slots)
      then raise exception 'device limit % %',tier,i; end if;
      if i=1 then device:=(result->>'current')::uuid; end if;
    end loop;
    perform public.classfy_device_session(other,repeat('b',64),false,device);
    result:=public.classfy_my_devices(repeat('1',64),true);
    if (result->>'current')::uuid is distinct from device or jsonb_array_length(result->'devices')<>slots
    then raise exception 'idempotency or cross-account removal'; end if;
    perform public.classfy_my_devices(repeat('1',64),false,device);
    result:=public.classfy_my_devices(repeat('1',64),true);
    if (result->>'current')::uuid is not distinct from device then raise exception 'reused id'; end if;
  end loop;
  if has_table_privilege('authenticated','public.classfy_devices','SELECT') or
     has_function_privilege('authenticated','public.classfy_device_session(uuid,text,boolean,uuid)','EXECUTE')
  then raise exception 'private registry'; end if;
end;
$$;
rollback;
