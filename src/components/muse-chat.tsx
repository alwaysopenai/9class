"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Clock3,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Markdown } from "@/components/markdown";
import { useI18n } from "@/components/i18n-provider";
import { MUSE_POLL_INTERVAL, MAX_MUSE_MESSAGE } from "@/lib/constants";
import { formatDateTime } from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { ChatMessage, MuseReply, MuseRequest } from "@/lib/types";

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const map = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

function sortByCreated<T extends { created_at: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export function MuseChat({
  userId,
  initialMessages,
  initialRequests,
  initialReplies,
}: {
  userId: string;
  initialMessages: ChatMessage[];
  initialRequests: MuseRequest[];
  initialReplies: MuseReply[];
}) {
  const { locale, t } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>(
    sortByCreated(initialMessages),
  );
  const [requests, setRequests] = useState<MuseRequest[]>(initialRequests);
  const [replies, setReplies] = useState<MuseReply[]>(initialReplies);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // WhatsApp-style composer: the typing box grows with the text (up to
  // about 5 lines, then scrolls inside).
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }, [input]);

  const requestByMessage = useMemo(
    () => new Map(requests.map((request) => [request.message_id, request])),
    [requests],
  );
  const replyByRequest = useMemo(
    () => new Map(replies.map((reply) => [reply.request_id, reply])),
    [replies],
  );
  const pendingCount = requests.filter(
    (request) => !replyByRequest.has(request.id),
  ).length;
  const hasReplies = replies.length > 0;

  const reload = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const supabase = getBrowserSupabase();
      const [messagesResult, requestsResult] = await Promise.all([
        supabase
          .from("chat_messages")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true })
          .limit(200),
        supabase
          .from("muse_requests")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true })
          .limit(200),
      ]);
      if (messagesResult.error || requestsResult.error) {
        setLoadError(t("muse.loadFailed"));
        return;
      }
      const nextMessages = (messagesResult.data ?? []) as ChatMessage[];
      const nextRequests = (requestsResult.data ?? []) as MuseRequest[];
      const ids = nextRequests.map((request) => request.id);
      let nextReplies: MuseReply[] = [];
      if (ids.length > 0) {
        const repliesResult = await supabase
          .from("muse_replies")
          .select("*")
          .in("request_id", ids)
          .order("created_at", { ascending: true });
        if (repliesResult.error) {
          setLoadError(t("muse.loadFailed"));
          return;
        }
        nextReplies = (repliesResult.data ?? []) as MuseReply[];
      }
      setMessages((current) => sortByCreated(mergeById(current, nextMessages)));
      setRequests(nextRequests);
      setReplies(nextReplies);
      setLoadError("");
    } catch {
      setLoadError(t("errors.network"));
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, [t, userId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, MUSE_POLL_INTERVAL);

    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, replies]);

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!message || sending) return;
    setError("");
    if (message.length > MAX_MUSE_MESSAGE) {
      setError(t("muse.messageTooLong"));
      return;
    }
    setSending(true);
    try {
      const response = await fetch("/api/muse/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        message?: ChatMessage;
        request?: MuseRequest;
      };
      if (!response.ok || !payload.message || !payload.request) {
        setError(
          response.status === 429
            ? t("errors.rateLimited")
            : t("muse.sendFailed"),
        );
        return;
      }
      setMessages((current) => sortByCreated([...current, payload.message!]));
      setRequests((current) => [...current, payload.request!]);
      setInput("");
    } catch {
      setError(t("errors.network"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* No page heading or banner rows: the conversation fills the
          window like WhatsApp. Status and refresh live in the chat
          header below. */}
      {loadError ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {loadError}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 border-b border-stone-200 px-5 py-3.5 dark:border-slate-800">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <MessageCircle className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-semibold">
                {t("muse.title")}
                {pendingCount > 0 ? (
                  <span className="badge-amber">
                    {t("muse.pendingCount", { count: pendingCount })}
                  </span>
                ) : null}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-slate-400">
                {hasReplies ? (
                  <Wifi className="h-3 w-3 text-emerald-500" />
                ) : (
                  <WifiOff className="h-3 w-3 text-amber-500" />
                )}
                {hasReplies ? t("muse.onlineTitle") : t("muse.offlineTitle")}
                {" · "}
                {t("muse.systemNotice")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => reload(true)}
              disabled={refreshing}
              className="btn-ghost h-8 w-8 shrink-0 !p-0"
              aria-label={t("common.refresh")}
              title={t("common.refresh")}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-stone-50/60 px-4 py-5 dark:bg-slate-950/30 sm:px-5"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <div className="flex h-full min-h-[20rem] flex-col items-center justify-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold">
                  {t("muse.emptyTitle")}
                </h2>
                <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("muse.emptyBody")}
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const request = requestByMessage.get(message.id);
                const reply = request ? replyByRequest.get(request.id) : undefined;
                const isUser = message.role === "user";
                return (
                  <div key={message.id} className="space-y-2.5">
                    <div
                      className={`flex ${
                        isUser ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                          isUser
                            ? "rounded-br-md bg-emerald-600 text-white"
                            : "rounded-bl-md bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {isUser ? (
                          <p className="whitespace-pre-wrap text-sm leading-6">
                            {message.content}
                          </p>
                        ) : (
                          <Markdown className="!text-sm">
                            {message.content}
                          </Markdown>
                        )}
                        <p
                          className={`mt-1.5 text-[10px] ${
                            isUser
                              ? "text-emerald-100/80"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {formatDateTime(message.created_at, locale)}
                        </p>
                      </div>
                    </div>

                    {request && !reply ? (
                      <div className="flex items-center justify-end gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                        <Clock3 className="h-3 w-3" />
                        {t("muse.waiting")}
                      </div>
                    ) : null}

                    {reply ? (
                      <div className="flex justify-start">
                        <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-emerald-100 bg-white px-4 py-3 shadow-sm dark:border-emerald-900 dark:bg-slate-900">
                          <div className="mb-1.5 flex items-center justify-between gap-3">
                            <span className="badge-emerald">
                              <ShieldCheck className="h-3 w-3" />
                              {t("muse.replied")}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatDateTime(reply.created_at, locale)}
                            </span>
                          </div>
                          <Markdown className="!text-sm">{reply.content}</Markdown>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}

            {messages.length > 0 && pendingCount > 0 ? (
              <p className="rounded-xl border border-dashed border-stone-300 px-3.5 py-3 text-center text-xs leading-5 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t("muse.honestNoReply")}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={send}
            className="border-t border-stone-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
          >
            {error ? <p className="notice-danger mb-3">{error}</p> : null}
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                className="input max-h-[7.5rem] min-h-[2.75rem] flex-1 resize-none overflow-y-auto rounded-3xl py-2.5 text-sm"
                rows={1}
                value={input}
                onChange={(event) =>
                  setInput(event.target.value.slice(0, MAX_MUSE_MESSAGE))
                }
                placeholder={t("muse.placeholder")}
                maxLength={MAX_MUSE_MESSAGE}
                disabled={sending}
              />
              <button
                type="submit"
                className="btn-primary h-[46px] shrink-0"
                disabled={sending || !input.trim()}
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="flip-rtl h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {sending ? t("muse.sending") : t("muse.send")}
                </span>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-400 dark:text-slate-500">
              <span>{t("muse.pollNote")}</span>
              {input.length > MAX_MUSE_MESSAGE - 200 ? (
                <span>
                  {input.length}/{MAX_MUSE_MESSAGE}
                </span>
              ) : null}
            </div>
          </form>
        </section>

        <aside className="hidden min-h-0 space-y-4 overflow-y-auto border-s border-stone-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 xl:block">
          <section className="card p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Clock3 className="h-[18px] w-[18px]" />
            </div>
            <h2 className="mt-3 text-sm font-semibold">
              {t("muse.docsTitle")}
            </h2>
            <p className="mt-1.5 text-xs leading-6 text-slate-500 dark:text-slate-400">
              {t("muse.docsBody")}
            </p>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold">{t("muse.queuedNote")}</h2>
            <dl className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("muse.requests")}
                </dt>
                <dd className="mt-0.5 text-xl font-semibold">{requests.length}</dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("common.waiting")}
                </dt>
                <dd className="mt-0.5 text-xl font-semibold">{pendingCount}</dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("muse.replies")}
                </dt>
                <dd className="mt-0.5 text-xl font-semibold">{replies.length}</dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("common.status")}
                </dt>
                <dd className="mt-1 text-xs font-semibold">
                  {hasReplies ? t("muse.replied") : t("common.waiting")}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              {t("landing.f3Body")}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
