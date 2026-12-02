import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLoading } from "@/components/admin/admin-loading";
import { AdvancedSettings } from "@/components/admin/advanced-settings";

export const metadata: Metadata = { title: "Advanced settings" };

/* Advanced settings: the frame and sunglasses brand list (admin; moved here from
   the Frames lists 2026-11-30) and the customer reviews with their star ratings
   (2026-12-01). Requirements_Admin.md settings. */
export default function Page({ searchParams }: PageProps<"/admin/advanced">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdvancedSettings searchParams={searchParams} />
    </Suspense>
  );
}
