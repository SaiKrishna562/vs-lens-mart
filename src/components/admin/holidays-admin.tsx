/* Branch holidays (Requirements_Admin.md section 14; not mocked up). Loads the
   holidays and branches; the calendar, day panel, form and lists are in
   holidays-calendar.tsx. The admin changes them; staff see them read-only.
   The real days are still a question for the client (Q91); the seed's Diwali
   day is DUMMY D3. */
import Link from "next/link";
import { nowInIndia } from "@/lib/booking-rules";
import { withRole } from "@/lib/db";
import { closuresAdmin } from "@/lib/queries/admin";
import { requireStaff } from "@/lib/session";
import { getBranches } from "@/lib/site-data";
import { DummyTag } from "@/components/site/dummy-tag";
import { HolidaysCalendar } from "./holidays-calendar";

export async function HolidaysAdmin() {
  const staff = await requireStaff();
  const [rows, branches] = await Promise.all([withRole(staff.role, (tx) => closuresAdmin(tx), staff.id), getBranches()]);
  const dummy = rows.some((r) => r.note?.includes("DUMMY"));
  return (
    <>
      <header className="adm-head">
        <nav aria-label="Breadcrumb"><ol className="crumbs"><li><Link href="/admin">Dashboard</Link></li><li aria-current="page">Branch holidays</li></ol></nav>
        <h1>Branch holidays</h1>
        <p>
          Days a branch is closed or open only part of the day, once or repeating. The booking form offers no times
          outside them, and the Contact page shows the next one.{dummy && <> <DummyTag id="D3" /></>}
        </p>
      </header>
      <HolidaysCalendar
        entries={rows}
        branches={branches.map((b) => ({ slug: b.slug, name: b.name, opens: b.opens.slice(0, 5), closes: b.closes.slice(0, 5) }))}
        admin={staff.role === "admin"}
        today={nowInIndia().day}
      />
    </>
  );
}
