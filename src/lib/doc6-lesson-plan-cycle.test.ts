// DOC-6: ทดสอบวงจรสร้างแผน + การแยกร่างบันทึกสะท้อนผล ด้วยโค้ดจริง
// จำลองเฉพาะ network ภายนอก (fetch ไป Pollinations) และ Gemini (ไม่ตั้งคีย์ / inject deps) — ไม่ได้พิสูจน์ Live AI หรือ Live Supabase
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildDossierDraftKey,
  countLegacyUnownedDossierDrafts,
  getDossierStorageKey,
  loadDossierDraft,
  saveDossierDraft,
} from "./dossier-draft-scope";
import { normalizeAuthUserId } from "./auth-identity";
import { buildTeacherDirectives, collectTeacherRequests, resolveLessonPlanHours } from "./lesson-plan-directives";
import { buildThaiCurriculumUserPrompt } from "./thai-curriculum-brain";
import { buildMegaPrompt, EMPTY_INPUT, type LessonPlanInput, type SavedLessonPlan } from "./lesson-plan";
import { runLessonPlanProviders, stripAiPostLessonClaims, detectAiSupplementaryParts } from "./lesson-plan-provider-chain";
import {
  buildGeneratedPlanRecord,
  buildImportedPlanRecord,
  interpretGenerateResponse,
  interpretImportedPlanText,
  isRequestStillActive,
  prependSavedPlan,
} from "./lesson-plan-generation-flow";
import { POST } from "../app/api/ai-lesson-plan/route";

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  getItem(k: string) {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  keys() {
    return Array.from(this.map.keys());
  }
}

const TEACHER_INPUT: LessonPlanInput = {
  ...EMPTY_INPUT,
  title: "การสังเคราะห์ด้วยแสง",
  topic: "การสังเคราะห์ด้วยแสง",
  subject: "วิทยาศาสตร์และเทคโนโลยี",
  gradeLevel: "ป.5",
  unit: "หน่วยที่ 2 พืช",
  hours: 1,
  timeLabel: "2 คาบ (100 นาที)",
  pedagogy: "SENTINEL_PEDAGOGY_5E",
  classroomContext: "SENTINEL_CONTEXT_LAB",
  integrationSubject: "SENTINEL_INTEGRATION_ART",
  skills21: ["SENTINEL_SKILL_CRITICAL"],
  competencies: ["SENTINEL_COMP_COMMUNICATE"],
  characteristics: ["SENTINEL_CHAR_DISCIPLINE"],
  directionTags: ["เกมการเรียนรู้"],
  classroomVision: "SENTINEL_VISION",
  customRequest: "SENTINEL_CUSTOM_REQUEST",
  extraDetails: "SENTINEL_CUSTOM_REQUEST",
};

const SENTINELS = [
  "SENTINEL_PEDAGOGY_5E",
  "SENTINEL_CONTEXT_LAB",
  "SENTINEL_INTEGRATION_ART",
  "SENTINEL_SKILL_CRITICAL",
  "SENTINEL_COMP_COMMUNICATE",
  "SENTINEL_CHAR_DISCIPLINE",
  "SENTINEL_VISION",
  "SENTINEL_CUSTOM_REQUEST",
  "เกมการเรียนรู้",
];

const VALID_AI_PLAN = {
  standards: "มาตรฐาน ว 1.2 ป.5/1",
  keyConcept: "พืชใช้แสงสร้างอาหาร",
  learningContent: "1. ความรู้หลัก: คลอโรฟิลล์",
  objectives: { k: "อธิบายได้", p: "ทดลองได้", a: "ใฝ่เรียนรู้" },
  introSteps: [{ stepNumber: 1, description: "ขั้นนำ", subBullets: ["a", "b"] }],
  postNotes: {
    mentorFeedback: "",
    observationsAndProblems: "AI_FAKE_OBSERVATION",
    suggestionsAndSolutions: "AI_FAKE_SOLUTION",
    improvementsAfterFix: "AI_FAKE_OUTCOME",
  },
};

