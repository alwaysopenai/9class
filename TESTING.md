# Testing checklist

This is a manual end-to-end checklist. The repository does not include a live
Supabase project, Gemini key, mail server or Muse worker, so automated tests
cannot certify those integrations. Run this checklist against your own project
and record the result for each section.

Test on two accounts:

- **Student A** — a normal account.
- **Student B** — a second normal account used for cross-user checks.
- **Admin** — the exact `ADMIN_EMAIL` account.

Use a desktop browser plus a phone-sized viewport (or a real phone).

---

## 0. Build and smoke test

### 0.1 Production build

```bash
npm run build
```

- [ ] Build completes with no TypeScript errors.
- [ ] Build output lists the app routes and API routes.
- [ ] `npm start` serves the build on `http://localhost:3000`.

### 0.2 No-configuration behavior

Temporarily remove `.env.local` (or use a copy without credentials) and start the
app.

- [ ] `/` returns `200` and shows the "Supabase is not configured" notice.
- [ ] `/setup` returns `200` and lists the four setup steps.
- [ ] `/offline` returns `200` and shows the offline card.
- [ ] `/login` and `/signup` return `200`.
- [ ] `/dashboard` returns `307` to `/login?next=%2Fdashboard`.
- [ ] `/manifest.webmanifest` returns `200`.
- [ ] `/icon-192.png` and `/icon-512.png` return `200`.
- [ ] No page throws an unhandled exception in the server log.

### 0.3 Clean source checks

- [ ] `rg -n "lorem ipsum|TODO|demo@|password123|fake" src scripts supabase.sql`
      finds only intentional comments/types, not usable demo credentials or
      placeholder content.
- [ ] `src/data/pctb-chapters.json` has 43 entries.
- [ ] Every entry has non-empty `content_text`, `source`, `source_pages` and
      `status: "loaded"`.
- [ ] No service role key or Gemini key appears in `src/`, `.env.example` or
      `public/`.
- [ ] `npm run seed` without credentials exits with a clear error and does not
      create users.

---

## 1. Supabase schema and RLS

Run these in the Supabase SQL editor. Replace UUIDs with real IDs.

### 1.1 Schema

- [ ] `supabase.sql` runs from scratch with no errors.
- [ ] Running it a second time is safe (idempotent).
- [ ] `supabase-migration-chat.sql` runs after it with no errors.
- [ ] Running the migration a second time is safe (idempotent).
- [ ] All expected tables exist:
      `profiles`, `subjects`, `chapters`, `chapter_progress`, `tests`,
      `chat_messages`, `muse_requests`, `muse_replies`, `typing_results`,
      `quran_bookmarks`.
- [ ] The chat migration added `chats`, `chat_participants`, `friend_messages`,
      `message_hidden`, `message_status`, `message_reactions`, `gemini_chats`
      and `gemini_messages`.
- [ ] RLS is enabled on every table.
- [ ] The four subjects exist with chapter counts 9/8/9/17.
- [ ] The `avatars` bucket exists and allows PNG/JPEG/WebP up to 2 MB.
- [ ] The `chat-media` bucket exists, is **private**, and has a 25 MB limit.
- [ ] `muse_replies` is in the `supabase_realtime` publication.
- [ ] `friend_messages`, `message_status` and `message_reactions` are also in
      the `supabase_realtime` publication.

### 1.2 Column privileges

In the SQL editor:

```sql
begin;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', '<STUDENT_A_UUID>', 'role', 'authenticated')::text,
  true
);
set local role authenticated;

-- Should return only safe columns; questions/answers/result are denied.
select id, user_id, status, score from public.tests limit 5;

-- Expect: permission denied for table tests (or for column questions).
select questions from public.tests limit 1;

-- Expect: permission denied for column role.
update public.profiles set role = 'admin' where id = '<STUDENT_A_UUID>';

rollback;
```

