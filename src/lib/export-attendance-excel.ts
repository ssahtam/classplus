// 📌 หน้าที่: ส่งออกไฟล์ Excel รายงานการเข้าเรียนและสถิติเวลาเรียน (Classroom Attendance & Behavior Report)
// ออกแบบตามแบบฟอร์มมาตรฐานสถานศึกษา มีหัวตารางสีน้ำเงิน เส้นตารางชัดเจน แถบสีสถานะ และช่องลงนามครูผู้สอน

import ExcelJS from "exceljs";

export interface AttendanceStudentSummary {
  student: {
    id: string;
    number: number;
    name: string;
    studentCode?: string;
    gender?: "ชาย" | "หญิง";
    /** ไม่ใช้แล้ว (ระบบดาวปิด 2026-11-21) */
    points?: number;
  };
  present: number;
  late: number;
  leave: number;
  absent: number;
  attendanceRate: number | null;
}

export interface AttendanceExcelOptions {
  schoolName?: string;
  roomName: string;
  subjectName: string;
  teacherName?: string;
  dateRange: {
    from: string;
    to: string;
  };
  scope: string; // e.g. "เดือนปัจจุบัน", "ทั้งภาคเรียน", "สัปดาห์นี้"
  students: AttendanceStudentSummary[];
}

