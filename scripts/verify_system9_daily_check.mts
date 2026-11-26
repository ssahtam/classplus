// SYSTEM-9 / R3+R4 Browser E2E: หน้า "บันทึกประจำวัน" + จัดการกิจกรรม (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3109, distDir .next-e2e/system9) + Supabase stub ในเครื่อง (port 54409, จำลอง RLS)
// - browser บล็อกทุก request นอก localhost:3109 และ stub → ไม่มี Live AI / Supabase / ชำระเงิน
// - ไม่ใช่การยืนยัน Live RLS · ข้อมูลผลเช็คอยู่ใน localStorage ต่อบัญชี (routine-check store)
// Usage: npx tsx scripts/verify_system9_daily_check.mts   (SYSTEM9_ONLY=<ข้อความในชื่อขั้น>|… เพื่อรันบางขั้น)
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3109;
const STUB_PORT = 54409;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system9-daily");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM9_ONLY || "";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000091", email: "a9@test.local", token: "token-a9", displayName: "ครูเอ" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000092", email: "b9@test.local", token: "token-b9", displayName: "ครูบี" };
const A1 = "a9100000-0000-4000-8000-0000000009a1";
const A2 = "a9200000-0000-4000-8000-0000000009a2";
const AE = "a9e00000-0000-4000-8000-0000000009ae";
const B1 = "b9100000-0000-4000-8000-0000000009b1";
const sid = (n: number) => `59${String(n).padStart(6, "0")}-0000-4000-8000-000000000009`;
const NAMES: Record<number, string> = { 1: "SYN ดวงใจ", 2: "SYN ก้องภพ", 3: "SYN ชลธิชา", 4: "SYN นักเรียนใหม่", 5: "SYN เอสอง", 9: "SYN ความลับครูบี" };
const MON = "2026-11-09";
const TUE = "2026-11-10";
const WED = "2026-11-11"; // SYSTEM-9A: วันที่ใช้เฉพาะขั้นค่าค้าง/Excel ล้ม (ไม่ปนข้อมูลขั้นอื่น)

