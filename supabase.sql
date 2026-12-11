-- =============================================================================
-- 9class — Supabase schema
-- Run this file once in the Supabase SQL editor (or with `supabase db push`).
-- It is safe to re-run.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Profiles
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default 'Student',
  role text not null default 'student' check (role in ('student', 'admin')),
  locale text not null default 'en' check (locale in ('en', 'ur', 'roman')),
  english_level text not null default 'B1'
    check (english_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  theme text not null default 'system'
    check (theme in ('light', 'dark', 'system')),
  avatar_url text,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

-- Create a profile for every new auth user. The client can also create its own
-- row if this trigger is missing, but it can never choose the admin role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Student'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Admin check used by RLS. Security definer prevents recursive RLS checks.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- -----------------------------------------------------------------------------
-- Subjects and chapters
-- -----------------------------------------------------------------------------

create table if not exists public.subjects (
  slug text primary key,
  name text not null,
  icon text,
  chapter_count integer not null default 0 check (chapter_count >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id text primary key,
  subject_slug text not null references public.subjects (slug) on delete cascade,
  chapter_no integer not null check (chapter_no > 0),
  title text not null,
  content_text text not null default '',
  status text not null default 'not_loaded'
    check (status in ('loaded', 'not_loaded')),
  source text,
  source_pages text,
  summary text,
  important_questions jsonb,
  ai_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_slug, chapter_no)
);

create index if not exists chapters_subject_idx
  on public.chapters (subject_slug, chapter_no);
create index if not exists chapters_status_idx on public.chapters (status);

drop trigger if exists chapters_set_updated_at on public.chapters;
create trigger chapters_set_updated_at
  before update on public.chapters
  for each row execute function public.set_updated_at();

create table if not exists public.chapter_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id text not null references public.chapters (id) on delete cascade,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed')),
  last_read_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, chapter_id)
);

create index if not exists chapter_progress_user_idx
  on public.chapter_progress (user_id, last_read_at desc);

-- -----------------------------------------------------------------------------
-- Tests
-- -----------------------------------------------------------------------------

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id text not null references public.chapters (id) on delete cascade,
  subject_slug text not null references public.subjects (slug) on delete cascade,
  status text not null default 'ready'
    check (status in ('ready', 'submitted', 'marking', 'marked', 'failed')),
  questions jsonb,
  answers jsonb,
  result jsonb,
  score numeric(5, 2) check (score is null or (score >= 0 and score <= 100)),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  marked_at timestamptz
);

create index if not exists tests_user_idx
  on public.tests (user_id, created_at desc);
create index if not exists tests_chapter_idx on public.tests (chapter_id);

-- -----------------------------------------------------------------------------
-- Muse: the app only writes muse_requests and reads muse_replies.
-- The external Muse worker uses the service role to poll and reply.
-- -----------------------------------------------------------------------------

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'muse', 'system')),
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_idx
  on public.chat_messages (user_id, created_at);

create table if not exists public.muse_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  message_id uuid not null unique references public.chat_messages (id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 4000),
  status text not null default 'pending' check (status in ('pending', 'replied')),
  created_at timestamptz not null default now()
);

create index if not exists muse_requests_user_idx
  on public.muse_requests (user_id, created_at desc);
create index if not exists muse_requests_status_idx
  on public.muse_requests (status, created_at);

create table if not exists public.muse_replies (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.muse_requests (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now()
);

create index if not exists muse_replies_request_idx
  on public.muse_replies (request_id);

-- Keep the visible queue status honest when the external worker inserts a reply.
-- This trigger writes only a status flag; the app itself never writes a reply.
create or replace function public.mark_muse_request_replied()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.muse_requests
    set status = 'replied'
    where id = new.request_id;
  return new;
end;
$$;

drop trigger if exists muse_reply_marks_request on public.muse_replies;
create trigger muse_reply_marks_request
  after insert on public.muse_replies
  for each row execute function public.mark_muse_request_replied();

-- -----------------------------------------------------------------------------
-- Typing practice and Quran bookmarks
-- -----------------------------------------------------------------------------

create table if not exists public.typing_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  passage_id text not null,
  wpm integer not null check (wpm >= 0 and wpm <= 300),
  accuracy numeric(5, 2) not null check (accuracy >= 0 and accuracy <= 100),
  duration_seconds integer not null check (duration_seconds between 1 and 3600),
  created_at timestamptz not null default now()
);

create index if not exists typing_results_user_idx
  on public.typing_results (user_id, created_at desc);

create table if not exists public.quran_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  ayah integer not null check (ayah > 0),
  surah_name text not null,
  text text not null,
  translation text,
  created_at timestamptz not null default now(),
  unique (user_id, surah, ayah)
);

create index if not exists quran_bookmarks_user_idx
  on public.quran_bookmarks (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_progress enable row level security;
alter table public.tests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.muse_requests enable row level security;
alter table public.muse_replies enable row level security;
alter table public.typing_results enable row level security;
alter table public.quran_bookmarks enable row level security;

-- Profiles -------------------------------------------------------------------
drop policy if exists "profiles own read" on public.profiles;
create policy "profiles own read" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles own insert" on public.profiles;
create policy "profiles own insert" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'student');

drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own update" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Subjects -------------------------------------------------------------------
drop policy if exists "subjects read" on public.subjects;
create policy "subjects read" on public.subjects
  for select to authenticated using (true);

