"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Swords,
  Zap,
  Flame,
  Shield,
  Trophy,
  Crown,
  Sparkles,
  Shuffle,
  RotateCcw,
  Volume2,
  VolumeX,
  Timer,
  Play,
  Pause,
  X,
  Star,
  CheckCircle2,
  Radio,
  Send,
  Users,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { Student } from "../types";
import {
  broadcastLiveQuiz,
  broadcastClassroomState,
  subscribeToStudentAnswers,
  type BroadcastQuizPayload,
  type BroadcastStudentAnswer,
} from "@/lib/classroom-broadcast";
import { STARS_ENABLED } from "@/lib/features";

// Pool of battle arena questions
const BATTLE_QUIZ_POOL: BroadcastQuizPayload[] = [
  {
    questionId: "battle-q1",
    questionText: "การคิดเชิงคำนวณ (Computational Thinking) มี 4 เสาหลัก ข้อใดไม่ใช่?",
    category: "วิทยาการคำนวณ • การคิดเชิงคำนวณ",
    options: [
      { key: "A", text: "Decomposition (แยกย่อยปัญหา)" },
      { key: "B", text: "Pattern Recognition (หารูปแบบ)" },
      { key: "C", text: "Algorithm Design (ออกแบบขั้นตอน)" },
      { key: "D", text: "Memorization (การท่องจำ)" },
    ],
    correctKey: "D",
    timeLimitSeconds: 20,
    points: 15,
    timestamp: Date.now(),
  },
  {
    questionId: "battle-q2",
    questionText: "ในผังงาน (Flowchart) สัญลักษณ์รูปสี่เหลี่ยมผืนผ้า หมายถึงข้อใด?",
    category: "ผังงาน • สัญลักษณ์",
    options: [
      { key: "A", text: "การประมวลผล / คำนวณ (Process)" },
      { key: "B", text: "การตรวจสอบเงื่อนไข (Decision)" },
      { key: "C", text: "จุดเริ่มต้นหรือสิ้นสุด (Start/End)" },
      { key: "D", text: "ทิศทางการไหล (Flowline)" },
    ],
    correctKey: "A",
    timeLimitSeconds: 20,
    points: 15,
    timestamp: Date.now(),
  },
  {
    questionId: "battle-q3",
    questionText: "คำสั่งใดใช้สำหรับการทำงานแบบวนซ้ำเมื่อทราบจำนวนรอบที่แน่นอน?",
    category: "การเขียนโปรแกรม • Loop",
    options: [
      { key: "A", text: "For Loop" },
      { key: "B", text: "If-Else Statement" },
      { key: "C", text: "Switch-Case" },
      { key: "D", text: "Break" },
    ],
    correctKey: "A",
    timeLimitSeconds: 20,
    points: 15,
    timestamp: Date.now(),
  },
  {
    questionId: "battle-q4",
    questionText: "ข้อผิดพลาดในโปรแกรมที่ทำให้ผลลัพธ์ไม่ถูกต้อง ตรงกับคำศัพท์ใด?",
    category: "การดีบัก • Debugging",
    options: [
      { key: "A", text: "Spam" },
      { key: "B", text: "Bug" },
      { key: "C", text: "Cookie" },
      { key: "D", text: "Cache" },
    ],
    correctKey: "B",
    timeLimitSeconds: 20,
    points: 15,
    timestamp: Date.now(),
  },
];

export interface TeamBattleArenaGameProps {
  students: Student[];
  onAwardPoints?: (studentId: string, amount: number, reason?: string) => void;
  onClose?: () => void;
  roomPin?: string;
}

interface DamagePop {
  id: number;
  text: string;
  isCritical: boolean;
  team: "A" | "B";
}

