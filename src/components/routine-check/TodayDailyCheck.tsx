"use client";

// 📌 หน้าที่: ส่วน "บันทึกประจำวัน" บนหน้าวันนี้ (SYSTEM-10 / R5) — client boundary อ่าน routine-check store ในเครื่อง
// - ห้องจริงของบัญชีจาก server (Roster contract) → listStudents ตัวเดิม → verifyRoomAccess ต่อห้อง
// - ก่อนอ่านสำเร็จ = กำลังโหลด (ไม่แสดงยอด 0) · ไม่มีบันทึก = ยังไม่เช็ค (ไม่ใช้ผลระบบเดิมเติม)
// - ยอดจาก dayActivityResult (summarizePresence/summarizeRoutine เดิม) เฉพาะผลยืนยัน · ร่าง/ไม่มีกิจกรรม/ข้อขัดกัน แยกแสดง
// - กลับจากหน้าบันทึก/Back/สลับแท็บ → อ่านใหม่ ไม่ค้างยอดเก่า
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuthUserId } from "@/lib/auth-identity";
import { loadDayView } from "@/lib/account-storage/routine-check-store";
import { dayActivityResult, type DayActivityResult } from "@/lib/routine-check/report";
import { DAILY_PATH } from "@/lib/routine-check/workspace";
import { useRefreshOnReturn, useRoomAccess } from "./use-room-access";
import { useRoutineCloudPullRooms } from "./use-routine-cloud";

export interface TodayRoom {
  id: string;
  roomName: string;
  subjectName: string;
}

function activityLine(r: DayActivityResult, rosterSize: number): string {
  const drafts = r.draftRounds ? ` · ร่าง ${r.draftRounds} รอบยังไม่นับ` : "";
  switch (r.status) {
    case "day-off":
      return "ไม่มีกิจกรรมวันนี้";
    case "no-record":
      return `ยังไม่เช็ค (${rosterSize} คน)`;
    case "draft-only":
      return `มีแต่ร่าง ${r.draftRounds} รอบ — ยังไม่ยืนยัน (ไม่นับ)`;
    default: {
      const c = r.counts ?? {};
      const total = r.total === null ? "ไม่ทราบรายชื่อ" : `ทั้งห้อง ${r.total}`;
      const body =
        r.kind === "routine"
          ? `ทำ ${c.done ?? 0} · ไม่ได้ทำ ${c.not_done ?? 0} · ยกเว้น ${c.exempt ?? 0} · ยังไม่เช็ค ${c.unchecked ?? 0}`
          : `มา ${c.present ?? 0} · ขาด ${c.absent ?? 0} · ลา ${c.leave ?? 0} · ยกเว้น ${c.exempt ?? 0} · ยังไม่เช็ค ${c.unchecked ?? 0}`;
      return `ยืนยันแล้ว · ${body} · ${total}${drafts}`;
    }
  }
}

type RoomView =
  | { state: "error"; message: string }
  | { state: "empty-roster" }
  | { state: "ready"; rosterSize: number; lines: DayActivityResult[]; conflicts: number };

const TONE: Record<DayActivityResult["status"], string> = {
  confirmed: "text-emerald-800",
  "draft-only": "text-amber-800",
  "day-off": "text-slate-500",
  "no-record": "text-slate-600",
};

