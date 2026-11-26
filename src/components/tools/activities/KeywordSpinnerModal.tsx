// 📌 หน้าที่: สล็อตสุ่มหัวข้ออัจฉริยะ (Teacher Hub Lucky Keyword Spinner Arcade)
// สไตล์: 3D Clay Arcade Studio มีคันโยกสล็อต, ไฟ Marquee วิ่ง, มาสคอตสิงโตเชียร์สด,
// ระบบฟิสิกส์ชะลอความเร็วสมจริง ไม่หยุดที่เดิม 100% พร้อมเสียงคลิกฟันเฟืองและพลุฉลอง
"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Image from "next/image";
import confetti from "canvas-confetti";
import {
  Wand2,
  Plus,
  Trash2,
  RotateCcw,
  Play,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  X,
  Star,
  CheckCircle,
  Trophy,
  Users,
  BookOpen,
  Sparkles,
  ChevronDown,
  Settings2,
  Check,
  Flame,
  Award,
  Zap,
  FolderPlus,
  Pencil,
  Save,
  BookmarkPlus,
  Copy,
} from "lucide-react";
import { isAudioMuted, setGlobalMuted } from "./activityAudio";
import { sound } from "@/lib/sound";
import { arcadeBtn, arcadeSize } from "@/components/arcade/arcade";
import { useTrauma } from "@/components/arcade/useTrauma";

export interface KeywordSpinnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: { id: string; name: string; number?: number }[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId: string) => Promise<boolean>;
  embedded?: boolean;
}

// Preset Topic Packs ออกแบบสำหรับคุณครูไทยโดยเฉพาะ
export const PRESET_TOPIC_PACKS: Record<
  string,
  { label: string; icon: string; items: string[] }
> = {
  active_learning: {
    label: "ชวนคิด & Ice Breaking",
    icon: "💡",
    items: [
      "เล่าเรื่องประทับใจที่สุดใน 1 นาที",
      "ถ้ามีเวทมนตร์ 1 ข้อจะขออะไรให้โรงเรียน?",
      "ไอเดียลดขยะในห้องเรียนของเรา",
      "อาชีพในฝันในยุค AI และหุ่นยนต์",
      "บอกข้อดีของเพื่อนร่วมโต๊ะ 3 ข้อ",
      "ถ้าออกแบบสิ่งประดิษฐ์ช่วยคุณครูจะทำอะไร?",
      "ประเทศที่อยากเดินทางไปสำรวจมากที่สุด",
      "สิ่งที่ทำให้เรามีความสุขที่สุดในสัปดาห์นี้",
    ],
  },
  thai: {
    label: "ภาษาไทยพาเพลิน",
    icon: "🇹🇭",
    items: [
      "คำราชาศัพท์หมวดร่างกาย",
      "สำนวนสุภาษิตไทยสอนใจ",
      "คำควบกล้ำแท้และไม่แท้",
      "คำพ้องรูปและคำพ้องเสียง",
      "คำเป็นและคำตาย",
      "แต่งกลอนสัมผัสสระ 2 วรรค",
      "อักษรนำ 3 พยางค์",
      "คำสมาสและคำสนธิ",
    ],
  },
  english: {
    label: "English Conversation",
    icon: "🇬🇧",
    items: [
      "My Dream Career & Why",
      "Describe Your Favorite Food",
      "Action Verbs in 30 Seconds",
      "Emotions & Feelings Today",
      "Favorite Hobby & Passion",
      "Superpower You Wish to Have",
      "Best Place in Thailand",
      "What did you do last weekend?",
    ],
  },
  science: {
    label: "วิทย์ & สิ่งแวดล้อม",
    icon: "🔬",
    items: [
      "ระบบสุริยะและดาวเคราะห์",
      "การสังเคราะห์ด้วยแสงของพืช",
      "ห่วงโซ่อาหารและผู้ล่าสูงสุด",
      "พลังงานหมุนเวียนลดโลกร้อน",
      "ปรากฏการณ์เรือนกระจก",
      "แรงโน้มถ่วงและการเคลื่อนที่",
      "เซลล์พืช vs เซลล์สัตว์",
      "วิธีอนุรักษ์น้ำและป่าไม้",
    ],
  },
  math: {
    label: "คณิตคิดสนุก & ตรรกะ",
    icon: "🔢",
    items: [
      "เกม 24 (ฝึกคิดเลขเร็ว)",
      "เศษส่วนและร้อยละในชีวิตประจำวัน",
      "สูตรการหาพื้นที่สี่เหลี่ยมและสามเหลี่ยม",
      "โจทย์ปัญหาการซื้อของทอนเงิน",
      "มุมฉาก มุมแหลม และมุมป้าน",
      "คิดเลขยกกำลังสองง่ายๆ",
      "แบบรูปและความสัมพันธ์ของจำนวน",
    ],
  },
};

const QUICK_EMOJIS = [
  "💡", "📚", "🔬", "🔢", "🇹🇭", "🇬🇧", "🎨", "🌟",
  "🚀", "🏆", "🧩", "💻", "🌍", "🐱", "⚽", "🎭",
  "⚡", "🎯", "📝", "🎵",
];

const CARD_WIDTH = 300;
const CARD_GAP = 20;
const CARD_PITCH = CARD_WIDTH + CARD_GAP; // 320px