// ─────────────────────────────────────────────────────────────
describe("DOC-6 Part 1: Dossier draft isolation by verified account + room + plan", () => {
  it("normalizes auth user id and rejects display names/emails/blank", () => {
    assert.equal(normalizeAuthUserId("3f1c2a9e-1111-2222-3333-444455556666"), "3f1c2a9e-1111-2222-3333-444455556666");
    assert.equal(normalizeAuthUserId("teacher@school.ac.th"), null, "email is not an auth id");
    assert.equal(normalizeAuthUserId("ครูสมศรี"), null, "display name is not an auth id");
    assert.equal(normalizeAuthUserId("  "), null);
    assert.equal(normalizeAuthUserId(undefined), null);
  });

  it("keys are distinct per account, room and plan and cannot collide via separators", () => {
    const k = (u: string | null, c: string, p?: string) => buildDossierDraftKey(u, c, p);
    const all = [k("u1", "rA", "p1"), k("u2", "rA", "p1"), k("u1", "rB", "p1"), k("u1", "rA", "p2"), k(null, "rA", "p1")];
    assert.equal(new Set(all).size, all.length);
    assert.notEqual(getDossierStorageKey("u1", "a::b", "c"), getDossierStorageKey("u1", "a", "b::c"));
  });

  it("does not read another account's draft and never stores without a verified account or plan", () => {
    const st = new MemoryStorage();
    saveDossierDraft(st, getDossierStorageKey("user-A", "room-1", "plan-1"), {
      observations: "A_SECRET",
      solutions: "",
      outcomes: "",
    });
    assert.equal(loadDossierDraft(st, getDossierStorageKey("user-B", "room-1", "plan-1")), null);
    assert.equal(loadDossierDraft(st, getDossierStorageKey(null, "room-1", "plan-1")), null);
    assert.equal(loadDossierDraft(st, getDossierStorageKey("user-A", "room-2", "plan-1")), null);
    assert.equal(loadDossierDraft(st, getDossierStorageKey("user-A", "room-1", "plan-2")), null);
    assert.equal(saveDossierDraft(st, getDossierStorageKey(null, "room-1", "plan-1"), { observations: "x", solutions: "", outcomes: "" }), false);
    assert.equal(saveDossierDraft(st, getDossierStorageKey("user-A", "room-1", undefined), { observations: "x", solutions: "", outcomes: "" }), false);
    assert.equal(st.length, 1);
  });

  it("a cleared draft stays empty (loads as empty strings, not null → no fallback refill)", () => {
    const st = new MemoryStorage();
    const key = getDossierStorageKey("user-A", "room-1", "plan-1");
    saveDossierDraft(st, key, { observations: "old", solutions: "old", outcomes: "old" });
    saveDossierDraft(st, key, { observations: "", solutions: "", outcomes: "" });
    assert.deepEqual(loadDossierDraft(st, key), { observations: "", solutions: "", outcomes: "" });
  });

  it("legacy unowned v1 drafts are counted but never migrated or deleted", () => {
    const st = new MemoryStorage();
    st.setItem("dossier_draft_v1_teacher@x.com_room-1_plan-1", JSON.stringify({ observations: "LEGACY", solutions: "", outcomes: "" }));
    assert.equal(countLegacyUnownedDossierDrafts(st), 1);
    assert.equal(loadDossierDraft(st, getDossierStorageKey("user-A", "room-1", "plan-1")), null);
    assert.deepEqual(st.keys(), ["dossier_draft_v1_teacher@x.com_room-1_plan-1"]);
  });

  it("modal source uses auth identity, not local profile, and does not auto-fill plan.postNotes", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src", "components", "dashboard", "OfficialDossierModal.tsx"), "utf8");
    assert.ok(src.includes("useAuthUserId()"));
    assert.ok(!src.includes("profile.email || profile.displayName"), "must not derive account from local profile");
    assert.ok(!/activeDraft[\s\S]{0,600}plan\.postNotes\.observationsAndProblems \|\|/.test(src), "no implicit postNotes fill");
    assert.ok(src.includes("handleApplyPlanReflection"), "plan notes only applied by explicit teacher action");
    const layout = fs.readFileSync(path.join(process.cwd(), "src", "app", "dashboard", "layout.tsx"), "utf8");
    assert.ok(layout.includes("<AuthIdentityProvider userId={user.id}>"));
  });
});

