// 📌 หน้าที่: อ่านรายงานบันทึกประจำวันของห้องจาก routine-check store (SYSTEM-10 / R5)
// - ใช้ RoomAccess ตัวเดียวกับหน้าบันทึก (ได้จาก listStudents ตัวเดิม) · อ่านทุกวันในช่วง: วันใดเสีย = error ทั้งรายงาน (ไม่ส่งยอดบางส่วน)
import { buildRoutineReport, type RoutineReport } from "@/lib/routine-check/report";
import { browserStorage, storeError, type StorageLike, type StoreResult } from "./account-storage";
import { loadCheckDays, loadRoutineActivities, type RoomAccess } from "./routine-check-store";

export function loadRoutineReport(
  access: RoomAccess,
  range: { from: string; to: string },
  opts: { activityIds?: string[] } = {},
  storage: StorageLike | null = browserStorage()
): StoreResult<RoutineReport> {
  const acts = loadRoutineActivities(access, storage);
  if (!acts.ok) return acts;
  const days = loadCheckDays(access, range.from, range.to, storage);
  if (!days.ok) return days;
  const report = buildRoutineReport(days.value, acts.value.activities, opts);
  return report.ok ? { ok: true, value: report.value } : storeError("corrupt", report.message);
}
