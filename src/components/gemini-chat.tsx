"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCheck,
  ExternalLink,
  FileCheck2,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "@/components/i18n-provider";
import { Markdown } from "@/components/markdown";
import { PromptPicker, applyPrompt, getPromptTrigger } from "@/components/prompt-picker";
import type { StudyPrompt } from "@/data/study-prompts";
import { MAX_GEMINI_CHAT_MESSAGE } from "@/lib/constants";
import { formatDateTime } from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type {
  ChapterOption,
  GeminiChat,
  GeminiMessage,
} from "@/lib/types";

export function GeminiChatPanel({
  userId,
  englishLevel,
  initialChats,
  chapters,
  configured,
  ready,
  initialPage,
}: {
  userId: string;
  englishLevel: string;
  initialChats: GeminiChat[];
  chapters: ChapterOption[];
  configured: boolean;
  ready: boolean;
  initialPage?: { subject: string; printedPage: number } | null;
}) {
  const { locale, t } = useI18n();
  const [chats, setChats] = useState<GeminiChat[]>(() =>
    [...initialChats].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    ),
  );
  // Arriving with a book page starts a fresh chat with that page attached.
  const [activeId, setActiveId] = useState<string | null>(
    initialPage ? null : (initialChats[0]?.id ?? null),
  );
  const [messages, setMessages] = useState<GeminiMessage[]>([]);
  const [chapterId, setChapterId] = useState(
    initialPage ? "" : (initialChats[0]?.chapter_id ?? ""),
  );
  const [pageContext, setPageContext] = useState<{
    subject: string;
    printedPage: number;
  } | null>(initialPage ?? null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [testLoading, setTestLoading] = useState(false);
  const [testId, setTestId] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptQuery, setPromptQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const manualPrompt = useRef(false);
  const activeIdRef = useRef<string | null>(activeId);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // WhatsApp-style composer: the typing box grows with the text (up to
  // about 5 lines, then scrolls inside).
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }, [input]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === activeId) ?? null,
    [activeId, chats],
  );

  const loadMessages = useCallback(
    async (chatId: string) => {
      setLoading(true);
      try {
        const supabase = getBrowserSupabase();
        const { data, error: loadError } = await supabase
          .from("gemini_messages")
          .select("*")
          .eq("chat_id", chatId)
          .order("created_at", { ascending: false })
          .limit(300);
        if (activeIdRef.current !== chatId) return;
        if (loadError) {
          setError(t("chat.geminiFailed"));
          return;
        }
        setMessages(((data ?? []) as GeminiMessage[]).slice().reverse());
        setError("");
      } catch {
        setError(t("errors.network"));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (!ready || !activeId) {
      setMessages([]);
      return;
    }
    void loadMessages(activeId);
  }, [activeId, loadMessages, ready]);

  const refreshChats = useCallback(
    async (selectId?: string) => {
      try {
        const supabase = getBrowserSupabase();
        const { data } = await supabase
          .from("gemini_chats")
          .select("*")
          .eq("user_id", userId)
          .order("updated_at", { ascending: false })
          .limit(60);
        const rows = (data ?? []) as GeminiChat[];
        setChats(rows);
        if (selectId) {
          activeIdRef.current = selectId;
          setActiveId(selectId);
        }
      } catch {
        // Keep the current list; sending already shows a real error.
      }
    },
    [userId],
  );

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, sending]);

  function openChat(chat: GeminiChat) {
    activeIdRef.current = chat.id;
    setActiveId(chat.id);
    setChapterId(chat.chapter_id ?? "");
    setPageContext(null);
    setError("");
    setNotice("");
    setTestId("");
  }

  function newChat() {
    setActiveId(null);
    setMessages([]);
    setChapterId("");
    setPageContext(null);
    setError("");
    setNotice("");
    setTestId("");
    setInput("");
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  async function deleteChat(chat: GeminiChat) {
    if (!window.confirm(t("chat.deleteChatConfirm"))) return;
    try {
      const supabase = getBrowserSupabase();
      const { error: deleteError } = await supabase
        .from("gemini_chats")
        .delete()
        .eq("id", chat.id)
        .eq("user_id", userId);
      if (deleteError) {
        setError(t("chat.geminiFailed"));
        return;
      }
      setChats((current) => current.filter((item) => item.id !== chat.id));
      if (activeId === chat.id) newChat();
      setNotice(t("chat.chatDeleted"));
    } catch {
      setError(t("errors.network"));
    }
  }

  function changeInput(value: string, position: number) {
    setInput(value);
    setCursor(position);
    const trigger = getPromptTrigger(value, position);
    if (trigger) {
      manualPrompt.current = false;
      setPromptOpen(true);
      setPromptQuery(trigger.query);
    } else if (!manualPrompt.current) {
      setPromptOpen(false);
      setPromptQuery("");
    }
  }

  function choosePrompt(prompt: StudyPrompt) {
    const applied = applyPrompt(input, cursor, prompt);
    setInput(applied.value);
    setCursor(applied.cursor);
    setPromptOpen(false);
    setPromptQuery("");
    manualPrompt.current = false;
    setNotice(t("chat.promptInserted"));
    window.setTimeout(() => {
      const node = textareaRef.current;
      if (node) {
        node.focus();
        node.setSelectionRange(applied.cursor, applied.cursor);
      }
    }, 0);
  }

  async function send() {
    if (!configured) {
      setError(t("chat.geminiNoKey"));
      return;
    }
    if (!ready) {
      setError(t("chat.migrationMissing"));
      return;
    }
    const question = input.trim();
    if (question.length < 2 || sending) return;
    if (question.length > MAX_GEMINI_CHAT_MESSAGE) {
      setError(t("chat.messageTooLong"));
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimistic: GeminiMessage = {
      id: tempId,
      chat_id: activeId ?? "pending",
      role: "user",
      content: question,
      metadata: null,
      created_at: new Date().toISOString(),
    };
    setMessages((current) => [...current, optimistic]);
    setInput("");
    setCursor(0);
    setPromptOpen(false);
    setSending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat: true,
          chatId: activeId,
          chapterId: chapterId || null,
          page: pageContext,
          question,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        answer?: string;
        chatId?: string;
        saved?: boolean;
        error?: string;
        code?: string;
      };

      if (payload.chatId) {
        activeIdRef.current = payload.chatId;
        setActiveId(payload.chatId);
        await refreshChats(payload.chatId);
        await loadMessages(payload.chatId);
      } else {
        setMessages((current) => current.filter((item) => item.id !== tempId));
      }

      if (!response.ok || !payload.answer) {
        if (response.status === 429) setError(t("errors.rateLimited"));
        else if (response.status === 503) {
          setError(
            payload.code === "gemini_not_configured"
              ? t("chat.geminiNoKey")
              : t("chat.migrationMissing"),
          );
        } else if (response.status === 401) {
          setError(t("errors.unauthorized"));
        } else {
          setError(t("chat.geminiFailed"));
        }
        return;
      }

      if (payload.saved === false) {
        const savedAnswer: GeminiMessage = {
          id: `answer-${Date.now()}`,
          chat_id: payload.chatId ?? activeId ?? "pending",
          role: "assistant",
          content: payload.answer,
          metadata: null,
          created_at: new Date().toISOString(),
        };
        setMessages((current) => [...current, savedAnswer]);
        setError(t("chat.geminiNotSaved"));
      } else {
        setNotice(t("chat.savedBadge"));
      }
    } catch {
      setMessages((current) => current.filter((item) => item.id !== tempId));
      setInput(question);
      setError(t("errors.network"));
    } finally {
      setSending(false);
    }
  }

  async function generateTest() {
    if (!chapterId || testLoading) return;
    setTestLoading(true);
    setTestId("");
    setError("");
    try {
      const response = await fetch("/api/tests/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        testId?: string;
        code?: string;
      };
      if (!response.ok || !payload.testId) {
        if (response.status === 503) setError(t("errors.aiNotConfigured"));
        else if (response.status === 429) setError(t("errors.rateLimited"));
        else setError(t("errors.aiFailed"));
        return;
      }
      setTestId(payload.testId);
      setNotice(t("chat.testGenerated"));
    } catch {
      setError(t("errors.network"));
    } finally {
      setTestLoading(false);
    }
  }

  const activeChapter = chapters.find((chapter) => chapter.id === chapterId);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* No page heading or footer note: the conversation fills the
          window like WhatsApp. Saved badge lives in the list footer. */}
      <div className="flex min-h-0 flex-1 flex-col">
      {!ready ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {t("chat.migrationMissing")}
        </p>
      ) : null}

      {!configured ? (
        <div className="card border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900 dark:bg-amber-950/20">
          <p className="flex items-start gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {t("chat.geminiNoKeyTitle")}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-amber-800 dark:text-amber-300">
            {t("chat.geminiNoKey")}
          </p>
          <p className="mt-2 text-xs text-amber-700/80 dark:text-amber-400/80">
            {t("settings.aiOff")}
          </p>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[17rem_1fr]">
        <aside
          className={`flex h-full min-h-0 flex-col overflow-hidden border-e border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${
            activeId ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-stone-200 px-3 py-2.5 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {t("chat.geminiChats")}
            </p>
            <button
              type="button"
              onClick={newChat}
              className="btn-ghost h-8 w-8 !p-0"
              aria-label={t("chat.newChat")}
              title={t("chat.newChat")}
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {chats.length === 0 ? (
              <p className="px-2 py-4 text-xs leading-5 text-slate-400">
                {t("chat.geminiEmptyList")}
              </p>
            ) : (
              <ul className="space-y-1">
                {chats.map((chat) => (
                  <li key={chat.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => openChat(chat)}
                      className={`w-full rounded-xl px-2.5 py-2 text-start transition ${
                        activeId === chat.id
                          ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                          : "hover:bg-stone-50 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <span className="block truncate pe-6 text-sm font-medium">
                        {chat.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-400">
                        {formatDateTime(chat.updated_at, locale)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteChat(chat)}
                      className="absolute end-1 top-1 hidden h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:flex dark:hover:bg-rose-950/30"
                      aria-label={t("chat.deleteChat")}
                      title={t("chat.deleteChat")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-stone-200 px-3 py-2.5 dark:border-slate-800">
            <p className="text-[11px] leading-4 text-slate-400">
              {t("chat.savedBadge")} · {englishLevel}
            </p>
          </div>
        </aside>

        <section
          className={`flex h-full min-h-0 flex-col overflow-hidden bg-white dark:bg-slate-900 ${
            activeId ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 px-4 py-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="btn-ghost h-8 w-8 !p-0 lg:hidden"
              aria-label={t("common.back")}
            >
              <ArrowLeft className="h-4 w-4 flip-rtl" />
            </button>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {activeChat?.title ?? t("chat.geminiTitle")}
              </h2>
              <p className="truncate text-xs text-slate-400">
                {t("chat.savedBadge")} · {t("settings.level")} {englishLevel}
              </p>
            </div>
            <label className="sr-only" htmlFor="gemini-chapter">
              {t("chat.chapterContext")}
            </label>
            <select
              id="gemini-chapter"
              value={chapterId}
              onChange={(event) => {
                setChapterId(event.target.value);
                if (event.target.value) setPageContext(null);
              }}
              className="max-w-[15rem] rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">{t("chat.noChapter")}</option>
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {t("chat.chapterLabel", {
                    number: chapter.chapter_no,
                    title: chapter.title,
                  })}
                </option>
              ))}
            </select>
          </div>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-stone-50/60 px-4 py-4 dark:bg-slate-950/30"
          >
            {loading ? (
              <p className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("chat.loading")}
              </p>
            ) : null}

            {!loading && messages.length === 0 ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Sparkles className="h-7 w-7" />
                </span>
                <h3 className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-100">
                  {t("chat.geminiWelcomeTitle")}
                </h3>
                <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("chat.geminiWelcomeBody")}
                </p>
              </div>
            ) : null}

            {messages.map((message) => {
              const mine = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex ${mine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[76%] ${
                      mine
                        ? "rounded-br-md bg-emerald-600 text-white"
                        : "rounded-bl-md border border-stone-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {mine ? (
                      <p className="whitespace-pre-wrap break-words" dir="auto">
                        {message.content}
                      </p>
                    ) : (
                      <div className="prose-sm max-w-none" dir="auto">
                        <Markdown>{message.content}</Markdown>
                      </div>
                    )}
                    <p
                      className={`mt-1.5 flex items-center justify-end gap-1 text-[10px] ${
                        mine ? "text-emerald-100" : "text-slate-400"
                      }`}
                    >
                      {new Date(message.created_at).toLocaleTimeString(
                        locale === "ur" ? "ur-PK" : "en-PK",
                        { hour: "2-digit", minute: "2-digit", hour12: true },
                      )}
                      {!mine && message.id.startsWith("answer-") ? (
                        <AlertCircle className="h-3 w-3" />
                      ) : null}
                    </p>
                  </div>
                </div>
              );
            })}

            {sending ? (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t("chat.geminiThinking")}
                </div>
              </div>
            ) : null}
          </div>

          {error ? (
            <p className="notice-danger mx-4 mt-3 flex items-start gap-2 text-xs">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="mx-4 mt-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCheck className="h-3.5 w-3.5" />
              {notice}
              {testId ? (
                <Link
                  href={`/tests/${testId}`}
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  {t("chat.openTest")}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              ) : null}
            </p>
          ) : null}

          <div className="border-t border-stone-200 px-3 py-3 dark:border-slate-800">
            {pageContext ? (
              <div className="mb-2 flex items-center gap-2">
                <span className="badge-emerald inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" />
                  Physics · Page {pageContext.printedPage}
                </span>
                <span className="text-[11px] text-slate-400">
                  Gemini will answer only from this page.
                </span>
                <button
                  type="button"
                  onClick={() => setPageContext(null)}
                  className="btn-ghost h-6 w-6 !p-0"
                  aria-label="Remove page"
                  title="Remove page"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  manualPrompt.current = true;
                  setPromptOpen(true);
                  setPromptQuery("");
                  textareaRef.current?.focus();
                }}
                className="btn-ghost h-8 gap-1.5 px-2 text-xs"
                title={t("chat.insertPrompt")}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t("chat.prompts")}
              </button>
              <Link
                href="/prompts"
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                {t("chat.openPrompts")}
              </Link>
              {activeChapter ? (
                <button
                  type="button"
                  onClick={() => void generateTest()}
                  disabled={testLoading || !configured}
                  className="btn-ghost ms-auto h-8 gap-1.5 px-2 text-xs disabled:opacity-50"
                  title={t("chat.startTestHint")}
                >
                  {testLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileCheck2 className="h-3.5 w-3.5" />
                  )}
                  {t("chat.startSavedTest")}
                </button>
              ) : null}
            </div>

            <div className="relative">
              {promptOpen ? (
                <PromptPicker
                  query={promptQuery}
                  onSelect={choosePrompt}
                  onClose={() => {
                    setPromptOpen(false);
                    manualPrompt.current = false;
                  }}
                />
              ) : null}
              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) =>
                    changeInput(
                      event.target.value,
                      event.target.selectionStart ?? event.target.value.length,
                    )
                  }
                  onSelect={(event) =>
                    setCursor(event.currentTarget.selectionStart ?? 0)
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                    if (event.key === "Escape") {
                      setPromptOpen(false);
                      manualPrompt.current = false;
                    }
                  }}
                  rows={1}
                  maxLength={MAX_GEMINI_CHAT_MESSAGE}
                  placeholder={t("chat.geminiPlaceholder")}
                  className="input max-h-[7.5rem] min-h-[2.75rem] flex-1 resize-none overflow-y-auto rounded-3xl py-2.5 text-sm"
                  dir="auto"
                  disabled={!ready}
                />
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={sending || !input.trim() || !configured || !ready}
                  className="btn-primary h-11 w-11 shrink-0 rounded-full !p-0"
                  aria-label={t("chat.askGemini")}
                  title={t("chat.askGemini")}
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 flip-rtl" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>{t("chat.promptPickerHint")}</span>
                {input.length > MAX_GEMINI_CHAT_MESSAGE - 200 ? (
                  <span>
                    {input.length}/{MAX_GEMINI_CHAT_MESSAGE}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        </section>
      </div>

      </div>
    </div>
  );
}
