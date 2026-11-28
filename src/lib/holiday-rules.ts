/* Branch holiday rules (Requirements_Admin.md section 14), shared by the server
   (booking checks, the branch cards) and the browser (the admin calendar, the
   open/closed badge). No server imports, and none from booking-rules.ts, which
   imports the DayRule type from here.

   An entry is one row of branch_closures. `day` is its date, or the first
   date of a repeat:
   - weekly: the same weekday every week;
   - monthly_date: the same date every month (the 31st skips shorter months);
   - monthly_weekday: the same "2nd Sunday" every month, worked out from `day`
     (a date from the 29th on means "last Sunday");
   - yearly: the same date every year (29 Feb only in leap years).
   It stops after `until` when that's set.

   On one day, for one branch: one-off entries beat repeating ones; then
   "closed all day" beats part-day hours; several part-day entries leave only
   their overlap; "open as usual" means the normal hours. */

export const REPEATS = ["none", "weekly", "monthly_date", "monthly_weekday", "yearly"] as const;
export const KINDS = ["closed", "hours", "open"] as const;
export type Repeat = (typeof REPEATS)[number];
export type HolidayKind = (typeof KINDS)[number];

export type HolidayEntry = {
  id?: string;
  /** null = both branches */
  branchSlug: string | null;
  day: string;
  repeat: Repeat;
  until: string | null;
  kind: HolidayKind;
  /** "HH:MM", only for kind "hours" */
  opens: string | null;
  closes: string | null;
  note: string | null;
};

export type DayRule =
  | { state: "normal" }
  | { state: "closed"; note: string | null }
  | { state: "hours"; opens: string; closes: string; note: string | null };

export const NORMAL: DayRule = { state: "normal" };

/* ---------- Dates (UTC calendar maths on "YYYY-MM-DD" strings) ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const parts = (day: string) => { const [y, m, d] = day.split("-").map(Number); return { y, m, d }; };
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const plusDays = (day: string, n: number) => { const d = asDate(day); d.setUTCDate(d.getUTCDate() + n); return toDay(d); };
const weekdayIndex = (day: string) => asDate(day).getUTCDay();
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const ORDINAL = ["1st", "2nd", "3rd", "4th"] as const;

/** Which week of its month a date is in: 1–4, or "last" from the 29th on. */
export function monthPosition(day: string): { n: 1 | 2 | 3 | 4 | "last"; label: string } {
  const { d } = parts(day);
  const n = d >= 29 ? "last" : (Math.ceil(d / 7) as 1 | 2 | 3 | 4);
  return { n, label: `${n === "last" ? "last" : ORDINAL[n - 1]} ${WEEKDAYS[weekdayIndex(day)]}` };
}

/** "14th" */
export const ordinalDate = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th"}`;

/** Does this entry fall on this date? */
export function occursOn(e: HolidayEntry, day: string): boolean {
  if (day < e.day || (e.until && day > e.until)) return false;
  const a = parts(e.day), b = parts(day);
  switch (e.repeat) {
    case "none": return day === e.day;
    case "weekly": return weekdayIndex(day) === weekdayIndex(e.day);
    case "monthly_date": return b.d === a.d;
    case "yearly": return b.m === a.m && b.d === a.d;
    case "monthly_weekday": {
      if (weekdayIndex(day) !== weekdayIndex(e.day)) return false;
      const n = monthPosition(e.day).n;
      return n === "last" ? b.d + 7 > daysInMonth(b.y, b.m) : Math.ceil(b.d / 7) === n;
    }
  }
}

const forBranch = (e: HolidayEntry, branchSlug: string) => e.branchSlug === null || e.branchSlug === branchSlug;

