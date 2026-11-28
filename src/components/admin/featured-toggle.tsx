"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFeatured } from "@/app/admin/(staff)/actions";

/* Admin only: a checkbox that puts an approved frame in the home page's
   Featured frames (or takes it off). Shows the new state straight away; the
   server action saves it and refreshes the public site. */
export function FeaturedToggle({ frameId, featured, label }: { frameId: string; featured: boolean; label: string }) {
  const [state, setState] = useOptimistic(featured);
  const [pending, start] = useTransition();
  return (
    <label className="consent feat-toggle">
      <input
        type="checkbox"
        aria-label={`On the home page: ${label}`}
        checked={state}
        disabled={pending}
        onChange={() => start(async () => { setState(!state); await toggleFeatured(frameId); })}
      />
      <span>On home page</span>
    </label>
  );
}
