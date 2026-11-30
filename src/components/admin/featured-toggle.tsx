"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toggleFeatured } from "@/app/admin/(staff)/actions";
import { FEATURED_MAX } from "@/lib/featured";

/* Admin only: a checkbox that puts an approved frame in the home page's
   Premium frames (or takes it off). Shows the new state straight away; the
   server action saves it and refreshes the public site. A pick beyond
   FEATURED_MAX is refused, and the checkbox says why. */
export function FeaturedToggle({ frameId, featured, label }: { frameId: string; featured: boolean; label: string }) {
  const [state, setState] = useOptimistic(featured);
  const [pending, start] = useTransition();
  const [full, setFull] = useState(false);
  return (
    <span className="feat-toggle__wrap">
      <label className="consent feat-toggle">
        <input
          type="checkbox"
          aria-label={`On the home page: ${label}`}
          checked={state}
          disabled={pending}
          onChange={() => start(async () => {
            setFull(false);
            setState(!state);
            const r = await toggleFeatured(frameId);
            if (!r.ok && "full" in r && r.full) setFull(true);
          })}
        />
        <span>On home page</span>
      </label>
      {full && <span className="feat-toggle__full" role="alert">{FEATURED_MAX} frames are already on the home page. Untick one first.</span>}
    </span>
  );
}
