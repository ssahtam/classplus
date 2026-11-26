// DOC-6B Browser E2E (SIMULATED provider): ชื่อ/รหัสครู ความเห็นพี่เลี้ยง และบันทึกหลังสอนต้องมาจากผู้กรอกจริง
// - browser ยิง /api/ai-lesson-plan → script ส่งต่อให้ route handler จริง (POST) ในโปรเซสนี้
// - จำลองเฉพาะ fetch ไป Pollinations (ไม่ตั้งคีย์ Gemini) และบล็อก network ภายนอกของ browser ทั้งหมด
// - ไม่ใช่การพิสูจน์ Live AI หรือ Live Supabase
// Usage: (dev server on :3000) npx tsx scripts/verify_doc6b_authorship_fields.mts
import { chromium, type Page } from "playwright";
import fs from "fs";
import path from "path";
import assert from "assert/strict";
import { POST } from "../src/app/api/ai-lesson-plan/route";
// SYSTEM-7: DOC_BASE ชี้ server แยกได้ (ค่าเริ่มต้น :3000 เดิม); แผน/แสตมป์อยู่ที่คีย์ของบัญชี dev_user_id (`classplus:acct:<id>:lessonPlans.v1`)
const DOC_BASE = process.env.DOC_BASE || "http://localhost:3000";
const DOC_BASE_IP = DOC_BASE.replace("localhost", "127.0.0.1");

