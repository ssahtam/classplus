// FREE-ACCESS E2E: ช่วงเปิดใช้ฟรี (src/lib/features.ts FREE_ACCESS=true)
// - ยังต้องล็อกอิน: guest เข้า /dashboard/** ถูกส่งไป /login
// - บัญชีที่ล็อกอินแล้ว (ไม่มีโค้ด VIP ในเครื่องเลย) ใช้ได้ทุกเครื่องมือ ไม่มีป้าย 🔒 / ไม่มีราคา
// - ปุ่มสนับสนุน → QR พร้อมเพย์ (สร้างในเครื่อง)
// next dev แยก (port 3124, .next-e2e/free) + Supabase stub (54424) · บล็อกทุก request นอก localhost
// Usage: npx tsx scripts/verify_free_access.mts
import { chromium, type BrowserContext } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3124;
const STUB_PORT = 54424;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUT = path.join(process.cwd(), "output", "free-access");
fs.mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000124", email: "free@test.local", token: "token-free", displayName: "ครูฟรี" };
const ROOM = "f1240000-0000-4000-8000-000000000124";
const stub = createSupabaseRosterStub([A], {
  classrooms: [{ id: ROOM, room_name: "SYN-ฟรี", subject_name: "SYN คณิต", user_id: A.id }],
  students: [{ id: "f1240000-0000-4000-8000-000000000001", classroom_id: ROOM, name: "SYN หนึ่ง", number: 1, points: 0 }],
  attendance: [],
});
const stubServer = await stub.startServer(STUB_PORT);
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
let next: ChildProcess | null = null;
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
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
      CLASSPLUS_E2E_DIST_DIR: ".next-e2e/free",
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
    results.push({ name, ok: false, error: String((e as Error).message).slice(0, 300) });
    console.log(`FAIL ${name}: ${(e as Error).message.slice(0, 300)}`);
  }
}

const browser = await chromium.launch();
const contexts: BrowserContext[] = [];
async function newPage(signedIn: boolean, viewport = { width: 1366, height: 900 }) {
  const context = await browser.newContext({ viewport, userAgent: UA });
  contexts.push(context);
  if (signedIn) await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(A), domain: "localhost", path: "/" }]);
  // ตั้งใจไม่ใส่โค้ด VIP / subscription ใด ๆ ในเครื่อง — ต้องปลดล็อกเพราะ FREE_ACCESS เท่านั้น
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
  page.on("console", (m) => {
    if (m.type() === "error" && /hydrat/i.test(m.text())) pageErrors.push(`${new URL(page.url()).pathname} :: ${m.text().slice(0, Number(process.env.FREE_ERR_LEN || 200))}`);
  });
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return page;
}

