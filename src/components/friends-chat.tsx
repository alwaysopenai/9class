"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clapperboard,
  Copy,
  FileText,
  Forward,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Square,
  Sticker,
  Trash2,
  Video,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { Avatar } from "@/components/avatar";
import { useI18n } from "@/components/i18n-provider";
import {
  PromptPicker,
  applyPrompt,
  getPromptTrigger,
} from "@/components/prompt-picker";
import { STICKER_PACKS, stickerById } from "@/data/stickers";
import type { StudyPrompt } from "@/data/study-prompts";
import {
  CHAT_ONLINE_WINDOW_MS,
  CHAT_POLL_INTERVAL,
  MAX_FRIEND_MESSAGE,
} from "@/lib/constants";
import { formatDate } from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type {
  Chat,
  ChatParticipant,
  ChatProfile,
  FriendMessage,
  FriendMessageKind,
  MessageReaction,
  MessageStatusRow,
} from "@/lib/types";

interface ChatSummary {
  chat: Chat;
  peer: ChatProfile;
  lastMessage: FriendMessage | null;
  unread: number;
  participantIds: string[];
}

interface TenorGif {
  id: string;
  title: string;
  preview: string;
  url: string;
}

interface UploadedMedia {
  path: string;
  type: string;
  name: string;
  size: number;
}

