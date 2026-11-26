// SYSTEM-7 / B5B Browser E2E: แผนการสอน + ข้อสอบ + ใบงาน แยกบัญชี (ข้อมูลสังเคราะห์)
// SYSTEM-7A: ระบบแสตมป์ถูกถอด — ตรวจว่าไม่มีป้าย/ปุ่ม/การบล็อก และคีย์แสตมป์เดิมไม่ถูกอ่าน/เขียน/ลบ
//   + บันทึกข้อสอบ/ใบงานล้ม → ไม่แจ้งสำเร็จ ร่าง/ผลไม่หาย ลองบันทึกซ้ำได้โดยไม่เรียก AI ใหม่
// - next dev แยก (port 3106, distDir .next-e2e/system7) + Supabase stub ในเครื่อง (port 54393; ไม่มี session → ใช้ dev_session/dev_user_id)
// - browser บล็อกทุก request นอก localhost:3106 / stub; /api/ai-lesson-plan ถูกตอบในเบราว์เซอร์ (ไม่มี Live AI) และหน่วงได้ตามสั่ง
// - ไม่ใช่การยืนยัน Live AI / Live Supabase
// Usage: npx tsx scripts/verify_system7_lesson_plans.mts   (SYSTEM7_ONLY=<ข้อความในชื่อขั้น> เพื่อรันบางขั้น; ผลแยกไฟล์ results-full/filtered)
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, STUB_ANON_KEY } from "./fixtures/supabase-roster-stub";

const PORT = 3106;
const STUB_PORT = 54393;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system7-lesson-plans");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM7_ONLY || "";

const A = "sys7-teacher-a";
const B = "sys7-teacher-b";
const C = "sys7-teacher-c"; // ใช้เฉพาะขั้นบันทึกล้ม (SYSTEM-7A) ไม่ปนข้อมูล A/B
const plansKey = (u: string) => `classplus:acct:${u}:lessonPlans.v1`;
const stampsKey = (u: string) => `classplus:acct:${u}:lessonStamps.v1`;
const LEGACY_KEY = "ai_lesson_plans_v1";
const LEGACY_STAMPS_KEY = "ai_lesson_stamps_v1";
/** ค่าแสตมป์เดิมที่ seed ไว้ (count 0 = เคยบล็อกการสร้าง) — ต้องคงเดิมตลอดชุด */
const STAMP_SEED: Record<string, string> = {
  [stampsKey(A)]: JSON.stringify({ count: 0, lastRefill: "2026-11-01" }),
  [stampsKey(B)]: JSON.stringify({ count: 0, lastRefill: "" }),
  [LEGACY_STAMPS_KEY]: JSON.stringify({ count: 0, lastRefill: "" }),
};

