-- A confirmed signup can precede the profile trigger on auth.users.
-- Resolve the pending application again when the profile is actually available.
create trigger classfy_application_after_profile
after insert on public.profiles
for each row execute function public.classfy_application_trigger();
