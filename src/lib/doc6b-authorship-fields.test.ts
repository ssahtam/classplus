// DOC-6B: ชื่อ/รหัสครู ความเห็นครูพี่เลี้ยง และบันทึกหลังสอน ต้องมาจากผู้กรอกจริง
// ทดสอบ handler/helper จริง — จำลองเฉพาะ fetch ไป Pollinations (ไม่ตั้งคีย์ Gemini) ไม่ได้พิสูจน์ Live AI/Supabase
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/ai-lesson-plan/route";
import { EMPTY_INPUT, buildPlanDocumentHtml, type LessonPlanContent, type LessonPlanInput } from "./lesson-plan";
import { normalizeCompleteLessonPlan } from "./thai-curriculum-brain";
import { buildOfficialDossierHtml, type PostLessonComputedData } from "./official-dossier-builder";
import { BLANK_FILL_LINE, resolveTeacherFieldsFromAuthMetadata } from "./lesson-plan-authorship";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

const INPUT: LessonPlanInput = {
  ...EMPTY_INPUT,
  title: "การสังเคราะห์ด้วยแสง",
  topic: "การสังเคราะห์ด้วยแสง",
  subject: "วิทยาศาสตร์และเทคโนโลยี",
  gradeLevel: "ป.5",
  unit: "หน่วยที่ 2",
  hours: 1,
  teacherName: "",
  teacherCode: "",
};

// provider พยายามใส่ข้อมูลที่ต้องมาจากผู้กรอกจริง
const PROVIDER_PLAN = {
  standards: "มาตรฐาน ว 1.2",
  keyConcept: "พืชใช้แสงสร้างอาหาร",
  learningContent: "คลอโรฟิลล์",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำเดิม", subBullets: ["a", "b"] }],
  teacherName: "PROVIDER_FAKE_TEACHER",
  teacherCode: "PROVIDER_FAKE_CODE",
  postNotes: {
    mentorFeedback: "PROVIDER_FAKE_APPROVAL เห็นควรอนุมัติ",
    observationsAndProblems: "PROVIDER_FAKE_OBS",
    suggestionsAndSolutions: "PROVIDER_FAKE_SOL",
    improvementsAfterFix: "PROVIDER_FAKE_OUT",
    totalStudents: "30",
    kpaSummary: { kPassedPercent: "93.33" },
  },
};

const FABRICATED = [
  "ssahtam",
  "B80BC255BA",
  "คุณครูผู้สอนประจำรายวิชา",
  "วPA-2569",
  "PROVIDER_FAKE",
  "เห็นควรอนุมัติ",
  "เห็นควรให้นำไปใช้",
  "93.33",
  "30 คน",
];

const EMPTY_POST: PostLessonComputedData = {
  totalStudents: 0,
  passedCount: null,
  passedPercent: null,
  failedCount: null,
  failedPercent: null,
  kPassedCount: null,
  kPassedPercent: null,
  pPassedCount: null,
  pPassedPercent: null,
  aPassedCount: null,
  aPassedPercent: null,
  remedialStudents: [],
  observations: "",
  solutions: "",
  outcomes: "",
};

/** ตัดตัวเลือก checkbox ที่ยังไม่ถูกติ๊ก (◻ …) ซึ่งเป็นแบบฟอร์มว่างให้ผู้อนุมัติเลือกเอง ไม่ใช่ข้อความที่แต่งขึ้น */
const withoutBlankOptions = (html: string) => {
  assert.ok(!/☑[^<]*(อนุมัติ|เห็นควร)/.test(html), "no pre-checked approval box");
  return html.replace(/◻[^<]*/g, "");
};

const realFetch = globalThis.fetch;
let providerReply: unknown = PROVIDER_PLAN;
const post = (body: unknown) =>
  POST(
    new Request("http://localhost:3000/api/ai-lesson-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
      body: JSON.stringify(body),
    })
  );

beforeEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  globalThis.fetch = (async (url: any) => {
    if (!String(url).startsWith("https://text.pollinations.ai/")) throw new Error(`unexpected network: ${url}`);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(providerReply) } }] }), {
      status: 200,
    });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  providerReply = PROVIDER_PLAN;
});

