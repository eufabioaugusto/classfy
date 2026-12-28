-- Use the same transaction for the paid invoice, attribution and converted referral.
-- Revenue is inserted last, so it must exist before checking the cap.
create function public.classfy_settle_invoice(p_checkout uuid,p_subscription text,p_invoice text,
 p_paid_at timestamptz,p_period_end timestamptz,p_gross integer,p_net integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb; a public.classfy_subscription_attribution;
begin
 result:=public.classfy_paid_invoice(p_checkout,p_subscription,p_invoice,p_paid_at,p_period_end,p_gross,p_net);
 select * into a from public.classfy_subscription_attribution where subscription_id=p_subscription;
 if a.creator_id is not null and a.started_at=p_paid_at and not (result->>'duplicate')::boolean then
   result:=result||jsonb_build_object('points',public.classfy_award_points(a.creator_id,'referral',p_subscription,p_paid_at));
 end if;
 return result;
end;
$$;
revoke all on function public.classfy_settle_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function public.classfy_settle_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) to service_role;
revoke execute on function public.classfy_paid_invoice(uuid,text,text,timestamptz,timestamptz,integer,integer) from service_role;
