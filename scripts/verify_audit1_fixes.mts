// AUDIT-1 verification: Critical + High fixes (C1, C2, H1–H6) on an isolated dev server
// - next dev port 3111 (distDir .next-audit/verify) + Supabase stub port 54411; never touches .env.local / live DB
// - API checks with Node fetch (anon / teacher / admin cookies) + browser checks for hook-order crashes
// ใช้: npx tsx scripts/verify_audit1_fixes.mts   (restores tsconfig.json on exit)
import { chromium } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PORT = 3111;
const STUB_PORT = 54411;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUT = process.env.AUDIT_OUT || path.join("output", "audit1-verify");
fs.mkdirSync(OUT, { recursive: true });

const TEACHER: StubUser = { id: "aaaaaaaa-0000-4000-8000-0000000000b1", email: "verify-teacher@test.local", token: "token-verify-teacher", displayName: "ครูตรวจ" };
const ADMIN: StubUser = { id: "dddddddd-0000-4000-8000-0000000000b2", email: "verify-admin@test.local", token: "token-verify-admin", displayName: "แอดมิน" };
const ROOM = "b1b1b1b1-0000-4000-8000-0000000000b1";
const stub = createSupabaseRosterStub([TEACHER, ADMIN], {
  classrooms: [{ id: ROOM, room_name: "VER-ม.2/1", subject_name: "VER คณิต", user_id: TEACHER.id }],
  students: Array.from({ length: 5 }, (_, i) => ({ id: `b1000000-0000-4000-8000-00000000000${i + 1}`, classroom_id: ROOM, name: `VER นักเรียน ${i + 1}`, number: i + 1, points: 0 })),
  attendance: [],
}, {
  // ยังไม่ apply 20261120130000_app_server_stores.sql → API ต้อง fallback เป็น memory
  missingTables: new Set(["payment_slip_orders", "payment_used_slip_refs", "leave_requests", "app_school_hub", "app_registered_teachers", "rpc/leave_request_status", "exam_links", "teacher_link_pages"]),
});
const stubServer = await stub.startServer(STUB_PORT);
const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
let next: ChildProcess | undefined;

