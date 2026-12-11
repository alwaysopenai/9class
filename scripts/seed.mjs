#!/usr/bin/env node
/**
 * Loads the bundled real PCTB chapter text into Supabase.
 *
 * Usage:
 *   npm run seed
 *   npm run seed:force   (also clears cached AI summaries)
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 * This script never creates users, demo accounts or invented content.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const root = process.cwd();

function loadEnvFile(name) {
  const path = join(root, name);
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const [, key, rest] = match;
    if (process.env[key] !== undefined) continue;
    let value = rest.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
const force = process.argv.includes("--force");

if (!url.startsWith("https://") || url.includes("YOUR_")) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL. Add it to .env.local first.");
  process.exit(1);
}
if (!serviceKey || serviceKey.includes("YOUR_")) {
  console.error(
    "Missing SUPABASE_SERVICE_ROLE_KEY. It is required to import chapters.",
  );
  process.exit(1);
}

const dataPath = join(root, "src", "data", "pctb-chapters.json");
if (!existsSync(dataPath)) {
  console.error("src/data/pctb-chapters.json is missing.");
  process.exit(1);
}

const chapters = JSON.parse(readFileSync(dataPath, "utf8"));
if (!Array.isArray(chapters) || chapters.length === 0) {
  console.error("The bundled chapter file is empty.");
  process.exit(1);
}

const subjects = [
  { slug: "physics", name: "Physics", icon: "atom", chapter_count: 9 },
  { slug: "chemistry", name: "Chemistry", icon: "flask", chapter_count: 8 },
  { slug: "biology", name: "Biology", icon: "leaf", chapter_count: 9 },
  { slug: "mathematics", name: "Mathematics", icon: "calculator", chapter_count: 17 },
];

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { error: subjectError } = await supabase
  .from("subjects")
  .upsert(subjects, { onConflict: "slug" });

if (subjectError) {
  console.error("Could not upsert subjects:", subjectError.message);
  process.exit(1);
}
console.log(`Subjects ready: ${subjects.map((subject) => subject.name).join(", ")}`);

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
let imported = 0;
for (let index = 0; index < rows.length; index += batchSize) {
  const batch = rows.slice(index, index + batchSize);
  const { error } = await supabase
    .from("chapters")
    .upsert(batch, { onConflict: "id" });
  if (error) {
    console.error(
      `Import failed at chapter ${index + 1}: ${error.message}`,
    );
    process.exit(1);
  }
  imported += batch.length;
  process.stdout.write(`\rImported ${imported}/${rows.length} chapters…`);
}

console.log(
  `\nDone. ${imported} real PCTB chapters are in Supabase${
    force ? " and cached AI content was cleared" : ""
  }.`,
);
console.log("No user accounts or demo data were created.");
