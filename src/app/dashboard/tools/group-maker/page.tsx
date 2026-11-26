// 📌 หน้าที่: เครื่องมือสุ่มแบ่งกลุ่มนักเรียนด่วน (ธีมอาร์เคดบนกระดาษสีน้ำ — สีทีม ARCADE_SLICES, การ์ดเด้งเข้า)
// เป็นเครื่องมือด่วนอิสระ (Standalone Tool) ที่รองรับทั้ง:
// 1. คัดลอกรายชื่อจาก Excel / Google Sheets หรือพิมพ์เองได้ทันที (ไม่ต้องมีฐานข้อมูลห้องเรียน)
// 2. ดึงรายชื่อจากห้องเรียนที่บันทึกไว้ในระบบ (Classroom Sync) เพียงคลิกเดียว
// 3. พร้อมระบบมาสคอต 8 ทีม 3D แฟนซี และสั่งพิมพ์ใบงานกลุ่ม / รายงานผลการแบ่งกลุ่ม A4 สวยงาม
"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Users2,
  Shuffle,
  Printer,
  RefreshCw,
  Lightbulb,
  FileSpreadsheet,
  Bird,
  Crown,
  Compass,
  Flame,
  Zap,
  Heart,
  Shield,
  Star,
  School,
  type LucideIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import { ARCADE_SLICES, arcadeBtn, arcadeSize, stageIconBtn } from "@/components/arcade/arcade";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { listStudents } from "@/lib/roster";
import { createClient } from "@/lib/supabase/client";
import { browserStorage, readAccountJson, writeAccountJson } from "@/lib/account-storage/account-storage";
import { csvCell } from "@/lib/report-text";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { useBackNav } from "@/hooks/useBackNav";

const DEFAULT_SAMPLE_STUDENTS = [
  "ด.ช. กิตติศักดิ์ เจริญสุข",
  "ด.ช. ชัยวัฒน์ วงศ์สว่าง",
  "ด.ช. ณัฐวุฒิ สิทธิโชค",
  "ด.ช. ธนพล เลิศล้ำ",
  "ด.ช. ธีรเดช เก่งกล้า",
  "ด.ช. ปฏิภาณ วิเศษสุข",
  "ด.ช. พงศกร สว่างเนตร",
  "ด.ญ. กัญญารัตน์ สดใส",
  "ด.ญ. ฐิติมา พากเพียร",
  "ด.ญ. ณิชากร เรียบร้อย",
  "ด.ญ. พรรณนิภา จิตใจดี",
  "ด.ญ. สุพรรณษา มั่นคง",
  "ด.ญ. อนัญญา แจ่มใส",
  "ด.ญ. อรปรียา พรประเสริฐ",
  "ด.ช. จิรายุ ภักดี",
  "ด.ช. ชิษณุพงศ์ ศรีสวัสดิ์",
];

interface TeamTheme {
  name: string;
  emoji: string;
  Icon: LucideIcon;
  bg: string;
  border: string;
  badge: string;
  accent: string;
}

