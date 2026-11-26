// SYSTEM-2 B1 Browser E2E: Roster contract ต้นทางถึง UI (หน้าแรก + รายงาน) ด้วยข้อมูลสังเคราะห์
// - Supabase จริงถูกแทนด้วย stub ในเครื่อง (scripts/fixtures/supabase-roster-stub.ts) ทั้งฝั่ง server และ browser
// - เปิด next dev แยก (port 3101, distDir .next-e2e/system2) ชี้ NEXT_PUBLIC_SUPABASE_URL ไป stub; ปิด key AI/service-role
// - browser บล็อกทุก request นอก localhost:3101 และ stub → ไม่มี Live AI / Supabase จริง
// - ไม่ใช่การยืนยัน Live RLS (stub จำลอง RLS ตาม schema.sql เท่านั้น)
// Usage: npx tsx scripts/verify_system2_roster.mts
import { chromium, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {
  createSupabaseRosterStub,
  stubSessionCookieValue,
  STUB_ANON_KEY,
  type StubData,
  type StubUser,
} from "./fixtures/supabase-roster-stub";

const PORT = 3101;
const STUB_PORT = 54399;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const COOKIE_NAME = "sb-127-auth-token";
const OUTPUT_DIR = path.join(process.cwd(), "output", "system2-verification");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

let negative = false;
try {
  assert.equal("A", "B");
} catch {
  negative = true;
}
assert.ok(negative, "negative control failed");

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000001", email: "a@test.local", token: "token-teacher-a", displayName: "ครูเอ" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000002", email: "b@test.local", token: "token-teacher-b", displayName: "ครูบี" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000003", email: "c@test.local", token: "token-teacher-c", displayName: "ครูซี" };
const ROOM_A1 = "a1a1a1a1-0000-4000-8000-0000000000a1";
const ROOM_A2 = "a2a2a2a2-0000-4000-8000-0000000000a2";
const ROOM_B1 = "b1b1b1b1-0000-4000-8000-0000000000b1";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

const data: StubData = {
  classrooms: [
    { id: ROOM_A2, room_name: "SYN-ม.2/2", subject_name: "SYN วิทย์", user_id: A.id },
    { id: ROOM_A1, room_name: "SYN-ม.1/1", subject_name: "SYN คณิต", user_id: A.id },
    { id: ROOM_B1, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครู B", user_id: B.id },
  ],
  students: [
    { id: "51000000-0000-4000-8000-000000000001", classroom_id: ROOM_A1, name: "SYN นักเรียน A1-2", number: 2, points: 3 },
    { id: "51000000-0000-4000-8000-000000000002", classroom_id: ROOM_A1, name: "SYN นักเรียน A1-1", number: 1, points: 5 },
    { id: "52000000-0000-4000-8000-000000000003", classroom_id: ROOM_A2, name: "SYN นักเรียน A2-1", number: 1, points: 0 },
    { id: "5b000000-0000-4000-8000-000000000004", classroom_id: ROOM_B1, name: "SYN ความลับครู B", number: 1, points: 9 },
  ],
  attendance: [
    { student_id: "51000000-0000-4000-8000-000000000002", classroom_id: ROOM_A1, user_id: A.id, date: today, status: "present" },
    // SYSTEM-2A: แถวที่ 2 ของ A ให้การเช็คชื่อมีหน้าถัดไปเมื่อ max-rows=1
    { student_id: "52000000-0000-4000-8000-000000000003", classroom_id: ROOM_A2, user_id: A.id, date: today, status: "late" },
    { student_id: "5b000000-0000-4000-8000-000000000004", classroom_id: ROOM_B1, user_id: B.id, date: today, status: "absent" },
  ],
};

// SYSTEM-2A: จำกัด 1 แถวต่อคำขอ (แบบ PostgREST db-max-rows) ทุก step → ห้อง 2 / นักเรียน 3 ต้องโหลดหลายหน้า
const BASE_MAX_ROWS = 1;
const stub = createSupabaseRosterStub([A, B, C], data, { maxRows: BASE_MAX_ROWS });
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
// next dev เขียน include ของ distDir ลง tsconfig.json — เก็บต้นฉบับไว้คืนค่าเสมอ
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blockedBrowser: string[] = [];
// หมายเหตุ: แถบหัว "ระบบพร้อมสอน 100% • ภาคเรียนที่ 2/2568" เป็นข้อความคงที่นอกขอบเขต roster (บันทึกเป็นงานค้าง)
const FORBIDDEN_TEXT = ["SYN-B-ห้องลับ", "ความลับครู B", "demo-room", "ป.5/1", "98%", "24 นักเรียน", "ลงทะเบียนครบ", "มาเรียนครบ"];

async function startNext() {
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: STUB_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: "",
    GEMINI_API_KEY: "",
    GOOGLE_API_KEY: "",
    NEXT_PUBLIC_DEMO_MODE: "",
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system2",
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

async function newContext(browser: import("playwright").Browser, user: StubUser | null, devSession = false) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    // เหมือน E2E เดิม: middleware บล็อก UA ของ headless browser
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  });
  contexts.push(context);
  const cookies: Parameters<BrowserContext["addCookies"]>[0] = [];
  if (user) cookies.push({ name: COOKIE_NAME, value: stubSessionCookieValue(user), domain: "localhost", path: "/" });
  if (devSession) cookies.push({ name: "dev_session", value: "true", domain: "localhost", path: "/" });
  if (cookies.length) await context.addCookies(cookies);
  await context.addInitScript(() => {
    localStorage.setItem("teacher_hub_vip_unlock_all_v1", "true");
    const expiry = new Date(Date.now() + 3650 * 864e5).toISOString();
    localStorage.setItem(
      "teacher_hub_subscription_v2",
      JSON.stringify({ planId: "school_license", planName: "SIM", activatedAt: new Date().toISOString(), expiresAt: expiry, redeemedCode: "SIM", redeemedHistory: ["SIM"] })
    );
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) {
      return route.continue();
    }
    blockedBrowser.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(240_000);
  return { context, page };
}

async function step(name: string, fn: () => Promise<void>) {
  stub.state.options.failTables = undefined;
  stub.state.options.delayFor = undefined;
  stub.state.options.failWhen = undefined;
  stub.state.options.failAuthFromCall = undefined;
  stub.state.options.maxRows = BASE_MAX_ROWS;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    const last = contexts.at(-1);
    const pg = last?.pages().at(-1);
    if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}.png`), fullPage: true }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err)}`);
  }
}

