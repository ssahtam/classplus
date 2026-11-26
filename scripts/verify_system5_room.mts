// SYSTEM-5 / B4 Browser E2E: บริบทห้องที่ตรวจเจ้าของและส่งต่อระหว่างหน้า (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3104, distDir .next-e2e/system5) + Supabase stub ในเครื่อง (port 54394, จำลอง RLS)
// - browser บล็อกทุก request นอก localhost:3104 และ stub → ไม่มี Live AI / Supabase จริง
// - ไม่ใช่การยืนยัน Live RLS (stub จำลองตาม schema.sql)
// Usage: npx tsx scripts/verify_system5_room.mts
import { FREE_ACCESS } from "../src/lib/features";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3104;
const STUB_PORT = 54394;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system5-room");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM5_ONLY || "";

const thai = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
const today = thai(new Date());
const yesterday = thai(new Date(Date.now() - 864e5));

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000071", email: "a7@test.local", token: "token-a7", displayName: "ครูเอ" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000072", email: "b7@test.local", token: "token-b7", displayName: "ครูบี" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000073", email: "c7@test.local", token: "token-c7", displayName: "ครูซี" };
const A1 = "a7100000-0000-4000-8000-0000000007a1";
const A2 = "a7200000-0000-4000-8000-0000000007a2";
const B1 = "b7100000-0000-4000-8000-0000000007b1";
// SYSTEM-5A: ครู D มีห้องจริงที่ยังไม่มีนักเรียน (รายชื่อสำเร็จแต่ว่าง)
const D: StubUser = { id: "dddddddd-0000-4000-8000-000000000074", email: "d7@test.local", token: "token-d7", displayName: "ครูดี" };
const D1 = "d7100000-0000-4000-8000-0000000007d1";
// B5A: ค่าจำห้อง/คะแนนอยู่ในส่วนของบัญชี (classplus:acct:<userId>:<name>)
const acctKey = (user: StubUser, name: string) => `classplus:acct:${user.id}:${name}`;
const sid = (n: number) => `57${String(n).padStart(6, "0")}-0000-4000-8000-000000000007`;
const A1_STUDENT = "SYN นักเรียนเอหนึ่ง";
const A2_STUDENT = "SYN นักเรียนเอสอง";
const B_STUDENT = "SYN ความลับครูบี";

