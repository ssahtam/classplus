import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  refineCurriculumSection,
  isValidRefinementPayload,
  normalizeCompleteLessonPlan,
  type BrainGenerationInput,
} from "./thai-curriculum-brain";
import { type LessonPlanContent } from "./lesson-plan";
import { POST } from "../app/api/ai-lesson-plan/route";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

describe("DOC-2C: AI Lesson Plan Refine Route & Service Guards", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const baseInput: BrainGenerationInput = {
    title: "การสังเคราะห์ด้วยแสง",
    topic: "การสังเคราะห์ด้วยแสง",
    gradeLevel: "ป.4",
    subject: "วิทยาศาสตร์และเทคโนโลยี",
    unit: "หน่วยการเรียนรู้ที่ 2 ชีวิตพืช",
    hours: 2,
    teacherName: "ครูทดสอบ สมมุติ",
    schoolName: "โรงเรียนสาธิตทดสอบ",
    teacherCode: "T12345",
  };

  // สร้างแผนเริ่มต้นที่มีข้อมูลเฉพาะของครู: ตารางประเมิน 3 แถว และกล่องคะแนน 1 กล่อง
  const customAssessmentTable = [
    {
      aspect: "1. ด้านความรู้ (K)",
      task: "แบบทดสอบท้ายบท 10 ข้อ",
      method: "ตรวจแบบทดสอบท้ายบท",
      tool: "แบบทดสอบ 10 ข้อ",
      criteria: "ผ่านเกณฑ์ร้อยละ 70 ขึ้นไป",
    },
    {
      aspect: "2. ด้านทักษะ (P)",
      task: "การทดลองเรื่องแป้งในใบพืช",
      method: "สังเกตการทดลองเรื่องแป้งในใบพืช",
      tool: "แบบประเมินทักษะการทดลอง",
      criteria: "ได้ระดับคุณภาพ 2 (ดี) ขึ้นไป",
    },
    {
      aspect: "3. ด้านเจตคติ (A)",
      task: "การทำงานกลุ่มอย่างมีวินัย",
      method: "สังเกตความใฝ่เรียนรู้และการทำงานร่วมกัน",
      tool: "แบบสังเกตพฤติกรรม",
      criteria: "ได้ระดับคุณภาพ 2 (ดี) ขึ้นไป",
    },
  ];

  const customScoreBoxes = [
    {
      aspectTitle: "1) ด้านความรู้และทักษะแบบบูรณาการ",
      sheetName: "ใบงานสรุปองค์ความรู้เดี่ยว",
      totalScore: 10,
      scoreRanges: [
        { range: "8-10 คะแนน", meaning: "ระดับดีมาก" },
        { range: "5-7 คะแนน", meaning: "ระดับพอใช้" },
        { range: "0-4 คะแนน", meaning: "ต้องปรับปรุง" },
      ],
      passNote: "เกณฑ์ผ่าน: ได้ 5 คะแนนขึ้นไป",
    },
  ];

  const initialPlan: LessonPlanContent = normalizeCompleteLessonPlan(
    {
      assessmentTable: customAssessmentTable,
      worksheetScoreBoxes: customScoreBoxes,
      teacherName: "ครูทดสอบ สมมุติ",
      schoolName: "โรงเรียนสาธิตทดสอบ",
      standards: "ว 1.2 ป.4/1",
    },
    baseInput
  );

  // ─── 1. isValidRefinementPayload Unit Tests ───
  describe("1. isValidRefinementPayload (Pre-merge Validator)", () => {
    it("rejects null, undefined, primitives, and arrays", () => {
      assert.equal(isValidRefinementPayload(null), false);
      assert.equal(isValidRefinementPayload(undefined), false);
      assert.equal(isValidRefinementPayload(""), false);
      assert.equal(isValidRefinementPayload(123), false);
      assert.equal(isValidRefinementPayload([]), false);
    });

    it("rejects empty objects and error payloads", () => {
      assert.equal(isValidRefinementPayload({}), false);
      assert.equal(isValidRefinementPayload({ lessonPlan: {} }), false);
      assert.equal(isValidRefinementPayload({ error: "rate limit" }), false);
      assert.equal(isValidRefinementPayload({ status: "fail" }), false);
    });

    it("accepts valid partial refinement with single or multiple updated sections", () => {
      assert.equal(
        isValidRefinementPayload({ keyConcept: "สาระสำคัญใหม่จากการปรับปรุง" }),
        true
      );
      assert.equal(
        isValidRefinementPayload({ pedagogyTitle: "การสอนแบบ 5E" }),
        true
      );
      assert.equal(
        isValidRefinementPayload({
          objectives: { k: "อธิบายได้ชัดเจนขึ้น" },
        }),
        true
      );
      assert.equal(
        isValidRefinementPayload({
          lessonPlan: {
            instructionSteps: [
              { stepNumber: 1, description: "ขั้นใหม่", subBullets: ["กิจกรรมใหม่"] },
            ],
          },
        }),
        true
      );
    });
  });

  // ─── 2. refineCurriculumSection Service Integration Tests ───
  describe("2. refineCurriculumSection Service (No Local Heuristic Fallback)", () => {
    it("throws error when provider throws an exception (no local heuristic fallback)", async () => {
      globalThis.fetch = async () => {
        throw new Error("Network connection lost");
      };

      await assert.rejects(
        async () => {
          await refineCurriculumSection(
            "plan",
            initialPlan,
            "เน้นกิจกรรม 5E",
            baseInput
          );
        },
        (err: Error) => {
          assert.match(err.message, /AI_REFINE_FAILED/);
          return true;
        }
      );
    });

    it("throws error when provider returns HTTP 500 or null choices", async () => {
      globalThis.fetch = async () => {
        return new Response(JSON.stringify({ error: "Service unavailable" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      };

      await assert.rejects(
        async () => {
          await refineCurriculumSection(
            "plan",
            initialPlan,
            "เน้นเกมการเรียนรู้",
            baseInput
          );
        },
        (err: Error) => {
          assert.match(err.message, /AI_REFINE_FAILED/);
          return true;
        }
      );
    });

    it("throws error when provider returns empty content or invalid payload", async () => {
      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "{}" } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      await assert.rejects(
        async () => {
          await refineCurriculumSection(
            "plan",
            initialPlan,
            "ปรับปรุงสรุปท้ายบท",
            baseInput
          );
        },
        (err: Error) => {
          assert.match(err.message, /AI_REFINE_FAILED/);
          return true;
        }
      );
    });

    it("successfully applies valid partial refinement AND preserves teacher assessmentTable & worksheetScoreBoxes", async () => {
      const partialAiResponse = {
        keyConcept: "การสังเคราะห์ด้วยแสงเป็นกระบวนการเปลี่ยนพลังงานแสงเป็นพลังงานเคมี (ปรับปรุงโดย AI 5E)",
        pedagogyTitle: "กระบวนการสืบเสาะหาความรู้ 5E (Inquiry-Based Learning)",
        objectives: {
          k: "อธิบายกระบวนการและสมการการสังเคราะห์ด้วยแสงได้อย่างถูกต้อง",
        },
      };

      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(partialAiResponse),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      const result = await refineCurriculumSection(
        "plan",
        initialPlan,
        "ปรับการสอนเป็น 5E",
        baseInput
      );

      // ตรวจสอบว่าส่วนที่ AI ส่งมาได้รับการปรับปรุง
      assert.equal(result.keyConcept, partialAiResponse.keyConcept);
      assert.equal(result.pedagogyTitle, partialAiResponse.pedagogyTitle);
      assert.equal(result.objectives.k, partialAiResponse.objectives.k);

      // ตรวจสอบว่าส่วนที่ AI ไม่ได้ส่งมา ยังคงรักษาของครูเดิม 100% ไม่ถูกล้างเป็นค่าเริ่มต้น
      assert.equal(
        result.assessmentTable.length,
        3,
        "assessmentTable 3 rows must be preserved"
      );
      assert.equal(
        result.assessmentTable[0].aspect,
        "1. ด้านความรู้ (K)"
      );
      assert.equal(
        result.worksheetScoreBoxes.length,
        1,
        "worksheetScoreBoxes 1 box must be preserved"
      );
      assert.equal(
        result.worksheetScoreBoxes[0].aspectTitle,
        "1) ด้านความรู้และทักษะแบบบูรณาการ"
      );
      assert.equal(result.teacherName, "ครูทดสอบ สมมุติ");
      assert.equal(result.schoolName, "โรงเรียนสาธิตทดสอบ");
    });
  });

  // ─── 3. POST /api/ai-lesson-plan action="refine" Route Integration Tests ───
  describe("3. POST /api/ai-lesson-plan action='refine' Contract", () => {
    it("returns HTTP 400 when instruction is missing or empty", async () => {
      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "refine",
          currentData: initialPlan,
          instruction: "   ",
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.equal(data.error, "MISSING_REFINE_PARAMS");
    });

    it("returns HTTP 502 with success:false when provider throws (no fake success, no provider claimed)", async () => {
      globalThis.fetch = async () => {
        throw new Error("Connection timed out to AI provider");
      };

      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "refine",
          currentData: initialPlan,
          instruction: "เน้นการคิดขั้นสูง",
          input: baseInput,
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 502);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.equal(data.error, "REFINE_FAILED");
      assert.equal(data.plan, undefined, "Must NOT return a plan on error");
    });

    it("returns HTTP 502 with success:false when provider returns malformed/empty payload", async () => {
      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "{}" } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "refine",
          currentData: initialPlan,
          instruction: "เพิ่มโจทย์ท้าทาย",
          input: baseInput,
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 502);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.equal(data.error, "REFINE_FAILED");
    });

    it("returns HTTP 200 with success:true and isFallback:false on valid AI partial refinement", async () => {
      const validAiRefine = {
        keyConcept: "แนวคิดใหม่ผ่านกระบวนการ GPAS 5 Steps",
        pedagogyTitle: "GPAS 5 Steps",
      };

      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(validAiRefine),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "refine",
          currentData: initialPlan,
          instruction: "ปรับเป็น GPAS 5 Steps",
          input: baseInput,
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.isFallback, false);
      assert.equal(data.plan.pedagogyTitle, "GPAS 5 Steps");
      assert.equal(data.plan.assessmentTable.length, 3);
      assert.equal(data.plan.worksheetScoreBoxes.length, 1);
    });
  });
});
