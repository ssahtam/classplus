// RESEARCH-STATS E2E: ความยินยอม → เก็บเหตุการณ์ → ข้อมูลพื้นฐาน → SUS → หน้าสรุปผู้ดูแล + CSV → ถอน/ลบ
// next dev แยก (port 3125, .next-e2e/research) + Supabase stub (54425) ที่จำลอง RLS/RPC ของ 20261122120000_research_stats.sql
// บล็อกทุก request นอก localhost · ไม่ใช่การยืนยัน Live RLS (ดู supabase/tests/research_stats.test.mts สำหรับ RLS จริงใน PGlite)
// Usage: npx tsx scripts/verify_research_stats.mts
import { chromium, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3125;
const STUB_PORT = 54425;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUT = path.join(process.cwd(), "output", "research-stats");
fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000125", email: "research-a@test.local", token: "token-ra", displayName: "ครูเอ" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000125", email: "research-c@test.local", token: "token-rc", displayName: "ครูซี" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000125", email: "research-admin@test.local", token: "token-rb", displayName: "ผู้ดูแล" };
const ROOM = "f1250000-0000-4000-8000-000000000125";
const stub = createSupabaseRosterStub(
  [A, B, C],
  {
    classrooms: [{ id: ROOM, room_name: "SYN-วิจัย", subject_name: "SYN คณิต", user_id: A.id }],
    students: [{ id: "f1250000-0000-4000-8000-000000000001", classroom_id: ROOM, name: "SYN หนึ่ง", number: 1, points: 0 }],
    attendance: [],
  },
  { research: { admins: [B.email] } }
);
const stubServer = await stub.startServer(STUB_PORT);
const data = stub.state.data;
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
let next: ChildProcess | null = null;
const results: Array<{ name: string; ok: boolean }> = [];
const pageErrors: string[] = [];

async function startNext() {
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], {
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: STUB_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: "",
      GEMINI_API_KEY: "",
      GOOGLE_API_KEY: "",
      STRIPE_SECRET_KEY: "",
      NEXT_PUBLIC_DEMO_MODE: "",
      ADMIN_EMAILS: B.email,
      CLASSPLUS_E2E_DIST_DIR: ".next-e2e/research",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = fs.createWriteStream(path.join(OUT, "next-dev.log"));
  next.stdout?.pipe(log);
  next.stderr?.pipe(log);
  const deadline = Date.now() + 120_000;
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

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS ${name}`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`FAIL ${name}: ${String((e as Error).message).slice(0, 400)}`);
  }
}

const browser = await chromium.launch();
const contexts: BrowserContext[] = [];
async function pageFor(user: StubUser | null, viewport = { width: 1366, height: 900 }) {
  const context = await browser.newContext({ viewport, userAgent: UA, acceptDownloads: true });
  contexts.push(context);
  if (user) await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
  await context.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = "nextjs-portal{display:none !important}";
      document.head.appendChild(s);
    });
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 140)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return page;
}

/** บังคับส่งคิวทันที (เหมือนผู้ใช้สลับแท็บ) */
async function hideTab(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
const consentOf = (u: StubUser) => (data.research_consent ?? []).find((r) => r.user_id === u.id);
const eventsOf = (u: StubUser) => (data.usage_events ?? []).filter((e) => e.research_id === consentOf(u)?.research_id);
async function until(fn: () => boolean, ms = 15000, what = "condition") {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timeout: ${what}`);
}

