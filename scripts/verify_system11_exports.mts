// SYSTEM-11 / R6 Browser E2E: ส่งออก/พิมพ์ รายงานบันทึกประจำวัน (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3111, distDir .next-e2e/system11) + Supabase stub ในเครื่อง (port 54411)
// - browser บล็อกทุก request นอก localhost:3111 และ stub → ไม่มี Live AI / Supabase / ชำระเงิน
// - ดาวน์โหลดไฟล์จริงจาก UI แล้วเปิดด้วย ExcelJS/JSZip · พิมพ์เป็น PDF แล้ว render ทุกหน้า (pymupdf)
// Usage: npx tsx scripts/verify_system11_exports.mts   (ขั้นต่อเนื่องกัน — รันเต็มชุด)
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";
import { ROOM_ID as BIG, largeFixture } from "./fixtures/routine-export-fixtures";

const PORT = 3111;
const STUB_PORT = 54411;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system11-exports");
const DL = path.join(OUTPUT_DIR, "downloads");
fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

// วันจันทร์คงที่ (กิจกรรมเริ่มต้นมีวันจันทร์–ศุกร์ — วันจริงอาจตรงเสาร์/อาทิตย์)
const TODAY = "2026-11-09";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000111", email: "a11@test.local", token: "token-a11" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000112", email: "b11@test.local", token: "token-b11" };
const R1 = "a1110000-0000-4000-8000-000000000a11";
const R2 = "a1120000-0000-4000-8000-000000000a12";
const sid = (n: number) => `61${String(n).padStart(6, "0")}-0000-4000-8000-000000000011`;
const NAMES: Record<number, string> = { 1: "เด็กหญิงสุดารัตน์ วงศ์ประเสริฐศักดิ์", 2: "เด็กชายธนวัฒน์ ใจงาม", 3: "เด็กหญิงอรอุมา ศรีวิไล" };
const big = largeFixture();

const stub = createSupabaseRosterStub([A, B], {
  classrooms: [
    { id: R1, room_name: "SYN-ป.5/1", subject_name: "ประจำชั้น", user_id: A.id },
    { id: R2, room_name: "SYN-ป.5/2", subject_name: "ประจำชั้น", user_id: A.id },
    { id: BIG, room_name: "SYN-ม.2/10", subject_name: "ประจำชั้น", user_id: A.id },
  ],
  students: [
    ...[1, 2, 3].map((n) => ({ id: sid(n), classroom_id: R1, name: NAMES[n], number: n, points: 0 })),
    ...big.students.map((s) => ({ id: s.id, classroom_id: BIG, name: s.name, number: s.number, points: 0 })),
  ],
  attendance: [],
});
const stubServer = await stub.startServer(STUB_PORT);

let next: ChildProcess | null = null;
const contexts: BrowserContext[] = [];
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
const blocked = new Set<string>();
const pageErrors: string[] = [];
const evidence: string[] = [];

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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system11",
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

const shared = new Map<string, BrowserContext>();
async function newPage(browser: Browser, user: StubUser, mobile = false) {
  const id = `${user.id}:${mobile}`;
  let context = shared.get(id);
  if (!context) {
    context = await browser.newContext(
      mobile
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }
        : { viewport: { width: 1366, height: 900 }, acceptDownloads: true, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36" }
    );
    contexts.push(context);
    shared.set(id, context);
    await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" }]);
    await context.addInitScript({ content: `document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("style");s.textContent="nextjs-portal{display:none !important}";document.head.appendChild(s);});` });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      blocked.add(new URL(url).host);
      return route.abort();
    });
  }
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 160)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return page;
}

