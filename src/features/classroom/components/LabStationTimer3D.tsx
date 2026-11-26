"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Bell,
  Maximize2,
  Minimize2,
  Plus,
  Minus,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Check,
  Users,
  Edit3,
  X,
  Save,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import type { Student } from "../types";

// ═══════════════════════════════════════════════════════════════════════════
// 1. WEB AUDIO SYNTHESIZER: REAL ELECTRIC BELL, BUBBLES & STEAM WHOOSH
// ═══════════════════════════════════════════════════════════════════════════

class LabAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private bellInterval: NodeJS.Timeout | null = null;
  private bubbleInterval: NodeJS.Timeout | null = null;

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopBell();
      this.stopBubbles();
    }
  }

  public getMuted() {
    return this.isMuted;
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined" || this.isMuted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** สั่นกริ่งแล็บไฟฟ้าจริง (Mechanical Electric Brass Bell Ring - BRRRRRRING!) */
  public ringSchoolBell(durationMs = 2600) {
    this.stopBell();
    const ctx = this.getContext();
    if (!ctx || this.isMuted) return;

    try {
      const startTime = ctx.currentTime;
      const strokeRateMs = 36;
      let elapsed = 0;

      // 1. Resonance Drone
      const resonanceOsc = ctx.createOscillator();
      const resonanceGain = ctx.createGain();
      resonanceOsc.type = "sine";
      resonanceOsc.frequency.setValueAtTime(1864, startTime);
      resonanceGain.gain.setValueAtTime(0.18, startTime);
      resonanceGain.gain.exponentialRampToValueAtTime(0.001, startTime + durationMs / 1000 + 0.9);
      resonanceOsc.connect(resonanceGain);
      resonanceGain.connect(ctx.destination);
      resonanceOsc.start(startTime);
      resonanceOsc.stop(startTime + durationMs / 1000 + 0.95);

      // 2. Rapid Hammer Strikes
      this.bellInterval = setInterval(() => {
        const c = this.getContext();
        if (!c || this.isMuted) return;
        try {
          const now = c.currentTime;
          const osc1 = c.createOscillator();
          const osc2 = c.createOscillator();
          const gain = c.createGain();

          osc1.type = "triangle";
          osc1.frequency.setValueAtTime(1864 + (Math.random() * 40 - 20), now);
          osc2.type = "sawtooth";
          osc2.frequency.setValueAtTime(3728 + (Math.random() * 60 - 30), now);

          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.032);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(c.destination);

          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 0.035);
          osc2.stop(now + 0.035);

          elapsed += strokeRateMs;
          if (elapsed >= durationMs) {
            this.stopBell();
          }
        } catch {}
      }, strokeRateMs);
    } catch {}
  }

  public stopBell() {
    if (this.bellInterval) {
      clearInterval(this.bellInterval);
      this.bellInterval = null;
    }
  }

  /** เสียงฟองสารเคมีเดือดปุดๆ */
  public startBubbles() {
    this.stopBubbles();
    if (this.isMuted) return;

    this.bubbleInterval = setInterval(() => {
      const ctx = this.getContext();
      if (!ctx || this.isMuted) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        const startFreq = 220 + Math.random() * 320;
        const endFreq = startFreq + 360 + Math.random() * 220;

        osc.type = "sine";
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.04);

        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.045);
      } catch {}
    }, 240);
  }

  public stopBubbles() {
    if (this.bubbleInterval) {
      clearInterval(this.bubbleInterval);
      this.bubbleInterval = null;
    }
  }

  /** เสียงบี๊บเตือน 10 วินาทีสุดท้าย */
  public playCountdownPip(urgent = false) {
    const ctx = this.getContext();
    if (!ctx || this.isMuted) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(urgent ? 1200 : 880, now);
      gain.gain.setValueAtTime(urgent ? 0.24 : 0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.085);
    } catch {}
  }

  /** เสียงหมุนเปลี่ยนฐาน วูบแบบท่อลมไฮเทค (Pneumatic Rotation Whoosh) */
  public playStationShift() {
    const ctx = this.getContext();
    if (!ctx || this.isMuted) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.28);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.32);
    } catch {}
  }
}

const labAudio = new LabAudioEngine();

// ═══════════════════════════════════════════════════════════════════════════
// 2. STATIONS DATA & CUSTOMIZABLE TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════

