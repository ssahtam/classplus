import ExcelJS from "exceljs";

export interface AssignmentExportData {
  schoolName: string;
  roomName: string;
  subjectName: string;
  teacherName: string;
  assignmentTitle: string;
  categoryLabel: string;
  dueDate: string;
  dueTime: string;
  maxScore: number;
  students: Array<{
    number: number;
    name: string;
    studentCode?: string;
    status: "on_time" | "late" | "missing";
    score: number | null;
    feedback?: string;
  }>;
}

export async function exportAssignmentExcel(data: AssignmentExportData): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Class+";
  wb.lastModifiedBy = data.teacherName;
  wb.created = new Date();
  wb.modified = new Date();

  const ws = wb.addWorksheet("บันทึกคะแนนงานมอบหมาย", {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };

  const borderMedium: Partial<ExcelJS.Borders> = {
    top: { style: "medium", color: { argb: "FF1E3A8A" } },
    bottom: { style: "medium", color: { argb: "FF1E3A8A" } },
    left: { style: "medium", color: { argb: "FF1E3A8A" } },
    right: { style: "medium", color: { argb: "FF1E3A8A" } },
  };

  ws.columns = [
    { width: 8 },  // A: เลขที่
    { width: 14 }, // B: รหัส
    { width: 30 }, // C: ชื่อ-สกุล
    { width: 16 }, // D: สถานะส่ง
    { width: 14 }, // E: คะแนนที่ได้
    { width: 12 }, // F: คะแนนเต็ม
    { width: 32 }, // G: ข้อเสนอแนะครู
  ];

  // 1. Title Banner
  ws.mergeCells("A1:G1");
  const cellA1 = ws.getCell("A1");
  cellA1.value = "แบบบันทึกผลการตรวจงานและการบ้านนักเรียน";
  cellA1.font = { name: "Sarabun", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
  cellA1.alignment = { horizontal: "center", vertical: "middle" };
  cellA1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
  ws.getRow(1).height = 36;

  // 2. Sub-banner
  ws.mergeCells("A2:G2");
  const cellA2 = ws.getCell("A2");
  cellA2.value = [data.schoolName, `กลุ่มสาระการเรียนรู้ ${data.subjectName}`].filter(Boolean).join(" • ");
  cellA2.font = { name: "Sarabun", size: 11, bold: true, color: { argb: "FF1E293B" } };
  cellA2.alignment = { horizontal: "center", vertical: "middle" };
  cellA2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  ws.getRow(2).height = 22;

  // 3. Info metadata cards
  ws.mergeCells("A3:D3");
  ws.getCell("A3").value = `ชื่องาน: ${data.assignmentTitle} (${data.categoryLabel})`;
  ws.getCell("A3").font = { name: "Sarabun", size: 10, bold: true };
  ws.getCell("A3").alignment = { vertical: "middle" };

  ws.mergeCells("E3:G3");
  ws.getCell("E3").value = `ห้องเรียน: ${data.roomName} | คะแนนเต็ม: ${data.maxScore} คะแนน`;
  ws.getCell("E3").font = { name: "Sarabun", size: 10, bold: true };
  ws.getCell("E3").alignment = { horizontal: "right", vertical: "middle" };

  ws.mergeCells("A4:D4");
  ws.getCell("A4").value = `ครูผู้สอน/ผู้ตรวจ: ${data.teacherName}`;
  ws.getCell("A4").font = { name: "Sarabun", size: 10, color: { argb: "FF475569" } };
  ws.getCell("A4").alignment = { vertical: "middle" };

  ws.mergeCells("E4:G4");
  ws.getCell("E4").value = `กำหนดส่ง: ${data.dueDate} เวลา ${data.dueTime} น.`;
  ws.getCell("E4").font = { name: "Sarabun", size: 10, color: { argb: "FF475569" } };
  ws.getCell("E4").alignment = { horizontal: "right", vertical: "middle" };

  ws.getRow(3).height = 20;
  ws.getRow(4).height = 20;

  // 4. Table Header
  const headerRow = ws.getRow(6);
  headerRow.values = ["เลขที่", "รหัสประจำตัว", "ชื่อ - นามสกุล นักเรียน", "สถานะการส่ง", "คะแนนที่ได้", "คะแนนเต็ม", "ข้อเสนอแนะครูผู้สอน"];
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Sarabun", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = borderThin;
  });

  // 5. Data Rows
  let currentRowIdx = 7;
  const scoredList: number[] = [];
  let onTimeCount = 0;
  let lateCount = 0;
  let missingCount = 0;

  data.students.forEach((st, idx) => {
    const row = ws.getRow(currentRowIdx);
    const isZebra = idx % 2 === 1;
    const bgArgb = isZebra ? "FFF8FAFC" : "FFFFFFFF";

    let statusText = "ยังไม่ส่ง";
    let statusColor = "FFDC2626";
    let statusBg = "FFFEE2E2";

    if (st.status === "on_time") {
      statusText = "✓ ตรงเวลา";
      statusColor = "FF15803D";
      statusBg = "FFDCFCE7";
      onTimeCount++;
    } else if (st.status === "late") {
      statusText = "⏱ ส่งช้า";
      statusColor = "FFB45309";
      statusBg = "FFFEF3C7";
      lateCount++;
    } else {
      missingCount++;
    }

    if (st.score !== null && !isNaN(st.score)) {
      scoredList.push(st.score);
    }

    row.values = [
      st.number,
      st.studentCode || "-",
      st.name,
      statusText,
      st.score !== null ? st.score : "-",
      data.maxScore,
      st.feedback || "-",
    ];
    // Leave the row height automatic so wrapped feedback remains visible.

    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Sarabun", size: 10 };
      cell.border = borderThin;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgArgb } };

      if (colNumber === 1 || colNumber === 2 || colNumber === 6) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (colNumber === 3 || colNumber === 7) {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      } else if (colNumber === 4) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = { name: "Sarabun", size: 10, bold: true, color: { argb: statusColor } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: statusBg } };
      } else if (colNumber === 5) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = { name: "Sarabun", size: 10, bold: true, color: { argb: "FF0F172A" } };
      }
    });

    currentRowIdx++;
  });

  // 6. Summary Statistics
  const totalStudents = data.students.length;
  const submittedCount = onTimeCount + lateCount;
  const submissionRate = totalStudents ? ` (${((submittedCount / totalStudents) * 100).toFixed(1)}%)` : "";
  const meanScore = scoredList.length > 0 ? scoredList.reduce((a, b) => a + b, 0) / scoredList.length : 0;
  const maxScore = scoredList.length > 0 ? Math.max(...scoredList) : 0;
  const minScore = scoredList.length > 0 ? Math.min(...scoredList) : 0;
  const variance =
    scoredList.length > 1
      ? scoredList.reduce((acc, val) => acc + Math.pow(val - meanScore, 2), 0) / (scoredList.length - 1)
      : 0;
  const sdScore = Math.sqrt(variance);

  currentRowIdx++;
  ws.mergeCells(`A${currentRowIdx}:C${currentRowIdx}`);
  const statHeader = ws.getCell(`A${currentRowIdx}`);
  statHeader.value = "สรุปผลการส่งงานและสถิติคะแนน";
  statHeader.font = { name: "Sarabun", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  statHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
  statHeader.alignment = { horizontal: "center", vertical: "middle" };
  statHeader.border = borderMedium;

  ws.mergeCells(`D${currentRowIdx}:G${currentRowIdx}`);
  const statVal = ws.getCell(`D${currentRowIdx}`);
  statVal.value = `ส่งแล้ว ${submittedCount}/${totalStudents} คน${submissionRate} • ส่งตรงเวลา: ${onTimeCount} • ส่งช้า: ${lateCount} • ยังไม่ส่ง: ${missingCount}`;
  statVal.font = { name: "Sarabun", size: 9, bold: true, color: { argb: "FF1E293B" } };
  statVal.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
  statVal.alignment = { vertical: "middle" };
  statVal.border = borderMedium;
  ws.getRow(currentRowIdx).height = 24;

  currentRowIdx++;
  ws.mergeCells(`A${currentRowIdx}:C${currentRowIdx}`);
  const statHeader2 = ws.getCell(`A${currentRowIdx}`);
  statHeader2.value = "สถิติค่าน้ำหนักคะแนน";
  statHeader2.font = { name: "Sarabun", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  statHeader2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
  statHeader2.alignment = { horizontal: "center", vertical: "middle" };
  statHeader2.border = borderThin;

  ws.mergeCells(`D${currentRowIdx}:G${currentRowIdx}`);
  const statVal2 = ws.getCell(`D${currentRowIdx}`);
  statVal2.value = scoredList.length === 0 ? "ยังไม่มีคะแนนที่ครูบันทึก" : `คะแนนเฉลี่ย (Mean): ${meanScore.toFixed(2)} | สูงสุด (Max): ${maxScore} | ต่ำสุด (Min): ${minScore} | ส่วนเบี่ยงเบนมาตรฐาน (S.D.): ${scoredList.length > 1 ? sdScore.toFixed(2) : "—"}`;
  statVal2.font = { name: "Sarabun", size: 9, color: { argb: "FF334155" } };
  statVal2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
  statVal2.alignment = { vertical: "middle" };
  statVal2.border = borderThin;
  ws.getRow(currentRowIdx).height = 22;

  // 7. Signature Box
  currentRowIdx += 2;
  ws.mergeCells(`E${currentRowIdx}:G${currentRowIdx}`);
  ws.getCell(`E${currentRowIdx}`).value = "ลงชื่อ........................................................ครูผู้สอน/ผู้ตรวจ";
  ws.getCell(`E${currentRowIdx}`).font = { name: "Sarabun", size: 10 };
  ws.getCell(`E${currentRowIdx}`).alignment = { horizontal: "center" };

  currentRowIdx++;
  ws.mergeCells(`E${currentRowIdx}:G${currentRowIdx}`);
  ws.getCell(`E${currentRowIdx}`).value = `( ${data.teacherName} )`;
  ws.getCell(`E${currentRowIdx}`).font = { name: "Sarabun", size: 10, bold: true };
  ws.getCell(`E${currentRowIdx}`).alignment = { horizontal: "center" };

  currentRowIdx++;
  ws.mergeCells(`E${currentRowIdx}:G${currentRowIdx}`);
  ws.getCell(`E${currentRowIdx}`).value = "ตำแหน่ง ครูประจำวิชา";
  ws.getCell(`E${currentRowIdx}`).font = { name: "Sarabun", size: 9, color: { argb: "FF64748B" } };
  ws.getCell(`E${currentRowIdx}`).alignment = { horizontal: "center" };

  // Write workbook to buffer and trigger browser download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const safeTitle = data.assignmentTitle.replace(/[\\/*?:"<>|]/g, "_");
  a.download = `บันทึกคะแนน_${safeTitle}_${data.roomName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