describe("DOC-6B: teacher identity fields", () => {
  it("auth metadata: only semantically matching keys; never email, display_name, student_id or user id", () => {
    assert.deepEqual(resolveTeacherFieldsFromAuthMetadata(undefined), { teacherName: "", teacherCode: "", schoolName: "" });
    assert.deepEqual(
      resolveTeacherFieldsFromAuthMetadata({ display_name: "บอส", email: "a@b.c", student_id: "S1", sub: "uuid" }),
      { teacherName: "", teacherCode: "", schoolName: "" }
    );
    assert.deepEqual(
      resolveTeacherFieldsFromAuthMetadata({ full_name: "นางสาวทดสอบ สังเคราะห์", teacher_code: "T-01", school_name: "รร.ทดสอบ" }),
      { teacherName: "นางสาวทดสอบ สังเคราะห์", teacherCode: "T-01", schoolName: "รร.ทดสอบ" }
    );
  });

  it("route source no longer contains hard-coded name/code or user-id derived code", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("src/app/api/ai-lesson-plan/route.ts", "utf8");
    assert.ok(!src.includes("ssahtam") && !src.includes("B80BC255BA"));
    assert.ok(!/user\.id\s*\?\s*user\.id\.replace/.test(src));
  });
});

describe("DOC-6B: generate → save → reopen → export without fabricated author data", () => {
  it("new plan has empty teacher fields, mentor feedback and post-lesson notes even when provider sends them", async () => {
    const res = await post({ action: "generate", input: INPUT, provider: "pollinations" });
    assert.equal(res.status, 200);
    const data = await res.json();
    const plan = data.plan as LessonPlanContent;
    assert.equal(plan.teacherName, "");
    assert.equal(plan.teacherCode, "");
    assert.equal(plan.postNotes.mentorFeedback, "");
    assert.equal(plan.postNotes.observationsAndProblems, "");
    assert.equal(plan.postNotes.totalStudents, "");
    assert.equal(plan.postNotes.kpaSummary.kPassedPercent, "");

    // save → reopen (JSON roundtrip + normalize เหมือนหน้าเว็บ)
    const stored = JSON.parse(JSON.stringify({ input: INPUT, plan }));
    const reopened = normalizeCompleteLessonPlan(stored.plan, stored.input, stored.plan);
    assert.equal(reopened.postNotes.mentorFeedback, "");
    assert.equal(reopened.teacherName, "");

    const html = withoutBlankOptions(buildPlanDocumentHtml(stored.input, reopened));
    for (const f of FABRICATED) assert.ok(!html.includes(f), `plan export must not contain ${f}`);
    assert.ok(html.includes(BLANK_FILL_LINE), "blank fill line for missing name/code");
    assert.ok(html.includes("ยังไม่ได้บันทึก"));

    const dossier = withoutBlankOptions(buildOfficialDossierHtml({ input: stored.input, plan: reopened, postData: EMPTY_POST }));
    for (const f of FABRICATED) assert.ok(!dossier.includes(f), `dossier export must not contain ${f}`);
  });

  it("teacher-entered name/code are used as typed", async () => {
    const data = await (
      await post({ action: "generate", input: { ...INPUT, teacherName: "ครูสังเคราะห์ ทดสอบ", teacherCode: "SYN-007" }, provider: "pollinations" })
    ).json();
    assert.equal(data.plan.teacherName, "ครูสังเคราะห์ ทดสอบ");
    assert.equal(data.plan.teacherCode, "SYN-007");
  });
});