async function step(name: string, fn: () => Promise<void>) {
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return; // รันเฉพาะบางขั้น (ตรวจก่อน/หลังแก้) — รับรองต้องรันเต็มชุด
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

const dayKey = (room: string, date: string) => `classplus:acct:${A.id}:routine.day.v1:${room}:${date}`;
const row = (page: Page, n: number) => page.locator(`[data-student-row="${sid(n)}"]`);
async function setStatus(page: Page, n: number, status: string) {
  await row(page, n).locator(`[data-status-btn="${status}"]`).click();
  await page.waitForFunction(([id, st]) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === st, [sid(n), status]);
}
async function waitReport(page: Page, state = "ready") {
  await page.locator(`[data-daily-report][data-report-state="${state}"]`).waitFor({ timeout: 240_000 });
}
async function grab(page: Page, selector: string, name: string) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(selector).click()]);
  const file = path.join(DL, `${name}-${dl.suggestedFilename()}`);
  await dl.saveAs(file);
  evidence.push(path.relative(process.cwd(), file));
  return { file, suggested: dl.suggestedFilename(), buf: fs.readFileSync(file) };
}
async function xlsxText(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const cells: Array<{ v: ExcelJS.CellValue; t: ExcelJS.ValueType; row: number; col: number }> = [];
  wb.worksheets[0].eachRow((r, rn) => r.eachCell((c, cn) => cells.push({ v: c.value, t: c.type, row: rn, col: cn })));
  return { wb, ws: wb.worksheets[0], cells, text: cells.map((c) => String(c.v instanceof Date ? c.v.toISOString() : c.v)).join("|") };
}
async function docxXml(buf: Buffer) {
  return (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
}
/** PDF → ข้อความ + PNG ทุกหน้า (pymupdf) */
function pdfInspect(file: string) {
  const r = spawnSync(
    "python",
    ["-I", "-c", "import sys,json,pymupdf\nd=pymupdf.open(sys.argv[1])\nout=[]\nfor i,p in enumerate(d):\n  png=sys.argv[1][:-4]+f'-p{i+1:02d}.png'\n  p.get_pixmap(dpi=70).save(png)\n  out.append({'w':p.rect.width,'h':p.rect.height,'text':p.get_text(),'png':png})\nprint(json.dumps(out))", file],
    { encoding: "utf8" }
  );
  if (r.status !== 0) throw new Error(`pdf inspect failed: ${r.stderr}`);
  return JSON.parse(r.stdout) as Array<{ w: number; h: number; text: string; png: string }>;
}
async function openExport(page: Page, q: string) {
  await page.goto(`${BASE}/dashboard/reports?view=daily-check&${q}`, { waitUntil: "domcontentloaded" });
  await waitReport(page);
  if (!(await page.locator("[data-export-dialog]").count())) await page.locator("[data-open-export]").click();
  await page.locator("[data-export-dialog]").waitFor();
}
async function buildPreview(page: Page) {
  await page.locator("[data-export-build]").click();
  await page.locator("[data-export-ready], [data-export-error]").first().waitFor({ timeout: 60_000 });
}

/** SYSTEM-11A: หน่วงเฉพาะ "ขอบเขต encoder" (chunk ของ lazy import) เมื่อ arm แล้ว · hits = พิสูจน์ว่าความหน่วงโดนจริง */
async function encoderDelay(page: Page, ms: number) {
  const hits: string[] = [];
  let armed = false;
  await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, async (route) => {
    if (armed) {
      hits.push(route.request().url());
      await new Promise((r) => setTimeout(r, ms));
    }
    return route.fallback();
  });
  return { arm: () => void (armed = true), disarm: () => void (armed = false), hits };
}
function countDownloads(page: Page) {
  const names: string[] = [];
  page.on("download", (d) => names.push(d.suggestedFilename()));
  return names;
}
/** วันตัวอย่างห้องใหญ่ใส่ใน localStorage ของห้อง BIG และห้อง R1 (แก้ roomId ให้ตรงห้อง) — ข้อมูลสังเคราะห์ */
async function seedBigDays(page: Page) {
  await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ([acct, a, b, days]) => {
      for (const room of [a, b] as string[]) {
        for (const d of days as Array<{ date: string }>) localStorage.setItem(`classplus:acct:${acct}:routine.day.v1:${room}:${d.date}`, JSON.stringify({ ...d, roomId: room }));
      }
    },
    [A.id, BIG, R1, big.days] as const
  );
}
const RANGE_Q = (room: string) => `room=${room}&from=2026-11-25&to=2026-12-05&act=default:class`;
const BUSY_MS = 2500;

