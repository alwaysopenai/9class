import Image from "next/image";
import type { ReactNode } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { getTranslator } from "@/lib/server-i18n";

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { t } = await getTranslator();

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-slate-950 lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="hero-grid relative hidden overflow-hidden bg-emerald-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <Image
              src="/icon-192.png"
              width={44}
              height={44}
              alt=""
              className="rounded-xl"
            />
            <div>
              <p className="text-xl font-bold tracking-tight">9class</p>
              <p className="text-xs font-medium text-emerald-200/80">
                {t("app.board")}
              </p>
            </div>
          </div>

          <h1 className="mt-16 max-w-md text-4xl font-bold leading-[1.15] tracking-tight xl:text-5xl">
            {t("landing.titleA")}{" "}
            <span className="text-emerald-300">{t("landing.titleB")}</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-emerald-50/80">
            {t("landing.description")}
          </p>

          <ul className="mt-10 space-y-4 text-sm text-emerald-50/90">
            <li className="flex gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              {t("landing.f1Title")} — {t("landing.f1Body")}
            </li>
            <li className="flex gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              {t("landing.f2Title")} — {t("landing.f2Body")}
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              {t("landing.museNote")}
            </li>
          </ul>
        </div>

        <p className="relative z-10 mt-12 text-xs leading-5 text-emerald-200/70">
          {t("landing.footer")}
        </p>

        <div className="pointer-events-none absolute -bottom-24 -right-20 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 top-1/3 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl" />
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <Image
              src="/icon-192.png"
              width={34}
              height={34}
              alt=""
              className="rounded-lg"
            />
            <div>
              <p className="text-base font-bold leading-none tracking-tight">
                9class
              </p>
              <p className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {t("app.board")}
              </p>
            </div>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <LocaleSwitcher compact />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </main>

        <footer className="px-5 pb-6 text-center text-[11px] text-slate-400 sm:px-8 dark:text-slate-500">
          {t("auth.termsNote")}
        </footer>
      </div>
    </div>
  );
}
