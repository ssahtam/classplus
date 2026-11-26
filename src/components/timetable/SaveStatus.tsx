"use client";
// 📌 หน้าที่: ป้ายสถานะบันทึก + แถบแจ้งเมื่อชนกับอีกเครื่อง/บันทึกในเครื่องเท่านั้น (ใช้ร่วมหน้าตารางสอนและภาระงาน)
import type { SaveState, TimetableSource } from "@/lib/timetable/use-timetable";

export function SaveBadge({ save, source }: { save: SaveState; source: TimetableSource }) {
  const text =
    save === "saving" ? "กำลังบันทึก…" : save === "saved" ? (source === "local" ? "บันทึกในเครื่องนี้แล้ว" : "บันทึกแล้ว") : save === "error" ? "บันทึกไม่สำเร็จ" : save === "conflict" ? "มีการแก้จากอีกเครื่อง" : "";
  if (!text) return null;
  const tone = save === "error" || save === "conflict" ? "text-[#B42318]" : "text-[var(--wc-text-muted)]";
  return (
    <span className={`text-xs font-semibold ${tone}`} role="status" data-save-state={save}>
      {text}
    </span>
  );
}

export function SaveNotices({ save, source, onKeepMine, onReload }: { save: SaveState; source: TimetableSource; onKeepMine: () => void; onReload: () => void }) {
  return (
    <>
      {source === "local" && (
        <p className="rounded-xl bg-[var(--wc-warning-soft,#FFF4DB)] px-4 py-2.5 text-xs font-semibold text-[var(--wc-warning,#8A5A00)] print:hidden" data-testid="timetable-local-mode">
          ตอนนี้บันทึกในเครื่องนี้เท่านั้น (ระบบฐานข้อมูลตารางสอนยังไม่เปิด) — เปิดจากเครื่องอื่นจะยังไม่เห็น
        </p>
      )}
      {save === "conflict" && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#F3C9C2] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A2D1F] print:hidden" role="alert" data-testid="timetable-conflict">
          <span className="flex-1">มีการแก้ตารางนี้จากอีกเครื่องหลังจากที่คุณเปิดหน้านี้ — จะเก็บฉบับไหน?</span>
          <button type="button" onClick={onKeepMine} className="min-h-10 rounded-xl bg-[#8A2D1F] px-3 text-sm font-semibold text-white">
            ใช้ฉบับในเครื่องนี้
          </button>
          <button type="button" onClick={onReload} className="min-h-10 rounded-xl border border-[#F3C9C2] bg-white px-3 text-sm font-semibold">
            โหลดฉบับล่าสุด
          </button>
        </div>
      )}
    </>
  );
}
