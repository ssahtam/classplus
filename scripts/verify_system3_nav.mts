// SYSTEM-3 / B2 Browser E2E: เมนูกลาง (registry) บน desktop / mobile / print ด้วยข้อมูลสังเคราะห์
// - next dev แยก (port 3102, distDir .next-e2e/system3) + Supabase stub ในเครื่อง (port 54398)
// - browser บล็อกทุก request นอก localhost:3102 และ stub → ไม่มี Live AI / Supabase จริง
// - ตรวจปลายทางจริง (URL, chrome, active, เนื้อหา) ไม่ใช่แค่ HTTP 200
// Usage: npx tsx scripts/verify_system3_nav.mts
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";
import {
  CATALOG_VIEWS,
  NAV_GROUPS,
  TEACHER_VISIBILITY,
  getCatalogItems,
  getMobileItems,
  getSidebarSections,
} from "../src/lib/navigation/registry";

const PORT = 3102;
const STUB_PORT = 54398;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system3-nav");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM3_ONLY || ""; // กรองชื่อ step ระหว่างพัฒนา

const TEACHER: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000031", email: "teacher3@test.local", token: "token-teacher-3", displayName: "ครูสาม" };
const ADMIN: StubUser = { id: "dddddddd-0000-4000-8000-000000000032", email: "admin3@test.local", token: "token-admin-3", displayName: "แอดมิน" };
const ROOM = "a3a3a3a3-0000-4000-8000-0000000000a3";
const stub = createSupabaseRosterStub([TEACHER, ADMIN], {
  classrooms: [{ id: ROOM, room_name: "SYN-ม.3/3", subject_name: "SYN ไทย", user_id: TEACHER.id }],
  students: [{ id: "53000000-0000-4000-8000-000000000001", classroom_id: ROOM, name: "SYN นักเรียน 1", number: 1, points: 0 }],
  attendance: [],
});
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blocked = new Set<string>();

const DESKTOP = { width: 1366, height: 900 };
const MOBILE = { width: 390, height: 844 };
const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const UA_MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";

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
    ADMIN_EMAILS: ADMIN.email,
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system3",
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
    viewport: mobile ? MOBILE : DESKTOP,
    userAgent: mobile ? UA_MOBILE : UA_DESKTOP,
    isMobile: mobile,
    hasTouch: mobile,
  });
  contexts.push(context);
  await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
  await context.addInitScript(() => {
    // ปุ่ม "N" ของ next dev (มีเฉพาะ dev) วางทับปุ่มซ้ายล่างของ bottom nav → ซ่อนเฉพาะในเบราว์เซอร์ทดสอบ
    // (hydration/runtime error ยังถูกเก็บผ่าน pageerror)
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none !important}";
      document.head.appendChild(style);
    });
    localStorage.setItem("teacher_hub_vip_unlock_all_v1", "true");
    const expiry = new Date(Date.now() + 3650 * 864e5).toISOString();
    localStorage.setItem(
      "teacher_hub_subscription_v2",
      JSON.stringify({ planId: "school_license", planName: "SIM", activatedAt: new Date().toISOString(), expiresAt: expiry, redeemedCode: "SIM", redeemedHistory: ["SIM"] })
    );
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  const page = await context.newPage();
  watchConsole(page);
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return { context, page };
}

async function step(name: string, fn: () => Promise<void>) {
  if (ONLY && !name.includes(ONLY)) return;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    const pg = contexts.at(-1)?.pages().at(-1);
    if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}.png`), fullPage: false }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 600)}`);
  }
}

/** หน้าปลายทางโหลดจริง: URL ตรง, chrome ตรง, ไม่ใช่ 404/error overlay, มีเนื้อหาใน main */
async function assertDestination(page: Page, href: string, chrome?: string) {
  await page.waitForURL((u) => u.pathname === href.split("?")[0], { timeout: 240_000 });
  const shell = page.locator("[data-route-chrome]");
  await shell.waitFor();
  if (chrome) assert.equal(await shell.getAttribute("data-route-chrome"), chrome, `${href} chrome`);
  await page.waitForFunction(() => (document.querySelector("main")?.innerText || "").trim().length > 20, undefined, { timeout: 120_000 });
  const text = await page.locator("main").first().innerText();
  assert.doesNotMatch(text, /This page could not be found|404|Unhandled Runtime Error|Application error/, `${href} rendered an error`);
  // error overlay ของ dev: บันทึกทุกหน้าใน consoleErrors (หน้าเดิมบางหน้ามี hydration mismatch ของตัวเอง เช่น reports)
  // หน้าที่งานนี้สร้าง (แคตตาล็อก) ถูกบังคับไม่ให้มี error ใน step ท้าย
}

