// 📌 หน้าที่: ตรวจเกมสดหลายจอ (แข่งรถ ชักเย่อ ควิซสด 4 สี) แบบเล่นจริง — ครู 1 จอ + ครูคนที่สอง + นักเรียน 2 มือถือ
// ใช้ stub Supabase (ไม่แตะ DB จริง) · วิธีใช้: npx tsx scripts/verify_live_games.mts [outDir] [racing,tug,quiz]
// ดู .skills/live-multiplayer-games.md — เพิ่มเกมใหม่ให้เพิ่ม block แบบเดียวกันในไฟล์นี้
import { chromium, type Page, type BrowserContext } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY } from "./fixtures/supabase-roster-stub";
import { INITIAL_QUESTION_PACKS } from "../src/components/tug-of-war/game/rules";

const OUT = process.argv[2] || "output/live-games";
const ONLY = (process.argv[3] || "").split(",").filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const PORT = 3122, STUB_PORT = 54422, BASE = `http://localhost:${PORT}`, STUB = `http://127.0.0.1:${STUB_PORT}`;
const T = { id: "aaaaaaaa-0000-4000-8000-0000000000c4", email: "shot@test.local", token: "token-shot", displayName: "สมใจ" };
const T2 = { id: "bbbbbbbb-0000-4000-8000-0000000000c5", email: "shot2@test.local", token: "token-shot2", displayName: "ครูสอง" };
const R1 = "c1000000-0000-4000-8000-0000000000d1";
const stub = createSupabaseRosterStub([T, T2], {
  classrooms: [{ id: R1, room_name: "ม.2/1", subject_name: "คณิตศาสตร์", user_id: T.id }],
  students: [],
  attendance: [],
});
const srv = await stub.startServer(STUB_PORT);
const tsconfig = fs.readFileSync("tsconfig.json");
const next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], {
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: STUB, NEXT_PUBLIC_SUPABASE_ANON_KEY: STUB_ANON_KEY, CLASSPLUS_E2E_DIST_DIR: ".next-audit/game-audit" },
  stdio: "ignore",
});
const DESK = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const MOB = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";
const findings: string[] = [];
/** เฉลยชักเย่อจากคลังคำถามในเกม (สถานะที่นักเรียนเห็นไม่มีเฉลยแล้ว — audit O1) */
const answerOf = (text?: string) => INITIAL_QUESTION_PACKS.flatMap((p) => p.questions).find((q) => q.question === text)?.correctIndex;
const note = (s: string) => { console.log("  • " + s); findings.push(s); };

