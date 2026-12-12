"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookMarked,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type { QuranSurahData } from "@/lib/quran";

export type QuranListenMode = "arabic" | "arabic-urdu";
export type QuranRepeatMode = "stop" | "repeat" | "next";
export type QuranPlaybackPhase = "arabic" | "urdu";

const LISTEN_MODE_STORAGE_KEY = "9class-quran-listen-mode";
const REPEAT_MODE_STORAGE_KEY = "9class-quran-repeat-mode";

interface QuranPlayerContextValue {
  /** The surah loaded in the player (may differ from the one being read). */
  playingSurah: QuranSurahData | null;
  currentAyah: number | null;
  phase: QuranPlaybackPhase;
  isPlaying: boolean;
  isLoadingNext: boolean;
  listenMode: QuranListenMode;
  repeatMode: QuranRepeatMode;
  audioError: string;
  /** Surah the mini-player asked the reader page to open, if any. */
  openSurahRequest: { number: number; nonce: number } | null;
  playSurah: (surah: QuranSurahData, startIndex?: number) => void;
  playAyah: (surah: QuranSurahData, ayahNumber: number) => void;
  togglePlayPause: () => void;
  stop: () => void;
  stepAyah: (delta: number) => void;
  setListenMode: (mode: QuranListenMode) => void;
  setRepeatMode: (mode: QuranRepeatMode) => void;
  requestOpenSurah: (number: number) => void;
  clearOpenSurahRequest: () => void;
}

const QuranPlayerContext = createContext<QuranPlayerContextValue | null>(null);

export function useQuranPlayer(): QuranPlayerContextValue {
  const value = useContext(QuranPlayerContext);
  if (!value) {
    throw new Error("useQuranPlayer must be used inside QuranPlayerProvider");
  }
  return value;
}

/**
 * Global Quran audio player. It lives in the app shell, so playback
 * survives in-app navigation (Dashboard, Subjects, Chat, ...) and keeps
 * running with the screen off via the Media Session API. Honest limit:
 * if the browser/app is fully closed, web audio stops — no website can
 * keep playing after that.
 */
