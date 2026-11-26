"use client";
// 📌 หน้าที่: โหมดฉายหน้าห้อง (PHASE-1 แบบ ClassroomProjector 1920×1080) — เต็มจอ ตัวอักษรใหญ่ ปุ่มอาร์เคด 4 สี
// - ข้อมูลจากหน้าห้องเรียน (รายชื่อ ดาว สถานะเช็คชื่อของวันที่เลือก) · ปุ่มเรียก callback เดิม (สุ่มชื่อ จับเวลา · +1 ดาวทั้งห้องเมื่อ STARS_ENABLED)
// - z-40: โมดัลของหน้า (z-50) ยังขึ้นทับได้
import Link from "next/link";
import { useEffect } from "react";
import { STARS_ENABLED } from "@/lib/features";

type Status = "present" | "absent" | "leave" | "late" | null | undefined;

export interface ProjectorStudent {
  id: string;
  name: string;
  number: number;
  points: number;
  attendanceStatus?: Status;
}

const WASH = ["var(--wc-wash-blue)", "var(--wc-wash-peach)", "var(--wc-wash-sage)", "var(--wc-wash-lilac)", "var(--wc-wash-butter)"];
const RING: Record<string, string> = {
  present: "var(--wc-success)",
  late: "#B7791F",
  leave: "var(--wc-primary)",
  absent: "var(--wc-danger)",
};

const big =
  "wc-btn inline-flex min-h-[72px] cursor-pointer items-center justify-center gap-2 rounded-3xl border-4 border-[var(--wc-ink)] px-7 text-xl font-extrabold shadow-[0_7px_0_var(--wc-ink)] active:translate-y-1 active:shadow-[0_3px_0_var(--wc-ink)] disabled:cursor-wait disabled:opacity-70 xl:min-h-[88px] xl:px-9 xl:text-[28px] font-[family-name:var(--font-prompt)]";

function initial(name: string) {
  const t = name.trim();
  return t ? Array.from(t)[0] : "?";
}

export function ClassroomProjectorView({
  roomName,
  subjectName,
  students,
  isAwarding,
  gamesHref,
  onPickRandom,
  onToggleTimer,
  onAwardAll,
  onExit,
}: {
  roomName: string;
  subjectName: string;
  students: ProjectorStudent[];
  isAwarding: boolean;
  gamesHref: string;
  onPickRandom: () => void;
  onToggleTimer: () => void;
  onAwardAll: () => void;
  onExit: () => void;
}) {
  const present = students.filter((s) => s.attendanceStatus === "present" || s.attendanceStatus === "late").length;
  const checked = students.filter((s) => s.attendanceStatus).length;
  const totalStars = students.reduce((sum, s) => sum + s.points, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onExit]);

  return (
    <div
      role="region"
      aria-label="โหมดฉายหน้าห้อง"
      data-classroom-projector
      className="fixed inset-0 z-40 flex flex-col gap-6 overflow-y-auto bg-[var(--wc-paper)] px-6 py-6 text-[var(--wc-text-primary)] sm:px-10 xl:gap-8 xl:px-[72px] xl:py-12 print:hidden"
    >
      <div aria-hidden="true" className="wc-wash -left-[220px] -top-[160px] h-[480px] w-[760px]" style={{ background: "var(--wc-wash-blue)", opacity: 0.6, filter: "blur(24px)" }} />
      <div aria-hidden="true" className="wc-wash -bottom-[180px] -right-[200px] h-[460px] w-[720px]" style={{ background: "var(--wc-wash-peach)", opacity: 0.6, filter: "blur(24px)" }} />

      <header className="relative z-[1] flex flex-wrap items-center gap-4 xl:gap-6">
        <h1 className="m-0 min-w-0 flex-1 text-3xl font-extrabold sm:text-4xl xl:text-[56px] xl:leading-tight font-[family-name:var(--font-prompt)]">
          {roomName} · {subjectName}
        </h1>
        <div className="rounded-3xl border border-[var(--wc-border)] bg-white px-5 py-3 text-xl font-bold tabular-nums xl:px-7 xl:py-4 xl:text-[32px] font-[family-name:var(--font-prompt)]">
          {checked > 0 ? (
            <>มา <span className="text-[var(--wc-success)]">{present}</span>/{students.length}</>
          ) : (
            <>นักเรียน {students.length} คน</>
          )}
        </div>
        {STARS_ENABLED && (
        <div className="rounded-3xl border border-[var(--wc-border)] bg-white px-5 py-3 text-xl font-bold tabular-nums xl:px-7 xl:py-4 xl:text-[32px] font-[family-name:var(--font-prompt)]">
          ดาวรวม <span className="text-[var(--wc-secondary)]">★ {totalStars}</span>
        </div>
        )}
      </header>

      <ul className="relative z-[1] m-0 grid flex-1 list-none content-start grid-cols-3 gap-x-4 gap-y-6 p-0 sm:grid-cols-5 lg:grid-cols-7 xl:grid-cols-9 xl:gap-x-5 xl:gap-y-7">
        {students.map((s, i) => {
          const ring = s.attendanceStatus ? RING[s.attendanceStatus] : undefined;
          return (
            <li key={s.id} data-projector-student={s.id} className="flex flex-col items-center gap-2 text-center">
              <div
                aria-hidden="true"
                className="grid h-20 w-20 place-items-center rounded-full border-4 text-3xl font-extrabold shadow-[0_4px_12px_rgba(91,74,50,.15)] xl:h-24 xl:w-24 xl:text-[34px] font-[family-name:var(--font-prompt)]"
                style={{ background: WASH[i % WASH.length], borderColor: ring ?? "#FFFFFF" }}
              >
                {initial(s.name)}
              </div>
              <b className="line-clamp-2 text-lg leading-tight xl:text-[22px]">{s.name}</b>
              {STARS_ENABLED && <span className="text-lg font-bold text-[var(--wc-secondary)] tabular-nums xl:text-xl">★ {s.points}</span>}
            </li>
          );
        })}
      </ul>

      <footer className="relative z-[1] flex flex-wrap justify-center gap-4 xl:gap-6">
        <button type="button" onClick={onPickRandom} className={`${big} bg-[#1B6FE0] text-white`}>สุ่มชื่อ</button>
        <button type="button" onClick={onToggleTimer} className={`${big} bg-[#F2A516] text-[var(--wc-ink)]`}>จับเวลา</button>
        {STARS_ENABLED && (
        <button type="button" onClick={onAwardAll} disabled={isAwarding} className={`${big} bg-[#168A4A] text-white`}>
          {isAwarding ? "กำลังมอบดาว…" : "★ +1 ดาวทั้งห้อง"}
        </button>
        )}
        <Link href={gamesHref} className={`${big} bg-[#D93348] text-white no-underline`}>เปิดเกม</Link>
        <button type="button" onClick={onExit} className={`${big} bg-white text-[var(--wc-ink)]`}>ออกจากโหมดฉาย</button>
      </footer>
    </div>
  );
}
