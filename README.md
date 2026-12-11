# 9class

A complete study PWA for a Lahore Board Class 9 student. It combines the real
PCTB Physics, Chemistry, Biology and Mathematics chapter text with Supabase Auth
and Postgres, Gemini-powered study tools, a real Muse request queue, private
Friends chat, saved Gemini study chat, four copy-ready study prompts,
AlQuran Cloud, typing practice, and a fully localized English / Urdu / Roman
Urdu interface.

The project is deliberately honest about missing services. There are no demo
accounts, no seeded fake users, no invented textbook chapters, and no
auto-generated "Muse" replies. If a service is not configured, the app says so
instead of pretending.

---

## Status

### Verified locally

- `npm run build` passes on Next.js 15.5.29 with TypeScript checks enabled.
- The `/chat` page builds with three tabs: Friends, Gemini and Muse. The Muse
  component and its 15-second polling contract are unchanged.
- Without Supabase credentials, `/`, `/setup`, `/offline`, `/login`, `/signup`,
  `/manifest.webmanifest`, `/icon-192.png` and `/icon-512.png` return `200`.
- `/dashboard` correctly returns `307` to `/login?next=%2Fdashboard` when there
  is no session.
- Unauthenticated `POST` requests to `/api/muse/send`, `/api/ai/summary`,
  `/api/ai/ask`, `/api/tests/generate` and `/api/admin/import`, and
  `GET /api/tenor/search`, return JSON `401`, not an HTML login redirect.
- Client bundles contain no `answer_index` / `marking_guide` field names and no
  service-role or Gemini secret values.
- The bundled chapter file contains 46 chapters across four subjects (2025-26 edition), all with
  real extracted text and `status: "loaded"`.

### Not verified locally (no credentials or external worker available)

- Live Supabase sign-up, email confirmation, password reset, RLS, Realtime and
  Storage upload.
- Live Friends Realtime, typing broadcasts, delivery/seen ticks, media signed
  URLs and the `chat-media` bucket policies.
- Live Gemini chat, summaries, important questions, test generation and AI
  marking.
- Live Tenor GIF search and the four-prompt picker against a real project.
- End-to-end Muse replies from an external worker.
- Installed-PWA behavior on a physical phone.
- Vercel production deployment and custom domain.

Use [TESTING.md](./TESTING.md) to run those checks against your own project.

---

## Features

### Study

- Real PCTB chapter reader for Physics 9, Chemistry 9, Biology 9 and
  Mathematics 9.
- Read, summary, important-questions and chapter-grounded Ask AI tabs.
- Per-chapter progress: in progress / completed, last read time.
- Dashboard with real progress, recent tests, average score and pending Muse
  requests.
- Subject pages with real chapter counts and status.

### Tests

- Generates 10 conceptual MCQs and 3 written questions from the selected
  chapter using Gemini.
- Server-side answer-key handling: the browser never receives MCQ answer
  indexes or written marking guides before submission.
- Deterministic MCQ scoring plus Gemini written-answer marking.
- Percentage score, correct/incorrect review, explanations, mistakes, strong
  areas and weak areas are stored in Postgres.
- Status flow: `ready → submitted → marked`, with explicit failure handling if
  AI is unavailable.
- Retry marking without losing saved answers.

### Muse chat

- The app writes only real user messages to `chat_messages` and real requests
  to `muse_requests`.
- An external Muse worker polls the queue and inserts its real answer into
  `muse_replies`.
- The app polls every 15 seconds and reads replies through RLS. It never
  inserts a Muse reply or simulates typing.
- When no reply exists, the UI says so plainly.
- See [docs/MUSE_CONTRACT.md](./docs/MUSE_CONTRACT.md).

### Friends chat

- The `/chat` page has three tabs: **Friends**, **Gemini** and **Muse**.
- The Friends directory comes from the real `profiles` table through the
  `list_chat_profiles()` RPC. It excludes the signed-in student and exposes only
  `id`, `display_name`, `avatar_url` and `last_seen_at`. New students appear
  automatically after they sign up.
- One-to-one text chat with Supabase Realtime plus a 5-second polling fallback.
- Online means `last_seen_at` is less than 2 minutes old. The app updates it
  while a signed-in page is visible.