// ─────────────────────────────────────────────────────────────
describe("DOC-6 Part 2a: teacher selections reach the real prompt", () => {
  it("resolves hours from the selected time label", () => {
    assert.equal(resolveLessonPlanHours({ timeLabel: "1 ชั่วโมง (50 นาที)", hours: 3 }), 1);
    assert.equal(resolveLessonPlanHours({ timeLabel: "2 คาบ (100 นาที)", hours: 1 }), 2);
    assert.equal(resolveLessonPlanHours({ timeLabel: "3 คาบ (รายสัปดาห์)", hours: 1 }), 3);
    assert.equal(resolveLessonPlanHours({ timeLabel: "เวลา 100 นาที", hours: 1 }), 2);
    assert.equal(resolveLessonPlanHours({ timeLabel: "", hours: 2 }), 2);
    assert.equal(resolveLessonPlanHours({ timeLabel: "ไม่ระบุ", hours: undefined }), 1);
  });

  it("system user prompt contains every teacher selection, hours=2 and custom request only once", () => {
    const prompt = buildThaiCurriculumUserPrompt(TEACHER_INPUT);
    for (const s of SENTINELS) assert.ok(prompt.includes(s), `prompt missing ${s}`);
    assert.ok(prompt.includes("เวลาเรียน: 2 ชั่วโมง"), "hours must follow selected time label");
    assert.ok(prompt.includes("100 นาที"));
    assert.equal(prompt.split("SENTINEL_CUSTOM_REQUEST").length - 1, 1, "custom request must not be duplicated");
    assert.ok(prompt.includes('"observationsAndProblems"'), "must instruct AI to leave post-lesson fields blank");
  });

  it("copied mega prompt uses the same selections and does not inject unselected defaults", () => {
    const mega = buildMegaPrompt(TEACHER_INPUT);
    for (const s of SENTINELS) assert.ok(mega.includes(s), `mega prompt missing ${s}`);
    assert.ok(mega.includes("2 ชั่วโมง"));
    const blank = buildMegaPrompt({ ...EMPTY_INPUT, topic: "เศษส่วน", gradeLevel: "ป.4", subject: "คณิตศาสตร์" });
    assert.ok(!blank.includes("ทักษะ 4Cs"), "must not claim teacher picked 4Cs");
    assert.ok(!blank.includes("ที่ครูเลือก"), "no teacher-selected section when nothing selected");
    assert.ok(blank.includes("ห้ามเขียนผลการสอนที่ยังไม่เกิดขึ้น"));
  });

  it("directives omit empty fields and dedupe requests", () => {
    assert.deepEqual(buildTeacherDirectives({}), []);
    assert.deepEqual(collectTeacherRequests({ customRequest: "x", extraDetails: "x" }, "x"), ["x"]);
  });
});

// ─────────────────────────────────────────────────────────────
describe("DOC-6 Part 2b: provider chain reports the route actually used (injected providers)", () => {
  it("Gemini cascade reports the model that answered", async () => {
    const out = await runLessonPlanProviders("gemini", "s", "u", undefined, {
      queryGemini: async () => ({ data: VALID_AI_PLAN, model: "gemini-3.8-flash", cached: false }),
      queryPollinations: async () => {
        throw new Error("must not be called");
      },
    });
    assert.equal(out.provider, "gemini");
    assert.equal(out.model, "gemini-3.8-flash");
    assert.equal(out.providerFallback, false);
  });

  it("DeepSeek failure falls back to Pollinations openai and flags it", async () => {
    const calls: string[] = [];
    const out = await runLessonPlanProviders("deepseek", "s", "u", undefined, {
      queryGemini: async () => null,
      queryPollinations: async (_s, _u, _t, _r, model) => {
        calls.push(model);
        return model === "openai" ? VALID_AI_PLAN : null;
      },
    });
    assert.deepEqual(calls, ["deepseek", "openai"]);
    assert.equal(out.provider, "pollinations");
    assert.equal(out.model, "openai");
    assert.equal(out.providerFallback, true);
    assert.equal(out.requestedProvider, "deepseek");
  });

  it("Typhoon mode never claims a Typhoon model", async () => {
    const out = await runLessonPlanProviders("typhoon", "s", "u", undefined, {
      queryGemini: async () => ({ data: VALID_AI_PLAN, model: "gemini-flash-lite-latest", cached: false }),
      queryPollinations: async () => null,
    });
    assert.equal(out.provider, "gemini");
    assert.ok(!/typhoon/i.test(out.model));
  });

  it("strips AI-invented post-lesson claims and detects missing worksheet/exam", () => {
    const stripped = stripAiPostLessonClaims(VALID_AI_PLAN) as Record<string, unknown>;
    assert.equal(stripped.postNotes, undefined, "provider postNotes dropped entirely (DOC-6B)");
    assert.deepEqual(detectAiSupplementaryParts(VALID_AI_PLAN), { hasExam: false, hasWorksheet: false });
  });
});

