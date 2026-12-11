export const LOCALE_COOKIE = "nineclass_locale";
export const THEME_COOKIE = "nineclass_theme";

export const SUBJECT_ORDER = [
  "physics",
  "chemistry",
  "biology",
  "mathematics",
] as const;

export type SubjectSlug = (typeof SUBJECT_ORDER)[number];

export const SUBJECT_ACCENTS: Record<
  string,
  { badge: string; ring: string; soft: string; text: string }
> = {
  physics: {
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    ring: "border-sky-200 dark:border-sky-900",
    soft: "bg-sky-50 dark:bg-sky-950/40",
    text: "text-sky-700 dark:text-sky-300",
  },
  chemistry: {
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    ring: "border-amber-200 dark:border-amber-900",
    soft: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
  },
  biology: {
    badge:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    ring: "border-emerald-200 dark:border-emerald-900",
    soft: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  mathematics: {
    badge:
      "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
    ring: "border-violet-200 dark:border-violet-900",
    soft: "bg-violet-50 dark:bg-violet-950/40",
    text: "text-violet-700 dark:text-violet-300",
  },
};

export const MUSE_POLL_INTERVAL = 15000;
export const MAX_MUSE_MESSAGE = 4000;
export const MAX_AI_QUESTION = 1200;
export const MAX_GEMINI_CHAT_MESSAGE = 6000;
export const MAX_FRIEND_MESSAGE = 4000;
export const CHAT_POLL_INTERVAL = 5000;
export const CHAT_ONLINE_WINDOW_MS = 2 * 60 * 1000;
export const MAX_TYPING_RESULT_WPM = 300;

export const DEFAULT_SUBJECTS = [
  { slug: "physics", name: "Physics", icon: "atom", chapter_count: 9 },
  { slug: "chemistry", name: "Chemistry", icon: "flask", chapter_count: 8 },
  { slug: "biology", name: "Biology", icon: "leaf", chapter_count: 9 },
  {
    slug: "mathematics",
    name: "Mathematics",
    icon: "calculator",
    chapter_count: 17,
  },
];