- [ ] The safe-column select works.
- [ ] Selecting `questions` fails with a permission error.
- [ ] Updating `role` fails with a permission error.
- [ ] The student's role remains `student` afterwards.

### 1.3 Cross-user isolation

Sign in as Student A, create progress, a test and a Muse request. Then, as
Student B:

- [ ] Student B cannot see A's chapter progress, tests, messages, requests,
      typing results or bookmarks through the app.
- [ ] Opening `/tests/<A_TEST_ID>` as B returns 404.
- [ ] `POST /api/tests/<A_TEST_ID>/submit` as B returns 404.
- [ ] `POST /api/tests/<A_TEST_ID>/mark` as B returns 404.
- [ ] A direct Supabase `select * from muse_replies` as B returns no A replies.
- [ ] A direct insert into `muse_replies` as B fails RLS.
- [ ] A direct insert into `tests` as B fails (no insert grant).
- [ ] A direct update of a test score as B fails (no update grant).

### 1.4 Admin-only access

- [ ] Student A opening `/admin` sees the "not authorized" card, not the data.
- [ ] Student A calling `POST /api/admin/import` gets `403`.
- [ ] The exact `ADMIN_EMAIL` account sees the admin overview.
- [ ] A different account cannot become admin by changing `profiles.role`.
- [ ] After changing `ADMIN_EMAIL` to a non-matching value and signing in again,
      the old admin is demoted (service role required).

---

## 2. Authentication

### 2.1 Sign-up

- [ ] A new email creates an Auth user and a `profiles` row.
- [ ] If email confirmation is enabled, the app does not create a session until
      the email is confirmed.
- [ ] The profile role is `student`, locale `en`, level `B1`, theme `system`,
      `onboarded = false`.
- [ ] Signing up with an existing email shows a safe message and does not reveal
      whether the account exists.

### 2.2 Login / logout

- [ ] Correct credentials sign in and redirect to onboarding or dashboard.
- [ ] Wrong credentials show an error, not a fake session.
- [ ] Logout from the sidebar and from Settings clears the session.
- [ ] After logout, `/dashboard` redirects to `/login`.
- [ ] The browser back button does not restore a usable authenticated page.

### 2.3 Password reset

- [ ] Forgot-password sends a real Supabase email.
- [ ] The email link lands on `/auth/callback?next=/reset-password`.
- [ ] The reset form sets a new password.
- [ ] The new password works and the old one does not.
- [ ] An invalid or expired link falls back to `/login` honestly.

### 2.4 Protected routes and APIs

With no session:

- [ ] `/dashboard`, `/subjects`, `/tests`, `/chat`, `/prompts`, `/typing`,
      `/quran`, `/settings`, `/admin` redirect to login.
- [ ] `POST /api/muse/send` returns `401`.
- [ ] `POST /api/ai/summary`, `/api/ai/questions`, `/api/ai/ask` return `401`.
- [ ] `GET /api/tenor/search` returns `401`.
- [ ] `POST /api/tests/generate` returns `401`.
- [ ] `POST /api/tests/<id>/submit` and `/mark` return `401`.
- [ ] `POST /api/admin/import` returns `401`.

---

## 3. Onboarding

- [ ] A new confirmed user is redirected to `/onboarding`.
- [ ] The flow asks for name, board, English level, language and theme.
- [ ] Selecting Urdu switches the interface and direction immediately.
- [ ] Selecting Roman Urdu switches the interface to Latin-script Urdu.
- [ ] Theme preview applies light/dark/system immediately.
- [ ] Finishing saves the profile, sets `onboarded = true`, sets the locale and
      theme cookies, and redirects to `/dashboard`.
- [ ] Refreshing does not repeat onboarding.
- [ ] A user with `onboarded = true` visiting `/onboarding` is redirected to
      `/dashboard`.

---

## 4. Dashboard and study pages