/** จับ hydration/runtime error ของ React ใน console ระหว่างทดสอบ */
const consoleErrors: string[] = [];
function watchConsole(page: Page) {
  page.on("pageerror", (e) => consoleErrors.push(`${page.url()} :: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && /Hydration|hydrat/i.test(m.text())) consoleErrors.push(`${page.url()} :: ${m.text().slice(0, 160)}`);
  });
}

/** Suspense streaming: HTML จาก server อยู่ใน <div hidden id="S:n"> ก่อน React สลับแทน fallback (ว่าง)
 *  การนับ DOM อย่างเดียวผ่านได้ทั้งที่จอยังว่าง → ต้องรอ heading ของแคตตาล็อก "มองเห็นจริง" และเหลือรากที่มองเห็นได้ตัวเดียว */
async function waitCatalog(page: Page, id: string) {
  const title = CATALOG_VIEWS.find((v) => v.id === id)?.title ?? "";
  await page.locator(`[data-nav-catalog="${id}"]:visible h1`).filter({ hasText: title }).first().waitFor({ state: "visible", timeout: 120_000 });
  await page.waitForFunction(
    (v) => {
      const roots = Array.from(document.querySelectorAll(`[data-nav-catalog="${v}"]`));
      return roots.length === 1 && !roots[0].closest("[hidden]") && (roots[0] as HTMLElement).offsetHeight > 0;
    },
    id,
    { timeout: 120_000 }
  );
  // รอ React hydrate ช่องค้นหาก่อนพิมพ์ — พิมพ์ก่อน hydrate ข้อความจะถูกล้าง + เกิด hydration mismatch (เทสแข่งกับหน้าเว็บเอง)
  await page.waitForFunction(
    (v) => {
      const input = document.querySelector(`[data-nav-catalog="${v}"] input[aria-label="ค้นหาเมนู"]`);
      return Boolean(input && Object.keys(input).some((k) => k.startsWith("__reactProps")));
    },
    id,
    { timeout: 120_000 }
  );
}

/** กล่องของ element อยู่ในจอและไม่ถูก bottom nav บัง */
async function assertInViewport(page: Page, locator: ReturnType<Page["locator"]>, what: string) {
  const box = await locator.boundingBox();
  assert.ok(box, `${what}: no box`);
  const vh = page.viewportSize()!.height;
  const nav = await page.locator("[data-nav-mobile]").boundingBox();
  const limit = nav ? nav.y : vh;
  assert.ok(box.y >= 0 && box.y + Math.min(box.height, 40) <= limit, `${what}: y=${Math.round(box.y)} h=${Math.round(box.height)} limit=${Math.round(limit)}`);
}

async function activeIds(page: Page, scope: string) {
  return page.locator(`${scope} [aria-current="page"][data-nav-id]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-nav-id")));
}

async function sidebarModel(page: Page) {
  return page.locator("[data-nav-sidebar] [data-nav-group]").evaluateAll((groups) =>
    groups.map((g) => ({
      group: g.getAttribute("data-nav-group"),
      items: Array.from(g.querySelectorAll("a[data-nav-id]")).map((a) => ({
        id: a.getAttribute("data-nav-id"),
        label: (a.textContent || "").replace(/ตรวจสอบ|🔒|ล็อก/g, "").trim(),
        href: a.getAttribute("href"),
      })),
    }))
  );
}

const teacherSections = getSidebarSections(TEACHER_VISIBILITY);
const expectedSidebar = teacherSections.map((s) => ({
  group: s.group.id,
  items: s.items.map((i) => ({ id: i.id, label: i.label, href: i.href })),
}));

try {
  await startNext();
  const browser = await chromium.launch();

  // ─────────── Desktop ───────────
  await step("desktop: sidebar = registry (กลุ่ม ลำดับ ชื่อ ปลายทาง) ไม่มีผู้ดูแลสำหรับครู; active วันนี้ตัวเดียว", async () => {
    const { context, page } = await newPage(browser, TEACHER);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await assertDestination(page, "/dashboard", "shell");
    await page.locator("[data-nav-sidebar]").waitFor({ state: "visible" });
    assert.deepEqual(await sidebarModel(page), expectedSidebar);
    assert.equal(await page.locator('[data-nav-group="admin"]').count(), 0);
    assert.deepEqual(await activeIds(page, "[data-nav-sidebar]"), ["today"]);
    assert.equal(await page.locator("[data-nav-mobile]").isVisible(), false, "bottom nav hidden on desktop");
    const groupOrder = expectedSidebar.map((s) => s.group);
    assert.deepEqual(groupOrder, NAV_GROUPS.map((g) => g.id).filter((g) => groupOrder.includes(g)));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "desktop-dashboard.png") });
    await context.close();
  });

  await step("desktop: คลิกทุกเมนู sidebar → ปลายทางจริง + active ตรงรายการเดียว", async () => {
    const { context, page } = await newPage(browser, TEACHER);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-nav-sidebar]").waitFor({ state: "visible" });
    const items = teacherSections.flatMap((s) => s.items).concat(getMobileItems().filter((i) => i.id === "catalog-all"));
    for (const item of items) {
      // หน้าเต็มจอไม่มี sidebar → กลับหน้าแรกก่อนคลิกรายการถัดไป
      if ((await page.locator("[data-nav-sidebar]").count()) === 0) {
        await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      }
      // รอสถานะสมาชิก (VIP สังเคราะห์) โหลดเสร็จก่อน ไม่งั้นโมดอลล็อกเดิมจะดักคลิก (ตรรกะล็อกไม่ได้แก้ในงานนี้)
      await page.waitForFunction(() => !(document.querySelector("[data-nav-sidebar]")?.textContent || "").includes("ล็อก"));
      await page.locator(`[data-nav-sidebar] a[data-nav-id="${item.id}"]`).first().click();
      const chrome = item.chrome ?? "shell";
      await assertDestination(page, item.href, chrome);
      if (chrome === "shell" || chrome === "tool-shell") {
        assert.deepEqual(await activeIds(page, "[data-nav-sidebar]"), [item.id], `${item.href} active`);
      } else {
        assert.equal(await page.locator("[data-nav-sidebar]").count(), 0, `${item.href} must stay full screen`);
      }
    }
    await context.close();
  });

  await step("desktop: หน้าเอกสาร (page-number, edurtap, student-letter) มี sidebar และกลับวันนี้ได้", async () => {
    const { context, page } = await newPage(browser, TEACHER);
    for (const [href, id] of [
      ["/dashboard/tools/page-number", "page-number"],
      ["/dashboard/tools/research-analysis", "edurtap"],
      ["/dashboard/tools/student-letter", "student-letter"],
      ["/dashboard/tools/ioc-calculator", null],
    ] as const) {
      await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      await assertDestination(page, href, "tool-shell");
      await page.locator("[data-nav-sidebar]").waitFor({ state: "visible" });
      assert.deepEqual(await activeIds(page, "[data-nav-sidebar]"), id ? [id] : []);
      if (!id) assert.equal(await page.locator('[data-nav-group="documents"] p[data-group-active]').count(), 1, "group heading marks location");
    }
    await page.screenshot({ path: path.join(OUTPUT_DIR, "desktop-ioc-with-sidebar.png") });
    await page.locator('[data-nav-sidebar] a[data-nav-id="today"]').click();
    await assertDestination(page, "/dashboard", "shell");
    await context.close();
  });

  await step("desktop: เกม/จอฉาย/ห้องเรียนเต็มจอ (ไม่มี sidebar, main กว้างเต็ม); live-quiz ไม่มีเมนูเลย", async () => {
    const { context, page } = await newPage(browser, TEACHER);
    for (const [href, chrome] of [
      ["/dashboard/tools/racing", "focus"],
      ["/dashboard/tools/tug-of-war", "focus"],
      ["/dashboard/classroom", "focus"],
      ["/dashboard/tools/noise-meter", "focus"],
      ["/dashboard/live-quiz", "immersive"],
    ] as const) {
      await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      await assertDestination(page, href, chrome);
      assert.equal(await page.locator("[data-nav-sidebar]").count(), 0, `${href} sidebar`);
      const mainWidth = await page.locator("main").first().evaluate((el) => el.getBoundingClientRect().width);
      assert.ok(mainWidth >= DESKTOP.width - 20, `${href} main width ${mainWidth}`);
      if (chrome === "immersive") assert.equal(await page.locator("[data-nav-mobile]").count(), 0);
    }
    await page.screenshot({ path: path.join(OUTPUT_DIR, "desktop-live-quiz-immersive.png") });
    await context.close();
  });

  await step("URL เดิมของ suite + query ยังเปิดโหมดเดิม และ active ที่รายการ suite", async () => {
    const { context, page } = await newPage(browser, TEACHER, true);
    // PHASE-G2: แท็บเครื่องมือสุ่มบอกสถานะด้วย aria-pressed (สล็อตสุ่ม = คำ/หัวข้อ + ตัวอักษร)
    const modeActive = (label: string) =>
      page.locator("button[aria-pressed]", { hasText: label }).first().evaluate((el) => el.getAttribute("aria-pressed") === "true");
    const cases: Array<[string, string, () => Promise<void>]> = [
      ["/dashboard/tools/color-cards", "randomizer-suite", async () => assert.ok(await modeActive("การ์ดสี"))],
      ["/dashboard/tools/letter-randomizer", "randomizer-suite", async () => { assert.ok(await modeActive("สล็อตสุ่ม")); assert.ok(await modeActive("ตัวอักษร ก-ฮ")); }],
      ["/dashboard/tools/wheel?mode=keyword", "randomizer-suite", async () => { assert.ok(await modeActive("สล็อตสุ่ม")); assert.ok(await modeActive("คำ / หัวข้อ")); }],
      ["/dashboard/tools/time-bomb", "timer-suite", async () => { await page.locator("[data-timer-suite]").getByRole("button", { name: "ระเบิดเวลา", pressed: true }).waitFor(); }],
      ["/dashboard/tools/timer?mode=bomb", "timer-suite", async () => { await page.locator("[data-timer-suite]").getByRole("button", { name: "ระเบิดเวลา", pressed: true }).waitFor(); }],
      ["/dashboard/tools/ranking", "scoreboard-suite", async () => { await page.locator("[data-scoreboard-suite] [data-team-card]").first().waitFor(); assert.equal(await page.getByText("เวทีเกียรติยศโพเดียมคนเก่ง").count(), 0, "podium hidden while stars are off"); }],
      ["/dashboard/tools/scoreboard?tab=podium", "scoreboard-suite", async () => { await page.locator("[data-scoreboard-suite] [data-team-card]").first().waitFor(); assert.equal(await page.getByText("เวทีเกียรติยศโพเดียมคนเก่ง").count(), 0, "podium hidden while stars are off"); }],
    ];
    for (const [href, , check] of cases) {
      await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      await assertDestination(page, href, "focus");
      await check();
      const q = href.split("?")[1];
      if (q) assert.ok(page.url().includes(q), `${href} lost its query`);
      // focus: bottom nav ยังอยู่บนมือถือ ไม่มีปุ่มใด active (suite ไม่อยู่บน bottom nav) และไม่ติด active ผิดที่
      await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
      assert.deepEqual(await activeIds(page, "[data-nav-mobile]"), []);
    }
    // redirect เดิมยังทำงาน
    await page.goto(`${BASE}/dashboard/tools/live-quiz`, { waitUntil: "domcontentloaded" });
    await assertDestination(page, "/dashboard/live-quiz", "immersive");
    await page.goto(`${BASE}/dashboard/rewards`, { waitUntil: "domcontentloaded" });
    await assertDestination(page, "/dashboard/classroom", "focus");
    await context.close();
  });

  await step("แคตตาล็อกกลาง: 3 URL เดิม = component เดียว, จำนวนจาก registry, query เดิม/กลุ่ม/ค้นหา ทำงาน", async () => {
    const { context, page } = await newPage(browser, TEACHER);
    for (const v of CATALOG_VIEWS) {
      await page.goto(`${BASE}${v.href}`, { waitUntil: "domcontentloaded" });
      await assertDestination(page, v.href, "shell");
      await waitCatalog(page, v.id);
      const expected = getCatalogItems(v.groups);
      assert.equal(await page.locator("[data-catalog-count]").innerText(), String(expected.length));
      const ids = await page.locator("[data-catalog-item]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-item")));
      assert.deepEqual([...ids].sort(), expected.map((i) => i.id).sort(), `${v.id} items`);
      assert.deepEqual(await activeIds(page, "[data-nav-sidebar]"), [v.id === "all" ? "catalog-all" : `catalog-${v.id}`]);
      await page.screenshot({ path: path.join(OUTPUT_DIR, `desktop-catalog-${v.id}.png`) });
    }
    // query เดิมของ /dashboard/tools
    await page.goto(`${BASE}/dashboard/tools?cat=games`, { waitUntil: "domcontentloaded" });
    await waitCatalog(page, "games");
    await page.goto(`${BASE}/dashboard/tools?tab=forms`, { waitUntil: "domcontentloaded" });
    await waitCatalog(page, "documents");
    // กลุ่มจาก URL และจากปุ่ม
    await page.goto(`${BASE}/dashboard/documents?group=grading`, { waitUntil: "domcontentloaded" });
    await waitCatalog(page, "documents");
    assert.deepEqual(await page.locator("[data-catalog-group]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-group"))), ["grading"]);
    await page.locator('[data-catalog-group-chip="plan"]').click();
    assert.deepEqual(await page.locator("[data-catalog-group]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-group"))), ["plan"]);
    assert.ok(page.url().includes("group=plan"));
    // ค้นหา + คลิกการ์ดไปปลายทาง
    await page.goto(`${BASE}/dashboard/tools`, { waitUntil: "domcontentloaded" });
    await waitCatalog(page, "all");
    await page.getByLabel("ค้นหาเมนู").fill("ระเบิดเวลา");
    assert.deepEqual(await page.locator("[data-catalog-item]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-item"))), ["timer-suite"]);
    await page.waitForFunction(() => !(document.querySelector("[data-nav-catalog]")?.textContent || "").includes("สิทธิ์ VIP"));
    await page.locator('[data-catalog-item="timer-suite"]').click();
    await assertDestination(page, "/dashboard/tools/timer", "focus");
    await context.close();
  });

  await step("ผู้ดูแล: เมนูแสดงเฉพาะบัญชีที่ server ยืนยัน; ครูทั่วไปเปิด URL ตรงยังถูก middleware เด้งเหมือนเดิม", async () => {
    const admin = await newPage(browser, ADMIN);
    await admin.page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await admin.page.locator('[data-nav-group="admin"]').waitFor();
    const adminItems = await admin.page.locator('[data-nav-group="admin"] a[data-nav-id]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    assert.deepEqual(adminItems, ["/dashboard/admin/payments", "/dashboard/admin/codes", "/dashboard/admin/research"]);
    await admin.page.locator('a[data-nav-id="admin-codes"]').click();
    await admin.page.waitForURL((u) => u.pathname === "/dashboard/admin/codes");
    await admin.context.close();

    const teacher = await newPage(browser, TEACHER);
    await teacher.page.goto(`${BASE}/dashboard/admin/payments`, { waitUntil: "domcontentloaded" });
    await teacher.page.waitForURL((u) => u.pathname === "/dashboard" && u.searchParams.get("error") === "unauthorized_admin");
    assert.equal(await teacher.page.locator('[data-nav-group="admin"]').count(), 0);
    await teacher.context.close();
  });

  await step("print: sidebar / แถบมือถือ / bottom nav ไม่ติดเอกสาร (emulate print + PDF)", async () => {
    for (const mobile of [false, true]) {
      const { context, page } = await newPage(browser, TEACHER, mobile);
      for (const href of ["/dashboard/tools/student-letter", "/dashboard/tools/page-number", "/dashboard/reports", "/dashboard/ai-lesson-plan"]) {
        await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
        await assertDestination(page, href);
        await page.emulateMedia({ media: "screen" });
        const screenVisible = mobile ? "[data-nav-mobile]" : "[data-nav-sidebar]";
        assert.ok(await page.locator(screenVisible).isVisible(), `${href} nav visible on screen`);
        await page.emulateMedia({ media: "print" });
        for (const sel of ["[data-nav-sidebar]", "[data-nav-mobile]", "[data-nav-mobile-bar]", 'button[aria-label="เปิดเมนู"]']) {
          const n = await page.locator(sel).count();
          for (let i = 0; i < n; i++) assert.equal(await page.locator(sel).nth(i).isVisible(), false, `${href} ${sel} printed`);
        }
        if (!mobile) {
          const name = href.split("/").pop();
          await page.pdf({ path: path.join(OUTPUT_DIR, `print-${name}.pdf`), format: "A4", printBackground: true });
          await page.screenshot({ path: path.join(OUTPUT_DIR, `print-${name}.png`) });
        }
        await page.emulateMedia({ media: "screen" });
      }
      await context.close();
    }
  });

  // ─────────── Mobile ───────────
  await step("mobile: bottom nav 5 ปุ่มจาก registry, คลิกแล้วถึงปลายทางและ active ถูกปุ่ม", async () => {
    const { context, page } = await newPage(browser, TEACHER, true);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
    const mobileItems = getMobileItems();
    const rendered = await page.locator("[data-nav-mobile] a[data-nav-id]").evaluateAll((els) =>
      els.map((e) => ({ id: e.getAttribute("data-nav-id"), href: e.getAttribute("href"), label: (e.textContent || "").trim() }))
    );
    assert.deepEqual(rendered, mobileItems.map((i) => ({ id: i.id, href: i.href, label: i.mobileLabel })));
    assert.deepEqual(rendered.map((r) => r.label), ["วันนี้", "ห้องเรียน", "แผน", "คะแนน", "เมนูทั้งหมด"]);
    for (const item of mobileItems) {
      await page.locator(`[data-nav-mobile] a[data-nav-id="${item.id}"]`).click();
      await assertDestination(page, item.href, item.chrome ?? "shell");
      await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
      assert.deepEqual(await activeIds(page, "[data-nav-mobile]"), [item.id], `${item.href} mobile active`);
    }
    // หน้า games/documents เป็นแคตตาล็อก → "เมนูทั้งหมด" active
    await page.goto(`${BASE}/dashboard/documents`, { waitUntil: "domcontentloaded" });
    await waitCatalog(page, "documents");
    assert.deepEqual(await activeIds(page, "[data-nav-mobile]"), ["catalog-all"]);
    // ไม่มี horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `horizontal overflow ${overflow}px`);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "mobile-bottomnav-documents.png") });
    await context.close();
  });

  await step("mobile catalogue: เนื้อหาแสดงจริง → ค้นหา/กรอง → การ์ด → ปลายทาง → กลับ (tools/games/documents)", async () => {
    const { context, page } = await newPage(browser, TEACHER, true);
    const diag: Record<string, unknown>[] = [];
    const flows: Record<string, { act: () => Promise<void>; card: string; href: string; dest: () => Promise<void>; afterBack: () => Promise<void> }> = {
      all: {
        act: async () => {
          await page.getByLabel("ค้นหาเมนู").fill("หนังสือลา");
          assert.deepEqual(await visibleCardIds(), ["student-letter"]);
          // ปุ่มล้างมีตัวเดียว: input ไม่ใช่ type=search (ไม่มีปุ่ม × ของเบราว์เซอร์) + ปุ่มล้างของเรา 1 ปุ่ม
          const search = page.locator("[data-nav-catalog]:visible").getByLabel("ค้นหาเมนู");
          assert.equal(await search.getAttribute("type"), "text");
          assert.equal(await search.getAttribute("enterkeyhint"), "search");
          assert.equal(await page.locator("[data-nav-catalog]:visible").getByRole("button", { name: "ล้างการค้นหา" }).count(), 1);
        },
        card: "student-letter",
        href: "/dashboard/tools/student-letter",
        dest: async () => { await page.getByRole("heading", { level: 1, name: "หนังสือลาและขออนุญาต" }).waitFor({ state: "visible" }); },
        afterBack: async () => {},
      },
      games: {
        act: async () => {
          await page.getByLabel("ค้นหาเมนู").fill("จับเวลา");
          assert.deepEqual(await visibleCardIds(), ["timer-suite"]);
        },
        card: "timer-suite",
        href: "/dashboard/tools/timer",
        dest: async () => { await page.locator("[data-timer-suite]").getByRole("button", { name: "นาฬิกา", exact: true, pressed: true }).waitFor({ state: "visible" }); },
        afterBack: async () => {},
      },
      documents: {
        act: async () => {
          await page.locator('[data-nav-catalog]:visible [data-catalog-group-chip="grading"]').click();
          assert.deepEqual(await visibleGroups(), ["grading"]);
          assert.ok(page.url().includes("group=grading"));
          // ปุ่มกรองที่เลือกต้องแสดงสถานะตรงกับรายการ (aria + สีจริงหลัง transition)
          const chip = page.locator('[data-nav-catalog]:visible [data-catalog-group-chip="grading"]');
          const allChip = page.locator('[data-nav-catalog]:visible [role="group"] button').first();
          assert.equal(await chip.getAttribute("aria-pressed"), "true");
          assert.equal(await allChip.getAttribute("aria-pressed"), "false");
          await page.waitForTimeout(400);
          const bg = (l: typeof chip) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
          assert.notEqual(await bg(chip), await bg(allChip), "selected chip must look different from ทุกกลุ่ม");
          assert.notEqual(await bg(chip), "rgb(255, 255, 255)", "selected chip still white");
        },
        card: "item-analysis",
        href: "/dashboard/tools/item-analysis",
        dest: async () => { await page.getByRole("heading", { level: 1, name: /โปรแกรมวิเคราะห์ข้อสอบ/ }).waitFor({ state: "visible" }); },
        // กลับมาแล้วตัวกรองกลุ่มจาก URL ยังอยู่
        afterBack: async () => {
          assert.ok(page.url().includes("group=grading"));
          assert.deepEqual(await visibleGroups(), ["grading"]);
        },
      },
    };
    const visibleCardIds = () =>
      page.locator("[data-nav-catalog]:visible [data-catalog-item]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-item")));
    const visibleGroups = () =>
      page.locator("[data-nav-catalog]:visible [data-catalog-group]").evaluateAll((els) => els.map((e) => e.getAttribute("data-catalog-group")));

    for (const v of CATALOG_VIEWS) {
      // หลักฐานสาเหตุภาพว่าง: HTML จาก server มีเนื้อหาแต่อยู่ใน <div hidden id="S:n"> จน React สลับ
      const html = await (await context.request.get(`${BASE}${v.href}`)).text();
      const t0 = Date.now();
      await page.goto(`${BASE}${v.href}`, { waitUntil: "domcontentloaded" });
      const visibleAtDcl = await page.getByRole("heading", { level: 1, name: v.title }).isVisible().catch(() => false);
      await waitCatalog(page, v.id);
      diag.push({
        view: v.id,
        ssrHasHeading: html.includes(`>${v.title}</h1>`),
        ssrStreamedHidden: /<div hidden id="S:\d+">/.test(html),
        visibleAtDomContentLoaded: visibleAtDcl,
        msUntilVisible: Date.now() - t0,
      });
      await page.waitForFunction(() => !(document.querySelector("[data-nav-catalog]")?.textContent || "").includes("สิทธิ์ VIP"));

      // heading, ช่องค้นหา, การ์ดแรก อยู่ใน viewport และไม่ถูก bottom nav บัง
      const root = page.locator(`[data-nav-catalog="${v.id}"]:visible`);
      await assertInViewport(page, root.locator("h1"), `${v.id} heading`);
      await assertInViewport(page, root.getByLabel("ค้นหาเมนู"), `${v.id} search`);
      await assertInViewport(page, root.locator("[data-catalog-item]").first(), `${v.id} first card`);
      assert.equal(await root.locator("[data-catalog-item]").count(), getCatalogItems(v.groups).length);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `${v.id} horizontal overflow ${overflow}px`);
      await page.screenshot({ path: path.join(OUTPUT_DIR, `mobile-catalog-${v.id}.png`) });

      // การ์ดสุดท้ายเลื่อนพ้น bottom nav ได้ (padding ล่างพอ)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      const lastBox = await root.locator("[data-catalog-item]").last().boundingBox();
      const navBox = await page.locator("[data-nav-mobile]").boundingBox();
      assert.ok(lastBox && navBox && lastBox.y + lastBox.height <= navBox.y + 1, `${v.id} last card hidden under bottom nav`);
      await page.screenshot({ path: path.join(OUTPUT_DIR, `mobile-catalog-${v.id}-bottom.png`) });
      await page.evaluate(() => window.scrollTo(0, 0));

      // ค้นหา/กรอง → คลิกการ์ด → ปลายทาง → กลับ
      const flow = flows[v.id];
      await flow.act();
      await page.screenshot({ path: path.join(OUTPUT_DIR, `mobile-catalog-${v.id}-filtered.png`) });
      await root.locator(`[data-catalog-item="${flow.card}"]`).click();
      await assertDestination(page, flow.href);
      await flow.dest();
      await page.screenshot({ path: path.join(OUTPUT_DIR, `mobile-catalog-${v.id}-destination.png`) });
      await page.goBack({ waitUntil: "domcontentloaded" });
      await page.waitForURL((u) => u.pathname === v.href);
      await waitCatalog(page, v.id);
      // เบราว์เซอร์อาจคืนตำแหน่งเลื่อนเดิมเมื่อกด Back (ปกติ) · คำค้นเป็น state ของหน้า ไม่อยู่ใน URL จึงไม่คงอยู่ (เหมือน hub เดิม)
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await assertInViewport(page, page.locator(`[data-nav-catalog="${v.id}"]:visible h1`), `${v.id} heading after back`);
      await flow.afterBack();
      assert.deepEqual(await activeIds(page, "[data-nav-mobile]"), ["catalog-all"]);
    }
    fs.writeFileSync(path.join(OUTPUT_DIR, "diag-mobile-catalog.json"), JSON.stringify(diag, null, 2));
    console.log(`   diag ${JSON.stringify(diag)}`);
    await context.close();
  });

  await step("mobile: drawer = รายการเดียวกับ desktop; หน้าเอกสารใช้แถบบนไม่ลอยทับ header และนำทางกลับได้", async () => {
    const { context, page } = await newPage(browser, TEACHER, true);
    await page.goto(`${BASE}/dashboard/tools/page-number`, { waitUntil: "domcontentloaded" });
    await assertDestination(page, "/dashboard/tools/page-number", "tool-shell");
    const bar = page.locator("[data-nav-mobile-bar]");
    await bar.waitFor({ state: "visible" });
    const barBox = await bar.boundingBox();
    assert.ok(barBox && barBox.y < 5, "bar at top");
    // แถบบนอยู่ใน flow (ไม่ fixed) → ไม่ทับ header ของเครื่องมือ
    assert.equal(await bar.evaluate((el) => getComputedStyle(el).position), "static");
    const header = page.locator("main header").first();
    if (await header.count()) {
      const hb = await header.boundingBox();
      assert.ok(hb && barBox && hb.y >= barBox.y + barBox.height - 1, "tool header below the bar");
    }
    await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
    await bar.getByRole("button", { name: "เปิดเมนู" }).click();
    await page.locator("[data-nav-sidebar]").waitFor({ state: "visible" });
    await page.waitForTimeout(400); // transition
    assert.deepEqual(await sidebarModel(page), expectedSidebar, "drawer = desktop sidebar");
    assert.deepEqual(await activeIds(page, "[data-nav-sidebar]"), ["page-number"]);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "mobile-drawer-page-number.png") });
    await page.locator('[data-nav-sidebar] a[data-nav-id="reports"]').click();
    await assertDestination(page, "/dashboard/reports", "shell");
    // เกมบนมือถือ: ไม่มี sidebar/แถบบน แต่มี bottom nav ให้ออกได้ (พฤติกรรมเดิม)
    await page.goto(`${BASE}/dashboard/tools/racing`, { waitUntil: "domcontentloaded" });
    await assertDestination(page, "/dashboard/tools/racing", "focus");
    assert.equal(await page.locator("[data-nav-mobile-bar]").count(), 0);
    assert.equal(await page.locator('button[aria-label="เปิดเมนู"]').count(), 0);
    await page.locator("[data-nav-mobile]").waitFor({ state: "visible" });
    await context.close();
  });

  await step("ไม่มี runtime/hydration error บนหน้าแคตตาล็อกและเมนู", async () => {
    const catalogPaths = new Set(CATALOG_VIEWS.map((v) => v.href));
    const mine = consoleErrors.filter((e) => catalogPaths.has(new URL(e.split(" :: ")[0]).pathname));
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

fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ results, blockedHosts: [...blocked] }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes, incl. pre-existing): ${consoleErrors.length}`);
for (const e of [...new Set(consoleErrors)]) console.log(`  - ${e}`);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"}`);
console.log(`SYSTEM-3 nav E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