- One grey tick = sent, two grey = delivered, two blue = seen. Delivery and
  seen writes go through `mark_chat_delivered()` / `mark_chat_seen()` and are
  stored in `message_status`.
- Live typing indicator (ephemeral broadcast), reply quotes, copy, forward,
  emoji reactions, edit with an "edited" label, delete-for-me only, in-chat
  search and date separators.
- Photos, videos, documents, Ctrl+V screenshot paste, MediaRecorder voice notes
  and current-location sharing with a Google Maps link.
- Two real local sticker packs in `public/stickers/` and optional Tenor GIF
  search. No GIF results are generated without `TENOR_API_KEY`; the panel shows
  the required owner-will-add-the-key notice.
- Private `chat-media` Storage bucket with signed URLs. Paths use
  `<chat_id>/<uploader_id>/<unique-file>` and are checked by Storage policies.

### Gemini chat and study prompts

- The Gemini tab is a saved, full study chat. It reuses `src/lib/gemini.ts` and
  the existing `/api/ai/ask` route, with optional chapter grounding.
- Conversations and messages are stored in `gemini_chats` / `gemini_messages`.
- Answers follow the profile's A1–C2 English level. Chapter-grounded answers stay
  inside the real chapter text.
- The Gemini key is read only from `GEMINI_API_KEY` on the server. Without it the
  tab shows the exact "Gemini key not added yet — the owner will add the free key
  from Google AI Studio." notice and sends nothing.
- Generated chapter tests use the existing `/api/tests/generate` flow and are
  saved under Tests.
- Four verbatim study prompts live in `src/data/study-prompts.ts`. Typing `/` in
  any Friends or Gemini chat box opens the picker with all four names and tips.
  `/prompts` is a copy-ready library, including the tips that Prompt 3 is best
  for new chapters, Prompt 2 for exam eve and Prompt 4 for tired brains.

### Typing

- 11 passages taken from the real PCTB chapter text.
- Timer starts on the first keystroke, paste is blocked.
- WPM and accuracy calculation, saved attempt history, best WPM.

### Quran

- Full surah reader backed by AlQuran Cloud.
- Arabic (`quran-uthmani`), English (`en.sahih`), Urdu (`ur.jalandhry`),
  transliteration (`en.transliteration`) and Mishary Alafasy audio.
- Per-ayah bookmarks saved in Supabase.

### Account and app

- Supabase email/password auth, email callback, forgot/reset password.
- Real logout, guided onboarding, avatar upload to Supabase Storage.
- Settings for display name, language, theme and English level.
- English (A1–C2), Urdu and Roman Urdu localization across the app.
- Light / dark / system theme with cookie persistence.
- Admin area restricted to the exact `ADMIN_EMAIL` account.
- PWA manifest and offline shell; authenticated HTML and API responses are not
  cached.
- Responsive layout and RTL support.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 App Router |
| UI | React 19, TypeScript, Tailwind CSS |
| Auth / data / storage / realtime | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) |
| AI | Google Gemini API free tier |
| Quran | AlQuran Cloud |
| Hosting | Vercel free tier |
| PWA | Web App Manifest + custom service worker |

No component library, no state library and no demo backend are used.

---

## Real-data policy

This is the most important part of the project.

- Chapter text comes from real PCTB Class 9 textbook PDFs. The extracted text
  is bundled in `src/data/pctb-chapters.json` and imported into Supabase by
  `npm run seed` or **Admin → Import / update chapters**.
- Each chapter stores `source` and `source_pages` metadata. The current bundle
  has 46 chapters: Physics 9, Chemistry 13, Biology 11, Mathematics 13 (2025-26 edition, National Curriculum 2023).
- If a PDF cannot be loaded, a chapter must remain `status: "not_loaded"` and
  the UI shows "book not loaded yet". It must never be replaced with invented
  prose.
- Typing passages are excerpts from those same real chapters. Their source
  metadata is in `src/data/typing-passages.json`.
- AI summaries, important questions and tests are generated from the real
  chapter text only. They are cached in Supabase and are clearly AI-generated.
- Without `GEMINI_API_KEY`, AI routes return `503 ai_not_configured`. Ask AI may
  return an exact excerpt of the real chapter text, with a notice, but it never
  fabricates an answer.