- [ ] Dashboard counts match the database (chapters, completed, average score).
- [ ] The continue card opens the correct in-progress or next loaded chapter.
- [ ] Subject cards show real counts and open the subject page.
- [ ] Subject pages list the correct chapters in order.
- [ ] A `not_loaded` chapter would show "book not loaded yet" and no fake text
      (test by temporarily setting one chapter to `not_loaded` in SQL, then
      restoring it).
- [ ] Chapter page shows the real source and source pages.
- [ ] Chapter text is readable in both desktop and narrow viewports.
- [ ] "Mark as read" creates/updates progress and survives refresh.
- [ ] Completing a chapter updates the dashboard after refresh.

### 4.1 Chapter AI tabs

Without `GEMINI_API_KEY`:

- [ ] Summary tab shows an honest AI-not-configured message.
- [ ] Important questions tab shows an honest AI-not-configured message.
- [ ] Test generation shows an honest AI-not-configured message.
- [ ] Ask AI returns an exact excerpt from the real chapter or a clear
      "no matching excerpt" message. It never invents an answer.

With a valid key:

- [ ] Summary is generated from the chapter and cached.
- [ ] Important questions are generated with short/long types.
- [ ] Ask AI answers using chapter context and respects the A1–C2 level.
- [ ] Changing English level changes the complexity of new AI output.
- [ ] Repeated clicks are stopped by the rate limit with a clear 429 message.

---

## 5. Tests

### 5.1 Generation

- [ ] "Generate test" creates a row with status `ready`.
- [ ] The test contains exactly 10 MCQs and 3 written questions.
- [ ] Every MCQ has 4 options and exactly one valid answer index.
- [ ] Written questions have positive marks and a marking guide.
- [ ] The browser page source and network responses do **not** contain
      `answer_index`, `marking_guide`, `questions` or `result` before submission.
- [ ] A chapter with empty text returns `chapter_empty`; no invented test is
      created.
- [ ] Without the service role, generation returns `service_role_missing`.

### 5.2 Taking and submitting

- [ ] Selecting answers and typing written answers keeps drafts on the page.
- [ ] Submitting with unanswered questions is blocked with a clear message.
- [ ] Submitting all answers changes status to `submitted`.
- [ ] Answers persist in the database.
- [ ] Refreshing after submission shows the saved answers.
- [ ] Submitting someone else's test returns 404.

### 5.3 Marking

Without Gemini:

- [ ] The test moves to `submitted` and shows "answers saved; marking needs AI".
- [ ] No score is invented.

With Gemini and service role:

- [ ] Marking returns a percentage score.
- [ ] MCQ score = correct count out of 10.
- [ ] Written marks are within each question's maximum.
- [ ] `score = round((mcq_correct + written_awarded) / (10 + written_total) * 100, 1)`.
- [ ] Mistakes, strong areas and weak areas are populated.
- [ ] Status becomes `marked` with `marked_at`.
- [ ] "Retry marking" returns the same stored result without double-marking.
- [ ] Refreshing the result page works.
- [ ] A second user cannot read or mark the test.

### 5.4 Tests list

- [ ] The list shows only the signed-in user's tests.
- [ ] Status labels are correct.
- [ ] Score is blank before marking and a real percentage after.
- [ ] Opening a test from the list works.
- [ ] No answer key is embedded in the list page.

---

## 6. Muse chat and polling contract

See [docs/MUSE_CONTRACT.md](./docs/MUSE_CONTRACT.md) for SQL and worker details.

### 6.1 Without a worker

- [ ] Sending a message inserts one `chat_messages` row (`role = 'user'`).
- [ ] It inserts one `muse_requests` row (`status = 'pending'`).
- [ ] The message appears immediately in the conversation.
- [ ] The pending indicator says "waiting for Muse".
- [ ] The banner says Muse is not connected yet and no reply is faked.
- [ ] Waiting 30+ seconds does not create any `muse_replies` row.
- [ ] Refreshing preserves the message and pending state.
- [ ] No `${"Muse"} is typing` or simulated reply ever appears.