// ─────────────────────────────────────────────────────────────
describe("DOC-6 Part 2c: POST /api/ai-lesson-plan with simulated Pollinations network (no Gemini key)", () => {
  const realFetch = globalThis.fetch;
  const savedEnv = { g: process.env.GEMINI_API_KEY, k: process.env.GOOGLE_API_KEY };
  let captured: Array<{ url: string; body: any }> = [];

  const stubFetch = (responder: (body: any) => Response | Promise<Response>) => {
    globalThis.fetch = (async (url: any, init?: any) => {
      const u = String(url);
      if (!u.startsWith("https://text.pollinations.ai/")) throw new Error(`unexpected network: ${u}`);
      const body = JSON.parse(init?.body || "{}");
      captured.push({ url: u, body });
      return responder(body);
    }) as typeof fetch;
  };
  const aiReply = (content: unknown) =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status: 200 });

  const post = (body: unknown) =>
    POST(
      new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
        body: JSON.stringify(body),
      })
    );

  beforeEach(() => {
    captured = [];
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    if (savedEnv.g !== undefined) process.env.GEMINI_API_KEY = savedEnv.g;
    if (savedEnv.k !== undefined) process.env.GOOGLE_API_KEY = savedEnv.k;
  });

  it("Gemini requested without key → real fallback to Pollinations, labelled honestly; prompt carries every selection", async () => {
    stubFetch(() => aiReply(VALID_AI_PLAN));
    const res = await post({ action: "generate", input: TEACHER_INPUT, provider: "gemini" });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.provider, "pollinations");
    assert.equal(data.model, "openai");
    assert.equal(data.requestedProvider, "gemini");
    assert.equal(data.providerFallback, true);
    assert.equal(data.isFallback, false, "not a template fallback");
    assert.equal(data.appliedHours, 2);
    assert.equal(captured.length, 1);
    const userMsg = captured[0].body.messages.find((m: any) => m.role === "user").content as string;
    for (const s of SENTINELS) assert.ok(userMsg.includes(s), `network prompt missing ${s}`);
    assert.equal(captured[0].body.model, "openai");
    // AI-invented reflection claims removed; no template worksheet/exam passed off as AI output
    assert.equal(data.plan.postNotes.observationsAndProblems, "");
    assert.equal(data.exam, null);
    assert.equal(data.activityWorksheet, null);
  });

  it("Pollinations requested → no fallback flag", async () => {
    stubFetch(() => aiReply(VALID_AI_PLAN));
    const data = await (await post({ action: "generate", input: TEACHER_INPUT, provider: "pollinations" })).json();
    assert.equal(data.provider, "pollinations");
    assert.equal(data.providerFallback, false);
  });

  it("AI-provided worksheet and exam are returned", async () => {
    const withParts = {
      ...VALID_AI_PLAN,
      activityWorksheet: { title: "ใบงานจริง", instructions: "ทำ", reflectionQuestions: ["ได้เรียนรู้อะไร"] },
      exam: { title: "ข้อสอบ", questions: [1, 2, 3].map((n) => ({ questionText: `ข้อ ${n}`, choices: ["ก", "ข"], correctAnswer: "ก" })) },
    };
    stubFetch(() => aiReply(withParts));
    const data = await (await post({ action: "generate", input: TEACHER_INPUT, provider: "pollinations" })).json();
    assert.equal(data.activityWorksheet.title, "ใบงานจริง");
    assert.equal(data.exam.questions.length, 3);
  });

  it("malformed AI payload → 502 failure", async () => {
    stubFetch(() => aiReply({ foo: 1 }));
    const res = await post({ action: "generate", input: TEACHER_INPUT, provider: "pollinations" });
    assert.equal(res.status, 502);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.error, "AI_GENERATION_FAILED");
  });

  it("network failure → 502 failure", async () => {
    stubFetch(() => {
      throw new Error("ECONNRESET");
    });
    const res = await post({ action: "generate", input: TEACHER_INPUT, provider: "gemini" });
    assert.equal(res.status, 502);
    assert.equal((await res.json()).success, false);
  });
});

