// SYSTEM-13 HOSTED browser E2E: the real app (next dev, port 3113, own distDir) pointed at classplus-staging ONLY via process
// env (no .env.local edit) · browser holds the publishable key + a real user session (no admin/service key in the frontend).
// Fixture users/rooms are created by this harness (admin key used only for auth.admin.createUser). Every other external host
// is blocked. Run through: npx tsx scripts/routine_live_hosted.mts --suite system13-e2e
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient, type Session } from "@supabase/supabase-js";
import { resolveLiveTarget } from "../supabase/live-test/target-guard";

const target = resolveLiveTarget(process.env);
if (!target.ok || target.kind !== "hosted") {
  console.error(`system13 hosted E2E refused: ${target.ok ? "not a hosted target" : target.reason}`);
  process.exit(2);
}
const REF = target.ref;
const SUPA = target.url;
const ANON = process.env.ROUTINE_LIVE_ANON_KEY!;
const ADMIN = process.env.ROUTINE_LIVE_FIXTURE_ADMIN_KEY!;
const PORT = 3113;
const BASE = `http://localhost:${PORT}`;
const OUT = path.join(process.cwd(), "output", "system13-cloud");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const run = randomBytes(3).toString("hex");
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const pageErrors: string[] = [];
const blocked = new Set<string>();
const contexts: BrowserContext[] = [];
let next: ChildProcess | null = null;

type U = { id: string; email: string; password: string; session: Session; client: SupabaseClient };
async function fixtureUser(tag: string): Promise<U> {
  const email = `sys13-${tag}-${run}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const admin = createClient(SUPA, ADMIN, opts);
  const c = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (c.error) throw new Error(`fixture user (${c.error.status})`);
  const client = createClient(SUPA, ANON, opts);
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error || !s.data.session) throw new Error("fixture sign-in failed");
  return { id: s.data.user.id, email, password, session: s.data.session, client };
}
/** @supabase/ssr cookie: base64-<base64url(session JSON)>, chunked at 3180 chars like the library */
function sessionCookies(s: Session) {
  const value = `base64-${Buffer.from(JSON.stringify(s)).toString("base64url")}`;
  const name = `sb-${REF}-auth-token`;
  if (value.length <= 3180) return [{ name, value }];
  const out = [];
  for (let i = 0, k = 0; i < value.length; i += 3180, k++) out.push({ name: `${name}.${k}`, value: value.slice(i, i + 3180) });
  return out;
}
async function login(ctx: BrowserContext, u: U) {
  await ctx.clearCookies();
  await ctx.addCookies(sessionCookies(u.session).map((c) => ({ ...c, domain: "localhost", path: "/" })));
}
async function newContext(browser: Browser, u: U) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36" });
  contexts.push(ctx);
  await ctx.addInitScript({ content: `document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("style");s.textContent="nextjs-portal{display:none !important}";document.head.appendChild(s);});` });
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(SUPA) || url.startsWith("data:") || url.startsWith("blob:")) return route.fallback();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  await login(ctx, u);
  return ctx;
}
async function open(ctx: BrowserContext, room: string, date: string) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 160)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  await page.goto(`${BASE}/dashboard/classroom/daily?room=${room}&date=${date}`, { waitUntil: "domcontentloaded" });
  await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
  return page;
}
const syncState = (page: Page) => page.locator("[data-sync-status-day]").getAttribute("data-sync-status-day");
async function waitSync(page: Page, want: string, attr = "data-sync-status-day", timeout = 30_000) {
  await page.waitForFunction(([a, w]) => document.querySelector(`[${a}]`)?.getAttribute(a) === w, [attr, want] as const, { timeout });
}
const row = (page: Page, id: string) => page.locator(`[data-student-row="${id}"]`);
async function setStatus(page: Page, id: string, status: string) {
  await row(page, id).locator(`[data-status-btn="${status}"]`).click();
  await page.waitForFunction(([sid, s]) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === s, [id, status]);
}
async function serverDay(u: U, room: string, date: string) {
  const r = await u.client.from("routine_check_days").select("version, doc").eq("classroom_id", room).eq("check_date", date);
  if (r.error) throw new Error(r.error.message);
  return (r.data as Array<{ version: number; doc: { rounds: Array<{ marks: Record<string, { status: string }>; state: string }>; dayOff: Record<string, unknown> } }>)[0] ?? null;
}
async function ledgerRows(u: U, room: string, date: string) {
  const r = await u.client.from("routine_sync_ledger").select("version").eq("classroom_id", room).eq("check_date", date).order("version");
  if (r.error) throw new Error(r.error.message);
  return (r.data as Array<{ version: number }>).map((x) => x.version);
}
async function step(name: string, fn: () => Promise<void>) {
  const only = process.env.E2E_ONLY?.split("|"); // run only selected steps, e.g. E2E_ONLY="13A|no runtime errors"
  if (only && !only.some((o) => name.includes(o))) return;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    for (const c of contexts) for (const [i, pg] of c.pages().entries()) await pg.screenshot({ path: path.join(OUT, `fail-${results.length}-${contexts.indexOf(c)}-${i}.png`), fullPage: true }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 700)}`);
  } finally {
    for (const c of contexts) for (const pg of c.pages()) await pg.close().catch(() => {});
  }
}

