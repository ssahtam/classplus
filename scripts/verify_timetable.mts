// TIMETABLE E2E: ตารางสอน + ภาระงาน + การ์ดวันนี้ (stub จำลอง RLS/เวอร์ชันของ teacher_timetables)
// next dev แยก (port 3127, .next-e2e/timetable) + Supabase stub (54427) · บล็อก request นอก localhost
// Usage: npx tsx scripts/verify_timetable.mts
import { chromium, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3127;
const STUB_PORT = 54427;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUT = path.join(process.cwd(), "output", "timetable");
fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000127", email: "tt-a@test.local", token: "token-tta", displayName: "ครูตาราง" };
const L: StubUser = { id: "dddddddd-0000-4000-8000-000000000127", email: "tt-local@test.local", token: "token-ttl", displayName: "ครูในเครื่อง" };
const ROOM = "f1270000-0000-4000-8000-000000000127";
const stub = createSupabaseRosterStub(
  [A, L],
  {
    classrooms: [{ id: ROOM, room_name: "SYN-ม.2/1", subject_name: "SYN คณิต", user_id: A.id }],
    students: [{ id: "f1270000-0000-4000-8000-000000000001", classroom_id: ROOM, name: "SYN หนึ่ง", number: 1, points: 0 }],
    attendance: [],
  },
  { timetable: true }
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
      ADMIN_EMAILS: "nobody@test.local",
      CLASSPLUS_E2E_DIST_DIR: ".next-e2e/timetable",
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
async function pageFor(user: StubUser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: UA, permissions: ["clipboard-read", "clipboard-write"] });
  contexts.push(context);
  await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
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
const rowOf = (u: StubUser) => (data.teacher_timetables ?? []).find((r) => r.owner_id === u.id);
async function until(fn: () => boolean, ms = 15000, what = "condition") {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timeout: ${what}`);
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const weekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

try {
  await startNext();
  let page: Page;

  await step("หน้าวันนี้: ยังไม่มีตารางสอน → ชวนไปจัดตาราง", async () => {
    page = await pageFor(A);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const card = page.locator('[data-today-section="timetable"][data-timetable-state="empty"]');
    await card.waitFor();
    await card.getByRole("link", { name: "จัดตารางสอน" }).click();
    await page.waitForURL(/\/dashboard\/timetable$/);
    await page.getByTestId("timetable-page").waitFor();
  });

  await step("ตารางสอน: กดช่อง จันทร์ คาบ 1 → เลือกห้องจริง + วิชา → บันทึกเข้าบัญชี", async () => {
    await page.locator('[data-slot="1-p1"]').click();
    const ed = page.getByTestId("slot-editor");
    await ed.waitFor();
    await ed.getByLabel(/^วิชา/).fill("คณิตศาสตร์ 2");
    await ed.getByLabel("รหัสวิชา").fill("ค22102");
    await ed.getByLabel("ห้อง/ชั้น").selectOption(ROOM);
    await ed.getByRole("button", { name: "บันทึก" }).click();
    await page.locator('[data-save-state="saved"]').waitFor();
    const slot = rowOf(A)?.doc?.slots as Record<string, { subject: string; code: string; roomId: string; roomLabel: string }>;
    assert.equal(slot?.["1-p1"]?.subject, "คณิตศาสตร์ 2");
    assert.equal(slot["1-p1"].code, "ค22102");
    assert.equal(slot["1-p1"].roomId, ROOM);
    assert.match(slot["1-p1"].roomLabel, /SYN-ม\.2\/1/);
    assert.equal(rowOf(A)?.version, 1);
    await page.screenshot({ path: path.join(OUT, "timetable.png"), fullPage: true });
  });

  await step("ภาระงาน: ชั่วโมงสอนจากตาราง + เพิ่มงานจากชิป → รวมถูกและบันทึก", async () => {
    await page.goto(`${BASE}/dashboard/workload`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("workload-page").waitFor();
    await assert.doesNotReject(page.getByTestId("workload-teaching").filter({ hasText: "0.83" }).waitFor());
    const quality = page.locator('[data-duty-category="quality"]');
    await quality.getByRole("button", { name: "+ งานวิชาการ" }).click();
    await quality.getByLabel("ชั่วโมงต่อสัปดาห์ งานวิชาการ").fill("3");
    await page.getByTestId("workload-total").filter({ hasText: "3.83" }).waitFor();
    await page.locator('[data-save-state="saved"]').waitFor();
    await until(() => JSON.stringify(rowOf(A)?.doc?.duties ?? []).includes("งานวิชาการ"), 10000, "duty saved");
    assert.equal(rowOf(A)?.version, 2);
    await page.emulateMedia({ media: "print" });
    const printBox = page.getByTestId("workload-print");
    assert.ok(await printBox.isVisible(), "เอกสารพิมพ์แสดงตอนพิมพ์");
    assert.match(await printBox.innerText(), /แบบสรุปภาระงานครู[\s\S]*งานวิชาการ[\s\S]*ผู้อำนวยการสถานศึกษา/);
    assert.equal(await page.locator("[data-nav-sidebar]").isVisible(), false, "แถบข้างไม่ติดเอกสาร");
    await page.screenshot({ path: path.join(OUT, "workload-print.png"), fullPage: true });
    await page.emulateMedia({ media: "screen" });
    await page.screenshot({ path: path.join(OUT, "workload.png"), fullPage: true });
  });

  await step("หน้าวันนี้: คาบที่กำลังสอน + ปุ่มเข้าห้องจริง", async () => {
    const now = new Date();
    const doc = rowOf(A)!.doc as Record<string, unknown>;
    const day = weekday(now);
    const start = new Date(now.getTime() - 10 * 60_000);
    const end = new Date(now.getTime() + 40 * 60_000);
    const later = new Date(now.getTime() + 60 * 60_000);
    // ปรับเวลาคาบให้ครอบ "ตอนนี้" ของเครื่องที่รันเทส (เทสรันได้ทุกเวลา/ทุกวัน)
    if (start.getDate() === now.getDate() && later.getDate() === now.getDate()) {
      doc.days = [...new Set([...(doc.days as number[]), day])].sort();
      doc.periods = [
        { id: "p1", start: hhmm(start), end: hhmm(end) },
        { id: "p2", start: hhmm(end), end: hhmm(later) },
      ];
      doc.slots = {
        [`${day}-p1`]: { kind: "teach", subject: "คณิตศาสตร์ 2", roomId: ROOM, roomLabel: "SYN-ม.2/1" },
        [`${day}-p2`]: { kind: "activity", subject: "ลูกเสือ", roomLabel: "SYN-ม.2/1" },
      };
      await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      const nowItem = page.locator('[data-period-state="now"]');
      await nowItem.waitFor({ timeout: 20000 }).catch(async (e) => {
        const card = page.locator('[data-today-section="timetable"]');
        console.log("   DEBUG card:", await card.getAttribute("data-timetable-state").catch(() => "none"), (await card.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200));
        console.log("   DEBUG stub:", JSON.stringify({ days: rowOf(A)?.doc?.days, periods: rowOf(A)?.doc?.periods, version: rowOf(A)?.version }).slice(0, 300), "browser:", await page.evaluate(() => new Date().toString()));
        throw e;
      });
      assert.match(await nowItem.innerText(), /คณิตศาสตร์ 2/);
      assert.equal(await nowItem.getByRole("link", { name: "เข้าห้องนี้" }).getAttribute("href"), `/dashboard/classroom?room=${ROOM}`);
      await page.locator('[data-period-state="next"]').filter({ hasText: "ลูกเสือ" }).waitFor();
      await page.locator('[data-today-section="timetable"]').screenshot({ path: path.join(OUT, "today-card.png") });
    } else {
      console.log("   (ข้ามการตรวจคาบปัจจุบัน: ใกล้เที่ยงคืน)");
    }
  });

  await step("วางจาก Excel: ข้อความคั่นแท็บลงตารางได้", async () => {
    // คืนค่าตารางมาตรฐานก่อน
    const doc = rowOf(A)!.doc as Record<string, unknown>;
    doc.days = [1, 2, 3, 4, 5];
    doc.periods = Array.from({ length: 8 }, (_, i) => ({ id: `p${i + 1}`, start: ["08:30", "09:20", "10:10", "11:00", "12:50", "13:40", "14:30", "15:20"][i], end: ["09:20", "10:10", "11:00", "11:50", "13:40", "14:30", "15:20", "16:10"][i] }));
    doc.slots = {};
    await page.goto(`${BASE}/dashboard/timetable`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("timetable-page").waitFor();
    await page.getByRole("button", { name: "วางจาก Excel" }).click();
    await page.getByLabel("ข้อความจาก Excel").fill("จันทร์\tค22102 คณิตศาสตร์ 2 (ม.2/1)\tวิทยาศาสตร์ (ม.2/2)\nอังคาร\t\tลูกเสือ");
    await page.getByRole("button", { name: "วางลงตาราง" }).click();
    await page.locator('[data-slot="1-p2"]').filter({ hasText: "วิทยาศาสตร์" }).waitFor();
    await page.locator('[data-save-state="saved"]').waitFor();
    await until(() => JSON.stringify(rowOf(A)?.doc?.slots ?? {}).includes("วิทยาศาสตร์"), 10000, "paste saved");
  });

  await step("สองเครื่องแก้ชนกัน → ถามก่อน ไม่เขียนทับเงียบ ๆ", async () => {
    rowOf(A)!.version += 5; // อีกเครื่องบันทึกไปแล้ว
    await page.locator('[data-slot="1-p3"]').click();
    const ed = page.getByTestId("slot-editor");
    await ed.getByLabel(/^วิชา/).fill("สังคมศึกษา");
    await ed.getByRole("button", { name: "บันทึก" }).click();
    const banner = page.getByTestId("timetable-conflict");
    await banner.waitFor();
    assert.ok(!JSON.stringify(rowOf(A)!.doc).includes("สังคมศึกษา"), "ยังไม่เขียนทับ");
    await banner.getByRole("button", { name: "ใช้ฉบับในเครื่องนี้" }).click();
    await until(() => JSON.stringify(rowOf(A)!.doc).includes("สังคมศึกษา"), 10000, "kept mine");
    await banner.waitFor({ state: "detached" });
  });

  await step("พิมพ์ตารางสอน: หัวกระดาษ + ไม่มีปุ่ม/แถบข้าง", async () => {
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.getByRole("button", { name: "ตั้งค่าคาบ" }).isVisible(), false);
    assert.equal(await page.locator("[data-nav-sidebar]").isVisible(), false);
    const header = page.getByTestId("timetable-print-header");
    assert.ok(await header.isVisible(), "หัวกระดาษแสดงตอนพิมพ์");
    assert.match(await header.innerText(), /ตารางสอน[\s\S]*ปีการศึกษา \d{4} ภาคเรียนที่/);
    assert.ok(await page.locator("[data-timetable-grid]").isVisible(), "ตารางแสดงตอนพิมพ์");
    await page.screenshot({ path: path.join(OUT, "timetable-print.png"), fullPage: true });
    await page.emulateMedia({ media: "screen" });
  });

  await step("ยังไม่ติดตั้งตารางในฐานข้อมูล → บันทึกในเครื่องนี้แทน ใช้งานได้", async () => {
    stub.state.options.missingTables = new Set(["teacher_timetables"]);
    const p = await pageFor(L);
    await p.goto(`${BASE}/dashboard/timetable`, { waitUntil: "domcontentloaded" });
    await p.getByTestId("timetable-local-mode").waitFor();
    await p.locator('[data-slot="2-p2"]').click();
    await p.getByTestId("slot-editor").getByLabel(/^วิชา/).fill("ภาษาไทย");
    await p.getByTestId("slot-editor").getByRole("button", { name: "บันทึก" }).click();
    await p.locator('[data-save-state="saved"]').filter({ hasText: "บันทึกในเครื่องนี้แล้ว" }).waitFor();
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator('[data-slot="2-p2"]').filter({ hasText: "ภาษาไทย" }).waitFor();
    stub.state.options.missingTables = undefined;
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