const TEAM_THEMES: TeamTheme[] = [
  {
    name: "ทีมนกฮูกปัญญา",
    emoji: "🦉",
    Icon: Bird,
    bg: "from-amber-100 to-orange-50",
    border: "border-amber-300",
    badge: "bg-amber-600 text-white",
    accent: "text-amber-800",
  },
  {
    name: "ทีมสิงโตผู้กล้า",
    emoji: "🦁",
    Icon: Crown,
    bg: "from-rose-100 to-amber-50",
    border: "border-rose-300",
    badge: "bg-rose-600 text-white",
    accent: "text-rose-800",
  },
  {
    name: "ทีมโลมาฉลาด",
    emoji: "🐬",
    Icon: Compass,
    bg: "from-sky-100 to-teal-50",
    border: "border-sky-300",
    badge: "bg-sky-600 text-white",
    accent: "text-sky-800",
  },
  {
    name: "ทีมเสือดาวว่องไว",
    emoji: "🐆",
    Icon: Flame,
    bg: "from-orange-100 to-amber-50",
    border: "border-orange-300",
    badge: "bg-orange-600 text-white",
    accent: "text-orange-800",
  },
  {
    name: "ทีมกระต่ายความเร็ว",
    emoji: "🐰",
    Icon: Zap,
    bg: "from-emerald-100 to-lime-50",
    border: "border-emerald-300",
    badge: "bg-emerald-600 text-white",
    accent: "text-emerald-800",
  },
  {
    name: "ทีมหมียักษ์ใจดี",
    emoji: "🐻",
    Icon: Heart,
    bg: "from-slate-100 to-amber-50",
    border: "border-slate-300",
    badge: "bg-slate-700 text-white",
    accent: "text-slate-800",
  },
  {
    name: "ทีมมังกรฟ้าผู้ยิ่งใหญ่",
    emoji: "🐉",
    Icon: Shield,
    bg: "from-cyan-100 to-blue-50",
    border: "border-cyan-300",
    badge: "bg-cyan-700 text-white",
    accent: "text-cyan-800",
  },
  {
    name: "ทีมฟีนิกซ์ไฟเพลิง",
    emoji: "🔥",
    Icon: Star,
    bg: "from-fuchsia-100 to-rose-50",
    border: "border-fuchsia-300",
    badge: "bg-fuchsia-600 text-white",
    accent: "text-fuchsia-800",
  },
];

type SavedGroups = {names: string; teams: number; members: string[][]};
function isSavedGroups(value: unknown): value is SavedGroups {
  if (!value || typeof value !== "object") return false;
  const saved = value as Partial<SavedGroups>;
  return typeof saved.names === "string" && typeof saved.teams === "number" &&
    Number.isInteger(saved.teams) && saved.teams >= 2 && saved.teams <= 8 &&
    Array.isArray(saved.members) && saved.members.length <= 8 &&
    saved.members.every(team => Array.isArray(team) && team.every(name => typeof name === "string"));
}

export default function RandomGroupMakerPage() {
  const context = useActiveRoom();
  const {roster, selection, userId} = context;
  if (selection.status === "loading") return <p role="status" className="p-6">กำลังโหลดห้องเรียน…</p>;
  const verified = !!userId && roster?.userId === userId;
  const room = verified && selection.status === "selected" ? selection.room.id : "";
  const rooms = verified && "rooms" in selection ? selection.rooms : [];
  return <GroupMaker key={JSON.stringify([userId,room])} userId={userId} room={room}
    roomPicker={<>
      {rooms.length > 0 && <label className="block text-xs font-bold">ห้องเรียน
        <select aria-label="ห้องเรียน" className="mt-1 w-full rounded-xl border p-2" value={room} onChange={e=>context.select(e.target.value)}>
          <option disabled value="">เลือกห้องเรียน</option>
          {rooms.map(r=><option key={r.id} value={r.id}>{r.roomName} · {r.subjectName}</option>)}
        </select>
      </label>}
      {selection.status === "forbidden" && <p role="alert">คุณไม่มีสิทธิ์ใช้ห้องนี้</p>}
      {selection.status === "error" && <button type="button" onClick={context.reload}>โหลดห้องเรียนอีกครั้ง</button>}
    </>} />;
}