const BASE = `${DOC_BASE}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "doc6b-verification");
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

const FAKE_POST_NOTES = {
  mentorFeedback: "PROVIDER_FAKE_APPROVAL เห็นควรอนุมัติให้นำไปใช้",
  observationsAndProblems: "PROVIDER_FAKE_OBS",
  suggestionsAndSolutions: "PROVIDER_FAKE_SOL",
  improvementsAfterFix: "PROVIDER_FAKE_OUT",
  totalStudents: "30",
  kpaSummary: { kPassedPercent: "93.33" },
};
const GENERATE_REPLY = {
  standards: "มาตรฐาน ว 1.2",
  keyConcept: "DOC6B_CONCEPT พืชใช้แสงสร้างอาหาร",
  learningContent: "คลอโรฟิลล์",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำเดิม DOC6B", subBullets: ["a", "b"] }],
  teacherName: "PROVIDER_FAKE_TEACHER",
  teacherCode: "PROVIDER_FAKE_CODE",
  postNotes: FAKE_POST_NOTES,
};
const REFINE_REPLY = {
  introSteps: [{ stepNumber: 1, description: "ขั้นนำใหม่ DOC6B_REFINED", subBullets: ["x", "y"] }],
  teacherName: "PROVIDER_FAKE_TEACHER",
  postNotes: FAKE_POST_NOTES,
};
const FABRICATED = ["ssahtam", "B80BC255BA", "คุณครูผู้สอนประจำรายวิชา", "PROVIDER_FAKE", "93.33", "30 คน", "สมศรี ใจดีเลิศ"];

// เฉพาะ provider ภายนอกที่จำลอง — route handler/normalize/validator เป็นโค้ดจริง
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init?: any) => {
  const u = String(url);
  if (!u.startsWith("https://text.pollinations.ai/")) return realFetch(url, init);
  const body = JSON.parse(init?.body || "{}");
  const userMsg: string = body.messages?.find((m: any) => m.role === "user")?.content || "";
  const reply = userMsg.includes("คำสั่งแก้ไขจากคุณครู") ? REFINE_REPLY : GENERATE_REPLY;
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }), { status: 200 });
}) as typeof fetch;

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
const withoutBlankOptions = (html: string) => html.replace(/◻[^<]*/g, "");

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    acceptDownloads: true,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  });
  const apiBodies: any[] = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(`${BASE}/api/ai-lesson-plan`)) {
      apiBodies.push(JSON.parse(req.postData() || "{}"));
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
    { name: "dev_user_id", value: "doc6b-user", domain: "localhost", path: "/" },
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
    localStorage.removeItem("teacher_hub_profile_v1"); // ไม่มีข้อมูลครูในโปรไฟล์
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`, "[]");
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonStamps.v1`, JSON.stringify({ count: 5, lastRefill: today }));
  }, today);
  await page.reload({ waitUntil: "networkidle" });

  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`) || "[]"));
  const gotoStudio = async () => {
    const btn = page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first();
    if (await btn.isVisible().catch(() => false)) await btn.click();
    await page.waitForTimeout(400);
  };
  const downloadWord = async (name: string) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("button:has-text('Word (.doc)')").first().click()]);
    const file = path.join(OUTPUT_DIR, name);
    await dl.saveAs(file);
    return fs.readFileSync(file, "utf8");
  };
  const mentorBox = () => page.locator("textarea[placeholder*='ความคิดเห็นครูพี่เลี้ยง']").first();
  const obsBox = () => page.locator("label:has-text('ข้อสังเกต / ปัญหาที่พบ') + textarea").first();

  await gotoStudio();

  await step("Generate without teacher data → no fabricated name/code/approval/stats; reopen + Word export clean", async () => {
    await page.locator("button:has-text('สร้างแผนใหม่')").first().click();
    await page.locator("button:has-text('กรอกข้อมูลทั้งหมด')").first().click();
    await page.locator("input[placeholder*='มาตราตัวสะกดแม่กบ']").first().fill("DOC6B_TOPIC");
    await page.locator("button:has-text('สร้างทันทีด้วย AI ในระบบ')").first().click();
    await page.locator("[role='status']:has-text('สร้างแผน')").last().waitFor({ timeout: 20000 });
    const sent = apiBodies.find((b) => b.action === "generate");
    assert.equal((sent.input.teacherName || "").trim(), "", "no default/display name sent");
    const rec = (await readSaved())[0];
    assert.equal(rec.plan.teacherName, "");
    assert.equal(rec.plan.teacherCode, "");
    assert.equal(rec.plan.postNotes.mentorFeedback, "");
    assert.equal(rec.plan.postNotes.observationsAndProblems, "");
    assert.equal(rec.plan.postNotes.totalStudents, "");
    const body = await page.locator("body").innerText();
    for (const f of FABRICATED) assert.ok(!body.includes(f), `UI must not show ${f}`);

    await page.reload({ waitUntil: "networkidle" });
    await gotoStudio();
    await page.locator("text=DOC6B_TOPIC").first().click();
    await page.waitForTimeout(400);
    const doc = withoutBlankOptions(await downloadWord("generated_no_teacher.doc"));
    for (const f of FABRICATED) assert.ok(!doc.includes(f), `Word export must not contain ${f}`);
    assert.ok(!/เห็นควร/.test(doc), "no approval wording outside unchecked options");
    assert.ok(doc.includes("ยังไม่ได้บันทึก"));
  });

  const MENTOR = "  ความเห็นจริงของพี่เลี้ยง DOC6B\nบรรทัดสอง & <ทดสอบ>  ";
  const OBS = "ข้อสังเกตจริงของครู DOC6B ✓ 12/30";

  await step("Teacher notes survive AI activity refinement byte-for-byte", async () => {
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await mentorBox().fill(MENTOR);
    await obsBox().fill(OBS);
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.waitForTimeout(400);
    let rec = (await readSaved()).find((r: any) => r.input.topic === "DOC6B_TOPIC");
    assert.equal(rec.plan.postNotes.mentorFeedback, MENTOR);

    await page.locator("textarea[placeholder*='ลดเวลาเหลือ 40 นาที']").first().fill("ปรับขั้นนำให้เป็นเกม");
    await page.locator("button:has-text('ปรับปรุงด้วย AI')").first().click();
    await page.locator("[role='status']:has-text('ปรับปรุงแผน')").last().waitFor({ timeout: 20000 });
    rec = (await readSaved()).find((r: any) => r.input.topic === "DOC6B_TOPIC");
    assert.equal(rec.plan.introSteps[0].description, "ขั้นนำใหม่ DOC6B_REFINED", "activity changed");
    assert.equal(rec.plan.postNotes.mentorFeedback, MENTOR, "mentor text identical");
    assert.equal(rec.plan.postNotes.observationsAndProblems, OBS, "observation text identical");
    assert.equal(rec.plan.postNotes.suggestionsAndSolutions, "");
    assert.equal(rec.plan.teacherName, "");
    assert.ok(!(await page.locator("body").innerText()).includes("PROVIDER_FAKE"));
  });

  await step("Teacher clears mentor feedback → stays empty after reopen and export", async () => {
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await mentorBox().fill("");
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.waitForTimeout(400);
    await page.reload({ waitUntil: "networkidle" });
    await gotoStudio();
    await page.locator("text=DOC6B_TOPIC").first().click();
    await page.waitForTimeout(400);
    const rec = (await readSaved()).find((r: any) => r.input.topic === "DOC6B_TOPIC");
    assert.equal(rec.plan.postNotes.mentorFeedback, "");
    assert.equal(rec.plan.postNotes.observationsAndProblems, OBS, "other note untouched");
    const doc = withoutBlankOptions(await downloadWord("cleared_mentor.doc"));
    assert.ok(!/เห็นควร|ความเห็นจริงของพี่เลี้ยง/.test(doc));
    assert.ok(doc.includes("ข้อสังเกตจริงของครู DOC6B"));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "after_clear.png") });
  });

  await browser.close();
  globalThis.fetch = realFetch;
  fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ simulated: true, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\nDOC-6B E2E (SIMULATED provider, real route handler): ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