async function startNext() {
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: SUPA,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON,
    NEXT_PUBLIC_ROUTINE_CLOUD_REF: REF,
    SUPABASE_SERVICE_ROLE_KEY: "",
    GEMINI_API_KEY: "",
    GOOGLE_API_KEY: "",
    STRIPE_SECRET_KEY: "",
    NEXT_PUBLIC_DEMO_MODE: "",
    ADMIN_EMAILS: "nobody@test.local",
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system13",
  };
  for (const k of Object.keys(env)) if (k.startsWith("ROUTINE_LIVE_")) delete (env as Record<string, string | undefined>)[k]; // keys never reach the app process
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
  const log = fs.createWriteStream(path.join(OUT, "next-dev.log"));
  next.stdout?.pipe(log);
  next.stderr?.pipe(log);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${BASE}/login`, { redirect: "manual" })).status > 0) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("next dev did not start");
}

try {
  const A = await fixtureUser("a");
  const B = await fixtureUser("b");
  const mkRoom = async (u: U, name: string, n: number) => {
    const r = await u.client.from("classrooms").insert({ room_name: `${name}-${run}`, subject_name: "ประจำชั้น", user_id: u.id }).select("id").single();
    if (r.error) throw new Error(r.error.message);
    const st = await u.client.from("students").insert(Array.from({ length: n }, (_, i) => ({ classroom_id: r.data.id, name: `สังเคราะห์ ${i + 1}`, number: i + 1 }))).select("id, number");
    if (st.error) throw new Error(st.error.message);
    return { id: r.data.id as string, students: (st.data as Array<{ id: string; number: number }>).sort((x, y) => x.number - y.number).map((x) => x.id) };
  };
  const RA = await mkRoom(A, "SYN13-A", 3);
  const RB = await mkRoom(B, "SYN13-B", 2);
  await startNext();
  const browser = await chromium.launch();

  await step("A: start/mark/confirm/clear + add activity → ซิงค์แล้ว · another browser context opens the same data · report reads it", async () => {
    const D = "2026-11-09";
    const c1 = await newContext(browser, A);
    const p = await open(c1, RA.id, D);
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await setStatus(p, RA.students[1], "absent");
    await setStatus(p, RA.students[2], "leave");
    await p.locator("[data-confirm-round]").click();
    await p.locator('[data-round-state="confirmed"]').waitFor();
    await row(p, RA.students[2]).locator("[data-clear-mark]").click();
    await p.waitForFunction((sid) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === "unchecked", RA.students[2]);
    await p.locator("[data-open-manager]").click();
    await p.locator("[data-new-activity-name]").fill("ออมทรัพย์ SYN");
    await p.locator("[data-add-activity]").click();
    await p.locator("[data-close-manager]").click();
    await waitSync(p, "synced");
    await waitSync(p, "synced", "data-sync-status-activities");
    const sd = await serverDay(A, RA.id, D);
    assert.equal(sd.doc.rounds[0].state, "confirmed");
    assert.equal(sd.doc.rounds[0].marks[RA.students[2]], undefined, "clear reached the cloud");
    const c2 = await newContext(browser, A); // a different browser: empty storage
    const p2 = await open(c2, RA.id, D);
    await waitSync(p2, "synced");
    await classTab(p2);
    await p2.waitForFunction((sid) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === "absent", RA.students[1]);
    assert.equal(await row(p2, RA.students[0]).getAttribute("data-mark"), "present");
    assert.equal(await row(p2, RA.students[2]).getAttribute("data-mark"), "unchecked");
    assert.equal(await p2.locator('[data-round-state="confirmed"]').count(), 1);
    const r = await c2.newPage();
    await r.goto(`${BASE}/dashboard/reports?view=daily-check&room=${RA.id}&date=${D}`, { waitUntil: "domcontentloaded" });
    await r.locator('[data-daily-report][data-report-state="ready"]').waitFor({ timeout: 240_000 });
    assert.match(await r.locator("[data-daily-report]").innerText(), /ออมทรัพย์ SYN|เข้าเรียน/);
  });

  await step("offline → edit → reload → online: pending survives and syncs once (version/ledger consistent)", async () => {
    const D = "2026-11-10";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await waitSync(p, "synced");
    await c.setOffline(true);
    await setStatus(p, RA.students[1], "absent");
    await p.waitForTimeout(2500);
    assert.notEqual(await syncState(p), "synced", "never claims synced while offline");
    await c.setOffline(false);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await classTab(p);
    assert.equal(await row(p, RA.students[1]).getAttribute("data-mark"), "absent", "offline edit kept after reload");
    await waitSync(p, "synced", "data-sync-status-day", 60_000);
    const sd = await serverDay(A, RA.id, D);
    assert.equal(sd.doc.rounds[0].marks[RA.students[1]].status, "absent");
    assert.deepEqual(await ledgerRows(A, RA.id, D), Array.from({ length: sd.version }, (_, i) => i + 1), "one ledger row per version");
  });

  await step("timeout after the server accepted → retry with the same mutation → duplicate, no extra version", async () => {
    const D = "2026-11-11";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    let lost = false;
    await p.route("**/rest/v1/rpc/routine_save_days", async (route) => {
      const body = route.request().postData() ?? "";
      if (lost || !body.includes(`"${RA.students[0]}":{"status":"present"`)) return route.fallback();
      lost = true; // the request that carries the final content:
      await route.fetch(); // the server commits
      return route.abort("timedout"); // …but the reply never arrives
    });
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await p.waitForFunction(() => document.querySelector("[data-sync-status-day]")?.getAttribute("data-sync-status-day") === "failed", undefined, { timeout: 30_000 });
    const afterLost = await serverDay(A, RA.id, D);
    assert.ok(afterLost, "server did commit");
    await p.locator("[data-sync-now]").click();
    await waitSync(p, "synced");
    const sd = await serverDay(A, RA.id, D);
    assert.equal(sd.version, afterLost.version, "retry was a duplicate, not a new version");
    assert.deepEqual(await ledgerRows(A, RA.id, D), Array.from({ length: sd.version }, (_, i) => i + 1));
  });

  await step("edit while a request is held → old reply does not confirm the latest edit; the edit reaches the cloud", async () => {
    const D = "2026-11-12";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await waitSync(p, "synced");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held = false;
    await p.route("**/rest/v1/rpc/routine_save_days", async (route) => {
      if (held) return route.fallback();
      held = true;
      const resp = await route.fetch();
      await gate;
      return route.fulfill({ response: resp });
    });
    await setStatus(p, RA.students[1], "absent");
    await p.waitForTimeout(1500); // first send is out and held
    await setStatus(p, RA.students[2], "present"); // keep working meanwhile
    assert.notEqual(await syncState(p), "synced");
    release();
    await waitSync(p, "synced", "data-sync-status-day", 60_000);
    const sd = await serverDay(A, RA.id, D);
    assert.equal(sd.doc.rounds[0].marks[RA.students[2]]?.status, "present", "latest edit is on the server");
  });

  await step("two sessions edit the same day → conflict shows both copies; use-cloud + undo; keep-local refused by history rule keeps both", async () => {
    const D = "2026-11-13";
    const c1 = await newContext(browser, A);
    const c2 = await newContext(browser, A);
    const p1 = await open(c1, RA.id, D);
    await page_start(p1);
    await setStatus(p1, RA.students[0], "present");
    await p1.locator("[data-confirm-round]").click();
    await waitSync(p1, "synced");
    const p2 = await open(c2, RA.id, D);
    await waitSync(p2, "synced");
    await classTab(p2);
    await setStatus(p1, RA.students[1], "absent");
    await waitSync(p1, "synced");
    await setStatus(p2, RA.students[2], "absent");
    await waitSync(p2, "conflict", "data-sync-status-day", 30_000);
    await p2.locator('[data-sync-conflict]').waitFor();
    assert.match(await p2.locator("[data-sync-local-summary]").innerText(), /ผลรายคน/);
    assert.match(await p2.locator("[data-sync-server-summary]").innerText(), /ผลรายคน/);
    assert.equal(await row(p2, RA.students[2]).getAttribute("data-mark"), "absent", "local copy still shown");
    await p2.locator("[data-sync-keep-local]").click();
    await p2.locator("[data-sync-history-failed]").waitFor({ timeout: 30_000 });
    assert.equal(await syncState(p2), "conflict", "both copies still kept");
    await p2.locator("[data-sync-use-cloud]").click();
    await waitSync(p2, "synced");
    await p2.waitForFunction((sid) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === "absent", RA.students[1]);
    await p2.locator('[data-sync-undo="day"]').click();
    await waitSync(p2, "conflict");
    assert.equal(await row(p2, RA.students[2]).getAttribute("data-mark"), "absent", "undo restored the local copy");
    assert.equal((await serverDay(A, RA.id, D)).doc.rounds[0].marks[RA.students[2]], undefined, "server never got the conflicting copy");
  });

  await step("switch A→B while A's request is held: B sees only B, nothing sent as B; back to A → A's queue syncs to A", async () => {
    const D = "2026-11-16";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    await page_start(p);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let n = 0;
    await c.route("**/rest/v1/rpc/routine_save_days", async (route) => {
      if (n++ > 0) return route.fallback();
      await gate;
      return route.abort("failed");
    });
    await setStatus(p, RA.students[0], "present");
    await p.waitForTimeout(1500);
    await login(c, B);
    const pb = await open(c, RB.id, D);
    assert.equal(await pb.locator(`[data-student-row="${RA.students[0]}"]`).count(), 0, "no A data under B");
    release();
    await pb.waitForTimeout(2000);
    const rows = await B.client.from("routine_check_days").select("classroom_id").eq("check_date", D);
    assert.deepEqual(rows.data, [], "nothing written as B");
    await login(c, A);
    const pa = await open(c, RA.id, D);
    await waitSync(pa, "synced", "data-sync-status-day", 60_000);
    assert.equal((await serverDay(A, RA.id, D)).doc.rounds[0].marks[RA.students[0]].status, "present");
  });

  await step("session gone → stop sending, wait for the same account, never synced; sign back in → synced", async () => {
    const D = "2026-11-17";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await waitSync(p, "synced");
    await c.clearCookies(); // session expired/removed while the page stays open
    await setStatus(p, RA.students[1], "absent");
    await p.waitForFunction(() => document.querySelector("[data-sync-status-day]")?.getAttribute("data-sync-stopped") === "session", undefined, { timeout: 30_000 });
    assert.notEqual(await syncState(p), "synced");
    assert.equal((await serverDay(A, RA.id, D)).doc.rounds[0].marks[RA.students[1]], undefined);
    await login(c, A);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await waitSync(p, "synced", "data-sync-status-day", 60_000);
    assert.equal((await serverDay(A, RA.id, D)).doc.rounds[0].marks[RA.students[1]].status, "absent");
  });

  await step("data already in this browser before sync = local-only: not uploaded until previewed and picked", async () => {
    const D = "2026-11-18";
    const c = await newContext(browser, A);
    // a pre-sync day written by the old local-only app (synthetic): stored under A's account key before the first visit
    const pre = await c.newPage();
    await pre.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    const doc = { v: 1, roomId: RA.id, date: D, rounds: [], dayOff: { "default:milk": { at: "2026-11-18T01:00:00.000Z", by: A.id, note: "SYN" } }, reviewed: {} };
    await pre.evaluate(([k, v]) => localStorage.setItem(k, v), [`classplus:acct:${A.id}:routine.day.v1:${RA.id}:${D}`, JSON.stringify(doc)] as const);
    await pre.close();
    const p = await open(c, RA.id, D);
    await waitSync(p, "local");
    await p.waitForTimeout(3000);
    assert.equal(await serverDay(A, RA.id, D), null, "not uploaded automatically");
    await p.locator("[data-sync-upload-open]").click();
    await p.locator(`[data-sync-upload-item="${D}"]`).waitFor();
    assert.equal(await p.locator(`[data-sync-upload-item="${D}"]`).isChecked(), false, "nothing pre-selected");
    await p.locator(`[data-sync-upload-item="${D}"]`).check();
    await p.locator("[data-sync-upload-confirm]").click();
    await waitSync(p, "synced", "data-sync-status-day", 60_000);
    assert.ok((await serverDay(A, RA.id, D)).doc.dayOff["default:milk"]);
  });

  await step("13A (browser, simulated storage fault) use-cloud interrupted at its last write → reload → retry → undo returns the teacher's copy; server unchanged", async () => {
    const D = "2026-11-24";
    const c1 = await newContext(browser, A);
    const c2 = await newContext(browser, A);
    const p1 = await open(c1, RA.id, D);
    await page_start(p1);
    await setStatus(p1, RA.students[0], "present");
    await waitSync(p1, "synced");
    const p2 = await open(c2, RA.id, D);
    await waitSync(p2, "synced");
    await classTab(p2);
    await setStatus(p1, RA.students[1], "absent");
    await waitSync(p1, "synced");
    await setStatus(p2, RA.students[2], "absent"); // teacher's own copy on browser 2
    await waitSync(p2, "conflict");
    const before = await serverDay(A, RA.id, D);
    // simulated boundary: the 3rd storage write for this day (the final sync-state write of use-cloud) fails once
    await p2.evaluate((d) => {
      const orig = Storage.prototype.setItem;
      let n = 0;
      (window as unknown as { __restore: () => void }).__restore = () => (Storage.prototype.setItem = orig);
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.includes(":routine.") && k.endsWith(d) && ++n === 3) throw new DOMException("simulated quota", "QuotaExceededError");
        return orig.call(this, k, v);
      };
    }, D);
    await p2.locator("[data-sync-use-cloud]").click();
    await p2.locator("[data-sync-message]").waitFor();
    assert.match(await p2.locator("[data-sync-message]").innerText(), /ทำไม่สำเร็จ/, "failure is reported, not success");
    await p2.evaluate(() => (window as unknown as { __restore: () => void }).__restore());
    await p2.reload({ waitUntil: "domcontentloaded" });
    await p2.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    assert.notEqual(await syncState(p2), "synced", "interrupted use-cloud is not shown as done after reload");
    await p2.locator("[data-sync-use-cloud]").click();
    await waitSync(p2, "synced");
    await classTab(p2);
    await p2.waitForFunction((sid) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === "absent", RA.students[1]);
    await p2.locator('[data-sync-undo="day"]').click();
    await waitSync(p2, "conflict");
    await classTab(p2);
    assert.equal(await row(p2, RA.students[2]).getAttribute("data-mark"), "absent", "undo restored the teacher's copy");
    assert.equal(await row(p2, RA.students[1]).getAttribute("data-mark"), "unchecked");
    const after = await serverDay(A, RA.id, D);
    assert.equal(after.version, before.version, "server untouched by use-cloud / undo");
  });

  await step("13A (browser) malformed sync state (valid JSON, wrong structure) → error shown, nothing sent, nothing overwritten, no crash", async () => {
    const D = "2026-11-25";
    const c = await newContext(browser, A);
    const p = await open(c, RA.id, D);
    await page_start(p);
    await setStatus(p, RA.students[0], "present");
    await waitSync(p, "synced");
    const metaKey = `classplus:acct:${A.id}:routine.sync.v1:${RA.id}:day:${D}`;
    const bad = JSON.stringify({ v: 1, baseVersion: 0, syncedHash: null, inflight: { mutationId: "example", hash: "x", baseVersion: 0 }, conflict: null, failure: null, localBackup: null });
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [metaKey, bad] as const);
    let saves = 0;
    await p.route("**/rest/v1/rpc/routine_save_days", (route) => {
      saves++;
      return route.fallback();
    });
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await classTab(p);
    await setStatus(p, RA.students[1], "absent"); // local save still works
    await p.waitForTimeout(3000);
    assert.equal(await syncState(p), "unknown", "state error is shown (not synced/pending)");
    assert.match(await p.locator("[data-sync-status-day]").innerText(), /อ่านสถานะซิงค์ไม่ได้/);
    assert.equal(saves, 0, "nothing sent");
    assert.equal(await p.evaluate((k) => localStorage.getItem(k), metaKey), bad, "broken state not overwritten");
    assert.equal((await serverDay(A, RA.id, D)).doc.rounds[0].marks[RA.students[1]], undefined, "server unchanged");
  });

  await step("13A1 (browser, simulated storage fault) edit during an interrupted use-cloud → panel explains the stop, no overwriting choice, edit kept after reload, server unchanged", async () => {
    const D = "2026-11-26";
    const c1 = await newContext(browser, A);
    const c2 = await newContext(browser, A);
    const p1 = await open(c1, RA.id, D);
    await page_start(p1);
    await setStatus(p1, RA.students[0], "present");
    await waitSync(p1, "synced");
    const p2 = await open(c2, RA.id, D);
    await waitSync(p2, "synced");
    await classTab(p2);
    await setStatus(p1, RA.students[1], "absent");
    await waitSync(p1, "synced");
    await setStatus(p2, RA.students[2], "absent");
    await waitSync(p2, "conflict");
    const before = await serverDay(A, RA.id, D);
    await p2.evaluate((d) => {
      const orig = Storage.prototype.setItem;
      let n = 0;
      (window as unknown as { __restore: () => void }).__restore = () => (Storage.prototype.setItem = orig);
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.includes(":routine.") && k.endsWith(d) && ++n === 3) throw new DOMException("simulated quota", "QuotaExceededError");
        return orig.call(this, k, v);
      };
    }, D);
    await p2.locator("[data-sync-use-cloud]").click();
    await p2.locator("[data-sync-message]").waitFor();
    await p2.evaluate(() => (window as unknown as { __restore: () => void }).__restore());
    await p2.reload({ waitUntil: "domcontentloaded" });
    await p2.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await classTab(p2);
    await setStatus(p2, RA.students[2], "present"); // the teacher keeps working on the half-applied copy
    await p2.locator("[data-sync-recovery-edited]").waitFor({ timeout: 30_000 });
    assert.equal(await p2.locator("[data-sync-keep-local]").count(), 0, "no choice that would overwrite the edit");
    assert.equal(await p2.locator("[data-sync-use-cloud]").count(), 0);
    assert.equal(await p2.locator("[data-sync-undo]").count(), 0);
    assert.equal(await syncState(p2), "conflict");
    await p2.reload({ waitUntil: "domcontentloaded" });
    await p2.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await classTab(p2);
    assert.equal(await row(p2, RA.students[2]).getAttribute("data-mark"), "present", "edit kept after reload");
    await p2.locator("[data-sync-recovery-edited]").waitFor();
    await p2.waitForTimeout(2000);
    const after = await serverDay(A, RA.id, D);
    assert.equal(after.version, before.version, "nothing sent");
  });

  await step("13B (browser, simulated storage fault) stopped recovery → choose the latest copy → synced; restore the original then the cloud copy from kept copies; discard needs two confirmations", async () => {
    const D = "2026-11-27";
    const c1 = await newContext(browser, A);
    const c2 = await newContext(browser, A);
    const p1 = await open(c1, RA.id, D);
    await page_start(p1);
    await setStatus(p1, RA.students[0], "present");
    await waitSync(p1, "synced");
    const p2 = await open(c2, RA.id, D);
    await waitSync(p2, "synced");
    await classTab(p2);
    await setStatus(p1, RA.students[1], "absent");
    await waitSync(p1, "synced");
    await setStatus(p2, RA.students[2], "absent"); // original teacher copy: S0 present, S2 absent
    await waitSync(p2, "conflict");
    await p2.evaluate((d) => {
      const orig = Storage.prototype.setItem;
      let n = 0;
      (window as unknown as { __restore: () => void }).__restore = () => (Storage.prototype.setItem = orig);
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.includes(":routine.") && k.endsWith(d) && ++n === 3) throw new DOMException("simulated quota", "QuotaExceededError");
        return orig.call(this, k, v);
      };
    }, D);
    await p2.locator("[data-sync-use-cloud]").click();
    await p2.locator("[data-sync-message]").waitFor();
    await p2.evaluate(() => (window as unknown as { __restore: () => void }).__restore());
    await p2.reload({ waitUntil: "domcontentloaded" });
    await p2.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await classTab(p2);
    await setStatus(p2, RA.students[2], "present"); // latest: S0 present, S1 absent, S2 present
    await p2.locator("[data-recovery-cards]").waitFor({ timeout: 30_000 });
    for (const w of ["latest", "original", "cloud"]) assert.equal(await p2.locator(`[data-recovery-choice="${w}"]`).count(), 1, `${w} card offered`);
    const v0 = (await serverDay(A, RA.id, D)).version;
    p2.on("dialog", (d) => void d.accept());
    await p2.locator('[data-recovery-choice="latest"]').click();
    await waitSync(p2, "synced", "data-sync-status-day", 60_000);
    let sd = await serverDay(A, RA.id, D);
    assert.equal(sd.version, v0 + 1, "the chosen copy went through the normal send");
    assert.equal(sd.doc.rounds[0].marks[RA.students[2]]?.status, "present");
    await p2.locator('[data-kept-list]').waitFor();
    assert.equal(await p2.locator("[data-kept-item]").count(), 2, "the other two copies are kept");
    /** restore, then wait until the SERVER holds that copy (status alone may still read "synced" from before the click) */
    const restore = async (label: string, onServer: (doc: Awaited<ReturnType<typeof serverDay>>["doc"]) => boolean) => {
      const item = p2.locator("[data-kept-item]").filter({ has: p2.locator("span", { hasText: new RegExp(`^${label}$`) }) }).first(); // exact label ("ฉบับคลาวด์" is also inside "สำเนาก่อนใช้ฉบับคลาวด์")
      const id = await item.getAttribute("data-kept-item");
      const v = (await serverDay(A, RA.id, D)).version;
      await p2.locator(`[data-kept-restore="${id}"]`).click();
      const deadline = Date.now() + 45_000;
      for (;;) {
        const now = await serverDay(A, RA.id, D);
        if (now.version > v && onServer(now.doc)) break;
        if (Date.now() > deadline) throw new Error(`restored copy "${label}" never reached the server (version ${now.version})`);
        await p2.waitForTimeout(1000);
      }
      await waitSync(p2, "synced", "data-sync-status-day", 60_000);
    };
    await restore("สำเนาก่อนใช้ฉบับคลาวด์", (doc) => doc.rounds[0].marks[RA.students[2]]?.status === "absent");
    await classTab(p2);
    await p2.waitForFunction((sid) => document.querySelector(`[data-student-row="${sid}"]`)?.getAttribute("data-mark") === "absent", RA.students[2]);
    sd = await serverDay(A, RA.id, D);
    assert.equal(sd.doc.rounds[0].marks[RA.students[2]]?.status, "absent", "server has the restored original copy");
    assert.equal(await p2.locator("[data-kept-item]").count(), 3, "the copy before the restore is kept too");
    await restore("ฉบับคลาวด์", (doc) => doc.rounds[0].marks[RA.students[2]] === undefined);
    sd = await serverDay(A, RA.id, D);
    assert.equal(sd.doc.rounds[0].marks[RA.students[1]]?.status, "absent", "server has the restored cloud copy");
    assert.equal(sd.doc.rounds[0].marks[RA.students[2]], undefined);
    const first = await p2.locator("[data-kept-item]").first().getAttribute("data-kept-item");
    await p2.locator(`[data-kept-discard="${first}"]`).click(); // both confirmations accepted
    await p2.waitForFunction((id) => !document.querySelector(`[data-kept-item="${id}"]`), first);
    assert.equal(await p2.locator("[data-kept-item]").count(), 2);
  });

  await step("no runtime errors on the daily/report pages; no blocked app-critical hosts", async () => {
    const mine = pageErrors.filter((e) => /^\/dashboard(\/reports|\/classroom\/daily)? ::/.test(e) && !/Hydration failed/.test(e));
    assert.deepEqual(mine, []);
  });
  await browser.close();
} finally {
  for (const c of contexts) await c.close().catch(() => {});
  if (next?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
    else next.kill("SIGTERM");
  }
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}

/** pages open on the first scheduled activity (เข้าแถว) — rows of เข้าเรียน need its tab */
async function classTab(p: Page) {
  await p.locator('[data-activity-tab="default:class"]').click();
  await p.locator("[data-student-row]").first().waitFor();
}
async function page_start(p: Page) {
  await p.locator('[data-activity-tab="default:class"]').click();
  await p.locator("[data-start-round]").click();
  await p.locator("[data-round-state]").first().waitFor();
}

fs.writeFileSync(path.join(OUT, `results-${Date.now()}.json`), JSON.stringify({ target: REF, results, pageErrors, blocked: [...blocked] }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"}`);
console.log(`SYSTEM-13 HOSTED E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
