-- =============================================================================
-- 9class — Friends chat, Gemini chat and study prompts migration
-- Run this AFTER supabase.sql. It only adds new objects and columns; it never
-- rewrites or drops the existing study tables.
-- Safe to re-run.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Presence
-- -----------------------------------------------------------------------------

alter table public.profiles add column if not exists last_seen_at timestamptz;

-- The client only needs to touch this one column on its own profile.
grant update (last_seen_at) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Chat directory
-- Only chat-safe profile fields are exposed: id, display name, avatar and
-- presence. Email, role and study data stay private.
-- -----------------------------------------------------------------------------

create or replace function public.list_chat_profiles()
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
  order by lower(p.display_name), p.created_at;
$$;

revoke all on function public.list_chat_profiles() from public;
grant execute on function public.list_chat_profiles() to authenticated;

-- -----------------------------------------------------------------------------
-- Direct chats
-- -----------------------------------------------------------------------------

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'direct' check (kind in ('direct')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chats_updated_idx
  on public.chats (updated_at desc);

drop trigger if exists chats_set_updated_at on public.chats;
create trigger chats_set_updated_at
  before update on public.chats
  for each row execute function public.set_updated_at();

create table if not exists public.chat_participants (
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create index if not exists chat_participants_user_idx
  on public.chat_participants (user_id, last_read_at desc);

create or replace function public.is_chat_participant(p_chat uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.chat_participants p
    where p.chat_id = p_chat and p.user_id = auth.uid()
  );
$$;

revoke all on function public.is_chat_participant(uuid) from public;
grant execute on function public.is_chat_participant(uuid) to authenticated;

-- Find the existing direct chat for two real users, or create it once.
create or replace function public.open_direct_chat(other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  me uuid := auth.uid();
  existing uuid;
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  if other_user is null or other_user = me then
    raise exception 'invalid participant';
  end if;
  if not exists (select 1 from public.profiles where id = other_user) then
    raise exception 'unknown user';
  end if;

  perform pg_advisory_xact_lock(
    hashtext(least(me::text, other_user::text) || ':' || greatest(me::text, other_user::text))
  );

  select c.id
    into existing
  from public.chats c
  join public.chat_participants p1
    on p1.chat_id = c.id and p1.user_id = me
  join public.chat_participants p2
    on p2.chat_id = c.id and p2.user_id = other_user
  where c.kind = 'direct'
    and (select count(*) from public.chat_participants p where p.chat_id = c.id) = 2
  limit 1;

  if existing is not null then
    return existing;
  end if;

  insert into public.chats (kind) values ('direct') returning id into existing;
  insert into public.chat_participants (chat_id, user_id)
  values (existing, me), (existing, other_user);

  return existing;
end;
$$;

revoke all on function public.open_direct_chat(uuid) from public;
grant execute on function public.open_direct_chat(uuid) to authenticated;

-- Keep the chat list ordered by real activity.
create or replace function public.touch_chat_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.chats set updated_at = now() where id = new.chat_id;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Friend messages
-- -----------------------------------------------------------------------------

create table if not exists public.friend_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'text'
    check (kind in ('text', 'image', 'video', 'file', 'voice', 'location', 'sticker', 'gif')),
  content text check (content is null or char_length(content) <= 4000),
  media_url text,
  media_type text,
  media_name text,
  media_size bigint check (media_size is null or media_size >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  latitude double precision check (latitude is null or (latitude >= -90 and latitude <= 90)),
  longitude double precision check (longitude is null or (longitude >= -180 and longitude <= 180)),
  location_label text,
  sticker_id text,
  gif_url text,
  reply_to_id uuid references public.friend_messages (id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (kind = 'text' and content is not null and char_length(content) between 1 and 4000)
    or (kind <> 'text')
  )
);

create index if not exists friend_messages_chat_idx
  on public.friend_messages (chat_id, created_at);
create index if not exists friend_messages_sender_idx
  on public.friend_messages (sender_id, created_at desc);
create index if not exists friend_messages_reply_idx
  on public.friend_messages (reply_to_id);

drop trigger if exists friend_messages_touch_chat on public.friend_messages;
create trigger friend_messages_touch_chat
  after insert on public.friend_messages
  for each row execute function public.touch_chat_on_message();

-- "Delete for me" only. A message is never removed for the other participant.
create table if not exists public.message_hidden (
  message_id uuid not null references public.friend_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create or replace function public.is_message_hidden(p_message uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.message_hidden h
    where h.message_id = p_message and h.user_id = auth.uid()
  );
$$;

revoke all on function public.is_message_hidden(uuid) from public;
grant execute on function public.is_message_hidden(uuid) to authenticated;

create table if not exists public.message_status (
  message_id uuid not null references public.friend_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'delivered' check (status in ('delivered', 'seen')),
  updated_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_status_user_idx
  on public.message_status (user_id, status);

create index if not exists message_status_message_idx
  on public.message_status (message_id);

create table if not exists public.message_reactions (
  message_id uuid not null references public.friend_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists message_reactions_message_idx
  on public.message_reactions (message_id);

-- Mark every incoming message that has no status row as delivered. The UI
-- calls this when the Friends tab opens, so ticks stay honest.
create or replace function public.mark_chat_delivered()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  me uuid := auth.uid();
  changed integer := 0;
begin
  if me is null then
    return 0;
  end if;

  insert into public.message_status (message_id, user_id, status)
  select m.id, me, 'delivered'
  from public.friend_messages m
  join public.chat_participants p
    on p.chat_id = m.chat_id and p.user_id = me
  where m.sender_id <> me
    and not exists (
      select 1 from public.message_status s
      where s.message_id = m.id and s.user_id = me
    )
  on conflict (message_id, user_id) do nothing;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.mark_chat_delivered() from public;
grant execute on function public.mark_chat_delivered() to authenticated;

-- Mark one open conversation as seen and move the participant's read marker.
create or replace function public.mark_chat_seen(p_chat uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  me uuid := auth.uid();
  changed integer := 0;
begin
  if me is null or not exists (
    select 1 from public.chat_participants
    where chat_id = p_chat and user_id = me
  ) then
    return 0;
  end if;

  insert into public.message_status (message_id, user_id, status)
  select m.id, me, 'seen'
  from public.friend_messages m
  where m.chat_id = p_chat and m.sender_id <> me
  on conflict (message_id, user_id) do update
    set status = 'seen', updated_at = now()
    where public.message_status.status <> 'seen';

  get diagnostics changed = row_count;

  update public.chat_participants
    set last_read_at = now()
    where chat_id = p_chat and user_id = me;

  return changed;
end;
$$;

revoke all on function public.mark_chat_seen(uuid) from public;
grant execute on function public.mark_chat_seen(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Gemini conversations
-- -----------------------------------------------------------------------------

create table if not exists public.gemini_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id text references public.chapters (id) on delete set null,
  title text not null default 'Gemini chat' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gemini_chats_user_idx
  on public.gemini_chats (user_id, updated_at desc);

drop trigger if exists gemini_chats_set_updated_at on public.gemini_chats;
create trigger gemini_chats_set_updated_at
  before update on public.gemini_chats
  for each row execute function public.set_updated_at();

create table if not exists public.gemini_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.gemini_chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists gemini_messages_chat_idx
  on public.gemini_messages (chat_id, created_at);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- Only the two participants and the ADMIN_EMAIL admin can read a conversation.
-- -----------------------------------------------------------------------------

alter table public.chats enable row level security;
alter table public.chat_participants enable row level security;
alter table public.friend_messages enable row level security;
alter table public.message_hidden enable row level security;
alter table public.message_status enable row level security;
alter table public.message_reactions enable row level security;
alter table public.gemini_chats enable row level security;
alter table public.gemini_messages enable row level security;

-- Chats -----------------------------------------------------------------------
drop policy if exists "chats participant read" on public.chats;
create policy "chats participant read" on public.chats
  for select to authenticated
  using (public.is_chat_participant(id) or public.is_admin());

-- Participants ----------------------------------------------------------------
drop policy if exists "chat participants read" on public.chat_participants;
create policy "chat participants read" on public.chat_participants
  for select to authenticated
  using (public.is_chat_participant(chat_id) or public.is_admin());

-- Messages --------------------------------------------------------------------
drop policy if exists "friend messages read" on public.friend_messages;
create policy "friend messages read" on public.friend_messages
  for select to authenticated
  using (
    (public.is_chat_participant(chat_id) or public.is_admin())
    and (public.is_admin() or not public.is_message_hidden(id))
  );

drop policy if exists "friend messages send" on public.friend_messages;
create policy "friend messages send" on public.friend_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_chat_participant(chat_id)
  );

drop policy if exists "friend messages edit own text" on public.friend_messages;
create policy "friend messages edit own text" on public.friend_messages
  for update to authenticated
  using (
    sender_id = auth.uid()
    and kind = 'text'
    and public.is_chat_participant(chat_id)
  )
  with check (
    sender_id = auth.uid()
    and kind = 'text'
    and public.is_chat_participant(chat_id)
  );

-- Hidden for me ---------------------------------------------------------------
drop policy if exists "message hidden own read" on public.message_hidden;
create policy "message hidden own read" on public.message_hidden
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "message hidden own insert" on public.message_hidden;
create policy "message hidden own insert" on public.message_hidden
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.friend_messages m
      where m.id = message_id
        and public.is_chat_participant(m.chat_id)
    )
  );

drop policy if exists "message hidden own delete" on public.message_hidden;
create policy "message hidden own delete" on public.message_hidden
  for delete to authenticated
  using (user_id = auth.uid());

-- Delivery / seen -------------------------------------------------------------
drop policy if exists "message status participant read" on public.message_status;
create policy "message status participant read" on public.message_status
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.friend_messages m
      where m.id = message_id
        and public.is_chat_participant(m.chat_id)
    )
  );

-- Writes go through mark_chat_delivered() / mark_chat_seen(), which validate
-- the recipient and never let a sender fake their own ticks.

-- Reactions ------------------------------------------------------------------
drop policy if exists "message reactions read" on public.message_reactions;
create policy "message reactions read" on public.message_reactions
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.friend_messages m
      where m.id = message_id
        and public.is_chat_participant(m.chat_id)
    )
  );

drop policy if exists "message reactions insert own" on public.message_reactions;
create policy "message reactions insert own" on public.message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.friend_messages m
      where m.id = message_id
        and public.is_chat_participant(m.chat_id)
    )
  );