function GroupMaker({userId,room,roomPicker}: {userId:string|null; room:string; roomPicker:React.ReactNode}) {
  const backNav = useBackNav("/dashboard", "กลับหน้าแดชบอร์ด");
  const { profile } = useTeacherProfile();

  const storageName = "group-maker.v2:" + (room || "manual");
  const [initialRead] = useState(() => userId
    ? readAccountJson(browserStorage(), userId, storageName, isSavedGroups)
    : null);
  const [saved, setSaved] = useState<SavedGroups>(() =>
    (initialRead?.ok && initialRead.value) || { names: "", teams: 4, members: [] });
  const { names: studentNamesText, teams: teamCount } = saved;
  const groups = useMemo(() => saved.members.map((members, index) => {
    const theme = TEAM_THEMES[index];
    return { teamName: theme.name, emoji: theme.emoji, members, theme };
  }), [saved.members]);
  const hasGenerated = groups.length > 0;
  const [isShuffling, setIsShuffling] = useState(false);
  const [notice, setNotice] = useState("");
  const readError = initialRead && !initialRead.ok ? initialRead.message : "";
  const [importing, setImporting] = useState(false);
  const alive = useRef(false);
  const shuffleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(shuffleTimer.current);
    };
  }, []);

  const save = useCallback((next: SavedGroups) => {
    setSaved(next);
    if (!userId || !initialRead?.ok) return;
    const result = writeAccountJson(browserStorage(), userId, storageName, next);
    setNotice(result.ok ? "" : result.message);
  }, [initialRead, storageName, userId]);

  const handleExportGroupsCsv = () => {
    if (groups.length === 0) return;
    const rows: Array<Array<string | number>> = [
      ["กลุ่มที่", "ชื่อทีม", "ลำดับในกลุ่ม", "ชื่อ-นามสกุลนักเรียน"],
    ];
    groups.forEach((group, gIdx) => {
      group.members.forEach((member, mIdx) => {
        rows.push([gIdx + 1, `${group.emoji} ${group.teamName}`, mIdx + 1, member]);
      });
    });
    const csv = `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ผลการแบ่งกลุ่ม-${groups.length}ทีม-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    sound?.playSuccess();
  };

  // Parse lines into clean student names
  const currentNamesList = useMemo(() => {
    return studentNamesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [studentNamesText]);

  function cancelShuffle() {
    clearTimeout(shuffleTimer.current);
    setIsShuffling(false);
  }

  function changeNames(names: string) {
    cancelShuffle();
    save({ names, teams: teamCount, members: [] });
  }

  // Pull from classroom directly
  const handleImportFromClassroom = async () => {
    if (!userId || !room || importing) return;
    setImporting(true);
    setNotice("");
    try {
      const roster = await listStudents(createClient(),[room],{expectedUserId:userId});
      if (!alive.current) return;
      if (roster.status !== "ready" || roster.userId !== userId) {
        setNotice(roster.status === "empty" ? "ห้องนี้ยังไม่มีนักเรียน" : "โหลดรายชื่อนักเรียนไม่ได้ กรุณาลองอีกครั้ง");
        return;
      }
      changeNames(roster.data.map(st => `เลขที่ ${st.number} ${st.name}`).join("\n"));
      sound?.playPop();
    } catch {
      if (alive.current) setNotice("โหลดรายชื่อนักเรียนไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      if (alive.current) setImporting(false);
    }
  };

  // Perform random grouping (Fisher-Yates + Round Robin)
  const handleShuffleGroups = useCallback(() => {
    if (currentNamesList.length === 0 || importing || isShuffling) return;
    setIsShuffling(true);
    sound?.playTick();

    const shuffled = [...currentNamesList];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    clearTimeout(shuffleTimer.current);
    shuffleTimer.current = setTimeout(() => {
      const numTeams = Math.min(teamCount, shuffled.length);
      const members = Array.from({ length: numTeams }, (): string[] => []);
      shuffled.forEach((name, index) => members[index % numTeams].push(name));
      save({ names: studentNamesText, teams: teamCount, members });
      setIsShuffling(false);
      sound?.playSuccess();
      launchConfetti();
    }, 650);
  }, [currentNamesList, importing, isShuffling, save, studentNamesText, teamCount]);

  // Spacebar to shuffle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        const active = document.activeElement;
        const isInput =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active instanceof HTMLSelectElement ||
          active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement;
        if (!isInput) {
          e.preventDefault();
          handleShuffleGroups();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleShuffleGroups]);

  const perTeam = Math.ceil(currentNamesList.length / Math.max(1, teamCount));

  return (
    <div data-group-maker className="relative min-h-[100dvh] overflow-x-hidden bg-[var(--wc-paper)] pb-12 text-[#2B2A33] antialiased print:bg-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden print:hidden">
        <div className="wc-wash -left-[10vw] -top-[14vh] h-[55vh] w-[50vw]" style={{ background: "var(--wc-wash-sage)", opacity: 0.5, filter: "blur(40px)" }} />
        <div className="wc-wash -right-[12vw] top-[20vh] h-[60vh] w-[45vw]" style={{ background: "var(--wc-wash-butter)", opacity: 0.5, filter: "blur(44px)" }} />
        <div className="wc-wash -bottom-[18vh] left-[20vw] h-[45vh] w-[50vw]" style={{ background: "var(--wc-wash-peach)", opacity: 0.4, filter: "blur(44px)" }} />
      </div>

      {/* ─── แถบหัวอาร์เคด ─── */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#2B2A33] bg-white/95 px-3 py-2 backdrop-blur-md sm:px-4 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <Link href={backNav.href} title={backNav.label} className={`${stageIconBtn} no-underline`}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{backNav.label}</span>
          </Link>
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[3px] border-[#2B2A33] bg-[#7FD3A0] shadow-[0_3px_0_#2B2A33]">
            <Users2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 truncate text-base font-extrabold leading-tight sm:text-lg font-[family-name:var(--font-prompt)]">สุ่มกลุ่มนักเรียน</h1>
            <p className="m-0 hidden truncate text-xs text-[var(--wc-text-secondary)] sm:block">เลือกห้องหรือวางรายชื่อ แล้วเลือกจำนวนกลุ่ม</p>
          </div>
          {hasGenerated && (
            <>
              <button type="button" onClick={handleExportGroupsCsv} className={stageIconBtn} title="ดาวน์โหลด CSV">
                <FileSpreadsheet className="h-4 w-4" />
                <span className="hidden sm:inline">CSV</span>
              </button>
              <button type="button" onClick={() => window.print()} className={stageIconBtn} title="พิมพ์ใบงานกลุ่ม">
                <Printer className="h-4 w-4" />
                <span className="hidden sm:inline">พิมพ์</span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 print:hidden">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* รายชื่อ */}
          <section aria-label="รายชื่อนักเรียน" className="space-y-3 rounded-[24px] border-[3px] border-[#2B2A33] bg-white p-4 shadow-[0_6px_0_#2B2A33] sm:p-5 lg:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-base font-extrabold font-[family-name:var(--font-prompt)]">
                รายชื่อ <span className="tabular-nums">{currentNamesList.length}</span> คน
              </h2>
              <button type="button" disabled={importing} onClick={() => changeNames("")} className="min-h-9 cursor-pointer rounded-lg px-2 text-sm font-semibold text-[#BE3048] hover:bg-[#FBE5E8] disabled:opacity-50">
                ล้างรายชื่อ
              </button>
            </div>

            <div className="text-sm [&_label]:font-semibold [&_select]:mt-1 [&_select]:h-11 [&_select]:w-full [&_select]:rounded-xl [&_select]:border-2 [&_select]:border-[#2B2A33] [&_select]:bg-white [&_select]:px-3">
              {roomPicker}
            </div>
            {room && (
              <Link href={`/dashboard/classroom?room=${encodeURIComponent(room)}&view=teams`} className="block text-sm font-semibold text-[var(--wc-primary)] underline">
                เปิดผังทีมของห้องนี้
              </Link>
            )}
            {(notice || readError) && <p role="status" className="m-0 rounded-xl bg-[#FFF3CF] px-3 py-2 text-sm">{notice || readError}</p>}

            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!room || importing} onClick={handleImportFromClassroom} className={`${arcadeBtn.green} min-h-11 px-3 text-sm`}>
                <School className="h-4 w-4" />
                {importing ? "กำลังโหลดรายชื่อ…" : "ดึงจากห้องเรียน"}
              </button>
              <button type="button" disabled={importing} onClick={() => changeNames(DEFAULT_SAMPLE_STUDENTS.join("\n"))} className={`${arcadeBtn.paper} min-h-11 px-3 text-sm`}>
                🎲 ตัวอย่าง 16 คน
              </button>
            </div>

            <textarea
              aria-label="รายชื่อนักเรียน"
              disabled={importing}
              rows={9}
              value={studentNamesText}
              onChange={(e) => changeNames(e.target.value)}
              placeholder={"กรอกชื่อนักเรียน 1 บรรทัดต่อ 1 คน\nหรือคัดลอกจาก Excel มาวางได้ทันที"}
              className="w-full rounded-2xl border-2 border-[#2B2A33] bg-[var(--wc-paper)] p-3 text-sm leading-relaxed focus:bg-white focus:outline-none focus:ring-4 focus:ring-[rgba(61,90,214,.25)]"
            />
            <p className="m-0 flex items-center gap-2 text-xs text-[var(--wc-text-secondary)]">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#168A4A]" />
              คัดลอกจากคอลัมน์ Excel หรือ Google Sheets มาวางได้โดยตรง
            </p>
          </section>

          {/* จำนวนกลุ่ม + ปุ่มสุ่ม */}
          <section aria-label="ตั้งค่าการแบ่งกลุ่ม" className="flex flex-col justify-between gap-6 rounded-[24px] border-[3px] border-[#2B2A33] bg-white p-4 shadow-[0_6px_0_#2B2A33] sm:p-6 lg:col-span-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 text-base font-extrabold font-[family-name:var(--font-prompt)]">แบ่งเป็นกี่กลุ่ม</h2>
                <span className="text-sm text-[var(--wc-text-secondary)]">2–8 กลุ่ม</span>
              </div>
              <div role="group" aria-label="จำนวนกลุ่ม" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {[2, 3, 4, 5, 6, 7, 8].map((num) => {
                  const c = ARCADE_SLICES[(num - 2) % ARCADE_SLICES.length];
                  const active = teamCount === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      aria-pressed={active}
                      disabled={importing}
                      onClick={() => {
                        if (teamCount === num) return;
                        cancelShuffle();
                        save({ names: studentNamesText, teams: num, members: [] });
                      }}
                      className={`min-h-14 cursor-pointer rounded-2xl border-[3px] border-[#2B2A33] text-base font-extrabold tabular-nums transition-[transform,box-shadow] active:translate-y-[3px] font-[family-name:var(--font-prompt)] ${
                        active ? "-translate-y-0.5 shadow-[0_5px_0_#2B2A33]" : "bg-white shadow-[0_3px_0_#2B2A33] hover:bg-[#FFF8E6]"
                      }`}
                      style={active ? { background: c.fill, color: c.text } : undefined}
                    >
                      {num} กลุ่ม
                    </button>
                  );
                })}
              </div>
              <p className="m-0 flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#2B2A33]/30 bg-[var(--wc-paper)] p-3 text-sm">
                <Lightbulb className="h-5 w-5 shrink-0 text-[#E86A1C]" />
                <span>
                  นักเรียน <b className="tabular-nums">{currentNamesList.length}</b> คน แบ่ง <b className="tabular-nums">{teamCount}</b> กลุ่ม ได้กลุ่มละประมาณ{" "}
                  <b className="tabular-nums">{perTeam}</b> คน
                </span>
              </p>
            </div>

            <div className="space-y-2 text-center">
              <button
                type="button"
                disabled={importing || isShuffling || currentNamesList.length === 0}
                onClick={handleShuffleGroups}
                className={`${arcadeBtn.red} ${arcadeSize.xl} w-full`}
              >
                <Shuffle className={`h-6 w-6 ${isShuffling ? "motion-safe:animate-spin" : ""}`} />
                {isShuffling ? "กำลังคละกลุ่ม…" : "🎲 สุ่มแบ่งกลุ่มทันที!"}
              </button>
              <p className="m-0 text-sm text-[var(--wc-text-secondary)]">
                หรือกด <kbd className="rounded-md border-2 border-[#2B2A33] bg-white px-1.5 py-0.5 text-xs font-bold">Spacebar</kbd> เพื่อสุ่มใหม่
              </p>
            </div>
          </section>
        </div>

        {/* ระหว่างสุ่ม: การ์ดหมุนคละ */}
        {isShuffling && (
          <div aria-hidden="true" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Array.from({ length: Math.min(teamCount, 8) }).map((_, i) => {
              const c = ARCADE_SLICES[i % ARCADE_SLICES.length];
              return (
                <motion.div
                  key={i}
                  className="grid h-28 place-items-center rounded-[22px] border-[3px] border-[#2B2A33] text-4xl shadow-[0_6px_0_#2B2A33]"
                  style={{ background: c.fill }}
                  animate={{ rotate: [0, -8, 8, -4, 0], y: [0, -10, 0] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.07 }}
                >
                  {TEAM_THEMES[i]?.emoji}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* ผลการแบ่งกลุ่ม */}
        {!isShuffling && hasGroups(groups) && (
          <section aria-label="ผลการแบ่งกลุ่ม" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 text-xl font-extrabold font-[family-name:var(--font-prompt)]">
                ผลการแบ่งกลุ่ม <span className="tabular-nums">{groups.length}</span> ทีม
              </h2>
              <button type="button" onClick={handleShuffleGroups} className={`${arcadeBtn.yellow} ${arcadeSize.md}`}>
                <RefreshCw className="h-4 w-4" />
                สุ่มใหม่อีกครั้ง
              </button>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {groups.map((group, gIdx) => {
                const c = ARCADE_SLICES[gIdx % ARCADE_SLICES.length];
                return (
                  <motion.article
                    key={gIdx}
                    initial={{ opacity: 0, y: 24, scale: 0.85, rotate: gIdx % 2 ? 4 : -4 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 18, delay: gIdx * 0.08 }}
                    className="flex flex-col overflow-hidden rounded-[22px] border-[3px] border-[#2B2A33] bg-white shadow-[0_6px_0_#2B2A33]"
                  >
                    <div className="flex items-center gap-2 border-b-[3px] border-[#2B2A33] px-3 py-2.5" style={{ background: c.fill, color: c.text }}>
                      <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-[#2B2A33] bg-white text-lg">{group.emoji}</span>
                      <h3 className="m-0 min-w-0 flex-1 truncate text-base font-extrabold font-[family-name:var(--font-prompt)]">{group.teamName}</h3>
                      <span className="shrink-0 rounded-full border-2 border-[#2B2A33] bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-[#2B2A33]">{group.members.length} คน</span>
                    </div>
                    <ol className="m-0 flex-1 list-none space-y-1.5 p-3">
                      {group.members.map((member, mIdx) => (
                        <li key={mIdx} className="flex items-center gap-2 rounded-xl bg-[var(--wc-paper)] px-2.5 py-1.5 text-sm font-semibold">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[#2B2A33] bg-white text-xs font-bold tabular-nums">{mIdx + 1}</span>
                          <span className="truncate">{member}</span>
                        </li>
                      ))}
                    </ol>
                    <p className="m-0 border-t-2 border-dashed border-[#2B2A33]/20 px-3 py-2 text-xs text-[var(--wc-text-secondary)]">กลุ่มที่ {gIdx + 1}</p>
                  </motion.article>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <div className="mx-auto max-w-6xl">
        {/* ─── PRINT ONLY WORKSHEET TEMPLATE (A4) ─── */}
        <div className="hidden print:block print:p-6 bg-white text-black">
          <div className="text-center pb-4 border-b-2 border-slate-900 mb-6">
            <h2 className="text-2xl font-black">ใบรายงานผลการสุ่มแบ่งกลุ่มนักเรียน</h2>
            <p className="text-sm mt-1">
              ครูผู้สอน: {profile.displayName || "________________"} • วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6">
            {groups.map((group, idx) => (
              <div key={idx} className="border-2 border-slate-800 rounded-xl p-4 page-break-inside-avoid">
                <div className="flex items-center justify-between border-b border-slate-300 pb-2 mb-3">
                  <h3 className="font-black text-base">
                    {group.emoji} {group.teamName} (กลุ่มที่ {idx + 1})
                  </h3>
                  <span className="text-xs font-bold font-mono">จำนวน {group.members.length} คน</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-sm">
                  {group.members.map((m, mIdx) => (
                    <li key={mIdx} className="py-0.5">
                      {m}
                    </li>
                  ))}
                </ol>
                <div className="mt-4 pt-3 border-t border-dashed border-slate-300 text-xs">
                  <p>หัวหน้ากลุ่ม: ................................................................</p>
                  <p className="mt-1">คะแนนกิจกรรม: .................... / ....................</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function hasGroups(arr: unknown[]): boolean {
  return Array.isArray(arr) && arr.length > 0;
}
