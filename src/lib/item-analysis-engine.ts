// 📌 หน้าที่: เครื่องมือคำนวณสถิติวิเคราะห์ข้อสอบมาตรฐาน (Item Analysis & KR-20 Reliability Engine)
// คำนวณค่าความยากง่าย (p), ค่าอำนาจจำแนก (r) และค่าความเชื่อมั่นของแบบทดสอบ (Kuder-Richardson 20 / KR-20)
// พร้อมฟังก์ชันส่งออกรายงาน Excel ทางการสำหรับแนบ วPA และรายงานกลุ่มสาระการเรียนรู้

import ExcelJS from "exceljs";

export interface StudentExamRecord {
  id: string;
  number: number;
  name: string;
  answers: number[]; // 0=ก, 1=ข, 2=ค, 3=ง (-1=ไม่ได้ตอบ)
  totalScore: number;
}

export interface ItemStatistic {
  itemNo: number;
  highCorrect: number;  // RH: จำนวนคนตอบถูกในกลุ่มสูง
  lowCorrect: number;   // RL: จำนวนคนตอบถูกในกลุ่มต่ำ
  totalCorrect: number; // R: จำนวนคนตอบถูกทั้งหมด
  difficultyP: number;  // ค่า p (0.00 - 1.00)
  difficultyLabel: string;
  discriminationR: number; // ค่า r (-1.00 - 1.00)
  discriminationLabel: string;
  qualityBadge: "ดีมาก" | "ดี" | "พอใช้" | "ควรปรับปรุง";
}

export interface ExamAnalysisSummary {
  totalItems: number;
  totalStudents: number;
  groupSizeN: number; // ขนาดกลุ่มสูง/ต่ำ (27% rule)
  meanScore: number;
  standardDeviation: number;
  variance: number;
  minScore: number;
  maxScore: number;
  kr20Reliability: number;
  reliabilityLabel: string;
  items: ItemStatistic[];
}

/**
 * คำนวณค่าสถิติข้อสอบรายข้อและค่า KR-20 จากผลคะแนนของนักเรียน
 */
