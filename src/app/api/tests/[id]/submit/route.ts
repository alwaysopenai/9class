import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TestAnswers, TestRow } from "@/lib/types";

export const maxDuration = 30;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  let body: { answers?: unknown };
  try {
    body = (await request.json()) as { answers?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const raw = body.answers as
    | { mcqs?: unknown; written?: unknown }
    | null
    | undefined;
  if (
    !raw ||
    !Array.isArray(raw.mcqs) ||
    !Array.isArray(raw.written) ||
    raw.mcqs.length !== 10 ||
    raw.written.length !== 3
  ) {
    return NextResponse.json({ error: "invalid_answers" }, { status: 400 });
  }

  const mcqs = raw.mcqs.map((value) => Number(value));
  if (
    mcqs.some(
      (value) => !Number.isInteger(value) || value < 0 || value > 3,
    )
  ) {
    return NextResponse.json({ error: "invalid_answers" }, { status: 400 });
  }
  const written = raw.written.map((value) =>
    typeof value === "string" ? value.trim().slice(0, 10000) : "",
  );
  if (written.some((value) => value.length < 1)) {
    return NextResponse.json({ error: "invalid_answers" }, { status: 400 });
  }

  const { data } = await context.supabase
    .from("tests")
    .select("id, user_id, status")
    .eq("id", id)
    .maybeSingle();
  const test = data as Pick<TestRow, "id" | "user_id" | "status"> | null;
  if (!test || test.user_id !== context.user.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (test.status === "marked") {
    return NextResponse.json({ error: "already_marked" }, { status: 409 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "service_role_missing", code: "service_role_missing" },
      { status: 503 },
    );
  }

  const answers: TestAnswers = { mcqs, written };
  const { error } = await admin
    .from("tests")
    .update({
      answers,
      status: "submitted",
      submitted_at: new Date().toISOString(),
      result: null,
      score: null,
      marked_at: null,
    })
    .eq("id", id)
    .eq("user_id", context.user.id);

  if (error) {
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
