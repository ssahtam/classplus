// SYSTEM-4 / B3 Browser E2E: หน้า "วันนี้" จากข้อมูลที่เชื่อถือได้ (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3103, distDir .next-e2e/system4) + Supabase stub ในเครื่อง (port 54396, จำลอง RLS)
// - browser บล็อกทุก request นอก localhost:3103 และ stub → ไม่มี Live AI / Supabase จริง
// - ตรวจเนื้อหาที่มองเห็นและการคลิกจริง ไม่ใช่ HTTP 200
// Usage: npx tsx scripts/verify_system4_today.mts
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3103;
const STUB_PORT = 54396;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system4-today");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM4_ONLY || "";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(Date.now() - 864e5));

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000051", email: "a5@test.local", token: "token-a5" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000052", email: "b5@test.local", token: "token-b5" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000053", email: "c5@test.local", token: "token-c5" };
const A_FULL = "a1000000-0000-4000-8000-0000000005a1";
const A_PART = "a2000000-0000-4000-8000-0000000005a2";
const A_NONE = "a3000000-0000-4000-8000-0000000005a3";
const A_EMPTY = "a4000000-0000-4000-8000-0000000005a4";
const B_ROOM = "b1000000-0000-4000-8000-0000000005b1";
const sid = (n: number) => `5${String(n).padStart(7, "0")}-0000-4000-8000-000000000005`;

const stub = createSupabaseRosterStub([A, B, C], {
  classrooms: [
    { id: A_FULL, room_name: "SYN-1 ครบ", subject_name: "SYN คณิต", user_id: A.id },
    { id: A_PART, room_name: "SYN-2 บางส่วน", subject_name: "SYN วิทย์", user_id: A.id },
    { id: A_NONE, room_name: "SYN-3 ไม่พบ", subject_name: "SYN ไทย", user_id: A.id },
    { id: A_EMPTY, room_name: "SYN-4 ว่าง", subject_name: "SYN ศิลปะ", user_id: A.id },
    { id: B_ROOM, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครู B", user_id: B.id },
  ],
  students: [
    { id: sid(1), classroom_id: A_FULL, name: "SYN s1", number: 1, points: 0 },
    { id: sid(2), classroom_id: A_FULL, name: "SYN s2", number: 2, points: 0 },
    { id: sid(3), classroom_id: A_PART, name: "SYN s3", number: 1, points: 0 },
    { id: sid(4), classroom_id: A_PART, name: "SYN s4", number: 2, points: 0 },
    { id: sid(5), classroom_id: A_NONE, name: "SYN s5", number: 1, points: 0 },
    { id: sid(9), classroom_id: B_ROOM, name: "SYN ความลับครู B", number: 1, points: 0 },
  ],
  attendance: [
    { student_id: sid(1), classroom_id: A_FULL, user_id: A.id, date: today, status: "present" },
    { student_id: sid(2), classroom_id: A_FULL, user_id: A.id, date: today, status: "late" },
    { student_id: sid(3), classroom_id: A_PART, user_id: A.id, date: today, status: "absent" },
    { student_id: sid(5), classroom_id: A_NONE, user_id: A.id, date: yesterday, status: "present" },
    { student_id: sid(9), classroom_id: B_ROOM, user_id: B.id, date: today, status: "present" },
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

// ข้อความที่ต้องไม่อยู่ในหน้าแรกของบัญชีจริง (โฆษณา/ตัวอย่าง/ค่าคงที่)
const FORBIDDEN = [
  "ระบบพร้อมสอน 100%",
  "ภาคเรียนที่ 2/2568",
  "หมวดหมู่เครื่องมือการสอน",
  "คลังเครื่องมือหลัก 3 เสา",
  "เข้าห้องเรียนสอนทันที",
  "เช็คชื่อ 3 เล่มใน 1 เดียว",
  "ดูตารางสอนทั้งหมด",
  "วิชาสอนตามตาราง",
  "สมศรี",
  "SYN-B-ห้องลับ",
  "ความลับครู B",
  "demo-room",
];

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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system4",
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

async function newPage(browser: Browser, user: StubUser, mobile = false) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
    userAgent: mobile
      ? "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36"
      : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    isMobile: mobile,
    hasTouch: mobile,
  });
  contexts.push(context);
  await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
  await context.addInitScript(() => {
    // ปุ่ม "N" ของ next dev (มีเฉพาะ dev) ทับมุมซ้ายล่าง → ซ่อนเฉพาะเบราว์เซอร์ทดสอบ
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none !important}";
      document.head.appendChild(style);
    });
  });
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
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    const pg = contexts.at(-1)?.pages().at(-1);
    if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}.png`) }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 600)}`);
  } finally {
    stub.state.options.failTables = undefined;
  }
}

