# Muse polling contract

Muse is deliberately external to this app. The Next.js application acts as a
real request queue and reply reader, never as Muse. This document is the
contract an external worker must follow.

**The invariant: the app only creates requests and reads replies. It never
creates a Muse reply and never invents fallback text.**

---

## 1. Tables

### `chat_messages`

Visible conversation messages.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | References `profiles.id` |
| `role` | `text` | `user`, `muse` or `system` |
| `content` | `text` | 1–4000 characters |
| `created_at` | `timestamptz` | Defaults to `now()` |

The app inserts only `role = 'user'` rows. The worker must not insert
`chat_messages` rows; its answer belongs in `muse_replies`.

### `muse_requests`

One row per question waiting for Muse.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | References `profiles.id` |
| `message_id` | `uuid` | Unique; references `chat_messages.id` |
| `prompt` | `text` | 1–4000 characters, copied from the user message |
| `status` | `text` | `pending` or `replied` |
| `created_at` | `timestamptz` | Defaults to `now()` |

The app inserts `status = 'pending'`. Only the reply trigger changes it to
`replied`.

### `muse_replies`

Real answers written by the external worker.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `request_id` | `uuid` | **Unique**; references `muse_requests.id` |
| `content` | `text` | 1–20000 characters |
| `created_at` | `timestamptz` | Defaults to `now()` |

`request_id UNIQUE` is the idempotency key. A request can have at most one
reply, no matter how many times the worker retries.

### Trigger

After a reply is inserted:

```sql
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

create trigger muse_reply_marks_request
  after insert on public.muse_replies
  for each row execute function public.mark_muse_request_replied();
```

The worker must **not** update `muse_requests.status` manually. The trigger owns
that transition.

---

## 2. End-to-end flow

```text
Student
  │  writes a message
  ▼
POST /api/muse/send
  │  session required, rate limited
  ├─ insert chat_messages (role = 'user')
  └─ insert muse_requests (status = 'pending', prompt = message)
        │
        │  app polls every 15 seconds
        ▼
External Muse worker
  │  service role, server-side only
  ├─ select pending muse_requests
  ├─ produce a real answer
  └─ insert muse_replies (request_id, content)
        │
        │  trigger
        ▼
muse_requests.status = 'replied'
        │
        ▼
App polls muse_replies and renders the real answer
```

The app never calls a Muse API directly. It has no secret Muse token and no
fallback answer. If no worker is running, requests remain pending indefinitely,
and the UI says so.

---

## 3. Client flow

### Send

`POST /api/muse/send` with:

```json
{ "message": "Explain Newton's second law with an example." }
```

The route:

1. Requires a signed-in user (`401` otherwise).
2. Applies a 40-per-hour per-instance rate limit (`429`).
3. Trims the message to 4000 characters and rejects empty input (`400`).
4. Inserts `chat_messages` with the user's ID and `role = 'user'`.
5. Inserts `muse_requests` pointing to that message.
6. If the request insert fails, deletes the orphan message with the service role
   (cleanup only) and returns `503 queue_failed`.

It returns the real message row and request row. It does **not** create a reply.

### Read

The chat page loads:

- the user's `chat_messages`
- the user's `muse_requests`
- `muse_replies` whose `request_id` is in those requests

RLS limits all three queries to the signed-in user. The browser also filters by
`user_id` explicitly as defense in depth.

### Poll

- Initial data is rendered on the server.
- The client reloads every `MUSE_POLL_INTERVAL = 15000` ms.
- It pauses while `document.visibilityState !== "visible"`.
- It reloads immediately when the tab becomes visible again.
- Manual **Refresh** triggers the same reload.
- Merging is by `id`; replies are stored by `request_id`.

There is a realtime publication for `muse_replies`, but the current UI does not
subscribe to it. Polling is the contract guarantee. Realtime is available for a
future enhancement and does not change the no-fake-reply rule.

---

## 4. External worker requirements

The worker is a separate trusted service. It must run with a Supabase **service
role** key, never in a browser, mobile app or public bundle.

### 4.1 Environment

```bash
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

Use a secret manager. Do not reuse `NEXT_PUBLIC_*` variables for this key.

### 4.2 Claim pending requests

A simple single-worker query:

```sql
select id, user_id, prompt, created_at
from public.muse_requests
where status = 'pending'
order by created_at asc
limit 10;
```

With several workers, claim rows in a transaction so two workers do not both
process the same request. One safe pattern is:

```sql
begin;

select id, prompt
from public.muse_requests
where status = 'pending'
order by created_at asc
for update skip locked
limit 10;

-- process outside the transaction, then insert replies with the service role

