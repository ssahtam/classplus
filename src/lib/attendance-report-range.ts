import { isThaiDate } from "./routine-check/domain";

export type ReportScope = "daily" | "monthly" | "term";

export function attendanceReportRange(scope: ReportScope, date: string, start: string, end: string) {
  let from = scope === "term" ? start : date;
  let to = scope === "term" ? end : date;
  if (!isThaiDate(from) || !isThaiDate(to)) {
    return { from, to, error: scope === "term" ? "เลือกวันเริ่มต้นและวันสิ้นสุดให้ครบ" : "เลือกวันที่สำหรับรายงาน" };
  }
  if (from > to) return { from, to, error: "วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด" };
  if (scope === "monthly") {
    from = date.slice(0, 7) + "-01";
    const lastDay = new Date(from + "T00:00:00Z");
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
    to = lastDay.toISOString().slice(0, 10);
  }
  return { from, to, error: null };
}
