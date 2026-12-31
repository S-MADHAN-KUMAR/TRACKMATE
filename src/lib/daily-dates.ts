export type DayStatus = "work" | "leave" | "weekend" | "missed" | "upcoming";
export type NoteColor = "yellow" | "pink" | "mint" | "sky";

export type MonthDay = {
  date: string; // YYYY-MM-DD
  day: number;
  weekday: number; // 0 = Sun .. 6 = Sat
  weekdayShort: string;
  weekdayLong: string;
  isWeekend: boolean;
};

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const pad2 = (n: number) => String(n).padStart(2, "0");

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatUtcDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function currentMonthKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}`;
}

export function parseMonthKey(raw?: string | null, fallbackDate: Date = new Date()): string {
  if (raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return raw;
  return currentMonthKey(fallbackDate);
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return `${MONTHS_LONG[(m || 1) - 1]} ${y}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function isWeekendDate(dateKey: string): boolean {
  const [y, m, d] = dateKey.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 || wd === 6;
}

export function buildMonthDays(monthKey: string): { start: string; end: string; days: MonthDay[] } {
  const [y, m] = monthKey.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days: MonthDay[] = [];
  for (let d = 1; d <= count; d++) {
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    days.push({
      date: `${y}-${pad2(m)}-${pad2(d)}`,
      day: d,
      weekday: wd,
      weekdayShort: WEEKDAYS_SHORT[wd],
      weekdayLong: WEEKDAYS_LONG[wd],
      isWeekend: wd === 0 || wd === 6,
    });
  }
  return {
    start: days[0].date,
    end: days[days.length - 1].date,
    days,
  };
}

export function dayStatusLabel(status: DayStatus): string {
  switch (status) {
    case "work":
      return "Work Logged";
    case "leave":
      return "Leave";
    case "weekend":
      return "Weekend";
    case "missed":
      return "Missed";
    case "upcoming":
      return "Upcoming";
  }
}
