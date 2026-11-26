"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence, useSpring } from "framer-motion";
import {
  Gift,
  Settings2,
  RotateCcw,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Info,
  Sparkles,
  Moon,
  Sun,
  Star,
  Gem,
  Award,
  CheckCircle,
} from "lucide-react";
import { ActivityHeader, useActivityMuted } from "./ActivityKit";
import { launchConfetti } from "@/lib/confetti";
import { playSfx, SoundLoop, SOUND_PATHS } from "./activityAudio";

// Preset Gift Packs
export const GIFT_PRESETS = {
  stars: {
    label: "⭐ คำชม & แต้มความดี",
    items: [
      "⭐ ครูชมเชยหน้าห้อง",
      "👏 ทั้งห้องปรบมือให้ 3 ครั้ง",
      "🏅 ได้ป้ายคนเก่งประจำวัน",
      "🌟 แจ็คพอต! เลือกรางวัลเองได้ 1 อย่าง",
      "👑 ซูเปอร์แจ็คพอต! เป็นผู้ช่วยครูทั้งคาบ",
      "⭐ รับแต้มสะสมพิเศษ +2 คะแนน",
      "⭐ รับแต้มสะสมพิเศษ +3 คะแนน",
      "🌟 บัตรคูณ 2 แต้มกิจกรรมวันนี้",
    ],
  },
  perks: {
    label: "🛡️ สิทธิพิเศษในห้องเรียน",
    items: [
      "🛡️ การ์ดคุ้มกันการบ้าน 1 วัน",
      "👑 สิทธิ์เลือกที่นั่งตามใจชอบ 1 วัน",
      "🎵 สิทธิ์เปิดเพลงคลอตอนทำงานกลุ่ม 1 เพลง",
      "🤝 สิทธิ์เลือกเพื่อนร่วมกลุ่มคนแรก",
      "⏱️ สิทธิ์ต่อเวลาทำงานเดี่ยว 5 นาที",
      "✨ ได้รับการแต่งตั้งเป็นหัวหน้าทีมภารกิจ",
      "🚪 สิทธิ์เก็บของเตรียมกลับบ้านก่อน 3 นาที",
      "🎁 ได้รับคำชมเชยหน้าเสาธงหรือในคาบ",
    ],
  },
  treats: {
    label: "🍫 ขนม & ของรางวัล",
    items: [
      "🍫 ขนมแสนอร่อย 1 ชิ้น",
      "🍭 อมยิ้มแฟนซี 1 ไม้",
      "🎨 สติกเกอร์สุดน่ารัก 3 ชิ้น",
      "✏️ ดินสอ/ยางลบวิเศษลายการ์ตูน",
      "🎁 สุ่มจับของรางวัลจากกล่องปริศนา",
      "🍬 ลูกอมผลไม้รสหวาน 2 เม็ด",
      "🔖 ที่คั่นหนังสือน่ารัก 1 อัน",
      "⭐ ได้สติกเกอร์ทองการันตีรางวัล 1 ดวง",
    ],
  },
  all: {
    label: "🎲 รวมทุกอย่าง (Variety Pack)",
    items: [
      "⭐ ครูชมเชยหน้าห้อง",
      "🛡️ การ์ดคุ้มกันการบ้าน 1 ครั้ง",
      "🍫 ขนมแสนอร่อย 1 ชิ้น",
      "👑 สิทธิ์เลือกที่นั่งตามใจชอบ 1 วัน",
      "🎵 สิทธิ์เปิดเพลงคลอตอนทำงานกลุ่ม",
      "🤝 สิทธิ์เลือกเพื่อนร่วมกลุ่มคนแรก",
      "🎁 ของขวัญเซอร์ไพรส์จากคุณครู!",
      "🌟 แจ็คพอต! เลือกรางวัลเองได้ 1 อย่าง",
    ],
  },
};

const STORAGE_KEY_TEXT = "th_gift_cards_text";
const STORAGE_KEY_REMAINING = "th_gift_cards_remaining";
const STORAGE_KEY_OPENED = "th_gift_cards_opened";
const STORAGE_KEY_REMOVE = "th_gift_cards_remove_opened";

const CARD_SYMBOLS = [Sparkles, Moon, Star, Gift, Sun, Gem];

interface Student {
  id: string;
  name: string;
  number?: number;
}

interface GiftCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: Student[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId: string) => Promise<boolean>;
  /** อยู่ใต้แถบเครื่องมือสุ่ม (absolute) */
  embedded?: boolean;
}

