// 📌 หน้าที่: สร้างไฟล์ Word (.docx จริง ผ่าน docx) จาก DocModel (SYSTEM-11 / R6) — ตาราง/ข้อความแก้ไขได้ ไม่ใช่รูป ไม่ใช่ HTML
// - A4 · รายวันแนวตั้ง / ช่วงวัน+สรุปแนวนอน · หัวตารางซ้ำทุกหน้า · แถวไม่ตัดข้ามหน้า · เลขหน้าท้ายกระดาษ
// - ตารางกว้าง (รายชื่อ × วันที่) แบ่งเป็นชุดวันที่ ชื่อซ้ำทุกชุด (ไม่ย่อทั้งเดือนจนอ่านไม่ออก)
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { splitWideTable, type CellValue, type DocModel, type DocTable } from "./export-model";

const FONT = "TH Sarabun New";
const font = { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT };
const A4 = { width: 11906, height: 16838 }; // DXA
const MARGIN = 850; // ~1.5 ซม.

const run = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
  new TextRun({ text, bold: opts.bold, font, size: opts.size ?? 28, sizeComplexScript: opts.size ?? 28 });
const para = (text: string, opts: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number; keepNext?: boolean } = {}) =>
  new Paragraph({ children: [run(text, opts)], alignment: opts.align, spacing: { after: opts.after ?? 60 }, keepNext: opts.keepNext });

const cellText = (v: CellValue): string => (v === null || v === undefined ? "" : v instanceof Date ? v.toLocaleDateString("th-TH") : String(v));

function tableOf(t: DocTable, contentWidth: number, size: number): Table {
  const total = t.columns.reduce((n, c) => n + c.width, 0);
  const widths = t.columns.map((c) => Math.floor((c.width / total) * contentWidth));
  widths[widths.length - 1] += contentWidth - widths.reduce((a, b) => a + b, 0);
  const edge = { style: BorderStyle.SINGLE, size: 4, color: "94A3B8" };
  const borders = { top: edge, bottom: edge, left: edge, right: edge };
  const align = (a?: string) => (a === "center" ? AlignmentType.CENTER : a === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT);
  const cell = (text: string, i: number, opts: { bold?: boolean; header?: boolean }) =>
    new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      borders,
      verticalAlign: VerticalAlign.TOP,
      shading: opts.header ? { type: ShadingType.CLEAR, fill: "F1F5F9", color: "auto" } : undefined,
      margins: { top: 30, bottom: 30, left: 60, right: 60 },
      children: [new Paragraph({ alignment: opts.header ? AlignmentType.CENTER : align(t.columns[i].align), children: [run(text, { bold: opts.bold || opts.header, size })] })],
    });
  const rows = [
    new TableRow({ tableHeader: true, cantSplit: true, children: t.columns.map((c, i) => cell(c.label, i, { header: true })) }),
    ...t.rows.map((r) => new TableRow({ cantSplit: true, children: t.columns.map((c, i) => cell(cellText(r[c.key] ?? null), i, {})) })),
    ...(t.footRows ?? []).map((r) => new TableRow({ cantSplit: true, children: t.columns.map((c, i) => cell(cellText(r[c.key] ?? null), i, { bold: true })) })),
  ];
  return new Table({ width: { size: contentWidth, type: WidthType.DXA }, columnWidths: widths, rows });
}

export async function buildDocx(model: DocModel): Promise<Blob | Buffer> {
  const landscape = model.orientation === "landscape";
  const contentWidth = (landscape ? A4.height : A4.width) - MARGIN * 2;
  const tableSize = landscape ? 24 : 28; // 12pt / 14pt (TH Sarabun)
  const children: Array<Paragraph | Table> = [];
  children.push(para(model.title, { bold: true, size: 36, align: AlignmentType.CENTER, after: 120 }));
  for (const [label, value] of model.headerLines) {
    children.push(new Paragraph({ spacing: { after: 20 }, children: [run(`${label}: `, { bold: true }), run(value || "....................................................")] }));
  }
  for (const section of model.sections) {
    children.push(para(section.title, { bold: true, size: 32, after: 60, keepNext: true }));
    for (const b of section.badges) children.push(para(`【${b}】`, { bold: true, keepNext: true }));
    for (const n of section.notes) children.push(para(n, { keepNext: !!section.table }));
    if (section.table) {
      const parts = landscape ? splitWideTable(section.table, 14) : [section.table];
      parts.forEach((part, i) => {
        if (parts.length > 1) children.push(para(`ชุดที่ ${i + 1}/${parts.length}`, { size: 24, keepNext: true }));
        children.push(tableOf(part, contentWidth, tableSize));
        children.push(para("", { after: 120 }));
      });
    }
  }
  children.push(para("คำอธิบาย", { bold: true, keepNext: true }));
  for (const l of model.legend) children.push(para(l, { size: 24 }));
  for (const f of model.footnotes) children.push(para(f, { size: 22 }));
  children.push(para("", { after: 240 }));
  for (const role of model.signatures) {
    children.push(para(`ลงชื่อ ........................................................ ${role}`, { keepNext: true }));
    children.push(para("(........................................................)   วันที่ ........ / ........ / ........", { after: 240 }));
  }

  const doc = new Document({
    creator: "Class+ Teacher Hub",
    title: model.title,
    styles: { default: { document: { run: { font, size: 28, sizeComplexScript: 28 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: A4.width, height: A4.height, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
            margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ font, size: 22, sizeComplexScript: 22, children: [`${model.title} · หน้า `, PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES] })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  return typeof window === "undefined" ? Packer.toBuffer(doc) : Packer.toBlob(doc);
}
