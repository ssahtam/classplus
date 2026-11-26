import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isValidAiPlanContent,
  isValidPlanResponse,
  type PlanApiResponse,
} from "./thai-curriculum-brain";
import { POST } from "../app/api/ai-lesson-plan/route";

import { setServerUserResolverForTests } from "./server-auth";

// เทสต์เรียก route ตรง: คุกกี้ vip_active=true ในเทสต์ = "ครูที่ล็อกอินแล้ว" (production ไม่เชื่อคุกกี้นี้)
setServerUserResolverForTests(async (req) =>
  (req?.headers.get("cookie") || "").includes("vip_active=true") ? { id: "test-teacher" } : null
);

describe("DOC-2B: AI Lesson Plan Fake Success Guards (SYSTEM-7A: stamps removed)", () => {
  // ─── 1. isValidAiPlanContent Unit Tests ───
  describe("1. isValidAiPlanContent (Server-side Pre-normalization Validator)", () => {
    it("rejects null, undefined, primitives, and arrays", () => {
      assert.equal(isValidAiPlanContent(null), false);
      assert.equal(isValidAiPlanContent(undefined), false);
      assert.equal(isValidAiPlanContent(""), false);
      assert.equal(isValidAiPlanContent(123), false);
      assert.equal(isValidAiPlanContent(true), false);
      assert.equal(isValidAiPlanContent([]), false);
      assert.equal(isValidAiPlanContent(["sample"]), false);
    });

    it("rejects empty objects and malformed responses", () => {
      assert.equal(isValidAiPlanContent({}), false);
      assert.equal(isValidAiPlanContent({ lessonPlan: {} }), false);
      assert.equal(isValidAiPlanContent({ plan: {} }), false);
      assert.equal(isValidAiPlanContent({ error: "Rate limit exceeded" }), false);
      assert.equal(isValidAiPlanContent({ status: "fail", message: "timeout" }), false);
      assert.equal(isValidAiPlanContent({ isFallback: true }), false);
    });

    it("accepts valid AI lesson plan payload with core curriculum sections", () => {
      const validPayload = {
        keyConcept: "การสังเคราะห์ด้วยแสงเป็นกระบวนการสร้างอาหารของพืชสีเขียว",
        learningContent: "กระบวนการสังเคราะห์ด้วยแสง ปัจจัยที่เกี่ยวข้อง และผลผลิตที่ได้",
        objectives: {
          k: "อธิบายปัจจัยและผลผลิตของการสังเคราะห์ด้วยแสงได้",
          p: "ทำการทดลองทดสอบแป้งในใบพืชได้",
          a: "มีความใฝ่เรียนรู้และร่วมมือในการทำงานกลุ่ม",
        },
        introSteps: ["ครูนำภาพพืชที่ได้รับแสงกับไม่ได้รับแสงมาให้นักเรียนเปรียบเทียบ"],
        instructionSteps: ["นักเรียนแบ่งกลุ่มทำการทดลองทดสอบแป้งด้วยสารละลายไอโอดีน"],
      };

      assert.equal(isValidAiPlanContent(validPayload), true);
      assert.equal(isValidAiPlanContent({ lessonPlan: validPayload }), true);
      assert.equal(isValidAiPlanContent({ plan: validPayload }), true);
    });

    it("accepts payload with standards and learningContent or objectives", () => {
      const validPartial = {
        standards: "ว 1.2 ป.4/1",
        keyConcept: "หน้าที่ของส่วนต่าง ๆ ของพืช",
      };
      assert.equal(isValidAiPlanContent(validPartial), true);
    });
  });

  // ─── 2. isValidPlanResponse Unit Tests ───
  describe("2. isValidPlanResponse (Client-side Guard)", () => {
    it("rejects non-object or null data", () => {
      assert.equal(isValidPlanResponse(null), false);
      assert.equal(isValidPlanResponse(undefined), false);
      assert.equal(isValidPlanResponse(""), false);
      assert.equal(isValidPlanResponse(123), false);
    });

    it("rejects HTTP 200 response when success is false or missing", () => {
      assert.equal(isValidPlanResponse({ success: false, plan: { title: "Test" } }), false);
      assert.equal(isValidPlanResponse({ plan: { title: "Test" } }), false);
    });

    it("rejects responses flagged as fallback or simulated even with success: true", () => {
      const fakeSuccessFallback: PlanApiResponse = {
        success: true,
        isFallback: true,
        plan: { title: "Mock Plan" },
        provider: "template",
      };
      assert.equal(isValidPlanResponse(fakeSuccessFallback), false);

      const simulatedResponse: PlanApiResponse = {
        success: true,
        isSimulated: true,
        plan: { title: "Mock Plan" },
      };
      assert.equal(isValidPlanResponse(simulatedResponse), false);

      const templateProviderResponse: PlanApiResponse = {
        success: true,
        provider: "template",
        model: "standard-curriculum",
        plan: { title: "Mock Plan" },
      };
      assert.equal(isValidPlanResponse(templateProviderResponse), false);
    });

    it("rejects responses without a valid plan object", () => {
      assert.equal(isValidPlanResponse({ success: true, plan: null }), false);
      assert.equal(isValidPlanResponse({ success: true, plan: "invalid" }), false);
      assert.equal(isValidPlanResponse({ success: true, plan: [] }), false);
    });

    it("accepts authentic AI responses including legitimate provider fallbacks", () => {
      const genuineGemini: PlanApiResponse = {
        success: true,
        isFallback: false,
        provider: "gemini",
        model: "gemini-flash-lite-latest",
        plan: { title: "หน่วยการเรียนรู้จริง", keyConcept: "สาระสำคัญจริง" },
      };
      assert.equal(isValidPlanResponse(genuineGemini), true);

      // Legitimate secondary AI provider (not simulated/template)
      const legitimateProviderFallback: PlanApiResponse = {
        success: true,
        isFallback: false,
        provider: "gemini-fallback",
        model: "openai-cloud",
        plan: { title: "หน่วยการเรียนรู้จริงจาก AI สำรอง", keyConcept: "สาระสำคัญจริง" },
      };
      assert.equal(isValidPlanResponse(legitimateProviderFallback), true);
    });
  });

  // ─── 3. Client Plan Preservation Simulation (SYSTEM-7A: ไม่มีแสตมป์/โควตาแล้ว) ───
  describe("3. Client State Invariance on Failure", () => {
    interface ClientSimulationState {
      plan: Record<string, unknown> | null;
      savedCount: number;
      view: string;
      toast: { type: string; message: string } | null;
    }

    function simulateClientPlanGeneration(
      state: ClientSimulationState,
      apiStatus: number,
      apiData: unknown
    ): void {
      const prevView = state.view;
      state.view = "loading";

      try {
        const isOk = apiStatus >= 200 && apiStatus < 300;
        if (!isOk || !isValidPlanResponse(apiData)) {
          const errData = apiData as Record<string, unknown> | null;
          throw new Error(
            (errData?.message as string) ||
              (errData?.error as string) ||
              "สร้างแผนการสอนด้วย AI ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"
          );
        }

        // On valid success only:
        state.plan = (apiData as PlanApiResponse).plan;
        state.savedCount += 1;
        state.view = "result";
        state.toast = { type: "success", message: "สร้างแผนสำเร็จ! 🎉" };
      } catch (err: any) {
        state.view = prevView === "loading" ? "choose-mode" : prevView;
        state.toast = { type: "error", message: err.message };
      }
    }

    it("Scenario A: Provider throws / network failure (HTTP 500) -> preserves state", () => {
      const state: ClientSimulationState = {
        plan: { title: "Original Existing Plan" },
        savedCount: 3,
        view: "full-form",
        toast: null,
      };

      simulateClientPlanGeneration(state, 500, {
        success: false,
        error: "AI_GENERATION_EXCEPTION",
        message: "เกิดข้อผิดพลาดในการเชื่อมต่อ AI",
      });

      assert.deepEqual(state.plan, { title: "Original Existing Plan" });
      assert.equal(state.savedCount, 3, "Saved records must NOT be written on failure");
      assert.equal(state.view, "full-form", "Form view must be preserved for retry");
      assert.equal(state.toast?.type, "error", "Must notify error to user");
    });

    it("Scenario B: Provider returns empty / malformed (HTTP 502) -> preserves state", () => {
      const state: ClientSimulationState = {
        plan: { title: "Original Existing Plan" },
        savedCount: 2,
        view: "wizard",
        toast: null,
      };

      simulateClientPlanGeneration(state, 502, {
        success: false,
        error: "AI_GENERATION_FAILED",
        message: "ไม่สามารถสร้างแผนด้วย AI ได้",
      });

      assert.deepEqual(state.plan, { title: "Original Existing Plan" });
      assert.equal(state.savedCount, 2);
      assert.equal(state.view, "wizard");
      assert.equal(state.toast?.type, "error");
    });

    it("Scenario C: HTTP 200 but success:false -> preserves state", () => {
      const state: ClientSimulationState = {
        plan: { title: "Original Plan" },
        savedCount: 1,
        view: "result",
        toast: null,
      };

      simulateClientPlanGeneration(state, 200, {
        success: false,
        error: "QUOTA_EXCEEDED",
        message: "โควตาหมด",
      });

      assert.deepEqual(state.plan, { title: "Original Plan" });
      assert.equal(state.savedCount, 1);
      assert.equal(state.toast?.type, "error");
    });

    it("Scenario D: HTTP 200 with isFallback:true or isSimulated:true -> rejects fake success", () => {
      const state: ClientSimulationState = {
        plan: { title: "Original Plan" },
        savedCount: 2,
        view: "full-form",
        toast: null,
      };

      simulateClientPlanGeneration(state, 200, {
        success: true,
        isFallback: true,
        provider: "template",
        model: "standard-curriculum",
        plan: { title: "Fake Template Plan" },
      });

      assert.deepEqual(state.plan, { title: "Original Plan" }, "Fake plan must NOT overwrite existing plan");
      assert.equal(state.savedCount, 2, "Saved plans must NOT be written with fake fallback");
      assert.equal(state.toast?.type, "error");
    });

    it("Scenario E: Valid AI success -> applies plan and saves once (no stamp field)", () => {
      const state: ClientSimulationState = {
        plan: null,
        savedCount: 0,
        view: "full-form",
        toast: null,
      };

      simulateClientPlanGeneration(state, 200, {
        success: true,
        isFallback: false,
        provider: "gemini",
        model: "gemini-flash-lite-latest",
        plan: { title: "Authentic AI Plan", keyConcept: "Real Concept" },
      });

      assert.equal(state.plan?.title, "Authentic AI Plan");
      assert.equal(state.savedCount, 1);
      assert.equal("stamps" in state, false, "SYSTEM-7A: no stamp counter in client state");
      assert.equal(state.view, "result");
      assert.equal(state.toast?.type, "success");
    });
  });

  // ─── 4. Route Handler Integration Test (Mock Request, No Paid AI) ───
  describe("4. Route Handler POST /api/ai-lesson-plan Error Contract", () => {
    it("returns HTTP 400 for missing mandatory fields", async () => {
      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: "vip_active=true",
        },
        body: JSON.stringify({
          action: "generate",
          input: { topic: "" }, // missing subject, gradeLevel, topic
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(data.error, "MISSING_FIELDS");
    });

    it("returns HTTP 401 for unauthorized guest without VIP cookie", async () => {
      const req = new Request("http://localhost:3000/api/ai-lesson-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate",
          input: { topic: "พืช", gradeLevel: "ป.4", subject: "วิทยาศาสตร์" },
        }),
      });

      const res = await POST(req);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.error, "UNAUTHORIZED");
    });
  });
});