describe("DOC-6B: refine keeps author fields byte-for-byte", () => {
  const TEACHER_NOTES = {
    mentorFeedback: "  ความเห็นพี่เลี้ยงจริง\nบรรทัดสอง <b>ไม่ใช่ HTML</b>  ",
    observationsAndProblems: "OBS_จริง ✓",
    suggestionsAndSolutions: "",
    improvementsAfterFix: "ผลหลังแก้ 12/30 คน",
    totalStudents: "31",
  };

  const currentPlan = () =>
    normalizeCompleteLessonPlan(
      {
        ...PROVIDER_PLAN,
        teacherName: "ครูเจ้าของแผน",
        teacherCode: "OWN-1",
        postNotes: TEACHER_NOTES,
      },
      INPUT
    );

  it("activities change, teacher notes/name/code stay identical (provider tries to overwrite)", async () => {
    providerReply = {
      introSteps: [{ stepNumber: 1, description: "ขั้นนำใหม่จาก AI", subBullets: ["x", "y"] }],
      teacherName: "PROVIDER_FAKE_TEACHER",
      teacherCode: "PROVIDER_FAKE_CODE",
      postNotes: { mentorFeedback: "PROVIDER_FAKE_APPROVAL", observationsAndProblems: "PROVIDER_FAKE_OBS", suggestionsAndSolutions: "PROVIDER_FAKE_SOL", totalStudents: "30" },
    };
    const before = currentPlan();
    const res = await post({ action: "refine", section: "plan", currentData: before, instruction: "ปรับขั้นนำให้เป็นเกม", input: INPUT });
    assert.equal(res.status, 200);
    const refined = (await res.json()).plan as LessonPlanContent;
    assert.equal(refined.introSteps[0].description, "ขั้นนำใหม่จาก AI", "activity changed");
    assert.equal(refined.postNotes.mentorFeedback, TEACHER_NOTES.mentorFeedback);
    assert.equal(refined.postNotes.observationsAndProblems, TEACHER_NOTES.observationsAndProblems);
    assert.equal(refined.postNotes.suggestionsAndSolutions, "", "intentionally cleared value stays empty");
    assert.equal(refined.postNotes.improvementsAfterFix, TEACHER_NOTES.improvementsAfterFix);
    assert.equal(refined.postNotes.totalStudents, "31");
    assert.equal(refined.teacherName, "ครูเจ้าของแผน");
    assert.equal(refined.teacherCode, "OWN-1");
  });

  it("refine prompt no longer asks provider to edit postNotes", async () => {
    let sentUser = "";
    globalThis.fetch = (async (_url: any, init?: any) => {
      sentUser = JSON.parse(init.body).messages.find((m: any) => m.role === "user").content;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ keyConcept: "ใหม่" }) } }] }), { status: 200 });
    }) as typeof fetch;
    await post({ action: "refine", section: "plan", currentData: currentPlan(), instruction: "ปรับ", input: INPUT });
    assert.ok(!sentUser.includes("postNotes"));
    assert.ok(!sentUser.includes("ความเห็นพี่เลี้ยงจริง"));
  });
});

describe("DOC-6B: cleared values and legacy data", () => {
  it("teacher-cleared mentor feedback stays empty after reopen and export", () => {
    const plan = normalizeCompleteLessonPlan({ ...PROVIDER_PLAN, postNotes: { mentorFeedback: "" } }, INPUT);
    const reopened = normalizeCompleteLessonPlan(JSON.parse(JSON.stringify(plan)), INPUT, JSON.parse(JSON.stringify(plan)));
    assert.equal(reopened.postNotes.mentorFeedback, "");
    const html = withoutBlankOptions(buildPlanDocumentHtml(INPUT, reopened));
    assert.ok(!html.includes("เห็นควร"));
  });

  it("legacy saved text (even if it looks system-made) is preserved, not guessed away", () => {
    const LEGACY = "แผนการจัดการเรียนรู้เรื่อง \"เดิม\" มีความครบถ้วนสมบูรณ์ ... เห็นควรให้นำไปใช้จัดการเรียนรู้ได้";
    const legacyPlan = { ...PROVIDER_PLAN, teacherName: "ครูเก่า", teacherCode: "OLD-9", postNotes: { mentorFeedback: LEGACY, totalStudents: "30" } };
    const reopened = normalizeCompleteLessonPlan(legacyPlan, INPUT, legacyPlan as unknown as LessonPlanContent);
    assert.equal(reopened.postNotes.mentorFeedback, LEGACY);
    assert.equal(reopened.postNotes.totalStudents, "30");
    assert.equal(reopened.teacherName, "ครูเก่า");
  });
});
