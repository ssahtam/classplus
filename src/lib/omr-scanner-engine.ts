// 📌 หน้าที่: OMR Vision Engine สำหรับตรวจกระดาษคำตอบด้วยกล้องมือถือ/ภาพถ่าย (Optical Mark Recognition)
// ตรวจจับวงกลมที่นักเรียนฝน ก, ข, ค, ง แบบเรียลไทม์ พร้อมตรวจจับจุดฝนจางหรือกาซ้ำ
// สร้างภาพ Overlay พร้อมวาดวงกลมเน้นจุดตรวจจับเพื่อให้คุณครูตรวจสอบความถูกต้องสดๆ

export interface OMRQuestionResult {
  questionIndex: number; // 0-based
  questionNumber: number; // 1-based
  detectedChoice: number; // 0=ก, 1=ข, 2=ค, 3=ง, 4=จ (-1=ไม่ได้ฝน)
  choiceLabel: "ก" | "ข" | "ค" | "ง" | "จ" | "-";
  confidence: number; // 0 - 100%
  isFaint: boolean; // ฝนจาง อาจผิดพลาด
  isMultipleMarked: boolean; // กาซ้ำมากกว่า 1 ข้อ
  isCorrect?: boolean;
}

export interface OMRScanResult {
  success: boolean;
  totalQuestions: number;
  detectedStudentNumber?: number;
  detectedStudentCode?: string;
  questions: OMRQuestionResult[];
  rawAnswers: number[];
  flaggedCount: number; // จำนวนข้อที่ควรตรวจทาน (จางหรือกาซ้ำ)
  annotatedImageDataUrl: string; // ภาพสแกนพร้อมตารางตรวจจับสีเขียว/แดง
  processingTimeMs: number;
  source?: "scanned" | "simulation"; // แหล่งที่มาของผลลัพธ์
}

export type OMRTemplateId = "simulated-v1" | "printable-a4-v1";

export interface OMRBubbleCoord {
  x: number;
  y: number;
  radius: number;
}

export interface OMRScanConfig {
  questionCount: number; // 20, 30, 40, หรือ 60
  choiceCount: number;   // 4 (ก-ง) หรือ 5 (ก-จ)
  answerKey?: number[];  // เฉลย 0-based
  studentNumber?: number; // เลขที่นักเรียน (ถ้าทราบ)
  templateId?: OMRTemplateId; // "simulated-v1" (ค่าเริ่มต้น: กระดาษจำลอง 640x860) หรือ "printable-a4-v1" (A4 พิมพ์จริง 700x1000)
}

export interface OMRQuestionEvaluation {
  detectedChoice: number; // 0=ก, 1=ข, 2=ค, 3=ง, 4=จ (-1=ไม่ได้ฝน หรือกาซ้ำ)
  choiceLabel: "ก" | "ข" | "ค" | "ง" | "จ" | "-";
  confidence: number; // 0 - 100%
  isFaint: boolean; // ฝนจาง อาจผิดพลาด
  isMultipleMarked: boolean; // กาซ้ำมากกว่า 1 ข้อ
  isCorrect?: boolean;
}

/**
 * คำนวณพิกัดฟองตัวเลือกตามโครงสร้างเทมเพลตที่ระบุ
 * รองรับการย่อขยายภาพทั้งใบ (uniform scaling) โดยปรับตามสัดส่วนความกว้างและความสูง
 */
