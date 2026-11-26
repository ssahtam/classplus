"use client";
// 📌 หน้าที่: หน้ารายการห้องเรียน (ยังไม่เลือกห้อง) ธีม Watercolor — PHASE-1 แยกจาก app/dashboard/classroom/page.tsx
// - ข้อมูลห้อง/สถานะมาจาก page (Roster contract) ทั้งหมด คอมโพเนนต์นี้แสดงผลและเรียก callback เท่านั้น
// - คง data-lobby-room / data-add-room / data-room-state ที่ e2e ใช้
import Link from "next/link";
import type React from "react";
import { Calendar, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import type { Classroom } from "@/features/classroom/page-parts/types";

const heading = "font-[family-name:var(--font-prompt)]";
const card = "rounded-[20px] border border-[var(--wc-border)] bg-white shadow-[0_4px_16px_rgba(91,74,50,.06)]";
const btn =
  "wc-btn inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-50";
const btnPrimary =
  "wc-btn inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50";

export interface ClassroomLobbyNotice {
  /** ข้อความจาก describeRoomSelection (null = ไม่แสดง) */
  message: string | null;
  status: string;
  candidateSource?: string;
}

export interface ClassroomLobbyProps {
  classes: Classroom[];
  notice: ClassroomLobbyNotice;
  isDemo: boolean;
  addDisabled: boolean;
  activeLesson: { gradeLevel: string; subject: string; title: string; topic: string } | null;
  onReload: () => void;
  onEnterRoom: (room: Classroom) => void;
  onEditRoom: (room: Classroom) => void;
  onDeleteRoom: (room: Classroom, e: React.MouseEvent) => void;
  onAddRoom: (homeroom: boolean) => void;
  onOpenSchedule: () => void;
  onFinishLesson: () => void;
}

function RoomCard({ room, onEnter, onEdit, onDelete }: { room: Classroom; onEnter: () => void; onEdit: () => void; onDelete: (e: React.MouseEvent) => void }) {
  return (
    <div
      data-lobby-room={room.id}
      role="button"
      tabIndex={0}
      onClick={onEnter}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEnter();
        }
      }}
      className={`${card} group flex cursor-pointer flex-col gap-3 p-5 text-left transition-colors hover:border-[var(--wc-border-hover)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[rgba(61,90,214,.2)]`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={`m-0 text-xl font-bold ${heading}`}>{room.roomName}</p>
          <p className="m-0 text-sm text-[var(--wc-text-secondary)]">{room.subjectName}</p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          title="แก้ไขห้องเรียน"
          aria-label={`แก้ไขห้อง ${room.roomName}`}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)]"
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(e);
          }}
          title="ลบห้องนี้"
          aria-label={`ลบห้อง ${room.roomName}`}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[var(--wc-text-muted)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {room.buildingRoom && (
        <p className="m-0 flex items-center gap-1 text-[13px] text-[var(--wc-text-muted)]">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          {room.buildingRoom}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between border-t border-[var(--wc-paper-grain)] pt-3">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${room.isHomeroom ? "bg-[var(--wc-warning-soft)] text-[var(--wc-warning)]" : "bg-[var(--wc-primary-wash)] text-[var(--wc-primary)]"}`}>
          {room.isHomeroom ? "ห้องประจำชั้น" : "ห้องที่สอน"}
        </span>
        <span className="text-sm font-semibold text-[var(--wc-primary)] group-hover:underline">เปิดห้อง →</span>
      </div>
    </div>
  );
}

export function ClassroomLobby({
  classes,
  notice,
  isDemo,
  addDisabled,
  activeLesson,
  onReload,
  onEnterRoom,
  onEditRoom,
  onDeleteRoom,
  onAddRoom,
  onOpenSchedule,
  onFinishLesson,
}: ClassroomLobbyProps) {
  const homeroom = classes.filter((c) => c.isHomeroom);
  const teaching = classes.filter((c) => !c.isHomeroom);
  const showNotice = notice.message && !(notice.status === "empty" && classes.length > 0);
  const noticeTone =
    notice.status === "error" || notice.status === "forbidden"
      ? "bg-[var(--wc-danger-soft)] text-[var(--wc-danger)]"
      : "bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)]";

  const section = (title: string, hint: string, rooms: Classroom[], homeroomSection: boolean) => (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div>
        <h2 className={`m-0 text-lg font-semibold ${heading}`}>
          {title} <span className="text-sm font-normal text-[var(--wc-text-muted)]">· {rooms.length} ห้อง</span>
        </h2>
        <p className="m-0 text-[13px] text-[var(--wc-text-muted)]">{hint}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rooms.map((room) => (
          <RoomCard key={room.id} room={room} onEnter={() => onEnterRoom(room)} onEdit={() => onEditRoom(room)} onDelete={(e) => onDeleteRoom(room, e)} />
        ))}
        <button
          type="button"
          onClick={() => onAddRoom(homeroomSection)}
          disabled={addDisabled}
          className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] border-[1.5px] border-dashed border-[var(--wc-border-hover)] bg-transparent p-5 text-sm font-semibold text-[var(--wc-text-secondary)] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {homeroomSection ? "กำหนดห้องประจำชั้น" : "เพิ่มห้องหรือวิชาที่สอน"}
        </button>
      </div>
    </section>
  );

  return (
    <div className="relative flex flex-col gap-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_260px]">
          <p className="m-0 text-sm text-[var(--wc-text-muted)]">{classes.length} ห้องในบัญชีนี้</p>
          <h1 className={`m-0 text-2xl font-bold sm:text-[32px] sm:leading-tight ${heading}`}>ห้องเรียนของฉัน</h1>
        </div>
        <button type="button" onClick={onOpenSchedule} className={btn}>
          <Calendar className="h-4 w-4" aria-hidden="true" />
          ตารางสอนรายสัปดาห์
        </button>
        <Link href="/dashboard/gradebook" className={`${btn} no-underline`}>สมุดคะแนน ปพ.5</Link>
        <button type="button" data-add-room onClick={() => onAddRoom(false)} disabled={addDisabled} className={btnPrimary}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          เพิ่มห้องเรียน
        </button>
      </header>

      {isDemo && (
        <p data-room-state="demo" className="m-0 rounded-xl bg-[var(--wc-warning-soft)] px-4 py-3 text-sm font-semibold text-[var(--wc-warning)]">
          โหมดข้อมูลตัวอย่าง — ห้องและนักเรียนในหน้านี้ไม่ใช่ข้อมูลจริงของบัญชี
        </p>
      )}
      {showNotice && (
        <div
          role={notice.status === "loading" ? "status" : "alert"}
          data-room-state={notice.status}
          data-room-candidate-source={notice.status === "forbidden" ? notice.candidateSource : undefined}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${noticeTone}`}
        >
          <span>{notice.message}</span>
          {notice.status === "unauthenticated" && (
            <Link href="/login?redirectTo=/dashboard/classroom" className={`${btnPrimary} no-underline`}>เข้าสู่ระบบ</Link>
          )}
          {notice.status === "error" && (
            <button type="button" onClick={onReload} className={btn}>ลองใหม่อีกครั้ง</button>
          )}
        </div>
      )}

      {activeLesson && (
        <div className={`${card} flex flex-wrap items-center gap-3 p-4`}>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-xs font-semibold text-[var(--wc-secondary)]">แผนการสอนพร้อมใช้งาน</p>
            <p className="m-0 font-semibold">
              {activeLesson.gradeLevel} · {activeLesson.subject} — {activeLesson.title || activeLesson.topic}
            </p>
            <p className="m-0 text-[13px] text-[var(--wc-text-muted)]">เลือกห้องด้านล่างเพื่อเริ่มเช็คชื่อ และทำกิจกรรมตามแผน</p>
          </div>
          <button type="button" onClick={onFinishLesson} className={btn}>ยกเลิกการสอนแผนนี้</button>
        </div>
      )}

      {classes.length === 0 ? (
        notice.status !== "loading" && notice.status !== "error" && notice.status !== "unauthenticated" ? (
          <section className={`${card} flex flex-col items-center gap-2 px-6 py-12 text-center`}>
            <h2 className={`m-0 text-xl font-semibold ${heading}`}>ยังไม่มีห้องเรียน</h2>
            <p className="m-0 max-w-md text-sm text-[var(--wc-text-secondary)]">สร้างห้องเรียนหรือวิชาที่สอน แล้วเริ่มเช็คชื่อ และเปิดกิจกรรมหน้าชั้นได้ทันที</p>
            <button type="button" onClick={() => onAddRoom(false)} disabled={addDisabled} className={`${btnPrimary} mt-2`}>
              + สร้างห้องเรียนแรก
            </button>
          </section>
        ) : null
      ) : (
        <>
          {section("ห้องประจำชั้น", "เข้าแถวเช้า · กิจวัตร (ดื่มนม/แปรงฟัน) · คุณลักษณะ · ปพ.5", homeroom, true)}
          {section("ห้องที่สอน", "เช็คชื่อรายคาบ · ผังห้อง · กิจกรรมหน้าชั้น", teaching, false)}
        </>
      )}
    </div>
  );
}
