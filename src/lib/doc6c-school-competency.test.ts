// DOC-6C: ชื่อโรงเรียน สมรรถนะ และคุณลักษณะต้องตรงกับที่ครูกรอก ตลอด generate → save → reopen → refine → export แผน/Dossier
// ทดสอบ handler/helper จริง — จำลองเฉพาะ fetch ไป Pollinations (ไม่ตั้งคีย์ Gemini) ไม่ได้พิสูจน์ Live AI/Supabase
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/ai-lesson-plan/route";
import {
  EMPTY_INPUT,
  buildActivityWorksheetDocumentHtml,
  buildPlanDocumentHtml,
  generateTemplatePlan,
  type LessonPlanContent,
  type LessonPlanInput,
} from "./lesson-plan";
import { normalizeCompleteLessonPlan } from "./thai-curriculum-brain";
import { buildOfficialDossierHtml } from "./official-dossier-builder";
import { BLANK_FILL_LINE, resolvePlanSchoolName, stripProviderAuthorFields } from "./lesson-plan-authorship";
import { getDefaultTeacherProfile, getUserEnteredSchoolName } from "./teacher-profile";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

const INPUT: LessonPlanInput = {
  ...EMPTY_INPUT,
  title: "วัฏจักรน้ำ",
  topic: "วัฏจักรน้ำ",
  subject: "วิทยาศาสตร์และเทคโนโลยี",
  gradeLevel: "ป.5",
  unit: "หน่วยที่ 3",
  hours: 1,
  schoolName: "",
  competencies: [],
  characteristics: [],
};

const DEMO_SCHOOLS = [
  "โรงเรียนอนุบาลและประถมศึกษา",
  "บ้านหนองบัว",
  "สถานศึกษาในสังกัด",
  "โรงเรียนสังกัดการศึกษาขั้นพื้นฐาน",
  "ครูชำนาญการ • ระดับมาตรฐาน",
  "PROVIDER_SCHOOL",
];
// รายการชุดตายตัวเดิมของ Dossier/เทมเพลต ที่ครูไม่ได้เลือก
const UNSELECTED = ["ความสามารถในการคิดเชิงวิเคราะห์และสร้างสรรค์", "ความสามารถในการใช้เทคโนโลยี", "กตัญญูกตเวที", "รักความเป็นไทย"];