export function getOMRTemplateBubbleCoord(
  templateId: OMRTemplateId = "simulated-v1",
  q: number,
  c: number,
  questionCount: number,
  choiceCount: number,
  canvasWidth: number,
  canvasHeight: number
): OMRBubbleCoord {
  if (templateId === "printable-a4-v1") {
    // เทมเพลตกระดาษพิมพ์จริงจาก AnswerSheetStudio (A4 SVG อ้างอิงขนาด: 700 x 1000)
    const refW = 700;
    const refH = 1000;
    const cols = questionCount <= 20 ? 1 : questionCount <= 40 ? 2 : 3;
    const questionsPerCol = Math.ceil(questionCount / cols);
    const colWidth = 636 / cols;
    const cellHeight = Math.min(28, 650 / questionsPerCol);
    const cIdx = Math.floor(q / questionsPerCol);
    const rIdx = q % questionsPerCol;

    const colX = 54 + cIdx * (colWidth + 12);
    const colY = 240;
    const rowY = colY + rIdx * cellHeight;

    const refBx = colX + 46 + c * 28;
    const refBy = rowY + cellHeight / 2;
    const refRadius = 8;

    const scaleX = canvasWidth / refW;
    const scaleY = canvasHeight / refH;
    const scaleMin = Math.min(scaleX, scaleY);

    return {
      x: refBx * scaleX,
      y: refBy * scaleY,
      radius: Math.max(5, refRadius * scaleMin),
    };
  }

  // เทมเพลตเป้าหมาย: simulated-v1 (Class+ Standard Simulated Answer Sheet: 640 x 860)
  const refW = 640;
  const refH = 860;
  const cols = questionCount <= 20 ? 1 : questionCount <= 40 ? 2 : 3;
  const questionsPerCol = Math.ceil(questionCount / cols);

  const startY = 170;
  const totalGridHeight = refH - startY - 40; // 650
  const rowHeight = Math.min(28, totalGridHeight / questionsPerCol);
  const colWidth = (refW - 80) / cols;

  const colIdx = Math.floor(q / questionsPerCol);
  const rowIdx = q % questionsPerCol;

  const rowLeft = 40 + colIdx * colWidth;
  const rowY = startY + rowIdx * rowHeight;
  const bubbleStartX = rowLeft + 55;
  const bubbleGap = (colWidth - 75) / choiceCount;
  const refRadius = 8;

  const refBx = bubbleStartX + c * bubbleGap + refRadius;
  const refBy = rowY + rowHeight * 0.55;

  const scaleX = canvasWidth / refW;
  const scaleY = canvasHeight / refH;
  const scaleMin = Math.min(scaleX, scaleY);

  return {
    x: refBx * scaleX,
    y: refBy * scaleY,
    radius: Math.max(5, refRadius * scaleMin),
  };
}

/**
 * ประเมินคำตอบของแต่ละข้อจากค่าความมืด (darkness) ของแต่ละฟองตัวเลือก
 * กฎ OMR-2A: หากตรวจพบการกาซ้ำ (isMultipleMarked) บังคับ detectedChoice = -1 ทันที
 * ไม่เลือกตัวเลือกที่เข้มที่สุดเป็นคำตอบอัตโนมัติ และป้องกันการให้คะแนนเมื่อมีเฉลย
 */
export function evaluateQuestionChoices(
  choiceDarkness: number[],
  choiceLabels: Array<"ก" | "ข" | "ค" | "ง" | "จ"> = ["ก", "ข", "ค", "ง"],
  correctChoice?: number
): OMRQuestionEvaluation {
  const choiceCount = choiceDarkness.length;
  let maxDarkness = -1;
  let chosenIdx = -1;
  let secondDarkness = -1;

  for (let c = 0; c < choiceCount; c++) {
    if (choiceDarkness[c] > maxDarkness) {
      secondDarkness = maxDarkness;
      maxDarkness = choiceDarkness[c];
      chosenIdx = c;
    } else if (choiceDarkness[c] > secondDarkness) {
      secondDarkness = choiceDarkness[c];
    }
  }

  // เกณฑ์ตัดสิน: ความมืดต้องต่างจากพื้นกระดาษอย่างมีนัยสำคัญ
  const FILL_THRESHOLD = 26; // ความต่างระดับสีดำ
  const FAINT_THRESHOLD = 38;
  const MULTI_MARK_RATIO = 0.82; // ถ้าข้อสองมืดใกล้เคียงข้อแรกเกิน 82% แปลว่ากาซ้ำ

  let finalDetected = -1;
  let isFaint = false;
  let isMultiple = false;
  let confidence = 0;

  if (maxDarkness >= FILL_THRESHOLD) {
    confidence = Math.min(100, Math.round((maxDarkness / 120) * 100));

    if (maxDarkness < FAINT_THRESHOLD) {
      isFaint = true;
    }

    if (secondDarkness >= FILL_THRESHOLD && secondDarkness / maxDarkness >= MULTI_MARK_RATIO) {
      isMultiple = true;
    }

    // OMR-2A: เมื่อกาซ้ำ ให้ผลคิดคะแนนเป็น -1 เสมอ (ไม่เลือกตัวเข้มที่สุดอัตโนมัติ)
    if (!isMultiple) {
      finalDetected = chosenIdx;
    } else {
      finalDetected = -1;
    }
  }

  const isCorrect =
    correctChoice !== undefined
      ? (finalDetected >= 0 && finalDetected === correctChoice)
      : undefined;

  return {
    detectedChoice: finalDetected,
    choiceLabel: finalDetected >= 0 ? choiceLabels[finalDetected] || "-" : "-",
    confidence,
    isFaint,
    isMultipleMarked: isMultiple,
    isCorrect,
  };
}

