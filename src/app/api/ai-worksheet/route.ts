// 📌 หน้าที่: API Route สำหรับสร้างข้อสอบ/ใบงานด้วย AI (Worksheet Generator Backend)
// รองรับ:
// 1. GET: ดึงข้อสอบ (สำหรับครู/นักเรียน), ดึงประวัติ, ดึงผลสอบนักเรียน
// 2. POST: สร้างข้อสอบใหม่ด้วย AI, ตรวจข้อสอบนักเรียนและบันทึกคะแนน, ลบข้อสอบ
import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/server-auth";
import {
  buildWorksheetSystemPrompt,
  buildWorksheetUserPrompt,
  generateWorksheetId,
  cleanChoiceText,
  validateWorksheetQuestions,
  formatGradeDisplay,
  type GeneratorFormInput,
  type WorksheetQuestion,
  type WorksheetData,
} from "@/lib/worksheet-engine";
import {
  serverSaveWorksheet,
  serverGetAllWorksheets,
  serverGetWorksheetFull,
  serverGetWorksheetForStudent,
  serverDeleteWorksheet,
  serverGradeAndSaveAttempt,
  serverGetAttempts,
} from "@/lib/worksheet-server-store";
import { queryGeminiBrain } from "@/lib/gemini-brain";
import {
  queryPollinationsBrain,
  cleanAndRepairJson,
  sanitizeThaiCurriculumText,
  generateAuthenticExam,
} from "@/lib/thai-curriculum-brain";

async function isTeacherRequestAuthorized(request: Request): Promise<boolean> {
  const referer = request.headers.get("referer") || "";
  // ป้องกันนักเรียนที่อยู่หน้า /quiz/[id] แอบเติม ?forTeacher=true เพื่อดูเฉลย
  if (referer.includes("/quiz/")) {
    return false;
  }
  // ตรวจตัวตนจริงฝั่ง server เท่านั้น (คุกกี้ vip_active / guest_mode / ชื่อคุกกี้ sb-* ปลอมได้)
  return Boolean(await getServerUser(request));
}

// ═══════════════════════════════════════════════════════════════
// GET Handler
// ═══════════════════════════════════════════════════════════════
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const action = searchParams.get("action");
  const forTeacher = searchParams.get("forTeacher") === "true";

  // 1. ดึงประวัติผลสอบนักเรียนของใบงานนี้
  if (action === "attempts" && id) {
    const attempts = serverGetAttempts(id);
    return NextResponse.json({ success: true, attempts });
  }

  // 2. ดึงรายการข้อสอบทั้งหมด (สำหรับแดชบอร์ดครู)
  if (action === "list") {
    const worksheets = serverGetAllWorksheets();
    return NextResponse.json({ success: true, worksheets });
  }

  // 3. ดึงข้อสอบตาม ID
  if (id) {
    if (forTeacher && (await isTeacherRequestAuthorized(request))) {
      const full = serverGetWorksheetFull(id);
      if (!full) return NextResponse.json({ error: "NOT_FOUND", message: "ไม่พบข้อสอบ" }, { status: 404 });
      return NextResponse.json({ success: true, worksheet: full });
    } else {
      // สำหรับนักเรียน (Cheat-Proof: ปิดบังเฉลยเสมอหากไม่ได้รับสิทธิ์ครู)
      const studentView = serverGetWorksheetForStudent(id);
      if (!studentView) return NextResponse.json({ error: "NOT_FOUND", message: "ไม่พบข้อสอบ" }, { status: 404 });
      return NextResponse.json({ success: true, worksheet: studentView });
    }
  }

  return NextResponse.json({ error: "INVALID_REQUEST", message: "โปรดระบุพารามิเตอร์" }, { status: 400 });
}

