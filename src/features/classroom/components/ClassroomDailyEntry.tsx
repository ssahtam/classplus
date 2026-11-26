// 📌 หน้าที่: ทางเข้า "บันทึกประจำวัน" (ระบบใหม่) ในมุมมองตารางของห้องเรียน + ตารางเช็คชื่อรายคน (เปิดไว้ พับได้)
// PHASE-1: วันที่เลือกจากช่อง "วันที่บันทึก" บนแถบหัวห้องเรียน (ไม่มีช่องวันที่ซ้ำในการ์ดนี้)
import type { ReactNode } from "react";
import Link from "next/link";
import { isThaiDate } from "@/lib/routine-check/domain";
import { dailyEntryHref } from "@/lib/routine-check/workspace";

export function ClassroomDailyEntry({ roomId, activityId, date, children }: {
  roomId: string; activityId?: string; date: string; children: ReactNode;
}) {
  if (!activityId) return <>{children}</>;
  return <section className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-3 rounded-[20px] border border-[var(--wc-border)] bg-white p-4 shadow-[0_4px_16px_rgba(91,74,50,.06)]">
      <div className="min-w-0 flex-[1_1_240px]">
        <p className="m-0 font-semibold">บันทึกประจำวัน (เช็คชื่อเช้า + กิจวัตร)</p>
        <p className="m-0 text-[13px] text-[var(--wc-text-muted)]">เช็คชื่อ ดื่มนม แปรงฟัน อาหาร ของวันที่เลือก ทั้งห้องในหน้าเดียว · ยืนยันรอบแล้วนับในรายงาน</p>
      </div>
      {isThaiDate(date) ? <Link href={dailyEntryHref(roomId, date, activityId)} data-daily-check-entry
        className="wc-btn inline-flex min-h-11 items-center rounded-xl bg-[var(--wc-primary)] px-4 font-semibold text-white no-underline hover:bg-[var(--wc-primary-hover)]">เปิดบันทึกประจำวัน</Link>
        : <p data-invalid-daily-date role="status" className="m-0 rounded-xl bg-[var(--wc-warning-soft)] px-3 py-2 text-sm text-[var(--wc-warning)]">เลือกวันที่ก่อนเปิดบันทึกประจำวัน</p>}
    </div>
    {/* เปิดไว้เป็นค่าเริ่มต้น: ผู้ใช้หาที่เช็คชื่อไม่เจอเมื่อพับไว้ (2026-11-21) */}
    <details open className="group rounded-[20px] border border-[var(--wc-border)] bg-white" data-legacy-classroom-table>
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 text-base font-semibold">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">›</span>
        เช็คชื่อรายคน (มา · สาย · ลา · ขาด)
      </summary>
      <p className="m-0 px-4 pb-3 text-sm text-[var(--wc-text-secondary)]">แตะสถานะในแถวของนักเรียนได้เลย · ตารางนี้เก็บแยกจากรายงานบันทึกประจำวัน</p>
      <div className="px-2 pb-2 sm:px-3 sm:pb-3">{children}</div>
    </details>
  </section>;
}
