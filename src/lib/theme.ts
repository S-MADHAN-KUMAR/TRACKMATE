export type Theme = "light" | "dark";
export type Gender = "male" | "female";

export const GENDERS: readonly Gender[] = ["male", "female"];
export const GENDER_LABEL: Record<Gender, string> = {
  male: "Male",
  female: "Female",
};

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

export const FEMALE_AVATARS = [
  "/avatars/avatar-1.jpg",
  "/avatars/avatar-3.jpg",
  "/avatars/avatar-4.jpg",
  "/avatars/avatar-8.jpg",
] as const;

export const MALE_AVATARS = [
  "/avatars/avatar-2.jpg",
  "/avatars/avatar-5.jpg",
  "/avatars/avatar-6.jpg",
  "/avatars/avatar-7.jpg",
] as const;

export const DEFAULT_AVATARS = [...FEMALE_AVATARS, ...MALE_AVATARS] as const;

export function avatarsForGender(gender?: Gender | null): readonly string[] {
  if (gender === "female") return FEMALE_AVATARS;
  if (gender === "male") return MALE_AVATARS;
  return DEFAULT_AVATARS;
}

export function defaultAvatarFor(seed: string, gender?: Gender | null): string {
  const pool = avatarsForGender(gender);
  const sum = [...seed].reduce((acc, ch, i) => acc + (ch.codePointAt(0) ?? 0) * (i + 1), 0);
  return pool[Math.abs(sum) % pool.length];
}

export function resolveAvatar(name: string | null, avatarUrl?: string | null, gender?: Gender | null): string | null {
  if (avatarUrl) return avatarUrl;
  if (!name || name === "Former user") return null;
  return defaultAvatarFor(name, gender);
}

export function randomDefaultAvatar(gender?: Gender | null): string {
  const pool = avatarsForGender(gender);
  return pool[Math.floor(Math.random() * pool.length)];
}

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