// ─────────────────────────────────────────────────────────────
describe("DOC-6 Part 2d: client flow (interpret → save → reopen) with real helpers", () => {
  const okResponse = (extra: Record<string, unknown> = {}) => ({
    success: true,
    isFallback: false,
    provider: "pollinations",
    model: "openai",
    requestedProvider: "gemini",
    providerFallback: true,
    plan: { ...VALID_AI_PLAN },
    exam: null,
    activityWorksheet: null,
    ...extra,
  });

  it("failures and malformed payloads are not success", () => {
    for (const [ok, data] of [
      [false, { success: false, message: "x" }],
      [true, { success: false }],
      [true, null],
      [true, { success: true, isFallback: true, plan: {} }],
      [true, { success: true, provider: "template", plan: {} }],
      [true, { success: true, plan: "not-object" }],
    ] as Array<[boolean, unknown]>) {
      assert.equal(interpretGenerateResponse(ok, data, TEACHER_INPUT).ok, false);
    }
  });

  it("success without worksheet/exam yields undefined (does not keep previous plan's parts) and honest label", () => {
    const out = interpretGenerateResponse(true, okResponse(), TEACHER_INPUT, "2026-11-05T00:00:00.000Z");
    assert.ok(out.ok);
    if (!out.ok) return;
    assert.equal(out.activityWorksheet, undefined);
    assert.equal(out.exam, undefined);
    assert.equal(out.engineLabel, "Pollinations (openai)");
    assert.ok(out.fallbackNotice && out.fallbackNotice.includes("Pollinations (openai)"));

    const record = buildGeneratedPlanRecord("plan-new", TEACHER_INPUT, out);
    assert.equal(record.source, "pollinations");
    assert.equal(record.generatedBy?.model, "openai");
    assert.equal(record.activityWorksheet, undefined);

    const previous: SavedLessonPlan = {
      id: "plan-old",
      status: "done",
      input: TEACHER_INPUT,
      activityWorksheet: { title: "OLD_WS" },
      updatedAt: "x",
    };
    const list = prependSavedPlan([previous], record);
    assert.deepEqual(list.map((r) => r.id), ["plan-new", "plan-old"]);
    // reopen: serialised & parsed record keeps its own (absent) worksheet, old plan keeps its own
    const reopened = JSON.parse(JSON.stringify(list)) as SavedLessonPlan[];
    assert.equal(reopened[0].activityWorksheet, undefined);
    assert.equal((reopened[1].activityWorksheet as any).title, "OLD_WS");
    assert.equal(reopened[0].generatedBy?.provider, "pollinations", "reopened plan keeps the real provider");
  });

  it("stale-request guard (SYSTEM-7A: stamp gate removed from generation flow)", async () => {
    const flow = await import("./lesson-plan-generation-flow");
    assert.equal("canSpendStamp" in flow, false, "no stamp gate exported");
    assert.equal(isRequestStillActive("plan-a", "plan-a"), true);
    assert.equal(isRequestStillActive("plan-a", "plan-b"), false);
    assert.equal(isRequestStillActive(null, null), true);
  });

  it("import rejects non-plan text and records imports without template worksheet/exam", () => {
    const bad = interpretImportedPlanText("สวัสดีครับ ขอบคุณมาก", TEACHER_INPUT);
    assert.equal(bad.ok, false);
    const good = interpretImportedPlanText(
      "1. มาตรฐานการเรียนรู้\nว 1.2 ป.5/1\n2. สาระสำคัญ\nพืชสร้างอาหารด้วยแสง\n3. จุดประสงค์การเรียนรู้\nK: อธิบายได้\n4. สาระการเรียนรู้\nคลอโรฟิลล์",
      TEACHER_INPUT
    );
    assert.equal(good.ok, true);
    if (!good.ok) return;
    assert.ok(good.recognizedSections >= 2);
    assert.ok(good.plan.keyConcept.includes("พืชสร้างอาหารด้วยแสง"));
    const rec = buildImportedPlanRecord("plan-imp", TEACHER_INPUT, good.plan);
    assert.equal(rec.source, "imported");
    assert.equal(rec.activityWorksheet, undefined);
    assert.equal(rec.exam, undefined);
  });
});

