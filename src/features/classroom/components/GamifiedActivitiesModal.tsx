"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Sparkles,
  Trophy,
  RotateCcw,
  Play,
  Pause,
  Camera,
  Gift,
  Zap,
  Volume2,
  Shuffle,
  Plus,
} from "lucide-react";
import type { Student } from "../types";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudentAvatarUrl } from "@/lib/student-3d-models";
import { MusicalChairs3DGame } from "./MusicalChairs3DGame";
import { LabStationTimer3D } from "./LabStationTimer3D";
import { ClassroomTwistCardsArena } from "./ClassroomTwistCardsArena";
import { TeamBattleArenaGame } from "./TeamBattleArenaGame";
import { STARS_ENABLED } from "@/lib/features";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

export type GamifiedToolType =
  | "team_battle"
  | "rps_battle"
  | "gift_box"
  | "twist_cards"
  | "face_picker"
  | "musical_chairs"
  | "lab_rolling"
  | "random_topic"
  | "color_cards"
  | "random_letter"
  | "bomb_timer"
  | null;

interface GamifiedActivitiesModalProps {
  activeTool: GamifiedToolType;
  onClose: () => void;
  students: Student[];
  /** ไม่ส่ง = ระบบดาวปิด (เกมไม่บันทึกดาว) */
  onAwardPoints?: (studentId: string, delta: number, reason?: string) => void;
  roomPin?: string;
}

const TWIST_CARDS_DATA = [
  {
    id: 1,
    title: "🔄 สลับบทบาทถามครู!",
    desc: "นักเรียนได้สิทธิ์ตั้งคำถามท้าทายคุณครู 1 ข้อ หรือให้คุณครูช่วยใบ้คำตอบครึ่งหนึ่ง",
    color: "from-amber-600 via-orange-600 to-rose-600",
    badge: "ระดับตำนาน",
  },
  {
    id: 2,
    title: "💡 ขอคำใบ้พิเศษ 2 ชั้น",
    desc: "คุณครูต้องบอกคำใบ้สำคัญให้ 2 อย่าง หรือตัดตัวเลือกที่ผิดออกให้ 2 ข้อทันที",
    color: "from-amber-500 to-orange-500",
    badge: "ตัวช่วยอัจฉริยะ",
  },
  {
    id: 3,
    title: "🤝 จับคู่คิด (Think-Pair)",
    desc: "เรียกเพื่อนสนิทในห้องมาช่วยกระซิบปรึกษาหาคำตอบได้ 1 คน เป็นเวลา 30 วินาที!",
    color: "from-emerald-500 to-teal-600",
    badge: "พลังมิตรภาพ",
  },
  {
    id: 4,
    title: "🏃 ส่งไม้ต่อให้เพื่อน!",
    desc: "สามารถส่งต่อคำถามข้อนี้ให้เพื่อนคนไหนก็ได้ในห้อง ถ้าเพื่อนตอบถูก รับแต้มคู่กันทั้งสองคน!",
    color: "from-rose-500 to-pink-600",
    badge: "พลิกสถานการณ์",
  },
  {
    id: 5,
    title: "🗳️ โหวตช่วยกันทั้งห้อง",
    desc: "ให้เพื่อนทั้งห้องยกมือโหวตคำตอบที่คิดว่าถูกที่สุด แล้วตัดสินใจตามเสียงข้างมากได้เลย!",
    color: "from-sky-500 to-blue-600",
    badge: "ประชาธิปไตย",
  },
  {
    id: 6,
    title: "⚡ คะแนนคูณสอง (Double XP x2)",
    desc: "หากตอบคำถามข้อนี้ถูก จะได้รับแต้มความดีเพิ่มขึ้นเป็น 2 เท่าทันที!",
    color: "from-yellow-500 to-amber-600",
    badge: "โบนัสพิเศษ",
  },
  {
    id: 7,
    title: "🛡️ เกราะป้องกันตอบผิด 1 ครั้ง",
    desc: "ถ้าตอบผิดในรอบนี้จะไม่เสียสิทธิ์ และสามารถลองตอบใหม่ได้อีก 1 ครั้งฟรี!",
    color: "from-cyan-500 to-blue-500",
    badge: "เกราะวิเศษ",
  },
  {
    id: 8,
    title: "📖 เปิดสมุดดูโพยได้ 15 วินาที",
    desc: "ได้รับอนุญาตให้เปิดหนังสือเรียนหรือสมุดจดดูเนื้อหาได้เป็นเวลา 15 วินาที!",
    color: "from-fuchsia-500 to-purple-600",
    badge: "เนตรปราชญ์",
  },
  {
    id: 9,
    title: "🎉 โบนัสยกแก๊ง! (+1 แต้มแถวเดียวกัน)",
    desc: "ถ้าตอบถูก เพื่อนที่นั่งแถวเดียวกันหรือกลุ่มเดียวกันรับแต้มพิเศษไปด้วยทุกคน!",
    color: "from-lime-500 to-emerald-600",
    badge: "ปาร์ตี้ยกทีม",
  },
];