const EMOJIS = [
  "😀", "😄", "😁", "😂", "🤣", "😊", "🙂", "😉",
  "😍", "🥰", "😘", "😎", "🤓", "🧐", "🤔", "😮",
  "😢", "😭", "😤", "😡", "🙏", "👍", "👎", "👏",
  "🙌", "💪", "🤝", "✌️", "❤️", "💚", "💙", "💛",
  "🔥", "✨", "🎉", "🌟", "📚", "✏️", "💡", "🏆",
];

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function isMissingChatSchema(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const code = error.code ?? "";
  if (["PGRST202", "PGRST205", "42P01", "42883"].includes(code)) return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("could not find the table") ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

function mergeMessages(
  current: FriendMessage[],
  incoming: FriendMessage[],
): FriendMessage[] {
  const map = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) map.set(message.id, message);
  return Array.from(map.values()).sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

function dayKey(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
  return cleaned || "file";
}

function sizeLabel(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mapsLink(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}

export function FriendsChatPanel({
  userId,
  displayName,
  initialDirectory,
  ready,
  tenorConfigured,
  active,
  onUnreadChange,
}: {
  userId: string;
  displayName: string;
  initialDirectory: ChatProfile[];
  ready: boolean;
  tenorConfigured: boolean;
  active: boolean;
  onUnreadChange: (count: number) => void;
}) {
  const { locale, t } = useI18n();
  const [dbReady, setDbReady] = useState(ready);
  const [directory, setDirectory] = useState<ChatProfile[]>(() =>
    [...initialDirectory].sort((a, b) =>
      (a.display_name ?? "").localeCompare(b.display_name ?? ""),
    ),
  );
  const [summaries, setSummaries] = useState<ChatSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<FriendMessage[]>([]);
  const [statuses, setStatuses] = useState<MessageStatusRow[]>([]);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [mediaReady, setMediaReady] = useState(true);
  const [input, setInput] = useState("");
  const [cursor, setCursor] = useState(0);
  const [replyTo, setReplyTo] = useState<FriendMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [startingId, setStartingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [peopleQuery, setPeopleQuery] = useState("");
  const [serverResults, setServerResults] = useState<ChatProfile[]>([]);
  const [serverSearchFailed, setServerSearchFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [panel, setPanel] = useState<"emoji" | "stickers" | "gif" | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [stickerPackId, setStickerPackId] = useState(STICKER_PACKS[0].id);
  const [gifQuery, setGifQuery] = useState("");
  const [gifs, setGifs] = useState<TenorGif[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptQuery, setPromptQuery] = useState("");
  const [typingUser, setTypingUser] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [forwardFor, setForwardFor] = useState<FriendMessage | null>(null);
  const [forwardBusy, setForwardBusy] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const directoryRef = useRef<ChatProfile[]>(directory);
  const activeIdRef = useRef<string | null>(null);
  const activeTabRef = useRef(active);
  const signedUrlsRef = useRef<Record<string, string>>({});
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const typingChannelRef = useRef<ReturnType<
    ReturnType<typeof getBrowserSupabase>["channel"]
  > | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingAtRef = useRef(0);
  const manualPromptRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // WhatsApp-style composer: the typing box grows with the text (up to
  // about 5 lines, then scrolls inside) so the student always sees
  // everything they typed.
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }, [input]);

  useEffect(() => {
    directoryRef.current = directory;
  }, [directory]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    activeTabRef.current = active;
  }, [active]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const loadDirectory = useCallback(async () => {
    try {
      const supabase = getBrowserSupabase();
      const { data, error: directoryError } = await supabase.rpc(
        "list_chat_profiles",
      );
      if (directoryError) {
        if (isMissingChatSchema(directoryError)) {
          setDbReady(false);
          setError(t("chat.migrationMissing"));
        }
        return;
      }
      setDirectory((data ?? []) as ChatProfile[]);
    } catch {
      // Presence and the directory retry on the next poll.
    }
  }, [t]);

  const markDelivered = useCallback(async () => {
    try {
      const supabase = getBrowserSupabase();
      const { error: deliveredError } = await supabase.rpc(
        "mark_chat_delivered",
      );
      if (deliveredError) {
        if (isMissingChatSchema(deliveredError)) {
          setDbReady(false);
          setError(t("chat.migrationMissing"));
        }
        return;
      }
    } catch {
      // Polling will retry.
    }
  }, [t]);

  const refreshSummaries = useCallback(async (): Promise<ChatSummary[]> => {
    if (!dbReady) return [];
    try {
      const supabase = getBrowserSupabase();
      const { data: mine, error: mineError } = await supabase
        .from("chat_participants")
        .select("chat_id,user_id,last_read_at")
        .eq("user_id", userId);
      if (mineError) {
        if (isMissingChatSchema(mineError)) {
          setDbReady(false);
          setError(t("chat.migrationMissing"));
        }
        return [];
      }
      const myRows = (mine ?? []) as Array<
        Pick<ChatParticipant, "chat_id" | "user_id" | "last_read_at">
      >;
      const chatIds = unique(myRows.map((row) => row.chat_id));
      if (chatIds.length === 0) {
        setSummaries([]);
        onUnreadChange(0);
        return [];
      }

      const [chatsResult, participantsResult] = await Promise.all([
        supabase
          .from("chats")
          .select("*")
          .in("id", chatIds)
          .order("updated_at", { ascending: false }),
        supabase
          .from("chat_participants")
          .select("chat_id,user_id,joined_at,last_read_at")
          .in("chat_id", chatIds),
      ]);
      if (chatsResult.error || participantsResult.error) {
        return [];
      }
      const chats = (chatsResult.data ?? []) as Chat[];
      const participants = (participantsResult.data ?? []) as ChatParticipant[];
      const myRead = new Map(
        myRows.map((row) => [row.chat_id, row.last_read_at]),
      );
      const directoryMap = new Map(
        directoryRef.current.map((profile) => [profile.id, profile]),
      );

      const results = await Promise.all(
        chats.map(async (chat) => {
          const chatParticipants = participants.filter(
            (row) => row.chat_id === chat.id,
          );
          const lastRead = myRead.get(chat.id) ?? "1970-01-01T00:00:00.000Z";
          const [lastResult, unreadResult] = await Promise.all([
            supabase
              .from("friend_messages")
              .select("*")
              .eq("chat_id", chat.id)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
            supabase
              .from("friend_messages")
              .select("id", { count: "exact", head: true })
              .eq("chat_id", chat.id)
              .neq("sender_id", userId)
              .gt("created_at", lastRead),
          ]);
          const peerId =
            chatParticipants.find((row) => row.user_id !== userId)?.user_id ??
            "";
          const known = directoryMap.get(peerId);
          const peer: ChatProfile = known ?? {
            id: peerId,
            display_name: t("chat.unknownStudent"),
            avatar_url: null,
            last_seen_at: null,
          };
          return {
            chat,
            peer,
            lastMessage: (lastResult.data as FriendMessage | null) ?? null,
            unread: unreadResult.count ?? 0,
            participantIds: chatParticipants.map((row) => row.user_id),
          } satisfies ChatSummary;
        }),
      );

      results.sort((a, b) => {
        const aTime = a.lastMessage?.created_at ?? a.chat.updated_at;
        const bTime = b.lastMessage?.created_at ?? b.chat.updated_at;
        return new Date(bTime).getTime() - new Date(aTime).getTime();
      });
      const current = activeIdRef.current;
      const normalized = results.map((summary) =>
        summary.chat.id === current && activeTabRef.current
          ? { ...summary, unread: 0 }
          : summary,
      );
      setSummaries(normalized);
      onUnreadChange(
        normalized.reduce((sum, summary) => sum + summary.unread, 0),
      );
      return normalized;
    } catch {
      return [];
    }
  }, [dbReady, onUnreadChange, t, userId]);

  const loadMessages = useCallback(
    async (chatId: string, showSpinner: boolean) => {
      if (!dbReady) return;
      if (showSpinner) setLoading(true);
      setMediaReady(false);
      try {
        const supabase = getBrowserSupabase();
        const { data, error: messagesError } = await supabase
          .from("friend_messages")
          .select("*")
          .eq("chat_id", chatId)
          .order("created_at", { ascending: false })
          .limit(300);
        if (activeIdRef.current !== chatId) return;
        if (messagesError) {
          setMediaReady(true);
          if (isMissingChatSchema(messagesError)) {
            setDbReady(false);
            setError(t("chat.migrationMissing"));
          } else {
            setError(t("chat.loadFailed"));
          }
          return;
        }
        const rows = ((data ?? []) as FriendMessage[]).slice().reverse();
        setMessages(rows);
        setError("");
        const ids = rows.map((row) => row.id);
        if (ids.length > 0) {
          const [statusResult, reactionResult] = await Promise.all([
            supabase.from("message_status").select("*").in("message_id", ids),
            supabase
              .from("message_reactions")
              .select("*")
              .in("message_id", ids),
          ]);
          if (activeIdRef.current !== chatId) return;
          if (!statusResult.error) {
            setStatuses((statusResult.data ?? []) as MessageStatusRow[]);
          }
          if (!reactionResult.error) {
            setReactions((reactionResult.data ?? []) as MessageReaction[]);
          }
        } else {
          setStatuses([]);
          setReactions([]);
        }

        const paths = unique(
          rows
            .filter(
              (row) =>
                row.media_url &&
                ["image", "video", "file", "voice"].includes(row.kind),
            )
            .map((row) => row.media_url ?? ""),
        );
        const missing = paths.filter(
          (path) => !signedUrlsRef.current[path],
        );
        if (missing.length > 0) {
          const { data: signed } = await supabase.storage
            .from("chat-media")
            .createSignedUrls(missing, 60 * 60 * 24);
          const additions: Record<string, string> = {};
          for (const row of signed ?? []) {
            if (row.path && row.signedUrl) additions[row.path] = row.signedUrl;
          }
          if (Object.keys(additions).length > 0) {
            signedUrlsRef.current = {
              ...signedUrlsRef.current,
              ...additions,
            };
            setSignedUrls(signedUrlsRef.current);
          }
        }
        setMediaReady(true);

        if (activeTabRef.current && activeIdRef.current === chatId) {
          const { error: seenError } = await supabase.rpc("mark_chat_seen", {
            p_chat: chatId,
          });
          if (!seenError) {
            setSummaries((current) =>
              current.map((summary) =>
                summary.chat.id === chatId
                  ? { ...summary, unread: 0 }
                  : summary,
              ),
            );
          }
        }
      } catch {
        setMediaReady(true);
        setError(t("errors.network"));
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [dbReady, t],
  );

  // Initial load and the honest 5-second polling fallback. Muse keeps its own
  // independent 15-second polling contract.
  useEffect(() => {
    if (!dbReady) return;
    void markDelivered();
    void loadDirectory();
    void refreshSummaries();
  }, [dbReady, loadDirectory, markDelivered, refreshSummaries]);

  useEffect(() => {
    if (!dbReady) return;
    const timer = window.setInterval(() => {
      void markDelivered();
      void refreshSummaries();
      const chatId = activeIdRef.current;
      if (chatId && activeTabRef.current) {
        void loadMessages(chatId, false);
      }
    }, CHAT_POLL_INTERVAL);
    return () => window.clearInterval(timer);
  }, [dbReady, loadMessages, markDelivered, refreshSummaries]);

  useEffect(() => {
    if (!dbReady) return;
    const timer = window.setInterval(() => void loadDirectory(), 30_000);
    const onFocus = () => void loadDirectory();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [dbReady, loadDirectory]);

  // Server-side name search: finds a classmate even if the loaded
  // directory is stale. Falls back silently to the local list when the
  // search function has not been added to the database yet.
  useEffect(() => {
    const query = peopleQuery.trim();
    if (query.length < 2) {
      setServerResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const supabase = getBrowserSupabase();
          const { data, error: searchError } = await supabase.rpc(
            "search_chat_profiles",
            { p_query: query },
          );
          if (searchError) {
            if (isMissingChatSchema(searchError)) {
              setServerSearchFailed(true);
            }
            return;
          }
          setServerResults((data ?? []) as ChatProfile[]);
        } catch {
          // Local filtering keeps working.
        }
      })();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [peopleQuery]);

  useEffect(() => {
    if (!dbReady) return;
    let supabase;
    try {
      supabase = getBrowserSupabase();
    } catch {
      return;
    }
    const channel = supabase
      .channel(`friends-live-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friend_messages" },
        () => {
          void markDelivered();
          void refreshSummaries();
          const chatId = activeIdRef.current;
          if (chatId && activeTabRef.current) {
            void loadMessages(chatId, false);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_status" },
        () => {
          const chatId = activeIdRef.current;
          if (chatId && activeTabRef.current) {
            void loadMessages(chatId, false);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        () => {
          const chatId = activeIdRef.current;
          if (chatId && activeTabRef.current) {
            void loadMessages(chatId, false);
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [dbReady, loadMessages, markDelivered, refreshSummaries, userId]);

  // Realtime typing indicator. Ephemeral broadcast only; nothing is stored.
  useEffect(() => {
    if (!dbReady || !active || !activeId) {
      setTypingUser("");
      return;
    }
    let supabase;
    try {
      supabase = getBrowserSupabase();
    } catch {
      return;
    }
    const channel = supabase
      .channel(`chat-typing-${activeId}`, {
        config: { broadcast: { self: false } },
      })
      .on("broadcast", { event: "typing" }, (payload) => {
        const data = payload.payload as { userId?: string; name?: string };
        if (!data?.userId || data.userId === userId) return;
        setTypingUser(data.name?.trim() || t("chat.typingAlone"));
        if (typingTimerRef.current) {
          window.clearTimeout(typingTimerRef.current);
        }
        typingTimerRef.current = window.setTimeout(
          () => setTypingUser(""),
          3500,
        );
      })
      .subscribe();
    typingChannelRef.current = channel;
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      setTypingUser("");
      typingChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [active, activeId, dbReady, t, userId]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      setStatuses([]);
      setReactions([]);
      setReplyTo(null);
      setEditingId(null);
      setSearchOpen(false);
      setSearchQuery("");
      return;
    }
    void loadMessages(activeId, true);
  }, [activeId, loadMessages]);

  useEffect(() => {
    if (!active || !activeId) return;
    void loadMessages(activeId, false);
  }, [active, activeId, loadMessages]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, typingUser, searchQuery]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
      }
    };
  }, []);

  const activeSummary =
    summaries.find((summary) => summary.chat.id === activeId) ?? null;
  const activePeer = activeSummary?.peer ?? null;
  const menuMessage =
    messages.find((message) => message.id === menuFor) ?? null;
  const canPost = Boolean(
    activeSummary && activeSummary.participantIds.includes(userId),
  );

  const totalUnread = summaries.reduce(
    (sum, summary) => sum + summary.unread,
    0,
  );

  const filteredSummaries = useMemo(() => {
    const query = peopleQuery.trim().toLowerCase();
    if (!query) return summaries;
    return summaries.filter((summary) =>
      summary.peer.display_name.toLowerCase().includes(query),
    );
  }, [peopleQuery, summaries]);

  const filteredDirectory = useMemo(() => {
    const query = peopleQuery.trim().toLowerCase();
    const merged = new Map<string, ChatProfile>();
    for (const profile of [...directory, ...serverResults]) {
      if (profile?.id) merged.set(profile.id, profile);
    }
    const all = Array.from(merged.values()).sort((a, b) =>
      (a.display_name ?? "").localeCompare(b.display_name ?? ""),
    );
    if (!query) return all;
    return all.filter((profile) =>
      (profile.display_name ?? "").toLowerCase().includes(query),
    );
  }, [directory, peopleQuery, serverResults]);

  const visibleMessages = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return messages;
    return messages.filter((message) =>
      messageSearchText(message).toLowerCase().includes(query),
    );
  }, [messages, searchQuery]);

  function messageSearchText(message: FriendMessage): string {
    const sticker = stickerById(message.sticker_id);
    return [
      message.content,
      message.media_name,
      message.location_label,
      message.gif_url,
      sticker?.label,
      message.kind,
    ]
      .filter(Boolean)
      .join(" ");
  }

  function previewOf(message: FriendMessage | null): string {
    if (!message) return "";
    switch (message.kind) {
      case "text":
        return message.content ?? "";
      case "image":
        return t("chat.photo");
      case "video":
        return t("chat.video");
      case "file":
        return message.media_name || t("chat.file");
      case "voice":
        return t("chat.voice");
      case "location":
        return t("chat.sharedLocation");
      case "sticker":
        return stickerById(message.sticker_id)?.label ?? t("chat.stickers");
      case "gif":
        return message.content || t("chat.gif");
      default:
        return "";
    }
  }

  function listTime(value: string): string {
    const date = new Date(value);
    const today = new Date();
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    if (sameDay) {
      return date.toLocaleTimeString(locale === "ur" ? "ur-PK" : "en-PK", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    }
    return date.toLocaleDateString(locale === "ur" ? "ur-PK" : "en-PK", {
      day: "numeric",
      month: "short",
    });
  }

  function dayLabel(value: string): string {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (dayKey(value) === dayKey(today.toISOString())) return t("chat.today");
    if (dayKey(value) === dayKey(yesterday.toISOString())) {
      return t("chat.yesterday");
    }
    return formatDate(date, locale);
  }

  function isOnline(profile: ChatProfile | null): boolean {
    if (!profile?.last_seen_at) return false;
    return (
      Date.now() - new Date(profile.last_seen_at).getTime() <
      CHAT_ONLINE_WINDOW_MS
    );
  }

  function timeOfDay(value: string): string {
    return new Date(value).toLocaleTimeString(
      locale === "ur" ? "ur-PK" : "en-PK",
      { hour: "2-digit", minute: "2-digit", hour12: true },
    );
  }

  // "Last seen 9:41 PM" today, "Last seen 11 Dec, 9:41 PM" on older days.
  function lastSeenLabel(value: string | null): string {
    if (!value) return "";
    const date = new Date(value);
    const today = new Date();
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    const time = timeOfDay(value);
    return t(
      "chat.lastSeen",
      { time: sameDay ? time : `${formatDate(date, locale)}, ${time}` },
    );
  }

  function selectChat(chatId: string) {
    setActiveId(chatId);
    setSummaries((current) =>
      current.map((summary) =>
        summary.chat.id === chatId ? { ...summary, unread: 0 } : summary,
      ),
    );
    setError("");
    setNotice("");
    setPanel(null);
    setPromptOpen(false);
    manualPromptRef.current = false;
    setReplyTo(null);
    setEditingId(null);
    setSearchOpen(false);
    setSearchQuery("");
  }

  async function startChat(peer: ChatProfile) {
    if (startingId) return;
    setStartingId(peer.id);
    setError("");
    try {
      const supabase = getBrowserSupabase();
      const { data, error: openError } = await supabase.rpc(
        "open_direct_chat",
        { other_user: peer.id },
      );
      if (openError || !data) {
        setError(
          isMissingChatSchema(openError)
            ? t("chat.migrationMissing")
            : t("errors.network"),
        );
        return;
      }
      await refreshSummaries();
      selectChat(data as string);
    } catch {
      setError(t("errors.network"));
    } finally {
      setStartingId("");
    }
  }

  function announceTyping() {
    const channel = typingChannelRef.current;
    if (!channel || !activeIdRef.current) return;
    const now = Date.now();
    if (now - lastTypingAtRef.current < 1800) return;
    lastTypingAtRef.current = now;
    void channel.send({
      type: "broadcast",
      event: "typing",
      payload: { userId, name: displayName },
    });
  }

  function changeInput(value: string, position: number) {
    setInput(value);
    setCursor(position);
    if (value.trim()) announceTyping();
    const trigger = getPromptTrigger(value, position);
    if (trigger) {
      manualPromptRef.current = false;
      setPromptOpen(true);
      setPromptQuery(trigger.query);
      setPanel(null);
    } else if (!manualPromptRef.current) {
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
    manualPromptRef.current = false;
    setNotice(t("chat.promptInserted"));
    window.setTimeout(() => {
      const node = textareaRef.current;
      if (node) {
        node.focus();
        node.setSelectionRange(applied.cursor, applied.cursor);
      }
    }, 0);
  }

  function togglePanel(next: "emoji" | "stickers" | "gif") {
    setPromptOpen(false);
    setPlusOpen(false);
    manualPromptRef.current = false;
    setPanel((current) => (current === next ? null : next));
    if (next === "gif" && gifs.length === 0) setGifError("");
  }

  function insertTextAtCursor(value: string) {
    const start = Math.max(0, Math.min(cursor, input.length));
    const next = `${input.slice(0, start)}${value}${input.slice(start)}`;
    setInput(next);
    setCursor(start + value.length);
    const node = textareaRef.current;
    if (node) {
      window.setTimeout(() => {
        node.focus();
        node.setSelectionRange(start + value.length, start + value.length);
      }, 0);
    }
  }

  async function uploadToChat(
    file: File,
    targetChatId: string,
  ): Promise<UploadedMedia | null> {
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t("chat.fileTooLarge"));
      return null;
    }
    try {
      const supabase = getBrowserSupabase();
      const path = `${targetChatId}/${userId}/${randomId()}-${safeFileName(
        file.name || "file",
      )}`;
      const { error: uploadError } = await supabase.storage
        .from("chat-media")
        .upload(path, file, {
          contentType: file.type || undefined,
          upsert: false,
        });
      if (uploadError) {
        setError(t("chat.uploadFailed"));
        return null;
      }
      return {
        path,
        type: file.type || "application/octet-stream",
        name: file.name || "file",
        size: file.size,
      };
    } catch {
      setError(t("chat.uploadFailed"));
      return null;
    }
  }

  async function insertMessage(
    patch: Partial<FriendMessage> & {
      kind: FriendMessageKind;
    },
    targetChatId?: string,
  ): Promise<boolean> {
    const chatId = targetChatId ?? activeId;
    if (!chatId) return false;
    setSending(true);
    setError("");
    try {
      const supabase = getBrowserSupabase();
      const { data, error: insertError } = await supabase
        .from("friend_messages")
        .insert({
          chat_id: chatId,
          sender_id: userId,
          reply_to_id: replyTo?.id ?? null,
          ...patch,
        })
        .select("*")
        .single();
      if (insertError || !data) {
        if (isMissingChatSchema(insertError)) {
          setDbReady(false);
          setError(t("chat.migrationMissing"));
        } else {
          setError(t("chat.sendFailed"));
        }
        return false;
      }
      setMessages((current) =>
        mergeMessages(current, [data as FriendMessage]),
      );
      setReplyTo(null);
      void refreshSummaries();
      return true;
    } catch {
      setError(t("errors.network"));
      return false;
    } finally {
      setSending(false);
    }
  }

  async function sendText() {
    const text = input.trim();
    if (!text || sending || !activeId) return;
    if (text.length > MAX_FRIEND_MESSAGE) {
      setError(t("chat.messageTooLong"));
      return;
    }
    const ok = await insertMessage({ kind: "text", content: text });
    if (ok) {
      setInput("");
      setCursor(0);
      setPromptOpen(false);
      setPanel(null);
      manualPromptRef.current = false;
    }
  }

  async function sendFiles(
    files: File[],
    forcedKind?: FriendMessageKind,
    targetChatId?: string,
  ) {
    const chatId = targetChatId ?? activeId;
    if (!chatId || files.length === 0) return;
    setUploading(true);
    setError("");
    try {
      for (const file of files) {
        const uploaded = await uploadToChat(file, chatId);
        if (!uploaded) break;
        const kind: FriendMessageKind =
          forcedKind ??
          (file.type.startsWith("image/")
            ? "image"
            : file.type.startsWith("video/")
              ? "video"
              : file.type.startsWith("audio/")
                ? "voice"
                : "file");
        await insertMessage(
          {
            kind,
            content: null,
            media_url: uploaded.path,
            media_type: uploaded.type,
            media_name: uploaded.name,
            media_size: uploaded.size,
          },
          chatId,
        );
      }
    } finally {
      setUploading(false);
    }
  }

  function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length > 0) void sendFiles(files);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file && file.type.startsWith("image/")) files.push(file);
    }
    if (files.length > 0) {
      event.preventDefault();
      void sendFiles(files);
    }
  }

  async function sendSticker(stickerId: string) {
    const sticker = stickerById(stickerId);
    const ok = await insertMessage({
      kind: "sticker",
      content: sticker?.label ?? null,
      sticker_id: stickerId,
    });
    if (ok) setPanel(null);
  }

  async function searchGifs() {
    const query = gifQuery.trim();
    if (query.length < 2 || gifLoading) return;
    if (!tenorConfigured) {
      setGifError(t("chat.gifNoKey"));
      return;
    }
    setGifLoading(true);
    setGifError("");
    try {
      const response = await fetch(
        `/api/tenor/search?q=${encodeURIComponent(query)}`,
      );
      const payload = (await response.json().catch(() => ({}))) as {
        gifs?: TenorGif[];
        code?: string;
      };
      if (!response.ok || !Array.isArray(payload.gifs)) {
        setGifs([]);
        setGifError(
          payload.code === "tenor_not_configured"
            ? t("chat.gifNoKey")
            : t("chat.gifFailed"),
        );
        return;
      }
      setGifs(payload.gifs);
      if (payload.gifs.length === 0) setGifError(t("chat.gifEmpty"));
    } catch {
      setGifError(t("chat.gifFailed"));
    } finally {
      setGifLoading(false);
    }
  }

  async function sendGif(gif: TenorGif) {
    const ok = await insertMessage({
      kind: "gif",
      content: gif.title,
      gif_url: gif.url,
    });
    if (ok) {
      setPanel(null);
      setGifs([]);
      setGifQuery("");
    }
  }

  function shareLocation() {
    if (!navigator.geolocation) {
      setError(t("chat.locationFailed"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void insertMessage({
          kind: "location",
          content: t("chat.sharedLocation"),
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          location_label: t("chat.sharedLocation"),
        });
      },
      () => setError(t("chat.locationFailed")),
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  }

  async function startRecording() {
    if (recording) return;
    if (typeof MediaRecorder === "undefined") {
      setError(t("chat.voiceFailed"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferences = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
      ];
      const mime = preferences.find((type) =>
        typeof MediaRecorder.isTypeSupported === "function"
          ? MediaRecorder.isTypeSupported(type)
          : false,
      );
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      const startedChatId = activeId;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);
        setRecordSeconds(0);
        if (!startedChatId || chunks.length === 0) return;
        const rawType = recorder.mimeType || "audio/webm";
        const type = rawType.split(";")[0] || "audio/webm";
        const extension = type.includes("mp4")
          ? "m4a"
          : type.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(chunks, { type });
        const file = new File([blob], `voice-${Date.now()}.${extension}`, {
          type,
        });
        void sendFiles([file], "voice", startedChatId);
      };
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((value) => value + 1);
      }, 1000);
    } catch {
      setError(t("chat.micDenied"));
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  function toggleReaction(message: FriendMessage, emoji: string) {
    setMenuFor(null);
    const existing = reactions.find(
      (reaction) =>
        reaction.message_id === message.id &&
        reaction.user_id === userId &&
        reaction.emoji === emoji,
    );
    const supabase = getBrowserSupabase();
    if (existing) {
      setReactions((current) =>
        current.filter(
          (reaction) =>
            !(
              reaction.message_id === message.id &&
              reaction.user_id === userId &&
              reaction.emoji === emoji
            ),
        ),
      );
      void supabase
        .from("message_reactions")
        .delete()
        .eq("message_id", message.id)
        .eq("user_id", userId)
        .eq("emoji", emoji);
      return;
    }
    const optimistic: MessageReaction = {
      message_id: message.id,
      user_id: userId,
      emoji,
      created_at: new Date().toISOString(),
    };
    setReactions((current) => [...current, optimistic]);
    void supabase.from("message_reactions").insert(optimistic);
  }

  async function copyMessage(message: FriendMessage) {
    let text = message.content ?? previewOf(message);
    if (
      message.kind === "location" &&
      message.latitude !== null &&
      message.longitude !== null
    ) {
      text = mapsLink(message.latitude, message.longitude);
    }
    if (message.kind === "gif" && message.gif_url) text = message.gif_url;
    try {
      await navigator.clipboard.writeText(text);
      setNotice(t("chat.copied"));
    } catch {
      setNotice(t("chat.copied"));
    }
    setMenuFor(null);
  }

  async function saveEdit(message: FriendMessage) {
    const text = editText.trim();
    if (!text) return;
    if (text.length > MAX_FRIEND_MESSAGE) {
      setError(t("chat.messageTooLong"));
      return;
    }
    try {
      const supabase = getBrowserSupabase();
      const { data, error: editError } = await supabase
        .from("friend_messages")
        .update({ content: text, edited_at: new Date().toISOString() })
        .eq("id", message.id)
        .eq("sender_id", userId)
        .select("*")
        .single();
      if (editError || !data) {
        setError(t("errors.save"));
        return;
      }
      setMessages((current) =>
        mergeMessages(current, [data as FriendMessage]),
      );
      setEditingId(null);
      setEditText("");
    } catch {
      setError(t("errors.network"));
    }
  }

  async function hideForMe(message: FriendMessage) {
    setMenuFor(null);
    try {
      const supabase = getBrowserSupabase();
      const { error: hideError } = await supabase
        .from("message_hidden")
        .insert({ message_id: message.id, user_id: userId });
      if (hideError) {
        setError(t("errors.save"));
        return;
      }
      setMessages((current) =>
        current.filter((item) => item.id !== message.id),
      );
      void refreshSummaries();
    } catch {
      setError(t("errors.network"));
    }
  }

  async function forwardToPeer(peer: ChatProfile) {
    const message = forwardFor;
    if (!message || forwardBusy) return;
    setForwardBusy(peer.id);
    setError("");
    try {
      const supabase = getBrowserSupabase();
      let targetChatId =
        summaries.find((summary) => summary.peer.id === peer.id)?.chat.id ?? "";
      if (!targetChatId) {
        const { data, error: openError } = await supabase.rpc(
          "open_direct_chat",
          { other_user: peer.id },
        );
        if (openError || !data) {
          setError(t("chat.migrationMissing"));
          return;
        }
        targetChatId = data as string;
      }

      const payload: Record<string, unknown> = {
        chat_id: targetChatId,
        sender_id: userId,
        kind: message.kind,
        content: message.content,
        reply_to_id: null,
      };
      if (message.kind === "location") {
        payload.latitude = message.latitude;
        payload.longitude = message.longitude;
        payload.location_label = message.location_label;
      }
      if (message.kind === "sticker") {
        payload.sticker_id = message.sticker_id;
      }
      if (message.kind === "gif") {
        payload.gif_url = message.gif_url;
      }
      if (
        ["image", "video", "file", "voice"].includes(message.kind) &&
        message.media_url
      ) {
        const signed = signedUrlsRef.current[message.media_url];
        if (!signed) {
          setError(t("chat.mediaMissing"));
          return;
        }
        const response = await fetch(signed);
        if (!response.ok) {
          setError(t("chat.forwardFailed"));
          return;
        }
        const blob = await response.blob();
        const file = new File(
          [blob],
          message.media_name || `forwarded-${randomId()}`,
          { type: message.media_type || blob.type || "application/octet-stream" },
        );
        const uploaded = await uploadToChat(file, targetChatId);
        if (!uploaded) return;
        payload.media_url = uploaded.path;
        payload.media_type = uploaded.type;
        payload.media_name = uploaded.name;
        payload.media_size = uploaded.size;
        payload.duration_seconds = message.duration_seconds;
      }

      const { error: forwardError } = await supabase
        .from("friend_messages")
        .insert(payload);
      if (forwardError) {
        setError(t("chat.forwardFailed"));
        return;
      }
      setNotice(t("chat.forwarded"));
      setForwardFor(null);
      void refreshSummaries();
    } catch {
      setError(t("chat.forwardFailed"));
    } finally {
      setForwardBusy("");
    }
  }

  function deliveredState(message: FriendMessage): "sent" | "delivered" | "seen" {
    const other = statuses.filter(
      (status) =>
        status.message_id === message.id && status.user_id !== userId,
    );
    if (other.some((status) => status.status === "seen")) return "seen";
    if (other.length > 0) return "delivered";
    return "sent";
  }

  function reactionsFor(messageId: string) {
    const grouped = new Map<string, { count: number; mine: boolean }>();
    for (const reaction of reactions) {
      if (reaction.message_id !== messageId) continue;
      const current = grouped.get(reaction.emoji) ?? {
        count: 0,
        mine: false,
      };
      current.count += 1;
      current.mine = current.mine || reaction.user_id === userId;
      grouped.set(reaction.emoji, current);
    }
    return Array.from(grouped.entries()).map(([emoji, value]) => ({
      emoji,
      ...value,
    }));
  }

  function repliedMessage(replyToId: string | null): FriendMessage | null {
    if (!replyToId) return null;
    return messages.find((message) => message.id === replyToId) ?? null;
  }

  function renderMedia(message: FriendMessage) {
    const url = message.media_url
      ? signedUrls[message.media_url]
      : "";
    if (!url) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs opacity-70">
          <Loader2 className="h-3 w-3 animate-spin" />
          {mediaReady ? t("chat.mediaMissing") : t("chat.loading")}
        </span>
      );
    }
    if (message.kind === "image") {
      return (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          {/* Supabase Storage signed URLs are project-specific. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={message.media_name ?? t("chat.photo")}
            className="max-h-64 w-full max-w-xs rounded-xl object-cover"
            loading="lazy"
          />
        </a>
      );
    }
    if (message.kind === "video") {
      return (
        <video
          src={url}
          controls
          preload="metadata"
          className="max-h-64 w-full max-w-xs rounded-xl"
        />
      );
    }
    if (message.kind === "voice") {
      return (
        <div className="min-w-[12rem]">
          <audio src={url} controls preload="metadata" className="w-full" />
          {message.duration_seconds ? (
            <p className="mt-1 text-[10px] opacity-70">
              {message.duration_seconds}s
            </p>
          ) : null}
        </div>
      );
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        download={message.media_name ?? undefined}
        className="flex max-w-xs items-center gap-2 rounded-xl border border-current/20 px-2.5 py-2 text-xs"
      >
        <FileText className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {message.media_name || t("chat.file")}
        </span>
        <span className="shrink-0 opacity-70">
          {sizeLabel(message.media_size)}
        </span>
      </a>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* No page heading: the conversation fills the window like
          WhatsApp. Unread count lives on the Friends tab itself. */}

      {!dbReady ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {t("chat.migrationMissing")}
        </p>
      ) : null}
      {error ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCheck className="h-3.5 w-3.5" />
          {notice}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[20rem_1fr]">
        <aside
          className={`flex h-full min-h-0 flex-col overflow-hidden border-e border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${
            activeId ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="border-b border-stone-200 px-3 py-3 dark:border-slate-800">
            <label className="relative block">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={peopleQuery}
                onChange={(event) => setPeopleQuery(event.target.value)}
                placeholder={t("chat.searchPeople")}
                className="input h-9 w-full ps-8 text-xs"
              />
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <section className="p-2">
              <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                {t("chat.conversations")}
              </p>
              {filteredSummaries.length === 0 ? (
                <p className="px-2 py-2 text-xs leading-5 text-slate-400">
                  {t("chat.noConversations")}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredSummaries.map((summary) => (
                    <li key={summary.chat.id}>
                      <button
                        type="button"
                        onClick={() => selectChat(summary.chat.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-start transition ${
                          activeId === summary.chat.id
                            ? "bg-emerald-50 dark:bg-emerald-950/40"
                            : "hover:bg-stone-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <span className="relative">
                          <Avatar
                            name={summary.peer.display_name}
                            url={summary.peer.avatar_url}
                            size={38}
                          />
                          {isOnline(summary.peer) ? (
                            <span className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                              {summary.peer.display_name}
                            </span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {summary.lastMessage
                                ? listTime(summary.lastMessage.created_at)
                                : ""}
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">
                              {summary.lastMessage?.sender_id === userId
                                ? `${t("chat.you")}: `
                                : ""}
                              {previewOf(summary.lastMessage) ||
                                t("chat.emptyConversation")}
                            </span>
                            {summary.unread > 0 ? (
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">
                                {summary.unread > 99 ? "99+" : summary.unread}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="border-t border-stone-100 p-2 dark:border-slate-800">
              <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                {t("chat.classmates")} · {directory.length}
              </p>
              {filteredDirectory.length === 0 ? (
                <p className="px-2 py-2 text-xs leading-5 text-slate-400">
                  {t("chat.noClassmates")}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredDirectory.map((profile) => (
                    <li key={profile.id}>
                      <div className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-stone-50 dark:hover:bg-slate-800/60">
                        <Link
                          href={`/profile/${profile.id}`}
                          className="flex min-w-0 flex-1 items-center gap-2.5"
                          aria-label={`${t("profile.viewProfile")}: ${profile.display_name}`}
                        >
                          <span className="relative">
                            <Avatar
                              name={profile.display_name}
                              url={profile.avatar_url}
                              size={34}
                            />
                            {isOnline(profile) ? (
                              <span className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                              {profile.display_name}
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              {isOnline(profile)
                                ? t("chat.online")
                                : profile.last_seen_at
                                  ? lastSeenLabel(profile.last_seen_at)
                                  : t("chat.startChat")}
                            </span>
                          </span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void startChat(profile)}
                          disabled={startingId === profile.id}
                          className="btn-ghost h-8 w-8 shrink-0 !p-0 disabled:opacity-60"
                          aria-label={t("chat.startChat")}
                          title={t("chat.startChat")}
                        >
                          {startingId === profile.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                          ) : (
                            <MessageCircle className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <p className="px-3 pb-3 pt-1 text-[11px] leading-5 text-slate-400">
              {t("chat.findFriendHint")}
            </p>
          </div>
        </aside>

        <section
          className={`flex h-full min-h-0 flex-col overflow-hidden bg-white dark:bg-slate-900 ${
            activeId ? "flex" : "hidden lg:flex"
          }`}
        >
          {activeId && activePeer ? (
            <>
              <div className="flex items-center gap-3 border-b border-stone-200 px-3 py-3 dark:border-slate-800 sm:px-4">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="btn-ghost h-8 w-8 !p-0 lg:hidden"
                  aria-label={t("common.back")}
                >
                  <ArrowLeft className="h-4 w-4 flip-rtl" />
                </button>
                <Link
                  href={`/profile/${activePeer.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                  aria-label={`${t("profile.viewProfile")}: ${activePeer.display_name}`}
                >
                  <span className="relative">
                    <Avatar
                      name={activePeer.display_name}
                      url={activePeer.avatar_url}
                      size={40}
                    />
                    {isOnline(activePeer) ? (
                      <span className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {activePeer.display_name}
                    </span>
                    <span
                      className={`block truncate text-xs ${
                        isOnline(activePeer)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400"
                      }`}
                      title={t("chat.presenceNote")}
                    >
                      {isOnline(activePeer)
                        ? t("chat.online")
                        : activePeer.last_seen_at
                          ? lastSeenLabel(activePeer.last_seen_at)
                          : t("chat.offline")}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((value) => !value);
                    setSearchQuery("");
                  }}
                  className={`btn-ghost h-8 w-8 !p-0 ${
                    searchOpen ? "bg-stone-100 dark:bg-slate-800" : ""
                  }`}
                  aria-label={t("chat.searchChats")}
                  title={t("chat.searchChats")}
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>

              {searchOpen ? (
                <div className="flex items-center gap-2 border-b border-stone-200 bg-stone-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                  <Search className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={t("chat.searchChats")}
                    className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 focus:outline-none dark:text-slate-200"
                  />
                  {searchQuery ? (
                    <span className="text-[10px] text-slate-400">
                      {t("chat.searchResults", {
                        count: visibleMessages.length,
                      })}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="text-slate-400 hover:text-slate-600"
                    aria-label={t("common.close")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              <div
                ref={scrollRef}
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-stone-50/60 px-3 py-4 dark:bg-slate-950/30 sm:px-4"
              >
                {loading ? (
                  <p className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("chat.loading")}
                  </p>
                ) : null}

                {!loading && visibleMessages.length === 0 ? (
                  <div className="flex h-full min-h-[18rem] flex-col items-center justify-center text-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <MessageCircleIcon />
                    </span>
                    <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                      {searchQuery
                        ? t("chat.searchEmpty")
                        : t("chat.emptyConversation")}
                    </p>
                  </div>
                ) : null}

                {visibleMessages.map((message, index) => {
                  const mine = message.sender_id === userId;
                  const previous = visibleMessages[index - 1];
                  const showDay =
                    !previous ||
                    dayKey(previous.created_at) !== dayKey(message.created_at);
                  const replied = repliedMessage(message.reply_to_id);
                  const messageReactions = reactionsFor(message.id);
                  const status = deliveredState(message);
                  const editing = editingId === message.id;
                  return (
                    <div key={message.id}>
                      {showDay ? (
                        <div className="my-3 flex items-center gap-2">
                          <span className="h-px flex-1 bg-stone-200 dark:bg-slate-800" />
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-400 shadow-sm dark:bg-slate-900">
                            {dayLabel(message.created_at)}
                          </span>
                          <span className="h-px flex-1 bg-stone-200 dark:bg-slate-800" />
                        </div>
                      ) : null}
                      <div
                        className={`flex items-end gap-1.5 ${
                          mine ? "justify-end" : "justify-start"
                        }`}
                      >
                        {!mine ? (
                          <Avatar
                            name={activePeer.display_name}
                            url={activePeer.avatar_url}
                            size={26}
                            className="mb-5"
                          />
                        ) : null}
                        <div
                          className={`relative max-w-[84%] sm:max-w-[72%] ${
                            message.kind === "sticker"
                              ? "bg-transparent"
                              : ""
                          }`}
                        >
                          <div
                            className={
                              message.kind === "sticker"
                                ? ""
                                : message.kind === "gif"
                                  ? ""
                                  : `rounded-2xl px-3 py-2 shadow-sm ${
                                      mine
                                        ? "rounded-br-md bg-emerald-600 text-white"
                                        : "rounded-bl-md border border-stone-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                    }`
                            }
                          >
                            {replied ? (
                              <div
                                className={`mb-1.5 rounded-lg border-s-2 px-2 py-1 text-[11px] leading-4 ${
                                  mine
                                    ? "border-emerald-200 bg-emerald-700/40 text-emerald-50"
                                    : "border-emerald-400 bg-stone-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                }`}
                              >
                                <p className="font-semibold">
                                  {replied.sender_id === userId
                                    ? t("chat.you")
                                    : activePeer.display_name}
                                </p>
                                <p className="line-clamp-2">
                                  {previewOf(replied) || t("chat.reply")}
                                </p>
                              </div>
                            ) : null}

                            {message.kind === "text" ? (
                              editing ? (
                                <div className="min-w-[14rem]">
                                  <textarea
                                    value={editText}
                                    onChange={(event) =>
                                      setEditText(event.target.value)
                                    }
                                    rows={3}
                                    className="w-full rounded-lg border border-white/30 bg-white/95 p-2 text-xs text-slate-800 focus:outline-none"
                                    dir="auto"
                                  />
                                  <div className="mt-1.5 flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditText("");
                                      }}
                                      className="rounded-md px-2 py-1 text-[11px] font-medium text-white/90 hover:bg-white/10"
                                    >
                                      {t("chat.cancelEdit")}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void saveEdit(message)}
                                      className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700"
                                    >
                                      {t("chat.saveEdit")}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p
                                  className="whitespace-pre-wrap break-words"
                                  dir="auto"
                                >
                                  {message.content}
                                </p>
                              )
                            ) : message.kind === "image" ||
                              message.kind === "video" ||
                              message.kind === "file" ||
                              message.kind === "voice" ? (
                              renderMedia(message)
                            ) : message.kind === "location" &&
                              message.latitude !== null &&
                              message.longitude !== null ? (
                              <div className="min-w-[12rem]">
                                <p className="flex items-center gap-1.5 text-xs font-semibold">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {message.location_label ||
                                    t("chat.sharedLocation")}
                                </p>
                                <a
                                  href={mapsLink(
                                    message.latitude,
                                    message.longitude,
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`mt-1 inline-block text-[11px] font-medium underline ${
                                    mine
                                      ? "text-emerald-50"
                                      : "text-emerald-700 dark:text-emerald-400"
                                  }`}
                                >
                                  {t("chat.openInMaps")}
                                </a>
                              </div>
                            ) : message.kind === "sticker" ? (
                              <div className="relative">
                                {/* Local sticker files shipped in public/stickers. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={
                                    stickerById(message.sticker_id)?.src ??
                                    "/stickers/study-buddies/star.svg"
                                  }
                                  alt={
                                    stickerById(message.sticker_id)?.label ??
                                    t("chat.stickers")
                                  }
                                  className="h-24 w-24"
                                />
                              </div>
                            ) : message.kind === "gif" && message.gif_url ? (
                              <div className="relative">
                                {/* Tenor serves the real GIF selected by the user. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={message.gif_url}
                                  alt={message.content || t("chat.gif")}
                                  className="max-h-56 w-full max-w-[14rem] rounded-xl"
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                            ) : null}

                            {messageReactions.length > 0 ? (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {messageReactions.map((reaction) => (
                                  <button
                                    key={reaction.emoji}
                                    type="button"
                                    onClick={() =>
                                      toggleReaction(message, reaction.emoji)
                                    }
                                    className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                                      reaction.mine
                                        ? mine
                                          ? "bg-white/25"
                                          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                        : mine
                                          ? "bg-white/10"
                                          : "bg-stone-100 dark:bg-slate-800"
                                    }`}
                                  >
                                    {reaction.emoji} {reaction.count}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          <div
                            className={`mt-0.5 flex items-center gap-1 text-[10px] text-slate-400 ${
                              mine ? "justify-end" : "justify-start"
                            }`}
                          >
                            {message.edited_at ? (
                              <span>{t("chat.edited")}</span>
                            ) : null}
                            <span>{timeOfDay(message.created_at)}</span>
                            {mine ? (
                              status === "seen" ? (
                                <CheckCheck className="h-3 w-3 text-sky-500 dark:text-sky-400" />
                              ) : status === "delivered" ? (
                                <CheckCheck className="h-3 w-3" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setMenuFor((current) =>
                                  current === message.id ? null : message.id,
                                )
                              }
                              className="rounded p-0.5 hover:bg-stone-200/70 dark:hover:bg-slate-800"
                              aria-label={t("chat.actions")}
                              title={t("chat.actions")}
                            >
                              <MoreVertical className="h-3 w-3" />
                            </button>
                          </div>

                        </div>
                      </div>
                    </div>
                  );
                })}

                {typingUser ? (
                  <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="flex gap-0.5">
                      <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                    </span>
                    {typingUser}
                  </p>
                ) : null}
              </div>

              {canPost ? (
                <div className="border-t border-stone-200 px-3 py-3 dark:border-slate-800">
                  {replyTo ? (
                    <div className="mb-2 flex items-start gap-2 rounded-xl bg-stone-50 px-2.5 py-2 dark:bg-slate-800/60">
                      <Reply className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {t("chat.replyTo", {
                            name:
                              replyTo.sender_id === userId
                                ? t("chat.you")
                                : activePeer.display_name,
                          })}
                        </p>
                        <p className="line-clamp-1 text-[11px] text-slate-400">
                          {previewOf(replyTo)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="text-slate-400 hover:text-slate-600"
                        aria-label={t("chat.cancelReply")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
                    onChange={handleFiles}
                    className="hidden"
                  />

                  {recording ? (
                    <div className="flex items-center gap-3 rounded-xl bg-rose-50 px-3 py-3 dark:bg-rose-950/30">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
                        <Mic className="h-4 w-4 animate-pulse" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                          {t("chat.recording")}
                        </p>
                        <p className="text-[11px] text-rose-500 dark:text-rose-400">
                          {recordSeconds}s
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="btn bg-rose-600 text-white hover:bg-rose-700"
                      >
                        <Square className="h-3.5 w-3.5" />
                        {t("chat.stopRecording")}
                      </button>
                    </div>
                  ) : (
                    <div className="relative">
                      {panel === "emoji" ? (
                        <div className="absolute bottom-full inset-x-0 z-30 mb-2 max-h-64 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                          <div className="grid grid-cols-8 gap-1">
                            {EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => insertTextAtCursor(emoji)}
                                className="rounded-lg py-1 text-xl hover:bg-stone-100 dark:hover:bg-slate-800"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {panel === "stickers" ? (
                        <div className="absolute bottom-full inset-x-0 z-30 mb-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                          <div className="flex gap-1 border-b border-stone-100 pb-1.5 dark:border-slate-800">
                            {STICKER_PACKS.map((pack) => (
                              <button
                                key={pack.id}
                                type="button"
                                onClick={() => setStickerPackId(pack.id)}
                                className={`rounded-lg px-2 py-1 text-xs font-medium ${
                                  stickerPackId === pack.id
                                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    : "text-slate-500 hover:bg-stone-50 dark:hover:bg-slate-800"
                                }`}
                              >
                                {t(pack.nameKey)}
                              </button>
                            ))}
                          </div>
                          <div className="mt-2 grid grid-cols-4 gap-2">
                            {(
                              STICKER_PACKS.find(
                                (pack) => pack.id === stickerPackId,
                              ) ?? STICKER_PACKS[0]
                            ).stickers.map((sticker) => (
                              <button
                                key={sticker.id}
                                type="button"
                                onClick={() => void sendSticker(sticker.id)}
                                className="rounded-xl p-1 hover:bg-stone-50 dark:hover:bg-slate-800"
                                title={sticker.label}
                              >
                                {/* Local sticker file. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={sticker.src}
                                  alt={sticker.label}
                                  className="h-14 w-14"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {panel === "gif" ? (
                        <div className="absolute bottom-full inset-x-0 z-30 mb-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                          {!tenorConfigured ? (
                            <p className="flex items-start gap-2 px-2 py-3 text-xs leading-5 text-amber-800 dark:text-amber-300">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              {t("chat.gifNoKey")}
                            </p>
                          ) : (
                            <>
                              <form
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  void searchGifs();
                                }}
                                className="flex gap-1.5"
                              >
                                <input
                                  value={gifQuery}
                                  onChange={(event) =>
                                    setGifQuery(event.target.value)
                                  }
                                  placeholder={t("chat.gifSearch")}
                                  className="input h-9 flex-1 text-xs"
                                />
                                <button
                                  type="submit"
                                  className="btn h-9 px-3 text-xs"
                                  disabled={gifLoading}
                                >
                                  {gifLoading ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Search className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </form>
                              {gifError ? (
                                <p className="px-1 pt-2 text-[11px] text-slate-400">
                                  {gifError}
                                </p>
                              ) : null}
                              {gifs.length > 0 ? (
                                <div className="mt-2 grid max-h-56 grid-cols-2 gap-2 overflow-y-auto">
                                  {gifs.map((gif) => (
                                    <button
                                      key={gif.id}
                                      type="button"
                                      onClick={() => void sendGif(gif)}
                                      className="overflow-hidden rounded-xl border border-stone-200 transition hover:border-emerald-400 dark:border-slate-700"
                                      title={gif.title}
                                    >
                                      {/* Real Tenor preview URL. */}
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={gif.preview}
                                        alt={gif.title}
                                        className="h-24 w-full object-cover"
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                      />
                                    </button>
                                  ))}
                                </div>
                              ) : gifLoading ? (
                                <p className="flex items-center gap-2 px-1 pt-2 text-[11px] text-slate-400">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  {t("chat.gifLoading")}
                                </p>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : null}

                      {promptOpen ? (
                        <PromptPicker
                          query={promptQuery}
                          onSelect={choosePrompt}
                          onClose={() => {
                            setPromptOpen(false);
                            manualPromptRef.current = false;
                          }}
                        />
                      ) : null}

                      {plusOpen ? (
                        <>
                          <button
                            type="button"
                            className="fixed inset-0 z-20 cursor-default"
                            aria-label={t("common.close")}
                            onClick={() => setPlusOpen(false)}
                          />
                          <div className="absolute bottom-full start-0 z-30 mb-2 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-stone-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                            <div className="grid grid-cols-3 gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlusOpen(false);
                                  fileInputRef.current?.click();
                                }}
                                className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                  <Paperclip className="h-5 w-5" />
                                </span>
                                {t("chat.attachment")}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePanel("emoji")}
                                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800 ${
                                  panel === "emoji"
                                    ? "bg-stone-100 dark:bg-slate-800"
                                    : ""
                                }`}
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                  <Smile className="h-5 w-5" />
                                </span>
                                {t("chat.emoji")}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePanel("stickers")}
                                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800 ${
                                  panel === "stickers"
                                    ? "bg-stone-100 dark:bg-slate-800"
                                    : ""
                                }`}
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                  <Sticker className="h-5 w-5" />
                                </span>
                                {t("chat.stickers")}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePanel("gif")}
                                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800 ${
                                  panel === "gif"
                                    ? "bg-stone-100 dark:bg-slate-800"
                                    : ""
                                }`}
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                                  <Clapperboard className="h-5 w-5" />
                                </span>
                                {t("chat.gif")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPlusOpen(false);
                                  shareLocation();
                                }}
                                className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                                  <MapPin className="h-5 w-5" />
                                </span>
                                {t("chat.shareLocation")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPlusOpen(false);
                                  if (promptOpen) {
                                    setPromptOpen(false);
                                    manualPromptRef.current = false;
                                  } else {
                                    manualPromptRef.current = true;
                                    setPanel(null);
                                    setPromptOpen(true);
                                    setPromptQuery("");
                                    textareaRef.current?.focus();
                                  }
                                }}
                                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800 ${
                                  promptOpen
                                    ? "bg-stone-100 dark:bg-slate-800"
                                    : ""
                                }`}
                              >
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                                  <Sparkles className="h-5 w-5" />
                                </span>
                                {t("chat.insertPrompt")}
                              </button>
                            </div>
                          </div>
                        </>
                      ) : null}

                      <div className="flex items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPlusOpen((open) => !open)}
                          className={`btn-ghost h-11 w-11 shrink-0 rounded-full !p-0 ${
                            plusOpen || panel
                              ? "bg-stone-100 dark:bg-slate-800"
                              : ""
                          }`}
                          title={t("chat.moreOptions")}
                          aria-label={t("chat.moreOptions")}
                          aria-expanded={plusOpen}
                        >
                          <Plus
                            className={`h-5 w-5 transition-transform ${
                              plusOpen ? "rotate-45" : ""
                            }`}
                          />
                        </button>

                        <textarea
                          ref={textareaRef}
                          value={input}
                          onChange={(event) =>
                            changeInput(
                              event.target.value,
                              event.target.selectionStart ??
                                event.target.value.length,
                            )
                          }
                          onSelect={(event) =>
                            setCursor(event.currentTarget.selectionStart ?? 0)
                          }
                          onPaste={handlePaste}
                          onKeyDown={(
                            event: KeyboardEvent<HTMLTextAreaElement>,
                          ) => {
                            if (event.key === "Enter" && !event.shiftKey) {
                              event.preventDefault();
                              void sendText();
                            }
                            if (event.key === "Escape") {
                              setPromptOpen(false);
                              setPanel(null);
                              setPlusOpen(false);
                              manualPromptRef.current = false;
                            }
                          }}
                          rows={1}
                          maxLength={MAX_FRIEND_MESSAGE}
                          placeholder={t("chat.typeMessage")}
                          className="input max-h-[7.5rem] min-h-[2.75rem] flex-1 resize-none overflow-y-auto rounded-3xl py-2.5 text-sm"
                          dir="auto"
                        />

                        {input.trim() || sending || uploading ? (
                          <button
                            type="button"
                            onClick={() => void sendText()}
                            disabled={!input.trim() || sending || uploading}
                            className="btn-primary h-11 w-11 shrink-0 rounded-full !p-0"
                            aria-label={t("chat.send")}
                            title={t("chat.send")}
                          >
                            {sending || uploading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Send className="h-4 w-4 flip-rtl" />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void startRecording()}
                            className="btn-primary h-11 w-11 shrink-0 rounded-full !p-0"
                            title={t("chat.voice")}
                            aria-label={t("chat.voice")}
                          >
                            <Mic className="h-5 w-5" />
                          </button>
                        )}
                      </div>

                      {uploading ||
                      input.length > MAX_FRIEND_MESSAGE - 200 ? (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-slate-400">
                          <span>
                            {uploading ? t("chat.uploading") : ""}
                          </span>
                          {input.length > MAX_FRIEND_MESSAGE - 200 ? (
                            <span>
                              {input.length}/{MAX_FRIEND_MESSAGE}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <p className="mt-1 hidden px-1 text-[10px] text-slate-400 sm:block">
                          {t("chat.pasteHint")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="border-t border-stone-200 px-4 py-4 text-xs text-slate-400 dark:border-slate-800">
                  {t("chat.privateNote")}
                </p>
              )}
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <MessageCircleIcon />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-slate-800 dark:text-slate-100">
                {t("chat.selectChat")}
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("chat.selectChatBody")}
              </p>
            </div>
          )}
        </section>
      </div>

      {menuMessage ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label={t("common.close")}
            onClick={() => setMenuFor(null)}
          />
          <div className="card relative z-10 w-full max-w-sm overflow-hidden p-2">
            <div className="flex items-start justify-between gap-2 px-2 pb-1.5 pt-1">
              <p className="line-clamp-2 min-w-0 flex-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {previewOf(menuMessage) || t("chat.actions")}
              </p>
              <button
                type="button"
                onClick={() => setMenuFor(null)}
                className="btn-ghost h-7 w-7 !p-0"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-1 border-y border-stone-100 py-1.5 dark:border-slate-800">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => toggleReaction(menuMessage, emoji)}
                  className="rounded-lg px-2 py-1 text-xl hover:bg-stone-100 dark:hover:bg-slate-800"
                  aria-label={`${t("chat.react")} ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setReplyTo(menuMessage);
                setMenuFor(null);
                textareaRef.current?.focus();
              }}
              className="menu-item"
            >
              <Reply className="h-3.5 w-3.5" />
              {t("chat.reply")}
            </button>
            <button
              type="button"
              onClick={() => void copyMessage(menuMessage)}
              className="menu-item"
            >
              <Copy className="h-3.5 w-3.5" />
              {t("chat.copy")}
            </button>
            <button
              type="button"
              onClick={() => {
                setForwardFor(menuMessage);
                setMenuFor(null);
              }}
              className="menu-item"
            >
              <Forward className="h-3.5 w-3.5 flip-rtl" />
              {t("chat.forward")}
            </button>
            {menuMessage.sender_id === userId &&
            menuMessage.kind === "text" ? (
              <button
                type="button"
                onClick={() => {
                  setEditingId(menuMessage.id);
                  setEditText(menuMessage.content ?? "");
                  setMenuFor(null);
                }}
                className="menu-item"
              >
                <Pencil className="h-3.5 w-3.5" />
                {t("chat.edit")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void hideForMe(menuMessage)}
              className="menu-item text-rose-600 dark:text-rose-400"
              title={t("chat.deleteHint")}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("chat.deleteForMe")}
            </button>
          </div>
        </div>
      ) : null}

      {forwardFor ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label={t("common.close")}
            onClick={() => setForwardFor(null)}
          />
          <div className="card relative z-10 w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t("chat.forwardTo")}
              </h3>
              <button
                type="button"
                onClick={() => setForwardFor(null)}
                className="btn-ghost h-7 w-7 !p-0"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {directory.length === 0 ? (
                <p className="px-2 py-4 text-xs leading-5 text-slate-400">
                  {t("chat.noClassmates")}
                </p>
              ) : (
                <ul className="space-y-1">
                  {directory.map((peer) => (
                    <li key={peer.id}>
                      <button
                        type="button"
                        onClick={() => void forwardToPeer(peer)}
                        disabled={Boolean(forwardBusy)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-start hover:bg-stone-50 disabled:opacity-60 dark:hover:bg-slate-800/60"
                      >
                        <Avatar
                          name={peer.display_name}
                          url={peer.avatar_url}
                          size={32}
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                          {peer.display_name}
                        </span>
                        {forwardBusy === peer.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                        ) : (
                          <Forward className="h-3.5 w-3.5 text-slate-300 flip-rtl" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MessageCircleIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}
