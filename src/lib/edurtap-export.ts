// 📌 Export Engine สำหรับเครื่องมือวิจัยและประเมินผล RTAP
// ส่งออกไฟล์ Microsoft Excel (.xlsx) และ Word (.docx) ตามแบบฟอร์มมาตรฐานงานวิจัยและวิทยานิพนธ์

import ExcelJS from 'exceljs';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  AlignmentType,
  WidthType,
  ShadingType,
  BorderStyle,
} from 'docx';
import {
  IocAnalysisSummary,
  MCAnalysisSummary,
  SubjectiveAnalysisSummary,
  SurveyAnalysisSummary,
} from './edurtap-engine';

// Helper ดาวน์โหลด Blob ลงเครื่องผู้ใช้
function triggerDownload(blob: Blob, filename: string) {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================================
// 1. MODULE 01: IOC EXCEL & WORD EXPORT
// ============================================================================

export async function exportIOCExcel(summary: IocAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Class+ Research Tools';
  wb.created = new Date();

  const ws = wb.addWorksheet('ผลการวิเคราะห์ IOC', {
    views: [{ showGridLines: true }],
  });

  // Header Title
  ws.mergeCells('A1', `${String.fromCharCode(68 + summary.expertCount)}1`);
  const titleCell = ws.getCell('A1');
  titleCell.value = `แบบรายงานผลการประเมินความสอดคล้อง (IOC) - ${summary.title}`;
  titleCell.font = { name: 'TH Sarabun New', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  ws.getRow(1).height = 36;

  // Subtitle Metadata
  ws.mergeCells('A2', `${String.fromCharCode(68 + summary.expertCount)}2`);
  const subCell = ws.getCell('A2');
  subCell.value = `จำนวนผู้เชี่ยวชาญ: ${summary.expertCount} ท่าน | ข้อสอบทั้งหมด: ${summary.totalItems} ข้อ | ผ่านเกณฑ์: ${summary.passedCount} ข้อ (${summary.passedPercentage}%) | IOC เฉลี่ย: ${summary.meanIOC.toFixed(2)}`;
  subCell.font = { name: 'TH Sarabun New', size: 14, italic: true };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  // Table Columns Header
  const headers = ['ข้อที่', 'ข้อสอบ / วัตถุประสงค์'];
  for (let e = 1; e <= summary.expertCount; e++) {
    headers.push(`ผู้เชี่ยวชาญ ${e}`);
  }
  headers.push('รวม (ΣR)', 'IOC', 'S.D.', 'ผลการพิจารณา');

  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium' },
      bottom: { style: 'medium' },
      left: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  // Data Rows
  summary.items.forEach((item) => {
    const rowValues = [item.itemNo, `${item.questionText} (${item.objective})`];
    for (let e = 0; e < summary.expertCount; e++) {
      rowValues.push(item.ratings[e] ?? 0);
    }
    rowValues.push(item.sumScore, item.ioc, item.sd, item.conclusion);

    const row = ws.addRow(rowValues);
    row.height = 22;
    row.eachCell((cell, colIdx) => {
      cell.font = { name: 'TH Sarabun New', size: 13 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colIdx === 2) {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      }

      // Highlight Pass/Fail
      if (colIdx === rowValues.length) {
        if (item.isPassed) {
          cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: 'FF15803D' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        } else {
          cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: 'FFB91C1C' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        }
      }
    });
  });

  // Auto column widths
  ws.columns.forEach((col, idx) => {
    if (idx === 1) col.width = 45;
    else col.width = 15;
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `ผลการวิเคราะห์_IOC_${summary.title}.xlsx`
  );
}

export async function exportIOCWord(summary: IocAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const tableRows: TableRow[] = [];

  // Table Header
  const headerCells = [
    new TableCell({
      width: { size: 10, type: WidthType.PERCENTAGE },
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'ข้อที่', font: 'TH Sarabun New', size: 24, bold: true })] })],
    }),
    new TableCell({
      width: { size: 45, type: WidthType.PERCENTAGE },
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'ข้อคำถาม / วัตถุประสงค์', font: 'TH Sarabun New', size: 24, bold: true })] })],
    }),
    new TableCell({
      width: { size: 15, type: WidthType.PERCENTAGE },
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'รวม (ΣR)', font: 'TH Sarabun New', size: 24, bold: true })] })],
    }),
    new TableCell({
      width: { size: 15, type: WidthType.PERCENTAGE },
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'IOC', font: 'TH Sarabun New', size: 24, bold: true })] })],
    }),
    new TableCell({
      width: { size: 15, type: WidthType.PERCENTAGE },
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'การแปลผล', font: 'TH Sarabun New', size: 24, bold: true })] })],
    }),
  ];
  tableRows.push(new TableRow({ children: headerCells }));

  // Table Body Rows
  summary.items.forEach((item) => {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.itemNo), font: 'TH Sarabun New', size: 22 })] })],
          }),
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: `${item.questionText} (${item.objective})`, font: 'TH Sarabun New', size: 22 })] })],
          }),
          new TableCell({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.sumScore), font: 'TH Sarabun New', size: 22 })] })],
          }),
          new TableCell({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.ioc.toFixed(2), font: 'TH Sarabun New', size: 22, bold: true })] })],
          }),
          new TableCell({
            shading: { fill: item.isPassed ? 'DCFCE7' : 'FEE2E2', type: ShadingType.CLEAR },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: item.conclusion,
                    font: 'TH Sarabun New',
                    size: 22,
                    bold: true,
                    color: item.isPassed ? '15803D' : 'B91C1C',
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  });

  const doc = new Document({
    creator: 'Class+ Research Tools',
    title: `แบบรายงานผลการประเมิน IOC_${summary.title}`,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, bottom: 1440, left: 2160, right: 1440 }, // 1.5 inch left margin
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [
              new TextRun({
                text: 'แบบรายงานผลการตรวจสอบความตรงเชิงเนื้อหา (Content Validity: IOC)',
                font: 'TH Sarabun New',
                size: 32,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
            children: [
              new TextRun({
                text: summary.title,
                font: 'TH Sarabun New',
                size: 28,
                bold: true,
                color: '334155',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: `จำนวนผู้เชี่ยวชาญ: ${summary.expertCount} ท่าน | ข้อสอบทั้งหมด: ${summary.totalItems} ข้อ | ผ่านเกณฑ์: ${summary.passedCount} ข้อ (${summary.passedPercentage}%) | ค่าเฉลี่ย IOC: ${summary.meanIOC.toFixed(2)}`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          }),
          new Paragraph({
            spacing: { before: 400, after: 200 },
            children: [
              new TextRun({
                text: 'เกณฑ์การพิจารณา: ค่าดัชนี IOC ตั้งแต่ 0.50 ขึ้นไป ถือว่าข้อสอบมีความสอดคล้องกับวัตถุประสงค์ (ใช้ได้)',
                font: 'TH Sarabun New',
                size: 22,
                italics: true,
                color: '64748B',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 800 },
            children: [
              new TextRun({
                text: `ลงชื่อ .................................................... ผู้รายงาน\n(${evaluatorName})\nวันที่ ...... / ...... / ............`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `รายงานผล_IOC_${summary.title}.docx`);
}

// ============================================================================
// 2. MODULE 02: MULTIPLE CHOICE (MC) EXCEL & WORD EXPORT
// ============================================================================

export async function exportMCExcel(summary: MCAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Class+ Research Tools';

  const ws = wb.addWorksheet('วิเคราะห์ข้อสอบเลือกตอบ MC');

  // Title
  ws.mergeCells('A1', 'I1');
  const tCell = ws.getCell('A1');
  tCell.value = `รายงานการวิเคราะห์คุณภาพข้อสอบแบบเลือกตอบ (MC) - ${summary.title}`;
  tCell.font = { name: 'TH Sarabun New', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  tCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 36;

  // Subtitle Summary
  ws.mergeCells('A2', 'I2');
  const sCell = ws.getCell('A2');
  sCell.value = `ผู้เข้าสอบ: ${summary.totalStudents} คน | ข้อสอบ: ${summary.totalQuestions} ข้อ | ขนาดกลุ่มสูง-ต่ำ (n): ${summary.groupSize} คน | ความเชื่อมั่น KR-20: ${summary.kr20.toFixed(2)} | KR-21: ${summary.kr21.toFixed(2)} | คะแนนเฉลี่ย: ${summary.meanScore} (S.D. = ${summary.sd})`;
  sCell.font = { name: 'TH Sarabun New', size: 14, italic: true };
  sCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  // Header Row
  const headers = [
    'ข้อที่',
    'เฉลย',
    'กลุ่มสูงตอบถูก (RH)',
    'กลุ่มต่ำตอบถูก (RL)',
    'ค่าความยาก (p)',
    'การแปลผล p',
    'ค่าอำนาจจำแนก (r)',
    'การแปลผล r',
    'ผลการพิจารณา',
  ];
  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'TH Sarabun New', size: 13, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });

  // Items
  summary.items.forEach((item) => {
    const row = ws.addRow([
      item.itemNo,
      item.keyLabel,
      item.highCorrectCount,
      item.lowCorrectCount,
      item.p,
      item.pInterpretation,
      item.r,
      item.rInterpretation,
      item.conclusion,
    ]);
    row.height = 22;
    row.eachCell((cell, colIdx) => {
      cell.font = { name: 'TH Sarabun New', size: 13 };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };

      if (colIdx === 9) {
        if (item.isPassed) {
          cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: 'FF15803D' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        } else {
          cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: 'FFB91C1C' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        }
      }
    });
  });

  ws.columns.forEach((col) => {
    col.width = 18;
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `วิเคราะห์ข้อสอบ_MC_${summary.title}.xlsx`
  );
}

export async function exportMCWord(summary: MCAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const tableRows: TableRow[] = [];

  const headers = ['ข้อที่', 'เฉลย', 'RH', 'RL', 'ความยาก (p)', 'อำนาจจำแนก (r)', 'ผลการพิจารณา'];
  tableRows.push(
    new TableRow({
      children: headers.map(
        (h) =>
          new TableCell({
            shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, font: 'TH Sarabun New', size: 24, bold: true })] })],
          })
      ),
    })
  );

  summary.items.forEach((item) => {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.itemNo), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.keyLabel, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.highCorrectCount), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.lowCorrectCount), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${item.p.toFixed(2)} (${item.pInterpretation})`, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${item.r.toFixed(2)} (${item.rInterpretation})`, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({
            shading: { fill: item.isPassed ? 'DCFCE7' : 'FEE2E2', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.conclusion, font: 'TH Sarabun New', size: 22, bold: true, color: item.isPassed ? '15803D' : 'B91C1C' })] })],
          }),
        ],
      })
    );
  });

  const doc = new Document({
    creator: 'Class+ Research Tools',
    title: `วิเคราะห์ข้อสอบ_MC_${summary.title}`,
    sections: [
      {
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 2160, right: 1440 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [new TextRun({ text: 'รายงานผลการวิเคราะห์คุณภาพข้อสอบแบบเลือกตอบ (Multiple Choice)', font: 'TH Sarabun New', size: 32, bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [new TextRun({ text: summary.title, font: 'TH Sarabun New', size: 28, bold: true, color: '334155' })],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: `จำนวนผู้เข้าสอบ: ${summary.totalStudents} คน | ข้อสอบทั้งหมด: ${summary.totalQuestions} ข้อ | ขนาดกลุ่มสูง-ต่ำ (27%): ${summary.groupSize} คน\nความเชื่อมั่น KR-20 = ${summary.kr20.toFixed(2)} | KR-21 = ${summary.kr21.toFixed(2)} | คะแนนเฉลี่ย = ${summary.meanScore} | S.D. = ${summary.sd}`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows }),
          new Paragraph({
            spacing: { before: 400, after: 200 },
            children: [
              new TextRun({
                text: 'เกณฑ์การคัดเลือก: ค่าความยาก (p) ระหว่าง 0.20 - 0.80 และค่าอำนาจจำแนก (r) ตั้งแต่ 0.20 ขึ้นไป',
                font: 'TH Sarabun New',
                size: 22,
                italics: true,
                color: '64748B',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 600 },
            children: [
              new TextRun({
                text: `ลงชื่อ .................................................... ผู้รายงาน\n(${evaluatorName})\nวันที่ ...... / ...... / ............`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `รายงานวิเคราะห์ข้อสอบ_MC_${summary.title}.docx`);
}

// ============================================================================
// 3. MODULE 03: SUBJECTIVE (ESSAY) EXCEL & WORD EXPORT
// ============================================================================

export async function exportSubjectiveExcel(summary: SubjectiveAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Class+ Research Tools';

  const ws = wb.addWorksheet('วิเคราะห์ข้อสอบอัตนัย');

  ws.mergeCells('A1', 'H1');
  const tCell = ws.getCell('A1');
  tCell.value = `รายงานผลการวิเคราะห์ข้อสอบอัตนัย (Whitney & Sabers Method) - ${summary.title}`;
  tCell.font = { name: 'TH Sarabun New', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  tCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 36;

  ws.mergeCells('A2', 'H2');
  const sCell = ws.getCell('A2');
  sCell.value = `ผู้ตอบ: ${summary.totalStudents} คน | ข้อสอบ: ${summary.totalQuestions} ข้อ | ความเชื่อมั่น Cronbach's Alpha (α) = ${summary.cronbachAlpha.toFixed(3)} | คะแนนเฉลี่ย: ${summary.meanTotalScore} (S.D. = ${summary.sdTotal})`;
  sCell.font = { name: 'TH Sarabun New', size: 14, italic: true };
  sCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  const headers = ['ข้อที่', 'คะแนนเต็ม', 'ΣSH (กลุ่มสูง)', 'ΣSL (กลุ่มต่ำ)', 'ความยาก (P)', 'แปลผล P', 'อำนาจจำแนก (D)', 'แปลผล D', 'ผลการพิจารณา'];
  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'TH Sarabun New', size: 13, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });

  summary.items.forEach((item) => {
    const row = ws.addRow([
      item.itemNo,
      item.maxScore,
      item.sumHigh,
      item.sumLow,
      item.p,
      item.pInterpretation,
      item.d,
      item.dInterpretation,
      item.conclusion,
    ]);
    row.height = 22;
    row.eachCell((cell, colIdx) => {
      cell.font = { name: 'TH Sarabun New', size: 13 };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      if (colIdx === 9) {
        cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: item.isPassed ? 'FF15803D' : 'FFB91C1C' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: item.isPassed ? 'FFDCFCE7' : 'FFFEE2E2' } };
      }
    });
  });

  ws.columns.forEach((col) => {
    col.width = 18;
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `วิเคราะห์ข้อสอบอัตนัย_${summary.title}.xlsx`
  );
}

export async function exportSubjectiveWord(summary: SubjectiveAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const tableRows: TableRow[] = [];

  const headers = ['ข้อที่', 'คะแนนเต็ม', 'ΣSH', 'ΣSL', 'ความยาก (P)', 'อำนาจจำแนก (D)', 'ผลการพิจารณา'];
  tableRows.push(
    new TableRow({
      children: headers.map(
        (h) =>
          new TableCell({
            shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, font: 'TH Sarabun New', size: 24, bold: true })] })],
          })
      ),
    })
  );

  summary.items.forEach((item) => {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.itemNo), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.maxScore), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.sumHigh), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.sumLow), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${item.p.toFixed(2)} (${item.pInterpretation})`, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${item.d.toFixed(2)} (${item.dInterpretation})`, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({
            shading: { fill: item.isPassed ? 'DCFCE7' : 'FEE2E2', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.conclusion, font: 'TH Sarabun New', size: 22, bold: true, color: item.isPassed ? '15803D' : 'B91C1C' })] })],
          }),
        ],
      })
    );
  });

  const doc = new Document({
    creator: 'Class+ Research Tools',
    title: `วิเคราะห์ข้อสอบอัตนัย_${summary.title}`,
    sections: [
      {
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 2160, right: 1440 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [new TextRun({ text: 'รายงานผลการวิเคราะห์คุณภาพข้อสอบอัตนัย (Whitney & Sabers Method)', font: 'TH Sarabun New', size: 32, bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [new TextRun({ text: summary.title, font: 'TH Sarabun New', size: 28, bold: true, color: '334155' })],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: `จำนวนผู้ตอบ: ${summary.totalStudents} คน | ข้อสอบทั้งหมด: ${summary.totalQuestions} ข้อ | ขนาดกลุ่มสูง-ต่ำ (27%): ${summary.groupSize} คน\nค่าความเชื่อมั่น Cronbach's Alpha (α) = ${summary.cronbachAlpha.toFixed(3)} | คะแนนเฉลี่ย = ${summary.meanTotalScore} | S.D. = ${summary.sdTotal}`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows }),
          new Paragraph({
            spacing: { before: 400, after: 200 },
            children: [
              new TextRun({
                text: 'เกณฑ์การคัดเลือก: ค่าความยาก (P) ระหว่าง 0.20 - 0.80 และค่าอำนาจจำแนก (D) ตั้งแต่ 0.20 ขึ้นไป',
                font: 'TH Sarabun New',
                size: 22,
                italics: true,
                color: '64748B',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 600 },
            children: [
              new TextRun({
                text: `ลงชื่อ .................................................... ผู้รายงาน\n(${evaluatorName})\nวันที่ ...... / ...... / ............`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `รายงานวิเคราะห์ข้อสอบอัตนัย_${summary.title}.docx`);
}

// ============================================================================
// 4. MODULE 04: QUESTIONNAIRE / SURVEY EXCEL & WORD EXPORT
// ============================================================================

export async function exportSurveyExcel(summary: SurveyAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Class+ Research Tools';

  const ws = wb.addWorksheet('วิเคราะห์แบบสอบถาม');

  ws.mergeCells('A1', 'F1');
  const tCell = ws.getCell('A1');
  tCell.value = `รายงานผลการวิเคราะห์แบบสอบถาม (Item-Total Correlation & Cronbach's Alpha) - ${summary.title}`;
  tCell.font = { name: 'TH Sarabun New', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  tCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 36;

  ws.mergeCells('A2', 'F2');
  const sCell = ws.getCell('A2');
  sCell.value = `ผู้ตอบ: ${summary.totalRespondents} คน | ข้อคำถาม: ${summary.totalQuestions} ข้อ | ความเชื่อมั่น Cronbach's Alpha (α) = ${summary.cronbachAlpha.toFixed(3)} (${summary.alphaInterpretation}) | คะแนนเฉลี่ย: ${summary.meanTotalScore} (S.D. = ${summary.sdTotal})`;
  sCell.font = { name: 'TH Sarabun New', size: 14, italic: true };
  sCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  const headers = ['ข้อที่', 'ข้อคำถาม', 'ค่าเฉลี่ย (Mean)', 'S.D.', 'อำนาจจำแนก (r_xy)', 'การแปลผล'];
  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'TH Sarabun New', size: 13, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });

  summary.items.forEach((item) => {
    const row = ws.addRow([
      item.itemNo,
      item.questionText,
      item.mean,
      item.sd,
      item.itemTotalR,
      item.conclusion,
    ]);
    row.height = 22;
    row.eachCell((cell, colIdx) => {
      cell.font = { name: 'TH Sarabun New', size: 13 };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      if (colIdx === 2) {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      }
      if (colIdx === 6) {
        cell.font = { name: 'TH Sarabun New', size: 13, bold: true, color: { argb: item.isPassed ? 'FF15803D' : 'FFB91C1C' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: item.isPassed ? 'FFDCFCE7' : 'FFFEE2E2' } };
      }
    });
  });

  ws.columns.forEach((col, idx) => {
    if (idx === 1) col.width = 45;
    else col.width = 18;
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `วิเคราะห์แบบสอบถาม_${summary.title}.xlsx`
  );
}

export async function exportSurveyWord(summary: SurveyAnalysisSummary, evaluatorName = 'คุณครู/ผู้วิจัย') {
  const tableRows: TableRow[] = [];

  const headers = ['ข้อที่', 'ข้อคำถาม', 'ค่าเฉลี่ย', 'S.D.', 'อำนาจจำแนก (r_xy)', 'การแปลผล'];
  tableRows.push(
    new TableRow({
      children: headers.map(
        (h, idx) =>
          new TableCell({
            width: { size: idx === 1 ? 45 : 11, type: WidthType.PERCENTAGE },
            shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, font: 'TH Sarabun New', size: 24, bold: true })] })],
          })
      ),
    })
  );

  summary.items.forEach((item) => {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(item.itemNo), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: item.questionText, font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.mean.toFixed(2), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.sd.toFixed(2), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.itemTotalR.toFixed(3), font: 'TH Sarabun New', size: 22 })] })] }),
          new TableCell({
            shading: { fill: item.isPassed ? 'DCFCE7' : 'FEE2E2', type: ShadingType.CLEAR },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: item.conclusion, font: 'TH Sarabun New', size: 22, bold: true, color: item.isPassed ? '15803D' : 'B91C1C' })] })],
          }),
        ],
      })
    );
  });

  const doc = new Document({
    creator: 'Class+ Research Tools',
    title: `วิเคราะห์แบบสอบถาม_${summary.title}`,
    sections: [
      {
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 2160, right: 1440 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [new TextRun({ text: 'รายงานผลการวิเคราะห์คุณภาพแบบสอบถาม (Item-Total Correlation & Cronbach\'s Alpha)', font: 'TH Sarabun New', size: 30, bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [new TextRun({ text: summary.title, font: 'TH Sarabun New', size: 28, bold: true, color: '334155' })],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: `จำนวนผู้ตอบ: ${summary.totalRespondents} คน | ข้อคำถามทั้งหมด: ${summary.totalQuestions} ข้อ | สเกล 5 ระดับ\nค่าความเชื่อมั่น Cronbach's Alpha (α) = ${summary.cronbachAlpha.toFixed(3)} (${summary.alphaInterpretation})\nคะแนนเฉลี่ยรวม = ${summary.meanTotalScore} | S.D. = ${summary.sdTotal}`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows }),
          new Paragraph({
            spacing: { before: 400, after: 200 },
            children: [
              new TextRun({
                text: 'เกณฑ์การคัดเลือก: ค่าอำนาจจำแนก (r_xy) ตั้งแต่ 0.20 ขึ้นไป และค่าความเชื่อมั่น Cronbach\'s Alpha ตั้งแต่ 0.70 ขึ้นไป',
                font: 'TH Sarabun New',
                size: 22,
                italics: true,
                color: '64748B',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 600 },
            children: [
              new TextRun({
                text: `ลงชื่อ .................................................... ผู้รายงาน\n(${evaluatorName})\nวันที่ ...... / ...... / ............`,
                font: 'TH Sarabun New',
                size: 24,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `รายงานวิเคราะห์แบบสอบถาม_${summary.title}.docx`);
}

// ============================================================================
// 5. RESEARCH APPENDIX PDF / PRINT GENERATOR (A4 SARABUN 16PT)
// ============================================================================

export function exportResearchAppendixPDF(
  moduleType: 'ioc' | 'mc' | 'essay' | 'survey',
  summary: IocAnalysisSummary | MCAnalysisSummary | SubjectiveAnalysisSummary | SurveyAnalysisSummary,
  evaluatorName = 'คุณครู/ผู้วิจัย'
) {
  if (typeof window === 'undefined') return;

  let titleHeader = '';
  let subInfoHtml = '';
  let tableHtml = '';
  let footnoteHtml = '';

  if (moduleType === 'ioc') {
    const s = summary as IocAnalysisSummary;
    titleHeader = 'ตารางวิเคราะห์ค่าดัชนีความสอดคล้องของข้อสอบกับจุดประสงค์เชิงพฤติกรรม (IOC)';
    subInfoHtml = `ชื่อเครื่องมือวิจัย: <strong>${s.title}</strong><br/>จำนวนผู้เชี่ยวชาญ: ${s.expertCount} ท่าน | จำนวนข้อทั้งหมด: ${s.totalItems} ข้อ | ผ่านเกณฑ์: ${s.passedCount} ข้อ (${s.passedPercentage}%) | ค่าเฉลี่ย IOC: ${s.meanIOC.toFixed(2)}`;
    const expHeaders = Array.from({ length: s.expertCount }, (_, i) => `<th>คนที่ ${i + 1}</th>`).join('');
    const rows = s.items
      .map(
        (it) => `
      <tr>
        <td style="text-align:center;">${it.itemNo}</td>
        <td style="text-align:left;">${it.questionText}</td>
        ${it.ratings.map((r) => `<td style="text-align:center;">${r > 0 ? `+${r}` : r}</td>`).join('')}
        <td style="text-align:center;font-weight:bold;">${it.sumScore}</td>
        <td style="text-align:center;font-weight:bold;">${it.ioc.toFixed(2)}</td>
        <td style="text-align:center;">${it.sd.toFixed(2)}</td>
        <td style="text-align:center;font-weight:bold;">${it.conclusion}</td>
      </tr>`
      )
      .join('');
    tableHtml = `
      <table>
        <thead>
          <tr>
            <th rowspan="2" style="width:45px;">ข้อที่</th>
            <th rowspan="2">รายการข้อคำถาม / จุดประสงค์</th>
            <th colspan="${s.expertCount}">คะแนนความคิดเห็นของผู้เชี่ยวชาญ</th>
            <th rowspan="2" style="width:55px;">รวม (ΣR)</th>
            <th rowspan="2" style="width:60px;">ค่า IOC</th>
            <th rowspan="2" style="width:55px;">S.D.</th>
            <th rowspan="2" style="width:90px;">การแปลผล</th>
          </tr>
          <tr>${expHeaders}</tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
    footnoteHtml = 'เกณฑ์การพิจารณา: ค่าดัชนีความสอดคล้อง (IOC) ตั้งแต่ 0.50 ขึ้นไป ถือว่ามีความเที่ยงตรงตามเนื้อหา (ใช้ได้)';
  } else if (moduleType === 'mc') {
    const s = summary as MCAnalysisSummary;
    titleHeader = 'ตารางวิเคราะห์ค่าความยากง่าย (p) ค่าอำนาจจำแนก (r / B-Index) และค่าความเชื่อมั่นของแบบทดสอบปรนัย';
    subInfoHtml = `ชื่อแบบทดสอบ: <strong>${s.title}</strong><br/>จำนวนผู้เข้าสอบ: ${s.totalStudents} คน | จำนวนข้อสอบ: ${s.totalQuestions} ข้อ | ขนาดกลุ่มสูง-ต่ำ: ${s.groupSize} คน | จุดตัดอิงเกณฑ์ (C): ${s.cutOffScore} คะแนน<br/>ค่าความเชื่อมั่นทั้งฉบับ KR-20 = <strong>${(s.selectedKr20 ?? s.kr20).toFixed(2)}</strong> | KR-21 = <strong>${s.kr21.toFixed(2)}</strong> | ความเชื่อมั่นอิงเกณฑ์ของ Lovett (r<sub>cc</sub>) = <strong>${(s.selectedLovettRcc ?? s.lovettRcc ?? 0).toFixed(2)}</strong> | คะแนนเฉลี่ย = ${s.meanScore.toFixed(2)} (S.D. = ${s.sd.toFixed(2)})`;
    const rows = s.items
      .map(
        (it) => `
      <tr>
        <td style="text-align:center;">${it.itemNo}</td>
        <td style="text-align:center;">${it.highCorrectCount}</td>
        <td style="text-align:center;">${it.lowCorrectCount}</td>
        <td style="text-align:center;font-weight:bold;">${it.p.toFixed(2)}</td>
        <td style="text-align:center;">${it.pInterpretation}</td>
        <td style="text-align:center;font-weight:bold;">${it.r.toFixed(2)}</td>
        <td style="text-align:center;">${it.rInterpretation}</td>
        <td style="text-align:center;">${(it.bIndex ?? 0).toFixed(2)}</td>
        <td style="text-align:center;font-weight:bold;">${it.conclusion}</td>
      </tr>`
      )
      .join('');
    tableHtml = `
      <table>
        <thead>
          <tr>
            <th>ข้อที่</th>
            <th>กลุ่มสูงตอบถูก (H)</th>
            <th>กลุ่มต่ำตอบถูก (L)</th>
            <th>ความยาก (p)</th>
            <th>แปลผล p</th>
            <th>อำนาจจำแนก (r)</th>
            <th>แปลผล r</th>
            <th>B-Index</th>
            <th>ผลการพิจารณา</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
    footnoteHtml = 'เกณฑ์การคัดเลือกข้อสอบ: ค่าความยากง่าย (p) อยู่ระหว่าง 0.20 - 0.80 และค่าอำนาจจำแนก (r หรือ B-Index) ตั้งแต่ 0.20 ขึ้นไป';
  } else if (moduleType === 'essay') {
    const s = summary as SubjectiveAnalysisSummary;
    titleHeader = 'ตารางวิเคราะห์ค่าความยากง่าย (P) ค่าอำนาจจำแนก (r) และความเชื่อมั่นของแบบทดสอบอัตนัย';
    subInfoHtml = `ชื่อแบบทดสอบอัตนัย: <strong>${s.title}</strong><br/>จำนวนผู้เข้าสอบ: ${s.totalStudents} คน | จำนวนข้อสอบ: ${s.totalQuestions} ข้อ | ขนาดกลุ่มสูง-ต่ำ: ${s.groupSize} คน<br/>ค่าความเชื่อมั่นสัมประสิทธิ์แอลฟาของครอนบาค (Cronbach's Alpha) = <strong>${(s.selectedCronbachAlpha ?? s.cronbachAlpha).toFixed(3)}</strong> | คะแนนเฉลี่ยรวม = ${s.meanTotalScore.toFixed(2)} (S.D. = ${s.sdTotal.toFixed(2)})`;
    const rows = s.items
      .map(
        (it) => `
      <tr>
        <td style="text-align:center;">${it.itemNo}</td>
        <td style="text-align:center;">${it.maxScore}</td>
        <td style="text-align:center;">${it.sumHigh}</td>
        <td style="text-align:center;">${it.sumLow}</td>
        <td style="text-align:center;font-weight:bold;">${(it.p3 ?? it.p).toFixed(3)}</td>
        <td style="text-align:center;">${it.pInterpretation}</td>
        <td style="text-align:center;font-weight:bold;">${(it.d3 ?? it.d).toFixed(3)}</td>
        <td style="text-align:center;">${it.dInterpretation}</td>
        <td style="text-align:center;font-weight:bold;">${it.conclusion}</td>
      </tr>`
      )
      .join('');
    tableHtml = `
      <table>
        <thead>
          <tr>
            <th>ข้อที่</th>
            <th>คะแนนเต็ม (I)</th>
            <th>กลุ่มสูง (ΣX<sub>H</sub>)</th>
            <th>กลุ่มต่ำ (ΣX<sub>L</sub>)</th>
            <th>ความยาก (P)</th>
            <th>แปลผล P</th>
            <th>อำนาจจำแนก (r)</th>
            <th>แปลผล r</th>
            <th>ผลการพิจารณา</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
    footnoteHtml = 'เกณฑ์การคัดเลือกข้อสอบอัตนัย: ค่าความยาก (P) 0.20 - 0.80 และค่าอำนาจจำแนก (r) ตั้งแต่ 0.20 ขึ้นไป';
  } else {
    const s = summary as SurveyAnalysisSummary;
    titleHeader = 'ตารางวิเคราะห์ค่าเฉลี่ย (Mean) ส่วนเบี่ยงเบนมาตรฐาน (S.D.) อำนาจจำแนกรายข้อ และความเชื่อมั่นของแบบสอบถาม';
    subInfoHtml = `ชื่อแบบสอบถาม: <strong>${s.title}</strong><br/>จำนวนผู้ตอบแบบสอบถาม: ${s.totalRespondents} คน | จำนวนข้อคำถาม: ${s.totalQuestions} ข้อ (มาตรวัดประมาณค่า ${s.scalePoints} ระดับ)<br/>ค่าความเชื่อมั่นสัมประสิทธิ์แอลฟาของครอนบาค (Cronbach's Alpha) = <strong>${(s.selectedCronbachAlpha ?? s.cronbachAlpha).toFixed(3)}</strong> (${s.alphaInterpretation})`;
    const rows = s.items
      .map(
        (it) => `
      <tr>
        <td style="text-align:center;">${it.itemNo}</td>
        <td style="text-align:left;">${it.questionText}</td>
        <td style="text-align:center;">${it.mean.toFixed(2)}</td>
        <td style="text-align:center;">${it.sd.toFixed(2)}</td>
        <td style="text-align:center;font-weight:bold;">${it.itemTotalR.toFixed(3)}${it.isSignificant05 ? '*' : ''}</td>
        <td style="text-align:center;">${it.tStat !== undefined ? it.tStat.toFixed(2) : '-'}</td>
        <td style="text-align:center;font-weight:bold;">${it.conclusion}</td>
      </tr>`
      )
      .join('');
    tableHtml = `
      <table>
        <thead>
          <tr>
            <th style="width:45px;">ข้อที่</th>
            <th>รายการข้อคำถาม</th>
            <th style="width:70px;">ค่าเฉลี่ย (X̄)</th>
            <th style="width:65px;">S.D.</th>
            <th style="width:95px;">อำนาจจำแนก (r)</th>
            <th style="width:65px;">ค่า t</th>
            <th style="width:110px;">ผลการพิจารณา</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
    footnoteHtml = '* มีนัยสำคัญทางสถิติที่ระดับ .05 | เกณฑ์คัดเลือกข้อคำถาม: ค่าสหสัมพันธ์ระหว่างคะแนนรายข้อกับคะแนนรวม (Corrected Item-Total Correlation) ตั้งแต่ 0.20 ขึ้นไป';
  }

  const printWin = window.open('', '_blank', 'width=960,height=800');
  if (!printWin) {
    window.print();
    return;
  }

  printWin.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${titleHeader}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 25mm 20mm 25mm 30mm; }
    body {
      font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
      font-size: 15px;
      line-height: 1.5;
      color: #0F172A;
      margin: 0;
      padding: 20px;
    }
    h1 { font-size: 18px; font-weight: 700; text-align: center; margin: 0 0 6px 0; }
    .subinfo { text-align: center; font-size: 14px; margin-bottom: 16px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-variant-numeric: tabular-nums; }
    th, td { border: 1px solid #334155; padding: 5px 8px; font-size: 14px; }
    th { background-color: #F1F5F9; font-weight: 700; text-align: center; }
    .footnote { margin-top: 12px; font-size: 13px; color: #475569; font-style: italic; }
    .sign { margin-top: 36px; text-align: right; padding-right: 24px; font-size: 15px; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;display:flex;justify-content:flex-end;gap:8px;">
    <button onclick="window.print()" style="background:#2563EB;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-family:inherit;font-weight:700;cursor:pointer;">พิมพ์ / บันทึกเป็น PDF สำหรับภาคผนวกวิจัย</button>
    <button onclick="window.close()" style="background:#E2E8F0;color:#0F172A;border:none;padding:8px 14px;border-radius:6px;font-family:inherit;cursor:pointer;">ปิดหน้าต่าง</button>
  </div>
  <h1>${titleHeader}</h1>
  <div class="subinfo">${subInfoHtml}</div>
  ${tableHtml}
  <div class="footnote">${footnoteHtml}</div>
  <div class="sign">
    ลงชื่อ ............................................................ ผู้วิเคราะห์/ผู้วิจัย<br/>
    (${evaluatorName})<br/>
    วันที่ ........ / ................ / ................
  </div>
  <script>setTimeout(() => { window.focus(); }, 300);</script>
</body>
</html>`);
  printWin.document.close();
}
