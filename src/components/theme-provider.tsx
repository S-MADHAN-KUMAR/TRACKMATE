"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ACCENT_COOKIE, DEFAULT_ACCENT, DEFAULT_THEME, normalizeAccent, normalizeTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

type ThemeCtxValue = {
  theme: Theme;
  accent: string;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
  setAccent: (hex: string) => void;
};

const ThemeCtx = createContext<ThemeCtxValue>({
  theme: DEFAULT_THEME,
  accent: DEFAULT_ACCENT,
  setTheme: () => {},
  toggleTheme: () => {},
  setAccent: () => {},
});

export const useTheme = () => useContext(ThemeCtx);

const writeCookie = (name: string, value: string) => {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Ignore storage errors in restricted environments.
  }
};

export function ThemeProvider({
  initialTheme = DEFAULT_THEME,
  initialAccent = DEFAULT_ACCENT,
  children,
}: {
  initialTheme?: Theme;
  initialAccent?: string;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(() => normalizeTheme(initialTheme));
  const [accent, setAccentState] = useState<string>(() => normalizeAccent(initialAccent));

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("fy-dark", theme === "dark");
    root.style.setProperty("--fy-a", accent);
  }, [theme, accent]);

  const setTheme = useCallback((next: Theme) => {
    const clean = normalizeTheme(next);
    setThemeState(clean);
    writeCookie(THEME_COOKIE, clean);
    try { localStorage.setItem(THEME_COOKIE, clean); } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      writeCookie(THEME_COOKIE, next);
      try { localStorage.setItem(THEME_COOKIE, next); } catch {}
      return next;
    });
  }, []);

  const setAccent = useCallback((hex: string) => {
    const clean = normalizeAccent(hex);
    setAccentState(clean);
    writeCookie(ACCENT_COOKIE, clean);
    try { localStorage.setItem(ACCENT_COOKIE, clean); } catch {}
  }, []);

  return (
    <ThemeCtx value={{ theme, accent, setTheme, toggleTheme, setAccent }}>
      {children}
    </ThemeCtx>
  );
}
