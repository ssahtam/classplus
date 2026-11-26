// DOC-6C Browser E2E (SIMULATED provider): ชื่อโรงเรียน สมรรถนะ และคุณลักษณะต้องตรงกับที่ครูกรอก
// UI → บันทึก → reload/เปิดกลับ → refine → ดาวน์โหลด Word แผน และ Word แฟ้ม วPA (Dossier)
// - browser ยิง /api/ai-lesson-plan → script ส่งต่อให้ route handler จริง (POST) ในโปรเซสนี้
// - จำลองเฉพาะ fetch ไป Pollinations (ไม่ตั้งคีย์ Gemini) และบล็อก network ภายนอกของ browser ทั้งหมด
// - ไม่ใช่การพิสูจน์ Live AI หรือ Live Supabase
// Usage: (dev server on :3000) npx tsx scripts/verify_doc6c_school_competency.mts
import { chromium, type Page } from "playwright";
import fs from "fs";
import path from "path";
import assert from "assert/strict";
import { POST } from "../src/app/api/ai-lesson-plan/route";
// SYSTEM-7: DOC_BASE ชี้ server แยกได้ (ค่าเริ่มต้น :3000 เดิม); แผน/แสตมป์อยู่ที่คีย์ของบัญชี dev_user_id (`classplus:acct:<id>:lessonPlans.v1`)
const DOC_BASE = process.env.DOC_BASE || "http://localhost:3000";
const DOC_BASE_IP = DOC_BASE.replace("localhost", "127.0.0.1");

const BASE = `${DOC_BASE}`;
const OUTPUT_DIR = path.join(process.cwd(), "output", "doc6c-verification");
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

