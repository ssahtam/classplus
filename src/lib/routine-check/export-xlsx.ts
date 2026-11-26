// 📌 หน้าที่: สร้างไฟล์ Excel (.xlsx จริง ผ่าน ExcelJS) จาก DocModel (SYSTEM-11 / R6)
// - ตัวเลข = number · วันที่ = Date (คอลัมน์วันที่ในแบบช่วงวัน) · ข้อความผู้ใช้ = ข้อความเสมอ (ไม่เขียนเป็นสูตร)
// - หัวตาราง freeze · ความกว้างคอลัมน์ · wrap text · พื้นที่พิมพ์ A4 + หัวตารางซ้ำทุกหน้า
import ExcelJS from "exceljs";
import type { CellValue, DocModel, DocTable } from "./export-model";

const FONT = "TH Sarabun New";
const thin = { style: "thin" as const, color: { argb: "FF94A3B8" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

/** ค่า 'd:YYYY-MM-DD' ของคอลัมน์วันที่ → Date (UTC เที่ยงคืน = วันนั้นใน Excel) */
const dateOfKey = (key: string) => (key.startsWith("d:") ? new Date(`${key.slice(2)}T00:00:00Z`) : null);

function widthOf(table: DocTable | null, index: number): number {
  const c = table?.columns[index];
  if (!c) return 12;
  if (c.key.startsWith("d:")) return 9;
  if (c.kind === "number") return Math.max(8, Math.round(c.width * 1.3));
  return Math.max(8, Math.min(48, Math.round(c.width * 1.3)));
}

/** ข้อความคงเป็นข้อความ: ExcelJS เขียนสตริงเป็น shared string เสมอ (สูตรต้องใช้ { formula }) */
const textValue = (v: CellValue): ExcelJS.CellValue => (v === null ? null : v);

export async function buildXlsx(model: DocModel): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Class+ Teacher Hub";
  wb.created = new Date(model.generatedAt);
  const ws = wb.addWorksheet(model.form === "daily" ? "บันทึกรายวัน" : model.form === "range" ? "บันทึกช่วงวัน" : "สรุปกิจกรรม", {
    pageSetup: {
      paperSize: 9, // A4
      orientation: model.orientation,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: `&L${model.title}&Rหน้า &P / &N` },
  });
  const mainTable = model.sections.find((s) => s.table)?.table ?? null;
  const ncols = Math.max(4, mainTable?.columns.length ?? 4);
  ws.columns = Array.from({ length: ncols }, (_, i) => ({ width: widthOf(mainTable, i) }));
  const base = { name: FONT, size: 14 };

  const textRow = (text: string, opts: { bold?: boolean; size?: number; fill?: string } = {}) => {
    const row = ws.addRow([text]);
    ws.mergeCells(row.number, 1, row.number, ncols);
    const cell = row.getCell(1);
    cell.font = { ...base, bold: opts.bold, size: opts.size ?? base.size };
    cell.alignment = { wrapText: true, vertical: "top" };
    if (opts.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opts.fill } };
    row.height = Math.max(20, Math.ceil(text.length / (ncols * 9)) * 20);
    return row;
  };

  textRow(model.title, { bold: true, size: 18 }).height = 32;
  // ป้ายหัวเอกสารกินคอลัมน์ 1–2 (ไม่ถูกตัด) · ค่ากินคอลัมน์ที่เหลือ — ว่าง = เว้นว่างให้กรอก
  for (const [label, value] of model.headerLines) {
    const row = ws.addRow([label, null, value || null]);
    ws.mergeCells(row.number, 1, row.number, 2);
    if (ncols > 3) ws.mergeCells(row.number, 3, row.number, ncols);
    row.getCell(1).font = { ...base, bold: true };
    row.getCell(3).font = base;
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    const valueWidth = ws.columns.slice(2).reduce((n, c) => n + (c.width ?? 10), 0);
    row.height = Math.max(22, Math.ceil(((value || "").length * 1.1) / Math.max(10, valueWidth)) * 22);
  }
  ws.addRow([]);

  let headerRowNumber: number | null = null;
  for (const section of model.sections) {
    textRow(section.title, { bold: true, size: 16 });
    for (const b of section.badges) textRow(b, { bold: true, fill: b.startsWith("ร่าง") ? "FFFEF3C7" : "FFECFDF5" });
    for (const n of section.notes) textRow(n);
    if (section.table) {
      const t = section.table;
      const head = ws.addRow(t.columns.map((c) => dateOfKey(c.key) ?? c.label));
      head.eachCell((cell, i) => {
        const col = t.columns[i - 1];
        cell.font = { ...base, bold: true };
        cell.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
        cell.border = border;
        if (col && dateOfKey(col.key)) cell.numFmt = "d/m";
      });
      // ความสูงหัวตารางตามข้อความที่ยาวที่สุดเทียบความกว้างคอลัมน์ (ไม่ตัดข้อความ ไม่สูงเกินจำเป็น)
      const lines = Math.max(1, ...t.columns.map((c, i) => Math.ceil((c.label.length * 1.15) / Math.max(4, ws.getColumn(i + 1).width ?? 10))));
      head.height = Math.min(80, 20 * lines + 8);
      if (headerRowNumber === null) headerRowNumber = head.number;
      const writeRows = (rows: Array<Record<string, CellValue>>, bold: boolean) => {
        for (const r of rows) {
          const row = ws.addRow(t.columns.map((c) => textValue(r[c.key] ?? null)));
          row.eachCell({ includeEmpty: true }, (cell, i) => {
            const col = t.columns[i - 1];
            cell.font = { ...base, bold };
            cell.border = border;
            cell.alignment = { wrapText: true, vertical: "top", horizontal: col?.align ?? "left" };
          });
        }
      };
      writeRows(t.rows, false);
      writeRows(t.footRows ?? [], true);
    }
    ws.addRow([]);
  }
  textRow("คำอธิบาย", { bold: true });
  for (const l of model.legend) textRow(l);
  ws.addRow([]);
  for (const f of model.footnotes) textRow(f, { size: 12 });
  ws.addRow([]);
  for (const role of model.signatures) {
    textRow(`ลงชื่อ ........................................................ ${role}`);
    textRow("(........................................................)   วันที่ ........ / ........ / ........");
  }

  if (headerRowNumber !== null) {
    const sticky = mainTable?.columns.filter((c) => c.sticky).length ?? 0;
    ws.views = [{ state: "frozen", ySplit: headerRowNumber, xSplit: sticky, topLeftCell: `A${headerRowNumber + 1}` }];
    ws.pageSetup.printTitlesRow = `${headerRowNumber}:${headerRowNumber}`;
  }
  ws.pageSetup.printArea = `A1:${ws.getColumn(ncols).letter}${ws.rowCount}`;
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