drop policy if exists "message reactions delete own" on public.message_reactions;
create policy "message reactions delete own" on public.message_reactions
  for delete to authenticated
  using (user_id = auth.uid());

-- Gemini chats ----------------------------------------------------------------
drop policy if exists "gemini chats own read" on public.gemini_chats;
create policy "gemini chats own read" on public.gemini_chats
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "gemini chats own insert" on public.gemini_chats;
create policy "gemini chats own insert" on public.gemini_chats
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "gemini chats own update" on public.gemini_chats;
create policy "gemini chats own update" on public.gemini_chats
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "gemini chats own delete" on public.gemini_chats;
create policy "gemini chats own delete" on public.gemini_chats
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "gemini messages own read" on public.gemini_messages;
create policy "gemini messages own read" on public.gemini_messages
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.gemini_chats c
      where c.id = chat_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "gemini messages own insert" on public.gemini_messages;
create policy "gemini messages own insert" on public.gemini_messages
  for insert to authenticated
  with check (
    exists (
      select 1 from public.gemini_chats c
      where c.id = chat_id and c.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------

grant select on public.chats to authenticated;
grant select on public.chat_participants to authenticated;

grant select, insert on public.friend_messages to authenticated;
grant update (content, edited_at) on public.friend_messages to authenticated;

grant select, insert, delete on public.message_hidden to authenticated;
grant select on public.message_status to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;

grant select, insert, update, delete on public.gemini_chats to authenticated;
grant select, insert on public.gemini_messages to authenticated;

-- -----------------------------------------------------------------------------
-- Realtime for live messages, ticks and reactions
-- -----------------------------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array['friend_messages', 'message_status', 'message_reactions']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Private chat media bucket
-- Path: <chat_id>/<uploader_id>/<unique-file>
-- -----------------------------------------------------------------------------

create or replace function public.is_chat_folder(folder text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if folder is null or folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1 from public.chat_participants
    where chat_id = folder::uuid and user_id = auth.uid()
  );
end;
$$;

revoke all on function public.is_chat_folder(text) from public;
grant execute on function public.is_chat_folder(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media',
  'chat-media',
  false,
  26214400,
  array[
    'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'image/heic', 'image/heif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-m4a',
    'application/octet-stream', 'application/pdf', 'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 26214400,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat media participant read" on storage.objects;
create policy "chat media participant read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-media'
    and (
      public.is_admin()
      or public.is_chat_folder((storage.foldername(name))[1])
    )
  );

drop policy if exists "chat media participant upload" on storage.objects;
create policy "chat media participant upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_chat_folder((storage.foldername(name))[1])
  );

drop policy if exists "chat media own delete" on storage.objects;
create policy "chat media own delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_chat_folder((storage.foldername(name))[1])
  );

-- -----------------------------------------------------------------------------
-- Done. New users still get a profiles row from supabase.sql, so the Friends
-- directory fills automatically as real students sign up.
-- -----------------------------------------------------------------------------