### 6.2 With a worker

Using the service role outside the app:

- [ ] Poll `muse_requests` for `status = 'pending'`.
- [ ] Insert a real answer into `muse_replies` for a request.
- [ ] The trigger changes the request status to `replied`.
- [ ] The app shows the reply within 15 seconds without a manual refresh.
- [ ] The reply is attributed to Muse and rendered as Markdown.
- [ ] Inserting a second reply for the same request fails the unique constraint.
- [ ] Stopping the worker leaves later messages pending; nothing is generated.
- [ ] A second student cannot see the first student's messages or replies.
- [ ] The admin queue shows the real pending count and real replies.

### 6.3 Abuse checks

- [ ] A 5000-character message is rejected or truncated to 4000; DB check holds.
- [ ] An empty message is rejected.
- [ ] More than 40 messages per hour triggers 429 (per instance).
- [ ] HTML/script in a message is rendered as text, not executed.

---

## 7. Friends chat, Gemini chat and study prompts

### 7.1 Migration and schema

- [ ] `supabase-migration-chat.sql` was run after `supabase.sql`.
- [ ] Re-running the migration does not duplicate tables, policies or bucket
      settings.
- [ ] `chats`, `chat_participants`, `friend_messages`, `message_hidden`,
      `message_status`, `message_reactions`, `gemini_chats` and
      `gemini_messages` all exist.
- [ ] `profiles.last_seen_at` exists.
- [ ] RLS is enabled on every new table.
- [ ] The `chat-media` bucket is private and limited to 25 MB.
- [ ] `friend_messages`, `message_status` and `message_reactions` are in the
      `supabase_realtime` publication.
- [ ] `list_chat_profiles()`, `open_direct_chat(uuid)`,
      `mark_chat_delivered()` and `mark_chat_seen(uuid)` exist.
- [ ] `message_status` has no client insert/update grant.
- [ ] `chat_participants` and `chats` have no client insert/update/delete grant.

### 7.2 Directory and presence

Sign in as Student A and Student B in two browsers.

- [ ] A sees B in the Friends directory, and B sees A.
- [ ] A never sees their own profile in the directory.
- [ ] A new third account appears in the directory within 30 seconds or on
      window focus, with no manual seed.
- [ ] The directory exposes only display name, avatar and presence; no email,
      role or study data appears in the network payload.
- [ ] With both tabs visible, both users show **Online**.
- [ ] Hide B's tab for more than 2 minutes; A shows B as offline with a last
      seen time.
- [ ] Bring B back; A shows B online again on the next directory refresh.
- [ ] A conversation and unread badge update when a new real request arrives.

### 7.3 Messages, delivery and seen ticks

- [ ] A can open a direct chat with B without creating any fake participant.
- [ ] A sends a text; B receives it within 5 seconds, and Realtime delivers it
      immediately when enabled.
- [ ] The message survives refresh on both accounts.
- [ ] A's message shows one grey tick while B's app has not received it.
- [ ] When B's Friends tab is open, the message shows two grey ticks
      (delivered) without B opening that specific chat.
- [ ] When B opens the chat, the ticks turn blue (seen).
- [ ] B's `chat_participants.last_read_at` and the `message_status` row update.
- [ ] A cannot create a `message_status` row for their own sent message through
      the Supabase client (permission denied).
- [ ] A third student cannot read A–B messages, statuses or reactions.

### 7.4 Friends chat features

- [ ] Typing in A's chat box shows a live typing indicator on B's screen, and it
      disappears after B stops typing.
- [ ] Reply quotes show the original sender and preview; replies survive refresh.
- [ ] Copy puts the real text, location link or GIF URL on the clipboard.
- [ ] Forward opens the real user directory and sends the message to the chosen
      chat. Forwarded media is re-uploaded, not hot-linked from the old path.
- [ ] Quick emoji reactions save to `message_reactions`, survive refresh and can
      be removed.