try {
  await startNext();
  const browser = await chromium.launch();

  await step("เช็ค → ยืนยัน → ส่งออกรายวันจากหน้าบันทึก: XLSX/DOCX จริง ชื่อไฟล์/ชนิด/เนื้อหาตรงหน้าจอ · ข้อความคล้ายสูตรเป็นข้อความ · ร่างไม่ติดไปเว้นแต่เลือก · ผลเช็คไม่เปลี่ยน", async () => {
    const page = await newPage(browser, A);
    await page.goto(`${BASE}/dashboard/classroom/daily?room=${R1}&date=${TODAY}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await page.locator('[data-activity-tab="default:class"]').click();
    await page.locator("[data-start-round]").click();
    await page.locator("[data-bulk-status]").selectOption("present");
    await page.locator("[data-bulk-fill]").click();
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "present", sid(1));
    await setStatus(page, 3, "absent");
    await row(page, 1).getByText("+ หมายเหตุ").click();
    await row(page, 1).locator("[data-note]").fill("=SUM(A1:A9) ผู้ปกครองแจ้ง");
    await row(page, 1).locator("[data-note]").blur();
    await page.waitForFunction(([k, id]) => JSON.parse(localStorage.getItem(k) || "{}")?.rounds?.[0]?.marks?.[id]?.note, [dayKey(R1, TODAY), sid(1)]);
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    await page.locator('[data-activity-tab="default:milk"]').click();
    await page.locator("[data-start-round]").click();
    await setStatus(page, 2, "done"); // ร่าง
    const before = await page.evaluate((k) => localStorage.getItem(k), dayKey(R1, TODAY));
    await page.locator("[data-open-export-day]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports" && u.searchParams.get("export") === "daily");
    await page.locator("[data-export-dialog]").waitFor({ timeout: 240_000 });
    assert.equal(await page.locator("[data-export-form]").inputValue(), "daily");
    assert.equal(await page.locator("[data-export-date]").inputValue(), TODAY);
    assert.match(await page.locator("[data-export-context]").innerText(), /SYN-ป\.5\/1 .*ยังไม่ซิงค์คลาวด์/);
    await buildPreview(page);
    const preview = await page.locator("[data-export-preview]").innerText();
    assert.ok(preview.includes(NAMES[1]) && preview.includes("ขาด"));
    assert.match(preview, /มา 2 · ขาด 1 · ลา 0 · ยกเว้น 0 · ยังไม่เช็ค 0 · ทั้งห้อง 3 คน/);
    assert.match(preview, /ดื่มนม: มีแต่ร่าง 1 รอบ/);
    const x = await grab(page, "[data-download-xlsx]", "daily");
    assert.match(x.suggested, /^บันทึกรายวัน_SYN-ป\.5_1_ทุกกิจกรรมของวัน_\d{4}-\d{2}-\d{2}\.xlsx$/);
    assert.equal(x.buf.subarray(0, 2).toString(), "PK");
    await page.locator("[data-export-done]").waitFor();
    const xt = await xlsxText(x.buf);
    assert.ok(xt.text.includes(NAMES[1]) && xt.text.includes("ขาด"));
    const formulaLike = xt.cells.find((c) => typeof c.v === "string" && c.v.includes("=SUM(A1:A9)"));
    assert.ok(formulaLike && formulaLike.t === ExcelJS.ValueType.String, "formula-like note stays text");
    assert.ok(!xt.cells.some((c) => c.t === ExcelJS.ValueType.Formula));
    const d = await grab(page, "[data-download-docx]", "daily");
    assert.match(d.suggested, /\.docx$/);
    const xml = await docxXml(d.buf);
    assert.ok(!/<html/i.test(xml) && xml.includes(NAMES[1]) && xml.includes("<w:tblHeader"));
    assert.ok(!xml.includes("ร่าง — ยังไม่ยืนยัน"), "draft not exported by default");
    await page.locator("[data-export-drafts]").check();
    assert.equal(await page.locator("[data-download-docx]").count(), 0, "changing options drops the old snapshot");
    await buildPreview(page);
    assert.match(await page.locator("[data-export-preview]").innerText(), /ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด/);
    const d2 = await grab(page, "[data-download-docx]", "daily-drafts");
    assert.ok((await docxXml(d2.buf)).includes("ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด"));
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), dayKey(R1, TODAY)), before, "export never changes results");
    const legacy = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^classroom_(attendance|routines|checkin_times)_/.test(k)));
    assert.deepEqual(legacy, []);
    // หัวเอกสาร: ว่าง = ว่าง (ไม่มีโปรไฟล์ที่กรอก) ไม่เติมชื่อสาธิต
    assert.equal(await page.locator("[data-export-school]").inputValue(), "");
    assert.equal(await page.locator("[data-export-preparer]").inputValue(), "");
  });

  await step("TC-1.1–1.3 ส่งออก/พิมพ์วันนี้คงวันที่ครูเลือกแม้วันก่อนมีผล: วันยังไม่เช็ค (no-record) · วันมีแต่ร่าง (draft-only ไม่ติ๊ก/ติ๊กแสดงร่าง) · วันงดกิจกรรม (day-off)", async () => {
    const NO_REC_DAY = "2026-11-10";
    const DRAFT_DAY = "2026-11-11";
    const OFF_DAY = "2026-11-12";
    const page = await newPage(browser, A);

    // TC-1.1: วันที่ยังไม่เคยเช็ค (no-record) ในเดือนเดียวกับวันที่มีผลยืนยันแล้ว (TODAY = 2026-11-09)
    await page.goto(`${BASE}/dashboard/classroom/daily?room=${R1}&date=${NO_REC_DAY}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await page.locator("[data-open-export-day]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports" && u.searchParams.get("export") === "daily");
    await page.locator("[data-export-dialog]").waitFor({ timeout: 240_000 });
    assert.equal(await page.locator("[data-export-form]").inputValue(), "daily");
    assert.equal(await page.locator("[data-export-date]").inputValue(), NO_REC_DAY, "must keep teacher-selected unrecorded date instead of falling back to previous recorded date");
    assert.match(await page.locator(`[data-export-date] option[value="${NO_REC_DAY}"]`).innerText(), /ยังไม่มีผลเช็ค/);
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /10 พ\.ย\. 2569 ยังไม่มีผลที่ยืนยันแล้วของกิจกรรมที่เลือก — ไม่สร้างเอกสาร/);
    assert.equal(await page.locator("[data-export-ready]").count(), 0, "does not build previous day's document");

    // TC-1.2: วันที่มีแต่ร่าง (draft-only) — ตอนยังไม่ติ๊กแสดงร่าง และตอนติ๊กแสดงร่าง
    await page.goto(`${BASE}/dashboard/classroom/daily?room=${R1}&date=${DRAFT_DAY}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await page.locator('[data-activity-tab="default:class"]').click();
    await page.locator("[data-start-round]").click();
    await setStatus(page, 1, "present");
    await setStatus(page, 2, "absent"); // ร่างอย่างเดียว ไม่กดยืนยัน
    await page.locator("[data-open-export-day]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports" && u.searchParams.get("export") === "daily" && u.searchParams.get("date") === DRAFT_DAY);
    await page.locator("[data-export-dialog]").waitFor({ timeout: 240_000 });
    assert.equal(await page.locator("[data-export-date]").inputValue(), DRAFT_DAY);
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /11 พ\.ย\. 2569 ยังไม่มีผลที่ยืนยันแล้วของกิจกรรมที่เลือก — ไม่สร้างเอกสาร/);
    assert.equal(await page.locator("[data-export-ready]").count(), 0);
    await page.locator("[data-export-drafts]").check();
    await buildPreview(page);
    await page.locator('[data-export-ready="daily"]').waitFor();
    const draftPreview = await page.locator("[data-export-preview]").innerText();
    assert.match(draftPreview, /11 พ\.ย\. 2569/);
    assert.match(draftPreview, /ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด/);
    assert.ok(!draftPreview.includes("สรุปเข้าเรียนของวันนี้ (ผลยืนยัน"), "draft marks must not be counted in confirmed activity summary");

    // TC-1.3: วันที่งดกิจกรรม (day-off) และไม่มีผลยืนยัน
    await page.goto(`${BASE}/dashboard/classroom/daily?room=${R1}&date=${OFF_DAY}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-daily-state="ready"]').waitFor({ timeout: 240_000 });
    await page.locator('[data-activity-tab="default:milk"]').click();
    await page.locator("[data-set-day-off]").click();
    await page.locator("[data-day-off]").waitFor();
    await page.locator("[data-open-export-day]").click();
    await page.waitForURL((u) => u.pathname === "/dashboard/reports" && u.searchParams.get("export") === "daily" && u.searchParams.get("date") === OFF_DAY);
    await page.locator("[data-export-dialog]").waitFor({ timeout: 240_000 });
    assert.equal(await page.locator("[data-export-date]").inputValue(), OFF_DAY, "must keep day-off date");
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /12 พ\.ย\. 2569 ยังไม่มีผลที่ยืนยันแล้วของกิจกรรมที่เลือก — ไม่สร้างเอกสาร/);
    assert.equal(await page.locator("[data-export-ready]").count(), 0);
    await page.locator("[data-export-activity]").selectOption("default:milk");
    await page.locator("[data-export-drafts]").check();
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /12 พ\.ย\. 2569 ยังไม่มีผลที่ยืนยันแล้วหรือร่างของกิจกรรมที่เลือก — ไม่สร้างเอกสาร/);
    assert.equal(await page.locator("[data-export-ready]").count(), 0);

    // ล้างวันทดสอบ TC-1.2/1.3 ไม่ให้กระทบขั้นถัดไป
    await page.evaluate(
      ([k1, k2]) => {
        localStorage.removeItem(k1);
        localStorage.removeItem(k2);
      },
      [dayKey(R1, DRAFT_DAY), dayKey(R1, OFF_DAY)] as const
    );
  });

  await step("ห้องใหญ่ 45 คน ช่วงข้ามเดือน: แบบช่วงวัน/สรุป ยอดในไฟล์ = ยอดบนหน้าจอ (คน-วัน, ตัวหาร) · ตัวเลข/วันที่เป็นชนิดจริง", async () => {
    const page = await newPage(browser, A);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(
      ([prefix, days]) => {
        for (const d of days as Array<{ date: string }>) localStorage.setItem(`${prefix}${d.date}`, JSON.stringify(d));
      },
      [`classplus:acct:${A.id}:routine.day.v1:${BIG}:`, big.days] as const
    );
    await openExport(page, `room=${BIG}&from=2026-11-25&to=2026-12-05&act=default:class`);
    const screenPresent = Number(await page.locator('[data-report-total="default:class"] [data-person-days="present"]').innerText());
    const screenPct = await page.locator('[data-report-total="default:class"] [data-report-percent]').innerText();
    const [, num, den] = /\((\d+)\/(\d+) คน-วัน\)/.exec(screenPct) ?? [];
    assert.equal(await page.locator("[data-export-form]").inputValue(), "range");
    await buildPreview(page);
    const x = await grab(page, "[data-download-xlsx]", "range-large");
    const xt = await xlsxText(x.buf);
    const totalsRow = xt.cells.find((c) => c.v === "รวมทั้งช่วง (คน-วัน)")!.row;
    const presentCol = xt.cells.find((c) => c.v === "มา (วัน)")!.col;
    const total = xt.cells.find((c) => c.row === totalsRow && c.col === presentCol)!;
    assert.equal(total.v, screenPresent, "file total = screen total");
    assert.equal(typeof total.v, "number");
    assert.equal(xt.cells.filter((c) => c.v instanceof Date).length, 8, "8 confirmed date columns typed as Date");
    assert.equal(xt.cells.filter((c) => c.col === 2 && typeof c.v === "string" && c.v.startsWith("เด็ก")).length, 45);
    assert.equal(xt.ws.pageSetup.orientation, "landscape");
    assert.ok(xt.text.includes(`(${num}/${den})`), "percent numerator/denominator match screen");
    // สรุปหลายกิจกรรม
    await page.locator("[data-export-form]").selectOption("summary");
    await buildPreview(page);
    const s = await grab(page, "[data-download-xlsx]", "summary-large");
    const st = await xlsxText(s.buf);
    const clsRow = st.cells.find((c) => c.v === "เข้าเรียน")!.row;
    const denCol = st.cells.find((c) => c.v === "ตัวหาร (คน-วัน)")!.col;
    assert.equal(st.cells.find((c) => c.row === clsRow && c.col === denCol)!.v, Number(den));
    const ds = await grab(page, "[data-download-docx]", "summary-large");
    assert.ok((await docxXml(ds.buf)).includes('w:orient="landscape"'));
  });

  await step("พิมพ์ / บันทึก PDF: หน้าพิมพ์มีแต่เอกสาร (ไม่มี sidebar/ปุ่ม/หน้าต่าง) · A4 แนวนอนสำหรับช่วงวัน · render ทุกหน้า", async () => {
    const page = await newPage(browser, A);
    await openExport(page, `room=${BIG}&from=2026-11-25&to=2026-12-05&act=default:class`);
    await buildPreview(page);
    await page.emulateMedia({ media: "print" });
    const pdfFile = path.join(OUTPUT_DIR, "print-range-large.pdf");
    await page.pdf({ path: pdfFile, preferCSSPageSize: true, printBackground: true });
    await page.emulateMedia({ media: "screen" });
    const pages = pdfInspect(pdfFile);
    evidence.push(path.relative(process.cwd(), pdfFile), ...pages.map((p) => path.relative(process.cwd(), p.png)));
    assert.ok(pages.length >= 2, `pages ${pages.length}`);
    const all = pages.map((p) => p.text).join("\n");
    for (const ui of ["เมนูทั้งหมด", "ส่งออก / พิมพ์", "ดาวน์โหลด Excel", "สร้างตัวอย่าง", "จัดการกิจกรรม", "ข้อมูลระบบเดิม (เช็คชื่อ"]) assert.ok(!all.includes(ui), `UI leaked into print: ${ui}`);
    assert.ok(all.includes("แบบบันทึกรายเดือน/ช่วงวัน") && all.includes("คำอธิบาย") && all.includes("ลงชื่อ"));
    for (const p of pages) assert.ok(p.w > p.h, "landscape A4");
    // รายวันแนวตั้ง
    await page.locator("[data-export-form]").selectOption("daily");
    await buildPreview(page);
    await page.emulateMedia({ media: "print" });
    const dailyPdf = path.join(OUTPUT_DIR, "print-daily-large.pdf");
    await page.pdf({ path: dailyPdf, preferCSSPageSize: true, printBackground: true });
    const dp = pdfInspect(dailyPdf);
    evidence.push(path.relative(process.cwd(), dailyPdf), ...dp.map((p) => path.relative(process.cwd(), p.png)));
    for (const p of dp) assert.ok(p.h > p.w, "portrait A4");
    assert.ok(dp.map((p) => p.text).join("").includes("แบบบันทึกรายวัน"));
  });

  await step("บริบทเปลี่ยน → ไม่ใช้ snapshot เก่า: เปลี่ยนห้องใน URL ปิดตัวอย่างเดิม · ผลที่กลับมาช้าหลังเปลี่ยนตัวเลือกถูกทิ้ง", async () => {
    const page = await newPage(browser, A);
    await openExport(page, `room=${R1}&date=${TODAY}`);
    await page.locator("[data-export-form]").selectOption("summary");
    await buildPreview(page);
    await page.locator("[data-download-xlsx]").waitFor();
    await page.evaluate((r) => window.history.pushState(window.history.state, "", `/dashboard/reports?view=daily-check&room=${r}&date=2026-11-09`), R2);
    await waitReport(page);
    assert.equal(await page.locator("[data-download-xlsx]").count(), 0, "old snapshot gone after room change");
    // คำขอช้า: เปลี่ยนตัวเลือกระหว่างรอ
    await page.goto(`${BASE}/dashboard/reports?view=daily-check&room=${R1}&date=${TODAY}`, { waitUntil: "domcontentloaded" });
    await waitReport(page);
    await page.locator("[data-open-export]").click();
    await page.locator("[data-export-form]").selectOption("summary");
    stub.state.options.delayFor = (table) => (table === "students" ? 3000 : 0);
    await page.locator("[data-export-build]").click();
    await page.locator("[data-export-school]").fill("SYN เปลี่ยนระหว่างรอ");
    await page.waitForTimeout(3800);
    assert.equal(await page.locator("[data-export-ready]").count(), 0, "late result discarded");
    assert.equal(await page.locator("[data-export-error]").count(), 0);
  });

  await step("ล้มเหลว/ไม่มีข้อมูล → แจ้งตรง ไม่แจ้งสำเร็จ ไม่มีปุ่มดาวน์โหลด · ข้อมูลเสียในช่วง = error ทั้งชุด · ไม่มีผลยืนยัน = ไม่สร้างเอกสาร", async () => {
    const page = await newPage(browser, A);
    await openExport(page, `room=${R1}&date=${TODAY}`);
    await page.locator("[data-export-form]").selectOption("summary");
    stub.state.options.failTables = new Set(["students"]);
    await buildPreview(page);
    await page.locator("[data-export-error]").waitFor();
    assert.equal(await page.locator("[data-download-xlsx]").count(), 0);
    stub.state.options.failTables = undefined;
    const key = dayKey(R1, TODAY);
    const good = await page.evaluate((k) => localStorage.getItem(k), key);
    await page.evaluate((k) => localStorage.setItem(k, '{"v":1,"broken":true}'), key);
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /อ่านรายงานไม่ได้ทั้งชุด/);
    assert.equal(await page.locator("[data-export-ready]").count(), 0);
    await page.evaluate(([k, v]) => localStorage.setItem(k as string, v as string), [key, good]);
    await page.locator("[data-export-form]").selectOption("range");
    await page.locator("[data-export-activity]").selectOption("default:teeth");
    await buildPreview(page);
    assert.match(await page.locator("[data-export-error]").innerText(), /ยังไม่มีผลที่ยืนยันแล้ว/);
    assert.equal(await page.locator("[data-export-done]").count(), 0, "no success message");
  });

  await step("A/B: บัญชี B เปิดรายงานห้อง A ไม่ได้ ปุ่มส่งออกใช้ไม่ได้ · มือถือ 390×844 หน้าต่างส่งออกใช้งานได้ ไม่ล้นแนวนอน", async () => {
    const pb = await newPage(browser, B);
    await pb.goto(`${BASE}/dashboard/reports?view=daily-check&room=${R1}`, { waitUntil: "domcontentloaded" });
    await waitReport(pb, "forbidden");
    assert.equal(await pb.locator("[data-open-export]").isDisabled(), true);
    const m = await newPage(browser, A, true);
    await m.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await m.evaluate(
      ([prefix, days]) => {
        for (const d of days as Array<{ date: string }>) localStorage.setItem(`${prefix}${d.date}`, JSON.stringify(d));
      },
      [`classplus:acct:${A.id}:routine.day.v1:${BIG}:`, big.days] as const
    );
    await openExport(m, `room=${BIG}&from=2026-11-25&to=2026-12-05&act=default:class`);
    await buildPreview(m);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `overflow ${overflow}`);
    const shot = path.join(OUTPUT_DIR, "mobile-export-dialog.png");
    await m.screenshot({ path: shot });
    evidence.push(path.relative(process.cwd(), shot));
  });

  for (const kind of ["xlsx", "docx"] as const) {
    const label = kind === "xlsx" ? "Excel" : "Word";
    await step(`SYSTEM-11A ${label}: บริบทเดิม → ดาวน์โหลดปกติ + แจ้งสำเร็จ (ผ่านการหน่วงขั้นสร้างไฟล์)`, async () => {
      const page = await newPage(browser, A);
      const downloads = countDownloads(page);
      await seedBigDays(page);
      await openExport(page, RANGE_Q(BIG));
      await buildPreview(page);
      await page.locator("[data-export-ready]").waitFor();
      const delay = await encoderDelay(page, 800);
      delay.arm();
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.locator(`[data-download-${kind}]`).click()]);
      assert.match(dl.suggestedFilename(), new RegExp(`^บันทึกช่วงวัน_SYN-ม\\.2_10_.*\\.${kind}$`));
      await page.locator("[data-export-done]").waitFor();
      assert.ok(delay.hits.length >= 1, "encoder delay actually hit");
      assert.equal(downloads.length, 1);
    });

    await step(`SYSTEM-11A ${label}: เปลี่ยนตัวเลือกระหว่างสร้างไฟล์ → ไม่ดาวน์โหลด/ไม่แจ้งสำเร็จ · คำขอใหม่ (ระหว่างผลเก่ายังค้าง) ได้ไฟล์ถูกแบบ`, async () => {
      const page = await newPage(browser, A);
      const downloads = countDownloads(page);
      await seedBigDays(page);
      await openExport(page, RANGE_Q(BIG));
      await buildPreview(page);
      await page.locator("[data-export-ready]").waitFor();
      const delay = await encoderDelay(page, BUSY_MS);
      delay.arm();
      await page.locator(`[data-download-${kind}]`).click();
      delay.disarm();
      await page.locator("[data-export-form]").selectOption("summary"); // แบบเอกสารเปลี่ยน → ผลเก่า (แบบช่วงวัน) ใช้ไม่ได้
      assert.equal(await page.locator(`[data-download-${kind}]`).count(), 0, "old snapshot dropped immediately");
      assert.equal(await page.locator("[data-export-done]").count(), 0);
      // คำขอใหม่ของตัวเลือกใหม่ — ขณะผลเก่ายังค้าง
      await buildPreview(page);
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.locator(`[data-download-${kind}]`).click()]);
      assert.match(dl.suggestedFilename(), new RegExp(`^สรุปกิจกรรม_SYN-ม\\.2_10_.*\\.${kind}$`), "new request downloads the new form");
      await page.locator("[data-export-done]").waitFor();
      await page.waitForTimeout(BUSY_MS + 1500); // ผลเก่าครบกำหนดแล้ว
      assert.deepEqual(downloads.filter((n) => n.startsWith("บันทึกช่วงวัน")), [], "old range result never downloaded");
      assert.equal(downloads.length, 1, `only the new request downloaded: ${downloads.join(",")}`);
      assert.match(await page.locator("[data-export-done]").innerText(), /สรุปกิจกรรม/, "success text belongs to the new request");
      assert.equal(await page.locator("[data-export-file-error]").count(), 0);
      assert.ok(delay.hits.length >= 1, "encoder delay actually hit");
    });

    await step(`SYSTEM-11A ${label}: เปลี่ยนห้องระหว่างสร้างไฟล์ → ผลเก่าไม่ดาวน์โหลด/ไม่แจ้งสำเร็จ · ห้องใหม่ดาวน์โหลดได้ถูกไฟล์`, async () => {
      const page = await newPage(browser, A);
      const downloads = countDownloads(page);
      await seedBigDays(page);
      await openExport(page, RANGE_Q(BIG));
      await buildPreview(page);
      await page.locator("[data-export-ready]").waitFor();
      const delay = await encoderDelay(page, BUSY_MS);
      delay.arm();
      await page.locator(`[data-download-${kind}]`).click();
      delay.disarm();
      await page.evaluate((r) => window.history.pushState(window.history.state, "", `/dashboard/reports?view=daily-check&room=${r}&from=2026-11-25&to=2026-12-05&act=default:class`), R1);
      await waitReport(page);
      assert.equal(await page.locator(`[data-download-${kind}]`).count(), 0, "old snapshot gone after room change");
      await page.waitForTimeout(BUSY_MS + 1500);
      assert.equal(downloads.length, 0, `old result downloaded: ${downloads.join(",")}`);
      assert.equal(await page.locator("[data-export-done]").count(), 0, "no success text from the old room");
      if (!(await page.locator("[data-export-dialog]").count())) await page.locator("[data-open-export]").click();
      await page.locator("[data-export-dialog]").waitFor();
      await buildPreview(page);
      assert.equal(await page.locator("[data-export-error]").count(), 0, "new room builds");
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.locator(`[data-download-${kind}]`).click()]);
      assert.match(dl.suggestedFilename(), new RegExp(`^บันทึกช่วงวัน_SYN-ป\\.5_1_.*\\.${kind}$`), "new request downloads the new room");
      assert.ok(delay.hits.length >= 1, "encoder delay actually hit");
    });

    await step(`SYSTEM-11A ${label}: ปิด dialog ระหว่างสร้างไฟล์ → ไม่ดาวน์โหลด ไม่มี error · เปิดใหม่ดาวน์โหลดได้`, async () => {
      const page = await newPage(browser, A);
      const downloads = countDownloads(page);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await seedBigDays(page);
      await openExport(page, RANGE_Q(BIG));
      await buildPreview(page);
      await page.locator("[data-export-ready]").waitFor();
      const delay = await encoderDelay(page, BUSY_MS);
      delay.arm();
      await page.locator(`[data-download-${kind}]`).click();
      delay.disarm();
      await page.locator("[data-close-export]").click();
      await page.locator("[data-export-dialog]").waitFor({ state: "detached" });
      await page.waitForTimeout(BUSY_MS + 1500);
      assert.equal(downloads.length, 0, `closed dialog still downloaded: ${downloads.join(",")}`);
      assert.deepEqual(errors, []);
      await page.locator("[data-open-export]").click();
      await page.locator("[data-export-dialog]").waitFor();
      assert.equal(await page.locator("[data-export-done]").count(), 0, "reopened dialog has no old success text");
      await buildPreview(page);
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.locator(`[data-download-${kind}]`).click()]);
      assert.match(dl.suggestedFilename(), new RegExp(`\\.${kind}$`));
      assert.equal(downloads.length, 1);
      assert.ok(delay.hits.length >= 1, "encoder delay actually hit");
    });
  }

  await step("ไม่มี runtime error ใหม่ และไม่มีการเขียน Supabase", async () => {
    const mine = pageErrors.filter((e) => /^\/dashboard(\/reports|\/classroom\/daily)? ::/.test(e) && !/Hydration failed/.test(e));
    assert.deepEqual(mine, []);
    assert.equal(stub.writes.length, 0);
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
fs.writeFileSync(resultFile, JSON.stringify({ today: TODAY, results, blockedHosts: [...blocked], pageErrors, evidence }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"} · results: ${path.relative(process.cwd(), resultFile)}`);
console.log(`SYSTEM-11 exports E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
