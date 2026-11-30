/* Staff area shell, dashboard and frames list (sprint 5.3 part A,
   Requirements_Admin.md sections 4, 5 and 7). Runs at 360 / 768 / 1440 px. */
import { FEATURED_MAX } from "../src/lib/featured";
import { expect, test, type Page } from "@playwright/test";
import { accounts, connect, type Role } from "./helpers";

const isDesktop = (p: Page) => (p.viewportSize()?.width ?? 0) >= 1024;

async function signInUI(page: Page, role: Role) {
  const a = accounts()[role];
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(a.email);
  await page.getByLabel("Password").fill(a.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Good (morning|afternoon|evening), ${a.name}[.]`) })).toBeVisible();
  return a;
}

// A frame made for these tests (committed, so the server sees it) and removed after
const fixture = { id: "", code: "", brand: "", colour: "" };
test.beforeAll(async () => {
  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  const one = async (sql: string, v: unknown[] = []) => (await c.query(sql, v)).rows[0];
  fixture.brand = (await one("insert into brands (name) values ('E2E Shell Brand ' || gen_random_uuid()) returning id")).id;
  fixture.colour = (await one("insert into colours (name) values ('E2E shell colour ' || gen_random_uuid()) returning id")).id;
  fixture.code = `E2E-S${Math.floor(Math.random() * 1e6)}`;
  fixture.id = (await one(
    `insert into frames (code, slug, brand_id, model, category, gender, colour_id, shape, price, available_at, status)
     values ($1, lower($1), $2, 'Shell Test Model', 'eyeglasses', 'unisex', $3, 'Round', 2222, 'both', 'approved') returning id`,
    [fixture.code, fixture.brand, fixture.colour])).id;
  await c.end();
});
test.afterAll(async () => {
  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  await c.query("delete from frames where id = $1", [fixture.id]);
  await c.query("delete from brands where id = $1", [fixture.brand]);
  await c.query("delete from colours where id = $1", [fixture.colour]);
  await c.end();
});

test("admin dashboard: to-do cards, approval queue, settings, and it fits the screen", async ({ page }) => {
  await signInUI(page, "admin");
  await expect(page.locator(".adm-todo a")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Waiting for your approval" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "On the site now" })).toBeVisible();
  if (!isDesktop(page)) await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator("#adm-side").getByRole("link", { name: "Staff accounts" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("staff dashboard: their own frames, no approval queue and no settings", async ({ page }) => {
  await signInUI(page, "staff");
  await expect(page.getByRole("heading", { name: "Your frames in progress" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Waiting for your approval" })).toHaveCount(0);
  await expect(page.locator("#adm-side").getByRole("link", { name: "Staff accounts" })).toHaveCount(0);
  // Staff see their own branch in the top bar; there's no branch box in the sidebar
  await expect(page.locator(".adm-user__branch")).toHaveCount(1);
  await expect(page.locator("#adm-side select, #adm-side address")).toHaveCount(0);
});

test("an admin works on both branches: no branch switcher or Add frame in the sidebar", async ({ page }) => {
  await signInUI(page, "admin");
  if (!isDesktop(page)) await page.getByRole("button", { name: "Menu" }).click();
  const side = page.locator("#adm-side");
  await expect(side.locator("select, address")).toHaveCount(0);
  await expect(side.getByRole("link", { name: "Add frame" })).toHaveCount(0);
  await expect(page.locator(".adm-user__branch")).toHaveCount(0);
  // The dashboard shows both branches, and today's bookings start on both
  await expect(page.locator(".adm-head")).toContainText("Admin · Both branches");
  await expect(page.getByRole("heading", { name: "Indresham branch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Patelguda branch" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Both branches" })).toBeChecked();
  await page.goto("/admin/bookings");
  await expect(page.locator("#branch")).toHaveValue("both");
});

test("featured frames: the admin ticks a frame for the home page; staff can't", async ({ page, browser }) => {
  // Staff: no checkbox, and the database refuses the change
  const staffPage = await (await browser.newContext()).newPage();
  await signInUI(staffPage, "staff");
  await staffPage.goto(`/admin/frames?q=${fixture.code}`);
  await expect(staffPage.locator(".dq-row", { hasText: fixture.code })).toHaveCount(1);
  await expect(staffPage.getByRole("checkbox", { name: /^On the home page/ })).toHaveCount(0);
  const app = await connect("app");
  await app.query("select set_config('app.role', 'staff', false)");
  await expect(app.query("update frames set is_featured = true where id = $1", [fixture.id])).rejects.toThrow(/Only an admin can choose the featured frames/);
  await app.end();

  await signInUI(page, "admin");
  await page.goto(`/admin/frames?q=${fixture.code}`);
  await page.waitForFunction(() => { const el = document.querySelector(".feat-toggle input"); return !!el && Object.keys(el).some((k) => k.startsWith("__react")); });
  const box = page.getByRole("checkbox", { name: /^On the home page: E2E Shell Brand .+ Shell Test Model$/ });
  await expect(box).not.toBeChecked();
  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  // Make room: this computer may already have the most picks, or more from before the limit
  // (the limit has its own test below). All picks are put back at the end.
  const before = (await c.query("select id from frames where is_featured")).rows.map((r) => r.id as string);
  const keep = (await c.query(`select id from frames where is_featured and status = 'approved' and is_active
    and category in ('eyeglasses', 'computer_glasses') order by id limit ${FEATURED_MAX - 1}`)).rows.map((r) => r.id as string);
  await c.query(`update frames set is_featured = (id = any($1)) where category in ('eyeglasses', 'computer_glasses')`, [keep]);
  await box.check();
  try {
    await expect.poll(async () => (await c.query("select is_featured from frames where id = $1", [fixture.id])).rows[0].is_featured).toBe(true);
    // The home page now shows only the picked frames, this one among them
    const picked = Number((await c.query(`select count(*) n from frames where is_featured and status = 'approved' and is_active
      and category in ('eyeglasses', 'computer_glasses')`)).rows[0].n);
    await page.goto("/");
    const names = page.locator("#frames-row .fcard__name");
    await expect(names.filter({ hasText: "Shell Test Model" })).toHaveCount(1);
    await expect(names).toHaveCount(Math.min(picked, FEATURED_MAX));
    // The list's "On the home page" filter finds it
    await page.goto("/admin/frames?status=featured");
    await expect(page.locator(".dq-row", { hasText: fixture.code })).toHaveCount(1);
  } finally {
    await c.query("update frames set is_featured = (id = any($1))", [before]);
    await c.end();
  }
});

test("premium frames: the admin can't put more than 8 frames on the home page", async ({ page }) => {
  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  const live = `status = 'approved' and is_active and category in ('eyeglasses', 'computer_glasses')`;
  // Remember the picks on this computer, then pick exactly 8 live frames (not the test frame)
  const before = (await c.query(`select id from frames where is_featured`)).rows.map((r) => r.id as string);
  const eight = (await c.query(`select id from frames where ${live} and id <> $1 order by id limit ${FEATURED_MAX}`, [fixture.id])).rows.map((r) => r.id as string);
  test.skip(eight.length < FEATURED_MAX, "needs 9 live frames (npm run db:seed)");
  try {
    await c.query("update frames set is_featured = (id = any($1))", [eight]);
    await signInUI(page, "admin");
    await page.goto(`/admin/frames?q=${fixture.code}`);
    await page.waitForFunction(() => { const el = document.querySelector(".feat-toggle input"); return !!el && Object.keys(el).some((k) => k.startsWith("__react")); });
    const box = page.getByRole("checkbox", { name: /^On the home page: E2E Shell Brand .+ Shell Test Model$/ });
    await box.check();
    await expect(page.getByRole("alert").filter({ hasText: `${FEATURED_MAX} frames are already on the home page. Untick one first.` })).toBeVisible();
    await expect(box).not.toBeChecked();
    expect((await c.query("select is_featured from frames where id = $1", [fixture.id])).rows[0].is_featured).toBe(false);
  } finally {
    await c.query("update frames set is_featured = (id = any($1))", [before]);
    await c.end();
  }
});

test("brands: in Advanced settings, admin only; a duplicate is refused, and a brand a frame uses can't be deleted", async ({ page, browser }) => {
  const name = `E2E Panel Brand ${Math.floor(Math.random() * 1e6)}`;
  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  try {
    // Staff: no Advanced settings link, no brands panel there or on the lists, and the database deletes nothing for them
    const staffPage = await (await browser.newContext()).newPage();
    await signInUI(staffPage, "staff");
    await expect(staffPage.locator("#adm-side").getByRole("link", { name: "Advanced settings" })).toHaveCount(0);
    await staffPage.goto("/admin/advanced");
    await expect(staffPage.getByText("Only an admin can change advanced settings.")).toBeVisible();
    await expect(staffPage.locator(".brands-panel")).toHaveCount(0);
    for (const list of ["/admin/frames", "/admin/sunglasses"]) {
      await staffPage.goto(list);
      await expect(staffPage.locator(".brands-panel"), list).toHaveCount(0);
    }
    await c.query("insert into brands (name) values ($1)", [`${name} staff`]);
    const app = await connect("app");
    await app.query("select set_config('app.role', 'staff', false)");
    expect((await app.query("delete from brands where name = $1", [`${name} staff`])).rowCount, "row-level security: staff delete nothing").toBe(0);
    await app.end();
    await c.query("delete from brands where name = $1", [`${name} staff`]);

    // Admin: Settings > Advanced settings, the panel already open
    await signInUI(page, "admin");
    // Under Settings in the sidebar (a closed drawer on phones and tablets, so open the page directly)
    await expect(page.locator("#adm-side").getByRole("link", { name: "Advanced settings" })).toHaveAttribute("href", "/admin/advanced");
    await page.goto("/admin/advanced");
    await expect(page.getByRole("heading", { level: 1, name: "Advanced settings" })).toBeVisible();
    await page.waitForFunction(() => { const el = document.querySelector("#brand-new"); return !!el && Object.keys(el).some((k) => k.startsWith("__react")); });
    await expect(page.locator(".brands-panel")).toHaveAttribute("open", "");
    await page.getByLabel("New brand").fill(name);
    await page.getByRole("button", { name: "Add brand" }).click();
    await expect(page.locator(".brands-panel__said")).toContainText(`Added "${name}"`);
    await expect(page.locator(".brands-panel__list li", { hasText: name }).first()).toContainText("Not used yet");
    await page.getByLabel("New brand").fill(name.toLowerCase());
    await page.getByRole("button", { name: "Add brand" }).click();
    await expect(page.locator(".brands-panel__said")).toContainText("is already in the list");
    const used = page.locator(".brands-panel__list li", { hasText: /E2E Shell Brand/ });
    await expect(used.getByRole("button", { name: /^Delete/ })).toBeDisabled();
    await expect(used).toContainText("1 frame");
    const row = page.locator(".brands-panel__list li", { hasText: new RegExp(`^${name}`) });
    await row.getByRole("button", { name: `Delete ${name}` }).click();
    await row.getByRole("button", { name: `Delete ${name}` }).click(); // the confirming button
    await expect(page.locator(".brands-panel__said")).toContainText(`Deleted "${name}"`);
    expect((await c.query("select count(*)::int n from brands where name = $1", [name])).rows[0].n).toBe(0);
  } finally {
    await c.query("delete from brands where name like 'E2E Panel Brand%'");
    await c.end();
  }
});

test("frames list: search finds a frame, and Sold out saves to the database", async ({ page }) => {
  await signInUI(page, "staff");
  await page.goto(`/admin/frames?q=${fixture.code}`);
  const row = page.locator(".dq-row", { hasText: fixture.code });
  await expect(row).toHaveCount(1);
  const toggle = row.getByRole("switch");
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(row.locator(".switch__text b")).toHaveText("Sold out");

  const c = await connect("owner");
  await c.query("select set_config('app.role', 'admin', false)");
  await expect.poll(async () => (await c.query("select availability from frames where id = $1", [fixture.id])).rows[0].availability).toBe("sold_out");
  await page.reload();
  await expect(page.locator(".dq-row", { hasText: fixture.code }).getByRole("switch")).toBeChecked();
  await c.end();
});

test("list filters apply on their own, and Clear filters resets them (no Show button)", async ({ page }) => {
  await signInUI(page, "staff");
  await page.goto("/admin/frames");
  const form = page.getByRole("search", { name: "Find frames" });
  // Wait until React has attached to the form, so the change events are heard
  await page.waitForFunction(() => {
    const el = document.querySelector("form.adm-tools");
    return !!el && Object.keys(el).some((k) => k.startsWith("__react"));
  });
  await expect(form.getByRole("button", { name: "Show" })).toHaveCount(0);

  await form.getByLabel("Status").selectOption("approved");
  await expect(page).toHaveURL(/\/admin\/frames\?status=approved$/);
  await form.getByLabel("Search code, brand or model").fill(fixture.code);
  await expect(page).toHaveURL(new RegExp(`status=approved&q=${fixture.code}$|q=${fixture.code}&status=approved$`));
  await expect(page.locator(".dq-row")).toHaveCount(1);
  await expect(page.locator(".adm-head p")).toContainText("1 frames match these filters");

  await form.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/admin\/frames$/);
  await expect(form.getByLabel("Status")).toHaveValue("");
  await expect(form.getByLabel("Search code, brand or model")).toHaveValue("");
  await expect(page.locator(".adm-head p")).not.toContainText("match these filters");
});

test("unknown staff pages show not found", async ({ page }) => {
  await signInUI(page, "staff");
  // The staff shell streams in after the sign-in check, so the status line is already
  // sent (200) when a page turns out not to exist; the content still says so.
  await page.goto("/admin/not-a-real-section");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  await expect(page.getByRole("link", { name: "Back to the dashboard" })).toHaveAttribute("href", "/admin");
  await expect(page.locator(".adm-top"), "inside the staff shell, not the public page").toBeVisible();
  await expect(page.locator(".site-header")).toHaveCount(0);
});

test("phones and tablets: Add frame floats on lists, but never over a form's Save bar", async ({ page }) => {
  test.skip(isDesktop(page), "the floating button is for screens under 1024 px");
  await signInUI(page, "staff");
  const fab = page.locator(".adm-fab");
  await expect(fab, "dashboard").toBeVisible();
  for (const path of ["/admin/eye-camps/new", "/admin/lenses/new", "/admin/frames/new"]) {
    await page.goto(path);
    await expect(page.locator(".factions").first(), path).toBeVisible();
    await expect(fab, path).toBeHidden();
  }
  await page.goto("/admin/eye-camps");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(fab, "camps list").toBeVisible();
});
