import Link from "next/link";
import { getTranslator } from "@/lib/server-i18n";

export default async function NotFound() {
  const { t } = await getTranslator();
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="text-center">
        <p className="text-7xl font-bold tracking-tighter text-emerald-200 dark:text-emerald-900">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          {t("notfound.title")}
        </h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t("notfound.body")}
        </p>
        <Link href="/dashboard" className="btn-primary mt-6">
          {t("notfound.home")}
        </Link>
      </div>
    </main>
  );
}