const stub = createSupabaseRosterStub([A, B, C, D], {
  classrooms: [
    { id: D1, room_name: "SYN-D1-ว่าง", subject_name: "SYN ห้องว่าง", user_id: D.id },
    { id: A1, room_name: "SYN-A1", subject_name: "SYN คณิต", user_id: A.id },
    { id: A2, room_name: "SYN-A2", subject_name: "SYN วิทย์", user_id: A.id },
    { id: B1, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครูบี", user_id: B.id },
  ],
  students: [
    { id: sid(1), classroom_id: A1, name: A1_STUDENT, number: 1, points: 1 },
    { id: sid(2), classroom_id: A2, name: A2_STUDENT, number: 1, points: 2 },
    { id: sid(9), classroom_id: B1, name: B_STUDENT, number: 1, points: 9 },
  ],
  attendance: [
    { student_id: sid(2), classroom_id: A2, user_id: A.id, date: yesterday, status: "late" },
    { student_id: sid(9), classroom_id: B1, user_id: B.id, date: today, status: "present" },
  ],
});
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blocked = new Set<string>();
const pageErrors: string[] = [];
// การเขียนที่ตั้งใจให้เกิด (ทดสอบ insert ห้องถูกปฏิเสธ) — stub ปฏิเสธทุกการเขียน
let expectedWrites = 0;
// ห้าม: ข้อมูลครู B และห้อง/นักเรียนตัวอย่าง (fallback)
const FOREIGN = ["SYN-B-ห้องลับ", B_STUDENT, "ป.5/1", "กิตติพงศ์", "ห้องเรียนสาธิต"];

async function startNext() {
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: STUB_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: "",
    GEMINI_API_KEY: "",
    GOOGLE_API_KEY: "",
    STRIPE_SECRET_KEY: "",
    NEXT_PUBLIC_DEMO_MODE: "",
    ADMIN_EMAILS: "nobody@test.local",
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system5",
  };
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logFile = fs.createWriteStream(path.join(OUTPUT_DIR, "next-dev.log"));
  next.stdout?.pipe(logFile);
  next.stderr?.pipe(logFile);
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/login`, { redirect: "manual" });
      if (res.status > 0) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("next dev did not start");
}

interface PageOpts {
  user: StubUser | null;
  devSession?: boolean;
  freeMember?: boolean;
  timezoneId?: string;
  storedRoom?: string;
}

async function newPage(browser: Browser, opts: PageOpts) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    timezoneId: opts.timezoneId,
  });
  contexts.push(context);
  const cookies: Parameters<BrowserContext["addCookies"]>[0] = [];
  if (opts.user) cookies.push({ name: "sb-127-auth-token", value: stubSessionCookieValue(opts.user), domain: "localhost", path: "/" });
  if (opts.devSession) cookies.push({ name: "dev_session", value: "true", domain: "localhost", path: "/" });
  if (cookies.length) await context.addCookies(cookies);
  await context.addInitScript(({ stored, freeMember }) => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none !important}";
      document.head.appendChild(style);
    });
    // สมาชิกจำลอง: ไม่ให้หน้าที่ล็อก VIP บังเนื้อหาที่ต้องตรวจ (ไม่เกี่ยวกับสิทธิ์ห้อง)
    if (!freeMember) {
      localStorage.setItem("teacher_hub_vip_unlock_all_v1", "true");
      const expiry = new Date(Date.now() + 3650 * 864e5).toISOString();
      localStorage.setItem(
        "teacher_hub_subscription_v2",
        JSON.stringify({ planId: "school_license", planName: "SIM", activatedAt: new Date().toISOString(), expiresAt: expiry, redeemedCode: "SIM", redeemedHistory: ["SIM"] })
      );
    }
    if (stored && !sessionStorage.getItem("__seeded")) {
      localStorage.setItem(stored.key, JSON.stringify({ id: stored.id }));
      sessionStorage.setItem("__seeded", "1");
    }
  }, {freeMember:opts.freeMember, stored:opts.storedRoom && opts.user ? { key: acctKey(opts.user, "room.active.v1"), id: opts.storedRoom } : null});
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 140)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return { context, page };
}

async function step(name: string, fn: () => Promise<void>) {
  if (ONLY && !name.includes(ONLY)) return;
  stub.state.options.failTables = undefined;
  stub.state.options.delayFor = undefined;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    const pg = contexts.at(-1)?.pages().at(-1);
    if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}.png`) }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 700)}`);
  } finally {
    stub.state.options.failTables = undefined;
    stub.state.options.delayFor = undefined;
  }
}

const roomParam = (page: Page) => new URL(page.url()).searchParams.get("room");
const stored = (page: Page, user: StubUser = A) =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as { id: string }).id : null;
  }, acctKey(user, "room.active.v1"));
const bodyText = (page: Page) => page.locator("main").first().innerText();

async function assertNoForeign(page: Page, extra: string[] = []) {
  const text = await bodyText(page);
  for (const bad of [...FOREIGN, ...extra]) assert.ok(!text.includes(bad), `พบข้อมูลที่ไม่ควรเห็น: ${bad}`);
}

async function waitClassroomRoom(page: Page, roomId: string, studentName: string) {
  await page.waitForURL((u) => u.pathname === "/dashboard/classroom" && u.searchParams.get("room") === roomId, { timeout: 240_000 });
  await page.locator(`[data-daily-check-entry][href*="${roomId}"]`).waitFor();
  const roster = page.locator("[data-legacy-classroom-table]");
  if (await roster.getAttribute("open") === null) await roster.locator("summary").click();
  await page.getByText(studentName).first().waitFor({ state: "visible", timeout: 240_000 });
}

async function waitGradebookRoom(page: Page, roomId: string, studentName: string) {
  await page.waitForURL((u) => u.pathname === "/dashboard/gradebook" && u.searchParams.get("room") === roomId, { timeout: 240_000 });
  await page.waitForFunction((id) => (document.querySelector("[data-room-select]") as HTMLSelectElement | null)?.value === id, roomId, { timeout: 240_000 });
  await page.getByText(studentName).first().waitFor({ state: "visible", timeout: 240_000 });
}

async function waitRoomState(page: Page, state: string) {
  await page.locator(`[data-room-state="${state}"]`).first().waitFor({ state: "visible", timeout: 240_000 });
}

try {
  await startNext();
  const browser = await chromium.launch();

  await step("A: วันนี้ → เข้าห้อง A2 → หน้าห้องเป็น A2 จริง (นักเรียน A2 เท่านั้น)", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-room-link="${A2}"]`).click();
    await waitClassroomRoom(page, A2, A2_STUDENT);
    assert.ok(!(await bodyText(page)).includes(A1_STUDENT), "A1 student leaked into A2");
    assert.equal(await stored(page), A2);
    await assertNoForeign(page);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-classroom-a2.png") });
    await context.close();
  });

  await step("A: ห้อง A2 → สมุดคะแนน (เมนูห้อง) → ยัง A2; Back/Forward/reload ถูกต้อง; เปิดห้องเรียนเปล่า = A2 ที่จำไว้", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom?room=${A2}`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await page.getByTitle("จัดการนักเรียน ส่งออก และตั้งค่าห้องเรียน").first().click();
    await page.getByRole("button", { name: "ส่งออก", exact: true }).first().click(); // แท็บในเมนูห้อง
    await page.getByText("แบบบันทึกผลการเรียน ปพ.5").first().click();
    await waitGradebookRoom(page, A2, A2_STUDENT);
    assert.ok(!(await bodyText(page)).includes(A1_STUDENT));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-gradebook-a2.png") });
    await page.goBack({ waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await page.goForward({ waitUntil: "domcontentloaded" });
    await waitGradebookRoom(page, A2, A2_STUDENT);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitGradebookRoom(page, A2, A2_STUDENT);
    await page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await assertNoForeign(page);
    await context.close();
  });

  await step("A: ห้อง A1 → เช็คงาน → งานมอบหมาย ห้อง A1; เปลี่ยนเป็น A2 ในงานมอบหมาย → ห้องเรียนเปิด A2", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}&view=table`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A1, A1_STUDENT);
    await page.getByRole("button", { name: /เช็คงาน/ }).first().click();
    const link = page.locator('[data-room-scoped-link="assignments"]').first();
    await link.waitFor({ state: "visible" });
    assert.equal(await link.getAttribute("href"), `/dashboard/assignments?room=${A1}`);
    await link.click();
    await page.waitForURL((u) => u.pathname === "/dashboard/assignments" && u.searchParams.get("room") === A1, { timeout: 240_000 });
    await page.waitForFunction((id) => (document.querySelector("[data-room-select]") as HTMLSelectElement | null)?.value === id, A1, { timeout: 240_000 });
    // หน้างานมอบหมายแสดงห้องที่ใช้งานในส่วนหัว (ชื่อนักเรียนแสดงเมื่อเลือกชิ้นงาน)
    await page.getByText("งานมอบหมาย · SYN-A1").first().waitFor({ state: "visible", timeout: 120_000 });
    await page.getByText("(1 คน)").first().waitFor({ state: "visible" });
    await assertNoForeign(page);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-assignments-a1.png") });
    await page.selectOption("[data-room-select]", A2);
    await page.waitForFunction((id) => new URL(location.href).searchParams.get("room") === id, A2);
    await page.getByText("งานมอบหมาย · SYN-A2").first().waitFor({ state: "visible", timeout: 120_000 });
    await page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await context.close();
  });

  await step("A: รายงาน ?room=A1 เลือก A1 จริง; ?room=B → forbidden ไม่แสดงข้อมูล B", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/reports?room=${A1}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction((id) => (document.querySelector("#report-classroom") as HTMLSelectElement | null)?.value === id, A1, { timeout: 240_000 });
    await page.locator("table tbody tr").first().waitFor({ state: "visible", timeout: 120_000 });
    const rows = await page.locator("table tbody").innerText();
    assert.ok(rows.includes(A1_STUDENT) && !rows.includes(A2_STUDENT), rows);
    await page.goto(`${BASE}/dashboard/reports?room=${B1}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-report-state="forbidden"]').waitFor({ state: "visible", timeout: 240_000 });
    await assertNoForeign(page);
    await context.close();
  });

  await step("A ใส่ห้องของ B: URL (ห้องเรียน/สมุดคะแนน/?classId=/งานมอบหมาย) และค่าค้างในเครื่อง → forbidden ไม่โหลด B ไม่เลือกเดโม/ห้องอื่น", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom?room=${B1}`, { waitUntil: "domcontentloaded" });
    await waitRoomState(page, "forbidden");
    assert.equal(await page.locator('[data-room-state="forbidden"]').getAttribute("data-room-candidate-source"), "url");
    assert.deepEqual(await page.locator("[data-lobby-room]").evaluateAll((els) => els.map((e) => e.getAttribute("data-lobby-room")).sort()), [A1, A2].sort());
    await page.waitForTimeout(800);
    assert.equal(roomParam(page), B1, "page must not swap the requested room for another");
    for (const name of [A1_STUDENT, A2_STUDENT]) assert.ok(!(await bodyText(page)).includes(name), "no room opened");
    await assertNoForeign(page);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-classroom-forbidden-url.png") });

    for (const url of [`/dashboard/gradebook?room=${B1}`, `/dashboard/gradebook?classId=${B1}`, `/dashboard/assignments?room=${B1}`]) {
      await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
      await waitRoomState(page, "forbidden");
      assert.equal(await page.locator("[data-room-select]").inputValue(), "", `${url} selected a room`);
      for (const name of [A1_STUDENT, A2_STUDENT]) assert.ok(!(await bodyText(page)).includes(name), `${url} opened another room`);
      await assertNoForeign(page);
    }
    await context.close();

    const staleCtx = await newPage(browser, { user: A, storedRoom: B1 });
    await staleCtx.page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await waitRoomState(staleCtx.page, "forbidden");
    assert.equal(await staleCtx.page.locator('[data-room-state="forbidden"]').getAttribute("data-room-candidate-source"), "storage");
    await assertNoForeign(staleCtx.page);
    await staleCtx.page.goto(`${BASE}/dashboard/gradebook`, { waitUntil: "domcontentloaded" });
    await waitRoomState(staleCtx.page, "forbidden");
    await assertNoForeign(staleCtx.page, [A1_STUDENT, A2_STUDENT]);
    await staleCtx.page.screenshot({ path: path.join(OUTPUT_DIR, "a-gradebook-forbidden-storage.png") });
    await staleCtx.context.close();
  });

  await step("สลับบัญชี A→B: ห้องที่ A จำไว้ไม่ถูกอ่านในบัญชี B (B5A แยกคีย์); B เห็นเฉพาะห้องตน", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A1, A1_STUDENT);
    await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(B), domain: "localhost", path: "/" }]);
    await page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-lobby-room="${B1}"]`).first().waitFor({ state: "visible", timeout: 240_000 });
    assert.equal(await page.locator('[data-room-state="forbidden"]').count(), 0, "B must not even see A's remembered room as a candidate");
    assert.equal(await stored(page, A), A1, "A's memory kept (not deleted, not read for B)");
    assert.equal(await stored(page, B), null);
    assert.deepEqual(await page.locator("[data-lobby-room]").evaluateAll((els) => els.map((e) => e.getAttribute("data-lobby-room"))), [B1]);
    const text = await bodyText(page);
    for (const leak of ["SYN-A1", "SYN-A2", A1_STUDENT, A2_STUDENT]) assert.ok(!text.includes(leak), `A data leaked to B: ${leak}`);
    await context.close();
  });

  await step("ผลที่กลับมาช้า: เปิด A1 (รายชื่อช้า 3 วิ) แล้วกลับไปเปิด A2 → แสดงเฉพาะ A2", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-lobby-room="${A1}"]`).first().waitFor({ state: "visible", timeout: 240_000 });
    await page.evaluate((k) => localStorage.removeItem(k), acctKey(A, "room.active.v1"));
    stub.state.options.delayFor = (table, query) => (table === "students" && query.includes(`classroom_id=eq.${A1}`) ? 3000 : 0);
    // กลับหน้ารวมก่อน ถ้าห้องที่จำไว้ถูกเปิด
    if (await page.getByTitle("กลับหน้ารายการห้องเรียน / แดชบอร์ด").count()) await page.getByTitle("กลับหน้ารายการห้องเรียน / แดชบอร์ด").first().click();
    await page.locator(`[data-lobby-room="${A1}"]`).first().click();
    await page.waitForFunction((id) => new URL(location.href).searchParams.get("room") === id, A1);
    await page.getByTitle("กลับหน้ารายการห้องเรียน / แดชบอร์ด").first().click();
    await page.locator(`[data-lobby-room="${A2}"]`).first().click();
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await page.waitForTimeout(3800); // ผลของ A1 กลับมาแล้ว
    const text = await bodyText(page);
    assert.ok(text.includes(A2_STUDENT) && !text.includes(A1_STUDENT), "stale A1 result replaced A2");
    assert.equal(roomParam(page), A2);
    await context.close();
  });

  await step("ห้องว่าง/โหลดล้มเหลว/ไม่มี session แยกสถานะ ไม่มีห้องตัวอย่าง และปุ่มทำรายการปิด", async () => {
    const empty = await newPage(browser, { user: C });
    await empty.page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await waitRoomState(empty.page, "empty");
    assert.equal(await empty.page.locator("[data-lobby-room]").count(), 0);
    assert.equal(await empty.page.locator("[data-add-room]").isEnabled(), true, "empty account can create a room");
    await assertNoForeign(empty.page);
    await empty.page.goto(`${BASE}/dashboard/gradebook`, { waitUntil: "domcontentloaded" });
    await waitRoomState(empty.page, "empty");
    await assertNoForeign(empty.page);
    await empty.context.close();

    stub.state.options.failTables = new Set(["classrooms"]);
    const err = await newPage(browser, { user: A });
    await err.page.goto(`${BASE}/dashboard/classroom?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitRoomState(err.page, "error");
    assert.equal(await err.page.locator("[data-lobby-room]").count(), 0);
    assert.equal(await err.page.locator("[data-add-room]").isEnabled(), false, "add-room disabled on error");
    for (const name of [A1_STUDENT, A2_STUDENT]) assert.ok(!(await bodyText(err.page)).includes(name));
    await assertNoForeign(err.page);
    await err.page.screenshot({ path: path.join(OUTPUT_DIR, "a-classroom-error.png") });
    await err.page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitRoomState(err.page, "error");
    await assertNoForeign(err.page);
    await err.page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitRoomState(err.page, "error");
    await assertNoForeign(err.page);
    // กลับมาโหลดได้ → ลองใหม่แล้วเห็นห้องจริง
    stub.state.options.failTables = undefined;
    await err.page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    await err.page.locator(`[data-lobby-room="${A1}"]`).first().waitFor({ state: "visible", timeout: 240_000 });
    await err.context.close();

    const anon = await newPage(browser, { user: null, devSession: true });
    await anon.page.goto(`${BASE}/dashboard/classroom?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitRoomState(anon.page, "unauthenticated");
    assert.equal(await anon.page.locator("[data-add-room]").isEnabled(), false);
    assert.equal(await anon.page.locator("[data-lobby-room]").count(), 0);
    await assertNoForeign(anon.page, [A1_STUDENT]);
    await anon.context.close();
  });

  await step("วันไทย: เครื่องตั้งเขตเวลา Los Angeles ช่วงที่วันไทยขึ้นวันใหม่ → วันที่เช็คชื่อเริ่มต้น = วันไทย; วันย้อนหลังที่เลือกคงอยู่", async () => {
    const { context, page } = await newPage(browser, { user: A, timezoneId: "America/Los_Angeles" });
    // 01:30 ไทยของวันนี้ = ยังเป็นเมื่อวานที่ Los Angeles
    const fixed = new Date(`${today}T01:30:00+07:00`);
    await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(A, fixed.getTime()), domain: "localhost", path: "/" }]);
    await page.clock.setFixedTime(fixed);
    const laDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(fixed);
    assert.notEqual(laDate, today, "precondition: device date differs from Thai date");
    await page.goto(`${BASE}/dashboard/classroom?room=${A2}&view=table`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    const dateInput = page.locator('input[type="date"]').first();
    await dateInput.waitFor({ state: "visible" });
    assert.equal(await dateInput.inputValue(), today, `default date ${await dateInput.inputValue()} (device ${laDate})`);
    await dateInput.fill(yesterday);
    await page.waitForTimeout(500);
    assert.equal(await dateInput.inputValue(), yesterday, "back-dated selection kept");
    // ข้อมูลที่บันทึกไว้ของวันย้อนหลัง (แถวสังเคราะห์: นักเรียน A2 "สาย" เมื่อวาน) ยังแสดง
    await page.getByRole("button", { name: /สาย\s*1/ }).first().waitFor({ state: "visible", timeout: 60_000 });
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-thai-date-la-device.png") });
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    const reportDate = page.locator('input[type="date"]').first();
    await reportDate.waitFor({ state: "visible", timeout: 240_000 });
    assert.equal(await reportDate.inputValue(), today, "reports default = Thai date");
    await context.close();
  });

  // ─── SYSTEM-5A: ช่องว่าง B4 (URL ห้องในหน้าเดิม, รายชื่อล้มเหลว, คะแนนสมมุติ, สร้างห้องล้มเหลว) ───
  const selectValue = (page: Page) => page.locator("[data-room-select]").inputValue();
  const waitSelect = (page: Page, id: string) =>
    page.waitForFunction((v) => (document.querySelector("[data-room-select]") as HTMLSelectElement | null)?.value === v, id, { timeout: 240_000 });
  const pushRoom = (page: Page, id: string) =>
    page.evaluate((room) => {
      const url = new URL(location.href);
      url.searchParams.set("room", room);
      history.pushState(history.state, "", url);
    }, id);

  await step("5A: หน้าเดิม URL A1→A2 (pushState), Back/Forward, reload → ห้องที่เลือกและข้อมูลตรงกับ URL (สมุดคะแนน/งานมอบหมาย/ห้องเรียน)", async () => {
    for (const route of ["gradebook", "assignments"]) {
      const { context, page } = await newPage(browser, { user: A });
      await page.goto(`${BASE}/dashboard/${route}?room=${A1}`, { waitUntil: "domcontentloaded" });
      await waitSelect(page, A1);
      await pushRoom(page, A2);
      await waitSelect(page, A2);
      if (route === "gradebook") await page.getByText(A2_STUDENT).first().waitFor({ state: "visible", timeout: 60_000 });
      else await page.getByText("งานมอบหมาย · SYN-A2").first().waitFor({ state: "visible", timeout: 60_000 });
      assert.ok(!(await bodyText(page)).includes(A1_STUDENT), `${route}: A1 data after URL→A2`);
      // เลือกห้องเดิมซ้ำ + Back → A1 · Forward → A2 · reload → A2
      await page.selectOption("[data-room-select]", A2);
      await page.goBack();
      await waitSelect(page, A1);
      assert.equal(roomParam(page), A1);
      if (route === "gradebook") {
        await page.getByText(A1_STUDENT).first().waitFor({ state: "visible", timeout: 60_000 });
        assert.ok(!(await bodyText(page)).includes(A2_STUDENT), "gradebook: A2 data after Back");
      } else await page.getByText("งานมอบหมาย · SYN-A1").first().waitFor({ state: "visible", timeout: 60_000 });
      await page.goForward();
      await waitSelect(page, A2);
      assert.equal(roomParam(page), A2);
      await page.reload({ waitUntil: "domcontentloaded" });
      await waitSelect(page, A2);
      assert.equal(roomParam(page), A2);
      assert.equal(await stored(page), A2);
      await assertNoForeign(page);
      await page.screenshot({ path: path.join(OUTPUT_DIR, `5a-${route}-history.png`) });
      await context.close();
    }
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A1, A1_STUDENT);
    await pushRoom(page, A2);
    await waitClassroomRoom(page, A2, A2_STUDENT);
    assert.ok(!(await bodyText(page)).includes(A1_STUDENT), "classroom: A1 students after URL→A2 (same roster object)");
    await page.goBack();
    await waitClassroomRoom(page, A1, A1_STUDENT);
    assert.ok(!(await bodyText(page)).includes(A2_STUDENT), "classroom: A2 students after Back");
    await page.goForward();
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitClassroomRoom(page, A2, A2_STUDENT);
    await assertNoForeign(page);

    // รายงาน: URL ของหน้าเดิม ↔ ห้องที่เลือก ↔ แถวนักเรียน ตรงกัน; เลือกจากรายการ → URL ตาม
    const reportSelect = (id: string) =>
      page.waitForFunction((v) => (document.querySelector("#report-classroom") as HTMLSelectElement | null)?.value === v, id, { timeout: 240_000 });
    const reportRows = async (student: string, other: string) => {
      await page.locator("table tbody tr").filter({ hasText: student }).first().waitFor({ state: "visible", timeout: 60_000 });
      assert.ok(!(await page.locator("table tbody").innerText()).includes(other), `report rows contain ${other}`);
    };
    await page.goto(`${BASE}/dashboard/reports?room=${A1}`, { waitUntil: "domcontentloaded" });
    await reportSelect(A1);
    await reportRows(A1_STUDENT, A2_STUDENT);
    await pushRoom(page, A2);
    await reportSelect(A2);
    await reportRows(A2_STUDENT, A1_STUDENT);
    await page.goBack();
    await reportSelect(A1);
    await reportRows(A1_STUDENT, A2_STUDENT);
    await page.selectOption("#report-classroom", A2);
    await page.waitForFunction((id) => new URL(location.href).searchParams.get("room") === id, A2);
    await reportRows(A2_STUDENT, A1_STUDENT);
    await page.selectOption("#report-classroom", "all");
    await page.waitForFunction(() => !new URL(location.href).searchParams.has("room"));
    await context.close();
  });

  await step("5A: หน้าเดิมเปลี่ยน URL เป็นห้องของ B → forbidden ไม่มีข้อมูล B หรือห้องทดแทน (ห้องเรียน/สมุดคะแนน/งานมอบหมาย)", async () => {
    for (const route of ["classroom", "gradebook", "assignments"]) {
      const { context, page } = await newPage(browser, { user: A });
      await page.goto(`${BASE}/dashboard/${route}?room=${A1}`, { waitUntil: "domcontentloaded" });
      if (route === "classroom") await waitClassroomRoom(page, A1, A1_STUDENT);
      else await waitSelect(page, A1);
      await pushRoom(page, B1);
      await waitRoomState(page, "forbidden");
      await page.waitForTimeout(800);
      assert.equal(roomParam(page), B1, `${route}: requested room swapped`);
      if (route !== "classroom") assert.equal(await selectValue(page), "", `${route}: a room is still selected`);
      await assertNoForeign(page, [A1_STUDENT, A2_STUDENT]);
      await context.close();
    }
  });

  await step("5A: คำขอช้าแล้วเปลี่ยนห้อง/หมดสิทธิ์ → ผลเก่าไม่เขียน state หรือ storage", async () => {
    // สมุดคะแนน: รายชื่อ A1 ช้า 3 วิ แล้วเปลี่ยน URL เป็น A2
    let ctx = await newPage(browser, { user: A });
    stub.state.options.delayFor = (table, query) => (table === "students" && query.includes(A1) ? 3000 : 0);
    await ctx.page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(ctx.page, A1);
    await pushRoom(ctx.page, A2);
    await ctx.page.getByText(A2_STUDENT).first().waitFor({ state: "visible", timeout: 60_000 });
    await ctx.page.waitForTimeout(3800);
    let text = await bodyText(ctx.page);
    assert.ok(text.includes(A2_STUDENT) && !text.includes(A1_STUDENT), "gradebook: stale A1 roster replaced A2");
    assert.equal(await selectValue(ctx.page), A2);
    await ctx.context.close();

    // งานมอบหมาย: รายชื่อ A1 ช้า แล้วเปลี่ยน URL เป็นห้องของ B (หมดสถานะ selected)
    ctx = await newPage(browser, { user: A });
    await ctx.page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(ctx.page, A1);
    await pushRoom(ctx.page, B1);
    await waitRoomState(ctx.page, "forbidden");
    await ctx.page.waitForTimeout(3800);
    text = await bodyText(ctx.page);
    assert.ok(!text.includes("(1 คน)"), "assignments: stale A1 roster count shown after forbidden");
    assert.equal(await selectValue(ctx.page), "");
    assert.equal(await stored(ctx.page), A1, "forbidden URL must not be remembered");
    await assertNoForeign(ctx.page, [A1_STUDENT]);
    await ctx.context.close();
  });

  await step("5A: งานมอบหมาย — students ล้มพร้อม legacy cache → error ไม่ใช้รายชื่อค้าง; สำเร็จแต่ว่าง → empty", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await context.addInitScript(
      (room) =>
        localStorage.setItem(
          "teacher_hub_demo_students_v1",
          JSON.stringify([{ id: "legacy-cache-student", classId: room, number: 1, name: "SYN LEGACY UNVERIFIED", points: 0, avatar: "avatar-1" }])
        ),
      A1
    );
    stub.state.options.failTables = new Set(["students"]);
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await page.locator('[data-student-state="error"]').first().waitFor({ state: "visible", timeout: 60_000 });
    let text = await bodyText(page);
    assert.ok(!text.includes("(1 คน)") && !text.includes("SYN LEGACY UNVERIFIED"), "legacy cache used as roster");
    assert.ok(text.includes("(โหลดรายชื่อไม่สำเร็จ)"), "header must not show a count");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "5a-assignments-students-error.png") });
    // บริการกลับมา → ลองโหลดใหม่ → รายชื่อจริง
    stub.state.options.failTables = undefined;
    await page.locator('[data-student-state="error"] button').first().click();
    await page.getByText("(1 คน)").first().waitFor({ state: "visible", timeout: 60_000 });
    assert.ok(!(await bodyText(page)).includes("SYN LEGACY UNVERIFIED"));
    await context.close();

    const d = await newPage(browser, { user: D });
    await d.page.goto(`${BASE}/dashboard/assignments?room=${D1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(d.page, D1);
    await d.page.getByText("(0 คน)").first().waitFor({ state: "visible", timeout: 60_000 });
    text = await bodyText(d.page);
    assert.equal(await d.page.locator('[data-student-state="error"]').count(), 0, "empty room shown as error");
    await d.context.close();
  });

  await step("5A: สมุดคะแนน — นักเรียนจริงไม่มีคะแนน = ช่องว่าง ไม่บันทึก/ส่งออกคะแนนสมมุติ; คะแนนเดิมยังอยู่", async () => {
    const seeded = JSON.stringify({ [sid(2)]: { a1: 7 } });
    const { context, page } = await newPage(browser, { user: A });
    await context.addInitScript(
      ([key, value]) => {
        if (!sessionStorage.getItem("__scoreSeeded")) {
          localStorage.setItem(key, value);
          sessionStorage.setItem("__scoreSeeded", "1");
        }
      },
      [acctKey(A, `gradebook.scores.v1:${A2}`), seeded]
    );
    await page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitGradebookRoom(page, A1, A1_STUDENT);
    await page.waitForTimeout(1500);
    const row = page.locator("tbody tr").filter({ hasText: A1_STUDENT }).first();
    const values = await row.locator('input[type="number"][max]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    assert.ok(values.length > 0, "score inputs rendered");
    assert.deepEqual([...new Set(values)], [""], `real student got generated scores: ${values.join(",")}`);
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), acctKey(A, `gradebook.scores.v1:${A1}`)), null, "generated scores written to storage");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /ตารางคะแนนย่อ/ }).click()]);
    const xls = fs.readFileSync((await download.path())!, "utf8");
    const trs = xls.split(/<tr[\s>]/).filter((chunk) => chunk.includes(A1_STUDENT));
    assert.ok(trs.length > 0, "student row in export");
    const cells = [...trs[0].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1].trim());
    const nameAt = cells.findIndex((c) => c.includes(A1_STUDENT));
    const scoreCells = cells.slice(nameAt + 1, nameAt + 8);
    assert.deepEqual([...new Set(scoreCells)], ["-"], `export contains scores: ${scoreCells.join("|")}`);
    // ห้องที่มีคะแนนบันทึกไว้แล้ว: คงเดิม ไม่ถูกลบหรือเติม
    await page.selectOption("[data-room-select]", A2);
    await page.getByText(A2_STUDENT).first().waitFor({ state: "visible", timeout: 60_000 });
    await page.waitForTimeout(1500);
    const a2Values = await page
      .locator("tbody tr")
      .filter({ hasText: A2_STUDENT })
      .first()
      .locator('input[type="number"][max]')
      .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    assert.equal(a2Values[0], "7", "saved score lost");
    assert.deepEqual([...new Set(a2Values.slice(1))], [""], "other cells filled");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), acctKey(A, `gradebook.scores.v1:${A2}`)), seeded, "saved scores changed");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "5a-gradebook-no-sample-scores.png") });
    await context.close();
  });

  await step("5A: สร้างห้องจริงล้มเหลว (insert ถูกปฏิเสธ) → แจ้งข้อผิดพลาด ฟอร์มและข้อมูลยังอยู่ ไม่มีห้องสมมุติเพิ่ม", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(`${BASE}/dashboard/classroom`, { waitUntil: "domcontentloaded" });
    if (await page.getByTitle("กลับหน้ารายการห้องเรียน / แดชบอร์ด").count()) await page.getByTitle("กลับหน้ารายการห้องเรียน / แดชบอร์ด").first().click();
    await page.locator(`[data-lobby-room="${A1}"]`).first().waitFor({ state: "visible", timeout: 240_000 });
    const demoRoomsBefore = await page.evaluate(() => localStorage.getItem("teacher_hub_demo_classrooms_v2"));
    const writesBefore = stub.writes.length;
    await page.locator("[data-add-room]").first().click();
    const dialog = page.getByRole("dialog", { name: "เพิ่มห้องเรียนและวิชาที่สอน" });
    const roomInput = dialog.getByPlaceholder("เช่น ป.3/1 หรือ ม.1/2");
    const subjectInput = dialog.getByPlaceholder("เช่น ภาษาไทย, คณิตศาสตร์, วิทยาศาสตร์");
    await roomInput.fill("SYN-NEW-ROOM");
    await subjectInput.fill("SYN วิชาใหม่");
    await dialog.getByRole("button", { name: "บันทึกห้องเรียน" }).click();
    await dialog.locator("[data-add-class-error]").waitFor({ state: "visible", timeout: 60_000 });
    assert.equal(await roomInput.inputValue(), "SYN-NEW-ROOM");
    assert.equal(await subjectInput.inputValue(), "SYN วิชาใหม่");
    const attempts = stub.writes.slice(writesBefore);
    assert.equal(attempts.length, 1, `exactly one insert attempt: ${JSON.stringify(attempts)}`);
    assert.ok(attempts[0].path.endsWith("/rest/v1/classrooms") && attempts[0].method === "POST", JSON.stringify(attempts[0]));
    assert.equal(attempts[0].bearer, A.token, "insert as the verified account");
    expectedWrites += attempts.length;
    await page.screenshot({ path: path.join(OUTPUT_DIR, "5a-add-room-failed.png") });
    await dialog.getByRole("button", { name: "ยกเลิก" }).click();
    assert.deepEqual(await page.locator("[data-lobby-room]").evaluateAll((els) => els.map((e) => e.getAttribute("data-lobby-room")).sort()), [A1, A2].sort());
    assert.ok(!(await bodyText(page)).includes("SYN-NEW-ROOM"), "fake room added to list");
    assert.equal(await page.evaluate(() => localStorage.getItem("teacher_hub_demo_classrooms_v2")), demoRoomsBefore, "demo storage changed");
    await context.close();
  });

  await step("15J ครู Free เปิดงานจากเมนู ใช้รหัสผิดแล้วลองใหม่ และกลับเข้าห้องเดิม", async () => {
    const {context,page}=await newPage(browser,{user:A,freeMember:true,storedRoom:A2});
    let attempts=0;
    let release!:()=>void;
    const pendingResponse=new Promise<void>(resolve=>{release=resolve;});
    await page.route("**/api/subscription", async route=>{
      const body=route.request().postDataJSON();
      if (body?.action==="redeem"){
        attempts++;
        await pendingResponse;
        return route.fulfill({status:400,json:{ok:false,error:"ตรวจรหัสอีกครั้ง"}});
      }
      return route.fulfill({json:{ok:true,subscription:null}});
    });
    await page.route("**/api/assignments",route=>route.fulfill({json:{assignments:[],updatedAt:0}}));
    await page.goto(BASE+"/dashboard/tools");
    await page.locator('[data-nav-id="assignments"]:visible').first().click();
    if (FREE_ACCESS) {
      // ช่วงเปิดใช้ฟรี: บัญชีฟรีไม่มีหน้าขอรหัส — เปิดงานได้ทันทีและยังอยู่ห้องเดิม
      await page.getByRole("button",{name:/มอบหมายงานใหม่/}).first().waitFor();
      assert.equal(await page.getByLabel("รหัสสมาชิกหรือรหัสทดลองใช้",{exact:true}).count(),0);
      await page.waitForFunction(expected=>(document.querySelector("[data-room-select]") as HTMLSelectElement)?.value===expected,A2);
      await context.close();
      return;
    }
    await page.getByRole("heading",{name:"งานมอบหมายและการบ้าน"}).waitFor();
    assert.equal(await page.getByRole("button",{name:/มอบหมายงานใหม่/}).count(),0);
    await page.goBack();
    await page.setViewportSize({width:390,height:844});
    await page.locator('[data-catalog-item="assignments"]').click();
    const field=page.getByLabel("รหัสสมาชิกหรือรหัสทดลองใช้",{exact:true});
    await field.fill("SYN-INVALID");
    await field.press("Enter");
    await page.getByRole("button",{name:"กำลังตรวจ…"}).waitFor();
    assert.equal(await field.evaluate(el=>el.hasAttribute("readonly")),true);
    await field.press("Enter");
    release();
    await page.getByText("ตรวจรหัสอีกครั้ง",{exact:true}).waitFor();
    assert.equal(attempts,1);
    assert.equal(await field.inputValue(),"SYN-INVALID");
    const opens=await page.evaluate(()=>performance.timeOrigin);
    await page.getByText("เลือกสิทธิ์ทดลองใช้",{exact:true}).click();
    await page.getByRole("button",{name:"ทดลองใช้ 15 วัน"}).click();
    await page.getByRole("button",{name:/มอบหมายงานใหม่/}).waitFor();
    assert.equal(await page.evaluate(()=>performance.timeOrigin),opens);
    await page.waitForFunction(expected=>(document.querySelector("[data-room-select]") as HTMLSelectElement)?.value===expected,A2);
    await context.close();
  });

  await step("15A สร้างงานจากฟอร์มมือถือ บันทึกล้มแล้วลองใหม่ เปิดซ้ำยังมีงานและคะแนนเดิม", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/assignments", route => route.fulfill({ json: { updatedAt: 0, assignments: [] } }));
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`);
    await page.getByRole("button", { name: /มอบหมายงานใหม่/ }).click();
    const form = page.getByRole("form", { name: "งานมอบหมาย" });
    await form.getByLabel(/หัวข้องาน/).fill("SYN อ่านเรื่องสั้น");
    await form.getByLabel("คะแนนเต็ม").fill("15");
    await form.getByLabel("วันกำหนดส่ง").fill("2026-12-01");
    await page.evaluate(`window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key.endsWith(':assignments.v1')) throw new Error('synthetic storage failure');
        return window.originalSetItem.call(this, key, value);
      }`);
    await form.getByRole("button", { name: "สร้างงานมอบหมาย" }).click();
    await form.getByRole("alert").waitFor();
    assert.equal(await form.getByLabel(/หัวข้องาน/).inputValue(), "SYN อ่านเรื่องสั้น");
    await page.evaluate("Storage.prototype.setItem = window.originalSetItem");
    await form.getByRole("button", { name: "สร้างงานมอบหมาย" }).click();
    await form.waitFor({ state: "hidden" });
    await page.reload();
    await page.getByText("SYN อ่านเรื่องสั้น", { exact: true }).first().waitFor();
    const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), acctKey(A, "assignments.v1"));
    assert.deepEqual(saved.map((a: { classroomId: string; maxScore: number; dueDate: string }) => [a.classroomId, a.maxScore, a.dueDate]), [[A1, 15, "2026-12-01"]]);
    await context.close();
  });

  await step("15I ใบคะแนน CSV Excel และใบพิมพ์รักษาข้อความ ชื่อ และคะแนนศูนย์", async () => {
    const { context, page } = await newPage(browser, { user:A });
    const title='SYN <สังเกต> & "บันทึก"';
    const name='SYN "หนึ่ง", สอง';
    const ungradedName="SYN ยังไม่ตรวจ";
    const feedback='ดู <b>ตัวอย่าง</b>, "ข้อสอง"\nแล้วอธิบาย';
    const task={id:"syn-15i",classroomId:A1,roomName:"SYN-A1",subjectName:"SYN คณิต",category:"homework",title,
      description:"",dueDate:"2026-12-01",dueTime:"16:00",maxScore:15,createdAt:today,
      submissions:{[sid(1)]:{status:"on_time",score:0,feedback}}};
    await context.addInitScript(({key,task})=>{ if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify([task])); },{key:acctKey(A,"assignments.v1"),task});
    await page.route("**/rest/v1/students?**",async route=>{
      const response=await route.fetch();
      const data=await response.json();
      const first = Array.isArray(data) && data.find(st=>st.id===sid(1));
      const roster = first ? [{...first,name},{...first,id:sid(8),number:2,name:ungradedName}] : data;
      await route.fulfill({response,headers:{...response.headers(),...(first ? {"content-range":"0-1/2"} : {})},json:roster});
    });
    await page.route("**/api/assignments",route=>route.fulfill({json:{assignments:[],updatedAt:0}}));
    await page.goto(BASE+"/dashboard/assignments?room="+A1);
    await page.getByText(name,{exact:true}).first().waitFor();
    const xlsx=(await import("xlsx")).default;
    for (const format of ["CSV","Excel"]) {
      const [download]=await Promise.all([page.waitForEvent("download"),page.getByTitle(new RegExp("ดาวน์โหลดคะแนนเป็นไฟล์ "+format)).click()]);
      const file=await download.path();
      assert.ok(file);
      const bytes=fs.readFileSync(file);
      const workbook=format==="CSV"?xlsx.read(bytes.toString("utf8"),{type:"string",raw:true}):xlsx.read(bytes,{type:"buffer"});
      const sheet=workbook.Sheets[workbook.SheetNames[0]];
      if(format==="CSV"){
        const rows=xlsx.utils.sheet_to_json<string[]>(sheet,{header:1,blankrows:false,defval:""});
        assert.deepEqual(rows[1],["1",name,"ส่งตรงเวลา","0","15",feedback]);
        assert.deepEqual(rows[2].slice(0,5),["2",ungradedName,"ยังไม่ส่ง","","15"]);
      }else{
        assert.deepEqual([sheet.C7.v,sheet.E7.v,sheet.F7.v,sheet.G7.v],[name,0,15,feedback]);
        assert.deepEqual([sheet.C8.v,sheet.E8.v],[ungradedName,"-"]);
      }
    }
    const [popup]=await Promise.all([page.waitForEvent("popup"),page.getByTitle("พิมพ์ใบคะแนน A4").click()]);
    await popup.getByText(title,{exact:true}).waitFor();
    assert.equal(await popup.locator("tbody tr").count(),2);
    assert.deepEqual(await popup.locator("tbody tr").first().locator("td").allTextContents(),["1",name,"✓ ส่งตรงเวลา","0 / 15",feedback]);
    assert.equal(await popup.locator("tbody tr").nth(1).locator("td").nth(3).innerText(),"- / 15");
    assert.equal(await popup.locator("tbody td b").count(),0);
    const pdf=await popup.pdf({format:"A4"});
    assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
    await popup.close();
    await page.evaluate(({key,task})=>localStorage.setItem(key,JSON.stringify([{...task,submissions:{}}])),{key:acctKey(A,"assignments.v1"),task});
    await page.reload();
    await page.getByText(name,{exact:true}).first().waitFor();
    const [ungraded]=await Promise.all([page.waitForEvent("download"),page.getByTitle(/ดาวน์โหลดคะแนนเป็นไฟล์ Excel/).click()]);
    const ungradedPath=await ungraded.path();
    assert.ok(ungradedPath);
    const book=xlsx.read(fs.readFileSync(ungradedPath),{type:"buffer"});
    assert.equal(book.Sheets[book.SheetNames[0]].D11.v,"ยังไม่มีคะแนนที่ครูบันทึก");
    await context.close();
  });

  await step("15B ลิงก์นักเรียนตรงงาน ห้องว่าง ส่งล้มลองซ้ำ และเปิดใหม่เห็นคำตอบ", async () => {
    const { context, page } = await newPage(browser, { user: null });
    await page.setViewportSize({ width: 390, height: 844 });
    const session = { roomId: A1, roomPin: "7101", roomName: "SYN ห้อง", subjectName: "ภาษาไทย",
      teacherName: "SYN ครู", studentId: sid(1), studentNumber: 1, studentName: A1_STUDENT,
      studentAvatar: "/students/primary-boy-1.png", stars: 0, stampsCollected: 0, streakCount: 0, joinedAt: new Date().toISOString() };
    await page.addInitScript(s => {
      if (!localStorage.getItem("teacher_hub_student_session_v1")) localStorage.setItem("teacher_hub_student_session_v1", JSON.stringify(s));
    }, session);
    const assignment = { id: "syn-15b", classroomId: A1, title: "SYN อ่านแล้วตอบ", roomName: session.roomName,
      category: "homework", description: "เขียนคำตอบ", subjectName: session.subjectName, createdAt: today,
      dueDate: "2099-12-01", dueTime: "12:00", maxScore: 10, submissions: {} };
    const api = BASE + "/api/assignments";
    // AUDIT-4: sync_all ต้องเป็นครูที่ล็อกอิน (นักเรียนอ่าน/ส่งงานได้เท่านั้น)
    const teacher = await newPage(browser, { user: A });
    const setup = await teacher.context.request.post(api, { data: { action: "sync_all", assignments: [assignment] } });
    assert.ok(setup.ok());
    await teacher.context.close();
    assert.equal((await context.request.post(api, { data: { action: "sync_all", assignments: [assignment] } })).status(), 401);
    await page.goto(BASE + "/student?pin=7101&tab=homework&assignId=missing");
    await page.getByText("ไม่พบงานที่เลือกในห้องนี้").waitFor();
    assert.equal(await page.getByRole("button", { name: "ส่งงานให้คุณครู", exact: true }).count(), 0);
    await page.getByRole("button", { name: /SYN อ่านแล้วตอบ/ }).click();
    const note = page.getByLabel(/ข้อความถึงคุณครู/);
    await note.fill("SYN คำตอบฉบับแรก");
    await page.route("**/api/assignments", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await page.getByRole("button", { name: "ส่งงานให้คุณครู", exact: true }).click();
    await page.getByText(/ยังยืนยันการส่งไม่ได้/).waitFor();
    assert.equal(await note.inputValue(), "SYN คำตอบฉบับแรก");
    await page.getByRole("button", { name: "ส่งงานให้คุณครู", exact: true }).click();
    await page.getByText("✓ ส่งงานให้คุณครูเรียบร้อยแล้ว!").waitFor();
    await page.goto(BASE + "/student?pin=7101&tab=homework&assignId=syn-15b");
    await page.getByRole("button", { name: "ส่งฉบับแก้ไข" }).waitFor();
    assert.equal(await note.inputValue(), "SYN คำตอบฉบับแรก");
    await note.fill("SYN คำตอบฉบับแก้ไข");
    await page.getByRole("button", { name: "ส่งฉบับแก้ไข" }).click();
    await page.getByText("✓ ส่งงานให้คุณครูเรียบร้อยแล้ว!").waitFor();
    const stars = await page.evaluate(() => JSON.parse(localStorage.getItem("teacher_hub_student_session_v1")!).stars);
    assert.equal(stars, 5);
    const received = await (await context.request.get(api, { params: { classroomId: A1, studentId: sid(1) } })).json();
    assert.equal(received.assignments[0].submissions[sid(1)].studentNote, "SYN คำตอบฉบับแก้ไข");
    await page.evaluate(room => {
      const key = "teacher_hub_student_session_v1";
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), roomId: room }));
    }, D1);
    await page.goto(BASE + "/student?pin=7101&tab=homework");
    await page.reload();
    await page.getByText("ยังไม่มีการบ้านในห้องนี้").waitFor();
    assert.deepEqual(pageErrors.filter(e => e.startsWith("/student ::")), []);
    await context.close();
  });

  await step("14G ส่งออกเช็กชื่อตามวันที่เลือกหลังอ่านสำเร็จ ตรวจไฟล์ Excel จริง", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const date="2026-11-23";
    let permitRead=false;
    const quotedName='+ชมรม, "ศิลป์"';
    await page.route(url=>url.pathname.endsWith("/rest/v1/students") && url.searchParams.get("classroom_id")==="eq."+A1,
      route=>route.fulfill({json:[
        {id:sid(1),classroom_id:A1,number:1,name:A1_STUDENT,points:0},
        {id:sid(8),classroom_id:A1,number:2,name:quotedName,student_code:"00047",points:1},
      ]}));
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance") && url.searchParams.getAll("date").some(d=>d.startsWith("gte.")),route=>{
      if (!permitRead) return route.fulfill({status:400,json:{message:"synthetic report error"}});
      return route.fulfill({headers:{"content-range":"0-0/1","access-control-expose-headers":"Content-Range"},json:[{student_id:sid(8),classroom_id:A1,date,status:"late"}]});
    });
    await page.goto(BASE+"/dashboard/classroom?room="+A1+"&view=grid&date="+date);
    await page.getByText(A1_STUDENT,{exact:true}).first().waitFor();
    await page.getByRole("button",{name:/จัดการห้องเรียน/}).first().click();
    await page.getByRole("button",{name:"ส่งออก",exact:true}).click();
    await page.getByRole("button",{name:/ส่งออกไฟล์ Excel \/ CSV/}).click();
    const dialog=page.getByRole("dialog",{name:/รายงานสถิติการเข้าเรียน/});
    const excel=dialog.getByRole("button",{name:/ดาวน์โหลด Excel/});
    await dialog.getByRole("alert").waitFor();
    assert.equal(await excel.isDisabled(),true);
    assert.equal(await dialog.getByRole("button",{name:"ดาวน์โหลด CSV"}).isDisabled(),true);
    permitRead=true;
    await dialog.getByRole("button",{name:"ลองอีกครั้ง"}).click();
    await dialog.getByRole("row").filter({hasText:A1_STUDENT}).waitFor();
    const [download]=await Promise.all([page.waitForEvent("download"),excel.click()]);
    const xlsx=(await import("xlsx")).default;
    const workbook=xlsx.read(fs.readFileSync((await download.path())!)); // xlsx 0.20.3 ESM: readFile ต้อง set_fs → อ่านด้วย fs แทน
    const sheet=workbook.Sheets[workbook.SheetNames[0]];
    assert.match(sheet.A2.v,/2026-11-23 ถึง 2026-11-23 \(รายวัน\)/);
    assert.doesNotMatch(sheet.A2.v,/โรงเรียนสังกัดสถานศึกษาขั้นพื้นฐาน|บ้านหนองบัว/);
    assert.equal(sheet.C5.v,A1_STUDENT);
    assert.ok(!sheet.B5?.v);
    assert.deepEqual([sheet.I5.v,sheet.J5.v,sheet.B6.v,sheet.I6.v,sheet.I7.v],
      ["—","ยังไม่มีบันทึก","00047",1,1]);
    assert.deepEqual([sheet.I6.t,sheet.I6.w,sheet.I7.w,sheet.H7.v],["n","100.00%","100.00%",0.5]);
    const [csvDownload]=await Promise.all([page.waitForEvent("download"),dialog.getByRole("button",{name:"ดาวน์โหลด CSV"}).click()]);
    const csvBook=xlsx.read(fs.readFileSync((await csvDownload.path())!,"utf8"),{type:"string",raw:true});
    const rows=xlsx.utils.sheet_to_json<string[]>(csvBook.Sheets[csvBook.SheetNames[0]],{header:1});
    // ระบบดาวปิด: CSV ไม่มีคอลัมน์ "คะแนนดาวสะสม" แล้ว
    assert.deepEqual(rows[1],["1",A1_STUDENT,"—","—","—","—","—"]);
    assert.deepEqual(rows[2],["2","'"+quotedName,"1","0","0","1","100.00"]);
    await dialog.getByRole("button",{name:"สรุปรายเทอม"}).click();
    const start=dialog.getByLabel("เริ่มวันที่");
    const end=dialog.getByLabel("ถึงวันที่");
    await start.fill("");
    await dialog.getByText("เลือกวันเริ่มต้นและวันสิ้นสุดให้ครบ").waitFor();
    assert.equal(await excel.isDisabled(),true);
    await end.fill("2026-11-30");
    await start.fill("2026-12-01");
    await dialog.getByText("วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด").waitFor();
    assert.equal(await dialog.getByRole("button",{name:"ดาวน์โหลด CSV"}).isDisabled(),true);
    const readPeriod=page.waitForRequest(req=>{
      const days=new URL(req.url()).searchParams.getAll("date");
      return days.includes("gte.2026-11-01") && days.includes("lte.2026-11-30");
    });
    await start.fill("2026-11-01");
    await readPeriod;
    const [termDownload]=await Promise.all([page.waitForEvent("download"),excel.click()]);
    const termBook=xlsx.read(fs.readFileSync((await termDownload.path())!));
    assert.match(termBook.Sheets[termBook.SheetNames[0]].A2.v,/2026-11-01 ถึง 2026-11-30 \(ตลอดภาคเรียน\)/);
    await context.close();
  });

  await step("14I หน้ารายงานล้างเดือนแล้วเลือกกุมภาพันธ์ปีอธิกสุรทินเพื่อส่งออก", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const quotedName='@ชมรม, "ดนตรี"';
    await page.route(url=>url.pathname.endsWith("/rest/v1/students"),async route=>{
      const response=await route.fetch();
      const rows=await response.json();
      return route.fulfill({response,json:rows.map((row:{id:string})=>row.id===sid(1)?{...row,name:quotedName}:row)});
    });
    await page.goto(BASE+"/dashboard/reports?room="+A1);
    await page.getByRole("button",{name:"ประจำเดือน",exact:true}).click();
    const month=page.getByLabel("เดือนที่รายงาน");
    await month.fill("");
    await page.getByText("เลือกวันที่สำหรับรายงาน",{exact:true}).waitFor();
    const csv=page.getByRole("button",{name:"CSV",exact:true});
    assert.equal(await csv.isDisabled(),true);
    const query=page.waitForRequest(req=>{
      const dates=new URL(req.url()).searchParams.getAll("date");
      return dates.includes("gte.2028-02-01") && dates.includes("lte.2028-02-29");
    });
    await month.fill("2028-02");
    await query;
    const [download]=await Promise.all([page.waitForEvent("download"),csv.click()]);
    assert.match(download.suggestedFilename(),/2028-02-01-2028-02-29\.csv$/);
    const xlsx=(await import("xlsx")).default;
    const workbook=xlsx.read(fs.readFileSync((await download.path())!,"utf8"),{type:"string",raw:true});
    const rows=xlsx.utils.sheet_to_json<string[]>(workbook.Sheets[workbook.SheetNames[0]],{header:1});
    // ระบบดาวปิด: CSV รายงานไม่มีคอลัมน์ "คะแนนดาวสะสม"
    assert.deepEqual(rows[1],["SYN-A1","1","'"+quotedName,"—","—","—","—","—"]);
    await context.close();
  });

  await step("14K ล้างเฉพาะวัน ครูยกเลิกได้ และตรวจผลหลังเขียน", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const date="2026-11-23", other="2026-11-24";
    const marks=new Map([[date,"absent"],[other,"absent"]]);
    let deletes=0;
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance") && url.searchParams.has("date"),async route=>{
      const req=route.request(), query=new URL(req.url()).searchParams;
      const selected=query.get("date")?.slice(3) ?? "";
      if (req.method()==="DELETE") {
        assert.equal(query.get("date"),"eq."+date);
        assert.equal(query.get("user_id"),"eq."+A.id);
        assert.equal(query.get("classroom_id"),"eq."+A1);
        assert.equal(query.get("student_id"),"in.("+sid(1)+")");
        deletes++;
        if (deletes===2) marks.delete(selected);
        return route.fulfill({status:204});
      }
      return route.fulfill({json:marks.has(selected)?[{student_id:sid(1),classroom_id:A1,date:selected,status:marks.get(selected)}]:[]});
    });
    const url=BASE+"/dashboard/classroom?room="+A1+"&view=grid&date=";
    await page.goto(url+date);
    const absent=page.getByText("ขาด 1",{exact:true}).first();
    await absent.waitFor();
    const clear=async (accept:boolean)=>{
      await page.getByRole("button",{name:/จัดการห้องเรียน/}).first().click();
      const reset=page.getByRole("button",{name:/ล้างผลเช็กชื่อของวันที่เลือก/});
      if (!await reset.isVisible()) await page.getByRole("button",{name:"คำสั่งด่วน",exact:true}).click();
      let message="";
      page.once("dialog",async d=>{message=d.message(); if (accept) await d.accept(); else await d.dismiss();});
      await reset.click();
      assert.ok(message.includes(date));
    };
    await clear(false);
    assert.equal(deletes,0);
    await clear(true);
    await page.getByText(/ยังยืนยันการล้างไม่ได้/).first().waitFor();
    await absent.waitFor();
    await clear(true);
    await page.getByText("ล้างผลเช็กชื่อของวันที่เลือกแล้ว",{exact:true}).waitFor();
    assert.equal(deletes,2);
    await page.reload();
    await page.getByText(A1_STUDENT,{exact:true}).first().waitFor();
    await page.getByText("ขาด 0",{exact:true}).first().waitFor();
    await page.goto(url+other);
    await absent.waitFor();
    await context.close();
  });

  await step("14F มาทุกคน รอผลจริง คงยอดเดิมเมื่อบันทึกล้ม แล้วลองใหม่", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const date="2026-11-23";
    let submitted=0, summaries=0, saved=false;
    let release!:()=>void;
    const hold=new Promise<void>(resolve=>{ release=resolve; });
    const ids=[sid(1),sid(7)];
    await page.route(url=>url.pathname.endsWith("/rest/v1/students") && url.searchParams.get("classroom_id")==="eq."+A1,
      route=>route.fulfill({json:ids.map((id,i)=>({id,classroom_id:A1,name:"SYN ห้อง ก "+(i+1),number:i+1,points:0}))}));
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance"),async route=>{
      if (route.request().method()==="GET") {
        return route.fulfill({json:ids.map(student_id=>({student_id,classroom_id:A1,date,status:saved?"present":"absent"}))});
      }
      const rows=route.request().postDataJSON();
      assert.deepEqual(rows,ids.map(student_id=>({student_id,classroom_id:A1,date,status:"present",user_id:A.id})));
      submitted++;
      if (submitted===1) {
        await hold;
        return route.fulfill({status:400,json:{message:"SYN บันทึกไม่ได้"}});
      }
      if (submitted===2) return route.fulfill({json:rows.slice(0,1)});
      saved=true;
      return route.fulfill({json:rows});
    });
    await page.route(url=>url.pathname.endsWith("/rest/v1/students") && url.searchParams.has("id"),async route=>{
      if (route.request().method()!=="PATCH") return route.continue();
      summaries++;
      return route.fulfill({json:[]});
    });
    await page.goto(BASE+"/dashboard/classroom?room="+A1+"&view=grid&date="+date);
    const absent=page.getByText("ขาด 2",{exact:true}).first();
    await absent.waitFor();
    const markAll=page.getByRole("button",{name:"✓ มาเรียนทุกคน",exact:true});
    await markAll.click();
    assert.equal(await page.getByRole("button",{name:"กำลังบันทึกทั้งห้อง…"}).isDisabled(),true);
    assert.equal(await absent.isVisible(),true);
    release();
    await page.getByText(/SYN บันทึกไม่ได้/).waitFor();
    assert.equal(summaries,0);
    await markAll.click();
    await page.getByText(/ยังยืนยันผลเช็กชื่อได้ไม่ครบ/).waitFor();
    await absent.waitFor();
    assert.equal(summaries,0);
    await markAll.click();
    await page.getByText(/เช็คชื่อมาเรียนครบทุกคนเรียบร้อย/).waitFor();
    assert.deepEqual([submitted,summaries],[3,1]);
    await page.reload();
    await page.getByText("มา 2",{exact:true}).first().waitFor();
    await context.close();
  });

  await step("14E บัตรนักเรียนแสดงและบันทึกการมาเรียนตรงวัน", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const day1="2026-11-23", day2="2026-11-24";
    const records=new Map([[day1,"absent"]]);
    let rejectRead=false;
    await page.route(url=>url.pathname.endsWith("/rest/v1/students"),async route=>{
      if (route.request().method()==="PATCH") return route.fulfill({json:[]});
      const response=await route.fetch();
      const rows=await response.json();
      return route.fulfill({response,json:rows.map((row:Record<string,unknown>)=>({...row,attendance_status:"present"}))});
    });
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance"),async route=>{
      if (route.request().method()==="POST") {
        const row=route.request().postDataJSON();
        assert.deepEqual([row.classroom_id,row.student_id,row.date,row.status],[A1,sid(1),day2,"late"]);
        records.set(row.date,row.status);
        return route.fulfill({json:[row]});
      }
      const date=new URL(route.request().url()).searchParams.get("date")?.slice(3);
      if (rejectRead) return route.fulfill({status:400,json:{message:"synthetic read failure"}});
      return route.fulfill({json:date && records.has(date) ? [{student_id:sid(1),date,status:records.get(date)}] : []});
    });
    async function openCard(date:string) {
      await page.goto(BASE+"/dashboard/classroom?room="+A1+"&view=grid&date="+date);
      await page.getByText(A1_STUDENT,{exact:true}).first().click();
    }
    await openCard(day1);
    await page.getByRole("button",{name:"ขาด",exact:true,pressed:true}).waitFor();
    rejectRead=true;
    await openCard(day2);
    await page.getByText("โหลดผลเช็กชื่อของวันที่เลือกไม่ได้",{exact:true}).waitFor();
    rejectRead=false;
    await page.getByRole("button",{name:"ลองอีกครั้ง",exact:true}).click();
    await page.getByText("โหลดผลเช็กชื่อของวันที่เลือกไม่ได้",{exact:true}).waitFor({state:"hidden"});
    assert.equal(await page.locator('button[aria-pressed="true"]').filter({hasText:/^(มาเรียน|ขาด|ลา|สาย)$/}).count(),0);
    await page.getByRole("button",{name:"สาย",exact:true}).click();
    await page.getByRole("button",{name:"สาย",exact:true,pressed:true}).waitFor();
    await openCard(day2);
    await page.getByRole("button",{name:"สาย",exact:true,pressed:true}).waitFor();
    assert.equal(records.get(day1),"absent");
    await context.close();
  });

  await step("14L เวทีมาสคอตเปิดทะเบียนจริง และยืนยันผลรายคนตามวันที่เลือก", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const date="2026-11-23";
    const stage=BASE+"/dashboard/classroom?room="+A1+"&view=mascot_stage&date="+date;
    await page.route(url=>url.pathname.endsWith("/rest/v1/students") && url.searchParams.has("id"),route=>
      route.request().method()==="PATCH" ? route.fulfill({json:[]}) : route.fallback());
    let writes=0, status="";
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance"),async route=>{
      if (route.request().method()==="POST") {
        const row=route.request().postDataJSON();
        assert.deepEqual([row.user_id,row.classroom_id,row.student_id,row.date,row.status],[A.id,A1,sid(1),date,"present"]);
        if (++writes===1) return route.fulfill({json:[]});
        status=row.status;
        return route.fulfill({json:[row]});
      }
      return route.fulfill({json:status?[{student_id:sid(1),classroom_id:A1,date,status}]:[]});
    });
    const openWheel=async()=>{
      await page.goto(stage);
      await page.locator('[data-stage-student="'+sid(1)+'"]').click();
    };
    for (const [label,activity] of [["ดื่มนม","milk"],["แปรงฟัน","teeth"],["อาหาร","lunch"]]) {
      await openWheel();
      await page.getByTitle("เปิดบันทึก"+label,{exact:true}).click();
      await page.waitForURL(u=>u.pathname==="/dashboard/classroom/daily" && u.searchParams.get("room")===A1 &&
        u.searchParams.get("date")===date && u.searchParams.get("act")==="default:"+activity);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),"classplus:acct:"+A.id+":routine.day.v1:"+A1+":"+date),null);
    }
    await openWheel();
    await page.getByRole("button",{name:"ดูงานของห้อง",exact:true}).click();
    await page.waitForURL(u=>u.pathname==="/dashboard/assignments" && u.searchParams.get("room")===A1);
    assert.equal(writes,0);
    await openWheel();
    const check=page.getByRole("button",{name:"เช็กชื่อ",exact:true});
    await check.click();
    await page.getByText(/ยังยืนยันผลเช็กชื่อไม่ได้/).first().waitFor();
    await check.click();
    await page.locator('button[title="มาเรียน"][aria-pressed="true"]').waitFor();
    await openWheel();
    await page.locator('button[title="มาเรียน"][aria-pressed="true"]').waitFor();
    assert.equal(writes,2);
    await context.close();
  });

  await step("14D เปิดนม แปรงฟัน และอาหารจากบัตรนักเรียนโดยไม่สร้างผลหรือแก้บันทึกเดิม", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const date="2026-11-23";
    const url=BASE+"/dashboard/classroom?room="+A1+"&view=grid&date="+date;
    const legacyKey="classroom_routines_"+A1+"_"+date;
    const dailyKey="classplus:acct:"+A.id+":routine.day.v1:"+A1+":"+date;
    const legacy=JSON.stringify({[sid(1)]:{lunch:true}});
    await page.route(url=>url.pathname.endsWith("/rest/v1/attendance") && url.searchParams.get("date")==="eq."+date,
      route=>route.fulfill({json:[{student_id:sid(1),date,status:"absent"}]}));
    await page.goto(url);
    await page.evaluate(([key,value])=>localStorage.setItem(key,value),[legacyKey,legacy]);
    for (const [label,activity] of [["เปิดบันทึกอาหาร","lunch"],["เปิดบันทึกนม","milk"],["เปิดบันทึกแปรงฟัน","teeth"]]) {
      await page.goto(url);
      await page.getByText(A1_STUDENT,{exact:true}).first().click();
      await page.getByRole("button",{name:new RegExp(label)}).click();
      await page.waitForURL(u=>u.pathname==="/dashboard/classroom/daily" && u.searchParams.get("act")==="default:"+activity);
      const dest=new URL(page.url());
      assert.equal(dest.searchParams.get("room"),A1);
      assert.equal(dest.searchParams.get("date"),date);
      assert.deepEqual(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[legacyKey,dailyKey]),[legacy,null]);
    }
    await page.goto(url.replace("view=grid","view=radial_stage"));
    const wheelLunch=page.locator('button[aria-label="อาหารกลางวัน"]');
    await wheelLunch.waitFor();
    assert.equal((await wheelLunch.innerText()).includes("✓"),false);
    await wheelLunch.click();
    await page.waitForURL(u=>u.pathname==="/dashboard/classroom/daily" && u.searchParams.get("act")==="default:lunch");
    assert.deepEqual(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[legacyKey,dailyKey]),[legacy,null]);
    await context.close();
  });

  await step("15D ครูเปิดบัตร ยืนยันชื่อนักเรียนก่อนออกรหัส และซ่อนรหัสหลังแจก", async () => {
    const { context, page } = await newPage(browser, { user: A });
    const issued: { roomId: string; studentId: string; pin: string }[] = [];
    const fixtureCode = "ABCD-1234-ABCD";
    await page.route(url => url.pathname === "/api/student/access-code", route => {
      if (route.request().method() === "GET") {
        assert.equal(new URL(route.request().url()).searchParams.get("room"), A1);
        return route.fulfill({ json: { enabled: true, pin: "001234" } });
      }
      const body = route.request().postDataJSON();
      issued.push(body);
      if (issued.length === 1) return route.fulfill({ status: 503, json: { error: "unavailable" } });
      return route.fulfill({ json: { code: fixtureCode, pin: body.pin } });
    });
    await page.goto(BASE + "/dashboard/classroom?room=" + A1 + "&view=grid");
    await page.getByText(A1_STUDENT, { exact: true }).first().click();
    const show = page.getByRole("button", { name: "รหัสเข้าห้องของนักเรียน" });
    await show.click();
    const panel = page.getByRole("region", { name: "รหัสเข้าห้องของนักเรียน" });
    assert.ok((await panel.innerText()).includes(A1_STUDENT));
    await panel.getByRole("button", { name: "ยกเลิก" }).click();
    assert.equal(issued.length, 0);
    await show.click();
    await panel.getByRole("button", { name: "ยืนยันออกรหัส" }).click();
    await panel.getByRole("alert").waitFor();
    assert.equal(await page.getByText(fixtureCode).count(), 0);
    await panel.getByRole("button", { name: "ยืนยันออกรหัส" }).click();
    await panel.getByText(fixtureCode).waitFor();
    assert.equal(issued.length, 2);
    assert.equal(issued[0].studentId, sid(1));
    assert.equal(issued[0].roomId, A1);
    assert.equal(issued[0].pin, "001234");
    await panel.getByRole("button", { name: "ซ่อนรหัส" }).click();
    assert.equal(await page.getByText(fixtureCode).count(), 0);
    await show.click();
    assert.equal(await page.getByText(fixtureCode).count(), 0);
    assert.equal(issued.length, 2);
    await context.close();
  });

  await step("15E นักเรียนเข้าด้วยรหัส ลิงก์ตรงงาน รักษาคำตอบเมื่อส่งล้ม และออกจากเครื่องร่วม", async () => {
    const { context, page } = await newPage(browser, {user:null});
    await page.setViewportSize({width:390,height:844});
    let signed = false, fail = true, closed = false;
    let failNextRead = false;
    let grade: {score:number;maxScore:number;feedback:string;version:number;receipt:string} | null = null;
    const task = {id:"syn-task",title:"SYN การบ้านภาษาไทย",instructions:"สรุปเรื่องที่อ่าน",date:"2027-01-05",time:"16:30",maxScore:10,version:1,answer:null as string|null,receivedAt:null as string|null};
    const identity = {student_id:sid(1),classroom_id:A1,student_name:A1_STUDENT,room_name:"SYN ห้องหนึ่ง"};
    await page.route("**/api/student/session",async route=>{
      const r = route.request();
      if (r.method()==="DELETE") signed=false;
      else {
        const data=r.postDataJSON();
        signed=data.pin==="001234" && data.code==="ABCD-1234-ABCD";
        if (!signed) return route.fulfill({status:401,json:{}});
      }
      return route.fulfill({json:{ok:true}});
    });
    await page.route("**/api/student/homework",async route=>{
      if (!signed) return route.fulfill({status:401,json:{}});
      if (route.request().method()==="GET" && failNextRead) {
        failNextRead=false;
        return route.fulfill({status:503,json:{}});
      }
      if (route.request().method()==="GET") return route.fulfill({json:{student:identity,assignments:[...(closed ? [] : [{...task,grade}]),{...task,id:"other",title:"SYN อีกงาน",answer:null,receivedAt:null,grade:null}]}});
      if (closed) return route.fulfill({status:409,json:{}});
      if (fail) {fail=false; return route.fulfill({status:503,json:{}});}
      const body=route.request().postDataJSON();
      assert.deepEqual([body.student,body.room,body.id,body.prior],[identity.student_id,A1,task.id,null]);
      task.answer=body.answer; task.receivedAt=new Date().toISOString();
      return route.fulfill({json:{receivedAt:task.receivedAt}});
    });
    await page.goto(BASE+"/student/homework?task=syn-task&pin=001234");
    assert.equal(await page.getByLabel("PIN ห้อง").inputValue(),"001234");
    const code = page.getByLabel("รหัสส่วนตัวจากครู");
    await page.getByLabel("PIN ห้อง").fill(" ๐๐๑๒๓๔ ");
    assert.equal(await page.getByLabel("PIN ห้อง").inputValue(),"001234");
    await code.fill("invalid");
    await page.getByRole("button",{name:"เข้าห้องเรียน"}).click();
    await page.getByText(/ตรวจรูปแบบรหัสส่วนตัวจากครู/).waitFor();
    await code.fill("ABCD-1234-0000");
    await page.getByRole("button",{name:"เข้าห้องเรียน"}).click();
    await page.getByText("ตรวจ PIN ห้องและรหัสส่วนตัวอีกครั้ง").waitFor();
    await code.fill("  abcd ๑๒๓๔ abcd  ");
    await page.getByRole("button",{name:"เข้าห้องเรียน"}).click();
    await page.getByRole("heading",{name:task.title}).waitFor();
    assert.equal(await page.getByText("SYN อีกงาน").count(),0);
    const answer=page.getByRole("textbox",{name:"คำตอบ"});
    await answer.fill("สรุปจากนักเรียน");
    await page.getByRole("button",{name:"ส่งคำตอบ"}).click();
    await page.getByText("ยังยืนยันการส่งไม่ได้ คำตอบยังอยู่ในช่องนี้").waitFor();
    assert.equal(await answer.inputValue(),"สรุปจากนักเรียน");
    await page.getByRole("button",{name:"ส่งคำตอบ"}).click();
    await page.getByText("รับคำตอบแล้ว").waitFor();
    await page.reload();
    assert.equal(await answer.inputValue(),"สรุปจากนักเรียน");
    await page.getByRole("link",{name:"ดูงานทั้งหมดในห้อง"}).click();
    await page.getByRole("link",{name:/SYN อีกงาน.*รอส่ง/}).waitFor();
    await page.getByRole("link",{name:/SYN การบ้านภาษาไทย.*ส่งแล้ว/}).click();
    grade={score:0,maxScore:10,feedback:"SYN ลองทบทวนข้อสอง",version:1,receipt:task.receivedAt!};
    await page.getByRole("link",{name:"ดูงานทั้งหมดในห้อง"}).click();
    const gradedLink=page.getByRole("link",{name:/SYN การบ้านภาษาไทย.*ครูตรวจแล้ว/});
    await gradedLink.waitFor();
    assert.match(await gradedLink.innerText(),/2570/);
    assert.equal(await page.getByText(grade.feedback,{exact:true}).count(),0);
    await gradedLink.click();
    await page.getByRole("heading",{name:"ผลตรวจจากครู",exact:true}).waitFor();
    await page.getByText("0 / 10 คะแนน",{exact:true}).waitFor();
    await page.getByText(grade.feedback,{exact:true}).waitFor();
    await answer.fill("ร่างก่อนตรวจการเชื่อมต่อ");
    failNextRead=true;
    await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await page.getByRole("button",{name:"ลองอีกครั้ง"}).waitFor();
    assert.equal(await page.getByText(grade.feedback,{exact:true}).isVisible(),false);
    assert.equal(await page.getByRole("button",{name:"ส่งฉบับแก้ไข"}).count(),0);
    task.version++;
    await page.getByRole("button",{name:"ลองอีกครั้ง"}).click();
    await page.getByRole("button",{name:"ตรวจฉบับล่าสุดแล้ว"}).waitFor();
    assert.equal(await answer.inputValue(),"ร่างก่อนตรวจการเชื่อมต่อ");
    task.receivedAt="2027-02-01T10:30:00.000Z";
    await page.getByRole("link",{name:"ดูงานทั้งหมดในห้อง"}).click();
    await page.getByRole("link",{name:/SYN การบ้านภาษาไทย.*ส่งฉบับแก้ไขแล้ว.*ดูผลตรวจครั้งก่อน/}).click();
    await page.getByRole("heading",{name:"ผลตรวจของคำตอบครั้งก่อน",exact:true}).waitFor();
    await answer.fill("ร่างก่อนปิดรับ");
    closed=true;
    await page.getByRole("button",{name:"ส่งฉบับแก้ไข"}).click();
    const retained=page.getByLabel(/งานนี้ปิดรับแล้ว/);
    assert.equal(await retained.inputValue(),"ร่างก่อนปิดรับ");
    assert.equal(await page.getByRole("button",{name:/ส่งคำตอบ|ส่งฉบับแก้ไข/}).count(),0);
    failNextRead=true;
    await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await page.getByRole("button",{name:"ลองอีกครั้ง"}).waitFor();
    assert.equal(await retained.isVisible(),false);
    await page.getByRole("button",{name:"ออกจากระบบ"}).click();
    await page.getByLabel("PIN ห้อง").waitFor();
    assert.equal(await page.getByText(A1_STUDENT).count(),0);
    assert.equal(await code.inputValue(),"");
    await page.reload();
    await page.getByRole("button",{name:"เข้าห้องเรียน"}).waitFor();
    assert.deepEqual(pageErrors.filter(e=>e.startsWith("/student/homework ::")),[]);
    await context.close();
  });

  await step("15M คืนร่างหลังเซสชันหมดอายุเฉพาะนักเรียนเดิมและตรวจโจทย์ที่เปลี่ยน", async () => {
    const {context,page}=await newPage(browser,{user:A});
    let student: string | null=sid(1), version=1, writes=0;
    const draft="SYN คำตอบที่พิมพ์ก่อนหมดเวลา";
    await page.route("**/api/student/homework",route=>{
      if (route.request().method()==="POST") {writes++; student=null;}
      if (!student) return route.fulfill({status:401,json:{}});
      return route.fulfill({json:{
        student:{student_id:student,classroom_id:A1,student_name:student===sid(1)?"SYN หนึ่ง":"SYN สอง",room_name:"SYN ห้อง"},
        assignments:[{id:"task",title:"SYN โจทย์",instructions:"โจทย์รุ่น "+version,date:"2027-01-05",time:"16:30",
          maxScore:10,version,receivedAt:null,answer:null,grade:null}],
      }});
    });
    await page.route("**/api/student/session",route=>{
      student=route.request().postDataJSON().code==="AAAA-0000-AAAA" ? sid(1) : sid(2);
      return route.fulfill({json:{ok:true}});
    });
    await page.goto(BASE+"/student/homework?task=task&pin=001234");
    const answer=page.getByRole("textbox",{name:"คำตอบ",exact:true});
    await answer.fill(draft);
    await page.getByRole("button",{name:"ส่งคำตอบ"}).click();
    const signIn=async(code:string)=>{
      await page.getByLabel("รหัสส่วนตัวจากครู").fill(code);
      await page.getByRole("button",{name:"เข้าห้องเรียน"}).click();
      await answer.waitFor();
    };
    await page.getByText("เข้าด้วยรหัสนักเรียนเดิมเพื่อเขียนคำตอบต่อ").waitFor();
    assert.equal(await answer.count(),0);
    version++;
    await signIn("AAAA-0000-AAAA");
    assert.equal(await answer.inputValue(),draft);
    await page.getByRole("button",{name:"ตรวจฉบับล่าสุดแล้ว"}).click();
    assert.equal(writes,1);
    student=null;
    await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await signIn("BBBB-0000-BBBB");
    assert.equal(await answer.inputValue(),"");
    assert.equal(writes,1);
    await context.close();
  });

  await step("16H เครื่องมือสุ่มคำศัพท์ ตัวอักษร และการ์ดสีไม่มีปุ่มให้ดาว (PHASE-G3: ครูให้ดาวเองในห้องเรียน) และไม่เขียนดาว", async () => {
    const { context, page } = await newPage(browser, { user: A });
    const pointCalls: string[] = [];
    page.on("request", (r) => { if (r.url().endsWith("/api/classroom/points")) pointCalls.push(r.url()); });
    try {
      // 1) สล็อตตัวอักษร
      await page.goto(BASE + "/dashboard/tools/letter-randomizer?room=" + A1);
      await page.getByText("นักเรียน", { exact: false }).first().waitFor({ timeout: 20000 });
      await page.getByRole("button", { name: /เริ่มสุ่มตัวอักษร/ }).click();
      await page.getByRole("button", { name: /สุ่มตัวต่อไป/ }).waitFor({ timeout: 20000 });
      assert.equal(await page.locator("button").filter({ hasText: /ให้ดาว|มอบดาว/ }).count(), 0, "letter slot must not award stars");
      // 2) สล็อตคำ/หัวข้อ
      await page.goto(BASE + "/dashboard/tools/keyword-spinner?room=" + A1);
      await page.getByRole("button", { name: /หมุนสล็อต KEYWORD เลย!/ }).click();
      await page.getByRole("button", { name: /หมุนอีกรอบ/ }).waitFor({ timeout: 25000 });
      assert.equal(await page.getByLabel("นักเรียนที่จะรับดาว").count(), 0, "keyword slot must not award stars");
      // 3) การ์ดสี 1v1: คะแนนเกมในเครื่อง ไม่เขียนดาว + แถบเมนูไม่ทับแถบเครื่องมือ
      await page.goto(BASE + "/dashboard/tools/color-cards?room=" + A1);
      const suiteHeaderBox = await page.locator("header").first().boundingBox();
      const colorMenuBtn = page.getByRole("button", { name: /เมนู & กติกา/ });
      const menuBtnBox = await colorMenuBtn.boundingBox();
      assert.ok(suiteHeaderBox && menuBtnBox && menuBtnBox.y >= suiteHeaderBox.y + suiteHeaderBox.height - 1, "color menu overlapped suite header");
      await colorMenuBtn.click();
      await page.getByRole("button", { name: /ประลอง 1v1|1v1/ }).first().click();
      const playerCardA = page.locator('[data-color-player="A"]');
      await playerCardA.waitFor({ timeout: 10000 });
      const pointBtn = playerCardA.locator("button").first();
      if (await pointBtn.isEnabled()) await pointBtn.click(); // คะแนนเกมในเครื่อง (ห้องทดสอบอาจมีนักเรียนไม่ถึง 2 คน)
      await page.waitForTimeout(600);
      assert.deepEqual(pointCalls, [], "games must not call /api/classroom/points");
    } finally {
      await context.close();
    }
  });

  await step("16G ระบบดาวปิดทั้งเว็บ: หน้าห้องเรียน ตาราง เมนู และโหมดฉายไม่มีปุ่ม/ยอดดาว และไม่เขียนดาว", async () => {
    // 2026-11-21 ผู้ใช้สั่ง "เอาดาวออกทั้งเว็บ" (STARS_ENABLED=false) — API/DB เดิมยังอยู่ แต่หน้าเว็บต้องไม่เรียก
    const { context, page } = await newPage(browser, { user: A });
    const pointCalls: string[] = [];
    page.on("request", (r) => { if (r.url().endsWith("/api/classroom/points")) pointCalls.push(r.url()); });
    try {
      await page.goto(BASE + "/dashboard/classroom?room=" + A1);
      await waitClassroomRoom(page, A1, A1_STUDENT);
      const starUi = page.getByText(/ดาวสะสม|\+1 ดาว|ดาวทั้งห้อง|ดาวรวม/);
      assert.equal(await page.getByTitle("เพิ่มดาว +1").count(), 0, "row +1 star button");
      assert.equal(await page.getByTitle("มอบ +1 ดาวสะสมให้นักเรียนทุกคน").count(), 0, "award-all button");
      assert.equal(await starUi.count(), 0, "star text on classroom page");
      await page.getByTitle("จัดการนักเรียน ส่งออก และตั้งค่าห้องเรียน").first().click();
      assert.equal(await page.getByText("มอบ +1 ดาวให้ทั้งห้อง").count(), 0, "menu award-all");
      await page.keyboard.press("Escape");
      await page.getByRole("tab", { name: "โหมดฉาย" }).click();
      await page.getByRole("button", { name: "ออกจากโหมดฉาย" }).waitFor({ timeout: 15000 });
      assert.equal(await starUi.count(), 0, "star text on projector");
      await page.waitForTimeout(400);
      assert.deepEqual(pointCalls, [], "classroom must not call /api/classroom/points");
    } finally {
      await context.close();
    }
  });

  await step("16F การ์ดปริศนาเปิดรางวัลได้ ไม่มีช่องให้ดาว (PHASE-G3)", async () => {
    const { context, page } = await newPage(browser, { user: A });
    const pointCalls: string[] = [];
    page.on("request", (r) => { if (r.url().endsWith("/api/classroom/points")) pointCalls.push(r.url()); });
    await page.goto(BASE + "/dashboard/tools/gift-cards?room=" + A1);
    await page.getByRole("button", { name: "เปิดการ์ดของขวัญ" }).first().focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(2500);
    assert.equal(await page.getByLabel("นักเรียนที่จะรับดาว").count(), 0);
    assert.deepEqual(pointCalls, []);
    await context.close();
  });

  await step("16D วงล้อแยกรายชื่อและร่างตามบัญชีและห้อง", async () => {
    const { context, page } = await newPage(browser, { user: A });
    const wheel = BASE + "/dashboard/tools/wheel?room=";
    await page.addInitScript(() => localStorage.setItem("th_circus_wheel_text", "SYN OLD"));
    const names = page.getByPlaceholder("พิมพ์รายชื่อ 1 บรรทัดต่อ 1 คน...");
    const pull = page.getByRole("button", { name: "ดึงจากห้องเรียน" });
    const rooms = page.getByRole("combobox", { name: "ห้องเรียน", exact: true });
    await page.goto(wheel + A2);
    assert.equal(await names.inputValue(), "");
    await pull.click();
    assert.equal(await names.inputValue(), A2_STUDENT);
    await names.fill("SYN A2 draft");
    await rooms.selectOption(A1);
    await pull.click();
    assert.equal(await names.inputValue(), A1_STUDENT);
    await rooms.selectOption(A2);
    await page.waitForFunction(() => document.querySelector("textarea")?.value === "SYN A2 draft");
    await page.goto(wheel + B1);
    await page.getByText("คุณไม่มีสิทธิ์ใช้ห้องนี้").waitFor();
    assert.equal(await names.inputValue(), "");
    assert.equal(await pull.count(), 0);
    await context.addCookies([{name:"sb-127-auth-token",value:stubSessionCookieValue(D),domain:"localhost",path:"/"}]);
    await page.goto(wheel + D1);
    await page.getByText("ห้องนี้ยังไม่มีนักเรียน", { exact: true }).waitFor();
    assert.equal(await names.inputValue(), "");
    assert.equal(await pull.count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("th_circus_wheel_text")), "SYN OLD");
    await context.close();
  });

  await step("16C เปิดมาสคอตวงล้อแล้วเห็นครู Class+ 3D เต้น (สร้างในเครื่อง ไม่โหลดไฟล์โมเดล)", async () => {
    const { context, page } = await newPage(browser, { user: A });
    await page.goto(BASE + "/dashboard/tools/wheel");
    const modelFiles: string[] = [];
    page.on("request", (r) => { if (/\.(fbx|glb|gltf)(\?|$)/.test(r.url())) modelFiles.push(r.url()); });
    await page.getByTitle("เปิด/ปิด ตัวละครเต้น 3D บนเวที").click();
    const stage = page.getByRole("img", { name: "มาสคอตเต้นสามมิติ" });
    await stage.waitFor();
    assert.match((await stage.getAttribute("data-mascot-model")) || "", /^T0[12]$/);
    assert.deepEqual(modelFiles, [], "ไม่ควรโหลดไฟล์โมเดลภายนอก");
    await page.getByText("กำลังเตรียมตัวละครเต้น 3D...").waitFor({ state: "hidden" });
    assert.equal(await page.getByText("ไม่สามารถโหลดโมเดลตัวละครเต้น 3D ได้").count(), 0);
    const frame = await stage.screenshot({ path: path.join(OUTPUT_DIR, "16c-mascot.png") });
    await page.waitForTimeout(420);
    assert.ok(!frame.equals(await stage.screenshot()), "stage did not animate");
    await page.getByTitle("เปิด/ปิด ตัวละครเต้น 3D บนเวที").click();
    await stage.waitFor({ state: "detached" });
    await page.getByTitle("เปิด/ปิด ตัวละครเต้น 3D บนเวที").click();
    await stage.waitFor();
    await page.getByText("กำลังเตรียมตัวละครเต้น 3D...").waitFor({ state: "hidden" });
    assert.equal(await page.getByText("ไม่สามารถโหลดโมเดลตัวละครเต้น 3D ได้").count(), 0);
    // มือถือ/ลดการเคลื่อนไหว → ตัว 2D ไม่ใช้ WebGL (เงื่อนไขเดียวกับ pointer: coarse จอเล็ก)
    await page.emulateMedia({ reducedMotion: "reduce" });
    const lite = page.locator('img[data-mascot-lite="true"]');
    await lite.waitFor();
    assert.match((await lite.getAttribute("data-mascot-model")) || "", /^T0[12]$/);
    assert.equal(await stage.count(), 0, "ยังมี canvas 3D ในโหมดเบา");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await stage.waitFor();
    await context.close();
  });

  await step("16B วงล้อหมุนได้ผล ไม่มีปุ่มให้ดาว/แต้ม (PHASE-G3: ครูให้ดาวเองในห้องเรียน)", async () => {
    const { context, page } = await newPage(browser, { user: A });
    const pointCalls: string[] = [];
    page.on("request", (r) => { if (r.url().endsWith("/api/classroom/points")) pointCalls.push(r.url()); });
    await page.goto(BASE + "/dashboard/tools/wheel?room=" + A1);
    await page.locator("textarea").fill(["SYN ชื่อหนึ่ง", "SYN ชื่อสอง"].join("\n"));
    await page.locator("select").filter({ has: page.locator('option[value="fair_spin"]') }).selectOption("fair_spin");
    await page.getByRole("button", { name: /Spacebar/ }).click();
    await page.getByRole("button", { name: /หมุนรอบต่อไป/ }).waitFor({ timeout: 60000 });
    for (const label of ["+1 ดาว", "+2 แต้ม", "+5 แต้ม"]) assert.equal(await page.getByRole("button", { name: label, exact: true }).count(), 0, label);
    assert.deepEqual(pointCalls, []);
    await context.close();
  });

  await step("16A สุ่มกลุ่มใช้รายชื่อห้องที่เลือก เก็บผลแยกห้องและบัญชี", async () => {
    const {context,page}=await newPage(browser,{user:A});
    const url=BASE+"/dashboard/tools/group-maker?room=";
    const legacy="classplus_group_maker_v1";
    const previous=JSON.stringify({studentNamesText:"SYN รายชื่อเก่าไม่มีเจ้าของ"});
    await page.addInitScript(([key,value])=>localStorage.setItem(key,value),[legacy,previous]);
    const names=page.getByRole("textbox",{name:"รายชื่อนักเรียน"});
    const pull=page.getByRole("button",{name:"ดึงจากห้องเรียน"});
    await page.goto(url+A1);
    assert.equal(await names.inputValue(),"");
    await pull.click();
    await page.waitForFunction(name=>document.querySelector("textarea")?.value.includes(name),A1_STUDENT);
    await page.getByRole("button",{name:/สุ่มแบ่งกลุ่มทันที/}).click();
    await page.getByText("เลขที่ 1 "+A1_STUDENT,{exact:true}).first().waitFor();
    await page.reload();
    await page.getByText("เลขที่ 1 "+A1_STUDENT,{exact:true}).first().waitFor();
    await page.getByLabel("ห้องเรียน",{exact:true}).selectOption(A2);
    await page.waitForFunction(()=>document.querySelector("textarea")?.value==="");
    await pull.click();
    await page.waitForFunction(name=>document.querySelector("textarea")?.value.includes(name),A2_STUDENT);
    assert.ok(!(await names.inputValue()).includes(A1_STUDENT));
    await page.goto(url+B1);
    await page.getByText("คุณไม่มีสิทธิ์ใช้ห้องนี้",{exact:true}).waitFor();
    assert.equal(await pull.isDisabled(),true);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),legacy),previous);
    await page.goto(url+A1);
    await page.getByText("เลขที่ 1 "+A1_STUDENT,{exact:true}).first().waitFor();
    await names.fill("SYN คนใหม่");
    assert.equal(await page.getByText("เลขที่ 1 "+A1_STUDENT,{exact:true}).count(),0);
    await page.route("**/rest/v1/students?**",route=>route.fulfill({status:503,json:{message:"SYN unavailable"}}));
    await pull.click();
    await page.getByText("โหลดรายชื่อนักเรียนไม่ได้ กรุณาลองอีกครั้ง",{exact:true}).waitFor();
    assert.equal(await names.inputValue(),"SYN คนใหม่");
    await page.unroute("**/rest/v1/students?**");
    // Reuse the browser's storage but start the next page signed in as the other teacher.
    await context.addCookies([{name:"sb-127-auth-token",value:stubSessionCookieValue(B),domain:"localhost",path:"/"}]);
    await page.goto(url+B1);
    assert.equal(await names.inputValue(),"");
    await pull.click();
    await page.waitForFunction(()=>!!document.querySelector("textarea")?.value);
    assert.ok(!(await names.inputValue()).includes("SYN คนใหม่"));
    await context.close();
  });

  await step("ไม่มีการเขียน Supabase ระหว่างทดสอบ (นอกจาก insert ห้องที่ตั้งใจให้ถูกปฏิเสธ) และไม่มี runtime error ในหน้าที่แก้", async () => {
    assert.equal(stub.writes.length, expectedWrites, JSON.stringify(stub.writes.slice(0, 3)));
    const mine = pageErrors.filter(
      (e) => /^\/dashboard\/(classroom|gradebook|assignments) ::/.test(e)
    );
    assert.deepEqual(mine, []);
  });

  await browser.close();
} finally {
  for (const c of contexts) await c.close().catch(() => {});
  if (next?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
    else next.kill("SIGTERM");
  }
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}

fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ results, blockedHosts: [...blocked], pageErrors, writes: stub.writes.length }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`stub writes: ${stub.writes.length} · blocked external hosts: ${[...blocked].join(", ") || "(none)"}`);
console.log(`SYSTEM-5 room E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