export async function exportAttendanceToExcel(options: AttendanceExcelOptions): Promise<void> {
  const {
    schoolName = "",
    roomName,
    subjectName,
    teacherName = "",
    dateRange,
    scope,
    students,
  } = options;

  const wb = new ExcelJS.Workbook();
  wb.creator = "ClassPlus Attendance Engine";
  wb.created = new Date();

  const ws = wb.addWorksheet("รายงานการเข้าเรียน", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "landscape" },
  });

  ws.columns = [
    { width: 8 },  // เลขที่
    { width: 14 }, // รหัสนักเรียน
    { width: 28 }, // ชื่อ-นามสกุล
    { width: 12 }, // มา
    { width: 10 }, // สาย
    { width: 10 }, // ลา
    { width: 10 }, // ขาด
    { width: 14 }, // รวมมาเรียน
    { width: 16 }, // ร้อยละ (%)
    { width: 14 }, // สถานะเวลาเรียน
    { width: 24 }, // หมายเหตุ
  ];

  const THIN_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };

  const HEADER_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: "medium", color: { argb: "FF0F172A" } },
    left: { style: "thin", color: { argb: "FF334155" } },
    bottom: { style: "medium", color: { argb: "FF0F172A" } },
    right: { style: "thin", color: { argb: "FF334155" } },
  };

  // Row 1: Title Banner
  const r1 = ws.addRow(["แบบรายงานสรุปเวลาเรียนและพฤติกรรมการเข้าชั้นเรียนรายบุคคล"]);
  r1.height = 36;
  ws.mergeCells("A1:K1");
  const c1 = ws.getCell("A1");
  c1.font = { name: "TH Sarabun New", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
  c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
  c1.alignment = { horizontal: "center", vertical: "middle" };
  c1.border = HEADER_BORDER;

  // Row 2: Subtitle
  const r2 = ws.addRow([
    `สถานศึกษา: ${schoolName} | ชั้นเรียน: ${roomName} | วิชา: ${subjectName} | ช่วงเวลา: ${dateRange.from} ถึง ${dateRange.to} (${scope}) | ครูผู้สอน: ${teacherName}`,
  ]);
  r2.height = 24;
  ws.mergeCells("A2:K2");
  const c2 = ws.getCell("A2");
  c2.font = { name: "TH Sarabun New", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E40AF" } };
  c2.alignment = { horizontal: "center", vertical: "middle" };
  c2.border = THIN_BORDER;

  // Spacer
  const rSpace = ws.addRow([""]);
  rSpace.height = 10;

  // Table Header
  const headRow = ws.addRow([
    "เลขที่",
    "รหัสประจำตัว",
    "ชื่อ - นามสกุล",
    "มาตรงเวลา (วัน)",
    "สาย (วัน)",
    "ลา (วัน)",
    "ขาด (วัน)",
    "มาเรียนรวมสาย (วัน)",
    "ร้อยละ (%)",
    "สถานะเวลาเรียน",
    "หมายเหตุ",
  ]);
  headRow.height = 28;

  for (let col = 1; col <= 11; col++) {
    const cell = headRow.getCell(col);
    cell.font = { name: "TH Sarabun New", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = HEADER_BORDER;
  }

  // Data rows
  let totalPresent = 0;
  let totalLate = 0;
  let totalLeave = 0;
  let totalAbsent = 0;

  students.forEach(({ student, present, absent, leave, late, attendanceRate }, idx) => {
    totalPresent += present;
    totalLate += late;
    totalLeave += leave;
    totalAbsent += absent;

    const hasRecords = present + late + leave + absent > 0;
    const attended = present + late;
    const isPass = hasRecords && attendanceRate !== null ? attendanceRate >= 80 : false;
    const isOdd = idx % 2 === 1;
    const rowFill: ExcelJS.Fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: isOdd ? "FFF8FAFC" : "FFFFFFFF" },
    };

    const row = ws.addRow([
      student.number,
      student.studentCode || null,
      student.name,
      hasRecords ? present : "—",
      hasRecords ? late : "—",
      hasRecords ? leave : "—",
      hasRecords ? absent : "—",
      hasRecords ? attended : "—",
      hasRecords && attendanceRate !== null ? attendanceRate / 100 : "—",
      hasRecords ? (isPass ? "ผ่าน (ผ.)" : "ไม่ผ่าน (มส.)") : "ยังไม่มีบันทึก",
      hasRecords ? (isPass ? "เวลาเรียนปกติ" : "ขาดเรียนเกินกำหนด ติดต่อผู้ปกครอง") : "ยังไม่มีบันทึกการเช็คชื่อ",
    ]);
    row.height = 22;
    row.getCell(9).numFmt = "0.00%";

    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      let textClr = "FF0F172A";
      let cellFill = rowFill;
      let isBold = false;

      // Status column
      if (c === 10) {
        isBold = true;
        cellFill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: !hasRecords ? "FFF1F5F9" : isPass ? "FFDCFCE7" : "FFFEE2E2" },
        };
        textClr = !hasRecords ? "FF64748B" : isPass ? "FF166534" : "FF991B1B";
      }

      cell.font = { name: "TH Sarabun New", size: 11, bold: isBold, color: { argb: textClr } };
      cell.fill = cellFill;
      cell.alignment = {
        horizontal: c === 3 || c === 11 ? "left" : "center",
        vertical: "middle",
        indent: c === 3 || c === 11 ? 1 : 0,
      };
      cell.border = THIN_BORDER;
    }
  });

  // Summary Row
  const count = students.length;
  const recordedStudents = students.filter((s) => s.attendanceRate !== null);
  const avgRate = recordedStudents.length > 0
    ? recordedStudents.reduce((sum, s) => sum + (s.attendanceRate ?? 0), 0) / recordedStudents.length
    : null;
  const hasAnyRecords = totalPresent + totalLate + totalLeave + totalAbsent > 0;
  const sumRow = ws.addRow([
    "เฉลี่ยภาพรวมชั้นเรียน",
    "-",
    `${count} คน`,
    hasAnyRecords ? totalPresent / count : "—",
    hasAnyRecords ? totalLate / count : "—",
    hasAnyRecords ? totalLeave / count : "—",
    hasAnyRecords ? totalAbsent / count : "—",
    hasAnyRecords ? (totalPresent + totalLate) / count : "—",
    avgRate !== null ? avgRate / 100 : "—",
    hasAnyRecords ? (avgRate !== null && avgRate >= 80 ? "ผ่านเกณฑ์ 80%" : "ต่ำกว่าเกณฑ์") : "ยังไม่มีบันทึก",
    "รายงานระบบ ClassPlus OS",
  ]);
  sumRow.height = 26;
  for (let col = 4; col <= 8; col++) sumRow.getCell(col).numFmt = "0.0";
  sumRow.getCell(9).numFmt = "0.00%";
  for (let c = 1; c <= 11; c++) {
    const cell = sumRow.getCell(c);
    cell.font = { name: "TH Sarabun New", size: 11, bold: true, color: { argb: "FF78350F" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
    cell.alignment = { horizontal: c === 1 ? "left" : "center", vertical: "middle", indent: c === 1 ? 1 : 0 };
    cell.border = {
      top: { style: "thin", color: { argb: "FFD97706" } },
      bottom: { style: "double", color: { argb: "FFB45309" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  }

  // Signature Block at Bottom
  const spEnd = ws.addRow([""]);
  spEnd.height = 16;

  const sigTitle = ws.addRow([
    "๑. ครูผู้สอน / ผู้บันทึกข้อมูล", "", "", "",
    "",
    "๒. หัวหน้างานวิชาการ / ผู้อนุมัติ", "", "", "", "", "", "",
  ]);
  sigTitle.height = 24;
  const stNum = sigTitle.number;
  ws.mergeCells(`A${stNum}:D${stNum}`);
  ws.mergeCells(`F${stNum}:K${stNum}`);
  for (let c = 1; c <= 11; c++) {
    const cell = sigTitle.getCell(c);
    cell.font = { name: "TH Sarabun New", size: 11, bold: true, color: { argb: "FF1E293B" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = THIN_BORDER;
  }

  const sigBox = ws.addRow([
    `ลงชื่อ ....................................................\n( ${teacherName} )\nตำแหน่ง ครูผู้สอน\nวันที่ ..... / ..... / .........`,
    "", "", "", "",
    `ลงชื่อ ....................................................\n( .................................................... )\nตำแหน่ง ผู้อำนวยการสถานศึกษา\nวันที่ ..... / ..... / .........`,
    "", "", "", "", "", "",
  ]);
  sigBox.height = 72;
  const sbNum = sigBox.number;
  ws.mergeCells(`A${sbNum}:D${sbNum}`);
  ws.mergeCells(`F${sbNum}:K${sbNum}`);
  for (let c = 1; c <= 11; c++) {
    const cell = sigBox.getCell(c);
    cell.font = { name: "TH Sarabun New", size: 10, color: { argb: "FF334155" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  }

  // Trigger download in browser
  if (typeof window !== "undefined") {
    const cleanRoom = roomName.replace(/\s+/g, "_");
    const cleanSubject = subjectName.replace(/\s+/g, "_");
    const filename = `รายงานเช็คชื่อ_${cleanRoom}_${cleanSubject}_${dateRange.from}_ถึง_${dateRange.to}.xlsx`;

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