export function QuranPlayerProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [playingSurah, setPlayingSurah] = useState<QuranSurahData | null>(null);
  const [currentAyah, setCurrentAyah] = useState<number | null>(null);
  const [phase, setPhase] = useState<QuranPlaybackPhase>("arabic");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingNext, setIsLoadingNext] = useState(false);
  const [listenMode, setListenModeState] = useState<QuranListenMode>("arabic");
  const [repeatMode, setRepeatModeState] = useState<QuranRepeatMode>("stop");
  const [audioError, setAudioError] = useState("");
  const [openSurahRequest, setOpenSurahRequest] = useState<{
    number: number;
    nonce: number;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const surahRef = useRef<QuranSurahData | null>(null);
  const listenModeRef = useRef<QuranListenMode>("arabic");
  const repeatModeRef = useRef<QuranRepeatMode>("stop");
  const playbackRef = useRef<{
    index: number;
    phase: QuranPlaybackPhase;
    active: boolean;
  }>({ index: 0, phase: "arabic", active: false });
  const expectedSrcRef = useRef<string | null>(null);
  const errorStreakRef = useRef(0);
  // Bumped whenever playback is stopped/replaced, so a late "next surah"
  // fetch cannot restart audio the user already stopped.
  const sessionRef = useRef(0);

  useEffect(() => {
    try {
      const savedListen = window.localStorage.getItem(LISTEN_MODE_STORAGE_KEY);
      if (savedListen === "arabic-urdu" || savedListen === "arabic") {
        setListenModeState(savedListen);
        listenModeRef.current = savedListen;
      }
      const savedRepeat = window.localStorage.getItem(REPEAT_MODE_STORAGE_KEY);
      if (
        savedRepeat === "stop" ||
        savedRepeat === "repeat" ||
        savedRepeat === "next"
      ) {
        setRepeatModeState(savedRepeat);
        repeatModeRef.current = savedRepeat;
      }
    } catch {
      // Storage can be unavailable; defaults stay.
    }
  }, []);

  const setListenMode = useCallback((mode: QuranListenMode) => {
    setListenModeState(mode);
    listenModeRef.current = mode;
    try {
      window.localStorage.setItem(LISTEN_MODE_STORAGE_KEY, mode);
    } catch {
      // The choice still applies for this visit.
    }
  }, []);

  const setRepeatMode = useCallback((mode: QuranRepeatMode) => {
    setRepeatModeState(mode);
    repeatModeRef.current = mode;
    try {
      window.localStorage.setItem(REPEAT_MODE_STORAGE_KEY, mode);
    } catch {
      // The choice still applies for this visit.
    }
  }, []);

  const finishPlayback = useCallback(() => {
    sessionRef.current += 1;
    playbackRef.current.active = false;
    expectedSrcRef.current = null;
    setIsPlaying(false);
    setIsLoadingNext(false);
    setCurrentAyah(null);
    setPlayingSurah(null);
    surahRef.current = null;
    audioRef.current?.pause();
  }, []);

  const upcomingAudioUrl = useCallback(
    (index: number, currentPhase: QuranPlaybackPhase): string | null => {
      const ayahs = surahRef.current?.ayahs ?? [];
      const ayah = ayahs[index];
      if (!ayah) return null;
      if (currentPhase === "arabic" && listenModeRef.current === "arabic-urdu") {
        return ayah.audioUr;
      }
      return ayahs[index + 1]?.audio ?? null;
    },
    [],
  );

  const startAt = useCallback(
    (index: number, startPhase: QuranPlaybackPhase) => {
      const audio = audioRef.current;
      const ayahs = surahRef.current?.ayahs ?? [];
      if (!audio || ayahs.length === 0) return;
      if (index >= ayahs.length) {
        finishPlayback();
        return;
      }
      const ayah = ayahs[index];
      const url = startPhase === "arabic" ? ayah.audio : ayah.audioUr;
      if (!url) {
        // Skip a missing track instead of stopping the whole surah.
        if (
          startPhase === "arabic" &&
          listenModeRef.current === "arabic-urdu" &&
          ayah.audioUr
        ) {
          startAt(index, "urdu");
        } else {
          startAt(index + 1, "arabic");
        }
        return;
      }
      playbackRef.current = { index, phase: startPhase, active: true };
      expectedSrcRef.current = url;
      setCurrentAyah(ayah.numberInSurah);
      setPhase(startPhase);
      setAudioError("");
      audio.src = url;
      const nextUrl = upcomingAudioUrl(index, startPhase);
      if (nextUrl && preloadRef.current) {
        preloadRef.current.src = nextUrl;
      }
      audio
        .play()
        .then(() => {
          if (expectedSrcRef.current === url) {
            errorStreakRef.current = 0;
            setIsPlaying(true);
          }
        })
        .catch(() => {
          if (expectedSrcRef.current !== url) return;
          handleAudioFailureRef.current();
        });
    },
    [finishPlayback, upcomingAudioUrl],
  );

  const loadAndPlaySurah = useCallback(
    async (number: number, session: number) => {
      setIsLoadingNext(true);
      setIsPlaying(false);
      try {
        const response = await fetch(`/api/quran/surah?number=${number}`);
        const payload = (await response.json().catch(() => ({}))) as {
          surah?: QuranSurahData;
        };
        if (sessionRef.current !== session) return;
        if (!response.ok || !payload.surah) {
          finishPlayback();
          setAudioError(t("quran.audioFailed"));
          return;
        }
        surahRef.current = payload.surah;
        setPlayingSurah(payload.surah);
        setIsLoadingNext(false);
        errorStreakRef.current = 0;
        startAt(0, "arabic");
      } catch {
        if (sessionRef.current !== session) return;
        finishPlayback();
        setAudioError(t("quran.audioFailed"));
      }
    },
    [finishPlayback, startAt, t],
  );

  const handleSurahFinished = useCallback(() => {
    const surah = surahRef.current;
    if (!surah) {
      finishPlayback();
      return;
    }
    if (repeatModeRef.current === "repeat") {
      startAt(0, "arabic");
      return;
    }
    if (repeatModeRef.current === "next" && surah.number < 114) {
      const session = sessionRef.current;
      void loadAndPlaySurah(surah.number + 1, session);
      return;
    }
    // "stop" mode, or "next" after An-Nas (114): stop here.
    finishPlayback();
  }, [finishPlayback, loadAndPlaySurah, startAt]);

  const advancePlayback = useCallback(() => {
    const { index, phase: currentPhase } = playbackRef.current;
    const ayahs = surahRef.current?.ayahs ?? [];
    if (currentPhase === "arabic" && listenModeRef.current === "arabic-urdu") {
      startAt(index, "urdu");
      return;
    }
    if (index + 1 < ayahs.length) {
      startAt(index + 1, "arabic");
      return;
    }
    handleSurahFinished();
  }, [handleSurahFinished, startAt]);

  const handleAudioFailure = useCallback(() => {
    errorStreakRef.current += 1;
    if (errorStreakRef.current >= 3) {
      finishPlayback();
      setAudioError(t("quran.audioFailed"));
      return;
    }
    advancePlayback();
  }, [advancePlayback, finishPlayback, t]);
  const handleAudioFailureRef = useRef(handleAudioFailure);
  handleAudioFailureRef.current = handleAudioFailure;

  const playSurah = useCallback(
    (surah: QuranSurahData, startIndex = 0) => {
      sessionRef.current += 1;
      surahRef.current = surah;
      setPlayingSurah(surah);
      setIsLoadingNext(false);
      errorStreakRef.current = 0;
      startAt(startIndex, "arabic");
    },
    [startAt],
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || isLoadingNext) return;
    if (currentAyah === null) {
      if (surahRef.current) startAt(0, "arabic");
      return;
    }
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setAudioError(t("quran.audioFailed")));
  }, [currentAyah, isLoadingNext, isPlaying, startAt, t]);

  const playAyah = useCallback(
    (surah: QuranSurahData, ayahNumber: number) => {
      if (
        surahRef.current?.number === surah.number &&
        currentAyah === ayahNumber
      ) {
        togglePlayPause();
        return;
      }
      const index = surah.ayahs.findIndex(
        (item) => item.numberInSurah === ayahNumber,
      );
      if (index >= 0) playSurah(surah, index);
    },
    [currentAyah, playSurah, togglePlayPause],
  );

  const stop = useCallback(() => {
    finishPlayback();
    setAudioError("");
  }, [finishPlayback]);

  const stepAyah = useCallback(
    (delta: number) => {
      const ayahs = surahRef.current?.ayahs ?? [];
      if (ayahs.length === 0 || isLoadingNext) return;
      const base =
        currentAyah === null
          ? delta > 0
            ? -1
            : 0
          : playbackRef.current.index;
      const nextIndex = Math.min(Math.max(base + delta, 0), ayahs.length - 1);
      startAt(nextIndex, "arabic");
    },
    [currentAyah, isLoadingNext, startAt],
  );

  const requestOpenSurah = useCallback((number: number) => {
    setOpenSurahRequest({ number, nonce: Date.now() });
  }, []);

  const clearOpenSurahRequest = useCallback(() => {
    setOpenSurahRequest(null);
  }, []);

  // Lock-screen / notification controls (Android Chrome, installed PWA).
  // This is also what lets playback continue with the screen off.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    if (!playingSurah || currentAyah === null) {
      session.metadata = null;
      session.playbackState = "none";
      return;
    }
    try {
      session.metadata = new MediaMetadata({
        title: `${playingSurah.englishName} · ${t("quran.ayah", {
          number: currentAyah,
        })}`,
        artist:
          phase === "urdu" ? t("quran.playingUrdu") : t("quran.playingArabic"),
        album: t("quran.title"),
        artwork: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      });
    } catch {
      // Metadata is a bonus; playback continues without it.
    }
    session.playbackState = isPlaying ? "playing" : "paused";
  }, [currentAyah, isPlaying, phase, playingSurah, t]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      [
        "play",
        () => {
          audioRef.current
            ?.play()
            .then(() => setIsPlaying(true))
            .catch(() => undefined);
        },
      ],
      [
        "pause",
        () => {
          audioRef.current?.pause();
          setIsPlaying(false);
        },
      ],
      ["previoustrack", () => stepAyah(-1)],
      ["nexttrack", () => stepAyah(1)],
      ["stop", () => stop()],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Some browsers do not support every action.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Ignore unsupported actions on cleanup too.
        }
      }
    };
  }, [stepAyah, stop]);

  const value = useMemo<QuranPlayerContextValue>(
    () => ({
      playingSurah,
      currentAyah,
      phase,
      isPlaying,
      isLoadingNext,
      listenMode,
      repeatMode,
      audioError,
      openSurahRequest,
      playSurah,
      playAyah,
      togglePlayPause,
      stop,
      stepAyah,
      setListenMode,
      setRepeatMode,
      requestOpenSurah,
      clearOpenSurahRequest,
    }),
    [
      audioError,
      clearOpenSurahRequest,
      currentAyah,
      isLoadingNext,
      isPlaying,
      listenMode,
      openSurahRequest,
      phase,
      playAyah,
      playSurah,
      playingSurah,
      repeatMode,
      requestOpenSurah,
      setListenMode,
      setRepeatMode,
      stepAyah,
      stop,
      togglePlayPause,
    ],
  );

  return (
    <QuranPlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        className="hidden"
        preload="auto"
        onEnded={() => {
          if (playbackRef.current.active) advancePlayback();
        }}
        onError={() => {
          if (!playbackRef.current.active) return;
          if (
            expectedSrcRef.current &&
            audioRef.current?.currentSrc !== expectedSrcRef.current
          ) {
            return;
          }
          handleAudioFailure();
        }}
      />
      <audio ref={preloadRef} className="hidden" preload="auto" muted />
      <QuranMiniPlayer />
    </QuranPlayerContext.Provider>
  );
}