try {
  await startNext();

  await step("หน้าอธิบาย /research เปิดได้โดยไม่ล็อกอิน", async () => {
    const page = await pageFor(null);
    const res = await page.goto(`${BASE}/research`, { waitUntil: "domcontentloaded" });
    assert.equal(res?.status(), 200);
    await page.getByRole("heading", { name: "การเก็บสถิติการใช้งานเพื่อการวิจัย" }).waitFor();
    await page.getByText("ชื่อ คะแนน หรือข้อมูลใด ๆ ของนักเรียน").waitFor();
    await page.screenshot({ path: path.join(OUT, "research-notice.png"), fullPage: true });
  });

  let pageA: Page;
  await step("ครูเอ: การ์ดขอความยินยอมบนหน้าวันนี้ → กดยินยอม", async () => {
    pageA = await pageFor(A);
    await pageA.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const card = pageA.getByTestId("research-consent-card");
    await card.waitFor();
    await card.screenshot({ path: path.join(OUT, "consent-card.png") });
    assert.equal((data.usage_events ?? []).length, 0, "ยังไม่ยินยอมต้องไม่มีเหตุการณ์");
    await card.getByRole("button", { name: "ยินยอม", exact: true }).click();
    await pageA.getByTestId("research-consent-thanks").waitFor();
    await until(() => !!consentOf(A)?.consented, 10000, "consent row");
  });

  await step("ครูเอ: เปิดหน้า → เก็บ page_view ตามหมวด (ไม่มีรหัสห้อง/ข้อมูลส่วนตัว)", async () => {
    await pageA.goto(`${BASE}/dashboard/classroom?room=${ROOM}`, { waitUntil: "domcontentloaded" });
    await pageA.waitForTimeout(2500);
    await pageA.goto(`${BASE}/dashboard/tools`, { waitUntil: "domcontentloaded" });
    await pageA.waitForTimeout(2500);
    await hideTab(pageA);
    await until(() => eventsOf(A).some((e) => e.props.section === "catalog-all"), 20000, "page_view catalog-all");
    const evs = eventsOf(A);
    const sections = new Set(evs.filter((e) => e.event === "page_view").map((e) => String(e.props.section)));
    assert.ok(sections.has("classroom"), `sections: ${[...sections]}`);
    const json = JSON.stringify(evs);
    assert.ok(!json.includes(ROOM), "ห้ามมีรหัสห้อง");
    assert.ok(!json.includes(A.email) && !json.includes(A.id), "ห้ามมีอีเมล/รหัสบัญชี");
    for (const e of evs) for (const k of Object.keys(e.props)) assert.ok(["section", "game", "kind", "count", "sec"].includes(k), `prop ${k}`);
  });

  await step("ครูซี: กดไม่ยินยอม → การ์ดหาย และไม่มีเหตุการณ์ใดถูกส่ง", async () => {
    const page = await pageFor(C);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const card = page.getByTestId("research-consent-card");
    await card.waitFor();
    await card.getByRole("button", { name: "ไม่ยินยอม" }).click();
    await card.waitFor({ state: "detached" });
    await until(() => consentOf(C)?.consented === false, 10000, "declined row");
    await page.goto(`${BASE}/dashboard/tools`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
    await hideTab(page);
    await page.waitForTimeout(2000);
    assert.equal(eventsOf(C).length, 0);
  });

  await step("ครูเอ: โปรไฟล์แสดง ยินยอมแล้ว + บันทึกข้อมูลพื้นฐาน", async () => {
    await pageA.goto(`${BASE}/dashboard/profile`, { waitUntil: "domcontentloaded" });
    const box = pageA.getByTestId("research-settings");
    await box.waitFor();
    assert.equal((await box.getByTestId("research-status").innerText()).trim(), "ยินยอมแล้ว");
    await box.getByLabel("บทบาท").selectOption("homeroom");
    await box.getByLabel("ระดับชั้นที่สอน").selectOption("primary");
    await box.getByRole("button", { name: "บันทึกข้อมูลพื้นฐาน" }).click();
    await until(() => consentOf(A)?.background?.role === "homeroom" && consentOf(A)?.background?.level === "primary", 10000, "background saved");
    await box.screenshot({ path: path.join(OUT, "profile-research.png") });
  });

  await step("ครูเอ: ยินยอมครบ 14 วัน → ชวนตอบ SUS → ตอบ 10 ข้อ → บันทึก", async () => {
    const row = consentOf(A)!;
    row.decided_at = new Date(Date.now() - 15 * 864e5).toISOString();
    await pageA.evaluate(() => localStorage.removeItem("classplus_research_sus_snooze"));
    await pageA.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const invite = pageA.getByTestId("sus-invite");
    await invite.waitFor();
    await invite.getByRole("button", { name: "ตอบเลย" }).click();
    const modal = pageA.getByTestId("sus-modal");
    await modal.waitFor();
    for (let i = 1; i <= 10; i++) await modal.getByRole("button", { name: `${i}: ${i % 2 ? "เห็นด้วย" : "ไม่เห็นด้วย"}`, exact: true }).click();
    await modal.locator("#sus-comment").fill("อยากได้รายงานรายเดือน");
    await modal.screenshot({ path: path.join(OUT, "sus-modal.png") });
    await modal.getByRole("button", { name: "ส่งคำตอบ" }).click();
    await modal.getByText("ขอบคุณมากครับ/ค่ะ").waitFor();
    const sus = (data.survey_responses ?? []).find((r) => r.research_id === row.research_id);
    assert.deepEqual(sus?.answers, [4, 2, 4, 2, 4, 2, 4, 2, 4, 2]);
  });

  await step("ผู้ดูแล: หน้าสถิติวิจัยแสดงตัวเลข + ส่งออก CSV (มี BOM ให้ Excel อ่านไทย)", async () => {
    const page = await pageFor(B);
    await page.goto(`${BASE}/dashboard/admin/research`, { waitUntil: "domcontentloaded" });
    const root = page.getByTestId("research-admin");
    await root.waitFor();
    await root.getByText("ยินยอมเก็บสถิติ").waitFor();
    await root.getByText("SUS เฉลี่ย (1 คน)").waitFor();
    await root.getByRole("cell", { name: "ห้องเรียนของฉัน" }).first().waitFor({ timeout: 20000 }).catch(async () => {
      // ชื่อเมนูห้องเรียนอาจต่างตาม registry — ยืนยันว่ามีแถวหมวดอย่างน้อย 1 แถว
      assert.ok((await root.locator("tbody tr").count()) > 0, "ไม่มีแถวในตารางหมวด");
    });
    await page.screenshot({ path: path.join(OUT, "admin-research.png"), fullPage: true });
    const [dl] = await Promise.all([page.waitForEvent("download"), root.getByRole("button", { name: /สรุป \(CSV\)/ }).click()]);
    const file = path.join(OUT, dl.suggestedFilename());
    await dl.saveAs(file);
    const text = fs.readFileSync(file, "utf8");
    assert.equal(text.charCodeAt(0), 0xfeff, "BOM");
    assert.match(text, /ยินยอมเก็บสถิติ,1/);
    const [dl2] = await Promise.all([page.waitForEvent("download"), root.getByRole("button", { name: /แบบสอบถาม SUS/ }).click()]);
    const sus = fs.readFileSync(await dl2.path(), "utf8");
    assert.match(sus, /,75,/, "คะแนน SUS 75");
  });

  await step("ครูทั่วไปเปิดหน้าสถิติวิจัยไม่ได้", async () => {
    await pageA.goto(`${BASE}/dashboard/admin/research`, { waitUntil: "domcontentloaded" });
    await pageA.waitForTimeout(1500);
    assert.ok(!new URL(pageA.url()).pathname.startsWith("/dashboard/admin"), `ยังอยู่ที่ ${pageA.url()}`);
  });

  await step("ครูเอ: ถอนความยินยอม + ลบข้อมูล → หยุดเก็บ และข้อมูลหาย", async () => {
    await pageA.goto(`${BASE}/dashboard/profile`, { waitUntil: "domcontentloaded" });
    const box = pageA.getByTestId("research-settings");
    await box.waitFor();
    await box.getByRole("button", { name: "ถอนความยินยอม" }).click();
    await box.getByLabel(/ลบข้อมูลที่เก็บไปแล้วด้วย/).check();
    await box.getByRole("button", { name: "ยืนยันถอน" }).click();
    await until(() => !!consentOf(A)?.withdrawn_at, 10000, "withdrawn");
    await box.getByText("ไม่ได้เก็บข้อมูล").waitFor();
    const rid = consentOf(A)!.research_id;
    assert.equal((data.usage_events ?? []).filter((e) => e.research_id === rid).length, 0);
    assert.equal((data.survey_responses ?? []).filter((e) => e.research_id === rid).length, 0);
    const before = (data.usage_events ?? []).length;
    await pageA.goto(`${BASE}/dashboard/tools`, { waitUntil: "domcontentloaded" });
    await pageA.waitForTimeout(2000);
    await hideTab(pageA);
    await pageA.waitForTimeout(2000);
    assert.equal((data.usage_events ?? []).length, before, "หลังถอนต้องไม่มีเหตุการณ์ใหม่");
  });
} finally {
  for (const c of contexts) await c.close().catch(() => {});
  await browser.close();
  next?.kill();
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (pageErrors.length) console.log("page errors:\n" + [...new Set(pageErrors)].join("\n"));
process.exit(failed.length ? 1 : 0);