const baseInput = (topic: string) => ({
  title: topic, topic, subject: "วิทยาศาสตร์", gradeLevel: "ป.5", unit: "หน่วย 1", hours: 1,
  objectiveK: "K", objectiveP: "P", objectiveA: "A",
  standards: ["ว 1.1"], indicators: [], competencies: [], characteristics: [], skills21: [], directionTags: [], pedagogies: [],
});
const LEGACY_PLAN = {
  id: "plan-legacy-old",
  status: "done",
  input: baseInput("SYN_LEGACY_TOPIC"),
  plan: { planNumber: 1, keyConcept: "SYN_LEGACY_CONCEPT", objectives: { k: "K", p: "P", a: "A" } },
  exam: { origin: "teacher", title: "SYN_LEGACY_EXAM", questions: [1, 2, 3].map((n) => ({ questionNumber: n, questionText: `SYN_LQ${n}`, choices: ["ก. a", "ข. b"], correctAnswer: "ก" })) },
  activityWorksheet: { title: "SYN_LEGACY_WS", instructions: "ทำ", conceptCheck: { question: "SYN_LEGACY_WS_Q", answerPlaceholder: "" } },
  source: "gemini",
  generatedBy: { provider: "gemini", model: "SYN-old-model", generatedAt: "2025-01-01T00:00:00.000Z" },
  updatedAt: "2025-01-02T00:00:00.000Z",
};
const aiPlan = (concept: string) => ({
  standards: "มาตรฐาน ว 1.2",
  keyConcept: concept,
  learningContent: "เนื้อหา",
  objectives: { k: "k", p: "p", a: "a" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำ", subBullets: ["a", "b"] }],
});
const AI_EXAM = (tag: string) => ({
  title: `SYN_EXAM_${tag}`,
  questions: [1, 2, 3].map((n) => ({ questionNumber: n, questionText: `SYN_${tag}_Q${n}`, choices: ["ก. a", "ข. b", "ค. c", "ง. d"], correctAnswer: "ก" })),
});
const AI_WS = (tag: string) => ({
  title: `SYN_WS_${tag}`,
  instructions: "อ่านและตอบ",
  conceptCheck: { question: `SYN_WS_${tag}_Q`, answerPlaceholder: "" },
  creativeTask: { title: "ตอนที่ 2", scenario: "SYN", drawingBoxPrompt: "วาด" },
  reflectionQuestions: ["SYN?"],
});

const stub = createSupabaseRosterStub([], { classrooms: [], students: [], attendance: [] });
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blocked = new Set<string>();
const pageErrors: string[] = [];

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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system7",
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

/** AI จำลองในเบราว์เซอร์: mode + การหน่วง (hold) ที่ปล่อยได้จาก test */
interface AiControl {
  mode: "ok" | "fail";
  calls: Array<{ action: string; topic?: string }>;
  hold: boolean;
  release: () => void;
  waiting: number;
  tag: string;
}
function newAi(): AiControl {
  const ai: AiControl = { mode: "ok", calls: [], hold: false, waiting: 0, tag: "1", release: () => {} };
  return ai;
}

let shared: { context: BrowserContext; ai: AiControl } | null = null;

/** context เดียวตลอดชุด (localStorage ของเครื่องเดียวกันคงอยู่ข้ามขั้น) + หน้าใหม่ต่อขั้น; seed เขียนตรงก่อนเปิดหน้า */
async function newPage(browser: Browser, user: string, seed: Record<string, string> = {}) {
  if (!shared) shared = await createContext(browser);
  const { context, ai } = shared;
  Object.assign(ai, { mode: "ok", hold: false, waiting: 0, tag: "1" });
  ai.calls.length = 0;
  await context.addCookies([{ name: "dev_user_id", value: user, domain: "localhost", path: "/" }]);
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 140)}`));
  page.on("dialog", (d) => void d.accept());
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  if (Object.keys(seed).length) {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate((data) => {
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    }, seed);
  }
  return { context, page, ai };
}

async function createContext(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    acceptDownloads: true,
  });
  contexts.push(context);
  const ai = newAi();
  let gate: Promise<void> = Promise.resolve();
  const arm = () => {
    gate = new Promise<void>((r) => (ai.release = r));
  };
  await context.route("**/*", async (route: Route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(`${BASE}/api/ai-lesson-plan`)) {
      const body = JSON.parse(req.postData() || "{}");
      ai.calls.push({ action: body.action, topic: body.input?.topic });
      if (ai.hold) {
        arm();
        ai.waiting++;
        await gate;
        ai.waiting--;
      }
      const json = (status: number, obj: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(obj) }).catch(() => {});
      if (ai.mode === "fail") return json(502, { success: false, error: "AI_GENERATION_FAILED", message: "SYN_AI_FAIL" });
      if (body.action === "generate-exam") return json(200, { success: true, exam: AI_EXAM(ai.tag), provider: "pollinations", model: "openai" });
      if (body.action === "generate-worksheet") return json(200, { success: true, activityWorksheet: AI_WS(ai.tag), worksheet: AI_WS(ai.tag), provider: "pollinations", model: "openai" });
      if (body.action === "refine") return json(200, { success: true, plan: { keyConcept: `SYN_REFINED_${ai.tag}` } });
      return json(200, {
        success: true,
        isFallback: false,
        plan: aiPlan(`SYN_CONCEPT_${body.input?.topic}`),
        exam: null,
        activityWorksheet: null,
        provider: "pollinations",
        model: "openai",
        requestedProvider: "pollinations",
        providerFallback: false,
        engineLabel: "Pollinations (openai)",
      });
    }
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  await context.addCookies([
    { name: "dev_session", value: "true", domain: "localhost", path: "/" },
    { name: "vip_active", value: "true", domain: "localhost", path: "/" },
  ]);
  await context.addInitScript(() => {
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
    localStorage.setItem("teacher_hub_installed_features_v1", JSON.stringify(["ai-lesson-plan-10p"]));
  });
  // SYSTEM-7A: บันทึกทุกการอ่าน/เขียน/ลบคีย์แสตมป์ของแอป (เทสต์อ่านผ่าน __rawGet ซึ่งไม่ถูกนับ)
  // ส่งเป็นสตริง: ฟังก์ชันที่ tsx แปลงจะมี helper __name ซึ่งไม่มีในเบราว์เซอร์
  await context.addInitScript({
    content: `(() => {
      window.__stampTouches = [];
      const isStampKey = (k) => /lessonStamps\.v1$/.test(k) || k === "ai_lesson_stamps_v1";
      const proto = Storage.prototype;
      proto.__rawGet = proto.getItem;
      for (const m of ["getItem", "setItem", "removeItem"]) {
        const orig = proto[m];
        proto[m] = function (...a) {
          if (isStampKey(String(a[0]))) window.__stampTouches.push(m + ":" + a[0]);
          return orig.apply(this, a);
        };
      }
    })();`,
  });
  return { context, ai };
}

async function step(name: string, fn: () => Promise<void>) {
  if (ONLY && !ONLY.split("|").some((part) => name.includes(part))) return;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: String((err as Error)?.message || err) });
    const pg = contexts.at(-1)?.pages().at(-1);
    if (pg) await pg.screenshot({ path: path.join(OUTPUT_DIR, `fail-${results.length}.png`) }).catch(() => {});
    console.log(`✗ ${name}\n   ${String((err as Error)?.message || err).slice(0, 900)}`);
  } finally {
    if (shared) for (const pg of shared.context.pages()) await pg.close().catch(() => {});
  }
}

const readPlans = (page: Page, u: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), plansKey(u)) as Promise<Array<Record<string, any>>>;
/** SYSTEM-7A: ไม่มีข้อความแสตมป์/ปุ่มเติมบนหน้า · คีย์แสตมป์เดิมคงค่าเดิม · แอปไม่แตะคีย์แสตมป์ในเอกสารนี้ */
async function assertNoStamps(page: Page) {
  // ขอบเขต: หน้าแผนการสอนเท่านั้น (บัตรสะสมแสตมป์รางวัลนักเรียนในห้องเรียนเป็นคนละระบบ ไม่ถูกถอด)
  const text = await page.locator(".ai-lesson-plan-page").first().innerText();
  assert.ok(!/แสตมป์|สแตมป์|🎟️|ทดลองฟรี/.test(text), "stamp/quota text or refill button still on lesson-plan page");
  const state = await page.evaluate((keys) => {
    const raw = (Storage.prototype as unknown as { __rawGet: (this: Storage, k: string) => string | null }).__rawGet;
    return {
      values: Object.fromEntries(keys.map((k) => [k, raw.call(localStorage, k)])),
      touches: (window as unknown as { __stampTouches: string[] }).__stampTouches,
    };
  }, Object.keys(STAMP_SEED));
  assert.deepEqual(state.values, STAMP_SEED, "old stamp data changed or deleted");
  assert.deepEqual(state.touches, [], "app read/wrote stamp keys");
}
const aiCalls = (ai: AiControl, action: string) => ai.calls.filter((c) => c.action === action).length;

async function openStudio(page: Page) {
  await page.goto(`${BASE}/dashboard/ai-lesson-plan`, { waitUntil: "domcontentloaded" });
  const btn = page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first();
  await btn.waitFor({ state: "visible", timeout: 240_000 });
  await page.waitForTimeout(800);
  await btn.click();
  await page.locator("aside").first().waitFor({ state: "visible" });
}

async function generatePlan(page: Page, topic: string) {
  await page.locator("button:has-text('สร้างแผนใหม่')").first().click();
  await page.locator("button:has-text('กรอกข้อมูลทั้งหมด')").first().click();
  await page.locator("input[placeholder*='มาตราตัวสะกดแม่กบ']").first().fill(topic);
  await page.locator("button:has-text('สร้างทันทีด้วย AI ในระบบ')").first().click();
}

async function switchAccount(page: Page, user: string) {
  await page.context().addCookies([{ name: "dev_user_id", value: user, domain: "localhost", path: "/" }]);
  await page.evaluate(() => (window as unknown as { nd: { router: { refresh(): void } } }).nd.router.refresh());
}

const sidebarTitles = (page: Page) => page.locator("aside").first().innerText();

/**
 * รอให้บัญชีใหม่โหลดเสร็จ (แทนการรอป้ายแสตมป์เดิม): แผนบัญชีเก่าหายจาก sidebar และไม่มีแถบ "ยังยืนยันบัญชีไม่ได้"
 * ต้องคงสภาพนี้ต่อเนื่อง 600ms — ตัวตนอาจผ่านช่วง null ก่อนเป็นบัญชีใหม่ (effect รีเซ็ตฟอร์มอีกรอบ)
 */
async function waitAccountSettled(page: Page, goneTopic: string) {
  const ready = () =>
    page.evaluate((t) => {
      const side = document.querySelector("aside")?.textContent ?? "";
      const err = document.querySelector("[data-plan-storage-error]")?.textContent ?? "";
      return !!document.querySelector("aside") && !side.includes(t) && !err.includes("ยังยืนยันบัญชีไม่ได้");
    }, goneTopic);
  const deadline = Date.now() + 120_000;
  let stableSince = 0;
  while (Date.now() < deadline) {
    if (await ready()) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince >= 600) return;
    } else stableSince = 0;
    await page.waitForTimeout(100);
  }
  throw new Error(`account did not settle (still showing ${goneTopic})`);
}

try {
  await startNext();
  const browser = await chromium.launch();

  await step("บัญชีใหม่เริ่มว่าง (ไม่ seed ตัวอย่าง); แผนเก่าในเครื่องไม่แสดงเป็นของบัญชี; ตัวอย่างเปิดได้แต่ไม่บันทึก", async () => {
    const { page } = await newPage(browser, A, { [LEGACY_KEY]: JSON.stringify([LEGACY_PLAN]) });
    await openStudio(page);
    const side = await sidebarTitles(page);
    assert.ok(!side.includes("SYN_LEGACY_TOPIC"), "legacy plan shown as account data");
    assert.ok(!side.includes("สัตว์โลก") && !side.includes("สัตว์"), "sample seeded into account list");
    await page.locator("[data-legacy-plans]").waitFor({ state: "visible" });
    assert.deepEqual(await readPlans(page, A), []);
    await page.locator("[data-open-sample-plan]").click();
    await page.locator("[data-sample-plan-banner]").waitFor({ state: "visible" });
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.locator("[role='status']").filter({ hasText: "แผนตัวอย่าง" }).first().waitFor({ state: "visible" });
    assert.deepEqual(await readPlans(page, A), [], "sample not saved");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), LEGACY_KEY), JSON.stringify([LEGACY_PLAN]), "legacy untouched");
  });

  await step("A สร้างแผน (แสตมป์เดิม = 0 ไม่บล็อก ไม่ถูกแตะ) + ข้อสอบ + ใบงาน → reload แล้วครบ; Word (.doc) มีเนื้อหาแผน; พิมพ์ A4 ไม่มีเมนู", async () => {
    const { page, ai } = await newPage(browser, A, STAMP_SEED);
    await openStudio(page);
    await assertNoStamps(page);
    await generatePlan(page, "SYN_TOPIC_A1");
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().waitFor({ state: "visible" });
    assert.equal(aiCalls(ai, "generate"), 1, "AI request sent although old stamp count is 0");
    ai.tag = "A1";
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
    await page.getByText("SYN_A1_Q1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
    await page.locator("button:has-text('เจนใบงานใหม่ด้วย AI')").first().click();
    await page.getByText("SYN_WS_A1").first().waitFor({ state: "visible" });
    let saved = await readPlans(page, A);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].exam?.title, "SYN_EXAM_A1");
    assert.equal(saved[0].activityWorksheet?.title, "SYN_WS_A1");
    await assertNoStamps(page);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first().click();
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await page.getByText("SYN_A1_Q1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
    await page.getByText("SYN_WS_A1").first().waitFor({ state: "visible" });
    saved = await readPlans(page, A);
    assert.equal(saved.length, 1);

    await page.locator("button:has-text('แผนการจัดการเรียนรู้ (10 องค์ประกอบ)')").first().click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("button:has-text('Word (.doc)')").first().click()]);
    const docPath = path.join(OUTPUT_DIR, "a1-plan.doc");
    await download.saveAs(docPath);
    const doc = fs.readFileSync(docPath, "utf8");
    assert.ok(doc.includes("SYN_CONCEPT_SYN_TOPIC_A1"), "Word file carries plan content");
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator("aside").first().isVisible(), false, "sidebar hidden in print");
    await page.pdf({ path: path.join(OUTPUT_DIR, "a1-plan.pdf"), format: "A4" });
    await page.emulateMedia({ media: "screen" });
  });

  await step("ใบงานที่ครูแก้ไขเอง → บันทึกและ reload แล้วคงเดิม (ข้อความที่ครูล้างไว้คงว่าง)", async () => {
    const { page } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
    await page.locator("button:has-text('แก้ไขใบงาน')").first().click();
    await page.locator("input[placeholder='ระบุชื่อใบงาน...']").first().fill("SYN_WS_A1_EDITED");
    await page.locator("[placeholder='พิมพ์คำถามตรวจสอบความเข้าใจ...']").first().fill(""); // ครูล้างคำถามเอง
    await page.locator("button:has-text('บันทึกใบงาน')").first().click();
    await page.getByText("SYN_WS_A1_EDITED").first().waitFor({ state: "visible" });
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("button:has-text('ส่งออก Word (.doc)')").first().click()]);
    const wsDoc = path.join(OUTPUT_DIR, "a1-worksheet.doc");
    await download.saveAs(wsDoc);
    assert.ok(fs.readFileSync(wsDoc, "utf8").includes("SYN_WS_A1_EDITED"), "worksheet Word carries teacher edit");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first().click();
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
    await page.getByText("SYN_WS_A1_EDITED").first().waitFor({ state: "visible" });
    assert.ok(!(await page.locator(".ai-lesson-plan-main").innerText()).includes("SYN_WS_A1_Q"), "cleared question refilled");
    const saved = await readPlans(page, A);
    assert.equal(saved[0].activityWorksheet?.title, "SYN_WS_A1_EDITED");
    assert.notEqual(saved[0].activityWorksheet?.conceptCheck?.question, "SYN_WS_A1_Q", "cleared text stays cleared");
  });

  await step("B บนเครื่องเดิมไม่เห็นแผน A; B สร้าง/แก้ไขแล้วกลับ A ข้อมูลทั้งสองไม่ทับกัน; ไม่มีแสตมป์ทั้งสองบัญชี", async () => {
    const { page } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const aBefore = JSON.stringify(await readPlans(page, A));
    await switchAccount(page, B);
    await waitAccountSettled(page, "SYN_TOPIC_A1");
    await assertNoStamps(page);
    await generatePlan(page, "SYN_TOPIC_B1");
    await page.getByText("SYN_TOPIC_B1").first().waitFor({ state: "visible" });
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.locator("[role='status']").filter({ hasText: "บันทึกการแก้ไขแผน" }).first().waitFor({ state: "visible" });
    assert.equal((await readPlans(page, B)).length, 1);
    assert.equal(JSON.stringify(await readPlans(page, A)), aBefore, "A untouched by B");
    await assertNoStamps(page);
    await switchAccount(page, A);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible", timeout: 120_000 });
    assert.ok(!(await sidebarTitles(page)).includes("SYN_TOPIC_B1"), "A sees B plan");
    assert.equal(JSON.stringify(await readPlans(page, A)), aBefore);
  });

  await step("สลับบัญชีระหว่างรอ AI สร้างแผน → ไม่บันทึกลงบัญชีใด", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const aPlans = JSON.stringify(await readPlans(page, A));
    const bPlans = JSON.stringify(await readPlans(page, B));
    ai.hold = true;
    await generatePlan(page, "SYN_TOPIC_RACE");
    for (let i = 0; i < 100 && ai.waiting === 0; i++) await page.waitForTimeout(100);
    assert.equal(ai.waiting, 1, "request pending");
    await switchAccount(page, B);
    await page.getByText("SYN_TOPIC_B1").first().waitFor({ state: "visible", timeout: 120_000 });
    ai.hold = false;
    ai.release();
    await page.waitForTimeout(2500);
    assert.equal(JSON.stringify(await readPlans(page, A)), aPlans, "A not written");
    assert.equal(JSON.stringify(await readPlans(page, B)), bPlans, "B not written");
    await assertNoStamps(page);
    assert.ok(!(await sidebarTitles(page)).includes("SYN_TOPIC_RACE"));
  });

  await step("สลับบัญชีระหว่างรอ AI ข้อสอบ/ใบงาน → ผลไม่ตกที่บัญชีใหม่และไม่เขียนบัญชีเดิม", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const aPlans = JSON.stringify(await readPlans(page, A));
    ai.tag = "LATE";
    ai.hold = true;
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await page.locator("button:has-text('เจนข้อสอบใหม่')").first().click();
    for (let i = 0; i < 100 && ai.waiting === 0; i++) await page.waitForTimeout(100);
    await switchAccount(page, B);
    await page.getByText("SYN_TOPIC_B1").first().waitFor({ state: "visible", timeout: 120_000 });
    ai.hold = false;
    ai.release();
    await page.waitForTimeout(2500);
    assert.equal(JSON.stringify(await readPlans(page, A)), aPlans);
    assert.ok(!JSON.stringify(await readPlans(page, B)).includes("SYN_LATE"), "late exam written to B");
    assert.ok(!(await page.locator(".ai-lesson-plan-main").innerText()).includes("SYN_LATE_Q1"), "late exam shown in B");
  });

  await step("สลับแผนระหว่างรอ AI ข้อสอบ → ไม่เขียนผลลงแผนใหม่หรือแผนเดิม", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    await generatePlan(page, "SYN_TOPIC_A2");
    await page.getByText("SYN_TOPIC_A2").first().waitFor({ state: "visible" });
    const before = JSON.stringify(await readPlans(page, A));
    ai.tag = "SWITCH";
    ai.hold = true;
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
    for (let i = 0; i < 100 && ai.waiting === 0; i++) await page.waitForTimeout(100);
    await page.locator("aside").getByText("SYN_TOPIC_A1").first().click();
    ai.hold = false;
    ai.release();
    await page.waitForTimeout(2000);
    assert.equal(JSON.stringify(await readPlans(page, A)), before, "no plan received the late exam");
    await assertNoStamps(page);
  });

  const refineBox = (page: Page) => page.locator("textarea[placeholder^='เช่น ลดเวลาเหลือ 40 นาที'], input[placeholder^='เช่น ลดเวลาเหลือ 40 นาที']").first();
  const waitPending = async (page: Page, ai: AiControl) => {
    for (let i = 0; i < 100 && ai.waiting === 0; i++) await page.waitForTimeout(100);
    assert.equal(ai.waiting, 1, "request pending");
  };

  await step("ปรับปรุงแผนด้วย AI สำเร็จ → บันทึกลงแผนเดิมของบัญชีนี้ (ไม่มีการหักแสตมป์)", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.locator("aside").getByText("SYN_TOPIC_A2").first().click();
    ai.tag = "OK";
    await refineBox(page).fill("SYN ปรับ");
    await page.locator("button:has-text('ปรับปรุงด้วย AI')").first().click();
    await page.locator("[role='status']").filter({ hasText: "ปรับปรุงแผนด้วย AI และบันทึกลงแผนนี้แล้ว" }).first().waitFor({ state: "visible" });
    const saved = await readPlans(page, A);
    assert.equal(saved.find((p) => p.input.topic === "SYN_TOPIC_A2")?.plan?.keyConcept, "SYN_REFINED_OK");
    assert.notEqual(saved.find((p) => p.input.topic === "SYN_TOPIC_A1")?.plan?.keyConcept, "SYN_REFINED_OK");
    await assertNoStamps(page);
  });

  await step("สลับแผนระหว่างรอ AI ปรับปรุงแผน → ไม่เขียนลงแผนใด", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.locator("aside").getByText("SYN_TOPIC_A2").first().click();
    const before = JSON.stringify(await readPlans(page, A));
    ai.tag = "PLANSWITCH";
    ai.hold = true;
    await refineBox(page).fill("SYN ปรับระหว่างสลับ");
    await page.locator("button:has-text('ปรับปรุงด้วย AI')").first().click();
    await waitPending(page, ai);
    await page.locator("aside").getByText("SYN_TOPIC_A1").first().click();
    ai.hold = false;
    ai.release();
    await page.waitForTimeout(2500);
    assert.equal(JSON.stringify(await readPlans(page, A)), before);
    await assertNoStamps(page);
    assert.ok(!(await page.locator(".ai-lesson-plan-main").innerText()).includes("SYN_REFINED_PLANSWITCH"));
  });

  for (const kind of ["ปรับปรุงแผน", "ใบงาน", "แผนลำดับต่อไป"] as const) {
    await step(`สลับบัญชีระหว่างรอ AI ${kind} → ไม่เขียนบัญชีเดิม/ใหม่`, async () => {
      const { page, ai } = await newPage(browser, A);
      await openStudio(page);
      await page.locator("aside").getByText("SYN_TOPIC_A2").first().click();
      const aBefore = JSON.stringify(await readPlans(page, A));
      const bBefore = JSON.stringify(await readPlans(page, B));
      ai.tag = "ACCTSWITCH";
      ai.hold = true;
      if (kind === "ปรับปรุงแผน") {
        await refineBox(page).fill("SYN ปรับระหว่างเปลี่ยนบัญชี");
        await page.locator("button:has-text('ปรับปรุงด้วย AI')").first().click();
      } else if (kind === "ใบงาน") {
        await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
        await page.locator("button:has-text('เจนใบงานใหม่ด้วย AI')").first().click();
      } else {
        await page.locator("input[placeholder^='ระบุชื่อเรื่องของแผนที่']").first().fill("SYN_TOPIC_NEXT_RACE");
        await page.locator("button:has-text('สร้างและเสนอแผนลำดับที่')").first().click();
      }
      await waitPending(page, ai);
      await switchAccount(page, B);
      await page.getByText("SYN_TOPIC_B1").first().waitFor({ state: "visible", timeout: 120_000 });
      ai.hold = false;
      ai.release();
      await page.waitForTimeout(2500);
      assert.equal(JSON.stringify(await readPlans(page, A)), aBefore, "A written");
      assert.equal(JSON.stringify(await readPlans(page, B)), bBefore, "B written");
      await assertNoStamps(page);
      const text = await page.locator(".ai-lesson-plan-main").innerText();
      assert.ok(!text.includes("ACCTSWITCH") && !text.includes("SYN_TOPIC_NEXT_RACE"), "late result shown in B");
    });
  }

  await step("AI ล้มเหลว → แจ้ง error ไม่แสดงสำเร็จ ไม่บันทึก", async () => {
    const { page, ai } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const before = JSON.stringify(await readPlans(page, A));
    ai.mode = "fail";
    await generatePlan(page, "SYN_TOPIC_FAIL");
    await page.locator("[role='status']").filter({ hasText: "SYN_AI_FAIL" }).first().waitFor({ state: "visible" });
    assert.equal(JSON.stringify(await readPlans(page, A)), before);
    await assertNoStamps(page);
  });

  await step("บันทึกไม่ได้ (quota) → แจ้ง error ไม่แสดงสำเร็จ และข้อมูลเดิมไม่เปลี่ยน", async () => {
    const { page } = await newPage(browser, A);
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const before = JSON.stringify(await readPlans(page, A));
    await page.evaluate((key) => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k === key) throw new DOMException("quota", "QuotaExceededError");
        return orig.call(this, k, v);
      };
    }, plansKey(A));
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.locator("[role='status']").filter({ hasText: "บันทึกแผนไม่สำเร็จ" }).first().waitFor({ state: "visible" });
    assert.ok(!(await page.locator("[role='status']").allInnerTexts()).some((t) => t.includes("เรียบร้อยแล้ว ✅")), "success shown");
    await page.locator("[data-plan-storage-error]").waitFor({ state: "visible" });
    assert.equal(JSON.stringify(await readPlans(page, A)), before);
  });

  await step("legacy: ดูตัวอย่าง → ยกเลิกไม่เปลี่ยน → เลือก → ยืนยัน → เข้าเฉพาะ A พร้อมข้อสอบ/ใบงาน/ที่มาเดิม ต้นฉบับอยู่ · ซ้ำไม่ได้ · B ไม่ได้รับ", async () => {
    const legacyRaw = JSON.stringify([LEGACY_PLAN]);
    const { page } = await newPage(browser, A, { [LEGACY_KEY]: legacyRaw });
    await openStudio(page);
    await page.getByText("SYN_TOPIC_A1").first().waitFor({ state: "visible" });
    const before = JSON.stringify(await readPlans(page, A));
    await page.locator("[data-legacy-plans-toggle]").click();
    await page.locator("[data-legacy-plan='plan-legacy-old']").waitFor({ state: "visible" });
    await page.locator("[data-legacy-plans-toggle]").click(); // ยกเลิก
    assert.equal(JSON.stringify(await readPlans(page, A)), before, "cancel changed data");
    await page.locator("[data-legacy-plans-toggle]").click();
    await page.locator("[data-legacy-plan='plan-legacy-old'] input[type='checkbox']").check();
    await page.locator("[data-legacy-plans-confirm]").click();
    await page.locator("aside").getByText("SYN_LEGACY_TOPIC").first().waitFor({ state: "visible" });
    const saved = await readPlans(page, A);
    const imported = saved.find((p) => p.id === "plan-legacy-old")!;
    assert.equal(imported.exam.title, "SYN_LEGACY_EXAM");
    assert.equal(imported.activityWorksheet.title, "SYN_LEGACY_WS");
    assert.equal(imported.generatedBy.model, "SYN-old-model");
    assert.equal(imported.updatedAt, "2025-01-02T00:00:00.000Z");
    assert.equal(imported.legacyImport.source, "legacy-unowned-import");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), LEGACY_KEY), legacyRaw, "original untouched");
    assert.equal(await page.locator("[data-legacy-plans]").count(), 0, "nothing left to import");
    assert.ok(!JSON.stringify(await readPlans(page, B)).includes("plan-legacy-old"), "B received A's import");
    await assertNoStamps(page);
  });

  // ─── SYSTEM-7A: บันทึกข้อสอบ/ใบงานล้ม → ไม่แจ้งสำเร็จ ร่าง/ผลไม่หาย ลองบันทึกซ้ำโดยไม่เรียก AI ใหม่ (บัญชี C) ───
  const C_PLAN = { ...LEGACY_PLAN, id: "plan-c-1", input: baseInput("SYN_TOPIC_C1") };
  const C_PLAN_2 = { ...LEGACY_PLAN, id: "plan-c-2", input: baseInput("SYN_TOPIC_C2"), exam: undefined, activityWorksheet: undefined };
  const seedC = () => ({ ...STAMP_SEED, [plansKey(C)]: JSON.stringify([C_PLAN, C_PLAN_2]) });
  /** บล็อกการเขียนคีย์เดียว (QuotaExceededError) — คืนตัวปลดบล็อกผ่าน window.__unblock */
  const blockStore = (page: Page, key: string) =>
    page.evaluate((k) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name: string, value: string) {
        if (name === k) throw new DOMException("SYN quota", "QuotaExceededError");
        return original.call(this, name, value);
      };
      (window as unknown as { __unblock: () => void }).__unblock = () => {
        Storage.prototype.setItem = original;
      };
    }, key);
  const unblockStore = (page: Page) => page.evaluate(() => (window as unknown as { __unblock: () => void }).__unblock());
  const openC = async (page: Page) => {
    await openStudio(page);
    await page.locator("aside").getByText("SYN_TOPIC_C1").first().waitFor({ state: "visible" });
  };
  const statusTexts = (page: Page) => page.locator("[role='status']").allInnerTexts();

  await step("7A ใบงานครูแก้เอง: บันทึกล้ม → ไม่แจ้งสำเร็จ ร่าง+โหมดแก้ไขคงอยู่ · ปลดบล็อกแล้วกดบันทึกซ้ำได้ ไม่เรียก AI", async () => {
    const { page, ai } = await newPage(browser, C, seedC());
    await openC(page);
    await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
    await page.locator("button:has-text('แก้ไขใบงาน')").first().click();
    const titleInput = page.locator("input[placeholder='ระบุชื่อใบงาน...']").first();
    await titleInput.fill("SYN_UNSAVED_TEACHER_EDIT");
    await blockStore(page, plansKey(C));
    await page.locator("button:has-text('บันทึกใบงาน')").first().click();
    await page.getByText("บันทึกการแก้ไขใบงานไม่สำเร็จ").first().waitFor({ state: "visible" });
    assert.equal(await page.getByText("💾 บันทึกการแก้ไขใบงานเรียบร้อยแล้ว", { exact: true }).count(), 0, "success announced after storage failure");
    assert.equal(await titleInput.inputValue(), "SYN_UNSAVED_TEACHER_EDIT", "draft lost");
    assert.equal((await readPlans(page, C))[0].activityWorksheet.title, "SYN_LEGACY_WS", "storage changed");
    await unblockStore(page);
    await page.locator("button:has-text('บันทึกใบงาน')").first().click();
    await page.getByText("💾 บันทึกการแก้ไขใบงานเรียบร้อยแล้ว", { exact: true }).first().waitFor({ state: "visible" });
    assert.equal(await titleInput.count(), 0, "edit mode closes after real save");
    assert.equal((await readPlans(page, C))[0].activityWorksheet.title, "SYN_UNSAVED_TEACHER_EDIT");
    assert.equal(ai.calls.length, 0, "no AI call");
    await assertNoStamps(page);
  });

  for (const kind of ["exam", "worksheet"] as const) {
    const label = kind === "exam" ? "ข้อสอบ" : "ใบงาน";
    await step(`7A ${label} AI: บันทึกล้ม → ไม่แจ้งสำเร็จ แสดง "ยังไม่ได้บันทึก" ผลยังอยู่ · ปลดบล็อกแล้วลองบันทึกซ้ำ ไม่เรียก AI ใหม่`, async () => {
      const { page, ai } = await newPage(browser, C, seedC());
      await openC(page);
      ai.tag = kind === "exam" ? "UNSAVED" : "UNSAVEDWS";
      const action = kind === "exam" ? "generate-exam" : "generate-worksheet";
      const marker = kind === "exam" ? "SYN_UNSAVED_Q1" : "SYN_WS_UNSAVEDWS";
      if (kind === "exam") {
        await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
        await blockStore(page, plansKey(C));
        await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
      } else {
        await page.locator("button:has-text('📄 ใบงานกิจกรรม')").first().click();
        await blockStore(page, plansKey(C));
        await page.locator("button:has-text('เจนใบงานใหม่ด้วย AI')").first().click();
      }
      await page.locator(`[data-pending-save='${kind}']`).waitFor({ state: "visible" });
      await page.getByText(marker).first().waitFor({ state: "visible" });
      const main = await page.locator(".ai-lesson-plan-main").innerText();
      assert.ok(!main.includes("บันทึกลงแผนนี้แล้ว") && !main.includes("เรียบร้อยแล้ว!"), "success announced after storage failure");
      assert.ok(!(await statusTexts(page)).some((t) => t.includes("✅")), "success toast after failure");
      const stored = (await readPlans(page, C))[0];
      assert.equal(kind === "exam" ? stored.exam.title : stored.activityWorksheet.title, kind === "exam" ? "SYN_LEGACY_EXAM" : "SYN_LEGACY_WS");
      assert.equal(aiCalls(ai, action), 1);
      // สลับแท็บไปกลับ → สถานะค้างบันทึกยังอยู่
      await page.locator("button:has-text('แผนการจัดการเรียนรู้ (10 องค์ประกอบ)')").first().click();
      await page.locator(`button:has-text('${kind === "exam" ? "📝 แบบทดสอบปรนัย" : "📄 ใบงานกิจกรรม"}')`).first().click();
      await page.locator(`[data-pending-save='${kind}']`).waitFor({ state: "visible" });
      // ยังบล็อกอยู่ → ลองใหม่ยังล้ม ไม่แจ้งสำเร็จ
      await page.locator(`[data-retry-save='${kind}']`).click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator(`[data-pending-save='${kind}']`).count(), 1, "pending cleared while still blocked");
      await unblockStore(page);
      await page.locator(`[data-retry-save='${kind}']`).click();
      await page.locator("[role='status']").filter({ hasText: `บันทึก${label}ลงแผนนี้แล้ว` }).first().waitFor({ state: "visible" });
      assert.equal(await page.locator(`[data-pending-save='${kind}']`).count(), 0, "pending banner left after save");
      const after = (await readPlans(page, C))[0];
      assert.equal(kind === "exam" ? after.exam.title : after.activityWorksheet.title, kind === "exam" ? "SYN_EXAM_UNSAVED" : "SYN_WS_UNSAVEDWS");
      assert.equal(aiCalls(ai, action), 1, "retry called AI again");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first().click();
      await page.locator("aside").getByText("SYN_TOPIC_C1").first().waitFor({ state: "visible" });
      await page.locator(`button:has-text('${kind === "exam" ? "📝 แบบทดสอบปรนัย" : "📄 ใบงานกิจกรรม"}')`).first().click();
      await page.getByText(marker).first().waitFor({ state: "visible" });
      await assertNoStamps(page);
    });
  }

  await step("7A ผล AI ค้างบันทึก → สลับแผนแล้วกลับ: ผลเก่าถูกทิ้ง ไม่ตกแผนใด · สลับบัญชีแล้วไม่ติดไปบัญชีใหม่", async () => {
    // B มีแผน SYN_TOPIC_B1 ของตัวเอง (seed ใหม่ให้รันขั้นนี้เดี่ยวได้)
    const bSeed = { [plansKey(B)]: JSON.stringify([{ ...LEGACY_PLAN, id: "plan-b-7a", input: baseInput("SYN_TOPIC_B1") }]) };
    const { page, ai } = await newPage(browser, C, { ...seedC(), ...bSeed });
    await openC(page);
    const before = JSON.stringify(await readPlans(page, C));
    ai.tag = "DROPPED";
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await blockStore(page, plansKey(C));
    await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
    await page.locator("[data-pending-save='exam']").waitFor({ state: "visible" });
    await unblockStore(page);
    await page.locator("aside").getByText("SYN_TOPIC_C2").first().click();
    await page.locator("aside").getByText("SYN_TOPIC_C1").first().click();
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    assert.equal(await page.locator("[data-pending-save]").count(), 0, "pending survived plan switch");
    assert.ok(!(await page.locator(".ai-lesson-plan-main").innerText()).includes("SYN_DROPPED_Q1"), "dropped exam shown");
    assert.equal(JSON.stringify(await readPlans(page, C)), before, "dropped exam written");
    // บัญชี: ค้างบันทึกแล้วเปลี่ยนบัญชี → ไม่มีแบนเนอร์/ผลในบัญชีใหม่ และไม่เขียนทั้งสองบัญชี
    await blockStore(page, plansKey(C));
    await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
    await page.locator("[data-pending-save='exam']").waitFor({ state: "visible" });
    await unblockStore(page);
    const bBefore = JSON.stringify(await readPlans(page, B));
    await switchAccount(page, B);
    await page.getByText("SYN_TOPIC_B1").first().waitFor({ state: "visible", timeout: 120_000 });
    await page.locator("aside").getByText("SYN_TOPIC_B1").first().click();
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    assert.equal(await page.locator("[data-pending-save]").count(), 0, "pending carried to another account");
    assert.equal(JSON.stringify(await readPlans(page, B)), bBefore);
    assert.equal(JSON.stringify(await readPlans(page, C)), before);
  });

  await step("7A แผนตัวอย่าง: ข้อสอบ AI แสดงได้แต่แจ้งว่าไม่บันทึก ไม่มีแผนเข้าบัญชีอัตโนมัติ", async () => {
    const { page, ai } = await newPage(browser, C, seedC());
    await openC(page);
    const before = JSON.stringify(await readPlans(page, C));
    await page.locator("[data-open-sample-plan]").click();
    await page.locator("[data-sample-plan-banner]").waitFor({ state: "visible" });
    ai.tag = "SAMPLE";
    await page.locator("button:has-text('📝 แบบทดสอบปรนัย')").first().click();
    await page.locator("button:has-text('กดเจนข้อสอบด้วย AI')").first().click();
    await page.getByText("SYN_SAMPLE_Q1").first().waitFor({ state: "visible" });
    await page.getByText("แผนตัวอย่าง ผลนี้แสดงไว้ดูได้แต่ไม่ถูกบันทึกเข้าบัญชี").first().waitFor({ state: "visible" });
    assert.ok(!(await page.locator(".ai-lesson-plan-main").innerText()).includes("บันทึกลงแผนนี้แล้ว"), "sample claims saved");
    assert.equal(JSON.stringify(await readPlans(page, C)), before, "sample written to account");
  });

  await step("7A กันกดซ้ำ: กดสร้างแผนสองครั้งติดกัน → ส่ง AI ครั้งเดียว ได้แผนเดียว", async () => {
    const { page, ai } = await newPage(browser, C, seedC());
    await openC(page);
    const before = (await readPlans(page, C)).length;
    await page.locator("button:has-text('สร้างแผนใหม่')").first().click();
    await page.locator("button:has-text('กรอกข้อมูลทั้งหมด')").first().click();
    await page.locator("input[placeholder*='มาตราตัวสะกดแม่กบ']").first().fill("SYN_TOPIC_DOUBLE");
    ai.hold = true;
    await page.locator("button:has-text('สร้างทันทีด้วย AI ในระบบ')").first().evaluate((b) => {
      (b as HTMLButtonElement).click();
      (b as HTMLButtonElement).click();
    });
    await waitPending(page, ai);
    ai.hold = false;
    ai.release();
    await page.locator("aside").getByText("SYN_TOPIC_DOUBLE").first().waitFor({ state: "visible" });
    await page.waitForTimeout(1000);
    assert.equal(aiCalls(ai, "generate"), 1, "double click sent two AI requests");
    assert.equal((await readPlans(page, C)).length, before + 1);
    await assertNoStamps(page);
  });

  await step("ไม่มี runtime error ใหม่บนหน้าแผนการสอน", async () => {
    const mine = pageErrors.filter((e) => /^\/dashboard\/ai-lesson-plan ::/.test(e) && !/Hydration failed/.test(e));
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

const resultFile = path.join(OUTPUT_DIR, `${ONLY ? "results-filtered" : "results-full"}-${Date.now()}.json`);
fs.writeFileSync(resultFile, JSON.stringify({ only: ONLY || null, results, blockedHosts: [...blocked], pageErrors }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"} · results: ${path.relative(process.cwd(), resultFile)}`);
console.log(`SYSTEM-7 lesson plans E2E${ONLY ? " (filtered)" : ""}: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
