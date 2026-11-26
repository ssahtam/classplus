// SYSTEM-10 / R5 Browser E2E: หน้า "วันนี้" + "รายงาน → บันทึกประจำวัน" อ่าน routine-check store ชุดเดียวกับหน้าบันทึก (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3110, distDir .next-e2e/system10) + Supabase stub ในเครื่อง (port 54410, จำลอง RLS)
// - browser บล็อกทุก request นอก localhost:3110 และ stub → ไม่มี Live AI / Supabase / ชำระเงิน
// - มีข้อมูลระบบเดิมจงใจ (Supabase attendance + คีย์ global เดิม) เพื่อตรวจว่าไม่ปนกับผลชุดใหม่
// Usage: npx tsx scripts/verify_system10_today_reports.mts   (ขั้นต่อเนื่องกัน — รันเต็มชุด)
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";
import { defaultActivities } from "../src/lib/routine-check/domain";

const PORT = 3110;
const STUB_PORT = 54410;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system10-today-reports");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const thai = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
const TODAY = thai(new Date());
const shift = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const YDAY = shift(TODAY, -1);
const DBY = shift(TODAY, -2);

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000101", email: "a10@test.local", token: "token-a10", displayName: "ครูเอ" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000102", email: "b10@test.local", token: "token-b10", displayName: "ครูบี" };
const A1 = "a1010000-0000-4000-8000-000000000a11";
const A2 = "a1020000-0000-4000-8000-000000000a12";
const B1 = "b1010000-0000-4000-8000-000000000b11";
const sid = (n: number) => `51${String(n).padStart(6, "0")}-0000-4000-8000-000000000010`;
const NAMES: Record<number, string> = { 1: "SYN มะลิ", 2: "SYN กมล", 3: "SYN ธนา", 5: "SYN สองเอ", 9: "SYN ความลับบี" };

const stub = createSupabaseRosterStub([A, B], {
  classrooms: [
    { id: A1, room_name: "SYN-ป.3/1", subject_name: "SYN ประจำชั้น", user_id: A.id },
    { id: A2, room_name: "SYN-ป.3/2", subject_name: "SYN ประจำชั้น", user_id: A.id },
    { id: B1, room_name: "SYN-B-ลับ", subject_name: "SYN ของบี", user_id: B.id },
  ],
  students: [
    { id: sid(1), classroom_id: A1, name: NAMES[1], number: 1, points: 0 },
    { id: sid(2), classroom_id: A1, name: NAMES[2], number: 2, points: 0 },
    { id: sid(3), classroom_id: A1, name: NAMES[3], number: 3, points: 0 },
    { id: sid(5), classroom_id: A2, name: NAMES[5], number: 1, points: 0 },
    { id: sid(9), classroom_id: B1, name: NAMES[9], number: 1, points: 0 },
  ],
  // ข้อมูลระบบเดิม: ทุกคนใน A1 "ขาด" วันนี้ — ห้ามปนกับผลชุดใหม่
  attendance: [1, 2, 3].map((n) => ({ student_id: sid(n), classroom_id: A1, user_id: A.id, date: TODAY, status: "absent" })),
});
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blocked = new Set<string>();
const pageErrors: string[] = [];
const shots: string[] = [];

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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system10",
  };
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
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

// หน้า "วันนี้" ใช้วันจริงของ server เสมอ — กิจกรรมเริ่มต้นมีเฉพาะ จ–ศ จึงตั้งให้มีทุกวันสำหรับห้องในชุดทดสอบ
// (เขียนเฉพาะเมื่อยังไม่มี เพื่อไม่ทับการตั้งค่าระหว่างขั้น) — ทำให้ชุดทดสอบไม่ขึ้นกับวันในสัปดาห์
const ALL_WEEK = JSON.stringify({ v: 1, activities: defaultActivities("2026-01-01T00:00:00.000Z").map((a) => ({ ...a, weekdays: [0, 1, 2, 3, 4, 5, 6] })) });
const ALL_WEEK_SEED = (user: StubUser) =>
  [A1, A2, B1]
    .map((room) => `if(!localStorage.getItem(${JSON.stringify(`classplus:acct:${user.id}:routine.activities.v1:${room}`)}))localStorage.setItem(${JSON.stringify(`classplus:acct:${user.id}:routine.activities.v1:${room}`)},${JSON.stringify(ALL_WEEK)});`)
    .join("");