- Muse replies can only be written by the external worker through the documented
  polling contract. The app has no fallback reply text.
- The Quran is fetched live from AlQuran Cloud; translations and audio are
  attributed in the reader.
- No demo users, demo classes, fake scores or fake Muse messages exist in the
  repository or seed scripts.

Known extraction artifacts (spaced-out letters, broken equations, running
headers) are preserved rather than rewritten. Correcting them by hand would
turn real source text into authored content, which this project avoids.

---

## Quick start

### 1. Prerequisites

- Node.js 20 or newer (Node 22 LTS recommended)
- npm 10 or newer
- A free Supabase project
- Optional: a Gemini API key from Google AI Studio
- Optional: a free Tenor API key from Google Cloud Console for GIF search

### 2. Install

```bash
npm install
```

### 3. Create the database

1. Open your Supabase project.
2. Go to **SQL Editor**.
3. Paste the complete contents of [`supabase.sql`](./supabase.sql) and run it.
   The file is idempotent and can be re-run.
4. Paste the complete contents of
   [`supabase-migration-chat.sql`](./supabase-migration-chat.sql) and run it.
   This additive migration is also idempotent. It never rewrites the study
   tables.

This creates:

- `profiles`, `subjects`, `chapters`, `chapter_progress`, `tests`
- `chat_messages`, `muse_requests`, `muse_replies`
- `typing_results`, `quran_bookmarks`
- `chats`, `chat_participants`, `friend_messages`, `message_hidden`,
  `message_status`, `message_reactions`
- `gemini_chats`, `gemini_messages`
- RLS policies and column-level grants
- the `is_admin()` helper and new-user profile trigger
- the `muse_replies` realtime publication, plus `friend_messages`,
  `message_status` and `message_reactions` for live chat
- the public `avatars` bucket and the private `chat-media` bucket
- four real subject rows

### 4. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your own values:

```bash
cp .env.example .env.local
```

On PowerShell:

```powershell
Copy-Item .env.example .env.local
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Strongly recommended | Admin bootstrap, chapter import, test persistence/marking, cleanup. Server only. |
| `GEMINI_API_KEY` | For AI features | Real summaries, questions, tests, marking and the Gemini chat tab. Server only. |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |
| `TENOR_API_KEY` | Optional | Real Tenor GIF search in Friends chat. Server only. |
| `ADMIN_EMAIL` | For admin | The only email allowed to become admin, checked server-side |
| `NEXT_PUBLIC_SITE_URL` | Production | Canonical site URL for metadata and links |

Never put the service role key or Gemini key in a `NEXT_PUBLIC_*` variable.
Never commit `.env.local`.

Without the service role key, the app still runs, but admin promotion, chapter
import, test generation persistence, test submission and marking cannot work.
The UI returns honest `service_role_missing` errors.

### 5. Configure Supabase Auth

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:3000` for local development, or your deployed
  URL in production.
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `https://YOUR_DOMAIN/auth/callback`
  - optionally preview URLs such as `https://*-YOUR_PROJECT.vercel.app/auth/callback`

Email/password auth must be enabled. If email confirmation is enabled, sign-up
will not create a session until the user confirms the email. Password reset
uses the same `/auth/callback` route with `?next=/reset-password`.

### 6. Import the real chapters

```bash
npm run seed
```

This uses `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from
`.env.local`, upserts the four subjects and imports all 46 real chapters. It
never creates users or demo data.

To also clear cached AI summaries and important questions:

```bash
npm run seed:force
```

The same import is available after deployment at **Admin → Import / update
chapters**, as long as the service role key is configured on the server.

### 7. Run

```bash
npm run dev
```

Open `http://localhost:3000`. If Supabase is still unconfigured, the app shows
the `/setup` instructions instead of failing silently.

If PowerShell blocks the `npm.ps1` shim on Windows, use:

```powershell
& "C:\Program Files\nodejs\npm.cmd" run dev
```

### 8. Create the admin account

1. Set `ADMIN_EMAIL` to the exact email you will use.
2. Sign up normally with that email.
3. Sign in. `getSessionContext()` compares the authenticated email with
   `ADMIN_EMAIL` on the server and promotes that profile to `admin` using the
   service role.
4. Any other account is kept as `student`, even if it tries to update the
   `role` column directly. The column is not granted to clients.
