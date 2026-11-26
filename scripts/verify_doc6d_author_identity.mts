// DOC-6D Browser E2E (SIMULATED provider): ชื่อ ตำแหน่ง หน่วยงาน และสังกัดของผู้จัดทำมาจากช่องที่ครูกรอกจริง
// หน้าโปรไฟล์ → สร้างแผน → แฟ้ม วPA (Dossier) → reload → ดาวน์โหลด Word แผน/Dossier
// - browser ยิง /api/ai-lesson-plan → script ส่งต่อให้ route handler จริง (POST) ในโปรเซสนี้
// - จำลองเฉพาะ fetch ไป Pollinations (ไม่ตั้งคีย์ Gemini) และบล็อก network ภายนอกของ browser ทั้งหมด
// - ไม่ใช่การพิสูจน์ Live AI หรือ Live Supabase (ไม่เขียน Supabase จริง)
// Usage: (dev server on :3000) npx tsx scripts/verify_doc6d_author_identity.mts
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
const OUTPUT_DIR = path.join(process.cwd(), "output", "doc6d-verification");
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
  standards: "มาตรฐาน ว 2.2",
  keyConcept: "DOC6D_CONCEPT แรงและการเคลื่อนที่",
  learningContent: "แรงผลักและแรงดึง",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำ DOC6D", subBullets: ["a", "b"] }],
  teacherName: "PROVIDER_TEACHER",
  schoolName: "PROVIDER_SCHOOL",
};
// ข้อมูลผู้จัดทำที่แต่งขึ้น/ค่าตัวอย่าง ที่ห้ามปรากฏในเอกสาร
const FABRICATED = [
  "PROVIDER_",
  "สมศรี",
  "ใจดีเลิศ",
  "ค.ศ. 2",
  "ชำนาญการ",
  "Lv.",
  "สำนักงานเขตพื้นที่การศึกษา",
  "สถานศึกษาขั้นพื้นฐาน",
  "บ้านหนองบัว",
  "โรงเรียนอนุบาลและประถมศึกษา",
];
const authorParts = (html: string) => html.replace(/หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน/g, "");
const NAME = "นางสาวสังเคราะห์ <ทดสอบ> & จริง";
const NAME_ESCAPED = "นางสาวสังเคราะห์ &lt;ทดสอบ&gt; &amp; จริง";
const SCHOOL = "โรงเรียนสังเคราะห์วิทยา";
const OFFICE = "สพป.สังเคราะห์ เขต 9";
const GAME_RANK = "Lv. 99 ครูเกมเมอร์";