async function assertNoForbiddenText(page: Page, allow: string[] = []) {
  const text = await page.locator("main").first().innerText();
  for (const bad of FORBIDDEN_TEXT) {
    if (allow.includes(bad)) continue;
    assert.ok(!text.includes(bad), `พบข้อความที่ไม่ควรมี: ${bad}`);
  }
}

async function dashboardRoomIds(page: Page) {
  return page.locator("[data-room-id]").evaluateAll((els) => els.map((el) => el.getAttribute("data-room-id")));
}

// PHASE-1 Today: ตัวเลขรวมอยู่ในแถบ "พร้อมเริ่มคาบเรียน" และแสดงเฉพาะเมื่อมีห้องจริง
// ไม่มีห้อง/โหลดล้มเหลว → ไม่มีแถบนี้ (ไม่มีตัวเลขสมมุติ) จึงคืน "0" (ว่าง) หรือ "—" (error) ตามสถานะหน้า
async function statValue(page: Page, label: string) {
  const sel = label === "ห้องเรียนทั้งหมด" ? "[data-today-room-count]" : "[data-today-student-count]";
  const hero = page.locator(sel);
  if (await hero.count()) return (await hero.first().innerText()).trim();
  if (await page.locator('[data-roster-state="error"]').count()) return "—";
  return "0";
}

async function reportRoomOptions(page: Page) {
  return page.locator("#report-classroom option").evaluateAll((els) =>
    els.map((el) => ({ value: (el as HTMLOptionElement).value, text: el.textContent || "" })).filter((o) => o.value !== "all")
  );
}

async function waitReportSettled(page: Page) {
  await page.locator("#report-classroom").waitFor();
  await page.waitForFunction(() => !document.querySelector('p[role="status"]'), undefined, { timeout: 120_000 });
}

const reportRows = (page: Page) => page.locator("table tbody tr");

