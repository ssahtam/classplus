// 📌 เครื่องมือส่งออกเอกสาร 3 เล่ม (มาเรียน · ดื่มนม · แปรงฟัน)
// รองรับ Excel (.xlsx) และ Word / Docs (.doc) มาตรฐาน สพฐ. 2569

import ExcelJS from "exceljs";

export interface StudentTrioExportRecord {
  id: string;
  name: string;
  number: number;
  studentCode?: string;
  status: "present" | "absent" | "leave" | "late";
  drankMilk: boolean;
  brushedTeeth: boolean;
  arrivalTime?: string;
  remark?: string;
  absentCountThisMonth?: number;
}

export interface TrioExportOptions {
  schoolName: string;
  classNameTitle: string;
  dateStr: string;
  teacherName: string;
  directorName?: string;
  records: StudentTrioExportRecord[];
  documentType?: "attendance" | "milk" | "teeth" | "all";
}

function formatThaiDate(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00+07:00`);
    return d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function formatThaiMonth(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00+07:00`);
    return d.toLocaleDateString("th-TH", {
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// ─── 1. Export to Excel (.xlsx) ───
export async function exportTrioToExcel(options: TrioExportOptions): Promise<void> {
  const {
    schoolName,
    classNameTitle,
    dateStr,
    teacherName,
    directorName = "ผู้อำนวยการโรงเรียน",
    records,
  } = options;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Class+ Teacher Hub";
  wb.created = new Date();

  const formattedDate = formatThaiDate(dateStr);
  const formattedMonth = formatThaiMonth(dateStr);

  const BORDER_THIN: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FF94A3B8" } },
    bottom: { style: "thin", color: { argb: "FF94A3B8" } },
    left: { style: "thin", color: { argb: "FF94A3B8" } },
    right: { style: "thin", color: { argb: "FF94A3B8" } },
  };

  const HEADER_FILL: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };

  // ─── Sheet 1: มาเรียน (Attendance) ───
  const ws1 = wb.addWorksheet("1. มาเรียน (สพฐ.)");
  ws1.columns = [
    { width: 8 },  // เลขที่
    { width: 14 }, // รหัส
    { width: 30 }, // ชื่อ-สกุล
    { width: 14 }, // สถานะ
    { width: 16 }, // เวลามาเรียน
    { width: 25 }, // หมายเหตุ
  ];

  ws1.addRow([`แบบบันทึกเวลาเรียนประจำวัน (สพฐ.) - ${schoolName}`]);
  ws1.addRow([`ชั้น ${classNameTitle} • ข้อมูล ณ วันที่ ${formattedDate} (เดือน ${formattedMonth})`]);
  ws1.addRow([`ครูประจำชั้น: ${teacherName}`]);
  ws1.addRow([]); // Blank line

  ws1.mergeCells("A1:F1");
  ws1.getCell("A1").font = { name: "TH Sarabun New", size: 16, bold: true };
  ws1.getCell("A1").alignment = { horizontal: "center" };

  ws1.mergeCells("A2:F2");
  ws1.getCell("A2").font = { name: "TH Sarabun New", size: 13, bold: true, color: { argb: "FF334155" } };
  ws1.getCell("A2").alignment = { horizontal: "center" };

  ws1.mergeCells("A3:F3");
  ws1.getCell("A3").font = { name: "TH Sarabun New", size: 12, italic: true };
  ws1.getCell("A3").alignment = { horizontal: "center" };

  const hRow1 = ws1.addRow(["เลขที่", "รหัสนักเรียน", "ชื่อ - นามสกุล", "สถานะ", "เวลามาเรียน", "หมายเหตุ"]);
  hRow1.eachCell((cell) => {
    cell.font = { name: "TH Sarabun New", size: 12, bold: true };
    cell.fill = HEADER_FILL;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  records.forEach((r) => {
    const statusText =
      r.status === "present"
        ? "✓ มา"
        : r.status === "absent"
        ? "✕ ขาด"
        : r.status === "leave"
        ? "ลา"
        : "สาย";

    const timeDisplay =
      r.status === "present" || r.status === "late" ? r.arrivalTime || "07:45" : "-";

    const row = ws1.addRow([
      r.number,
      r.studentCode || `STU-${r.number}`,
      r.name,
      statusText,
      timeDisplay,
      r.remark || (r.absentCountThisMonth && r.absentCountThisMonth >= 3 ? `ขาดสะสม ${r.absentCountThisMonth} วัน` : ""),
    ]);

    row.eachCell((cell, colNumber) => {
      cell.font = { name: "TH Sarabun New", size: 12 };
      cell.border = BORDER_THIN;
      if (colNumber === 1 || colNumber === 2 || colNumber === 4 || colNumber === 5) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (colNumber === 4) {
        if (r.status === "present") cell.font = { name: "TH Sarabun New", size: 12, bold: true, color: { argb: "FF16A34A" } };
        if (r.status === "absent") cell.font = { name: "TH Sarabun New", size: 12, bold: true, color: { argb: "FFDC2626" } };
      }
    });
  });

  // Summary Row
  ws1.addRow([]);
  const lateCount = records.filter((r) => r.status === "late").length;
  const presentCount = records.filter((r) => r.status === "present").length + lateCount;
  const absentCount = records.filter((r) => r.status === "absent").length;
  const leaveCount = records.filter((r) => r.status === "leave").length;
  const sumRow1 = ws1.addRow([
    `สรุป: นักเรียนทั้งหมด ${records.length} คน | มา ${presentCount} คน (สาย ${lateCount} คน) | ขาด ${absentCount} คน | ลา ${leaveCount} คน`,
  ]);
  ws1.mergeCells(`A${sumRow1.number}:F${sumRow1.number}`);
  ws1.getCell(`A${sumRow1.number}`).font = { name: "TH Sarabun New", size: 12, bold: true };

  // ─── Sheet 2: ดื่มนมโรงเรียน (Milk) ───
  const ws2 = wb.addWorksheet("2. ดื่มนมโรงเรียน");
  ws2.columns = [
    { width: 8 },  // เลขที่
    { width: 30 }, // ชื่อ-สกุล
    { width: 20 }, // ชนิดนม
    { width: 18 }, // การดื่มนม
    { width: 25 }, // หมายเหตุ
  ];

  ws2.addRow([`แบบบันทึกการจัดสรรและการดื่มนมโรงเรียน - ${schoolName}`]);
  ws2.addRow([`ชั้น ${classNameTitle} • ข้อมูล ณ วันที่ ${formattedDate}`]);
  ws2.addRow([`ผู้รับผิดชอบ: ${teacherName}`]);
  ws2.addRow([]);

  ws2.mergeCells("A1:E1");
  ws2.getCell("A1").font = { name: "TH Sarabun New", size: 16, bold: true };
  ws2.getCell("A1").alignment = { horizontal: "center" };

  ws2.mergeCells("A2:E2");
  ws2.getCell("A2").font = { name: "TH Sarabun New", size: 13, bold: true };
  ws2.getCell("A2").alignment = { horizontal: "center" };

  const hRow2 = ws2.addRow(["เลขที่", "ชื่อ - นามสกุล", "ชนิดนมโรงเรียน", "การดื่มนม (1 กล่อง)", "หมายเหตุ"]);
  hRow2.eachCell((cell) => {
    cell.font = { name: "TH Sarabun New", size: 12, bold: true };
    cell.fill = HEADER_FILL;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  records.forEach((r) => {
    const milkText = r.drankMilk ? "✓ ดื่มครบ" : "✕ ไม่ดื่ม";
    const row = ws2.addRow([
      r.number,
      r.name,
      "นมพาสเจอร์ไรส์ รสจืด",
      milkText,
      r.remark || (r.status === "absent" || r.status === "leave" ? "ไม่ได้มาเรียน" : "ดื่มปกติ"),
    ]);

    row.eachCell((cell, colNumber) => {
      cell.font = { name: "TH Sarabun New", size: 12 };
      cell.border = BORDER_THIN;
      if (colNumber === 1 || colNumber === 3 || colNumber === 4) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (colNumber === 4) {
        cell.font = {
          name: "TH Sarabun New",
          size: 12,
          bold: true,
          color: { argb: r.drankMilk ? "FF16A34A" : "FFDC2626" },
        };
      }
    });
  });

  // ─── Sheet 3: แปรงฟัน (Teeth) ───
  const ws3 = wb.addWorksheet("3. แปรงฟันกลางวัน");
  ws3.columns = [
    { width: 8 },  // เลขที่
    { width: 30 }, // ชื่อ-สกุล
    { width: 22 }, // อุปกรณ์ฟัน
    { width: 18 }, // การแปรงฟัน
    { width: 25 }, // ผลการตรวจความสะอาด
  ];

  ws3.addRow([`แบบบันทึกกิจกรรมส่งเสริมทันตสุขภาพและการแปรงฟันหลังอาหารกลางวัน - ${schoolName}`]);
  ws3.addRow([`ชั้น ${classNameTitle} • ข้อมูล ณ วันที่ ${formattedDate}`]);
  ws3.addRow([`ครูผู้ตรวจ: ${teacherName}`]);
  ws3.addRow([]);

  ws3.mergeCells("A1:E1");
  ws3.getCell("A1").font = { name: "TH Sarabun New", size: 16, bold: true };
  ws3.getCell("A1").alignment = { horizontal: "center" };

  ws3.mergeCells("A2:E2");
  ws3.getCell("A2").font = { name: "TH Sarabun New", size: 13, bold: true };
  ws3.getCell("A2").alignment = { horizontal: "center" };

  const hRow3 = ws3.addRow(["เลขที่", "ชื่อ - นามสกุล", "อุปกรณ์แปรงฟัน", "การแปรงฟัน", "ผลการตรวจความสะอาด"]);
  hRow3.eachCell((cell) => {
    cell.font = { name: "TH Sarabun New", size: 12, bold: true };
    cell.fill = HEADER_FILL;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  records.forEach((r) => {
    const teethText = r.brushedTeeth ? "✓ ปฏิบัติ" : "✕ ไม่ได้แปรง";
    const row = ws3.addRow([
      r.number,
      r.name,
      "แปรง + ยาสีฟันฟลูออไรด์",
      teethText,
      r.remark || (r.brushedTeeth ? "สะอาดเรียบร้อย" : r.status === "absent" ? "ไม่ได้มาเรียน" : "ลืมแปรงสีฟัน"),
    ]);

    row.eachCell((cell, colNumber) => {
      cell.font = { name: "TH Sarabun New", size: 12 };
      cell.border = BORDER_THIN;
      if (colNumber === 1 || colNumber === 3 || colNumber === 4) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (colNumber === 4) {
        cell.font = {
          name: "TH Sarabun New",
          size: 12,
          bold: true,
          color: { argb: r.brushedTeeth ? "FF16A34A" : "FFDC2626" },
        };
      }
    });
  });

  // Write workbook to buffer and trigger download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `แบบบันทึก3เล่ม_${classNameTitle}_${dateStr}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── 2. Export to Word / Google Docs (.doc) ───
export function exportTrioToWord(options: TrioExportOptions): void {
  const {
    schoolName,
    classNameTitle,
    dateStr,
    teacherName,
    directorName = "ผู้อำนวยการโรงเรียน",
    records,
    documentType = "attendance",
  } = options;

  const formattedDate = formatThaiDate(dateStr);
  const formattedMonth = formatThaiMonth(dateStr);

  const docTitles: Record<string, string> = {
    attendance: "แบบบันทึกเวลาเรียนประจำวันและสถิติการมาเรียน (สพฐ.)",
    milk: "แบบบันทึกการจัดสรรและการดื่มนมโรงเรียน (โครงการอาหารเสริม)",
    teeth: "แบบบันทึกกิจกรรมส่งเสริมทันตสุขภาพและการแปรงฟันหลังอาหารกลางวัน",
    all: "แบบบันทึก 3 เล่ม (มาเรียน · ดื่มนม · แปรงฟัน) ฉบับรวมราชการ",
  };

  const title = docTitles[documentType] || docTitles.attendance;

  const lateCount = records.filter((r) => r.status === "late").length;
  const presentCount = records.filter((r) => r.status === "present").length + lateCount;
  const absentCount = records.filter((r) => r.status === "absent").length;
  const leaveCount = records.filter((r) => r.status === "leave").length;
  const milkCount = records.filter((r) => r.drankMilk).length;
  const teethCount = records.filter((r) => r.brushedTeeth).length;

  let tableHeaderCols = "";
  if (documentType === "attendance" || documentType === "all") {
    tableHeaderCols = `
      <th style="border: 1px solid #1e293b; padding: 6px; width: 45px; text-align: center;">เลขที่</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 80px; text-align: center;">รหัส</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: left;">ชื่อ - นามสกุล</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 65px; text-align: center;">สถานะ</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 75px; text-align: center;">เวลามา</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 65px; text-align: center;">ดื่มนม</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 65px; text-align: center;">แปรงฟัน</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 120px; text-align: left;">หมายเหตุ</th>
    `;
  } else if (documentType === "milk") {
    tableHeaderCols = `
      <th style="border: 1px solid #1e293b; padding: 6px; width: 45px; text-align: center;">เลขที่</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: left;">ชื่อ - นามสกุล</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 130px; text-align: center;">ชนิดนม</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 100px; text-align: center;">การดื่ม (1 กล่อง)</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 140px; text-align: left;">หมายเหตุ</th>
    `;
  } else {
    tableHeaderCols = `
      <th style="border: 1px solid #1e293b; padding: 6px; width: 45px; text-align: center;">เลขที่</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: left;">ชื่อ - นามสกุล</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 130px; text-align: center;">อุปกรณ์แปรงฟัน</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 100px; text-align: center;">การแปรงฟัน</th>
      <th style="border: 1px solid #1e293b; padding: 6px; width: 140px; text-align: left;">ผลการตรวจ</th>
    `;
  }

  const tableRows = records
    .map((r) => {
      const statusText =
        r.status === "present"
          ? "<span style='color:#16a34a; font-weight:bold;'>✓ มา</span>"
          : r.status === "absent"
          ? "<span style='color:#dc2626; font-weight:bold;'>✕ ขาด</span>"
          : r.status === "leave"
          ? "<span style='color:#d97706; font-weight:bold;'>ลา</span>"
          : "<span style='color:#ea580c; font-weight:bold;'>สาย</span>";

      const timeDisplay =
        r.status === "present" || r.status === "late" ? r.arrivalTime || "07:45" : "-";

      const milkText = r.drankMilk
        ? "<span style='color:#16a34a; font-weight:bold;'>✓ ดื่มครบ</span>"
        : "<span style='color:#dc2626;'>✕ ไม่ดื่ม</span>";

      const teethText = r.brushedTeeth
        ? "<span style='color:#16a34a; font-weight:bold;'>✓ ปฏิบัติ</span>"
        : "<span style='color:#dc2626;'>✕ ไม่แปรง</span>";

      if (documentType === "attendance" || documentType === "all") {
        return `
          <tr>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center; font-weight: bold;">${r.number}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center; font-family: monospace;">${r.studentCode || `STU-${r.number}`}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px;">${r.name}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">${statusText}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center; font-family: monospace;">${timeDisplay}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">${milkText}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">${teethText}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; font-size: 13px;">${r.remark || (r.absentCountThisMonth && r.absentCountThisMonth >= 3 ? `ขาดสะสม ${r.absentCountThisMonth} วัน` : "")}</td>
          </tr>
        `;
      } else if (documentType === "milk") {
        return `
          <tr>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center; font-weight: bold;">${r.number}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px;">${r.name}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">นมพาสเจอร์ไรส์ รสจืด</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">${milkText}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; font-size: 13px;">${r.remark || (r.status === "absent" ? "ไม่ได้มาเรียน" : "ดื่มปกติ")}</td>
          </tr>
        `;
      } else {
        return `
          <tr>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center; font-weight: bold;">${r.number}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px;">${r.name}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">แปรง + ยาสีฟัน</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; text-align: center;">${teethText}</td>
            <td style="border: 1px solid #94a3b8; padding: 4px; font-size: 13px;">${r.remark || (r.brushedTeeth ? "สะอาดเรียบร้อย" : "ไม่ได้แปรง")}</td>
          </tr>
        `;
      }
    })
    .join("");

  const wordHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        @page Section1 {
          size: 21cm 29.7cm;
          margin: 1.5cm 1.5cm 1.5cm 1.5cm;
          mso-header-margin: 35.4pt;
          mso-footer-margin: 35.4pt;
        }
        div.Section1 { page: Section1; }
        body {
          font-family: 'TH Sarabun New', 'Angsana New', 'Sarabun', Tahoma, sans-serif;
          font-size: 14pt;
          line-height: 1.25;
          color: #0f172a;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
          margin-bottom: 12px;
          font-size: 13pt;
        }
        th {
          background-color: #f1f5f9;
        }
        .header-title {
          text-align: center;
          font-size: 17pt;
          font-weight: bold;
          margin-bottom: 2px;
        }
        .header-sub {
          text-align: center;
          font-size: 13pt;
          color: #334155;
          margin-bottom: 10px;
        }
        .summary-box {
          border: 1px solid #334155;
          padding: 8px 12px;
          background-color: #f8fafc;
          margin-top: 10px;
          font-size: 13pt;
        }
        .sig-table {
          width: 100%;
          border: none;
          margin-top: 35px;
          text-align: center;
        }
        .sig-table td {
          border: none;
          padding: 8px;
        }
      </style>
    </head>
    <body>
      <div class="Section1">
        <div class="header-title">${title}</div>
        <div class="header-sub">
          <strong>${schoolName}</strong> • ชั้น ${classNameTitle} • ข้อมูล ณ วันที่ ${formattedDate} (ประจำเดือน ${formattedMonth})<br>
          คุณครูประจำชั้น: ${teacherName}
        </div>

        <table>
          <thead>
            <tr>${tableHeaderCols}</tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>

        <div class="summary-box">
          <strong>สรุปสถิติประจำวัน:</strong> นักเรียนทั้งหมด ${records.length} คน |
          มาเรียน: <strong>${presentCount}</strong> คน (สาย ${lateCount} คน) (${Math.round((presentCount / (records.length || 1)) * 100)}%) |
          ขาดเรียน: <strong>${absentCount}</strong> คน |
          ลา: <strong>${leaveCount}</strong> คน |
          ดื่มนม: <strong>${milkCount}</strong> คน |
          แปรงฟัน: <strong>${teethCount}</strong> คน
        </div>

        <table class="sig-table">
          <tr>
            <td style="width: 50%;">
              ลงชื่อ..........................................................ครูประจำชั้น<br>
              (${teacherName})<br>
              ตำแหน่ง ครูประจำชั้น ${classNameTitle}
            </td>
            <td style="width: 50%;">
              ลงชื่อ..........................................................ผู้บริหารสถานศึกษา<br>
              (${directorName})<br>
              ตำแหน่ง ${directorName.includes("รักษาการ") ? "รักษาการในตำแหน่งผู้อำนวยการ" : "ผู้อำนวยการ"}${schoolName}
            </td>
          </tr>
        </table>
      </div>
    </body>
    </html>
  `;

  const blob = new Blob(["\ufeff", wordHtml], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `แบบบันทึก3เล่ม_${classNameTitle}_${dateStr}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
