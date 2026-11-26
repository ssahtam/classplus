"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { arcadeBtn, arcadeSize } from "@/components/arcade/arcade";
import { motion, AnimatePresence } from "framer-motion";
import {
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  RotateCcw,
  Play,
  Pause,
  Trophy,
  Award,
  Heart,
  HeartCrack,
  AlertTriangle,
  Clock,
  Sparkles,
  CheckCircle2,
  Users,
} from "lucide-react";
import { ActivityHeader, useActivityMuted } from "./ActivityKit";
import { launchConfetti } from "@/lib/confetti";

interface Student {
  id: string;
  name: string;
  number?: number;
}

interface NoiseMeterModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: Student[];
  onAwardScore?: (studentName: string, delta: number, reason: string) => void;
}

const MAX_HEARTS = 3;

const PRESET_THRESHOLDS = [
  { value: 30, icon: VolumeX, label: "เงียบสงบ", hint: "อ่าน / สอบ" },
  { value: 50, icon: Volume2, label: "คุยเบา ๆ", hint: "ทำงานเดี่ยว" },
  { value: 75, icon: AlertTriangle, label: "กิจกรรมกลุ่ม", hint: "ระดมความคิด" },
];

const PRESET_TIMERS = [1, 3, 5, 10, 15];

const SENSITIVITY_OPTIONS = [
  { value: 0.8, label: "ต่ำ", hint: "ห้องกว้าง / เสียงรอบข้างเยอะ" },
  { value: 1.2, label: "ปกติ", hint: "ค่าที่ใช้ได้กับห้องส่วนใหญ่" },
  { value: 1.8, label: "สูง", hint: "ห้องเล็ก / ไมค์อยู่ไกล" },
];

function getLevelLabel(val: number) {
  if (val < 40) return "เงียบสงบ";
  if (val < 65) return "พูดคุยระดับปกติ";
  return "กิจกรรมกลุ่ม";
}

// ─── 40-Tick Circular SVG Gauge ───
function CircularNoiseGauge({
  value,
  threshold,
  color,
  size = "w-[280px] h-[280px] md:w-[360px] md:h-[360px] lg:w-[420px] lg:h-[420px]",
  track = "#fdf2f8",
  stroke = 14,
}: {
  value: number;
  threshold: number;
  color: string;
  size?: string;
  track?: string;
  stroke?: number;
}) {
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const progressOffset = circumference - (circumference * Math.min(100, value)) / 100;

  // Threshold marker pin
  const thresholdAngle = (threshold / 100) * 2 * Math.PI - Math.PI / 2;
  const pinX = 100 + Math.cos(thresholdAngle) * radius;
  const pinY = 100 + Math.sin(thresholdAngle) * radius;

  return (
    <svg className={size} viewBox="0 0 200 200" aria-hidden="true">
      {/* 40 Radial Tick Marks */}
      {Array.from({ length: 40 }).map((_, i) => {
        const angle = (i / 40) * 2 * Math.PI - Math.PI / 2;
        const isMajor = i % 5 === 0;
        const outerR = 95;
        const innerR = isMajor ? 89 : 92;
        const x1 = 100 + Math.cos(angle) * outerR;
        const y1 = 100 + Math.sin(angle) * outerR;
        const x2 = 100 + Math.cos(angle) * innerR;
        const y2 = 100 + Math.sin(angle) * innerR;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#fbcfe8"
            strokeWidth={isMajor ? 1.6 : 1}
            strokeLinecap="round"
          />
        );
      })}

      {/* Base Track Circle */}
      <circle cx="100" cy="100" r={radius} fill="none" stroke={track} strokeWidth={stroke} />

      {/* Dynamic Animated Meter Arc */}
      <circle
        cx="100"
        cy="100"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={progressOffset}
        transform="rotate(-90 100 100)"
        style={{ transition: "stroke-dashoffset 120ms linear, stroke 200ms" }}
      />

      {/* Threshold Marker Pin */}
      <circle
        cx={pinX}
        cy={pinY}
        r={stroke / 2 + 3}
        fill="#ffffff"
        stroke="#e11d48"
        strokeWidth={3}
        className="drop-shadow-xs"
      />
    </svg>
  );
}

