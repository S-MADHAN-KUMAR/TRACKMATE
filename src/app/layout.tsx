import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastProvider } from "@/components/toast";
import { ACCENT_COOKIE, normalizeAccent, normalizeTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

const body = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const loginFont = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-login" });

export const metadata: Metadata = {
  title: { default: "Trackmate", template: "%s · Trackmate" },
  description: "Issue tracking for your teams, in one calm workspace.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // Every page needs a fresh CSP nonce, so nothing is prerendered.
  const jar = await cookies();
  const theme = normalizeTheme(jar.get(THEME_COOKIE)?.value);
  const accent = normalizeAccent(jar.get(ACCENT_COOKIE)?.value);
  return (
    <html
      lang="en"
      className={`${body.variable} ${loginFont.variable} ${theme === "dark" ? "fy-dark" : ""}`}
      style={{ "--fy-a": accent } as React.CSSProperties}
      suppressHydrationWarning
    >
      <body className="min-h-dvh antialiased">
        <ThemeProvider initialTheme={theme} initialAccent={accent}>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
