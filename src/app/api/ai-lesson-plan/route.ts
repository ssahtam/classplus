// 📌 หน้าที่: Zero-Config Real AI Backend API สำหรับสร้างและปรับปรุงแผนการจัดการเรียนรู้ 10 องค์ประกอบมาตรฐาน (ครบทั้ง 10 หน้า)
// เส้นทาง provider/model จริงอยู่ใน src/lib/lesson-plan-provider-chain.ts (Gemini ด้วยคีย์ส่วนกลาง / Pollinations)
import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/server-auth";
import {
  buildThaiCurriculumSystemPrompt,
  buildThaiCurriculumUserPrompt,
  normalizeCompleteLessonPlan,
  refineCurriculumSection,
  generateDedicatedExamAI,
  generateDedicatedWorksheetAI,
  isValidAiPlanContent,
  isValidAiWorksheetContent,
  isValidAiExamContent,
  type BrainGenerationInput,
} from "@/lib/thai-curriculum-brain";
import { analyzeDocumentWithGemini } from "@/lib/gemini-brain";
import { type LessonPlanInput } from "@/lib/lesson-plan";
import { resolveLessonPlanHours } from "@/lib/lesson-plan-directives";
import { describeActualAiEngine } from "@/lib/ai-provider-info";
import { resolveTeacherFieldsFromAuthMetadata } from "@/lib/lesson-plan-authorship";
import {
  detectAiSupplementaryParts,
  runLessonPlanProviders,
  stripAiPostLessonClaims,
} from "@/lib/lesson-plan-provider-chain";