- [ ] Editing an own text message saves new text and shows "edited".
- [ ] Delete for me hides the message only for that user; the other participant
      still sees it after refresh.
- [ ] In-chat search filters loaded messages and shows "no matches" honestly.
- [ ] Day separators appear between different dates.
- [ ] The emoji picker inserts emoji at the cursor.
- [ ] Both local sticker packs render real SVG files from `public/stickers/`;
      selecting one sends it to the other user.
- [ ] Photo, video, PDF/document uploads save to `chat-media` and render through
      signed URLs.
- [ ] Pasting a screenshot with Ctrl+V uploads it as a real image message.
- [ ] A voice note records with MediaRecorder, uploads, and plays on the other
      account.
- [ ] Sharing location asks for permission, stores coordinates, and opens the
      real Google Maps link.
- [ ] A file over 25 MB is rejected with a clear error and is not uploaded.
- [ ] Without `TENOR_API_KEY`, the GIF panel says exactly: "GIF search needs the
      free Tenor key — the owner will add it." and shows no results.
- [ ] With a Tenor key, searching returns real Tenor GIFs and selecting one
      sends the real GIF URL.

### 7.5 Chat RLS and Storage

Run these in the Supabase SQL editor as Student A unless stated otherwise:

```sql
select * from public.chats;                 -- only A's chats
select * from public.chat_participants;     -- only chats A belongs to
select * from public.friend_messages;       -- no A-C chat content
insert into public.message_status(message_id, user_id, status)
values ('<A_MESSAGE_ID>', '<A_UUID>', 'seen');   -- must fail
insert into public.chat_participants(chat_id, user_id)
values ('<CHAT_ID>', '<A_UUID>');                -- must fail
```

- [ ] `select` requires participation; A cannot read a chat between B and C.
- [ ] Direct `message_status` inserts fail, so ticks cannot be faked.
- [ ] Direct `chat_participants` inserts fail.
- [ ] A cannot upload to another chat's `chat-media` folder.
- [ ] A cannot create a signed URL for another chat's media.
- [ ] The admin (`ADMIN_EMAIL`) can read all chats, participants, messages,
      statuses, reactions and `chat-media` objects.
- [ ] Deleting a chat row removes its messages, statuses and reactions through
      cascade rules.

### 7.6 Study prompts

- [ ] `src/data/study-prompts.ts` contains the four prompts verbatim, with no
      shortened or reworded text.
- [ ] `/prompts` lists all four prompts with names, full text and copy buttons.
- [ ] The library shows the tips: Prompt 3 is best for new chapters, Prompt 2
      for the night before an exam, Prompt 4 for tired brains.
- [ ] Copying a prompt puts the complete text on the clipboard.
- [ ] Typing `/` at the start of a Friends message opens all four prompts with
      names and one-line tips.
- [ ] Typing `/` in the Gemini composer opens the same picker.
- [ ] Selecting a prompt replaces only the slash token and inserts the full
      prompt at the cursor.
- [ ] A slash inside a word (for example `and/or`) does not open the picker.
- [ ] Each inserted prompt fits the Friends 4000-character limit and the Gemini
      6000-character limit.
- [ ] The prompt picker and the library work in English, Urdu and Roman Urdu
      without raw translation keys.

### 7.7 Gemini tab

Without `GEMINI_API_KEY`:

- [ ] The Gemini tab shows exactly: "Gemini key not added yet — the owner will
      add the free key from Google AI Studio."
- [ ] The send button is disabled and sending does not create a network request
      to `/api/ai/ask`.
- [ ] No `gemini_chats` or `gemini_messages` row is created.
- [ ] A direct `POST /api/ai/ask` with `chat: true` returns `503
      gemini_not_configured` before saving anything.

With a valid key:

- [ ] Sending a question creates a saved `gemini_chats` row and user/assistant
      `gemini_messages`.
- [ ] Refreshing restores the conversation from the database.
- [ ] The answer follows the profile's A1–C2 English level; changing the level
      changes new answers.
