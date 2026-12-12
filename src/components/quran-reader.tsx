"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/components/i18n-provider";
import type {
  QuranAyahData,
  QuranSurahData,
  QuranSurahSummary,
} from "@/lib/quran";
import { getBrowserSupabase } from "@/lib/supabase/client";
import {
  useQuranPlayer,
  type QuranListenMode,
  type QuranRepeatMode,
} from "@/components/quran-player";
import type { QuranBookmark } from "@/lib/types";


export function QuranReader({
  initialBookmarks,
  userId,
}: {
  initialBookmarks: QuranBookmark[];
  userId: string;
}) {
  const { t } = useI18n();
  const [surahs, setSurahs] = useState<QuranSurahSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState(1);
  const [surah, setSurah] = useState<QuranSurahData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [showTransliteration, setShowTransliteration] = useState(false);
  const [bookmarks, setBookmarks] = useState<QuranBookmark[]>(initialBookmarks);
  const [bookmarkPending, setBookmarkPending] = useState<number | null>(null);
  const [bookmarkError, setBookmarkError] = useState("");
  const pendingJump = useRef<number | null>(null);
  // Playback lives in the global player (app shell) so it survives
  // navigation; this page only reads it and sends commands.
  const player = useQuranPlayer();
  const {
    playingSurah,
    phase,
    listenMode,
    repeatMode,
    audioError,
    openSurahRequest,
    clearOpenSurahRequest,
  } = player;
  const isPlayingThisSurah = playingSurah?.number === selected;
  const currentAyah = isPlayingThisSurah ? player.currentAyah : null;
  const isPlaying = isPlayingThisSurah && player.isPlaying;

  // The mini-player's "open Quran" button asks this page to show the
  // surah that is playing in the background.
  useEffect(() => {
    if (!openSurahRequest) return;
    setSelected(openSurahRequest.number);
    clearOpenSurahRequest();
  }, [clearOpenSurahRequest, openSurahRequest]);

  // Follow the playing ayah on screen while this surah is playing.
  useEffect(() => {
    if (!isPlayingThisSurah || !player.isPlaying || currentAyah === null) {
      return;
    }
    document
      .getElementById(`ayah-${currentAyah}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [currentAyah, isPlayingThisSurah, player.isPlaying, surah]);

  useEffect(() => {
    let active = true;
    async function loadList() {
      setListLoading(true);
      setListError("");
      try {
        const response = await fetch("/api/quran/surahs");
        const payload = (await response.json().catch(() => ({}))) as {
          surahs?: QuranSurahSummary[];
        };
        if (!response.ok || !Array.isArray(payload.surahs)) {
          if (active) setListError(t("quran.loadFailed"));
          return;
        }
        if (active) setSurahs(payload.surahs);
      } catch {
        if (active) setListError(t("errors.network"));
      } finally {
        if (active) setListLoading(false);
      }
    }
    void loadList();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    async function loadSurah() {
      setLoading(true);
      setLoadError("");
      // Selecting a surah to READ never stops background playback.
      try {
        const response = await fetch(`/api/quran/surah?number=${selected}`);
        const payload = (await response.json().catch(() => ({}))) as {
          surah?: QuranSurahData;
        };
        if (!response.ok || !payload.surah) {
          if (active) setLoadError(t("quran.loadFailed"));
          return;
        }
        if (!active) return;
        setSurah(payload.surah);
        const jump = pendingJump.current;
        pendingJump.current = null;
        if (jump !== null) {
          window.setTimeout(() => {
            document
              .getElementById(`ayah-${jump}`)
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 120);
        } else {
          document
            .getElementById("quran-reader-top")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } catch {
        if (active) setLoadError(t("errors.network"));
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSurah();
    return () => {
      active = false;
    };
  }, [reloadKey, selected, t]);

  const filteredSurahs = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return surahs;
    return surahs.filter(
      (item) =>
        String(item.number) === term ||
        item.englishName.toLowerCase().includes(term) ||
        item.englishNameTranslation.toLowerCase().includes(term) ||
        item.name.includes(term),
    );
  }, [query, surahs]);

  const bookmarkByAyah = useMemo(
    () =>
      new Map(
        bookmarks
          .filter((bookmark) => bookmark.surah === selected)
          .map((bookmark) => [bookmark.ayah, bookmark]),
      ),
    [bookmarks, selected],
  );

  async function toggleBookmark(ayah: QuranAyahData) {
    if (!surah || bookmarkPending !== null) return;
    setBookmarkError("");
    setBookmarkPending(ayah.numberInSurah);
    const existing = bookmarkByAyah.get(ayah.numberInSurah);
    try {
      const supabase = getBrowserSupabase();
      if (existing) {
        const { error } = await supabase
          .from("quran_bookmarks")
          .delete()
          .eq("id", existing.id)
          .eq("user_id", userId);
        if (error) {
          setBookmarkError(t("quran.bookmarkFailed"));
          return;
        }
        setBookmarks((current) =>
          current.filter((bookmark) => bookmark.id !== existing.id),
        );
      } else {
        const { data, error } = await supabase
          .from("quran_bookmarks")
          .insert({
            user_id: userId,
            surah: selected,
            ayah: ayah.numberInSurah,
            surah_name: surah.englishName,
            text: ayah.text,
            translation: ayah.translationEn,
          })
          .select("*")
          .single();
        if (error || !data) {
          setBookmarkError(t("quran.bookmarkFailed"));
          return;
        }
        setBookmarks((current) => [data as QuranBookmark, ...current]);
      }
    } catch {
      setBookmarkError(t("quran.bookmarkFailed"));
    } finally {
      setBookmarkPending(null);
    }
  }

  async function removeBookmark(bookmark: QuranBookmark) {
    setBookmarkError("");
    try {
      const supabase = getBrowserSupabase();
      const { error } = await supabase
        .from("quran_bookmarks")
        .delete()
        .eq("id", bookmark.id)
        .eq("user_id", userId);
      if (error) {
        setBookmarkError(t("quran.bookmarkFailed"));
        return;
      }
      setBookmarks((current) =>
        current.filter((item) => item.id !== bookmark.id),
      );
    } catch {
      setBookmarkError(t("quran.bookmarkFailed"));
    }
  }

  function goToBookmark(bookmark: QuranBookmark) {
    if (bookmark.surah === selected) {
      document
        .getElementById(`ayah-${bookmark.ayah}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    pendingJump.current = bookmark.ayah;
    setSelected(bookmark.surah);
  }

  function changeListenMode(nextMode: QuranListenMode) {
    player.setListenMode(nextMode);
  }

  function changeRepeatMode(nextMode: QuranRepeatMode) {
    player.setRepeatMode(nextMode);
  }

  function togglePlayPause() {
    if (isPlayingThisSurah && currentAyah !== null) {
      player.togglePlayPause();
      return;
    }
    if (surah) player.playSurah(surah);
  }

  function stopPlayback() {
    player.stop();
  }

  function stepAyah(delta: number) {
    player.stepAyah(delta);
  }

  function playAyah(ayah: QuranAyahData) {
    if (surah) player.playAyah(surah, ayah.numberInSurah);
  }

  const revelationLabel = (value: string) =>
    value === "Meccan" ? t("quran.meccan") : t("quran.medinan");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("quran.title")}
        subtitle={t("quran.subtitle")}
        eyebrow={t("nav.quran")}
        action={
          <button
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
            className="btn-secondary btn-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("quran.retry")}
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[19rem_1fr] lg:items-start">
        <aside className="space-y-4 lg:sticky lg:top-24">
          <section className="card overflow-hidden">
            <div className="border-b border-stone-200 p-3.5 dark:border-slate-800">
              <label htmlFor="surah-search" className="label !mb-1.5">
                {t("quran.select")}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="surah-search"
                  className="input !py-2 ps-9 text-sm"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("quran.search")}
                />
              </div>
            </div>
            <div className="max-h-[22rem] overflow-y-auto p-2">
              {listLoading ? (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t("quran.loadingSurahs")}
                </div>
              ) : listError ? (
                <p className="px-3 py-3 text-xs leading-5 text-rose-700 dark:text-rose-300">
                  {listError}
                </p>
              ) : filteredSurahs.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                  {t("common.none")}
                </p>
              ) : (
                filteredSurahs.map((item) => (
                  <button
                    key={item.number}
                    type="button"
                    onClick={() => {
                      setSelected(item.number);
                      setBookmarkError("");
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition ${
                      selected === item.number
                        ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "hover:bg-stone-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold ${
                        selected === item.number
                          ? "bg-emerald-600 text-white"
                          : "bg-stone-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {item.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {item.englishName}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        {item.numberOfAyahs} · {revelationLabel(item.revelationType)}
                      </span>
                    </span>
                    <span dir="rtl" className="arabic shrink-0 !text-xs !leading-6">
                      {item.name.replace(/^سُورَةُ\s*/, "")}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{t("quran.bookmarks")}</h2>
              <span className="badge-neutral">{bookmarks.length}</span>
            </div>
            {bookmarks.length === 0 ? (
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {t("quran.noBookmarks")}
              </p>
            ) : (
              <ul className="mt-2 max-h-64 divide-y divide-stone-200 overflow-y-auto dark:divide-slate-800">
                {bookmarks.map((bookmark) => (
                  <li key={bookmark.id} className="flex items-start gap-1.5 py-2">
                    <button
                      type="button"
                      onClick={() => goToBookmark(bookmark)}
                      className="min-w-0 flex-1 text-start"
                    >
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {bookmark.surah_name} · {bookmark.ayah}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-5 text-slate-400">
                        {bookmark.translation || bookmark.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBookmark(bookmark)}
                      className="btn-ghost h-7 w-7 shrink-0 !p-0 text-slate-400 hover:text-rose-600"
                      title={t("quran.removeBookmark")}
                      aria-label={t("quran.removeBookmark")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="min-w-0 space-y-4" id="quran-reader-top">
          {bookmarkError ? (
            <p className="notice-danger flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {bookmarkError}
            </p>
          ) : null}
          {audioError ? (
            <p className="notice-danger flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {audioError}
            </p>
          ) : null}

          {loading ? (
            <div className="card space-y-4 p-6">
              <div className="skeleton h-7 w-48" />
              <div className="skeleton h-24 w-full" />
              <div className="skeleton h-24 w-full" />
              <div className="skeleton h-24 w-full" />
            </div>
          ) : loadError || !surah ? (
            <div className="card p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold">
                {t("quran.loadFailed")}
              </h2>
              <button
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
                className="btn-primary mt-4"
              >
                <RefreshCw className="h-4 w-4" />
                {t("common.retry")}
              </button>
            </div>
          ) : (
            <>
              <header className="card overflow-hidden">
                <div className="hero-grid p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
                        {t("quran.surah")} {surah.number}
                      </p>
                      <h1 className="mt-1 text-2xl font-bold tracking-tight">
                        {surah.englishName}
                      </h1>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {surah.englishNameTranslation} ·{" "}
                        {t("quran.ayahCount", { count: surah.numberOfAyahs })} ·{" "}
                        {revelationLabel(surah.revelationType)}
                      </p>
                    </div>
                    <p className="arabic !text-2xl !leading-[1.8]">
                      {surah.name}
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setShowTransliteration((current) => !current)
                      }
                      className="btn-secondary btn-sm"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      {showTransliteration
                        ? t("quran.hideTransliteration")
                        : t("quran.showTransliteration")}
                    </button>
                    <span className="badge-neutral">
                      {t("quran.source")}
                    </span>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="btn-primary btn-sm"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="flip-rtl h-4 w-4" />
                      )}
                      {isPlaying
                        ? t("quran.pause")
                        : currentAyah !== null
                          ? t("quran.resume")
                          : t("quran.playSurah")}
                    </button>
                    <button
                      type="button"
                      onClick={() => stepAyah(-1)}
                      disabled={currentAyah === null || currentAyah <= 1}
                      className="btn-secondary btn-sm !px-2.5 disabled:opacity-40"
                      title={t("quran.previousAyah")}
                      aria-label={t("quran.previousAyah")}
                    >
                      <SkipBack className="flip-rtl h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepAyah(1)}
                      disabled={
                        currentAyah === null ||
                        currentAyah >= surah.numberOfAyahs
                      }
                      className="btn-secondary btn-sm !px-2.5 disabled:opacity-40"
                      title={t("quran.nextAyah")}
                      aria-label={t("quran.nextAyah")}
                    >
                      <SkipForward className="flip-rtl h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={stopPlayback}
                      disabled={currentAyah === null}
                      className="btn-secondary btn-sm disabled:opacity-40"
                    >
                      <Square className="h-3.5 w-3.5" />
                      {t("quran.stop")}
                    </button>

                    <div
                      className="ms-auto flex items-center gap-1 rounded-full border border-stone-200 p-1 dark:border-slate-700"
                      role="group"
                      aria-label={t("quran.listenMode")}
                    >
                      <button
                        type="button"
                        onClick={() => changeListenMode("arabic")}
                        aria-pressed={listenMode === "arabic"}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          listenMode === "arabic"
                            ? "bg-emerald-600 text-white"
                            : "text-slate-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
                        }`}
                      >
                        {t("quran.arabicOnly")}
                      </button>
                      <button
                        type="button"
                        onClick={() => changeListenMode("arabic-urdu")}
                        aria-pressed={listenMode === "arabic-urdu"}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          listenMode === "arabic-urdu"
                            ? "bg-emerald-600 text-white"
                            : "text-slate-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
                        }`}
                      >
                        {t("quran.arabicUrdu")}
                      </button>
                    </div>

                    <div
                      className="flex items-center gap-1 rounded-full border border-stone-200 p-1 dark:border-slate-700"
                      role="group"
                      aria-label={t("quran.repeatMode")}
                    >
                      {(
                        [
                          ["stop", "quran.stopAfterSurah"],
                          ["repeat", "quran.repeatSurah"],
                          ["next", "quran.nextSurah"],
                        ] as const
                      ).map(([mode, labelKey]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => changeRepeatMode(mode)}
                          aria-pressed={repeatMode === mode}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            repeatMode === mode
                              ? "bg-emerald-600 text-white"
                              : "text-slate-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
                          }`}
                        >
                          {t(labelKey)}
                        </button>
                      ))}
                    </div>

                    {currentAyah !== null ? (
                      <span className="badge-emerald">
                        {t("quran.nowPlaying", {
                          number: currentAyah,
                          count: surah.numberOfAyahs,
                        })}{" "}
                        ·{" "}
                        {phase === "urdu"
                          ? t("quran.playingUrdu")
                          : t("quran.playingArabic")}
                      </span>
                    ) : null}
                  </div>
                </div>
              </header>

              <div className="space-y-3">
                {surah.ayahs.map((ayah) => {
                  const bookmark = bookmarkByAyah.get(ayah.numberInSurah);
                  const isCurrent = currentAyah === ayah.numberInSurah;
                  return (
                    <article
                      key={ayah.numberInSurah}
                      id={`ayah-${ayah.numberInSurah}`}
                      className={`card scroll-mt-24 p-5 transition ${
                        isCurrent
                          ? "border-emerald-400 bg-emerald-50/70 ring-1 ring-emerald-300 dark:border-emerald-700 dark:bg-emerald-950/30 dark:ring-emerald-800"
                          : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="badge-emerald">
                          {isCurrent && isPlaying ? (
                            <span className="me-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600 dark:bg-emerald-400" />
                          ) : null}
                          {t("quran.ayah", {
                            number: ayah.numberInSurah,
                          })}
                          {isCurrent
                            ? ` · ${
                                phase === "urdu"
                                  ? t("quran.playingUrdu")
                                  : t("quran.playingArabic")
                              }`
                            : ""}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => playAyah(ayah)}
                            className="btn-ghost h-8 w-8 !p-0"
                            title={
                              isCurrent && isPlaying
                                ? t("quran.pause")
                                : t("quran.play")
                            }
                            aria-label={
                              isCurrent && isPlaying
                                ? t("quran.pause")
                                : t("quran.play")
                            }
                          >
                            {isCurrent && isPlaying ? (
                              <Pause className="h-4 w-4" />
                            ) : (
                              <Play className="flip-rtl h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(ayah)}
                            disabled={bookmarkPending !== null}
                            className={`btn-ghost h-8 w-8 !p-0 ${
                              bookmark
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-slate-400"
                            }`}
                            title={
                              bookmark
                                ? t("quran.removeBookmark")
                                : t("quran.bookmark")
                            }
                            aria-label={
                              bookmark
                                ? t("quran.removeBookmark")
                                : t("quran.bookmark")
                            }
                          >
                            {bookmarkPending === ayah.numberInSurah ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : bookmark ? (
                              <BookmarkCheck className="h-4 w-4" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="arabic mt-4 !text-[1.65rem] !leading-[2.6]">
                        {ayah.text}
                      </p>

                      {showTransliteration && ayah.transliteration ? (
                        <p className="mt-3 text-sm italic leading-6 text-slate-500 dark:text-slate-400">
                          {ayah.transliteration}
                        </p>
                      ) : null}

                      <div className="mt-4 space-y-3 border-t border-stone-200 pt-4 dark:border-slate-800">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {t("quran.english")}
                          </p>
                          <p className="mt-1 text-sm leading-7 text-slate-700 dark:text-slate-300">
                            {ayah.translationEn}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {t("quran.urdu")}
                          </p>
                          <p className="urdu-text mt-1 text-sm">
                            {ayah.translationUr}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

    </div>
  );
}
