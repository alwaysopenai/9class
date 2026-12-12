import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Mail,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { Avatar } from "@/components/avatar";
import { EmailViewerToggle } from "@/components/email-viewer-toggle";
import { getSessionContext } from "@/lib/auth";
import { CHAT_ONLINE_WINDOW_MS, SUBJECT_ACCENTS, SUBJECT_ORDER } from "@/lib/constants";
import { formatDate, type Locale } from "@/lib/i18n";
import { getTranslator } from "@/lib/server-i18n";
import { subjectNameKey } from "@/lib/subjects";
import type { ChatProfile, PublicProfile, SubjectProgress } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingFunction(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  if (["PGRST202", "PGRST205", "42P01", "42883"].includes(error.code ?? "")) {
    return true;
  }
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

interface ProfileView {
  id: string;
  display_name: string;
  avatar_url: string | null;
  last_seen_at: string | null;
  english_level: string | null;
  role: "student" | "admin" | null;
  created_at: string | null;
  email: string | null;
  is_email_viewer: boolean;
  progress: SubjectProgress[] | null;
  /** True when the get_public_profile RPC answered (SQL has been run). */
  full: boolean;
}

function timeOfDay(value: string, locale: Locale): string {
  return new Date(value).toLocaleTimeString(
    locale === "ur" ? "ur-PK" : "en-PK",
    { hour: "2-digit", minute: "2-digit", hour12: true },
  );
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { locale, t } = await getTranslator();
  const { id } = await params;
  const viewer = context.profile;
  const isAdmin = viewer.role === "admin";
  const isSelf = viewer.id === id;

  let profile: ProfileView | null = null;

  if (UUID_RE.test(id)) {
    const { data, error } = await context.supabase.rpc("get_public_profile", {
      p_id: id,
    });
    if (!error) {
      const row = (data as PublicProfile[] | null)?.[0];
      if (row) {
        profile = {
          id: row.id,
          display_name: row.display_name,
          avatar_url: row.avatar_url,
          last_seen_at: row.last_seen_at,
          english_level: row.english_level,
          role: row.role,
          created_at: row.created_at,
          // The database only fills this for the admin, admin-allowed
          // viewers, or the student themself. Everyone else gets null.
          email: row.email,
          is_email_viewer: row.is_email_viewer,
          progress: Array.isArray(row.progress) ? row.progress : [],
          full: true,
        };
      }
    } else if (isMissingFunction(error)) {
      // The profile SQL has not been run yet. Degrade gracefully:
      // basic info from the classmate directory, and for the admin or
      // the student themself the row can be read directly (RLS allows
      // both). Email is never shown to anyone else in this mode either.
      if (isAdmin || isSelf) {
        const { data: row } = await context.supabase
          .from("profiles")
          .select(
            "id, display_name, avatar_url, last_seen_at, english_level, role, created_at, email",
          )
          .eq("id", id)
          .maybeSingle();
        if (row) {
          profile = {
            id: row.id,
            display_name: row.display_name,
            avatar_url: row.avatar_url,
            last_seen_at: row.last_seen_at,
            english_level: row.english_level,
            role: row.role,
            created_at: row.created_at,
            email: row.email,
            is_email_viewer: false,
            progress: null,
            full: false,
          };
        }
      }
      if (!profile) {
        const { data: directory } =
          await context.supabase.rpc("list_chat_profiles");
        const peer = ((directory ?? []) as ChatProfile[]).find(
          (entry) => entry.id === id,
        );
        if (peer) {
          profile = {
            id: peer.id,
            display_name: peer.display_name,
            avatar_url: peer.avatar_url,
            last_seen_at: peer.last_seen_at,
            english_level: null,
            role: null,
            created_at: null,
            email: null,
            is_email_viewer: false,
            progress: null,
            full: false,
          };
        }
      }
    }
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/chat"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
          <ArrowLeft className="h-4 w-4 flip-rtl" />
          {t("profile.backToChat")}
        </Link>
        <div className="card px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {t("profile.notFound")}
          </p>
        </div>
      </div>
    );
  }

  const online =
    profile.last_seen_at !== null &&
    Date.now() - new Date(profile.last_seen_at).getTime() <
      CHAT_ONLINE_WINDOW_MS;

  const lastSeen = (() => {
    if (online) return t("chat.online");
    if (!profile.last_seen_at) return t("chat.offline");
    const date = new Date(profile.last_seen_at);
    const today = new Date();
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    const time = timeOfDay(profile.last_seen_at, locale);
    return t("chat.lastSeen", {
      time: sameDay ? time : `${formatDate(date, locale)}, ${time}`,
    });
  })();

  const progress = profile.progress
    ? [...profile.progress].sort(
        (a, b) =>
          SUBJECT_ORDER.indexOf(
            a.subject_slug as (typeof SUBJECT_ORDER)[number],
          ) -
          SUBJECT_ORDER.indexOf(
            b.subject_slug as (typeof SUBJECT_ORDER)[number],
          ),
      )
    : null;
  const totalDone = progress?.reduce((sum, row) => sum + row.completed, 0) ?? 0;
  const totalChapters = progress?.reduce((sum, row) => sum + row.total, 0) ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        href="/chat"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
      >
        <ArrowLeft className="h-4 w-4 flip-rtl" />
        {t("profile.backToChat")}
      </Link>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="relative">
            <Avatar
              name={profile.display_name}
              url={profile.avatar_url}
              size={76}
            />
            {online ? (
              <span className="absolute bottom-1 end-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
            ) : null}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {profile.display_name}
            </h1>
            <p
              className={`mt-0.5 text-sm ${
                online
                  ? "font-medium text-emerald-600 dark:text-emerald-400"
                  : "text-slate-400"
              }`}
            >
              {lastSeen}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {profile.role ? (
                <span
                  className={
                    profile.role === "admin" ? "badge-emerald" : "badge-neutral"
                  }
                >
                  {profile.role === "admin" ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : null}
                  {profile.role === "admin"
                    ? t("common.admin")
                    : t("common.student")}
                </span>
              ) : null}
              {profile.english_level ? (
                <span className="badge-neutral">
                  <GraduationCap className="h-3.5 w-3.5" />
                  {t("profile.englishLevel")} · {profile.english_level}
                </span>
              ) : null}
              {profile.created_at ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {t("profile.joined", {
                    date: formatDate(profile.created_at, locale),
                  })}
                </span>
              ) : null}
            </div>
          </div>
          {!isSelf ? (
            <Link href="/chat?tab=friends" className="btn-primary shrink-0">
              <MessageCircle className="h-4 w-4" />
              {t("profile.message")}
            </Link>
          ) : null}
        </div>

        {profile.email ? (
          <div className="mt-5 border-t border-stone-100 pt-4 dark:border-slate-800">
            <p className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                {t("profile.email")}:
              </span>
              <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                {profile.email}
              </span>
            </p>
            <p className="mt-1.5 text-[11px] leading-5 text-slate-400">
              {t("profile.emailNote")}
            </p>
          </div>
        ) : null}
      </section>

      {progress ? (
        <section className="card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <BookOpen className="h-4 w-4" />
            </span>
            <h2 className="section-title">{t("profile.progress")}</h2>
            <span className="badge-neutral ms-auto">
              {t("profile.chaptersDone", {
                done: totalDone,
                total: totalChapters,
              })}
            </span>
          </div>
          {totalChapters === 0 || totalDone === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              {t("profile.noProgress")}
            </p>
          ) : null}
          <div className="mt-4 space-y-4">
            {progress.map((row) => {
              const accent =
                SUBJECT_ACCENTS[row.subject_slug] ?? SUBJECT_ACCENTS.physics;
              const percent = row.total
                ? Math.round((row.completed / row.total) * 100)
                : 0;
              return (
                <div key={row.subject_slug}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${accent.badge}`}
                    >
                      {t(subjectNameKey(row.subject_slug))}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t("profile.chaptersDone", {
                        done: row.completed,
                        total: row.total,
                      })}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {isAdmin && !isSelf && profile.full ? (
        <EmailViewerToggle
          userId={profile.id}
          adminId={viewer.id}
          initialAllowed={profile.is_email_viewer}
        />
      ) : null}

      {isAdmin && !profile.full ? (
        <p className="notice">{t("profile.setupNeeded")}</p>
      ) : null}
    </div>
  );
}
