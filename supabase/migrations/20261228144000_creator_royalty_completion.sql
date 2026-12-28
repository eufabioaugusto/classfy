-- A trusted caller supplies the approved royalty base. No automatic valuation
-- from views, watch time or the subscription pool.
create function public.classfy_record_lesson_royalty(p_progress uuid, p_base_cents bigint)
returns bigint language plpgsql security invoker set search_path=public as $$
declare beneficiary uuid; completed_on timestamptz; credit bigint;
begin
  select c.creator_id, p.completed_at into beneficiary, completed_on
    from public.course_lesson_progress p
    join public.courses c on c.id=p.course_id
    join public.course_lessons l on l.id=p.lesson_id and l.course_id=c.id
    join public.classfy_creator_terms t on t.creator_id=c.creator_id
    where p.id=p_progress and p.completed and p.completed_at is not null
      and c.status='approved' and p.user_id<>c.creator_id and p.completed_at>=t.approved_at;
  if not found then raise exception 'eligible_completion_required'; end if;
  insert into public.classfy_creator_ledger(event_id,creator_id,kind,occurred_at,base_cents,rate_percent)
    values ('lesson:'||p_progress, beneficiary, 'royalty', completed_on, p_base_cents, 5)
    on conflict(event_id) do nothing;
  select creator_cents into credit from public.classfy_creator_ledger
    where event_id='lesson:'||p_progress and creator_id=beneficiary and base_cents=p_base_cents;
  if not found then raise exception 'royalty_reference_conflict'; end if;
  return credit;
end;
$$;
revoke all on function public.classfy_record_lesson_royalty(uuid,bigint) from public,anon,authenticated;
grant execute on function public.classfy_record_lesson_royalty(uuid,bigint) to service_role;
