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
  if (!admin) {
    return NextResponse.json(
      { error: "service_role_missing", code: "service_role_missing" },
      { status: 503 },
    );
  }

  let body: { force?: unknown } = {};
  try {
    body = (await request.json()) as { force?: unknown };
  } catch {
    body = {};
  }
  const force = body.force === true;

  try {
    const result = await importBundledChapters(admin, force);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "import_failed" }, { status: 500 });
  }
}