- [ ] Choosing a loaded chapter grounds the answer in that chapter text.
- [ ] Choosing "No chapter" gives general study help without fake page numbers
      or textbook quotes.
- [ ] An empty or unloaded chapter never produces a fake grounded answer.
- [ ] Deleting a conversation removes its messages through cascade.
- [ ] "Generate a saved chapter test" creates a real test and opens it from
      Tests.
- [ ] Another student cannot read the conversation or its messages.
- [ ] The admin can read saved Gemini chats through RLS.

### 7.8 Tenor and no-fake checks

- [ ] No sticker, GIF, friend, message or Muse reply is seeded anywhere.
- [ ] A GIF search without a key never returns placeholder or sample GIFs.
- [ ] Tenor errors surface as an honest error message.
- [ ] The Tenor key is never present in the browser bundle or network payload.
- [ ] The Gemini key is never present in the browser bundle or network payload.

---

## 8. Typing practice

- [ ] 11 passages are available with real source metadata.
- [ ] The timer does not start until the first keystroke.
- [ ] Pasting is blocked with a visible message.
- [ ] WPM and accuracy update while typing.
- [ ] Finishing saves a `typing_results` row with correct user, passage, WPM,
      accuracy and duration.
- [ ] Refreshing shows the saved attempt in history.
- [ ] Best WPM and average accuracy are calculated correctly.
- [ ] If saving fails (e.g. RLS/network), the app says the practice is still
      valid and does not fake a saved row.
- [ ] Another user cannot see the attempt.

---

## 9. Quran

- [ ] The surah list loads from AlQuran Cloud with 114 surahs.
- [ ] Searching by name or number filters the list.
- [ ] Surah 1 shows 7 ayahs with Arabic, English, Urdu, transliteration and audio.
- [ ] Surah 2 shows 286 ayahs and scrolls without breaking.
- [ ] Audio plays and stops correctly.
- [ ] Switching translation visibility works.
- [ ] A bookmark saves to `quran_bookmarks` and appears in "Saved ayahs".
- [ ] Removing a bookmark deletes the row.
- [ ] Refreshing preserves bookmarks.
- [ ] Another user cannot see the bookmark.
- [ ] If AlQuran Cloud is unreachable, the reader shows an honest load error and
      retry button.
- [ ] The source attribution is visible.

---

## 10. Settings and profile

- [ ] Display name saves and appears in the sidebar.
- [ ] Language changes the whole app immediately and persists after refresh.
- [ ] Theme changes immediately and persists after refresh.
- [ ] System theme follows the OS setting.
- [ ] English level saves and is used by new AI requests.
- [ ] Avatar upload accepts PNG/JPEG/WebP under 2 MB.
- [ ] Oversized or unsupported files show a clear error and save nothing.
- [ ] The uploaded avatar appears in the sidebar and survives refresh.
- [ ] Password reset email can be requested from Settings.
- [ ] Logout clears the session.
- [ ] The email field is visibly locked / not editable.
- [ ] The admin link appears only for the admin account.

---

## 11. Admin

- [ ] Non-admin sees "only available to the admin account".
- [ ] Admin sees real user/chapter/test/Muse counts.
- [ ] Config badges correctly show Gemini and service-role status.
- [ ] Import loads 46 chapters and 4 subjects.
- [ ] Import is idempotent: running it twice does not duplicate chapters.
- [ ] "Clear cached AI summaries" resets summary/questions only when checked.
- [ ] The chapter table shows loaded/not loaded and content lengths.
- [ ] The Muse queue shows real requests and real replies, no invented rows.
- [ ] Without the service role, the page explains that import/admin writes will
      not work instead of silently failing.

---

## 12. Localization and accessibility

### 12.1 Languages

- [ ] English, Urdu and Roman Urdu are selectable from the landing page, auth
      pages, app header and Settings.
