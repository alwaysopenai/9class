import type { SupabaseClient } from "@supabase/supabase-js";
import bundled from "@/data/pctb-chapters.json";
import { DEFAULT_SUBJECTS } from "./constants";

interface BundledChapter {
  subject: string;
  subject_slug: string;
  chapter_no: number;
  title: string;
  content_text: string;
  status: "loaded" | "not_loaded";
  source: string;
  source_pages: string;
  character_count: number;
}

const chapters = bundled as BundledChapter[];

export interface ImportResult {
  chapters: number;
  subjects: number;
}

/**
 * Imports the real PCTB text that is bundled with the app.
 * Uses the service role; never called from the browser.
 */
export async function importBundledChapters(
  admin: SupabaseClient,
  force = false,
): Promise<ImportResult> {
  const subjectRows = DEFAULT_SUBJECTS.map((subject) => ({
    ...subject,
    chapter_count: chapters.filter(
      (chapter) => chapter.subject_slug === subject.slug,
    ).length || subject.chapter_count,
  }));

  const { error: subjectError } = await admin
    .from("subjects")
    .upsert(subjectRows, { onConflict: "slug" });
  if (subjectError) {
    throw new Error(`Subjects: ${subjectError.message}`);
  }

  const rows = chapters.map((chapter) => ({
    id: `${chapter.subject_slug}-${chapter.chapter_no}`,
    subject_slug: chapter.subject_slug,
    chapter_no: chapter.chapter_no,
    title: chapter.title,
    content_text: chapter.content_text,
    status: chapter.status,
    source: chapter.source,
    source_pages: chapter.source_pages,
    ...(force
      ? { summary: null, important_questions: null, ai_updated_at: null }
      : {}),
  }));

  const batchSize = 4;
  for (let index = 0; index < rows.length; index += batchSize) {
    const batch = rows.slice(index, index + batchSize);
    const { error } = await admin
      .from("chapters")
      .upsert(batch, { onConflict: "id" });
    if (error) {
      throw new Error(`Chapters: ${error.message}`);
    }
  }

  return { chapters: rows.length, subjects: subjectRows.length };
}
