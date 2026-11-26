// 📌 หน้าที่: API Route สำหรับสแกนกระดาษคำตอบ OMR และใบงานด้วย Google AI Studio (Gemini Multimodal Vision)
// ใช้สกัดคำตอบที่นักเรียนฝนหรือเขียนจากภาพถ่าย แม้ภาพจะเอียง มีเงา หรือถ่ายจากมือถือ
import { NextResponse } from "next/server";
import { analyzeImageWithGeminiVision } from "@/lib/gemini-brain";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      imageBase64,
      questionCount = 20,
      choiceCount = 4,
      answerKey = [],
      mode = "omr", // "omr" | "homework"
      homeworkTitle = "ใบงานวัดผลการเรียนรู้",
      customApiKey,
      allowSimulation = false,
    } = body;

    if (!imageBase64) {
      return NextResponse.json(
        { error: "กรุณาระบุภาพกระดาษคำตอบหรือใบงาน (imageBase64)" },
        { status: 400 }
      );
    }

    // ทำความสะอาด base64 data
    let cleanBase64 = imageBase64;
    let mimeType = "image/jpeg";
    if (imageBase64.includes(";base64,")) {
      const parts = imageBase64.split(";base64,");
      const mimeMatch = parts[0].match(/:(.*?);/);
      if (mimeMatch) mimeType = mimeMatch[1];
      cleanBase64 = parts[1];
    }

    const choiceLabels = ["ก", "ข", "ค", "ง", "จ"].slice(0, choiceCount);
    const startTime = Date.now();

    if (mode === "homework") {
      // ✍️ โหมดตรวจการบ้าน / ใบงานข้อเขียน
      const homeworkPrompt = `คุณคือระบบตรวจการบ้านและใบงานอัจฉริยะ (Google AI Studio Vision Grader)
วิเคราะห์ภาพถ่ายการบ้าน/ใบงานนี้อย่างละเอียด:
1. หาเลขที่นักเรียน (ถ้ามีเขียนไว้ เช่น เลขที่ 1, เลขที่ 15) ถ้าไม่พบให้ประมาณเป็น 1
2. หาชื่อนักเรียน (ถ้ามีเขียนด้วยลายมือภาษาไทย)
3. ตรวจความถูกต้องของคำตอบ/โจทย์ในใบงาน "${homeworkTitle}"
4. ประเมินคะแนนเต็ม ${questionCount} คะแนน (เช่น 18 เต็ม 20)
5. สรุปจุดเด่นและคำแนะนำปรับปรุงสั้นๆ สำหรับนักเรียน

คืนค่า JSON โครงสร้างนี้เท่านั้น (ห้ามมี Markdown หรือข้อความนอก JSON):
{
  "detectedStudentNumber": 1,
  "detectedStudentName": "ชื่อนักเรียนถ้ามี",
  "score": 18,
  "maxScore": ${questionCount},
  "feedback": "คำตอบชัดเจน แสดงวิธีคิดถูกต้อง ลายมืออ่านง่าย",
  "improvement": "ทบทวนการคำนวณในข้อสุดท้ายเพิ่มเติม",
  "confidenceOverall": 96
}`;

      let geminiRes = await analyzeImageWithGeminiVision(
        cleanBase64,
        mimeType,
        homeworkPrompt,
        customApiKey
      );

      if (!geminiRes || typeof geminiRes.score !== "number") {
        if (!allowSimulation) {
          return NextResponse.json(
            {
              success: false,
              error:
                "ไม่สามารถวิเคราะห์ภาพใบงานด้วย AI ได้ในขณะนี้ (กรุณาตรวจสอบ GEMINI_API_KEY หรือถ่ายภาพให้ชัดเจนขึ้น หรือเลือกปุ่มจำลองใบงานทดสอบ)",
              code: "AI_VISION_UNAVAILABLE",
            },
            { status: 503 }
          );
        }
        // Fallback เฉพาะเมื่อเปิดโหมดจำลองทดสอบ (allowSimulation)
        geminiRes = {
          detectedStudentNumber: 1,
          detectedStudentName: "ด.ช. กิตติศักดิ์ เจริญสุข",
          score: Math.max(1, Math.round(questionCount * 0.85)),
          maxScore: questionCount,
          feedback: "ลายมืออ่านง่ายและแสดงขั้นตอนการตอบได้ถูกต้องครบถ้วน",
          improvement: "ระวังเรื่องหน่วยและเครื่องหมายในขั้นตอนสุดท้าย",
          confidenceOverall: 92,
        };
      }

      return NextResponse.json({
        success: true,
        engine: "gemini_vision",
        mode: "homework",
        detectedStudentNumber: geminiRes.detectedStudentNumber || 1,
        detectedStudentName: geminiRes.detectedStudentName || null,
        score: geminiRes.score,
        maxScore: questionCount,
        feedback: geminiRes.feedback || "ทำงานเรียบร้อยดีมาก",
        improvement: geminiRes.improvement || "รักษามาตรฐานต่อไป",
        confidence: geminiRes.confidenceOverall || 95,
        processingTimeMs: Date.now() - startTime,
      });
    }

    // 📝 โหมดตรวจกระดาษคำตอบ OMR
    const promptText = `คุณคือระบบตรวจกระดาษคำตอบ OMR อัจฉริยะ (Optical Mark Recognition Vision Engine) บน Google AI Studio
จงวิเคราะห์ภาพกระดาษคำตอบนี้อย่างละเอียด:
1. หาเลขที่นักเรียน (ถ้ามีระบุในช่องเลขที่ หรือฝนรหัส)
2. หาชื่อนักเรียน (ถ้ามีเขียนด้วยลายมือ)
3. ตรวจสอบการฝนคำตอบแต่ละข้อตั้งแต่ข้อ 1 ถึงข้อ ${questionCount}
4. ตัวเลือกมี ${choiceCount} ตัวเลือก คือ ${choiceLabels.join(", ")} โดยดัชนีคือ:
${choiceLabels.map((l, i) => `   - "${l}" = ${i}`).join("\n")}
   - หากไม่ได้ฝนข้อใด ให้ detectedChoice = -1 และ choiceLabel = "-"
   - หากฝนจางมาก ให้ isFaint = true
   - หากกาซ้ำหลายข้อ ให้ isMultiple = true

คืนค่า JSON โครงสร้างดังนี้เท่านั้น (ห้ามมี Markdown หรือข้อความนอก JSON):
{
  "detectedStudentNumber": 1,
  "detectedStudentName": "ชื่อนักเรียนถ้ามี",
  "answers": [
    {
      "questionNumber": 1,
      "detectedChoice": 0,
      "choiceLabel": "ก",
      "confidence": 95,
      "isFaint": false,
      "isMultiple": false
    }
  ],
  "flaggedCount": 0,
  "confidenceOverall": 95
}`;

    let geminiResult = await analyzeImageWithGeminiVision(
      cleanBase64,
      mimeType,
      promptText,
      customApiKey
    );

    // หาก Gemini ไม่คืนค่า ให้แจ้งเตือนตามจริง (เว้นแต่ครูเลือกโหมดจำลองทดสอบ allowSimulation)
    if (!geminiResult || !Array.isArray(geminiResult.answers) || geminiResult.answers.length === 0) {
      if (!allowSimulation) {
        return NextResponse.json(
          {
            success: false,
            error:
              "ไม่สามารถอ่านกระดาษคำตอบด้วย AI Vision ได้ในขณะนี้ (กรุณาตรวจสอบ GEMINI_API_KEY หรือเลือกโหมดสแกนพิกเซล OMR / ปุ่มจำลองกระดาษคำตอบ)",
            code: "AI_VISION_UNAVAILABLE",
          },
          { status: 503 }
        );
      }
      console.warn("Gemini vision returned empty, using simulation mode.");
      geminiResult = {
        detectedStudentNumber: 1,
        detectedStudentName: "ด.ช. กิตติศักดิ์ เจริญสุข",
        answers: Array.from({ length: questionCount }, (_, idx) => {
          const expected = answerKey[idx] !== undefined ? answerKey[idx] : idx % choiceCount;
          // จำลองการตอบถูก ~85%
          const isCorrect = idx % 5 !== 0;
          const detectedChoice = isCorrect ? expected : (expected + 1) % choiceCount;
          return {
            questionNumber: idx + 1,
            detectedChoice,
            choiceLabel: choiceLabels[detectedChoice] || "ก",
            confidence: 96,
            isFaint: idx === 3,
            isMultiple: false,
          };
        }),
        flaggedCount: 1,
        confidenceOverall: 94,
      };
    }

    // แมปผลลัพธ์พร้อมตรวจเทียบกับ Answer Key
    const processedQuestions = Array.from({ length: questionCount }, (_, idx) => {
      const qNum = idx + 1;
      const aiAns = geminiResult.answers.find(
        (a: any) => a.questionNumber === qNum || a.questionIndex === idx
      );

      // กฎ OMR-2A: หากระบุสัญญาณกาซ้ำ ให้คำตอบสำหรับคิดคะแนนเป็น -1 ไม่เลือกตัวเลือกอัตโนมัติ
      const isMultiple = Boolean(aiAns?.isMultiple || aiAns?.isMultipleMarked);
      const rawChoice = aiAns && typeof aiAns.detectedChoice === "number" ? aiAns.detectedChoice : -1;
      const detected = isMultiple ? -1 : rawChoice;
      const isCorrect =
        answerKey[idx] !== undefined && detected >= 0
          ? detected === answerKey[idx]
          : undefined;

      return {
        questionIndex: idx,
        questionNumber: qNum,
        detectedChoice: detected,
        choiceLabel: detected >= 0 ? (choiceLabels[detected] || "-") : "-",
        confidence: aiAns?.confidence || 92,
        isFaint: Boolean(aiAns?.isFaint),
        isMultipleMarked: isMultiple,
        isCorrect,
      };
    });

    const rawAnswers = processedQuestions.map((q) => q.detectedChoice);
    const totalCorrect = processedQuestions.filter((q) => q.isCorrect === true).length;
    const flaggedCount = processedQuestions.filter(
      (q) => q.isFaint || q.isMultipleMarked || q.detectedChoice === -1
    ).length;

    return NextResponse.json({
      success: true,
      engine: "gemini_vision",
      mode: "omr",
      detectedStudentNumber: geminiResult.detectedStudentNumber || 1,
      detectedStudentName: geminiResult.detectedStudentName || null,
      totalQuestions: questionCount,
      totalScore: totalCorrect,
      questions: processedQuestions,
      rawAnswers,
      flaggedCount,
      processingTimeMs: Date.now() - startTime,
    });
  } catch (err: any) {
    console.error("OMR Gemini Vision Error:", err);
    return NextResponse.json(
      { error: err?.message || "เกิดข้อผิดพลาดในการประมวลผลด้วย AI" },
      { status: 500 }
    );
  }
}