- [ ] Every app page has translations in all three languages.
- [ ] No raw translation key (e.g. `dash.title`) appears in the UI.
- [ ] Urdu switches the document to `dir="rtl"` and aligns text correctly.
- [ ] Roman Urdu remains LTR but uses Roman Urdu copy.
- [ ] Sidebar, buttons, icons and cards mirror correctly in RTL.
- [ ] Dates and times use the selected locale.
- [ ] Canonical subject/chapter titles may remain English; they must still render
      cleanly in RTL.
- [ ] The language choice survives refresh through the locale cookie. Choices
      saved from Settings or Onboarding also apply on a new device through
      profile sync; a header-only switch updates the cookie for that browser.

### 12.2 Accessibility

- [ ] Every form control has a label.
- [ ] Keyboard navigation reaches all interactive controls.
- [ ] Focus is visible.
- [ ] Color contrast is acceptable in light and dark modes.
- [ ] Images have alt text or are marked decorative.
- [ ] Error messages are announced or visible near the action.
- [ ] The app works at 200% zoom.

---

## 13. Responsive and theme checks

At widths 360 px, 768 px and 1280 px:

- [ ] No horizontal scrolling on landing, auth, dashboard, chapter, test, chat,
      prompts, typing, Quran, settings and admin pages.
- [ ] The mobile menu opens, closes and navigates.
- [ ] The chat composer and test written answers remain usable.
- [ ] Long chapter text and long Muse replies wrap.
- [ ] Tables in admin scroll rather than overflow the page.
- [ ] Light, dark and system themes render every page correctly.
- [ ] The theme has no flash of the wrong mode on reload.

---

## 14. PWA and offline

Run against a production build (`npm run build && npm start`) on localhost or
HTTPS. Service workers do not register in development.

- [ ] DevTools → Application → Manifest shows the name, icons and start URL.
- [ ] Both 192 and 512 icons load.
- [ ] The install prompt / "Add to Home Screen" works on a supported browser.
- [ ] The installed app opens `/dashboard` and redirects to login when signed out.
- [ ] Go offline, then open an uncached page: `/offline` is shown.
- [ ] Reload `/offline` while offline: it still renders.
- [ ] A failed `/api/*` request surfaces a real JSON/network error, not the
      offline HTML page.
- [ ] Authenticated dashboard HTML is not present in Cache Storage.
- [ ] API responses are not present in Cache Storage.
- [ ] Signing in again while online works normally.
- [ ] Updating `CACHE` in `public/sw.js` replaces old caches on activation.

---

## 15. Security spot checks

- [ ] `.env.local` is ignored by Git.
- [ ] `NEXT_PUBLIC_*` variables contain only the URL and anon key.
- [ ] Searching the production client bundles for the service role key,
      Gemini key or Tenor key returns nothing.
- [ ] A signed-in student cannot read another student's rows through the
      Supabase client.
- [ ] A student cannot insert/update test questions, answers, scores or results.
- [ ] A student cannot insert `muse_replies`.
- [ ] A student cannot insert `message_status` or `chat_participants` directly.
- [ ] A third student cannot read another pair's chat, statuses, reactions or
      `chat-media` objects.
- [ ] The `chat-media` bucket is private and returns signed URLs only.
- [ ] The admin can read chats through RLS, but no client can forge the admin
      role.
- [ ] `ADMIN_EMAIL` is enforced server-side; changing local storage or profile
      data does not grant admin.
- [ ] Test HTML/network payloads contain no answer key or marking guide before
      submission.
- [ ] Error responses do not leak SQL, stack traces or secrets.
- [ ] Markdown content escapes raw HTML; a `<script>` message is displayed as
      text and not executed.
- [ ] Uploaded files are restricted by MIME type and 2 MB size.
- [ ] Chat media is restricted to the private `chat-media` bucket and 25 MB.
- [ ] Rate limits return 429 rather than silently spending quota.

---

## 16. Data integrity

