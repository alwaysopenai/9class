import physicsPages from "@/data/physics-pages.json";

/**
 * Book pages for "Ask AI by page". The AI reads page TEXT, never a PDF file.
 * Physics only for now; the other subjects get their own JSON files later.
 *
 * Physics offset is 0 (verified in page-number-map.md): the printed page
 * number IS the PDF page number, and the index starts at printed page 5
 * (pages 1-4 are cover, credits, contents and about the author).
 */

export interface BookPage {
  printed: number;
  pdf: number;
  text: string;
}

const PHYSICS_PAGES = physicsPages as BookPage[];

const PHYSICS_BY_PRINTED = new Map<number, BookPage>(
  PHYSICS_PAGES.map((page) => [page.printed, page]),
);

export const PHYSICS_PAGE_MIN = PHYSICS_PAGES[0]?.printed ?? 5;
export const PHYSICS_PAGE_MAX =
  PHYSICS_PAGES[PHYSICS_PAGES.length - 1]?.printed ?? 200;

/**
 * Public Supabase Storage URL of the real Physics PDF (bucket "books").
 * The PDF lives in Storage, never in the repo (it is 38 MB).
 */
export const PHYSICS_PDF_URL =
  "https://qsdnfozaktqgmbtamwxl.supabase.co/storage/v1/object/public/books/physics9.pdf";

/** Direct link to the PDF opened at one PDF page (the browser viewer jumps to it). */
export function getPhysicsPdfPageUrl(pdfPage: number): string {
  return `${PHYSICS_PDF_URL}#page=${pdfPage}`;
}

/**
 * Per-page pictures in Supabase Storage (bucket "books", folder "physics").
 * One small JPEG per PDF page, so opening a page downloads ~250 KB instead
 * of the whole 38 MB PDF. Named by PDF page number, 4 digits
 * (page-0001.jpg ... page-0200.jpg). Physics offset is 0, so the printed
 * number equals the PDF page number.
 */
export const PHYSICS_PAGE_IMAGES_BASE =
  "https://qsdnfozaktqgmbtamwxl.supabase.co/storage/v1/object/public/books/physics";

/** Direct link to one page picture for a PDF page number. */
export function getPhysicsPageImageUrl(pdfPage: number): string {
  return `${PHYSICS_PAGE_IMAGES_BASE}/page-${String(pdfPage).padStart(4, "0")}.jpg`;
}

export function getPhysicsPage(printed: number): BookPage | null {
  return PHYSICS_BY_PRINTED.get(printed) ?? null;
}

export function getBookPage(
  subject: string,
  printed: number,
): BookPage | null {
  if (subject !== "physics") return null;
  return getPhysicsPage(printed);
}
