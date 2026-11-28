"use server";

/* Branch holidays (Requirements_Admin.md section 14): closed days, part-day
   hours and "open as usual" exceptions, one-off or repeating. Only an admin
   adds, edits or removes them (the database refuses staff too). The booking
   form, Contact and the open/closed badge follow them at once (tag "branches"). */
import { and, eq, gte, isNull, lte, ne, or } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { appointments, branchClosures, branches } from "@/db/schema";
import { BOOKING, fieldErrors, nowInIndia } from "@/lib/booking-rules";
import { closureFields } from "@/lib/branch-rules";
import { withRole, type Tx } from "@/lib/db";
import { dayRule, plusDays, type HolidayEntry } from "@/lib/holiday-rules";
import { requireStaff } from "@/lib/session";

/** `bookings`: bookings in the booking window that now fall on a closed day or
    outside the part-day hours, so the admin can call them; `firstDay` is the earliest. */
export type ClosureResult = { ok: true; bookings: number; firstDay: string | null } | { ok: false; errors: Record<string, string> };
const id = z.uuid();
const FIELDS = ["day", "branch", "repeat", "until", "kind", "opens", "closes", "note"] as const;

function refresh() {
  updateTag("branches");
  revalidatePath("/admin", "layout");
}

/** Bookings from today to the end of the booking window that this entry now affects. */
async function affectedBookings(tx: Tx, entry: HolidayEntry) {
  const today = nowInIndia().day, last = plusDays(today, BOOKING.windowDays);
  const all = await tx.select({
    branchSlug: branches.slug, day: branchClosures.day, repeat: branchClosures.repeat, until: branchClosures.until,
    kind: branchClosures.kind, opens: branchClosures.opens, closes: branchClosures.closes, note: branchClosures.note,
  }).from(branchClosures).leftJoin(branches, eq(branches.id, branchClosures.branchId));
  const entries: HolidayEntry[] = all.map((r) => ({ ...r, opens: r.opens?.slice(0, 5) ?? null, closes: r.closes?.slice(0, 5) ?? null }));
  const rows = await tx.select({ day: appointments.day, time: appointments.slotStart, branchSlug: branches.slug })
    .from(appointments).innerJoin(branches, eq(branches.id, appointments.branchId))
    .where(and(gte(appointments.day, today), lte(appointments.day, last), ne(appointments.status, "cancelled"),
      entry.branchSlug ? eq(branches.slug, entry.branchSlug) : undefined));
  const hit = rows.filter((r) => {
    const rule = dayRule(entries, r.branchSlug, r.day);
    if (rule.state === "closed") return true;
    const t = r.time.slice(0, 5);
    return rule.state === "hours" && (t < rule.opens || t >= rule.closes);
  }).map((r) => r.day).sort();
  return { bookings: hit.length, firstDay: hit[0] ?? null };
}

/** Add a holiday, or change one (`id` in the form). */
export async function saveClosure(fd: FormData): Promise<ClosureResult> {
  const staff = await requireStaff();
  if (staff.role !== "admin") return { ok: false, errors: { form: "Only an admin can change branch holidays." } };
  const parsed = closureFields.safeParse(Object.fromEntries(FIELDS.map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const f = parsed.data;
  const editId = fd.get("id") ? id.safeParse(String(fd.get("id"))) : null;
  if (editId && !editId.success) return { ok: false, errors: { form: "That holiday couldn't be found. Reload the page." } };
  const rowId = editId?.data;

  const result = await withRole(staff.role, async (tx): Promise<ClosureResult> => {
    const branchId = f.branch ? (await tx.select({ id: branches.id }).from(branches).where(eq(branches.slug, f.branch)))[0]?.id : null;
    if (f.branch && !branchId) return { ok: false, errors: { branch: "Choose a branch." } };
    // The same date and repeat for the same branch (or both branches) is a duplicate: edit that one instead
    const [clash] = await tx.select({ id: branchClosures.id }).from(branchClosures).where(and(
      eq(branchClosures.day, f.day), eq(branchClosures.repeat, f.repeat),
      branchId ? or(isNull(branchClosures.branchId), eq(branchClosures.branchId, branchId)) : undefined,
      rowId ? ne(branchClosures.id, rowId) : undefined,
    ));
    if (clash) return { ok: false, errors: { day: "This date already has a holiday for this branch. Edit that one instead." } };
    const values = { day: f.day, branchId: branchId ?? null, repeat: f.repeat, until: f.until, kind: f.kind, opens: f.opens, closes: f.closes, note: f.note, updatedBy: staff.id, updatedAt: new Date() };
    if (rowId) {
      const done = await tx.update(branchClosures).set(values).where(eq(branchClosures.id, rowId)).returning({ id: branchClosures.id });
      if (!done.length) return { ok: false, errors: { form: "That holiday couldn't be found. Reload the page." } };
    } else {
      await tx.insert(branchClosures).values({ ...values, createdBy: staff.id });
    }
    return { ok: true, ...(await affectedBookings(tx, { ...f, branchSlug: f.branch })) };
  }, staff.id);
  if (result.ok) refresh();
  return result;
}

/** Admin only: remove a holiday (a repeating one stops on every date). */
export async function deleteClosure(closureId: string): Promise<{ ok: boolean }> {
  const staff = await requireStaff();
  if (staff.role !== "admin") return { ok: false };
  const cid = id.parse(closureId);
  await withRole(staff.role, (tx) => tx.delete(branchClosures).where(eq(branchClosures.id, cid)), staff.id);
  refresh();
  return { ok: true };
}