/** What happens at one branch on one day. `normal` (the branch's usual hours) keeps part-day hours inside them. */
export function dayRule(entries: HolidayEntry[], branchSlug: string, day: string, normal?: { opens: string; closes: string }): DayRule {
  const matched = entries.filter((e) => forBranch(e, branchSlug) && occursOn(e, day));
  if (!matched.length) return NORMAL;
  const oneOff = matched.filter((e) => e.repeat === "none");
  const winners = oneOff.length ? oneOff : matched;
  const closed = winners.find((e) => e.kind === "closed");
  if (closed) return { state: "closed", note: closed.note };
  const hours = winners.filter((e) => e.kind === "hours" && e.opens && e.closes);
  if (!hours.length) return NORMAL; // only "open as usual"
  let opens = hours.map((e) => e.opens!).reduce((x, y) => (y > x ? y : x));
  let closes = hours.map((e) => e.closes!).reduce((x, y) => (y < x ? y : x));
  if (normal) { if (normal.opens > opens) opens = normal.opens; if (normal.closes < closes) closes = normal.closes; }
  const note = hours.find((e) => e.note)?.note ?? null;
  return closes > opens ? { state: "hours", opens, closes, note } : { state: "closed", note };
}

/** The next `n` days, from `from`, that aren't normal at this branch (looks up to a year ahead). */
export function nextChanges(entries: HolidayEntry[], branchSlug: string, from: string, n: number, normal?: { opens: string; closes: string }) {
  const out: { day: string; rule: Exclude<DayRule, { state: "normal" }> }[] = [];
  const mine = entries.filter((e) => forBranch(e, branchSlug));
  if (!mine.length) return out;
  for (let i = 0, day = from; i <= 366 && out.length < n; i++, day = plusDays(day, 1)) {
    const rule = dayRule(mine, branchSlug, day, normal);
    if (rule.state !== "normal") out.push({ day, rule });
  }
  return out;
}

/** The next `n` dates an entry falls on, from `from`. */
export function nextDates(e: HolidayEntry, from: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0, day = from < e.day ? e.day : from; i <= 1500 && out.length < n; i++, day = plusDays(day, 1)) {
    if (e.until && day > e.until) break;
    if (occursOn(e, day)) out.push(day);
  }
  return out;
}

/** "Tue 2 Dec 2026" */
export const longDay = (day: string) => { const { y, m, d } = parts(day); return `${WEEKDAYS[weekdayIndex(day)].slice(0, 3)} ${d} ${MONTHS[m - 1]} ${y}`; };

/** "every Tuesday", "on the 2nd Sunday of every month", "on 15 Aug every year", or "" for a one-off. */
export function describeRepeat(repeat: Repeat, day: string): string {
  const { m, d } = parts(day);
  switch (repeat) {
    case "none": return "";
    case "weekly": return `every ${WEEKDAYS[weekdayIndex(day)]}`;
    case "monthly_date": return `on the ${ordinalDate(d)} of every month${d > 28 ? " (skipped in shorter months)" : ""}`;
    case "monthly_weekday": return `on the ${monthPosition(day).label} of every month`;
    case "yearly": return `on ${d} ${MONTHS[m - 1]} every year`;
  }
}

/** "9:30 AM" from "09:30" */
export const time12h = (t: string) => { const [h, mm] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${pad(mm)} ${h < 12 ? "AM" : "PM"}`.replace(":00 ", " "); };

/** "Closed all day", "Open 10 AM–2 PM", "Open as usual" */
export function describeKind(e: Pick<HolidayEntry, "kind" | "opens" | "closes">): string {
  if (e.kind === "closed") return "Closed all day";
  if (e.kind === "open") return "Open as usual";
  return `Open ${time12h(e.opens ?? "")}–${time12h(e.closes ?? "")}`;
}

/** A whole sentence for lists and the form summary. */
export function describeEntry(e: HolidayEntry, branchName: string): string {
  const repeat = describeRepeat(e.repeat, e.day);
  const when = repeat ? `${repeat}, from ${longDay(e.day)}${e.until ? ` until ${longDay(e.until)}` : ""}` : `on ${longDay(e.day)}`;
  return `${branchName}: ${describeKind(e).replace(/^C/, "c").replace(/^O/, "o")} ${when}`;
}

/** The weeks of a month for a calendar (Monday first); null pads the edges. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = `${year}-${pad(month)}-01`;
  const lead = (weekdayIndex(first) + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth(year, month); d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