export interface LabStationItem {
  id: number;
  name: string;
  desc: string;
  icon: string;
  themeColor: string;
  liquidColor: string;
  durationSeconds?: number;
}

const DEFAULT_STATIONS: LabStationItem[] = [
  {
    id: 1,
    name: "ฐานที่ 1: เคมี & สารละลายเรืองแสง",
    desc: "ทดสอบปฏิกิริยาเคมี สารกรด-เบส และสังเกตการเปลี่ยนสีของสารละลาย",
    icon: "🧪",
    themeColor: "from-emerald-500 to-teal-600",
    liquidColor: "#10b981",
  },
  {
    id: 2,
    name: "ฐานที่ 2: กล้องจุลทรรศน์ & เซลล์พืช",
    desc: "ส่องดูเซลล์เยื่อหอม ปากใบพืช และวาดโครงสร้างเซลล์สิ่งมีชีวิต",
    icon: "🔬",
    themeColor: "from-cyan-500 to-blue-600",
    liquidColor: "#06b6d4",
  },
  {
    id: 3,
    name: "ฐานที่ 3: พันธุกรรม & เกลียวคู่ DNA",
    desc: "จำลองการจับคู่เบส A-T C-G และไขรหัสพันธุกรรมลักษณะถ่ายทอด",
    icon: "🧬",
    themeColor: "from-fuchsia-500 to-purple-600",
    liquidColor: "#d946ef",
  },
  {
    id: 4,
    name: "ฐานที่ 4: ฟิสิกส์ & พลังงานไฟฟ้าสถิต",
    desc: "ต่อวงจรไฟฟ้า การนำกระแส และสังเกตแรงดึงดูดสนามแม่เหล็ก",
    icon: "⚛️",
    themeColor: "from-amber-500 to-orange-600",
    liquidColor: "#f59e0b",
  },
  {
    id: 5,
    name: "ฐานที่ 5: สรุปบันทึกผล & ตอบคำถามแล็บ",
    desc: "รวบรวมหลักฐาน สรุปข้อค้นพบจากการทดลอง และเตรียมนำเสนอผล",
    icon: "📝",
    themeColor: "from-rose-500 to-pink-600",
    liquidColor: "#f43f5e",
  },
];

const AVAILABLE_ICONS = ["🧪", "🔬", "🧬", "⚛️", "📝", "📚", "🎨", "📐", "💻", "🧠", "🔭", "💡", "⚡", "🌿", "🪐", "🔥"];

// ═══════════════════════════════════════════════════════════════════════════
// 3. MAIN COMPONENT: LabStationTimer3D
// ═══════════════════════════════════════════════════════════════════════════

interface LabStationTimer3DProps {
  onClose?: () => void;
  students?: Student[];
  onAwardPoints?: (studentId: string, delta: number, reason: string) => void;
}

