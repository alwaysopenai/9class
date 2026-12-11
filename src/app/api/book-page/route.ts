import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { getBookPage } from "@/lib/book-pages";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Read one book page by its printed page number.
 * GET /api/book-page?subject=physics&printed=47
 * Returns { subject, printed, pdf, text }.
 * Physics only for now; the text comes from the OCR page index, never a PDF.
 */
export async function GET(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const limit = rateLimit(`book-page:${context.user.id}`, 120, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const subject = searchParams.get("subject") ?? "";
  const printed = Number(searchParams.get("printed"));
  if (subject !== "physics" || !Number.isInteger(printed)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const page = getBookPage(subject, printed);
  if (!page) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    subject,
    printed: page.printed,
    pdf: page.pdf,
    text: page.text,
  });
}