const cookieOf = (u: StubUser) => `sb-127-auth-token=${encodeURIComponent(stubSessionCookieValue(u))}`;
const results: Array<{ name: string; ok: boolean; error?: string }> = [];
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: String((e as Error).message) });
    console.log(`✗ ${name}\n   ${String((e as Error).message).slice(0, 400)}`);
  }
}
async function call(method: string, url: string, opts: { who?: StubUser; body?: unknown; cookie?: string } = {}) {
  // /api/payment จำกัด 5 คำขอ / 3 วินาที / IP → เว้นจังหวะไม่ให้ชน rate limit
  if (url === "/api/payment") await new Promise((r) => setTimeout(r, 700));
  const headers: Record<string, string> = { "Sec-Fetch-Site": "same-origin" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const cookies = [opts.who ? cookieOf(opts.who) : "", opts.cookie || ""].filter(Boolean).join("; ");
  if (cookies) headers.Cookie = cookies;
  const res = await fetch(BASE + url, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-json */
  }
  return { status: res.status, json };
}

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
      SLIPOK_API_KEY: "",
      SLIPOK_BRANCH_ID: "",
      NEXT_PUBLIC_DEMO_MODE: "",
      ADMIN_EMAILS: ADMIN.email,
      CLASSPLUS_E2E_DIST_DIR: ".next-audit/verify",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = fs.createWriteStream(path.join(OUT, "next-dev.log"));
  next.stdout?.pipe(log);
  next.stderr?.pipe(log);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (next.exitCode !== null) throw new Error("next dev exited (see next-dev.log)");
    try {
      if ((await fetch(`${BASE}/login`, { redirect: "manual" })).status > 0) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("next dev did not start");
}

try {
  await startNext();

  // ── C2 admin hub ──
  await check("C2 admin hub: anon GET → 401", async () => assert.equal((await call("GET", "/api/admin/hub")).status, 401));
  await check("C2 admin hub: teacher sees no system teacher list, cannot write it", async () => {
    const g = await call("GET", "/api/admin/hub", { who: TEACHER });
    assert.equal(g.status, 200);
    assert.deepEqual(g.json.data.registeredTeachers, []);
    const p = await call("POST", "/api/admin/hub", { who: TEACHER, body: { registeredTeachers: [{ id: "x" }] } });
    assert.equal(p.status, 403);
  });
  await check("C2 admin hub: school data is per account", async () => {
    await call("POST", "/api/admin/hub", { who: TEACHER, body: { schoolTeachers: [{ id: "t1", name: "VER" }] } });
    const other = await call("GET", "/api/admin/hub", { who: ADMIN });
    assert.deepEqual(other.json.data.schoolTeachers, []);
    const mine = await call("GET", "/api/admin/hub", { who: TEACHER });
    assert.equal(mine.json.data.schoolTeachers.length, 1);
  });
  await check("C2 admin hub: admin can write system teacher list", async () => {
    const p = await call("POST", "/api/admin/hub", { who: ADMIN, body: { registeredTeachers: [{ id: "x" }] } });
    assert.equal(p.status, 200);
    assert.equal(p.json.data.registeredTeachers.length, 1);
  });

  // ── H1 vip cookie ──
  await check("H1 AI API: vip_active cookie no longer bypasses auth", async () => {
    assert.equal((await call("POST", "/api/ai/quick-quiz", { cookie: "vip_active=true", body: { topic: "x" } })).status, 401);
    assert.equal((await call("POST", "/api/ai-lesson-plan", { cookie: "vip_active=true", body: { action: "generate" } })).status, 401);
    assert.equal((await call("POST", "/api/ai-worksheet", { cookie: "vip_active=true; guest_mode=true; sb-fake=1", body: { action: "generate", input: { topic: "x" } } })).status, 401);
  });

  // ── H2 leave ──
  const leaveId = `leave-verify-${Date.now()}`;
  const leave = { id: leaveId, classId: ROOM, studentName: "VER นักเรียน 1", studentId: "s1", kind: "sick", reason: "ไข้", parentPhone: "0800000000", status: "approved" };
  await check("H2 leave: anon list → 401, no demo data", async () => {
    assert.equal((await call("GET", "/api/leave")).status, 401);
    const t = await call("GET", "/api/leave", { who: TEACHER });
    assert.equal(t.status, 200);
    assert.ok(!t.json.leaves.some((l: { id: string }) => l.id.startsWith("leave-demo")), "demo leaves removed");
  });
  await check("H2 leave: parent can submit new leave (forced pending), cannot overwrite", async () => {
    const s = await call("POST", "/api/leave", { body: { action: "save", leave } });
    assert.equal(s.status, 200);
    assert.equal(s.json.leave.status, "pending");
    assert.equal(s.json.leave.studentName, undefined);
    assert.equal((await call("POST", "/api/leave", { body: { action: "save", leave } })).status, 403);
  });
  await check("H2 leave: anon status/delete → 401; teacher can approve", async () => {
    assert.equal((await call("POST", "/api/leave", { body: { action: "status", id: leaveId, status: "approved" } })).status, 401);
    assert.equal((await call("POST", "/api/leave", { body: { action: "delete", id: leaveId } })).status, 401);
    const t = await call("POST", "/api/leave", { who: TEACHER, body: { action: "status", id: leaveId, status: "approved" } });
    assert.equal(t.status, 200);
    assert.equal(t.json.leave.status, "approved");
  });
  await check("H2 leave: parent status lookup has no personal data", async () => {
    const g = await call("GET", `/api/leave?leaveId=${leaveId}`);
    assert.equal(g.json.leave.status, "approved");
    assert.equal(g.json.leave.parentPhone, undefined);
    assert.equal(g.json.leave.reason, undefined);
  });

  // ── H3 classroom rooms ──
  await check("H3 rooms: anon full dump / POST → 401; classId lookup still public", async () => {
    assert.equal((await call("GET", "/api/classroom/rooms")).status, 401);
    assert.equal((await call("POST", "/api/classroom/rooms", { body: { classrooms: [] } })).status, 401);
    assert.equal((await call("GET", `/api/classroom/rooms?classId=${ROOM}`)).status, 200);
    assert.equal((await call("GET", "/api/classroom/rooms", { who: TEACHER })).status, 200);
  });

  // ── H6 game rooms ──
  await check("H6 game rooms: anon DELETE → 401 on all close endpoints; teacher → 200", async () => {
    for (const u of ["/api/rooms/123456", "/api/rooms/123456/state", "/api/rooms/tug/123456", "/api/rooms/tug/123456/state", "/api/rooms/quiz/123456/state"]) {
      assert.equal((await call("DELETE", u)).status, 401, u);
    }
    assert.equal((await call("DELETE", "/api/rooms/quiz/123456/state", { who: TEACHER })).status, 200);
  });
  await check("H6b game rooms: only the host teacher can push state / close the room", async () => {
    for (const base of ["/api/rooms/654321/state", "/api/rooms/tug/654321/state", "/api/rooms/quiz/654321/state"]) {
      assert.equal((await call("POST", base, { body: { status: "LOBBY" } })).status, 401, `${base} anon`);
      assert.equal((await call("POST", base, { who: TEACHER, body: { status: "LOBBY" } })).status, 200, `${base} host`);
      assert.equal((await call("POST", base, { who: ADMIN, body: { status: "HACKED" } })).status, 403, `${base} other teacher`);
      assert.equal((await call("DELETE", base, { who: ADMIN })).status, 403, `${base} other teacher close`);
      assert.equal((await call("DELETE", base, { who: TEACHER })).status, 200, `${base} host close`);
    }
  });

  // ── AUDIT-3: exam links / teacher links / broadcast ──
  await check("A3 exam-link: answer keys need login and stay per teacher", async () => {
    assert.equal((await call("GET", "/api/exam-link")).status, 401);
    assert.equal((await call("POST", "/api/exam-link", { body: { config: { examId: "e1", answerKey: ["A"] } } })).status, 401);
    assert.equal((await call("POST", "/api/exam-link", { who: TEACHER, body: { config: { examId: "e1", answerKey: ["A"] } } })).status, 200);
    const mine = await call("GET", "/api/exam-link?examId=e1", { who: TEACHER });
    assert.equal(mine.json.found, true);
    const other = await call("GET", "/api/exam-link?examId=e1", { who: ADMIN });
    assert.equal(other.json.found, false);
  });
  await check("A3 teacher-links: public read by slug, owner-only write, no fallback to another teacher", async () => {
    const page = { name: "ครูตรวจ", sections: [], customSlug: "verify-kru" };
    assert.equal((await call("POST", "/api/teacher-links", { body: { config: page } })).status, 401);
    assert.equal((await call("POST", "/api/teacher-links", { who: TEACHER, body: { config: page } })).status, 200);
    assert.equal((await call("POST", "/api/teacher-links", { who: ADMIN, body: { config: { ...page, name: "hijack" } } })).status, 409);
    const pub = await call("GET", "/api/teacher-links?slug=verify-kru");
    assert.equal(pub.json.config.name, "ครูตรวจ");
    const missing = await call("GET", "/api/teacher-links?slug=does-not-exist");
    assert.equal(missing.json.found, false);
    assert.equal(missing.json.config, null);
    // rename releases the old slug
    assert.equal((await call("POST", "/api/teacher-links", { who: TEACHER, body: { config: { ...page, customSlug: "verify-kru-2" } } })).status, 200);
    assert.equal((await call("GET", "/api/teacher-links?slug=verify-kru")).json.found, false);
  });
  await check("A3 broadcast: teacher events need host teacher; student events stay open", async () => {
    const q = (who?: StubUser, type = "quiz") => call("POST", "/api/classroom/broadcast", { who, body: { type, roomPin: "777888", payload: { x: 1 } } });
    assert.equal((await q()).status, 401);
    assert.equal((await q(TEACHER)).status, 200);
    assert.equal((await q(ADMIN)).status, 403);
    assert.equal((await q(undefined, "answer")).status, 200);
    assert.equal((await q(undefined, "lobby")).status, 200);
  });

  // ── AUDIT-4: assignments (legacy, student portal off) ──
  await check("A4 assignments: teacher list per account, students read own class + submit only", async () => {
    const item = { id: "ver-a1", classroomId: ROOM, title: "VER งาน", roomName: "VER", category: "homework", description: "",
      subjectName: "คณิต", createdAt: "2026-11-20", dueDate: "2099-12-01", dueTime: "12:00", maxScore: 10,
      submissions: { "other-student": { status: "on_time", score: 9, submittedAt: "2026-11-20T00:00:00Z", studentNote: "ลับ" } } };
    assert.equal((await call("GET", "/api/assignments")).status, 401);
    assert.equal((await call("POST", "/api/assignments", { body: { action: "sync_all", assignments: [item] } })).status, 401);
    assert.equal((await call("POST", "/api/assignments", { who: TEACHER, body: { action: "sync_all", assignments: [item] } })).status, 200);
    assert.equal((await call("GET", "/api/assignments", { who: ADMIN })).json.assignments.length, 0);
    assert.equal((await call("GET", "/api/assignments", { who: TEACHER })).json.assignments.length, 1);
    const student = await call("GET", `/api/assignments?classroomId=${ROOM}&studentId=me`);
    assert.equal(student.json.assignments.length, 1);
    assert.deepEqual(student.json.assignments[0].submissions, {});
    const sub = await call("POST", "/api/assignments", { body: { action: "submit", assignmentId: "ver-a1", classroomId: ROOM, studentId: "me", studentNote: "ส่งแล้ว" } });
    assert.equal(sub.status, 200);
    assert.equal(sub.json.submission.score, null);
    const bad = await call("POST", "/api/assignments", { body: { action: "submit", assignmentId: "ver-a1", classroomId: ROOM, studentId: "me", image: "javascript:alert(1)" } });
    assert.equal(bad.status, 400);
  });

  // ── C1 payment ──
  await check("C1 payment: server price overrides client amount", async () => {
    const life = await call("POST", "/api/payment", { body: { action: "create_intent", tierCode: "LIFE", amount: 1 } });
    assert.equal(life.json.amount, 590);
    const m30 = await call("POST", "/api/payment", { body: { action: "create_intent", tierCode: "M30", amount: 1 } });
    assert.equal(m30.json.amount, 59);
    const feat = await call("POST", "/api/payment", { body: { action: "create_intent", tierCode: "LIFE", featureId: "monthly-attendance-csv", amount: 1 } });
    assert.equal(feat.json.amount, 49);
  });
  const slipBody = { action: "verify_bank_slip", tierCode: "LIFE", amount: 1, slipDataUrl: "data:image/png;base64,VkVSSUZZ", slipQrPayload: `0046000600000101030140212${Date.now()}VERIFYSLIP` };
  let pendingId = "";
  await check("C1 payment: slip without SlipOK → pending, no license", async () => {
    assert.equal((await call("POST", "/api/payment", { body: slipBody })).status, 401);
    const r = await call("POST", "/api/payment", { who: TEACHER, body: slipBody });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.paid, false);
    assert.equal(r.json.pendingReview, true);
    assert.equal(r.json.licenseKey, undefined);
    assert.equal(r.json.amount, 590);
    pendingId = r.json.orderId;
  });
  await check("C1 payment: only admin can list/approve; owner then receives key", async () => {
    assert.equal((await call("POST", "/api/payment", { who: TEACHER, body: { action: "list_pending_slips" } })).status, 403);
    const before = await call("POST", "/api/payment", { who: TEACHER, body: { action: "check_pending_slip", orderId: pendingId } });
    assert.equal(before.json.paid, false);
    assert.equal((await call("POST", "/api/payment", { who: ADMIN, body: { action: "check_pending_slip", orderId: pendingId } })).status, 404);
    const list = await call("POST", "/api/payment", { who: ADMIN, body: { action: "list_pending_slips" } });
    assert.ok(list.json.orders.some((o: { orderId: string }) => o.orderId === pendingId));
    const ok = await call("POST", "/api/payment", { who: ADMIN, body: { action: "review_pending_slip", orderId: pendingId, decision: "approve" } });
    assert.equal(ok.json.order.status, "approved");
    const after = await call("POST", "/api/payment", { who: TEACHER, body: { action: "check_pending_slip", orderId: pendingId } });
    assert.equal(after.json.paid, true);
    assert.match(String(after.json.licenseKey), /\S{8,}/);
  });

  // ── H4 / H5 hook-order crashes (browser) ──
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    });
    await ctx.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(TEACHER), domain: "localhost", path: "/" }]);
    await ctx.addInitScript({ content: "window.__name = (f) => f;" });
    await ctx.route("**/*", (r) => {
      const u = r.request().url();
      return u.startsWith(BASE) || u.startsWith(STUB_URL) || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("ws:") ? r.continue() : r.abort();
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /Rendered (more|fewer) hooks|change in the order of Hooks/.test(m.text())) errors.push(m.text());
    });
    for (const [name, url] of [
      ["H4 QR attendance modal opens without hook crash", "/dashboard/classroom?tool=qr_scanner"],
      ["H5 seating chart loads students without hook crash", "/dashboard/classroom?view=seating"],
    ] as const) {
      await check(name, async () => {
        errors.length = 0;
        await page.goto(BASE + url, { waitUntil: "load", timeout: 240_000 });
        await page.waitForTimeout(6000);
        const hookErrors = errors.filter((e) => /hooks|Hooks/.test(e));
        assert.deepEqual(hookErrors, []);
        await page.screenshot({ path: path.join(OUT, `${name.slice(0, 2)}.png`) });
      });
    }
  } finally {
    await browser.close();
  }
} finally {
  if (next?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
    else next.kill("SIGTERM");
  }
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
