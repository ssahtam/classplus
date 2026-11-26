import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  isValidAiWorksheetContent,
  isValidWorksheetResponse,
  generateDedicatedWorksheetAI,
  type WorksheetApiResponse,
  type TypedWorksheet,
} from "./thai-curriculum-brain";
import {
  validateAndApplyWorksheetResponse,
  resolveWorksheetForDisplay,
} from "../app/dashboard/ai-lesson-plan/components/WorksheetTab";
import { POST } from "../app/api/ai-lesson-plan/route";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

describe("DOC-4B1 & DOC-4B1a: AI Worksheet Fake Success Prevention & Display Fidelity", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // ─── 1. isValidAiWorksheetContent Unit Tests ───
  describe("1. isValidAiWorksheetContent (Server-side & Content Validator)", () => {
    it("rejects null, undefined, primitives, and arrays", () => {
      assert.equal(isValidAiWorksheetContent(null), false);
      assert.equal(isValidAiWorksheetContent(undefined), false);
      assert.equal(isValidAiWorksheetContent(""), false);
      assert.equal(isValidAiWorksheetContent(123), false);
      assert.equal(isValidAiWorksheetContent(true), false);
      assert.equal(isValidAiWorksheetContent([]), false);
      assert.equal(isValidAiWorksheetContent(["some item"]), false);
    });

    it("rejects empty objects and malformed error responses", () => {
      assert.equal(isValidAiWorksheetContent({}), false);
      assert.equal(isValidAiWorksheetContent({ worksheet: {} }), false);
      assert.equal(isValidAiWorksheetContent({ activityWorksheet: {} }), false);
      assert.equal(isValidAiWorksheetContent({ success: false }), false);
      assert.equal(isValidAiWorksheetContent({ error: "Rate limit exceeded" }), false);
      assert.equal(isValidAiWorksheetContent({ status: "fail", message: "timeout" }), false);
    });

    it("rejects simulated or fallback flags even if structure is present", () => {
      assert.equal(
        isValidAiWorksheetContent({
          isFallback: true,
          conceptCheck: { question: "ข้อใดคือคำเป็น" },
        }),
        false
      );
      assert.equal(
        isValidAiWorksheetContent({
          isSimulated: true,
          conceptCheck: { question: "ข้อใดคือคำเป็น" },
        }),
        false
      );
      assert.equal(
        isValidAiWorksheetContent({
          provider: "authentic-curriculum",
          model: "standard-bank",
          conceptCheck: { question: "ข้อใดคือคำเป็น" },
        }),
        false
      );
    });

    it("rejects title-only or instructions-only payloads without exercises", () => {
      assert.equal(isValidAiWorksheetContent({ title: "ใบงานภาษาไทย ป.4" }), false);
      assert.equal(isValidAiWorksheetContent({ instructions: "ให้นักเรียนทำแบบฝึกหัด" }), false);
      assert.equal(
        isValidAiWorksheetContent({
          title: "ใบงานภาษาไทย ป.4",
          instructions: "ให้นักเรียนทำแบบฝึกหัด",
        }),
        false
      );
    });

    it("rejects empty conceptCheck, empty creativeTask, and empty reflectionQuestions", () => {
      assert.equal(isValidAiWorksheetContent({ conceptCheck: {} }), false);
      assert.equal(isValidAiWorksheetContent({ conceptCheck: { question: "" } }), false);
      assert.equal(isValidAiWorksheetContent({ conceptCheck: { question: "   " } }), false);
      assert.equal(isValidAiWorksheetContent({ creativeTask: {} }), false);
      assert.equal(
        isValidAiWorksheetContent({ creativeTask: { scenario: "", drawingBoxPrompt: "  " } }),
        false
      );
      assert.equal(isValidAiWorksheetContent({ reflectionQuestions: [] }), false);
      assert.equal(isValidAiWorksheetContent({ reflectionQuestions: ["", "   "] }), false);
    });

    // 📌 DOC-4B1a Fix 1: creativeTask.title alone MUST be rejected!
    it("DOC-4B1a: rejects creativeTask.title alone when scenario and drawingBoxPrompt are empty", () => {
      assert.equal(
        isValidAiWorksheetContent({
          creativeTask: { title: "กิจกรรมที่ 2: สร้างสรรค์ผลงาน" },
        }),
        false,
        "creativeTask.title alone must not pass without real scenario or prompt"
      );
      assert.equal(
        isValidAiWorksheetContent({
          title: "ใบงานวิทยาศาสตร์",
          instructions: "คำชี้แจง",
          creativeTask: {
            title: "กิจกรรมสำรวจ",
            scenario: "   ",
            drawingBoxPrompt: "",
          },
        }),
        false,
        "creativeTask with whitespace-only scenario/prompt must be rejected"
      );
    });

    it("accepts valid worksheet with conceptCheck question", () => {
      const valid = {
        title: "ใบงานคำสมาส",
        conceptCheck: {
          question: "คำว่า 'ราชการ' เป็นคำสมาสหรือไม่ เพราะเหตุใด",
          answerPlaceholder: "เป็นคำสมาสที่รวมคำสองคำเข้าด้วยกัน",
        },
      };
      assert.equal(isValidAiWorksheetContent(valid), true);
      assert.equal(isValidAiWorksheetContent({ worksheet: valid }), true);
      assert.equal(isValidAiWorksheetContent({ activityWorksheet: valid }), true);
    });

    it("DOC-4B1a: accepts valid worksheet with creativeTask scenario or drawingBoxPrompt", () => {
      const validScenario = {
        creativeTask: {
          title: "นักเขียนตัวน้อย",
          scenario: "ให้นักเรียนแต่งประโยคบอกเล่า 3 ประโยคจากภาพที่กำหนด",
        },
      };
      assert.equal(isValidAiWorksheetContent(validScenario), true);

      const validBoxPrompt = {
        creativeTask: {
          drawingBoxPrompt: "วาดภาพวัฏจักรของผีเสื้อพร้อมติดป้ายชื่อแต่ละระยะ",
        },
      };
      assert.equal(isValidAiWorksheetContent(validBoxPrompt), true);
    });

    it("DOC-4B1a: accepts valid worksheet with reflectionQuestions alone", () => {
      const valid = {
        reflectionQuestions: ["นักเรียนสามารถนำหลักการนี้ไปใช้ในชีวิตประจำวันอย่างไร"],
      };
      assert.equal(isValidAiWorksheetContent(valid), true);
    });
  });

  // ─── 2. isValidWorksheetResponse Unit Tests ───
  describe("2. isValidWorksheetResponse (Client Guard)", () => {
    it("rejects non-object or null data", () => {
      assert.equal(isValidWorksheetResponse(null), false);
      assert.equal(isValidWorksheetResponse(undefined), false);
      assert.equal(isValidWorksheetResponse("error"), false);
      assert.equal(isValidWorksheetResponse(500), false);
    });

    it("rejects HTTP 200 payload when success is false or missing", () => {
      assert.equal(
        isValidWorksheetResponse({
          success: false,
          worksheet: { conceptCheck: { question: "โจทย์จริง" } },
        }),
        false
      );
      assert.equal(
        isValidWorksheetResponse({
          worksheet: { conceptCheck: { question: "โจทย์จริง" } },
        }),
        false
      );
    });

    it("rejects fake success with isFallback: true or isSimulated: true", () => {
      const fakeSuccess: WorksheetApiResponse = {
        success: true,
        isFallback: true,
        provider: "authentic-curriculum",
        worksheet: { conceptCheck: { question: "โจทย์เทมเพลต" } },
      };
      assert.equal(isValidWorksheetResponse(fakeSuccess), false);

      const simulated: WorksheetApiResponse = {
        success: true,
        isSimulated: true,
        worksheet: { conceptCheck: { question: "โจทย์จำลอง" } },
      };
      assert.equal(isValidWorksheetResponse(simulated), false);
    });

    it("rejects template provider or standard-bank model", () => {
      assert.equal(
        isValidWorksheetResponse({
          success: true,
          provider: "template",
          worksheet: { conceptCheck: { question: "โจทย์" } },
        }),
        false
      );
      assert.equal(
        isValidWorksheetResponse({
          success: true,
          provider: "authentic-curriculum",
          model: "standard-bank",
          worksheet: { conceptCheck: { question: "โจทย์" } },
        }),
        false
      );
    });

    it("rejects payload when worksheet is empty or lacks questions", () => {
      assert.equal(
        isValidWorksheetResponse({
          success: true,
          provider: "gemini",
          worksheet: { title: "ใบงานอย่างเดียว" },
        }),
        false
      );
      assert.equal(
        isValidWorksheetResponse({
          success: true,
          provider: "gemini",
          worksheet: null,
        }),
        false
      );
    });

    it("DOC-4B1a: rejects response when creativeTask has title alone without scenario/prompt", () => {
      assert.equal(
        isValidWorksheetResponse({
          success: true,
          provider: "gemini",
          worksheet: {
            title: "ใบงาน",
            creativeTask: { title: "หัวข้อว่างเปล่า" },
          },
        }),
        false
      );
    });

    it("DOC-4B1a: accepts genuine AI response with only reflectionQuestions", () => {
      const genuineReflection: WorksheetApiResponse = {
        success: true,
        provider: "gemini",
        worksheet: {
          reflectionQuestions: ["สิ่งที่นักเรียนได้เรียนรู้ในวันนี้คืออะไร"],
        },
      };
      assert.equal(isValidWorksheetResponse(genuineReflection), true);
    });

    it("DOC-4B1a: accepts genuine AI response with only creativeTask scenario", () => {
      const genuineCreative: WorksheetApiResponse = {
        success: true,
        provider: "gemini",
        worksheet: {
          creativeTask: {
            scenario: "ให้นักเรียนเขียนแผนผังความกตัญญู",
          },
        },
      };
      assert.equal(isValidWorksheetResponse(genuineCreative), true);
    });

    it("accepts genuine AI worksheet response with full structure", () => {
      const genuine: WorksheetApiResponse = {
        success: true,
        provider: "gemini",
        model: "gemini-flash-lite-latest",
        worksheet: {
          title: "ใบงานคำควบกล้ำ",
          instructions: "จำแนกคำควบแท้และไม่แท้",
          conceptCheck: {
            question: "คำว่า 'กวาง' เป็นคำควบกล้ำแท้หรือไม่",
            answerPlaceholder: "เป็นคำควบกล้ำแท้",
          },
        },
      };
      assert.equal(isValidWorksheetResponse(genuine), true);
    });

    it("accepts genuine AI fallback provider response (e.g. pollinations fallback)", () => {
      const fallbackProvider: WorksheetApiResponse = {
        success: true,
        provider: "gemini-fallback",
        model: "openai-cloud",
        worksheet: {
          title: "ใบงานประโยค",
          creativeTask: {
            scenario: "จงเรียงคำให้เป็นประโยคที่ถูกต้อง",
          },
        },
      };
      assert.equal(isValidWorksheetResponse(fallbackProvider), true);
    });
  });

  // ─── 3. resolveWorksheetForDisplay Unit Tests (DOC-4B1a Production Helper) ───
  describe("3. resolveWorksheetForDisplay (Production Display Fidelity Helper)", () => {
    it("returns template draft with isTemplateDraft: true when worksheet is undefined or empty", () => {
      const result = resolveWorksheetForDisplay(undefined, "คำสมาส", "ภาษาไทย", "ป.4");
      assert.equal(result.isTemplateDraft, true, "Must flag as template draft");
      assert.equal(result.hasSubstantiveContent, false);
      assert.ok(result.ws.title?.includes("คำสมาส"));
    });

    it("returns template draft with isTemplateDraft: true when worksheet has only creativeTask.title", () => {
      const invalidWorksheet = {
        title: "ใบงาน",
        creativeTask: { title: "หัวข้อว่างเปล่า" },
      };
      const result = resolveWorksheetForDisplay(invalidWorksheet, "พืช", "วิทย์", "ป.4");
      assert.equal(result.isTemplateDraft, true, "Invalid worksheet must fall back to template with flag");
      assert.equal(result.hasSubstantiveContent, false);
    });

    it("DOC-4B1a: faithfully preserves reflectionQuestions-only AI result without falling back to template", () => {
      const aiWorksheet: TypedWorksheet = {
        reflectionQuestions: ["นักเรียนคิดว่าการสังเคราะห์ด้วยแสงส่งผลต่อสิ่งแวดล้อมอย่างไร"],
      };

      const result = resolveWorksheetForDisplay(aiWorksheet, "การสังเคราะห์ด้วยแสง", "วิทยาศาสตร์", "ป.4");

      assert.equal(result.isTemplateDraft, false, "Must NOT be marked as template draft");
      assert.equal(result.hasSubstantiveContent, true);
      assert.deepEqual(result.ws.reflectionQuestions, aiWorksheet.reflectionQuestions);
      assert.equal(result.ws.conceptCheck, undefined, "conceptCheck must remain undefined");
      assert.equal(result.ws.creativeTask, undefined, "creativeTask must remain undefined");
      assert.ok(result.ws.title?.includes("การสังเคราะห์ด้วยแสง"), "Default title populated gracefully");
    });

    it("DOC-4B1a: faithfully preserves creativeTask.scenario-only AI result without falling back to template", () => {
      const aiWorksheet: TypedWorksheet = {
        creativeTask: {
          scenario: "ให้นักเรียนวาดภาพวงจรชีวิตของผีเสื้อ 4 ระยะ",
          drawingBoxPrompt: "กรอบวาดภาพระยะที่ 1 ถึง 4",
        },
      };

      const result = resolveWorksheetForDisplay(aiWorksheet, "วงจรชีวิตสัตว์", "วิทยาศาสตร์", "ป.4");

      assert.equal(result.isTemplateDraft, false);
      assert.equal(result.hasSubstantiveContent, true);
      assert.equal(result.ws.creativeTask?.scenario, aiWorksheet.creativeTask?.scenario);
      assert.equal(result.ws.conceptCheck, undefined, "Must NOT hallucinate conceptCheck");
      assert.equal(result.ws.reflectionQuestions, undefined, "Must NOT hallucinate reflectionQuestions");
    });

    it("DOC-4C1: correctly flags teacher-edited worksheet with isTeacherEdited: true and does not claim it is template draft or pure AI", () => {
      const teacherEditedWorksheet: TypedWorksheet = {
        title: "ใบงานที่ครูปรับแก้เอง",
        instructions: "คำชี้แจงฉบับปรับปรุง",
        conceptCheck: {
          question: "คำถามที่ครูตั้งขึ้นใหม่",
        },
        isTeacherEdited: true,
      };

      const result = resolveWorksheetForDisplay(teacherEditedWorksheet, "หัวข้อ", "วิชา", "ป.4");

      assert.equal(result.isTeacherEdited, true, "Must flag isTeacherEdited as true");
      assert.equal(result.isTemplateDraft, false, "Must NOT be marked as template draft");
      assert.equal(result.ws.isTeacherEdited, true);
      assert.equal(result.ws.title, "ใบงานที่ครูปรับแก้เอง");
      assert.equal(result.ws.instructions, "คำชี้แจงฉบับปรับปรุง");
    });

    it("DOC-4C1: preserves teacher-edited worksheet even if only title and instructions are edited", () => {
      const titleOnlyEditedWorksheet: TypedWorksheet = {
        title: "ใบงานหัวข้อเฉพาะที่ครูระบุ",
        instructions: "คำชี้แจงเฉพาะ",
        isTeacherEdited: true,
      };

      const result = resolveWorksheetForDisplay(titleOnlyEditedWorksheet, "หัวข้อ", "วิชา", "ป.4");

      assert.equal(result.isTeacherEdited, true, "Must recognize teacher edit even without exercises");
      assert.equal(result.isTemplateDraft, false, "Must NOT fall back to template draft");
      assert.equal(result.ws.title, "ใบงานหัวข้อเฉพาะที่ครูระบุ");
    });
  });

  // ─── 4. validateAndApplyWorksheetResponse (Production Client Component Handler) ───
  describe("4. validateAndApplyWorksheetResponse (Production Client Component Handler)", () => {
    it("Scenario A: HTTP 500 error -> calls onError, does NOT call onSuccess", () => {
      let successCalled = false;
      let errorMsg = "";

      const ok = validateAndApplyWorksheetResponse(
        500,
        { success: false, error: "GENERATE_WORKSHEET_FAILED", message: "AI ขัดข้อง" },
        () => { successCalled = true; },
        (msg) => { errorMsg = msg; }
      );

      assert.equal(ok, false);
      assert.equal(successCalled, false, "onSuccess must NOT be called on HTTP 500");
      assert.ok(errorMsg.includes("AI ขัดข้อง"));
    });

    it("Scenario B: HTTP 200 with success: false -> calls onError, does NOT call onSuccess", () => {
      let successCalled = false;
      let errorMsg = "";

      const ok = validateAndApplyWorksheetResponse(
        200,
        { success: false, message: "สร้างไม่สำเร็จ" },
        () => { successCalled = true; },
        (msg) => { errorMsg = msg; }
      );

      assert.equal(ok, false);
      assert.equal(successCalled, false);
      assert.ok(errorMsg.includes("สร้างไม่สำเร็จ"));
    });

    it("Scenario C: HTTP 200 with isFallback: true -> rejects fake success, does NOT call onSuccess", () => {
      let successCalled = false;
      let errorMsg = "";

      const ok = validateAndApplyWorksheetResponse(
        200,
        {
          success: true,
          isFallback: true,
          provider: "authentic-curriculum",
          worksheet: { conceptCheck: { question: "ข้อใดถูกต้อง" } },
        },
        () => { successCalled = true; },
        (msg) => { errorMsg = msg; }
      );

      assert.equal(ok, false);
      assert.equal(successCalled, false, "onSuccess must NOT be called for fake fallback");
      assert.ok(errorMsg.length > 0);
    });

    it("Scenario D: HTTP 200 with creativeTask.title-only worksheet -> rejects, does NOT call onSuccess", () => {
      let successCalled = false;
      let errorMsg = "";

      const ok = validateAndApplyWorksheetResponse(
        200,
        {
          success: true,
          provider: "gemini",
          worksheet: {
            title: "มีแต่หัวข้อ",
            creativeTask: { title: "หัวข้อตอนที่ 2" },
          },
        },
        () => { successCalled = true; },
        (msg) => { errorMsg = msg; }
      );

      assert.equal(ok, false);
      assert.equal(successCalled, false);
      assert.ok(errorMsg.includes("ไม่ถูกต้องหรือขาดเนื้อหาโจทย์"));
    });

    it("Scenario E: Valid AI success -> calls onSuccess with worksheet, does NOT call onError", () => {
      let appliedWorksheet: TypedWorksheet | null = null;
      let errorCalled = false;

      const validWs: TypedWorksheet = {
        title: "ใบงานการคูณ ป.4",
        conceptCheck: { question: "จงหาผลคูณของ 25 x 4" },
      };

      const ok = validateAndApplyWorksheetResponse(
        200,
        {
          success: true,
          provider: "gemini",
          worksheet: validWs,
        },
        (ws) => { appliedWorksheet = ws; },
        () => { errorCalled = true; }
      );

      assert.equal(ok, true);
      assert.equal(errorCalled, false);
      assert.deepEqual(appliedWorksheet, validWs);
    });
  });

  // ─── 5. generateDedicatedWorksheetAI Unit & Fallback Behavior (Network Stubbed) ───
  describe("5. generateDedicatedWorksheetAI Unit & Provider Error Handling", () => {
    it("throws an error when all providers fail (throw/network error) instead of returning template", async () => {
      globalThis.fetch = async () => {
        throw new Error("Network connection lost");
      };

      await assert.rejects(
        async () => {
          await generateDedicatedWorksheetAI(
            "บทเรียนทดสอบ",
            "วิทยาศาสตร์",
            "ป.4",
            "",
            "pollinations"
          );
        },
        (err: Error) => {
          assert.ok(err.message.includes("AI providers failed to generate valid worksheet content"));
          return true;
        }
      );
    });

    it("throws an error when provider returns title-only or creativeTask.title-only", async () => {
      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: "ใบงานเรื่องพืช",
                    instructions: "คำชี้แจงเท่านั้น",
                    creativeTask: { title: "หัวข้ออย่างเดียว" },
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      await assert.rejects(
        async () => {
          await generateDedicatedWorksheetAI(
            "ส่วนประกอบของพืช",
            "วิทยาศาสตร์",
            "ป.4",
            "",
            "pollinations"
          );
        },
        (err: Error) => {
          assert.ok(err.message.includes("AI providers failed to generate valid worksheet content"));
          return true;
        }
      );
    });

    it("returns formatted worksheet when provider returns authentic worksheet fixture", async () => {
      const fixture = {
        title: "ใบงานสังเคราะห์ด้วยแสง",
        instructions: "จงตอบคำถามต่อไปนี้",
        conceptCheck: {
          question: "ปัจจัยสำคัญในการสังเคราะห์ด้วยแสงคืออะไรบ้าง",
          answerPlaceholder: "แสงแดด คลอโรฟิลล์ น้ำ และคาร์บอนไดออกไซด์",
        },
        creativeTask: {
          title: "วาดภาพกระบวนการสร้างอาหารของพืช",
          scenario: "ให้นักเรียนวาดแผนภาพแสดงการสังเคราะห์ด้วยแสง",
          drawingBoxPrompt: "วาดภาพในกรอบ",
        },
        reflectionQuestions: ["พืชมีความสำคัญต่อสิ่งแวดล้อมอย่างไร"],
        imagePrompt: "photosynthesis process 3D clay",
      };

      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(fixture),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      const result = await generateDedicatedWorksheetAI(
        "การสังเคราะห์ด้วยแสง",
        "วิทยาศาสตร์",
        "ป.4",
        "",
        "pollinations"
      );

      assert.equal(result.provider, "pollinations");
      assert.equal(result.worksheet.conceptCheck?.question, fixture.conceptCheck.question);
      assert.equal(result.worksheet.creativeTask?.scenario, fixture.creativeTask.scenario);
      assert.deepEqual(result.worksheet.reflectionQuestions, fixture.reflectionQuestions);
    });
  });

  // ─── 6. Route Handler POST /api/ai-lesson-plan Error Contract ───
  describe("6. Route Handler POST /api/ai-lesson-plan Error Contract for Worksheet", () => {
    it("returns HTTP 401 for unauthorized guest without VIP cookie", async () => {
      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-worksheet",
          input: { topic: "มาตราตัวสะกด", gradeLevel: "ป.4", subject: "ภาษาไทย" },
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.error, "UNAUTHORIZED");
    });

    it("returns HTTP 500 with success: false when provider fails (network failure)", async () => {
      globalThis.fetch = async () => {
        throw new Error("Simulated upstream network timeout");
      };

      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "generate-worksheet",
          provider: "pollinations",
          input: { topic: "บทเรียน", gradeLevel: "ป.4", subject: "ภาษาไทย" },
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 500);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.equal(data.error, "GENERATE_WORKSHEET_FAILED");
      assert.equal(data.worksheet, undefined, "Must NOT return worksheet on failure");
    });

    it("returns HTTP 200 with success: true and authentic worksheet when AI succeeds", async () => {
      const fixture = {
        title: "ใบงานมาตราตัวสะกด",
        instructions: "จำแนกคำตามมาตรา",
        conceptCheck: {
          question: "คำว่า 'กราบ' อยู่ในมาตราตัวสะกดใด",
          answerPlaceholder: "แม่กบ",
        },
      };

      globalThis.fetch = async () => {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(fixture),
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
          action: "generate-worksheet",
          provider: "pollinations",
          input: { topic: "มาตราตัวสะกด", gradeLevel: "ป.4", subject: "ภาษาไทย" },
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.worksheet.conceptCheck?.question, fixture.conceptCheck.question);
      assert.equal(data.provider, "pollinations");
    });
  });
});