async function openToday(page: Page, query = "") {
  await page.goto(`${BASE}/dashboard${query}`, { waitUntil: "domcontentloaded" });
  await page.locator('[data-today-section="rooms"] h2').waitFor({ state: "visible", timeout: 240_000 });
  await page.locator('[data-today-section="todo"] h2').waitFor({ state: "visible" });
}

async function mainText(page: Page) {
  return page.locator("main").first().innerText();
}

function assertNoForbidden(text: string, allow: string[] = []) {
  for (const bad of FORBIDDEN) if (!allow.includes(bad)) assert.ok(!text.includes(bad), `พบข้อความที่ไม่ควรมี: ${bad}`);
}

const roomIds = (page: Page) => page.locator("[data-room-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-room-id")));
const kinds = (page: Page) =>
  page.locator("[data-room-id]").evaluateAll((els) =>
    Object.fromEntries(els.map((e) => [e.getAttribute("data-room-id"), e.querySelector("[data-attendance-kind]")?.getAttribute("data-attendance-kind")]))
  );
const todoState = (page: Page, id: string) => page.locator(`[data-todo="${id}"]`).getAttribute("data-state");

try {
  await startNext();
  const browser = await chromium.launch();

  await step("A desktop: ห้องของฉัน → ต้องทำวันนี้, สถานะเช็คชื่อต่อห้องตามจริง, ไม่มีโฆษณา/ตัวอย่าง", async () => {
    const { context, page } = await newPage(browser, A);
    await openToday(page);
    // ลำดับบนจอ: ห้องของฉัน อยู่ก่อน (หรือแถวเดียวกันทางซ้าย) ต้องทำวันนี้ — PHASE-1 วางเป็นการ์ดคู่กัน
    const roomsBox = (await page.locator('[data-today-section="rooms"]').boundingBox())!;
    const todoBox = (await page.locator('[data-today-section="todo"]').boundingBox())!;
    assert.ok(roomsBox.y < todoBox.y || (roomsBox.y === todoBox.y && roomsBox.x < todoBox.x), "rooms before todo");
    assert.deepEqual(await roomIds(page), [A_FULL, A_PART, A_NONE, A_EMPTY]);
    assert.deepEqual(await kinds(page), { [A_FULL]: "complete", [A_PART]: "partial", [A_NONE]: "none-found", [A_EMPTY]: "no-students" });
    const fullCard = await page.locator(`[data-room-id="${A_FULL}"]`).innerText();
    assert.ok(fullCard.includes("SYN คณิต") && fullCard.includes("2 นักเรียน") && fullCard.includes("บันทึกครบ 2/2 คน"), fullCard);
    assert.ok((await page.locator(`[data-room-id="${A_PART}"]`).innerText()).includes("บันทึกแล้ว 1 จาก 2 คน"));
    assert.ok((await page.locator(`[data-room-id="${A_NONE}"]`).innerText()).includes("ยังไม่พบบันทึกการเช็คชื่อวันนี้ในระบบ"));
    // ต้องทำวันนี้: เช็คชื่อนับจากข้อมูลจริง, ใบลา/งาน = ยังตรวจสอบไม่ได้
    assert.equal(await todoState(page, "attendance"), "ready");
    for (const [k, v] of [["none-found", "1"], ["partial", "1"], ["complete", "1"], ["no-students", "1"]]) {
      assert.ok((await page.locator(`[data-todo="attendance"] [data-count="${k}"]`).innerText()).includes(`${v} ห้อง`), k);
    }
    for (const id of ["leave", "assignments"]) {
      assert.equal(await todoState(page, id), "unverified");
      const t = await page.locator(`[data-todo="${id}"]`).innerText();
      assert.ok(t.includes("ยังตรวจสอบไม่ได้"), id);
      assert.doesNotMatch(t, /\b0\b|ไม่มีงาน|ไม่มีใบลา/, `${id} must not look like zero`);
    }
    assert.equal(await page.locator('[data-today-section="demo-widgets"]').count(), 0);
    assertNoForbidden(await mainText(page));
    assert.equal(await page.locator('[data-roster-source="supabase"]').count(), 1);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-desktop-today.png"), fullPage: true });
    await context.close();
  });

  await step("A: คลิก 'เข้าห้อง' → /dashboard/classroom?room=<id> และหน้าห้องเลือกห้องนั้นจริง", async () => {
    const { context, page } = await newPage(browser, A);
    await openToday(page);
    await page.locator(`[data-room-link="${A_PART}"]`).click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom" && u.searchParams.get("room") === A_PART, { timeout: 240_000 });
    await page.waitForFunction((id) => (document.querySelector("[data-classroom-room-select]") as HTMLSelectElement | null)?.value === id, A_PART, { timeout: 240_000 });
    // SYSTEM-6/B5A: ค่าจำห้องย้ายเป็นคีย์ของบัญชี (classplus:acct:<userId>:room.active.v1) — ไม่เขียนคีย์ global เดิมแล้ว
    await page.waitForFunction(
      ([key, id]) => {
        try {
          const v = JSON.parse(localStorage.getItem(key) || "null");
          return v?.id === id && v?.name === "SYN-2 บางส่วน";
        } catch {
          return false;
        }
      },
      [`classplus:acct:${A.id}:room.active.v1`, A_PART] as const,
      { timeout: 120_000 }
    );
    assert.equal(await page.evaluate(() => localStorage.getItem("classroom_active_class_name")), null, "no global room key");
    await page.waitForTimeout(1000); // หน้าห้องจะเขียน ?room= ทับถ้าเลือกห้องอื่น
    assert.equal(new URL(page.url()).searchParams.get("room"), A_PART);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-open-room.png") });
    await context.close();
  });

  await step("B: เห็นเฉพาะห้องของตน และนับเช็คชื่อของตนเท่านั้น", async () => {
    const { context, page } = await newPage(browser, B);
    await openToday(page);
    assert.deepEqual(await roomIds(page), [B_ROOM]);
    assert.deepEqual(await kinds(page), { [B_ROOM]: "complete" });
    const text = await mainText(page);
    for (const name of ["SYN-1 ครบ", "SYN-2 บางส่วน", "SYN-3 ไม่พบ", "SYN-4 ว่าง"]) assert.ok(!text.includes(name), name);
    assertNoForbidden(text, ["SYN-B-ห้องลับ", "ความลับครู B"]);
    await context.close();
  });

  await step("C (บัญชีว่าง): empty state + ทางไปสร้างห้อง ไม่มีห้อง/ตัวเลข/วิดเจ็ตตัวอย่าง", async () => {
    const { context, page } = await newPage(browser, C);
    await openToday(page);
    await page.locator('[data-roster-state="empty"]').waitFor({ state: "visible" });
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    assert.equal(await todoState(page, "attendance"), "no-rooms");
    const link = page.locator('[data-roster-state="empty"] a');
    assert.equal(await link.getAttribute("href"), "/dashboard/classroom");
    for (const id of ["leave", "assignments"]) assert.equal(await todoState(page, id), "unverified");
    assertNoForbidden(await mainText(page));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "c-empty-today.png"), fullPage: true });
    await link.click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom", { timeout: 240_000 });
    await context.close();
  });

  await step("query error: attendance ล้ม → ยังตรวจสอบไม่ได้ (ไม่ใช่ 0/ไม่พบ); classrooms ล้ม → error ไม่ใช่ empty/demo", async () => {
    const { context, page } = await newPage(browser, A);
    stub.state.options.failTables = new Set(["attendance"]);
    await openToday(page);
    assert.equal(await todoState(page, "attendance"), "error");
    assert.ok((await page.locator('[data-todo="attendance"]').innerText()).includes("ยังตรวจสอบไม่ได้"));
    assert.equal(await page.locator('[data-todo="attendance"] [data-count]').count(), 0, "no counts on error");
    const k = Object.values(await kinds(page));
    assert.ok(k.length === 4 && k.every((x) => x === "error"), JSON.stringify(k));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-attendance-error.png"), fullPage: true });

    stub.state.options.failTables = new Set(["classrooms"]);
    await openToday(page);
    await page.locator('[data-roster-state="error"]').waitFor({ state: "visible" });
    assert.equal(await page.locator('[data-roster-state="empty"]').count(), 0);
    assert.equal(await page.locator('[data-roster-state="demo"]').count(), 0);
    assert.equal(await page.locator("[data-room-id]").count(), 0);
    assert.equal(await todoState(page, "attendance"), "unknown");
    assertNoForbidden(await mainText(page));
    await context.close();
  });

  await step("demo explicit (?demo=true): ติดป้าย, วิดเจ็ตตัวอย่างอยู่ในส่วนเดโม, ไม่นับใน ต้องทำวันนี้", async () => {
    const { context, page } = await newPage(browser, A);
    await openToday(page, "?demo=true");
    await page.locator('[data-roster-state="demo"]').waitFor({ state: "visible" });
    await page.locator('[data-today-section="demo-widgets"]').waitFor({ state: "visible" });
    assert.equal(await page.locator('[data-roster-source="demo"]').count(), 1);
    assert.equal(await todoState(page, "attendance"), "unknown");
    assert.equal(await page.locator('[data-todo="attendance"] [data-count]').count(), 0);
    const text = await mainText(page);
    assert.ok(!text.includes("SYN-1 ครบ"), "real rooms not mixed into demo");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-demo-today.png"), fullPage: true });
    await context.close();
  });

  await step("mobile: เนื้อหาจริงแสดง, ปุ่ม 'เข้าห้อง' และหัวข้อไม่ถูกเมนูทับ, ไม่มี overflow", async () => {
    const { context, page } = await newPage(browser, A, true);
    await openToday(page);
    await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
    const covered = async (sel: string) => {
      const loc = page.locator(sel).first();
      await loc.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      return loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !(hit && (el === hit || el.contains(hit)));
      });
    };
    assert.equal(await covered("main h1"), false, "h1 covered (hamburger?)");
    for (const id of [A_FULL, A_PART, A_NONE, A_EMPTY]) {
      assert.equal(await covered(`[data-room-link="${id}"]`), false, `room button ${id} covered`);
    }
    assert.equal(await covered('[data-todo="assignments"] a'), false, "todo link covered");
    // ปุ่มสุดท้ายเลื่อนพ้น bottom nav ได้
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
    const lastLink = await page.locator('[data-todo="assignments"] a').boundingBox();
    const nav = await page.locator("[data-nav-mobile]").boundingBox();
    assert.ok(lastLink && nav && lastLink.y + lastLink.height <= nav.y, "last link under bottom nav");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `horizontal overflow ${overflow}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-mobile-today-top.png") });
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-mobile-today-full.png"), fullPage: true });
    // คลิกเข้าห้องบนมือถือได้จริง
    await page.locator(`[data-room-link="${A_FULL}"]`).click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom" && u.searchParams.get("room") === A_FULL, { timeout: 240_000 });
    await page.waitForFunction((id) => (document.querySelector("[data-classroom-room-select]") as HTMLSelectElement | null)?.value === id, A_FULL, { timeout: 240_000 });
    await context.close();
  });

  await step("ไม่มี runtime/hydration error บนหน้า วันนี้", async () => {
    const mine = pageErrors.filter((e) => e.startsWith("/dashboard ::"));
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
console.log(`SYSTEM-4 today E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