/**
 * Sticky mini-player shown on every page while a surah is loaded in the
 * player, so the student can pause/skip/stop or jump back to the Quran
 * page from anywhere in the app.
 */
function QuranMiniPlayer() {
  const { t } = useI18n();
  const pathname = usePathname();
  const {
    playingSurah,
    currentAyah,
    phase,
    isPlaying,
    isLoadingNext,
    listenMode,
    repeatMode,
    togglePlayPause,
    stop,
    stepAyah,
    requestOpenSurah,
  } = useQuranPlayer();

  if (!playingSurah || currentAyah === null) return null;
  const onQuranPage = pathname === "/quran" || pathname.startsWith("/quran/");

  return (
    <>
      {/* Keep page content from hiding behind the fixed bar. The chat
          page manages its own full-height layout, so no spacer there. */}
      {pathname === "/chat" ? null : <div className="h-[4.5rem]" aria-hidden="true" />}
      <div
        className={
          pathname === "/chat"
            ? // Float above the chat input instead of covering it.
              "fixed inset-x-3 bottom-20 z-40 rounded-2xl border border-stone-200 bg-white/95 shadow-xl backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:inset-x-auto sm:end-4 sm:w-[27rem]"
            : "fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
        }
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={() => stepAyah(-1)}
            disabled={currentAyah <= 1 || isLoadingNext}
            className="btn-secondary btn-sm !px-2.5 disabled:opacity-40"
            title={t("quran.previousAyah")}
            aria-label={t("quran.previousAyah")}
          >
            <SkipBack className="flip-rtl h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            disabled={isLoadingNext}
            className="btn-primary btn-sm !px-3 disabled:opacity-60"
            title={isPlaying ? t("quran.pause") : t("quran.resume")}
            aria-label={isPlaying ? t("quran.pause") : t("quran.resume")}
          >
            {isLoadingNext ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="flip-rtl h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => stepAyah(1)}
            disabled={currentAyah >= playingSurah.numberOfAyahs || isLoadingNext}
            className="btn-secondary btn-sm !px-2.5 disabled:opacity-40"
            title={t("quran.nextAyah")}
            aria-label={t("quran.nextAyah")}
          >
            <SkipForward className="flip-rtl h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-sm font-semibold">
              {playingSurah.englishName} ·{" "}
              {t("quran.nowPlaying", {
                number: currentAyah,
                count: playingSurah.numberOfAyahs,
              })}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {phase === "urdu"
                ? t("quran.playingUrdu")
                : t("quran.playingArabic")}{" "}
              ·{" "}
              {listenMode === "arabic-urdu"
                ? t("quran.arabicUrdu")
                : t("quran.arabicOnly")}{" "}
              ·{" "}
              {repeatMode === "repeat"
                ? t("quran.repeatSurah")
                : repeatMode === "next"
                  ? t("quran.nextSurah")
                  : t("quran.stopAfterSurah")}
            </p>
          </div>
          {!onQuranPage ? (
            <Link
              href="/quran"
              onClick={() => requestOpenSurah(playingSurah.number)}
              className="btn-secondary btn-sm"
              title={t("quran.openQuran")}
            >
              <BookMarked className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("quran.openQuran")}</span>
            </Link>
          ) : null}
          <button
            type="button"
            onClick={stop}
            className="btn-secondary btn-sm"
            title={t("quran.stop")}
            aria-label={t("quran.stop")}
          >
            <Square className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("quran.stop")}</span>
          </button>
        </div>
      </div>
    </>
  );
}