5. If `ADMIN_EMAIL` changes or no longer matches, the old account is demoted on
   its next session load.

---

## Environment details

### Public vs server-only

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are safe to
  expose; RLS protects the data.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS. It is imported only by server-side
  modules and scripts. It must never be sent to the browser.
- `GEMINI_API_KEY` is used only in server API routes.
- `TENOR_API_KEY` is used only in `/api/tenor/search`.
- `ADMIN_EMAIL` is compared only on the server.

### Supabase Storage avatars

The `avatars` bucket is public-read so avatar URLs work in `<img>` tags. Uploads,
updates and deletes are restricted to the signed-in user's folder:

```text
avatars/{user_id}/avatar-{timestamp}.{ext}
```

The client validates PNG / JPEG / WebP and a 2 MB limit; the bucket enforces the
same limit and MIME types.

### Realtime

`supabase.sql` adds `public.muse_replies` to the `supabase_realtime` publication.
The migration also adds `friend_messages`, `message_status` and
`message_reactions`. Friends chat subscribes to those tables for live messages,
ticks and reactions, and still polls every 5 seconds as a fallback. Muse keeps
its own independent 15-second polling contract.

---

## Muse contract (summary)

The complete contract is in [docs/MUSE_CONTRACT.md](./docs/MUSE_CONTRACT.md).

1. Student sends a message.
2. `/api/muse/send` inserts:
   - one `chat_messages` row with `role = 'user'`
   - one `muse_requests` row with `status = 'pending'`
3. The external worker uses the service role to claim pending requests.
4. The worker inserts its real answer into `muse_replies`.
5. A database trigger sets `muse_requests.status = 'replied'`.
6. The app polls every 15 seconds and renders the reply.

Invariants:

- The app never inserts a `muse_replies` row.
- The app never generates fallback Muse text.
- A pending request stays visibly pending until a real reply exists.
- Duplicate replies for one request are prevented by
  `muse_replies.request_id UNIQUE`.

---

## AI behavior

| Route | Needs Gemini | Needs service role | Behavior without configuration |
| --- | --- | --- | --- |
| `POST /api/ai/summary` | Yes | For caching only | `503 ai_not_configured` |
| `POST /api/ai/questions` | Yes | For caching only | `503 ai_not_configured` |
| `POST /api/ai/ask` | No | No | Chapter mode returns an exact real-chapter excerpt when possible, otherwise `422 no_excerpt` |
| `POST /api/ai/ask` (`chat: true`) | Yes | No | `503 gemini_not_configured`; saves the chat and user message only after the key check |
| `GET /api/tenor/search` | No | No | `503 tenor_not_configured` without `TENOR_API_KEY`; never returns invented GIFs |
| `POST /api/tests/generate` | Yes | Yes | `503 ai_not_configured` or `503 service_role_missing` |
| `POST /api/tests/[id]/submit` | No | Yes | Saves answers only with the service role |
| `POST /api/tests/[id]/mark` | Yes | Yes | `503 ai_not_configured`; saved answers remain |

AI prompts include the selected CEFR English level (A1–C2) from the profile.
Responses are validated before use: 10 MCQs, 4 options each, exactly one valid
answer index, 3 written questions with marking guides.

All AI endpoints require a signed-in session and apply a best-effort in-memory
rate limit. That limit is per server instance, not a distributed quota system.

---

## PWA and offline behavior

- `src/app/manifest.ts` provides the manifest at `/manifest.webmanifest`.
- Real PNG icons are in `public/`: `icon-192.png`, `icon-512.png` and
  `icon-180.png`. The root metadata and manifest reference them directly.
- Service workers register only in production. Development unregisters old
  workers to avoid stale caches.
- `public/sw.js` caches only the offline shell, the manifest and the app icons.
- Navigations are network-first and fall back to `/offline` only when the
  network fails.
- `/api/*` requests are network-only. A failed API call reaches the app as a
  real failure; the service worker never returns HTML for JSON.
- Authenticated HTML is never cached.

After changing `sw.js`, bump `CACHE` in that file so old caches are replaced.

---

## Project structure