const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init?: any) => {
  const u = String(url);
  if (!u.startsWith("https://text.pollinations.ai/")) return realFetch(url, init);
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(GENERATE_REPLY) } }] }), { status: 200 });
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
const assertNoFabricated = (text: string, label: string) => {
  for (const f of FABRICATED) assert.ok(!authorParts(text).includes(f), `${label} must not contain ${f}`);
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
    { name: "dev_user_id", value: "doc6d-user", domain: "localhost", path: "/" },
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

  const rawProfile = () => page.evaluate(() => JSON.parse(localStorage.getItem("teacher_hub_profile_v1") || "{}"));
  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`) || "[]"));
  const findRec = async (topic: string) => (await readSaved()).find((r: any) => r.input.topic === topic);
  const gotoPlans = async () => {
    await page.goto(`${BASE}/dashboard/ai-lesson-plan`, { waitUntil: "networkidle" });
    const btn = page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first();
    if (await btn.isVisible().catch(() => false)) await btn.click();
    await page.waitForTimeout(400);
  };
  const gotoProfile = async () => {
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
  };
  const field = (placeholder: string) => page.locator(`input[placeholder='${placeholder}']`).first();
  const saveProfile = async () => {
    await page.locator("button:has-text('บันทึกการเปลี่ยนแปลงทั้งหมด')").click();
    await page.locator("text=บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว!").waitFor();
  };
  const download = async (trigger: () => Promise<void>, name: string) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), trigger()]);
    const file = path.join(OUTPUT_DIR, name);
    await dl.saveAs(file);
    return fs.readFileSync(file, "utf8");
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
  const exportsFor = async (label: string) => {
    const planDoc = await download(() => page.locator("button:has-text('Word (.doc)')").first().click(), `${label}_plan.doc`);
    await page.locator("button:has-text('แฟ้มเอกสาร วPA ฉบับเต็ม')").first().click();
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").waitFor();
    const footer = await page.locator("span:has-text('ครูผู้สอน:')").last().locator("..").innerText();
    const dossier = await download(() => page.locator("button:has-text('📥 ดาวน์โหลด Word (.doc)')").first().click(), `${label}_dossier.doc`);
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").click();
    return { planDoc, dossier, footer };
  };

  await step("No profile → plan, Dossier UI footer and both Word files have no invented name, rank, office or affiliation", async () => {
    await newPlan("DOC6D_EMPTY");
    await page.reload({ waitUntil: "networkidle" });
    await openPlan("DOC6D_EMPTY");
    const { planDoc, dossier, footer } = await exportsFor("no_profile");
    assertNoFabricated(planDoc, "plan Word");
    assertNoFabricated(dossier, "Dossier Word");
    assertNoFabricated(footer, "Dossier footer");
    assert.ok(footer.includes("ครูผู้สอน: ยังไม่ได้ระบุ") && footer.includes("โรงเรียน: ยังไม่ได้ระบุ"), footer);
    assert.ok(dossier.includes("ตำแหน่ง ........................................"), "rank is a fill line");
    assert.deepEqual(Object.keys(await rawProfile()), [], "nothing persisted into profile");
  });

  await step("Profile form shows only entered values; saving name + phone does not persist demo school/office/director", async () => {
    await gotoProfile();
    assert.equal(await field("เช่น สหัสวรรษ สารธรรม").inputValue(), "", "no demo full name in form");
    assert.equal(await field("เช่น โรงเรียนบ้านหนองบัว").inputValue(), "", "no demo school in form");
    await field("เช่น สหัสวรรษ สารธรรม").fill(NAME);
    await field("เช่น 081-234-5678").fill("090-000-0000");
    await saveProfile();
    const saved = await rawProfile();
    assert.equal(saved.fullName, NAME);
    const demo = getDefaultTeacherProfile();
    for (const key of ["schoolName", "educationalServiceArea", "affiliation", "directorName", "academicHeadName", "email"] as const) {
      assert.ok(saved[key] === undefined || saved[key] === "", `${key} must not be saved as demo (${saved[key]})`);
      assert.notEqual(saved[key], demo[key]);
    }
  });

  await step("Real school/office entered → new plan UI footer and both Word files match; game rank never shown as official rank", async () => {
    await gotoProfile();
    await field("เช่น โรงเรียนบ้านหนองบัว").fill(SCHOOL);
    await field("เช่น สำนักงานเขตพื้นที่การศึกษา หรือสังกัดสถานศึกษา").fill(OFFICE);
    await saveProfile();
    await page.evaluate((rank) => {
      const p = JSON.parse(localStorage.getItem("teacher_hub_profile_v1") || "{}");
      localStorage.setItem("teacher_hub_profile_v1", JSON.stringify({ ...p, rankTitle: rank }));
    }, GAME_RANK);
    await newPlan("DOC6D_REAL");
    const rec = await findRec("DOC6D_REAL");
    assert.equal(rec.input.teacherName, NAME);
    assert.equal(rec.input.schoolName, SCHOOL);
    assert.equal(rec.input.educationalServiceArea, OFFICE);
    await page.reload({ waitUntil: "networkidle" });
    await openPlan("DOC6D_REAL");
    const { planDoc, dossier, footer } = await exportsFor("real");
    assert.ok(footer.includes(`ครู${NAME}`) && footer.includes(SCHOOL), footer);
    for (const [label, html] of [["plan Word", planDoc], ["Dossier Word", dossier]] as const) {
      assert.ok(html.includes(NAME_ESCAPED), `${label}: escaped teacher name`);
      assert.ok(!html.includes("<ทดสอบ>"), `${label}: raw markup never emitted`);
      assert.ok(html.includes(SCHOOL), `${label}: school`);
      assert.ok(!html.includes("Lv. 99") && !html.includes("ครูเกมเมอร์"), `${label}: game rank absent`);
      assertNoFabricated(html, label);
    }
    assert.ok(dossier.includes(OFFICE), "Dossier office from profile field with the same meaning");
  });

  await step("Teacher clears office → profile reload empty; new plan exports have no office; earlier plan keeps its own", async () => {
    await gotoProfile();
    await field("เช่น สำนักงานเขตพื้นที่การศึกษา หรือสังกัดสถานศึกษา").fill("");
    await saveProfile();
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    assert.equal(await field("เช่น สำนักงานเขตพื้นที่การศึกษา หรือสังกัดสถานศึกษา").inputValue(), "");
    assert.equal((await rawProfile()).educationalServiceArea, "");
    await newPlan("DOC6D_CLEARED");
    await page.reload({ waitUntil: "networkidle" });
    await openPlan("DOC6D_CLEARED");
    const cleared = await exportsFor("cleared");
    assert.ok(!cleared.dossier.includes(OFFICE), "cleared office stays empty");
    assertNoFabricated(cleared.dossier, "Dossier Word");

    await openPlan("DOC6D_REAL");
    const earlier = await exportsFor("earlier_after_clear");
    assert.ok(earlier.dossier.includes(OFFICE), "saved plan keeps its own office");
  });

  await step("Profile change later does not silently rewrite a saved plan's author data", async () => {
    await gotoProfile();
    await field("เช่น สหัสวรรษ สารธรรม").fill("ครูคนใหม่ DOC6D");
    await field("เช่น โรงเรียนบ้านหนองบัว").fill("โรงเรียนใหม่ DOC6D");
    await saveProfile();
    await openPlan("DOC6D_REAL");
    const { dossier, footer } = await exportsFor("after_profile_change");
    assert.ok(dossier.includes(NAME_ESCAPED) && dossier.includes(SCHOOL));
    assert.ok(!dossier.includes("ครูคนใหม่") && !dossier.includes("โรงเรียนใหม่ DOC6D"));
    assert.ok(footer.includes(SCHOOL) && !footer.includes("โรงเรียนใหม่"), footer);
  });

  await step("Legacy profile with demo-equal official values is kept, unused until confirmed, then used", async () => {
    const demo = getDefaultTeacherProfile();
    await page.evaluate((demo) => localStorage.setItem("teacher_hub_profile_v1", JSON.stringify(demo)), demo);
    await gotoProfile();
    await page.locator("[data-testid='unconfirmed-official-fields']").waitFor();
    assert.equal(await field("เช่น โรงเรียนบ้านหนองบัว").inputValue(), "", "pending field shown empty in form");
    assert.equal((await rawProfile()).schoolName, demo.schoolName, "legacy value not deleted");
    await newPlan("DOC6D_LEGACY");
    let rec = await findRec("DOC6D_LEGACY");
    assert.equal(rec.input.schoolName, "", "unconfirmed demo school not used");
    assert.equal(rec.input.teacherName, "", "unconfirmed demo name not used");

    await gotoProfile();
    await page.locator("button:has-text('ยืนยันว่าเป็นข้อมูลจริง')").click();
    await page.locator("[data-testid='unconfirmed-official-fields']").waitFor({ state: "detached" });
    assert.equal(await field("เช่น โรงเรียนบ้านหนองบัว").inputValue(), demo.schoolName, "confirmed value shown");
    await newPlan("DOC6D_CONFIRMED");
    rec = await findRec("DOC6D_CONFIRMED");
    assert.equal(rec.input.schoolName, demo.schoolName, "confirmed value used as entered");
    await page.screenshot({ path: path.join(OUTPUT_DIR, "after_confirm.png") });
  });

  await browser.close();
  globalThis.fetch = realFetch;
  fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ simulated: true, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\nDOC-6D E2E (SIMULATED provider, real route handler): ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