// provider พยายามใส่โรงเรียนและรายการที่ครูไม่ได้เลือก (ไม่ส่งสมรรถนะ → ต้องว่าง ไม่เติมเอง)
const GENERATE_REPLY = {
  standards: "มาตรฐาน ว 3.2",
  keyConcept: "DOC6C_CONCEPT น้ำหมุนเวียน",
  learningContent: "การระเหย",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำเดิม DOC6C", subBullets: ["a", "b"] }],
  schoolName: "PROVIDER_SCHOOL",
  characteristics: ["PROVIDER_CHARACTERISTIC"],
};
const REFINE_REPLY = {
  introSteps: [{ stepNumber: 1, description: "ขั้นนำใหม่ DOC6C_REFINED", subBullets: ["x", "y"] }],
  schoolName: "PROVIDER_SCHOOL",
  competencies: ["PROVIDER_COMPETENCY"],
  characteristics: ["PROVIDER_CHARACTERISTIC"],
};
const DEMO = [
  "PROVIDER_",
  "โรงเรียนอนุบาลและประถมศึกษา",
  "บ้านหนองบัว",
  "สถานศึกษาในสังกัด",
  "โรงเรียนสังกัดการศึกษาขั้นพื้นฐาน",
  "ครูชำนาญการ • ระดับมาตรฐาน",
];
const UNSELECTED = ["ความสามารถในการคิดเชิงวิเคราะห์และสร้างสรรค์", "ความสามารถในการใช้เทคโนโลยี", "กตัญญูกตเวที", "ความสามารถในการใช้ทักษะชีวิตและการทำงานร่วมกัน"];
// (คำในข้อความจุดประสงค์ เช่น "มุ่งมั่นในการทำงาน" ไม่ใช่รายการอนุมาน — หัวข้อ 5–6 ตรวจด้วย deepEqual แล้ว)
const PROFILE_SCHOOL = "โรงเรียนโปรไฟล์ใหม่ DOC6C";
const SCHOOL = "โรงเรียน E2E <สังเคราะห์> & ทดสอบ";
const SCHOOL_ESCAPED = "โรงเรียน E2E &lt;สังเคราะห์&gt; &amp; ทดสอบ";
const COMPETENCIES = ["ความสามารถในการแก้ปัญหา", "ความสามารถในการสื่อสาร <ทีม>"];
const COMPETENCIES_ESCAPED = ["ความสามารถในการแก้ปัญหา", "ความสามารถในการสื่อสาร &lt;ทีม&gt;"];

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
/** รายการในหัวข้อ 5/6 ของไฟล์ (ถึงหัวข้อถัดไป) */
const sectionItems = (html: string, heading: string, next: string) => {
  const start = html.indexOf(heading);
  assert.ok(start >= 0, `missing heading ${heading}`);
  const part = html.slice(start, html.indexOf(next, start));
  return [...part.matchAll(/<p[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);
};
const assertLists = (html: string, competencies: string[], characteristics: string[], label: string) => {
  assert.deepEqual(sectionItems(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์"), competencies, `${label}: competencies`);
  assert.deepEqual(sectionItems(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้"), characteristics, `${label}: characteristics`);
  for (const u of UNSELECTED) assert.ok(!html.includes(u), `${label} must not infer ${u}`);
  assert.ok(!html.includes("☑"), `${label}: no pre-ticked boxes`);
};
const assertNoDemo = (text: string, label: string) => {
  for (const d of DEMO) assert.ok(!text.includes(d), `${label} must not contain ${d}`);
};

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
    { name: "dev_user_id", value: "doc6c-user", domain: "localhost", path: "/" },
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
    localStorage.removeItem("teacher_hub_profile_v1"); // ไม่มีโปรไฟล์โรงเรียน
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`, "[]");
    localStorage.setItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonStamps.v1`, JSON.stringify({ count: 9, lastRefill: today }));
  }, today);
  await page.reload({ waitUntil: "networkidle" });

  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem(`classplus:acct:${document.cookie.match(/(?:^|; )dev_user_id=([^;]+)/)?.[1] ?? "dev-user-id"}:lessonPlans.v1`) || "[]"));
  const findRec = async (topic: string) => (await readSaved()).find((r: any) => r.input.topic === topic);
  const gotoStudio = async () => {
    const btn = page.locator("button:has-text('AI สตูดิโอสร้างแผนการสอน')").first();
    if (await btn.isVisible().catch(() => false)) await btn.click();
    await page.waitForTimeout(400);
  };
  const reopen = async (topic: string) => {
    await page.reload({ waitUntil: "networkidle" });
    await gotoStudio();
    await page.locator(`text=${topic}`).first().click();
    await page.waitForTimeout(500);
  };
  const download = async (trigger: () => Promise<void>, name: string) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), trigger()]);
    const file = path.join(OUTPUT_DIR, name);
    await dl.saveAs(file);
    return fs.readFileSync(file, "utf8");
  };
  const downloadPlanWord = (name: string) =>
    download(() => page.locator("button:has-text('Word (.doc)')").first().click(), name);
  const downloadDossierWord = async (name: string) => {
    await page.locator("button:has-text('แฟ้มเอกสาร วPA ฉบับเต็ม')").first().click();
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").waitFor();
    const footer = await page.locator("span:has-text('โรงเรียน:')").last().innerText();
    const html = await download(() => page.locator("button:has-text('📥 ดาวน์โหลด Word (.doc)')").first().click(), name);
    await page.locator("button[aria-label='ปิดแฟ้มเอกสาร']").click();
    return { html, footer };
  };
  const generateFromFullForm = async (topic: string, chips: string[]) => {
    await page.locator("button:has-text('สร้างแผนใหม่')").first().click();
    await page.locator("button:has-text('กรอกข้อมูลทั้งหมด')").first().click();
    await page.locator("input[placeholder*='มาตราตัวสะกดแม่กบ']").first().fill(topic);
    for (const chip of chips) await page.locator(`button:has-text('${chip}')`).first().click();
    await page.locator("button:has-text('สร้างทันทีด้วย AI ในระบบ')").first().click();
    await page.locator("[role='status']:has-text('สร้างแผน')").last().waitFor({ timeout: 20000 });
    await page.waitForTimeout(400);
  };
  const schoolLabel = () => page.locator("[data-testid='plan-school-name']").first().innerText();

  await gotoStudio();

  await step("No profile school + 1 selected characteristic → UI, save, reload, plan Word and Dossier Word agree; no demo school or inferred items", async () => {
    await generateFromFullForm("DOC6C_TOPIC", ["ซื่อสัตย์สุจริต"]);
    const sent = apiBodies.find((b) => b.action === "generate");
    assert.equal((sent.input.schoolName || "").trim(), "", "no demo school sent");
    assert.deepEqual(sent.input.characteristics, ["ซื่อสัตย์สุจริต"]);
    const rec = await findRec("DOC6C_TOPIC");
    assert.equal(rec.plan.schoolName, "");
    assert.deepEqual(rec.plan.competencies, [], "provider omitted competencies → empty, not template");
    assert.deepEqual(rec.plan.characteristics, ["ซื่อสัตย์สุจริต"], "teacher selection wins over provider");
    assert.equal(await schoolLabel(), "ยังไม่ได้ระบุ");
    await page.locator("[data-testid='competencies-empty']").waitFor();
    assertNoDemo(await page.locator("body").innerText(), "UI");

    await reopen("DOC6C_TOPIC");
    assert.equal(await schoolLabel(), "ยังไม่ได้ระบุ");
    const doc = await downloadPlanWord("no_school_plan.doc");
    assertNoDemo(doc, "plan Word");
    assert.ok(doc.includes("<b>สถานศึกษา</b> ........................................"), "blank school slot");
    assertLists(doc, ["ยังไม่ได้ระบุ"], ["ซื่อสัตย์สุจริต"], "plan Word");
    const dossier = await downloadDossierWord("no_school_dossier.doc");
    assertNoDemo(dossier.html, "Dossier Word");
    assert.ok(dossier.footer.includes("ยังไม่ได้ระบุ"), "dossier footer shows empty school");
    assertLists(dossier.html, ["ยังไม่ได้ระบุ"], ["ซื่อสัตย์สุจริต"], "Dossier Word");
  });

  await step("Teacher edits school + several competencies → profile change and AI refine do not overwrite; exports escaped and identical", async () => {
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await page.locator("input[aria-label='สถานศึกษา']").fill(SCHOOL);
    await page.locator("textarea[placeholder*='พิมพ์สมรรถนะบรรทัดละ 1 ข้อ']").fill(COMPETENCIES.join("\n"));
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.waitForTimeout(400);
    let rec = await findRec("DOC6C_TOPIC");
    assert.equal(rec.input.schoolName, SCHOOL);
    assert.equal(rec.plan.schoolName, SCHOOL);

    // ครูเปลี่ยนโปรไฟล์ (หน้าเว็บรับ event ซิงก์ทันที)
    await page.evaluate((school) => {
      const p = { schoolName: school };
      localStorage.setItem("teacher_hub_profile_v1", JSON.stringify(p));
      window.dispatchEvent(new CustomEvent("teacher-hub-profile-updated", { detail: p }));
    }, PROFILE_SCHOOL);
    await page.waitForTimeout(400);
    assert.equal(await schoolLabel(), SCHOOL, "profile change does not overwrite plan school");

    await page.locator("textarea[placeholder*='ลดเวลาเหลือ 40 นาที']").first().fill("ปรับขั้นนำให้เป็นเกม");
    await page.locator("button:has-text('ปรับปรุงด้วย AI')").first().click();
    await page.locator("[role='status']:has-text('ปรับปรุงแผน')").last().waitFor({ timeout: 20000 });
    await page.waitForTimeout(400);
    rec = await findRec("DOC6C_TOPIC");
    assert.equal(rec.plan.introSteps[0].description, "ขั้นนำใหม่ DOC6C_REFINED", "activity changed");
    assert.equal(rec.plan.schoolName, SCHOOL, "refine keeps school");
    assert.deepEqual(rec.plan.competencies, COMPETENCIES, "refine keeps competencies in order");
    assert.deepEqual(rec.plan.characteristics, ["ซื่อสัตย์สุจริต"], "refine keeps characteristics");

    await reopen("DOC6C_TOPIC");
    assert.equal(await schoolLabel(), SCHOOL);
    const body = await page.locator("body").innerText();
    for (const c of COMPETENCIES) assert.ok(body.includes(c), `UI shows ${c}`);
    assertNoDemo(body, "UI");
    assert.ok(!body.includes(PROFILE_SCHOOL), "profile school not applied to existing plan");
    const doc = await downloadPlanWord("edited_plan.doc");
    const dossier = await downloadDossierWord("edited_dossier.doc");
    for (const [label, html] of [["plan Word", doc], ["Dossier Word", dossier.html]] as const) {
      assert.ok(html.includes(SCHOOL_ESCAPED), `${label}: escaped teacher school`);
      assert.ok(!html.includes("<สังเคราะห์>") && !html.includes("<ทีม>"), `${label}: raw markup never emitted`);
      assert.ok(!html.includes(PROFILE_SCHOOL), `${label}: no profile school`);
      assertNoDemo(html, label);
      assertLists(html, COMPETENCIES_ESCAPED, ["ซื่อสัตย์สุจริต"], label);
    }
    assert.ok(!dossier.html.includes("โรงเรียนโรงเรียน"), "no doubled prefix");
    assert.ok(dossier.footer.includes(SCHOOL), "dossier footer shows plan school");
  });

  await step("Teacher clears school → stays empty after reload and in both exports (profile school not refilled)", async () => {
    await page.locator("button:has-text('แก้ไขด้วยตนเอง')").first().click();
    await page.locator("input[aria-label='สถานศึกษา']").fill("");
    await page.locator("button:has-text('บันทึกการแก้ไข')").first().click();
    await page.waitForTimeout(400);
    await reopen("DOC6C_TOPIC");
    const rec = await findRec("DOC6C_TOPIC");
    assert.equal(rec.input.schoolName, "");
    assert.equal(rec.plan.schoolName, "");
    assert.equal(await schoolLabel(), "ยังไม่ได้ระบุ");
    const doc = await downloadPlanWord("cleared_plan.doc");
    const dossier = await downloadDossierWord("cleared_dossier.doc");
    for (const html of [doc, dossier.html]) {
      assert.ok(!html.includes("E2E &lt;สังเคราะห์") && !html.includes(PROFILE_SCHOOL), "cleared school stays empty");
      assertNoDemo(html, "export");
      assertLists(html, COMPETENCIES_ESCAPED, ["ซื่อสัตย์สุจริต"], "export after clear");
    }
    await page.screenshot({ path: path.join(OUTPUT_DIR, "after_clear.png") });
  });

  await step("New plan uses the school the teacher saved in profile (semantic match), never the demo default", async () => {
    await generateFromFullForm("DOC6C_NEXT", []);
    const rec = await findRec("DOC6C_NEXT");
    assert.equal(rec.input.schoolName, PROFILE_SCHOOL);
    assert.equal(rec.plan.schoolName, PROFILE_SCHOOL);
    assert.deepEqual(rec.plan.competencies, []);
    assert.deepEqual(rec.plan.characteristics, ["PROVIDER_CHARACTERISTIC"], "no teacher selection → plan content as generated, not inferred by system");
    assert.equal(await schoolLabel(), PROFILE_SCHOOL);
    const old = await findRec("DOC6C_TOPIC");
    assert.equal(old.plan.schoolName, "", "other plan untouched");
  });

  await browser.close();
  globalThis.fetch = realFetch;
  fs.writeFileSync(path.join(OUTPUT_DIR, "results.json"), JSON.stringify({ simulated: true, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\nDOC-6C E2E (SIMULATED provider, real route handler): ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
