// 📌 หน้าที่: ส่งออกรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.5) ในรูปแบบ Microsoft Excel / CSV มาตรฐานหลักสูตรแกนกลาง

export interface PP5Assignment {
  id: string;
  title: string;
  category: "homework" | "quiz" | "project" | "midterm" | "final" | "behavior";
  maxScore: number;
  weight: number;
}

export interface PP5Student {
  id: string;
  number: number;
  name: string;
  scores: Record<string, number | null>; // assignmentId -> score
}

export interface PP5ExportOptions {
  schoolName?: string;
  educationalServiceArea?: string;
  roomName: string;
  subjectName: string;
  teacherName?: string;
  academicHeadName?: string;
  directorName?: string;
  coHomeroomTeacherName?: string;
  customSignatureName?: string;
  customSignaturePosition?: string;
  academicYear: string;
  term: string;
  assignments: PP5Assignment[];
  students: PP5Student[];
}

import { evaluateAcademicGrade, safeNumber, safeDivision, exactRound } from '@/lib/omegaSecurity';

/** คำนวณเกรด 8 ระดับตามเกณฑ์มาตรฐานระดับชาติ (Omega Invariant #1: Numerical Exactness) */
export function calculateGrade(totalScore: number): {
  grade: string;
  gpa: number;
  label: string;
  passed: boolean;
  colorClass: string;
} {
  const result = evaluateAcademicGrade(totalScore);
  const colorMap: Record<string, string> = {
    "4.0": "text-emerald-700 bg-emerald-50",
    "3.5": "text-emerald-600 bg-emerald-50",
    "3.0": "text-teal-600 bg-teal-50",
    "2.5": "text-cyan-600 bg-cyan-50",
    "2.0": "text-amber-600 bg-amber-50",
    "1.5": "text-orange-600 bg-orange-50",
    "1.0": "text-amber-700 bg-amber-50",
    "0": "text-rose-600 bg-rose-50",
  };

  return {
    ...result,
    colorClass: colorMap[result.grade] || "text-rose-600 bg-rose-50"
  };
}

/** คำนวณคะแนนรวม 100% จากสัดส่วนน้ำหนัก (Omega Invariant #1: Overflow & Float Drift Proof) */
export function calculateTotalScore(
  studentScores: Record<string, number | null>,
  assignments: PP5Assignment[]
): number {
  if (!Array.isArray(assignments) || assignments.length === 0) return 0;
  const totalWeight = assignments.reduce((sum, a) => sum + safeNumber(a.weight, 0), 0);
  if (totalWeight <= 0) return 0;

  let earnedWeighted = 0;
  assignments.forEach((a) => {
    const raw = studentScores?.[a.id];
    if (raw !== null && raw !== undefined && a.maxScore > 0) {
      const validScore = safeNumber(raw, 0, 0, a.maxScore);
      earnedWeighted += safeDivision(validScore, a.maxScore, 0) * safeNumber(a.weight, 0);
    }
  });

  // Normalise to 100% scale with exact rounding
  const normalized = safeDivision(earnedWeighted, totalWeight, 0) * 100;
  return safeNumber(exactRound(normalized, 2), 0, 0, 100);
}

