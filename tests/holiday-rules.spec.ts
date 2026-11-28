/* Branch holiday rules (Requirements_Admin.md section 14): which dates a
   repeating holiday falls on, what wins when entries overlap, and how part-day
   hours limit the booking times. Plain functions, no server. */
import { expect, test } from "@playwright/test";
import { BOOKING, slotsFor } from "../src/lib/booking-rules";
import {
  dayRule, describeEntry, describeRepeat, monthGrid, monthPosition, nextChanges, nextDates, occursOn, type HolidayEntry,
} from "../src/lib/holiday-rules";

const entry = (e: Partial<HolidayEntry>): HolidayEntry => ({
  branchSlug: null, day: "2026-12-01", repeat: "none", until: null, kind: "closed", opens: null, closes: null, note: null, ...e,
});
const HOURS = { opens: "09:00", closes: "21:30", openDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] };
const NOW = { day: "2026-11-29", minutes: 8 * 60 }; // Sun 29 Nov 2026, 8 AM in India

test("one-off: only that date", () => {
  const e = entry({ day: "2026-12-01" });
  expect(occursOn(e, "2026-12-01")).toBe(true);
  expect(occursOn(e, "2026-12-08")).toBe(false);
});

test("weekly: the same weekday, from the first date, until the end date", () => {
  const e = entry({ day: "2026-12-01", repeat: "weekly", until: "2026-12-22" }); // Tuesdays
  expect(nextDates(e, "2026-11-01", 10)).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"]);
  expect(occursOn(e, "2026-11-24"), "before the first date").toBe(false);
  expect(describeRepeat("weekly", "2026-12-01")).toBe("every Tuesday");
});

test("monthly by date: the 31st skips shorter months", () => {
  const e = entry({ day: "2027-01-31", repeat: "monthly_date" });
  expect(nextDates(e, "2027-01-01", 4)).toEqual(["2027-01-31", "2027-03-31", "2027-05-31", "2027-07-31"]);
  expect(describeRepeat("monthly_date", "2026-12-14")).toBe("on the 14th of every month");
});

test("monthly by weekday: the 2nd Sunday, and the last Sunday", () => {
  const second = entry({ day: "2026-12-13", repeat: "monthly_weekday" });
  expect(monthPosition("2026-12-13").label).toBe("2nd Sunday");
  expect(nextDates(second, "2026-12-01", 3)).toEqual(["2026-12-13", "2027-01-10", "2027-02-14"]);
  const last = entry({ day: "2026-11-29", repeat: "monthly_weekday" });
  expect(monthPosition("2026-11-29").label).toBe("last Sunday");
  expect(nextDates(last, "2026-11-01", 3)).toEqual(["2026-11-29", "2026-12-27", "2027-01-31"]);
  expect(describeRepeat("monthly_weekday", "2026-11-29")).toBe("on the last Sunday of every month");
});

test("yearly: the same date; 29 Feb only in leap years", () => {
  expect(nextDates(entry({ day: "2026-08-15", repeat: "yearly" }), "2026-01-01", 2)).toEqual(["2026-08-15", "2027-08-15"]);
  expect(nextDates(entry({ day: "2028-02-29", repeat: "yearly" }), "2028-01-01", 2)).toEqual(["2028-02-29", "2032-02-29"]);
});

test("overlaps: one-off beats repeating; closed beats part-day; part-days overlap; branch-only entries", () => {
  const weekly = entry({ day: "2026-12-01", repeat: "weekly", note: "Weekly off" });
  const openOnce = entry({ day: "2026-12-08", kind: "open" });
  expect(dayRule([weekly, openOnce], "indresham", "2026-12-08")).toEqual({ state: "normal" });
  expect(dayRule([weekly, openOnce], "indresham", "2026-12-15")).toEqual({ state: "closed", note: "Weekly off" });

  const half = entry({ day: "2026-12-10", kind: "hours", opens: "10:00", closes: "14:00", note: "Half day" });
  const later = entry({ day: "2026-12-10", kind: "hours", opens: "12:00", closes: "18:00" });
  expect(dayRule([half, later], "patelguda", "2026-12-10")).toEqual({ state: "hours", opens: "12:00", closes: "14:00", note: "Half day" });
  expect(dayRule([half, entry({ day: "2026-12-10" })], "patelguda", "2026-12-10").state, "closed wins").toBe("closed");

  const onlyPatelguda = entry({ day: "2026-12-11", branchSlug: "patelguda" });
  expect(dayRule([onlyPatelguda], "indresham", "2026-12-11").state).toBe("normal");
  expect(dayRule([onlyPatelguda], "patelguda", "2026-12-11").state).toBe("closed");

  // Part-day hours stay inside the normal hours
  const early = entry({ day: "2026-12-12", kind: "hours", opens: "07:00", closes: "12:00" });
  expect(dayRule([early], "indresham", "2026-12-12", HOURS)).toEqual({ state: "hours", opens: "09:00", closes: "12:00", note: null });
});

test("next special days for a branch card", () => {
  const entries = [entry({ day: "2026-12-01", repeat: "weekly" }), entry({ day: "2026-12-03", kind: "hours", opens: "10:00", closes: "14:00", branchSlug: "indresham" })];
  expect(nextChanges(entries, "indresham", "2026-11-29", 3).map((c) => [c.day, c.rule.state])).toEqual([
    ["2026-12-01", "closed"], ["2026-12-03", "hours"], ["2026-12-08", "closed"],
  ]);
  expect(nextChanges([], "indresham", "2026-11-29", 3)).toEqual([]);
});

test("part-day hours limit the booking times; a closed day has none", () => {
  const r = slotsFor("2026-12-03", HOURS, { state: "hours", opens: "10:00", closes: "14:00", note: null }, {}, NOW);
  expect(r.state).toBe("open");
  if (r.state !== "open") return;
  expect(r.slots[0].time).toBe("10:00");
  expect(r.slots.at(-1)!.time).toBe("13:20"); // last start 30 minutes before 2 PM, on the 20-minute grid
  expect(BOOKING.lastStartBeforeClose).toBe(30);
  expect(slotsFor("2026-12-03", HOURS, { state: "closed", note: null }, {}, NOW).state).toBe("closed");
});

test("descriptions and the month grid", () => {
  expect(describeEntry(entry({ day: "2026-12-01", repeat: "weekly" }), "Indresham")).toBe("Indresham: closed all day every Tuesday, from Tue 1 Dec 2026");
  expect(describeEntry(entry({ day: "2026-12-03", kind: "hours", opens: "10:00", closes: "14:30" }), "Both branches")).toBe("Both branches: open 10 AM–2:30 PM on Thu 3 Dec 2026");
  const weeks = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday; weeks start on Monday
  expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  expect(weeks.flat().filter(Boolean)).toHaveLength(31);
});
