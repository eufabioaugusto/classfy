-- The creator can explicitly publish a free course or standalone lesson.
alter table public.courses drop constraint courses_paid_access;
alter table public.contents drop constraint full_lessons_paid_access;
alter table public.contents drop constraint classfy_free_format;
alter table public.contents add constraint classfy_free_format
  check (visibility <> 'free' or content_type in ('aula','short','podcast')) not valid;

-- Approval of a revision can change visibility without rewriting the previous tier.
create function public.classfy_clear_free_tier() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
  new.minimum_tier := null;
  return new;
end;
$$;
create trigger classfy_clear_free_tier before insert or update of visibility,minimum_tier on public.contents
for each row when (new.visibility='free') execute function public.classfy_clear_free_tier();
create trigger classfy_clear_free_tier before insert or update of visibility,minimum_tier on public.courses
for each row when (new.visibility='free') execute function public.classfy_clear_free_tier();
