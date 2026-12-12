"use client";

import Link from "next/link";
import { BookOpen, Loader2, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import {
  PHYSICS_PDF_URL,
  getPhysicsPageImageUrl,
  getPhysicsPdfPageUrl,
} from "@/lib/book-pages-client";

/**
 * "Ask AI by page" for the Physics book (v1, English UI).
 * The student types the printed page number from their book, sees that
 * page's text, and opens the Gemini chat with the page attached.
 * The AI reads the page TEXT, never a PDF file.
 * The page picture is one small JPEG (~250 KB) per page, so opening a page
 * is instant; if the picture is missing, the PDF viewer is the fallback.
 */
export function BookPageAsk({
  minPage,
  maxPage,
}: {
  minPage: number;
  maxPage: number;
}) {
  const [value, setValue] = useState("");
  const [page, setPage] = useState<{
    printed: number;
    pdf: number;
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pdfState, setPdfState] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  // The page picture is the fast path: one small JPEG (~250 KB) instead of
  // the whole 38 MB PDF. If it fails (e.g. the pictures are not uploaded
  // yet), the PDF viewer below is the fallback for that page.
  const [imgState, setImgState] = useState<"loading" | "ready" | "failed">(
    "loading",
  );

  // A new page resets both viewers.
  useEffect(() => {
    if (!page) return;
    setImgState("loading");
    setPdfState("loading");
  }, [page]);

  // If the PDF viewer never reports back (some browsers do not fire an
  // error for a failed iframe load), fall back to the direct link after 30s.
  // Only runs while the PDF fallback is actually shown.
  useEffect(() => {
    if (!page || imgState !== "failed") return;
    const timer = window.setTimeout(() => {
      setPdfState((current) => (current === "loading" ? "failed" : current));
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [page, imgState]);

  async function showPage() {
    const printed = Number(value.trim());
    if (!Number.isInteger(printed) || printed < minPage || printed > maxPage) {
      setError(
        `Type a page number from ${minPage} to ${maxPage}. Pages 1–${minPage - 1} are the cover and contents, they have no page number.`,
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/book-page?subject=physics&printed=${printed}`,
      );
      const payload = (await response.json().catch(() => ({}))) as {
        printed?: number;
        pdf?: number;
        text?: string;
      };
      if (!response.ok || typeof payload.text !== "string") {
        if (response.status === 404) {
          setError(
            `No page ${printed} in the book. The numbered pages run from ${minPage} to ${maxPage}.`,
          );
        } else if (response.status === 429) {
          setError("Too many requests. Wait a minute and try again.");
        } else {
          setError("Could not load that page. Check your connection and try again.");
        }
        return;
      }
      setPage({
        printed: payload.printed ?? printed,
        pdf: payload.pdf ?? printed,
        text: payload.text,
      });
    } catch {
      setError("Could not load that page. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <BookOpen className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Ask AI about a book page
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
            Reading your Physics book and stuck on something? Type the page
            number from your book, see the page, then ask Gemini about it.
            Gemini answers only from that page.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="book-page-number">
          Page number
        </label>
        <input
          id="book-page-number"
          type="number"
          inputMode="numeric"
          min={minPage}
          max={maxPage}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void showPage();
            }
          }}
          placeholder={`Page number (${minPage}–${maxPage})`}
          className="input flex-1"
        />
        <button
          type="button"
          onClick={() => void showPage()}
          disabled={loading || !value.trim()}
          className="btn gap-2 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          Show page
        </button>
      </div>

      {error ? (
        <p className="notice-danger mt-3 flex items-start gap-2 text-xs">
          {error}
        </p>
      ) : null}

      {page ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Physics · Page {page.printed}
            </p>
            <Link
              href={`/chat?tab=gemini&page=${page.printed}`}
              className="btn gap-2"
            >
              <Sparkles className="h-4 w-4" />
              Ask AI about this page
            </Link>
          </div>
          <div className="mt-3">
            {imgState === "failed" ? (
              pdfState === "failed" ? (
                <p className="notice-danger flex items-start gap-2 rounded-xl p-4 text-sm">
                  The book page did not load.{" "}
                  <a
                    href={getPhysicsPdfPageUrl(page.pdf)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline"
                  >
                    Open the PDF page directly
                  </a>
                  .
                </p>
              ) : (
                <>
                  {pdfState === "loading" ? (
                    <p className="mb-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading the book page…
                    </p>
                  ) : null}
                  <iframe
                    key={page.pdf}
                    src={getPhysicsPdfPageUrl(page.pdf)}
                    title={`Physics book, page ${page.printed}`}
                    className="h-[70vh] min-h-[480px] w-full rounded-xl border border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    onLoad={() => setPdfState("ready")}
                    onError={() => setPdfState("failed")}
                  />
                </>
              )
            ) : (
              <>
                {imgState === "loading" ? (
                  <p className="mb-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading the book page…
                  </p>
                ) : null}
                <img
                  key={page.pdf}
                  src={getPhysicsPageImageUrl(page.pdf)}
                  alt={`Physics book, page ${page.printed}`}
                  className="w-full rounded-xl border border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  onLoad={() => setImgState("ready")}
                  onError={() => setImgState("failed")}
                />
              </>
            )}
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              <a
                href={PHYSICS_PDF_URL}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline"
              >
                Open the full book (PDF)
              </a>{" "}
              in a new tab.
            </p>
          </div>
          <div className="mt-3 max-h-96 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/30">
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
              {page.text}
            </p>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-slate-400">
            The page text comes from the printed book. A few words may be
            misread where the print was unclear; Gemini reads past those.
          </p>
        </div>
      ) : null}
    </section>
  );
}