const shared = new Map<string, BrowserContext>();
async function contextFor(browser: Browser, user: StubUser, mobile = false) {
  const id = `${user.id}:${mobile}`;
  const existing = shared.get(id);
  if (existing) return existing;
  const context = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }
      : { viewport: { width: 1366, height: 900 }, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36" }
  );
  contexts.push(context);
  shared.set(id, context);
  await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
  // สมาชิกจำลอง (ให้แท็บระบบเดิมแสดงปุ่มส่งออกของมัน) + คีย์ global เดิมของ A1 วันนี้ (ห้ามถูกอ่านเป็นผลชุดใหม่)
  const legacy = JSON.stringify({ [sid(1)]: "absent", [sid(2)]: "absent", [sid(3)]: "absent" });
  await context.addInitScript({
    content: `(function(){document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("style");s.textContent="nextjs-portal{display:none !important}";document.head.appendChild(s);});
try{localStorage.setItem("teacher_hub_vip_unlock_all_v1","true");
localStorage.setItem("teacher_hub_subscription_v2",JSON.stringify({planId:"school_license",planName:"SIM",activatedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+315360000000).toISOString(),redeemedCode:"SIM",redeemedHistory:["SIM"]}));
localStorage.setItem("classroom_attendance_${A1}_${TODAY}",${JSON.stringify(legacy)});
${ALL_WEEK_SEED(user)}}catch(e){}})();`,
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  return context;
}
async function newPage(browser: Browser, user: StubUser, mobile = false) {
  const page = await (await contextFor(browser, user, mobile)).newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 160)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return page;
}

async function step(name: string, fn: () => Promise<void>) {
  stub.state.options.failTables = undefined;
  stub.state.options.delayFor = undefined;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    for (const c of contexts) {
      const pg = c.pages().at(-1);
      if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}-${contexts.indexOf(c)}.png`), fullPage: true }).catch(() => {});
    }
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 900)}`);
  } finally {
    stub.state.options.failTables = undefined;
    stub.state.options.delayFor = undefined;
    for (const c of contexts) for (const pg of c.pages()) await pg.close().catch(() => {});
  }
}

const daily = (room: string, date: string) => `${BASE}/dashboard/classroom/daily?room=${room}&date=${date}`;
const reportUrl = (q: string) => `${BASE}/dashboard/reports?view=daily-check&${q}`;
const dayKey = (user: StubUser, room: string, date: string) => `classplus:acct:${user.id}:routine.day.v1:${room}:${date}`;
const row = (page: Page, n: number) => page.locator(`[data-student-row="${sid(n)}"]`);
const tab = (page: Page, id: string) => page.locator(`[data-activity-tab="default:${id}"]`);
const todayRoom = (page: Page, room: string) => page.locator(`[data-daily-room="${room}"]`);
const todayLine = (page: Page, room: string, act: string) => todayRoom(page, room).locator(`[data-daily-activity="default:${act}"]`);
async function openDaily(page: Page, room: string, date: string) {
  await page.goto(daily(room, date), { waitUntil: "domcontentloaded" });
  await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
}
async function openToday(page: Page) {
  await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
  await todayRoom(page, A1).waitFor({ timeout: 240_000 });
  await page.locator(`[data-daily-room="${A1}"][data-daily-room-state="ready"]`).waitFor({ timeout: 240_000 });
}
async function waitReport(page: Page, state = "ready") {
  await page.locator(`[data-daily-report][data-report-state="${state}"]`).waitFor({ timeout: 240_000 });
}
async function setStatus(page: Page, n: number, status: string) {
  await row(page, n).locator(`[data-status-btn="${status}"]`).click();
  await page.waitForFunction(([id, st]) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === st, [sid(n), status]);
}
async function startAndConfirm(page: Page, act: string, marks: Record<number, string>, confirm = true) {
  await tab(page, act).click();
  if (await page.locator("[data-start-round]").count()) await page.locator("[data-start-round]").click();
  await page.locator("[data-round-state]").first().waitFor();
  for (const [n, st] of Object.entries(marks)) await setStatus(page, Number(n), st);
  if (confirm) {
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
  }
}
const personDays = (page: Page, act: string, k: string) => page.locator(`[data-report-total="default:${act}"] [data-person-days="${k}"]`).innerText().then(Number);
const daysOf = (page: Page, act: string, k: string) => page.locator(`[data-report-total="default:${act}"] [data-days="${k}"]`).innerText().then(Number);
async function shot(page: Page, name: string) {
  const p = path.join(OUTPUT_DIR, `${name}.png`);
  await page.screenshot({ path: p, fullPage: true });
  shots.push(path.relative(process.cwd(), p));
}

