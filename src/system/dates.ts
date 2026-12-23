/** Calendar days as whole numbers and as "2026-05-04" strings, free of time zones. */
export const DAY = 86_400_000;

export const dayOf = (iso: string) => Math.round(Date.parse(iso) / DAY);
export const isoOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => isoOf(dayOf(iso) + n);
export const nightsBetween = (a: string, b: string) => dayOf(b) - dayOf(a);

export function todayIso(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const format = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
/** "Fri 8 May" */
export const shortDate = (iso: string) => format(iso, { weekday: "short", day: "numeric", month: "short" });
/** "Friday 8 May" */
export const longDate = (iso: string) => format(iso, { weekday: "long", day: "numeric", month: "long" });
export const monthName = (iso: string) => format(iso, { month: "long", year: "numeric" });
export const timeOf = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
