import { withRole } from "@/lib/db";
import { frameBrandsAdmin } from "@/lib/queries/admin";
import { requireStaff } from "@/lib/session";
import { BrandsPanel } from "./brands-panel";
import { ReviewsManager } from "./testimonials-admin";

type SP = Promise<Record<string, string | string[] | undefined>>;

/* Advanced settings: settings that change what staff can pick on every frame,
   and the customer reviews shown on the site.
   - Brands (admin only): the list shared by frames and sunglasses: add a brand,
     or delete one no frame uses. Staff still add a new brand while adding a frame.
   - Customer reviews (2026-12-01, developer request): add and edit reviews with
     their star rating, the same form and list as Testimonials. Staff may add
     reviews too, as on the Testimonials page; only the admin deletes one. */
export async function AdvancedSettings({ searchParams }: { searchParams: SP }) {
  const staff = await requireStaff();
  const admin = staff.role === "admin";
  const brands = admin ? await withRole(staff.role, (tx) => frameBrandsAdmin(tx), staff.id) : [];
  return (
    <>
      <header className="adm-head">
        <h1>Advanced settings</h1>
        <p>{admin ? "Lists used across the staff area, and the customer reviews shown on the site." : "Only an admin can change the brand list. You can add customer reviews below."}</p>
      </header>
      {admin && <BrandsPanel brands={brands} admin open />}
      <section className="adv-reviews" id="reviews" aria-labelledby="adv-reviews-title">
        <h2 className="adv-reviews__title" id="adv-reviews-title">Customer reviews and ratings</h2>
        <p className="adv-reviews__lead">The reviews on the Home and About pages, each with the stars the customer gave. Only a real customer&apos;s own words and rating, with their permission.</p>
        <ReviewsManager searchParams={searchParams} base="/admin/advanced" anchor="#reviews" />
      </section>
    </>
  );
}
