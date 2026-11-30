"use client";

/* The Brands panel on the Frames and Sunglasses lists: one brand list for
   both (lens brands are separate). Anyone signed in adds a brand; only the
   admin deletes one, and only when no frame or sunglasses use it. Deleting
   asks once more before it happens. The server actions and the database
   check all of this again. */
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { addBrand, deleteBrand, type BrandResult } from "@/app/admin/(staff)/frames/actions";
import type { FrameBrandRow } from "@/lib/queries/admin";
import { AdminIcon } from "./admin-icons";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function BrandsPanel({ brands, admin, open = false }: { brands: FrameBrandRow[]; admin: boolean; open?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [said, setSaid] = useState<BrandResult | null>(null);

  async function run(p: Promise<BrandResult>) {
    setBusy(true); setSaid(null);
    try {
      const r = await p;
      setSaid(r);
      if (r.ok) router.refresh();
      return r.ok;
    } finally { setBusy(false); setAsking(null); }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(addBrand(name))) setName("");
  }

  return (
    <details className="apanel brands-panel" open={open}>
      <summary className="apanel__head"><h2><span>Brands ({brands.length})</span></h2></summary>
      <div className="apanel__body">
        <p className="brands-panel__intro">One list for frames and sunglasses. {admin ? "A brand can be deleted once no frame uses it." : "Only an admin can delete a brand."}</p>
        <form className="brands-panel__add" onSubmit={add} noValidate>
          <div className="ffield" style={{ marginBottom: 0, flex: "1 1 14rem" }}>
            <label htmlFor="brand-new">New brand</label>
            <input id="brand-new" type="text" maxLength={40} placeholder="The brand name, as written on the frame" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className="btn btn--primary" type="submit" disabled={busy || !name.trim()}><AdminIcon name="plus" className="icon icon--sm" />Add brand</button>
        </form>
        <p className="brands-panel__said" role="status" aria-live="polite">
          {said && (said.ok ? said.message : <span className="ferr">{said.error}</span>)}
        </p>
        <ul className="brands-panel__list">
          {brands.map((b) => {
            const uses = b.frames + b.sunglasses;
            return (
              <li key={b.id}>
                <span className="brands-panel__name"><b>{b.name}</b>
                  <span>{uses ? [b.frames && plural(b.frames, "frame", "frames"), b.sunglasses && plural(b.sunglasses, "pair of sunglasses", "pairs of sunglasses")].filter(Boolean).join(" · ") : "Not used yet"}</span>
                </span>
                {admin && (asking === b.id ? (
                  <span className="brands-panel__ask">
                    <button className="btn btn--primary btn--sm" type="button" disabled={busy} onClick={() => run(deleteBrand(b.id))}>Delete {b.name}</button>
                    <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => setAsking(null)}>Keep</button>
                  </span>
                ) : (
                  <button className="btn btn--outline-dark btn--sm" type="button" disabled={busy || uses > 0} aria-label={`Delete ${b.name}`}
                    title={uses ? "Used by frames: change or delete those first" : undefined} onClick={() => { setSaid(null); setAsking(b.id); }}>Delete</button>
                ))}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