commit;
```

A dedicated claim table or a `processing` status would require a schema change.
Without one, keep a single worker or make processing idempotent through the
unique `muse_replies.request_id`.

### 4.3 Produce a real answer

The worker may use any model or human process. The only requirement is that the
content is a genuine answer to the queued prompt, not a canned placeholder.
If the model fails or returns empty content, leave the request pending and retry
later. Do not insert filler such as "Muse is thinking" or "Muse is offline" as a
reply.

### 4.4 Insert the reply

```sql
insert into public.muse_replies (request_id, content)
values ('<REQUEST_UUID>', '<REAL_ANSWER>')
on conflict (request_id) do nothing
returning id, request_id, content, created_at;
```

Rules:

- Content length must be 1–20000 characters.
- Insert exactly one reply per request.
- `on conflict (request_id) do nothing` makes retries safe.
- Do not update `muse_requests.status`; the trigger does it.
- Do not insert `chat_messages` with `role = 'muse'`; the UI renders replies
  separately and tying them to a request is what makes the queue honest.

### 4.5 Verify

```sql
select r.id, r.status, p.id as reply_id, p.created_at
from public.muse_requests r
left join public.muse_replies p on p.request_id = r.id
where r.id = '<REQUEST_UUID>';
```

Expected: `status = 'replied'` and one reply row.

### 4.6 Example worker skeleton (Node.js)

This is a shape, not a complete model integration. Replace `generateRealAnswer`
with your own real model or human workflow.

```js
import { createClient } from "@supabase/supabase-js";

const admin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

async function tick() {
  const { data: pending, error } = await admin
    .from("muse_requests")
    .select("id, user_id, prompt, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(10);

  if (error) throw error;

  for (const request of pending ?? []) {
    let answer;
    try {
      answer = await generateRealAnswer(request.prompt);
    } catch {
      continue; // Leave it pending; never fabricate a reply.
    }

    const content = typeof answer === "string" ? answer.trim() : "";
    if (!content) continue;

    await admin.from("muse_replies").insert({
      request_id: request.id,
      content: content.slice(0, 20000),
    });
  }
}

// Poll on your own schedule. Do not expose this process to the browser.
setInterval(tick, 15000);
```

For production, add structured logging, retry/backoff, a dead-letter alert and a
privacy policy for prompt content. Log request IDs rather than full student
messages where possible.

---

## 5. RLS and privileges

### Student

| Operation | Allowed |
| --- | --- |
| Read own `chat_messages` | Yes |
| Insert `chat_messages` with `user_id = auth.uid()` and `role = 'user'` | Yes |
| Insert any other role | No |
| Read own `muse_requests` | Yes |
| Insert `muse_requests` with own ID, `status = 'pending'`, linked to own user message | Yes |
| Update `muse_requests` | No |
| Read `muse_replies` for own requests | Yes |
| Insert/update/delete `muse_replies` | No |

The insert policy for `muse_requests` verifies that `message_id` belongs to the
same user and has `role = 'user'`:

```sql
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
```

### Admin

The admin policy can read all messages, requests and replies for support. The
admin UI shows the real queue and real replies. It cannot create replies either;
there is no client insert grant.

### Service role

The external worker uses the service role, which bypasses RLS. It must still
respect the schema constraints and the contract above. A service role key must
never be shipped to a client.

---

## 6. UI truthfulness

The chat UI shows one of two states:

- **No replies in this conversation yet:** "Muse is not connected yet" and
  "Your message is saved as a real request. This app never writes Muse replies
  and never fakes an answer."
- **At least one real reply exists:** "Muse replies are arriving" and "Replies
  below were written by the external Muse worker. If it stops, nothing is
  generated automatically."

This is a reply-state indicator, not a heartbeat. A worker can stop after a
reply and the banner will still say replies are arriving; the copy explicitly
warns that nothing new is generated automatically. Pending requests always show
"Waiting for Muse" and the note "No reply has arrived yet. Nothing is generated
on Muse's behalf."

There is no typing indicator, no simulated stream and no automatic assistant
message.

---

## 7. Failure modes

| Situation | Correct behavior |
| --- | --- |
| No worker running | Requests stay `pending`; UI says waiting; no reply row |
| No service role in app | Sending still works through the user session; no fake reply |
| Worker model fails | Leave request pending; retry later |
| Worker inserts twice | Second insert conflicts on `request_id`; no duplicate UI reply |
| Worker inserts empty content | DB check rejects it; request stays pending |
| Worker inserts >20000 chars | DB check rejects it; retry with valid content |
| Student tries to insert a reply | RLS denies it |
| Student tries to mark a request replied | No update grant; RLS denies it |
| Admin views the queue | Sees real rows only |
| Reply arrives while tab hidden | Shown on the next visible poll or manual refresh |
| Reply arrives while tab visible | Shown within 15 seconds |

---

## 8. Testing the contract

See [../TESTING.md](../TESTING.md) section 6. Minimum checks:

1. Send a message and verify one user message plus one pending request.
2. Wait without a worker and verify zero replies.
3. Insert a reply with the service role.
4. Verify the trigger changed the request to `replied`.
5. Verify the app displays the reply within 15 seconds.
6. Verify a duplicate insert does not create a second reply.
7. Verify a second student cannot read either row.
8. Verify the app never creates a reply row by itself.

If a test requires a fake reply to pass, the test is wrong. The honest pending
state is the expected behavior when no worker is connected.