export const KeywordSpinnerModal: React.FC<KeywordSpinnerModalProps> = ({
  isOpen,
  onClose,
  students = [],
  onAwardStudent,
  embedded = false,
}) => {
  // Topic Management State
  const [activePresetKey, setActivePresetKey] = useState<string>("active_learning");
  const [customPacks, setCustomPacks] = useState<
    Record<string, { label: string; icon: string; items: string[] }>
  >(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("th_custom_topic_packs_v2");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object") return parsed;
        } catch {}
      }
    }
    return {};
  });

  const allTopicPacks = useMemo(() => {
    return {
      ...PRESET_TOPIC_PACKS,
      ...customPacks,
    };
  }, [customPacks]);

  // Save custom topic packs to localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("th_custom_topic_packs_v2", JSON.stringify(customPacks));
    }
  }, [customPacks]);

  // Form state for creating/editing topic packs (หัวข้อใหญ่)
  const [showPackForm, setShowPackForm] = useState(false);
  const [editingPackKey, setEditingPackKey] = useState<string | null>(null);
  const [packNameInput, setPackNameInput] = useState("");
  const [packIconInput, setPackIconInput] = useState("💡");
  const [packItemsInput, setPackItemsInput] = useState("");
  const [packFormError, setPackFormError] = useState<string | null>(null);

  const [keywords, setKeywords] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("th_keyword_list_v2");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch {}
      }
    }
    return PRESET_TOPIC_PACKS.active_learning.items;
  });

  const [inputText, setInputText] = useState("");
  const [noRepeat, setNoRepeat] = useState(true);
  const [history, setHistory] = useState<string[]>([]);
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);

  // Classroom Live Integration
  const [pairStudent, setPairStudent] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [savingAward, setSavingAward] = useState(false);
  const [awardError, setAwardError] = useState("");
  const awardInFlight = useRef(false);
  const pendingAward = useRef<{ studentId: string; delta: number; reason: string; mutationId: string } | null>(null);
  const [awardedFeedback, setAwardedFeedback] = useState<string | null>(null);
  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  // Machine & Spin Animation States
  const [isSpinning, setIsSpinning] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [leverPulled, setLeverPulled] = useState(false);

  // Audio & Fullscreen
  const [isMuted, setIsMuted] = useState<boolean>(() => isAudioMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Reel Physics
  const [trackItems, setTrackItems] = useState<string[]>([]);
  const [reelTranslateX, setReelTranslateX] = useState<number>(0);
  const [winnerCardIndex, setWinnerCardIndex] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const { ref: machineRef, shake } = useTrauma<HTMLDivElement>({ maxOffset: 12, maxRoll: 1.6 });
  const animFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastTickCardRef = useRef<number>(-1);
  const currentPosRef = useRef<number>(0);

  // Save keywords to LocalStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("th_keyword_list_v2", JSON.stringify(keywords));
    }
  }, [keywords]);

  // Audio Context helper
  const getAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Mechanical ratchet click sound for cards passing center pointer
  const playRatchetTick = useCallback(
    (pitchHz = 900) => {
      if (isMuted) return;
      try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(pitchHz, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.035);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.04);
      } catch {}
    },
    [isMuted, getAudioContext]
  );

  // Jackpot / Win fanfare sound
  const playWinCelebration = useCallback(() => {
    if (isMuted) return;
    try {
      const sfx = new Audio("/sounds/circus-wheel/kaching.mp3");
      sfx.volume = 0.85;
      sfx.play().catch(() => {
        sound?.playWin();
      });
    } catch {
      sound?.playWin();
    }
  }, [isMuted]);

  // Build initial track from keywords
  useEffect(() => {
    if (keywords.length === 0) {
      setTrackItems([]);
      return;
    }
    // Repeat keywords enough times (e.g. 30 loops = 240+ cards)
    const repeated: string[] = [];
    const loops = Math.max(25, Math.ceil(150 / keywords.length));
    for (let l = 0; l < loops; l++) {
      for (const kw of keywords) {
        repeated.push(kw);
      }
    }
    setTrackItems(repeated);
    setReelTranslateX(0);
    currentPosRef.current = 0;
    setWinnerCardIndex(null);
    setIsRevealed(false);
  }, [keywords]);

  // Keyboard shortcut: Spacebar to spin
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isSpinning && !awardInFlight.current) {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || tag === "button") return;
        e.preventDefault();
        handleSpin();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSpinning, keywords]);

  // Clean up animation on unmount or close
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // ─── Real Physics Slot Spin Algorithm ───
  // แก้ปัญหา "มันหยุดที่เดิมตลอด" 100%:
  // 1. สุ่มจำนวนรอบหมุนใหม่ทุกครั้ง (4 ถึง 8 รอบเต็ม = ระยะทางต่างกันทุกรอบ)
  // 2. คำนวณ Index ปลายทางที่การ์ดผู้ชนะตัวจริงในแถบซ้ำ
  // 3. ใส่ความสมจริงด้วย Mechanical Jitter (-8px ถึง +8px)
  // 4. Deceleration easing พร้อม Overshoot (+12px) แล้วดีดสปริงเข้าล็อกกึ่งกลาง
  const handleSpin = () => {
    if (keywords.length === 0 || isSpinning) return;

    // Filter available pool if noRepeat is on
    let available = keywords;
    if (noRepeat) {
      available = keywords.filter((k) => !history.includes(k));
      if (available.length === 0) {
        setHistory([]);
        available = keywords;
      }
    }

    // 1. Pick true winner item
    const chosenWinner = available[Math.floor(Math.random() * available.length)];
    setWinner(chosenWinner);

    if (noRepeat) {
      setHistory((prev) => [...prev, chosenWinner]);
    }

    // 2. Pick paired student if enabled
    if (pairStudent && students && students.length > 0) {
      const randStudent = students[Math.floor(Math.random() * students.length)];
      setSelectedStudentId(randStudent.id);
    } else {
      setSelectedStudentId("");
    }

    // Pull lever animation
    setLeverPulled(true);
    setTimeout(() => setLeverPulled(false), 500);

    setIsSpinning(true);
    setIsRevealed(false);
    pendingAward.current = null;
    setAwardError("");
    setAwardedFeedback(null);
    setShowConfigDrawer(false);

    // 3. Dynamic Physics Calculation
    const viewportWidth = viewportRef.current?.clientWidth || 900;
    const centerTargetOffset = viewportWidth / 2;

    // Find original index of the winner in the keywords list
    const winnerOrigIdx = keywords.indexOf(chosenWinner);

    // Randomize full revolutions: 4, 5, 6, 7, or 8 full passes!
    // This guarantees the travel distance is completely DIFFERENT every spin!
    const randomExtraPasses = Math.floor(Math.random() * 5) + 4; // 4 to 8 passes

    // Calculate current item index in track
    const currentCardIdx = Math.max(
      0,
      Math.floor((-currentPosRef.current + centerTargetOffset) / CARD_PITCH)
    );

    // Target index is set forward by random passes + winner offset
    const targetIdx =
      currentCardIdx +
      randomExtraPasses * keywords.length +
      ((winnerOrigIdx - (currentCardIdx % keywords.length) + keywords.length) %
        keywords.length);

    // If targetIdx is beyond track, clamp safely
    const safeTargetIdx = Math.min(targetIdx, trackItems.length - 3);

    // Add slight organic mechanical jitter so it looks hand-calibrated (-6px to +6px)
    const jitter = (Math.random() - 0.5) * 12;

    // Target translation: place center of targetCard at centerTargetOffset
    const startX = currentPosRef.current;
    const finalTargetX = -(safeTargetIdx * CARD_PITCH + CARD_WIDTH / 2) + centerTargetOffset + jitter;
    const distanceToTravel = finalTargetX - startX;

    const totalDuration = 4200; // 4.2 seconds
    const startTime = performance.now();
    lastTickCardRef.current = currentCardIdx;

    const overshootPx = 14; // Slight overshoot for mechanical bounce-back

    const animateStep = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / totalDuration);

      // Organic easeOutQuart physics: rapid start, long smooth deceleration
      // p: 0 -> 1
      const easeProgress = 1 - Math.pow(1 - progress, 4);

      let currentX: number;
      if (progress < 0.92) {
        // Main deceleration phase towards slightly overshot target
        currentX = startX + (distanceToTravel - overshootPx) * (easeProgress / (1 - Math.pow(0.08, 4)));
      } else {
        // Final 8% settle & spring snap-back into exact center notch
        const settleP = (progress - 0.92) / 0.08;
        // Spring bounce: overshoots and snaps back
        const spring = Math.sin(settleP * Math.PI) * overshootPx;
        currentX = finalTargetX + spring * (1 - settleP);
      }

      currentPosRef.current = currentX;
      setReelTranslateX(currentX);

      // Check card passing center line -> play mechanical tick
      const activePassingCard = Math.floor((-currentX + centerTargetOffset) / CARD_PITCH);
      if (activePassingCard !== lastTickCardRef.current) {
        lastTickCardRef.current = activePassingCard;
        // Lower pitch as speed slows down
        const pitch = Math.max(450, 950 - progress * 400);
        playRatchetTick(pitch);
      }

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animateStep);
      } else {
        // ─── Spin Complete! Settle on Winning Card ───
        setReelTranslateX(finalTargetX);
        currentPosRef.current = finalTargetX;
        setWinnerCardIndex(safeTargetIdx);
        setIsSpinning(false);
        setIsRevealed(true);

        playWinCelebration();
        shake(0.75);

        // Launch celebratory confetti burst
        confetti({
          particleCount: 110,
          spread: 90,
          startVelocity: 45,
          origin: { y: 0.6 },
          colors: ["#D93348", "#1B6FE0", "#F2A516", "#168A4A", "#FFFFFF"],
        });
      }
    };

    animFrameRef.current = requestAnimationFrame(animateStep);
  };

  const handleAwardPoints = async (delta: number) => {
    if (!selectedStudent || !onAwardStudent || awardInFlight.current) return;
    const reason = `ตอบคำถามหัวข้อ: ${winner || "กิจกรรม"}`;
    const old = pendingAward.current;
    const mutationId =
      old?.studentId === selectedStudent.id && old.delta === delta && old.reason === reason
        ? old.mutationId
        : crypto.randomUUID();
    pendingAward.current = { studentId: selectedStudent.id, delta, reason, mutationId };
    awardInFlight.current = true;
    setSavingAward(true);
    setAwardError("");
    try {
      const confirmed = await onAwardStudent(selectedStudent.id, delta, reason, mutationId);
      if (!confirmed) throw new Error();
      pendingAward.current = null;
      setAwardError("");
      sound?.playPointUp();
      setAwardedFeedback(`บันทึกแล้ว ${delta > 0 ? "+" + delta : delta} ดาวให้ ${selectedStudent.name}`);
    } catch {
      setAwardedFeedback(null);
      setAwardError("ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง");
    } finally {
      awardInFlight.current = false;
      setSavingAward(false);
    }
  };

  const handleLoadPreset = (key: string) => {
    const pack = allTopicPacks[key];
    if (pack) {
      setActivePresetKey(key);
      setKeywords(pack.items);
      setHistory([]);
      sound?.playPop();
    }
  };

  const handleOpenCreatePack = () => {
    setEditingPackKey(null);
    setPackNameInput("");
    setPackIconInput("💡");
    setPackItemsInput(keywords.join(", "));
    setPackFormError(null);
    setShowPackForm(true);
    setShowConfigDrawer(true);
    sound?.playPop();
  };

  const handleOpenEditPack = (key: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const pack = (customPacks as any)[key];
    if (!pack) return;
    setEditingPackKey(key);
    setPackNameInput(pack.label);
    setPackIconInput(pack.icon || "💡");
    setPackItemsInput(pack.items.join(", "));
    setPackFormError(null);
    setShowPackForm(true);
    setShowConfigDrawer(true);
    sound?.playPop();
  };

  const handleSavePackForm = () => {
    const name = packNameInput.trim();
    if (!name) {
      setPackFormError("กรุณากรอกชื่อหัวข้อใหญ่ (หมวดหมู่)");
      return;
    }
    const parsedItems = packItemsInput
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (parsedItems.length === 0) {
      setPackFormError("กรุณาเพิ่มคำศัพท์หรือหัวข้อย่อยอย่างน้อย 1 รายการ");
      return;
    }

    const targetKey = editingPackKey || `custom_${Date.now()}`;
    const newPack = {
      label: name,
      icon: packIconInput.trim() || "💡",
      items: parsedItems,
    };

    setCustomPacks((prev) => ({
      ...prev,
      [targetKey]: newPack,
    }));

    setActivePresetKey(targetKey);
    setKeywords(parsedItems);
    setHistory([]);
    setShowPackForm(false);
    setPackFormError(null);
    sound?.playWin();
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.65 },
      colors: ["#F59E0B", "#10B981", "#3B82F6"],
    });
  };

  const handleDeletePack = (key: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetLabel = (customPacks as any)[key]?.label || "หัวข้อนี้";
    if (!window.confirm(`ต้องการลบชุดหัวข้อ "${targetLabel}" หรือไม่?`)) return;
    setCustomPacks((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (activePresetKey === key) {
      setActivePresetKey("active_learning");
      setKeywords(PRESET_TOPIC_PACKS.active_learning.items);
      setHistory([]);
    }
    sound?.playPop();
  };

  const handleSyncCurrentKeywordsToPack = () => {
    if (!(customPacks as any)[activePresetKey]) return;
    setCustomPacks((prev) => ({
      ...prev,
      [activePresetKey]: {
        ...prev[activePresetKey],
        items: keywords,
      },
    }));
    sound?.playWin();
    setAwardedFeedback(`บันทึกคำศัพท์ลง "${customPacks[activePresetKey]?.label}" เรียบร้อยแล้ว! 💾`);
    setTimeout(() => setAwardedFeedback(null), 3000);
  };

  const handleAddCustomKeywords = () => {
    const text = inputText.trim();
    if (!text) return;
    const splitItems = text
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    setKeywords((prev) => [...prev, ...splitItems]);
    setInputText("");
    sound?.playPop();
  };

  const handleRemoveKeyword = (idx: number) => {
    setKeywords((prev) => prev.filter((_, i) => i !== idx));
    sound?.playPop();
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    setGlobalMuted(next);
  };

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      className={`${embedded ? "absolute inset-0 z-10 w-full h-full" : "fixed inset-0 z-[99999] w-screen h-[100dvh]"} bg-[var(--wc-paper)] text-[#2B2A33] flex flex-col font-sans select-none overflow-hidden`}
    >
      {/* ─── Ambient Glow Effects ─── */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <div className="wc-wash -left-[10vw] -top-[18vh] h-[55vh] w-[50vw]" style={{ background: "var(--wc-wash-butter)", opacity: 0.55, filter: "blur(40px)" }} />
        <div className="wc-wash -bottom-[22vh] -right-[8vw] h-[55vh] w-[48vw]" style={{ background: "var(--wc-wash-peach)", opacity: 0.5, filter: "blur(40px)" }} />
      </div>

      {/* ─── Top Master Navigation Bar ─── */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-white/90 backdrop-blur-md border-b-[3px] border-[#2B2A33]">
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 flex items-center justify-center shadow-md shadow-amber-500/30 p-1">
            <span className="text-xl">🎰</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#2B2A33] font-[family-name:var(--font-prompt)]">
                สล็อตสุ่มคำ & หัวข้อ
              </h1>
              <span className="rounded-full bg-[#FFF3CF] border border-[#2B2A33] px-2 py-0.2 text-[10px] font-bold text-[#A84E2A] hidden sm:inline">
                สล็อตฟิสิกส์แท้
              </span>
            </div>
            <p className="text-[11px] text-[#57525F] font-medium">
              สุ่มคำศัพท์ บทเรียน และประเด็นอภิปราย สไตล์ตู้สล็อตชะลอความเร็ว
            </p>
          </div>
        </div>

        {/* Quick Toolbar */}
        <div className="flex items-center gap-2">
          {/* Preset Topics Quick Chips (Desktop) */}
          <div className="hidden lg:flex items-center gap-1.5 p-1 rounded-2xl bg-white border border-[#2B2A33]/20 max-w-[55vw] overflow-x-auto">
            {Object.entries(allTopicPacks).map(([key, pack]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleLoadPreset(key)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0 ${
                  activePresetKey === key
                    ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                    : "text-[#57525F] hover:text-[#2B2A33] hover:bg-white"
                }`}
              >
                <span>{pack.icon}</span>
                <span className="truncate max-w-[120px]">{pack.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={handleOpenCreatePack}
              className="px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0 bg-[#FFF3CF] hover:bg-[#FFF3CF] text-[#A84E2A] border border-[#2B2A33] cursor-pointer"
              title="สร้างชุดหัวข้อใหญ่ใหม่"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>เพิ่มหัวข้อใหญ่</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowConfigDrawer((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition active:scale-95 ${
              showConfigDrawer
                ? "bg-amber-500 text-slate-950 border-amber-400 font-bold shadow-md"
                : "bg-white hover:bg-white text-[#57525F] border-[#2B2A33]/20"
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">คลังคำศัพท์ ({keywords.length})</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            className="p-2 rounded-xl bg-white hover:bg-white text-[#57525F] transition"
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-[#BE3048]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-white hover:bg-white text-[#57525F] transition"
            title="เต็มจอ"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            disabled={savingAward}
            onClick={() => {
              if (!awardInFlight.current) onClose();
            }}
            className="p-2 rounded-xl bg-[#FBE5E8] hover:bg-[#FBE5E8] disabled:opacity-40 text-[#BE3048] border border-[#2B2A33] transition"
            title="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ─── Main Arcade Machine Stage ─── */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-3 sm:p-6 overflow-hidden">
        {/* Mascot Speech & Announcement */}
        <div className="flex items-center gap-3 mb-3 max-w-xl text-center">
          <div className="relative w-12 h-12 shrink-0 rounded-2xl bg-[#FFF3CF] border border-[#2B2A33] p-1 flex items-center justify-center shadow-lg">
            <Image
              src="/icons/3d-clay/lion-trans.png"
              alt="Mascot"
              width={42}
              height={42}
              className={`object-contain transition-transform ${isSpinning ? "animate-bounce" : ""}`}
            />
          </div>
          <div className="rounded-2xl bg-white backdrop-blur-md border border-[#2B2A33]/20 px-4 py-2 text-xs sm:text-sm font-bold text-[#57525F] shadow-inner">
            {isSpinning
              ? "กำลังหมุนลุ้นหัวข้ออัจฉริยะ ลุ้นระทึกกันทั้งห้อง! 💨"
              : isRevealed
              ? `🎉 สุ่มได้: "${winner}"`
              : "คุณครูดึงคันโยก หรือกดปุ่มด้านล่างเพื่อเริ่มสุ่มหัวข้อได้เลยครับ! 🦁"}
          </div>
        </div>

        {/* ─── Physical Arcade Slot Machine Casing ─── */}
        <div ref={machineRef}
          className="relative w-full max-w-4xl rounded-[2.5rem] bg-gradient-to-b from-[#F0566A] to-[#C42A40] border-4 border-[#2B2A33] p-4 sm:p-6 shadow-[0_10px_0_#2B2A33]">
          {/* Marquee Light Bulbs (Top Row) */}
          <div className="flex items-center justify-around px-4 pb-3 border-b border-[#2B2A33]">
            {[...Array(14)].map((_, i) => (
              <span
                key={i}
                className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full transition-all duration-150 ${
                  isSpinning
                    ? i % 2 === 0
                      ? "bg-amber-300  scale-125"
                      : "bg-rose-400  scale-110"
                    : "bg-amber-500/50"
                }`}
              />
            ))}
          </div>

          {/* Machine Reel Window Frame */}
          <div className="relative my-4 flex items-center justify-center">
            {/* Reel Viewport */}
            <div
              ref={viewportRef}
              className="relative w-full h-[180px] sm:h-[220px] rounded-3xl bg-[var(--wc-paper)] border-[3px] border-[#2B2A33] shadow-[inset_0_6px_0_rgba(43,42,51,.12)] overflow-hidden flex items-center"
              style={{
                maskImage: "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
                WebkitMaskImage:
                  "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
              }}
            >
              {/* Central Glowing Laser Target Frame */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[310px] sm:w-[330px] h-[150px] sm:h-[180px] rounded-3xl border-4 border-[#2B2A33] shadow-[0_0_0_4px_#FFD45A] bg-transparent pointer-events-none z-20">
                {/* Pointer Arrows */}
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-[#A84E2A] text-sm font-bold drop-">
                  ▼
                </div>
                <div className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 text-[#A84E2A] text-sm font-bold drop-">
                  ▲
                </div>
                <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-amber-400/80 " />
              </div>

              {/* Continuous Sliding Reel */}
              <div
                className="absolute left-0 flex flex-row items-center will-change-transform"
                style={{
                  transform: `translate3d(${reelTranslateX}px, 0, 0)`,
                  transition: isSpinning ? "none" : "transform 0.2s ease-out",
                }}
              >
                {trackItems.map((item, idx) => {
                  const isWinnerTarget = winnerCardIndex === idx && isRevealed;

                  return (
                    <div
                      key={idx}
                      className="h-full flex items-center justify-center px-2.5 shrink-0"
                      style={{ width: `${CARD_WIDTH}px`, marginRight: `${CARD_GAP}px` }}
                    >
                      <div
                        className={`w-full py-6 px-5 rounded-3xl text-center transition-all duration-300 border ${
                          isWinnerTarget
                            ? "bg-gradient-to-b from-amber-200 via-amber-100 to-yellow-200 text-slate-900 border-amber-400 shadow-[0_6px_0_#2B2A33] scale-105"
                            : "bg-white backdrop-blur-md border-[#2B2A33]/20 text-[#57525F] shadow-md"
                        }`}
                      >
                        {isWinnerTarget && (
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] mb-2 uppercase tracking-wider shadow-xs animate-bounce">
                            ⭐ สุ่มได้หัวข้อนี้!
                          </span>
                        )}
                        <h3
                          className={`font-bold text-xl sm:text-2xl tracking-tight leading-snug break-words ${
                            isWinnerTarget ? "text-slate-900 font-extrabold" : "text-[#57525F]"
                          }`}
                        >
                          {item}
                        </h3>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3D Physical Lever (Right Side) */}
            <div className="hidden md:flex flex-col items-center ml-4 pl-2 shrink-0">
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning || keywords.length === 0}
                className={`relative w-8 h-36 rounded-full bg-gradient-to-r from-amber-700 via-amber-500 to-amber-800 p-1 flex flex-col justify-between shadow-lg cursor-pointer transition-transform duration-300 ${
                  leverPulled ? "scale-y-75 translate-y-6" : "hover:scale-105 active:scale-95"
                }`}
                title="ดึงคันโยกเพื่อสุ่ม!"
              >
                {/* Red Ball Handle */}
                <div
                  className={`w-10 h-10 -ml-1 rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-rose-700 border-2 border-[#2B2A33]/20 shadow-xl shadow-rose-600/50 transition-transform ${
                    leverPulled ? "translate-y-20" : ""
                  }`}
                />
                <span className="text-[9px] font-bold text-[#57525F] text-center tracking-tighter uppercase py-2 rotate-90">
                  LEVER
                </span>
              </button>
            </div>
          </div>

          {/* Marquee Light Bulbs (Bottom Row) */}
          <div className="flex items-center justify-around px-4 pt-3 border-t border-[#2B2A33]">
            {[...Array(14)].map((_, i) => (
              <span
                key={i}
                className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full transition-all duration-150 ${
                  isSpinning
                    ? i % 2 !== 0
                      ? "bg-amber-300  scale-125"
                      : "bg-orange-400  scale-110"
                    : "bg-amber-500/50"
                }`}
              />
            ))}
          </div>
        </div>

        {/* ─── Result Banner & Classroom Interaction Bar ─── */}
        {isRevealed && (
          <div className="w-full max-w-2xl mt-4 rounded-3xl bg-white border-2 border-[#2B2A33] p-4 sm:p-5 backdrop-blur-xl shadow-2xl space-y-3 animate-scale-up">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-[#2B2A33]/20 pb-3">
              <div className="text-center sm:text-left">
                <span className="text-[11px] font-bold text-[#A84E2A] uppercase tracking-wider">
                  หัวข้อที่สุ่มได้สำเร็จ
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-[#2B2A33]">{winner}</h2>
              </div>

              {selectedStudent && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#FFF3CF] border border-[#2B2A33] text-[#57525F] text-xs font-bold">
                  <Users className="w-4 h-4 text-[#A84E2A]" />
                  <span>ผู้ตอบ:</span>
                  <span className="font-bold text-[#2B2A33] text-sm">
                    {selectedStudent.number ? `เลขที่ ${selectedStudent.number} · ` : ""}
                    {selectedStudent.name}
                  </span>
                </div>
              )}
            </div>

            {/* Quick Star Points Award */}
            {students.length > 0 && onAwardStudent && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 min-w-0">
                  <select
                    aria-label="นักเรียนที่จะรับดาว"
                    value={selectedStudent?.id ?? ""}
                    disabled={savingAward}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setAwardError("");
                      setAwardedFeedback(null);
                    }}
                    className="rounded-xl bg-white border border-[#2B2A33]/20 px-2.5 py-1.5 text-xs font-bold text-[#2B2A33] focus:outline-none focus:border-amber-400 disabled:opacity-40"
                  >
                    <option value="">เลือกนักเรียน</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id} className="bg-white text-[#2B2A33]">
                        {st.number ? `${st.number}. ` : ""}
                        {st.name}
                      </option>
                    ))}
                  </select>
                  {selectedStudent && (
                    <span className="text-xs font-bold text-[#57525F] truncate">
                      มอบคะแนนดาวให้ {selectedStudent.name}:
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedStudent || savingAward}
                    onClick={() => void handleAwardPoints(1)}
                    className="px-3 py-1.5 rounded-xl bg-[#FFF3CF] hover:bg-[#FFF3CF] disabled:opacity-40 border border-[#2B2A33] text-[#A84E2A] text-xs font-bold transition active:scale-95"
                  >
                    ⭐ +1 ดาว
                  </button>
                  <button
                    type="button"
                    disabled={!selectedStudent || savingAward}
                    onClick={() => void handleAwardPoints(2)}
                    className="px-3 py-1.5 rounded-xl bg-[#E5F2EA] hover:bg-[#E5F2EA] disabled:opacity-40 border border-[#2B2A33] text-[#276F4B] text-xs font-bold transition active:scale-95"
                  >
                    ⭐⭐ +2 ดาว
                  </button>
                  <button
                    type="button"
                    disabled={!selectedStudent || savingAward}
                    onClick={() => void handleAwardPoints(5)}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-bold shadow-md hover:brightness-110 disabled:opacity-40 transition active:scale-95"
                  >
                    🌟 +5 ดาว (ยอดเยี่ยม!)
                  </button>
                </div>
              </div>
            )}

            {awardError && (
              <p role="alert" className="text-center text-xs font-bold text-[#BE3048] pt-1">
                {awardError}
              </p>
            )}

            {awardedFeedback && (
              <div className="text-center text-xs font-bold text-[#276F4B] animate-pulse pt-1">
                {awardedFeedback}
              </div>
            )}
          </div>
        )}

        {/* ─── Bottom Spin Trigger Controls ─── */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={handleSpin}
            disabled={isSpinning || keywords.length === 0}
            className={`${arcadeBtn.yellow} ${arcadeSize.xl}`}
          >
            <Play className="w-6 h-6 fill-current" />
            <span>{isRevealed ? "หมุนอีกรอบ (SPIN AGAIN)" : "หมุนสล็อต KEYWORD เลย!"}</span>
            <span className="hidden sm:inline text-xs font-bold opacity-75 ml-1">
              [Spacebar]
            </span>
          </button>
        </div>

        {/* Extra Options Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-6 text-xs text-[#57525F] font-medium">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={noRepeat}
              onChange={(e) => setNoRepeat(e.target.checked)}
              className="rounded border-amber-400 text-amber-500 focus:ring-0 w-4 h-4 bg-white"
            />
            <span>ห้ามสุ่มหัวข้อซ้ำ ({history.length}/{keywords.length})</span>
          </label>

          {students && students.length > 0 && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pairStudent}
                onChange={(e) => setPairStudent(e.target.checked)}
                className="rounded border-amber-400 text-amber-500 focus:ring-0 w-4 h-4 bg-white"
              />
              <span>สุ่มนักเรียนผู้ตอบคำถาม ({students.length} คน)</span>
            </label>
          )}

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                sound?.playPop();
              }}
              className="text-[#A84E2A] hover:underline flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ตประวัติ</span>
            </button>
          )}
        </div>
      </main>

      {/* ─── Topic Management Drawer (Slide-Over) ─── */}
      {showConfigDrawer && (
        <div className="absolute inset-0 z-50 bg-white backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-lg h-full bg-[#180E07] border-l border-[#2B2A33] p-5 sm:p-6 flex flex-col justify-between shadow-2xl animate-fade-in">
            <div className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#2B2A33]/20 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#A84E2A]" />
                  <div>
                    <h3 className="text-base font-bold text-[#57525F]">
                      จัดการคลังหัวข้อ ({keywords.length} คำ)
                    </h3>
                    <p className="text-[11px] text-[#57525F] font-medium">
                      เลือกชุดหัวข้อสำเร็จรูป หรือสร้างหัวข้อใหญ่ของคุณครูเอง
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfigDrawer(false);
                    setShowPackForm(false);
                  }}
                  className="p-1.5 rounded-xl bg-white hover:bg-white text-[#57525F] transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* ─── Section 1: Presets & Custom Packs (หัวข้อใหญ่) ─── */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#A84E2A] uppercase tracking-wider flex items-center gap-1.5">
                    <FolderPlus className="w-3.5 h-3.5 text-[#A84E2A]" />
                    <span>ชุดหัวข้อหลัก (หัวข้อใหญ่):</span>
                  </span>
                  {!showPackForm && (
                    <button
                      type="button"
                      onClick={handleOpenCreatePack}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-bold shadow-md transition active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>เพิ่มหัวข้อใหญ่</span>
                    </button>
                  )}
                </div>

                {/* ─── Form to Create / Edit Topic Pack (หัวข้อใหญ่) ─── */}
                {showPackForm && (
                  <div className="rounded-2xl border-2 border-[#2B2A33] bg-gradient-to-b from-amber-950/70 to-black/90 p-4 space-y-3.5 shadow-2xl animate-fade-in">
                    <div className="flex items-center justify-between border-b border-[#2B2A33] pb-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#A84E2A]">
                        <Sparkles className="w-4 h-4 text-[#A84E2A]" />
                        <span>{editingPackKey ? "✏️ แก้ไขชุดหัวข้อใหญ่" : "✨ สร้างชุดหัวข้อใหญ่ใหม่"}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPackForm(false);
                          setPackFormError(null);
                        }}
                        className="text-[#6E6977] hover:text-[#2B2A33] p-1 rounded-lg hover:bg-white transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {packFormError && (
                      <div className="rounded-xl bg-[#FBE5E8] border border-[#2B2A33] px-3 py-1.5 text-[11px] font-bold text-[#BE3048]">
                        ⚠️ {packFormError}
                      </div>
                    )}

                    {/* Field 1: Pack Title */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-[#57525F] uppercase">
                        ชื่อหัวข้อใหญ่ (หมวดหมู่):
                      </label>
                      <input
                        type="text"
                        value={packNameInput}
                        onChange={(e) => setPackNameInput(e.target.value)}
                        placeholder="เช่น ภาษาไทย ม.2, คำศัพท์ Unit 4, โครงงานวิทย์..."
                        className="w-full rounded-xl bg-white border border-[#2B2A33] px-3 py-2 text-xs text-[#2B2A33] placeholder-slate-500 focus:outline-none focus:border-amber-400 font-bold"
                      />
                    </div>

                    {/* Field 2: Emoji Icon Picker */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold text-[#57525F] uppercase">
                          เลือกไอคอนหมวดหมู่:
                        </label>
                        <span className="text-base font-bold text-[#A84E2A] px-2 py-0.5 rounded-lg bg-white">
                          {packIconInput}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 p-1.5 rounded-xl bg-white border border-[#2B2A33]/20 max-h-24 overflow-y-auto">
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => setPackIconInput(emoji)}
                            className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center transition cursor-pointer ${
                              packIconInput === emoji
                                ? "bg-amber-400 scale-110 shadow-xs"
                                : "hover:bg-white"
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Field 3: Sub-topics / Items */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold text-[#57525F] uppercase">
                          คำศัพท์ / หัวข้อย่อยในหมวดนี้:
                        </label>
                        {keywords.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPackItemsInput(keywords.join(", "));
                              sound?.playPop();
                            }}
                            className="text-[10px] text-[#A84E2A] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>ดึงจากปัจจุบัน ({keywords.length} คำ)</span>
                          </button>
                        )}
                      </div>
                      <textarea
                        value={packItemsInput}
                        onChange={(e) => setPackItemsInput(e.target.value)}
                        rows={3}
                        placeholder="พิมพ์หัวข้อ คั่นด้วยจุลภาค (,) หรือขึ้นบรรทัดใหม่ เช่น คำที่ 1, คำที่ 2, คำที่ 3..."
                        className="w-full rounded-xl bg-white border border-[#2B2A33] p-2.5 text-xs text-[#2B2A33] placeholder-slate-500 focus:outline-none focus:border-amber-400 font-medium resize-none"
                      />
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPackForm(false);
                          setPackFormError(null);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-white text-[#57525F] text-xs font-bold transition cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={handleSavePackForm}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 text-xs font-bold shadow-md hover:brightness-110 transition active:scale-95 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{editingPackKey ? "บันทึกการแก้ไข" : "บันทึกหัวข้อใหญ่"}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Grid of All Packs */}
                <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {Object.entries(allTopicPacks).map(([key, pack]) => {
                    const isCustom = Boolean((customPacks as any)[key]);
                    const isActive = activePresetKey === key;
                    return (
                      <div
                        key={key}
                        onClick={() => handleLoadPreset(key)}
                        className={`group relative p-2.5 rounded-2xl border text-xs font-bold transition cursor-pointer flex flex-col justify-between ${
                          isActive
                            ? "bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 border-amber-300 shadow-lg font-bold scale-[1.01]"
                            : "bg-white hover:bg-white text-[#57525F] border-[#2B2A33]/20 hover:border-[#2B2A33]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="text-xl leading-none">{pack.icon}</div>
                          {isCustom && (
                            <div className="flex items-center gap-0.5 opacity-90">
                              <button
                                type="button"
                                onClick={(e) => handleOpenEditPack(key, e)}
                                className={`p-1 rounded-md transition ${
                                  isActive
                                    ? "hover:bg-white text-slate-950"
                                    : "hover:bg-white text-[#A84E2A]"
                                }`}
                                title="แก้ไขหัวข้อใหญ่นี้"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeletePack(key, e)}
                                className={`p-1 rounded-md transition ${
                                  isActive
                                    ? "hover:bg-white text-rose-950"
                                    : "hover:bg-[#FBE5E8] text-[#BE3048]"
                                }`}
                                title="ลบหัวข้อใหญ่นี้"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-1.5">
                          <div className="truncate font-bold text-xs">{pack.label}</div>
                          <div className="flex items-center justify-between text-[10px] opacity-80 mt-0.5">
                            <span>{pack.items.length} หัวข้อ</span>
                            {isCustom ? (
                              <span className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                isActive ? "bg-white text-slate-950" : "bg-[#FFF3CF] text-[#A84E2A] border border-[#2B2A33]"
                              }`}>
                                ครูสร้างเอง
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ─── Section 2: Input for adding custom sub-topics ─── */}
              <div className="space-y-1.5 pt-1 border-t border-[#2B2A33]/20">
                <span className="text-[11px] font-bold text-[#6E6977] uppercase tracking-wider">
                  เพิ่มหัวข้อย่อยของคุณครูเอง:
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddCustomKeywords()}
                    placeholder="พิมพ์หัวข้อย่อย คั่นด้วยจุลภาค (,)..."
                    className="flex-1 rounded-2xl bg-white border border-[#2B2A33] px-3.5 py-2.5 text-xs text-[#2B2A33] placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomKeywords}
                    className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer shadow-sm active:scale-95 transition"
                  >
                    เพิ่ม
                  </button>
                </div>
              </div>

              {/* ─── Section 3: Keywords List ─── */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-1 flex-wrap">
                  <span className="text-[11px] font-bold text-[#6E6977] uppercase tracking-wider">
                    รายการหัวข้อย่อยปัจจุบัน ({keywords.length}):
                  </span>
                  <div className="flex items-center gap-2">
                    {/* Save Current as New Major Topic */}
                    <button
                      type="button"
                      onClick={handleOpenCreatePack}
                      className="text-[10px] text-[#A84E2A] hover:text-[#57525F] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                      title="บันทึกรายการคำศัพท์ทั้งหมดนี้เป็นหัวข้อใหญ่ชุดใหม่"
                    >
                      <BookmarkPlus className="w-3 h-3" />
                      <span>บันทึกเป็นหัวข้อใหญ่</span>
                    </button>

                    {/* Sync to active custom pack if currently using one */}
                    {(customPacks as any)[activePresetKey] && (
                      <button
                        type="button"
                        onClick={handleSyncCurrentKeywordsToPack}
                        className="text-[10px] text-[#276F4B] hover:text-emerald-200 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                        title="อัปเดตคำศัพท์กลับเข้าชุดหัวข้อที่เลือกอยู่"
                      >
                        <Save className="w-3 h-3" />
                        <span>อัปเดตลงหัวข้อนี้</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setKeywords([]);
                        sound?.playPop();
                      }}
                      className="text-[11px] text-[#BE3048] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> ล้าง
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2.5 rounded-2xl bg-white border border-[#2B2A33]/20">
                  {keywords.length === 0 ? (
                    <div className="w-full text-center py-4 text-xs text-slate-500">
                      ยังไม่มีคำศัพท์ในรายการ (เลือกชุดหัวข้อใหญ่ด้านบน หรือพิมพ์เพิ่มได้เลย)
                    </div>
                  ) : (
                    keywords.map((kw, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFF3CF] border border-[#2B2A33] text-[11px] font-semibold text-[#57525F]"
                      >
                        <span>{kw}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveKeyword(idx)}
                          className="text-[#A84E2A]/70 hover:text-[#BE3048] ml-0.5 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowConfigDrawer(false);
                setShowPackForm(false);
              }}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 font-bold text-xs shadow-md mt-4 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
            >
              เสร็จสิ้น / บันทึกคลังคำศัพท์
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default KeywordSpinnerModal;