// ═══════════════════════════════════════════════════════════════
// POST Handler
// ═══════════════════════════════════════════════════════════════
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST", message: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const action = body.action || "generate";

  // ─── ACTION: SUBMIT-QUIZ (นักเรียนส่งคำตอบ & ตรวจฝั่งเซิร์ฟเวอร์) ───
  if (action === "submit-quiz") {
    const { worksheetId, studentName, studentId, roomNo, answers, tabSwitches, timeTakenSeconds } = body;
    if (!worksheetId || !studentName) {
      return NextResponse.json(
        { error: "MISSING_FIELDS", message: "กรุณาระบุข้อมูลผู้ทำแบบทดสอบให้ครบถ้วน" },
        { status: 400 }
      );
    }

    const result = serverGradeAndSaveAttempt(worksheetId, {
      studentName,
      studentId: studentId || "-",
      roomNo: roomNo || "-",
      answers: answers || {},
      tabSwitches: Number(tabSwitches) || 0,
      timeTakenSeconds: Number(timeTakenSeconds) || 0,
    });

    if (!result) {
      return NextResponse.json({ error: "NOT_FOUND", message: "ไม่พบข้อสอบชุดนี้ในระบบ" }, { status: 404 });
    }

    return NextResponse.json({ success: true, result });
  }

  // ─── ACTION: DELETE (ครูลบข้อสอบ) ───
  if (action === "delete") {
    if (!(await isTeacherRequestAuthorized(request))) {
      return NextResponse.json({ error: "UNAUTHORIZED", message: "เฉพาะคุณครูผู้สอนเท่านั้นที่สามารถลบใบงานได้" }, { status: 401 });
    }
    const { id } = body;
    if (!id) return NextResponse.json({ error: "MISSING_ID" }, { status: 400 });
    const deleted = serverDeleteWorksheet(id);
    return NextResponse.json({ success: deleted });
  }

  // ─── ACTION: GENERATE-IMAGE (สร้างรูปประกอบข้อสอบด้วย AI รายข้อ) ───
  if (action === "generate-image") {
    const { prompt } = body;
    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "MISSING_PROMPT", message: "กรุณาระบุคำอธิบายรูปภาพ" }, { status: 400 });
    }

    try {
      const cleanPrompt = prompt.trim();
      const seed = Math.floor(Math.random() * 1000000);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=768&height=512&nologo=true&seed=${seed}`;
      return NextResponse.json({ success: true, imageUrl });
    } catch (err: any) {
      return NextResponse.json({ error: "IMAGE_GEN_FAILED", message: err.message }, { status: 500 });
    }
  }

  // ─── ACTION: SAVE-EXTERNAL (บันทึกข้อสอบที่นำเข้าหรือสร้างเสร็จแล้ว) ───
  if (action === "save") {
    const { worksheet } = body;
    if (!worksheet || !worksheet.id) {
      return NextResponse.json({ error: "MISSING_WORKSHEET" }, { status: 400 });
    }
    serverSaveWorksheet(worksheet);
    return NextResponse.json({ success: true, worksheet });
  }

  // ─── ACTION: GENERATE (สร้างข้อสอบด้วย AI) ───
  // ป้องกันการแอบสร้างข้อสอบ AI ในโหมด Guest (ยกเว้นผู้ที่ล็อกอิน หรือเปิดใช้รหัสทดลอง VIP แล้ว)
  if (!(await getServerUser(request))) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "ระบบสร้างข้อสอบ AI เปิดให้ใช้งานเฉพาะคุณครูที่เข้าสู่ระบบแล้วเท่านั้น" },
      { status: 401 }
    );
  }

  const input: GeneratorFormInput = body.input || body;

  if (!input?.topic?.trim()) {
    return NextResponse.json(
      { error: "MISSING_TOPIC", message: "กรุณาระบุหัวข้อข้อสอบ" },
      { status: 400 }
    );
  }

  const selectedEngine = input.engine || "gemini";
  const systemPrompt = buildWorksheetSystemPrompt();
  const userPrompt = buildWorksheetUserPrompt(input);

  try {
    let questions: WorksheetQuestion[] = [];
    let examTitle = "";

    // ─── 1. ถ้าเลือกคลังมาตรฐานหลักสูตรแกนกลาง (100% Curriculum Bank - เร็ว ปลอดภัย ไม่หลอน) ───
    if (selectedEngine === "curriculum-bank") {
      const bankExam = generateAuthenticExam(
        input.topic,
        input.subject,
        formatGradeDisplay(input.level, input.grade),
        input.customPrompt,
        input.questionCount
      );
      if (bankExam && Array.isArray(bankExam.questions) && bankExam.questions.length > 0) {
        examTitle = bankExam.title || "";
        questions = bankExam.questions.map((q, idx) => ({
          questionNumber: idx + 1,
          questionText: q.questionText,
          choices: q.choices.map((c) => cleanChoiceText(c)) as [string, string, string, string],
          correctAnswer: (q.correctAnswer as any) || "ก",
          explanation: q.explanation || "ดูคำอธิบายตามหลักสูตรแกนกลาง",
        }));
      }
    } else {
      // ─── 2. ถ้าเลือก AI Engine (Gemini / Pollinations) ───
      let raw: unknown = null;

      // 2.1 ตรวจสอบว่ามีไฟล์สไลด์/ชีตแนบ (PDF หรือรูปภาพ) หรือไม่
      const fileAttachment =
        input.referenceFileBase64 && input.referenceFileMime
          ? {
              base64Data: input.referenceFileBase64,
              mimeType: input.referenceFileMime,
            }
          : undefined;

      // 2.2 เรียก Gemini สมองหลัก (พร้อมรองรับ Multimodal ตรวจสอบสไลด์/ชีตโดยตรง)
      raw = await queryGeminiBrain(
        systemPrompt,
        userPrompt,
        "gemini-flash-lite-latest",
        input.apiKey,
        fileAttachment
      );

      // 2.3 ถ้าไม่มี Gemini หรือไม่ตอบกลับ ให้ลอง Pollinations
      if (!raw) {
        raw = await queryPollinationsBrain(systemPrompt, userPrompt, 25000, 1, "openai");
      }

      const parsed = typeof raw === "string" ? cleanAndRepairJson(raw) : raw;
      const data = parsed as any;
      examTitle = data?.title || "";

      const rawQuestions = data?.questions || data?.exam?.questions || [];
      const VALID_ANSWERS = ["ก", "ข", "ค", "ง"];

      for (let i = 0; i < rawQuestions.length; i++) {
        const q = rawQuestions[i];
        const rawChoices = Array.isArray(q.choices) ? q.choices : [
          q.choice_a || q.optionA || "",
          q.choice_b || q.optionB || "",
          q.choice_c || q.optionC || "",
          q.choice_d || q.optionD || "",
        ];

        // ทำความสะอาดตัวเลือก ตัด ก. ข. ค. ง. นำหน้าออก
        let choices = rawChoices
          .map((c: any) => cleanChoiceText(String(c || "").trim()))
          .filter(Boolean);

        while (choices.length < 4) choices.push(`ตัวเลือกที่ ${choices.length + 1}`);

        // ป้องกันตัวเลือกซ้ำกัน
        if (new Set(choices).size < 4) {
          choices = Array.from(new Set(choices));
          while (choices.length < 4) {
            choices.push(`ตัวเลือกอื่น ${choices.length + 1}`);
          }
        }

        let correctAnswer = q.correctAnswer || q.correct_answer || q.answer || "ก";
        if (typeof correctAnswer === "number") {
          correctAnswer = VALID_ANSWERS[correctAnswer - 1] || "ก";
        }
        const letterMap: Record<string, string> = { A: "ก", B: "ข", C: "ค", D: "ง", a: "ก", b: "ข", c: "ค", d: "ง" };
        if (letterMap[correctAnswer]) correctAnswer = letterMap[correctAnswer];
        if (!VALID_ANSWERS.includes(correctAnswer)) correctAnswer = "ก";

        // ฟอกภาษาไทยด้วย sanitizeThaiCurriculumText กำจัดคำศัพท์แปลเพี้ยน เช่น "ตัวแปรสะกด"
        let qText = sanitizeThaiCurriculumText(
          String(q.questionText || q.question_text || q.question || `คำถามข้อที่ ${i + 1}`).trim()
        );
        qText = qText.replace(/ตัวแปรสะกด/g, "มาตราตัวสะกด");

        let explanation = sanitizeThaiCurriculumText(
          String(q.explanation || q.explain || q.reason || "ดูคำอธิบายตามหลักสูตรแกนกลาง").trim()
        );
        explanation = explanation.replace(/ตัวแปรสะกด/g, "มาตราตัวสะกด");

        questions.push({
          questionNumber: i + 1,
          questionText: qText,
          choices: [choices[0], choices[1], choices[2], choices[3]] as [string, string, string, string],
          correctAnswer: correctAnswer as "ก" | "ข" | "ค" | "ง",
          explanation,
          imageUrl: q.imageUrl || q.image_url || undefined,
          imagePrompt: q.imagePrompt || q.image_prompt || undefined,
          suggestsImage: Boolean(q.suggestsImage || q.suggests_image || q.needsImage),
          svgContent: q.svgContent || q.svg_content || q.svg || undefined,
          imageAlign: q.imageAlign || "center",
        });
      }

      // ─── 3. Pedagogical Quality Gate (ตรวจสอบคุณภาพ AI ถ้าได้คำตอบขยะ ให้ตัดสลับใช้คลังหลักสูตรแกนกลาง ทันที) ───
      const validation = validateWorksheetQuestions(questions, input.subject);
      const isDefective = !validation.isValid || questions.length < Math.min(3, input.questionCount);

      if (isDefective) {
        console.warn(
          "⚠️ AI Worksheet Quality Gate FAILED. Switching to authentic curriculum bank:",
          validation.reason,
          validation.defects
        );

        const fallbackExam = generateAuthenticExam(
          input.topic,
          input.subject,
          formatGradeDisplay(input.level, input.grade),
          input.customPrompt,
          input.questionCount
        );

        if (fallbackExam && Array.isArray(fallbackExam.questions) && fallbackExam.questions.length > 0) {
          examTitle = fallbackExam.title || "";
          questions = fallbackExam.questions.map((q, idx) => ({
            questionNumber: idx + 1,
            questionText: q.questionText,
            choices: q.choices.map((c) => cleanChoiceText(c)) as [string, string, string, string],
            correctAnswer: (q.correctAnswer as any) || "ก",
            explanation: q.explanation || "ดูคำอธิบายตามหลักสูตรแกนกลาง",
          }));
        }
      }
    }

    if (questions.length === 0) {
      // 🛡️ Zero-Failure Guarantee: สกัดข้อสอบจากคลังหลักสูตรมาตรฐานโดยอัตโนมัติ ไม่ให้ครูเจอข้อผิดพลาด
      const emergencyExam = generateAuthenticExam(
        input.topic,
        input.subject,
        formatGradeDisplay(input.level, input.grade),
        input.customPrompt,
        input.questionCount || 5
      );
      examTitle = emergencyExam.title || `ข้อสอบเรื่อง ${input.topic}`;
      questions = (emergencyExam.questions || []).map((q, idx) => ({
        questionNumber: idx + 1,
        questionText: q.questionText,
        choices: q.choices.map((c) => cleanChoiceText(c)) as [string, string, string, string],
        correctAnswer: (q.correctAnswer as any) || "ก",
        explanation: q.explanation || "ดูคำอธิบายตามหลักสูตรแกนกลาง",
      }));
    }

    // สร้าง WorksheetData ที่สมบูรณ์
    const wsId = generateWorksheetId();
    const worksheetData: WorksheetData = {
      id: wsId,
      title: examTitle || `ข้อสอบเรื่อง ${input.topic}`,
      subject: input.subject || "",
      level: input.level || "primary",
      grade: input.grade || "4",
      standardCode: input.standardCode || "",
      difficulty: input.difficulty || "medium",
      hasReferenceMaterial: Boolean(input.referenceMaterial || input.referenceFileBase64),
      referenceFileName: input.referenceFileName,
      questions,
      totalQuestions: questions.length,
      pointPerQuestion: Number(input.pointPerQuestion) || 1,
      totalPoints: questions.length * (Number(input.pointPerQuestion) || 1),
      timerMinutes: Number(input.timerMinutes) || 0,
      createdAt: new Date().toISOString(),
    };

    // บันทึกลงเซิร์ฟเวอร์เพื่อให้เข้าถึงได้ข้ามอุปกรณ์ (Cross-Device)
    serverSaveWorksheet(worksheetData);

    return NextResponse.json({
      success: true,
      worksheet: worksheetData,
    });
  } catch (error: any) {
    console.error("Worksheet generation error:", error);
    return NextResponse.json(
      { error: "GENERATION_FAILED", message: error?.message || "เกิดข้อผิดพลาดในการประมวลผล AI" },
      { status: 500 }
    );
  }
}
