"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  X,
  RotateCcw,
  Sparkles,
  Users,
  Trash2,
  CheckCircle,
  Trophy,
  Star,
} from "lucide-react";
import { isAudioMuted, setGlobalMuted, registerPlayingAudio } from "./activityAudio";
import { DancingMascot3D } from "@/components/character/DancingMascot3D";
import { ArcadeStage } from "@/components/arcade/ArcadeStage";
import { ARCADE_SLICES, INK, arcadeBtn, arcadeSize, sliceColor, stageIconBtn } from "@/components/arcade/arcade";

const PALETTE = ARCADE_SLICES.map((c) => c.fill);
import { useTrauma } from "@/components/arcade/useTrauma";

export const SUSPENSE_MODES: Record<string, string> = {
  random: "🎲 สุ่มท่าไม้ตายอัตโนมัติ (เซอร์ไพรส์)",
  fair_spin: "🎯 หมุนปกติ (ยุติธรรม)",
  fake_stop_nudge: "🤫 แกล้งหยุดก่อนขยับต่อ",
  expanding_target: "💥 ช่องเป้าหมายค่อย ๆ ขยายใหญ่",
  puppet_master: "🎭 ชื่อสลับกลางวง",
  reverse_destiny: "🔄 หมุนย้อนชะตา",
  magnetic_trap: "🧲 แรงแม่เหล็กดึง",
  ping_pong_bounce: "🏓 เลื่อนไป–กลับ (ปิงปอง)",
  slow_mo_crawl: "🐢 ช้าลงทีละนิดจนลุ้น",
  slice_swap: "⚡ ขยับอีกหนึ่งช่อง",
  turbo_afterburner: "🚀 เร่งหมุนอีกรอบติดเทอร์โบ",
  skip_two_names: "⏭️ เลื่อนข้ามไปอีก 2 รายชื่อ",
  uneven_random: "🎲 ช่องกว้างไม่เท่ากัน",
  wandering_pointer: "📍 เข็มย้ายที่",
  game_show_aura: "✨ ไฟออราเกมโชว์",
  final_two_elimination: "⚔️ คัดออกจนเหลือ 2 ชื่อดวล",
  middle_intruder: "🥷 ม้ามืดแทรกกลาง",
  three_pointers: "🔽 สลับไปใช้เข็มด้านล่าง",
  aura_knockout: "🕯️ ออราดับทีละช่อง",
  single_name_takeover: "👑 ชื่อเดียวครองวง",
  static_blink_show: "⚡ เกมโชว์ไฟกระพริบ",
  flip_single: "🃏 เปิดไพ่หนึ่งชื่อ",
  flip_duel: "⚔️ เปิดไพ่ดวลสองชื่อ",
  inertia_overshoot_return: "🌀 หมุนเลยแล้วถอยกลับ",
  pointer_brake: "🛑 เข็มต้านแรงวงล้อ",
};

/** ชุดรายการสำเร็จรูป (ไม่ใช่ข้อมูลนักเรียน) — ครูแก้ต่อได้ */
const WHEEL_PRESETS: Array<{ id: string; label: string; hint: string; items: string[] }> = [
  {
    id: "missions",
    label: "ภารกิจสนุก",
    hint: "บทลงโทษเบา ๆ ให้ห้องหัวเราะ",
    items: [
      "เต้นท่ามนุษย์ต่างดาว 5 วินาที",
      "เลียนแบบเสียงไก่ขัน 3 ครั้ง",
      "โพสท่าซูเปอร์ฮีโร่พร้อมปล่อยพลัง",
      "ชมเพื่อนข้าง ๆ ด้วยเสียงหล่อ/สวยที่สุด",
      "ร้องเพลงช้างแบบแร็ป 1 ท่อน",
      "เดินแบบนายแบบ/นางแบบรอบโต๊ะครู",
      "ทำเสียงเอฟเฟกต์การ์ตูนตอนตกใจ",
      "เล่าเรื่องตลกสั้น ๆ 1 เรื่อง",
    ],
  },
  {
    id: "warmup",
    label: "คำถามอุ่นเครื่อง",
    hint: "ละลายพฤติกรรมต้นคาบ",
    items: [
      "อาหารที่ชอบที่สุดคืออะไร เพราะอะไร",
      "ถ้ามีพลังวิเศษ 1 อย่าง อยากได้อะไร",
      "สิ่งที่ภูมิใจที่สุดในสัปดาห์นี้",
      "อาชีพในฝันคืออะไร",
      "ถ้าเป็นสัตว์ได้ อยากเป็นตัวอะไร",
      "เรื่องที่เรียนวันนี้ เข้าใจที่สุดคือข้อไหน",
      "หนัง/การ์ตูนที่ชอบที่สุด",
      "ถ้าเป็นครู 1 วัน จะสอนอะไร",
    ],
  },
  {
    id: "review",
    label: "ทบทวนบทเรียน",
    hint: "รูปแบบคำถามทบทวนท้ายคาบ",
    items: [
      "สรุปบทเรียนวันนี้ใน 1 ประโยค",
      "ยกตัวอย่างจากชีวิตจริง 1 อย่าง",
      "บอกคำศัพท์ใหม่ที่ได้เรียน 3 คำ",
      "อธิบายให้เพื่อนฟังเหมือนเป็นครู",
      "ตั้งคำถามถามเพื่อน 1 ข้อ",
      "บอกสิ่งที่ยังสงสัย 1 อย่าง",
    ],
  },
  {
    id: "rewards",
    label: "รางวัล",
    hint: "สุ่มรางวัลเสริมแรง",
    items: [
      "ครูชมหน้าห้อง 🎉",
      "ทั้งห้องปรบมือให้",
      "เลือกที่นั่งเองหนึ่งวัน",
      "เป็นผู้ช่วยครูหนึ่งคาบ",
      "ได้สติกเกอร์พิเศษ",
      "ยกเว้นการบ้าน 1 ข้อ",
      "ได้เลือกเพลงช่วงพัก",
      "ปรบมือให้ทั้งห้อง!",
    ],
  },
];

function restartAudio(audio: HTMLAudioElement, volume: number) {
  audio.currentTime = 0;
  audio.volume = Math.max(0, Math.min(1, volume));
  audio.play().catch(() => {});
}

const SOUND_FILES: Record<string, string> = {
  tick: "/sounds/circus-wheel/tick.wav",
  cheer: "/sounds/circus-wheel/cheer.mp3",
  victory: "/sounds/circus-wheel/victory.mp3",
  reveal: "/sounds/circus-wheel/reveal.wav",
  boing: "/sounds/circus-wheel/boing.wav",
  slide: "/sounds/circus-wheel/slide.wav",
  rewind: "/sounds/circus-wheel/rewind.wav",
  magnet: "/sounds/circus-wheel/magnet.wav",
  nudge: "/sounds/circus-wheel/nudge.mp3",
  whoosh: "/sounds/circus-wheel/whoosh.mp3",
  kaching: "/sounds/circus-wheel/kaching.mp3",
  pointerTravel: "/sounds/circus-wheel/pointer-travel.wav",
  pointerLock: "/sounds/circus-wheel/pointer-lock.wav",
  auraChase: "/sounds/circus-wheel/aura-chase.wav",
  finalTwo: "/sounds/circus-wheel/final-two.wav",
  sliceVanish: "/sounds/circus-wheel/slice-vanish.mp3",
  wheelSplit: "/sounds/circus-wheel/wheel-split.wav",
  pointerPop: "/sounds/circus-wheel/pointer-pop.mp3",
  showImpact: "/sounds/circus-wheel/show-impact.wav",
};

interface CircusWheelModalProps {
  roomControls?: React.ReactNode;
  draftKey?: string | null;
  isOpen: boolean;
  onClose: () => void;
  students?: { id: string; name: string; number?: number }[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId?: string) => void | Promise<void | boolean>;
  /** อยู่ใต้แถบเครื่องมือสุ่ม (absolute) แทนเต็มจอ */
  embedded?: boolean;
}