const PROVIDER_PLAN = {
  standards: "มาตรฐาน ว 3.2",
  keyConcept: "น้ำเปลี่ยนสถานะหมุนเวียน",
  learningContent: "การระเหย การควบแน่น",
  objectives: { k: "อธิบาย", p: "ทดลอง", a: "ใฝ่รู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำเดิม", subBullets: ["a", "b"] }],
  schoolName: "PROVIDER_SCHOOL",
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
const generate = async (input: LessonPlanInput) => {
  const res = await post({ action: "generate", input, provider: "pollinations" });
  assert.equal(res.status, 200);
  return (await res.json()).plan as LessonPlanContent;
};
/** save → reopen แบบหน้าเว็บ (JSON roundtrip + normalize ด้วยแผนเดิม) */
const reopen = (input: LessonPlanInput, plan: LessonPlanContent) => {
  const stored = JSON.parse(JSON.stringify({ input, plan }));
  return { input: stored.input as LessonPlanInput, plan: normalizeCompleteLessonPlan(stored.plan, stored.input, stored.plan) };
};
/** เนื้อหาหัวข้อ 5 หรือ 6 ในไฟล์ (ถึงหัวข้อถัดไป) */
const section = (html: string, heading: string, next: string) => {
  const start = html.indexOf(heading);
  assert.ok(start >= 0, `missing heading ${heading}`);
  return html.slice(start, html.indexOf(next, start));
};
const items = (sectionHtml: string) => [...sectionHtml.matchAll(/<p[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);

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

describe("DOC-6C: school name comes only from the teacher", () => {
  it("no school anywhere → generate/reopen/export plan, dossier and worksheet show no demo or placeholder school", async () => {
    const { input, plan } = reopen(INPUT, await generate(INPUT));
    assert.equal(plan.schoolName, "", "provider school is discarded");
    assert.equal(resolvePlanSchoolName(input, plan), "");
    const files = [
      buildPlanDocumentHtml(input, plan),
      buildOfficialDossierHtml({ input, plan }),
      buildActivityWorksheetDocumentHtml(plan.activityWorksheet, { schoolName: resolvePlanSchoolName(input, plan) }),
    ];
    for (const html of files) {
      for (const demo of DEMO_SCHOOLS) assert.ok(!html.includes(demo), `export must not contain ${demo}`);
      assert.ok(html.includes(BLANK_FILL_LINE), "blank fill line for missing school");
    }
    assert.equal(generateTemplatePlan(INPUT).schoolName, "", "template does not invent a school");
  });

  it("teacher-entered school is used as typed (escaped) in every export, never prefixed twice", async () => {
    const school = "โรงเรียนสังเคราะห์ <ทดสอบ> & \"ปลอดภัย\"";
    const { input, plan } = reopen({ ...INPUT, schoolName: school }, await generate({ ...INPUT, schoolName: school }));
    assert.equal(plan.schoolName, school);
    const escaped = "โรงเรียนสังเคราะห์ &lt;ทดสอบ&gt; &amp; &quot;ปลอดภัย&quot;";
    const planHtml = buildPlanDocumentHtml(input, plan);
    const dossier = buildOfficialDossierHtml({ input, plan });
    for (const html of [planHtml, dossier]) {
      assert.ok(html.includes(escaped), "escaped school name present");
      assert.ok(!html.includes("<ทดสอบ>"), "raw markup never emitted");
    }
    assert.ok(!dossier.includes("โรงเรียนโรงเรียน"), "no doubled prefix");
    assert.ok(dossier.includes(`ผู้อำนวยการ${escaped}`));
  });

  it("teacher-cleared school stays empty after reopen and export (no fallback to the old value)", async () => {
    const generated = await generate({ ...INPUT, schoolName: "โรงเรียนเดิม" });
    // ช่องแก้ไขในแผนเขียนทั้ง input และ plan
    const { input, plan } = reopen({ ...INPUT, schoolName: "" }, { ...generated, schoolName: "" });
    assert.equal(plan.schoolName, "");
    assert.equal(resolvePlanSchoolName(input, plan), "");
    assert.ok(!buildPlanDocumentHtml(input, plan).includes("โรงเรียนเดิม"));
    assert.ok(!buildOfficialDossierHtml({ input, plan }).includes("โรงเรียนเดิม"));
  });

  it("refine keeps the plan's school even when the provider sends another one", async () => {
    const before = { ...(await generate({ ...INPUT, schoolName: "โรงเรียนของครู" })) };
    providerReply = {
      introSteps: [{ stepNumber: 1, description: "ขั้นนำใหม่ DOC6C", subBullets: ["x", "y"] }],
      schoolName: "PROVIDER_SCHOOL",
      competencies: ["PROVIDER_COMPETENCY"],
      characteristics: ["PROVIDER_CHARACTERISTIC"],
    };
    const res = await post({ action: "refine", section: "plan", currentData: before, instruction: "ปรับขั้นนำ", input: { ...INPUT, schoolName: "" } });
    assert.equal(res.status, 200);
    const refined = (await res.json()).plan as LessonPlanContent;
    assert.equal(refined.introSteps[0].description, "ขั้นนำใหม่ DOC6C", "activity changed");
    assert.equal(refined.schoolName, "โรงเรียนของครู");
    assert.deepEqual(refined.competencies, before.competencies);
    assert.deepEqual(refined.characteristics, before.characteristics);

    const cleared = { ...before, schoolName: "" };
    const res2 = await post({ action: "refine", section: "plan", currentData: cleared, instruction: "ปรับขั้นนำ", input: INPUT });
    assert.equal((await res2.json()).plan.schoolName, "", "cleared school stays empty after refine");
  });

  it("legacy plans keep their stored school as-is (not guessed or cleared)", () => {
    const legacyPlan = { ...generateTemplatePlan(INPUT), schoolName: "สถานศึกษาในสังกัด" };
    // DOC-6D1: แผนเก่า = input ไม่มีฟิลด์ schoolName (ค่า "" คือครูล้างเอง ไม่ย้อนไปใช้ plan)
    const legacyInput = { ...INPUT } as Partial<LessonPlanInput>;
    delete legacyInput.schoolName;
    const { input, plan } = reopen(legacyInput as LessonPlanInput, legacyPlan);
    assert.equal(plan.schoolName, "สถานศึกษาในสังกัด");
    assert.ok(buildPlanDocumentHtml(input, plan).includes("สถานศึกษาในสังกัด"));
    const legacyInputOnly = reopen({ ...INPUT, schoolName: "โรงเรียนเก่าที่บันทึกไว้" }, { ...legacyPlan, schoolName: "" });
    assert.equal(resolvePlanSchoolName(legacyInputOnly.input, legacyInputOnly.plan), "โรงเรียนเก่าที่บันทึกไว้");
  });

  it("stripProviderAuthorFields drops provider school at top level and nested plan", () => {
    const out = stripProviderAuthorFields({ schoolName: "X", lessonPlan: { schoolName: "Y", keyConcept: "k" } }) as any;
    assert.equal(out.schoolName, undefined);
    assert.equal(out.lessonPlan.schoolName, undefined);
    assert.equal(out.lessonPlan.keyConcept, "k");
  });
});

describe("DOC-6C: profile school only when the teacher saved it", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as any).window = globalThis;
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
  });
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
  });

  it("no profile, or demo default persisted by an unrelated profile save → empty", () => {
    assert.equal(getUserEnteredSchoolName(), "");
    store.set("teacher_hub_profile_v1", JSON.stringify({ ...getDefaultTeacherProfile(), gender: "male" }));
    assert.equal(getUserEnteredSchoolName(), "");
  });

  it("teacher-entered profile school is used (trimmed)", () => {
    store.set("teacher_hub_profile_v1", JSON.stringify({ schoolName: "  โรงเรียนจริงของครู  " }));
    assert.equal(getUserEnteredSchoolName(), "โรงเรียนจริงของครู");
  });
});