-- Chapters -------------------------------------------------------------------
drop policy if exists "chapters read" on public.chapters;
create policy "chapters read" on public.chapters
  for select to authenticated using (true);

drop policy if exists "chapters admin update" on public.chapters;
create policy "chapters admin update" on public.chapters
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Progress -------------------------------------------------------------------
drop policy if exists "progress own read" on public.chapter_progress;
create policy "progress own read" on public.chapter_progress
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "progress own insert" on public.chapter_progress;
create policy "progress own insert" on public.chapter_progress
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "progress own update" on public.chapter_progress;
create policy "progress own update" on public.chapter_progress
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "progress own delete" on public.chapter_progress;
create policy "progress own delete" on public.chapter_progress
  for delete to authenticated using (user_id = auth.uid());

-- Tests ----------------------------------------------------------------------
drop policy if exists "tests own read" on public.tests;
create policy "tests own read" on public.tests
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Chat messages --------------------------------------------------------------
drop policy if exists "chat own read" on public.chat_messages;
create policy "chat own read" on public.chat_messages
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "chat own insert" on public.chat_messages;
create policy "chat own insert" on public.chat_messages
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'user'
    and char_length(content) between 1 and 4000
  );

-- Muse requests --------------------------------------------------------------
drop policy if exists "muse requests own read" on public.muse_requests;
create policy "muse requests own read" on public.muse_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "muse requests own insert" on public.muse_requests;
create policy "muse requests own insert" on public.muse_requests
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and char_length(prompt) between 1 and 4000
    and exists (
      select 1 from public.chat_messages m
      where m.id = message_id
        and m.user_id = auth.uid()
        and m.role = 'user'
    )
  );

-- Muse replies ---------------------------------------------------------------
drop policy if exists "muse replies own read" on public.muse_replies;
create policy "muse replies own read" on public.muse_replies
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.muse_requests r
      where r.id = request_id and r.user_id = auth.uid()
    )
  );

-- Typing ---------------------------------------------------------------------
drop policy if exists "typing own read" on public.typing_results;
create policy "typing own read" on public.typing_results
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "typing own insert" on public.typing_results;
create policy "typing own insert" on public.typing_results
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "typing own delete" on public.typing_results;
create policy "typing own delete" on public.typing_results
  for delete to authenticated using (user_id = auth.uid());

-- Quran bookmarks ------------------------------------------------------------
drop policy if exists "quran bookmarks own read" on public.quran_bookmarks;
create policy "quran bookmarks own read" on public.quran_bookmarks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "quran bookmarks own insert" on public.quran_bookmarks;
create policy "quran bookmarks own insert" on public.quran_bookmarks
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "quran bookmarks own update" on public.quran_bookmarks;
create policy "quran bookmarks own update" on public.quran_bookmarks
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "quran bookmarks own delete" on public.quran_bookmarks;
create policy "quran bookmarks own delete" on public.quran_bookmarks
  for delete to authenticated using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- Privileges
-- Column-level grants keep `role`, `email`, `created_at` out of client writes.
-- -----------------------------------------------------------------------------

revoke update on public.profiles from authenticated;
grant update (display_name, locale, english_level, theme, avatar_url, onboarded)
  on public.profiles to authenticated;
grant select on public.profiles to authenticated;
grant insert (id, email, display_name, locale, english_level, theme, avatar_url, onboarded)
  on public.profiles to authenticated;

grant select on public.subjects to authenticated;
grant select on public.chapters to authenticated;
grant update (title, content_text, status, source, source_pages, summary, important_questions, ai_updated_at)
  on public.chapters to authenticated;

grant select, insert, update, delete on public.chapter_progress to authenticated;

-- Only safe test metadata is readable by the student. Questions, answers and
-- marking guides are read server-side with the service role, so the answer key
-- is not exposed through the Supabase client.
--
-- Revoke any default table-level privileges first. A table-level SELECT would
-- otherwise override the column-level grant and expose the answer key.
revoke all on public.tests from authenticated;
grant select (id, user_id, chapter_id, subject_slug, status, score, created_at, submitted_at, marked_at)
  on public.tests to authenticated;

grant select, insert on public.chat_messages to authenticated;
grant select, insert on public.muse_requests to authenticated;
grant select on public.muse_replies to authenticated;

grant select, insert, delete on public.typing_results to authenticated;
grant select, insert, update, delete on public.quran_bookmarks to authenticated;

-- Tests are written by the server with the service role, so students cannot
-- alter questions, marking or scores directly.

-- -----------------------------------------------------------------------------
-- Realtime for real Muse replies
-- -----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'muse_replies'
  ) then
    execute 'alter publication supabase_realtime add table public.muse_replies';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Avatar storage
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars own insert" on storage.objects;
create policy "avatars own insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars own update" on storage.objects;
create policy "avatars own update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars own delete" on storage.objects;
create policy "avatars own delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- -----------------------------------------------------------------------------
-- Real subject metadata (no student accounts and no invented chapter text)
-- -----------------------------------------------------------------------------

insert into public.subjects (slug, name, icon, chapter_count)
values
  ('physics', 'Physics', 'atom', 9),
  ('chemistry', 'Chemistry', 'flask', 8),
  ('biology', 'Biology', 'leaf', 9),
  ('mathematics', 'Mathematics', 'calculator', 17)
on conflict (slug) do update
set name = excluded.name,
    icon = excluded.icon,
    chapter_count = excluded.chapter_count;

-- Done. Import the 43 real PCTB chapters with `npm run seed`
-- or the Admin -> Import button.
