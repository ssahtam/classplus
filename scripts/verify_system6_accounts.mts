// SYSTEM-6 / B5A Browser E2E: งานมอบหมาย + สมุดคะแนน แยกบัญชีครบวงจร (ข้อมูลสังเคราะห์)
// - next dev แยก (port 3105, distDir .next-e2e/system6) + Supabase stub ในเครื่อง (port 54392, จำลอง RLS, ปฏิเสธการเขียน)
// - browser บล็อกทุก request นอก localhost:3105 และ stub → ไม่มี Live Supabase / AI / ชำระเงิน
// - ไม่ใช่การยืนยัน Live RLS
// Usage: npx tsx scripts/verify_system6_accounts.mts   (SYSTEM6_ONLY=<ข้อความในชื่อขั้น> เพื่อรันบางขั้น)
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3105;
const STUB_PORT = 54392;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "system6-accounts");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const ONLY = process.env.SYSTEM6_ONLY || "";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000061", email: "a6@test.local", token: "token-a6", displayName: "ครูเอ" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000062", email: "b6@test.local", token: "token-b6", displayName: "ครูบี" };
const A1 = "a6100000-0000-4000-8000-0000000006a1";
const A3 = "a6300000-0000-4000-8000-0000000006a3";
const B1 = "b6100000-0000-4000-8000-0000000006b1";
const sid = (n: number) => `56${String(n).padStart(6, "0")}-0000-4000-8000-000000000006`;
const SA1 = sid(1);
const SA2 = sid(2);
const SB1 = sid(9);
const NAME_A1 = "SYN เอหนึ่ง";
const NAME_A2 = "SYN เอสอง";
const NAME_B1 = "SYN บีหนึ่ง";
const PAGED = ["SYN หน้าหนึ่ง", "SYN หน้าสอง", "SYN หน้าสาม"];