// ─── 3 Heart Lives Component ───
function HeartQuota({
  used,
  size = "md",
}: {
  used: number;
  size?: "sm" | "md" | "lg";
}) {
  const containerClass =
    size === "lg"
      ? "w-16 h-16 rounded-3xl"
      : size === "md"
      ? "w-12 h-12 rounded-2xl"
      : "w-9 h-9 rounded-xl";
  const iconClass = size === "lg" ? "w-8 h-8" : size === "md" ? "w-6 h-6" : "w-4 h-4";

  return (
    <div className="flex items-center gap-3">
      {Array.from({ length: MAX_HEARTS }).map((_, i) => {
        const isBroken = used > i;
        return (
          <motion.div
            key={i}
            animate={
              isBroken
                ? { scale: [1, 1.35, 0.92, 1], rotate: [0, -12, 10, 0] }
                : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.55 }}
            className={`flex items-center justify-center border-2 transition-colors duration-300 ${containerClass} ${
              isBroken
                ? "bg-white border-[#2B2A33]/30 text-[#2B2A33]/40"
                : "bg-[#D93348] border-[#2B2A33] text-white shadow-[0_3px_0_#2B2A33]"
            }`}
          >
            {isBroken ? (
              <HeartCrack className={iconClass} />
            ) : (
              <Heart className={`${iconClass} fill-current`} />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

export function NoiseMeterModal({
  isOpen,
  onClose,
  students = [],
  onAwardScore,
}: NoiseMeterModalProps) {
  // Phase states: "setup" | "active" | "stop_screen" | "success_screen"
  const [phase, setPhase] = useState<"setup" | "active" | "stop_screen" | "success_screen">("setup");
  const [threshold, setThreshold] = useState(50);
  const [sensitivity, setSensitivity] = useState(1.2);
  const [hasTimer, setHasTimer] = useState(false);
  const [timerMinutes, setTimerMinutes] = useState(3);
  const [isCustomTimer, setIsCustomTimer] = useState(false);

  // Runtime states
  const [currentDb, setCurrentDb] = useState(0);
  const [heartsUsed, setHeartsUsed] = useState(0);
  const [remainingSec, setRemainingSec] = useState(180);
  const [totalSec, setTotalSec] = useState(180);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [awardAwarded, setAwardAwarded] = useState(false);
  const [starsToAward, setStarsToAward] = useState(2);

  const { muted, toggleMute } = useActivityMuted("noise-meter");
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Audio Context & Hardware Refs
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const cooldownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isCooldownRef = useRef(false);
  const isPausedRef = useRef(false);
  isPausedRef.current = isPaused;

  // Synthesized Sound Oscillators
  const alarmCtxRef = useRef<AudioContext | null>(null);
  const alarmOscRef = useRef<OscillatorNode | null>(null);
  const alarmIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // ─── Audio Synthesis Fallbacks ───
  const playWarningChime = () => {
    if (mutedRef.current) return;
    try {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtxClass();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, vol: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + start);
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0, now + start);
        gain.gain.linearRampToValueAtTime(vol, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      };

      playTone(659.25, 0, 0.25, 0.18);
      playTone(523.25, 0.12, 0.22, 0.32);
      setTimeout(() => ctx.close().catch(() => {}), 500);
    } catch {}
  };

  const startSirenAlarm = () => {
    stopSirenAlarm();
    if (mutedRef.current) return;
    try {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtxClass();
      alarmCtxRef.current = ctx;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 440;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      alarmOscRef.current = osc;

      let step = 0;
      const sirenPulse = () => {
        if (!alarmCtxRef.current || alarmCtxRef.current.state === "closed") return;
        const now = alarmCtxRef.current.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.02);
        gain.gain.setValueAtTime(0.3, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.frequency.setValueAtTime(step % 2 === 0 ? 440 : 494, now);
        step++;
      };

      sirenPulse();
      alarmIntervalRef.current = setInterval(sirenPulse, 300);
    } catch {}
  };

  const stopSirenAlarm = () => {
    try {
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
      if (alarmOscRef.current) {
        alarmOscRef.current.stop();
        alarmOscRef.current = null;
      }
      if (alarmCtxRef.current) {
        alarmCtxRef.current.close().catch(() => {});
        alarmCtxRef.current = null;
      }
    } catch {}
  };

  // Stop everything cleanly
  const stopListening = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    stopSirenAlarm();
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (cooldownIntervalRef.current) {
      clearInterval(cooldownIntervalRef.current);
      cooldownIntervalRef.current = null;
    }
    isCooldownRef.current = false;
    setCooldownSec(0);
  }, []);

  // Cleanup on unmount or close
  useEffect(() => {
    if (!isOpen) {
      stopListening();
      setPhase("setup");
      setCurrentDb(0);
      setHeartsUsed(0);
      setIsPaused(false);
    }
    return () => {
      stopListening();
    };
  }, [isOpen, stopListening]);

  // Handle trigger alarm when all hearts lost
  const triggerAlarm = useCallback(() => {
    stopListening();
    setPhase("stop_screen");
    startSirenAlarm();
  }, [stopListening]);

  // ─── Start Audio Listening ───
  const startListening = async () => {
    stopListening();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtxClass();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = analyser;

      setHeartsUsed(0);
      setIsPaused(false);
      isPausedRef.current = false;
      setAwardAwarded(false);

      const targetSec = timerMinutes * 60;
      setRemainingSec(targetSec);
      setTotalSec(targetSec);
      setPhase("active");

      // Main audio analysis loop
      const analyzeLoop = () => {
        if (!analyserRef.current || isPausedRef.current) {
          animFrameRef.current = requestAnimationFrame(analyzeLoop);
          return;
        }

        const bufferLen = analyserRef.current.fftSize;
        const timeData = new Uint8Array(bufferLen);
        analyserRef.current.getByteTimeDomainData(timeData);

        // RMS volume calculation
        let sum = 0;
        for (let i = 0; i < bufferLen; i++) {
          const norm = (timeData[i] - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.sqrt(sum / bufferLen);
        const volume = Math.min(100, Math.round(rms * 350 * sensitivity));
        setCurrentDb(volume);

        // Render 64-band equalizer spectrum
        if (canvasRef.current) {
          const cv = canvasRef.current;
          const cvCtx = cv.getContext("2d");
          if (cvCtx) {
            const w = cv.width;
            const h = cv.height;
            cvCtx.clearRect(0, 0, w, h);

            const binCount = analyserRef.current.frequencyBinCount;
            const freqData = new Uint8Array(binCount);
            analyserRef.current.getByteFrequencyData(freqData);

            const BARS = 64;
            const step = Math.floor(binCount / BARS);
            const barW = w / BARS;
            const isLoud = volume >= threshold;

            for (let b = 0; b < BARS; b++) {
              const val = freqData[b * step] / 255;
              const barH = Math.max(3, val * h * 0.9);
              const hue = isLoud ? 350 : 320 + (b / BARS) * 30;
              cvCtx.fillStyle = `hsla(${hue}, 85%, ${isLoud ? "58%" : "66%"}, ${0.35 + val * 0.6})`;
              const x = b * barW + 1;
              const y = (h - barH) / 2;

              if (typeof cvCtx.roundRect === "function") {
                cvCtx.beginPath();
                cvCtx.roundRect(x, y, barW - 3, barH, 3);
                cvCtx.fill();
              } else {
                cvCtx.fillRect(x, y, barW - 3, barH);
              }
            }
          }
        }

        // Threshold breach detection
        if (volume >= threshold && !isCooldownRef.current) {
          isCooldownRef.current = true;
          setHeartsUsed((prev) => {
            const next = prev + 1;
            if (next >= MAX_HEARTS) {
              setTimeout(() => triggerAlarm(), 300);
            } else {
              playWarningChime();
            }
            return next;
          });

          // 3-second cooldown
          let cd = 3;
          setCooldownSec(cd);
          cooldownIntervalRef.current = setInterval(() => {
            cd -= 1;
            setCooldownSec(cd);
            if (cd <= 0) {
              if (cooldownIntervalRef.current) {
                clearInterval(cooldownIntervalRef.current);
                cooldownIntervalRef.current = null;
              }
              isCooldownRef.current = false;
            }
          }, 1000);
        }

        animFrameRef.current = requestAnimationFrame(analyzeLoop);
      };

      animFrameRef.current = requestAnimationFrame(analyzeLoop);

      // Timer countdown (if enabled)
      if (hasTimer) {
        timerIntervalRef.current = setInterval(() => {
          if (!isPausedRef.current) {
            setRemainingSec((sec) => {
              if (sec <= 1) {
                stopListening();
                setPhase("success_screen");
                launchConfetti();
                setTimeout(() => launchConfetti(), 350);
                return 0;
              }
              return sec - 1;
            });
          }
        }, 1000);
      }
    } catch {
      alert("ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาตรวจสอบการอนุญาตสิทธิ์ไมค์ในเบราว์เซอร์ครับ");
      setPhase("setup");
    }
  };

  // Pause / Resume Toggle
  const togglePause = () => {
    setIsPaused((p) => !p);
  };

  // Reset Back to Setup
  const handleResetToSetup = () => {
    stopListening();
    setPhase("setup");
    setCurrentDb(0);
    setHeartsUsed(0);
    setIsPaused(false);
  };

  // Award Stars to All Students
  const handleAwardClassroomStars = () => {
    if (!onAwardScore || students.length === 0) return;
    students.forEach((st) => {
      onAwardScore(st.name, starsToAward, `ภารกิจรักษาความเงียบสำเร็จ (+${starsToAward} ดาว)`);
    });
    setAwardAwarded(true);
    launchConfetti();
  };

  // Visual status indicators
  const isNear = currentDb >= threshold - 15 && currentDb < threshold;
  const isLoud = currentDb >= threshold;
  const gaugeColor = isLoud ? "#D93348" : isNear ? "#F2A516" : "#168A4A";
  const textColor = isLoud ? "text-[#D93348]" : isNear ? "text-[#B87800]" : "text-[#168A4A]";
  const heartsLeft = Math.max(0, MAX_HEARTS - heartsUsed);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  if (!isOpen) return null;

  return (
    <div data-noise-meter className="fixed inset-0 z-[99999] flex flex-col p-0 overflow-hidden font-thai bg-[var(--wc-paper)] text-[#2B2A33] select-none">
      <style>{`
        @keyframes nm-shake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          20% { transform: translate(-8px, 6px) rotate(-2deg); }
          40% { transform: translate(8px, -6px) rotate(2deg); }
          60% { transform: translate(-6px, -4px) rotate(-1deg); }
          80% { transform: translate(6px, 4px) rotate(1deg); }
        }
        @keyframes nm-flash {
          0%, 100% { opacity: 0.15; }
          50% { opacity: 0.9; }
        }
        .nm-shake { animation: nm-shake 0.35s infinite; }
        .nm-flash { animation: nm-flash 0.5s infinite; }
        .nm-alarm-stripes {
          background: repeating-linear-gradient(
            -45deg,
            #fff1f2,
            #fff1f2 35px,
            #ffe4e6 35px,
            #ffe4e6 70px
          );
        }
        .nm-victory-stripes {
          background: repeating-linear-gradient(
            -45deg,
            #FFF8E6,
            #FFF8E6 35px,
            #FFF1CC 35px,
            #FFF1CC 70px
          );
        }
      `}</style>

      {/* Header Bar */}
      <ActivityHeader
        tone="light"
        accent="rose"
        icon={Volume2}
        title="เครื่องวัดระดับเสียงในชั้นเรียน (Noise Meter)"
        muted={muted}
        onToggleMute={toggleMute}
        onClose={() => {
          stopListening();
          onClose();
        }}
      />

      {/* ─── 1. SETUP PHASE ─── */}
      {phase === "setup" && (
        <div className="relative w-full h-full bg-[var(--wc-paper)] text-[#2B2A33] flex items-center justify-center p-4 sm:p-8 pt-20 overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-[28px] border-[3px] border-[#2B2A33] bg-white p-6 sm:p-8 shadow-[0_8px_0_#2B2A33] space-y-6">
            <div className="text-center">
              <span className="text-xs uppercase font-black tracking-widest text-[#B0306F] bg-[#FCE8F2] px-3.5 py-1 rounded-full border border-[#2B2A33]">
                Silence Challenge
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                ตั้งค่าเครื่องวัดระดับเสียง
              </h2>
              <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-500">
                ตั้งเกณฑ์ความดัง โควตา 3 หัวใจ และเริ่มภารกิจรักษาความเงียบได้เลย
              </p>
            </div>

            {/* Step 1: Threshold */}
            <div className="space-y-3 rounded-2xl border-2 border-[#2B2A33]/15 bg-[var(--wc-paper)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33] text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  เพดานเสียงของห้อง
                </span>
                <span className="rounded-full border-2 border-[#2B2A33] bg-[#D0468F] px-3 py-0.5 text-xs font-black text-white">
                  เกณฑ์ {threshold} dB ({getLevelLabel(threshold)})
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {PRESET_THRESHOLDS.map((p) => {
                  const isActive = threshold === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setThreshold(p.value)}
                      className={`p-3 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                        isActive
                          ? "border-[#2B2A33] bg-[#D0468F] text-white shadow-[0_3px_0_#2B2A33]"
                          : "border-[#2B2A33] bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
                      }`}
                    >
                      <p className="text-xs font-black">{p.label}</p>
                      <p className={`text-[10px] mt-0.5 ${isActive ? "text-white/85" : "text-[var(--wc-text-secondary)]"}`}>
                        {p.hint}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Fine-tune Slider */}
              <div className="pt-2 flex items-center gap-3">
                <span className="text-[11px] font-bold text-slate-400 shrink-0">ปรับละเอียด:</span>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="flex-1 accent-[#D0468F] cursor-pointer"
                />
                <span className="text-xs font-mono font-bold text-[#B0306F] w-10 text-right">
                  {threshold} dB
                </span>
              </div>
            </div>

            {/* Step 2: Timer */}
            <div className="space-y-3 rounded-2xl border-2 border-[#2B2A33]/15 bg-[var(--wc-paper)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33] text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  จับเวลาภารกิจความเงียบ
                </span>
                <span className="text-xs text-slate-500 font-semibold">
                  {hasTimer ? `จับเวลา ${timerMinutes} นาที` : "ไม่จับเวลา (ฟังต่อเนื่อง)"}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHasTimer(false);
                    setIsCustomTimer(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all cursor-pointer ${
                    !hasTimer
                      ? "border-[#2B2A33] bg-[#D0468F] text-white shadow-[0_3px_0_#2B2A33]"
                      : "border-[#2B2A33] bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
                  }`}
                >
                  ไม่จับเวลา
                </button>
                {PRESET_TIMERS.map((t) => {
                  const isActive = hasTimer && !isCustomTimer && timerMinutes === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setHasTimer(true);
                        setIsCustomTimer(false);
                        setTimerMinutes(t);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all cursor-pointer ${
                        isActive
                          ? "border-[#2B2A33] bg-[#D0468F] text-white shadow-[0_3px_0_#2B2A33]"
                          : "border-[#2B2A33] bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
                      }`}
                    >
                      {t} นาที
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setHasTimer(true);
                    setIsCustomTimer(true);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all cursor-pointer ${
                    hasTimer && isCustomTimer
                      ? "border-[#2B2A33] bg-[#D0468F] text-white shadow-[0_3px_0_#2B2A33]"
                      : "border-[#2B2A33] bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
                  }`}
                >
                  กำหนดเอง
                </button>
              </div>

              {hasTimer && isCustomTimer && (
                <div className="pt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(Math.max(1, Math.min(99, parseInt(e.target.value) || 1)))}
                    className="w-20 rounded-xl border-2 border-[#2B2A33] bg-white px-3 py-1.5 text-center text-sm font-black focus:outline-none focus:ring-4 focus:ring-[rgba(61,90,214,.25)]"
                  />
                  <span className="text-xs font-bold text-slate-500">นาที</span>
                </div>
              )}
            </div>

            {/* Step 3: Mic Sensitivity */}
            <div className="space-y-3 rounded-2xl border-2 border-[#2B2A33]/15 bg-[var(--wc-paper)] p-4">
              <span className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-6 h-6 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33] text-xs font-black flex items-center justify-center">
                  3
                </span>
                ความไวไมโครโฟน
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SENSITIVITY_OPTIONS.map((s) => {
                  const isActive = sensitivity === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setSensitivity(s.value)}
                      className={`p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                        isActive
                          ? "border-[#2B2A33] bg-[#D0468F] text-white shadow-[0_3px_0_#2B2A33] font-black"
                          : "border-[#2B2A33] bg-white text-[#2B2A33] hover:bg-[#FFF8E6] font-bold"
                      }`}
                    >
                      <p className="text-xs">{s.label}</p>
                      <p className={`text-[10px] mt-0.5 ${isActive ? "text-white/85" : "text-[var(--wc-text-secondary)]"}`}>
                        {s.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Start Button */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={startListening}
                className={`${arcadeBtn.red} ${arcadeSize.lg} w-full`}
              >
                <Mic className="w-5 h-5" /> เริ่มวัดเสียง
              </button>

              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
                <HeartQuota used={0} size="sm" />
                <span>เสียงดังเกินเกณฑ์ได้ 3 ครั้ง · ครั้งที่ 3 หน้าจอ STOP!! จะทำงานทันที</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── 2. ACTIVE MONITORING PHASE ─── */}
      {phase === "active" && (
        <div className="w-full h-full bg-[var(--wc-paper)] text-[#2B2A33] flex flex-col px-6 pb-6 pt-20 md:px-10 md:pb-8 sm:pt-[5.5rem] justify-between items-center relative overflow-hidden select-none">
          {/* Background Ambient Tint */}
          <div
            className={`absolute inset-0 transition-colors duration-500 pointer-events-none ${
              isLoud ? "bg-[#FBE5E8]" : isNear ? "bg-[#FFF3CF]/70" : "bg-[var(--wc-paper)]"
            }`}
          />

          {/* Fullscreen Hit Flash on Threshold Breach */}
          {cooldownSec > 0 && (
            <div className="absolute inset-0 bg-rose-500/20 pointer-events-none animate-pulse" />
          )}

          {/* Top Info Bar */}
          <div className="relative z-10 w-full flex justify-between items-center gap-3 max-w-4xl">
            <span
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold border-2 border-[#2B2A33] shadow-[0_3px_0_#2B2A33] ${
                isPaused
                  ? "bg-white text-[var(--wc-text-secondary)]"
                  : cooldownSec > 0
                  ? "bg-[#D93348] text-white"
                  : "bg-white text-[#2B2A33]"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isPaused
                    ? "bg-slate-400"
                    : cooldownSec > 0
                    ? "bg-white animate-ping"
                    : "bg-[#168A4A] animate-pulse"
                }`}
              />
              {isPaused
                ? "หยุดวัดสักครู่"
                : cooldownSec > 0
                ? `เสียงดังเกินไป! (${cooldownSec})`
                : "กำลังฟังเสียงในห้องเรียน"}
            </span>

            {/* Countdown Clock (if timer enabled) */}
            {hasTimer && (
              <div className="rounded-2xl bg-white border-2 border-[#2B2A33] px-4 py-1.5 flex items-center gap-2 shadow-[0_3px_0_#2B2A33]">
                <Clock className="h-4 w-4" />
                <span className="text-2xl font-extrabold tabular-nums font-[family-name:var(--font-prompt)]">
                  {formatTime(remainingSec)}
                </span>
              </div>
            )}
          </div>

          {/* Center 40-Tick Gauge & Decibel Meter */}
          <div className="relative z-10 my-auto flex flex-col items-center gap-5 w-full">
            <div className="relative flex items-center justify-center">
              {/* Radial Backdrop Glow Pulse */}
              <motion.div
                className="absolute rounded-full w-[240px] h-[240px] md:w-[320px] md:h-[320px] lg:w-[420px] lg:h-[420px]"
                animate={{
                  scale: 1 + Math.min(currentDb, 100) / 260,
                  opacity: 0.25 + currentDb / 250,
                }}
                transition={{ duration: 0.12 }}
                style={{ background: `radial-gradient(circle, ${gaugeColor}55, transparent 70%)` }}
              />

              <CircularNoiseGauge value={currentDb} threshold={threshold} color={gaugeColor} />

              {/* Decibel Numerical Readout */}
              <div className="absolute flex flex-col items-center">
                <motion.div
                  animate={isLoud ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={{ repeat: isLoud ? Infinity : 0, duration: 0.45 }}
                  className={`text-7xl md:text-8xl lg:text-9xl font-extrabold tracking-tight tabular-nums font-[family-name:var(--font-prompt)] ${textColor}`}
                >
                  {currentDb}
                </motion.div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                  เดซิเบล (dB)
                </div>
                <div className="mt-2 rounded-full bg-white border-2 border-[#2B2A33] px-3.5 py-0.5 text-sm font-bold">
                  เกณฑ์ {threshold} dB
                </div>
              </div>
            </div>

            {/* Hearts Life Quota */}
            <div className="flex flex-col items-center gap-2">
              <HeartQuota used={heartsUsed} size="lg" />
              <AnimatePresence mode="wait">
                <motion.p
                  key={heartsLeft}
                  initial={{ y: 8, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -8, opacity: 0 }}
                  className={`text-sm font-black ${
                    heartsLeft === 1 ? "text-rose-500" : "text-slate-500"
                  }`}
                >
                  {heartsLeft === MAX_HEARTS
                    ? "ยังไม่เสียสิทธิ์เลย เหลือ 3 ครั้ง"
                    : heartsLeft === 1
                    ? "อีกครั้งเดียวจะหมดสิทธิ์"
                    : `เหลือโควตาอีก ${heartsLeft} ครั้ง`}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          {/* Bottom Spectrum Equalizer & Controls */}
          <div className="relative z-10 w-full flex flex-col items-center gap-4 max-w-2xl">
            {/* 64-band frequency spectrum */}
            <canvas
              ref={canvasRef}
              className="w-full h-14 md:h-16 rounded-2xl bg-white border-2 border-[#2B2A33] shadow-[0_3px_0_#2B2A33]"
              width={560}
              height={56}
            />

            {/* Mission Progress Bar (if timer enabled) */}
            {hasTimer && (
              <div className="w-full h-3 rounded-full border-2 border-[#2B2A33] bg-white overflow-hidden">
                <div
                  className="h-full bg-[#168A4A] transition-all duration-1000 ease-linear"
                  style={{ width: `${(1 - remainingSec / Math.max(1, totalSec)) * 100}%` }}
                />
              </div>
            )}

            {/* Active Control Buttons */}
            <div className="flex items-center justify-center gap-3 w-full max-w-md pt-1">
              <button
                type="button"
                onClick={handleResetToSetup}
                className={`${arcadeBtn.paper} min-h-12 flex-1 px-3 text-sm`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" /> ตั้งค่าใหม่
              </button>

              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? "ตรวจวัดต่อ" : "พักชั่วคราว"}
                className={`${isPaused ? arcadeBtn.green : arcadeBtn.yellow} h-14 w-14 shrink-0 rounded-full p-0`}
              >
                {isPaused ? (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                ) : (
                  <Pause className="w-6 h-6 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopListening();
                  onClose();
                }}
                className={`${arcadeBtn.red} min-h-12 flex-1 px-3 text-sm`}
              >
                ปิดการทำงาน
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 3. STOP ALARM PHASE (3 Strikes Out) ─── */}
      {phase === "stop_screen" && (
        <div className="nm-alarm-stripes w-full h-full text-slate-800 flex flex-col p-6 items-center justify-between relative overflow-hidden select-none pt-20">
          <div className="nm-flash absolute inset-0 bg-rose-500/20 pointer-events-none" />

          <div className="relative z-10 my-auto flex flex-col items-center gap-5 text-center">
            {/* Warning Shield Badge */}
            <div className="nm-shake p-5 bg-rose-600 rounded-[30px] shadow-xl shadow-rose-600/40 border-4 border-white">
              <AlertTriangle className="w-16 h-16 text-white" />
            </div>

            {/* Giant STOP!! Title */}
            <h1 className="nm-shake text-8xl md:text-[10rem] font-black tracking-widest leading-none text-white [-webkit-text-stroke:6px_#e11d48] [paint-order:stroke_fill] drop-shadow-[0_10px_0_rgba(225,29,72,0.35)]">
              STOP!!
            </h1>

            {/* Alarm Subtitle */}
            <div className="rounded-3xl bg-white px-8 py-5 border-[3px] border-[#2B2A33] shadow-[0_6px_0_#2B2A33]">
              <h2 className="text-2xl md:text-3xl font-black text-rose-600">
                ดังเกินเพดานแล้ว
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-bold mt-1">
                ห้องเรียนใช้โควตาหัวใจเตือนภัยครบ 3 ครั้ง
              </p>
              <div className="mt-3 flex items-center justify-center gap-3">
                <HeartQuota used={MAX_HEARTS} size="md" />
              </div>
            </div>
          </div>

          {/* Reset / Stop Alarm Button */}
          <button
            type="button"
            onClick={handleResetToSetup}
            className={`${arcadeBtn.paper} ${arcadeSize.xl} relative z-10 mb-4 w-full max-w-md`}
          >
            <Mic className="h-5 w-5 shrink-0" /> ปิดเสียงไซเรน / ตั้งค่าอีกครั้ง
          </button>
        </div>
      )}

      {/* ─── 4. SUCCESS CELEBRATION PHASE (Timer Cleared) ─── */}
      {phase === "success_screen" && (
        <div className="nm-victory-stripes w-full h-full text-slate-800 flex flex-col p-6 md:p-10 justify-between items-center relative select-none pt-20 overflow-y-auto">
          <div className="relative z-10 my-auto flex flex-col items-center gap-5 text-center rounded-[32px] bg-white px-8 py-10 border-[3px] border-[#2B2A33] shadow-[0_8px_0_#2B2A33] max-w-lg w-full">
            {/* Bouncing Golden Trophy */}
            <motion.div
              initial={{ scale: 0.3, rotate: -30 }}
              animate={{ scale: [1.15, 1], rotate: 0 }}
              transition={{ type: "spring", bounce: 0.5, duration: 0.8 }}
              className="p-5 bg-gradient-to-tr from-yellow-300 to-amber-200 rounded-[30px] shadow-lg shadow-yellow-500/20 border-4 border-white"
            >
              <Trophy className="w-16 h-16 text-amber-700" />
            </motion.div>

            <div>
              <span className="text-xs font-black uppercase tracking-widest text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                Mission Completed!
              </span>
              <h1 className="text-3xl sm:text-4xl font-black text-[#2B2A33] mt-2 font-[family-name:var(--font-prompt)]">
                ภารกิจสำเร็จ!
              </h1>
              <p className="text-base font-bold text-slate-700 mt-1">
                ทุกคนร่วมใจรักษาความเงียบได้ครบ {timerMinutes} นาที
              </p>
            </div>

            <HeartQuota used={heartsUsed} size="md" />

            <p className="text-xs text-slate-500 font-medium">
              เกินเพดานมาแค่{" "}
              <span className="font-bold text-rose-500">{heartsUsed} ครั้ง</span> จากโควตา{" "}
              {MAX_HEARTS} ครั้ง ยอดเยี่ยมมากครับ!
            </p>

            {/* Classroom Star Awarding (Per User Preference) */}
            {students.length > 0 && onAwardScore && (
              <div className="w-full bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-left space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    มอบแต้มความดีให้นักเรียนทั้งห้อง ({students.length} คน)
                  </span>
                  {awardAwarded && (
                    <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> บันทึกแล้ว!
                    </span>
                  )}
                </div>

                {!awardAwarded ? (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-white rounded-xl border border-amber-200 p-1">
                      {[1, 2, 3].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setStarsToAward(num)}
                          className={`px-3 py-1 rounded-lg text-xs font-black transition-all ${
                            starsToAward === num
                              ? "bg-amber-400 text-amber-950 shadow-xs"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          +{num} ⭐
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleAwardClassroomStars}
                      className="flex-1 h-9 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-amber-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-400/20 active:scale-95 transition-all cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" /> บันทึกดาวให้นักเรียนทุกคน
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-700 font-semibold text-center">
                    🎉 บันทึกแต้มพิเศษ +{starsToAward} ดาวให้นักเรียนทุกคนในห้องเรียนเรียบร้อยแล้ว
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="relative z-10 w-full max-w-md flex flex-col gap-2 mb-4">
            <button
              type="button"
              onClick={handleResetToSetup}
              className={`${arcadeBtn.green} ${arcadeSize.lg} w-full`}
            >
              <RotateCcw className="h-5 w-5 shrink-0" /> เริ่มภารกิจรอบใหม่
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
