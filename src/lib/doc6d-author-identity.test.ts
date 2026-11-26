// DOC-6D: ชื่อ ตำแหน่ง หน่วยงาน และสังกัดของผู้จัดทำต้องมาจากช่องที่ครูกรอกจริง ตลอด profile → plan → Dossier → save/reopen → export
// ทดสอบ storage helper / route handler / builder จริง — จำลองเฉพาะ localStorage และ fetch ไป Pollinations
// ไม่ได้พิสูจน์ Live AI หรือ Live Supabase
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { POST } from "../app/api/ai-lesson-plan/route";
import { EMPTY_INPUT, buildPlanDocumentHtml, type LessonPlanContent, type LessonPlanInput } from "./lesson-plan";
import { normalizeCompleteLessonPlan } from "./thai-curriculum-brain";
import { buildOfficialDossierHtml } from "./official-dossier-builder";
import { BLANK_FILL_LINE, resolvePlanAuthor, withTeacherPrefix } from "./lesson-plan-authorship";
import {
  confirmOfficialProfileFields,
  getDefaultTeacherProfile,
  getEnteredTeacherProfile,
  getStoredTeacherProfile,
  getUnconfirmedOfficialFields,
  getUserEnteredOfficialField,
  getUserEnteredSchoolName,
  getUserEnteredTeacherFullName,
  saveEnteredTeacherProfile,
  saveStoredTeacherProfile,
  setTeacherProfile,
} from "./teacher-profile";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

const KEY = "teacher_hub_profile_v1";
const store = new Map<string, string>();
const raw = () => JSON.parse(store.get(KEY) || "{}");

// ค่าตัวอย่าง/ค่าตายตัวที่ห้ามปรากฏเป็นข้อมูลผู้จัดทำในเอกสาร
const FABRICATED = [
  "สมศรี",
  "ใจดีเลิศ",
  "ค.ศ. 2",
  "ชำนาญการ",
  "Lv.",
  "สำนักงานเขตพื้นที่การศึกษาประถมศึกษา",
  "สำนักงานเขตพื้นที่การศึกษา",
  "สถานศึกษาขั้นพื้นฐาน",
  "บ้านหนองบัว",
  "โรงเรียนอนุบาลและประถมศึกษา",
];
/** ตัดส่วนที่เป็นเนื้อหาแผน (ไม่ใช่ข้อมูลผู้จัดทำ) — เทมเพลตอาจพูดถึง "หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน" */
const authorParts = (html: string) => html.replace(/หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน/g, "");

const INPUT: LessonPlanInput = {
  ...EMPTY_INPUT,
  title: "แรงและการเคลื่อนที่",
  topic: "แรงและการเคลื่อนที่",
  subject: "วิทยาศาสตร์และเทคโนโลยี",
  gradeLevel: "ป.4",
  hours: 1,
};
const PROVIDER_PLAN = {
  standards: "มาตรฐาน ว 2.2",
  keyConcept: "แรงทำให้วัตถุเปลี่ยนการเคลื่อนที่",
  learningContent: "แรงผลักและแรงดึง",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำ", subBullets: ["a", "b"] }],
  teacherName: "PROVIDER_TEACHER",
  schoolName: "PROVIDER_SCHOOL",
};

/** handleNewPlan ในหน้าแผน: เติมข้อมูลผู้จัดทำจากโปรไฟล์ที่ครูบันทึกจริงตอนเริ่มแผนใหม่เท่านั้น */
const newPlanInput = (): LessonPlanInput => ({
  ...INPUT,
  teacherName: getUserEnteredTeacherFullName(),
  schoolName: getUserEnteredSchoolName(),
  educationalServiceArea: getUserEnteredOfficialField("educationalServiceArea"),
  affiliation: getUserEnteredOfficialField("affiliation"),
});
const generate = async (input: LessonPlanInput) => {
  const res = await POST(
    new Request("http://localhost:3000/api/ai-lesson-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
      body: JSON.stringify({ action: "generate", input, provider: "pollinations" }),
    })
  );
  assert.equal(res.status, 200);
  return (await res.json()).plan as LessonPlanContent;
};
const reopen = (input: LessonPlanInput, plan: LessonPlanContent) => {
  const stored = JSON.parse(JSON.stringify({ input, plan }));
  return { input: stored.input as LessonPlanInput, plan: normalizeCompleteLessonPlan(stored.plan, stored.input, stored.plan) };
};
const exportsOf = (input: LessonPlanInput, plan: LessonPlanContent) => [
  buildPlanDocumentHtml(input, plan),
  buildOfficialDossierHtml({ input, plan }),
];

