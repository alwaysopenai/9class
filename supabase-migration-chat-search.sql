-- =============================================================================
-- 9class — Friends: find a classmate by name + repair missing profiles
-- Run this ONCE in the Supabase SQL editor (project 9class).
-- It only adds one function and creates profile rows that are missing.
-- It never deletes or rewrites anything. Safe to re-run.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Search classmates by name (used by the Friends tab search box).
-- Same shape as list_chat_profiles(): only id, name, avatar and presence.
-- Email, role and study data stay private.
-- -----------------------------------------------------------------------------
create or replace function public.search_chat_profiles(p_query text)
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.display_name, p.avatar_url, p.last_seen_at
  from public.profiles p
  where p.id <> auth.uid()
    and p.display_name ilike '%' || trim(p_query) || '%'
  order by lower(p.display_name), p.created_at
  limit 20;
$$;

revoke all on function public.search_chat_profiles(text) from public;
grant execute on function public.search_chat_profiles(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2) Repair: create a profile row for any signed-up user who does not have
-- one. A student without a profiles row is invisible in Friends, even
-- though they can log in. This is the most common reason a friend cannot
-- be found after signing up.
-- -----------------------------------------------------------------------------
insert into public.profiles (id, email, display_name)
select
  u.id,
  u.email,
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Student'
  )
from auth.users u
where not exists (
  select 1 from public.profiles p where p.id = u.id
)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 3) Check (run these two lines separately after the steps above):
--
--   select id, email, display_name, created_at
--   from public.profiles
--   order by created_at desc;
--
-- Every signed-up student must appear in that list. If your friend is not
-- there, they have not finished signing up. If they are there but their
-- display_name is "Student" or an email prefix, that is why you could not
-- recognise them — they can set a real name in Settings.
-- -----------------------------------------------------------------------------