try {
  await startNext();
  const browser = await chromium.launch();

  await step("Today ก่อนอ่านเสร็จ = กำลังโหลด (ไม่แสดงยอด 0) · ไม่มีผลชุดใหม่ = ยังไม่เช็ค · ไม่ใช้ข้อมูลระบบเดิมเติม · ป้ายระบบเดิมชัดเจน", async () => {
    const page = await newPage(browser, A);
    stub.state.options.delayFor = (table) => (table === "students" ? 2500 : 0);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const card = todayRoom(page, A1);
    await card.waitFor({ timeout: 240_000 });
    assert.equal(await card.getAttribute("data-daily-room-state"), "loading");
    assert.ok(!/มา \d/.test(await card.innerText()), "no numbers before storage is read");
    stub.state.options.delayFor = undefined;
    await page.locator(`[data-daily-room="${A1}"][data-daily-room-state="ready"]`).waitFor({ timeout: 60_000 });
    assert.equal(await todayLine(page, A1, "class").getAttribute("data-status"), "no-record");
    assert.match(await todayLine(page, A1, "class").innerText(), /ยังไม่เช็ค \(3 คน\)/);
    assert.match(await page.locator('[data-today-section="daily-check"]').innerText(), /ข้อมูลในเครื่องนี้ · ยังไม่ซิงค์คลาวด์/);
    // ระบบเดิมยังเห็น แต่ติดป้าย
    const legacy = page.locator(`[data-room-id="${A1}"] [data-attendance-kind]`);
    assert.match(await legacy.innerText(), /ข้อมูลระบบเดิม/);
    assert.match(await page.locator('[data-todo="attendance"]').innerText(), /ข้อมูลระบบเดิม/);
    assert.match(await todayRoom(page, A1).locator("[data-daily-link]").getAttribute("href") ?? "", new RegExp(`room=${A1}&date=${TODAY}`));
  });

  await step("เช็ค → ยืนยัน → Today → รายงาน ยอดตรงกัน · ร่างไม่นับ · กิจกรรมไม่อนุมาน", async () => {
    const page = await newPage(browser, A);
    await openDaily(page, A1, TODAY);
    await tab(page, "class").click();
    await page.locator("[data-start-round]").click();
    await page.locator("[data-bulk-status]").selectOption("present");
    await page.locator("[data-bulk-fill]").click();
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "present", sid(1));
    await setStatus(page, 3, "absent");
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    await startAndConfirm(page, "milk", { 1: "done" }, false); // ร่าง
    await openToday(page);
    const cls = todayLine(page, A1, "class");
    assert.equal(await cls.getAttribute("data-status"), "confirmed");
    assert.match(await cls.innerText(), /ยืนยันแล้ว · มา 2 · ขาด 1 · ลา 0 · ยกเว้น 0 · ยังไม่เช็ค 0 · ทั้งห้อง 3/);
    assert.equal(await todayLine(page, A1, "milk").getAttribute("data-status"), "draft-only");
    assert.match(await todayLine(page, A1, "milk").innerText(), /ยังไม่ยืนยัน \(ไม่นับ\)/);
    assert.equal(await todayLine(page, A1, "teeth").getAttribute("data-status"), "no-record", "present does not imply teeth");
    assert.equal(await page.locator(`[data-daily-room="${A2}"][data-daily-room-state="ready"]`).count(), 1);
    // รายงาน จากหน้าบันทึก
    await openDaily(page, A1, TODAY);
    await page.locator("[data-open-report]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports" && u.searchParams.get("view") === "daily-check" && u.searchParams.get("room") === A1 && u.searchParams.get("date") === TODAY);
    await waitReport(page);
    assert.deepEqual([await personDays(page, "class", "present"), await personDays(page, "class", "absent")], [2, 1]);
    assert.match(await page.locator('[data-report-total="default:class"] [data-report-percent]').innerText(), /มา 66\.7% \(2\/3 คน-วัน\)/);
    assert.equal(await daysOf(page, "milk", "draft-only"), 1);
    assert.equal(await personDays(page, "milk", "done"), 0, "draft milk not counted");
    assert.equal(await page.locator(`[data-report-row="${TODAY}"][data-highlight="1"]`).count(), 1, "the day opened from is highlighted");
    await shot(page, "desktop-report");
  });

  await step("รายงาน → เปิด/แก้วันนั้น → Back → ยอดรายงานอัปเดต · Today → เช็คต่อ → Back → Today อัปเดตโดยไม่ reload", async () => {
    const page = await newPage(browser, A);
    await page.goto(reportUrl(`room=${A1}&date=${TODAY}`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    await page.locator(`[data-edit-day="${TODAY}"]`).click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom/daily" && u.searchParams.get("date") === TODAY && u.searchParams.get("room") === A1);
    await page.locator('[data-daily-state="ready"]').waitFor();
    await tab(page, "class").click();
    await setStatus(page, 3, "present");
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports");
    await waitReport(page);
    await page.waitForFunction(() => document.querySelector('[data-report-total="default:class"] [data-person-days="present"]')?.textContent === "3");
    // Today: client nav ไปหน้าบันทึกแล้ว Back
    await openToday(page);
    assert.match(await todayLine(page, A1, "class").innerText(), /มา 3 · ขาด 0/);
    await todayRoom(page, A1).locator("[data-daily-link]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom/daily");
    await page.locator('[data-daily-state="ready"]').waitFor();
    await tab(page, "class").click();
    await setStatus(page, 2, "leave");
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/dashboard");
    await page.waitForFunction(
      (room) => /มา 2 · ขาด 0 · ลา 1/.test(document.querySelector(`[data-daily-room="${room}"] [data-daily-activity="default:class"]`)?.textContent ?? ""),
      A1,
      { timeout: 30_000 }
    );
  });

  await step("หลายวัน: คน-วัน, ร้อยละจาก Σตัวเศษ/Σตัวหาร, หลายรอบไม่ซ้ำคน, วันไม่มีบันทึกไม่ใช่ขาด, รายนักเรียน", async () => {
    const page = await newPage(browser, A);
    await openDaily(page, A1, YDAY);
    await startAndConfirm(page, "class", { 1: "present", 2: "absent" }); // sid3 ยังไม่เช็ค → 1/2
    await page.locator("[data-add-round-menu]").click();
    await page.locator("[data-copy-round]").click();
    await page.locator('[data-round-tab="default:class#2"][aria-current="true"]').waitFor();
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    await page.goto(reportUrl(`room=${A1}&from=${DBY}&to=${TODAY}&act=default:class`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    // วันนี้: มา 2 ลา 1 (2/2 ไม่รวม... ลาอยู่ในตัวหาร) · เมื่อวาน: 1/2 (2 รอบคนเดิม)
    assert.equal(await personDays(page, "class", "present"), 3, "2 today + 1 yesterday (2 rounds, same person)");
    assert.equal(await personDays(page, "class", "unchecked"), 1);
    const pct = await page.locator('[data-report-total="default:class"] [data-report-percent]').innerText();
    assert.match(pct, /มา 60% \(3\/5 คน-วัน\)/, `sum of numerators/denominators, not average of daily % (${pct})`);
    assert.equal(await daysOf(page, "class", "no-record"), 1);
    assert.equal(await page.locator("[data-report-row]").count(), 2, "only recorded days by default");
    await page.locator("[data-report-show-all]").check();
    await page.waitForURL((u) => u.searchParams.get("all") === "1");
    await page.locator(`[data-report-row="${DBY}"] [data-cell-status="no-record"]`).waitFor();
    assert.match(await page.locator(`[data-report-row="${DBY}"]`).innerText(), /ไม่มีบันทึก/);
    const s3 = page.locator(`[data-report-student="${sid(3)}"]`);
    assert.equal(await s3.locator(`[data-student-cell="${YDAY}"]`).innerText(), "–", "yesterday unchecked, not absent");
    assert.equal(await s3.locator(`[data-student-cell="${TODAY}"]`).innerText(), "ม");
  });

  await step("URL/Back/Forward/reload: ช่วงวัน กิจกรรม ห้อง คงอยู่ตาม URL", async () => {
    const page = await newPage(browser, A);
    await page.goto(reportUrl(`room=${A1}&date=${TODAY}`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    await page.locator("[data-report-activity]").selectOption("default:class");
    await page.waitForURL((u) => u.searchParams.get("act") === "default:class");
    await page.locator("[data-report-students]").waitFor();
    await page.goBack();
    await page.waitForURL((u) => !u.searchParams.get("act"));
    await waitReport(page);
    assert.equal(await page.locator("[data-report-students]").count(), 0);
    await page.goForward();
    await page.waitForURL((u) => u.searchParams.get("act") === "default:class");
    await page.locator("[data-report-students]").waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitReport(page);
    assert.equal(await page.locator("[data-report-activity]").inputValue(), "default:class");
    await page.locator("[data-report-room]").selectOption(A2);
    await page.waitForURL((u) => u.searchParams.get("room") === A2);
    await waitReport(page);
    assert.ok(!(await page.locator("[data-daily-report]").innerText()).includes(NAMES[1]), "A2 report has no A1 students");
    await page.goBack();
    await page.waitForURL((u) => u.searchParams.get("room") === A1);
    await waitReport(page);
  });

  await step("A/B ผิดห้อง · โหลดรายชื่อล้ม · ข้อมูลเสีย (ไม่แสดงยอดบางส่วน) · ผลตอบกลับช้าไม่ทับห้องใหม่", async () => {
    const pb = await newPage(browser, B);
    await pb.goto(reportUrl(`room=${A1}`), { waitUntil: "domcontentloaded" });
    await waitReport(pb, "forbidden");
    const bText = await pb.locator("[data-daily-report]").innerText();
    for (const n of [1, 2, 3]) assert.ok(!bText.includes(NAMES[n]));
    await pb.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await pb.locator(`[data-daily-room="${B1}"]`).waitFor({ timeout: 240_000 });
    assert.equal(await pb.locator(`[data-daily-room="${A1}"]`).count(), 0, "B Today has no A rooms");

    const page = await newPage(browser, A);
    stub.state.options.failTables = new Set(["students"]);
    await page.goto(reportUrl(`room=${A1}`), { waitUntil: "domcontentloaded" });
    await waitReport(page, "error");
    assert.equal(await page.locator("[data-report-total]").count(), 0, "no totals on roster error");
    stub.state.options.failTables = undefined;

    await page.goto(reportUrl(`room=${A1}&from=${DBY}&to=${TODAY}`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    const key = dayKey(A, A1, YDAY);
    const good = await page.evaluate((k) => localStorage.getItem(k), key);
    await page.evaluate((k) => localStorage.setItem(k, '{"v":1,"broken":true}'), key);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitReport(page, "report-error");
    assert.match(await page.locator('[data-report-message="report-error"]').innerText(), new RegExp(YDAY));
    assert.equal(await page.locator("[data-report-total]").count(), 0, "no partial totals");
    await page.evaluate(([k, v]) => localStorage.setItem(k as string, v as string), [key, good]);

    stub.state.options.delayFor = (table, q) => (table === "students" && q.includes(A1) && !q.includes(A2) ? 4000 : 0);
    await page.goto(reportUrl(`room=${A1}&date=${TODAY}`), { waitUntil: "domcontentloaded" });
    await waitReport(page, "loading-roster");
    await page.locator("[data-report-room]").selectOption(A2);
    await page.waitForURL((u) => u.searchParams.get("room") === A2);
    await waitReport(page);
    await page.waitForTimeout(4500);
    assert.equal(await page.locator("[data-report-room]").inputValue(), A2);
    assert.equal(await page.locator('[data-report-total="default:class"] [data-person-days="present"]').innerText(), "0", "A2 totals, not late A1 result");
  });

  await step("ข้อมูลเก่ากับใหม่ไม่ปน · มุมมองใหม่ไม่มีปุ่มส่งออกของระบบเดิม · แท็บระบบเดิมยังเปิดได้และติดป้าย", async () => {
    const page = await newPage(browser, A);
    await page.goto(reportUrl(`room=${A1}&from=${DBY}&to=${TODAY}`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    const newView = page.locator('[data-report-view="daily-check"]');
    // SYSTEM-11: มุมมองใหม่มีเฉพาะปุ่มส่งออกของตัวเอง (data-open-export) — ปุ่มส่งออกของระบบเดิมไม่อยู่ในมุมมองนี้
    assert.equal(await newView.locator("button:not([data-open-export])", { hasText: /Excel|CSV|ส่งออก|ดาวน์โหลด/ }).count(), 0, "no legacy export buttons in the new view");
    assert.equal(await newView.locator("[data-open-export]").count(), 1);
    assert.match(await page.locator("[data-daily-report]").innerText(), /ปุ่มส่งออกของข้อมูลระบบเดิมอยู่เฉพาะในแท็บระบบเดิม/);
    // ระบบเดิมบอกว่าทุกคนขาดวันนี้ แต่ผลชุดใหม่ = มา 2 ลา 1
    assert.equal(await page.locator('[data-report-total="default:class"] [data-person-days="absent"]').innerText(), "1", "legacy absent rows not mixed in (only YDAY's absent)");
    await page.locator('[data-report-tab="legacy"]').click();
    await page.locator('[data-report-view="legacy"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get("room"), A1, "room kept across tabs");
    assert.equal(await page.locator("[data-daily-report]").count(), 0, "new report unmounted in legacy view");
    await page.locator('[data-report-tab="daily-check"]').click();
    await waitReport(page);
    // ไม่มีการเขียนคีย์ global เดิม (นอกจากที่ seed) และไม่เขียน Supabase
    const legacyKeys = await page.evaluate(() => {
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        if (k.indexOf("classroom_attendance_") === 0 || k.indexOf("classroom_routines_") === 0) out.push(k);
      }
      return out;
    });
    assert.deepEqual(legacyKeys, [`classroom_attendance_${A1}_${TODAY}`], "only the seeded legacy key exists");
    assert.equal(stub.writes.length, 0, "no Supabase writes");
  });

  await step("มือถือ 390×844: Today และรายงาน ไม่ล้นแนวนอน (ตารางเลื่อนในกรอบ) · ภาพหลักฐาน", async () => {
    const page = await newPage(browser, A, true);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-daily-room="${A1}"][data-daily-room-state="ready"]`).waitFor({ timeout: 240_000 });
    let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `Today overflow ${overflow}`);
    await shot(page, "mobile-today");
    await page.goto(reportUrl(`room=${A1}&date=${TODAY}&act=default:class`), { waitUntil: "domcontentloaded" });
    await waitReport(page);
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `report overflow ${overflow}`);
    await shot(page, "mobile-report");
    const desk = await newPage(browser, A);
    await desk.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await desk.locator(`[data-daily-room="${A1}"][data-daily-room-state="ready"]`).waitFor({ timeout: 240_000 });
    await shot(desk, "desktop-today");
  });

  await step("ไม่มี runtime error ใหม่บนหน้าวันนี้/รายงาน/บันทึกประจำวัน", async () => {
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
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}

const resultFile = path.join(OUTPUT_DIR, `results-full-${Date.now()}.json`);
fs.writeFileSync(resultFile, JSON.stringify({ today: TODAY, results, blockedHosts: [...blocked], pageErrors, screenshots: shots }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"} · results: ${path.relative(process.cwd(), resultFile)}`);
console.log(`SYSTEM-10 today/reports E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
