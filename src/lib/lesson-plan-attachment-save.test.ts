// Usage: npx tsx --test src/lib/lesson-plan-attachment-save.test.ts
// SYSTEM-7A: ผลบันทึกข้อสอบ/ใบงานส่งกลับถึงแท็บ — ไม่แจ้งสำเร็จปลอม (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_PLAN_NOT_SAVED_MESSAGE,
  SAMPLE_NOT_SAVED_MESSAGE,
  attachmentSaveNotice,
  decideAttachmentSave,
  isPendingStillValid,
  type PendingAttachmentSave,
} from "./lesson-plan-attachment-save";

test("decide: เปลี่ยนบัญชี/workspace หรือแผนระหว่างรอ = stale; ตัวอย่าง/ยังไม่มีแผน = local-only; แผนจริง = persist", () => {
  assert.deepEqual(decideAttachmentSave({ sameContext: false, targetPlanId: "p1", activeId: "p1", isSample: false }), { action: "stale" });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: "p1", activeId: "p2", isSample: false }), { action: "stale" });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: null, activeId: "p2", isSample: false }), { action: "stale" });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: null, activeId: null, isSample: true }), {
    action: "local-only",
    message: SAMPLE_NOT_SAVED_MESSAGE,
  });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: "", activeId: null, isSample: false }), {
    action: "local-only",
    message: NO_PLAN_NOT_SAVED_MESSAGE,
  });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: undefined, activeId: "p1", isSample: false }), {
    action: "persist",
    planId: "p1",
  });
  assert.deepEqual(decideAttachmentSave({ sameContext: true, targetPlanId: "p1", activeId: "p1", isSample: false }), {
    action: "persist",
    planId: "p1",
  });
});

test("notice: ข้อความสำเร็จเฉพาะ saved; failed/not-saved ไม่มีคำว่าสำเร็จ; stale ไม่แสดงอะไร", () => {
  const ok = "✨ บันทึกแล้ว";
  assert.equal(attachmentSaveNotice({ status: "saved" }, "ใบงาน", ok), ok);
  const failed = attachmentSaveNotice({ status: "failed", message: "SYN quota" }, "ใบงาน", ok)!;
  assert.ok(failed.includes("ยังไม่ได้บันทึก") && failed.includes("SYN quota") && !failed.includes(ok));
  const local = attachmentSaveNotice({ status: "not-saved", message: SAMPLE_NOT_SAVED_MESSAGE }, "ข้อสอบ", ok)!;
  assert.ok(local.includes(SAMPLE_NOT_SAVED_MESSAGE) && !local.includes(ok));
  assert.equal(attachmentSaveNotice({ status: "stale" }, "ข้อสอบ", ok), null);
});

test("pending ลองซ้ำได้เฉพาะบัญชี + workspace เดิม", () => {
  const p: PendingAttachmentSave = { kind: "exam", owner: "A", token: 3, planId: "p1", value: {}, message: "x" };
  assert.equal(isPendingStillValid(p, "A", 3), true);
  assert.equal(isPendingStillValid(p, "B", 3), false);
  assert.equal(isPendingStillValid(p, "A", 4), false);
  assert.equal(isPendingStillValid(p, null, 3), false);
  assert.equal(isPendingStillValid(null, "A", 3), false);
});