const stub = createSupabaseRosterStub([A, B], {
  classrooms: [
    { id: A1, room_name: "SYN-A1", subject_name: "SYN คณิต", user_id: A.id },
    { id: A3, room_name: "SYN-A3-หลายหน้า", subject_name: "SYN วิทย์", user_id: A.id },
    { id: B1, room_name: "SYN-B1", subject_name: "SYN ของครูบี", user_id: B.id },
  ],
  students: [
    { id: SA1, classroom_id: A1, name: NAME_A1, number: 1, points: 0 },
    { id: SA2, classroom_id: A1, name: NAME_A2, number: 2, points: 0 },
    { id: SB1, classroom_id: B1, name: NAME_B1, number: 1, points: 0 },
    ...PAGED.map((name, i) => ({ id: sid(20 + i), classroom_id: A3, name, number: i + 1, points: 0 })),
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

const acctKey = (user: StubUser, name: string) => `classplus:acct:${user.id}:${name}`;
const cookieFor = (user: StubUser) => ({ name: "sb-127-auth-token", value: stubSessionCookieValue(user), domain: "localhost", path: "/" });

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
    CLASSPLUS_E2E_DIST_DIR: ".next-e2e/system6",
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

async function newPage(browser: Browser, user: StubUser | null, seed: Record<string, string> = {}) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  });
  contexts.push(context);
  if (user) await context.addCookies([cookieFor(user)]);
  await context.addInitScript((seedData) => {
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
    if (!sessionStorage.getItem("__seeded6")) {
      for (const [k, v] of Object.entries(seedData)) localStorage.setItem(k, v);
      sessionStorage.setItem("__seeded6", "1");
    }
  }, seed);
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    blocked.add(new URL(url).host);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${new URL(page.url()).pathname} :: ${e.message.slice(0, 140)}`));
  page.on("dialog", (d) => void d.dismiss());
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(240_000);
  return { context, page };
}

async function step(name: string, fn: () => Promise<void>) {
  if (ONLY && !name.includes(ONLY)) return;
  const reset = () => {
    stub.state.options.failTables = undefined;
    stub.state.options.delayFor = undefined;
    stub.state.options.maxRows = undefined;
    stub.state.options.failWhen = undefined;
    stub.state.options.failAuth = undefined;
  };
  reset();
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
    reset();
  }
}

const bodyText = (page: Page) => page.locator("main").first().innerText();
const getLocal = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const accountKeys = (page: Page) =>
  page.evaluate(() => {
    const out: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith("classplus:acct:") || k.startsWith("gradebook_") || k === "teacher_hub_assignments_v2") out[k] = localStorage.getItem(k)!;
    }
    return out;
  });
const waitSelect = (page: Page, id: string) =>
  page.waitForFunction((v) => (document.querySelector("[data-room-select]") as HTMLSelectElement | null)?.value === v, id, { timeout: 240_000 });

async function switchAccount(page: Page, user: StubUser, mode: "reload" | "refresh") {
  await page.context().addCookies([cookieFor(user)]);
  if (mode === "reload") await page.reload({ waitUntil: "domcontentloaded" });
  else await page.evaluate(() => (window as unknown as { nd: { router: { refresh(): void } } }).nd.router.refresh());
}

async function createAssignment(page: Page, title: string) {
  await page.getByRole("button", { name: /มอบหมายงานใหม่/ }).first().click();
  await page.getByPlaceholder("เช่น ใบงานที่ 3: ระบบย่อยอาหาร, แบบฝึกหัดบทที่ 2...").fill(title);
  await page.getByRole("button", { name: "สร้างงานมอบหมาย" }).click();
  await page.getByText(title).first().waitFor({ state: "visible" });
}

// ช่องคะแนนในโต๊ะตรวจงานเรียงตามเลขที่ (นักเรียนคนที่ index)
const ROW_INDEX: Record<string, number> = { [NAME_A1]: 0, [NAME_A2]: 1, [NAME_B1]: 0 };
const gradeInput = (page: Page, studentName: string) => page.locator('input[type="number"][placeholder="0"]').nth(ROW_INDEX[studentName]);

function readAssignments(raw: string | null): Array<{ id: string; title: string; classroomId: string; submissions: Record<string, { score: number | null }> }> {
  return raw ? JSON.parse(raw) : [];
}

async function gradebookCells(page: Page, studentName: string) {
  return page
    .locator("tbody tr")
    .filter({ hasText: studentName })
    .first()
    .locator('input[type="number"][max]')
    .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
}

async function waitGradebook(page: Page, roomId: string, studentName: string) {
  await waitSelect(page, roomId);
  await page.getByText(studentName).first().waitFor({ state: "visible", timeout: 240_000 });
  await page.waitForTimeout(1200);
}

async function api(method: "GET" | "POST", user: StubUser | null, query: string, body?: unknown) {
  const res = await fetch(`${BASE}/api/gradebook${query}`, {
    method,
    headers: {
      ...(user ? { Cookie: `sb-127-auth-token=${cookieFor(user).value}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

try {
  await startNext();
  const browser = await chromium.launch();
  let taskAId = "";

  await step("A สร้างงาน/กรอกคะแนน (0 คงเป็น 0, ว่างคง null) → reload และซิงค์สองหน้า (งาน↔ปพ.5) ยังคงเดิม", async () => {
    const { page } = await newPage(browser, A);
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await page.getByText("(2 คน)").first().waitFor({ state: "visible", timeout: 240_000 });
    assert.ok(!(await bodyText(page)).includes("ใบงานที่ 1: ตรรกะ"), "new real account must not be seeded with sample assignments");
    await createAssignment(page, "SYN-A-TASK");
    await gradeInput(page, NAME_A1).fill("0");
    await page.waitForTimeout(800);
    let own = readAssignments(await getLocal(page, acctKey(A, "assignments.v1")));
    const task = own.find((t) => t.title === "SYN-A-TASK");
    assert.ok(task, "assignment saved in A's account");
    taskAId = task!.id;
    assert.equal(task!.classroomId, A1);
    assert.equal(task!.submissions[SA1]?.score, 0, "0 stays 0");
    assert.equal(task!.submissions[SA2], undefined, "untouched student stays ungraded");
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await page.getByText("SYN-A-TASK").first().waitFor({ state: "visible", timeout: 120_000 });
    assert.equal(await gradeInput(page, NAME_A1).inputValue(), "0");
    assert.equal(await gradeInput(page, NAME_A2).inputValue(), "");

    // ซิงค์เข้า ปพ.5 จากสมุดคะแนน (อ่านงานของบัญชีนี้)
    await page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitGradebook(page, A1, NAME_A1);
    await page.getByRole("button", { name: /ดึงคะแนนจากการบ้าน/ }).click();
    await page.getByRole("button", { name: /นำเข้าคะแนน/ }).first().click();
    await page.getByText(/นำเข้าคะแนนของ "SYN-A-TASK"/).first().waitFor({ state: "visible" });
    const scores = JSON.parse((await getLocal(page, acctKey(A, `gradebook.scores.v1:${A1}`))) || "{}");
    assert.deepEqual(scores[SA1], { [taskAId]: 0 }, "0 synced as 0");
    assert.equal(scores[SA2], undefined, "null not synced");
    await page.keyboard.press("Escape");
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitGradebook(page, A1, NAME_A1);
    // กรอกคะแนน 7 ให้นักเรียนคนที่สองในช่องแรก → reload คงเดิม
    const first = page.locator("tbody tr").filter({ hasText: NAME_A2 }).first().locator('input[type="number"][max]').first();
    await first.fill("7");
    await first.blur();
    await page.waitForTimeout(1500);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitGradebook(page, A1, NAME_A2);
    const a2Cells = await gradebookCells(page, NAME_A2);
    assert.equal(a2Cells[0], "7");
    const a1Cells = await gradebookCells(page, NAME_A1);
    assert.ok(a1Cells.includes("0"), `A1 row keeps 0: ${a1Cells.join(",")}`);
    assert.equal(await page.locator('[data-server-sync="unsynced"]').count(), 0, "server sync accepted (owner checked)");
    assert.equal(await page.locator('[data-storage-state="error"]').count(), 0);
    own = readAssignments(await getLocal(page, acctKey(A, "assignments.v1")));
    assert.equal(own.length, 1);
    const keys = await accountKeys(page);
    assert.ok(!("teacher_hub_assignments_v2" in keys) && !(`gradebook_scores_${A1}` in keys), "no global keys written");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "a-gradebook-after-sync.png") });
  });

  await step("สลับ B บนเครื่องเดิม → ไม่เห็นข้อมูล A; B บันทึกแล้วกลับ A ข้อมูลทั้งสองไม่ทับกัน", async () => {
    const page = contexts.at(-1)!.pages().at(-1)!;
    await page.goto(`${BASE}/dashboard/assignments`, { waitUntil: "domcontentloaded" });
    await switchAccount(page, B, "reload");
    await waitSelect(page, B1);
    await page.getByText("(1 คน)").first().waitFor({ state: "visible", timeout: 240_000 });
    let text = await bodyText(page);
    for (const leak of ["SYN-A-TASK", "SYN-A1", NAME_A1]) assert.ok(!text.includes(leak), `A data visible to B: ${leak}`);
    await createAssignment(page, "SYN-B-TASK");
    await gradeInput(page, NAME_B1).fill("5");
    await page.waitForTimeout(800);
    await page.goto(`${BASE}/dashboard/gradebook`, { waitUntil: "domcontentloaded" });
    await waitGradebook(page, B1, NAME_B1);
    text = await bodyText(page);
    assert.ok(!text.includes(NAME_A1) && !text.includes("SYN-A-TASK"));
    const bCell = page.locator("tbody tr").filter({ hasText: NAME_B1 }).first().locator('input[type="number"][max]').first();
    await bCell.fill("3");
    await bCell.blur();
    await page.waitForTimeout(1200);

    await switchAccount(page, A, "reload");
    await page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitGradebook(page, A1, NAME_A2);
    assert.equal((await gradebookCells(page, NAME_A2))[0], "7", "A's score intact after B saved");
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await page.getByText("SYN-A-TASK").first().waitFor({ state: "visible", timeout: 120_000 });
    assert.ok(!(await bodyText(page)).includes("SYN-B-TASK"));
    const a = readAssignments(await getLocal(page, acctKey(A, "assignments.v1")));
    const b = readAssignments(await getLocal(page, acctKey(B, "assignments.v1")));
    assert.deepEqual(a.map((t) => t.title), ["SYN-A-TASK"]);
    assert.deepEqual(b.map((t) => t.title), ["SYN-B-TASK"]);
    assert.equal(b[0].submissions[SB1]?.score, 5);
    const bScores = JSON.parse((await getLocal(page, acctKey(B, `gradebook.scores.v1:${B1}`))) || "{}");
    assert.equal(bScores[SB1]?.a1, 3);
    assert.equal(await getLocal(page, acctKey(B, `gradebook.scores.v1:${A1}`)), null);
  });

  await step("เปลี่ยนบัญชีระหว่างรอคำขอ (router.refresh ไม่ reload หน้า) → ผลเก่าไม่แสดงและไม่เขียนลงบัญชีใหม่", async () => {
    const page = contexts.at(-1)!.pages().at(-1)!;
    // สมุดคะแนน: รายชื่อ A1 ช้า 3 วิ แล้วเปลี่ยนเป็น B ในหน้าเดิม
    stub.state.options.delayFor = (table, query) => (table === "students" && query.includes(A1) ? 3000 : 0);
    await page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await switchAccount(page, B, "refresh");
    await page.waitForTimeout(4500);
    let text = await bodyText(page);
    assert.ok(!text.includes(NAME_A1) && !text.includes(NAME_A2), "A roster shown after switching to B");
    assert.notEqual(await page.locator("[data-room-select]").inputValue().catch(() => ""), A1, "A's room still selected for B");
    await page.locator('[data-room-state="forbidden"]').first().waitFor({ state: "visible", timeout: 60_000 }); // ?room=A1 สำหรับ B
    assert.equal(await getLocal(page, acctKey(B, `gradebook.scores.v1:${A1}`)), null);
    assert.equal(await getLocal(page, acctKey(B, `gradebook.assignments.v1:${A1}`)), null);
    stub.state.options.delayFor = undefined;

    // งานมอบหมาย: รายการของ A อยู่ใน state แล้วเปลี่ยนเป็น B → ห้ามบันทึกรายการ A ลงบัญชี B
    await switchAccount(page, A, "reload");
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await page.getByText("SYN-A-TASK").first().waitFor({ state: "visible", timeout: 240_000 });
    await switchAccount(page, B, "refresh");
    await page.locator('[data-room-state="forbidden"]').first().waitFor({ state: "visible", timeout: 60_000 });
    await page.waitForTimeout(3500);
    text = await bodyText(page);
    assert.ok(!text.includes("SYN-A-TASK"), "A assignment visible after switching");
    const b = readAssignments(await getLocal(page, acctKey(B, "assignments.v1")));
    assert.deepEqual(b.map((t) => t.title), ["SYN-B-TASK"], "A's list written into B");
    const a = readAssignments(await getLocal(page, acctKey(A, "assignments.v1")));
    assert.deepEqual(a.map((t) => t.title), ["SYN-A-TASK"]);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "switch-mid-request.png") });
  });

  await step("URL/ค่าจำห้องของอีกบัญชี → ถูกบล็อก (forbidden) ไม่เลือกห้องแทน", async () => {
    const { page } = await newPage(browser, B, { [acctKey(B, "room.active.v1")]: JSON.stringify({ id: A1 }) });
    await page.goto(`${BASE}/dashboard/gradebook`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-room-state="forbidden"]').first().waitFor({ state: "visible", timeout: 240_000 });
    assert.equal(await page.locator("[data-room-select]").inputValue(), "");
    for (const url of [`/dashboard/gradebook?room=${A1}`, `/dashboard/assignments?room=${A1}`]) {
      await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
      await page.locator('[data-room-state="forbidden"]').first().waitFor({ state: "visible", timeout: 240_000 });
      const text = await bodyText(page);
      assert.ok(!text.includes(NAME_A1) && !text.includes("SYN-A1"), `${url} leaked A`);
    }
  });

  await step("API ตรง: ไม่มี session/ห้องต่างบัญชี/รหัสนอกห้อง/ตรวจไม่ได้ → ปฏิเสธ แยกสถานะ ไม่อ่านหรือเขียนข้ามบัญชี", async () => {
    const valid = { classId: A1, assignments: [{ id: "a1", title: "SYN", category: "homework", maxScore: 10, weight: 10 }], scores: { [SA1]: { a1: 0 }, [SA2]: { a1: null } } };
    const ok = await api("POST", A, "", valid);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body?.persistence, "server-memory");
    const before = await api("GET", A, `?classId=${A1}`);
    assert.equal(before.status, 200);
    assert.deepEqual((before.body?.data as { scores: unknown }).scores, valid.scores, "0 and null round-trip");

    const anon = await api("GET", null, `?classId=${A1}`);
    assert.equal(anon.status, 401);
    assert.equal(anon.body?.status, "unauthenticated");
    assert.equal(anon.body?.data, undefined);
    assert.equal((await api("POST", null, "", valid)).status, 401);

    const crossGet = await api("GET", B, `?classId=${A1}`);
    assert.equal(crossGet.status, 403);
    assert.equal(crossGet.body?.status, "forbidden");
    assert.equal(crossGet.body?.data, undefined, "no memory data returned");
    const crossPost = await api("POST", B, "", { ...valid, scores: { [SA1]: { a1: 10 } } });
    assert.equal(crossPost.status, 403);
    const forged = await api("POST", B, "", { ...valid, userId: A.id, scores: { [SA1]: { a1: 10 } } });
    assert.equal(forged.status, 403, "client userId is not evidence");
    assert.equal((await api("GET", B, `?classId=not-a-room`)).status, 403);

    const foreignStudent = await api("POST", A, "", { ...valid, scores: { [SB1]: { a1: 9 } } });
    assert.equal(foreignStudent.status, 400);
    assert.deepEqual(foreignStudent.body?.invalidStudentIds, [SB1]);
    const foreignAssignment = await api("POST", A, "", { ...valid, scores: { [SA1]: { zz: 9 } } });
    assert.equal(foreignAssignment.status, 400);

    stub.state.options.failAuth = true;
    const authDown = await api("GET", A, `?classId=${A1}`);
    assert.equal(authDown.status, 503);
    assert.equal(authDown.body?.status, "error");
    stub.state.options.failAuth = undefined;
    stub.state.options.failTables = new Set(["classrooms"]);
    const roomDown = await api("GET", A, `?classId=${A1}`);
    assert.equal(roomDown.status, 503);
    assert.equal(roomDown.body?.data, undefined, "error never falls back to memory");
    stub.state.options.failTables = new Set(["assignments"]);
    assert.equal((await api("GET", A, `?classId=${A1}`)).status, 503, "db read error ≠ memory");
    stub.state.options.failTables = undefined;

    const after = await api("GET", A, `?classId=${A1}`);
    assert.deepEqual((after.body?.data as { scores: unknown }).scores, valid.scores, "A's data unchanged by rejected writes");
    const bOwn = await api("GET", B, `?classId=${B1}`);
    assert.equal(bOwn.status, 200);
    assert.ok(!JSON.stringify(bOwn.body).includes(SA1), "B's namespace has no A data");
  });

  await step("ข้อมูลเก่า (legacy-unowned): ไม่ปรากฏจนยืนยัน · ยกเลิกไม่เปลี่ยน · ยืนยันแล้วเข้าเฉพาะบัญชีที่เลือก · ต้นฉบับยังอยู่ · กันซ้ำ", async () => {
    const legacyAssignments = JSON.stringify([
      { id: "legacy-task-a1", title: "SYN LEGACY TASK", description: "", classroomId: A1, roomName: "SYN-A1", subjectName: "", category: "homework", dueDate: "2026-10-01", dueTime: "16:00", maxScore: 10, createdAt: "2026-10-01", submissions: { [SA1]: { status: "on_time", score: 0 } } },
      { id: "legacy-task-b1", title: "SYN LEGACY B", description: "", classroomId: B1, roomName: "SYN-B1", subjectName: "", category: "homework", dueDate: "2026-10-01", dueTime: "16:00", maxScore: 10, createdAt: "2026-10-01", submissions: {} },
    ]);
    const legacyScores = JSON.stringify({ [SA1]: { a1: 0, a2: null }, "ghost-student": { a1: 9 } });
    const seed = { teacher_hub_assignments_v2: legacyAssignments, [`gradebook_scores_${A1}`]: legacyScores };
    const { page } = await newPage(browser, A, seed);
    await page.goto(`${BASE}/dashboard/assignments?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, A1);
    await page.locator("[data-legacy-banner]").waitFor({ state: "visible", timeout: 240_000 });
    assert.ok(!(await bodyText(page)).includes("SYN LEGACY TASK"), "legacy shown before confirmation");
    const snapshot = await accountKeys(page);

    await page.locator("[data-legacy-open]").click();
    await page.locator("[data-legacy-entry]").first().waitFor({ state: "visible" });
    const statuses = await page.locator("[data-legacy-entry]").evaluateAll((els) =>
      els.map((e) => `${e.getAttribute("data-legacy-entry")}:${e.getAttribute("data-legacy-room")}:${e.getAttribute("data-status")}`).sort()
    );
    assert.deepEqual(statuses, [`assignment:${A1}:importable`, `assignment:${B1}:not-owned`, `gradebook:${A1}:importable`].sort());
    assert.ok((await page.locator("[data-legacy-preview]").innerText()).includes("ที่มายังไม่ยืนยัน"));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "legacy-preview.png") });
    await page.locator("[data-legacy-cancel]").click();
    assert.deepEqual(await accountKeys(page), snapshot, "cancel changed storage");

    await page.locator("[data-legacy-open]").click();
    await page.locator(`[data-legacy-entry][data-status="importable"] input[type="checkbox"]`).first().waitFor({ state: "visible" });
    for (const box of await page.locator(`[data-legacy-entry][data-status="importable"] input[type="checkbox"]`).all()) await box.check();
    assert.equal(await page.locator(`[data-legacy-entry][data-status="not-owned"] input[type="checkbox"]`).isDisabled(), true);
    await page.locator("[data-legacy-confirm]").click();
    await page.locator("[data-legacy-result]").waitFor({ state: "visible" });
    await page.getByText("SYN LEGACY TASK").first().waitFor({ state: "visible" });
    assert.equal(await getLocal(page, "teacher_hub_assignments_v2"), legacyAssignments, "legacy original changed");
    assert.equal(await getLocal(page, `gradebook_scores_${A1}`), legacyScores, "legacy original changed");
    const statusesAfter = await page.locator("[data-legacy-entry]").evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    assert.equal(statusesAfter.filter((s) => s === "already-imported").length, 2, "duplicate import possible");
    assert.equal(await page.locator("[data-legacy-confirm]").isDisabled(), true);

    await page.goto(`${BASE}/dashboard/gradebook?room=${A1}`, { waitUntil: "domcontentloaded" });
    await waitGradebook(page, A1, NAME_A1);
    await page.locator("[data-score-provenance]").waitFor({ state: "visible" });
    const cells = await gradebookCells(page, NAME_A1);
    assert.equal(cells[0], "0", "legacy 0 kept as 0");
    assert.equal(cells[1], "", "legacy null kept empty");
    assert.ok(!(await bodyText(page)).includes("ghost-student"));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "legacy-imported-gradebook.png") });

    // บัญชี B บนเครื่องเดียวกัน: ไม่เห็นสิ่งที่ A รับเข้า; legacy ของห้อง A1 รับเข้า B ไม่ได้
    await switchAccount(page, B, "reload");
    await page.goto(`${BASE}/dashboard/assignments`, { waitUntil: "domcontentloaded" });
    await waitSelect(page, B1);
    assert.ok(!(await bodyText(page)).includes("SYN LEGACY TASK"));
    await page.locator("[data-legacy-open]").click();
    await page.locator("[data-legacy-entry]").first().waitFor({ state: "visible" });
    const bStatuses = await page.locator("[data-legacy-entry]").evaluateAll((els) =>
      els.map((e) => `${e.getAttribute("data-legacy-room")}:${e.getAttribute("data-status")}`).sort()
    );
    assert.deepEqual(bStatuses, [`${A1}:not-owned`, `${A1}:not-owned`, `${B1}:importable`].sort());
    assert.equal(await getLocal(page, acctKey(B, "assignments.v1")), null, "B received A's import");
  });

  await step("รายชื่อหลายหน้าครบ; หน้าถัดไปล้ม → error ไม่ใช้ผลบางส่วน (สมุดคะแนน/งานมอบหมาย)", async () => {
    const { page } = await newPage(browser, A);
    stub.state.options.maxRows = 2;
    await page.goto(`${BASE}/dashboard/gradebook?room=${A3}`, { waitUntil: "domcontentloaded" });
    await waitGradebook(page, A3, PAGED[2]);
    for (const name of PAGED) assert.ok((await bodyText(page)).includes(name), `missing ${name}`);
    await page.goto(`${BASE}/dashboard/assignments?room=${A3}`, { waitUntil: "domcontentloaded" });
    await page.getByText("(3 คน)").first().waitFor({ state: "visible", timeout: 240_000 });

    stub.state.options.failWhen = (table, query) => table === "students" && /offset=[1-9]/.test(query);
    await page.goto(`${BASE}/dashboard/gradebook?room=${A3}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-student-state="error"]').first().waitFor({ state: "visible", timeout: 240_000 });
    let text = await bodyText(page);
    for (const name of PAGED) assert.ok(!text.includes(name), `partial roster shown: ${name}`);
    await page.goto(`${BASE}/dashboard/assignments?room=${A3}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-student-state="error"]').first().waitFor({ state: "visible", timeout: 240_000 });
    text = await bodyText(page);
    assert.ok(!text.includes("(2 คน)") && !text.includes("(3 คน)"), "partial count shown");
  });

  // ─── SYSTEM-6A ───
  const XA3 = "a5a30000-0000-4000-8000-0000000006a3"; // งาน DB ของห้อง A3 (บัญชี A)
  const XB1 = "b5b10000-0000-4000-8000-0000000006b1"; // งาน DB ของห้อง B1 (บัญชี B)
  const withDbGradebook = async (fn: () => Promise<void>) => {
    const d = stub.state.data;
    const saved = { assignments: d.assignments, student_scores: d.student_scores };
    d.assignments = [
      { id: XA3, classroom_id: A3, title: "SYN DB A3", category: "quiz", max_score: 10, weight: 10 },
      { id: XB1, classroom_id: B1, title: "SYN DB ของครูบี", category: "quiz", max_score: 10, weight: 10 },
    ];
    d.student_scores = [
      { id: "c6a00000-0000-4000-8000-000000000001", assignment_id: XA3, student_id: sid(20), score: 0 },
      { id: "c6a00000-0000-4000-8000-000000000002", assignment_id: XA3, student_id: sid(21), score: 7 },
      { id: "c6a00000-0000-4000-8000-000000000003", assignment_id: XA3, student_id: sid(22), score: null },
    ];
    try {
      await fn();
    } finally {
      d.assignments = saved.assignments;
      d.student_scores = saved.student_scores;
    }
  };

  await step("6A API: UUID งานห้องอื่น (บัญชีเดียวกัน/บัญชีอื่น/ไม่มีอยู่) ใน payload ห้อง A1 → 400 ก่อน mutation, memory และแถว B ไม่เปลี่ยน", () =>
    withDbGradebook(async () => {
      const base = { classId: A1, assignments: [{ id: "a1", title: "SYN", category: "homework", maxScore: 10, weight: 10 }], scores: { [SA1]: { a1: 0 }, [SA2]: { a1: null } } };
      assert.equal((await api("POST", A, "", base)).status, 200);
      const before = await api("GET", A, `?classId=${A1}`);
      const writesBefore = stub.writes.length;
      const xb1Row = JSON.stringify(stub.state.data.assignments!.find((a) => a.id === XB1));
      for (const foreign of [XA3, XB1, "d6a00000-0000-4000-8000-00000000dead"]) {
        const res = await api("POST", A, "", {
          ...base,
          assignments: [...base.assignments, { id: foreign, title: "ย้ายมา", category: "quiz", maxScore: 99, weight: 99 }],
          scores: { [SA1]: { a1: 5, [foreign]: 9 } },
        });
        assert.equal(res.status, 400, `${foreign}: ${JSON.stringify(res.body)}`);
        assert.deepEqual(res.body?.invalidAssignmentIds, [foreign]);
      }
      stub.state.options.failTables = new Set(["assignments"]);
      const dbDown = await api("POST", A, "", { ...base, assignments: [...base.assignments, { id: XA3, title: "x", category: "quiz", maxScore: 1, weight: 1 }], scores: {} });
      assert.equal(dbDown.status, 503, "DB check failure is an error, not memory");
      stub.state.options.failTables = undefined;
      assert.equal(stub.writes.length, writesBefore, "no mutation call for rejected payloads");
      const after = await api("GET", A, `?classId=${A1}`);
      assert.deepEqual((after.body?.data as { scores: unknown }).scores, (before.body?.data as { scores: unknown }).scores, "A1 memory unchanged");
      assert.equal(JSON.stringify(stub.state.data.assignments!.find((a) => a.id === XB1)), xb1Row, "B row unchanged");
      const bView = await api("GET", B, `?classId=${B1}`);
      assert.equal(bView.status, 200);
      assert.deepEqual((bView.body?.data as { assignments: Array<{ id: string; title: string }> }).assignments.map((a) => [a.id, a.title]), [[XB1, "SYN DB ของครูบี"]]);
    })
  );

  await step("6A API: GET db-max-rows=2 กับ 3 แถวคะแนน → ครบ 3; หน้าถัดไปล้ม → 503 ไม่มีผลบางส่วน", () =>
    withDbGradebook(async () => {
      stub.state.options.maxRows = 2;
      const full = await api("GET", A, `?classId=${A3}`);
      assert.equal(full.status, 200, JSON.stringify(full.body));
      assert.equal(full.body?.source, "supabase");
      assert.deepEqual((full.body?.data as { scores: unknown }).scores, { [sid(20)]: { [XA3]: 0 }, [sid(21)]: { [XA3]: 7 }, [sid(22)]: { [XA3]: null } });
      stub.state.options.failWhen = (table, query) => table === "student_scores" && /offset=[1-9]/.test(query);
      const broken = await api("GET", A, `?classId=${A3}`);
      assert.equal(broken.status, 503);
      assert.equal(broken.body?.data, undefined);
    })
  );

  await step("6A เกม: ปุ่มซิงค์ Live Quiz จริง (บัญชี + ห้องที่จำไว้) → แจ้งว่าผู้เล่นยังไม่ผูกรายชื่อ ไม่เขียนคะแนน ไม่รายงานสำเร็จ", async () => {
    const { page } = await newPage(browser, A, { [acctKey(A, "room.active.v1")]: JSON.stringify({ id: A1, name: "SYN-A1" }) });
    await page.goto(`${BASE}/dashboard/live-quiz`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /เปิดห้องเกม ได้รหัส PIN/ }).first().click({ timeout: 240_000 });
    await page.getByRole("button", { name: /เพิ่มบอทนักเรียน/ }).click();
    await page.getByRole("button", { name: /เริ่มเกมคำถามข้อที่ 1/ }).click();
    const syncBtn = page.getByTestId("game-sync-pp5");
    for (let i = 0; i < 80 && !(await syncBtn.isVisible()); i++) {
      const reveal = page.getByRole("button", { name: "เฉลยคำตอบ" });
      if (await reveal.isVisible()) await reveal.click();
      const nextBtn = page.getByRole("button", { name: /ข้อถัดไป|ดูโพเดียมแชมป์/ });
      if (await nextBtn.isVisible()) await nextBtn.click();
      await page.waitForTimeout(250);
    }
    const before = await accountKeys(page);
    await syncBtn.click();
    const status = page.getByTestId("game-sync-status");
    await status.filter({ hasText: /ยังไม่ได้ผูก/ }).waitFor({ state: "visible", timeout: 60_000 });
    const text = await status.innerText();
    assert.ok(!/บันทึกเข้า ปพ\.5 แล้ว|สำเร็จ/.test(text), `reported success: ${text}`);
    assert.ok(!/ต้องเข้าสู่ระบบ/.test(text), "caller lost account parameters");
    assert.deepEqual(await accountKeys(page), before, "no account data written");
  });

  await step("6A เกม: ปุ่มซิงค์ Thunder Racing จริงหลังจบรอบ 30 วินาที → แจ้งว่าผู้เล่นยังไม่ผูกรายชื่อ ไม่เขียนคะแนน ไม่รายงานสำเร็จ", async () => {
    const { page } = await newPage(browser, A, { [acctKey(A, "room.active.v1")]: JSON.stringify({ id: A1, name: "SYN-A1" }) });
    await page.goto(`${BASE}/dashboard/tools/racing`, { waitUntil: "domcontentloaded" });
    const short = page.getByRole("button", { name: /30 วินาที/ }).first();
    await short.waitFor({ state: "visible", timeout: 240_000 });
    await short.click();
    await page.getByRole("button", { name: /เริ่มการแข่งขัน!/ }).first().click();
    const syncBtn = page.getByTestId("game-sync-pp5");
    await syncBtn.waitFor({ state: "visible", timeout: 120_000 });
    const before = await accountKeys(page);
    await syncBtn.click();
    const status = page.getByTestId("game-sync-status");
    await status.filter({ hasText: /ยังไม่ได้ผูก/ }).waitFor({ state: "visible", timeout: 60_000 });
    const text = await status.innerText();
    assert.ok(!/บันทึกเข้า ปพ\.5 แล้ว|สำเร็จ/.test(text), `reported success: ${text}`);
    assert.ok(!/ต้องเข้าสู่ระบบ/.test(text), "caller lost account parameters");
    assert.deepEqual(await accountKeys(page), before, "no account data written");
  });

  await step("ไม่มีการเขียน Supabase และไม่มี runtime error ใหม่ในหน้าที่แก้", async () => {
    assert.equal(stub.writes.length, 0, JSON.stringify(stub.writes.slice(0, 3)));
    const mine = pageErrors.filter(
      (e) => /^\/dashboard\/gradebook ::/.test(e) || (/^\/dashboard\/assignments ::/.test(e) && !/Hydration failed/.test(e))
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

// SYSTEM-7: ผล full / filtered แยกไฟล์ตามเวลา ไม่เขียนทับหลักฐานกัน
fs.writeFileSync(
  path.join(OUTPUT_DIR, `${ONLY ? "results-filtered" : "results-full"}-${Date.now()}.json`),
  JSON.stringify({ only: ONLY || null, results, blockedHosts: [...blocked], pageErrors, writes: stub.writes.length }, null, 2)
);
const failed = results.filter((r) => !r.ok);
console.log(`\npage errors (all routes): ${pageErrors.length}`);
for (const e of [...new Set(pageErrors)]) console.log(`  - ${e}`);
console.log(`stub writes: ${stub.writes.length} · blocked external hosts: ${[...blocked].join(", ") || "(none)"}`);
console.log(`SYSTEM-6 accounts E2E: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