async function ctxFor(b: Awaited<ReturnType<typeof chromium.launch>>, kind: "teacher" | "teacher2" | "student") {
  const mobile = kind === "student";
  const ctx = await b.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, userAgent: MOB, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 }, userAgent: DESK });
  if (kind !== "student") {
    await ctx.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(kind === "teacher" ? T : T2), domain: "localhost", path: "/" }]);
    await ctx.addInitScript(() => { localStorage.setItem("teacher_hub_vip_unlock_all_v1", "true"); localStorage.setItem("teacher_hub_subscription_v2", JSON.stringify({ planId: "school_license", planName: "SIM", activatedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3650 * 864e5).toISOString(), redeemedCode: "SIM", redeemedHistory: ["SIM"] })); });
  }
  await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none !important}"; document.head.appendChild(s); }));
  await ctx.route("**/*", r => { const u = r.request().url(); return u.startsWith(BASE) || u.startsWith(STUB) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  return ctx;
}
function watch(page: Page, who: string) {
  page.on("pageerror", e => note(`${who} pageerror: ${String(e.message).slice(0, 160)}`));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|fonts\.googleapis|ERR_FAILED/.test(m.text())) note(`${who} console.error: ${m.text().slice(0, 160)}`); });
  page.on("response", r => { if (r.url().includes("/api/") && r.status() >= 400) note(`${who} HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
}
const shot = (p: Page, name: string) => p.screenshot({ path: path.join(OUT, name + ".png") }).catch(() => {});
async function step(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log("✓ " + name); } catch (e) { note(`✗ ${name}: ${String((e as Error).message).split("\n")[0].slice(0, 200)}`); }
}

try {
  for (let i = 0; i < 180; i++) { try { if ((await fetch(BASE + "/login", { redirect: "manual" })).status) break; } catch {} await new Promise(r => setTimeout(r, 1000)); }
  const b = await chromium.launch();
  const ctxs: BrowserContext[] = [];

  // ─── RACING ───
  if (!ONLY.length || ONLY.includes("racing")) {
    console.log("\n== แข่งรถ ==");
    const tc = await ctxFor(b, "teacher"); const t2c = await ctxFor(b, "teacher2"); const s1c = await ctxFor(b, "student"); const s2c = await ctxFor(b, "student");
    ctxs.push(tc, t2c, s1c, s2c);
    const t = await tc.newPage(); watch(t, "racing/teacher");
    const t2 = await t2c.newPage(); watch(t2, "racing/teacher2");
    const s1 = await s1c.newPage(); watch(s1, "racing/s1");
    const s2 = await s2c.newPage(); watch(s2, "racing/s2");
    let pin = "";
    await step("ครูเปิดห้องได้ PIN", async () => {
      await t.goto(BASE + "/dashboard/tools/racing", { waitUntil: "load", timeout: 240000 });
      await t.getByText(/PIN:\s*\d+/).first().waitFor({ timeout: 120000 });
      pin = ((await t.getByText(/PIN:\s*\d+/).first().innerText()).match(/\d{4,6}/) || [""])[0];
      console.log("   PIN", pin); await shot(t, "racing-1-teacher");
    });
    await step("ครูคนที่สองได้ PIN ไม่ชนกับครูคนแรก", async () => {
      await t2.goto(BASE + "/dashboard/tools/racing", { waitUntil: "load", timeout: 240000 });
      await t2.getByText(/PIN:\s*\d+/).first().waitFor({ timeout: 120000 });
      const pin2 = ((await t2.getByText(/PIN:\s*\d+/).first().innerText()).match(/\d{4,6}/) || [""])[0];
      if (pin2 === pin) throw new Error(`ครูสองคนได้ PIN เดียวกัน (${pin})`);
      await shot(t2, "racing-1b-teacher2");
    });
    for (const [s, nm] of [[s1, "น้องเอ"], [s2, "น้องบี"]] as const) {
      await step(`นักเรียน ${nm} เข้าห้อง`, async () => {
        await s.goto(`${BASE}/play/racing?room=${pin}`, { waitUntil: "load", timeout: 240000 });
        await s.getByPlaceholder(/พิมพ์ชื่อเล่น/).fill(nm);
        await s.getByRole("button", { name: /พร้อมเข้าห้องรอแข่ง/ }).click();
        await s.getByText(/บันทึกชุดแล้วรอเริ่มแข่ง|รอคุณครู|รอเริ่ม/).first().waitFor({ timeout: 20000 });
        await shot(s, `racing-2-${nm}`);
      });
    }
    await step("ครูเห็นนักเรียน 2 คน", async () => {
      await t.getByText("น้องเอ").first().waitFor({ timeout: 20000 });
      await t.getByText("น้องบี").first().waitFor({ timeout: 20000 });
      await shot(t, "racing-3-teacher-lobby");
    });
    await step("ครูเลือก 30 วินาที แล้วเริ่มแข่ง", async () => {
      await t.getByRole("button", { name: /30 วินาที/ }).click();
      await t.getByRole("button", { name: /ครูกดเริ่มการแข่งขัน/ }).click();
      await s1.getByRole("button", { name: /เลนบน/ }).waitFor({ timeout: 20000 });
      await s2.getByRole("button", { name: /เลนบน/ }).waitFor({ timeout: 20000 });
      await shot(t, "racing-4-teacher-playing"); await shot(s1, "racing-4-s1-playing");
    });
    await step("O1: สถานะแข่งรถที่นักเรียนอ่านได้ไม่มีเฉลย", async () => {
      const st = await s1.evaluate(async (p) => (await fetch(`/api/rooms/${p}/state`)).json(), pin);
      if (!st?.currentQuestion) throw new Error("ไม่มีโจทย์ในสถานะห้อง");
      if ("correctIndex" in st.currentQuestion || "explanation" in st.currentQuestion) throw new Error("ยังส่ง correctIndex/explanation");
    });
    await step("นักเรียนตอบคำถาม + เปลี่ยนเลน", async () => {
      for (const s of [s1, s2]) {
        const ans = s.locator("button:has(span.text-2xl)");
        await ans.first().waitFor({ timeout: 10000 });
        if ((await ans.count()) < 2) throw new Error("ตัวเลือกคำตอบน้อยกว่า 2");
        await ans.first().click();
        // ผลถูก/ผิดมาจากเซิร์ฟเวอร์แล้ว (มือถือไม่มีเฉลย)
        await s.getByText(/ถูกต้อง! ไนโตรทำงาน!|ผิดจ้า! ระวังตกเลน!/).first().waitFor({ timeout: 5000 });
        await s.getByRole("button", { name: /เลนล่าง/ }).click();
      }
      await t.waitForTimeout(1500); await shot(t, "racing-5-teacher-after-answer"); await shot(s1, "racing-5-s1-after-answer");
    });
    await step("จบรอบ: นักเรียนเห็นสรุปผล", async () => {
      await s1.waitForTimeout(36000);
      await shot(t, "racing-6-teacher-end"); await shot(s1, "racing-6-s1-end");
      const txt = await s1.locator("body").innerText();
      if (/เลนบน/.test(txt) && !/สรุป|อันดับ|จบ/.test(txt)) throw new Error("หมดเวลาแล้วนักเรียนยังอยู่หน้าแข่ง");
    });
    await step("เปิด /play/racing ไม่มี PIN ต้องไม่พาเข้าห้องใคร", async () => {
      const p = await s1c.newPage();
      await p.goto(`${BASE}/play/racing`, { waitUntil: "load", timeout: 240000 }); await p.waitForTimeout(2500);
      await shot(p, "racing-7-nopin");
      const txt = await p.locator("body").innerText();
      if (/PIN\s*8899/.test(txt)) throw new Error("ไม่มี PIN แต่เข้าห้อง 8899 อัตโนมัติ");
    });
  }

  // ─── TUG OF WAR ───
  if (!ONLY.length || ONLY.includes("tug")) {
    console.log("\n== ชักเย่อ ==");
    const tc = await ctxFor(b, "teacher"); const s1c = await ctxFor(b, "student"); const s2c = await ctxFor(b, "student");
    ctxs.push(tc, s1c, s2c);
    const t = await tc.newPage(); watch(t, "tug/teacher");
    const s1 = await s1c.newPage(); watch(s1, "tug/s1");
    const s2 = await s2c.newPage(); watch(s2, "tug/s2");
    let pin = "";
    await step("ครูเปิดห้องได้ PIN", async () => {
      await t.goto(BASE + "/dashboard/tools/tug-of-war", { waitUntil: "load", timeout: 240000 });
      await t.getByText(/PIN:\s*\d+/).first().waitFor({ timeout: 120000 });
      pin = ((await t.getByText(/PIN:\s*\d+/).first().innerText()).match(/\d{4,6}/) || [""])[0];
      console.log("   PIN", pin); await t.waitForTimeout(1500); await shot(t, "tug-1-teacher");
    });
    for (const [s, nm, team] of [[s1, "น้องแดง", "red"], [s2, "น้องฟ้า", "blue"]] as const) {
      await step(`นักเรียน ${nm} เข้าทีม${team}`, async () => {
        await s.goto(`${BASE}/play/tug-of-war?room=${pin}&mode=student`, { waitUntil: "load", timeout: 240000 });
        await s.waitForTimeout(1500); await shot(s, `tug-2-${nm}-open`);
        await s.getByPlaceholder(/พิมพ์ชื่อของคุณ/).fill(nm);
        await s.locator("button:not([disabled])").filter({ hasText: team === "red" ? /แดง/ : /ฟ้า|น้ำเงิน/ }).first().click();
        await s.waitForTimeout(1500); await shot(s, `tug-2-${nm}-joined`);
      });
    }
    await step("ครูเห็นนักเรียน 2 คน", async () => {
      await t.getByText(/2 คน/).first().waitFor({ timeout: 20000 });
      await shot(t, "tug-3-teacher-lobby");
    });
    await step("ครูเริ่มเกม นักเรียนเห็นคำถาม", async () => {
      await t.getByRole("button", { name: /เริ่มเกมเลย/ }).first().click();
      await t.waitForTimeout(5000); await shot(t, "tug-4-teacher-playing");
      for (const s of [s1, s2]) {
        await s.locator("button.comic-button.min-h-\\[68px\\]").first().waitFor({ timeout: 20000 });
      }
      await shot(s1, "tug-4-s1-question");
    });
    await step("นักเรียนตอบแล้วเชือกขยับ", async () => {
      const api = () => s1.evaluate(async (p) => (await fetch(`/api/rooms/tug/${p}/state`)).json(), pin) as Promise<{ data?: any } & any>;
      const st0 = await api(); const room0 = st0.data ?? st0.room ?? st0;
      // O1: สถานะสาธารณะต้องไม่มีเฉลย → เทสหาเฉลยจากคลังคำถามในเกมด้วยข้อความโจทย์แทน
      if (room0.currentQuestion && ("correctIndex" in room0.currentQuestion || "explanation" in room0.currentQuestion)) throw new Error("O1: /api/rooms/tug/state ยังส่งเฉลยให้นักเรียน");
      const right = answerOf(room0.currentQuestion?.question);
      const flag0 = room0.flagPosition, sc0 = `${room0.redTeam?.score}/${room0.blueTeam?.score}`;
      console.log("   เฉลย index", right, "ธงเริ่ม", flag0, "คะแนน", sc0);
      await s1.locator("button.comic-button.min-h-\\[68px\\]").nth(right ?? 0).click();
      await t.waitForTimeout(2500);
      const st1 = await api(); const room1 = st1.data ?? st1.room ?? st1;
      console.log("   หลังทีมแดงตอบถูก: ธง", room1.flagPosition, "คะแนน", `${room1.redTeam?.score}/${room1.blueTeam?.score}`, "feedback", JSON.stringify(room1.lastFeedback ?? null).slice(0, 100));
      await shot(t, "tug-5-teacher-after"); await shot(s1, "tug-5-s1-after");
      if (room1.flagPosition === flag0 && `${room1.redTeam?.score}/${room1.blueTeam?.score}` === sc0) throw new Error("ทีมแดงตอบถูกแต่ธง/คะแนนไม่ขยับ");
      const q2 = answerOf(room1.currentQuestion?.question);
      await s2.waitForTimeout(1500);
      await s2.locator("button.comic-button.min-h-\\[68px\\]").nth(q2 ?? 0).click();
      await t.waitForTimeout(2500);
      const st2 = await api(); const room2 = st2.data ?? st2.room ?? st2;
      console.log("   หลังทีมฟ้าตอบ: ธง", room2.flagPosition, "คะแนน", `${room2.redTeam?.score}/${room2.blueTeam?.score}`);
      await shot(t, "tug-5b-teacher-after-blue");
    });
    await step("เปิด /play/tug-of-war ไม่มี PIN ต้องเห็นช่องใส่ PIN", async () => {
      const p = await s1c.newPage();
      await p.goto(`${BASE}/play/tug-of-war`, { waitUntil: "load", timeout: 240000 }); await p.waitForTimeout(2500);
      await shot(p, "tug-6-nopin");
      const txt = await p.locator("body").innerText();
      if (/ยกเลิกห้องเรียนนี้แล้ว/.test(txt)) throw new Error("ไม่มี PIN แต่ขึ้นว่าครูยกเลิกห้องแล้ว");
    });
  }

  // ─── LIVE QUIZ ───
  if (!ONLY.length || ONLY.includes("quiz")) {
    console.log("\n== ควิซสด 4 สี ==");
    const tc = await ctxFor(b, "teacher"); const s1c = await ctxFor(b, "student"); const s2c = await ctxFor(b, "student");
    ctxs.push(tc, s1c, s2c);
    const t = await tc.newPage(); watch(t, "quiz/teacher");
    const s1 = await s1c.newPage(); watch(s1, "quiz/s1");
    const s2 = await s2c.newPage(); watch(s2, "quiz/s2");
    let pin = "";
    await step("ครูเปิดห้องเกมได้ PIN", async () => {
      await t.goto(BASE + "/dashboard/live-quiz", { waitUntil: "load", timeout: 240000 });
      await t.getByRole("button", { name: /เปิดห้องเกม ได้รหัส PIN/ }).first().click();
      await t.waitForTimeout(4000); await shot(t, "quiz-1-teacher-host");
      const m = (await t.locator("body").innerText()).match(/PIN[^0-9]{0,20}(\d{4,6})/);
      pin = m ? m[1] : ""; console.log("   PIN", pin);
      if (!pin) throw new Error("ไม่เห็น PIN บนจอครู");
    });
    for (const [s, nm] of [[s1, "น้องหนึ่ง"], [s2, "น้องสอง"]] as const) {
      await step(`นักเรียน ${nm} เข้าห้อง`, async () => {
        await s.goto(`${BASE}/play/live-quiz`, { waitUntil: "load", timeout: 240000 });
        await s.getByPlaceholder(/Game PIN/).fill(pin);
        await s.getByPlaceholder(/ชื่อเล่น/).fill(nm);
        await s.getByRole("button", { name: /เข้าร่วมห้องแข่งขัน/ }).click();
        await s.waitForTimeout(2500); await shot(s, `quiz-2-${nm}`);
        const txt = await s.locator("body").innerText();
        if (/ไม่พบห้อง|ผิดพลาด|ไม่ถูกต้อง/.test(txt)) throw new Error("เข้าห้องไม่ได้: " + txt.slice(0, 80));
      });
    }
    await step("ครูเห็นนักเรียน 2 คนแล้วเริ่ม", async () => {
      await t.getByText("น้องหนึ่ง").first().waitFor({ timeout: 20000 });
      await t.getByText("น้องสอง").first().waitFor({ timeout: 20000 });
      await shot(t, "quiz-3-teacher-lobby");
      const posts: string[] = [];
      t.on("request", (r) => { if (r.url().includes("/api/rooms/quiz/") && r.method() !== "GET") posts.push(`${r.method()} ${new URL(r.url()).pathname} ${String(r.postData() || "").slice(0, 120)}`); });
      await t.getByRole("button", { name: /เริ่มเกมคำถามข้อที่ 1/ }).click();
      let lastSt = "";
      for (const ms of [500, 4000, 6000]) {
        await t.waitForTimeout(ms);
        const st = await t.evaluate(async (p) => { const r = await fetch(`/api/rooms/quiz/${p}/state`); return r.status + " " + (await r.text()).slice(0, 160); }, pin);
        const onScreen = (await t.locator("body").innerText()).includes("เริ่มเกมคำถามข้อที่ 1") ? "ยังอยู่หน้าลอบบี้" : "ออกจากลอบบี้แล้ว";
        console.log(`   +${ms}ms จอครู: ${onScreen} · state: ${st.slice(0, 90)}`); lastSt = st;
      }
      if (/"phase":"LOBBY"/.test(lastSt)) throw new Error("เริ่มข้อ 1 แล้ว 10 วินาทีเกมเด้งกลับห้องรอ");
      const live = await s1.evaluate(async (p) => (await fetch(`/api/rooms/quiz/${p}/state`)).json(), pin);
      if (live.phase === "QUESTION" && (live.correctIndex !== -1 || "explanation" in live)) throw new Error(`O1: ระหว่างตอบ state ยังมีเฉลย (correctIndex=${live.correctIndex})`);
      await shot(t, "quiz-4-teacher-question"); await shot(s1, "quiz-4-s1-question");
    });
    await step("นักเรียนกดตอบ 4 สี แล้วครูเห็นผล", async () => {
      for (const [s, i] of [[s1, 0], [s2, 1]] as const) {
        const btns = s.locator("button").filter({ hasText: /▲|◆|●|■|สีแดง|สีน้ำเงิน|สีเหลือง|สีเขียว/ });
        await btns.first().waitFor({ timeout: 20000 });
        await btns.nth(i).click();
      }
      await t.waitForTimeout(3000); await shot(t, "quiz-5-teacher-after"); await shot(s1, "quiz-5-s1-after");
    });
  }

  for (const c of ctxs) await c.close().catch(() => {});
  await b.close();
} finally {
  fs.writeFileSync(path.join(OUT, "findings.json"), JSON.stringify(findings, null, 2));
  // GET /state 404 ก่อนครูสร้างห้องครั้งแรก = ปกติ ไม่นับ
  const real = findings.filter((f) => !/HTTP 404 GET \/api\/rooms\/.*\/state$/.test(f));
  console.log(`\nFINDINGS ${real.length} (ไม่นับ 404 ก่อนสร้างห้อง ${findings.length - real.length})`);
  if (real.length) process.exitCode = 1;
  spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
  srv.close();
  fs.writeFileSync("tsconfig.json", tsconfig);
}
