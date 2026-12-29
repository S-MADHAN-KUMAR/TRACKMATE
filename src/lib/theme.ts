export type Theme = "light" | "dark";

export const THEME_COOKIE = "tm_theme";
export const ACCENT_COOKIE = "tm_accent";
export const DEFAULT_ACCENT = "#1d7347";
export const DEFAULT_THEME: Theme = "light";

export const ACCENTS: { id: string; label: string; hex: string }[] = [
  { id: "#1d7347", label: "Forest", hex: "#1d7347" },
  { id: "#1f4fa8", label: "Ocean", hex: "#1f4fa8" },
  { id: "#0f766e", label: "Teal", hex: "#0f766e" },
  { id: "#b1491d", label: "Ember", hex: "#b1491d" },
];

export const AVATAR_TINTS = [
  "#f4c9b4",
  "#f6c6c2",
  "#cdeccf",
  "#cfd6f7",
  "#f5dfb5",
  "#e5d3f5",
  "#c9ebf0",
  "#fde2c4",
  "#d8eccb",
];

export function normalizeTheme(value?: string | null): Theme {
  return value === "dark" ? "dark" : "light";
}

export function normalizeAccent(value?: string | null): string {
  const match = ACCENTS.find((a) => a.hex.toLowerCase() === (value ?? "").toLowerCase());
  return match ? match.hex : DEFAULT_ACCENT;
}

export function avatarTint(name: string): string {
  const sum = [...name].reduce((acc, ch) => acc + (ch.codePointAt(0) ?? 0), 0);
  return AVATAR_TINTS[sum % AVATAR_TINTS.length];
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => ([...w][0] ?? "").toUpperCase())
    .join("");
}