const realFetch = globalThis.fetch;
beforeEach(() => {
  store.clear();
  (globalThis as any).window = globalThis;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  globalThis.fetch = (async (url: any) => {
    if (!String(url).startsWith("https://text.pollinations.ai/")) throw new Error(`unexpected network: ${url}`);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(PROVIDER_PLAN) } }] }), { status: 200 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete (globalThis as any).window;
  delete (globalThis as any).localStorage;
});

describe("DOC-6D: profile storage keeps demo values out of saved data", () => {
  it("no profile → no author fields; generate/reopen/export have no fabricated name, rank, office or affiliation", async () => {
    const { input, plan } = reopen(newPlanInput(), await generate(newPlanInput()));
    assert.deepEqual(resolvePlanAuthor(input, plan), {
      teacherName: "",
      teacherCode: "",
      schoolName: "",
      educationalServiceArea: "",
      affiliation: "",
    });
    for (const html of exportsOf(input, plan)) {
      for (const f of FABRICATED) assert.ok(!authorParts(html).includes(f), `export must not contain ${f}`);
      assert.ok(!html.includes("PROVIDER_"), "provider author data discarded");
    }
    const dossier = buildOfficialDossierHtml({ input, plan });
    assert.ok(dossier.includes(`ตำแหน่ง ${BLANK_FILL_LINE}`), "rank is a blank fill line");
    assert.ok(dossier.includes(`<p style="margin: 2pt 0; color: #475569;">${BLANK_FILL_LINE}</p>`), "office is a blank fill line");
  });

  it("editing one field (avatar / gender / settings) never persists demo values of other fields", () => {
    // TeacherProfileFrame ส่ง object แสดงผลทั้งก้อน (รวมค่าตัวอย่าง) + รูป
    saveStoredTeacherProfile({ ...getStoredTeacherProfile(), avatarPhotoUrl: "data:image/png;base64,AA" });
    // useTeacherProfile.updateProfile รวมค่าแสดงผลก่อนบันทึก
    saveStoredTeacherProfile({ ...getStoredTeacherProfile(), gender: "male", politeParticle: "ครับ" });
    const saved = raw();
    for (const field of ["fullName", "schoolName", "educationalServiceArea", "affiliation", "directorName", "phoneNumber", "email"]) {
      assert.equal(saved[field], undefined, `${field} must not be persisted from demo defaults`);
    }
    assert.equal(saved.avatarPhotoUrl, "data:image/png;base64,AA");
    assert.equal(saved.gender, "male");
    assert.equal(getUserEnteredTeacherFullName(), "");
    assert.equal(getUserEnteredOfficialField("educationalServiceArea"), "");
    // ค่าตัวอย่างยังใช้แสดงผลได้ แต่ฟอร์มแก้ไขเห็นเป็นค่าว่าง
    assert.equal(getStoredTeacherProfile().schoolName, getDefaultTeacherProfile().schoolName);
    assert.equal(getEnteredTeacherProfile().schoolName, undefined);
  });

  it("partial save (SettingsModal / HeroTeacherStudio) keeps the teacher's other fields", () => {
    saveEnteredTeacherProfile({ fullName: "นางสาวจริงใจ สังเคราะห์", schoolName: "โรงเรียนทดสอบจริง" });
    saveStoredTeacherProfile({ displayName: "จริงใจ", gender: "female", politeParticle: "ค่ะ", rankTitle: "Lv. 5", schoolSubtext: "x" });
    assert.equal(getUserEnteredTeacherFullName(), "นางสาวจริงใจ สังเคราะห์");
    assert.equal(getUserEnteredSchoolName(), "โรงเรียนทดสอบจริง");
  });

  it("register/Google setup store only semantically matching fields, no invented fallbacks", () => {
    setTeacherProfile({ displayName: "ครูสมัคร", fullName: "สมัคร ทดสอบ", schoolName: "" });
    assert.equal(raw().affiliation, undefined);
    assert.equal(raw().educationalServiceArea, undefined);
    assert.equal(getUserEnteredTeacherFullName(), "สมัคร ทดสอบ");
    const registerSrc = fs.readFileSync("src/app/register/page.tsx", "utf8");
    assert.ok(!/affiliation:\s*teachingArea/.test(registerSrc), "grade/subject is not an affiliation");
    const googleSrc = fs.readFileSync("src/components/auth/GoogleProfileSetupModal.tsx", "utf8");
    assert.ok(!/\|\|\s*"(โรงเรียน|สถานศึกษาขั้นพื้นฐาน)"/.test(googleSrc), "no fallback school/affiliation");
  });
});

