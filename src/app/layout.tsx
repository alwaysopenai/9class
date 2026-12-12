import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";
import { I18nProvider } from "@/components/i18n-provider";
import { PwaRegister } from "@/components/pwa-register";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/constants";
import { isLocale, isTheme, localeDirection } from "@/lib/i18n";
import { getSiteUrl } from "@/lib/supabase/env";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "9class — Class 9 study companion",
    template: "%s · 9class",
  },
  description:
    "Official PCTB chapters, AI-marked tests, Quran, typing practice and a real Muse request queue for a Lahore Board Class 9 student.",
  applicationName: "9class",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "9class",
  },
  formatDetection: { telephone: false },
  openGraph: {
    title: "9class — Class 9 study companion",
    description:
      "Real PCTB chapters, AI-marked tests, Quran and typing practice in one calm study app.",
    type: "website",
    siteName: "9class",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // The on-screen keyboard shrinks the layout viewport instead of
  // overlaying it, so the chat composer stays pinned above the
  // keyboard and the browser never scrolls the page to reveal it.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const store = await cookies();
  const localeValue = store.get(LOCALE_COOKIE)?.value;
  const themeValue = store.get(THEME_COOKIE)?.value;
  const locale = isLocale(localeValue) ? localeValue : "en";
  const theme = isTheme(themeValue) ? themeValue : "system";

  return (
    <html
      lang={locale === "ur" ? "ur" : "en"}
      dir={localeDirection(locale)}
      className={theme === "dark" ? "dark" : undefined}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Naskh+Arabic:wght@400;500;600&family=Noto+Nastaliq+Urdu:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=document.cookie.match(/(?:^|; )nineclass_theme=([^;]*)/);var v=m?decodeURIComponent(m[1]):'system';if(v==='dark'||(v==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else if(v==='light'){document.documentElement.classList.remove('dark')}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