export function TodayDailyCheck({ rooms, date }: { rooms: TodayRoom[]; date: string }) {
  const userId = useAuthUserId();
  const load = useRoomAccess(userId, rooms.map((r) => r.id));
  const [tick, setTick] = useState(0);
  useRefreshOnReturn(() => setTick((t) => t + 1));
  // SYSTEM-13: เปิดซิงค์อยู่ → ดึงฉบับคลาวด์ของวันนี้ของทุกห้องเข้า store เดิมก่อนอ่าน
  const readyAccess = useMemo(() => (load?.status === "done" ? Object.values(load.rooms).flatMap((e) => (e.status === "ready" ? [e.access] : [])) : []), [load]);
  useRoutineCloudPullRooms(readyAccess, date, () => setTick((t) => t + 1));

  const views = useMemo((): Record<string, RoomView> | null => {
    if (!load || load.status !== "done") return null;
    void tick; // อ่าน storage ใหม่ทุกครั้งที่กลับมาที่หน้า
    const out: Record<string, RoomView> = {};
    for (const room of rooms) {
      const entry = load.rooms[room.id];
      if (!entry || entry.status !== "ready") {
        out[room.id] = { state: "error", message: entry ? entry.message : "โหลดรายชื่อห้องไม่สำเร็จ" };
        continue;
      }
      if (!entry.students.length) {
        out[room.id] = { state: "empty-roster" };
        continue;
      }
      const v = loadDayView(entry.access, date);
      out[room.id] = v.ok
        ? {
            state: "ready",
            rosterSize: entry.students.length,
            lines: v.value.activities.map((e) => dayActivityResult(v.value.day, e.activity)),
            conflicts: v.value.conflicts.filter((c) => !c.acknowledged).length,
          }
        : { state: "error", message: `อ่านบันทึกประจำวันไม่สำเร็จ: ${v.message}` };
    }
    return out;
  }, [load, rooms, date, tick]);

  return (
    <section className="space-y-3" data-today-section="daily-check">
      <div>
        <h2 className="m-0 text-lg font-semibold sm:text-[19px] font-[family-name:var(--font-prompt)] text-[var(--wc-text-primary)]">บันทึกประจำวัน</h2>
        <p className="m-0 text-[13px] text-[var(--wc-text-muted)]">
          ข้อมูลในเครื่องนี้ · ยังไม่ซิงค์คลาวด์ · ยอดนับเฉพาะผลที่ครูยืนยันแล้ว (คนเดียวกันหลายรอบนับครั้งเดียว)
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {rooms.map((room) => {
          const v = views?.[room.id];
          const state = v ? v.state : "loading";
          return (
            <div key={room.id} data-daily-room={room.id} data-daily-room-state={state} className="rounded-[20px] border border-[var(--wc-border)] bg-white p-4 shadow-[0_4px_16px_rgba(91,74,50,.06)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-sm font-semibold text-[var(--wc-text-primary)]">
                  {room.roomName}
                  <span className="ml-1 text-xs text-[var(--wc-text-muted)]">{room.subjectName}</span>
                </p>
                <Link href={`${DAILY_PATH}?room=${encodeURIComponent(room.id)}&date=${date}`} data-daily-link className="wc-btn inline-flex min-h-11 items-center rounded-xl bg-[var(--wc-primary)] px-3.5 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)]">
                  เช็ค/ดูบันทึกวันนี้
                </Link>
              </div>
              {!v ? (
                <p role="status" className="mt-2 text-sm text-slate-500">
                  กำลังอ่านบันทึกประจำวันในเครื่องนี้…
                </p>
              ) : v.state === "error" ? (
                <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">
                  ยังตรวจสอบไม่ได้: {v.message}
                </p>
              ) : v.state === "empty-roster" ? (
                <p className="mt-2 text-sm text-slate-600">ยังไม่มีนักเรียนในห้องนี้</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm tabular-nums">
                  {v.lines.map((r) => (
                    <li key={r.activityId} data-daily-activity={r.activityId} data-status={r.status} className={TONE[r.status]}>
                      <span className="font-semibold text-slate-800">{r.name}:</span> {activityLine(r, v.rosterSize)}
                    </li>
                  ))}
                  {v.lines.length === 0 && <li className="text-slate-600">ไม่มีกิจกรรมตามตารางของวันนี้</li>}
                  {v.conflicts > 0 && (
                    <li data-daily-conflicts={v.conflicts} className="font-semibold text-amber-800">
                      ควรทบทวน {v.conflicts} รายการ
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
