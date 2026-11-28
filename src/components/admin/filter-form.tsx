"use client";

/* Staff-list filters that apply on their own (frames, sunglasses, lenses,
   bookings): a dropdown or date applies as soon as it changes, the search box
   a moment after typing stops. It stays a plain GET form, so the filters live
   in the address, and without the script Enter still applies them.
   `ClearFilters` puts every field back to its `data-clear` value (empty when
   there's none) and applies that. */
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { AdminIcon } from "./admin-icons";

const TYPING_DELAY = 400;

type Field = HTMLInputElement | HTMLSelectElement;

export function FilterForm({ action, children, ...rest }: { action: string; children: ReactNode; role?: string; "aria-label": string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (form: HTMLFormElement) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim()) params.set(k, v.trim());
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${action}?${qs}` : action, { scroll: false }));
  };

  const onChange = (e: FormEvent<HTMLFormElement>) => {
    const field = e.target as Field;
    const form = e.currentTarget;
    if (field instanceof HTMLInputElement && (field.type === "text" || field.type === "search")) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => apply(form), TYPING_DELAY);
    } else {
      apply(form);
    }
  };

  return (
    <form className="adm-tools" action={action} {...rest} onChange={onChange}
      onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>
      {children}
    </form>
  );
}

export function ClearFilters({ href }: { href: string }) {
  const clear = (e: MouseEvent<HTMLAnchorElement>) => {
    const form = e.currentTarget.closest("form");
    if (!form) return;
    e.preventDefault();
    for (const el of form.querySelectorAll<Field>("input[name], select[name]")) el.value = el.dataset.clear ?? "";
    form.requestSubmit();
  };
  return (
    <a className="btn btn--outline-dark" href={href} onClick={clear}>
      <AdminIcon name="x" className="icon icon--sm" />Clear filters
    </a>
  );
}
