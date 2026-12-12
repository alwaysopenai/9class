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

  return (
    <TypingTest
      passage={passage}
      userId={context.user.id}
      nextPassageId={nextPassage?.id ?? null}
    />
  );
}
