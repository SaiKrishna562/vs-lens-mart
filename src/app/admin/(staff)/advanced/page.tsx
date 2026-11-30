import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLoading } from "@/components/admin/admin-loading";
import { AdvancedSettings } from "@/components/admin/advanced-settings";

export const metadata: Metadata = { title: "Advanced settings" };

/* Advanced settings (admin): the frame and sunglasses brand list
   (Requirements_Admin.md settings; moved here from the Frames lists 2026-11-30). */
export default function Page() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdvancedSettings />
    </Suspense>
  );
}
