import { withRole } from "@/lib/db";
import { frameBrandsAdmin } from "@/lib/queries/admin";
import { requireStaff } from "@/lib/session";
import { BrandsPanel } from "./brands-panel";

/* Advanced settings: settings that change what staff can pick on every frame.
   For now the brand list shared by frames and sunglasses: add a brand, or
   delete one no frame uses. Admin only; staff still add a new brand while
   adding a frame (the frame form saves it). */
export async function AdvancedSettings() {
  const staff = await requireStaff();
  const admin = staff.role === "admin";
  const brands = admin ? await withRole(staff.role, (tx) => frameBrandsAdmin(tx), staff.id) : [];
  return (
    <>
      <header className="adm-head">
        <h1>Advanced settings</h1>
        <p>{admin ? "Lists used across the staff area. Changes here affect every frame." : "Only an admin can change advanced settings."}</p>
      </header>
      {admin && <BrandsPanel brands={brands} admin open />}
    </>
  );
}
