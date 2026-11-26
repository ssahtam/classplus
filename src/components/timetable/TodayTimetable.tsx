"use client";
// 📌 หน้าที่: การ์ด "ตารางสอนวันนี้" บนหน้าวันนี้ — คาบที่กำลังสอน/ถัดไป + ปุ่มเข้าห้อง
// คำนวณตามเวลาของเครื่องครู (server เป็น UTC) และอัปเดตทุก 1 นาที
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useAuthUserId } from "@/lib/auth-identity";
import { todaySchedule, type TimetableDoc } from "@/lib/timetable/model";
import { fetchTimetable } from "@/lib/timetable/use-timetable";

export function TodayTimetable() {
  const userId = useAuthUserId();
  const [doc, setDoc] = useState<TimetableDoc | null | undefined>(undefined); // undefined = กำลังโหลด
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void fetchTimetable(userId).then((d) => {
      if (alive) setDoc(d);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  if (doc === undefined || !now) return null;
  const hasAny = !!doc && Object.keys(doc.slots).length > 0;
  const today = doc ? todaySchedule(doc, now) : [];
  const card = "flex flex-col gap-3 rounded-[20px] border border-[var(--wc-border)] bg-white p-4 sm:p-[22px]";

  if (!hasAny) {
    return (
      <section className={card} aria-label="ตารางสอนวันนี้" data-today-section="timetable" data-timetable-state="empty">
        <div className="flex flex-wrap items-center gap-3">
          <CalendarDays className="h-5 w-5 text-[var(--wc-primary)]" />
          <p className="m-0 flex-1 text-sm text-[var(--wc-text-secondary)]">ยังไม่มีตารางสอน — ใส่ไว้ครั้งเดียว หน้านี้จะบอกคาบที่ต้องสอนให้ทุกวัน</p>
          <Link href="/dashboard/timetable" className="inline-flex min-h-10 items-center rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white">
            จัดตารางสอน
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={card} aria-label="ตารางสอนวันนี้" data-today-section="timetable" data-timetable-state={today.length ? "today" : "free"}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-base font-semibold text-[var(--wc-text-primary)]">
          <CalendarDays className="h-5 w-5 text-[var(--wc-primary)]" /> ตารางสอนวันนี้
        </h2>
        <Link href="/dashboard/timetable" className="text-sm font-semibold text-[var(--wc-primary)]">
          แก้ตารางสอน →
        </Link>
      </div>
      {today.length === 0 ? (
        <p className="m-0 text-sm text-[var(--wc-text-secondary)]">วันนี้ไม่มีคาบสอนในตาราง</p>
      ) : (
        <ol className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1">
          {today.map((t) => {
            const active = t.state === "now" || t.state === "next";
            return (
              <li
                key={t.period.id}
                data-period-state={t.state}
                className={`flex min-w-[170px] flex-col gap-1 rounded-2xl border p-3 ${
                  t.state === "now"
                    ? "border-[var(--wc-primary)] bg-[var(--wc-primary)] text-white"
                    : t.state === "next"
                      ? "border-[var(--wc-primary)] bg-[#E8EDFC] text-[#22348A]"
                      : t.state === "past"
                        ? "border-[var(--wc-border)] bg-[var(--wc-paper-grain)] text-[var(--wc-text-muted)]"
                        : "border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)]"
                }`}
              >
                <span className="text-xs font-semibold tabular-nums opacity-90">
                  คาบ {t.index + 1} · {t.period.start}–{t.period.end}
                  {t.state === "now" ? " · กำลังสอน" : t.state === "next" ? " · ถัดไป" : ""}
                </span>
                <span className="text-sm font-bold">{t.slot.subject}</span>
                {t.slot.roomLabel && <span className="text-xs opacity-90">{t.slot.roomLabel}</span>}
                {active && t.slot.roomId && (
                  <Link
                    href={`/dashboard/classroom?room=${encodeURIComponent(t.slot.roomId)}`}
                    className={`mt-1 inline-flex min-h-9 items-center justify-center rounded-xl px-3 text-xs font-semibold ${t.state === "now" ? "bg-white text-[var(--wc-primary)]" : "bg-[var(--wc-primary)] text-white"}`}
                  >
                    เข้าห้องนี้
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
