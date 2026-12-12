import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BookOpen,
  ClipboardCheck,
  Database,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { AdminImport } from "@/components/admin-import";
import { Avatar } from "@/components/avatar";
import { PageHeader } from "@/components/page-header";
import { getSessionContext } from "@/lib/auth";
import { formatDate } from "@/lib/i18n";
import { getTranslator } from "@/lib/server-i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isGeminiConfigured,
  isServiceRoleConfigured,
} from "@/lib/supabase/env";
import type {
  Chapter,
  MuseReply,
  MuseRequest,
  Profile,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function configBadge(
  configured: boolean,
  labels: { on: string; off: string },
) {
  return (
    <span className={configured ? "badge-emerald" : "badge-rose"}>
      {configured ? labels.on : labels.off}
    </span>
  );
}

export default async function AdminPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { locale, t } = await getTranslator();
  if (context.profile.role !== "admin") {
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold">{t("admin.title")}</h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t("admin.notAuthorized")}
        </p>
        <Link href="/dashboard" className="btn-primary mt-5">
          {t("notfound.home")}
        </Link>
      </div>
    );
  }

  const db = createAdminClient() ?? context.supabase;
  const serviceRole = isServiceRoleConfigured();
  const gemini = isGeminiConfigured();

  const [
    usersCountResult,
    testsCountResult,
    pendingCountResult,
    repliesCountResult,
    chaptersResult,
    usersResult,
    requestsResult,
  ] = await Promise.all([
    db.from("profiles").select("id", { count: "exact", head: true }),
    db.from("tests").select("id", { count: "exact", head: true }),
    db
      .from("muse_requests")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending"),
    db.from("muse_replies").select("*", { count: "exact", head: true }),
    db
      .from("chapters")
      .select(
        "id, subject_slug, chapter_no, title, status, source_pages, summary, ai_updated_at",
      )
      .order("subject_slug")
      .order("chapter_no"),
    db
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("muse_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  let replies: MuseReply[] = [];
  if (requestsResult.data && requestsResult.data.length > 0) {
    const { data } = await db
      .from("muse_replies")
      .select("*")
      .in(
        "request_id",
        (requestsResult.data as MuseRequest[]).map((request) => request.id),
      )
      .order("created_at", { ascending: false });
    replies = (data ?? []) as MuseReply[];
  }

  const chapters = (chaptersResult.data ?? []) as Array<
    Pick<
      Chapter,
      | "id"
      | "subject_slug"
      | "chapter_no"
      | "title"
      | "status"
      | "source_pages"
      | "summary"
      | "ai_updated_at"
    >
  >;
  const loadedCount = chapters.filter(
    (chapter) => chapter.status === "loaded",
  ).length;
  const users = (usersResult.data ?? []) as Profile[];
  const requests = (requestsResult.data ?? []) as MuseRequest[];
  const replyByRequest = new Map(
    replies.map((reply) => [reply.request_id, reply]),
  );

  const stats = [
    {
      label: t("admin.usersCount"),
      value: usersCountResult.count ?? users.length,
      icon: Users,
      accent: "text-sky-600 dark:text-sky-400",
    },
    {
      label: t("admin.chaptersCount"),
      value: chapters.length,
      icon: BookOpen,
      accent: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: t("admin.testsCount"),
      value: testsCountResult.count ?? 0,
      icon: ClipboardCheck,
      accent: "text-violet-600 dark:text-violet-400",
    },
    {
      label: t("admin.pendingCount"),
      value: pendingCountResult.count ?? 0,
      icon: MessageCircle,
      accent: "text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("admin.title")}
        subtitle={t("admin.subtitle")}
        eyebrow={t("nav.admin")}
        action={
          <span className="badge-emerald">
            <ShieldCheck className="h-3.5 w-3.5" />
            {context.profile.display_name}
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="stat-card">
              <Icon className={`h-5 w-5 ${stat.accent}`} />
              <p className="stat-value mt-3">{stat.value}</p>
              <p className="stat-label">{stat.label}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <AdminImport serviceRoleConfigured={serviceRole} />

        <section className="card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="section-title">{t("admin.overview")}</h2>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {t("admin.loaded")}
              </dt>
              <dd className="font-semibold">
                {loadedCount}/{chapters.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {t("admin.serviceKey")}
              </dt>
              <dd>
                {configBadge(serviceRole, {
                  on: t("admin.configured"),
                  off: t("admin.missing"),
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {t("admin.gemini")}
              </dt>
              <dd>
                {configBadge(gemini, {
                  on: t("admin.aiOn"),
                  off: t("admin.aiOff"),
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {t("admin.adminEmail")}
              </dt>
              <dd className="max-w-[60%] truncate text-xs font-medium">
                {process.env.ADMIN_EMAIL
                  ? t("admin.configured")
                  : t("admin.missing")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {t("admin.repliesCount")}
              </dt>
              <dd className="font-semibold">{repliesCountResult.count ?? 0}</dd>
            </div>
          </dl>
          {!serviceRole ? (
            <p className="notice mt-4">{t("admin.serviceKeyMissing")}</p>
          ) : null}
          {!gemini ? (
            <p className="notice mt-3">{t("settings.aiOff")}</p>
          ) : null}
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4 dark:border-slate-800">
          <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="section-title">{t("admin.chapters")}</h2>
          <span className="badge-neutral ms-auto">{chapters.length}</span>
        </div>
        {chapters.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            {t("admin.seedNeeded")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70 text-start text-[11px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-900/50">
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("admin.chapterTitle")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("common.status")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("admin.summary")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("common.source")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-slate-800">
                {chapters.map((chapter) => (
                  <tr key={chapter.id}>
                    <td className="px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {chapter.subject_slug} · {chapter.chapter_no}
                      </p>
                      <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                        {chapter.title}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          chapter.status === "loaded"
                            ? "badge-emerald"
                            : "badge-amber"
                        }
                      >
                        {chapter.status === "loaded"
                          ? t("admin.loaded")
                          : t("admin.notLoaded")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          chapter.summary ? "badge-emerald" : "badge-neutral"
                        }
                      >
                        {chapter.summary ? t("common.yes") : t("common.no")}
                      </span>
                      {chapter.ai_updated_at ? (
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatDate(chapter.ai_updated_at, locale)}
                        </p>
                      ) : null}
                    </td>
                    <td className="max-w-[13rem] px-4 py-3">
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {chapter.source_pages ?? "—"}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4 dark:border-slate-800">
            <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2 className="section-title">{t("admin.users")}</h2>
            <span className="badge-neutral ms-auto">
              {usersCountResult.count ?? users.length}
            </span>
          </div>
          {users.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
              {t("common.none")}
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-slate-800">
              {users.map((user) => (
                <li key={user.id} className="flex items-center gap-3 px-5 py-3">
                  <Link
                    href={`/profile/${user.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                    aria-label={`${t("profile.viewProfile")}: ${user.display_name}`}
                  >
                    <Avatar
                      name={user.display_name}
                      url={user.avatar_url}
                      size={34}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {user.display_name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {user.email ?? "—"}
                      </span>
                    </span>
                  </Link>
                  <div className="shrink-0 text-end">
                    <span
                      className={
                        user.role === "admin" ? "badge-emerald" : "badge-neutral"
                      }
                    >
                      {user.role === "admin"
                        ? t("common.admin")
                        : t("common.student")}
                    </span>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {user.english_level} · {formatDate(user.created_at, locale)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4 dark:border-slate-800">
            <MessageCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="section-title">{t("admin.museQueue")}</h2>
            <span className="badge-amber ms-auto">
              {pendingCountResult.count ?? 0}
            </span>
          </div>

          {requests.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
              {t("admin.noPending")}
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-slate-800">
              {requests.map((request) => {
                const reply = replyByRequest.get(request.id);
                return (
                  <li key={request.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t("admin.request")}
                      </p>
                      <span
                        className={reply ? "badge-emerald" : "badge-amber"}
                      >
                        {reply ? t("muse.replied") : t("muse.waiting")}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {request.prompt}
                    </p>
                    {reply ? (
                      <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs leading-5 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <span className="font-semibold">
                          {t("admin.reply")}:
                        </span>{" "}
                        {reply.content.slice(0, 240)}
                        {reply.content.length > 240 ? "…" : ""}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-stone-200 bg-stone-50/60 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/40">
            <p className="text-xs font-semibold">{t("admin.workerTitle")}</p>
            <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
              {t("admin.workerBody")}
            </p>
          </div>
        </section>
      </div>

      <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs leading-6 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Database className="me-1.5 inline h-3.5 w-3.5 align-[-2px]" />
        {t("admin.dataNote")}
      </p>
    </div>
  );
}
