// 📌 หน้าที่: ศูนย์รวมเครื่องมือสุ่มในชั้นเรียน (Classroom Randomizer Suite)
// ยุบรวมเครื่องมือสุ่มทั้ง 5 ชนิดไว้ในที่เดียว พร้อมแถบสลับโหมดด่วน:
// 1. วงล้อสุ่ม 3D (Circus & Lucky Wheel)
// 2. สุ่มหัวข้อคำศัพท์ (Keyword Spinner)
// 3. สุ่มตัวอักษร ก-ฮ และ A-Z (Letter Randomizer)
// 4. สุ่มการ์ดสี (Color Cards)
// 5. สุ่มกล่องของขวัญ 3D (3D Mystic Gift Cards)
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useBackNav } from "@/hooks/useBackNav";
import {
  CircusWheelModal,
  KeywordSpinnerModal,
  LetterRandomizerModal,
  ColorCardModal,
  GiftCardModal,
} from "@/components/tools/activities";
import { GachaponMachine } from "@/components/tools/activities/GachaponMachine";
import { createClient } from "@/lib/supabase/client";
import { listStudents } from "@/lib/roster";
import { accountKey } from "@/lib/account-storage/account-storage";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { sound } from "@/lib/sound";
import { arcadeBtn, arcadeSize } from "@/components/arcade/arcade";
import {
  ArrowLeft,
  School,
} from "lucide-react";

export type RandomizerMode = "wheel" | "keyword" | "letter" | "color" | "gift" | "gacha";

interface StudentItem {
  id: string;
  name: string;
  number?: number;
  points?: number;
}

/** โหมดภายใน (URL ?mode= เดิมยังใช้ได้) */
const MODES: { id: RandomizerMode; label: string }[] = [
  { id: "wheel", label: "วงล้อมหาสนุก" },
  { id: "keyword", label: "สล็อตสุ่มคำ/หัวข้อ" },
  { id: "letter", label: "สล็อตสุ่มตัวอักษร" },
  { id: "color", label: "การ์ดสี" },
  { id: "gift", label: "การ์ดปริศนา" },
  { id: "gacha", label: "ตู้กาชาปอง" },
];

/** แท็บหลักที่ครูเห็น — PHASE-G2: สุ่มคำศัพท์ + สุ่มตัวอักษร รวมเป็น "สล็อตสุ่ม" (สลับด้านใน) */
const TABS: { id: string; label: string; icon: string; modes: RandomizerMode[]; tone: string }[] = [
  { id: "wheel", label: "วงล้อมหาสนุก", icon: "🎡", modes: ["wheel"], tone: "bg-[#D93348] text-white" },
  { id: "slot", label: "สล็อตสุ่ม", icon: "🎰", modes: ["keyword", "letter"], tone: "bg-[#F2A516] text-[#2B2A33]" },
  { id: "color", label: "การ์ดสี", icon: "🎨", modes: ["color"], tone: "bg-[#1B6FE0] text-white" },
  { id: "gift", label: "กล่องรางวัล", icon: "🎁", modes: ["gacha", "gift"], tone: "bg-[#168A4A] text-white" },
];

interface RandomizerSuiteProps {
  initialMode?: RandomizerMode;
}

export function RandomizerSuite({ initialMode = "wheel" }: RandomizerSuiteProps) {
  const context = useActiveRoom();
  const params = useSearchParams();
  const requested = MODES.find(mode => mode.id === params?.get("mode"))?.id ?? initialMode;
  const { selection, roster, userId } = context;
  if (selection.status === "loading") return <p role="status">กำลังโหลดห้องเรียน…</p>;
  const verified = !!userId && roster?.userId === userId;
  const room = verified && selection.status === "selected" ? selection.room.id : "";
  const rooms = verified && "rooms" in selection ? selection.rooms : [];
  const picker = <>
    {rooms.length > 0 && <label className="block text-sm font-bold">ห้องเรียน
      <select value={room} onChange={event => context.select(event.target.value)}
        className="ml-2 rounded-lg border bg-white px-2 py-1 text-slate-900">
        <option value="" disabled>เลือกห้องเรียน</option>
        {rooms.map(item => <option key={item.id} value={item.id}>{item.roomName} · {item.subjectName}</option>)}
      </select>
    </label>}
    {selection.status === "forbidden" && <p role="alert">คุณไม่มีสิทธิ์ใช้ห้องนี้</p>}
    {selection.status === "error" && <button onClick={context.reload}>โหลดห้องเรียนอีกครั้ง</button>}
  </>;
  return <RoomRandomizer key={JSON.stringify([userId, room, requested])} userId={userId}
    room={room} initialMode={requested} roomPicker={picker} />;
}