const DEFAULT_GIFT_ITEMS = [
  "⭐ รับฟรี +3 แต้มความดีทันที!",
  "👑 สิทธิ์นั่งเก้าอี้คุณครู 1 คาบเรียน",
  "🍬 ขนม/สติกเกอร์รางวัลพิเศษจากครู 1 ชิ้น",
  "🎟️ บัตรฟรีพาส ไม่ต้องลบกระดาน 1 สัปดาห์",
  "✨ เลือกเพลงเปิดตอนพักเที่ยงได้ 1 เพลง",
  "🎁 โบนัสพิเศษ +5 แต้มความดี!",
  "🤝 มอบแต้มให้เพื่อนรักในห้อง +2 แต้ม",
  "🏆 ขึ้นแท่นนักเรียนแต้มเด่นประจำวัน",
];

const THAI_LETTERS = "กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ".split("");
const ENG_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function GamifiedActivitiesModal({
  activeTool,
  onClose,
  students,
  onAwardPoints,
  roomPin,
}: GamifiedActivitiesModalProps) {
  // ─── 2. ROCK PAPER SCISSORS STATE ───
  const [rpsPlayerChoice, setRpsPlayerChoice] = useState<"rock" | "paper" | "scissors" | null>(null);
  const [rpsTeacherChoice, setRpsTeacherChoice] = useState<"rock" | "paper" | "scissors" | null>(null);
  const [rpsCounting, setRpsCounting] = useState(false);
  const [rpsResult, setRpsResult] = useState<string | null>(null);
  const [rpsCameraOn, setRpsCameraOn] = useState(false);

  // ─── 3. MYSTIC GIFT CARDS STATE ───
  const [giftItems, setGiftItems] = useState<string[]>(DEFAULT_GIFT_ITEMS);
  const [newGiftInput, setNewGiftInput] = useState("");
  const [openedGiftIndices, setOpenedGiftIndices] = useState<number[]>([]);
  const [shuffledGifts, setShuffledGifts] = useState<string[]>(DEFAULT_GIFT_ITEMS);

  // ─── 4. TWIST CARDS STATE ───
  const [selectedTwistCard, setSelectedTwistCard] = useState<
    (typeof TWIST_CARDS_DATA)[number] | null
  >(null);
  const [isShufflingTwist, setIsShufflingTwist] = useState(false);

  // ─── 5. FACE RANDOMIZER STATE ───
  const [faceScanning, setFaceScanning] = useState(false);
  const [faceWinner, setFaceWinner] = useState<Student | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // ─── 6. MUSICAL CHAIRS 3D STATE ───
  const [mcSurvivors, setMcSurvivors] = useState<Student[]>([]);
  const [mcPlaying, setMcPlaying] = useState(false);
  const [mcAngle, setMcAngle] = useState(0);
  const [mcEliminated, setMcEliminated] = useState<Student | null>(null);

  // ─── 7. LAB BELL STATION ROTATION STATE ───
  const [labStationsCount, setLabStationsCount] = useState(4);
  const [labCurrentRound, setLabCurrentRound] = useState(1);
  const [labSecondsLeft, setLabSecondsLeft] = useState(180);
  const [labRunning, setLabRunning] = useState(false);

  // ─── 8. QUICK GENERATORS (TOPIC / COLOR / LETTER / BOMB) ───
  const [randomLetterPool, setRandomLetterPool] = useState<"TH" | "EN">("TH");
  const [pickedLetter, setPickedLetter] = useState<string>("ก");
  const [bombSeconds, setBombSeconds] = useState(20);
  const [bombRunning, setBombRunning] = useState(false);
  const [bombExploded, setBombExploded] = useState(false);
  const [customTopics, setCustomTopics] = useState<string[]>([
    "ยกตัวอย่างสิ่งมีชีวิตในระบบนิเวศ 3 ชนิด",
    "บอกข้อดีของการใช้ AI ในชีวิตประจำวัน",
    "แต่งประโยคภาษาอังกฤษจากคำกริยา 1 ประโยค",
    "คิดเลขเร็ว: (15 × 4) + 25 ได้เท่าไหร่?",
    "บอกชื่อจังหวัดในภาคเหนือมา 2 จังหวัด",
    "สรุปใจความสำคัญที่ได้เรียนวันนี้ใน 1 ประโยค",
  ]);
  const [pickedTopic, setPickedTopic] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRpsCameraOn(false);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setRpsCameraOn(true);
    } catch {
      setRpsCameraOn(false);
    }
  };

  useEffect(() => {
    if (activeTool === "musical_chairs" && students.length > 0) {
      setMcSurvivors(students.slice(0, Math.min(students.length, 10)));
      setMcEliminated(null);
      setMcPlaying(false);
    }
    if (activeTool === "gift_box") {
      setShuffledGifts([...giftItems].sort(() => Math.random() - 0.5));
      setOpenedGiftIndices([]);
    }
    if (!activeTool) {
      stopCamera();
      setMcPlaying(false);
      setLabRunning(false);
      setBombRunning(false);
    }
  }, [activeTool, students, giftItems]);

  // Musical Chairs rotation animation
  useEffect(() => {
    if (!mcPlaying) return;
    const interval = setInterval(() => {
      setMcAngle((prev) => (prev + 9) % 360);
    }, 80);
    return () => clearInterval(interval);
  }, [mcPlaying]);

  // Lab Bell timer
  useEffect(() => {
    if (!labRunning) return;
    const timer = setInterval(() => {
      setLabSecondsLeft((prev) => {
        if (prev <= 1) {
          sound.playLevelUp();
          launchConfetti();
          setLabCurrentRound((r) => (r < labStationsCount ? r + 1 : 1));
          return 180;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [labRunning, labStationsCount]);

  // Bomb timer
  useEffect(() => {
    if (!bombRunning) return;
    const timer = setInterval(() => {
      setBombSeconds((prev) => {
        if (prev <= 1) {
          setBombRunning(false);
          setBombExploded(true);
          sound.playShame();
          return 0;
        }
        sound.playPop();
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [bombRunning]);

  if (!activeTool) return null;

  // Helper: play Rock Paper Scissors
  const handlePlayRps = (choice: "rock" | "paper" | "scissors") => {
    setRpsCounting(true);
    setRpsResult(null);
    sound.playPop();
    setTimeout(() => {
      const opts: Array<"rock" | "paper" | "scissors"> = ["rock", "paper", "scissors"];
      const tChoice = opts[Math.floor(Math.random() * opts.length)];
      setRpsPlayerChoice(choice);
      setRpsTeacherChoice(tChoice);
      setRpsCounting(false);

      if (choice === tChoice) {
        setRpsResult("🤝 เสมอกัน! มาเป่ายิงฉุบตัดสินอีกตา!");
      } else if (
        (choice === "rock" && tChoice === "scissors") ||
        (choice === "scissors" && tChoice === "paper") ||
        (choice === "paper" && tChoice === "rock")
      ) {
        sound.playWin();
        launchConfetti();
        setRpsResult("🎉 นักเรียนชนะคุณครู! รับคะแนนความดีพิเศษไปเลย!");
      } else {
        sound.playPop();
        setRpsResult("😎 คุณครูชนะรวด! นักเรียนต้องตอบคำถามพิเศษ 1 ข้อ!");
      }
    }, 650);
  };

  // Helper: Musical Chairs stop music & eliminate 1
  const handleStopMusicalChairs = () => {
    if (mcSurvivors.length <= 1) return;
    setMcPlaying(false);
    const outIdx = Math.floor(Math.random() * mcSurvivors.length);
    const outStudent = mcSurvivors[outIdx];
    const remaining = mcSurvivors.filter((_, idx) => idx !== outIdx);
    setMcEliminated(outStudent);
    setMcSurvivors(remaining);
    if (remaining.length === 1) {
      sound.playWin();
      launchConfetti();
    } else {
      sound.playPop();
    }
  };

  // Helper: Face Randomizer scan
  const handleScanFaceWinner = () => {
    if (students.length === 0) return;
    setFaceScanning(true);
    setFaceWinner(null);
    let ticks = 0;
    const interval = setInterval(() => {
      ticks++;
      const randomSt = students[Math.floor(Math.random() * students.length)];
      setFaceWinner(randomSt);
      sound.playPop();
      if (ticks >= 12) {
        clearInterval(interval);
        setFaceScanning(false);
        sound.playWin();
        launchConfetti();
      }
    }, 120);
  };

  if (!activeTool) return null;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[2.2rem] border shadow-2xl transition-all ${
          activeTool === "twist_cards" ||
          activeTool === "team_battle" ||
          activeTool === "musical_chairs" ||
          activeTool === "lab_rolling"
            ? "max-w-5xl border-slate-800 bg-[#090C19]"
            : "max-w-4xl border-amber-200 bg-white"
        }`}
      >
        {/* Close Button (Hidden if sub-game has its own header with close button) */}
        {!["twist_cards", "team_battle", "musical_chairs", "lab_rolling"].includes(
          activeTool || ""
        ) && (
          <button
            type="button"
            onClick={onClose}
            className="absolute right-5 top-5 z-20 grid h-10 w-10 place-items-center rounded-full bg-black/25 text-white backdrop-blur-md transition hover:bg-black/45"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            1. BATTLE MODE (โหมดแบทเทิลแข่งขันทีม 3D อาร์เคด)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "team_battle" && (
          <TeamBattleArenaGame
            students={students}
            onAwardPoints={(studentId, amount, reason) => {
              if (onAwardPoints) {
                onAwardPoints(studentId, amount, reason || "ศึกประลองความรู้");
              }
            }}
            onClose={onClose}
            roomPin={roomPin}
          />
        )}

        {/* ═════════════════════════════════════════════════════════════════
            2. ROCK PAPER SCISSORS (เป่ายิงฉุบวัดดวงกับคุณครู)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "rps_battle" && (
          <div className="flex flex-col overflow-y-auto">
            <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 p-6 text-white">
              <span className="rounded-full bg-white/25 px-3 py-0.5 text-[10px] font-black text-white uppercase">
                ROCK PAPER SCISSORS • เป่ายิงฉุบวัดดวง
              </span>
              <h2 className="mt-1 text-2xl font-black">
                ✌️ เป่ายิงฉุบวัดดวง ชวนนักเรียนทั้งห้องแข่งกับคุณครู!
              </h2>
              <p className="text-xs font-medium text-amber-50">
                รองรับทั้งการเปิดกล้องตรวจจับมือและการกดเลือกค้อน-กรรไกร-กระดาษพร้อมแอนิเมชันลุ้นระทึก
              </p>
            </div>

            <div className="p-6 space-y-6 text-center">
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={rpsCameraOn ? stopCamera : startCamera}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                    rpsCameraOn
                      ? "bg-rose-600 text-white"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  <Camera className="h-4 w-4" />
                  <span>{rpsCameraOn ? "ปิดกล้องเว็บแคม" : "📷 เปิดกล้องตรวจจับมือนักเรียน"}</span>
                </button>
              </div>

              {rpsCameraOn && (
                <div className="mx-auto h-48 max-w-md overflow-hidden rounded-2xl border-2 border-amber-400 bg-slate-950">
                  <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                </div>
              )}

              {/* Duel Stage */}
              <div className="grid grid-cols-2 gap-4 rounded-3xl border border-amber-200 bg-amber-50/60 p-6">
                <div className="flex flex-col items-center">
                  <span className="text-xs font-black text-slate-500 uppercase">ฝั่งนักเรียน</span>
                  <div className="my-3 grid h-28 w-28 place-items-center rounded-3xl bg-white text-6xl shadow-md border border-amber-200">
                    {rpsCounting
                      ? "🔄"
                      : rpsPlayerChoice === "rock"
                      ? "✊"
                      : rpsPlayerChoice === "scissors"
                      ? "✌️"
                      : rpsPlayerChoice === "paper"
                      ? "🖐️"
                      : "🙋‍♂️"}
                  </div>
                  <p className="text-sm font-black text-slate-800">
                    {rpsPlayerChoice === "rock"
                      ? "ค้อน (Rock)"
                      : rpsPlayerChoice === "scissors"
                      ? "กรรไกร (Scissors)"
                      : rpsPlayerChoice === "paper"
                      ? "กระดาษ (Paper)"
                      : "เลือกอาวุธด้านล่าง"}
                  </p>
                </div>

                <div className="flex flex-col items-center">
                  <span className="text-xs font-black text-slate-500 uppercase">ฝั่งคุณครู</span>
                  <div className="my-3 grid h-28 w-28 place-items-center rounded-3xl bg-white text-6xl shadow-md border border-amber-200">
                    {rpsCounting
                      ? "🔄"
                      : rpsTeacherChoice === "rock"
                      ? "✊"
                      : rpsTeacherChoice === "scissors"
                      ? "✌️"
                      : rpsTeacherChoice === "paper"
                      ? "🖐️"
                      : "👩‍🏫"}
                  </div>
                  <p className="text-sm font-black text-slate-800">
                    {rpsTeacherChoice === "rock"
                      ? "ค้อน (Rock)"
                      : rpsTeacherChoice === "scissors"
                      ? "กรรไกร (Scissors)"
                      : rpsTeacherChoice === "paper"
                      ? "กระดาษ (Paper)"
                      : "คุณครูพร้อมดวล!"}
                  </p>
                </div>
              </div>

              {rpsResult && (
                <div className="rounded-2xl bg-slate-900 px-5 py-3 text-base font-black text-amber-300 shadow-md">
                  {rpsResult}
                </div>
              )}

              {/* 3 Choice Buttons */}
              <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto">
                {[
                  { id: "rock" as const, emoji: "✊", label: "ออกค้อน" },
                  { id: "scissors" as const, emoji: "✌️", label: "ออกกรรไกร" },
                  { id: "paper" as const, emoji: "🖐️", label: "ออกกระดาษ" },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handlePlayRps(btn.id)}
                    className="flex flex-col items-center justify-center rounded-3xl border-2 border-amber-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:border-amber-400 hover:bg-amber-50 active:scale-95"
                  >
                    <span className="text-4xl">{btn.emoji}</span>
                    <span className="mt-2 text-xs font-black text-slate-800">{btn.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            3. MYSTIC GIFT CARDS (การ์ดของขวัญลึกลับ)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "gift_box" && (
          <div className="flex flex-col overflow-y-auto">
            <div className="bg-gradient-to-r from-orange-400 via-pink-500 to-purple-600 p-6 text-white">
              <span className="rounded-full bg-white/25 px-3 py-0.5 text-[10px] font-black text-white uppercase">
                MYSTIC GIFT CARDS • การ์ดของขวัญเวทมนตร์
              </span>
              <h2 className="mt-1 text-2xl font-black">
                🎁 เปิดกองการ์ดของขวัญลึกลับหน้าชั้นเรียน
              </h2>
              <p className="text-xs font-medium text-pink-100">
                ให้นักเรียนที่ตอบคำถามถูกหรือตั้งใจเรียนออกมาแตะเปิดการ์ดเวทมนตร์ทีละใบเพื่อลุ้นรับรางวัล!
              </p>
            </div>

            <div className="p-6 space-y-5">
              {/* Add custom gift item */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newGiftInput}
                  onChange={(e) => setNewGiftInput(e.target.value)}
                  placeholder="เพิ่มรายการของขวัญใหม่ เช่น ขนม 1 ชิ้น, ฟรีการบ้าน..."
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newGiftInput.trim()) return;
                    const updated = [...giftItems, newGiftInput.trim()];
                    setGiftItems(updated);
                    setShuffledGifts([...updated].sort(() => Math.random() - 0.5));
                    setNewGiftInput("");
                    sound.playPop();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-pink-600 px-4 py-2 text-xs font-black text-white hover:bg-pink-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เพิ่มรางวัล</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShuffledGifts([...giftItems].sort(() => Math.random() - 0.5));
                    setOpenedGiftIndices([]);
                    sound.playPop();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>สับกองการ์ดใหม่</span>
                </button>
              </div>

              {/* Cards Grid */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {shuffledGifts.map((reward, idx) => {
                  const isOpened = openedGiftIndices.includes(idx);
                  return (
                    <button
                      key={`${reward}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (!isOpened) {
                          setOpenedGiftIndices((prev) => [...prev, idx]);
                          sound.playWin();
                          launchConfetti();
                        }
                      }}
                      className={`group relative flex h-44 flex-col items-center justify-center rounded-3xl border-2 p-4 text-center transition-all duration-300 ${
                        isOpened
                          ? "border-amber-400 bg-gradient-to-br from-amber-50 to-orange-50 shadow-md"
                          : "border-purple-300 bg-gradient-to-br from-purple-600 via-pink-500 to-amber-500 text-white shadow-lg hover:-translate-y-1.5"
                      }`}
                    >
                      {isOpened ? (
                        <>
                          <ThemeIcon icon={Gift} tone="butter" size="lg" />
                          <p className="mt-2 text-xs font-black text-slate-900">{reward}</p>
                        </>
                      ) : (
                        <>
                          <Gift className="h-12 w-12 text-amber-200 transition-transform group-hover:scale-110" />
                          <span className="mt-2 text-xs font-black tracking-wide uppercase">
                            ใบที่ #{idx + 1}
                          </span>
                          <span className="mt-0.5 text-[10px] font-bold text-white/80">
                            แตะเพื่อเปิดของขวัญ!
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            4. CLASSROOM TWIST CARDS (การ์ดพลิกเกม 12 พลังพิเศษ 3D)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "twist_cards" && (
          <ClassroomTwistCardsArena
            students={students}
            onAwardPoints={(studentId, amount, reason) => {
              if (onAwardPoints) onAwardPoints(studentId, amount, reason || "การ์ดพลิกเกม");
            }}
            onClose={onClose}
          />
        )}

        {/* ═════════════════════════════════════════════════════════════════
            5. FACE RANDOMIZER (สุ่มผู้โชคดีจากใบหน้า)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "face_picker" && (
          <div className="flex flex-col overflow-y-auto">
            <div className="bg-gradient-to-r from-teal-500 via-emerald-500 to-green-600 p-6 text-white">
              <span className="rounded-full bg-amber-300 px-3 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                FACE RANDOMIZER • สุ่มจากใบหน้าเรียลไทม์
              </span>
              <h2 className="mt-1 text-2xl font-black">
                📷 ระบบสแกนและสุ่มผู้โชคดีจากใบหน้าด้วย AI
              </h2>
              <p className="text-xs font-medium text-emerald-50">
                เปิดกล้องส่องห้องเรียนหรือสแกนจากอวตารนักเรียนเพื่อล็อกเป้าผู้โชคดีขึ้นจอใหญ่!
              </p>
            </div>

            <div className="p-6 space-y-5 text-center">
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={rpsCameraOn ? stopCamera : startCamera}
                  className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  <span>{rpsCameraOn ? "ปิดกล้องเว็บแคม" : "🎥 เปิดกล้องส่องห้องเรียน"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleScanFaceWinner}
                  disabled={faceScanning}
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-sm font-black text-white shadow-md hover:bg-emerald-500"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{faceScanning ? "กำลังสแกนใบหน้า..." : "🎯 เริ่มสแกนสุ่มผู้โชคดี!"}</span>
                </button>
              </div>

              {rpsCameraOn && (
                <div className="relative mx-auto h-56 max-w-lg overflow-hidden rounded-3xl border-2 border-emerald-400 bg-slate-950">
                  <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                  <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-dashed border-emerald-400 animate-pulse" />
                </div>
              )}

              {faceWinner && (
                <div className="mx-auto max-w-md rounded-3xl border-2 border-emerald-400 bg-emerald-50 p-6 shadow-lg">
                  <span className="rounded-full bg-emerald-600 px-3 py-1 text-[10px] font-black text-white uppercase">
                    {faceScanning ? "กำลังล็อกเป้าหมาย..." : "🎉 ผู้โชคดีที่ระบบตรวจจับได้!"}
                  </span>
                  <img
                    src={getStudentAvatarUrl(faceWinner)}
                    alt={faceWinner.name}
                    className="mx-auto my-3 h-28 w-28 rounded-3xl border-4 border-white bg-white object-contain shadow-md"
                    onError={(e) => {
                      e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                    }}
                  />
                  <h3 className="text-xl font-black text-slate-900">
                    เลขที่ {faceWinner.number} • {faceWinner.name}
                  </h3>
                  {!faceScanning && onAwardPoints && (
                    <button
                      type="button"
                      onClick={() => {
                        onAwardPoints(faceWinner.id, 1, "ผู้โชคดีจากกล้องสุ่มใบหน้า");
                      }}
                      className="mt-3 rounded-xl bg-amber-500 px-5 py-2 text-xs font-black text-white shadow-xs hover:bg-amber-600"
                    >
                      ⭐ มอบแต้มความดี +1 
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            6. MUSICAL CHAIRS 3D (เก้าอี้ดนตรี 3D เกาะแคมป์ปิ้ง)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "musical_chairs" && (
          <MusicalChairs3DGame
            students={students}
            onAwardPoints={onAwardPoints}
            onClose={onClose}
          />
        )}

        {/* ═════════════════════════════════════════════════════════════════
            7. LAB BELL (แล็ปกริ่งจับเวลาเปลี่ยนฐานการเรียนรู้ 3D)
           ═════════════════════════════════════════════════════════════════ */}
        {activeTool === "lab_rolling" && (
          <LabStationTimer3D
            students={students}
            onAwardPoints={onAwardPoints}
            onClose={onClose}
          />
        )}

        {/* ═════════════════════════════════════════════════════════════════
            8. QUICK CLASSROOM GENERATORS (สุ่มตัวอักษร / สุ่มหัวข้อ / การ์ดสี / ระเบิดเวลา)
           ═════════════════════════════════════════════════════════════════ */}
        {(activeTool === "random_letter" ||
          activeTool === "random_topic" ||
          activeTool === "color_cards" ||
          activeTool === "bomb_timer") && (
          <div className="flex flex-col overflow-y-auto p-6 text-center space-y-5">
            {activeTool === "random_letter" && (
              <>
                <h2 className="text-2xl font-black text-slate-900">
                  🔤 สุ่มตัวอักษร ก-ฮ และ A-Z
                </h2>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRandomLetterPool("TH")}
                    className={`rounded-xl px-4 py-2 text-xs font-black ${
                      randomLetterPool === "TH"
                        ? "bg-sky-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    พยัญชนะไทย (ก-ฮ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRandomLetterPool("EN")}
                    className={`rounded-xl px-4 py-2 text-xs font-black ${
                      randomLetterPool === "EN"
                        ? "bg-sky-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    ภาษาอังกฤษ (A-Z)
                  </button>
                </div>
                <div className="mx-auto grid h-44 w-44 place-items-center rounded-[2.5rem] border-4 border-sky-200 bg-sky-50 text-7xl font-black text-sky-900 shadow-md">
                  {pickedLetter}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      const pool =
                        randomLetterPool === "TH" ? THAI_LETTERS : ENG_LETTERS;
                      setPickedLetter(pool[Math.floor(Math.random() * pool.length)]);
                      sound.playWin();
                    }}
                    className="rounded-2xl bg-sky-600 px-6 py-3 text-sm font-black text-white shadow-md hover:bg-sky-500"
                  >
                    🎲 สุ่มตัวอักษรใหม่
                  </button>
                </div>
              </>
            )}

            {activeTool === "bomb_timer" && (
              <>
                <h2 className="text-2xl font-black text-rose-700">
                  💣 ระเบิดเวลาท้าความเร็ว!
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  ส่งต่อลูกระเบิดตอบคำถามไปเรื่อยๆ ก่อนที่เวลาจะหมด!
                </p>
                <div className="mx-auto flex h-48 w-48 flex-col items-center justify-center rounded-full border-4 border-rose-300 bg-rose-50 shadow-inner">
                  <span className={`text-6xl ${bombRunning ? "animate-bounce" : ""}`}>
                    {bombExploded ? "💥" : "💣"}
                  </span>
                  <span className="mt-2 font-mono text-3xl font-black text-rose-900">
                    {bombExploded ? "ตูม! หมดเวลา" : `${bombSeconds}s`}
                  </span>
                </div>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBombExploded(false);
                      setBombSeconds(Math.floor(Math.random() * 20) + 15);
                      setBombRunning(true);
                    }}
                    className="rounded-2xl bg-rose-600 px-6 py-3 text-sm font-black text-white shadow-md hover:bg-rose-500"
                  >
                    🔥 จุดชนวนระเบิดเวลาสุ่ม (15-35 วินาที)
                  </button>
                </div>
              </>
            )}

            {(activeTool === "random_topic" || activeTool === "color_cards") && (
              <>
                <h2 className="text-2xl font-black text-slate-900">
                  {activeTool === "random_topic"
                    ? "🎮 สุ่มหัวข้อและโจทย์คำถามหน้าชั้น"
                    : "🎨 การ์ดสีคำศัพท์หรรษา"}
                </h2>
                <div className="mx-auto max-w-lg rounded-3xl border-2 border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/50 p-8 shadow-sm">
                  <p className="text-lg font-black text-slate-900">
                    {pickedTopic || "กดปุ่มด้านล่างเพื่อสุ่มโจทย์ขึ้นมาถามนักเรียน!"}
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      const next =
                        customTopics[
                          Math.floor(Math.random() * customTopics.length)
                        ];
                      setPickedTopic(next);
                      sound.playWin();
                      launchConfetti();
                    }}
                    className="rounded-2xl bg-purple-600 px-6 py-3 text-sm font-black text-white shadow-md hover:bg-purple-500"
                  >
                    ✨ สุ่มโจทย์คำถามถัดไป
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