export function GiftCardModal({
  isOpen,
  onClose,
  students = [],
  onAwardStudent,
  embedded = false,
}: GiftCardModalProps) {
  const [cardsText, setCardsText] = useState("");
  const [remainingCards, setRemainingCards] = useState<string[]>([]);
  const [openedCards, setOpenedCards] = useState<string[]>([]);
  const [removeOpened, setRemoveOpened] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // States: "idle" | "drawing" | "revealed"
  const [state, setState] = useState<"idle" | "drawing" | "revealed">("idle");
  const [activeGift, setActiveGift] = useState<string | null>(null);

  // Selected student for score awarding
  const [selectedStudent, setSelectedStudent] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [awardError, setAwardError] = useState("");
  const pending = useRef<{studentId:string; mutationId:string} | null>(null);
  const busy = useRef(false);
  const [awardAwarded, setAwardAwarded] = useState(false);

  const { muted, toggleMute } = useActivityMuted("gift-card");
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // 3D Card Orbit Physics Refs
  const carouselRef = useRef<HTMLDivElement>(null);
  const rotationAngleRef = useRef(0);
  const angularVelocityRef = useRef(0);
  const buttonSpinDirRef = useRef(0);
  const isDraggingRef = useRef(false);
  const isHoveredCardRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const buttonPressTimeRef = useRef(0);

  // Perspective 3D Spring Tilt
  const tiltX = useSpring(12, { stiffness: 55, damping: 14 });
  const tiltY = useSpring(0, { stiffness: 55, damping: 14 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    tiltX.set(12 - ny * 10);
    tiltY.set(nx * 12);
  };

  const handleMouseLeave = () => {
    tiltX.set(12);
    tiltY.set(0);
  };

  const updateCarouselTransform = () => {
    if (carouselRef.current) {
      carouselRef.current.style.transform = `rotateY(${rotationAngleRef.current}deg)`;
    }
  };

  // Sound Engine
  const bgMusicRef = useRef<SoundLoop | null>(null);

  useEffect(() => {
    if (!isOpen) {
      bgMusicRef.current?.stop(200);
      return;
    }
    if (!bgMusicRef.current) {
      bgMusicRef.current = new SoundLoop(SOUND_PATHS.giftMusic, 0.25);
    }
    if (muted) {
      bgMusicRef.current.pause(150);
    } else {
      bgMusicRef.current.play(600);
    }
  }, [isOpen, muted]);

  useEffect(() => {
    return () => {
      bgMusicRef.current?.dispose();
      bgMusicRef.current = null;
    };
  }, []);

  // Animation Frame Loop for 3D Orbit Carousel
  useEffect(() => {
    if (!isOpen) return;

    let animId = 0;
    let lastTime = performance.now();
    const autoSpinSpeed = 9; // deg/sec idle drift
    const buttonSpinSpeed = 180; // deg/sec when holding buttons

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!isDraggingRef.current) {
        // Inertia decay
        if (angularVelocityRef.current !== 0) {
          rotationAngleRef.current += angularVelocityRef.current * dt;
          angularVelocityRef.current *= Math.pow(0.95, dt * 60);
          if (Math.abs(angularVelocityRef.current) < 3) {
            angularVelocityRef.current = 0;
          }
        }

        // Button continuous spin
        if (buttonSpinDirRef.current !== 0) {
          rotationAngleRef.current += buttonSpinDirRef.current * buttonSpinSpeed * dt;
        } else if (angularVelocityRef.current === 0 && !isHoveredCardRef.current) {
          // Slow passive orbit drift
          rotationAngleRef.current += autoSpinSpeed * dt;
        }
      }

      updateCarouselTransform();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [isOpen]);

  // Pointer Drag Handler (Mouse / Touch)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (state !== "idle") return;
    isDraggingRef.current = true;
    dragDistanceRef.current = 0;
    angularVelocityRef.current = 0;

    let startX = e.clientX;
    let lastT = performance.now();
    const speedFactor = 0.5;

    const onPointerMove = (moveEv: PointerEvent) => {
      const nowT = performance.now();
      const deltaX = moveEv.clientX - startX;
      const stepDt = Math.max((nowT - lastT) / 1000, 0.001);

      startX = moveEv.clientX;
      lastT = nowT;
      dragDistanceRef.current += Math.abs(deltaX);

      rotationAngleRef.current += deltaX * speedFactor;
      angularVelocityRef.current =
        angularVelocityRef.current * 0.7 + ((deltaX * speedFactor) / stepDt) * 0.3;

      updateCarouselTransform();
    };

    const onPointerUp = () => {
      isDraggingRef.current = false;
      angularVelocityRef.current = Math.max(-900, Math.min(900, angularVelocityRef.current));
      if (dragDistanceRef.current <= 8) {
        angularVelocityRef.current = 0;
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleButtonSpinStart = (dir: number) => {
    buttonPressTimeRef.current = performance.now();
    buttonSpinDirRef.current = dir;
    angularVelocityRef.current = 0;
  };

  const handleButtonSpinEnd = (dir: number) => {
    if (buttonSpinDirRef.current !== 0) {
      buttonSpinDirRef.current = 0;
      if (performance.now() - buttonPressTimeRef.current < 220) {
        // Quick flick impulse
        angularVelocityRef.current = dir * 340;
      }
    }
  };

  // Load Saved Data
  useEffect(() => {
    if (!isOpen) return;

    try {
      const savedText = localStorage.getItem(STORAGE_KEY_TEXT);
      const savedRem = localStorage.getItem(STORAGE_KEY_REMAINING);
      const savedOpn = localStorage.getItem(STORAGE_KEY_OPENED);
      const savedRemToggle = localStorage.getItem(STORAGE_KEY_REMOVE);

      if (savedText && savedText.trim()) {
        setCardsText(savedText);
        setRemainingCards(savedRem ? JSON.parse(savedRem) : savedText.split("\n").filter(Boolean));
        setOpenedCards(savedOpn ? JSON.parse(savedOpn) : []);
      } else {
        // Default to All Variety pack
        const defaultPack = GIFT_PRESETS.all.items;
        const text = defaultPack.join("\n");
        setCardsText(text);
        setRemainingCards(defaultPack);
        setOpenedCards([]);
        localStorage.setItem(STORAGE_KEY_TEXT, text);
        localStorage.setItem(STORAGE_KEY_REMAINING, JSON.stringify(defaultPack));
        localStorage.setItem(STORAGE_KEY_OPENED, JSON.stringify([]));
      }

      setRemoveOpened(savedRemToggle !== "0");
    } catch {}

    setState("idle");
    setActiveGift(null);
    setSelectedStudent("");
    setAwardAwarded(false);
  }, [isOpen]);

  const saveStorage = useCallback((rem: string[], opn: string[]) => {
    try {
      localStorage.setItem(STORAGE_KEY_REMAINING, JSON.stringify(rem));
      localStorage.setItem(STORAGE_KEY_OPENED, JSON.stringify(opn));
    } catch {}
  }, []);

  const handleCardClick = () => {
    if (state !== "idle" || remainingCards.length === 0 || dragDistanceRef.current > 8) return;

    // Pick random gift from remaining deck
    const picked = remainingCards[Math.floor(Math.random() * remainingCards.length)];
    setActiveGift(picked);
    setState("drawing");
    setAwardAwarded(false);
    setSelectedStudent("");
    setAwardError("");
    pending.current = null;

    if (!mutedRef.current) {
      playSfx(SOUND_PATHS.charge, 0.7);
    }
  };

  const handleSpinAnimationComplete = () => {
    if (state === "drawing") {
      setState("revealed");
      if (!mutedRef.current) {
        playSfx(SOUND_PATHS.reveal, 0.85);
      }
      launchConfetti();
      setTimeout(() => {
        launchConfetti();
      }, 350);
    }
  };

  const handleNextCard = () => {
    if (activeGift && removeOpened) {
      const idx = remainingCards.indexOf(activeGift);
      const nextRemaining =
        idx >= 0
          ? [...remainingCards.slice(0, idx), ...remainingCards.slice(idx + 1)]
          : remainingCards;
      const nextOpened = [...openedCards, activeGift];
      setRemainingCards(nextRemaining);
      setOpenedCards(nextOpened);
      saveStorage(nextRemaining, nextOpened);
    }
    setActiveGift(null);
    setState("idle");
    setAwardAwarded(false);
  };

  const handleResetCards = () => {
    const all = (localStorage.getItem(STORAGE_KEY_TEXT) || cardsText)
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);
    setRemainingCards(all);
    setOpenedCards([]);
    saveStorage(all, []);
    setState("idle");
    setActiveGift(null);
    if (!mutedRef.current) playSfx(SOUND_PATHS.beep, 0.7);
  };

  const handleSaveSettings = () => {
    const list = cardsText
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);
    if (list.length === 0) return;

    localStorage.setItem(STORAGE_KEY_TEXT, cardsText);
    localStorage.setItem(STORAGE_KEY_REMOVE, removeOpened ? "1" : "0");
    setRemainingCards(list);
    setOpenedCards([]);
    saveStorage(list, []);
    setShowSettings(false);
    setState("idle");
    setActiveGift(null);
  };

  const applyPreset = (presetKey: keyof typeof GIFT_PRESETS) => {
    const items = GIFT_PRESETS[presetKey].items;
    setCardsText(items.join("\n"));
  };

  const handleGiveStudentPoints = async (stars: number) => {
    if (!onAwardStudent || busy.current || awardAwarded || !students.some(s => s.id === selectedStudent)) return;
    const mutationId = pending.current?.studentId === selectedStudent ? pending.current.mutationId : crypto.randomUUID();
    pending.current = { studentId: selectedStudent, mutationId };
    busy.current = true;
    setSaving(true);
    try {
      if (!await onAwardStudent(selectedStudent, stars, `รางวัลการ์ดของขวัญ: ${activeGift || "ของขวัญ"}`, mutationId)) throw new Error();
      setAwardError("");
      setAwardAwarded(true);
      if (!mutedRef.current) playSfx(SOUND_PATHS.celebration, 0.8);
      launchConfetti();
    } catch {
      setAwardError("ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // Background Twinkling Stars
  const backgroundStars = useMemo(
    () =>
      Array.from({ length: 46 }).map((_, r) => ({
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: 1.5 + Math.random() * 2.5,
        delay: Math.random() * 4,
        duration: 2 + Math.random() * 3.5,
        key: r,
      })),
    []
  );

  // Cards on Carousel Ring (up to 12 visible at a time)
  const visibleCardCount = Math.min(remainingCards.length, 12);
  const carouselCards = useMemo(
    () =>
      Array.from({ length: visibleCardCount }).map((_, r) => ({
        angle: (360 / visibleCardCount) * r,
        SymbolIcon: CARD_SYMBOLS[r % CARD_SYMBOLS.length],
        bobDelay: (r % 2) * 1.75,
        key: `card-${visibleCardCount}-${r}`,
      })),
    [visibleCardCount]
  );

  if (!isOpen) return null;

  return (
    <div className={`${embedded ? "absolute inset-0 z-10" : "fixed inset-0 z-[99999]"} flex flex-col p-0 overflow-hidden font-thai bg-[var(--wc-paper)] text-[#2B2A33] select-none`}>
      <style>{`
        @keyframes gift-twinkle { 0%, 100% { opacity: 0.15; transform: scale(0.8); } 50% { opacity: 1; transform: scale(1.2); } }
        @keyframes gift-bob { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }
        @keyframes gift-glow-pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.9; } }
      `}</style>

      {/* Atmospheric Background Gradients */}
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,#FFFDF5_0%,rgba(255,253,245,0)_60%)]" />
      <div
        aria-hidden="true" className="absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-[var(--wc-wash-lilac)] opacity-70 blur-[60px]"
        style={{ animation: "gift-glow-pulse 5s ease-in-out infinite" }}
      />
      <div
        aria-hidden="true" className="absolute top-1/3 -right-16 h-80 w-80 rounded-full bg-[var(--wc-wash-peach)] opacity-60 blur-[70px]"
        style={{ animation: "gift-glow-pulse 7s ease-in-out infinite 1.5s" }}
      />
      <div
        aria-hidden="true" className="absolute bottom-0 -left-20 h-72 w-72 rounded-full bg-[var(--wc-wash-blue)] opacity-60 blur-[60px]"
        style={{ animation: "gift-glow-pulse 6s ease-in-out infinite 0.8s" }}
      />

      {/* Twinkling Starlight Particles */}
      <div className="absolute inset-0 pointer-events-none">
        {backgroundStars.map((t) => (
          <div
            key={t.key}
            className="absolute rounded-full bg-[#F2A516]"
            style={{
              left: `${t.left}%`,
              top: `${t.top}%`,
              width: t.size,
              height: t.size,
              boxShadow: "0 0 0 1px rgba(43,42,51,.35)",
              animation: `gift-twinkle ${t.duration}s ease-in-out infinite ${t.delay}s`,
            }}
          />
        ))}
      </div>

      {/* Activity Header */}
      <ActivityHeader
        tone="light"
        accent="mystic"
        icon={Gift}
        title="การ์ดปริศนา"
        muted={muted}
        onToggleMute={toggleMute}
        onClose={() => {
          if (state !== "drawing" && !busy.current) onClose();
        }}
        closeDisabled={state === "drawing"}
        endActions={
          <div className="flex items-center gap-2">
            {openedCards.length > 0 && remainingCards.length > 0 && (
              <button
                type="button"
                onClick={handleResetCards}
                disabled={state === "drawing"}
                title={`คืนการ์ดที่เปิดแล้ว (${openedCards.length}) กลับเข้ากอง`}
                className="flex h-11 sm:h-12 items-center gap-1.5 px-3.5 rounded-full border border-amber-300/30 bg-[#FFF3CF] text-[#57525F] text-xs font-bold backdrop-blur-md hover:bg-[#FFF3CF] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="hidden sm:inline">รวบการ์ด</span> ({openedCards.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              disabled={state === "drawing"}
              title="แก้รายการรางวัล"
              className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#2B2A33]/20 bg-white text-[#57525F] backdrop-blur-md hover:bg-white hover:text-[#2B2A33] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
            >
              <Settings2 className="h-5 w-5" />
            </button>
          </div>
        }
      />

      {/* Main 3D Orbit Carousel Stage */}
      <div className="relative z-10 flex-1 flex items-center justify-center overflow-hidden pt-16">
        {remainingCards.length > 0 ? (
          <div
            className="relative h-[min(68dvh,84vw,720px)] w-[min(84dvh,94vw,920px)] shrink-0 select-none cursor-grab active:cursor-grabbing"
            style={{ perspective: "1300px", touchAction: "pan-y" }}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onPointerDown={handlePointerDown}
          >
            {/* Instruction Bar at Bottom */}
            <div className="absolute inset-x-0 -bottom-2 flex flex-col items-center pointer-events-none z-10">
              <p className="text-sm sm:text-base font-bold text-[#2B2A33] font-[family-name:var(--font-prompt)]">
                แตะการ์ดที่ดวงดาวเรียกหาเจ้า หรือหมุนเลือกการ์ดใบที่ใช่
              </p>
              <p className="text-xs text-[#57525F] font-semibold mt-0.5">
                ลากซ้าย–ขวา หรือแตะลูกศรด้านข้างเพื่อหมุนวงแหวน 3 มิติ
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded-full bg-[#FFF3CF] border border-amber-300/40 px-3 py-0.5 text-xs text-[#57525F] font-bold shadow-xs">
                  เหลือของขวัญ {remainingCards.length} ชิ้น
                </span>
                {openedCards.length > 0 && (
                  <span className="rounded-full bg-purple-500/20 border border-purple-400/30 px-3 py-0.5 text-xs text-[#57525F] font-semibold">
                    เปิดไปแล้ว {openedCards.length} ชิ้น
                  </span>
                )}
              </div>
            </div>

            {/* Left Button to Spin */}
            <button
              type="button"
              aria-label="หมุนไปทางซ้าย"
              disabled={state !== "idle"}
              onPointerDown={(e) => {
                e.stopPropagation();
                handleButtonSpinStart(-1);
              }}
              onPointerUp={() => handleButtonSpinEnd(-1)}
              onPointerLeave={() => handleButtonSpinEnd(-1)}
              onPointerCancel={() => handleButtonSpinEnd(-1)}
              className="absolute left-0 sm:-left-4 top-1/2 -translate-y-1/2 z-20 h-12 w-12 rounded-full flex items-center justify-center text-[#57525F] bg-white/[0.08] border border-amber-200/30 backdrop-blur-md shadow-[0_6px_0_#2B2A33] hover:bg-white hover:border-amber-200/60 hover:shadow-[0_6px_0_#2B2A33] active:scale-90 transition-all disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>

            {/* Right Button to Spin */}
            <button
              type="button"
              aria-label="หมุนไปทางขวา"
              disabled={state !== "idle"}
              onPointerDown={(e) => {
                e.stopPropagation();
                handleButtonSpinStart(1);
              }}
              onPointerUp={() => handleButtonSpinEnd(1)}
              onPointerLeave={() => handleButtonSpinEnd(1)}
              onPointerCancel={() => handleButtonSpinEnd(1)}
              className="absolute right-0 sm:-right-4 top-1/2 -translate-y-1/2 z-20 h-12 w-12 rounded-full flex items-center justify-center text-[#57525F] bg-white/[0.08] border border-amber-200/30 backdrop-blur-md shadow-[0_6px_0_#2B2A33] hover:bg-white hover:border-amber-200/60 hover:shadow-[0_6px_0_#2B2A33] active:scale-90 transition-all disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-7 w-7" />
            </button>

            {/* 3D Orbit Cylinder */}
            <motion.div
              className="absolute inset-0"
              style={{ rotateX: tiltX, rotateY: tiltY, transformStyle: "preserve-3d" }}
            >
              <div
                ref={carouselRef}
                className="absolute inset-0"
                style={{ transformStyle: "preserve-3d" }}
              >
                {carouselCards.map((c) => (
                  <div
                    key={c.key}
                    className="absolute left-1/2 top-1/2 h-0 w-0"
                    style={{
                      transform: `rotateY(${c.angle}deg) translateZ(calc(min(68dvh, 84vw, 720px) / 2 - 40px))`,
                      transformStyle: "preserve-3d",
                    }}
                  >
                    <div
                      style={{
                        animation: `gift-bob 3.5s ease-in-out infinite ${c.bobDelay}s`,
                        transformStyle: "preserve-3d",
                      }}
                    >
                      <button
                        type="button"
                        aria-label="เปิดการ์ดของขวัญ"
                        onClick={handleCardClick}
                        onMouseEnter={() => {
                          isHoveredCardRef.current = true;
                          if (!mutedRef.current) playSfx(SOUND_PATHS.hover, 0.25);
                        }}
                        onMouseLeave={() => {
                          isHoveredCardRef.current = false;
                        }}
                        disabled={state !== "idle"}
                        className="group relative block -translate-x-1/2 -translate-y-1/2 cursor-pointer disabled:cursor-default focus:outline-none"
                        style={{ transformStyle: "preserve-3d" }}
                      >
                        <div
                          className="relative transition-transform duration-300 group-hover:[transform:translateZ(56px)_scale(1.1)]"
                          style={{ transformStyle: "preserve-3d" }}
                        >
                          {/* Aura Echo layers on hover */}
                          <div
                            className="absolute inset-0 rounded-2xl border border-purple-300/40 bg-gradient-to-b from-indigo-900 to-purple-950 opacity-0 group-hover:opacity-80 transition-all duration-300 origin-bottom group-hover:-rotate-[14deg] group-hover:-translate-x-2 shadow-[0_6px_0_#2B2A33]"
                            style={{ transform: "translateZ(-6px)" }}
                          />
                          <div
                            className="absolute inset-0 rounded-2xl border border-purple-300/40 bg-gradient-to-b from-indigo-900 to-purple-950 opacity-0 group-hover:opacity-80 transition-all duration-300 origin-bottom group-hover:rotate-[14deg] group-hover:translate-x-2 shadow-[0_6px_0_#2B2A33]"
                            style={{ transform: "translateZ(-12px)" }}
                          />

                          {/* Front of Card */}
                          <div className="relative h-36 w-24 sm:h-44 sm:w-32 xl:h-52 xl:w-40 rounded-2xl border-2 border-amber-200/60 bg-gradient-to-b from-indigo-950 via-purple-900 to-indigo-950 shadow-[0_0_18px_rgba(168,85,247,0.5),inset_0_0_24px_rgba(88,28,135,0.8)] transition-all duration-300 group-hover:shadow-[0_0_45px_rgba(251,191,36,0.8),inset_0_0_24px_rgba(126,34,206,0.9)] group-hover:border-amber-300 overflow-hidden [backface-visibility:hidden]">
                            {/* Inner border */}
                            <div className="absolute inset-[6px] rounded-xl border border-purple-300/30 group-hover:border-amber-200/60 transition-colors pointer-events-none" />

                            {/* Center Mystical Emblem */}
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                              <span className="flex items-center gap-1 text-[#FFD45A]">
                                <Sparkles className="w-2.5 h-2.5 fill-current" />
                                <Sparkles className="w-2.5 h-2.5 fill-current" />
                                <Sparkles className="w-2.5 h-2.5 fill-current" />
                              </span>
                              <span className="text-3xl sm:text-4xl text-[#FFD45A] drop-shadow-[0_6px_0_#2B2A33] transition-transform duration-300 group-hover:scale-110">
                                <c.SymbolIcon className="h-8 w-8 sm:h-10 sm:w-10" />
                              </span>
                              <span className="text-[10px] sm:text-xs font-bold tracking-widest text-[#FFD45A] uppercase">
                                Mystery
                              </span>
                            </div>

                            {/* Diagonal Sheen Sweep */}
                            <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out pointer-events-none" />
                          </div>

                          {/* Back of Card (Darkened backface) */}
                          <div className="absolute inset-0 rounded-2xl border-2 border-purple-400/30 bg-gradient-to-b from-indigo-950 via-purple-950 to-indigo-950 overflow-hidden [backface-visibility:hidden] [transform:rotateY(180deg)] brightness-[0.4]">
                            <div className="absolute inset-[6px] rounded-xl border border-purple-300/20" />
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                              <c.SymbolIcon className="h-8 w-8 text-[#57525F]" />
                            </div>
                          </div>
                        </div>

                        {/* Glow halo */}
                        <div className="absolute -inset-4 rounded-3xl bg-fuchsia-400/0 group-hover:bg-fuchsia-400/20 blur-xl transition-all duration-300 -z-10" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        ) : (
          /* Empty Deck State */
          <div className="text-center px-8 max-w-md">
            <Gift
              className="mx-auto mb-4 h-20 w-20 text-fuchsia-400 drop-shadow-[0_6px_0_#2B2A33]"
              style={{ animation: "gift-bob 3s ease-in-out infinite" }}
            />
            <h3 className="text-2xl font-extrabold text-[#2B2A33] font-[family-name:var(--font-prompt)] mb-2">
              {openedCards.length > 0 ? "เปิดการ์ดครบทุกใบแล้ว!" : "กองนี้ยังไม่มีการ์ด"}
            </h3>
            <p className="text-sm font-semibold text-[#57525F] mb-6 leading-relaxed">
              {openedCards.length > 0
                ? "คุณครูสามารถกดคืนการ์ดทั้งหมดเข้ากองเพื่อเล่นต่อ หรือเลือกชุดรางวัลใหม่ได้เลยครับ"
                : "แตะปุ่มด้านล่างเพื่อเลือกชุดรางวัลสำเร็จรูปหรือพิมพ์รายการของขวัญของคุณครู"}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              {openedCards.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetCards}
                  className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-amber-950 font-bold flex items-center justify-center gap-2 shadow-[0_6px_0_#2B2A33] transition-all active:scale-95"
                >
                  <RotateCcw className="h-5 w-5" /> คืนการ์ดทั้งหมดเข้ากอง
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:from-purple-600 hover:to-fuchsia-600 text-[#2B2A33] font-bold flex items-center justify-center gap-2 shadow-[0_6px_0_#2B2A33] transition-all active:scale-95"
              >
                <Wand2 className="h-5 w-5" /> ตั้งค่าชุดของขวัญ
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3D Spin & Reveal Modal Overlay */}
      <AnimatePresence>
        {(state === "drawing" || state === "revealed") && activeGift && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-white backdrop-blur-md p-4"
          >
            <div className="flex flex-col items-center max-w-lg w-full" style={{ perspective: "1400px" }}>
              {/* Backlight Aura Glow */}
              {state === "revealed" && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div
                    className="h-96 w-96 rounded-full bg-amber-300/25 blur-3xl"
                    style={{ animation: "gift-glow-pulse 2.5s ease-in-out infinite" }}
                  />
                </div>
              )}

              {/* 3D Card Animation */}
              <motion.div
                initial={{ scale: 0.55, opacity: 0.6 }}
                animate={
                  state === "drawing"
                    ? {
                        scale: [0.55, 0.8, 1, 1.12, 1.15, 1.18],
                        opacity: 1,
                        filter: [
                          "drop-shadow(0 0 12px rgba(168,85,247,0.5))",
                          "drop-shadow(0 0 20px rgba(192,132,252,0.6))",
                          "drop-shadow(0 0 32px rgba(232,121,249,0.75))",
                          "drop-shadow(0 0 46px rgba(251,191,36,0.85))",
                          "drop-shadow(0 0 60px rgba(253,230,138,0.95))",
                          "drop-shadow(0 0 45px rgba(251,191,36,0.8))",
                        ],
                      }
                    : {
                        scale: 1.15,
                        opacity: 1,
                        filter: "drop-shadow(0 0 45px rgba(251,191,36,0.8))",
                      }
                }
                transition={
                  state === "drawing"
                    ? {
                        duration: 3.2,
                        times: [0, 0.14, 0.34, 0.6, 0.86, 1],
                        ease: ["easeIn", "easeIn", "linear", "linear", "easeOut"],
                      }
                    : { duration: 0.2 }
                }
                style={{ perspective: 1400 }}
                className="relative"
              >
                {/* 3D Card Flipping Cylinder */}
                <motion.div
                  initial={{ rotateY: 0 }}
                  animate={state === "drawing" ? { rotateY: [0, 180, 720, 1800, 2880, 3060] } : { rotateY: 3060 }}
                  transition={
                    state === "drawing"
                      ? {
                          duration: 3.2,
                          times: [0, 0.14, 0.34, 0.6, 0.86, 1],
                          ease: ["easeIn", "easeIn", "linear", "linear", "easeOut"],
                        }
                      : { duration: 0.2 }
                  }
                  onAnimationComplete={handleSpinAnimationComplete}
                  style={{ transformStyle: "preserve-3d" }}
                  className="relative h-80 w-56 sm:h-[420px] sm:w-[290px]"
                >
                  {/* Front Side of Mystery Card */}
                  <div className="absolute inset-0 rounded-3xl border-2 border-amber-300/80 bg-gradient-to-b from-indigo-950 via-purple-900 to-indigo-950 flex flex-col items-center justify-center gap-3 [backface-visibility:hidden] shadow-2xl">
                    <div className="absolute inset-[8px] rounded-2xl border border-amber-200/50" />
                    <Sparkles className="w-8 h-8 text-[#FFD45A]" />
                    <Gift className="h-20 w-20 text-[#FFD45A] drop-shadow-[0_6px_0_#2B2A33] animate-bounce" />
                    <span className="text-xs font-bold uppercase tracking-widest text-[#FFD45A]">
                      Unlocking Gift...
                    </span>
                  </div>

                  {/* Back Side (Revealed Prize) */}
                  <div className="absolute inset-0 rounded-3xl border-2 border-amber-300/90 bg-gradient-to-b from-[#2a1458] via-[#3b0764] to-[#1e1b4b] shadow-[inset_0_0_40px_rgba(147,51,234,0.35)] overflow-hidden [backface-visibility:hidden] [transform:rotateY(180deg)] flex flex-col items-center justify-center text-center p-6">
                    <div className="absolute inset-[8px] rounded-2xl border border-amber-200/40 pointer-events-none" />

                    {state === "drawing" ? (
                      <div className="text-7xl font-bold text-[#57525F] drop-shadow-[0_6px_0_#2B2A33] animate-pulse">
                        ?
                      </div>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.45 }}
                        className="flex flex-col items-center max-w-full"
                      >
                        <span className="text-[11px] sm:text-xs font-bold tracking-[0.2em] text-[#A84E2A] uppercase mb-3">
                          ✨ รางวัลของคุณคือ ✨
                        </span>
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/20 to-pink-500/20 border border-amber-300/40 flex items-center justify-center mb-4 shadow-inner">
                          <Gift className="h-9 w-9 text-[#A84E2A] drop-shadow-[0_6px_0_#2B2A33]" />
                        </div>
                        <p
                          className={`font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-200 leading-snug drop-shadow-md break-words max-w-full px-2 ${
                            activeGift.length > 50
                              ? "text-base sm:text-lg"
                              : activeGift.length > 25
                              ? "text-lg sm:text-xl"
                              : "text-2xl sm:text-3xl"
                          }`}
                        >
                          {activeGift}
                        </p>
                        <p className="text-xs text-[#57525F] font-semibold mt-3">
                          ดวงดาวมอบของขวัญชิ้นนี้ให้เธอแล้ว!
                        </p>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              </motion.div>

              {/* Action Buttons & Student Awarding */}
              {state === "revealed" && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="mt-8 flex flex-col items-center gap-3 w-full max-w-sm"
                >
                  {/* Classroom Score Awarding (if students exist) */}
                  {students.length > 0 && onAwardStudent && (
                    <div className="w-full bg-white border border-[#2B2A33]/20 rounded-2xl p-3 flex flex-col gap-2 backdrop-blur-md">
                      <div className="flex items-center justify-between text-xs font-bold text-[#57525F]">
                        <span className="flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-[#A84E2A]" /> มอบรางวัลให้นักเรียน:
                        </span>
                        {awardAwarded && (
                          <span className="text-[#276F4B] flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5" /> บันทึกแล้ว!
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedStudent}
                          onChange={(e) => setSelectedStudent(e.target.value)}
                          aria-label="นักเรียนที่จะรับดาว"
                          disabled={awardAwarded || saving}
                          className="flex-1 bg-white border border-[#2B2A33]/20 rounded-xl px-3 py-1.5 text-xs text-[#2B2A33] font-medium focus:outline-none focus:border-amber-400"
                        >
                          <option value="">เลือกนักเรียน</option>
                          {students.map((st) => (
                            <option key={st.id} value={st.id} className="bg-white text-[#2B2A33]">
                              {st.number ? `${st.number}. ` : ""}
                              {st.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleGiveStudentPoints(2)}
                          disabled={saving || awardAwarded || !selectedStudent}
                          className="h-8 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-amber-950 font-bold text-xs flex items-center gap-1 transition-all active:scale-95"
                        >
                          +2 ดาว ⭐
                        </button>
                      </div>
                    </div>
                  )}

                  {awardError && <p role="alert">{awardError}</p>}
                  <button
                    type="button" disabled={saving}
                    onClick={handleNextCard}
                    className="w-full h-12 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-amber-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_6px_0_#2B2A33] transition-all active:scale-95 cursor-pointer"
                  >
                    <Gift className="h-4 w-4" />
                    {removeOpened ? "รับรางวัลและไปใบถัดไป" : "ใบถัดไป"}
                  </button>

                  {removeOpened && (
                    <p className="text-[11px] text-[#57525F] font-semibold">
                      จะนำใบนี้ออกจากกอง (คงเหลือ {remainingCards.length - 1} ใบ)
                    </p>
                  )}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 overflow-y-auto bg-white backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="w-full max-w-xl bg-white border-4 border-[#2B2A33] rounded-3xl p-6 sm:p-8 shadow-[0_10px_0_#2B2A33] text-[#2B2A33] space-y-6"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#A84E2A] flex items-center gap-2">
                    <Settings2 className="w-6 h-6 text-[#A84E2A]" /> แก้รายการรางวัล
                  </h3>
                  <p className="text-xs text-[#57525F] mt-1">
                    เลือกชุดของขวัญสำเร็จรูป หรือพิมพ์รายการที่คุณครูต้องการด้วยตนเอง
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="w-8 h-8 rounded-full bg-white hover:bg-white flex items-center justify-center text-[#2B2A33]/70 hover:text-[#2B2A33] transition-colors"
                >
                  ✕
                </button>
              </div>

              {/* Presets Row */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#57525F]">ชุดของขวัญสำเร็จรูป:</span>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(GIFT_PRESETS) as Array<keyof typeof GIFT_PRESETS>).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => applyPreset(k)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-purple-600/30 border border-purple-500/20 text-xs font-bold text-left transition-all hover:border-purple-400/50 flex items-center justify-between"
                    >
                      <span>{GIFT_PRESETS[k].label}</span>
                      <span className="text-[10px] text-[#A84E2A] font-normal">
                        ({GIFT_PRESETS[k].items.length} ใบ)
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Textarea */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#57525F]">
                    รายการของขวัญ (1 บรรทัด = การ์ด 1 ใบ):
                  </span>
                  <span className="text-xs font-bold text-[#A84E2A] bg-[#FFF3CF] border border-amber-300/30 px-2.5 py-0.5 rounded-full">
                    {cardsText.split("\n").filter((t) => t.trim()).length} ใบ
                  </span>
                </div>
                <textarea
                  value={cardsText}
                  onChange={(e) => setCardsText(e.target.value)}
                  rows={6}
                  placeholder={`ขนมโดนัท 1 ชิ้น\nสติกเกอร์สุดน่ารัก\nแต้มพิเศษ +5 คะแนน\nได้ขอเพลง 1 เพลง\nเป็นหัวหน้ากลุ่ม 1 คาบ`}
                  className="w-full bg-white border border-purple-500/30 rounded-2xl p-4 text-sm text-[#57525F] placeholder:text-purple-400/40 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-mono leading-relaxed"
                />
              </div>

              {/* Options */}
              <div className="bg-white border border-[#2B2A33]/20 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-[#57525F]">ไม่ให้ออกซ้ำ</h4>
                  <p className="text-xs text-[#57525F]">นำการ์ดที่เปิดแล้วออกจากกองให้</p>
                </div>
                <input
                  type="checkbox"
                  checked={removeOpened}
                  onChange={(e) => setRemoveOpened(e.target.checked)}
                  className="w-5 h-5 accent-pink-500 rounded cursor-pointer"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="h-11 px-5 rounded-xl bg-white hover:bg-white text-xs font-bold text-[#57525F]"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  className="h-11 px-6 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-amber-950 text-xs font-bold shadow-lg shadow-amber-400/20 transition-all active:scale-95"
                >
                  บันทึกแล้วสับกองใหม่
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