function RoomRandomizer({ userId, room, initialMode, roomPicker }: {
  userId: string | null; room: string; initialMode: RandomizerMode; roomPicker: React.ReactNode;
}) {
  const backNav = useBackNav();
  const [currentMode, setCurrentMode] = useState(initialMode);
  const [isOpen, setIsOpen] = useState(true);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    let current = true;
    if (userId && room) {
      listStudents(createClient(), [room], { expectedUserId: userId }).then(result => {
        if (!current) return;
        if (result.status === "ready" && result.userId === userId) {
          setStudents(result.data);
          setNotice("");
        } else {
          setNotice(result.status === "empty" ? "ห้องนี้ยังไม่มีนักเรียน" : "โหลดรายชื่อนักเรียนไม่ได้");
        }
      }).catch(() => { if (current) setNotice("โหลดรายชื่อนักเรียนไม่ได้"); });
    }
    return () => { current = false; alive.current = false; };
  }, [userId, room, attempt]);

  const roomControls = <>{roomPicker}
    {notice && <p role="status">{notice} {notice === "โหลดรายชื่อนักเรียนไม่ได้" &&
      <button onClick={() => setAttempt(value => value + 1)}>ลองใหม่</button>}</p>}
  </>;

  // PHASE-G3: ผู้ใช้สั่งเอาการให้ดาวออกจากเกม/เครื่องมือสุ่ม — ครูให้ดาวเองที่หน้าห้องเรียน

  const handleModeChange = (nextMode: RandomizerMode) => {
    sound?.playPop();
    setCurrentMode(nextMode);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[99990] flex select-none flex-col overflow-hidden bg-[var(--wc-paper)] text-[var(--wc-ink)]">
      {/* ─── แถบเครื่องมือสุ่ม (PHASE-G2 ธีมอาร์เคด) ─── */}
      <header className="relative z-[100000] flex flex-wrap items-center gap-2 border-b-[3px] border-[#2B2A33] bg-white px-3 py-2 sm:px-4">
        <Link
          href={backNav.href}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-[#2B2A33] bg-white px-3 text-sm font-semibold text-[#2B2A33] no-underline shadow-[0_3px_0_#2B2A33] active:translate-y-[2px] active:shadow-[0_1px_0_#2B2A33]"
          title={backNav.label}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">{backNav.label}</span>
        </Link>
        <span className="hidden rounded-full border-2 border-[#2B2A33] bg-[var(--wc-paper)] px-2.5 py-1 text-xs font-bold md:inline">
          {students.length} นักเรียน
        </span>

        <nav aria-label="เครื่องมือสุ่ม" className="order-last flex w-full gap-1.5 overflow-x-auto pb-0.5 md:order-none md:w-auto md:flex-1 md:justify-center">
          {TABS.map((tab) => {
            const active = tab.modes.includes(currentMode);
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleModeChange(active ? currentMode : tab.modes[0])}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#2B2A33] px-3.5 text-sm font-bold transition-[transform,box-shadow] font-[family-name:var(--font-prompt)] ${
                  active ? `${tab.tone} shadow-[0_3px_0_#2B2A33]` : "bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
                }`}
              >
                <span aria-hidden="true">{tab.icon}</span>
                {tab.label}
              </button>
            );
          })}
        </nav>

        {(currentMode === "gift" || currentMode === "gacha") && (
          <div role="group" aria-label="ชนิดกล่องรางวัล" className="flex gap-1 rounded-xl border-2 border-[#2B2A33] bg-[var(--wc-paper)] p-1">
            {(["gacha", "gift"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={currentMode === m}
                onClick={() => handleModeChange(m)}
                className={`min-h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold ${currentMode === m ? "bg-[#2B2A33] text-white" : "text-[#2B2A33] hover:bg-white"}`}
              >
                {m === "gacha" ? "ตู้กาชาปอง" : "การ์ดปริศนา"}
              </button>
            ))}
          </div>
        )}

        {(currentMode === "keyword" || currentMode === "letter") && (
          <div role="group" aria-label="ชนิดสล็อต" className="flex gap-1 rounded-xl border-2 border-[#2B2A33] bg-[var(--wc-paper)] p-1">
            {(["keyword", "letter"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={currentMode === m}
                onClick={() => handleModeChange(m)}
                className={`min-h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold ${currentMode === m ? "bg-[#2B2A33] text-white" : "text-[#2B2A33] hover:bg-white"}`}
              >
                {m === "keyword" ? "คำ / หัวข้อ" : "ตัวอักษร ก-ฮ · A-Z"}
              </button>
            ))}
          </div>
        )}

        {(!isOpen || currentMode !== "wheel") && <div className="text-sm [&_select]:h-10 [&_select]:rounded-xl [&_select]:border-2 [&_select]:border-[var(--wc-border)]">{roomControls}</div>}
        <Link
          href={room ? "/dashboard/classroom?room=" + encodeURIComponent(room) : "/dashboard/classroom"}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-[#2B2A33] bg-[#168A4A] px-3 text-sm font-semibold text-white no-underline shadow-[0_3px_0_#2B2A33] active:translate-y-[2px] active:shadow-[0_1px_0_#2B2A33]"
        >
          <School className="h-4 w-4" />
          <span className="hidden sm:inline">ไปที่ห้องเรียน</span>
        </Link>
      </header>

      {/* ─── Active Tool Modal View ─── */}
      <div className="relative flex-1 w-full h-full overflow-hidden">
        {currentMode === "wheel" && (
          <CircusWheelModal
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            roomControls={roomControls}
            draftKey={room ? accountKey(userId, "wheel.v2:" + room) : null}
            embedded
          />
        )}

        {currentMode === "keyword" && (
          <KeywordSpinnerModal
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            embedded
          />
        )}

        {currentMode === "letter" && (
          <LetterRandomizerModal
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            embedded
          />
        )}

        {currentMode === "color" && (
          <ColorCardModal
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            embedded
          />
        )}

        {currentMode === "gift" && (
          <GiftCardModal
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            embedded
          />
        )}

        {currentMode === "gacha" && (
          <GachaponMachine
            isOpen={isOpen}
            onClose={handleClose}
            students={students}
            draftKey={room ? accountKey(userId, "gacha.v1:" + room) : null}
            embedded
          />
        )}

        {/* หน้าว่างเมื่อปิดเครื่องมือ */}
        {!isOpen && (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="grid h-20 w-20 place-items-center rounded-3xl border-[3px] border-[#2B2A33] bg-[#FFD45A] text-4xl shadow-[0_6px_0_#2B2A33]">🎲</div>
            <h2 className="m-0 text-xl font-extrabold sm:text-2xl font-[family-name:var(--font-prompt)]">เลือกเครื่องมือสุ่มด้านบน</h2>
            <p className="m-0 max-w-md text-sm text-[var(--wc-text-secondary)]">หรือเปิดเครื่องมือเดิมอีกครั้ง เพื่อเริ่มกิจกรรมในชั้นเรียน</p>
            <button type="button" onClick={() => setIsOpen(true)} className={`${arcadeBtn.red} ${arcadeSize.lg}`}>
              เปิด {MODES.find((m) => m.id === currentMode)?.label} 🚀
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