try {
  await startNext();
  const browser = await chromium.launch();

  let homeIds: (string | null)[] = [];
  let homeNames: string[] = [];

  await step("A: หน้าแรกแสดงห้องจริงของบัญชีจาก contract (2 ห้อง 3 คน) ไม่มีตัวเลข/ห้องตัวอย่าง", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-room-id]").first().waitFor();
    homeIds = await dashboardRoomIds(page);
    assert.deepEqual(homeIds, [ROOM_A1, ROOM_A2]);
    homeNames = await page.locator("[data-room-id] h3").allInnerTexts();
    assert.equal(await statValue(page, "ห้องเรียนทั้งหมด"), "2");
    assert.equal(await statValue(page, "จำนวนนักเรียนทั้งหมด"), "3");
    assert.equal(await page.locator('[data-roster-source="supabase"]').count(), 1);
    assert.ok((await page.locator("[data-room-id]").first().innerText()).includes("2 นักเรียน"));
    await assertNoForbiddenText(page);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-dashboard.png"), fullPage: true });
    await context.close();
  });

  await step("A: หน้ารายงานใช้ชุดห้องและรหัสเดียวกับหน้าแรก และไม่มีข้อมูลครู B", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    const options = await reportRoomOptions(page);
    assert.deepEqual(options.map((o) => o.value), homeIds);
    homeNames.forEach((name, i) => assert.ok(options[i].text.includes(name.replace("ห้องเรียน ", "")), `ชื่อห้องไม่ตรง ${name}`));
    assert.equal(await reportRows(page).count(), 3);
    await assertNoForbiddenText(page);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-reports.png"), fullPage: true });
    await context.close();
  });

  await step("C (ห้องจริงว่าง): empty state ทั้งสองหน้า ไม่สร้างห้อง/นักเรียน/ตัวเลขตัวอย่าง; ส่งออกปิด", async () => {
    const { context, page } = await newContext(browser, C);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-roster-state="empty"]').waitFor();
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    assert.equal(await statValue(page, "ห้องเรียนทั้งหมด"), "0");
    assert.equal(await statValue(page, "จำนวนนักเรียนทั้งหมด"), "0");
    await assertNoForbiddenText(page);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-report-state="empty"]').waitFor();
    assert.equal((await reportRoomOptions(page)).length, 0);
    assert.ok(await page.getByRole("button", { name: /Excel/ }).isDisabled());
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    await assertNoForbiddenText(page);
    await context.close();
  });

  await step("Query ล้มเหลว: error ทั้งสองหน้า ไม่มี demo และไม่เหลือข้อมูลที่โหลดไว้ก่อนหน้า", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    stub.state.options.failTables = new Set(["classrooms"]);
    await page.getByRole("button", { name: /รีเฟรช/ }).click();
    await page.locator('[data-report-state="error"]').waitFor();
    assert.equal(await reportRows(page).count(), 0);
    assert.equal((await reportRoomOptions(page)).length, 0, "ห้องของผลก่อนหน้าต้องไม่ค้างใน dropdown");
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    await assertNoForbiddenText(page);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-roster-state="error"]').waitFor();
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    assert.equal(await statValue(page, "ห้องเรียนทั้งหมด"), "—");
    await assertNoForbiddenText(page);
    stub.state.options.failTables = new Set(["students"]);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-roster-state="error"]').waitFor();
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    stub.state.options.failTables = undefined;
    await context.close();
  });

  await step("ไม่มี session: layout ส่งไป /login; dev_session ไม่มี Supabase session → สถานะต้องเข้าสู่ระบบ ไม่เปิด demo", async () => {
    const plain = await newContext(browser, null);
    await plain.page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    assert.ok(plain.page.url().includes("/login"), `ควรถูกส่งไป login: ${plain.page.url()}`);
    await plain.context.close();

    const before = stub.log.length;
    const dev = await newContext(browser, null, true);
    await dev.page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await dev.page.locator('[data-roster-state="unauthenticated"]').waitFor();
    assert.equal(await dev.page.locator("[data-room-id]").count(), 0);
    assert.ok(await dev.page.locator('a[href="/login?redirectTo=/dashboard"]').count());
    await dev.page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await dev.page.locator('[data-report-state="unauthenticated"]').waitFor();
    assert.equal((await reportRoomOptions(dev.page)).length, 0);
    await assertNoForbiddenText(dev.page);
    const restCalls = stub.log.slice(before).filter((e) => e.path.startsWith("/rest/v1/classrooms") || e.path.startsWith("/rest/v1/students"));
    assert.equal(restCalls.length, 0, "ไม่มี session ต้องไม่ query ห้อง/นักเรียน");
    await dev.context.close();
  });

  await step("ห้องที่ไม่มีสิทธิ์ (แก้ dropdown เป็นห้องครู B): forbidden ไม่คืนรายชื่อนักเรียน", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    await page.evaluate((roomB) => {
      const select = document.querySelector("#report-classroom") as HTMLSelectElement;
      const option = document.createElement("option");
      option.value = roomB;
      option.textContent = "tampered";
      select.appendChild(option);
    }, ROOM_B1);
    await page.selectOption("#report-classroom", ROOM_B1);
    await page.locator('[data-report-state="forbidden"]').waitFor();
    assert.equal(await reportRows(page).count(), 0);
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    await assertNoForbiddenText(page);
    await page.getByRole("button", { name: "ดูรวมทุกห้องของฉัน" }).click();
    await reportRows(page).first().waitFor();
    assert.equal(await reportRows(page).count(), 3);
    await context.close();
  });

  await step("ผลเก่าจากคำขอก่อนหน้าไม่แทนผลปัจจุบัน (คำขอห้อง ม.1/1 ช้ากว่า 'ทุกห้อง')", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    stub.state.options.delayFor = (table, query) =>
      table === "students" && query.includes(`classroom_id=in.(${ROOM_A1})`) ? 2500 : 0;
    await page.selectOption("#report-classroom", ROOM_A1);
    await page.waitForTimeout(150);
    await page.selectOption("#report-classroom", "all");
    await waitReportSettled(page);
    await page.waitForTimeout(3500);
    assert.equal(await page.locator("#report-classroom").inputValue(), "all");
    assert.equal(await reportRows(page).count(), 3, "ผลของห้องเดียวที่มาทีหลังต้องไม่แทนผลรวมทุกห้อง");
    stub.state.options.delayFor = undefined;
    await context.close();
  });

  await step("สลับบัญชีในเบราว์เซอร์เดียวกัน (A → B): ไม่เหลือห้อง/นักเรียนของ A", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    await context.addCookies([{ name: COOKIE_NAME, value: stubSessionCookieValue(B), domain: "localhost", path: "/" }]);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    const options = await reportRoomOptions(page);
    assert.deepEqual(options.map((o) => o.value), [ROOM_B1]);
    const text = await page.locator("main").first().innerText();
    assert.ok(!text.includes("SYN นักเรียน A1"), "ห้ามเหลือข้อมูลบัญชีก่อนหน้า");
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-room-id]").first().waitFor();
    assert.deepEqual(await dashboardRoomIds(page), [ROOM_B1]);
    await context.close();
  });

  await step("Demo แบบ explicit (?demo=true) ยังใช้ได้และแยกจากข้อมูลจริง", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard?demo=true`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-roster-state="demo"]').waitFor();
    const ids = await dashboardRoomIds(page);
    assert.ok(ids.length > 0 && ids.every((id) => id?.startsWith("demo-")), `demo ids: ${ids}`);
    assert.ok(!ids.includes(ROOM_A1));
    assert.equal(await page.locator('[data-roster-source="demo"]').count(), 1);
    await page.goto(`${BASE}/dashboard/reports?demo=true`, { waitUntil: "domcontentloaded" });
    await waitReportSettled(page);
    const options = await reportRoomOptions(page);
    assert.ok(options.length > 0 && options.every((o) => o.value.startsWith("demo-")), JSON.stringify(options));
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-room-id]").first().waitFor();
    assert.deepEqual(await dashboardRoomIds(page), [ROOM_A1, ROOM_A2], "ไม่มี ?demo กลับเป็นข้อมูลจริง");
    await context.close();
  });

  await step("SYSTEM-2A max-rows=1: ทั้งสองหน้าโหลดหลายหน้าครบ (ห้อง 2 / นักเรียน 3 / เช็คชื่อ) ทุกหน้ากรองเจ้าของ", async () => {
    const before = stub.log.length;
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-room-id]").first().waitFor();
    assert.deepEqual(await dashboardRoomIds(page), [ROOM_A1, ROOM_A2]);
    assert.equal(await statValue(page, "จำนวนนักเรียนทั้งหมด"), "3");
    const perRoom = await page.locator("[data-room-id] p").allInnerTexts();
    assert.ok(perRoom.some((t) => t.includes("2 นักเรียน")) && perRoom.some((t) => t.includes("1 นักเรียน")), perRoom.join("|"));
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    assert.equal(await reportRows(page).count(), 3);
    const presentText = await page.locator("section", { hasText: "มาเรียน" }).first().innerText();
    // SYSTEM-14K: สายนับเป็นมาเรียน → มา 1 (หน้าแรก) + สาย 1 (หน้าถัดไป) = 2 พิสูจน์ว่าโหลดครบทุกหน้า
    assert.ok(/มาเรียน\s*2/.test(presentText), `สถิติมาเรียนต้องมาจากการเช็คชื่อครบ: ${presentText}`);
    assert.ok(/ลา \/ สาย 0 \/ 1/.test(presentText.replace(/\s+/g, " ")),
      `แถวเช็คชื่อหน้าที่ 2 (สาย) ต้องถูกนับ: ${presentText}`);
    const pages = stub.log.slice(before).filter((e) => e.method === "GET");
    const roomPages = pages.filter((e) => e.path === "/rest/v1/classrooms");
    const studentPages = pages.filter((e) => e.path === "/rest/v1/students");
    assert.ok(roomPages.some((e) => /offset=1/.test(e.query)), "ต้องมีคำขอหน้าที่ 2 ของห้อง");
    assert.ok(studentPages.some((e) => /offset=2/.test(e.query)), "ต้องมีคำขอหน้าที่ 3 ของนักเรียน");
    for (const e of roomPages) assert.ok(decodeURIComponent(e.query).includes(`user_id=eq.${A.id}`), e.query);
    for (const e of studentPages) assert.ok(!decodeURIComponent(e.query).includes(ROOM_B1), e.query);
    await assertNoForbiddenText(page);
    await context.close();
  });

  await step("SYSTEM-2A หน้าถัดไปล้มเหลว: หน้าแรก error, รายงาน error + ส่งออกปิด (ไม่แสดงผลบางส่วน)", async () => {
    const { context, page } = await newContext(browser, A);
    stub.state.options.failWhen = (table, query) => table === "students" && /offset=[1-9]/.test(query);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-roster-state="error"]').waitFor();
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    assert.equal(await statValue(page, "จำนวนนักเรียนทั้งหมด"), "—");
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-report-state="error"]').waitFor();
    assert.equal(await reportRows(page).count(), 0);
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    assert.ok(await page.getByRole("button", { name: /Excel/ }).isDisabled());
    stub.state.options.failWhen = (table, query) => table === "attendance" && /offset=[1-9]/.test(query);
    await page.getByRole("button", { name: /ลองใหม่/ }).click();
    await page.locator('[data-report-state="error"]').waitFor();
    await page.waitForFunction(() => !document.querySelector('p[role="status"]'));
    assert.equal(await reportRows(page).count(), 0, "การเช็คชื่อหน้าถัดไปล้ม → ไม่แสดงตารางบางส่วน");
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    await context.close();
  });

  await step("SYSTEM-2A auth server ล้มระหว่างโหลดรายชื่อ (หลังโหลดห้อง): รายงานแสดง error ไม่ใช่ให้เข้าสู่ระบบ", async () => {
    const { context, page } = await newContext(browser, A);
    await page.goto(`${BASE}/dashboard/reports`, { waitUntil: "domcontentloaded" });
    await reportRows(page).first().waitFor();
    // คลิกรีเฟรช: getUser ครั้งถัดไป (listRooms) ผ่าน, ครั้งถัดจากนั้น (listStudents) ล้ม
    stub.state.options.failAuthFromCall = stub.authCallCount() + 2;
    await page.getByRole("button", { name: /รีเฟรช/ }).click();
    await page.locator('[data-report-state="error"]').waitFor();
    assert.equal(await page.locator('[data-report-state="unauthenticated"]').count(), 0);
    assert.equal(await reportRows(page).count(), 0);
    assert.ok(await page.getByRole("button", { name: "CSV" }).isDisabled());
    await context.close();
  });

  await step("ไม่มีการเขียน Supabase, ใช้ anon key ของผู้ใช้เท่านั้น, browser ไม่ออกนอกเครื่อง", async () => {
    assert.equal(stub.writes.length, 0, JSON.stringify(stub.writes.slice(0, 3)));
    const keyOf = (e: (typeof stub.log)[number]) => e.apikey ?? new URLSearchParams(e.query).get("apikey");
    const nonAnon = stub.log.filter((e) => e.method !== "OPTIONS" && keyOf(e) !== STUB_ANON_KEY);
    assert.equal(nonAnon.length, 0, JSON.stringify(nonAnon.slice(0, 3)));
    const roomQueries = stub.log.filter((e) => e.path === "/rest/v1/classrooms" && e.method === "GET");
    assert.ok(roomQueries.length > 0);
    assert.ok(roomQueries.every((e) => /user_id=eq\./.test(decodeURIComponent(e.query)) || /id=in\./.test(decodeURIComponent(e.query))));
    const external = blockedBrowser.filter((u) => !u.startsWith("ws://localhost") && !u.startsWith("ws://127.0.0.1"));
    fs.writeFileSync(path.join(OUTPUT_DIR, "blocked-browser.json"), JSON.stringify(blockedBrowser, null, 2));
    console.log(`   blocked browser requests: ${external.length} (external, aborted)`);
  });

  await browser.close();
} finally {
  if (next?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
    else next.kill("SIGTERM");
  }
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}

fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\nSYSTEM-2 roster E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