describe("DOC-6C: competencies/characteristics follow the plan exactly", () => {
  const cases: Array<{ name: string; competencies: string[]; characteristics: string[] }> = [
    { name: "one item each", competencies: ["ความสามารถในการแก้ปัญหา"], characteristics: ["ซื่อสัตย์สุจริต"] },
    {
      name: "several items in teacher order",
      competencies: ["ความสามารถในการใช้ทักษะชีวิต", "ความสามารถในการสื่อสาร", "ความสามารถในการคิด"],
      characteristics: ["มีจิตสาธารณะ", "มีวินัย"],
    },
  ];

  for (const c of cases) {
    it(`${c.name}: teacher selection wins over provider and matches plan file + dossier`, async () => {
      providerReply = { ...PROVIDER_PLAN, competencies: ["PROVIDER_COMPETENCY"], characteristics: ["PROVIDER_CHARACTERISTIC"] };
      const selectedInput = { ...INPUT, competencies: c.competencies, characteristics: c.characteristics };
      const { input, plan } = reopen(selectedInput, await generate(selectedInput));
      assert.deepEqual(plan.competencies, c.competencies);
      assert.deepEqual(plan.characteristics, c.characteristics);

      const planHtml = buildPlanDocumentHtml(input, plan);
      const dossier = buildOfficialDossierHtml({ input, plan });
      for (const html of [planHtml, dossier]) {
        assert.deepEqual(items(section(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์")), c.competencies);
        assert.deepEqual(items(section(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้")), c.characteristics);
        assert.ok(!html.includes("PROVIDER_"), "no provider list");
      }
      assert.ok(!/☑/.test(dossier), "no pre-ticked boxes");
      for (const u of UNSELECTED) assert.ok(!dossier.includes(u), `dossier must not infer ${u}`);
    });
  }

  it("nothing selected and provider omits lists → empty state in plan file and dossier (no inferred items)", async () => {
    const { input, plan } = reopen(INPUT, await generate(INPUT));
    assert.deepEqual(plan.competencies, []);
    assert.deepEqual(plan.characteristics, []);
    for (const html of [buildPlanDocumentHtml(input, plan), buildOfficialDossierHtml({ input, plan })]) {
      assert.deepEqual(items(section(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์")), ["ยังไม่ได้ระบุ"]);
      assert.deepEqual(items(section(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้")), ["ยังไม่ได้ระบุ"]);
      for (const u of UNSELECTED) assert.ok(!html.includes(u), `must not infer ${u}`);
    }
  });

  it("teacher-edited list (blank lines, special chars, cleared) survives reopen; dossier escapes text", () => {
    const base = generateTemplatePlan(INPUT);
    const edited = { ...base, competencies: ["สื่อสาร <b>กล้า</b> & คิด", "", "  แก้ปัญหา  "], characteristics: [] };
    const { input, plan } = reopen(INPUT, edited);
    assert.deepEqual(plan.competencies, ["สื่อสาร <b>กล้า</b> & คิด", "แก้ปัญหา"]);
    assert.deepEqual(plan.characteristics, [], "cleared list stays empty");
    const dossier = buildOfficialDossierHtml({ input, plan });
    assert.deepEqual(items(section(dossier, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์")), [
      "สื่อสาร &lt;b&gt;กล้า&lt;/b&gt; &amp; คิด",
      "แก้ปัญหา",
    ]);
    assert.ok(!dossier.includes("<b>กล้า</b>"));
  });

  it("legacy plan with stored lists keeps them as-is", () => {
    const legacy = { ...generateTemplatePlan(INPUT), competencies: ["1. ความสามารถในการสื่อสาร", "2. ความสามารถในการคิด"], characteristics: ["3. มีวินัย"] };
    const { plan } = reopen({ ...INPUT, competencies: ["ความสามารถในการแก้ปัญหา"] }, legacy);
    assert.deepEqual(plan.competencies, legacy.competencies, "reopen never swaps in form selection");
    assert.deepEqual(plan.characteristics, legacy.characteristics);
  });
});

describe("DOC-6B follow-up proof: mentor feedback is never template-filled", () => {
  it("provider omits postNotes → mentorFeedback empty, no approval wording in plan data", async () => {
    providerReply = { ...PROVIDER_PLAN };
    const plan = await generate(INPUT);
    assert.equal(plan.postNotes.mentorFeedback, "");
    assert.ok(!JSON.stringify(plan.postNotes).includes("เห็นควรอนุมัติ"));
    const { plan: reopened } = reopen(INPUT, plan);
    assert.equal(reopened.postNotes.mentorFeedback, "");
  });
});
