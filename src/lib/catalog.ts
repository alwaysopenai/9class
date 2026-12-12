import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseUrl } from "./supabase/env";
import type { Chapter, Subject } from "./types";

/**
 * The shared catalog: the subjects list and the chapters list.
 *
 * These rows are the same for every user and almost never change, so they
 * are cached in the Next.js Data Cache for an hour instead of being
 * re-fetched from the database (Sydney) on every click.
 *
 * RLS only allows `authenticated` reads on subjects/chapters, so the cache
 * is keyed per signed-in session token: the fetch runs with the caller's
 * own access token. Per-user data (progress, profiles, chats, messages,
 * tests) is NEVER cached here — it is always read fresh.
 *
 * The service-role key in Vercel is currently the wrong (anon) key, so a
 * fully shared cross-user cache is not possible yet. If that key is ever
 * fixed to the real secret key, fetchCatalog can use the admin client
 * instead and drop the token argument.
 */
export interface CatalogChapter {
  id: string;
  subject_slug: string;
  chapter_no: number;
  title: string;
  status: Chapter["status"];
}

export interface Catalog {
  subjects: Subject[];
  chapters: CatalogChapter[];
}

const EMPTY_CATALOG: Catalog = { subjects: [], chapters: [] };

async function queryCatalog(supabase: SupabaseClient): Promise<Catalog> {
  const [subjectsResult, chaptersResult] = await Promise.all([
    supabase.from("subjects").select("*"),
    supabase
      .from("chapters")
      .select("id, subject_slug, chapter_no, title, status")
      .order("subject_slug", { ascending: true })
      .order("chapter_no", { ascending: true }),
  ]);
  if (subjectsResult.error || chaptersResult.error) return EMPTY_CATALOG;
  return {
    subjects: (subjectsResult.data ?? []) as Subject[],
    chapters: (chaptersResult.data ?? []) as CatalogChapter[],
  };
}

async function fetchCatalog(accessToken: string): Promise<Catalog> {
  const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return queryCatalog(supabase);
}

const getCachedCatalog = unstable_cache(fetchCatalog, ["catalog"], {
  revalidate: 3600,
  tags: ["catalog"],
});

/**
 * Returns the shared subjects + chapters catalog.
 * `getSessionContext()` must have run first (the caller is signed in).
 * Falls back to a direct read when no session token is available, so the
 * page still renders instead of failing.
 */
export async function getCatalog(
  supabase: SupabaseClient,
): Promise<Catalog> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token ?? "";
  if (!token) {
    return queryCatalog(supabase);
  }
  return getCachedCatalog(token);
}

/**
 * One chapter row (including its full book text). Chapter text is the
 * same for every student and only changes when the admin re-imports,
 * so it is cached for an hour under the same "catalog" tag the import
 * route already revalidates. Keyed per session token for the same RLS
 * reason as the catalog above; the student's own progress is never
 * cached and is still read fresh by the chapter page.
 * NOTE: if the Vercel service-role key is ever fixed to the real
 * secret key, this can switch to the admin client and drop the token
 * argument, making the cache shared across students (one-line change).
 */
async function fetchChapter(
  accessToken: string,
  subjectSlug: string,
  chapterNo: number,
): Promise<Chapter | null> {
  const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("chapters")
    .select("*")
    .eq("subject_slug", subjectSlug)
    .eq("chapter_no", chapterNo)
    .maybeSingle();
  // Throw on a real error so a transient database hiccup is never
  // cached as "chapter missing" for an hour; getChapter falls back
  // to a direct read. A genuinely missing chapter returns null.
  if (error) throw error;
  return (data as Chapter | null) ?? null;
}

const getCachedChapter = unstable_cache(fetchChapter, ["chapter"], {
  revalidate: 3600,
  tags: ["catalog"],
});

export async function getChapter(
  supabase: SupabaseClient,
  subjectSlug: string,
  chapterNo: number,
): Promise<Chapter | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token ?? "";
  if (token) {
    try {
      return await getCachedChapter(token, subjectSlug, chapterNo);
    } catch {
      // Fall through to a direct read below.
    }
  }
  const { data } = await supabase
    .from("chapters")
    .select("*")
    .eq("subject_slug", subjectSlug)
    .eq("chapter_no", chapterNo)
    .maybeSingle();
  return (data as Chapter | null) ?? null;
}
