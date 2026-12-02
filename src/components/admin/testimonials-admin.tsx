/* Staff testimonials (Requirements_Admin.md 7): the form (add, or edit with ?id=)
   and every testimonial, hidden ones included, with its star rating. Only real
   customers who agreed. The same form and list also sit in Advanced settings'
   Customer reviews section (2026-12-01), through <ReviewsManager>. */
import Link from "next/link";
import { withRole } from "@/lib/db";
import { testimonialsAdminList } from "@/lib/queries/admin";
import { requireStaff } from "@/lib/session";
import { getBranches } from "@/lib/site-data";
import { TestimonialForm } from "./testimonial-form";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function TestimonialsAdmin({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <header className="adm-head">
        <nav aria-label="Breadcrumb"><ol className="crumbs"><li><Link href="/admin">Dashboard</Link></li><li aria-current="page">Testimonials</li></ol></nav>
        <h1>Testimonials</h1>
        <p>Only a real customer&apos;s own words, with their permission. Never write a review for someone.</p>
      </header>
      <ReviewsManager searchParams={searchParams} base="/admin/testimonials" />
    </>
  );
}

/** The add / edit form and the list of every review. `base` is the page it sits on;
 *  edit links add ?id= to it (and #reviews on Advanced settings). */
export async function ReviewsManager({ searchParams, base, anchor = "" }: { searchParams: SP; base: string; anchor?: string }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const [rows, branches] = await Promise.all([withRole(staff.role, (tx) => testimonialsAdminList(tx), staff.id), getBranches()]);
  const editing = typeof sp.id === "string" ? rows.find((r) => r.id === sp.id) ?? null : null;
  return (
    <>
      <TestimonialForm key={editing?.id ?? "new"} role={staff.role} back={`${base}${anchor}`} branches={branches.map((b) => ({ slug: b.slug, name: b.name }))}
        item={editing && { id: editing.id, firstName: editing.firstName, branch: editing.branch, quote: editing.quote, rating: editing.rating, agreedOn: editing.agreedOn, isVisible: editing.isVisible }} />
      <section className="apanel" aria-labelledby="tl-title" style={{ marginTop: 24 }}>
        <div className="apanel__head"><h2 id="tl-title"><span>Testimonials ({rows.length})</span></h2></div>
        <div className="apanel__body">
          <div className="bk-list">
            {rows.length === 0 ? <p className="apanel__empty">None yet.</p> : rows.map((r) => (
              <div className="bk-row" key={r.id}>
                <span className="bk-row__time">{r.agreedOn.slice(8)}/{r.agreedOn.slice(5, 7)}/{r.agreedOn.slice(2, 4)}</span>
                <span className="bk-row__who">
                  <b>{r.firstName}{r.branchName ? ` · ${r.branchName}` : ""}</b>
                  <span className="t-stars">{r.rating ? `${"★".repeat(r.rating)} ${r.rating} of 5` : "No stars yet"}</span>
                  <span className="bk-row__msg">&ldquo;{r.quote}&rdquo;</span>
                  <span>{r.isVisible ? <span className="adm-badge adm-badge--ok">On the site</span> : <span className="adm-badge adm-badge--muted">Hidden</span>}</span>
                </span>
                <Link className="btn btn--outline-dark" href={`${base}?id=${r.id}${anchor}`} aria-label={`Edit ${r.firstName}'s testimonial`}>Edit</Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