```text
.
├─ public/
│  ├─ stickers/                  # two real local sticker packs (SVG)
│  ├─ icon-180.png
│  ├─ icon-192.png
│  ├─ icon-512.png
│  └─ sw.js                     # offline shell + static asset cache
├─ scripts/
│  └─ seed.mjs                  # imports the real PCTB chapters
├─ src/
│  ├─ app/
│  │  ├─ (app)/                 # authenticated shell
│  │  │  ├─ admin/
│  │  │  ├─ chat/               # Friends | Gemini | Muse tabs
│  │  │  ├─ dashboard/
│  │  │  ├─ prompts/            # copy-ready study prompt library
│  │  │  ├─ quran/
│  │  │  ├─ settings/
│  │  │  ├─ subjects/[subject]/[chapter]/
│  │  │  ├─ tests/[id]/
│  │  │  └─ typing/
│  │  ├─ (auth)/                # login, signup, reset
│  │  ├─ api/
│  │  │  ├─ admin/import/
│  │  │  ├─ ai/{ask,questions,summary}/
│  │  │  ├─ muse/send/
│  │  │  ├─ quran/{surah,surahs}/
│  │  │  ├─ tenor/search/
│  │  │  └─ tests/{generate,[id]/submit,[id]/mark}/
│  │  ├─ auth/callback/
│  │  ├─ offline/
│  │  ├─ onboarding/
│  │  ├─ setup/
│  │  ├─ globals.css
│  │  ├─ layout.tsx
│  │  ├─ manifest.ts
│  │  └─ page.tsx               # public landing
│  ├─ components/               # shell, readers, chat, test runner, forms
│  ├─ data/
│  │  ├─ pctb-chapters.json     # 46 real chapters (2025-26)
│  │  ├─ study-prompts.ts       # four verbatim prompts
│  │  ├─ stickers.ts            # local sticker pack metadata
│  │  └─ typing-passages.json   # 11 real excerpts
│  ├─ lib/
│  │  ├─ dictionaries/{en,ur,roman}.ts
│  │  ├─ gemini.ts
│  │  ├─ i18n.ts
│  │  ├─ quran.ts
│  │  ├─ types.ts
│  │  └─ supabase/{client,server,admin,middleware,env}.ts
│  └─ middleware.ts
├─ docs/MUSE_CONTRACT.md
├─ .env.example
├─ next.config.mjs
├─ package.json
├─ supabase.sql
├─ supabase-migration-chat.sql
├─ tailwind.config.ts
├─ tsconfig.json
├─ README.md
└─ TESTING.md
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build with type checking |
| `npm start` | Serve the production build |
| `npm run seed` | Import all 46 real chapters |
| `npm run seed:force` | Import chapters and clear cached AI content |

There is no test runner package in this project. [TESTING.md](./TESTING.md) is a
manual end-to-end checklist, including SQL/RLS checks and expected error cases.

---

## Deploy to Vercel (free tier)

1. Push the project to a Git repository.
2. Import it in Vercel. The default Next.js settings work.
3. Add the environment variables from `.env.example` in **Project → Settings →
   Environment Variables** for Production (and Preview if needed).
4. Set `NEXT_PUBLIC_SITE_URL` to the production URL.
5. In Supabase, set **Site URL** to the same URL and add
   `https://YOUR_DOMAIN/auth/callback` to **Redirect URLs**.
6. Deploy.
7. Run `supabase.sql` against the production Supabase project if you have not
   already, then run `supabase-migration-chat.sql` for Friends/Gemini chat.
8. Import chapters. Either:
   - run `npm run seed` locally with the production URL and service key, or
   - sign in as the admin and use **Admin → Import / update chapters**.
9. Create the admin account with the exact `ADMIN_EMAIL`, confirm the email, and
   sign in.
10. Open the site over HTTPS to install the PWA.

The free tiers are enough for a single student, but Gemini and Supabase free
tiers have quotas. The app surfaces upstream failures rather than faking
results.

---

## Security model

- Every table has RLS enabled. Users can read and write only their own progress,
  tests, messages, requests, typing results and bookmarks.
- `profiles.role`, `profiles.email` and `profiles.created_at` are not writable by
  clients. Admin status is derived from `ADMIN_EMAIL` on the server using the
  service role.