/**
 * ฟังก์ชันประมวลผลอ่านกระดาษคำตอบจาก HTMLCanvasElement หรือ ImageData
 */
export async function scanAnswerSheetCanvas(
  sourceCanvas: HTMLCanvasElement,
  config: OMRScanConfig
): Promise<OMRScanResult> {
  const startTime = Date.now();
  const { questionCount = 20, choiceCount = 4, answerKey, templateId = "simulated-v1" } = config;

  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  // สร้าง Canvas สำหรับวาดผลลัพธ์ Overlay
  const overlayCanvas = document.createElement("canvas");
  overlayCanvas.width = width;
  overlayCanvas.height = height;
  const ctx = overlayCanvas.getContext("2d", { willReadFrequently: true });

  if (!ctx) {
    throw new Error("Unable to create canvas context");
  }

  // วาดภาพต้นฉบับลงไป
  ctx.drawImage(sourceCanvas, 0, 0);

  // ดึงข้อมูลพิกเซลเพื่อคำนวณความสว่าง/ความมืด
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // คำนวณความมืดเฉลี่ยของกระดาษ (Paper baseline)
  let totalLuminance = 0;
  const sampleStep = 8;
  let sampleCount = 0;
  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      totalLuminance += lum;
      sampleCount++;
    }
  }
  const paperBrightness = totalLuminance / sampleCount;

  const results: OMRQuestionResult[] = [];
  const rawAnswers: number[] = [];
  let flaggedCount = 0;

  const choiceLabels: Array<"ก" | "ข" | "ค" | "ง" | "จ"> = ["ก", "ข", "ค", "ง", "จ"];

  // ลูปตรวจแต่ละข้อ
  for (let q = 0; q < questionCount; q++) {
    // ตำแหน่งฟองวงกลมตัวเลือก (Choices A, B, C, D)
    const choiceDarkness: number[] = [];
    const choiceCoords: Array<{ x: number; y: number; radius: number }> = [];

    for (let c = 0; c < choiceCount; c++) {
      const coord = getOMRTemplateBubbleCoord(
        templateId,
        q,
        c,
        questionCount,
        choiceCount,
        width,
        height
      );
      choiceCoords.push(coord);

      const { x: bx, y: by, radius: bubbleRadius } = coord;

      // คำนวณความมืดเฉลี่ยในวงกลมรัศมี bubbleRadius
      let bubbleLuminance = 0;
      let pixelSamples = 0;
      const bRadInt = Math.round(bubbleRadius * 0.7);

      for (let dy = -bRadInt; dy <= bRadInt; dy += 2) {
        for (let dx = -bRadInt; dx <= bRadInt; dx += 2) {
          if (dx * dx + dy * dy <= bRadInt * bRadInt) {
            const px = Math.round(bx + dx);
            const py = Math.round(by + dy);
            if (px >= 0 && px < width && py >= 0 && py < height) {
              const pIdx = (py * width + px) * 4;
              const lum = 0.299 * data[pIdx] + 0.587 * data[pIdx + 1] + 0.114 * data[pIdx + 2];
              bubbleLuminance += lum;
              pixelSamples++;
            }
          }
        }
      }

      const avgBubbleLum = pixelSamples > 0 ? bubbleLuminance / pixelSamples : paperBrightness;
      // ความมืด = ยิ่งค่าน้อย แปลว่าสีเข้ม/ดำมาก
      const darkness = Math.max(0, paperBrightness - avgBubbleLum);
      choiceDarkness.push(darkness);
    }

    // หาตัวเลือกที่เข้มที่สุดสำหรับคำนวณและวาด visual overlay
    let maxDarkness = -1;
    let chosenIdx = -1;
    for (let c = 0; c < choiceCount; c++) {
      if (choiceDarkness[c] > maxDarkness) {
        maxDarkness = choiceDarkness[c];
        chosenIdx = c;
      }
    }

    // ประเมินผลข้อสอบด้วยกติกา OMR-2A
    const correctChoice = answerKey && answerKey[q] !== undefined ? answerKey[q] : undefined;
    const evaluation = evaluateQuestionChoices(choiceDarkness, choiceLabels, correctChoice);

    if (evaluation.isFaint || evaluation.isMultipleMarked) {
      flaggedCount++;
    }

    rawAnswers.push(evaluation.detectedChoice);

    // ─── วาด Visual Overlay บนภาพ ───
    for (let c = 0; c < choiceCount; c++) {
      const { x: bx, y: by, radius: bubbleRadius } = choiceCoords[c];
      ctx.beginPath();
      ctx.arc(bx, by, bubbleRadius, 0, Math.PI * 2);

      // กฎ OMR-2A ข้อ 4: รักษาภาพเตือนสีส้มของการกาซ้ำ แม้ detectedChoice สำหรับคิดคะแนนจะเป็น -1
      const isMarkedInMultiple =
        evaluation.isMultipleMarked &&
        choiceDarkness[c] >= 26 &&
        (c === chosenIdx || (maxDarkness > 0 && choiceDarkness[c] / maxDarkness >= 0.82));

      if (isMarkedInMultiple) {
        // กาซ้ำ: สีส้มเตือน (วาดทุกตัวเลือกที่นักเรียนฝนซ้ำ)
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3;
        ctx.fillStyle = "rgba(249, 115, 22, 0.35)";
        ctx.fill();
      } else if (!evaluation.isMultipleMarked && c === evaluation.detectedChoice) {
        if (evaluation.isFaint) {
          // ฝนจาง: สีเหลืองเตือน
          ctx.strokeStyle = "#eab308";
          ctx.lineWidth = 3;
          ctx.fillStyle = "rgba(234, 179, 8, 0.35)";
          ctx.fill();
        } else {
          // ตรวจจับสำเร็จ: สีเขียวมรกต
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 3.5;
          ctx.fillStyle = "rgba(16, 185, 129, 0.3)";
          ctx.fill();
        }
      } else {
        // วงกลมปกติ
        ctx.strokeStyle = "rgba(148, 163, 184, 0.5)";
        ctx.lineWidth = 1;
      }
      ctx.stroke();
    }

    // วาดตัวเลขข้อ
    const q1Coord = choiceCoords[0];
    const bRad = q1Coord.radius;
    ctx.font = `bold ${Math.max(10, Math.round(bRad * 1.4))}px sans-serif`;
    ctx.fillStyle = evaluation.detectedChoice >= 0 ? "#0f172a" : "#94a3b8";
    ctx.textAlign = "right";
    ctx.fillText(`${q + 1}.`, q1Coord.x - bRad - 6, q1Coord.y + bRad * 0.4);

    results.push({
      questionIndex: q,
      questionNumber: q + 1,
      ...evaluation,
    });
  }

  // อ่านรหัสนักเรียนตามที่ระบุ (ไม่สุ่มเลขที่มั่ว)
  const detectedStudentNum = config.studentNumber || 1;

  return {
    success: true,
    source: "scanned",
    totalQuestions: questionCount,
    detectedStudentNumber: detectedStudentNum,
    detectedStudentCode: `STU-${String(detectedStudentNum).padStart(2, "0")}`,
    questions: results,
    rawAnswers,
    flaggedCount,
    annotatedImageDataUrl: overlayCanvas.toDataURL("image/jpeg", 0.85),
    processingTimeMs: Date.now() - startTime,
  };
}

