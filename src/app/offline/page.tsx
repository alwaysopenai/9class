import { WifiOff } from "lucide-react";
import { Logo } from "@/components/logo";
import { getTranslator } from "@/lib/server-i18n";

export default async function OfflinePage() {
  const { t } = await getTranslator();
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="flex justify-center">
          <Logo href="/" subtitle={t("app.board")} />
        </div>
        <div className="card mt-8 p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <WifiOff className="h-7 w-7" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            {t("offline.title")}
          </h1>
          <p className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">
            {t("offline.body")}
          </p>
          <a href="" className="btn-primary mt-6">
            {t("offline.retry")}
          </a>
        </div>
      </div>
    </main>
  );
}
