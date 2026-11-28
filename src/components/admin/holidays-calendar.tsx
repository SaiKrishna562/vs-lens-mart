"use client";

/* Branch holidays (Requirements_Admin.md section 14; not mocked up): a month
   calendar of both branches, a panel for the chosen day, the add / edit form
   and the lists. Holidays can be closed all day or open part of the day, for
   one date or repeating every week, month or year, and a single date of a
   repeating holiday can be opened as usual. Staff see it all read-only; the
   server action and the database check the admin role again. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { deleteClosure, saveClosure } from "@/app/admin/(staff)/holidays/actions";
import { fieldErrors } from "@/lib/booking-rules";
import { closureFields } from "@/lib/branch-rules";
import {
  dayRule, describeEntry, describeKind, describeRepeat, longDay, monthGrid, monthPosition, nextDates, occursOn, ordinalDate, time12h,
  type DayRule, type HolidayEntry, type HolidayKind, type Repeat,
} from "@/lib/holiday-rules";
import { AdminIcon } from "./admin-icons";

export type HolidayRow = HolidayEntry & { id: string; branch: string | null };
export type HolidayBranch = { slug: string; name: string; opens: string; closes: string };

type Every = "" | "week" | "month" | "year";
type Form = {
  id?: string; day: string; branch: string; every: Every; monthBy: "date" | "weekday"; until: string;
  kind: HolidayKind; opens: string; closes: string; note: string;
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK_HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const repeatOf = (f: Form): Repeat =>
  f.every === "week" ? "weekly" : f.every === "year" ? "yearly" : f.every === "month" ? (f.monthBy === "date" ? "monthly_date" : "monthly_weekday") : "none";
const short = (r: Exclude<DayRule, { state: "normal" }>) => (r.state === "closed" ? "Closed" : `${time12h(r.opens)}–${time12h(r.closes)}`);
const sameRule = (a: DayRule, b: DayRule) => JSON.stringify({ ...a, note: null }) === JSON.stringify({ ...b, note: null });

export function HolidaysCalendar({ entries, branches, admin, today }: { entries: HolidayRow[]; branches: HolidayBranch[]; admin: boolean; today: string }) {
  const router = useRouter();
  const [view, setView] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selected, setSelected] = useState(today);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ text: string; bookings: number; firstDay: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<HolidayRow | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dlg = useRef<HTMLDialogElement>(null);

  const branchName = (slug: string | null) => (slug ? branches.find((b) => b.slug === slug)?.name ?? slug : "Both branches");
  const ruleAt = (b: HolidayBranch, day: string) => dayRule(entries, b.slug, day, { opens: b.opens, closes: b.closes });

  useEffect(() => {
    if (removing && !dlg.current?.open) dlg.current?.showModal();
    if (!removing && dlg.current?.open) dlg.current.close();
  }, [removing]);

  /** The marks for one day: one for both branches when they match, else one per branch. */
  function marks(day: string): { label: string; rule: Exclude<DayRule, { state: "normal" }> }[] {
    const rules = branches.map((b) => ({ b, r: ruleAt(b, day) }));
    const special = rules.filter((x) => x.r.state !== "normal") as { b: HolidayBranch; r: Exclude<DayRule, { state: "normal" }> }[];
    if (!special.length) return [];
    if (special.length === branches.length && special.every((x) => sameRule(x.r, special[0].r))) return [{ label: "Both", rule: special[0].r }];
    return special.map((x) => ({ label: x.b.name, rule: x.r }));
  }

  function openForm(f: Partial<Form>) {
    setErrors({}); setDone(null);
    setForm({ day: selected >= today ? selected : today, branch: "", every: "", monthBy: "date", until: "", kind: "closed", opens: "", closes: "", note: "", ...f });
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  const editForm = (e: HolidayRow) => openForm({
    id: e.id, day: e.day, branch: e.branchSlug ?? "", until: e.until ?? "", kind: e.kind, opens: e.opens ?? "", closes: e.closes ?? "", note: e.note ?? "",
    every: e.repeat === "weekly" ? "week" : e.repeat === "yearly" ? "year" : e.repeat === "none" ? "" : "month",
    monthBy: e.repeat === "monthly_weekday" ? "weekday" : "date",
  });

  async function send(f: Form) {
    const fields = { day: f.day, branch: f.branch, repeat: repeatOf(f), until: f.every ? f.until : "", kind: f.kind, opens: f.opens, closes: f.closes, note: f.note };
    const check = closureFields.safeParse(fields);
    if (!check.success) { setErrors(fieldErrors(check.error)); return false; }
    setErrors({}); setBusy(true); setDone(null);
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    if (f.id) fd.set("id", f.id);
    try {
      const r = await saveClosure(fd);
      if (!r.ok) { setErrors(r.errors); return false; }
      const entry = { ...check.data, branchSlug: check.data.branch } as HolidayEntry;
      setDone({ text: `Saved. ${describeEntry(entry, branchName(entry.branchSlug))}.`, bookings: r.bookings, firstDay: r.firstDay });
      setSelected(f.day);
      setView({ y: Number(f.day.slice(0, 4)), m: Number(f.day.slice(5, 7)) });
      router.refresh();
      return true;
    } finally { setBusy(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form && (await send(form))) setForm(null);
  }

  const move = (n: number) => setView((v) => { const m = v.m + n; return { y: v.y + Math.floor((m - 1) / 12), m: ((m - 1 + 120) % 12) + 1 }; });
  const weeks = monthGrid(view.y, view.m);
  // Years in the picker: 2 back to 10 ahead, plus whatever year is on show (the arrows can go further)
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([...Array.from({ length: 13 }, (_, i) => thisYear - 2 + i), view.y])].sort((a, b) => a - b);
  const onDay = entries.filter((e) => occursOn(e, selected));
  const repeating = entries.filter((e) => e.repeat !== "none" && (!e.until || e.until >= today));
  const upcoming = entries.filter((e) => e.repeat === "none" && e.day >= today);
  const past = entries.filter((e) => (e.repeat === "none" && e.day < today) || (e.repeat !== "none" && e.until && e.until < today)).reverse();
  // Branches where a repeating holiday changes the chosen day and no one-off overrides it yet
  const canOpen = selected >= today ? branches.filter((b) => {
    const mine = onDay.filter((e) => e.branchSlug === null || e.branchSlug === b.slug);
    return mine.some((e) => e.repeat !== "none") && !mine.some((e) => e.repeat === "none") && ruleAt(b, selected).state !== "normal";
  }) : [];

  const row = (e: HolidayRow, canEdit: boolean) => (
    <div className="bk-row hol-row" key={e.id}>
      <span className="bk-row__time">{longDay(e.day).slice(0, -5)}<br />{e.day.slice(0, 4)}</span>
      <span className="bk-row__who">
        <b>{e.branch ?? "Both branches"} · {describeKind(e)}</b>
        <span>{e.repeat === "none" ? "This date only" : `Repeats ${describeRepeat(e.repeat, e.day)}${e.until ? `, until ${longDay(e.until)}` : ""}`}</span>
        {e.note && <span>{e.note}</span>}
      </span>
      {canEdit && (
        <span className="bk-row__ctl">
          <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => editForm(e)} aria-label={`Edit ${describeEntry(e, e.branch ?? "Both branches")}`}>Edit</button>
          <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => setRemoving(e)} aria-label={`Remove ${describeEntry(e, e.branch ?? "Both branches")}`}>Remove</button>
        </span>
      )}
    </div>
  );

  const err = (k: string) => errors[k] && <span className="ferr">{errors[k]}</span>;
  const set = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));
  const preview = form && closureFields.safeParse({ day: form.day, branch: form.branch, repeat: repeatOf(form), until: form.every ? form.until : "", kind: form.kind, opens: form.opens, closes: form.closes, note: form.note });
  const previewEntry = preview?.success ? ({ ...preview.data, branchSlug: preview.data.branch } as HolidayEntry) : null;
  const normalHours = branches.length ? `${time12h(branches[0].opens)}–${time12h(branches[0].closes)}` : "";

  return (
    <>
      {done && (
        <div className="fbanner" role="status">
          <b>{done.text}</b>
          {done.bookings > 0 && done.firstDay && (
            <span>{done.bookings} booking{done.bookings === 1 ? " is" : "s are"} already on a day this closes or outside these hours: call {done.bookings === 1 ? "that customer" : "them"} to move. <Link href={`/admin/bookings?day=${done.firstDay}&branch=both`}>See the bookings</Link></span>
          )}
        </div>
      )}

      <div className="hol-layout">
        <section className="apanel hol-cal" aria-labelledby="cal-title">
          <div className="apanel__head">
            <h2 id="cal-title" aria-live="polite"><AdminIcon name="cal" />{MONTH_NAMES[view.m - 1]} {view.y}</h2>
            <div className="hol-cal__nav">
              <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => move(-1)} aria-label="Previous month">‹</button>
              {/* Jump straight to any month and year */}
              <select className="adm-select hol-cal__pick" aria-label="Month" value={view.m} onChange={(e) => setView((v) => ({ ...v, m: Number(e.target.value) }))}>
                {MONTH_NAMES.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </select>
              <select className="adm-select hol-cal__pick" aria-label="Year" value={view.y} onChange={(e) => setView((v) => ({ ...v, y: Number(e.target.value) }))}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => move(1)} aria-label="Next month">›</button>
              <button className="btn btn--outline-dark btn--sm" type="button" onClick={() => { setView({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }); setSelected(today); }}>Today</button>
            </div>
          </div>
          <div className="apanel__body">
            <div className="hol-cal__grid" role="group" aria-label={`${MONTH_NAMES[view.m - 1]} ${view.y}`}>
              {WEEK_HEAD.map((d) => <span className="hol-cal__wd" aria-hidden="true" key={d}>{d}</span>)}
              {weeks.flat().map((day, i) => {
                if (!day) return <span className="hol-cal__pad" aria-hidden="true" key={`pad-${i}`} />;
                const m = marks(day);
                const state = m.some((x) => x.rule.state === "closed") ? "closed" : m.length ? "hours" : "";
                const says = m.length ? m.map((x) => `${x.label === "Both" ? "both branches" : x.label} ${x.rule.state === "closed" ? "closed" : `open ${short(x.rule)}`}`).join(", ") : "open as usual";
                return (
                  <button type="button" key={day}
                    className={`hol-day ${state ? `hol-day--${state}` : ""} ${day === today ? "is-today" : ""} ${day === selected ? "is-selected" : ""} ${day < today ? "is-past" : ""}`}
                    aria-pressed={day === selected} aria-label={`${longDay(day)}: ${says}`} onClick={() => setSelected(day)}>
                    <span className="hol-day__num">{Number(day.slice(8))}</span>
                    {m.map((x) => (
                      <span className={`hol-mark hol-mark--${x.rule.state}`} key={x.label}>
                        <span className="hol-mark__who">{x.label === "Both" ? "Both" : x.label.slice(0, 3)}</span> {short(x.rule)}
                      </span>
                    ))}
                  </button>
                );
              })}
            </div>
            <p className="hol-legend"><span className="hol-mark hol-mark--closed">Closed</span> <span className="hol-mark hol-mark--hours">Part day</span> Tap a day to see or change it.</p>
          </div>
        </section>

        <section className="apanel hol-daypanel" aria-labelledby="day-title">
          <div className="apanel__head"><h2 id="day-title">{longDay(selected)}</h2></div>
          <div className="apanel__body">
            <ul className="hol-status">
              {branches.map((b) => {
                const r = ruleAt(b, selected);
                return <li key={b.slug}><b>{b.name}</b>{r.state === "normal" ? `Open as usual, ${time12h(b.opens)}–${time12h(b.closes)}` : r.state === "closed" ? `Closed${r.note ? ` (${r.note})` : ""}` : `Open ${short(r)} only${r.note ? ` (${r.note})` : ""}`}</li>;
              })}
            </ul>
            {onDay.length > 0 && (
              <div className="bk-list">{onDay.map((e) => row(e, admin))}</div>
            )}
            {admin && (
              <div className="hol-actions">
                {selected >= today && <button className="btn btn--primary btn--sm" type="button" onClick={() => openForm({ day: selected })}><AdminIcon name="plus" className="icon icon--sm" />Add a holiday on this day</button>}
                {canOpen.map((b) => (
                  <button className="btn btn--outline-dark btn--sm" type="button" key={b.slug} disabled={busy}
                    onClick={() => send({ day: selected, branch: b.slug, every: "", monthBy: "date", until: "", kind: "open", opens: "", closes: "", note: "" })}>
                    Open {b.name} as usual on this date
                  </button>
                ))}
              </div>
            )}
            {errors.form && !form && <span className="ferr" role="alert">{errors.form}</span>}
          </div>
        </section>
      </div>

      {!admin && <p className="adm-readonly">Only an admin can add, change or remove holidays. Ask the admin if a day is missing.</p>}
      {admin && !form && (
        <div className="hol-add"><button className="btn btn--primary" type="button" onClick={() => openForm({})}><AdminIcon name="plus" className="icon icon--sm" />Add a holiday</button></div>
      )}

      {admin && form && (
        <form ref={formRef} className="fsec hol-form" noValidate onSubmit={submit} aria-labelledby="h-add">
          <h2 className="fsec__title" id="h-add">{form.id ? "Change this holiday" : "Add a holiday"}</h2>
          {errors.form && <span className="ferr" role="alert">{errors.form}</span>}
          <div className="fgrid">
            <div className={`ffield ${errors.day ? "has-error" : ""}`}>
              <label htmlFor="h-day">{form.every ? "First date" : "Date"}</label>
              <input id="h-day" type="date" min={form.every || form.id ? undefined : today} value={form.day} onChange={(e) => set({ day: e.target.value })} />
              {err("day")}
            </div>
            <div className={`ffield ${errors.branch ? "has-error" : ""}`}>
              <label htmlFor="h-branch">Branch</label>
              <select id="h-branch" value={form.branch} onChange={(e) => set({ branch: e.target.value })}>
                <option value="">Both branches</option>
                {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </select>
              {err("branch")}
            </div>
          </div>

          <fieldset className={`ffield hol-fs ${errors.kind ? "has-error" : ""}`}>
            <legend>On this day the branch is</legend>
            <div className="chips-pick">
              {([["closed", "Closed all day"], ["hours", "Open part of the day"], ...(form.every ? [] : [["open", "Open as usual"]])] as [HolidayKind, string][]).map(([k, label]) => (
                <label className="rchoice" key={k}><input type="radio" name="h-kind" value={k} checked={form.kind === k} onChange={() => set({ kind: k })} /><span>{label}</span></label>
              ))}
            </div>
            {form.kind === "open" && <span className="ffield__hint">Use this to open one date of a repeating holiday.</span>}
            {err("kind")}
          </fieldset>

          {form.kind === "hours" && (
            <div className="fgrid">
              <div className={`ffield ${errors.opens ? "has-error" : ""}`}>
                <label htmlFor="h-opens">Opens at</label>
                <input id="h-opens" type="time" value={form.opens} onChange={(e) => set({ opens: e.target.value })} />
                {err("opens")}
              </div>
              <div className={`ffield ${errors.closes ? "has-error" : ""}`}>
                <label htmlFor="h-closes">Closes at</label>
                <input id="h-closes" type="time" value={form.closes} onChange={(e) => set({ closes: e.target.value })} />
                {err("closes")}
              </div>
              <span className="ffield__hint ffield--wide">Working hours for this day. Normal hours: {normalHours}. Bookings are offered only inside these hours.</span>
            </div>
          )}

          <fieldset className="ffield hol-fs">
            <legend>Repeats <span className="ffield__hint">(leave all unticked for this date only)</span></legend>
            {([["week", "Every week", form.day ? `every ${longDay(form.day).split(" ")[0]}` : ""],
              ["month", "Every month", ""],
              ["year", "Every year", form.day ? `on ${longDay(form.day).split(" ").slice(1, 3).join(" ")}` : ""]] as [Every, string, string][]).map(([k, label, hint]) => (
              <label className="consent" key={k}>
                <input type="checkbox" checked={form.every === k}
                  onChange={(e) => set({ every: e.target.checked ? k : "", kind: e.target.checked && form.kind === "open" ? "closed" : form.kind })} />
                <span>{label}{hint && <span className="ffield__hint"> ({hint})</span>}</span>
              </label>
            ))}
            {form.every === "month" && form.day && (
              <div className="chips-pick hol-monthby" role="radiogroup" aria-label="Every month on">
                <label className="rchoice"><input type="radio" name="h-monthby" checked={form.monthBy === "date"} onChange={() => set({ monthBy: "date" })} /><span>On the {ordinalDate(Number(form.day.slice(8)))}</span></label>
                <label className="rchoice"><input type="radio" name="h-monthby" checked={form.monthBy === "weekday"} onChange={() => set({ monthBy: "weekday" })} /><span>On the {monthPosition(form.day).label}</span></label>
              </div>
            )}
          </fieldset>

          {form.every && (
            <div className={`ffield ${errors.until ? "has-error" : ""}`}>
              <label htmlFor="h-until">Until <span className="ffield__hint">(optional: leave empty to keep repeating)</span></label>
              <input id="h-until" type="date" min={form.day || undefined} value={form.until} onChange={(e) => set({ until: e.target.value })} />
              {err("until")}
            </div>
          )}

          <div className={`ffield ${errors.note ? "has-error" : ""}`}>
            <label htmlFor="h-note">Note <span className="ffield__hint">(optional, shown on the Contact page)</span></label>
            <input id="h-note" type="text" maxLength={60} placeholder="For example: Diwali, or Weekly off" value={form.note} onChange={(e) => set({ note: e.target.value })} />
            {err("note")}
          </div>

          {previewEntry && (
            <p className="hol-summary" aria-live="polite">
              <b>{describeEntry(previewEntry, branchName(previewEntry.branchSlug))}.</b>
              {previewEntry.repeat !== "none" && <> Next: {nextDates(previewEntry, today, 3).map((d) => longDay(d).slice(0, -5)).join(", ") || "no more dates"}.</>}
            </p>
          )}

          <div className="factions">
            <span className="factions__note" aria-live="polite">{busy ? "Saving…" : ""}</span>
            <button className="btn btn--outline-dark" type="button" onClick={() => { setForm(null); setErrors({}); }}>Cancel</button>
            <button className="btn btn--primary" type="submit" disabled={busy}>{form.id ? "Save changes" : "Add holiday"}</button>
          </div>
        </form>
      )}

      <section className="apanel" aria-labelledby="h-rep" style={{ marginTop: 24 }}>
        <div className="apanel__head"><h2 id="h-rep"><span>Repeating holidays ({repeating.length})</span></h2></div>
        <div className="apanel__body"><div className="bk-list">
          {repeating.length === 0 ? <p className="apanel__empty">No repeating holidays. Tick Every week, month or year when adding one.</p> : repeating.map((e) => row(e, admin))}
        </div></div>
      </section>
      <section className="apanel" aria-labelledby="h-up" style={{ marginTop: 16 }}>
        <div className="apanel__head"><h2 id="h-up"><span>Coming up, one date only ({upcoming.length})</span></h2></div>
        <div className="apanel__body"><div className="bk-list">
          {upcoming.length === 0 ? <p className="apanel__empty">No single-date holidays coming up.</p> : upcoming.map((e) => row(e, admin))}
        </div></div>
      </section>
      {past.length > 0 && (
        <details className="apanel" style={{ marginTop: 16 }}>
          <summary className="apanel__head"><h2><span>Past holidays ({past.length})</span></h2></summary>
          <div className="apanel__body"><div className="bk-list">{past.map((e) => row(e, false))}</div></div>
        </details>
      )}

      <dialog className="adm-dialog" ref={dlg} onClose={() => setRemoving(null)} aria-labelledby="hd-title">
        {removing && (
          <>
            <h2 id="hd-title">{removing.repeat === "none" ? "Remove this holiday?" : "Remove this repeating holiday?"}</h2>
            <p>{describeEntry(removing, removing.branch ?? "Both branches")}. {removing.repeat === "none" ? "Customers can book that day again." : "It stops on every date. To open just one date, use “Open as usual” on that day instead."}</p>
            <div className="adm-dialog__actions">
              <button className="btn btn--outline-dark" type="button" onClick={() => setRemoving(null)}>Cancel</button>
              <button className="btn btn--primary" type="button" onClick={async () => { const id = removing.id; setRemoving(null); await deleteClosure(id); router.refresh(); }}>Remove holiday</button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