export function analyzeExamResults(
  students: StudentExamRecord[],
  answerKey: number[]
): ExamAnalysisSummary {
  const totalStudents = students.length;
  const totalItems = answerKey.length;

  if (totalStudents === 0 || totalItems === 0) {
    return {
      totalItems,
      totalStudents,
      groupSizeN: 0,
      meanScore: 0,
      standardDeviation: 0,
      variance: 0,
      minScore: 0,
      maxScore: 0,
      kr20Reliability: 0,
      reliabilityLabel: "ข้อมูลไม่เพียงพอ",
      items: [],
    };
  }

  // 1. คำนวณคะแนนรวมของนักเรียนแต่ละคน
  const scoredStudents = students.map((st) => {
    let score = 0;
    for (let i = 0; i < totalItems; i++) {
      if (st.answers[i] === answerKey[i]) {
        score++;
      }
    }
    return { ...st, totalScore: score };
  });

  // เรียงลำดับคะแนนจากมากไปน้อย
  scoredStudents.sort((a, b) => b.totalScore - a.totalScore);

  const scores = scoredStudents.map((s) => s.totalScore);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const sumScores = scores.reduce((a, b) => a + b, 0);
  const meanScore = Number((sumScores / totalStudents).toFixed(2));

  // Variance & S.D.
  const varianceNumerator = scores.reduce((acc, s) => acc + Math.pow(s - meanScore, 2), 0);
  const variance = Number((varianceNumerator / (totalStudents > 1 ? totalStudents - 1 : 1)).toFixed(2));
  const standardDeviation = Number(Math.sqrt(variance).toFixed(2));

  // 2. แบ่งกลุ่มสูงและกลุ่มต่ำ (เกณฑ์ 27% หรือ 50% กรณีคนน้อย)
  const groupSizeN = Math.max(1, Math.round(totalStudents * (totalStudents >= 20 ? 0.27 : 0.5)));
  const highGroup = scoredStudents.slice(0, groupSizeN);
  const lowGroup = scoredStudents.slice(totalStudents - groupSizeN);

  // 3. วิเคราะห์รายข้อ (Item Analysis)
  let sumPq = 0;
  const items: ItemStatistic[] = [];

  for (let i = 0; i < totalItems; i++) {
    const key = answerKey[i];

    // นับจำนวนคนตอบถูกในกลุ่มสูงและต่ำ
    const rh = highGroup.filter((st) => st.answers[i] === key).length;
    const rl = lowGroup.filter((st) => st.answers[i] === key).length;
    const totalCorrect = scoredStudents.filter((st) => st.answers[i] === key).length;

    // ความยากง่าย p = (RH + RL) / (2 * N)
    const p = Number(((rh + rl) / (2 * groupSizeN)).toFixed(2));
    const q = 1 - p;
    sumPq += p * q;

    // อำนาจจำแนก r = (RH - RL) / N
    const r = Number(((rh - rl) / groupSizeN).toFixed(2));

    // แปลผลความยากง่าย
    let diffLabel = "ยากพอเหมาะ";
    if (p > 0.8) diffLabel = "ค่อนข้างง่าย";
    else if (p < 0.2) diffLabel = "ค่อนข้างยาก";

    // แปลผลอำนาจจำแนก
    let discLabel = "อำนาจจำแนกดีมาก";
    let badge: "ดีมาก" | "ดี" | "พอใช้" | "ควรปรับปรุง" = "ดีมาก";

    if (r >= 0.4) {
      discLabel = "อำนาจจำแนกดีมาก";
      badge = "ดีมาก";
    } else if (r >= 0.3) {
      discLabel = "อำนาจจำแนกดี";
      badge = "ดี";
    } else if (r >= 0.2) {
      discLabel = "พอใช้ได้";
      badge = "พอใช้";
    } else {
      discLabel = "ควรปรับปรุง";
      badge = "ควรปรับปรุง";
    }

    items.push({
      itemNo: i + 1,
      highCorrect: rh,
      lowCorrect: rl,
      totalCorrect,
      difficultyP: p,
      difficultyLabel: diffLabel,
      discriminationR: r,
      discriminationLabel: discLabel,
      qualityBadge: badge,
    });
  }

  // 4. คำนวณ KR-20 = [k / (k - 1)] * [1 - (sum(p * q) / s^2)]
  let kr20 = 0;
  if (totalItems > 1 && variance > 0) {
    const factor = totalItems / (totalItems - 1);
    const bracket = 1 - (sumPq / variance);
    kr20 = Math.max(0, Math.min(1, Number((factor * bracket).toFixed(2))));
  }

  let relLabel = "ความเชื่อมั่นสูงมาก (เครื่องมือมีคุณภาพยอดเยี่ยม)";
  if (kr20 >= 0.8) relLabel = "ความเชื่อมั่นสูงมาก (พร้อมใช้วัดผลมาตรฐาน)";
  else if (kr20 >= 0.7) relLabel = "ความเชื่อมั่นสูง (ใช้ได้ดี)";
  else if (kr20 >= 0.5) relLabel = "ความเชื่อมั่นปานกลาง (พอใช้ได้)";
  else relLabel = "ความเชื่อมั่นต่ำ (ควรปรับปรุงข้อสอบ)";

  return {
    totalItems,
    totalStudents,
    groupSizeN,
    meanScore,
    standardDeviation,
    variance,
    minScore,
    maxScore,
    kr20Reliability: kr20,
    reliabilityLabel: relLabel,
    items,
  };
}

/**
 * ส่งออกรายงานการวิเคราะห์ข้อสอบทางการเป็นไฟล์ Excel (.xlsx) ตามมาตรฐานการวัดและประเมินผลทางการศึกษา
 */
