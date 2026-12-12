"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Avatar } from "./avatar";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { PreferenceSync } from "./preference-sync";
import { QuranPlayerProvider } from "./quran-player";
import { ThemeToggle } from "./theme-toggle";
import { useI18n } from "./i18n-provider";

interface NavItem {
  href: string;
  labelKey:
    | "nav.dashboard"
    | "nav.subjects"
    | "nav.tests"
    | "nav.muse"
    | "nav.chat"
    | "nav.prompts"
    | "nav.typing"
    | "nav.quran"
    | "nav.settings"
    | "nav.admin";
  icon: LucideIcon;
  adminOnly?: boolean;
}

const LEARN_ITEMS: NavItem[] = [
  { href: "/tests", labelKey: "nav.tests", icon: ClipboardCheck },
  { href: "/chat", labelKey: "nav.chat", icon: MessageCircle },
  { href: "/prompts", labelKey: "nav.prompts", icon: Sparkles },
  { href: "/typing", labelKey: "nav.typing", icon: Keyboard },
  { href: "/quran", labelKey: "nav.quran", icon: BookMarked },
];

const ACCOUNT_ITEMS: NavItem[] = [
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
  { href: "/admin", labelKey: "nav.admin", icon: ShieldCheck, adminOnly: true },
];

function NavLink({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick?: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      // Start loading the page the moment a finger touches the link,
      // so it is already on its way before the tap completes.
      onPointerDown={() => router.prefetch(item.href)}
      className={`nav-link ${active ? "nav-link-active" : ""}`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className="truncate">{t(item.labelKey)}</span>
    </Link>
  );
}

function SidebarContent({
  profile,
  pathname,
  onNavigate,
}: {
  profile: Profile;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (!window.confirm(t("settings.logoutConfirm"))) return;
    setLoggingOut(true);
    try {
      await getBrowserSupabase().auth.signOut();
    } catch {
      // Even if the session was already gone, return to the login screen.
    }
    window.location.href = "/login";
  }

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo subtitle={t("app.board")} href="/dashboard" />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-2">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
            {t("nav.main")}
          </p>
          <NavLink
            item={{
              href: "/dashboard",
              labelKey: "nav.dashboard",
              icon: LayoutDashboard,
            }}
            active={isActive("/dashboard")}
            onClick={onNavigate}
          />
          <NavLink
            item={{ href: "/subjects", labelKey: "nav.subjects", icon: BookOpen }}
            active={isActive("/subjects")}
            onClick={onNavigate}
          />
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
            {t("nav.learn")}
          </p>
          {LEARN_ITEMS.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={isActive(item.href)}
              onClick={onNavigate}
            />
          ))}
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
            {t("nav.account")}
          </p>
          {ACCOUNT_ITEMS.filter(
            (item) => !item.adminOnly || profile.role === "admin",
          ).map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={isActive(item.href)}
              onClick={onNavigate}
            />
          ))}
        </div>
      </nav>

      <div className="border-t border-stone-200 p-3 dark:border-slate-800">
        <Link
          href="/settings"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-stone-100 dark:hover:bg-slate-800"
        >
          <Avatar
            name={profile.display_name}
            url={profile.avatar_url}
            size={38}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
              {profile.display_name}
            </span>
            <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
              {profile.english_level} ·{" "}
              {profile.role === "admin"
                ? t("common.admin")
                : t("common.student")}
            </span>
          </span>
        </Link>
        <div className="mt-2 flex items-center gap-1">
          <LocaleSwitcher compact className="flex-1" />
          <ThemeToggle />
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="btn-ghost h-10 w-10 !p-0"
            title={t("common.logout")}
            aria-label={t("common.logout")}
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { dir, t } = useI18n();
  const [open, setOpen] = useState(false);
  // Chat is a full-screen surface like WhatsApp Web: it uses the whole
  // width with only a small margin, instead of the reading column.
  const isChat = pathname === "/chat" || pathname.startsWith("/chat/");

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Chat is a fixed full-screen surface: lock the page itself so it
  // can never scroll, shift or float on mobile (address bar showing
  // or hiding, keyboard opening, pull-to-refresh). Only the messages
  // area inside the chat scrolls. Restored on leaving the route.
  useEffect(() => {
    if (!isChat) return;
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverscroll: body.style.overscrollBehavior,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";
    window.scrollTo(0, 0);
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      body.style.overscrollBehavior = prev.bodyOverscroll;
    };
  }, [isChat]);

  // App-wide presence heartbeat. Friends chat reads last_seen_at and treats a
  // user as online only when it is less than two minutes old.
  useEffect(() => {
    let supabase;
    try {
      supabase = getBrowserSupabase();
    } catch {
      return;
    }
    const touch = () => {
      if (document.visibilityState !== "visible") return;
      void supabase
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", profile.id);
    };
    touch();
    const timer = window.setInterval(touch, 60_000);
    document.addEventListener("visibilitychange", touch);
    window.addEventListener("focus", touch);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", touch);
      window.removeEventListener("focus", touch);
    };
  }, [profile.id]);

  return (
    <QuranPlayerProvider>
    <div
      className={
        isChat
          ? "fixed inset-0 flex flex-col overflow-hidden bg-stone-50 dark:bg-slate-950"
          : "min-h-screen bg-stone-50 dark:bg-slate-950"
      }
    >
      <PreferenceSync locale={profile.locale} theme={profile.theme} />
      <aside
        className={`fixed inset-y-0 z-40 w-64 border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${
          isChat ? "hidden" : "hidden lg:block"
        } ${
          dir === "rtl" ? "right-0 border-l" : "left-0 border-r"
        }`}
      >
        <SidebarContent profile={profile} pathname={pathname} />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label={t("nav.closeMenu")}
          />
          <aside
            className={`absolute inset-y-0 w-[18rem] max-w-[86vw] border-stone-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 ${
              dir === "rtl" ? "right-0 border-l" : "left-0 border-r"
            }`}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-ghost absolute end-2 top-2 z-10 h-9 w-9 !p-0"
              aria-label={t("nav.closeMenu")}
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent
              profile={profile}
              pathname={pathname}
              onNavigate={() => setOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <div
        className={
          isChat
            ? "flex min-h-0 flex-1 flex-col"
            : dir === "rtl"
              ? "lg:pr-64"
              : "lg:pl-64"
        }
      >
        <header
          className={`z-30 border-b border-stone-200/80 bg-stone-50/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85 ${
            isChat ? "shrink-0" : "sticky top-0"
          }`}
        >
          <div
            className={`mx-auto flex items-center gap-3 ${
              isChat
                ? "h-12 w-full max-w-none px-2 sm:px-3"
                : "h-16 max-w-6xl px-4 sm:px-6 lg:px-8"
            }`}
          >
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={`btn-ghost h-10 w-10 !p-0 ${isChat ? "" : "lg:hidden"}`}
              aria-label={t("nav.openMenu")}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className={isChat ? "" : "lg:hidden"}>
              <Logo withText={false} href="/dashboard" size={32} />
            </div>
            <div className="hidden items-center gap-2 text-sm text-slate-500 lg:flex dark:text-slate-400">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              {t("app.board")}
            </div>
            <div className="ms-auto flex items-center gap-2">
              <div className="hidden sm:block">
                <LocaleSwitcher compact />
              </div>
              <ThemeToggle />
              <Link
                href="/settings"
                className="ms-1 rounded-full ring-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:ring-offset-slate-950"
              >
                <Avatar
                  name={profile.display_name}
                  url={profile.avatar_url}
                  size={36}
                />
              </Link>
            </div>
          </div>
        </header>

        <main
          className={
            isChat
              ? "min-h-0 w-full flex-1 p-0"
              : "mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
          }
        >
          {children}
        </main>
      </div>
    </div>
    </QuranPlayerProvider>
  );
}
