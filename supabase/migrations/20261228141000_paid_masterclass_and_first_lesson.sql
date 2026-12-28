-- New publications must use paid access for full lessons and courses.
alter table public.courses add constraint courses_paid_access
  check (visibility <> 'free') not valid;
alter table public.contents add constraint full_lessons_paid_access
  check (content_type <> 'aula' or visibility <> 'free') not valid;

create function public.classfy_first_lesson_preview()
returns trigger language plpgsql set search_path = public as $$
begin
  new.is_preview := new.order_index = 0 and exists (
    select 1 from public.course_modules
    where id = new.module_id and course_id = new.course_id and order_index = 0
  );
  return new;
end;
$$;
create trigger classfy_first_lesson_preview
before insert or update of order_index, module_id, course_id, is_preview on public.course_lessons
for each row execute function public.classfy_first_lesson_preview();