try {
  await startNext();

  await step("guest ยังต้องสมัคร: /dashboard/* ส่งไป /login", async () => {
    for (const p of ["/dashboard", "/dashboard/tools", "/dashboard/ai-lesson-plan", "/dashboard/features"]) {
      const res = await fetch(`${BASE}${p}`, { redirect: "manual", headers: { "user-agent": UA } });
      assert.ok([302, 303, 307, 308].includes(res.status), `${p} status ${res.status}`);
      assert.match(res.headers.get("location") || "", /\/login/, `${p} → ${res.headers.get("location")}`);
    }
  });

  await step("หน้าแรก: ใช้ฟรี ไม่มีตารางราคา + ปุ่มสนับสนุนเปิด QR", async () => {
    const page = await newPage(false);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const section = page.getByTestId("free-access-section");
    await section.waitFor();
    assert.equal(await page.getByText("PRO รายเดือน").count(), 0, "ยังมีแพ็กเกจขาย");
    assert.equal(await page.locator("nav[aria-label='เมนูหลัก'] a", { hasText: "ราคา" }).count(), 0, "ยังมีเมนูราคา");
    await section.screenshot({ path: path.join(OUT, "landing-free.png") });
    await page.getByTestId("landing-donate").click();
    await page.getByTestId("donate-qr").waitFor();
    await page.getByRole("button", { name: "59 บาท" }).click();
    assert.equal(await page.getByRole("button", { name: "59 บาท" }).getAttribute("aria-pressed"), "true");
    await page.getByTestId("donate-modal").screenshot({ path: path.join(OUT, "donate-modal.png") });
    await page.keyboard.press("Escape");
    assert.equal(await page.getByTestId("donate-modal").count(), 0, "Esc ไม่ปิดหน้าต่าง");
  });

  await step("ล็อกอินแล้ว ไม่มีโค้ด VIP: แถบข้างขึ้น ใช้ฟรี + ปุ่มสนับสนุน", async () => {
    const page = await newPage(true);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const donate = page.getByTestId("sidebar-donate");
    await donate.waitFor();
    assert.equal(await page.getByText("อัปเกรด PRO").count(), 0, "ยังมีปุ่มอัปเกรด");
    await page.getByText("ใช้ฟรี", { exact: true }).first().waitFor();
    await donate.click();
    await page.getByTestId("donate-qr").waitFor();
    await page.screenshot({ path: path.join(OUT, "dashboard-donate.png") });
  });

  await step("เมนูเครื่องมือ/เกม/เอกสาร ไม่มีป้าย 🔒 สิทธิ์ VIP", async () => {
    const page = await newPage(true);
    for (const p of ["/dashboard/tools", "/dashboard/games", "/dashboard/documents"]) {
      await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded" });
      await page.locator("main").first().waitFor();
      await page.waitForTimeout(1500);
      assert.equal(await page.getByText("สิทธิ์ VIP").count(), 0, `${p} ยังมีป้ายล็อก`);
    }
    await page.screenshot({ path: path.join(OUT, "documents-unlocked.png") });
    const hyd = pageErrors.filter((e) => /hydrat/i.test(e));
    assert.deepEqual(hyd, [], "hydration mismatch");
  });

  await step("หน้าแพ็กเกจ → แจ้งใช้ฟรีทุกฟีเจอร์ ไม่ขาย", async () => {
    const page = await newPage(true);
    await page.goto(`${BASE}/dashboard/features`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("features-free-notice").first().waitFor();
    assert.equal(await page.getByText("PRO ตลอดชีพ").count(), 0);
    await page.screenshot({ path: path.join(OUT, "features-free.png") });
  });

  await step("เครื่องมือที่เคยล็อก (รายงาน, แผน AI, งานมอบหมาย) เปิดได้ ไม่ขึ้นหน้าขอโค้ด", async () => {
    const page = await newPage(true);
    for (const p of ["/dashboard/reports", "/dashboard/ai-lesson-plan", "/dashboard/assignments"]) {
      await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded" });
      await page.locator("main").first().waitFor();
      await page.waitForTimeout(2000);
      const lock = await page.getByText(/กรอกรหัสโค้ด|กรอกโค้ดสิทธิ์|ใช้สิทธิ์ Class\+ PRO|ยังไม่ได้เปิดใช้งานสิทธิ์/).count();
      assert.equal(lock, 0, `${p} ยังขึ้นหน้าล็อก`);
    }
  });

  await step("หน้าโปรไฟล์ไม่มีการ์ดสมัครแอดมินโรงเรียน 99 บ./ปี", async () => {
    const page = await newPage(true);
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: "domcontentloaded" });
    await page.locator("main").first().waitFor();
    await page.waitForTimeout(2500);
    assert.equal(await page.getByText(/สมัครบัญชีแอดมินโรงเรียน|สมัครแอดมินโรงเรียน|99 บาท \/ ปี/).count(), 0, "ยังมีการ์ดขายบัญชีแอดมินโรงเรียน");
    await page.screenshot({ path: path.join(OUT, "profile-no-admin-card.png"), fullPage: true });
  });

  await step("มือถือ: หน้าต่าง QR ไม่ล้นจอ", async () => {
    const page = await newPage(false, { width: 375, height: 812 });
    await page.goto(`${BASE}/#pricing`, { waitUntil: "networkidle" });
    await page.getByTestId("landing-donate").click();
    const box = await page.getByTestId("donate-modal").boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 375, `modal ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(OUT, "donate-mobile.png") });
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
