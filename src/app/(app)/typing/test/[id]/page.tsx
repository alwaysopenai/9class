import { notFound, redirect } from "next/navigation";
import passagesData from "@/data/typing-passages.json";
import { TypingTest } from "@/components/typing-test";
import { getSessionContext } from "@/lib/auth";
import { cleanTypingText } from "@/lib/typing-text";
import type { TypingPassage } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TypingTestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await getSessionContext();
  if (!context) redirect("/login");

  const { id } = await params;
  const passages = passagesData as TypingPassage[];
  const index = passages.findIndex((item) => item.id === id);
  const passage = index >= 0 ? passages[index] : null;
  if (!passage || !cleanTypingText(passage.text)) notFound();

  const nextPassage = passages[(index + 1) % passages.length];

  // Extra text from the same subject (next chapters first) so a timed
  // test never runs out of passage before the timer stops it.
  const sameSubject = passages
    .filter((item) => item.subject === passage.subject && item.id !== passage.id)
    .sort((a, b) => a.chapter_no - b.chapter_no);
  const ordered = [
    ...sameSubject.filter((item) => item.chapter_no > passage.chapter_no),
    ...sameSubject.filter((item) => item.chapter_no <= passage.chapter_no),
  ];
  let extraText = "";
  for (const item of ordered) {
    if (extraText.length >= 8000) break;
    extraText += `${item.text} `;
  }

  return (
    <TypingTest
      passage={passage}
      extraText={extraText}
      userId={context.user.id}
      nextPassageId={nextPassage?.id ?? null}
    />
  );
}
