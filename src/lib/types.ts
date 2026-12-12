import type { EnglishLevel, Locale, Theme } from "./i18n";

export interface Profile {
  id: string;
  email: string | null;
  display_name: string;
  role: "student" | "admin";
  locale: Locale;
  english_level: EnglishLevel;
  theme: Theme;
  avatar_url: string | null;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  slug: string;
  name: string;
  icon: string | null;
  chapter_count: number;
  created_at?: string;
}

export interface Chapter {
  id: string;
  subject_slug: string;
  chapter_no: number;
  title: string;
  content_text: string;
  status: "loaded" | "not_loaded";
  source: string | null;
  source_pages: string | null;
  summary: string | null;
  important_questions: ImportantQuestion[] | null;
  ai_updated_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ChapterProgress {
  user_id: string;
  chapter_id: string;
  status: "in_progress" | "completed";
  last_read_at: string;
  completed_at: string | null;
}

export interface ImportantQuestion {
  question: string;
  type: "short" | "long";
  hint?: string;
}

export interface McqQuestion {
  question: string;
  options: string[];
  answer_index: number;
  explanation?: string;
}

export interface WrittenQuestion {
  question: string;
  marks: number;
  marking_guide: string;
}

export interface TestQuestions {
  mcqs: McqQuestion[];
  written: WrittenQuestion[];
}

export interface TestAnswers {
  mcqs: number[];
  written: string[];
}

export interface McqResult {
  index: number;
  selected: number | null;
  correct_index: number;
  correct: boolean;
  explanation: string;
}

export interface WrittenResult {
  index: number;
  answer: string;
  marks_awarded: number;
  max_marks: number;
  feedback: string;
}

export interface TestResult {
  score: number;
  mcq_correct: number;
  mcq_total: number;
  written_awarded: number;
  written_total: number;
  mcq_results: McqResult[];
  written_results: WrittenResult[];
  strong_areas: string[];
  weak_areas: string[];
  mistakes: string[];
  overall_feedback: string;
}

export interface TestRow {
  id: string;
  user_id: string;
  chapter_id: string;
  subject_slug: string;
  status: "ready" | "submitted" | "marking" | "marked" | "failed";
  questions: TestQuestions | null;
  answers: TestAnswers | null;
  result: TestResult | null;
  score: number | null;
  created_at: string;
  submitted_at: string | null;
  marked_at: string | null;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  role: "user" | "muse" | "system";
  content: string;
  created_at: string;
}

export interface MuseRequest {
  id: string;
  user_id: string;
  message_id: string;
  prompt: string;
  status: "pending" | "replied";
  created_at: string;
}

export interface MuseReply {
  id: string;
  request_id: string;
  content: string;
  created_at: string;
}

export interface TypingResult {
  id: string;
  user_id: string;
  passage_id: string;
  wpm: number;
  accuracy: number;
  duration_seconds: number;
  created_at: string;
}

export interface QuranBookmark {
  id: string;
  user_id: string;
  surah: number;
  ayah: number;
  surah_name: string;
  text: string;
  translation: string;
  created_at: string;
}

export interface TypingPassage {
  id: string;
  subject: string;
  chapter_no: number;
  chapter_title: string;
  text: string;
  source: string;
  source_pages: string;
  characters: number;
}

export interface AskAiResponse {
  mode: "ai" | "excerpt";
  answer: string;
  notice?: string;
}

export interface ChatProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  last_seen_at: string | null;
}

export interface SubjectProgress {
  subject_slug: string;
  subject_name: string;
  total: number;
  completed: number;
}

/**
 * One student's public profile (get_public_profile RPC). The email is
 * only filled for the admin, admin-allowed viewers, or the student
 * themself; everyone else receives null from the database.
 */
export interface PublicProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  last_seen_at: string | null;
  english_level: string;
  role: "student" | "admin";
  created_at: string;
  email: string | null;
  can_see_emails: boolean;
  is_email_viewer: boolean;
  progress: SubjectProgress[];
}

export interface Chat {
  id: string;
  kind: "direct";
  created_at: string;
  updated_at: string;
}

export interface ChatParticipant {
  chat_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string;
}

export type FriendMessageKind =
  | "text"
  | "image"
  | "video"
  | "file"
  | "voice"
  | "location"
  | "sticker"
  | "gif";

export interface FriendMessage {
  id: string;
  chat_id: string;
  sender_id: string;
  kind: FriendMessageKind;
  content: string | null;
  media_url: string | null;
  media_type: string | null;
  media_name: string | null;
  media_size: number | null;
  duration_seconds: number | null;
  latitude: number | null;
  longitude: number | null;
  location_label: string | null;
  sticker_id: string | null;
  gif_url: string | null;
  reply_to_id: string | null;
  edited_at: string | null;
  created_at: string;
}

export interface MessageStatusRow {
  message_id: string;
  user_id: string;
  status: "delivered" | "seen";
  updated_at: string;
}

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface GeminiChat {
  id: string;
  user_id: string;
  chapter_id: string | null;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface GeminiMessage {
  id: string;
  chat_id: string;
  role: "user" | "assistant";
  content: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface ChapterOption {
  id: string;
  title: string;
  subject_slug: string;
  chapter_no: number;
}
