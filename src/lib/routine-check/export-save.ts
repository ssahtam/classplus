// 📌 หน้าที่: วงจรสร้าง+ดาวน์โหลดไฟล์ส่งออก (SYSTEM-11A) — ใช้โดย ExportDialog
// - คำขอ (ticket) จับ บริบท+ตัวเลือก+model ตอนเริ่ม · หลัง await ทุกครั้งตรวจ "บริบทปัจจุบัน" ใหม่ก่อนมี side effect
// - ผลเก่า (เปลี่ยนบัญชี/ห้อง/ช่วงวัน/แบบ/กิจกรรม/วัน/หัวเอกสาร, ปิด dialog, สร้างตัวอย่างใหม่) = ทิ้งเงียบ ๆ:
//   ไม่ดาวน์โหลด ไม่แจ้งสำเร็จ/ผิดพลาด ไม่ล้าง busy ของคำขอใหม่
// - ไม่หยุด encoder กลางทาง (ExcelJS/docx หยุดไม่ได้) — ทิ้งผลที่ได้ทีหลัง
// - การตรวจอ่านจาก live() ตอนเรียก (ref ที่ตั้งตอน render) ไม่รอ effect หลัง render
import type { DocModel } from "./export-model";

export type ExportFileKind = "xlsx" | "docx";
export type ExportFile = { kind: ExportFileKind; blob: Blob; name: string };
export type ExportEncoders = {
  xlsx: (model: DocModel) => Promise<BlobPart>;
  docx: (model: DocModel) => Promise<BlobPart>;
};

/** encoder จริง — โหลดแบบ lazy (ขอบเขตที่ทดสอบหน่วงได้) */
export const defaultEncoders: ExportEncoders = {
  xlsx: async (model) => (await import("./export-xlsx")).buildXlsx(model),
  docx: async (model) => (await import("./export-docx")).buildDocx(model) as Promise<BlobPart>,
};

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function encodeExportFile(kind: ExportFileKind, model: DocModel, encoders: ExportEncoders = defaultEncoders): Promise<ExportFile> {
  const out = await encoders[kind](model);
  const blob = kind === "xlsx" ? new Blob([out], { type: XLSX_TYPE }) : out instanceof Blob ? out : new Blob([out]);
  return { kind, blob, name: `${model.fileBase}.${kind}` };
}

/** สถานะที่ UI แสดง — ผูกกับ key ของตัวเลือก (key ไม่ตรงปัจจุบัน = ไม่แสดง) */
export type SaveState = { seq: number; key: string; busy: ExportFileKind | null; done: string | null; error: string | null };

/** อ่านสดทุกครั้ง: alive = ยังเปิดอยู่, key = optionsKey ปัจจุบัน, req = ตัวนับคำขอ/snapshot ปัจจุบัน */
export type SaveLive = { alive: boolean; key: string; req: number };
export type SaveTarget = { model: DocModel; key: string };
export type SaveOutcome = "saved" | "failed" | "stale" | "ignored";

export interface ExportSaverDeps {
  live: () => SaveLive;
  deliver: (file: ExportFile) => void;
  onChange: (state: SaveState | null) => void;
  encoders?: ExportEncoders;
}

export function createExportSaver(deps: ExportSaverDeps) {
  let seq = 0;
  let inFlight: { seq: number; key: string } | null = null;

  /** มีคำขอที่ยังรออยู่ในบริบทปัจจุบันหรือไม่ (ผลเก่าของบริบทอื่นไม่บล็อกคำขอใหม่) */
  const isBusy = () => !!inFlight && inFlight.key === deps.live().key;

  const save = async (kind: ExportFileKind, target: SaveTarget): Promise<SaveOutcome> => {
    const start = deps.live();
    if (!start.alive || target.key !== start.key || isBusy()) return "ignored";
    const ticket = { seq: ++seq, key: target.key, req: start.req };
    inFlight = { seq: ticket.seq, key: ticket.key };
    const current = () => {
      const now = deps.live();
      return now.alive && now.key === ticket.key && now.req === ticket.req && seq === ticket.seq;
    };
    deps.onChange({ seq: ticket.seq, key: ticket.key, busy: kind, done: null, error: null });
    try {
      let file: ExportFile;
      try {
        file = await encodeExportFile(kind, target.model, deps.encoders);
      } catch {
        if (!current()) return "stale";
        deps.onChange({ seq: ticket.seq, key: ticket.key, busy: null, done: null, error: `สร้างไฟล์ .${kind} ไม่สำเร็จ — ข้อมูลบันทึกไม่ถูกเปลี่ยน ลองใหม่อีกครั้ง` });
        return "failed";
      }
      if (!current()) return "stale";
      try {
        deps.deliver(file);
      } catch {
        deps.onChange({ seq: ticket.seq, key: ticket.key, busy: null, done: null, error: `สร้างไฟล์ .${kind} ไม่สำเร็จ — ข้อมูลบันทึกไม่ถูกเปลี่ยน ลองใหม่อีกครั้ง` });
        return "failed";
      }
      deps.onChange({ seq: ticket.seq, key: ticket.key, busy: null, done: `สร้างไฟล์ ${file.name} แล้ว — ตรวจไฟล์ในโฟลเดอร์ดาวน์โหลด`, error: null });
      return "saved";
    } finally {
      if (inFlight && inFlight.seq === ticket.seq) inFlight = null;
    }
  };

  return { save, isBusy };
}
