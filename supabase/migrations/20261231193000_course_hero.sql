alter table public.courses
  add column if not exists hero_url text,
  add column if not exists hero_position integer not null default 70
    check (hero_position between 0 and 100);

-- Pending courses can show their preview. Approved courses only change on approval.
create or replace function public.apply_course_hero()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  image_url text := nullif(new.snapshot->>'heroUrl', '');
  position integer := coalesce((new.snapshot->>'heroPosition')::integer, 70);
begin
  if image_url is not null and image_url not like
    'https://jeqezibfollsvdknfebj.supabase.co/storage/v1/object/public/courses/' ||
    new.owner_id::text || '/covers/%' then
    raise exception 'invalid_course_hero';
  end if;
  update public.courses set hero_url = image_url, hero_position = position
    where id = new.source_id and creator_id = new.owner_id
      and (status = 'pending' or new.status = 'approved');
  return new;
end;
$$;
revoke all on function public.apply_course_hero() from public, anon, authenticated;
drop trigger if exists course_hero_submission on public.publication_submissions;
create trigger course_hero_submission after insert or update of status on public.publication_submissions
for each row when (new.source_type = 'course' and new.status in ('pending','approved')
  and new.snapshot ? 'heroUrl')
execute function public.apply_course_hero();