/** ส่งออกไฟล์ Excel (.xls HTML table) พร้อมจัดหน้า ปพ.5 สวยงาม */
export function exportPP5ToExcel(options: PP5ExportOptions) {
  const {
    schoolName = "โรงเรียนสังกัดการศึกษาขั้นพื้นฐาน",
    educationalServiceArea = "",
    roomName,
    subjectName,
    teacherName = "คุณครูผู้สอน",
    academicHeadName = "",
    directorName = "",
    coHomeroomTeacherName = "",
    customSignatureName = "",
    customSignaturePosition = "",
    academicYear,
    term,
    assignments,
    students,
  } = options;

  // คำนวณคะแนนและเกรดนักเรียนทุกคน
  const studentResults = students.map((s) => {
    const total = calculateTotalScore(s.scores, assignments);
    const gradeInfo = calculateGrade(total);
    return {
      student: s,
      total,
      gradeInfo,
    };
  });

  // สถิติ
  const totals = studentResults.map((r) => r.total);
  const count = totals.length;
  const mean = count > 0 ? totals.reduce((a, b) => a + b, 0) / count : 0;
  const max = count > 0 ? Math.max(...totals) : 0;
  const min = count > 0 ? Math.min(...totals) : 0;
  const variance =
    count > 1 ? totals.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (count - 1) : 0;
  const sd = Math.sqrt(variance);

  // แจกแจงเกรด
  const gradeDistribution: Record<string, number> = {
    "4.0": 0, "3.5": 0, "3.0": 0, "2.5": 0,
    "2.0": 0, "1.5": 0, "1.0": 0, "0": 0,
  };
  studentResults.forEach((r) => {
    gradeDistribution[r.gradeInfo.grade] = (gradeDistribution[r.gradeInfo.grade] || 0) + 1;
  });

  // สร้าง HTML Table สำเร็จรูปสำหรับ Microsoft Excel
  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
      <style>
        body { font-family: 'Sarabun', 'TH Sarabun New', 'Angsana New', sans-serif; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
        th, td { border: 1px solid #333333; padding: 6px 10px; font-size: 13px; text-align: center; }
        th { background-color: #f1f5f9; font-weight: bold; }
        .header-title { font-size: 18px; font-weight: bold; border: none; text-align: center; }
        .header-sub { font-size: 14px; border: none; text-align: center; }
        .text-left { text-align: left; }
        .text-right { text-align: right; }
        .highlight { background-color: #fef3c7; font-weight: bold; }
        .grade-pass { color: #047857; font-weight: bold; }
        .grade-fail { color: #b91c1c; font-weight: bold; }
        .stat-box { background-color: #f8fafc; font-weight: bold; }
        .no-border { border: none; }
      </style>
    </head>
    <body>
      <!-- ─── ส่วนหัวแบบ ปพ.5 ─── -->
      <table>
        <tr>
          <td colspan="${assignments.length + 6}" class="header-title">แบบรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)</td>
        </tr>
        <tr>
          <td colspan="${assignments.length + 6}" class="header-sub">
            <b>${schoolName}</b>${educationalServiceArea ? ` • สังกัด ${educationalServiceArea}` : ""}
          </td>
        </tr>
        <tr>
          <td colspan="${assignments.length + 6}" class="header-sub">
            รายวิชา: <b>${subjectName}</b> &nbsp;&nbsp;|&nbsp;&nbsp; ชั้น/ห้อง: <b>${roomName}</b> &nbsp;&nbsp;|&nbsp;&nbsp; ภาคเรียนที่: <b>${term}</b> &nbsp;&nbsp;|&nbsp;&nbsp; ปีการศึกษา: <b>${academicYear}</b>
          </td>
        </tr>
        <tr>
          <td colspan="${assignments.length + 6}" class="no-border" style="height: 10px;"></td>
        </tr>
      </table>

      <!-- ─── ตารางคะแนนนักเรียนรายชิ้นงาน ─── -->
      <table>
        <thead>
          <tr>
            <th rowspan="2" style="width: 45px;">ลำดับ</th>
            <th rowspan="2" style="width: 55px;">เลขที่</th>
            <th rowspan="2" style="width: 180px;">ชื่อ - สกุล</th>
            <th colspan="${assignments.length}">คะแนนเก็บระหว่างภาค / สอบย่อย / กิจกรรม</th>
            <th rowspan="2" class="highlight" style="width: 75px;">รวม 100%</th>
            <th rowspan="2" style="width: 60px;">เกรด</th>
            <th rowspan="2" style="width: 80px;">ผลการประเมิน</th>
          </tr>
          <tr>
            ${assignments
              .map(
                (a) => `
              <th>
                <div>${a.title}</div>
                <div style="font-size: 11px; color: #475569;">(${a.maxScore} คะแนน) [${a.weight}%]</div>
              </th>`
              )
              .join("")}
          </tr>
        </thead>
        <tbody>
          ${studentResults
            .map((res, index) => {
              const { student, total, gradeInfo } = res;
              return `
              <tr>
                <td>${index + 1}</td>
                <td>${student.number}</td>
                <td class="text-left" style="font-weight: 500;">${student.name}</td>
                ${assignments
                  .map((a) => {
                    const sc = student.scores[a.id];
                    return `<td>${sc !== null && sc !== undefined ? sc : "-"}</td>`;
                  })
                  .join("")}
                <td class="highlight text-right">${total.toFixed(1)}</td>
                <td style="font-weight: bold; font-size: 14px;">${gradeInfo.grade}</td>
                <td class="${gradeInfo.passed ? "grade-pass" : "grade-fail"}">${gradeInfo.label}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>

      <!-- ─── สรุปข้อมูลทางสถิติและแจกแจงระดับผลการเรียน ─── -->
      <table style="width: 65%;">
        <thead>
          <tr>
            <th colspan="4" class="stat-box">สรุปข้อมูลสถิติผลการเรียน</th>
            <th colspan="2" class="stat-box">ตารางแจกแจงเกรด</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>จำนวนนักเรียนทั้งหมด</td>
            <td class="text-right"><b>${count}</b> คน</td>
            <td>เกรด 4.0 (80-100)</td>
            <td class="text-right"><b>${gradeDistribution["4.0"]}</b> คน</td>
            <td>เกรด 2.0 (60-64)</td>
            <td class="text-right"><b>${gradeDistribution["2.0"]}</b> คน</td>
          </tr>
          <tr>
            <td>คะแนนเฉลี่ย (Mean)</td>
            <td class="text-right"><b>${mean.toFixed(2)}</b></td>
            <td>เกรด 3.5 (75-79)</td>
            <td class="text-right"><b>${gradeDistribution["3.5"]}</b> คน</td>
            <td>เกรด 1.5 (55-59)</td>
            <td class="text-right"><b>${gradeDistribution["1.5"]}</b> คน</td>
          </tr>
          <tr>
            <td>ส่วนเบี่ยงเบนมาตรฐาน (S.D.)</td>
            <td class="text-right"><b>${sd.toFixed(2)}</b></td>
            <td>เกรด 3.0 (70-74)</td>
            <td class="text-right"><b>${gradeDistribution["3.0"]}</b> คน</td>
            <td>เกรด 1.0 (50-54)</td>
            <td class="text-right"><b>${gradeDistribution["1.0"]}</b> คน</td>
          </tr>
          <tr>
            <td>คะแนนสูงสุด (Max) / ต่ำสุด (Min)</td>
            <td class="text-right"><b>${max.toFixed(1)} / ${min.toFixed(1)}</b></td>
            <td>เกรด 2.5 (65-69)</td>
            <td class="text-right"><b>${gradeDistribution["2.5"]}</b> คน</td>
            <td class="grade-fail">เกรด 0 (0-49)</td>
            <td class="text-right grade-fail"><b>${gradeDistribution["0"]}</b> คน</td>
          </tr>
        </tbody>
      </table>

      <!-- ─── ช่องลงนามท้าย ปพ.5 ตามระเบียบการประเมินผลการเรียนรู้ ─── -->
      <table class="no-border" style="margin-top: 40px; page-break-inside: avoid;">
        <tr class="no-border">
          <td class="no-border" style="width: 50%; text-align: center; vertical-align: top; padding: 12px 16px;">
            ลงชื่อ..........................................................ครูผู้สอน / ครูประจำชั้น<br />
            ( ${teacherName} )<br />
            วันที่ ...... / ...... / ..........
          </td>
          <td class="no-border" style="width: 50%; text-align: center; vertical-align: top; padding: 12px 16px;">
            ลงชื่อ..........................................................${coHomeroomTeacherName ? "ครูประจำชั้นร่วม" : "หัวหน้าฝ่ายวิชาการ"}<br />
            ( ${coHomeroomTeacherName || academicHeadName || ".........................................................."} )<br />
            วันที่ ...... / ...... / ..........
          </td>
        </tr>
        <tr class="no-border">
          <td class="no-border" style="width: 50%; text-align: center; vertical-align: top; padding: 20px 16px 12px;">
            ${customSignatureName ? `
              ลงชื่อ..........................................................${customSignaturePosition || "ผู้ตรวจการประเมิน"}<br />
              ( ${customSignatureName} )<br />
              วันที่ ...... / ...... / ..........
            ` : `
              ลงชื่อ..........................................................หัวหน้าฝ่ายวิชาการ<br />
              ( ${academicHeadName || ".........................................................."} )<br />
              วันที่ ...... / ...... / ..........
            `}
          </td>
          <td class="no-border" style="width: 50%; text-align: center; vertical-align: top; padding: 20px 16px 12px;">
            ลงชื่อ..........................................................ผู้อำนวยการสถานศึกษา<br />
            ( ${directorName || ".........................................................."} )<br />
            ผู้อำนวยการ ${schoolName}<br />
            วันที่ ...... / ...... / ..........
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  // สร้าง Blob และ Trigger ดาวน์โหลดไฟล์ .xls
  const blob = new Blob(["\uFEFF" + html], {
    type: "application/vnd.ms-excel;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const filename = `ปพ5_${subjectName.replace(/\s+/g, "_")}_${roomName.replace(/\s+/g, "_")}_เทอม${term}_${academicYear}.xls`;
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


/**
 * ส่งออกรายงาน ปพ.5 เป็นเอกสารพร้อมพิมพ์ / บันทึก PDF
 * ตรงตามมาตรฐานกระทรวงศึกษาธิการ (สพฐ.):
 * - ฟอนต์ TH Sarabun New / PSK ขนาด 16pt (มาตรฐานหนังสือราชการ)
 * - กำหนดระยะขอบกระดาษ A4 แนวนอน (Landscape) ซ้าย 20mm เพื่อเว้นช่องเข้าเล่ม/เจาะสันปก ไม่ตกขอบ
 * - แสดงหัวตารางซ้ำทุกหน้าเมื่อพิมพ์เกิน 1 หน้า (thead display: table-header-group)
 * - ป้องกันช่องลงนามถูกตัดแบ่งหน้า (page-break-inside: avoid)
 */
export function exportPP5ToPrintPDF(options: PP5ExportOptions): void {
  const {
    schoolName = "โรงเรียนสังกัดการศึกษาขั้นพื้นฐาน",
    educationalServiceArea = "",
    roomName,
    subjectName,
    teacherName = "คุณครูผู้สอน",
    academicHeadName = "",
    directorName = "",
    coHomeroomTeacherName = "",
    customSignatureName = "",
    customSignaturePosition = "",
    academicYear,
    term,
    assignments,
    students,
  } = options;

  const studentResults = students.map((s) => {
    const total = calculateTotalScore(s.scores, assignments);
    const gradeInfo = calculateGrade(total);
    return {
      student: s,
      total,
      gradeInfo,
    };
  });

  const totals = studentResults.map((r) => r.total);
  const count = totals.length;
  const mean = count > 0 ? totals.reduce((a, b) => a + b, 0) / count : 0;
  const max = count > 0 ? Math.max(...totals) : 0;
  const min = count > 0 ? Math.min(...totals) : 0;
  const variance =
    count > 1 ? totals.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (count - 1) : 0;
  const sd = Math.sqrt(variance);

  const gradeDistribution: Record<string, number> = {
    "4.0": 0, "3.5": 0, "3.0": 0, "2.5": 0,
    "2.0": 0, "1.5": 0, "1.0": 0, "0": 0,
  };
  studentResults.forEach((r) => {
    gradeDistribution[r.gradeInfo.grade] = (gradeDistribution[r.gradeInfo.grade] || 0) + 1;
  });

  const printHtml = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ปพ.5 - ${subjectName} (${roomName}) ภาคเรียนที่ ${term}/${academicYear}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:ital,wght@0,300;0,400;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 landscape;
      margin-top: 15mm;
      margin-bottom: 15mm;
      margin-left: 20mm; /* เว้นระยะขอบซ้าย 20mm สำหรับเข้าเล่มสันปก ไม่โดนตัดตก */
      margin-right: 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: 'TH Sarabun New', 'TH Sarabun PSK', 'Sarabun', 'Angsana New', sans-serif;
      font-size: 16pt;
      line-height: 1.25;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .header-container {
      text-align: center;
      margin-bottom: 12px;
    }
    .header-title {
      font-size: 20pt;
      font-weight: bold;
      margin-bottom: 2px;
    }
    .header-sub {
      font-size: 16pt;
      font-weight: normal;
    }
    table.pp5-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 15px;
      page-break-inside: auto;
    }
    table.pp5-table thead {
      display: table-header-group;
    }
    table.pp5-table tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }
    table.pp5-table th, table.pp5-table td {
      border: 1px solid #111;
      padding: 3px 5px;
      font-size: 13pt;
      text-align: center;
      vertical-align: middle;
    }
    table.pp5-table th {
      background-color: #f1f5f9;
      font-weight: bold;
    }
    .text-left { text-align: left !important; }
    .text-right { text-align: right !important; }
    .highlight { background-color: #fef3c7; font-weight: bold; }
    
    .summary-grid {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: 15px;
      margin-top: 10px;
      page-break-inside: avoid;
    }
    .stat-table {
      width: 100%;
      border-collapse: collapse;
    }
    .stat-table th, .stat-table td {
      border: 1px solid #111;
      padding: 2px 6px;
      font-size: 12pt;
    }
    .stat-table th {
      background-color: #e2e8f0;
      font-weight: bold;
      text-align: center;
    }
    
    .signature-section {
      margin-top: 25px;
      page-break-inside: avoid;
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px 40px;
      text-align: center;
      font-size: 14pt;
    }
    .signature-block {
      padding: 5px;
    }
    .signature-line {
      margin-top: 30px;
      margin-bottom: 3px;
    }

    @media print {
      body { width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="background: #0f172a; color: #fff; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center;">
    <div>
      <b>พิมพ์เอกสาร ปพ.5 มาตรฐาน สพฐ. (TH Sarabun 16pt / ขอบสันปก 20mm)</b>
      <div style="font-size: 13px; opacity: 0.8;">ตั้งค่าเครื่องพิมพ์: เลือกแนวนอน (Landscape) · ปลายทาง: บันทึกเป็น PDF หรือส่งออกเครื่องพิมพ์</div>
    </div>
    <button onclick="window.print()" style="background: #10b981; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: bold; font-size: 14px; cursor: pointer;">
      🖨️ สั่งพิมพ์ / บันทึก PDF เดี๋ยวนี้
    </button>
  </div>

  <div style="padding: 10px 0;">
    <div class="header-container">
      <div class="header-title">แบบรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)</div>
      <div class="header-sub"><b>${schoolName}</b>${educationalServiceArea ? ` · สังกัด ${educationalServiceArea}` : ""}</div>
      <div class="header-sub">
        กลุ่มสาระการเรียนรู้/รายวิชา: <b>${subjectName}</b> &nbsp;&nbsp;|&nbsp;&nbsp; ชั้น/ห้อง: <b>${roomName}</b> &nbsp;&nbsp;|&nbsp;&nbsp; ภาคเรียนที่ <b>${term}</b> &nbsp;|&nbsp; ปีการศึกษา <b>${academicYear}</b>
      </div>
    </div>

    <table class="pp5-table">
      <thead>
        <tr>
          <th rowspan="2" style="width: 35px;">ที่</th>
          <th rowspan="2" style="width: 45px;">เลขที่</th>
          <th rowspan="2" style="width: 170px;">ชื่อ - สกุล</th>
          <th colspan="${assignments.length}">คะแนนเก็บระหว่างภาค / หน่วยการเรียนรู้ / สอบ</th>
          <th rowspan="2" class="highlight" style="width: 65px;">รวม 100%</th>
          <th rowspan="2" style="width: 50px;">ระดับผลการเรียน</th>
          <th rowspan="2" style="width: 65px;">ผลประเมิน</th>
        </tr>
        <tr>
          ${assignments
            .map(
              (a) => `
            <th>
              <div>${a.title}</div>
              <div style="font-size: 10pt; font-weight: normal; color: #334155;">(${a.maxScore} คะแนน) [${a.weight}%]</div>
            </th>`
            )
            .join("")}
        </tr>
      </thead>
      <tbody>
        ${studentResults
          .map((res, index) => {
            const { student, total, gradeInfo } = res;
            return `
            <tr>
              <td>${index + 1}</td>
              <td>${student.number}</td>
              <td class="text-left" style="font-weight: 600; padding-left: 8px;">${student.name}</td>
              ${assignments
                .map((a) => {
                  const sc = student.scores[a.id];
                  return `<td>${sc !== null && sc !== undefined ? sc : "-"}</td>`;
                })
                .join("")}
              <td class="highlight text-right" style="padding-right: 6px;">${total.toFixed(1)}</td>
              <td style="font-weight: bold; font-size: 14pt;">${gradeInfo.grade}</td>
              <td style="font-weight: bold; color: ${gradeInfo.passed ? "#065f46" : "#991b1b"};">${gradeInfo.label}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>

    <div class="summary-grid">
      <table class="stat-table">
        <thead>
          <tr>
            <th colspan="4">สรุปข้อมูลสถิติผลสัมฤทธิ์ทางการเรียน</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>จำนวนนักเรียนที่ลงทะเบียน</td>
            <td class="text-right"><b>${count}</b> คน</td>
            <td>คะแนนเฉลี่ย (Mean)</td>
            <td class="text-right"><b>${mean.toFixed(2)}</b></td>
          </tr>
          <tr>
            <td>คะแนนสูงสุด (Max)</td>
            <td class="text-right"><b>${max.toFixed(1)}</b></td>
            <td>ส่วนเบี่ยงเบนมาตรฐาน (S.D.)</td>
            <td class="text-right"><b>${sd.toFixed(2)}</b></td>
          </tr>
          <tr>
            <td>คะแนนต่ำสุด (Min)</td>
            <td class="text-right"><b>${min.toFixed(1)}</b></td>
            <td>นักเรียนที่ผ่านเกณฑ์ (เกรด 1 ขึ้นไป)</td>
            <td class="text-right"><b>${count - (gradeDistribution["0"] || 0)}</b> คน</td>
          </tr>
        </tbody>
      </table>

      <table class="stat-table">
        <thead>
          <tr>
            <th colspan="4">ตารางแจกแจงระดับผลการเรียน (เกรด)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>เกรด 4 (80-100)</td>
            <td class="text-right"><b>${gradeDistribution["4.0"]}</b></td>
            <td>เกรด 2 (60-64)</td>
            <td class="text-right"><b>${gradeDistribution["2.0"]}</b></td>
          </tr>
          <tr>
            <td>เกรด 3.5 (75-79)</td>
            <td class="text-right"><b>${gradeDistribution["3.5"]}</b></td>
            <td>เกรด 1.5 (55-59)</td>
            <td class="text-right"><b>${gradeDistribution["1.5"]}</b></td>
          </tr>
          <tr>
            <td>เกรด 3 (70-74)</td>
            <td class="text-right"><b>${gradeDistribution["3.0"]}</b></td>
            <td>เกรด 1 (50-54)</td>
            <td class="text-right"><b>${gradeDistribution["1.0"]}</b></td>
          </tr>
          <tr>
            <td>เกรด 2.5 (65-69)</td>
            <td class="text-right"><b>${gradeDistribution["2.5"]}</b></td>
            <td style="color: #991b1b; font-weight: bold;">เกรด 0 (0-49)</td>
            <td class="text-right" style="color: #991b1b; font-weight: bold;"><b>${gradeDistribution["0"]}</b></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="signature-section">
      <div class="signature-block">
        <div class="signature-line">ลงชื่อ..........................................................ครูผู้สอน / ครูประจำชั้น</div>
        <div>( ${teacherName} )</div>
        <div>วันที่ ...... เดือน ........................ พ.ศ. ..........</div>
      </div>
      <div class="signature-block">
        <div class="signature-line">ลงชื่อ.......................................................... ${coHomeroomTeacherName ? "ครูประจำชั้นร่วม" : "หัวหน้ากลุ่มสาระฯ"}</div>
        <div>( ${coHomeroomTeacherName || ".........................................................."} )</div>
        <div>วันที่ ...... เดือน ........................ พ.ศ. ..........</div>
      </div>
      <div class="signature-block">
        <div class="signature-line">ลงชื่อ.......................................................... ${customSignaturePosition || "หัวหน้าฝ่ายวิชาการ"}</div>
        <div>( ${customSignatureName || academicHeadName || ".........................................................."} )</div>
        <div>วันที่ ...... เดือน ........................ พ.ศ. ..........</div>
      </div>
      <div class="signature-block">
        <div class="signature-line">ลงชื่อ..........................................................ผู้อำนวยการสถานศึกษา</div>
        <div>( ${directorName || ".........................................................."} )</div>
        <div>ผู้อำนวยการ ${schoolName}</div>
        <div>วันที่ ...... เดือน ........................ พ.ศ. ..........</div>
      </div>
    </div>
  </div>

  <script>
    window.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        window.print();
      }, 700);
    });
  </script>
</body>
</html>`;

  const printWin = window.open("", "_blank", "width=1200,height=900");
  if (!printWin) {
    alert("กรุณาอนุญาต Pop-up บนเบราว์เซอร์เพื่อเปิดหน้าต่างพิมพ์ ปพ.5");
    return;
  }
  printWin.document.open();
  printWin.document.write(printHtml);
  printWin.document.close();
}
