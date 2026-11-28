import "server-only";
import { branches } from "./site-config";
import type { Staff } from "./session";

/* A staff member's home branch (Requirements_Admin.md section 4): the default
   branch on forms, and what staff see in lists. An admin works on both
   branches, so pages that filter by branch show both for an admin (the
   sidebar's branch switcher was removed 2026-11-28). */
export const branchSlugs = branches.map((b) => b.slug) as string[];

export async function workingBranch(staff: Staff): Promise<string> {
  return staff.branch && branchSlugs.includes(staff.branch) ? staff.branch : branchSlugs[0];
}