export function TeamBattleArenaGame({
  students = [],
  onAwardPoints,
  onClose,
  roomPin,
}: TeamBattleArenaGameProps) {
  // HP State (0 - 100)
  const [teamA_HP, setTeamA_HP] = useState(100);
  const [teamB_HP, setTeamB_HP] = useState(100);

  // Delayed Ghost Bar HP for authentic fighting game feel
  const [teamA_GhostHP, setTeamA_GhostHP] = useState(100);
  const [teamB_GhostHP, setTeamB_GhostHP] = useState(100);

  // Fighter Matchup State
  const [fighterA, setFighterA] = useState<Student | null>(null);
  const [fighterB, setFighterB] = useState<Student | null>(null);
  const [isSpinningFighters, setIsSpinningFighters] = useState(false);

  // Combo / Super Gauge State
  const [teamACombo, setTeamACombo] = useState(0);
  const [teamBCombo, setTeamBCombo] = useState(0);

  // Hit & Impact Animation triggers
  const [hitTeamA, setHitTeamA] = useState(false);
  const [hitTeamB, setHitTeamB] = useState(false);
  const [screenRumble, setScreenRumble] = useState(false);
  const [damagePops, setDamagePops] = useState<DamagePop[]>([]);

  // 30s Countdown Tension Timer
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Knockout / Victory State
  const [koWinner, setKoWinner] = useState<"A" | "B" | null>(null);
  const [battleCommentary, setBattleCommentary] = useState<string>(
    "กดปุ่ม '🎲 สุ่มคู่ประลอง' เพื่อส่งตัวแทนขึ้นสังเวียน!"
  );

  // Real-time Live Battle Quiz state
  const [activeLiveQuiz, setActiveLiveQuiz] = useState<BroadcastQuizPayload | null>(null);
  const [quizPoolIdx, setQuizPoolIdx] = useState(0);
  const [liveAnswers, setLiveAnswers] = useState<BroadcastStudentAnswer[]>([]);
  const [buzzerWinner, setBuzzerWinner] = useState<BroadcastStudentAnswer | null>(null);

  // Sound & Mute State
  const [isMuted, setIsMuted] = useState(false);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);

  // Fallback Mock Students
  const effectiveStudents = useMemo(() => {
    if (students && students.length > 0) return students;
    return [
      { id: "s1", name: "ด.ช. กิตติศักดิ์ เจริญสุข", number: 1, points: 15, nickname: "กิต" } as Student,
      { id: "s2", name: "ด.ญ. ชลธิชา สิทธิผล", number: 2, points: 18, nickname: "ฝน" } as Student,
      { id: "s3", name: "ด.ช. ธีรภัทร เมธากุล", number: 3, points: 12, nickname: "พีท" } as Student,
      { id: "s4", name: "ด.ญ. นภัสสร แก้วมณี", number: 4, points: 20, nickname: "มิ้นต์" } as Student,
    ];
  }, [students]);

  // Initial random fighter matchup on mount
  useEffect(() => {
    if (effectiveStudents.length >= 2 && !fighterA && !fighterB) {
      setFighterA(effectiveStudents[0]);
      setFighterB(effectiveStudents[1]);
    }
  }, [effectiveStudents]);

  // Sync ghost HP bars with delay
  useEffect(() => {
    const timer = setTimeout(() => {
      setTeamA_GhostHP(teamA_HP);
    }, 400);
    return () => clearTimeout(timer);
  }, [teamA_HP]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTeamB_GhostHP(teamB_HP);
    }, 400);
    return () => clearTimeout(timer);
  }, [teamB_HP]);

  // Timer interval (Pure countdown)
  useEffect(() => {
    if (!isTimerRunning || countdown === null || countdown <= 0) return;
    const interval = setInterval(() => {
      setCountdown((prev) => (prev === null || prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, countdown === null]);

  // Handle countdown sound effects & timeout cleanly
  useEffect(() => {
    if (countdown === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      sound.playAlarm();
    } else if (countdown !== null && countdown <= 5 && countdown > 0 && isTimerRunning && !isMuted) {
      sound.playTick();
    }
  }, [countdown, isTimerRunning, isMuted]);

  // Cleanup music on unmount
  useEffect(() => {
    return () => {
      if (bgMusicRef.current) {
        bgMusicRef.current.pause();
        bgMusicRef.current = null;
      }
    };
  }, []);

  // Audio helper
  const playSound = (type: "hit" | "crit" | "fight" | "ko" | "shield" | "pop") => {
    if (isMuted) return;
    try {
      if (type === "fight") {
        const audio = new Audio("/sounds/battle/fight.mp3");
        audio.volume = 0.65;
        audio.play().catch(() => {});
      } else if (type === "crit") {
        const audio = new Audio("/sounds/activity/explosion.mp3");
        audio.volume = 0.6;
        audio.play().catch(() => sound.playWarning());
      } else if (type === "ko") {
        const audio = new Audio("/sounds/common/celebration.mp3");
        audio.volume = 0.8;
        audio.play().catch(() => sound.playWin());
      } else if (type === "hit") {
        sound.playPointUp();
      } else if (type === "shield") {
        sound.playStarChime();
      } else {
        sound.playPop();
      }
    } catch {
      sound.playPop();
    }
  };

  // Toggle Background Fight Music
  const handleToggleMusic = () => {
    if (!bgMusicRef.current) {
      bgMusicRef.current = new Audio("/sounds/battle/music.mp3");
      bgMusicRef.current.loop = true;
      bgMusicRef.current.volume = 0.35;
    }

    if (isMusicPlaying) {
      bgMusicRef.current.pause();
      setIsMusicPlaying(false);
    } else {
      bgMusicRef.current.play().catch(() => {});
      setIsMusicPlaying(true);
    }
  };

  // 🎲 Dramatic Fighter Matchup Roulette
  const handleRollFighters = () => {
    if (effectiveStudents.length < 2 || isSpinningFighters) return;
    setIsSpinningFighters(true);
    sound.playPop();

    let spins = 0;
    const interval = setInterval(() => {
      const idxA = Math.floor(Math.random() * effectiveStudents.length);
      let idxB = Math.floor(Math.random() * effectiveStudents.length);
      while (idxB === idxA && effectiveStudents.length > 1) {
        idxB = Math.floor(Math.random() * effectiveStudents.length);
      }
      setFighterA(effectiveStudents[idxA]);
      setFighterB(effectiveStudents[idxB]);
      spins++;

      if (spins > 10) {
        clearInterval(interval);
        setIsSpinningFighters(false);
        playSound("fight");
        setScreenRumble(true);
        setTimeout(() => setScreenRumble(false), 500);
        setBattleCommentary("⚡ สังเวียนเปิดแล้ว! นักเรียนทั้งสองฝ่ายพร้อมตอบคำถาม!");
      }
    }, 80);
  };

  // 💥 Execute Attack on Target Team
  const handleAttack = (
    attackerTeam: "A" | "B",
    dmg: number,
    isCrit: boolean = false,
    label: string = "โจมตี"
  ) => {
    if (koWinner) return;

    const defenderTeam = attackerTeam === "A" ? "B" : "A";
    const attackerStudent = attackerTeam === "A" ? fighterA : fighterB;
    const defenderStudent = defenderTeam === "A" ? fighterA : fighterB;

    // Trigger Screen Rumble & Hit Animation
    if (isCrit) {
      setScreenRumble(true);
      setTimeout(() => setScreenRumble(false), 450);
      playSound("crit");
    } else {
      playSound("hit");
    }

    if (defenderTeam === "A") {
      setHitTeamA(true);
      setTimeout(() => setHitTeamA(false), 400);
    } else {
      setHitTeamB(true);
      setTimeout(() => setHitTeamB(false), 400);
    }

    // Add Floating Damage Pop
    const popId = Date.now() + Math.random();
    setDamagePops((prev) => [
      ...prev,
      {
        id: popId,
        text: isCrit ? `💥 CRITICAL! -${dmg}` : `⚔️ -${dmg}`,
        isCritical: isCrit,
        team: defenderTeam,
      },
    ]);
    setTimeout(() => {
      setDamagePops((prev) => prev.filter((p) => p.id !== popId));
    }, 1200);

    // Apply Damage to HP
    if (defenderTeam === "A") {
      setTeamA_HP((prev) => {
        const next = Math.max(0, prev - dmg);
        if (next === 0) handleKO("B");
        return next;
      });
      setTeamBCombo((c) => Math.min(3, c + 1));
    } else {
      setTeamB_HP((prev) => {
        const next = Math.max(0, prev - dmg);
        if (next === 0) handleKO("A");
        return next;
      });
      setTeamACombo((c) => Math.min(3, c + 1));
    }

    // Award Points to Attacker Student
    const starReward = isCrit ? 2 : 1;
    if (attackerStudent && onAwardPoints) {
      onAwardPoints(attackerStudent.id, starReward, `ประลองตอบถูก (${label})`);
    }

    setBattleCommentary(
      `🔥 ${attackerStudent?.name || `ทีม ${attackerTeam}`} โจมตีสำเร็จ! ${
        isCrit ? "คริติคอลรุนแรง!" : ""
      } (ลด ${dmg} HP + มอบ ${starReward} แต้ม)`
    );

    // Reset countdown if was running
    setIsTimerRunning(false);
  };

  // 🛡️ Shield / Barrier / Recovery
  const handleHealOrShield = (team: "A" | "B") => {
    playSound("shield");
    if (team === "A") {
      setTeamA_HP((prev) => Math.min(100, prev + 15));
      setBattleCommentary(`🛡️ ทีม A เปิดบาเรียฟื้นฟูเกราะ +15 HP!`);
    } else {
      setTeamB_HP((prev) => Math.min(100, prev + 15));
      setBattleCommentary(`🛡️ ทีม B เปิดบาเรียฟื้นฟูเกราะ +15 HP!`);
    }
  };

  // 👑 Super Move Strike
  const handleSuperMove = (attackerTeam: "A" | "B") => {
    handleAttack(attackerTeam, 45, true, "ท่าไม้ตาย Super Strike");
    if (attackerTeam === "A") setTeamACombo(0);
    else setTeamBCombo(0);
    launchConfetti();
  };

  // 🏆 K.O. Victory Trigger
  const handleKO = (winner: "A" | "B") => {
    setKoWinner(winner);
    playSound("ko");
    launchConfetti();
    const winningFighter = winner === "A" ? fighterA : fighterB;
    setBattleCommentary(
      `🏆 K.O.!! ชัยชนะเป็นของ ${
        winner === "A" ? "แก๊งสิงโตเพลิง (ทีม A)" : "แก๊งโลมาสายฟ้า (ทีม B)"
      }! ขอแสดงความยินดีกับ ${winningFighter?.name || "ทุกคนในทีม"}!`
    );
  };

  // Reset entire match
  const handleResetMatch = () => {
    setTeamA_HP(100);
    setTeamB_HP(100);
    setTeamA_GhostHP(100);
    setTeamB_GhostHP(100);
    setTeamACombo(0);
    setTeamBCombo(0);
    setKoWinner(null);
    setCountdown(null);
    setIsTimerRunning(false);
    setDamagePops([]);
    setActiveLiveQuiz(null);
    setLiveAnswers([]);
    setBuzzerWinner(null);
    sound.playPop();
    setBattleCommentary("🔄 รีเซ็ตสังเวียนพร้อมประลองรอบใหม่!");
  };

  // Broadcast classroom mode on fighter or mount change (scoped to roomPin)
  useEffect(() => {
    broadcastClassroomState(
      {
        mode: "battle",
        title: "⚔️ ศึกประลองสังเวียนความรู้กำลังเดือด!",
        subtitle: `${fighterA?.name || "ทีม A"} VS ${fighterB?.name || "ทีม B"}`,
        activeFighterNames: [fighterA?.name || "", fighterB?.name || ""].filter(Boolean),
        timestamp: Date.now(),
        roomPin,
      },
      roomPin
    );
  }, [fighterA, fighterB, roomPin]);

  // Synchronize state to refs for thread-safe event listener callbacks without listener tear-down
  const activeLiveQuizRef = useRef<BroadcastQuizPayload | null>(activeLiveQuiz);
  activeLiveQuizRef.current = activeLiveQuiz;

  const buzzerWinnerRef = useRef<BroadcastStudentAnswer | null>(buzzerWinner);
  buzzerWinnerRef.current = buzzerWinner;

  const fighterARef = useRef<Student | null>(fighterA);
  fighterARef.current = fighterA;

  // Subscribe to real-time student answers (scoped to roomPin)
  useEffect(() => {
    const unsubscribe = subscribeToStudentAnswers((answer: BroadcastStudentAnswer) => {
      setLiveAnswers((prev) => {
        if (prev.some((a) => a.studentId === answer.studentId)) return prev;
        return [...prev, answer];
      });

      // Thread-safe buzzer check with refs to prevent race condition when 2 students buzz simultaneously
      const currentQuiz = activeLiveQuizRef.current;
      const currentWinner = buzzerWinnerRef.current;

      if (currentQuiz && answer.isCorrect && !currentWinner) {
        buzzerWinnerRef.current = answer;
        setBuzzerWinner(answer);

        // Check if student deals damage to Team B or Team A
        const currentFighterA = fighterARef.current;
        const isTeamA = currentFighterA?.id === answer.studentId || answer.studentNumber % 2 !== 0;
        const attackerTeam = isTeamA ? "A" : "B";

        handleAttack(attackerTeam, 25, true, `ความไวแสง (${(answer.responseTimeMs / 1000).toFixed(1)}s)`);

        if (onAwardPoints) {
          onAwardPoints(answer.studentId, 2, "ตอบถูกเร็วสุดในสังเวียน!");
        }

        setBattleCommentary(
          `🎯 ${answer.studentName} (#${answer.studentNumber}) กดตอบถูกคนแรกใน ${(answer.responseTimeMs / 1000).toFixed(1)} วิ! ยิงดาเมจใส่ฝ่ายตรงข้าม! 💥`
        );
      }
    }, roomPin);

    return () => unsubscribe();
  }, [onAwardPoints, roomPin]);

  // Teacher broadcasts the next live quiz to student screens (scoped to roomPin)
  const handleBroadcastNextQuiz = () => {
    const nextQ = BATTLE_QUIZ_POOL[quizPoolIdx % BATTLE_QUIZ_POOL.length];
    setQuizPoolIdx((prev) => prev + 1);
    setActiveLiveQuiz(nextQ);
    setLiveAnswers([]);
    setBuzzerWinner(null);

    broadcastLiveQuiz(
      {
        ...nextQ,
        timestamp: Date.now(),
        roomPin,
      },
      roomPin
    );

    setCountdown(nextQ.timeLimitSeconds);
    setIsTimerRunning(true);
    playSound("fight");
    setBattleCommentary(`⚡ ยิงโจทย์ "${nextQ.questionText}" สู่นักเรียนทุกคนแล้ว! เตรียมกดตอบ!`);
  };

  const handleDismissQuiz = () => {
    setActiveLiveQuiz(null);
    setLiveAnswers([]);
    setBuzzerWinner(null);
    sound.playPop();
  };

  return (
    <div
      className={`relative flex flex-col min-h-[640px] max-h-[88vh] overflow-y-auto bg-gradient-to-b from-[#090C19] via-[#0E1328] to-[#05070E] text-white font-thai select-none rounded-3xl transition-transform ${
        screenRumble ? "animate-wiggle" : ""
      }`}
    >
      {/* ─── Cyber Battle Arena Stadium Glow ─── */}
      <div className="pointer-events-none absolute top-0 left-1/4 h-[350px] w-96 rounded-full bg-amber-500/15 blur-3xl" />
      <div className="pointer-events-none absolute top-0 right-1/4 h-[350px] w-96 rounded-full bg-cyan-500/15 blur-3xl" />

      {/* ─── 1. TOP HEADER & HUD ─── */}
      <header className="relative z-20 flex flex-wrap items-center justify-between px-6 py-3.5 border-b border-white/10 bg-black/60 backdrop-blur-xl gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-600 text-slate-950 shadow-md shadow-orange-500/30">
            <Swords className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-950 tracking-wider">
                TEAM BATTLE ARENA 3D
              </span>
              <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-300 border border-rose-400/30">
                ศึกประลองความรู้
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-black text-white tracking-tight mt-0.5">
              ⚔️ สังเวียนประลองความรู้หน้าชั้นเรียน
            </h1>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {/* Background Music Button */}
          <button
            type="button"
            onClick={handleToggleMusic}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              isMusicPlaying
                ? "border-amber-400 bg-amber-400/20 text-amber-300 shadow-xs"
                : "border-white/10 bg-white/5 text-slate-400 hover:text-white"
            }`}
            title="เปิด/ปิดเพลงประกอบสังเวียน"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>{isMusicPlaying ? "เพลง BGM: เปิด" : "เพลง BGM"}</span>
          </button>

          {/* Sound Mute */}
          <button
            type="button"
            onClick={() => {
              setIsMuted((prev) => !prev);
              sound.playPop();
            }}
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition active:scale-95 cursor-pointer"
            title={isMuted ? "เปิดเสียงเอฟเฟกต์" : "ปิดเสียงเอฟเฟกต์"}
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>

          {/* Reset Button */}
          <button
            type="button"
            onClick={handleResetMatch}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/10 transition active:scale-95 cursor-pointer"
            title="รีเซ็ตพลังชีวิตและเริ่มใหม่"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>รีเซ็ต HP</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/30 transition active:scale-95 cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      </header>

      {/* ─── 2. FIGHTING GAME HEALTH BAR HUD (STREET FIGHTER / TEKKEN STYLE) ─── */}
      <div className="relative z-10 px-4 sm:px-8 pt-4 pb-2">
        <div className="grid grid-cols-12 gap-3 items-center max-w-5xl mx-auto">
          {/* TEAM A HP (LEFT) */}
          <div className="col-span-5 space-y-1 text-left">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-1.5">
                <span>🦁 แก๊งสิงโตเพลิง (ทีม A)</span>
                {teamA_HP < 30 && (
                  <span className="rounded bg-rose-600 px-1 text-[9px] font-black text-white animate-pulse">
                    DANGER
                  </span>
                )}
              </span>
              <span className="font-mono text-sm sm:text-base font-black text-white tabular-nums">
                {teamA_HP} <span className="text-xs text-slate-400">/ 100</span>
              </span>
            </div>

            {/* HP Bar Container with Ghost Bar effect */}
            <div className="relative h-5 w-full rounded-full bg-slate-900 border-2 border-amber-400/80 p-0.5 overflow-hidden shadow-[0_0_15px_rgba(251,191,36,0.25)]">
              {/* Ghost Bar (Red trailing) */}
              <div
                className="absolute top-0.5 left-0.5 bottom-0.5 rounded-full bg-rose-600 transition-all duration-500 ease-out"
                style={{ width: `${teamA_GhostHP}%` }}
              />
              {/* Active HP Bar */}
              <div
                className={`relative h-full rounded-full transition-all duration-200 ${
                  teamA_HP > 50
                    ? "bg-gradient-to-r from-amber-500 to-yellow-400"
                    : teamA_HP > 25
                    ? "bg-gradient-to-r from-orange-500 to-amber-500"
                    : "bg-gradient-to-r from-rose-600 to-red-500 animate-pulse"
                }`}
                style={{ width: `${teamA_HP}%` }}
              />
            </div>

            {/* Super Combo Gauge */}
            <div className="flex items-center gap-1 pt-0.5">
              <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider">Super:</span>
              <div className="flex gap-1 flex-1">
                {[1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      teamACombo >= slot
                        ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                        : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* CENTER VS EMBLEM & 30s TIMER */}
          <div className="col-span-2 flex flex-col items-center justify-center">
            {countdown !== null && isTimerRunning ? (
              <div className="relative flex flex-col items-center">
                <span className={`text-2xl sm:text-3xl font-black font-mono tabular-nums ${
                  countdown <= 5 ? "text-rose-500 animate-ping" : "text-amber-300"
                }`}>
                  {countdown}s
                </span>
                <span className="text-[9px] font-bold text-slate-400">เวลากลาง</span>
              </div>
            ) : (
              <motion.div
                animate={{ scale: [1, 1.12, 1], rotate: [-2, 2, -2] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="grid h-12 w-12 sm:h-14 sm:w-14 place-items-center rounded-2xl bg-gradient-to-br from-rose-600 via-orange-500 to-amber-400 text-slate-950 font-black text-base sm:text-xl shadow-[0_0_25px_rgba(244,63,94,0.6)] border-2 border-white/60 font-mono italic"
              >
                VS
              </motion.div>
            )}
          </div>

          {/* TEAM B HP (RIGHT) */}
          <div className="col-span-5 space-y-1 text-right">
            <div className="flex items-center justify-between flex-row-reverse">
              <span className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-1.5 flex-row-reverse">
                <span>🐬 แก๊งโลมาสายฟ้า (ทีม B)</span>
                {teamB_HP < 30 && (
                  <span className="rounded bg-rose-600 px-1 text-[9px] font-black text-white animate-pulse">
                    DANGER
                  </span>
                )}
              </span>
              <span className="font-mono text-sm sm:text-base font-black text-white tabular-nums">
                {teamB_HP} <span className="text-xs text-slate-400">/ 100</span>
              </span>
            </div>

            {/* HP Bar Container */}
            <div className="relative h-5 w-full rounded-full bg-slate-900 border-2 border-cyan-400/80 p-0.5 overflow-hidden shadow-[0_0_15px_rgba(6,182,212,0.25)] flex justify-end">
              {/* Ghost Bar */}
              <div
                className="absolute top-0.5 right-0.5 bottom-0.5 rounded-full bg-rose-600 transition-all duration-500 ease-out"
                style={{ width: `${teamB_GhostHP}%` }}
              />
              {/* Active HP Bar */}
              <div
                className={`relative h-full rounded-full transition-all duration-200 ${
                  teamB_HP > 50
                    ? "bg-gradient-to-l from-cyan-400 to-blue-500"
                    : teamB_HP > 25
                    ? "bg-gradient-to-l from-indigo-500 to-cyan-500"
                    : "bg-gradient-to-l from-rose-600 to-red-500 animate-pulse"
                }`}
                style={{ width: `${teamB_HP}%` }}
              />
            </div>

            {/* Super Combo Gauge */}
            <div className="flex items-center gap-1 justify-end pt-0.5">
              <div className="flex gap-1 flex-1">
                {[3, 2, 1].map((slot) => (
                  <div
                    key={slot}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      teamBCombo >= slot
                        ? "bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)]"
                        : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider">Super:</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 3. MAIN ARENA STAGE (FIGHTER A VS FIGHTER B SHOWDOWN) ─── */}
      <main className="relative z-10 flex-1 px-4 sm:px-8 py-3 flex flex-col justify-between max-w-5xl mx-auto w-full">
        {/* Fighters Showdown Canvas */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center my-auto">
          {/* 🦁 FIGHTER A (LEFT STAGE) */}
          <div
            className={`relative rounded-3xl border-3 border-amber-400/60 bg-gradient-to-b from-amber-500/10 via-slate-900/90 to-slate-950 p-5 shadow-2xl transition-all ${
              hitTeamA ? "border-rose-500 bg-rose-950/40 animate-shake" : ""
            }`}
          >
            {/* Damage Pop Animation */}
            {damagePops
              .filter((p) => p.team === "A")
              .map((p) => (
                <div
                  key={p.id}
                  className={`absolute top-2 right-4 z-40 text-xl sm:text-2xl font-black font-mono animate-pop-bounce drop-shadow-[0_0_12px_rgba(244,63,94,0.9)] ${
                    p.isCritical ? "text-yellow-300 scale-125" : "text-rose-400"
                  }`}
                >
                  {p.text}
                </div>
              ))}

            {/* Fighter Info Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-300 border border-amber-400/40">
                🦁 ตัวแทนทีม A
              </span>
              {STARS_ENABLED && (
              <span className="text-xs font-black text-yellow-300 font-mono">
                ★ {fighterA?.points ?? 15} ดาวสะสม
              </span>
              )}
            </div>

            {/* Fighter Avatar & Stance */}
            <div className="py-4 flex flex-col items-center text-center">
              <motion.div
                animate={
                  isSpinningFighters
                    ? { rotate: [0, 360], scale: [0.8, 1.1, 0.8] }
                    : hitTeamA
                    ? { x: [-15, 15, -10, 10, 0] }
                    : { y: [-4, 4, -4] }
                }
                transition={{ duration: isSpinningFighters ? 0.3 : 2.5, repeat: isSpinningFighters ? Infinity : Infinity, ease: "easeInOut" }}
                className="relative my-2"
              >
                <div className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-3xl border-4 border-amber-400 bg-gradient-to-br from-amber-400/30 via-slate-800 to-slate-950 shadow-[0_0_35px_rgba(251,191,36,0.4)] overflow-hidden flex items-center justify-center">
                  {fighterA?.photo ? (
                    <img src={fighterA.photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <img
                      src={getStudent3DModel({ number: fighterA?.number, avatar: fighterA?.avatar, name: fighterA?.name }).src}
                      alt=""
                      className="h-full w-full object-contain"
                      onError={(e) => {
                        e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                      }}
                    />
                  )}
                </div>
                <span className="absolute -bottom-2 -right-2 rounded-xl bg-slate-900 border border-amber-400 px-2.5 py-0.5 text-xs font-black text-amber-300 font-mono">
                  #{fighterA?.number ?? "01"}
                </span>
              </motion.div>

              <h3 className="text-lg sm:text-xl font-black text-white mt-1">
                {fighterA?.name || "รอสุ่มตัวแทน"}
              </h3>
              {fighterA?.nickname && (
                <p className="text-xs font-bold text-amber-300">
                  (น้อง{fighterA.nickname})
                </p>
              )}
            </div>

            {/* Action Buttons Suite */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleAttack("A", 15, false, "ตอบถูก")}
                  disabled={koWinner !== null}
                  className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 p-3 text-xs font-black text-slate-950 shadow-md transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  ⚔️ ตอบถูก (-15 HP)
                </button>
                <button
                  type="button"
                  onClick={() => handleAttack("A", 30, true, "คริติคอล x2")}
                  disabled={koWinner !== null}
                  className="rounded-2xl bg-gradient-to-r from-orange-500 to-rose-600 hover:brightness-110 p-3 text-xs font-black text-white shadow-md transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  💥 คริติคอล (-30 HP)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleHealOrShield("A")}
                  disabled={koWinner !== null}
                  className="rounded-xl border border-amber-400/30 bg-white/5 hover:bg-white/10 p-2 text-xs font-bold text-amber-300 transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  🛡️ ฟื้นฟูเกราะ (+15 HP)
                </button>

                {/* Super Strike Unlockable */}
                <button
                  type="button"
                  onClick={() => handleSuperMove("A")}
                  disabled={teamACombo < 2 || koWinner !== null}
                  className={`rounded-xl p-2 text-xs font-black transition active:scale-95 cursor-pointer ${
                    teamACombo >= 2
                      ? "bg-gradient-to-r from-yellow-300 via-amber-400 to-rose-500 text-slate-950 shadow-lg shadow-amber-500/40 animate-pulse"
                      : "bg-white/5 text-slate-500 border border-white/5 opacity-50"
                  }`}
                >
                  👑 ท่าไม้ตาย (-45 HP)
                </button>
              </div>
            </div>
          </div>

          {/* 🐬 FIGHTER B (RIGHT STAGE) */}
          <div
            className={`relative rounded-3xl border-3 border-cyan-400/60 bg-gradient-to-b from-cyan-500/10 via-slate-900/90 to-slate-950 p-5 shadow-2xl transition-all ${
              hitTeamB ? "border-rose-500 bg-rose-950/40 animate-shake" : ""
            }`}
          >
            {/* Damage Pop Animation */}
            {damagePops
              .filter((p) => p.team === "B")
              .map((p) => (
                <div
                  key={p.id}
                  className={`absolute top-2 left-4 z-40 text-xl sm:text-2xl font-black font-mono animate-pop-bounce drop-shadow-[0_0_12px_rgba(244,63,94,0.9)] ${
                    p.isCritical ? "text-yellow-300 scale-125" : "text-rose-400"
                  }`}
                >
                  {p.text}
                </div>
              ))}

            {/* Fighter Info Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <span className="rounded-full bg-cyan-400/20 px-3 py-1 text-xs font-black text-cyan-300 border border-cyan-400/40">
                🐬 ตัวแทนทีม B
              </span>
              {STARS_ENABLED && (
              <span className="text-xs font-black text-cyan-300 font-mono">
                ★ {fighterB?.points ?? 18} ดาวสะสม
              </span>
              )}
            </div>

            {/* Fighter Avatar & Stance */}
            <div className="py-4 flex flex-col items-center text-center">
              <motion.div
                animate={
                  isSpinningFighters
                    ? { rotate: [0, -360], scale: [0.8, 1.1, 0.8] }
                    : hitTeamB
                    ? { x: [15, -15, 10, -10, 0] }
                    : { y: [-4, 4, -4] }
                }
                transition={{ duration: isSpinningFighters ? 0.3 : 2.5, repeat: isSpinningFighters ? Infinity : Infinity, ease: "easeInOut" }}
                className="relative my-2"
              >
                <div className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-3xl border-4 border-cyan-400 bg-gradient-to-br from-cyan-400/30 via-slate-800 to-slate-950 shadow-[0_0_35px_rgba(6,182,212,0.4)] overflow-hidden flex items-center justify-center">
                  {fighterB?.photo ? (
                    <img src={fighterB.photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <img
                      src={getStudent3DModel({ number: fighterB?.number, avatar: fighterB?.avatar, name: fighterB?.name }).src}
                      alt=""
                      className="h-full w-full object-contain"
                      onError={(e) => {
                        e.currentTarget.src = "/icons/3d-clay/trophy-trans.png";
                      }}
                    />
                  )}
                </div>
                <span className="absolute -bottom-2 -left-2 rounded-xl bg-slate-900 border border-cyan-400 px-2.5 py-0.5 text-xs font-black text-cyan-300 font-mono">
                  #{fighterB?.number ?? "02"}
                </span>
              </motion.div>

              <h3 className="text-lg sm:text-xl font-black text-white mt-1">
                {fighterB?.name || "รอสุ่มตัวแทน"}
              </h3>
              {fighterB?.nickname && (
                <p className="text-xs font-bold text-cyan-300">
                  (น้อง{fighterB.nickname})
                </p>
              )}
            </div>

            {/* Action Buttons Suite */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleAttack("B", 15, false, "ตอบถูก")}
                  disabled={koWinner !== null}
                  className="rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 p-3 text-xs font-black text-white shadow-md transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  ⚔️ ตอบถูก (-15 HP)
                </button>
                <button
                  type="button"
                  onClick={() => handleAttack("B", 30, true, "คริติคอล x2")}
                  disabled={koWinner !== null}
                  className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 p-3 text-xs font-black text-white shadow-md transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  💥 คริติคอล (-30 HP)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleHealOrShield("B")}
                  disabled={koWinner !== null}
                  className="rounded-xl border border-cyan-400/30 bg-white/5 hover:bg-white/10 p-2 text-xs font-bold text-cyan-300 transition active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  🛡️ ฟื้นฟูเกราะ (+15 HP)
                </button>

                {/* Super Strike Unlockable */}
                <button
                  type="button"
                  onClick={() => handleSuperMove("B")}
                  disabled={teamBCombo < 2 || koWinner !== null}
                  className={`rounded-xl p-2 text-xs font-black transition active:scale-95 cursor-pointer ${
                    teamBCombo >= 2
                      ? "bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/40 animate-pulse"
                      : "bg-white/5 text-slate-500 border border-white/5 opacity-50"
                  }`}
                >
                  👑 ท่าไม้ตาย (-45 HP)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ─── LIVE BATTLE QUIZ ARENA DISPLAY (BROADCAST QUESTION CARD) ─── */}
        <AnimatePresence>
          {activeLiveQuiz && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.98 }}
              className="mt-4 rounded-3xl border-2 border-emerald-400/60 bg-gradient-to-b from-slate-900/95 to-slate-950 p-4 sm:p-5 shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-400" />

              {/* Quiz Header & Live Response Ticker */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-black text-red-400 border border-red-500/30 uppercase">
                    <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                    <span>LIVE QUESTION</span>
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {activeLiveQuiz.category}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-black text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/20">
                    <Users className="h-3.5 w-3.5" />
                    <span>ตอบแล้ว {liveAnswers.length} คน</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleBroadcastNextQuiz}
                    className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition active:scale-95 cursor-pointer"
                  >
                    ข้อถัดไป 🚀
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissQuiz}
                    className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold transition active:scale-95 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Question Text */}
              <div className="py-3">
                <h3 className="text-base sm:text-lg font-black text-white text-center leading-snug">
                  {activeLiveQuiz.questionText}
                </h3>
              </div>

              {/* 4 Options Grid with Live Response Counts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {activeLiveQuiz.options.map((opt) => {
                  const countForOpt = liveAnswers.filter((a) => a.answerKey === opt.key).length;
                  const isCorrect = opt.key === activeLiveQuiz.correctKey;
                  return (
                    <div
                      key={opt.key}
                      className={`relative flex items-center justify-between p-3 rounded-2xl border transition-all ${
                        isCorrect
                          ? "bg-emerald-950/40 border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                          : "bg-white/5 border-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                            isCorrect
                              ? "bg-emerald-400 text-slate-950"
                              : "bg-white/10 text-white"
                          }`}
                        >
                          {opt.key}
                        </span>
                        <span className="text-xs sm:text-sm font-black text-slate-200 truncate">
                          {opt.text}
                        </span>
                      </div>

                      {/* Vote Count Badge */}
                      <span className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-black/40 text-amber-300 border border-white/10 shrink-0 ml-2">
                        {countForOpt} โหวต
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Buzzer Winner Spotlight */}
              {buzzerWinner && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-3 p-2.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-rose-500/20 border border-amber-400/50 flex items-center justify-between gap-2 text-xs font-black text-amber-300"
                >
                  <span className="flex items-center gap-1.5">
                    <Zap className="h-4 w-4 text-amber-400 fill-amber-400 animate-bounce" />
                    <span>
                      🎯 ไวสุดในคาบ: <strong className="text-white">{buzzerWinner.studentName}</strong> (#{buzzerWinner.studentNumber}) ใน {(buzzerWinner.responseTimeMs / 1000).toFixed(1)} วินาที!
                    </span>
                  </span>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    +2 แต้ม ⭐
                  </span>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── 4. LIVE BATTLE COMMENTARY BAR ─── */}
        <div className="mt-4 rounded-2xl bg-black/60 border border-white/10 p-3.5 text-center text-xs sm:text-sm font-black text-amber-300 shadow-lg flex items-center justify-center gap-2">
          <Zap className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="truncate">{battleCommentary}</span>
        </div>

        {/* ─── 5. BOTTOM MATCH CONTROLS & 30s COUNTDOWN ─── */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {/* Roll Fighters Button */}
          <button
            type="button"
            onClick={handleRollFighters}
            disabled={isSpinningFighters}
            className="rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-6 py-3 text-xs sm:text-sm font-black text-slate-950 shadow-xl shadow-orange-500/30 hover:brightness-110 active:scale-95 transition disabled:opacity-50 cursor-pointer flex items-center gap-2"
          >
            <Shuffle className={`h-4 w-4 ${isSpinningFighters ? "animate-spin" : ""}`} />
            <span>{isSpinningFighters ? "กำลังหมุนสุ่มนักเรียน..." : "🎲 สุ่มคู่ประลองรอบใหม่!"}</span>
          </button>

          {/* Live Quiz Broadcast Trigger Button */}
          <button
            type="button"
            onClick={handleBroadcastNextQuiz}
            className="rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500 px-6 py-3 text-xs sm:text-sm font-black text-slate-950 shadow-xl shadow-teal-500/30 hover:brightness-110 active:scale-95 transition cursor-pointer flex items-center gap-2"
          >
            <Radio className="h-4 w-4 animate-pulse text-red-600" />
            <span>⚡ ยิงโจทย์สดสู่มือถือนักเรียน!</span>
          </button>

          {/* 30s Tension Timer Button */}
          <button
            type="button"
            onClick={() => {
              if (countdown === null || countdown === 0) {
                setCountdown(30);
              }
              setIsTimerRunning((prev) => !prev);
              sound.playPop();
            }}
            className={`rounded-2xl px-5 py-3 text-xs font-black border transition active:scale-95 cursor-pointer flex items-center gap-2 ${
              isTimerRunning
                ? "bg-rose-600 border-rose-400 text-white shadow-lg animate-pulse"
                : "bg-white/10 border-white/20 text-white hover:bg-white/20"
            }`}
          >
            <Timer className="h-4 w-4" />
            <span>{isTimerRunning ? `⏱️ หยุดเวลา (${countdown}s)` : "⏱️ สตาร์ทจับเวลา 30s"}</span>
          </button>

          {/* Quick HP Reset */}
          <button
            type="button"
            onClick={handleResetMatch}
            className="rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-3 text-xs font-bold text-slate-300 transition active:scale-95 cursor-pointer flex items-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>รีเซ็ต HP</span>
          </button>
        </div>
      </main>

      {/* ─── 6. SPECTACULAR K.O. VICTORY OVERLAY ─── */}
      <AnimatePresence>
        {koWinner && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md p-6 text-center"
          >
            {/* Giant Slamming K.O. Title */}
            <motion.div
              initial={{ scale: 3, rotate: -20, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 350, damping: 20 }}
              className="relative my-4"
            >
              <div className="absolute inset-0 blur-3xl opacity-75 bg-gradient-to-r from-amber-500 via-rose-600 to-yellow-400" />
              <h1 className="relative text-7xl sm:text-9xl font-black italic tracking-tighter text-transparent bg-gradient-to-b from-yellow-300 via-amber-400 to-rose-600 bg-clip-text drop-shadow-[0_10px_35px_rgba(244,63,94,0.8)] font-mono">
                K.O.!!
              </h1>
            </motion.div>

            {/* Winner Announcement */}
            <div className="space-y-3 max-w-md">
              <span className="rounded-full bg-amber-400 px-4 py-1 text-xs font-black text-slate-950 uppercase shadow-md">
                🏆 ชัยชนะเป็นของ
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-white">
                {koWinner === "A" ? "🦁 แก๊งสิงโตเพลิง (ทีม A)" : "🐬 แก๊งโลมาสายฟ้า (ทีม B)"}
              </h2>
              <p className="text-sm font-bold text-amber-200">
                ตัวแทนชนะเลิศ: {koWinner === "A" ? fighterA?.name : fighterB?.name}
              </p>

              {/* Action Buttons */}
              <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const winnerFighter = koWinner === "A" ? fighterA : fighterB;
                    if (winnerFighter && onAwardPoints) {
                      onAwardPoints(winnerFighter.id, 3, "โบนัส K.O. ชนะเลิศศึกประลอง");
                    }
                    sound.playWin();
                    launchConfetti();
                    handleResetMatch();
                  }}
                  className="w-full sm:w-auto rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  ⭐ มอบ +3 แต้มผู้ชนะ & เริ่มใหม่
                </button>
                <button
                  type="button"
                  onClick={handleResetMatch}
                  className="w-full sm:w-auto rounded-2xl border border-white/20 bg-white/10 hover:bg-white/20 px-5 py-3.5 text-xs font-bold text-white transition cursor-pointer"
                >
                  🔄 เริ่มรอบใหม่ (Rematch)
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
