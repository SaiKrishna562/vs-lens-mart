"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { appointments, enquiries, frames } from "@/db/schema";
import { withRole } from "@/lib/db";
import { FEATURED_MAX } from "@/lib/featured";
import { requireStaff } from "@/lib/session";

/* Staff-area actions for the shell, dashboard and frames list. Every one checks
   the signed-in staff member first and runs with their role, so row-level
   security has the last word (a staff request to delete or approve is refused
   by the database even if the UI were bypassed). */

const id = z.uuid();

/** One-tap Sold out / In stock (Requirements_Admin.md 6.3). The public site updates straight away. */
export async function toggleSoldOut(frameId: string) {
  const staff = await requireStaff();
  const fid = id.parse(frameId);
  await withRole(staff.role, async (tx) => {
    const [f] = await tx.select({ availability: frames.availability }).from(frames).where(eq(frames.id, fid));
    if (!f) return;
    await tx.update(frames)
      .set({ availability: f.availability === "sold_out" ? "in_stock" : "sold_out", updatedBy: staff.id, updatedAt: new Date() })
      .where(eq(frames.id, fid));
  }, staff.id);
  updateTag("catalogue");
  revalidatePath("/admin", "layout");
}

/** Admin only: show a frame in the home page's Premium frames, or take it off (the database refuses staff too).
    At most FEATURED_MAX live frames of a kind can be on the home page; a pick beyond that is refused. */
export async function toggleFeatured(frameId: string): Promise<{ ok: true } | { ok: false; full?: true }> {
  const staff = await requireStaff();
  if (staff.role !== "admin") return { ok: false };
  const fid = id.parse(frameId);
  const result = await withRole(staff.role, async (tx) => {
    const [f] = await tx.select({ isFeatured: frames.isFeatured, category: frames.category }).from(frames).where(eq(frames.id, fid));
    if (!f) return "missing" as const;
    if (!f.isFeatured) {
      // Count the picks of the same kind that the site shows (eyeglasses and computer glasses together; sunglasses apart)
      const kind = f.category === "sunglasses" ? eq(frames.category, "sunglasses") : inArray(frames.category, ["eyeglasses", "computer_glasses"]);
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(frames)
        .where(and(kind, eq(frames.isFeatured, true), eq(frames.status, "approved"), eq(frames.isActive, true), ne(frames.id, fid)));
      if (n >= FEATURED_MAX) return "full" as const;
    }
    await tx.update(frames).set({ isFeatured: !f.isFeatured, updatedBy: staff.id, updatedAt: new Date() }).where(eq(frames.id, fid));
    return "done" as const;
  }, staff.id);
  if (result === "full") return { ok: false, full: true };
  if (result === "missing") return { ok: false };
  updateTag("catalogue");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

const bookingStatus = z.enum(["booked", "attended", "no_show", "cancelled"]);

/** Today's bookings: Attended / No-show / Cancelled. */
export async function setBookingStatus(appointmentId: string, status: string) {
  const staff = await requireStaff();
  const aid = id.parse(appointmentId), s = bookingStatus.parse(status);
  await withRole(staff.role, (tx) =>
    tx.update(appointments).set({ status: s, updatedBy: staff.id, updatedAt: new Date() })
      .where(and(eq(appointments.id, aid))), staff.id);
  revalidatePath("/admin", "layout");
}

const enquiryStatus = z.enum(["new", "replied", "closed"]);

/** Enquiries: New / Replied / Closed. */
export async function setEnquiryStatus(enquiryId: string, status: string) {
  const staff = await requireStaff();
  const eid = id.parse(enquiryId), s = enquiryStatus.parse(status);
  await withRole(staff.role, (tx) =>
    tx.update(enquiries).set({ status: s, updatedBy: staff.id, updatedAt: new Date() }).where(eq(enquiries.id, eid)), staff.id);
  revalidatePath("/admin", "layout");
}

/** Admin only: delete a booking or an enquiry for good (the database refuses staff anyway). */
export async function deleteCustomerRow(kind: "booking" | "enquiry", rowId: string) {
  const staff = await requireStaff();
  if (staff.role !== "admin") return { ok: false as const };
  const rid = id.parse(rowId);
  await withRole(staff.role, (tx) =>
    kind === "booking" ? tx.delete(appointments).where(eq(appointments.id, rid)) : tx.delete(enquiries).where(eq(enquiries.id, rid)), staff.id);
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}
