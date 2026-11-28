/* Branch details (Requirements_Admin.md 7.1): the admin's form rules, shared by
   the browser and the server action. No server imports. The Patelguda number
   is still the all-zero placeholder (DUMMY D2), which stays allowed until the
   client sends the real one. */
import { z } from "zod";
import { cleanPhone, isDay, nowInIndia } from "./booking-rules";
import { KINDS, REPEATS } from "./holiday-rules";

export const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const number = (label: string) => z.string().transform(cleanPhone)
  .refine((d) => /^[6-9]\d{9}$/.test(d) || /^0{10}$/.test(d), `Enter a 10-digit ${label} number.`);
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Pick a time").transform((t) => t.slice(0, 5));

export const branchFields = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,40}$/),
  address: z.string().trim().min(10, "Enter the full address.").max(200, "The address can be up to 200 characters."),
  mapUrl: z.string().trim().refine((u) => u === "" || /^https:\/\/[^\s]+$/.test(u), "Paste a Google Maps link starting with https://, or leave it empty.")
    .transform((u) => u || null),
  phone: number("phone"),
  whatsapp: number("WhatsApp"),
  opens: time,
  closes: time,
  openDays: z.array(z.enum(WEEK)).min(1, "Pick at least one day."),
  isVisible: z.boolean(),
}).refine((b) => b.closes > b.opens, { path: ["closes"], message: "Closing time must be after opening time." });
export type BranchInput = z.infer<typeof branchFields>;

/* Branch holidays (Requirements_Admin.md section 14). An empty branch means
   both branches. A one-off day must be today or later; a repeat may start on
   an earlier date (when editing one that's running). Part-day hours need both
   times, closing after opening. "Until" only makes sense for a repeat. */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");
export const closureFields = z.object({
  day: z.string().refine(isDay, "Pick the date."),
  branch: z.string().regex(/^[a-z0-9-]*$/).transform((s) => s || null),
  repeat: z.enum(REPEATS),
  until: z.string().transform((s) => s || null).refine((s) => s === null || isDay(s), "Pick the end date, or leave it empty."),
  kind: z.enum(KINDS),
  opens: z.string(),
  closes: z.string(),
  note: z.string().trim().max(60, "Keep the note under 60 characters.").transform((s) => s || null),
}).superRefine((f, ctx) => {
  if (f.repeat === "none" && f.day < nowInIndia().day) ctx.addIssue({ code: "custom", path: ["day"], message: "Pick today or a later date." });
  if (f.until && f.repeat === "none") ctx.addIssue({ code: "custom", path: ["until"], message: "An end date is only for a repeating holiday." });
  if (f.until && f.until < f.day) ctx.addIssue({ code: "custom", path: ["until"], message: "The end date must be on or after the first date." });
  if (f.kind === "open" && f.repeat !== "none") ctx.addIssue({ code: "custom", path: ["kind"], message: "\"Open as usual\" is for one date only." });
  if (f.kind === "hours") {
    if (!hhmm.safeParse(f.opens).success) ctx.addIssue({ code: "custom", path: ["opens"], message: "Pick the opening time." });
    if (!hhmm.safeParse(f.closes).success) ctx.addIssue({ code: "custom", path: ["closes"], message: "Pick the closing time." });
    else if (f.closes <= f.opens) ctx.addIssue({ code: "custom", path: ["closes"], message: "Closing time must be after opening time." });
  }
}).transform((f) => ({ ...f, opens: f.kind === "hours" ? f.opens : null, closes: f.kind === "hours" ? f.closes : null }));
export type ClosureInput = z.infer<typeof closureFields>;

