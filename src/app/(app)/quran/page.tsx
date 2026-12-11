import { redirect } from "next/navigation";
import { QuranReader } from "@/components/quran-reader";
import { getSessionContext } from "@/lib/auth";
import type { QuranBookmark } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function QuranPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;

  const { data } = await supabase
    .from("quran_bookmarks")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const bookmarks = (data ?? []) as QuranBookmark[];

  return <QuranReader initialBookmarks={bookmarks} userId={user.id} />;
}