- The student client is granted only safe `tests` columns. `questions`,
  `answers` and `result` are not readable through the Supabase client. The test
  page and marking routes load them with the service role, verify ownership,
  and strip answer keys and marking guides before sending anything to the
  browser.
- Students cannot insert or update tests directly; test rows are created and
  updated by server routes.
- `muse_replies` has no client insert grant. Only the service role can write
  replies.
- Friends chat RLS is anchored on `chat_participants`: only the two participants
  and the `ADMIN_EMAIL` admin can read a direct chat. `chats`,
  `chat_participants`, `message_status` and the private `chat-media` bucket use
  the same check.
- `message_status` has no client insert/update grant. Ticks can only be created
  by `mark_chat_delivered()` / `mark_chat_seen()`, so a sender cannot fake a
  delivered or seen tick.
- Delete is delete-for-me only, stored in `message_hidden`. The other
  participant keeps the original message.
- Chat media paths are `<chat_id>/<uploader_id>/<unique-file>` in the private
  `chat-media` bucket. The UI uses time-limited signed URLs, not public links.
- AI and test routes require an authenticated session, validate all input and
  apply rate limits.
- Secrets are server-only. The service worker never caches authenticated HTML or
  API responses.
- Avatar uploads are restricted to `avatars/{user_id}/...`; the bucket is
  public-read by design so avatars render without signed URLs.

### Known security limitations

- Rate limiting is in-memory per server instance. It is a quota guard, not a
  distributed abuse-prevention system.
- There is no email change flow, no MFA and no admin audit log.
- The app does not include moderation for user-typed messages beyond length
  limits.
- The avatar bucket is public-read; do not upload sensitive images.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `/setup` keeps appearing | Supabase env vars missing or still contain `YOUR_` | Fill `.env.local` and restart |
| Sign-up succeeds but no session | Email confirmation is enabled | Confirm the email, then sign in |
| Admin area says not authorized | Signed-in email does not exactly match `ADMIN_EMAIL`, or service role is missing | Fix env vars; the server promotes the matching email on next load |
| `service_role_missing` | `SUPABASE_SERVICE_ROLE_KEY` is absent on the server | Add it to `.env.local` / Vercel and redeploy |
| AI buttons return 503 | `GEMINI_API_KEY` is absent or invalid | Add a real key, restart/redeploy |
| 429 from AI routes | Free-tier quota or the in-memory rate limit | Wait, or check the Gemini quota |
| Test page 404s | Service role is missing, so private questions cannot be loaded | Configure the service role key |
| Muse messages stay pending | No external worker is connected | Run a worker that follows docs/MUSE_CONTRACT.md |
| Chat says it is not set up | `supabase-migration-chat.sql` has not been run | Run the migration in the Supabase SQL editor, then reload |
| GIF panel says the Tenor key is missing | `TENOR_API_KEY` is absent or still a placeholder | Add a real free Tenor key and restart/redeploy |
| Friend chat files fail to upload | `chat-media` bucket or its policies are missing, or the file is over 25 MB | Re-run the migration and check the bucket |
| Chapters list is empty | Schema applied but seed not run | `npm run seed` or Admin → Import |
| Password reset link goes to login | Redirect URL not allow-listed in Supabase | Add `/auth/callback` to Redirect URLs |
| PWA does not install | Not HTTPS, or manifest/icon missing | Deploy over HTTPS and reload once |
| Old service worker serves stale assets | Cache name not bumped | Increment `CACHE` in `public/sw.js` |

---

## Documentation

- [TESTING.md](./TESTING.md) — full manual test checklist.
- [docs/MUSE_CONTRACT.md](./docs/MUSE_CONTRACT.md) — queue tables, worker flow,
  RLS and the no-fake-reply invariant.
- [supabase.sql](./supabase.sql) — complete schema, policies and seed metadata.
- [supabase-migration-chat.sql](./supabase-migration-chat.sql) — additive
  Friends/Gemini chat tables, RLS, RPCs and private chat media bucket.
- [.env.example](./.env.example) — environment contract.

---

## License and content notice

The application code is provided for this project. PCTB textbook content remains
the property of the Punjab Curriculum and Textbook Board and is included for the
student's personal study. AlQuran Cloud translations and audio retain their
respective attribution. Verify the textbook edition against the current PCTB
prescribed books before relying on it for an examination.