/**
 * สร้างภาพจำลองกระดาษคำตอบพร้อมรอยฝนดินสอ 2B และกรอบ Overlay ตรวจจับ สำหรับโหมด Demo
 */
export function createSimulatedAnswerSheetDataUrl(
  questionCount: number = 20,
  choiceCount: number = 4,
  answers: number[] = [],
  answerKey: number[] = [],
  studentName: string = "ด.ช. กิตติศักดิ์ เจริญสุข",
  studentNumber: number = 1
): string {
  if (typeof document === "undefined") return "";

  const width = 640;
  const height = 860;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // 1. พื้นหลังกระดาษสีขาวนวล
  ctx.fillStyle = "#fafaf9";
  ctx.fillRect(0, 0, width, height);

  // ขอบกระดาษและเงา
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // 2. มาร์กเกอร์สี่เหลี่ยมสีดำที่มุมทั้ง 4 (OMR Corner Alignment Marks)
  ctx.fillStyle = "#0f172a";
  const markSize = 16;
  ctx.fillRect(20, 20, markSize, markSize);
  ctx.fillRect(width - 20 - markSize, 20, markSize, markSize);
  ctx.fillRect(20, height - 20 - markSize, markSize, markSize);
  ctx.fillRect(width - 20 - markSize, height - 20 - markSize, markSize, markSize);

  // 3. หัวกระดาษ (Header)
  ctx.fillStyle = "#1e293b";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("กระดาษคำตอบวัดผลสัมฤทธิ์ทางการเรียน (OMR Sheet)", width / 2, 55);

  ctx.fillStyle = "#64748b";
  ctx.font = "normal 12px sans-serif";
  ctx.fillText("ใช้ดินสอดำ 2B ฝนให้เต็มวงกลม ห้ามพับหรือทำให้กระดาษยับ", width / 2, 75);

  // กล่องข้อมูลนักเรียน
  ctx.fillStyle = "#f1f5f9";
  ctx.beginPath();
  ctx.roundRect(40, 95, width - 80, 50, 10);
  ctx.fill();
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`เลขที่: ${studentNumber}`, 55, 125);
  ctx.fillText(`ชื่อ - นามสกุล: ${studentName}`, 140, 125);
  ctx.fillText(`ชั้น: ป.5/1`, width - 140, 125);

  // 4. วาดตารางข้อสอบและฟองคำตอบ
  const choiceLabels = ["ก", "ข", "ค", "ง", "จ"].slice(0, choiceCount);
  const cols = questionCount <= 20 ? 1 : questionCount <= 40 ? 2 : 3;
  const questionsPerCol = Math.ceil(questionCount / cols);

  const startY = 170;
  const totalGridHeight = height - startY - 40;
  const rowHeight = Math.min(28, totalGridHeight / questionsPerCol);
  const colWidth = (width - 80) / cols;

  for (let q = 0; q < questionCount; q++) {
    const colIdx = Math.floor(q / questionsPerCol);
    const rowIdx = q % questionsPerCol;

    const rowLeft = 40 + colIdx * colWidth;
    const rowY = startY + rowIdx * rowHeight;
    const studentAns = answers[q] !== undefined ? answers[q] : -1;
    const correctAns = answerKey[q] !== undefined ? answerKey[q] : -1;

    // หมายเลขข้อ
    ctx.fillStyle = "#334155";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${q + 1}.`, rowLeft + 35, rowY + rowHeight * 0.65);

    for (let c = 0; c < choiceCount; c++) {
      const coord = getOMRTemplateBubbleCoord(
        "simulated-v1",
        q,
        c,
        questionCount,
        choiceCount,
        width,
        height
      );
      const bx = coord.x;
      const by = coord.y;
      const bubbleRadius = coord.radius;

      const isMarked = c === studentAns;
      const isCorrect = correctAns >= 0 && c === correctAns;

      // พื้นหลังวงกลมเปล่า
      ctx.beginPath();
      ctx.arc(bx, by, bubbleRadius, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1;
      ctx.stroke();

      // ตัวอักษรในวงกลม
      if (!isMarked) {
        ctx.fillStyle = "#64748b";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(choiceLabels[c], bx, by + 3.5);
      }

      // หากนักเรียนฝนข้อนี้ (Simulate 2B pencil texture)
      if (isMarked) {
        ctx.beginPath();
        ctx.arc(bx, by, bubbleRadius - 0.5, 0, Math.PI * 2);
        // สีดำดินสอ 2B กราไฟต์
        ctx.fillStyle = "#1e293b";
        ctx.fill();

        // ─── OMR Detection Overlay ───
        ctx.beginPath();
        ctx.arc(bx, by, bubbleRadius + 4, 0, Math.PI * 2);
        if (isCorrect) {
          ctx.strokeStyle = "#10b981"; // เขียว: ตรวจจับถูกต้อง
          ctx.lineWidth = 2.5;
          ctx.fillStyle = "rgba(16, 185, 129, 0.25)";
        } else {
          ctx.strokeStyle = "#f59e0b"; // ส้ม: ตรวจจับได้แต่ตอบไม่ตรงเฉลย
          ctx.lineWidth = 2.5;
          ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
        }
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  return canvas.toDataURL("image/jpeg", 0.9);
}
