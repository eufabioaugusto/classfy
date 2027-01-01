alter table public.courses
  add column if not exists title_art_url text,
  add column if not exists card_source_url text;

create or replace function public.apply_course_title_art()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  art text := nullif(new.snapshot->>'titleArtUrl', '');
  source_image text := nullif(new.snapshot->>'cardSourceUrl', '');
  prefix text := 'https://jeqezibfollsvdknfebj.supabase.co/storage/v1/object/public/courses/' || new.owner_id::text || '/covers/';
begin
  if art is not null and (left(art,length(prefix)) <> prefix or right(art,4) <> '.png'
      or source_image is null or left(source_image,length(prefix)) <> prefix) then
    raise exception 'invalid_course_title_art';
  end if;
  update public.courses set title_art_url = art,
    card_source_url = case when art is not null then source_image end
  where id = new.source_id and creator_id = new.owner_id
    and (status = 'pending' or new.status = 'approved');
  return new;
end;
$$;
revoke all on function public.apply_course_title_art() from public, anon, authenticated;
drop trigger if exists course_title_art_submission on public.publication_submissions;
create trigger course_title_art_submission after insert or update of status on public.publication_submissions
for each row when (new.source_type = 'course' and new.status in ('pending','approved')
  and new.snapshot ? 'titleArtUrl')
execute function public.apply_course_title_art();
