"use client";

import { Sparkles, X } from "lucide-react";
import { STUDY_PROMPTS, type StudyPrompt } from "@/data/study-prompts";
import { useI18n } from "@/components/i18n-provider";

export interface PromptTrigger {
  start: number;
  end: number;
  query: string;
}

/**
 * Finds a slash command immediately left of the cursor. "/" at the start of a
 * word opens the four-prompt picker; slashes inside words (and/or) do not.
 */
export function getPromptTrigger(
  value: string,
  cursor: number,
): PromptTrigger | null {
  const safeCursor = Math.max(0, Math.min(cursor, value.length));
  const before = value.slice(0, safeCursor);
  const match = before.match(/(?:^|\s)\/([^\s/]*)$/);
  if (!match) return null;
  const token = match[0].trimStart();
  return {
    start: before.length - token.length,
    end: safeCursor,
    query: match[1] ?? "",
  };
}

export function applyPrompt(
  value: string,
  cursor: number,
  prompt: StudyPrompt,
): { value: string; cursor: number } {
  const trigger = getPromptTrigger(value, cursor);
  const start = trigger ? trigger.start : cursor;
  const end = trigger ? trigger.end : cursor;
  const next = `${value.slice(0, start)}${prompt.text}${value.slice(end)}`;
  return { value: next, cursor: start + prompt.text.length };
}

export function PromptPicker({
  query,
  onSelect,
  onClose,
}: {
  query: string;
  onSelect: (prompt: StudyPrompt) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const filtered = query
    ? STUDY_PROMPTS.filter((prompt) =>
        `${prompt.name} ${prompt.tip}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
    : STUDY_PROMPTS;
  const prompts = filtered.length > 0 ? filtered : STUDY_PROMPTS;

  return (
    <div className="absolute bottom-full inset-x-0 z-30 mb-2 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-3 py-2.5 dark:border-slate-800">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            {t("chat.promptPickerTitle")}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-slate-400">
            {t("chat.promptPickerHint")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost h-7 w-7 !p-0"
          aria-label={t("common.close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="max-h-72 overflow-y-auto p-1.5" role="listbox">
        {prompts.map((prompt) => (
          <li key={prompt.id}>
            <button
              type="button"
              role="option"
              aria-selected="false"
              onClick={() => onSelect(prompt)}
              className="w-full rounded-xl px-3 py-2.5 text-start transition hover:bg-emerald-50 focus:bg-emerald-50 focus:outline-none dark:hover:bg-emerald-950/30 dark:focus:bg-emerald-950/30"
            >
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                {prompt.name}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">
                {prompt.tip}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