- [ ] `select count(*) from chapters` returns 46 after import.
- [ ] Chapter IDs are stable: `<subject>-<chapter_no>`.
- [ ] `unique (subject_slug, chapter_no)` prevents duplicates.
- [ ] All four subject chapter counts match the chapter rows.
- [ ] Chapter `source_pages` are non-empty and match the bundled JSON.
- [ ] No chapter has invented filler text; spot-check Physics 1, Chemistry 1,
      Biology 1 and Mathematics 1 against the PDFs.
- [ ] `src/data/typing-passages.json` has 11 entries and each excerpt is drawn
      from the corresponding chapter text. (Minor layout cleanup may remove
      headings or PDF spacing, so use a word-overlap check for long passages
      rather than requiring a single exact substring.)
- [ ] The seed creates no `auth.users` rows and no profiles.
- [ ] The migration seeds no chats, friends, messages, stickers, GIFs, Gemini
      conversations or reactions.
- [ ] The four study prompts match the required verbatim text.
- [ ] AI summaries/questions are labeled and only exist when generated.

---

## 17. Deployment checks (Vercel)

- [ ] Production build succeeds on Vercel.
- [ ] All environment variables are set for the Production environment.
- [ ] `NEXT_PUBLIC_SITE_URL` matches the deployed domain.
- [ ] `supabase-migration-chat.sql` has been run on the production project.
- [ ] `TENOR_API_KEY` is set if GIF search should be live.
- [ ] The `chat-media` bucket exists and is private.
- [ ] Supabase **Site URL** and **Redirect URLs** include the deployed
      `/auth/callback`.
- [ ] Sign-up, confirmation, login and password reset work on the deployed URL.
- [ ] Avatars upload and render on the deployed URL.
- [ ] The PWA installs over HTTPS.
- [ ] Server logs show no unhandled errors on the main flows.
- [ ] Free-tier quotas are understood; 429/503 responses are honest.

---

## 18. Sign-off

Record what was actually executed. Do not mark a section passed based only on
reading the code.

| Section | Environment | Result | Notes |
| --- | --- | --- | --- |
| Build | Local |  |  |
| Schema / RLS | Supabase project |  |  |
| Auth | Local + Supabase |  |  |
| Onboarding | Local + Supabase |  |  |
| Study pages | Local + Supabase |  |  |
| AI | Local + Gemini |  |  |
| Tests | Local + Supabase + Gemini |  |  |
| Muse worker | Local + external worker |  |  |
| Friends chat | Local + two Supabase accounts |  |  |
| Gemini chat | Local + Gemini |  |  |
| Study prompts | Local + browser |  |  |
| Typing | Local + Supabase |  |  |
| Quran | Local + network |  |  |
| Settings | Local + Supabase |  |  |
| Admin | Local + Supabase |  |  |
| i18n / RTL | Browser |  |  |
| Responsive | Browser |  |  |
| PWA / offline | Production build |  |  |
| Security | Local + Supabase |  |  |
| Deployment | Vercel |  |  |

### Current local result

- Build: **passed** (`next build`, 2026-12-10). The build includes `/chat`
  (Friends | Gemini | Muse), `/prompts` and `/api/tenor/search`.
- No-config smoke test: **passed** for `/`, `/setup`, `/offline`, `/login`,
  `/signup`, manifest and icons; `/dashboard` redirected to login as expected.
- Unauthenticated API smoke test: **passed** — `/api/muse/send`,
  `/api/ai/summary`, `/api/ai/ask`, `/api/tenor/search`, `/api/tests/generate`
  and `/api/admin/import` returned JSON `401` without a session.
- Client-bundle audit: **passed** — no `answer_index` or `marking_guide` field
  names, and no secret environment values, in the browser bundles.
- Live Supabase, Realtime, Storage chat, Gemini, Tenor, Muse, email and Vercel
  checks: **not run** — no credentials or external worker were available in the
  build environment.
