// 📌 หน้าที่: ผลการบันทึกข้อสอบ/ใบงานที่แนบกับแผน ส่งกลับถึงแท็บ (SYSTEM-7A)
// - หน้าหลักเป็นผู้บันทึก → คืนผลจริงให้ ExamTab/WorksheetTab ตัดสินข้อความ ไม่แจ้งสำเร็จเองล่วงหน้า
// - บันทึกไม่ได้ = "failed" (ลองใหม่ได้ ไม่เรียก AI ซ้ำ) · แผนตัวอย่าง/ยังไม่มีแผนในบัญชี = "not-saved"
// - เปลี่ยนบัญชีหรือแผนระหว่างรอ = "stale" (ทิ้งผล ไม่แตะ state/storage)

export type AttachmentKind = "exam" | "worksheet";

export type AttachmentSaveOutcome =
  | { status: "saved" }
  | { status: "failed"; message: string }
  | { status: "not-saved"; message: string }
  | { status: "stale" };

/** ผล AI ที่สร้างแล้วแต่ยังบันทึกไม่ได้ — ผูกบัญชี + workspace + แผน เพื่อให้ลองบันทึกซ้ำได้โดยไม่เรียก AI ใหม่ */
export interface PendingAttachmentSave<T = unknown> {
  kind: AttachmentKind;
  owner: string;
  token: number;
  planId: string;
  value: T;
  message: string;
}

export const SAMPLE_NOT_SAVED_MESSAGE = "นี่คือแผนตัวอย่าง ผลนี้แสดงไว้ดูได้แต่ไม่ถูกบันทึกเข้าบัญชี";
export const NO_PLAN_NOT_SAVED_MESSAGE = "ยังไม่มีแผนนี้ในบัญชี ผลนี้จึงยังไม่ถูกบันทึก — กด 'บันทึกแผน' เพื่อบันทึกพร้อมแผน";

export type AttachmentSaveDecision =
  | { action: "stale" }
  | { action: "local-only"; message: string }
  | { action: "persist"; planId: string };

/**
 * ตัดสินว่าผลข้อสอบ/ใบงานควรทำอย่างไร
 * targetPlanId: undefined = ผู้เรียกไม่ระบุแผน · null/"" = คำขอเริ่มตอนยังไม่มีแผน
 */
export function decideAttachmentSave(args: {
  sameContext: boolean;
  targetPlanId: string | null | undefined;
  activeId: string | null;
  isSample: boolean;
}): AttachmentSaveDecision {
  if (!args.sameContext) return { action: "stale" };
  if (args.targetPlanId !== undefined && (args.targetPlanId || null) !== args.activeId) return { action: "stale" };
  if (args.isSample) return { action: "local-only", message: SAMPLE_NOT_SAVED_MESSAGE };
  if (!args.activeId) return { action: "local-only", message: NO_PLAN_NOT_SAVED_MESSAGE };
  return { action: "persist", planId: args.activeId };
}

/** ข้อความที่แท็บแสดงตามผลจริง — stale คืน null (ไม่แสดงอะไร) */
export function attachmentSaveNotice(outcome: AttachmentSaveOutcome, what: string, successText: string): string | null {
  switch (outcome.status) {
    case "saved":
      return successText;
    case "failed":
      return `⚠️ ${what}ยังไม่ได้บันทึก: ${outcome.message}`;
    case "not-saved":
      return `ℹ️ ${outcome.message}`;
    default:
      return null;
  }
}

/** pending ยังใช้ลองบันทึกซ้ำได้หรือไม่ (บัญชีและ workspace เดิมเท่านั้น) */
export function isPendingStillValid(pending: PendingAttachmentSave | null | undefined, owner: string | null, token: number): boolean {
  return !!pending && !!owner && pending.owner === owner && pending.token === token;
}
