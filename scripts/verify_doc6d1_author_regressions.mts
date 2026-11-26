// DOC-6D1 Browser E2E (SIMULATED provider): regression 2 จุดจาก 353cc5d
// 1) ค่าว่างใน input ของแผนที่บันทึกไว้ ต้องไม่ย้อนไปใช้ค่าเก่าใน plan (fallback เฉพาะ input ที่ไม่มีฟิลด์)
// 2) แก้ชื่อแสดงผลบน Dashboard แล้ว ชื่อเดโมในโปรไฟล์เก่าต้องยังไม่ถูกใช้เป็นชื่อผู้จัดทำ จนกว่าครูจะยืนยัน
// UI → บันทึก → reload → ดาวน์โหลด Word แผน/Dossier
// - browser ยิง /api/ai-lesson-plan → script ส่งต่อให้ route handler จริง (POST) ในโปรเซสนี้
// - จำลองเฉพาะ Pollinations; network ภายนอกอื่นทั้งหมดถูกบล็อก (browser และ Node) — ไม่ใช่ Live AI/Supabase
// Usage: (dev server on :3000) npx tsx scripts/verify_doc6d1_author_regressions.mts
import { chromium, type Page } from "playwright";
import fs from "fs";
import path from "path";
import assert from "assert/strict";
import { POST } from "../src/app/api/ai-lesson-plan/route";
import { getDefaultTeacherProfile } from "../src/lib/teacher-profile";
// SYSTEM-7: DOC_BASE ชี้ server แยกได้ (ค่าเริ่มต้น :3000 เดิม); แผน/แสตมป์อยู่ที่คีย์ของบัญชี dev_user_id (`classplus:acct:<id>:lessonPlans.v1`)
const DOC_BASE = process.env.DOC_BASE || "http://localhost:3000";
const DOC_BASE_IP = DOC_BASE.replace("localhost", "127.0.0.1");

