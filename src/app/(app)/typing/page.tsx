import { redirect } from "next/navigation";
import passagesData from "@/data/typing-passages.json";
import { TypingPractice } from "@/components/typing-practice";
import { getSessionContext } from "@/lib/auth";
import { countWords } from "@/lib/i18n";
import { cleanTypingText } from "@/lib/typing-text";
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

  // Send only a short preview + counts to the browser, not all 46
  // full passage texts; the test page loads the real text itself.
  const passages = (passagesData as TypingPassage[]).map((item) => {
    const cleanText = cleanTypingText(item.text);
    return {
      id: item.id,
      subject: item.subject,
      chapter_no: item.chapter_no,
      chapter_title: item.chapter_title,
      preview:
        cleanText.length > 420 ? `${cleanText.slice(0, 420)}…` : cleanText,
      words: countWords(cleanText),
      chars: cleanText.length,
    };
  });
  const history = (data ?? []) as TypingResult[];

  return (
    <TypingPractice
      passages={passages}
      initialHistory={history}
      userId={user.id}
    />
  );
}