// ─────────────────────────────────────────────────────────────
// DOC-6A: ปิดช่องว่างจากรีวิว — validator ร่วม, แผนว่าง, ที่มาของข้อสอบ
// ─────────────────────────────────────────────────────────────
import {
  isValidAiExamContent,
  isValidFullPlanResponse,
  isValidRefinementResponse,
} from "./thai-curriculum-brain";
import { interpretExamResponse, resolveExamForDisplay } from "./lesson-plan-generation-flow";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

const GOOD_EXAM = {
  title: "ข้อสอบ",
  questions: [1, 2, 3].map((n) => ({
    questionText: `ข้อ ${n} พืชใช้อะไรสร้างอาหาร`,
    choices: ["ก. แสง", "ข. หิน", "ค. ทราย", "ง. เหล็ก"],
    correctAnswer: "ก",
  })),
};

describe("DOC-6A: strict validators", () => {
  it("rejects empty/half-empty exams and accepts real ones", () => {
    assert.equal(isValidAiExamContent({ questions: [{}, {}, {}] }), false);
    assert.equal(isValidAiExamContent({ questions: [{ questionText: "a", choices: [], correctAnswer: "ก" }, {}, {}] }), false);
    assert.equal(
      isValidAiExamContent({ questions: [1, 2, 3].map(() => ({ questionText: "q", choices: ["ก. x", "ข. y"], correctAnswer: "ค" })) }),
      false,
      "answer must point to an existing choice"
    );
    assert.equal(isValidAiExamContent({ ...GOOD_EXAM, provider: "authentic-curriculum" }), false);
    assert.equal(isValidAiExamContent(GOOD_EXAM), true);
    assert.equal(isValidAiExamContent({ exam: GOOD_EXAM }), true);
  });

  it("supplementary detection rejects title + conceptCheck:{} worksheet and [{},{},{}] exam", () => {
    const parts = detectAiSupplementaryParts({
      ...VALID_AI_PLAN,
      activityWorksheet: { title: "ใบงาน", conceptCheck: {} },
      exam: { questions: [{}, {}, {}] },
    });
    assert.deepEqual(parts, { hasExam: false, hasWorksheet: false });
    const real = detectAiSupplementaryParts({
      ...VALID_AI_PLAN,
      activityWorksheet: { title: "ใบงาน", conceptCheck: { question: "พืชสร้างอาหารอย่างไร" } },
      exam: GOOD_EXAM,
    });
    assert.deepEqual(real, { hasExam: true, hasWorksheet: true });
  });

  it("full plan response rejects plan:{} and error payloads; refinement still accepts partial plans", () => {
    assert.equal(isValidFullPlanResponse({ success: true, plan: {} }), false);
    assert.equal(isValidFullPlanResponse({ success: true, plan: { error: "rate limit" } }), false);
    assert.equal(isValidFullPlanResponse({ success: true, error: "X", plan: VALID_AI_PLAN }), false);
    assert.equal(isValidFullPlanResponse({ success: true, plan: { keyConcept: 5, objectives: [] } }), false);
    assert.equal(isValidFullPlanResponse({ success: true, plan: VALID_AI_PLAN }), true);
    assert.equal(isValidRefinementResponse({ success: true, plan: {} }), false);
    assert.equal(isValidRefinementResponse({ success: true, plan: { keyConcept: "ปรับสาระสำคัญใหม่" } }), true);
  });

  it("client interpret: empty plan / fake supplements are not success or not attached", () => {
    assert.equal(interpretGenerateResponse(true, { success: true, plan: {} }, TEACHER_INPUT).ok, false);
    const out = interpretGenerateResponse(
      true,
      {
        success: true,
        provider: "pollinations",
        model: "openai",
        plan: VALID_AI_PLAN,
        exam: { questions: [{}, {}, {}] },
        activityWorksheet: { title: "x", conceptCheck: {} },
      },
      TEACHER_INPUT
    );
    assert.ok(out.ok);
    if (!out.ok) return;
    assert.equal(out.exam, undefined);
    assert.equal(out.activityWorksheet, undefined);
    const real = interpretGenerateResponse(true, { success: true, provider: "pollinations", model: "openai", plan: VALID_AI_PLAN, exam: GOOD_EXAM }, TEACHER_INPUT);
    assert.ok(real.ok && (real.exam as any).origin === "ai");
  });

  it("exam display never presents normalized/template content as AI and keeps legacy/teacher exams", () => {
    assert.equal(resolveExamForDisplay(undefined, "พืช", "วิทย์", "ป.5").status, "template");
    assert.equal(resolveExamForDisplay({ ...GOOD_EXAM, origin: "ai" }, "พืช", "วิทย์", "ป.5").status, "ai");
    assert.equal(resolveExamForDisplay({ ...GOOD_EXAM, origin: "teacher" }, "พืช", "วิทย์", "ป.5").status, "teacher");
    const legacy = resolveExamForDisplay(GOOD_EXAM, "พืช", "วิทย์", "ป.5");
    assert.equal(legacy.status, "legacy", "untagged old exam must not be guessed as AI");
    assert.equal(legacy.exam.questions[0].questionText, GOOD_EXAM.questions[0].questionText, "legacy exam kept");
  });

  it("generate-exam client interpretation rejects template bank and empty exams", () => {
    assert.equal(interpretExamResponse(true, { success: true, exam: { questions: [{}, {}, {}] } }).ok, false);
    assert.equal(interpretExamResponse(true, { success: true, exam: GOOD_EXAM, provider: "authentic-curriculum" }).ok, false);
    assert.equal(interpretExamResponse(false, { success: true, exam: GOOD_EXAM }).ok, false);
    const ok = interpretExamResponse(true, { success: true, exam: GOOD_EXAM, provider: "gemini" });
    assert.ok(ok.ok && (ok.exam as any).origin === "ai");
  });

  it("page source no longer falls back to plan.exam / normalized exam", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src", "app", "dashboard", "ai-lesson-plan", "page.tsx"), "utf8");
    assert.ok(!src.includes("firstDone.plan.exam"));
    assert.ok(!src.includes("norm.exam"));
  });
});