export const CircusWheelModal: React.FC<CircusWheelModalProps> = ({
  isOpen,
  onClose,
  students = [],
  roomControls,
  draftKey,
  onAwardStudent,
  embedded = false,
}) => {
  const [itemsText, setItemsText] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = draftKey === null ? null : localStorage.getItem(draftKey ?? "th_circus_wheel_text");
        if (saved !== null) return saved;
      } catch { /* Manual play remains available. */ }
    }
    return "";
  });

  const [autoRemove, setAutoRemove] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("th_circus_wheel_autoremove") === "true";
    }
    return false;
  });

  const [isMuted, setIsMuted] = useState<boolean>(() => {
    return isAudioMuted();
  });
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [selectedSuspenseMode, setSelectedSuspenseMode] = useState<string>("random");
  const [activeSuspenseName, setActiveSuspenseName] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState("");
  const [awarding, setAwarding] = useState(false);
  const awardInFlight = useRef(false);
  const pendingAward = useRef<{ studentId: string; delta: number; mutationId: string } | null>(null);
  const [awardedFeedback, setAwardedFeedback] = useState<string | null>(null);
  const [showMascotDance, setShowMascotDance] = useState(false);
  const [winnerFlash, setWinnerFlash] = useState(0);
  const { ref: shakeRef, shake } = useTrauma<HTMLDivElement>({ maxOffset: 16, maxRoll: 2.4 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0);
  const idleAnimFrameRef = useRef<number | null>(null);
  const spinAnimFrameRef = useRef<number | null>(null);
  const flapperDeflectionRef = useRef(0);
  const lastDrawTimeRef = useRef(0);
  const audioCacheRef = useRef<Record<string, HTMLAudioElement>>({});
  const carnivalBgmRef = useRef<HTMLAudioElement | null>(null);
  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);

  const items = itemsText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        if (draftKey !== null) localStorage.setItem(draftKey ?? "th_circus_wheel_text", itemsText);
        localStorage.setItem("th_circus_wheel_autoremove", autoRemove.toString());
      } catch { /* The current wheel can still be played in memory. */ }
    }
  }, [itemsText, autoRemove, draftKey]);

  // Preload sound effects & background music
  useEffect(() => {
    if (typeof window === "undefined") return;
    Object.entries(SOUND_FILES).forEach(([key, src]) => {
      const audio = new Audio(src);
      audio.preload = "auto";
      audioCacheRef.current[key] = audio;
    });

    const bgm = new Audio("/sounds/circus-wheel/carnival-music.mp3");
    bgm.loop = true;
    bgm.preload = "auto";
    carnivalBgmRef.current = bgm;
    const unregister = registerPlayingAudio(bgm);

    return () => {
      unregister();
      if (carnivalBgmRef.current) {
        carnivalBgmRef.current.pause();
        carnivalBgmRef.current.currentTime = 0;
      }
    };
  }, []);

  // Stop audio immediately when modal is closed
  useEffect(() => {
    if (!isOpen) {
      if (carnivalBgmRef.current) {
        carnivalBgmRef.current.pause();
        carnivalBgmRef.current.currentTime = 0;
      }
      Object.values(audioCacheRef.current).forEach((sound) => {
        try {
          sound.pause();
          sound.currentTime = 0;
        } catch {}
      });
    }
  }, [isOpen]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      setGlobalMuted(next);
      if (next) {
        if (carnivalBgmRef.current) {
          carnivalBgmRef.current.pause();
        }
        Object.values(audioCacheRef.current).forEach((sound) => {
          try {
            sound.pause();
            sound.currentTime = 0;
          } catch {}
        });
      }
      return next;
    });
  }, []);

  const handleClose = useCallback(() => {
    if (carnivalBgmRef.current) {
      carnivalBgmRef.current.pause();
      carnivalBgmRef.current.currentTime = 0;
    }
    Object.values(audioCacheRef.current).forEach((sound) => {
      try {
        sound.pause();
        sound.currentTime = 0;
      } catch {}
    });
    onClose();
  }, [onClose]);

  const playSfx = useCallback(
    (name: string, volume = 0.6) => {
      if (isMuted || isAudioMuted()) return;
      try {
        let sound = audioCacheRef.current[name];
        if (!sound) {
          const src = SOUND_FILES[name] || `/sounds/circus-wheel/${name}.mp3`;
          sound = new Audio(src);
          audioCacheRef.current[name] = sound;
        }
        restartAudio(sound, volume);
      } catch {
        /* เบราว์เซอร์บล็อกเสียง — เล่นต่อแบบเงียบ */
      }
    },
    [isMuted]
  );

  const startBgm = useCallback(() => {
    if (isMuted || isAudioMuted() || !carnivalBgmRef.current) return;
    try {
      carnivalBgmRef.current.volume = 0.45;
      carnivalBgmRef.current.playbackRate = 1.0;
      carnivalBgmRef.current.currentTime = 0;
      carnivalBgmRef.current.play().catch(() => {});
    } catch (e) {}
  }, [isMuted]);

  const stopBgm = useCallback(() => {
    if (!carnivalBgmRef.current) return;
    try {
      const bgm = carnivalBgmRef.current;
      const fade = setInterval(() => {
        if (bgm.volume > 0.05) {
          bgm.volume -= 0.05;
        } else {
          bgm.pause();
          clearInterval(fade);
        }
      }, 50);
    } catch (e) {}
  }, []);

  // Main Canvas 2D Drawing Engine — PHASE-G1 ธีมอาร์เคดบนกระดาษสีน้ำ (ขอบหมึก ไฟมาร์คี หมุดขาว เข็มแดง)
  const drawWheel = useCallback(
    (
      currentAngle: number,
      wheelItems: string[] = items,
      weights?: number[],
      pointerDeflection = 0,
      options: {
        sliceColors?: string[];
        sliceOpacities?: number[];
        sliceBrightness?: number[];
        auraIndex?: number;
        auraIndices?: number[];
        auraStrength?: number;
        pointerAngles?: number[];
        pointerScales?: number[];
        pointerOpacities?: number[];
        pointerOffsets?: number[];
        insertedSlice?: { text: string; progress: number; angle?: number };
      } = {}
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(cx, cy) - 44;
      const FONT = '"Prompt", "IBM Plex Sans Thai", "Noto Sans Thai", sans-serif';

      ctx.clearRect(0, 0, width, height);

      // ── ขอบนอก: วงหมึก + วงไฟมาร์คีสีแดง ──
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 36, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      const rimGrad = ctx.createRadialGradient(cx, cy, radius + 6, cx, cy, radius + 32);
      rimGrad.addColorStop(0, "#F0566A");
      rimGrad.addColorStop(1, "#B8263A");
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 31, 0, Math.PI * 2);
      ctx.fillStyle = rimGrad;
      ctx.fill();

      // ไฟมาร์คี 28 ดวง (กระพริบไล่เมื่อหมุน)
      const numBulbs = 28;
      const bulbR = radius + 19;
      const chase = Math.floor(Date.now() / (isSpinning ? 90 : 420));
      for (let i = 0; i < numBulbs; i++) {
        const a = (i / numBulbs) * Math.PI * 2;
        const bx = cx + Math.cos(a) * bulbR;
        const by = cy + Math.sin(a) * bulbR;
        const lit = (i + chase) % 3 === 0;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = lit ? "#FFF6C9" : "#FFD45A";
        if (lit) {
          ctx.shadowColor = "#FFE58A";
          ctx.shadowBlur = 16;
        }
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
      }

      // ── ไม่มีรายการ: วงล้อพาสเทลรอใส่ชื่อ ──
      if (wheelItems.length === 0) {
        const n = 8;
        for (let i = 0; i < n; i++) {
          const s = currentAngle + (i / n) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, radius, s, s + (Math.PI * 2) / n);
          ctx.closePath();
          ctx.fillStyle = ["#FBE4E7", "#E2ECFC", "#FFF3CF", "#DDF1E4"][i % 4];
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.lineWidth = 5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 118, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `800 64px ${FONT}`;
        ctx.fillText("?", cx, cy - 26);
        ctx.font = `700 19px ${FONT}`;
        ctx.fillText("ใส่รายชื่อ หรือ", cx, cy + 30);
        ctx.fillText("เลือกชุดรายการ", cx, cy + 56);
        return;
      }

      const totalItems = wheelItems.length;
      const sliceWeights = weights || Array(totalItems).fill(1);
      const totalWeight = sliceWeights.reduce((a, b) => a + b, 0);
      let startAngle = currentAngle;
      const boundaries: number[] = [];

      for (let i = 0; i < totalItems; i++) {
        const sliceAngle = (sliceWeights[i] / totalWeight) * (Math.PI * 2);
        const endAngle = startAngle + sliceAngle;
        const pal = sliceColor(i, totalItems);
        const fill = options.sliceColors?.[i] || pal.fill;
        const sliceOpacity = options.sliceOpacities?.[i] ?? 1;
        const sliceBright = options.sliceBrightness?.[i] ?? 1;
        const isAura = options.auraIndex === i || options.auraIndices?.includes(i);
        boundaries.push(startAngle);

        ctx.save();
        ctx.globalAlpha = sliceOpacity;
        ctx.filter = `brightness(${sliceBright}) saturate(${isAura ? 1.35 : 1})`;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, endAngle);
        ctx.closePath();
        const g = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
        g.addColorStop(0, options.sliceColors?.[i] ? fill : pal.light);
        g.addColorStop(0.62, fill);
        g.addColorStop(1, fill);
        ctx.fillStyle = g;
        if (isAura) {
          const strength = options.auraStrength ?? 1;
          ctx.shadowColor = `rgba(255, 228, 120, ${0.95 * strength})`;
          ctx.shadowBlur = 56 * strength;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = INK;
        ctx.stroke();

        // ข้อความในช่อง: ตัวหนา ขอบหมึก อ่านได้จากหลังห้อง
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        const text = wheelItems[i];
        let fontSize = totalItems > 24 ? 15 : totalItems > 14 ? 19 : totalItems > 8 ? 24 : 28;
        if (text.length > 12) fontSize = Math.max(14, fontSize - 5);
        ctx.font = `800 ${fontSize}px ${FONT}`;
        const maxTextWidth = radius * 0.66;
        let rendered = text;
        if (ctx.measureText(rendered).width > maxTextWidth) {
          while (ctx.measureText(rendered + "…").width > maxTextWidth && rendered.length > 2) rendered = rendered.slice(0, -1);
          rendered += "…";
        }
        const textColor = options.sliceColors?.[i] ? "#FFFFFF" : pal.text;
        if (textColor === "#FFFFFF") {
          ctx.lineJoin = "round";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(43,42,51,.85)";
          ctx.strokeText(rendered, radius - 30, 1);
        }
        ctx.fillStyle = textColor;
        ctx.fillText(rendered, radius - 30, 1);
        ctx.restore();

        startAngle = endAngle;
        ctx.restore();
      }

      // ขอบในหมึก + เงาโค้งให้ดูนูน
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = 6;
      ctx.strokeStyle = INK;
      ctx.stroke();
      const sheen = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
      sheen.addColorStop(0, "rgba(255,255,255,.22)");
      sheen.addColorStop(0.45, "rgba(255,255,255,0)");
      sheen.addColorStop(1, "rgba(43,42,51,.14)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
      ctx.fillStyle = sheen;
      ctx.fill();

      // หมุดขาวที่ขอบแต่ละช่อง (เข็มดีดกับหมุดนี้)
      if (totalItems <= 40) {
        boundaries.forEach((a) => {
          const px = cx + Math.cos(a) * (radius - 11);
          const py = cy + Math.sin(a) * (radius - 11);
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = INK;
          ctx.stroke();
        });
      }

      // ดุมกลาง: ปุ่มเหลืองขอบหมึก "หมุน"
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy + 5, 56, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      const hub = ctx.createRadialGradient(cx - 14, cy - 18, 6, cx, cy, 56);
      hub.addColorStop(0, "#FFF2B8");
      hub.addColorStop(0.55, "#FFD45A");
      hub.addColorStop(1, "#F2A516");
      ctx.fillStyle = hub;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = `800 24px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("หมุน", cx, cy + 2);
      ctx.restore();

      // เข็มชี้ (สีแดง ขอบหมึก ดีดตามหมุด)
      const pointerAngles = options.pointerAngles || [-Math.PI / 2];
      pointerAngles.forEach((pAngle, idx) => {
        ctx.save();
        const pOffset = options.pointerOffsets?.[idx] ?? 0;
        const pRadius = radius + 20 + pOffset;
        ctx.translate(cx + Math.cos(pAngle) * pRadius, cy + Math.sin(pAngle) * pRadius);
        ctx.rotate(pAngle + Math.PI / 2 + (flapperDeflectionRef.current + pointerDeflection) * (Math.PI / 180));
        const pScale = options.pointerScales?.[idx] ?? 1;
        ctx.scale(pScale, pScale);
        ctx.globalAlpha = options.pointerOpacities?.[idx] ?? 1;
        // เงาแข็ง
        ctx.beginPath();
        ctx.moveTo(-24, -16 + 5);
        ctx.quadraticCurveTo(0, -34 + 5, 24, -16 + 5);
        ctx.lineTo(0, 62 + 5);
        ctx.closePath();
        ctx.fillStyle = "rgba(43,42,51,.9)";
        ctx.fill();
        // ตัวเข็ม
        ctx.beginPath();
        ctx.moveTo(-24, -16);
        ctx.quadraticCurveTo(0, -34, 24, -16);
        ctx.lineTo(0, 62);
        ctx.closePath();
        const pg = ctx.createLinearGradient(-24, 0, 24, 0);
        pg.addColorStop(0, "#F0566A");
        pg.addColorStop(1, "#C42A40");
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.lineJoin = "round";
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, -14);
        ctx.lineTo(-4, 30);
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(255,255,255,.55)";
        ctx.stroke();
        // แกน
        ctx.beginPath();
        ctx.arc(0, -10, 11, 0, Math.PI * 2);
        ctx.fillStyle = "#FFD45A";
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
      });
    },
    [items, isSpinning]
  );

  // Idle rotation loop when not spinning
  useEffect(() => {
    if (!isOpen) return;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (!isSpinning && !document.hidden && now - lastDrawTimeRef.current >= 40) {
        angleRef.current += 0.12 * dt;
        drawWheel(angleRef.current);
        lastDrawTimeRef.current = now;
      }
      idleAnimFrameRef.current = requestAnimationFrame(loop);
    };

    idleAnimFrameRef.current = requestAnimationFrame(loop);
    return () => {
      if (idleAnimFrameRef.current) cancelAnimationFrame(idleAnimFrameRef.current);
    };
  }, [isOpen, isSpinning, drawWheel]);

  // Determine which slice index is currently at pointer angle
  const getIndexAtPointer = (
    currentAngle: number,
    wheelItems: string[] = items,
    weights?: number[],
    pointerAngle = -Math.PI / 2
  ) => {
    const total = wheelItems.length;
    if (total === 0) return 0;
    const w = weights || Array(total).fill(1);
    const sum = w.reduce((a, b) => a + b, 0);
    const norm = (pointerAngle - (currentAngle % (Math.PI * 2)) + Math.PI * 4) % (Math.PI * 2);

    let accum = 0;
    for (let i = 0; i < total; i++) {
      const sliceSize = (w[i] / sum) * (Math.PI * 2);
      if (norm >= accum && norm < accum + sliceSize) return i;
      accum += sliceSize;
    }
    return 0;
  };

  // Celebration Winner Handler
  const handleWinnerCelebration = (
    winnerIndex: number,
    currentItems: string[],
    weights?: number[],
    options = {},
    customWinnerName?: string
  ) => {
    const winnerName = customWinnerName || currentItems[winnerIndex] || currentItems[0];
    setSelectedRecipient("");
    pendingAward.current = null;
    setAwardedFeedback(null);
    setWinner(winnerName);
    playSfx("reveal", 0.65);
    drawWheel(angleRef.current, currentItems, weights, 0, options);
    shake(0.85);
    setWinnerFlash((n) => n + 1);

    window.setTimeout(() => {
      setIsSpinning(false);
      setShowCelebration(true);
      stopBgm();
      playSfx("victory", 0.75);
      playSfx("cheer", 0.65);

      const colors = ["#D93348", "#1B6FE0", "#F2A516", "#168A4A", "#FFFFFF"];
      confetti({ particleCount: 140, spread: 100, startVelocity: 48, origin: { y: 0.62 }, colors, zIndex: 100030 });
      window.setTimeout(() => {
        confetti({ particleCount: 70, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors, zIndex: 100030 });
        confetti({ particleCount: 70, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors, zIndex: 100030 });
      }, 220);
    }, 750);
  };

  // 3D Wheel Flip Transition (for flip_single & flip_duel)
  const flipCanvas3D = useCallback((onHalfway: () => void, onComplete: () => void) => {
    const container = canvasContainerRef.current;
    const startTime = performance.now();
    const duration = 1800;
    playSfx("whoosh", 0.68);
    let halfwayCalled = false;

    const step = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const scaleX = Math.max(0.035, Math.abs(Math.cos(progress * Math.PI)));
      if (container) {
        container.style.transformOrigin = "center";
        container.style.transform = `scaleX(${scaleX})`;
      }
      if (progress >= 0.5 && !halfwayCalled) {
        halfwayCalled = true;
        onHalfway();
      }
      if (progress < 1) {
        spinAnimFrameRef.current = requestAnimationFrame(step);
      } else {
        if (container) container.style.transform = "";
        onComplete();
      }
    };
    spinAnimFrameRef.current = requestAnimationFrame(step);
  }, [playSfx]);

  // 24 Suspense Routines Execution
  const executeSuspenseTrick = (
    mode: string,
    targetIndex: number,
    weights: number[],
    modifiedItems: string[],
    originalItems: string[]
  ) => {
    const total = originalItems.length;
    const sliceAngle = (Math.PI * 2) / total;

    switch (mode) {
      case "inertia_overshoot_return": {
        const startAngle = angleRef.current;
        const overshootDistance = sliceAngle * (0.46 + Math.random() * 0.12);
        const startTime = performance.now();
        const duration = 3000;
        let tickPlayed = false;
        playSfx("nudge", 0.45);

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          let currentOffset: number;
          if (progress < 0.42) {
            const p1 = progress / 0.42;
            currentOffset = overshootDistance * (1 - Math.pow(1 - p1, 2.2));
            if (p1 > 0.72 && !tickPlayed) {
              tickPlayed = true;
              playSfx("tick", 0.5);
            }
          } else {
            const p2 = (progress - 0.42) / 0.58;
            const easeReturn = p2 * p2 * (3 - 2 * p2);
            currentOffset = overshootDistance * (1 - easeReturn);
          }
          angleRef.current = startAngle + currentOffset;
          flapperDeflectionRef.current =
            progress < 0.42
              ? 11 * Math.sin((progress / 0.42) * Math.PI)
              : -8 * Math.sin(((progress - 0.42) / 0.58) * Math.PI);
          drawWheel(angleRef.current, originalItems);

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            angleRef.current = startAngle;
            flapperDeflectionRef.current = 0;
            drawWheel(startAngle, originalItems);
            playSfx("pointerLock", 0.68);
            setTimeout(() => handleWinnerCelebration(targetIndex, originalItems), 850);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "single_name_takeover": {
        const targetName = originalItems[targetIndex];
        const hasSurprise = originalItems.length > 2 && Math.random() < 0.34;
        const surpriseIdx = hasSurprise ? Math.floor(Math.random() * total) : -1;
        let finalWinner = targetName;
        const morphedList = originalItems.map(() => targetName);
        if (surpriseIdx >= 0) {
          const others = originalItems.filter((m) => m !== targetName);
          finalWinner = others[Math.floor(Math.random() * others.length)] || targetName;
          morphedList[surpriseIdx] = finalWinner;
        }
        const startTime = performance.now();
        const duration = hasSurprise ? 1700 : 700;

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const auraStrength = 0.85 + Math.sin(progress * Math.PI) * 0.55;
          drawWheel(
            angleRef.current,
            morphedList,
            undefined,
            0,
            surpriseIdx >= 0
              ? {
                  auraIndex: surpriseIdx,
                  auraStrength,
                  sliceBrightness: morphedList.map((_, w) => (w === surpriseIdx ? 1.55 : 0.78 + progress * 0.22)),
                }
              : {}
          );

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            const finalIdx = surpriseIdx >= 0 ? surpriseIdx : getIndexAtPointer(angleRef.current, morphedList);
            setTimeout(() => handleWinnerCelebration(finalIdx, morphedList, undefined, {}, finalWinner), 700);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "static_blink_show": {
        const winnerIdx = Math.floor(Math.random() * total);
        const canNarrow = total > 3 && Math.random() < 0.28;
        const otherIndices = Array.from({ length: total }, (_, i) => i).filter((i) => i !== winnerIdx);
        const candidates = canNarrow
          ? otherIndices.sort(() => Math.random() - 0.5).slice(0, 3)
          : [winnerIdx, ...otherIndices.sort(() => Math.random() - 0.5).slice(0, 2)];
        const startTime = performance.now();
        const duration = 7600;
        let lastBlinkStep = -1;
        playSfx("auraChase", 0.55);

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const speed = progress < 0.58 ? 5 : progress < 0.84 ? 9 : 14;
          const blinkStep = Math.floor(progress * speed * 4);
          const isLateStage = progress > 0.62;
          const pool = isLateStage ? candidates : Array.from({ length: total }, (_, f) => f);
          const count = isLateStage ? (progress > 0.88 ? 1 : 2) : Math.max(3, Math.ceil(total * 0.42));
          const activeIndices = [...pool]
            .sort((a, b) => Math.sin((a + 1) * 91.7 + blinkStep * 17.3) - Math.sin((b + 1) * 91.7 + blinkStep * 17.3))
            .slice(0, Math.min(count, pool.length));

          if (blinkStep !== lastBlinkStep) {
            lastBlinkStep = blinkStep;
            playSfx("tick", isLateStage ? 0.42 : 0.24);
          }
          const auraStrength = 0.82 + Math.abs(Math.sin(progress * Math.PI * speed * 4)) * 0.5;

          drawWheel(angleRef.current, originalItems, undefined, 0, {
            auraIndices: activeIndices,
            auraStrength,
            sliceOpacities: originalItems.map((_, f) => (activeIndices.includes(f) ? 1 : 0.16)),
            sliceBrightness: originalItems.map((_, f) => (activeIndices.includes(f) ? 1.55 : 0.3)),
            pointerAngles: [],
          });

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            const finalOptions = {
              auraIndex: winnerIdx,
              auraStrength: 1.6,
              sliceOpacities: originalItems.map((_, v) => (v === winnerIdx ? 1 : 0.045)),
              sliceBrightness: originalItems.map((_, v) => (v === winnerIdx ? 1.9 : 0.14)),
              pointerAngles: [],
            };
            playSfx("showImpact", 0.72);
            drawWheel(angleRef.current, originalItems, undefined, 0, finalOptions);
            setTimeout(() => handleWinnerCelebration(winnerIdx, originalItems, undefined, finalOptions), 1100);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "flip_single": {
        const chosenIdx = Math.floor(Math.random() * total);
        const singleList = [originalItems[chosenIdx]];
        flipCanvas3D(
          () => drawWheel(0, singleList, undefined, 0, { pointerAngles: [] }),
          () => {
            playSfx("showImpact", 0.7);
            setTimeout(() => handleWinnerCelebration(0, singleList, undefined, { pointerAngles: [] }), 900);
          }
        );
        break;
      }

      case "flip_duel": {
        const duelIndices = Array.from({ length: total }, (_, d) => d)
          .sort(() => Math.random() - 0.5)
          .slice(0, 2);
        const duelItems = duelIndices.map((idx) => originalItems[idx]);
        const duelColors = duelIndices.map((idx) => PALETTE[idx % PALETTE.length]);

        flipCanvas3D(
          () => drawWheel(angleRef.current, duelItems, undefined, 0, { sliceColors: duelColors }),
          () => {
            const startTime = performance.now();
            const duration = 4800;
            const startAngle = angleRef.current;
            const winnerDuelIdx = Math.floor(Math.random() * 2);
            const sliceCenter = winnerDuelIdx * Math.PI + Math.PI / 2;
            const targetLanding = (-Math.PI / 2 - sliceCenter + Math.PI * 4) % (Math.PI * 2);
            const currentNorm = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            let diff = targetLanding - currentNorm;
            if (diff < 0) diff += Math.PI * 2;
            const finalAngle = startAngle + Math.PI * 6 + diff;

            const step = (now: number) => {
              const progress = Math.min((now - startTime) / duration, 1);
              const ease = 1 - Math.pow(1 - progress, 4.2);
              angleRef.current = startAngle + (finalAngle - startAngle) * ease;
              drawWheel(angleRef.current, duelItems, undefined, 0, { sliceColors: duelColors });

              if (progress < 1) {
                spinAnimFrameRef.current = requestAnimationFrame(step);
              } else {
                setTimeout(
                  () => handleWinnerCelebration(winnerDuelIdx, duelItems, undefined, { sliceColors: duelColors }),
                  900
                );
              }
            };
            spinAnimFrameRef.current = requestAnimationFrame(step);
          }
        );
        break;
      }

      case "expanding_target": {
        const curAngle = angleRef.current;
        drawWheel(curAngle, originalItems);
        setTimeout(() => {
          playSfx("slide", 0.8);
          playSfx("boing", 0.6);
          const startTime = performance.now();
          const duration = 4200;
          const maxMultiplier = Math.max(total - 1, 1) * 12;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            const currentMultiplier = 1 + (maxMultiplier - 1) * ease;
            const dynamicWeights = originalItems.map((_, idx) => (idx === targetIndex ? currentMultiplier : 1));

            if (p > 0.4) {
              flapperDeflectionRef.current = Math.sin(p * Math.PI * 5) * 10 * (1 - p * 0.5);
            }
            drawWheel(curAngle, originalItems, dynamicWeights);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(targetIndex, originalItems, dynamicWeights);
              }, 1800);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 500);
        break;
      }

      case "fake_stop_nudge": {
        drawWheel(angleRef.current, originalItems);
        setTimeout(() => {
          playSfx("boing", 0.8);
          const nudgeAngle = sliceAngle * 0.98;
          const startAngle = angleRef.current;
          const startTime = performance.now();
          const duration = 2200;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            angleRef.current = startAngle - nudgeAngle * ease;
            flapperDeflectionRef.current = -18 * Math.sin(p * Math.PI);
            drawWheel(angleRef.current, originalItems);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                const finalIdx = getIndexAtPointer(angleRef.current, originalItems);
                handleWinnerCelebration(finalIdx, originalItems);
              }, 1100);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 1300);
        break;
      }

      case "reverse_destiny": {
        setTimeout(() => {
          playSfx("rewind", 0.8);
          const rewindDistance = Math.PI * 2 * 1.5 + sliceAngle * 2;
          const startAngle = angleRef.current;
          const startTime = performance.now();
          const duration = 3400;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            angleRef.current = startAngle - rewindDistance * ease;
            flapperDeflectionRef.current = 24 * Math.sin(p * 14) * (1 - p);
            drawWheel(angleRef.current, originalItems);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
              }, 1200);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 500);
        break;
      }

      case "magnetic_trap": {
        setTimeout(() => {
          playSfx("magnet", 0.78);
          const startTime = performance.now();
          const duration = 4300;
          const startAngle = angleRef.current;
          const targetCenter = targetIndex * sliceAngle + sliceAngle / 2;
          const desiredAngle = (1.5 * Math.PI - targetCenter + Math.PI * 4) % (Math.PI * 2);
          const curNorm = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          let diff = desiredAngle - curNorm;
          if (diff > Math.PI) diff -= Math.PI * 2;
          if (diff < -Math.PI) diff += Math.PI * 2;

          const targetFinalAngle = startAngle + diff;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - p, 3);
            const wobble = Math.sin(p * Math.PI * 7) * sliceAngle * 0.34 * Math.pow(1 - p, 1.7);
            angleRef.current = startAngle + (targetFinalAngle - startAngle) * ease + wobble;
            flapperDeflectionRef.current = Math.sin(p * Math.PI * 7) * 18 * (1 - p);
            drawWheel(angleRef.current, originalItems);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => handleWinnerCelebration(targetIndex, originalItems), 1100);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 900);
        break;
      }

      case "ping_pong_bounce": {
        setTimeout(() => {
          playSfx("boing", 0.7);
          const startAngle = angleRef.current;
          const bounceDistance = sliceAngle * 0.95;
          const startTime = performance.now();
          const duration = 3600;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
            angleRef.current = startAngle - bounceDistance * ease;
            flapperDeflectionRef.current = -14 * Math.sin(p * Math.PI * 2);
            drawWheel(angleRef.current, originalItems);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
              }, 1100);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 1000);
        break;
      }

      case "slow_mo_crawl": {
        const startTime = performance.now();
        const duration = 3800;
        const startAngle = angleRef.current;
        const crawlDistance = sliceAngle * 0.6;

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const ease = progress * progress * (3 - 2 * progress);
          angleRef.current = startAngle + crawlDistance * ease;
          flapperDeflectionRef.current = Math.sin(progress * Math.PI) * 22;
          drawWheel(angleRef.current, originalItems);

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            setTimeout(() => {
              handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
            }, 1100);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "slice_swap": {
        setTimeout(() => {
          playSfx("slide", 0.7);
          const startTime = performance.now();
          const duration = 3200;
          const startAngle = angleRef.current;
          const shiftDistance = sliceAngle * 1.03;

          const step = (now: number) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const ease = progress * progress * (3 - 2 * progress);
            angleRef.current = startAngle - shiftDistance * ease;
            flapperDeflectionRef.current = -12 * Math.sin(progress * Math.PI);
            drawWheel(angleRef.current, originalItems);

            if (progress < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
              }, 1200);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 1100);
        break;
      }

      case "turbo_afterburner": {
        setTimeout(() => {
          playSfx("whoosh", 0.9);
          playSfx("kaching", 0.7);
          const startTime = performance.now();
          const duration = 3200;
          const startAngle = angleRef.current;
          const turboDistance = Math.PI * 2 * 1.2 + sliceAngle * 1.5;

          const step = (now: number) => {
            const p = Math.min((now - startTime) / duration, 1);
            const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            angleRef.current = startAngle + turboDistance * ease;
            flapperDeflectionRef.current = Math.sin(p * 18) * 16 * (1 - p);
            drawWheel(angleRef.current, originalItems);

            if (p < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
              }, 1200);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 900);
        break;
      }

      case "skip_two_names": {
        setTimeout(() => {
          playSfx("slide", 0.65);
          const startTime = performance.now();
          const duration = 4200;
          const startAngle = angleRef.current;
          const skipDistance = sliceAngle * 2.02;

          const step = (now: number) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const ease = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
            angleRef.current = startAngle - skipDistance * ease;
            flapperDeflectionRef.current = -15 * Math.sin(progress * Math.PI * 2) * (1 - progress * 0.45);
            drawWheel(angleRef.current, originalItems);

            if (progress < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(step);
            } else {
              setTimeout(() => {
                handleWinnerCelebration(getIndexAtPointer(angleRef.current, originalItems), originalItems);
              }, 1200);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(step);
        }, 1100);
        break;
      }

      case "wandering_pointer": {
        const angles = [-Math.PI / 6, Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6, Math.PI, (-5 * Math.PI) / 6];
        const targetPointerAngle = angles[Math.floor(Math.random() * angles.length)];
        const initialPointerAngle = -Math.PI / 2;
        const targetCenter = targetIndex * sliceAngle + sliceAngle / 2;
        const desiredWheelAngle = (targetPointerAngle - targetCenter + Math.PI * 4) % (Math.PI * 2);
        const currentNorm = ((angleRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        let diff = desiredWheelAngle - currentNorm;
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;

        const startAngle = angleRef.current;
        const startTime = performance.now();
        const duration = 3400;
        playSfx("pointerTravel", 0.72);

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const ease = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          const fullLoop = Math.PI * 2 * ease;
          const currentPointerAngle =
            initialPointerAngle + fullLoop + (targetPointerAngle - initialPointerAngle) * ease;

          angleRef.current = startAngle + diff * ease;
          flapperDeflectionRef.current = Math.sin(progress * Math.PI * 10) * 8 * (1 - progress);
          drawWheel(angleRef.current, originalItems, undefined, 0, { pointerAngles: [currentPointerAngle] });

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            playSfx("pointerLock", 0.76);
            setTimeout(() => {
              handleWinnerCelebration(targetIndex, originalItems, undefined, { pointerAngles: [targetPointerAngle] });
            }, 900);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "game_show_aura": {
        const winnerIdx = Math.floor(Math.random() * total);
        const startTime = performance.now();
        const duration = 4800;
        const totalPasses = total * 4 + winnerIdx;
        let lastPassIdx = -1;
        playSfx("auraChase", 0.6);

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const ease = 1 - Math.pow(1 - progress, 2.6);
          const activePassIdx = Math.min(totalPasses, Math.floor(totalPasses * ease)) % total;

          if (activePassIdx !== lastPassIdx) {
            lastPassIdx = activePassIdx;
            playSfx("tick", progress > 0.72 ? 0.5 : 0.28);
          }

          const auraStrength = 0.78 + Math.abs(Math.sin(progress * Math.PI * 22)) * 0.42;
          const backgroundOpacity = 0.16 - progress * 0.07;
          const sliceOpacities = originalItems.map((_, idx) => (idx === activePassIdx ? 1 : backgroundOpacity));
          const sliceBrightness = originalItems.map((_, idx) => (idx === activePassIdx ? 1.75 : 0.28));

          drawWheel(angleRef.current, originalItems, undefined, 0, {
            auraIndex: activePassIdx,
            auraStrength,
            sliceOpacities,
            sliceBrightness,
            pointerAngles: [-Math.PI / 2],
            pointerOpacities: [Math.max(0, 1 - progress * 2.4)],
          });

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            playSfx("showImpact", 0.68);
            const finalOptions = {
              auraIndex: winnerIdx,
              auraStrength: 1.5,
              sliceOpacities: originalItems.map((_, idx) => (idx === winnerIdx ? 1 : 0.055)),
              sliceBrightness: originalItems.map((_, idx) => (idx === winnerIdx ? 1.9 : 0.18)),
              pointerAngles: [],
            };
            drawWheel(angleRef.current, originalItems, undefined, 0, finalOptions);
            setTimeout(() => handleWinnerCelebration(winnerIdx, originalItems, undefined, finalOptions), 1150);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "final_two_elimination":
      case "middle_intruder": {
        const isMiddleIntruder = mode === "middle_intruder" && originalItems.length >= 3;
        const shuffled = [...originalItems].sort(() => Math.random() - 0.5);
        const finalists = shuffled.slice(0, 2);
        const remaining = shuffled.slice(2);
        const finalistIndices = originalItems
          .map((item, idx) => (finalists.includes(item) ? idx : -1))
          .filter((idx) => idx >= 0)
          .slice(0, 2);
        const finalistColors = finalistIndices.map((idx) => PALETTE[idx % PALETTE.length]);

        const runDuelSpin = () => {
          playSfx("finalTwo", 0.65);
          const startTime = performance.now();
          const duration = 4600;
          const startAngle = angleRef.current;
          const chosenDuelWinner = Math.floor(Math.random() * 2);
          const sliceCenter = chosenDuelWinner * Math.PI + Math.PI / 2;
          let targetLanding = (-Math.PI / 2 - sliceCenter + Math.PI * 4) % (Math.PI * 2);
          if (isMiddleIntruder) {
            targetLanding = ((3 * Math.PI) / 2) % (Math.PI * 2);
          }
          const currentNorm = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          let diff = targetLanding - currentNorm;
          if (diff < 0) diff += Math.PI * 2;
          const finalAngle = startAngle + Math.PI * 2 * 3 + diff;

          const duelStep = (now: number) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 4);
            angleRef.current = startAngle + (finalAngle - startAngle) * ease;
            flapperDeflectionRef.current = Math.sin(progress * Math.PI * 18) * 14 * (1 - progress);
            drawWheel(angleRef.current, finalists, undefined, 0, { sliceColors: finalistColors });

            if (progress < 1) {
              spinAnimFrameRef.current = requestAnimationFrame(duelStep);
            } else if (!isMiddleIntruder) {
              setTimeout(
                () => handleWinnerCelebration(chosenDuelWinner, finalists, undefined, { sliceColors: finalistColors }),
                900
              );
            } else {
              // Third name splits in!
              const intruder = remaining[Math.floor(Math.random() * remaining.length)];
              const intruderOrigIdx = originalItems.indexOf(intruder);
              const intruderColor = PALETTE[Math.max(0, intruderOrigIdx) % PALETTE.length];
              const trioItems = [...finalists, intruder];
              const trioColors = [...finalistColors, intruderColor];
              playSfx("wheelSplit", 0.78);

              const splitStart = performance.now();
              const splitDuration = 2200;

              const splitStep = (tNow: number) => {
                const tProgress = Math.min((tNow - splitStart) / splitDuration, 1);
                const tEase = 1 - Math.pow(1 - tProgress, 3.2);
                const trioWeights = [1, 1, tEase];
                const intruderSliceAngle = (2 / (2 + tEase)) * Math.PI * 2;
                angleRef.current = -Math.PI / 2 - intruderSliceAngle;

                drawWheel(angleRef.current, trioItems, trioWeights, 0, {
                  sliceColors: trioColors,
                  pointerAngles: [-Math.PI / 2],
                });

                if (tProgress < 1) {
                  spinAnimFrameRef.current = requestAnimationFrame(splitStep);
                } else {
                  playSfx("showImpact", 0.7);
                  setTimeout(() => {
                    handleWinnerCelebration(2, trioItems, [1, 1, 1], { sliceColors: trioColors, pointerAngles: [] }, intruder);
                  }, 900);
                }
              };
              spinAnimFrameRef.current = requestAnimationFrame(splitStep);
            }
          };
          spinAnimFrameRef.current = requestAnimationFrame(duelStep);
        };

        // Elimination Phase: Dim and shrink other slices down to 2
        const elimStart = performance.now();
        const elimDuration = 5200;
        playSfx("auraChase", 0.42);

        const elimStep = (now: number) => {
          const progress = Math.min((now - elimStart) / elimDuration, 1);
          const ease = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          const dynamicWeights = originalItems.map((_, idx) =>
            finalistIndices.includes(idx) ? 1 + ease * 4.6 : Math.max(0.025, 1 - ease * 0.975)
          );
          const sliceOpacities = originalItems.map((_, idx) =>
            finalistIndices.includes(idx) ? 1 : Math.max(0.035, 1 - ease * 0.965)
          );
          const sliceBrightness = originalItems.map((_, idx) =>
            finalistIndices.includes(idx) ? 1 + ease * 0.22 : Math.max(0.22, 1 - ease * 0.78)
          );

          flapperDeflectionRef.current *= 0.82;
          drawWheel(angleRef.current, originalItems, dynamicWeights, 0, {
            sliceOpacities,
            sliceBrightness,
          });

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(elimStep);
          } else {
            playSfx("finalTwo", 0.55);
            drawWheel(angleRef.current, finalists, undefined, 0, { sliceColors: finalistColors });
            setTimeout(runDuelSpin, 700);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(elimStep);
        break;
      }

      case "three_pointers": {
        const pointerAngles = [-Math.PI / 2, Math.PI / 2];
        const activePointerIdx = 1; // bottom pointer
        const startTime = performance.now();
        const duration = 3000;
        playSfx("pointerPop", 0.58);

        const step = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const ease = progress * progress * (3 - 2 * progress);
          const pointerOpacities = [1 - ease, ease];
          const pointerScales = [1 - ease * 0.18, 0.82 + ease * 0.36];

          drawWheel(angleRef.current, originalItems, undefined, 0, {
            pointerAngles,
            pointerOpacities,
            pointerScales,
          });

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            const activeAngle = pointerAngles[activePointerIdx];
            const winnerIdx = getIndexAtPointer(angleRef.current, originalItems, undefined, activeAngle);
            playSfx("pointerLock", 0.72);
            setTimeout(() => {
              handleWinnerCelebration(winnerIdx, originalItems, undefined, {
                pointerAngles: [activeAngle],
                pointerScales: [1.18],
              });
            }, 950);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      case "aura_knockout": {
        const survivorIdx = Math.floor(Math.random() * total);
        const knockoutOrder = Array.from({ length: total }, (_, i) => i)
          .filter((i) => i !== survivorIdx)
          .sort(() => Math.random() - 0.5);
        const startTime = performance.now() + 850;
        const durations = knockoutOrder.map((_, idx) => {
          const remainingCount = total - idx - 1;
          return remainingCount <= 1 ? 1800 : remainingCount === 2 ? 1450 : remainingCount === 3 ? 1100 : 650;
        });
        const totalDuration = durations.reduce((acc, d) => acc + d, 0);
        let lastKnockedOutCount = -1;
        playSfx("auraChase", 0.58);

        const step = (now: number) => {
          const elapsed = Math.max(0, now - startTime);
          const progress = Math.min(elapsed / totalDuration, 1);

          let cumulative = 0;
          let knockedOutCount = 0;
          for (const d of durations) {
            if (elapsed < cumulative + d) break;
            cumulative += d;
            knockedOutCount += 1;
          }

          if (knockedOutCount !== lastKnockedOutCount) {
            lastKnockedOutCount = knockedOutCount;
            if (knockedOutCount > 0) playSfx("sliceVanish", 0.42);
          }

          const knockedSet = new Set(knockoutOrder.slice(0, knockedOutCount));
          const aliveIndices = Array.from({ length: total }, (_, idx) => idx).filter((idx) => !knockedSet.has(idx));
          const pulseSpeed = total - knockedOutCount <= 3 ? 7 : 4;
          const auraStrength = 0.88 + Math.abs(Math.sin((elapsed / 1000) * Math.PI * pulseSpeed)) * 0.38;

          const options = {
            auraIndices: aliveIndices,
            auraStrength,
            sliceOpacities: originalItems.map((_, idx) => (knockedSet.has(idx) ? 0.045 : 1)),
            sliceBrightness: originalItems.map((_, idx) => (knockedSet.has(idx) ? 0.16 : 1.42)),
            pointerAngles: [-Math.PI / 2],
            pointerOpacities: [Math.max(0, 1 - Math.max(0, elapsed) / 950)],
          };

          drawWheel(angleRef.current, originalItems, undefined, 0, options);

          if (progress < 1) {
            spinAnimFrameRef.current = requestAnimationFrame(step);
          } else {
            const finalOptions = {
              auraIndex: survivorIdx,
              auraStrength: 1.55,
              sliceOpacities: originalItems.map((_, idx) => (idx === survivorIdx ? 1 : 0.04)),
              sliceBrightness: originalItems.map((_, idx) => (idx === survivorIdx ? 1.9 : 0.14)),
              pointerAngles: [],
            };
            playSfx("showImpact", 0.7);
            drawWheel(angleRef.current, originalItems, undefined, 0, finalOptions);
            setTimeout(() => handleWinnerCelebration(survivorIdx, originalItems, undefined, finalOptions), 1100);
          }
        };
        spinAnimFrameRef.current = requestAnimationFrame(step);
        break;
      }

      default: {
        setTimeout(() => {
          const finalIdx = getIndexAtPointer(angleRef.current, originalItems, weights);
          handleWinnerCelebration(finalIdx, originalItems, weights);
        }, 1000);
        break;
      }
    }
  };

  // Main Trigger Spin Function (Auto focus full-screen & auto random suspense trick)
  const handleSpin = useCallback(() => {
    let currentList = [...items];
    if (autoRemove && winner && currentList.includes(winner)) {
      currentList = currentList.filter((s) => s !== winner);
      setItemsText(currentList.join("\n"));
      setWinner(null);
    }

    if (currentList.length < 2 || isSpinning) return;

    // Automatically collapse sidebar so students focus 100% on the spinning wheel!
    setIsSidebarCollapsed(true);

    setIsSpinning(true);
    setWinner(null);
    setShowCelebration(false);
    setAwardedFeedback(null);

    // Pick mode (always randomize surprise tricks automatically or use chosen)
    const allModes = Object.keys(SUSPENSE_MODES).filter((m) => m !== "random");
    const mode =
      selectedSuspenseMode === "random"
        ? allModes[Math.floor(Math.random() * allModes.length)]
        : selectedSuspenseMode;
    setActiveSuspenseName(SUSPENSE_MODES[mode] || mode);

    playSfx("whoosh", 0.5);
    shake(0.35);
    startBgm();

    const count = currentList.length;
    const baseWeights = Array(count).fill(1);
    const targetIdx = Math.floor(Math.random() * count);
    const targetName = currentList[targetIdx];

    // If static_blink_show, it bypasses ordinary wheel spin and starts the game-show strobe
    if (mode === "static_blink_show") {
      executeSuspenseTrick(mode, targetIdx, baseWeights, currentList, currentList);
      return;
    }

    // Pre-spin setup for uneven_random
    const isUneven = mode === "uneven_random";
    let unevenTargetWeights = [...baseWeights];
    if (isUneven) {
      const shuffledIndices = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
      const i0 = shuffledIndices[0];
      const i1 = shuffledIndices[1] ?? (shuffledIndices[0] + 1) % count;
      const i2 = count >= 5 ? shuffledIndices[2] : -1;
      const i3 = count >= 6 ? shuffledIndices[3] : -1;
      unevenTargetWeights = Array.from({ length: count }, (_, i) =>
        i === i0 ? 3.2 : i === i1 ? 0.28 : i === i2 ? 2.2 : i === i3 ? 0.42 : 1
      );
    }

    // Calculate landing angle
    const targetSliceAngle = (Math.PI * 2) / count;
    const sliceCenter = targetIdx * targetSliceAngle + targetSliceAngle / 2;
    const targetLanding = (1.5 * Math.PI - sliceCenter + Math.PI * 4) % (Math.PI * 2);

    const fullSpins = (8 + Math.floor(Math.random() * 3)) * (Math.PI * 2);
    const startAngle = angleRef.current % (Math.PI * 2);
    const finalAngle = startAngle + fullSpins + targetLanding;

    const startTime = performance.now();
    const duration = 6800;
    const preSpinDelay = isUneven ? 1600 : 0;
    let activeWeights = [...baseWeights];
    let displayList = [...currentList];
    let lastTickAngle = startAngle;

    if (idleAnimFrameRef.current) cancelAnimationFrame(idleAnimFrameRef.current);

    const spinStep = (now: number) => {
      const elapsed = now - startTime;

      // Phase 1: Uneven weights growth before spin
      if (isUneven && elapsed < preSpinDelay) {
        const pPrep = elapsed / preSpinDelay;
        const easePrep = pPrep < 0.5 ? 4 * pPrep * pPrep * pPrep : 1 - Math.pow(-2 * pPrep + 2, 3) / 2;
        activeWeights = unevenTargetWeights.map((w) => 1 + (w - 1) * easePrep);

        if (elapsed > 200 && elapsed < 250) playSfx("slide", 0.6);
        if (elapsed > 700 && elapsed < 750) playSfx("boing", 0.5);

        drawWheel(angleRef.current, currentList, activeWeights);
        spinAnimFrameRef.current = requestAnimationFrame(spinStep);
        return;
      }

      // Phase 2: Main Wheel Spin
      const spinElapsed = elapsed - preSpinDelay;
      const progress = Math.min(spinElapsed / duration, 1);
      if (isUneven) activeWeights = [...unevenTargetWeights];

      // Deceleration curve
      const ease = 1 - Math.pow(1 - progress, 4.4);
      const brakeProgress = Math.max(0, (progress - 0.58) / 0.42);
      const brakeEffect =
        mode === "pointer_brake" && progress > 0.58
          ? Math.sin(brakeProgress * Math.PI * 3) ** 2 * (1 - progress) * 0.018
          : 0;

      const currentAngle = startAngle + (finalAngle - startAngle) * (ease - brakeEffect);
      angleRef.current = currentAngle;

      // Pointer deflection & brake vibration
      const passedSlices = Math.floor(currentAngle / targetSliceAngle) - Math.floor(lastTickAngle / targetSliceAngle);
      if (passedSlices > 0) {
        lastTickAngle = currentAngle;
        const brakeVibe =
          mode === "pointer_brake" && progress > 0.58
            ? Math.sin(brakeProgress * Math.PI * 6) * 16 * (1 - brakeProgress * 0.45)
            : 0;
        flapperDeflectionRef.current = Math.sin(progress * Math.PI * 20) * 18 * (1 - progress * 0.75) + brakeVibe;
        if (progress < 0.96) {
          playSfx("tick", Math.max(0.2, 0.45 * (1 - progress * 0.6)));
        }
        if (progress > 0.72) shake(0.07);
      } else {
        flapperDeflectionRef.current *= 0.85;
      }

      // Dynamic name morph for puppet_master
      if (mode === "puppet_master" && progress > 0.52 && progress < 0.92) {
        const morphProgress = Math.min((progress - 0.52) / 0.4, 1);
        displayList = currentList.map((item, idx) =>
          ((idx * 7) % Math.max(count, 1)) / Math.max(count, 1) < morphProgress ? targetName : item
        );
      }

      drawWheel(currentAngle, displayList, activeWeights);

      if (progress < 1) {
        spinAnimFrameRef.current = requestAnimationFrame(spinStep);
      } else {
        flapperDeflectionRef.current = 0;
        executeSuspenseTrick(mode, targetIdx, activeWeights, displayList, currentList);
      }
    };

    spinAnimFrameRef.current = requestAnimationFrame(spinStep);
  }, [
    items,
    autoRemove,
    winner,
    isSpinning,
    selectedSuspenseMode,
    playSfx,
    startBgm,
    drawWheel,
    shake,
  ]);

  // Spacebar Keyboard Shortcut to Spin (Smartboard & Teacher ergonomics)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (!isSpinning && items.length >= 2) {
          handleSpin();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSpinning, items.length, handleSpin]);

  const applyPreset = (list: string[]) => {
    const current = itemsText.trim();
    if (current && current !== list.join("\n") && !window.confirm("แทนที่รายการบนวงล้อด้วยชุดนี้?")) return;
    setItemsText(list.join("\n"));
    setWinner(null);
  };

  const handleImportStudents = () => {
    if (!students || students.length === 0) return;
    const names = students.map((s) => s.name.trim()).filter(Boolean).join("\n");
    setItemsText(names);
  };

  const toggleFullscreen = () => {
    if (!modalContainerRef.current) return;
    if (!document.fullscreenElement) {
      modalContainerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const candidates = winner ? students.filter(s => s.name.trim() === winner.trim()) : [];
  const recipient = candidates.length === 1 ? candidates[0] : candidates.find(s => s.id === selectedRecipient);
  const handleAward = async (delta: number) => {
    if (!recipient || !onAwardStudent || awardInFlight.current) return;
    const old = pendingAward.current;
    const mutationId = old?.studentId === recipient.id && old.delta === delta ? old.mutationId : crypto.randomUUID();
    pendingAward.current = { studentId: recipient.id, delta, mutationId };
    awardInFlight.current = true;
    setAwarding(true);
    try {
      const confirmed = await onAwardStudent(recipient.id, delta, "หมุนวงล้อมหัศจรรย์", mutationId);
      if (confirmed === false) throw new Error();
      pendingAward.current = null;
      setAwardedFeedback(confirmed === true ? `บันทึกแล้ว +${delta} แต้มให้ ${recipient.name}` :
        `ส่งคำขอเพิ่ม ${delta} แต้มให้ ${recipient.name}`);
      playSfx("kaching", 0.8);
    } catch {
      setAwardedFeedback("ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง");
    } finally {
      awardInFlight.current = false;
      setAwarding(false);
    }
  };

  if (!isOpen) return null;

  return (
    <ArcadeStage
      stageRef={modalContainerRef}
      embedded={embedded}
      title="วงล้อมหาสนุก"
      badge={`${Object.keys(SUSPENSE_MODES).length - 1} ท่าไม้ตาย`}
      subtitle="สุ่มเรียกตอบ แจกภารกิจ บทลงโทษสนุก ๆ หรือลำดับนำเสนอ — กด Spacebar เพื่อหมุน"
      icon={<span aria-hidden="true">🎡</span>}
      actions={
        <>
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className={stageIconBtn}
            title={isSidebarCollapsed ? "แสดงแถบแก้ไขรายชื่อ" : "ซ่อนแถบข้างเพื่อให้เด็กโฟกัสเต็มจอ"}
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">{isSidebarCollapsed ? `แก้ไขรายการ (${items.length})` : "โหมดโฟกัส"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMascotDance(!showMascotDance)}
            className={`${stageIconBtn} ${showMascotDance ? "!bg-[#FFD45A]" : ""}`}
            title="เปิด/ปิด ตัวละครเต้น 3D บนเวที"
            aria-pressed={showMascotDance}
          >
            <span aria-hidden="true">💃</span>
            <span className="hidden md:inline">ตัวละครเต้น</span>
          </button>
          <button type="button" onClick={handleToggleMute} className={stageIconBtn} title={isMuted ? "เปิดเสียง" : "ปิดเสียง"} aria-label={isMuted ? "เปิดเสียง" : "ปิดเสียง"}>
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={toggleFullscreen} className={stageIconBtn} title="ขยายเต็มจอ" aria-label="ขยายเต็มจอ">
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={handleClose} className={`${stageIconBtn} !bg-[#FBE5E8]`} title="ปิดหน้าต่าง" aria-label="ปิดวงล้อ">
            <X className="h-4 w-4" />
          </button>
        </>
      }
    >
      <div className={`grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-3 sm:p-5 ${isSidebarCollapsed ? "" : "lg:grid-cols-[minmax(0,1fr)_380px]"}`}>
        {/* ─── เวทีวงล้อ ─── */}
        <div className="relative flex flex-col items-center justify-start pt-2 lg:min-h-0 lg:justify-center lg:pt-0">
          <AnimatePresence>
            {isSpinning && activeSuspenseName && (
              <motion.div
                key={activeSuspenseName}
                initial={{ opacity: 0, y: -24, scale: 0.6, rotate: -4 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, y: -16, scale: 0.85 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className="z-10 mb-2 flex items-center gap-2 rounded-full border-[3px] border-[#2B2A33] bg-[#FFD45A] px-5 py-2 text-sm font-extrabold shadow-[0_5px_0_#2B2A33] sm:text-lg font-[family-name:var(--font-prompt)]"
              >
                <Sparkles className="h-5 w-5" />
                <span>ท่าไม้ตาย: {activeSuspenseName}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {showMascotDance && (
            <div className="absolute right-2 top-2 z-20 hidden md:block">
              <DancingMascot3D size="sm" speechText="หมุนเลยคุณครู! รอเต้นฉลองอยู่จ้า 💃✨" showSpeech={true} showControls={false} />
            </div>
          )}

          <div ref={shakeRef} className="w-full will-change-transform">
            <div
              ref={canvasContainerRef}
              className={`relative mx-auto aspect-square w-[92%] cursor-pointer drop-shadow-[0_10px_0_rgba(43,42,51,.9)] transition-[max-width] duration-500 sm:w-full ${
                isSidebarCollapsed ? "max-w-[min(74vh,760px)]" : "max-w-[min(66vh,620px)]"
              }`}
              onClick={!isSpinning ? handleSpin : undefined}
              role="button"
              tabIndex={-1}
              aria-label="วงล้อ (คลิกเพื่อหมุน)"
            >
              <canvas ref={canvasRef} width={660} height={660} className="h-full w-full touch-manipulation" />
              <AnimatePresence>
                {winnerFlash && (
                  <motion.div
                    key={winnerFlash}
                    aria-hidden="true"
                    initial={{ opacity: 0.85, scale: 0.4 }}
                    animate={{ opacity: 0, scale: 1.25 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="pointer-events-none absolute inset-[8%] rounded-full border-[10px] border-[#FFD45A]"
                  />
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSpin}
              disabled={isSpinning || items.length < 2}
              className={`${arcadeBtn.red} ${arcadeSize.xl}`}
            >
              <RotateCcw className={`h-6 w-6 ${isSpinning ? "animate-spin" : ""}`} />
              <span>{isSpinning ? "กำลังหมุน… ลุ้น!" : items.length < 2 ? "ใส่อย่างน้อย 2 รายการ" : "หมุนเลย! (Spacebar)"}</span>
            </button>
            {isSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                disabled={isSpinning}
                className={`${arcadeBtn.paper} ${arcadeSize.lg}`}
                title="เปิดแถบจัดการรายชื่อนักเรียน"
              >
                <Users className="h-5 w-5" />
                <span>แก้ไขรายการ ({items.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── แผงรายการ ─── */}
        {!isSidebarCollapsed && (
          <aside className="flex min-h-0 flex-col gap-3 rounded-[22px] border-[3px] border-[#2B2A33] bg-white p-4 shadow-[0_6px_0_#2B2A33] lg:max-h-full lg:overflow-y-auto">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-base font-extrabold font-[family-name:var(--font-prompt)]">รายการบนวงล้อ ({items.length})</span>
              {students && students.length > 0 && (
                <button type="button" onClick={handleImportStudents} className={`${arcadeBtn.yellow} min-h-10 px-3 text-sm`}>
                  ดึงจากห้องเรียน
                </button>
              )}
            </div>

            {roomControls}

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">ชุดรายการสำเร็จรูป</span>
              <div className="flex flex-wrap gap-1.5">
                {WHEEL_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.items)}
                    className="min-h-9 cursor-pointer rounded-full border-2 border-[#2B2A33] bg-[var(--wc-paper)] px-3 text-sm font-semibold hover:bg-[#FFF3CF]"
                    title={p.hint}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              value={itemsText}
              onChange={(e) => setItemsText(e.target.value)}
              placeholder="พิมพ์รายชื่อ 1 บรรทัดต่อ 1 คน..."
              rows={7}
              aria-label="รายการบนวงล้อ"
              className="w-full resize-none rounded-2xl border-2 border-[var(--wc-border)] bg-[var(--wc-paper)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--wc-primary)] focus:bg-white"
            />

            <label className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--wc-text-secondary)]">
                <Sparkles className="h-4 w-4" />
                ท่าไม้ตายลุ้นระทึก
              </span>
              <select
                value={selectedSuspenseMode}
                onChange={(e) => setSelectedSuspenseMode(e.target.value)}
                className="h-11 w-full rounded-xl border-2 border-[var(--wc-border)] bg-white px-2.5 text-sm font-semibold outline-none focus:border-[var(--wc-primary)]"
              >
                {Object.entries(SUSPENSE_MODES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--wc-text-secondary)]">
              <input type="checkbox" checked={autoRemove} onChange={(e) => setAutoRemove(e.target.checked)} className="h-5 w-5 accent-[#D93348]" />
              ลบชื่อที่ถูกสุ่มออกเมื่อหมุนรอบถัดไป (เหมาะกับลำดับนำเสนอ)
            </label>

            <button
              type="button"
              onClick={() => {
                setItemsText("");
                setWinner(null);
              }}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#F3C9D0] bg-[var(--wc-danger-soft)] text-sm font-semibold text-[var(--wc-danger)]"
            >
              <Trash2 className="h-4 w-4" />
              ล้างรายการทั้งหมด
            </button>
          </aside>
        )}
      </div>

      {/* ─── ผู้ชนะ ─── */}
      <AnimatePresence>
        {showCelebration && winner && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(43,42,51,.55)] p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.4, rotate: -6, y: 60 }}
              animate={{ scale: 1, rotate: 0, y: 0 }}
              exit={{ scale: 0.8, y: 30, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 16 }}
              role="dialog"
              aria-label="ผลการสุ่ม"
              className="relative w-full max-w-lg overflow-hidden rounded-[28px] border-4 border-[#2B2A33] bg-white p-6 text-center shadow-[0_10px_0_#2B2A33] sm:p-8"
            >
              <div aria-hidden="true" className="wc-wash -left-16 -top-16 h-48 w-64" style={{ background: "var(--wc-wash-butter)", opacity: 0.7 }} />
              <div aria-hidden="true" className="wc-wash -bottom-16 -right-16 h-48 w-64" style={{ background: "var(--wc-wash-peach)", opacity: 0.6 }} />
              <div className="relative">
                <div className="-mt-2 mb-1 flex justify-center">
                  <DancingMascot3D size="sm" speechText={`เย้! ${winner} จ้า! 💃🎉`} showSpeech={true} showControls={true} />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] px-3.5 py-1 text-sm font-extrabold font-[family-name:var(--font-prompt)]">
                  <Sparkles className="h-4 w-4" />
                  ผลการสุ่มคือ…
                </span>
                <motion.h3
                  initial={{ scale: 0.2, opacity: 0 }}
                  animate={{ scale: [0.2, 1.25, 0.95, 1], opacity: 1 }}
                  transition={{ duration: 0.7, times: [0, 0.45, 0.75, 1], delay: 0.15 }}
                  className="my-4 break-words text-4xl font-extrabold leading-tight sm:text-5xl font-[family-name:var(--font-prompt)]"
                  style={{ textShadow: "3px 3px 0 #FFD45A" }}
                >
                  {winner}
                </motion.h3>

                {onAwardStudent && candidates.length > 0 && (
                  <div className="mb-4 flex flex-col gap-2">
                    <p className="m-0 text-sm font-semibold text-[var(--wc-text-secondary)]">ให้รางวัลเข้าสมุดดาวห้องเรียน</p>
                    {candidates.length > 1 && (
                      <label className="block text-left text-sm font-semibold">
                        ชื่อซ้ำกัน เลือกนักเรียนที่จะรับแต้ม
                        <select
                          className="mt-1 h-11 w-full rounded-xl border-2 border-[var(--wc-border)] px-2"
                          value={recipient?.id ?? ""}
                          onChange={(event) => {
                            setSelectedRecipient(event.target.value);
                            setAwardedFeedback(null);
                          }}
                        >
                          <option value="">เลือกเลขที่นักเรียน</option>
                          {candidates.map((s) => (
                            <option key={s.id} value={s.id}>
                              เลขที่ {s.number ?? "—"} · {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <button type="button" disabled={!recipient || awarding} onClick={() => handleAward(1)} className={`${arcadeBtn.yellow} min-h-12 px-2 text-sm`}>
                        <Star className="h-4 w-4" />
                        +1 ดาว
                      </button>
                      <button type="button" disabled={!recipient || awarding} onClick={() => handleAward(2)} className={`${arcadeBtn.green} min-h-12 px-2 text-sm`}>
                        <CheckCircle className="h-4 w-4" />
                        +2 แต้ม
                      </button>
                      <button type="button" disabled={!recipient || awarding} onClick={() => handleAward(5)} className={`${arcadeBtn.blue} min-h-12 px-2 text-sm`}>
                        <Trophy className="h-4 w-4" />
                        +5 แต้ม
                      </button>
                    </div>
                    {awardedFeedback && <p className="m-0 mt-1 text-sm font-bold text-[var(--wc-success)]">{awardedFeedback}</p>}
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button type="button" onClick={() => setShowCelebration(false)} className={`${arcadeBtn.red} ${arcadeSize.lg} flex-1`}>
                    หมุนรอบต่อไป 🔄
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCelebration(false);
                      onClose();
                    }}
                    className={`${arcadeBtn.paper} ${arcadeSize.lg}`}
                  >
                    ปิด
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ArcadeStage>
  );
};

export default CircusWheelModal;
