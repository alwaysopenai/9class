/**
 * Client-safe book page URL helpers. Kept separate from
 * lib/book-pages.ts, which imports the full Physics page-text index
 * (hundreds of KB of JSON) for server-side "Ask AI by page" lookups.
 * Client components must import from here so that index is never
 * bundled into the browser JavaScript.
 */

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
