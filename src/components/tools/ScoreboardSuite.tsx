// 📌 หน้าที่: ศูนย์รวมกระดานคะแนนและการจัดอันดับชั้นเรียน (Classroom Scoreboard & Ranking Suite)
// ยุบรวม:
// 1. กระดานคะแนนทีม (Team Scoreboard: แบ่ง 2-6 ทีม แข่งขันตอบคำถาม)
// 2. โพเดียมคนเก่ง (ใช้ดาว — ซ่อนเมื่อ STARS_ENABLED=false)
// ธีมอาร์เคดบนกระดาษสีน้ำ (สีทีม = ARCADE_SLICES)
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useBackNav } from "@/hooks/useBackNav";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { ClassRankingModal } from "@/components/tools/activities";
import { createClient } from "@/lib/supabase/client";
import { getStoredDemoStudents } from "@/lib/demo-classroom-data";
import {
  ArrowLeft,
  Trophy,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Award,
  Crown,
  Flame,
  Heart,
  Compass,
  Zap,
  Plus,
  Minus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { STARS_ENABLED } from "@/lib/features";
import { motion, AnimatePresence } from "framer-motion";
import { ARCADE_SLICES, arcadeBtn, arcadeSize, stageIconBtn } from "@/components/arcade/arcade";

interface Team {
  id: number;
  name: string;
  Icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  score: number;
  color: string;
  bgLight: string;
  border: string;
}

const defaultTeams: Team[] = [
  { id: 1, name: "ทีมสิงโตเจ้าป่า", Icon: Crown, iconBg: "bg-amber-100", iconColor: "text-amber-700", score: 0, color: "text-amber-700", bgLight: "from-amber-50 to-orange-50", border: "border-amber-200" },
  { id: 2, name: "ทีมเสือพลังเสือ", Icon: Flame, iconBg: "bg-rose-100", iconColor: "text-rose-700", score: 0, color: "text-rose-700", bgLight: "from-rose-50 to-pink-50", border: "border-rose-200" },
  { id: 3, name: "ทีมแพนด้าใจดี", Icon: Heart, iconBg: "bg-emerald-100", iconColor: "text-emerald-700", score: 0, color: "text-emerald-700", bgLight: "from-emerald-50 to-teal-50", border: "border-emerald-200" },
  { id: 4, name: "ทีมจิ้งจอกปัญญา", Icon: Sparkles, iconBg: "bg-blue-100", iconColor: "text-blue-700", score: 0, color: "text-blue-700", bgLight: "from-blue-50 to-sky-50", border: "border-blue-200" },
  { id: 5, name: "ทีมโลมาแสนรู้", Icon: Compass, iconBg: "bg-cyan-100", iconColor: "text-cyan-700", score: 0, color: "text-cyan-700", bgLight: "from-cyan-50 to-sky-50", border: "border-cyan-200" },
  { id: 6, name: "ทีมเหยี่ยวสายฟ้า", Icon: Zap, iconBg: "bg-yellow-100", iconColor: "text-yellow-800", score: 0, color: "text-yellow-800", bgLight: "from-yellow-50 to-amber-50", border: "border-yellow-200" },
];

export type ScoreboardTab = "teams" | "podium";

interface ScoreboardSuiteProps {
  initialTab?: ScoreboardTab;
}

export function ScoreboardSuite({ initialTab = "teams" }: ScoreboardSuiteProps) {
  const backNav = useBackNav();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") as ScoreboardTab) || initialTab;
  // ระบบดาวปิด → ไม่มีโพเดียมดาว เหลือคะแนนกลุ่ม
  const queryTab: ScoreboardTab = STARS_ENABLED ? rawTab : "teams";

  const { profile } = useTeacherProfile();
  const [activeTab, setActiveTab] = useState<ScoreboardTab>(queryTab);

  // Team Scoreboard states
  const [teamCount, setTeamCount] = useState(4);
  const [teams, setTeams] = useState<Team[]>(defaultTeams);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [winnerTeam, setWinnerTeam] = useState<Team | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScoreboardHydrated, setIsScoreboardHydrated] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Hydrate scoreboard teams & scores from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("classplus_scoreboard_teams_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.teamCount === "number" && parsed.teamCount >= 2 && parsed.teamCount <= 6) {
          setTeamCount(parsed.teamCount);
        }
        if (Array.isArray(parsed.teams)) {
          setTeams((prev) =>
            prev.map((team) => {
              const saved = parsed.teams.find((t: any) => Number(t.id) === team.id);
              if (!saved) return team;
              return {
                ...team,
                name: typeof saved.name === "string" && saved.name.trim() ? saved.name : team.name,
                score: typeof saved.score === "number" && saved.score >= 0 ? saved.score : team.score,
              };
            })
          );
        }
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setIsScoreboardHydrated(true);
    }
  }, []);

  // Persist scoreboard teams & scores to localStorage
  useEffect(() => {
    if (!isScoreboardHydrated) return;
    try {
      window.localStorage.setItem(
        "classplus_scoreboard_teams_v1",
        JSON.stringify({
          teamCount,
          teams: teams.map((t) => ({ id: t.id, name: t.name, score: t.score })),
        })
      );
    } catch {
      // ignore quota error
    }
  }, [isScoreboardHydrated, teamCount, teams]);

  // Individual Podium states
  const [isPodiumOpen, setIsPodiumOpen] = useState(queryTab === "podium");
  const [students, setStudents] = useState<Array<{ id: string; name: string; number?: number; points?: number }>>(() => {
    const demo = getStoredDemoStudents();
    return demo.map((s, idx) => ({
      id: s.id,
      name: s.name,
      number: s.number ?? idx + 1,
      points: s.points ?? 0,
    }));
  });

  useEffect(() => {
    if (queryTab === "podium") {
      setActiveTab("podium");
      setIsPodiumOpen(true);
    } else {
      setActiveTab("teams");
    }
  }, [queryTab]);

  // Load students from DB or server store (/api/classroom/students) or local fallback
  useEffect(() => {
    async function loadStudents() {
      try {
        const supabase = createClient();
        const { data: classrooms } = await supabase
          .from("classrooms")
          .select("id")
          .limit(1);

        if (classrooms && classrooms.length > 0) {
          const { data: dbStudents } = await supabase
            .from("students")
            .select("id, name, number, points")
            .eq("classroom_id", classrooms[0].id)
            .order("number", { ascending: true });

          if (dbStudents && dbStudents.length > 0) {
            setStudents(
              dbStudents.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
                points: s.points ?? 0,
              }))
            );
            return;
          }
        }
      } catch {
        // fallback to server store
      }

      try {
        const res = await fetch("/api/classroom/students", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data) && json.data.length > 0) {
            setStudents(
              json.data.map((s: any, idx: number) => ({
                id: String(s.id),
                name: String(s.name),
                number: Number(s.number ?? idx + 1),
                points: Number(s.points ?? 0),
              }))
            );
          }
        }
      } catch {
        // demo fallback already loaded in initial state
      }
    }
    loadStudents();
  }, []);

  const activeTeams = teams.slice(0, teamCount);

  const changeScore = (teamId: number, delta: number) => {
    setTeams((prev) =>
      prev.map((t) => {
        if (t.id === teamId) {
          const newScore = Math.max(0, t.score + delta);
          return { ...t, score: newScore };
        }
        return t;
      })
    );

    if (soundEnabled) {
      if (delta > 0) sound.playPointUp();
      else sound.playWarning();
    }
  };

  const updateTeamName = (teamId: number, newName: string) => {
    setTeams((prev) =>
      prev.map((t) => (t.id === teamId ? { ...t, name: newName } : t))
    );
  };

  const handleAnnounceWinner = () => {
    if (activeTeams.length === 0) return;
    const sorted = [...activeTeams].sort((a, b) => b.score - a.score);
    const top = sorted[0];
    if (top.score <= 0) return; // ยังไม่มีใครได้คะแนน
    setWinnerTeam(top);
    if (soundEnabled) sound.playWin();
    launchConfetti(4000);
  };

  const handleReset = () => {
    setTeams((prev) => prev.map((t) => ({ ...t, score: 0 })));
    setWinnerTeam(null);
    sound.playPop();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const handleSelectTab = (tab: ScoreboardTab) => {
    sound?.playPop();
    setActiveTab(tab);
    if (tab === "podium") {
      setIsPodiumOpen(true);
    }
  };

  const topScore = Math.max(0, ...activeTeams.map((t) => t.score));
  const leaders = activeTeams.filter((t) => t.score === topScore && topScore > 0);
  const teamColor = (idx: number) => ARCADE_SLICES[idx % ARCADE_SLICES.length];

  return (
    <div
      ref={containerRef}
      data-scoreboard-suite
      className="relative min-h-[100dvh] select-none overflow-x-hidden bg-[var(--wc-paper)] pb-16 text-[#2B2A33]"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wc-wash -left-[10vw] -top-[14vh] h-[55vh] w-[50vw]" style={{ background: "var(--wc-wash-butter)", opacity: 0.55, filter: "blur(40px)" }} />
        <div className="wc-wash -right-[12vw] top-[25vh] h-[60vh] w-[45vw]" style={{ background: "var(--wc-wash-lilac)", opacity: 0.4, filter: "blur(44px)" }} />
        <div className="wc-wash -bottom-[20vh] left-[15vw] h-[45vh] w-[55vw]" style={{ background: "var(--wc-wash-sage)", opacity: 0.45, filter: "blur(44px)" }} />
      </div>

      {/* ─── แถบหัวอาร์เคด ─── */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#2B2A33] bg-white/95 px-3 py-2 backdrop-blur-md sm:px-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <Link href={backNav.href} title={backNav.label} className={`${stageIconBtn} no-underline`}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{backNav.label}</span>
          </Link>
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[3px] border-[#2B2A33] bg-[#FFD45A] shadow-[0_3px_0_#2B2A33]">
            <Trophy className="h-5 w-5 stroke-[2.4]" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 truncate text-base font-extrabold leading-tight sm:text-lg font-[family-name:var(--font-prompt)]">คะแนนทีม</h1>
            <p className="m-0 hidden truncate text-xs text-[var(--wc-text-secondary)] sm:block">
              {activeTab === "podium" ? "เวทีเกียรติยศโพเดียมคนเก่ง" : "แข่งขันตอบคำถามและกิจกรรมกลุ่ม · ฉายหน้าห้องได้"}
            </p>
          </div>
          {STARS_ENABLED && (
            <div role="group" aria-label="โหมดกระดาน" className="flex gap-1.5">
              <button type="button" aria-pressed={activeTab === "teams"} onClick={() => handleSelectTab("teams")} className={stageIconBtn}>
                <Users className="h-4 w-4" />
                ทีม
              </button>
              <button type="button" aria-pressed={activeTab === "podium"} onClick={() => handleSelectTab("podium")} className={stageIconBtn}>
                <Award className="h-4 w-4" />
                โพเดียม
              </button>
            </div>
          )}
          <button type="button" onClick={() => setSoundEnabled((s) => !s)} className={stageIconBtn} title={soundEnabled ? "ปิดเสียง" : "เปิดเสียง"} aria-label={soundEnabled ? "ปิดเสียง" : "เปิดเสียง"}>
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#D93348]" />}
          </button>
          <button type="button" onClick={toggleFullscreen} className={stageIconBtn} title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มหน้าจอ"} aria-label={isFullscreen ? "ออกจากเต็มจอ" : "เต็มหน้าจอ"}>
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {activeTab === "podium" ? (
        <div className="relative z-10">
          <ClassRankingModal
            isOpen={isPodiumOpen}
            onClose={() => {
              setIsPodiumOpen(false);
              setActiveTab("teams");
            }}
            students={students}
          />
        </div>
      ) : (
        <main className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
          {/* แถบควบคุม */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border-[3px] border-[#2B2A33] bg-white p-3 shadow-[0_5px_0_#2B2A33] sm:p-4">
            <div role="group" aria-label="จำนวนทีม" className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">จำนวนทีม</span>
              {[2, 3, 4, 5, 6].map((num) => (
                <button
                  key={num}
                  type="button"
                  aria-pressed={teamCount === num}
                  onClick={() => {
                    setTeamCount(num);
                    sound.playPop();
                  }}
                  className={`h-11 w-11 cursor-pointer rounded-xl border-2 border-[#2B2A33] text-base font-bold tabular-nums transition active:translate-y-[2px] ${
                    teamCount === num ? "bg-[#2B2A33] text-white" : "bg-white hover:bg-[#FFF8E6]"
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleAnnounceWinner} className={`${arcadeBtn.yellow} ${arcadeSize.md}`}>
                <Crown className="h-5 w-5" />
                ประกาศทีมชนะ
              </button>
              <button type="button" onClick={handleReset} className={`${arcadeBtn.paper} ${arcadeSize.md}`}>
                <RotateCcw className="h-4 w-4" />
                รีเซ็ต
              </button>
            </div>
          </div>

          {/* การ์ดทีม */}
          <div
            className={`grid gap-5 ${
              teamCount === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : teamCount === 3
                  ? "grid-cols-1 md:grid-cols-3"
                  : teamCount === 4
                    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {activeTeams.map((team, idx) => {
              const Icon = team.Icon;
              const c = teamColor(idx);
              const leading = leaders.some((l) => l.id === team.id);
              return (
                <section
                  key={team.id}
                  data-team-card={team.id}
                  aria-label={team.name}
                  className={`relative flex flex-col overflow-hidden rounded-[26px] border-[3px] border-[#2B2A33] bg-white shadow-[0_7px_0_#2B2A33] transition-transform ${leading ? "-translate-y-1" : ""}`}
                >
                  <div className="flex items-center gap-2 border-b-[3px] border-[#2B2A33] px-4 py-3" style={{ background: c.fill, color: c.text }}>
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-[#2B2A33] bg-white text-[#2B2A33]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <input
                      type="text"
                      value={team.name}
                      aria-label={`ชื่อทีมที่ ${idx + 1}`}
                      onChange={(e) => updateTeamName(team.id, e.target.value)}
                      className="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-lg font-extrabold placeholder:opacity-70 focus:bg-white/20 focus:outline-none font-[family-name:var(--font-prompt)]"
                      style={{ color: c.text }}
                    />
                    {leading && (
                      <span className="shrink-0 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] px-2 py-0.5 text-xs font-bold text-[#2B2A33]">
                        👑 นำ
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col items-center justify-center px-4 py-5">
                    <motion.span
                      key={team.score}
                      initial={{ scale: 1.35, y: -6 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: "spring", stiffness: 520, damping: 16 }}
                      aria-live="polite"
                      className="text-[clamp(4rem,9vw,6.5rem)] font-extrabold leading-none tabular-nums font-[family-name:var(--font-prompt)]"
                    >
                      {team.score}
                    </motion.span>
                    <span className="mt-1 text-sm font-semibold text-[var(--wc-text-secondary)]">คะแนน</span>
                  </div>

                  <div className="flex items-stretch gap-2 px-4 pb-5">
                    <button type="button" aria-label={`ลด 1 คะแนน ${team.name}`} onClick={() => changeScore(team.id, -1)} className={`${arcadeBtn.paper} min-h-14 w-14 px-0`}>
                      <Minus className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => changeScore(team.id, 1)}
                      className={`${arcadeBtn.paper} min-h-14 flex-1 text-xl`}
                      style={{ background: c.fill, color: c.text }}
                    >
                      <Plus className="h-5 w-5" />
                      1
                    </button>
                    <button type="button" onClick={() => changeScore(team.id, 5)} className={`${arcadeBtn.paper} min-h-14 w-16 px-0 text-lg`}>
                      +5
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        </main>
      )}

      {/* ประกาศผู้ชนะ */}
      <AnimatePresence>
        {winnerTeam && (
          <motion.div
            key="winner"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] grid place-items-center bg-[#2B2A33]/45 p-4"
            onClick={() => setWinnerTeam(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="ทีมชนะ"
              initial={{ scale: 0.6, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-[32px] border-[4px] border-[#2B2A33] bg-white p-8 text-center shadow-[0_10px_0_#2B2A33]"
            >
              <div aria-hidden="true" className="mx-auto grid h-20 w-20 place-items-center rounded-3xl border-[3px] border-[#2B2A33] bg-[#FFD45A] text-4xl shadow-[0_5px_0_#2B2A33]">🏆</div>
              <p className="m-0 mt-4 text-sm font-semibold text-[var(--wc-text-secondary)]">
                {leaders.length > 1 ? "เสมอกัน!" : "ทีมชนะเลิศ"}
              </p>
              <h2 className="m-0 mt-1 text-3xl font-extrabold sm:text-4xl font-[family-name:var(--font-prompt)]">
                {leaders.length > 1 ? leaders.map((l) => l.name).join(" · ") : winnerTeam.name}
              </h2>
              <p className="m-0 mt-2 text-xl font-bold tabular-nums">{winnerTeam.score} คะแนน</p>
              <button type="button" onClick={() => setWinnerTeam(null)} className={`${arcadeBtn.green} ${arcadeSize.lg} mt-6`}>
                เยี่ยมมาก!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