export async function POST(request: Request) {
  type AuthUser = { email?: string; id?: string; user_metadata?: Record<string, unknown> };
  // ตรวจตัวตนจริงฝั่ง server เท่านั้น — ไม่เชื่อคุกกี้ vip_active ที่ client ตั้งเองได้
  const user = (await getServerUser(request)) as AuthUser | null;

  // ป้องกันการแอบใช้งาน AI ในโหมด Guest — เฉพาะผู้ใช้ที่ล็อกอินแล้วเท่านั้น
  if (!user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "ฟีเจอร์ AI แผนการสอน 10 องค์ประกอบมาตรฐาน เปิดให้ใช้งานเฉพาะคุณครูที่เข้าสู่ระบบ หรือเปิดใช้งานสิทธิ์ Class+ PRO แล้วเท่านั้น",
      },
      { status: 401 }
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST", message: "ข้อมูล Request ไม่ถูกต้อง" }, { status: 400 });
  }

  const action = body.action || "generate";

  // ───────────────────────────────────────────────────────────
  // ACTION: REFINE (AI Co-Pilot สั่งปรับปรุง/แก้ไขแผนการสอน)
  // ───────────────────────────────────────────────────────────
  if (action === "refine") {
    const { section = "plan", currentData, instruction, input } = body;
    if (!instruction?.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: "MISSING_REFINE_PARAMS",
          message: "กรุณาระบุคำสั่งสำหรับให้ AI ปรับปรุงแผนการสอน",
        },
        { status: 400 }
      );
    }

    try {
      const refinedPlan = await refineCurriculumSection(
        section,
        currentData,
        instruction,
        input || { topic: "บทเรียน", gradeLevel: "ป.4", subject: "ภาษาไทย" }
      );

      return NextResponse.json({
        success: true,
        section: "plan",
        data: refinedPlan,
        plan: refinedPlan,
        provider: "pollinations",
        model: "openai",
        isFallback: false,
      });
    } catch (error: any) {
      return NextResponse.json(
        {
          success: false,
          error: "REFINE_FAILED",
          message: error?.message || "การปรับปรุงแผนด้วย AI ขัดข้อง กรุณาลองใหม่อีกครั้ง",
        },
        { status: 502 }
      );
    }
  }

  // ───────────────────────────────────────────────────────────
  // ACTION: GENERATE-EXAM (เจนข้อสอบ 4 ตัวเลือก ตรงตามโจทย์ & ระดับชั้น)
  // ───────────────────────────────────────────────────────────
  if (action === "generate-exam") {
    const inputData = body.input || body;
    const topic = inputData.topic || inputData.title || "บทเรียน";
    const subject = inputData.subject || "ภาษาไทย";
    const gradeLevel = inputData.gradeLevel || "ป.4";
    const customRequest = body.customInstruction || inputData.customRequest || inputData.extraDetails || "";
    const provider = body.provider || "gemini";
    const apiKey = body.apiKey;

    try {
      const result = await generateDedicatedExamAI(topic, subject, gradeLevel, customRequest, provider, apiKey);
      // DOC-6A: ข้อสอบจากคลังเทมเพลตหรือเนื้อหาไม่ครบ ห้ามตอบว่าสำเร็จ
      if (!result || result.provider === "authentic-curriculum" || !isValidAiExamContent(result.exam)) {
        return NextResponse.json(
          {
            success: false,
            error: "GENERATE_EXAM_FAILED",
            message: "สร้างข้อสอบด้วย AI ไม่สำเร็จ: ผลลัพธ์ไม่มีโจทย์ ตัวเลือก หรือเฉลยที่ใช้ได้จริง กรุณาลองใหม่อีกครั้ง",
          },
          { status: 502 }
        );
      }
      return NextResponse.json({
        success: true,
        exam: result.exam,
        provider: result.provider,
        model: result.model,
      });
    } catch (err: any) {
      return NextResponse.json(
        { error: "GENERATE_EXAM_FAILED", message: err?.message || "สร้างข้อสอบขัดข้อง" },
        { status: 500 }
      );
    }
  }

  // ───────────────────────────────────────────────────────────
  // ACTION: GENERATE-WORKSHEET (เจนแบบร่างใบงานกิจกรรม Active Learning ตรงตามโจทย์)
  // ───────────────────────────────────────────────────────────
  if (action === "generate-worksheet") {
    const inputData = body.input || body;
    const topic = inputData.topic || inputData.title || "บทเรียน";
    const subject = inputData.subject || "ภาษาไทย";
    const gradeLevel = inputData.gradeLevel || "ป.4";
    const customRequest = body.customInstruction || inputData.customRequest || inputData.extraDetails || "";
    const provider = body.provider || "gemini";
    const apiKey = body.apiKey;

    try {
      const result = await generateDedicatedWorksheetAI(topic, subject, gradeLevel, customRequest, provider, apiKey);
      if (!result || !result.worksheet || !isValidAiWorksheetContent(result.worksheet)) {
        return NextResponse.json(
          {
            success: false,
            error: "GENERATE_WORKSHEET_FAILED",
            message: "สร้างใบงานขัดข้อง: ผลลัพธ์จาก AI ขาดเนื้อหาโจทย์หรือกิจกรรมที่สมบูรณ์",
          },
          { status: 502 }
        );
      }
      return NextResponse.json({
        success: true,
        worksheet: result.worksheet,
        provider: result.provider,
        model: result.model,
      });
    } catch (err: any) {
      return NextResponse.json(
        {
          success: false,
          error: "GENERATE_WORKSHEET_FAILED",
          message: err?.message || "สร้างใบงานขัดข้อง",
        },
        { status: 500 }
      );
    }
  }

  // ───────────────────────────────────────────────────────────
  // ACTION: ANALYZE-DOC (สกัดข้อมูลจากไฟล์ PDF/ภาพ/เอกสาร อจท.)
  // ───────────────────────────────────────────────────────────
  if (action === "analyze-doc") {
    const { fileBase64, mimeType, filename, apiKey } = body;
    if (!fileBase64) {
      return NextResponse.json({ error: "MISSING_FILE", message: "ไม่พบข้อมูลไฟล์สำหรับวิเคราะห์" }, { status: 400 });
    }

    try {
      const extracted = await analyzeDocumentWithGemini(
        fileBase64,
        mimeType || "application/pdf",
        `วิเคราะห์เอกสาร "${filename || "เอกสารหลักสูตร"}" เพื่อสกัดข้อมูลใส่แบบฟอร์มแผนการจัดการเรียนรู้ 10 องค์ประกอบมาตรฐาน:
1. topic: ชื่อเรื่องหรือหัวข้อบทเรียน
2. subject: กลุ่มสาระการเรียนรู้ (เช่น ภาษาไทย, คณิตศาสตร์, วิทยาศาสตร์และเทคโนโลยี)
3. gradeLevel: ระดับชั้น (เช่น ป.2, ป.4, ม.1)
4. unit: ชื่อหน่วยการเรียนรู้
5. keyConcept: สาระสำคัญ / ความคิดรวบยอด
6. indicators: อาร์เรย์ของตัวชี้วัดตามหลักสูตรแกนกลาง ที่ปรากฏในเอกสาร
7. objectiveK: จุดประสงค์ด้านความรู้
8. objectiveP: จุดประสงค์ด้านทักษะกระบวนการ
9. objectiveA: จุดประสงค์ด้านเจตคติ
10. sampleActivities: อาร์เรย์กิจกรรมเด่นที่พบในเอกสาร
ตอบกลับเป็น JSON Object เท่านั้น`,
        apiKey
      );

      if (!extracted) {
        if (!body.allowSimulation) {
          return NextResponse.json(
            {
              success: false,
              error: "DOCUMENT_EXTRACT_FAILED",
              message:
                "ไม่สามารถสกัดตัวชี้วัดและโครงสร้างหลักสูตรจากไฟล์นี้ได้ด้วย AI กรุณาตรวจสอบ GEMINI_API_KEY หรือกรอกหัวข้อ/กลุ่มสาระด้วยตนเอง",
            },
            { status: 422 }
          );
        }
        const cleanName = (filename || "").replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ").trim();
        return NextResponse.json({
          success: true,
          isSimulated: true,
          extracted: {
            topic: cleanName || "หน่วยการเรียนรู้",
            subject: body.subject || "ภาษาไทย",
            gradeLevel: body.gradeLevel || "ป.4",
            unit: cleanName ? `หน่วยการเรียนรู้เรื่อง ${cleanName}` : "หน่วยการเรียนรู้หลัก",
            keyConcept: `การเรียนรู้เรื่อง ${cleanName || "บทเรียน"} เพื่อพัฒนาทักษะและความเข้าใจตามมาตรฐานหลักสูตรแกนกลาง`,
            indicators: [],
            objectiveK: `นักเรียนมีความรู้ความเข้าใจเกี่ยวกับ ${cleanName || "เนื้อหาบทเรียน"}`,
            objectiveP: `นักเรียนสามารถฝึกปฏิบัติและนำความรู้เรื่อง ${cleanName || "บทเรียน"} ไปใช้ได้อย่างถูกต้อง`,
            objectiveA: "นักเรียนมีความใฝ่เรียนรู้และมุ่งมั่นในการทำงาน",
          },
        });
      }

      return NextResponse.json({
        success: true,
        extracted,
      });
    } catch (err: any) {
      return NextResponse.json({
        error: "ANALYSIS_ERROR",
        message: err?.message || "เกิดข้อผิดพลาดในการวิเคราะห์เอกสาร",
      }, { status: 500 });
    }
  }

  // ───────────────────────────────────────────────────────────
  // ACTION: GENERATE (สร้างแผนการจัดการเรียนรู้ 10 องค์ประกอบ ครบ 10 หน้า)
  // ───────────────────────────────────────────────────────────
  const input: LessonPlanInput = body.input || body;
  const customInstruction: string = body.customInstruction || input.customRequest || input.extraDetails || "";

  if (!input?.topic?.trim() || !input.gradeLevel || !input.subject) {
    return NextResponse.json(
      { error: "MISSING_FIELDS", message: "กรุณาระบุระดับชั้น รายวิชา และหัวข้อเรื่องที่สอน" },
      { status: 400 }
    );
  }

  // DOC-6B: เติมข้อมูลครูเฉพาะจาก metadata ที่ความหมายตรงกับช่อง — ไม่มีให้เว้นว่าง
  // ห้ามใช้ชื่อ/รหัสตายตัว อีเมล หรือสร้างรหัสครูจาก auth user ID
  const fromProfile = resolveTeacherFieldsFromAuthMetadata(user?.user_metadata);
  if (!input.teacherName?.trim() && fromProfile.teacherName) input.teacherName = fromProfile.teacherName;
  if (!input.schoolName?.trim() && fromProfile.schoolName) input.schoolName = fromProfile.schoolName;
  if (!input.teacherCode?.trim() && fromProfile.teacherCode) input.teacherCode = fromProfile.teacherCode;

  // DOC-6: ชั่วโมงสอนต้องตรงกับป้ายเวลาที่ครูเลือก (timeLabel) ไม่ใช่ค่าเริ่มต้น
  const brainInput: BrainGenerationInput = {
    ...input,
    hours: resolveLessonPlanHours(input),
  };

  try {
    const systemPrompt = buildThaiCurriculumSystemPrompt();
    const userPrompt = buildThaiCurriculumUserPrompt(brainInput, customInstruction);
    const outcome = await runLessonPlanProviders(body.provider, systemPrompt, userPrompt, body.apiKey);
    const raw = outcome.raw;

    // DOC-2B: ตรวจสอบความถูกต้องของเนื้อหาจาก AI ก่อน normalize
    // หาก AI ล้มเหลวทั้งหมด หรือคืนผลลัพธ์ว่าง/ผิดโครงสร้าง ห้ามสร้างเทมเพลตมาอ้างว่าสำเร็จ ให้ส่ง HTTP error ทันที
    if (!raw || !isValidAiPlanContent(raw)) {
      return NextResponse.json(
        {
          success: false,
          error: "AI_GENERATION_FAILED",
          message: "ไม่สามารถสร้างแผนการจัดการเรียนรู้ด้วย AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
          provider: outcome.provider,
          model: outcome.model,
          requestedProvider: outcome.requestedProvider,
          attempted: outcome.attempted,
        },
        { status: 502 }
      );
    }

    const aiContent = stripAiPostLessonClaims(raw);
    const completePlan = normalizeCompleteLessonPlan(aiContent, brainInput);
    const aiParts = detectAiSupplementaryParts(aiContent);

    return NextResponse.json({
      success: true,
      plan: completePlan,
      // DOC-6: ส่งใบงาน/ข้อสอบเฉพาะเมื่อ AI สร้างมาจริง (null = ไม่มี ห้ามนำเทมเพลตหรือของแผนก่อนมาแทน)
      exam: aiParts.hasExam ? completePlan.exam : null,
      activityWorksheet: aiParts.hasWorksheet ? completePlan.activityWorksheet : null,
      provider: outcome.provider,
      model: outcome.model,
      requestedProvider: outcome.requestedProvider,
      providerFallback: outcome.providerFallback,
      engineLabel: describeActualAiEngine(outcome.provider, outcome.model),
      attempted: outcome.attempted,
      appliedHours: brainInput.hours,
      isFallback: false,
    });
  } catch (error: any) {
    console.warn("AI lesson plan generation error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "AI_GENERATION_EXCEPTION",
        message: error?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ AI สำหรับสร้างแผนการสอน กรุณาลองใหม่อีกครั้ง",
      },
      { status: 500 }
    );
  }
}
