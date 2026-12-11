import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslator } from "@/lib/server-i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function SetupPage() {
  if (isSupabaseConfigured()) {
    redirect("/");
  }

  const { t } = await getTranslator();

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">
        {t("setup.eyebrow")}
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">
        {t("setup.title")}
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-400">
        {t("setup.body")}
      </p>

      <ol className="mt-8 space-y-5">
        <li className="card p-5">
          <h2 className="font-semibold">{t("setup.step1Title")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {t("setup.step1Body")}
          </p>
        </li>
        <li className="card p-5">
          <h2 className="font-semibold">{t("setup.step2Title")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {t("setup.step2Body")}
          </p>
        </li>
        <li className="card p-5">
          <h2 className="font-semibold">{t("setup.step3Title")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {t("setup.step3Body")}
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-6 text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # server only
GEMINI_API_KEY=...              # for real AI features
ADMIN_EMAIL=your-email@example.com
NEXT_PUBLIC_SITE_URL=http://localhost:3000`}
          </pre>
        </li>
        <li className="card p-5">
          <h2 className="font-semibold">{t("setup.step4Title")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {t("setup.step4Body")}
          </p>
        </li>
      </ol>

      <div className="mt-8 flex flex-wrap gap-3">
        <a href="/" className="btn-primary">
          {t("setup.reload")}
        </a>
        <Link href="/" className="btn-secondary">
          {t("setup.home")}
        </Link>
      </div>
    </main>
  );
}
