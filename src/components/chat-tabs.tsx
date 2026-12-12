"use client";

import { MessageCircle, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { FriendsChatPanel } from "@/components/friends-chat";
import { GeminiChatPanel } from "@/components/gemini-chat";
import { MuseChat } from "@/components/muse-chat";
import type { TranslationKey } from "@/lib/i18n";
import type {
  ChapterOption,
  ChatMessage,
  ChatProfile,
  GeminiChat,
  MuseReply,
  MuseRequest,
} from "@/lib/types";

type ChatTab = "friends" | "gemini" | "muse";

interface TabDefinition {
  id: ChatTab;
  labelKey: TranslationKey;
  icon: LucideIcon;
}

const TABS: TabDefinition[] = [
  { id: "friends", labelKey: "chat.tabs.friends", icon: Users },
  { id: "gemini", labelKey: "chat.tabs.gemini", icon: Sparkles },
  { id: "muse", labelKey: "chat.tabs.muse", icon: MessageCircle },
];

export function ChatTabs({
  userId,
  displayName,
  englishLevel,
  initialDirectory,
  friendsReady,
  tenorConfigured,
  initialGeminiChats,
  geminiReady,
  geminiConfigured,
  chapters,
  initialMessages,
  initialRequests,
  initialReplies,
  initialTab,
  initialPage,
}: {
  userId: string;
  displayName: string;
  englishLevel: string;
  initialDirectory: ChatProfile[];
  friendsReady: boolean;
  tenorConfigured: boolean;
  initialGeminiChats: GeminiChat[];
  geminiReady: boolean;
  geminiConfigured: boolean;
  chapters: ChapterOption[];
  initialMessages: ChatMessage[];
  initialRequests: MuseRequest[];
  initialReplies: MuseReply[];
  initialTab?: ChatTab;
  initialPage?: { subject: string; printedPage: number } | null;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<ChatTab>(initialTab ?? "friends");
  const [friendsUnread, setFriendsUnread] = useState(0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="tablist"
        aria-label={t("nav.chat")}
        className="flex shrink-0 flex-wrap gap-1 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`chat-panel-${item.id}`}
              id={`chat-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition sm:flex-none ${
                active
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-500 hover:bg-stone-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t(item.labelKey)}
              {item.id === "friends" && friendsUnread > 0 ? (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                    active
                      ? "bg-white text-emerald-700"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {friendsUnread > 99 ? "99+" : friendsUnread}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        id="chat-panel-friends"
        role="tabpanel"
        aria-labelledby="chat-tab-friends"
        className={tab === "friends" ? "mt-3 min-h-0 flex-1" : "hidden"}
      >
        <FriendsChatPanel
          userId={userId}
          displayName={displayName}
          initialDirectory={initialDirectory}
          ready={friendsReady}
          tenorConfigured={tenorConfigured}
          active={tab === "friends"}
          onUnreadChange={setFriendsUnread}
        />
      </div>

      <div
        id="chat-panel-gemini"
        role="tabpanel"
        aria-labelledby="chat-tab-gemini"
        className={tab === "gemini" ? "mt-3 min-h-0 flex-1" : "hidden"}
      >
        <GeminiChatPanel
          userId={userId}
          englishLevel={englishLevel}
          initialChats={initialGeminiChats}
          chapters={chapters}
          configured={geminiConfigured}
          ready={geminiReady}
          initialPage={initialPage}
        />
      </div>

      <div
        id="chat-panel-muse"
        role="tabpanel"
        aria-labelledby="chat-tab-muse"
        className={tab === "muse" ? "mt-3 min-h-0 flex-1" : "hidden"}
      >
        <MuseChat
          userId={userId}
          initialMessages={initialMessages}
          initialRequests={initialRequests}
          initialReplies={initialReplies}
        />
      </div>
    </div>
  );
}
