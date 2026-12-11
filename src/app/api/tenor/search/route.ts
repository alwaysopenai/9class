import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { isTenorConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

interface TenorFormat {
  url?: string;
  dims?: number[];
}

interface TenorResult {
  id?: string;
  title?: string;
  content_description?: string;
  media_formats?: {
    gif?: TenorFormat;
    tinygif?: TenorFormat;
    mediumgif?: TenorFormat;
  };
}

export async function GET(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!isTenorConfigured()) {
    return NextResponse.json(
      { error: "tenor_not_configured", code: "tenor_not_configured" },
      { status: 503 },
    );
  }

  const limit = rateLimit(`tenor:${context.user.id}`, 80, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const params = new URLSearchParams({
    q: query,
    key: (process.env.TENOR_API_KEY ?? "").trim(),
    client_key: "9class",
    limit: "24",
    media_filter: "tinygif,gif",
    contentfilter: "high",
  });

  let response: Response;
  try {
    response = await fetch(
      `https://tenor.googleapis.com/v2/search?${params.toString()}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch {
    return NextResponse.json(
      { error: "tenor_failed", code: "tenor_failed" },
      { status: 502 },
    );
  }

  if (!response.ok) {
    return NextResponse.json(
      { error: "tenor_failed", code: "tenor_failed" },
      { status: 502 },
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    results?: TenorResult[];
  } | null;

  const gifs = (payload?.results ?? [])
    .map((item) => {
      const preview = item.media_formats?.tinygif?.url ?? "";
      const url = item.media_formats?.gif?.url ?? item.media_formats?.mediumgif?.url ?? "";
      if (!preview || !url || !item.id) return null;
      return {
        id: item.id,
        title:
          (item.content_description || item.title || "Tenor GIF")
            .trim()
            .slice(0, 120),
        preview,
        url,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return NextResponse.json({ gifs });
}