describe("DOC-6D: real author data flows to UI-facing resolver and every export", () => {
  it("teacher-entered name/school/office/affiliation appear (escaped) in plan + dossier; game rank never appears", async () => {
    saveEnteredTeacherProfile({
      fullName: "นายทดสอบ <จริง> & ครบ",
      schoolName: "โรงเรียนสังเคราะห์วิทยา",
      educationalServiceArea: "สพป.สังเคราะห์ เขต 9",
      affiliation: "สพฐ. (สังเคราะห์)",
      rankTitle: "Lv. 99 ครูเกมเมอร์",
    });
    const { input, plan } = reopen(newPlanInput(), await generate(newPlanInput()));
    const author = resolvePlanAuthor(input, plan);
    assert.equal(author.teacherName, "นายทดสอบ <จริง> & ครบ");
    assert.equal(author.educationalServiceArea, "สพป.สังเคราะห์ เขต 9");
    const dossier = buildOfficialDossierHtml({ input, plan });
    assert.ok(dossier.includes("ครูนายทดสอบ &lt;จริง&gt; &amp; ครบ"));
    assert.ok(!dossier.includes("<จริง>"));
    assert.ok(dossier.includes("สพป.สังเคราะห์ เขต 9"));
    assert.ok(dossier.includes("สพฐ. (สังเคราะห์)"));
    for (const html of exportsOf(input, plan)) {
      assert.ok(!html.includes("Lv. 99") && !html.includes("ครูเกมเมอร์"), "game level is not an official rank");
      assert.ok(!html.includes("PROVIDER_"));
    }
    const modalSrc = fs.readFileSync("src/components/dashboard/OfficialDossierModal.tsx", "utf8");
    assert.ok(!/rankTitle|displayName \|\| "สมศรี"|สำนักงานเขตพื้นที่การศึกษาประถมศึกษา/.test(modalSrc), "modal passes no game rank / demo name / fixed office");
  });

  it("teacher prefix is not doubled; explicit rank (when a caller has a real one) is used", () => {
    assert.equal(withTeacherPrefix("ครูมานี"), "ครูมานี");
    assert.equal(withTeacherPrefix("คุณครูมานี"), "คุณครูมานี");
    assert.equal(withTeacherPrefix("มานี"), "ครูมานี");
    const html = buildOfficialDossierHtml({ input: { ...INPUT, teacherName: "ครูมานี" }, plan: {} as LessonPlanContent, teacherRank: "ครู" });
    assert.ok(!html.includes("ครูครูมานี"));
    assert.ok(html.includes("ตำแหน่ง ครู"));
  });

  it("cleared profile field stays empty for new plans, after reopen and in exports", async () => {
    saveEnteredTeacherProfile({ fullName: "ครูล้างข้อมูล", educationalServiceArea: "สพป.เดิม" });
    saveEnteredTeacherProfile({ fullName: "", educationalServiceArea: "" });
    assert.equal(raw().fullName, "");
    assert.equal(getUserEnteredTeacherFullName(), "");
    const { input, plan } = reopen(newPlanInput(), await generate(newPlanInput()));
    for (const html of exportsOf(input, plan)) {
      assert.ok(!html.includes("ครูล้างข้อมูล") && !html.includes("สพป.เดิม"));
    }
  });

  it("changing the profile later never rewrites a saved plan's author data", async () => {
    saveEnteredTeacherProfile({ fullName: "ครูเจ้าของแผน", schoolName: "โรงเรียนเดิม", educationalServiceArea: "สพป.เดิม" });
    const saved = JSON.parse(JSON.stringify({ input: newPlanInput(), plan: await generate(newPlanInput()) }));
    saveEnteredTeacherProfile({ fullName: "ครูคนใหม่", schoolName: "โรงเรียนใหม่", educationalServiceArea: "สพป.ใหม่" });
    const { input, plan } = reopen(saved.input, saved.plan);
    const dossier = buildOfficialDossierHtml({ input, plan });
    assert.ok(dossier.includes("ครูเจ้าของแผน") && dossier.includes("โรงเรียนเดิม") && dossier.includes("สพป.เดิม"));
    assert.ok(!dossier.includes("ครูคนใหม่") && !dossier.includes("โรงเรียนใหม่") && !dossier.includes("สพป.ใหม่"));
  });
});