export async function exportItemAnalysisExcel(options: {
  schoolName?: string;
  subjectName: string;
  roomName: string;
  examTitle: string;
  teacherName?: string;
  analysis: ExamAnalysisSummary;
  students: StudentExamRecord[];
  answerKey: number[];
}): Promise<void> {
  const {
    schoolName = "โรงเรียนสังกัดสถานศึกษาขั้นพื้นฐาน",
    subjectName,
    roomName,
    examTitle,
    teacherName = "คุณครูผู้สอน",
    analysis,
    students,
    answerKey,
  } = options;

  const wb = new ExcelJS.Workbook();
  wb.creator = "ClassPlus Academic Engine";
  wb.created = new Date();

  // แผ่นงานที่ 1: รายงานวิเคราะห์รายข้อ (Item Analysis & KR-20)
  const ws1 = wb.addWorksheet("วิเคราะห์รายข้อ (p, r, KR-20)");
  ws1.views = [{ showGridLines: true }];

  // Column widths
  ws1.columns = [
    { width: 8 },  // ข้อที่
    { width: 14 }, // กลุ่มสูง (RH)
    { width: 14 }, // กลุ่มต่ำ (RL)
    { width: 14 }, // ตอบถูกรวม (R)
    { width: 16 }, // ความยากง่าย (p)
    { width: 18 }, // แปลผลความยาก
    { width: 16 }, // อำนาจจำแนก (r)
    { width: 18 }, // แปลผลอำนาจจำแนก
    { width: 16 }, // การประเมินคุณภาพ
  ];

  // Header
  ws1.mergeCells("A1:I1");
  const titleCell = ws1.getCell("A1");
  titleCell.value = schoolName;
  titleCell.font = { name: "TH Sarabun New", size: 16, bold: true, color: { argb: "FF0F172A" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  ws1.mergeCells("A2:I2");
  const subCell = ws1.getCell("A2");
  subCell.value = `รายงานผลการวิเคราะห์คุณภาพข้อสอบและค่าความเชื่อมั่น KR-20: ${examTitle}`;
  subCell.font = { name: "TH Sarabun New", size: 14, bold: true, color: { argb: "FF1E3A8A" } };
  subCell.alignment = { horizontal: "center", vertical: "middle" };

  ws1.mergeCells("A3:I3");
  const metaCell = ws1.getCell("A3");
  metaCell.value = `วิชา: ${subjectName} | ระดับชั้น: ${roomName} | จำนวนนักเรียน: ${analysis.totalStudents} คน | จำนวนข้อ: ${analysis.totalItems} ข้อ | ครูผู้สอน: ${teacherName}`;
  metaCell.font = { name: "TH Sarabun New", size: 12, italic: true };
  metaCell.alignment = { horizontal: "center", vertical: "middle" };

  // Summary KPI Row
  ws1.addRow([]);
  const kpiRow = ws1.addRow([
    `ค่าเฉลี่ย (Mean): ${analysis.meanScore}`,
    "",
    `ส่วนเบี่ยงเบน (S.D.): ${analysis.standardDeviation}`,
    "",
    `คะแนนสูงสุด: ${analysis.maxScore}`,
    `คะแนนต่ำสุด: ${analysis.minScore}`,
    "",
    `ความเชื่อมั่น KR-20: ${analysis.kr20Reliability}`,
    analysis.reliabilityLabel,
  ]);
  kpiRow.font = { name: "TH Sarabun New", size: 11, bold: true };
  ws1.mergeCells(`A5:B5`);
  ws1.mergeCells(`C5:D5`);
  ws1.mergeCells(`H5:I5`);

  ws1.addRow([]);

  // Table Headers
  const headerRow = ws1.addRow([
    "ข้อที่",
    "กลุ่มสูง (RH)",
    "กลุ่มต่ำ (RL)",
    "ตอบถูกรวม (R)",
    "ความยากง่าย (p)",
    "แปลผลความยาก",
    "อำนาจจำแนก (r)",
    "แปลผลอำนาจจำแนก",
    "คุณภาพข้อสอบ",
  ]);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.font = { name: "TH Sarabun New", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // Table Data
  analysis.items.forEach((it, idx) => {
    const r = ws1.addRow([
      it.itemNo,
      it.highCorrect,
      it.lowCorrect,
      it.totalCorrect,
      it.difficultyP.toFixed(2),
      it.difficultyLabel,
      it.discriminationR.toFixed(2),
      it.discriminationLabel,
      it.qualityBadge,
    ]);
    r.height = 22;
    const isEven = idx % 2 === 1;
    r.eachCell((cell, colNum) => {
      cell.font = { name: "TH Sarabun New", size: 12 };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      if (isEven) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
      if (colNum === 9) {
        cell.font = { name: "TH Sarabun New", size: 12, bold: true };
        if (it.qualityBadge === "ดีมาก") {
          cell.font = { ...cell.font, color: { argb: "FF047857" } };
        } else if (it.qualityBadge === "ควรปรับปรุง") {
          cell.font = { ...cell.font, color: { argb: "FFE11D48" } };
        }
      }
    });
  });

  // Signatures block
  ws1.addRow([]);
  ws1.addRow([]);
  const sigRow1 = ws1.addRow(["", "", "", "", "ลงชื่อ..................................................ครูผู้สอน", "", "", ""]);
  sigRow1.font = { name: "TH Sarabun New", size: 12, bold: true };
  const sigRow2 = ws1.addRow(["", "", "", "", `( ${teacherName} )`, "", "", ""]);
  sigRow2.font = { name: "TH Sarabun New", size: 12 };
  const sigRow3 = ws1.addRow(["", "", "", "", "ตำแหน่ง ครูผู้ช่วย / ครู คศ.1", "", "", ""]);
  sigRow3.font = { name: "TH Sarabun New", size: 11, italic: true };

  // Write workbook and download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `รายงานวิเคราะห์ข้อสอบ_KR20_${subjectName}_${roomName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