describe("DOC-6A: route with simulated Pollinations (empty supplements not counted)", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  it("route returns exam/worksheet null for [{},{},{}] and title+conceptCheck:{}", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    globalThis.fetch = (async (url: any) => {
      if (!String(url).startsWith("https://text.pollinations.ai/")) throw new Error("unexpected network");
      const content = { ...VALID_AI_PLAN, exam: { questions: [{}, {}, {}] }, activityWorksheet: { title: "x", conceptCheck: {} } };
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status: 200 });
    }) as typeof fetch;
    const res = await POST(
      new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
        body: JSON.stringify({ action: "generate", input: TEACHER_INPUT, provider: "pollinations" }),
      })
    );
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.exam, null);
    assert.equal(data.activityWorksheet, null);
  });

  it("generate-exam route refuses template-bank fallback when AI returns empty questions", async () => {
    delete process.env.GEMINI_API_KEY;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: [{}, {}, {}] }) } }] }), { status: 200 })) as typeof fetch;
    const res = await POST(
      new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "vip_active=true" },
        body: JSON.stringify({ action: "generate-exam", input: { topic: "พืช", subject: "วิทย์", gradeLevel: "ป.5" }, provider: "pollinations" }),
      })
    );
    assert.equal(res.status, 502);
    assert.equal((await res.json()).success, false);
  });
});
