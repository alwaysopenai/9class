import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Keyboard,
  Languages,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Logo } from "@/components/logo";
import { SubjectIcon } from "@/components/subject-icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { getTranslator } from "@/lib/server-i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { subjectNameKey } from "@/lib/subjects";
import { SUBJECT_ORDER } from "@/lib/constants";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: BookOpen,
    title: "landing.f1Title",
    body: "landing.f1Body",
  },
  {
    icon: Sparkles,
    title: "landing.f2Title",
    body: "landing.f2Body",
  },
  {
    icon: MessageCircle,
    title: "landing.f3Title",
    body: "landing.f3Body",
  },
  {
    icon: BookMarked,
    title: "landing.f4Title",
    body: "landing.f4Body",
  },
  {
    icon: Keyboard,
    title: "landing.f5Title",
    body: "landing.f5Body",
  },
  {
    icon: Languages,
    title: "landing.f6Title",
    body: "landing.f6Body",
  },
] as const;

export default async function LandingPage() {
  const configured = isSupabaseConfigured();

  if (configured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) redirect("/dashboard");
    } catch {
      // The landing page still renders if auth cannot be checked.
    }
  }

  const { t } = await getTranslator();

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-stone-50/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Logo subtitle={t("app.board")} href="/" />
          <div className="ms-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <LocaleSwitcher compact />
            </div>
            <ThemeToggle />
            <Link href="/login" className="btn-secondary btn-sm hidden sm:inline-flex">
              {t("auth.login")}
            </Link>
            <Link href="/signup" className="btn-primary btn-sm">
              {t("landing.ctaStart")}
            </Link>
          </div>
        </div>
      </header>

      <main>
        {!configured ? (
          <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 lg:px-8">
            <p className="notice">
              {t("errors.supabaseNotConfigured")}{" "}
              <Link href="/setup" className="link">
                {t("landing.setupLink")}
                <ArrowRight className="flip-rtl ms-1 inline h-3 w-3" />
              </Link>
            </p>
          </div>
        ) : null}

        <section className="hero-grid">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:py-24">
            <div className="animate-fade-up">
              <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {t("landing.badge")}
              </p>
              <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 dark:text-white sm:text-6xl">
                {t("landing.titleA")}{" "}
                <span className="text-emerald-600 dark:text-emerald-400">
                  {t("landing.titleB")}
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 dark:text-slate-300">
                {t("landing.description")}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="btn-primary px-5 py-3">
                  {t("landing.ctaStart")}
                  <ArrowRight className="flip-rtl h-4 w-4" />
                </Link>
                <Link href="/login" className="btn-secondary px-5 py-3">
                  {t("landing.ctaLogin")}
                </Link>
              </div>
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                {t("landing.builtFor")}
              </p>

              <dl className="mt-10 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { value: "4", label: t("landing.statSubjects") },
                  { value: "46", label: t("landing.statChapters") },
                  { value: "3", label: t("landing.statLanguages") },
                  { value: "114", label: t("landing.statQuran") },
                ].map((stat) => (
                  <div key={stat.label} className="card-muted px-3 py-3">
                    <dt className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {stat.value}
                    </dt>
                    <dd className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="animate-fade-up lg:justify-self-end">
              <div className="card relative w-full max-w-md overflow-hidden p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    {t("app.class")}
                  </p>
                  <span className="badge-emerald">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    PCTB
                  </span>
                </div>
                <div className="mt-4 space-y-2.5">
                  {SUBJECT_ORDER.map((slug) => (
                    <div
                      key={slug}
                      className="flex items-center gap-3 rounded-xl border border-stone-200/80 px-3.5 py-3 dark:border-slate-800"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        <SubjectIcon slug={slug} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {t(subjectNameKey(slug))}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {t("subjects.subtitle")}
                        </p>
                      </div>
                      <BookOpen className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[ClipboardCheck, Sparkles, MessageCircle].map((Icon, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-center rounded-lg bg-stone-100 py-2.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-center text-[10px] leading-5 text-slate-400">
                  {t("landing.museNote")}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-stone-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/40 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                {t("landing.featuresTitle")}
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-500 dark:text-slate-400">
                {t("landing.featuresSubtitle")}
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="card p-5 transition hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-900"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">
                      {t(feature.title)}
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-slate-500 dark:text-slate-400">
                      {t(feature.body)}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-emerald-950 px-6 py-10 text-white sm:px-10 sm:py-12">
              <div className="relative z-10 max-w-2xl">
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {t("landing.featuresSubtitle")}
                </h2>
                <p className="mt-3 text-sm leading-7 text-emerald-100/80">
                  {t("landing.museNote")}
                </p>
                <Link
                  href="/signup"
                  className="btn mt-6 bg-white px-5 py-3 text-emerald-900 hover:bg-emerald-50"
                >
                  {t("landing.ctaStart")}
                  <ArrowRight className="flip-rtl h-4 w-4" />
                </Link>
              </div>
              <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 py-8 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 sm:text-start lg:px-8">
          <p>{t("landing.footer")}</p>
          <p>{t("landing.builtFor")}</p>
        </div>
      </footer>
    </div>
  );
}