export function LabStationTimer3D({
  onClose,
  students = [],
  onAwardPoints,
}: LabStationTimer3DProps) {
  // รายชื่อฐานที่แก้ไขได้ (บันทึกลง LocalStorage อัตโนมัติ)
  const [stations, setStations] = useState<LabStationItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("teacherhub_lab_stations");
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return DEFAULT_STATIONS;
  });

  const [currentStationIndex, setCurrentStationIndex] = useState<number>(0);
  const [totalStations, setTotalStations] = useState<number>(5);
  const [secondsLeft, setSecondsLeft] = useState<number>(180);
  const [initialDuration, setInitialDuration] = useState<number>(180);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isBellRinging, setIsBellRinging] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [rotationBanner, setRotationBanner] = useState<boolean>(false);

  // ─── Modal แก้ไขชื่อฐานและโจทย์ ───
  const [isEditingModalOpen, setIsEditingModalOpen] = useState<boolean>(false);
  const [editingStation, setEditingStation] = useState<LabStationItem | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // บันทึกสถานะฐานลง LocalStorage
  const saveStations = (updated: LabStationItem[]) => {
    setStations(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("teacherhub_lab_stations", JSON.stringify(updated));
      } catch {}
    }
  };

  const currentStation = stations[currentStationIndex % stations.length] || DEFAULT_STATIONS[0];

  useEffect(() => {
    labAudio.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    return () => {
      labAudio.stopBell();
      labAudio.stopBubbles();
    };
  }, []);

  // วิ่งเวลา Countdown Timer
  useEffect(() => {
    if (!isRunning) {
      labAudio.stopBubbles();
      return;
    }

    labAudio.startBubbles();

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 10 && prev > 1) {
          labAudio.playCountdownPip(prev <= 3);
        }

        if (prev <= 1) {
          triggerLabBell();
          if (autoAdvance) {
            handleAdvanceStation();
          }
          return initialDuration;
        }

        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, initialDuration, autoAdvance]);

  // สั่นกริ่งแล็บ (Ring Electric Lab Bell)
  const triggerLabBell = useCallback(() => {
    setIsBellRinging(true);
    setRotationBanner(true);
    labAudio.ringSchoolBell(2600);
    launchConfetti();

    setTimeout(() => {
      setIsBellRinging(false);
    }, 2600);

    setTimeout(() => {
      setRotationBanner(false);
    }, 5000);
  }, []);

  // เลื่อนไปฐานถัดไป
  const handleAdvanceStation = useCallback(() => {
    labAudio.playStationShift();
    setCurrentStationIndex((prev) => (prev + 1) % totalStations);
    setSecondsLeft(initialDuration);
  }, [totalStations, initialDuration]);

  // เริ่มจับเวลา: เปิดเต็มจออัตโนมัติตามคำขอผู้ใช้
  const handleStartTimer = () => {
    setIsRunning(true);
    setIsFullscreen(true); // ขยายเต็มจอทันทีที่กดเล่น
  };

  const handlePauseTimer = () => {
    setIsRunning(false);
    labAudio.stopBubbles();
  };

  const handleSetDuration = (secs: number) => {
    setInitialDuration(secs);
    setSecondsLeft(secs);
    setIsRunning(false);
    labAudio.stopBubbles();
  };

  const handleAdjustSeconds = (delta: number) => {
    setSecondsLeft((prev) => Math.max(10, prev + delta));
  };

  // เปิดหน้าต่างแก้ไขฐาน
  const handleOpenEditModal = (station: LabStationItem) => {
    setEditingStation({ ...station });
    setIsEditingModalOpen(true);
  };

  // บันทึกการแก้ไขฐาน
  const handleSaveStationEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStation) return;

    const updated = stations.map((s) => (s.id === editingStation.id ? editingStation : s));
    saveStations(updated);
    setIsEditingModalOpen(false);
    setEditingStation(null);
  };

  // รีเซ็ตฐานกลับเป็นค่าเริ่มต้น
  const handleResetDefaultStations = () => {
    saveStations(DEFAULT_STATIONS);
    setIsEditingModalOpen(false);
  };

  // เปอร์เซ็นต์ของเหลวในขวดทดลอง
  const liquidProgress = useMemo(() => {
    if (initialDuration <= 0) return 100;
    return Math.min(100, Math.max(8, (secondsLeft / initialDuration) * 100));
  }, [secondsLeft, initialDuration]);

  const isCriticalTime = secondsLeft <= 30;
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timeFormatted = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  // รายชื่อกลุ่มเวียนฐาน (แก๊ง 1 ถึง แก๊ง N)
  const groupRotations = useMemo(() => {
    const list = [];
    for (let g = 1; g <= totalStations; g++) {
      // กลุ่ม g กำลังอยู่ฐานไหน: (g - 1 + currentStationIndex) % totalStations + 1
      const atStation = ((g - 1 + currentStationIndex) % totalStations) + 1;
      list.push({ groupNum: g, stationNum: atStation });
    }
    return list;
  }, [totalStations, currentStationIndex]);

  const timerContent = (
    <div
      className={`select-none text-white transition-all duration-300 ${
        isFullscreen
          ? "fixed inset-0 z-[9999] flex h-screen w-screen flex-col overflow-hidden bg-slate-950 m-0 p-0 border-none rounded-none"
          : "relative flex w-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-950"
      }`}
    >
      {/* ─── 1. TOP HEADER / HUD BAR (ซ่อนตอนกำลังจับเวลา เพื่อความเต็มจอไม่รก) ─── */}
      {!isRunning ? (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-20 flex flex-wrap items-center justify-between border-b border-white/10 bg-gradient-to-r from-teal-600/90 via-emerald-600/90 to-cyan-700/90 px-5 py-3 backdrop-blur-md"
        >
          <div className="flex items-center gap-3">
            <motion.div
              animate={isBellRinging ? { rotate: [-15, 15, -15], scale: [1, 1.25, 1] } : {}}
              transition={{ repeat: isBellRinging ? Infinity : 0, duration: 0.06 }}
              className={`relative flex h-10 w-10 items-center justify-center rounded-2xl border shadow-inner transition-all ${
                isBellRinging
                  ? "bg-amber-400 text-slate-950 border-amber-200 shadow-amber-400/50"
                  : "bg-white/20 text-white border-white/30 backdrop-blur-sm"
              }`}
            >
              <Bell className={`h-5 w-5 ${isBellRinging ? "fill-current text-slate-950" : ""}`} />
            </motion.div>

            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-400/30 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-emerald-200 uppercase border border-emerald-400/40">
                  3D ROTATION TIMER • จับเวลาเวียนฐานแล็บ
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white drop-shadow-sm">
                แล็ปกริ่งปฏิบัติการทดลอง 3D
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0">
            {/* ปุ่มแก้ไขชื่อฐาน */}
            <button
              type="button"
              onClick={() => handleOpenEditModal(currentStation)}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400/20 text-amber-200 border border-amber-400/40 px-3 py-1.5 text-xs font-bold hover:bg-amber-400/30 transition shadow-sm"
              title="แก้ไขชื่อฐานและโจทย์ภารกิจ"
            >
              <Edit3 className="h-3.5 w-3.5 text-amber-300" />
              <span>แก้ไขชื่อฐาน/โจทย์</span>
            </button>

            {/* หมุนเวียนอัตโนมัติ */}
            <button
              type="button"
              onClick={() => setAutoAdvance((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition border ${
                autoAdvance
                  ? "bg-emerald-400/20 text-emerald-200 border-emerald-400/50 hover:bg-emerald-400/30"
                  : "bg-white/5 text-slate-400 border-white/10 hover:bg-white/10"
              }`}
            >
              <Check className={`h-3.5 w-3.5 ${autoAdvance ? "text-emerald-300" : "opacity-30"}`} />
              <span>หมุนเวียนฐานอัตโนมัติ</span>
            </button>

            {/* ปิด/เปิดเสียง */}
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition border border-white/15"
              title={isMuted ? "เปิดเสียงกริ่ง" : "ปิดเสียง"}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
            </button>

            {/* ปุ่มเต็มจอ */}
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition border border-white/15"
              title={isFullscreen ? "ย่อหน้าจอ" : "เต็มจอ"}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/20 text-rose-200 hover:bg-rose-500/40 transition border border-rose-400/30"
              >
                ✕
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        // ─── FLOATING MINIMAL HUD DURING COUNTDOWN (โหมดเต็มจอ ไร้สิ่งรบกวน) ───
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-4 inset-x-6 z-40 flex items-center justify-between pointer-events-none"
        >
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-black/60 px-4 py-2 border border-teal-400/30 shadow-xl backdrop-blur-md">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs font-black text-teal-300">
              🧪 กำลังจับเวลาปฏิบัติการ: {currentStation.name}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-2xl bg-black/60 text-white hover:bg-black/80 transition border border-white/20 backdrop-blur-md"
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-teal-300" />}
            </button>
            <button
              type="button"
              onClick={() => {
                handlePauseTimer();
                setIsFullscreen(false);
              }}
              className="flex h-9 items-center gap-1.5 rounded-2xl bg-black/60 px-3 text-xs font-bold text-white hover:bg-rose-600/80 transition border border-white/20 backdrop-blur-md"
            >
              <X className="h-4 w-4" />
              <span>ออกเต็มจอ</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* ─── 2. STATIONS TAB SELECTOR (คลิกเลือกหรือกดดินสอแก้ไขได้ทันที) ─── */}
      {!isRunning && (
        <div className="relative z-10 flex items-center justify-start sm:justify-center gap-2 overflow-x-auto border-b border-white/10 bg-slate-900/90 px-4 py-2.5 backdrop-blur-sm scrollbar-none">
          {stations.slice(0, totalStations).map((st, idx) => {
            const isActive = currentStationIndex === idx;
            return (
              <div key={st.id} className="relative flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentStationIndex(idx);
                    labAudio.playStationShift();
                  }}
                  className={`flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-black transition-all border ${
                    isActive
                      ? `bg-gradient-to-r ${st.themeColor} text-white shadow-lg shadow-teal-500/30 scale-105 border-white/40 ring-2 ring-emerald-400/50`
                      : "bg-white/5 text-slate-400 border-white/10 hover:bg-white/10 hover:text-slate-200"
                  }`}
                >
                  <span className="text-base select-none">{st.icon}</span>
                  <span className="truncate max-w-[130px]">{st.name.split(":")[1] || st.name}</span>
                </button>

                {/* ดินสอกดแก้ไขฐานเฉพาะตัว */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenEditModal(st);
                  }}
                  className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-amber-400 hover:text-slate-950 transition"
                  title="แก้ไขฐานนี้"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── 3. MAIN 3D SCIENCE LABORATORY STAGE ─── */}
      <div className="relative flex flex-1 flex-col items-center justify-center p-4 sm:p-8 min-h-[460px] overflow-hidden bg-gradient-to-b from-slate-950 via-[#061517] to-[#041c19]">
        {/* Futuristic Hexagon Blueprint Grid */}
        <div className="absolute inset-0 pointer-events-none opacity-25 bg-[radial-gradient(#14b8a6_1.2px,transparent_1.2px)] [background-size:28px_28px]" />
        <div className="absolute top-1/4 left-10 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        {/* ─── ROTATION CHANGE ALERT BANNER (กริ่งดังหมดเวลา แจ้งเตือนยักษ์) ─── */}
        <AnimatePresence>
          {rotationBanner && (
            <motion.div
              initial={{ opacity: 0, y: -50, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1.05 }}
              exit={{ opacity: 0, y: -30, scale: 0.9 }}
              className="absolute top-6 z-50 flex items-center gap-4 rounded-3xl border-3 border-amber-300 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 px-8 py-5 text-slate-950 shadow-2xl animate-bounce"
            >
              <span className="text-4xl">🔔</span>
              <div>
                <h4 className="text-lg font-black uppercase tracking-wider text-slate-950">
                  หมดเวลาประจำฐานแล้ว! กริ่งเตือนหมุนเวียนฐาน
                </h4>
                <p className="text-sm font-bold text-amber-950">
                  ให้นักเรียนแต่ละกลุ่มเก็บอุปกรณ์และเคลื่อนย้ายไปยังฐานถัดไปทันที
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── 3D CHEMISTRY FLASK & VIBRATING MECHANICAL BELL STAGE ─── */}
        <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-xl">
          <div className="relative flex items-center justify-center gap-8 sm:gap-14">
            {/* ─── 3D BRASS ELECTRIC SCHOOL BELL WITH MECHANICAL HAMMER ─── */}
            <div className="relative flex flex-col items-center justify-center">
              {/* Mechanical Bell Soundwave Ripples */}
              {isBellRinging && (
                <>
                  <span className="absolute -inset-4 rounded-full border-2 border-amber-300 animate-ping opacity-80 pointer-events-none" />
                  <span className="absolute -inset-8 rounded-full border border-amber-400 animate-ping delay-100 opacity-50 pointer-events-none" />
                </>
              )}

              {/* Brass Bell Dome */}
              <motion.div
                animate={isBellRinging ? { rotate: [-12, 12, -12], scale: [1, 1.15, 1] } : {}}
                transition={{ repeat: isBellRinging ? Infinity : 0, duration: 0.05 }}
                className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 border-3 border-amber-200 shadow-2xl"
              >
                <div className="h-8 w-8 rounded-full bg-amber-900/50 border border-amber-300/80 shadow-inner" />

                {/* Vibrating Clapper/Hammer */}
                <motion.div
                  animate={isBellRinging ? { rotate: [-30, 25, -30] } : { rotate: 0 }}
                  transition={{ repeat: isBellRinging ? Infinity : 0, duration: 0.04 }}
                  className="absolute -right-3 top-3 h-14 w-2.5 rounded-full bg-slate-300 origin-bottom shadow-lg border border-slate-500"
                >
                  <div className="h-5 w-5 rounded-full bg-slate-100 border-2 border-slate-600 -ml-1.5 -mt-2 shadow-sm" />
                </motion.div>
              </motion.div>

              <span className="mt-2 text-[10px] font-black uppercase tracking-wider text-amber-300 bg-black/60 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                {isBellRinging ? "🔔 กำลังสั่นกริ่ง!" : "กริ่งไฟฟ้า 3D"}
              </span>
            </div>

            {/* ─── 3D ERLENMEYER GLASS FLASK & LIQUID DRAINAGE (ขวดแก้วเคมี 3D ของจริง) ─── */}
            <div className="relative flex flex-col items-center justify-center">
              {/* Flask Ambient Glow */}
              <motion.div
                animate={{
                  scale: isRunning ? [1, 1.15, 1] : [1, 1.05, 1],
                  opacity: isCriticalTime ? [0.7, 1, 0.7] : [0.35, 0.55, 0.35],
                }}
                transition={{ repeat: Infinity, duration: isCriticalTime ? 0.5 : 2 }}
                className="absolute h-80 w-80 rounded-full blur-3xl pointer-events-none"
                style={{
                  backgroundColor: isCriticalTime ? "#ef4444" : currentStation.liquidColor,
                }}
              />

              {/* Realistic 3D Conical Glass Flask */}
              <div
                className="relative flex flex-col items-center justify-end overflow-hidden shadow-2xl backdrop-blur-md transition-all"
                style={{
                  width: isFullscreen || isRunning ? "260px" : "220px",
                  height: isFullscreen || isRunning ? "300px" : "250px",
                  borderRadius: "2rem 2rem 5rem 5rem",
                  border: "5px solid rgba(255, 255, 255, 0.4)",
                  background: "radial-gradient(circle at 40% 30%, rgba(255,255,255,0.15) 0%, rgba(15,23,42,0.7) 100%)",
                  boxShadow:
                    "0 25px 50px -12px rgba(0,0,0,0.9), inset 0 6px 16px rgba(255,255,255,0.4), inset 0 -12px 24px rgba(0,0,0,0.6)",
                }}
              >
                {/* Lip & Glass Neck */}
                <div className="absolute top-0 h-10 w-24 border-b-2 border-white/25 bg-white/10 shadow-inner" />
                <div className="absolute top-0 h-2.5 w-28 rounded-full border-2 border-white/50 bg-white/30" />

                {/* Animated Chemical Vapour/Steam Particles */}
                {isRunning && (
                  <div className="absolute top-2 z-20 flex gap-2 pointer-events-none">
                    {[1, 2, 3, 4].map((b) => (
                      <motion.div
                        key={b}
                        animate={{ y: [-5, -34], opacity: [0.9, 0], scale: [0.8, 1.6] }}
                        transition={{ repeat: Infinity, duration: 1.2, delay: b * 0.28 }}
                        className="h-2.5 w-2.5 rounded-full bg-cyan-200/90 blur-[0.5px]"
                      />
                    ))}
                  </div>
                )}

                {/* Bubbling Chemical Liquid Fill */}
                <motion.div
                  animate={{
                    height: `${liquidProgress}%`,
                  }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="relative w-full overflow-hidden transition-colors duration-700"
                  style={{
                    background: isCriticalTime
                      ? "linear-gradient(180deg, #f87171 0%, #dc2626 55%, #7f1d1d 100%)"
                      : `linear-gradient(180deg, ${currentStation.liquidColor} 0%, #0f766e 55%, #042f2e 100%)`,
                  }}
                >
                  <motion.div
                    animate={{ x: [-30, 0, -30] }}
                    transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                    className="absolute top-0 h-4 w-[160%] bg-white/35 blur-[1px]"
                  />

                  {isRunning && (
                    <div className="absolute inset-0 pointer-events-none">
                      {[1, 2, 3, 4, 5, 6].map((bub) => (
                        <motion.div
                          key={bub}
                          animate={{
                            y: [120, -20],
                            x: [bub * 12, bub * 12 + (bub % 2 === 0 ? 12 : -12)],
                            opacity: [0.2, 0.95, 0],
                          }}
                          transition={{
                            repeat: Infinity,
                            duration: 1.3 + bub * 0.2,
                            delay: bub * 0.22,
                          }}
                          className="absolute bottom-2 h-3 w-3 rounded-full border border-white/60 bg-white/40"
                        />
                      ))}
                    </div>
                  )}
                </motion.div>

                {/* Floating Timer Countdown Display */}
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-4">
                  <span className="text-4xl filter drop-shadow-md select-none animate-pulse">
                    {currentStation.icon}
                  </span>

                  <div className="mt-1 font-mono text-6xl sm:text-7xl font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] tabular-nums">
                    {timeFormatted}
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-black text-amber-300 border border-white/20 backdrop-blur-md">
                    <Clock className="h-3.5 w-3.5" />
                    <span>ฐานที่ {currentStationIndex + 1} / {totalStations}</span>
                  </div>
                </div>

                {/* Glass Reflection Highlight */}
                <div className="absolute inset-y-4 left-4 w-2.5 rounded-full bg-white/25 blur-[1px] pointer-events-none" />
              </div>

              {/* Base Ground Shadow */}
              <div className="mt-2 h-5 w-56 rounded-full bg-black/70 blur-lg pointer-events-none" />
            </div>
          </div>

          {/* Current Station Details & Editable Title */}
          <div className="mt-5 text-center w-full">
            <div className="inline-flex items-center gap-2 rounded-2xl bg-white/5 px-4 py-1.5 border border-white/10 backdrop-blur-sm">
              <span className="text-xl select-none">{currentStation.icon}</span>
              <h3 className="text-base sm:text-lg font-black text-white">{currentStation.name}</h3>
              {!isRunning && (
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(currentStation)}
                  className="ml-1 text-amber-300 hover:text-amber-200 transition"
                  title="แก้ไขชื่อฐาน"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="mt-2 text-xs sm:text-sm font-medium text-slate-300 max-w-md mx-auto">
              {currentStation.desc}
            </p>
          </div>

          {/* ─── GROUP ROTATION RADAR (ผังเวียนกลุ่มนักเรียน 3D) ─── */}
          <div className="mt-5 w-full rounded-2xl bg-black/40 border border-white/10 p-3 backdrop-blur-md">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                <span>ผังการหมุนเวียนกลุ่มปัจจุบัน (Live Rotation Radar)</span>
              </span>
              <span className="text-[10px] text-slate-400 font-bold">
                หมุนเวียน {totalStations} ฐาน
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 overflow-x-auto scrollbar-none">
              {groupRotations.map((grp) => (
                <div
                  key={grp.groupNum}
                  className={`flex flex-col items-center rounded-xl px-2.5 py-1.5 text-center transition-all ${
                    grp.stationNum === currentStationIndex + 1
                      ? "bg-teal-500/30 border border-teal-400/50 scale-105"
                      : "bg-white/5 border border-white/5"
                  }`}
                >
                  <span className="text-[10px] font-bold text-slate-400">กลุ่ม {grp.groupNum}</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <ArrowRight className="h-3 w-3 text-teal-300" />
                    <span className="text-xs font-black text-white">ฐาน {grp.stationNum}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ─── QUICK PRESET TIME CHIPS & FINE-TUNE BUTTONS (ซ่อนตอนเล่นเพลง) ─── */}
          {!isRunning && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleAdjustSeconds(-30)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:bg-white/20 transition border border-white/10"
                title="ลดเวลา 30 วินาที"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              {[
                { label: "1 นาที", sec: 60 },
                { label: "2 นาที", sec: 120 },
                { label: "3 นาที", sec: 180 },
                { label: "5 นาที", sec: 300 },
                { label: "10 นาที", sec: 600 },
              ].map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => handleSetDuration(preset.sec)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-black transition border ${
                    initialDuration === preset.sec && !isRunning
                      ? "bg-emerald-400 text-slate-950 border-emerald-300 shadow-md scale-105"
                      : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/15"
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => handleAdjustSeconds(30)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:bg-white/20 transition border border-white/10"
                title="เพิ่มเวลา 30 วินาที"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* ─── FLOATING GIANT CONTROL BUTTONS DURING GAMEPLAY (โหมดเต็มจอ) ─── */}
        {isRunning && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute bottom-8 z-40 flex items-center gap-4"
          >
            <button
              type="button"
              onClick={handlePauseTimer}
              className="flex items-center gap-2.5 rounded-full bg-slate-900/90 hover:bg-slate-800 px-8 py-4 text-base font-black text-amber-300 shadow-xl border-2 border-amber-400/60 active:scale-95 transition backdrop-blur-md"
            >
              <Pause className="h-6 w-6 fill-current" />
              <span>หยุดเวลาชั่วคราว</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerLabBell();
                handleAdvanceStation();
              }}
              className="flex items-center gap-2.5 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 px-9 py-4 text-base font-black text-slate-950 shadow-[0_0_35px_rgba(245,158,11,0.5)] active:scale-95 transition animate-pulse"
            >
              <Bell className="h-6 w-6 fill-current" />
              <span>🔔 สั่นกริ่งเปลี่ยนฐานทันที!</span>
            </button>
          </motion.div>
        )}
      </div>

      {/* ─── 4. BOTTOM ACTION CONTROL BAR (ซ่อนตอนเล่น โผล่ตอนเตรียมตัว) ─── */}
      {!isRunning && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-20 flex flex-wrap items-center justify-between border-t border-white/10 bg-slate-900/95 px-6 py-4 backdrop-blur-md gap-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <span>จำนวนฐาน:</span>
            {[3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setTotalStations(num)}
                className={`rounded-xl px-2.5 py-1 text-xs font-black transition border ${
                  totalStations === num
                    ? "bg-teal-400 text-slate-950 border-teal-300 shadow-sm"
                    : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                }`}
              >
                {num} ฐาน
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSecondsLeft(initialDuration);
                setIsRunning(false);
              }}
              className="flex items-center gap-1 rounded-xl bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-300 border border-white/10 hover:bg-white/10 transition"
            >
              <RotateCcw className="h-3 w-3" />
              <span>รีเซ็ตเวลา</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleStartTimer}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-8 py-3.5 text-base font-black text-white shadow-xl shadow-emerald-500/30 hover:from-emerald-400 hover:to-teal-500 hover:scale-105 active:scale-95 transition"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>▶ เริ่มจับเวลาฐานนี้ (เปิดเต็มจอ)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerLabBell();
                handleAdvanceStation();
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 hover:scale-105 active:scale-95 transition"
            >
              <Bell className="h-5 w-5 fill-current" />
              <span>🔔 สั่นกริ่งสั่งเปลี่ยนฐาน</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* ─── 5. MODAL: แก้ไขชื่อฐานและโจทย์ภารกิจ (CUSTOM STATION EDITOR) ─── */}
      <AnimatePresence>
        {isEditingModalOpen && editingStation && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full max-w-md rounded-3xl border border-teal-500/40 bg-slate-900 p-6 shadow-2xl text-white"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{editingStation.icon}</span>
                  <h3 className="text-base font-black text-white">
                    แก้ไขข้อมูลฐานที่ {editingStation.id}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingModalOpen(false)}
                  className="rounded-full p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveStationEdit} className="mt-4 space-y-4">
                {/* เลือกไอคอนประจำฐาน */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    เลือกไอคอนประจำฐาน:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setEditingStation({ ...editingStation, icon: ic })}
                        className={`h-9 w-9 rounded-xl text-lg flex items-center justify-center transition border ${
                          editingStation.icon === ic
                            ? "bg-teal-500 border-white scale-110 shadow-md"
                            : "bg-white/5 border-white/10 hover:bg-white/15"
                        }`}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ชื่อฐาน */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    ชื่อฐานการเรียนรู้:
                  </label>
                  <input
                    type="text"
                    value={editingStation.name}
                    onChange={(e) =>
                      setEditingStation({ ...editingStation, name: e.target.value })
                    }
                    placeholder="เช่น ฐานที่ 1: เคมี & สารละลายเรืองแสง"
                    className="w-full rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
                    required
                  />
                </div>

                {/* รายละเอียด / โจทย์ภารกิจ */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    โจทย์ภารกิจ / สิ่งที่นักเรียนต้องทำประจำฐาน:
                  </label>
                  <textarea
                    rows={3}
                    value={editingStation.desc}
                    onChange={(e) =>
                      setEditingStation({ ...editingStation, desc: e.target.value })
                    }
                    placeholder="ระบุสิ่งที่นักเรียนต้องปฏิบัติในการทดลอง..."
                    className="w-full rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-xs text-white focus:border-teal-400 focus:outline-none"
                    required
                  />
                </div>

                {/* ปุ่มบันทึก & รีเซ็ต */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={handleResetDefaultStations}
                    className="flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 transition"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>คืนค่าเริ่มต้น</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingModalOpen(false)}
                      className="rounded-xl px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2 text-xs font-black text-white shadow-lg hover:from-emerald-400 hover:to-teal-500"
                    >
                      <Save className="h-4 w-4" />
                      <span>บันทึกการแก้ไข</span>
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  if (mounted && isFullscreen && typeof document !== "undefined") {
    return createPortal(timerContent, document.body);
  }

  return timerContent;
}
