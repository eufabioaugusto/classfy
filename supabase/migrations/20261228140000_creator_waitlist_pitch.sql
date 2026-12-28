alter table public.waitlist add column if not exists pitch text;

alter table public.waitlist add constraint waitlist_creator_application_valid
check (
  type <> 'creator' or (
    length(btrim(name)) between 1 and 150
    and email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    and nullif(btrim(niche), '') is not null
    and nullif(btrim(followers_range), '') is not null
    and social_url ~* '^https?://[^[:space:]]+$'
    and social_url is not null
    and length(btrim(pitch)) between 1 and 3000
    and pitch is not null
  )
) not valid;