const stub = createSupabaseRosterStub([A, B], {
  classrooms: [
    { id: A1, room_name: "SYN-ป.2/1", subject_name: "SYN ประจำชั้น", user_id: A.id },
    { id: A2, room_name: "SYN-ป.2/2", subject_name: "SYN ประจำชั้น", user_id: A.id },
    { id: AE, room_name: "SYN-ห้องว่าง", subject_name: "SYN ว่าง", user_id: A.id },
    { id: B1, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครูบี", user_id: B.id },
  ],
  students: [
    { id: sid(1), classroom_id: A1, name: NAMES[1], number: 1, points: 0 },
    { id: sid(2), classroom_id: A1, name: NAMES[2], number: 2, points: 0 },
    { id: sid(3), classroom_id: A1, name: NAMES[3], number: 3, points: 0 },
    { id: sid(5), classroom_id: A2, name: NAMES[5], number: 1, points: 0 },
    { id: sid(9), classroom_id: B1, name: NAMES[9], number: 1, points: 0 },
  ],
  attendance: [{ student_id: sid(1), classroom_id: A1, user_id: A.id, date: "2026-11-23", status: "absent" }],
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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system9",
  };
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", ...(process.env.CLASSPLUS_E2E_WEBPACK ? ["--webpack"] : []), "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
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

/** context เดียวต่อบัญชี (localStorage ของเครื่องเดียวกันคงอยู่ข้ามขั้น) */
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
  await context.addInitScript({ content: `document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("style");s.textContent="nextjs-portal{display:none !important}";document.head.appendChild(s);});` });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  return context;
}
async function newPage(browser: Browser, user: StubUser, mobile = false) {
  const context = await contextFor(browser, user, mobile);
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 160)}`));
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return page;
}

async function step(name: string, fn: () => Promise<void>) {
  if (ONLY && !ONLY.split("|").some((p) => name.includes(p))) return;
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

const dailyUrl = (room: string, date?: string) => `${BASE}/dashboard/classroom/daily?room=${room}${date ? `&date=${date}` : ""}`;
const dayKey = (user: StubUser, room: string, date: string) => `classplus:acct:${user.id}:routine.day.v1:${room}:${date}`;
const waitState = (page: Page, state: string) => page.locator(`[data-daily-state="${state}"]`).waitFor({ state: "visible", timeout: 240_000 });
async function open(page: Page, room: string, date: string, state = "ready") {
  await page.goto(dailyUrl(room, date), { waitUntil: "domcontentloaded" });
  await waitState(page, state);
}
const tab = (page: Page, id: string) => page.locator(`[data-activity-tab="default:${id}"], [data-activity-tab="${id}"]`).first();
const row = (page: Page, n: number) => page.locator(`[data-student-row="${sid(n)}"]`);
const markOf = (page: Page, n: number) => row(page, n).getAttribute("data-mark");
async function setStatus(page: Page, n: number, status: string) {
  await row(page, n).locator(`[data-status-btn="${status}"]`).click();
  await page.waitForFunction(([id, st]) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === st || !!document.querySelector(`[data-student-row="${id}"][data-pending]`), [sid(n), status]);
}
const readDay = (page: Page, user: StubUser, room: string, date: string) =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  }, dayKey(user, room, date)) as Promise<null | { rounds: Array<{ id: string; activityId: string; state: string; marks: Record<string, Record<string, unknown>>; history: Array<{ action: string }>; roster: { kind: string; studentIds?: string[]; changes?: unknown[] }; origin: { kind: string } }>; dayOff: Record<string, unknown>; reviewed: Record<string, unknown> }>;
/** บล็อกการเขียนคีย์วันนั้น (QuotaExceededError) · ปลดด้วย unblockDay */
const blockDay = (page: Page, key: string) =>
  page.evaluate((k) => {
    const w = window as unknown as { __origSet?: Storage["setItem"] };
    if (!w.__origSet) w.__origSet = Storage.prototype.setItem;
    const original = w.__origSet;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === k) throw new DOMException("SYN quota", "QuotaExceededError");
      return original.call(this, name, value);
    };
  }, key);
const unblockDay = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __origSet?: Storage["setItem"] };
    if (w.__origSet) Storage.prototype.setItem = w.__origSet;
  });
const markInStore = async (page: Page, roundId: string, n: number) =>
  ((await readDay(page, A, A1, WED))?.rounds.find((r) => r.id === roundId)?.marks[sid(n)]?.status as string | undefined) ?? null;
const sumOf = (page: Page, summary: string, field: string) => page.locator(`[data-summary="${summary}"] [data-sum="${field}"]`).innerText().then(Number);
const mainText = (page: Page) => page.locator("[data-daily-check]").innerText();
async function shot(page: Page, name: string) {
  const p = path.join(OUTPUT_DIR, `${name}.png`);
  await page.screenshot({ path: p, fullPage: true });
  shots.push(path.relative(process.cwd(), p));
}
async function legacyKeys(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (k.indexOf("classroom_attendance_") === 0 || k.indexOf("classroom_routines_") === 0 || k.indexOf("classroom_checkin_times_") === 0) out.push(k);
    }
    return out;
  });
}

try {
  await startNext();
  const browser = await chromium.launch();

  await step("เริ่มว่าง = ยังไม่เช็ค · เช็คทั้งห้อง → ข้อยกเว้น → ยืนยัน → reload ตรงเดิม · แก้หลังยืนยันมีประวัติ", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    for (const id of ["assembly", "class", "milk", "lunch", "teeth"]) assert.equal(await tab(page, id).count(), 1, `default activity ${id}`);
    await tab(page, "class").click();
    await page.locator("[data-no-round]").waitFor();
    assert.equal(await page.locator('[data-summary="default:class"]').getAttribute("data-summary-status"), "no-record");
    assert.equal(await sumOf(page, "default:class", "unchecked"), 3);
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    for (const n of [1, 2, 3]) assert.equal(await markOf(page, n), "unchecked", "new round starts unchecked");
    assert.match(await page.locator("[data-save-status]").innerText(), /ร่างบันทึกในเครื่องแล้ว/);
    assert.match(await page.locator("[data-save-status]").innerText(), /ยังไม่ซิงค์ขึ้นคลาวด์/);
    // ข้อยกเว้นก่อน แล้วเช็คทั้งห้อง → ไม่ทับ
    await setStatus(page, 3, "leave");
    await row(page, 3).locator("[data-leave-type]").selectOption("sick");
    await page.waitForFunction((id) => !!document.querySelector(`[data-student-row="${id}"] [data-leave-type]`) && (document.querySelector(`[data-student-row="${id}"] [data-leave-type]`) as HTMLSelectElement).value === "sick", sid(3));
    await page.locator("[data-bulk-status]").selectOption("present");
    await page.locator("[data-bulk-fill]").click();
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "present", sid(1));
    assert.deepEqual([await markOf(page, 1), await markOf(page, 2), await markOf(page, 3)], ["present", "present", "leave"], "bulk fills only unchecked");
    assert.equal(await page.locator('[data-summary="default:class"]').getAttribute("data-summary-status"), "draft-only");
    assert.match(await page.locator('[data-summary="default:class"]').innerText(), /มีแต่ร่าง 1 รอบ — ยังไม่ยืนยัน \(ไม่นับ\)/);
    assert.equal(await page.locator('[data-summary="default:class"] [data-sum="present"]').count(), 0, "draft not counted in day summary");
    await setStatus(page, 2, "absent");
    // มาสาย: ติ๊กแล้วกรอกเวลาเอง (ไม่มีเวลาเติมให้)
    await row(page, 1).locator("[data-late]").check();
    await page.waitForFunction((id) => !!document.querySelector(`[data-student-row="${id}"] [data-time="arrived"]`), sid(1));
    let stored = await readDay(page, A, A1, MON);
    assert.equal(stored!.rounds[0].marks[sid(1)].late, true);
    assert.equal(stored!.rounds[0].marks[sid(1)].arrivedAt, undefined, "no time invented");
    await row(page, 1).locator('[data-time="arrived"]').fill("08:40");
    await row(page, 1).locator('[data-time="arrived"]').blur();
    await page.waitForFunction(([k, id]) => JSON.parse(localStorage.getItem(k) || "{}")?.rounds?.[0]?.marks?.[id]?.arrivedAt === "08:40", [dayKey(A, A1, MON), sid(1)]);
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.deepEqual(
      [await sumOf(page, "default:class", "present"), await sumOf(page, "default:class", "absent"), await sumOf(page, "default:class", "leave"), await sumOf(page, "default:class", "unchecked")],
      [1, 1, 1, 0]
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.deepEqual([await markOf(page, 1), await markOf(page, 2), await markOf(page, 3)], ["present", "absent", "leave"], "same after reload");
    assert.match(await page.locator("[data-round-badge]").innerText(), /ครูยืนยันผลแล้ว/);
    // แก้หลังยืนยัน → ประวัติ
    await setStatus(page, 2, "present");
    stored = await readDay(page, A, A1, MON);
    assert.deepEqual(stored!.rounds[0].history.map((h) => h.action), ["confirm", "set"]);
    await page.locator("[data-round-history] summary").click();
    assert.match(await page.locator("[data-round-history]").innerText(), /บัญชีนี้ · .*SYN ก้องภพ: ขาด → มา/);
    assert.deepEqual(await legacyKeys(page), [], "no old global keys written");
    await shot(page, "desktop-confirmed");
  });

  await step("กิจกรรมอิสระ · ข้อขัดกัน + ทบทวน (ไม่แก้ผล) · หลายรอบไม่นับคนซ้ำ · คัดลอกรอบต้องยืนยันใหม่", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await tab(page, "milk").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    for (const n of [1, 2, 3]) assert.equal(await markOf(page, n), "unchecked", "present does not imply milk");
    await setStatus(page, 1, "done");
    await setStatus(page, 3, "done"); // นร.3 ลาเรียน แต่ดื่มนม = ขัดกัน
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.deepEqual([await sumOf(page, "default:milk", "done"), await sumOf(page, "default:milk", "unchecked")], [2, 1]);
    assert.equal(await sumOf(page, "default:lunch", "unchecked"), 3, "lunch untouched");
    const conflict = page.locator('[data-conflict="routine-while-not-present"]');
    await conflict.waitFor();
    assert.equal(await conflict.getAttribute("data-acknowledged"), "0");
    const before = JSON.stringify((await readDay(page, A, A1, MON))!.rounds.map((r) => r.marks));
    await conflict.locator("[data-ack-conflict]").click();
    await page.waitForFunction(() => document.querySelector('[data-conflict="routine-while-not-present"]')?.getAttribute("data-acknowledged") === "1");
    assert.equal(JSON.stringify((await readDay(page, A, A1, MON))!.rounds.map((r) => r.marks)), before, "review never edits marks");
    // รอบที่ 2 ของเข้าเรียน (คัดลอกจากรอบ 1) → ร่าง ต้องยืนยันใหม่ · ยอดไม่ซ้ำคน
    await tab(page, "class").click();
    await page.locator("[data-add-round-menu]").click();
    await page.locator("[data-copy-round]").click();
    await page.locator('[data-round-tab="default:class#2"][aria-current="true"]').waitFor();
    await page.locator('[data-round-state="draft"]').waitFor();
    assert.match(await page.locator("[data-round-origin]").innerText(), /คัดลอกจาก/);
    assert.equal(await sumOf(page, "default:class", "present"), 2, "copied draft not counted yet");
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.equal(await sumOf(page, "default:class", "present"), 2, "two confirmed rounds, same 2 students = 2");
    assert.equal(await sumOf(page, "default:class", "total"), 3);
  });

  await step("บันทึกล้ม → ค่าที่กรอกไม่หาย → ลองใหม่สำเร็จ · เปลี่ยนวันระหว่างค้าง = เตือน และไม่พาไปบันทึกวันอื่น", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await tab(page, "teeth").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    const key = dayKey(A, A1, MON);
    const storedBefore = await page.evaluate((k) => localStorage.getItem(k), key);
    await page.evaluate((k) => {
      const original = Storage.prototype.setItem;
      (window as unknown as { __restore: () => void }).__restore = () => {
        Storage.prototype.setItem = original;
      };
      Storage.prototype.setItem = function (name: string, value: string) {
        if (name === k) throw new DOMException("SYN quota", "QuotaExceededError");
        return original.call(this, name, value);
      };
    }, key);
    await row(page, 1).locator('[data-status-btn="done"]').click();
    await page.locator("[data-pending-banner]").waitFor();
    assert.equal(await row(page, 1).getAttribute("data-pending"), "1");
    assert.equal(await row(page, 1).getAttribute("data-mark"), "done", "teacher input stays on screen");
    assert.equal(await page.locator("[data-confirm-round]").isDisabled(), true, "cannot confirm with unsaved input");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), storedBefore, "storage unchanged");
    assert.ok(!(await mainText(page)).includes("ยืนยันผลแล้ว —"), "no success message");
    await row(page, 2).locator('[data-status-btn="not_done"]').click();
    await page.waitForFunction(() => document.querySelectorAll("[data-pending-tag]").length === 2);
    // เปลี่ยนวันระหว่างค้าง: ยกเลิก = อยู่ที่เดิม
    let dialogs = 0;
    page.once("dialog", (d) => {
      dialogs++;
      void d.dismiss();
    });
    await page.locator("[data-next-day]").click();
    await page.waitForTimeout(300);
    assert.equal(dialogs, 1, "warned before leaving");
    assert.equal(new URL(page.url()).searchParams.get("date"), MON, "stayed on the same day");
    // ปลดบล็อก → ลองใหม่
    await page.evaluate(() => (window as unknown as { __restore: () => void }).__restore());
    await page.locator("[data-retry-save]").click();
    await page.locator("[data-pending-banner]").waitFor({ state: "detached" });
    const saved = (await readDay(page, A, A1, MON))!.rounds.find((r) => r.activityId === "default:teeth")!;
    assert.deepEqual([saved.marks[sid(1)]?.status, saved.marks[sid(2)]?.status], ["done", "not_done"]);
    // ค้างแล้วยอมทิ้ง → วันใหม่ไม่ได้รับค่านั้น
    await page.evaluate((k) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name: string, value: string) {
        if (name === k) throw new DOMException("SYN quota", "QuotaExceededError");
        return original.call(this, name, value);
      };
    }, key);
    await row(page, 3).locator('[data-status-btn="done"]').click();
    await page.locator("[data-pending-banner]").waitFor();
    page.once("dialog", (d) => void d.accept());
    await page.locator("[data-next-day]").click();
    await page.waitForURL((u) => u.searchParams.get("date") === TUE);
    await waitState(page, "ready");
    assert.equal(await page.locator("[data-pending-banner]").count(), 0);
    assert.equal(await readDay(page, A, A1, TUE), null, "nothing carried to another day");
    await shot(page, "desktop-after-retry");
  });

  await step("URL/Back/Forward และสลับวัน/ห้องไม่ปนข้อมูล", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await tab(page, "class").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    await page.locator("[data-next-day]").click();
    await page.waitForURL((u) => u.searchParams.get("date") === TUE && u.searchParams.get("room") === A1);
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator("[data-no-round]").waitFor();
    assert.equal(await sumOf(page, "default:class", "unchecked"), 3, "Tuesday is unchecked, not Monday's result");
    await page.goBack();
    await page.waitForURL((u) => u.searchParams.get("date") === MON);
    await tab(page, "class").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.equal(await markOf(page, 2), "present");
    await page.goForward();
    await page.waitForURL((u) => u.searchParams.get("date") === TUE);
    await tab(page, "class").click();
    await page.locator("[data-no-round]").waitFor();
    await page.locator("[data-room-select]").selectOption(A2);
    await page.waitForURL((u) => u.searchParams.get("room") === A2);
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator('[data-roster-count]', { hasText: "1" }).waitFor();
    assert.equal(await readDay(page, A, A2, TUE), null, "A2 has no carried-over result");
    assert.ok(!(await mainText(page)).includes(NAMES[1]), "A1 names not shown in A2");
    await page.goBack();
    await page.waitForURL((u) => u.searchParams.get("room") === A1 && u.searchParams.get("date") === TUE);
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator('[data-roster-count]', { hasText: "3" }).waitFor();
    assert.equal(await page.locator("[data-room-select]").inputValue(), A1);
  });

  await step("A/B ผิดห้อง · ห้องว่าง · โหลดรายชื่อล้มแล้วลองใหม่ · ผลตอบกลับช้าไม่ทับห้องใหม่", async () => {
    const pb = await newPage(browser, B);
    await pb.goto(dailyUrl(A1, MON), { waitUntil: "domcontentloaded" });
    await waitState(pb, "forbidden");
    const bText = await mainText(pb);
    for (const n of [1, 2, 3]) assert.ok(!bText.includes(NAMES[n]), "B sees no A students");
    assert.equal(await pb.evaluate((k) => localStorage.getItem(k), dayKey(B, A1, MON)), null);

    const page = await newPage(browser, A);
    await open(page, AE, MON, "empty-roster");
    assert.equal(await page.locator("[data-student-row]").count(), 0);

    stub.state.options.failTables = new Set(["students"]);
    await page.goto(dailyUrl(A1, MON), { waitUntil: "domcontentloaded" });
    await waitState(page, "error");
    assert.equal(await page.locator("[data-student-row]").count(), 0, "no stale/demo roster on error");
    stub.state.options.failTables = undefined;
    await page.locator("[data-retry-load]").click();
    await waitState(page, "ready");

    // A1 ช้า → เปลี่ยนเป็น A2 ระหว่างรอ → ผลของ A1 ห้ามทับ
    stub.state.options.delayFor = (table, query) => (table === "students" && query.includes(A1) ? 4000 : 0);
    await page.goto(dailyUrl(A1, MON), { waitUntil: "domcontentloaded" });
    await waitState(page, "loading-roster");
    await page.locator("[data-room-select]").selectOption(A2);
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator('[data-roster-count]', { hasText: "1" }).waitFor();
    await page.waitForTimeout(4500);
    assert.equal(new URL(page.url()).searchParams.get("room"), A2);
    assert.equal(await page.locator("[data-room-select]").inputValue(), A2);
    await page.locator('[data-roster-count]', { hasText: "1" }).waitFor({ timeout: 1000 });
    assert.ok(!(await mainText(page)).includes(NAMES[1]), "late A1 roster did not overwrite A2");
  });

  await step("จัดการกิจกรรม: เพิ่ม · เปลี่ยนชื่อ (ประวัติคงชื่อเดิม) · ซ่อน (ประวัติยังเปิดได้) · วันในสัปดาห์ · ลำดับ · ไม่มีกิจกรรมวันนี้", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await page.locator("[data-open-manager]").click();
    await page.locator("[data-new-activity-name]").fill("ออมทรัพย์");
    await page.locator("[data-add-activity]").click();
    const saveTab = page.locator('[data-activity-tab^="act-"]');
    await saveTab.waitFor();
    const saveId = (await saveTab.getAttribute("data-activity-tab"))!;
    const addedRow = page.locator(`[data-activity-row="${saveId}"]`);
    assert.ok(await addedRow.locator("[data-rename]").isDisabled());
    await page.setViewportSize({ width: 320, height: 740 });
    const manager = page.locator("[data-activity-manager] > div");
    assert.ok(await manager.evaluate((panel) => panel.scrollWidth <= panel.clientWidth), "activity editor fits narrow phones");
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.locator("[data-close-manager]").click();
    await saveTab.click();
    await page.locator("[data-start-round]").click();
    await setStatus(page, 1, "done");
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    // เปลี่ยนชื่อ + ซ่อน
    await page.locator("[data-open-manager]").click();
    const mrow = page.locator(`[data-activity-row="${saveId}"]`);
    await mrow.locator("[data-activity-name]").fill("ออมเงิน");
    await mrow.locator("[data-activity-name]").press("Enter");
    await page.locator("[data-notice]", { hasText: "เปลี่ยนชื่อ" }).waitFor();
    await mrow.locator("[data-toggle-hidden]").click();
    await page.waitForFunction((id) => document.querySelector(`[data-activity-row="${id}"]`)?.getAttribute("data-hidden") === "1", saveId);
    // เข้าเรียน: ไม่มีวันอังคาร (2)
    const cls = page.locator('[data-activity-row="default:class"]');
    await cls.locator('[data-weekday="2"]').click();
    await page.waitForFunction(() => document.querySelector('[data-activity-row="default:class"] [data-weekday="2"]')?.getAttribute("aria-pressed") === "false");
    // ดื่มนมขึ้นก่อนเข้าเรียน
    await page.locator('[data-activity-row="default:milk"] [data-move-up]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-activity-row="default:milk"] [data-move-up]').click();
    await page.waitForTimeout(300);
    await page.locator("[data-close-manager]").click();
    const order = await page.locator("[data-activity-tab]").evaluateAll((els) => els.map((e) => e.getAttribute("data-activity-tab")));
    assert.ok(order.indexOf("default:milk") < order.indexOf("default:class"), `order ${order}`);
    const hiddenTab = page.locator(`[data-activity-tab="${saveId}"]`);
    assert.equal(await hiddenTab.count(), 1, "hidden activity still shown on a day it has records");
    assert.match(await hiddenTab.innerText(), /ออมทรัพย์/, "history keeps the old name");
    // วันอังคาร: ไม่มีกิจกรรมที่ซ่อน และไม่มีเข้าเรียน
    await page.locator("[data-next-day]").click();
    await page.waitForURL((u) => u.searchParams.get("date") === TUE);
    await waitState(page, "ready");
    assert.equal(await page.locator(`[data-activity-tab="${saveId}"]`).count(), 0, "hidden not offered on new days");
    assert.equal(await tab(page, "class").count(), 0, "not scheduled on Tuesday");
    // ไม่มีดื่มนมวันนี้
    await tab(page, "milk").click();
    await page.locator("[data-set-day-off]").click();
    await page.locator("[data-day-off]").waitFor();
    const tue = await readDay(page, A, A1, TUE);
    assert.ok(tue!.dayOff["default:milk"], "day off stored");
    assert.equal(tue!.rounds.filter((r) => r.activityId === "default:milk").length, 0, "nobody recorded as not done");
    assert.match(await page.locator('[data-summary="default:milk"]').innerText(), /ไม่มีกิจกรรมนี้วันนี้/);
  });

  await step("วางจาก Excel: preview · บรรทัดผิดทั้งชุดใช้ไม่ได้ ไม่เขียนบางส่วน · แก้แล้วใช้ได้ (เวลาตามที่วาง)", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, TUE);
    await tab(page, "assembly").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    const before = await page.evaluate((k) => localStorage.getItem(k), dayKey(A, A1, TUE));
    await page.locator("[data-open-paste]").click();
    await page.locator("[data-paste-input]").fill("เลขที่\tสถานะ\n1\tมา\nSYN ก้องภพ\tขาด\n9\tมา\n1\tขาด");
    await page.locator("[data-paste-preview]").click();
    await page.locator("[data-paste-summary]").waitFor();
    assert.match(await page.locator("[data-paste-summary]").innerText(), /พบ 4 บรรทัดที่ใช้ไม่ได้/);
    assert.equal(await page.locator('[data-paste-row="error"]').count(), 4);
    assert.match(await page.locator("[data-paste-dialog]").innerText(), /ไม่จับคู่จากชื่อ/);
    assert.equal(await page.locator("[data-paste-apply]").isDisabled(), true);
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), dayKey(A, A1, TUE)), before, "nothing written");
    await page.locator("[data-paste-input]").fill("1\tมา\n2\tสาย\t8:15\n3\tลาป่วย");
    await page.locator("[data-paste-preview]").click();
    await page.locator('[data-paste-row="ok"]').nth(2).waitFor();
    assert.equal(await page.locator('[data-paste-row="error"]').count(), 0);
    await page.locator("[data-paste-apply]").click();
    await page.locator("[data-paste-dialog]").waitFor({ state: "detached" });
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "leave", sid(3));
    const r = (await readDay(page, A, A1, TUE))!.rounds.find((x) => x.activityId === "default:assembly")!;
    assert.deepEqual(r.marks[sid(2)], { status: "present", late: true, arrivedAt: "08:15", source: "teacher" });
    assert.deepEqual(r.marks[sid(3)], { status: "leave", leaveType: "sick", source: "teacher" });
    assert.equal(r.state, "draft", "paste never confirms");
  });

  await step("นักเรียนเพิ่ม/ย้ายออกหลังยืนยัน: บันทึกคนใหม่ได้ ยอดไม่ตัด มีประวัติรายชื่อ · คนย้ายออกแสดงตาม snapshot", async () => {
    stub.state.data.students.push({ id: sid(4), classroom_id: A1, name: NAMES[4], number: 4, points: 0 });
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await tab(page, "class").click();
    await page.locator('[data-round-tab="default:class#1"]').click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    assert.equal(await markOf(page, 4), "unchecked");
    await setStatus(page, 4, "present");
    const r = (await readDay(page, A, A1, MON))!.rounds.find((x) => x.id === "default:class#1")!;
    assert.ok(r.roster.studentIds!.includes(sid(4)), "snapshot extended");
    assert.equal((r.roster.changes ?? []).length, 1, "roster change recorded");
    assert.equal(await sumOf(page, "default:class", "present"), 3);
    assert.equal(await sumOf(page, "default:class", "total"), 4);
    await page.locator("[data-round-history] summary").click();
    await page.locator("[data-roster-change]").first().waitFor();
    // นร.2 ย้ายออก
    stub.state.data.students = stub.state.data.students.filter((s) => s.id !== sid(2));
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitState(page, "ready");
    await tab(page, "class").click();
    await page.locator('[data-round-tab="default:class#1"]').click();
    const left = row(page, 2);
    await left.waitFor();
    assert.match(await left.innerText(), /ไม่อยู่ในรายชื่อห้องตอนนี้/);
    assert.equal(await left.locator('[data-status-btn="present"]').isDisabled(), true, "cannot record a student who left");
    assert.equal(await sumOf(page, "default:class", "total"), 4, "that day's roster still counts the student");
    stub.state.data.students.push({ id: sid(2), classroom_id: A1, name: NAMES[2], number: 2, points: 0 });
  });

  await step("มือถือ 390×844: ไม่ล้นแนวนอน ปุ่มสถานะ ≥ 44px เช็คได้", async () => {
    const page = await newPage(browser, A, true);
    await open(page, A1, MON);
    await tab(page, "lunch").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `horizontal overflow ${overflow}px`);
    const h = await row(page, 1).locator('[data-status-btn="done"]').boundingBox();
    assert.ok(h && h.height >= 44, `status button height ${h?.height}`);
    await row(page, 1).locator('[data-status-btn="done"]').tap();
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "done", sid(1));
    await shot(page, "mobile-lunch");
  });

  await step("desktop แป้นลัด: เลือกแถวแล้วกดตัวเลข → บันทึกและเลื่อนแถว", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, MON);
    await tab(page, "lunch").click();
    if (await page.locator("[data-start-round]").count()) await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    await row(page, 2).focus();
    await page.keyboard.press("2");
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "not_done", sid(2));
    await page.keyboard.press("1");
    await page.waitForFunction((id) => document.querySelector(`[data-student-row="${id}"]`)?.getAttribute("data-mark") === "done", sid(3));
    await shot(page, "desktop-keyboard");
  });

  await step("ทางเข้าจากหน้าห้องเรียน ส่ง ?room= ต่อ", async () => {
    const page = await newPage(browser, A);
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}`, { waitUntil: "domcontentloaded" });
    const link = page.locator("[data-daily-check-entry]");
    await link.waitFor({ timeout: 240_000 });
    const legacy = page.locator("[data-legacy-classroom-table]");
    // 2026-11-21: ตารางเช็คชื่อรายคนเปิดไว้เป็นค่าเริ่มต้น (ผู้ใช้หาที่เช็คชื่อไม่เจอเมื่อพับ) — พับ/เปิดได้
    assert.notEqual(await legacy.getAttribute("open"), null);
    await legacy.getByText(NAMES[1], { exact: false }).first().waitFor();
    await legacy.locator("summary").click();
    assert.equal(await legacy.getAttribute("open"), null);
    await link.click();
    await page.waitForURL((u) => u.pathname === "/dashboard/classroom/daily" && u.searchParams.get("room") === A1, { timeout: 240_000 });
    await waitState(page, "ready");
  });

  await step("9A ค่าค้างข้ามกิจกรรม: แก้ A ล้ม → ไปแก้ B (ล้ม/สำเร็จ) → ค่าค้าง A ไม่ถูกแทนหรือล้าง · รอบที่มีค่าค้างยืนยัน/เช็คทั้งห้อง/ลบร่างไม่ได้", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, WED);
    for (const id of ["milk", "teeth"]) {
      await tab(page, id).click();
      await page.locator("[data-start-round]").click();
      await page.locator('[data-round-state="draft"]').waitFor();
    }
    const key = dayKey(A, A1, WED);
    await blockDay(page, key);
    await tab(page, "milk").click();
    await row(page, 1).locator('[data-status-btn="done"]').click();
    await page.locator("[data-pending-banner]").waitFor();
    // B ล้มด้วย
    await tab(page, "teeth").click();
    await row(page, 2).locator('[data-status-btn="not_done"]').click();
    await page.waitForFunction((id) => !!document.querySelector(`[data-student-row="${id}"][data-pending]`), sid(2));
    await tab(page, "milk").click();
    assert.equal(await row(page, 1).getAttribute("data-pending"), "1", "milk pending kept after teeth failed");
    assert.equal(await row(page, 1).getAttribute("data-mark"), "done");
    // รอบที่มีค่าค้าง: ยืนยัน/เช็คทั้งห้อง/ลบร่าง ทำไม่ได้
    assert.equal(await page.locator("[data-confirm-round]").isDisabled(), true, "confirm blocked");
    assert.equal(await page.locator("[data-bulk-fill]").isDisabled(), true, "bulk blocked");
    assert.equal(await page.locator("[data-discard-round]").isDisabled(), true, "discard blocked");
    // B สำเร็จ (ปลดบล็อกแล้วแก้ teeth อีกคน) → ค่าค้างของ milk ต้องยังอยู่
    await unblockDay(page);
    await tab(page, "teeth").click();
    await row(page, 3).locator('[data-status-btn="done"]').click();
    await page.waitForFunction(([k, id]) => JSON.parse(localStorage.getItem(k) || "{}")?.rounds?.find((r: { id: string }) => r.id === "default:teeth#1")?.marks?.[id]?.status === "done", [key, sid(3)]);
    assert.equal(await markInStore(page, "default:teeth#1", 2), "not_done", "teeth's own pending saved together");
    assert.equal(await markInStore(page, "default:milk#1", 1), null, "milk not saved yet");
    await tab(page, "milk").click();
    assert.equal(await row(page, 1).getAttribute("data-pending"), "1", "milk pending survives teeth success");
    assert.equal(await page.locator("[data-pending-banner] [data-pending-round]").count(), 1);
    await page.locator('[data-pending-banner] [data-retry-save]').first().click();
    await page.locator("[data-pending-banner]").waitFor({ state: "detached" });
    assert.equal(await markInStore(page, "default:milk#1", 1), "done");
  });

  await step("9A ค่าค้างข้ามรอบ: รอบ 2 ค้าง → แก้รอบ 1 ล้ม → ทั้งสองค้าง ลองใหม่ได้ครบ · คัดลอกจากรอบที่ค้างไม่ได้", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, WED);
    await tab(page, "milk").click();
    await page.locator("[data-add-round-menu]").click();
    await page.locator("[data-add-round]").click();
    await page.locator('[data-round-tab="default:milk#2"][aria-current="true"]').waitFor();
    const key = dayKey(A, A1, WED);
    await blockDay(page, key);
    await row(page, 2).locator('[data-status-btn="done"]').click();
    await page.waitForFunction((id) => !!document.querySelector(`[data-student-row="${id}"][data-pending]`), sid(2));
    await page.locator('[data-round-tab="default:milk#1"]').click();
    await row(page, 3).locator('[data-status-btn="not_done"]').click();
    await page.waitForFunction((id) => !!document.querySelector(`[data-student-row="${id}"][data-pending]`), sid(3));
    assert.equal(await page.locator("[data-pending-banner] [data-pending-round]").count(), 2, "both rounds listed");
    if (!(await page.locator("[data-add-round-menu]").evaluate((el) => (el.parentElement as HTMLDetailsElement).open))) await page.locator("[data-add-round-menu]").click();
    assert.equal(await page.locator("[data-copy-round]").isDisabled(), true, "cannot copy a round that has unsaved input");
    await page.locator('[data-round-tab="default:milk#2"]').click();
    assert.equal(await row(page, 2).getAttribute("data-pending"), "1", "round 2 pending kept after round 1 failed");
    await unblockDay(page);
    for (let i = 0; i < 2; i++) await page.locator("[data-pending-banner] [data-retry-save]").first().click();
    await page.locator("[data-pending-banner]").waitFor({ state: "detached" });
    assert.deepEqual([await markInStore(page, "default:milk#2", 2), await markInStore(page, "default:milk#1", 3)], ["done", "not_done"]);
  });

  await step("9A วาง Excel แล้วบันทึกล้ม → ไม่แจ้งสำเร็จ หน้าต่างบอกว่าค้าง → ลองใหม่ไม่ต้องวางซ้ำ → สำเร็จจึงแจ้ง และ reload ตรง", async () => {
    const page = await newPage(browser, A);
    await open(page, A1, WED);
    await tab(page, "assembly").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    const key = dayKey(A, A1, WED);
    await blockDay(page, key);
    await page.locator("[data-open-paste]").click();
    await page.locator("[data-paste-input]").fill("1\tมา\n2\tขาด");
    await page.locator("[data-paste-preview]").click();
    await page.locator('[data-paste-row="ok"]').nth(1).waitFor();
    await page.locator("[data-paste-apply]").click();
    await page.locator("[data-paste-save-failed]").waitFor();
    assert.equal(await page.locator("[data-paste-dialog]").count(), 1, "dialog stays open on failure");
    assert.match(await page.locator("[data-paste-save-failed]").innerText(), /ยังไม่ได้บันทึก/);
    assert.equal(await page.locator("[data-notice]", { hasText: "ใช้ข้อมูลที่วาง" }).count(), 0, "no success notice");
    assert.equal(await markInStore(page, "default:assembly#1", 1), null, "nothing stored");
    await unblockDay(page);
    await page.locator("[data-paste-retry]").click();
    await page.locator("[data-paste-dialog]").waitFor({ state: "detached" });
    await page.locator("[data-notice]", { hasText: "บันทึกข้อมูลที่วาง 2 คนแล้ว" }).waitFor();
    assert.deepEqual([await markInStore(page, "default:assembly#1", 1), await markInStore(page, "default:assembly#1", 2)], ["present", "absent"]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitState(page, "ready");
    await tab(page, "assembly").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    assert.deepEqual([await markOf(page, 1), await markOf(page, 2)], ["present", "absent"]);
    assert.equal(await page.locator("[data-pending-banner]").count(), 0);
  });

  await step("TC-2.1–2.4 สรุปหน้าบันทึกใช้ dayActivityResult แยกตาม activityId: attendance 2 กิจกรรมไม่ยุบรวม · หลายรอบไม่นับซ้ำ · day-off (assembly/routine) · draft-only/no-record · ชื่อกิจกรรมย้อนหลังตรงรายงาน", async () => {
    const THU = "2026-11-12";
    stub.state.data.students = stub.state.data.students.filter((s) => s.id !== sid(4));
    const page = await newPage(browser, A);
    await open(page, A1, THU);
    // ตั้งชื่อ default:class เป็น "เข้าเรียนเช้า" และเพิ่มกิจกรรม attendance ที่สอง "เช็คชื่อคาบบ่าย"
    await page.locator("[data-open-manager]").click();
    const clsRow = page.locator('[data-activity-row="default:class"]');
    await clsRow.locator("[data-activity-name]").fill("เข้าเรียนเช้า");
    await clsRow.locator("[data-rename]").click();
    await page.locator("[data-notice]", { hasText: "เปลี่ยนชื่อ" }).waitFor();
    await page.locator("[data-new-activity-name]").fill("เช็คชื่อคาบบ่าย");
    await page.locator("[data-new-activity-kind]").selectOption("attendance");
    await page.locator("[data-add-activity]").click();
    const pmTab = page.locator('[data-activity-tab^="act-"]').filter({ hasText: "เช็คชื่อคาบบ่าย" });
    await pmTab.waitFor();
    const pmId = (await pmTab.getAttribute("data-activity-tab"))!;
    await page.locator("[data-close-manager]").click();

    // TC-2.1: เข้าเรียนเช้า (default:class) ยืนยัน 2 รอบ (มา 2 ขาด 1) + เช็คชื่อคาบบ่าย (pmId) ยืนยัน 1 รอบ (มา 1 ขาด 2)
    await tab(page, "class").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    await setStatus(page, 1, "present");
    await setStatus(page, 2, "absent");
    await setStatus(page, 3, "present");
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();
    await page.locator("[data-add-round-menu]").click();
    await page.locator("[data-copy-round]").click();
    await page.locator('[data-round-tab="default:class#2"][aria-current="true"]').waitFor();
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();

    await pmTab.click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    await setStatus(page, 1, "present");
    await setStatus(page, 2, "absent");
    await setStatus(page, 3, "absent");
    await page.locator("[data-confirm-round]").click();
    await page.locator('[data-round-state="confirmed"]').waitFor();

    assert.equal(await page.locator('[data-summary="default:class"]').getAttribute("data-summary-status"), "confirmed");
    assert.equal(await page.locator(`[data-summary="${pmId}"]`).getAttribute("data-summary-status"), "confirmed");
    assert.deepEqual([await sumOf(page, "default:class", "present"), await sumOf(page, "default:class", "absent"), await sumOf(page, "default:class", "total")], [2, 1, 3], "morning attendance (2 rounds deduplicated)");
    assert.deepEqual([await sumOf(page, pmId, "present"), await sumOf(page, pmId, "absent"), await sumOf(page, pmId, "total")], [1, 2, 3], "afternoon attendance kept separate");

    // TC-2.2: ตั้งเข้าแถว (assembly) และดื่มนม (routine) เป็นไม่มีกิจกรรมนี้วันนี้ (day-off)
    await tab(page, "assembly").click();
    await page.locator("[data-set-day-off]").click();
    await page.locator("[data-day-off]").waitFor();
    await tab(page, "milk").click();
    await page.locator("[data-set-day-off]").click();
    await page.locator("[data-day-off]").waitFor();
    assert.equal(await page.locator('[data-summary="default:assembly"]').getAttribute("data-summary-status"), "day-off");
    assert.match(await page.locator('[data-summary="default:assembly"]').innerText(), /ไม่มีกิจกรรมนี้วันนี้/);
    assert.equal(await page.locator('[data-summary="default:assembly"] [data-sum="unchecked"]').count(), 0);
    assert.equal(await page.locator('[data-summary="default:milk"]').getAttribute("data-summary-status"), "day-off");
    assert.match(await page.locator('[data-summary="default:milk"]').innerText(), /ไม่มีกิจกรรมนี้วันนี้/);

    // TC-2.3: อาหารกลางวันมีแต่ร่าง (draft-only) · แปรงฟันยังไม่เริ่ม (no-record)
    await tab(page, "lunch").click();
    await page.locator("[data-start-round]").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    await setStatus(page, 1, "done");
    assert.equal(await page.locator('[data-summary="default:lunch"]').getAttribute("data-summary-status"), "draft-only");
    assert.match(await page.locator('[data-summary="default:lunch"]').innerText(), /มีแต่ร่าง 1 รอบ — ยังไม่ยืนยัน \(ไม่นับ\)/);
    assert.equal(await page.locator('[data-summary="default:lunch"] [data-sum="done"]').count(), 0);
    assert.equal(await page.locator('[data-summary="default:teeth"]').getAttribute("data-summary-status"), "no-record");
    assert.equal(await sumOf(page, "default:teeth", "unchecked"), 3);

    // TC-2.4: เปลี่ยนชื่อ default:class เป็น "เช็คชื่อโฮมรูม" → วัน THU ที่บันทึกไว้แล้วต้องยังแสดงชื่อเดิม "เข้าเรียนเช้า" ในการ์ดสรุป
    await page.locator("[data-open-manager]").click();
    await page.locator('[data-activity-row="default:class"] [data-activity-name]').fill("เช็คชื่อโฮมรูม");
    await page.locator('[data-activity-row="default:class"] [data-rename]').click();
    await page.locator("[data-notice]", { hasText: "เปลี่ยนชื่อ" }).waitFor();
    await page.locator("[data-close-manager]").click();
    assert.match(await page.locator('[data-summary="default:class"]').innerText(), /เข้าเรียนเช้า/, "day summary preserves historic name from recorded round");
  });

  await step("14A: URL เลือกกิจกรรมตรง Reload/Back/Forward และกิจกรรมที่ไม่เปิดไม่สลับให้เอง", async () => {
    const page = await newPage(browser, A);
    await page.goto(`${dailyUrl(A2, MON)}&act=default:milk`);
    await waitState(page, "ready");
    await tab(page, "milk").locator('xpath=self::*[@aria-current="true"]').waitFor();
    await tab(page, "teeth").click();
    await page.waitForURL(/act=default%3Ateeth/);
    await tab(page, "teeth").click(); // repeated selection must not insert a history entry
    await page.reload();
    await waitState(page, "ready");
    assert.equal(await tab(page, "teeth").getAttribute("aria-current"), "true");
    await page.goBack();
    await tab(page, "milk").locator('xpath=self::*[@aria-current="true"]').waitFor();
    await page.goForward();
    await tab(page, "teeth").locator('xpath=self::*[@aria-current="true"]').waitFor();
    await page.goto(`${dailyUrl(A2, MON)}&act=missing`);
    await waitState(page, "ready");
    await page.locator("[data-activity-unavailable]").waitFor();
    assert.equal(await page.locator("[data-start-round]").count(), 0);
    assert.equal(await page.locator('[data-activity-tab][aria-current="true"]').count(), 0);
    await page.goto(`${dailyUrl(A2, "2026-11-14")}&act=default:milk`);
    await waitState(page, "ready");
    await page.locator("[data-activity-unavailable]").waitFor();
    assert.equal(await page.locator("[data-start-round]").count(), 0);
  });

  await step("14A: ห้องเรียนส่งวันและกิจกรรมเดิมไปบันทึกหลัก โดยไม่เขียนข้อมูลเก่า", async () => {
    const page = await newPage(browser, A);
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}`);
    await page.getByRole("tab", { name: "ตาราง", exact: true }).click(); // PHASE-1: แท็บมุมมอง ตาราง/ผังห้อง/โหมดฉาย
    await page.locator("[data-daily-check-entry]").waitFor();
    await page.locator('input[type="date"]').first().fill("");
    await page.locator("[data-invalid-daily-date]").waitFor();
    assert.equal(await page.locator("[data-daily-check-entry]").count(), 0);
    await page.locator('input[type="date"]').first().fill(MON);
    await page.getByRole("button", { name: "ดื่มนม", exact: true }).first().click();
    await page.waitForURL(u => u.pathname === "/dashboard/classroom/daily" && u.searchParams.get("room") === A1);
    await waitState(page, "ready");
    assert.equal(new URL(page.url()).searchParams.get("date"), MON);
    assert.equal(await tab(page, "milk").getAttribute("aria-current"), "true");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "14A-daily-entry.png"), fullPage: true });
    await page.goBack();
    await page.locator("[data-daily-check-entry]").waitFor();
    assert.equal(await page.getByLabel("วันที่บันทึก", { exact: true }).inputValue(), MON);
    await page.reload();
    await page.locator("[data-daily-check-entry]").waitFor();
    assert.equal(await page.getByLabel("วันที่บันทึก", { exact: true }).inputValue(), MON);
    await page.locator("[data-legacy-classroom-table]").locator("..").screenshot({ path: path.join(OUTPUT_DIR, "14C-classroom-entry.png") });
  });

  await step("14C เมนูรายวิชา เข้าแถว กินข้าว แปรงฟัน เปิดบันทึกตรงกิจกรรม ส่วนออมเงินยังใช้ตารางเดิม", async () => {
    const page = await newPage(browser, A);
    for (const [label, activity] of [["รายวิชา", "class"], ["เข้าแถวเช้า", "assembly"], ["อาหารกลางวัน", "lunch"], ["แปรงฟัน", "teeth"]]) {
      await page.goto(`${BASE}/dashboard/classroom?room=${A1}&view=table`);
      await page.getByLabel("วันที่บันทึก", { exact: true }).fill(MON);
      await page.getByRole("button", { name: new RegExp(label) }).first().click();
      await page.waitForURL(u => u.pathname === "/dashboard/classroom/daily" && u.searchParams.get("room") === A1 && u.searchParams.get("date") === MON && u.searchParams.get("act") === `default:${activity}`);
      await waitState(page, "ready");
      assert.equal(await tab(page, activity).getAttribute("aria-current"), "true");
    }
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}&view=table`);
    await page.getByRole("button", { name: "ออมเงิน", exact: true }).click();
    await page.getByText(NAMES[1]).first().waitFor();
    assert.equal(new URL(page.url()).pathname, "/dashboard/classroom");
    assert.equal(await page.locator("[data-legacy-classroom-table]").count(), 0);
  });

  await step("14C สรุป LINE ตารางเดิมแยกขาดเข้าแถวและยังไม่เช็ค ไม่อนุมานจากเช็คชื่อ", async () => {
    const page = await newPage(browser, A);
    const date = "2026-11-23";
    await page.goto(`${BASE}/dashboard/classroom?room=${A1}&date=${date}`);
    await page.locator("[data-daily-check-entry]").waitFor();
    await page.evaluate(({ room, date, id }) => {
      localStorage.setItem(`classroom_assessments_${room}_${date}`, JSON.stringify({ [id]: { assembly: "absent" } }));
    }, { room: A1, date, id: sid(2) });
    await page.reload();
    await page.locator("[data-daily-check-entry]").waitFor();
    await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async writeText(text) { document.body.dataset.copiedSummary = text; }
    } }) && true`);
    await page.getByRole("button", { name: "ส่งสรุปยอดเข้า LINE · ตารางเดิม" }).click(); // PHASE-1: อยู่ในแผงเครื่องมือห้องนี้
    await page.waitForFunction(() => !!document.body.dataset.copiedSummary);
    const summary = await page.locator("body").getAttribute("data-copied-summary");
    assert.match(summary!, /ตารางเดิม/);
    assert.match(summary!, /มา: 0 คน/);
    assert.match(summary!, /ขาด \(1 คน\)/);
    const total = Number(summary!.match(/ทั้งหมด: (\d+) คน/)![1]);
    assert.ok(total > 1);
    assert.ok(summary!.includes(`ยังไม่เช็ค: ${total - 1} คน`));
  });

  await step("14B ครูตรวจร่องรอยขาดแต่ติ๊กกินข้าว สร้างร่างเฉพาะวันที่เลือกและนำเข้าซ้ำไม่ได้", async () => {
    const page = await newPage(browser, A, true);
    const date = "2026-11-23";
    await open(page, A1, date);
    await page.evaluate(({ room, date, student }) => {
      localStorage.setItem(`classroom_attendance_${room}_${date}`, JSON.stringify({ [student]: "absent" }));
      localStorage.setItem(`classroom_routines_${room}_${date}`, JSON.stringify({ [student]: { milk: true, lunch: true } }));
    }, { room: A1, date, student: sid(1) });
    const panel = page.locator("[data-legacy-review]");
    await panel.getByRole("button", { name: "ตรวจข้อมูลเก่าในเครื่อง" }).click();
    assert.match(await panel.innerText(), /เข้าเรียน: ขาด/);
    assert.match(await panel.innerText(), /กินข้าว: ติ๊กไว้/);
    await panel.getByRole("button", { name: "เทียบกับเช็คชื่อออนไลน์เดิม" }).click();
    await panel.locator("[data-online-comparison]").getByText("เดิมเช็คว่าขาด แต่ในเครื่องติ๊กอาหารกลางวันไว้").waitFor();
    await panel.scrollIntoViewIfNeeded();
    await panel.screenshot({ path: path.join(OUTPUT_DIR, "14B-legacy-review.png") });
    await panel.getByRole("button", { name: "สร้างร่างจากข้อมูลที่ตรวจแล้ว" }).click();
    await panel.getByText("สร้างร่างแล้ว", { exact: false }).waitFor();
    await tab(page, "class").click();
    await page.locator('[data-round-state="draft"]').waitFor();
    await tab(page, "lunch").click();
    await page.locator("[data-start-round]").waitFor();
    await page.reload();
    await waitState(page, "ready");
    await panel.getByRole("button", { name: "ตรวจข้อมูลเก่าในเครื่อง" }).click();
    await panel.getByText("นำเข้าข้อมูลชุดนี้แล้ว").waitFor();
    assert.equal(await panel.getByRole("button", { name: "สร้างร่างจากข้อมูลที่ตรวจแล้ว" }).count(), 0);
  });

  await step("ไม่มี runtime error ใหม่บนหน้าบันทึกประจำวัน และไม่มีการเขียน Supabase", async () => {
    const mine = pageErrors.filter((e) => e.startsWith("/dashboard/classroom/daily ::"));
    assert.deepEqual(mine, []);
    assert.equal(stub.writes.length, 0, "no Supabase writes (no dual-write)");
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
fs.writeFileSync(resultFile, JSON.stringify({ only: ONLY || null, results, blockedHosts: [...blocked], pageErrors, screenshots: shots }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`blocked external hosts: ${[...blocked].join(", ") || "(none)"} · results: ${path.relative(process.cwd(), resultFile)}`);
console.log(`SYSTEM-9 daily check E2E${ONLY ? " (filtered)" : ""}: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