describe("DOC-6D: legacy data is kept, not guessed", () => {
  it("legacy profile with demo-equal official values: kept in storage, unused in documents until the teacher confirms", () => {
    const demo = getDefaultTeacherProfile();
    store.set(KEY, JSON.stringify({ ...demo })); // บันทึกจากโค้ดเดิม (ไม่ทราบที่มา)
    assert.deepEqual(getUnconfirmedOfficialFields().sort(), ["affiliation", "educationalServiceArea", "fullName", "schoolName"]);
    assert.equal(getUserEnteredTeacherFullName(), "");
    assert.equal(getUserEnteredSchoolName(), "");
    assert.equal(getEnteredTeacherProfile().schoolName, "", "edit form shows it blank pending confirmation");
    assert.equal(raw().schoolName, demo.schoolName, "not deleted retroactively");
    assert.equal(raw().directorName, demo.directorName, "non-official legacy data untouched");

    confirmOfficialProfileFields(["schoolName"]);
    assert.equal(getUserEnteredSchoolName(), demo.schoolName, "confirmed value is used as entered");
    assert.equal(getUserEnteredTeacherFullName(), "", "others still pending");
  });

  it("legacy profile with a real (non-demo) value is used as before", () => {
    store.set(KEY, JSON.stringify({ fullName: "นางเก่า บันทึกไว้", schoolName: "โรงเรียนเก่าจริง" }));
    assert.deepEqual(getUnconfirmedOfficialFields(), []);
    assert.equal(getUserEnteredTeacherFullName(), "นางเก่า บันทึกไว้");
  });

  it("teacher explicitly typing a value that matches a demo value counts as confirmed", () => {
    saveEnteredTeacherProfile({ schoolName: getDefaultTeacherProfile().schoolName });
    assert.equal(getUserEnteredSchoolName(), getDefaultTeacherProfile().schoolName);
  });

  it("legacy plan (no office/affiliation fields) keeps its stored name/school; unknown office prints a fill line", () => {
    const legacyInput = { ...INPUT, teacherName: "ครูแผนเก่า", schoolName: "โรงเรียนแผนเก่า" } as LessonPlanInput;
    delete (legacyInput as Partial<LessonPlanInput>).educationalServiceArea;
    saveEnteredTeacherProfile({ educationalServiceArea: "สพป.ปัจจุบัน" });
    const dossier = buildOfficialDossierHtml({ input: legacyInput, plan: {} as LessonPlanContent });
    assert.ok(dossier.includes("ครูแผนเก่า") && dossier.includes("โรงเรียนแผนเก่า"));
    assert.ok(!dossier.includes("สพป.ปัจจุบัน"), "current profile is not silently applied to an old plan");
  });

  it("plan document no longer invents the mentor's academic rank", () => {
    const html = buildPlanDocumentHtml(INPUT, normalizeCompleteLessonPlan({}, INPUT));
    assert.ok(!html.includes("วิทยฐานะ ชำนาญการพิเศษ"));
    assert.ok(html.includes(`ตำแหน่ง ${BLANK_FILL_LINE}`));
  });
});
