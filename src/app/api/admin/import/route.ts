import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { importBundledChapters } from "@/lib/import-chapters";
import { createAdminClient } from "@/lib/supabase/admin";

// Vercel Hobby caps function duration at 60 seconds. The import uses 11
// batches of four chapters and normally finishes well inside that limit.
export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (context.profile.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();

  let body: { force?: unknown } = {};
  try {
    body = (await request.json()) as { force?: unknown };
  } catch {
    body = {};
  }
  const force = body.force === true;

  // The service-role client is preferred. When its key is misconfigured
  // the client still exists but the write fails, so retry once with the
  // caller's session client, which RLS allows when the caller's profile
  // row is admin. The upserts are idempotent, so a partial first attempt
  // is safe to repeat. The real database error is returned as detail so
  // the admin page can show it instead of a generic failure.
  let lastError = "import_failed";
  try {
    const result = await importBundledChapters(
      admin ?? context.supabase,
      force,
    );
    // The subjects + chapters lists are cached (tag "catalog"); clear the
    // cache so the newly imported chapters show up immediately.
    revalidateTag("catalog");
    return NextResponse.json(result);
  } catch (error) {
    lastError = error instanceof Error ? error.message : "import_failed";
  }
  if (admin) {
    try {
      const result = await importBundledChapters(context.supabase, force);
      revalidateTag("catalog");
      return NextResponse.json(result);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "import_failed";
    }
  }
  return NextResponse.json(
    { error: "import_failed", detail: lastError },
    { status: 500 },
  );
}
