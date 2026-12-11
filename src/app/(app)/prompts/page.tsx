import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { PromptLibrary } from "@/components/prompt-library";
import { getTranslator } from "@/lib/server-i18n";

export const metadata: Metadata = {
  title: "Study prompts",
  description:
    "Four copy-ready study prompts for Class 9, including the best prompt for new chapters, exam eve and tired brains.",
};

export default async function PromptsPage() {
  const { t } = await getTranslator();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("chat.promptsTitle")}
        subtitle={t("chat.promptsSubtitle")}
        eyebrow={t("nav.prompts")}
      />
      <PromptLibrary />
    </div>
  );
}