const BASE = `${DOC_BASE}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "doc6d1-verification");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

let caught = false;
try {
  assert.equal("A", "B");
} catch {
  caught = true;
}
assert.ok(caught, "negative control failed");

delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;

const GENERATE_REPLY = {
  standards: "มาตรฐาน ว 2.3",
  keyConcept: "DOC6D1_CONCEPT พลังงาน",
  learningContent: "พลังงานไฟฟ้า",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำ DOC6D1", subBullets: ["a", "b"] }],
};
const blockedNodeCalls: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any) => {
  const u = String(url);
  if (!u.startsWith("https://text.pollinations.ai/")) {
    blockedNodeCalls.push(u);
    throw new Error(`blocked external call: ${u}`);
  }
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(GENERATE_REPLY) } }] }), { status: 200 });
}) as typeof fetch;

const LEGACY = { teacherName: "LEGACY_NAME_D1", teacherCode: "LEGACY_CODE_D1", schoolName: "LEGACY_SCHOOL_D1" };
const DEMO = getDefaultTeacherProfile("ก้อง");
const DEMO_NAME_CORE = "ก้อง ใจดีเลิศ";

const results: Array<{ name: string; ok: boolean; error?: string }> = [];
let page: Page;
const step = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (err: any) {
    results.push({ name, ok: false, error: String(err?.message || err) });
    console.log(`✗ ${name}\n   ${String(err?.message || err).split("\n")[0]}`);
    await page?.screenshot({ path: path.join(OUTPUT_DIR, `fail_${results.length}.png`) }).catch(() => {});
  }
};

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    acceptDownloads: true,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  });
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(`${BASE}/api/ai-lesson-plan`)) {
      const res = await POST(
        new Request(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
          body: req.postData() || "{}",
        })
      );
      return route.fulfill({ status: res.status, contentType: "application/json", body: await res.text() });
    }
    if (url.startsWith(BASE)) return route.continue();
    if (url.includes("fonts.googleapis.com") || url.includes("fonts.gstatic.com")) {
      return route.fulfill({ status: 200, contentType: "text/css", body: "" });
    }
    return route.abort();
  });
  await context.addCookies([
    { name: "dev_session", value: "true", domain: "localhost", path: "/" },
    { name: "vip_active", value: "true", domain: "localhost", path: "/" },
    { name: "dev_user_id", value: "doc6d1-user", domain: "localhost", path: "/" },
  ]);
  await context.addInitScript(() => {
    localStorage.setItem("teacher_hub_vip_unlock_all_v1", "true");
    const expiry = new Date(Date.now() + 3650 * 864e5).toISOString();
    localStorage.setItem(
      "teacher_hub_subscription_v2",
      JSON.stringify({ planId: "school_license", planName: "SIM", activatedAt: new Date().toISOString(), expiresAt: expiry, redeemedCode: "SIM", redeemedHistory: ["SIM"] })
    );
    localStorage.setItem("teacher_hub_installed_features_v1", JSON.stringify(["ai-lesson-plan-10p"]));
  });

  page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(180000);
  await page.goto(`${BASE}/dashboard/ai-lesson-plan`, { waitUntil: "networkidle" });
  const today = new Date().toISOString().slice(0, 10);
  await page.evaluate((today) => {
    localStorage.removeItem("teacher_hub_profile_v1");
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`, "[]");
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonStamps.v1`, JSON.stringify({ count: 9, lastRefill: today }));
  }, today);

  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`) || "[]"));
  const findRec = async (topic: string) => (await readSaved()).find((r: any) => r.input.topic === topic);
  const gotoPlans = async () => {
    await page.goto(`${BASE}/dashboard/ai-lesson-plan`, { waitUntil: "networkidle" });
    const btn = page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first();
    if (await btn.isVisible().catch(() => false)) await btn.click();
    await page.waitForTimeout(400);
  };
  const newPlan = async (topic: string) => {
    await gotoPlans();
    await page.locator("button:has-text('สร้างแผนใหม่')").first().click();
    await page.locator("button:has-text('กรอกข้อมูลทั้งหมด')").first().click();
    await page.locator("input[placeholder*='มาตราตัวสะกดแม่กบ']").first().fill(topic);
    await page.locator("button:has-text('สร้างทันทีด้วย AI ในระบบ')").first().click();
    await page.locator("[role='status']:has-text('สร้างแผน')").last().waitFor({ timeout: 20000 });
    await page.waitForTimeout(400);
  };
  const openPlan = async (topic: string) => {
    await gotoPlans();
    await page.locator(`text=${topic}`).first().click();
    await page.waitForTimeout(500);
  };
  const download = async (trigger: () => Promise<void>, name: string) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), trigger()]);
    const file = path.join(OUTPUT_DIR, name);
    await dl.saveAs(file);
    return fs.readFileSync(file, "utf8");
  };
  const exportsFor = async (label: string) => {
    const schoolLabel = await page.locator("[data-testid='plan-school-name']").first().innerText();
    const planDoc = await download(() => page.locator("button:has-text('Word (.doc)')").first().click(), `${label}_plan.doc`);
    await page.locator("button:has-text('แฟ้มเอกสาร วPA ฉบับเต็ม')").first().click();
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").waitFor();
    const footer = await page.locator("span:has-text('ครูผู้สอน:')").last().locator("..").innerText();
    const dossier = await download(() => page.locator("button:has-text('📥 ดาวน์โหลด Word (.doc)')").first().click(), `${label}_dossier.doc`);
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").click();
    return { schoolLabel, planDoc, dossier, footer, body: await page.locator("body").innerText() };
  };
  // SYSTEM-7A: ปุ่มเปลี่ยนชื่อบน /dashboard ถูกถอดตั้งแต่ SYSTEM-4 (หน้า "วันนี้") — ทางเปลี่ยนชื่อที่เหลือคือช่องชื่อเล่นในหน้าโปรไฟล์
  // เจตนาเดิมคงไว้: การเปลี่ยนชื่อแสดงผลต้องไม่ลบค่าทางการเดิม/สถานะยังไม่ยืนยัน และค่าตัวอย่างไม่กลายเป็นผู้จัดทำ
  // คืนข้อความ alert (หน้าโปรไฟล์บังคับชื่อ-นามสกุล/เบอร์โทร) หรือ null เมื่อบันทึกได้
  const renameOnProfile = async (name: string): Promise<string | null> => {
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: "networkidle" });
    await page.locator("input[placeholder='เช่น บอส, สมศรี, มานะ']").first().fill(name);
    const phone = page.locator("input[placeholder='เช่น 081-234-5678']").first();
    if (!(await phone.inputValue())) await phone.fill("080-000-0000");
    let alertText: string | null = null;
    const onDialog = (d: { message(): string; accept(): Promise<void> }) => {
      alertText = d.message();
      void d.accept();
    };
    page.on("dialog", onDialog);
    await page.locator("button:has(span:text-is('บันทึก'))").first().click();
    await page.waitForTimeout(1200);
    page.off("dialog", onDialog);
    return alertText;
  };
  const rawProfile = () => page.evaluate(() => JSON.parse(localStorage.getItem("teacher_hub_profile_v1") || "{}"));

  await step("(1) Saved plan with cleared input author fields → reload, UI and both Word files stay empty (no legacy plan values)", async () => {
    await newPlan("DOC6D1_CLEARED");
    await page.evaluate((legacy) => {
      const list = JSON.parse(localStorage.getItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`) || "[]");
      const rec = list.find((r: any) => r.input.topic === "DOC6D1_CLEARED");
      rec.input = { ...rec.input, teacherName: "", teacherCode: "", schoolName: "" };
      rec.plan = { ...rec.plan, ...legacy };
      // แผนเก่าก่อนมีฟิลด์: input ไม่มีฟิลด์ผู้จัดทำเลย
      const legacyRec = JSON.parse(JSON.stringify(rec));
      legacyRec.id = `${rec.id}-legacy`;
      legacyRec.input.topic = "DOC6D1_LEGACY";
      legacyRec.input.title = "DOC6D1_LEGACY";
      delete legacyRec.input.teacherName;
      delete legacyRec.input.teacherCode;
      delete legacyRec.input.schoolName;
      list.push(legacyRec);
      localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`, JSON.stringify(list));
    }, LEGACY);
    await page.reload({ waitUntil: "networkidle" });
    await openPlan("DOC6D1_CLEARED");
    const out = await exportsFor("cleared");
    assert.equal(out.schoolLabel, "ยังไม่ได้ระบุ");
    assert.ok(out.footer.includes("ครูผู้สอน: ยังไม่ได้ระบุ") && out.footer.includes("โรงเรียน: ยังไม่ได้ระบุ"), out.footer);
    for (const [label, text] of [["UI", out.body], ["plan Word", out.planDoc], ["Dossier Word", out.dossier]] as const) {
      assert.ok(!text.includes("LEGACY_"), `${label} must not fall back to legacy plan values`);
    }
    const rec = await findRec("DOC6D1_CLEARED");
    assert.equal(rec.input.schoolName, "", "cleared value persisted after reopen");
  });

  await step("(1) Legacy saved plan whose input lacks the fields keeps its stored name/code/school in UI and both Word files", async () => {
    await openPlan("DOC6D1_LEGACY");
    const out = await exportsFor("legacy");
    assert.equal(out.schoolLabel, LEGACY.schoolName);
    assert.ok(out.footer.includes(`ครู${LEGACY.teacherName}`) && out.footer.includes(LEGACY.schoolName), out.footer);
    for (const html of [out.planDoc, out.dossier]) {
      assert.ok(html.includes(LEGACY.teacherName) && html.includes(LEGACY.teacherCode) && html.includes(LEGACY.schoolName));
    }
    assert.ok((await findRec("DOC6D1_LEGACY")).plan.teacherName === LEGACY.teacherName, "legacy data not wiped");
  });

  await step("(2) Legacy demo profile + rename attempt (profile page) → reload → new plan has no demo name/school; storage keeps legacy values", async () => {
    await page.evaluate((demo) => localStorage.setItem("teacher_hub_profile_v1", JSON.stringify(demo)), DEMO);
    const blocked = await renameOnProfile("คนใหม่");
    const raw = await rawProfile();
    // ชื่อทางการยังไม่ยืนยัน → ฟอร์มไม่เติมค่าตัวอย่าง จึงบันทึกชื่อเล่นอย่างเดียวไม่ได้ (ต้องกรอกชื่อจริง) — ไม่ว่าผลใด ค่าเดิมต้องไม่หาย
    assert.ok(blocked === null ? raw.displayName === "คนใหม่" : blocked.includes("ชื่อ-นามสกุล"), `rename saved or refused for missing real name (${blocked})`);
    assert.equal(raw.fullName, DEMO.fullName, "legacy value not deleted");
    // บันทึกได้ → สถานะ "ยังไม่ยืนยัน" ต้องถูกพกไปใน storage · ถูกปฏิเสธ (ไม่มีการเขียน) → สถานะคำนวณจากค่าตัวอย่าง ตรวจด้วยแผง unconfirmed ท้ายขั้นนี้
    if (blocked === null) assert.ok(raw.pendingOfficialValues?.fullName === DEMO.fullName, "pending status persisted across rename");
    else assert.equal(raw.pendingOfficialValues, undefined, "refused rename wrote nothing");
    await page.reload({ waitUntil: "networkidle" });
    await newPlan("DOC6D1_RENAMED");
    const rec = await findRec("DOC6D1_RENAMED");
    assert.equal(rec.input.teacherName, "", "demo name not used as author");
    assert.equal(rec.input.schoolName, "", "demo school not used");
    await page.reload({ waitUntil: "networkidle" });
    await openPlan("DOC6D1_RENAMED");
    const out = await exportsFor("renamed");
    assert.ok(out.footer.includes("ครูผู้สอน: ยังไม่ได้ระบุ"), out.footer);
    for (const html of [out.planDoc, out.dossier]) {
      assert.ok(!html.includes(DEMO_NAME_CORE) && !html.includes(DEMO.schoolName!), "no demo author data in export");
    }
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: "networkidle" });
    await page.locator("[data-testid='unconfirmed-official-fields']").waitFor();
  });

  await step("(2) Teacher confirms name → used after rename + reload; clears demo school → stays empty", async () => {
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: "networkidle" });
    await page.locator("button:has-text('ยืนยันว่าเป็นข้อมูลจริง')").click();
    await page.locator("[data-testid='unconfirmed-official-fields']").waitFor({ state: "detached" });
    // ล้างโรงเรียน: ช่องว่างที่ครูบันทึกเอง
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("teacher_hub_profile_v1") || "{}");
      p.schoolName = "";
      localStorage.setItem("teacher_hub_profile_v1", JSON.stringify(p));
    });
    assert.equal(await renameOnProfile("ชื่ออีกครั้ง"), null, "rename after confirm must save");
    assert.equal((await rawProfile()).displayName, "ชื่ออีกครั้ง", "rename saved");
    await page.reload({ waitUntil: "networkidle" });
    await newPlan("DOC6D1_CONFIRMED");
    const rec = await findRec("DOC6D1_CONFIRMED");
    assert.equal(rec.input.teacherName, DEMO.fullName, "confirmed name used as entered");
    assert.equal(rec.input.schoolName, "", "cleared school stays empty");
    await openPlan("DOC6D1_CONFIRMED");
    const out = await exportsFor("confirmed");
    assert.ok(out.dossier.includes(DEMO_NAME_CORE), "confirmed name exported");
    assert.ok(!out.dossier.includes(DEMO.schoolName!), "cleared school not exported");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "after_confirm.png") });
  });

  await browser.close();
  globalThis.fetch = realFetch;
  fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ simulated: true, blockedNodeCalls, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\nblocked Node external calls: ${blockedNodeCalls.length}`);
  console.log(`DOC-6D1 E2E (SIMULATED provider, real route handler): ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
