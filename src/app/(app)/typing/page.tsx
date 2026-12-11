import { redirect } from "next/navigation";
import passagesData from "@/data/typing-passages.json";
import { TypingPractice } from "@/components/typing-practice";
import { getSessionContext } from "@/lib/auth";
import type { TypingPassage, TypingResult } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TypingPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;

  const { data } = await supabase
    .from("typing_results")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  const passages = passagesData as TypingPassage[];
  const history = (data ?? []) as TypingResult[];

  return (
    <TypingPractice
      passages={passages}
      initialHistory={history}
      userId={user.id}
    />
  );
}
