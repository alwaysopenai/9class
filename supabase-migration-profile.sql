-- =============================================================================
-- 9class — Friend profile page + admin-only email visibility
-- Run this ONCE in the Supabase SQL editor (project 9class).
-- It only adds one small table and one function. It never deletes or
-- rewrites anything. Safe to re-run.
--
-- Email rule: a student's email is returned ONLY to the admin, to students
-- the admin has allowed (email_viewers), or to the student themself.
-- Regular students never receive the email at all — it is filtered inside
-- the database function, not just hidden in the app.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Students the admin allows to see emails.
-- Only the admin can read or change this list (row level security).
-- -----------------------------------------------------------------------------
create table if not exists public.email_viewers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.email_viewers enable row level security;

drop policy if exists "email viewers admin read" on public.email_viewers;
create policy "email viewers admin read" on public.email_viewers
  for select to authenticated
  using (public.is_admin());

drop policy if exists "email viewers admin insert" on public.email_viewers;
create policy "email viewers admin insert" on public.email_viewers
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "email viewers admin delete" on public.email_viewers;
create policy "email viewers admin delete" on public.email_viewers
  for delete to authenticated
  using (public.is_admin());

grant select, insert, delete on public.email_viewers to authenticated;

-- -----------------------------------------------------------------------------
-- 2) Public profile for one student (used by the /profile/[id] page).
-- Name, photo, presence, English level and study progress are visible to
-- every signed-in classmate. The email column is filled only for the
-- admin, for allowed viewers, or for the student themself — everyone
-- else gets null, so the email never reaches their browser.
-- is_email_viewer is only revealed to the admin (it drives the toggle).
-- -----------------------------------------------------------------------------
create or replace function public.get_public_profile(p_id uuid)
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  last_seen_at timestamptz,
  english_level text,
  role text,
  created_at timestamptz,
  email text,
  can_see_emails boolean,
  is_email_viewer boolean,
  progress jsonb
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with caller as (
    select
      auth.uid() as uid,
      public.is_admin() as admin,
      exists (
        select 1 from public.email_viewers ev where ev.user_id = auth.uid()
      ) as allowed
  )
  select
    p.id,
    p.display_name,
    p.avatar_url,
    p.last_seen_at,
    p.english_level,
    p.role,
    p.created_at,
    case
      when c.admin or c.allowed or c.uid = p.id then p.email
      else null
    end,
    (c.admin or c.allowed),
    case
      when c.admin then exists (
        select 1 from public.email_viewers ev where ev.user_id = p.id
      )
      else false
    end,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'subject_slug', s.subject_slug,
            'subject_name', s.subject_name,
            'total', s.total,
            'completed', s.completed
          )
          order by s.subject_slug
        )
        from (
          select
            sub.slug as subject_slug,
            sub.name as subject_name,
            count(ch.id)::int as total,
            count(cp.chapter_id)
              filter (where cp.status = 'completed')::int as completed
          from public.subjects sub
          left join public.chapters ch
            on ch.subject_slug = sub.slug
          left join public.chapter_progress cp
            on cp.chapter_id = ch.id and cp.user_id = p.id
          group by sub.slug, sub.name
        ) s
      ),
      '[]'::jsonb
    )
  from public.profiles p
  cross join caller c
  where p.id = p_id;
$$;

revoke all on function public.get_public_profile(uuid) from public;
grant execute on function public.get_public_profile(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3) Check (run separately after the steps above, as the admin):
--
--   select * from public.email_viewers;
--
-- It starts empty. The admin allows a student from that student's
-- profile page in the app (the toggle under the profile).
-- -----------------------------------------------------------------------------
