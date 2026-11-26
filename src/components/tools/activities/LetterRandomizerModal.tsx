"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Languages,
  RotateCcw,
  Sparkles,
  Star,
  Search,
  Check,
  X,
  Award,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  BookOpen,
  Camera,
  Trophy,
  Zap,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { arcadeBtn, arcadeSize } from "@/components/arcade/arcade";
import { useTrauma } from "@/components/arcade/useTrauma";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";

export interface LetterRandomizerStudent {
  id: string;
  name: string;
  number?: number;
  points?: number;
  photo?: string;
  avatar?: string;
}

export interface LetterRandomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: LetterRandomizerStudent[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId: string) => Promise<boolean>;
  embedded?: boolean;
}

export const THAI_LETTERS = [
  "ก", "ข", "ฃ", "ค", "ฅ", "ฆ", "ง", "จ", "ฉ", "ช", "ซ", "ฌ", "ญ", "ฎ", "ฏ",
  "ฐ", "ฑ", "ฒ", "ณ", "ด", "ต", "ถ", "ท", "ธ", "น", "บ", "ป", "ผ", "ฝ", "พ",
  "ฟ", "ภ", "ม", "ย", "ร", "ล", "ว", "ศ", "ษ", "ส", "ห", "ฬ", "อ", "ฮ",
];

export const ENGLISH_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
];

export const THAI_ALPHABET_DATA: Record<string, { name: string; vocab: string; icon: string; order: number }> = {
  "ก": { name: "ก ไก่", vocab: "ไก่ (Chicken)", icon: "🐔", order: 1 },
  "ข": { name: "ข ไข่", vocab: "ไข่ (Egg)", icon: "🥚", order: 2 },
  "ฃ": { name: "ฃ ขวด", vocab: "ขวด (Bottle)", icon: "🍾", order: 3 },
  "ค": { name: "ค ควาย", vocab: "ควาย (Buffalo)", icon: "🐃", order: 4 },
  "ฅ": { name: "ฅ คน", vocab: "คน (Person)", icon: "👤", order: 5 },
  "ฆ": { name: "ฆ ระฆัง", vocab: "ระฆัง (Bell)", icon: "🔔", order: 6 },
  "ง": { name: "ง งู", vocab: "งู (Snake)", icon: "🐍", order: 7 },
  "จ": { name: "จ จาน", vocab: "จาน (Plate)", icon: "🍽️", order: 8 },
  "ฉ": { name: "ฉ ฉิ่ง", vocab: "ฉิ่ง (Cymbals)", icon: "🎵", order: 9 },
  "ช": { name: "ช ช้าง", vocab: "ช้าง (Elephant)", icon: "🐘", order: 10 },
  "ซ": { name: "ซ โซ่", vocab: "โซ่ (Chain)", icon: "⛓️", order: 11 },
  "ฌ": { name: "ฌ เฌอ", vocab: "เฌอ (Tree)", icon: "🌳", order: 12 },
  "ญ": { name: "ญ หญิง", vocab: "หญิง (Woman)", icon: "👧", order: 13 },
  "ฎ": { name: "ฎ ชฎา", vocab: "ชฎา (Headdress)", icon: "👑", order: 14 },
  "ฏ": { name: "ฏ ปฏัก", vocab: "ปฏัก (Spear)", icon: "🔱", order: 15 },
  "ฐ": { name: "ฐ ฐาน", vocab: "ฐาน (Pedestal)", icon: "🏛️", order: 16 },
  "ฑ": { name: "ฑ มณโฑ", vocab: "มณโฑ (Queen)", icon: "👸", order: 17 },
  "ฒ": { name: "ฒ ผู้เฒ่า", vocab: "ผู้เฒ่า (Elder)", icon: "👴", order: 18 },
  "ณ": { name: "ณ เณร", vocab: "เณร (Novice Monk)", icon: "🧘", order: 19 },
  "ด": { name: "ด เด็ก", vocab: "เด็ก (Child)", icon: "🧒", order: 20 },
  "ต": { name: "ต เต่า", vocab: "เต่า (Turtle)", icon: "🐢", order: 21 },
  "ถ": { name: "ถ ถุง", vocab: "ถุง (Bag)", icon: "🛍️", order: 22 },
  "ท": { name: "ท ทหาร", vocab: "ทหาร (Soldier)", icon: "💂", order: 23 },
  "ธ": { name: "ธ ธง", vocab: "ธง (Flag)", icon: "🚩", order: 24 },
  "น": { name: "น หนู", vocab: "หนู (Mouse)", icon: "🐭", order: 25 },
  "บ": { name: "บ ใบไม้", vocab: "ใบไม้ (Leaf)", icon: "🍃", order: 26 },
  "ป": { name: "ป ปลา", vocab: "ปลา (Fish)", icon: "🐟", order: 27 },
  "ผ": { name: "ผ ผึ้ง", vocab: "ผึ้ง (Bee)", icon: "🐝", order: 28 },
  "ฝ": { name: "ฝ ฝา", vocab: "ฝา (Lid)", icon: "🍳", order: 29 },
  "พ": { name: "พ พาน", vocab: "พาน (Tray)", icon: "🏆", order: 30 },
  "ฟ": { name: "ฟ ฟัน", vocab: "ฟัน (Tooth)", icon: "🦷", order: 31 },
  "ภ": { name: "ภ สำเภา", vocab: "สำเภา (Sailing Ship)", icon: "⛵", order: 32 },
  "ม": { name: "ม ม้า", vocab: "ม้า (Horse)", icon: "🐎", order: 33 },
  "ย": { name: "ย ยักษ์", vocab: "ยักษ์ (Giant)", icon: "👹", order: 34 },
  "ร": { name: "ร เรือ", vocab: "เรือ (Boat)", icon: "🚢", order: 35 },
  "ล": { name: "ล ลิง", vocab: "ลิง (Monkey)", icon: "🐒", order: 36 },
  "ว": { name: "ว แหวน", vocab: "แหวน (Ring)", icon: "💍", order: 37 },
  "ศ": { name: "ศ ศาลา", vocab: "ศาลา (Pavilion)", icon: "🏡", order: 38 },
  "ษ": { name: "ษ ฤๅษี", vocab: "ฤๅษี (Hermit)", icon: "🧙", order: 39 },
  "ส": { name: "ส เสือ", vocab: "เสือ (Tiger)", icon: "🐯", order: 40 },
  "ห": { name: "ห หีบ", vocab: "หีบ (Chest)", icon: "📦", order: 41 },
  "ฬ": { name: "ฬ จุฬา", vocab: "จุฬา (Kite)", icon: "🪁", order: 42 },
  "อ": { name: "อ อ่าง", vocab: "อ่าง (Basin)", icon: "🛁", order: 43 },
  "ฮ": { name: "ฮ นกฮูก", vocab: "นกฮูก (Owl)", icon: "🦉", order: 44 },
};

export const ENGLISH_ALPHABET_DATA: Record<string, { name: string; vocab: string; icon: string; order: number }> = {
  "A": { name: "Letter A", vocab: "Apple (แอปเปิ้ล)", icon: "🍎", order: 1 },
  "B": { name: "Letter B", vocab: "Bear (หมี)", icon: "🐻", order: 2 },
  "C": { name: "Letter C", vocab: "Cat (แมว)", icon: "🐱", order: 3 },
  "D": { name: "Letter D", vocab: "Dog (สุนัข)", icon: "🐶", order: 4 },
  "E": { name: "Letter E", vocab: "Elephant (ช้าง)", icon: "🐘", order: 5 },
  "F": { name: "Letter F", vocab: "Fish (ปลา)", icon: "🐟", order: 6 },
  "G": { name: "Letter G", vocab: "Giraffe (ยีราฟ)", icon: "🦒", order: 7 },
  "H": { name: "Letter H", vocab: "Horse (ม้า)", icon: "🐴", order: 8 },
  "I": { name: "Letter I", vocab: "Ice Cream (ไอศกรีม)", icon: "🍦", order: 9 },
  "J": { name: "Letter J", vocab: "Jellyfish (แมงกะพรุน)", icon: "🪼", order: 10 },
  "K": { name: "Letter K", vocab: "Kangaroo (จิงโจ้)", icon: "🦘", order: 11 },
  "L": { name: "Letter L", vocab: "Lion (สิงโต)", icon: "🦁", order: 12 },
  "M": { name: "Letter M", vocab: "Monkey (ลิง)", icon: "🐵", order: 13 },
  "N": { name: "Letter N", vocab: "Nest (รังนก)", icon: "🪺", order: 14 },
  "O": { name: "Letter O", vocab: "Owl (นกฮูก)", icon: "🦉", order: 15 },
  "P": { name: "Letter P", vocab: "Panda (แพนด้า)", icon: "🐼", order: 16 },
  "Q": { name: "Letter Q", vocab: "Queen (ราชินี)", icon: "👑", order: 17 },
  "R": { name: "Letter R", vocab: "Rabbit (กระต่าย)", icon: "🐰", order: 18 },
  "S": { name: "Letter S", vocab: "Star (ดวงดาว)", icon: "⭐", order: 19 },
  "T": { name: "Letter T", vocab: "Tiger (เสือ)", icon: "🐯", order: 20 },
  "U": { name: "Letter U", vocab: "Umbrella (ร่ม)", icon: "☂️", order: 21 },
  "V": { name: "Letter V", vocab: "Violin (ไวโอลิน)", icon: "🎻", order: 22 },
  "W": { name: "Letter W", vocab: "Whale (วาฬ)", icon: "🐳", order: 23 },
  "X": { name: "Letter X", vocab: "Xylophone (ระนาดฝรั่ง)", icon: "🎼", order: 24 },
  "Y": { name: "Letter Y", vocab: "Yak (จามรี)", icon: "🐂", order: 25 },
  "Z": { name: "Letter Z", vocab: "Zebra (ม้าลาย)", icon: "🦓", order: 26 },
};

// ─── Warm 3D Clay Color Palette ───
const WARM_CLAY_COLORS = [
  "#f97316", // Warm Orange
  "#f59e0b", // Amber Gold
  "#ef4444", // Coral Red
  "#ec4899", // Warm Pink
  "#10b981", // Mint Green
  "#06b6d4", // Sky Teal
  "#8b5cf6", // Soft Lavender
  "#d97706", // Honey Ochre
];

const WARM_CONFETTI_COLORS = [
  "#f59e0b",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#10b981",
  "#06b6d4",
  "#fbbf24",
  "#ffffff",
];

interface FloatingChar {
  id: number;
  char: string;
  x: number; // in vw (0 - 100)
  y: number; // in vh (-10 - 110)
  size: number;
  speed: number;
  opacity: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
}

interface ConfettiPiece {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  speedX: number;
  speedY: number;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
}

export function LetterRandomizerModal({
  isOpen,
  onClose,
  students = [],
  onAwardStudent,
  embedded = false,
}: LetterRandomizerModalProps) {
  const [lang, setLang] = useState<"THAI" | "ENGLISH">("THAI");
  const [state, setState] = useState<1 | 2 | 3>(1); // 1 = idle, 2 = spinning, 3 = revealed
  const [currentLetter, setCurrentLetter] = useState<string>("ก");
  const [winner, setWinner] = useState<string | null>(null);
  const [pickedHistory, setPickedHistory] = useState<string[]>([]);
  const [noRepeat, setNoRepeat] = useState(true);

  // Fullscreen support
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { ref: letterRef, shake } = useTrauma<HTMLDivElement>({ maxOffset: 18, maxRoll: 3 });

  // Sound settings
  const [isMuted, setIsMuted] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Quick Star Awarding Drawer
  const [isAwardModalOpen, setIsAwardModalOpen] = useState(false);
  const [searchStudent, setSearchStudent] = useState("");
  const [awardingStudentId, setAwardingStudentId] = useState<string | null>(null);
  const [awardError, setAwardError] = useState("");
  const awardInFlight = useRef(false);
  const pendingAward = useRef<{ studentId: string; reason: string; mutationId: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Timers and animation frame refs
  const spinTimerRef = useRef<NodeJS.Timeout | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  // State synchronization refs for 60FPS animation loop
  const stateRef = useRef<1 | 2 | 3>(state);
  stateRef.current = state;
  const langRef = useRef<"THAI" | "ENGLISH">(lang);
  langRef.current = lang;

  // Floating letters & Confetti simulation physics
  const charsRef = useRef<FloatingChar[]>([]);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const charDomsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const confettiDomsRef = useRef<(HTMLDivElement | null)[]>([]);

  const totalAlphabetCount = lang === "THAI" ? 44 : 26;

  // ─── Web Audio API Sound Synthesizer (Zero External Dependencies) ───
  const getAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  // Wooden Clay Marimba tick during spin
  const playClayTick = useCallback((pitchMultiplier = 1) => {
    if (isMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      const baseFreq = 480 * pitchMultiplier;
      osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, ctx.currentTime + 0.06);

      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // Audio fallback
    }
  }, [getAudioContext, isMuted]);

  // Melodic Celesta Fanfare on reveal (5-note chord: C5, E5, G5, B5, C6)
  const playRevealFanfare = useCallback(() => {
    if (isMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);

        gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime + idx * 0.08);
        osc.stop(ctx.currentTime + idx * 0.08 + 0.45);
      });
    } catch {
      // Audio fallback
    }
  }, [getAudioContext, isMuted]);

  // Initialize 36 floating characters in background
  const initFloating = useCallback((selectedLang: "THAI" | "ENGLISH", count = 36) => {
    const pool = selectedLang === "THAI" ? THAI_LETTERS : ENGLISH_LETTERS;
    const items: FloatingChar[] = [];
    for (let i = 0; i < count; i++) {
      const color = WARM_CLAY_COLORS[i % WARM_CLAY_COLORS.length];
      items.push({
        id: i,
        char: pool[Math.floor(Math.random() * pool.length)],
        x: (i * (100 / count) + Math.random() * 5) % 96 + 2,
        y: Math.random() * 110,
        size: Math.floor(Math.random() * 38) + 28, // 28px - 66px
        speed: 0.12 + Math.random() * 0.22, // vh per frame
        opacity: 0.35 + Math.random() * 0.35, // 0.35 - 0.70
        color,
        rotation: Math.random() * 40 - 20,
        rotationSpeed: (Math.random() - 0.5) * 0.6,
      });
    }
    charsRef.current = items;
  }, []);

  // Initialize 45 confetti pieces
  const initConfetti = useCallback((count = 45) => {
    const pieces: ConfettiPiece[] = [];
    for (let i = 0; i < count; i++) {
      pieces.push({
        id: i,
        x: Math.random() * 100,
        y: -10 - Math.random() * 50,
        size: Math.floor(Math.random() * 8) + 8, // 8px - 16px
        color: WARM_CONFETTI_COLORS[i % WARM_CONFETTI_COLORS.length],
        speedX: (Math.random() - 0.5) * 0.35,
        speedY: 0.25 + Math.random() * 0.45,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 4.0,
        opacity: 0.8 + Math.random() * 0.2,
      });
    }
    confettiRef.current = pieces;
  }, []);

  // ─── 60 FPS RequestAnimationFrame Physics Loop ───
  useEffect(() => {
    if (!isOpen) {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      return;
    }

    initFloating(lang);
    initConfetti();
    lastTimeRef.current = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = now;

      const currentState = stateRef.current;
      const pool = langRef.current === "THAI" ? THAI_LETTERS : ENGLISH_LETTERS;
      // High-speed flying rush when spinning (5x speed), gentle breeze otherwise
      const speedMult = currentState === 2 ? 5.2 : 1.0;

      // Update floating letters
      const chars = charsRef.current;
      for (let i = 0; i < chars.length; i++) {
        const item = chars[i];
        item.y -= item.speed * 60 * dt * speedMult;
        item.rotation += item.rotationSpeed * 60 * dt * speedMult;

        // Respawn at bottom when drifting out top
        if (item.y < -12) {
          item.y = 108;
          item.x = Math.random() * 94 + 3;
          item.char = pool[Math.floor(Math.random() * pool.length)];
          item.color = WARM_CLAY_COLORS[Math.floor(Math.random() * WARM_CLAY_COLORS.length)];
          item.size = Math.floor(Math.random() * 38) + 28;
        }

        // Direct DOM update for 60/120 FPS buttery smooth performance
        const el = charDomsRef.current[i];
        if (el) {
          el.style.transform = `translate3d(${item.x}vw, ${item.y}vh, 0) rotate(${item.rotation}deg)`;
          el.textContent = item.char;
          el.style.color = item.color;
          el.style.fontSize = `${item.size}px`;
          el.style.opacity = `${item.opacity}`;
        }
      }

      // Update falling confetti during State 3 (Revealed)
      if (currentState === 3) {
        const conf = confettiRef.current;
        for (let i = 0; i < conf.length; i++) {
          const piece = conf[i];
          piece.y += piece.speedY * 60 * dt;
          piece.x += piece.speedX * 60 * dt;
          piece.rotation += piece.rotationSpeed * 60 * dt;

          if (piece.y > 110) {
            piece.y = -10;
            piece.x = Math.random() * 100;
          }

          const el = confettiDomsRef.current[i];
          if (el) {
            el.style.transform = `translate3d(${piece.x}vw, ${piece.y}vh, 0) rotate(${piece.rotation}deg)`;
            el.style.display = "block";
          }
        }
      } else {
        const conf = confettiRef.current;
        for (let i = 0; i < conf.length; i++) {
          const el = confettiDomsRef.current[i];
          if (el && el.style.display !== "none") {
            el.style.display = "none";
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(loop);
    };

    animFrameIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
    };
  }, [isOpen, initFloating, initConfetti, lang]);

  // Main Spinning Logic with Authentic Suspense Deceleration
  const handleStartSpin = useCallback(() => {
    if (state === 2) return;

    if (spinTimerRef.current) {
      clearTimeout(spinTimerRef.current);
    }

    setState(2); // spinning
    setWinner(null);
    pendingAward.current = null;
    setAwardError("");

    const fullPool = lang === "THAI" ? THAI_LETTERS : ENGLISH_LETTERS;
    let pool = fullPool;

    if (noRepeat) {
      const available = fullPool.filter((letter) => !pickedHistory.includes(letter));
      if (available.length > 0) {
        pool = available;
      } else {
        // Pool exhausted, reset history
        setPickedHistory([]);
        pool = fullPool;
      }
    }

    // Suspense deceleration curve for game-show excitement
    const stepDelays = [
      50, 50, 50, 55, 55, 60, 70, 85, 105, 135, 175, 230, 310, 420, 560, 720,
    ];
    let stepIndex = 0;

    const runStep = () => {
      const randomChar = pool[Math.floor(Math.random() * pool.length)];
      setCurrentLetter(randomChar);
      playClayTick(1 + (stepIndex / stepDelays.length) * 0.45);

      stepIndex++;

      if (stepIndex < stepDelays.length) {
        spinTimerRef.current = setTimeout(runStep, stepDelays[stepIndex]);
      } else {
        // Final winner letter!
        const finalWinner = pool[Math.floor(Math.random() * pool.length)];
        setCurrentLetter(finalWinner);
        setWinner(finalWinner);
        setState(3); // revealed
        shake(0.8);

        // Record in history
        setPickedHistory((prev) => (prev.includes(finalWinner) ? prev : [...prev, finalWinner]));

        // Melodic reveal sound & celebratory confetti
        playRevealFanfare();
        launchConfetti();
      }
    };

    runStep();
  }, [state, lang, noRepeat, pickedHistory, playClayTick, playRevealFanfare]);

  // Switch language
  const switchLanguage = (newLang: "THAI" | "ENGLISH") => {
    setLang(newLang);
    setPickedHistory([]);
    setWinner(null);
    setState(1);
    setCurrentLetter(newLang === "THAI" ? "ก" : "A");
    sound.playPop();
  };

  // Keyboard shortcut listener: Spacebar to spin, Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (awardInFlight.current) return;
        if (isAwardModalOpen) {
          pendingAward.current = null;
          setAwardError("");
          setIsAwardModalOpen(false);
        } else {
          onClose();
        }
      } else if (e.code === "Space") {
        if (isAwardModalOpen || awardInFlight.current) return;
        e.preventDefault();
        if (state !== 2) {
          handleStartSpin();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, state, isAwardModalOpen, onClose, handleStartSpin]);

  // Fullscreen toggle helper
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Toggle Sound
  const toggleSound = () => {
    setIsMuted((prev) => !prev);
    sound.playPop();
  };

  // Award 1 star to a selected student
  const handleAwardStarToStudent = async (student: LetterRandomizerStudent) => {
    if (!onAwardStudent || awardInFlight.current || !students.some((s) => s.id === student.id)) return;
    const reason = `ตอบคำศัพท์ตัวอักษร ${winner ?? currentLetter}`;
    const old = pendingAward.current;
    const mutationId =
      old?.studentId === student.id && old.reason === reason ? old.mutationId : crypto.randomUUID();
    pendingAward.current = { studentId: student.id, reason, mutationId };
    awardInFlight.current = true;
    setAwardingStudentId(student.id);
    setAwardError("");
    try {
      const confirmed = await onAwardStudent(student.id, 1, reason, mutationId);
      if (!confirmed) throw new Error();
      pendingAward.current = null;
      sound.playStar();
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      setToastMessage(`บันทึกแล้ว +1 ดาวให้ ${student.name}`);
      toastTimeoutRef.current = setTimeout(() => {
        setToastMessage(null);
      }, 2500);
    } catch {
      setToastMessage(null);
      setAwardError("ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง");
    } finally {
      awardInFlight.current = false;
      setAwardingStudentId(null);
    }
  };

  // Filter students for award drawer
  const filteredStudents = useMemo(() => {
    if (!searchStudent.trim()) return students;
    const term = searchStudent.toLowerCase().trim();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        (s.number && s.number.toString().includes(term))
    );
  }, [students, searchStudent]);

  const currentDetails = useMemo(() => {
    const activeLetter = winner ?? currentLetter;
    if (lang === "THAI") {
      return THAI_ALPHABET_DATA[activeLetter] || null;
    }
    return ENGLISH_ALPHABET_DATA[activeLetter] || null;
  }, [winner, currentLetter, lang]);

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      className={`${embedded ? "absolute inset-0 z-10 w-full h-full" : "fixed inset-0 z-[9999]"} flex flex-col items-center justify-between p-4 sm:p-6 bg-[var(--wc-paper)] select-none overflow-hidden animate-fade-in text-[var(--wc-text-primary)]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="letter-modal-title"
    >
      <style jsx>{`
        @keyframes slide-up-reveal {
          0% {
            transform: translateY(70px) scale(0.65);
            opacity: 0;
          }
          60% {
            transform: translateY(-8px) scale(1.05);
            opacity: 1;
          }
          100% {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }
        @keyframes pulse-glow {
          0%,
          100% {
            filter: drop-shadow(0 10px 24px rgba(245, 158, 11, 0.28));
          }
          50% {
            filter: drop-shadow(0 16px 48px rgba(249, 115, 22, 0.5));
          }
        }
        .animate-slide-up-reveal {
          animation: slide-up-reveal 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-pulse-glow {
          animation: pulse-glow 2.2s infinite ease-in-out;
        }
      `}</style>

      {/* ─── Ambient Stage Spotlight Rays ─── */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-full bg-gradient-to-b from-amber-300/35 via-orange-300/15 to-transparent blur-3xl opacity-80" />

      {/* ─── High-Performance Floating Letters Background (Warm 3D Clay Palette) ─── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 select-none">
        {Array.from({ length: 36 }).map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              charDomsRef.current[i] = el;
            }}
            className="absolute font-semibold font-thai pointer-events-none will-change-transform leading-none"
            style={{
              top: 0,
              left: 0,
              filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.07))",
            }}
          />
        ))}
      </div>

      {/* ─── Falling Warm Confetti (When Revealed) ─── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10 select-none">
        {Array.from({ length: 45 }).map((_, i) => (
          <div
            key={i}
            ref={(el) => {
              confettiDomsRef.current[i] = el;
            }}
            className="absolute rounded-sm pointer-events-none will-change-transform"
            style={{
              top: 0,
              left: 0,
              width: "12px",
              height: "8px",
              backgroundColor: WARM_CONFETTI_COLORS[i % WARM_CONFETTI_COLORS.length],
              boxShadow: `0 3px 10px ${WARM_CONFETTI_COLORS[i % WARM_CONFETTI_COLORS.length]}55`,
              display: "none",
            }}
          />
        ))}
      </div>

      {/* ─── Top Control Bar ─── */}
      <div className="relative z-20 flex w-full max-w-5xl items-center justify-between rounded-[20px] border border-[#EED9A8] bg-white/95 px-5 py-3 shadow-soft-sm backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-soft-sm shadow-amber-500/25">
            <BookOpen className="h-6 w-6 stroke-[2.2]" />
          </span>
          <div>
            <h2 id="letter-modal-title" className="text-base sm:text-lg font-semibold text-[var(--wc-text-primary)] tracking-tight flex items-center gap-2">
              <span>สุ่มตัวอักษร</span>
              <span className="rounded-full bg-[var(--wc-warning-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-warning)] font-mono">
                {lang === "THAI" ? "ภาษาไทย (ก-ฮ)" : "ENGLISH (A-Z)"}
              </span>
            </h2>
            <p className="text-xs font-bold text-[var(--wc-text-muted)]">
              เกมทายคำศัพท์ ฝึกสะกดคำ และถาม-ตอบประจำคาบเรียน
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Sound Mute Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            className={`grid h-9 w-9 place-items-center rounded-xl border transition active:scale-95 ${
              isMuted
                ? "border-[#F3C9D0] bg-[var(--wc-danger-soft)] text-[var(--wc-danger)]"
                : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
            }`}
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="grid h-9 w-9 place-items-center rounded-xl border border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition active:scale-95"
            title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ Smartboard"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          {/* Close Modal */}
          <button
            type="button"
            disabled={awardingStudentId !== null}
            onClick={() => {
              if (!awardInFlight.current) onClose();
            }}
            className="grid h-9 w-9 place-items-center rounded-xl border border-[var(--wc-border)] bg-white text-[var(--wc-text-muted)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)] hover:border-[#F3C9D0] disabled:opacity-40 transition active:scale-95"
            aria-label="ปิดหน้าต่างสุ่ม"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* ─── Center Stage Arena (Spacious & Majestic Display) ─── */}
      <div
        onClick={() => {
          if (state === 3 && !isAwardModalOpen) {
            handleStartSpin();
          }
        }}
        className={`relative z-20 flex-1 flex flex-col justify-center items-center p-6 text-center w-full max-w-4xl select-none ${
          state === 3 && !isAwardModalOpen ? "cursor-pointer" : ""
        }`}
      >
        {/* Ambient Center Aura Glow */}
        <div className="absolute h-80 w-80 sm:h-[450px] sm:w-[450px] rounded-full bg-gradient-to-r from-amber-300/35 via-orange-300/35 to-rose-300/35 blur-3xl pointer-events-none" />

        {/* 🌟 State 3: Revealed Giant Winner Letter 🌟 */}
        {state === 3 && winner && (
          <div ref={letterRef} className="relative z-10 flex flex-col items-center justify-center my-auto">
            {/* ตัวอักษรยักษ์สไตล์อาร์เคด: สีแดง ขอบหมึก เงาแข็ง */}
            <div
              className="relative font-extrabold font-[family-name:var(--font-prompt)] text-[9rem] sm:text-[13rem] md:text-[16rem] lg:text-[20rem] 2xl:text-[23rem] leading-none select-none pointer-events-none animate-slide-up-reveal py-2 text-center text-[#D93348]"
              style={{ WebkitTextStroke: "0.06em #2B2A33", paintOrder: "stroke fill", textShadow: "0 0.06em 0 #2B2A33" }}
            >
              {winner}
            </div>

            {/* Phonics & Vocabulary Subtext Badge */}
            {currentDetails && (
              <div className="mt-3 flex flex-col items-center gap-1.5 animate-fade-in">
                <div className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-[#EED9A8] bg-white/95 px-5 py-2.5 shadow-soft-sm backdrop-blur-md text-[var(--wc-warning)]">
                  <span className="text-2xl">{currentDetails.icon}</span>
                  <span className="text-base sm:text-xl font-semibold">
                    {currentDetails.name}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[var(--wc-warning)]">
                    • {currentDetails.vocab}
                  </span>
                </div>
                <p className="text-xs font-bold text-[var(--wc-text-muted)] mt-1">
                  ลำดับที่ <strong className="text-[var(--wc-warning)] font-mono tabular-nums font-semibold">{currentDetails.order}</strong> จาก {totalAlphabetCount} ตัว
                </p>
              </div>
            )}

            <p className="mt-4 text-xs sm:text-sm font-bold text-[var(--wc-text-muted)] animate-pulse tracking-wide select-none">
              แตะที่ใดก็ได้เพื่อสุ่มตัวอักษรใหม่ (หรือกด Spacebar)
            </p>
          </div>
        )}

        {/* 🌀 State 2: Spinning Excitement 🌀 */}
        {state === 2 && (
          <div className="relative z-10 flex flex-col items-center justify-center my-auto gap-4">
            {/* Fast cycling letter */}
            <div className="font-semibold font-thai text-[8rem] sm:text-[12rem] md:text-[15rem] leading-none select-none pointer-events-none text-amber-500/90 py-2 text-center scale-95 blur-[0.5px]">
              {currentLetter}
            </div>
            <p className="text-2xl sm:text-3xl font-semibold text-[var(--wc-warning)] animate-pulse tracking-widest uppercase">
              กำลังสุ่มตัวอักษร...
            </p>
          </div>
        )}

        {/* 🎯 State 1: Ready to Spin 🎯 */}
        {state === 1 && (
          <div className="relative z-10 flex flex-col items-center justify-center my-auto gap-5 text-center">
            <div className="relative h-36 w-36 sm:h-44 sm:w-44 rounded-full border-4 border-dashed border-[#EED9A8] grid place-items-center bg-white/85 shadow-soft-xl animate-spin-slow">
              <span className="font-thai text-5xl sm:text-7xl font-semibold bg-gradient-to-br from-amber-500 to-orange-500 bg-clip-text text-transparent">
                {lang === "THAI" ? "ก" : "A"}
              </span>
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-[var(--wc-text-primary)]">
                พร้อมแล้ว กดปุ่มเพื่อเริ่มสุ่มตัวอักษร
              </h3>
              <p className="text-xs font-bold text-[var(--wc-text-muted)] mt-1">
                หรือกดปุ่ม <kbd className="rounded bg-[var(--wc-paper-grain)] px-1.5 py-0.5 font-mono text-[var(--wc-text-secondary)] border border-[var(--wc-border-hover)]">Spacebar</kbd> บนคีย์บอร์ด
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Toast Feedback Notification */}
      {toastMessage && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-semibold text-xs sm:text-sm px-5 py-2.5 shadow-2xl animate-pop-bounce flex items-center gap-2">
          <Star className="h-4 w-4 fill-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ─── Bottom Teacher Smartboard Dock ─── */}
      <div className="relative z-20 flex flex-col items-center gap-3 w-full max-w-4xl pt-2">
        {/* Main Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Switch Language Button */}
          <button
            type="button"
            onClick={() => switchLanguage(lang === "THAI" ? "ENGLISH" : "THAI")}
            className="flex items-center gap-2 rounded-2xl border-2 border-[var(--wc-border)] bg-white hover:bg-[var(--wc-paper)] px-5 py-3 text-xs sm:text-sm font-semibold text-[var(--wc-text-secondary)] shadow-soft-sm transition hover:scale-105 active:scale-95 btn-3d"
          >
            <Languages className="h-4 w-4 text-[var(--wc-primary)]" />
            <span>เปลี่ยนเป็น {lang === "THAI" ? "อังกฤษ (A-Z)" : "ไทย (ก-ฮ)"}</span>
          </button>

          {/* Main Spin Button */}
          <button
            type="button"
            onClick={handleStartSpin}
            disabled={state === 2}
            className={`${arcadeBtn.red} ${arcadeSize.lg}`}
          >
            <Sparkles className={`h-5 w-5 ${state === 2 ? "animate-spin" : ""}`} />
            <span>{state === 2 ? "กำลังสุ่ม..." : state === 3 ? "🎲 สุ่มตัวต่อไป (Spacebar)" : "🎲 เริ่มสุ่มตัวอักษร"}</span>
          </button>

          {/* Award Student Star Button */}
          {students.length > 0 && onAwardStudent && (
            <button
              type="button"
              onClick={() => setIsAwardModalOpen(true)}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-soft-sm transition hover:scale-105 active:scale-95 btn-3d"
              title="มอบดาวให้นักเรียนที่ตอบคำถามถูกต้อง"
            >
              <Trophy className="h-4 w-4" />
              <span>มอบดาวให้นักเรียน</span>
            </button>
          )}
        </div>

        {/* Options & Progress Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 w-full max-w-2xl px-4 py-2 rounded-2xl bg-white/70 border border-[#EED9A8] backdrop-blur-xs text-xs font-medium text-[var(--wc-text-secondary)]">
          <label className="flex items-center gap-2 cursor-pointer select-none hover:text-[var(--wc-text-primary)]">
            <input
              type="checkbox"
              checked={noRepeat}
              onChange={(e) => setNoRepeat(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--wc-border-hover)] text-amber-500 focus:ring-amber-400"
            />
            <span className="font-bold">ไม่สุ่มตัวอักษรซ้ำในรอบนี้</span>
          </label>

          <div className="flex items-center gap-2">
            <span>
              สุ่มแล้ว{" "}
              <strong className="text-[var(--wc-warning)] font-mono tabular-nums font-semibold">
                {pickedHistory.length}
              </strong>{" "}
              / {totalAlphabetCount} ตัว
            </span>
            {pickedHistory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPickedHistory([]);
                  sound.playPop();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--wc-paper-grain)] hover:bg-[var(--wc-border)] px-2 py-0.5 text-[11px] font-bold text-[var(--wc-text-secondary)] transition"
                title="รีเซ็ตประวัติ เริ่มสุ่มใหม่ทั้งหมด"
              >
                <RotateCcw className="h-3 w-3" />
                <span>รีเซ็ต</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── Award Student Star Drawer / Modal ─── */}
      {isAwardModalOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in">
          <div className="relative w-full max-w-md max-h-[85vh] flex flex-col rounded-[20px] border-2 border-[#EED9A8] bg-white p-5 shadow-2xl text-[var(--wc-text-primary)]">
            <div className="flex items-center justify-between border-b border-[var(--wc-border)] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--wc-warning-soft)] text-[var(--wc-warning)]">
                  <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--wc-text-primary)]">
                    เลือกนักเรียนเพื่อมอบ +1 ดาว
                  </h3>
                  <p className="text-[11px] text-[var(--wc-text-muted)]">
                    ตอบคำศัพท์ตัวอักษร: &ldquo;{winner ?? currentLetter}&rdquo;
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={awardingStudentId !== null}
                onClick={() => {
                  if (!awardInFlight.current) {
                    pendingAward.current = null;
                    setAwardError("");
                    setIsAwardModalOpen(false);
                  }
                }}
                className="rounded-full p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {awardError && (
              <p role="alert" className="mb-2 rounded-xl bg-[var(--wc-danger-soft)] border border-[#F3C9D0] px-3 py-2 text-xs font-bold text-[var(--wc-danger)]">
                {awardError}
              </p>
            )}

            {/* Search Input */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--wc-text-muted)]" />
              <input
                type="text"
                value={searchStudent}
                onChange={(e) => setSearchStudent(e.target.value)}
                placeholder="ค้นหาชื่อ หรือเลขที่..."
                className="w-full rounded-xl border border-[var(--wc-border)] pl-9 pr-3 py-2 text-xs font-bold text-[var(--wc-text-primary)] focus:outline-none focus:border-[#EED9A8]"
              />
            </div>

            {/* Student List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-72">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    data-letter-student-id={st.id}
                    disabled={awardingStudentId !== null}
                    onClick={() => void handleAwardStarToStudent(st)}
                    className="flex w-full items-center justify-between rounded-xl border border-[var(--wc-border)] p-2.5 hover:border-[#EED9A8] hover:bg-[var(--wc-warning-soft)] disabled:opacity-60 transition text-left active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-2.5">
                      {/* Photo or 3D Avatar thumbnail */}
                      <div className="h-8 w-8 rounded-full overflow-hidden border border-[var(--wc-border)] bg-[var(--wc-warning-soft)] shrink-0">
                        {st.photo ? (
                          <img src={st.photo} alt={st.name} className="h-full w-full object-cover" />
                        ) : (
                          <img
                            src={getStudent3DModel({ number: st.number ?? 1, avatar: st.avatar ?? "avatar-1", name: st.name }).src}
                            alt={st.name}
                            className="h-full w-full object-contain"
                            onError={(e) => {
                              e.currentTarget.src = "/students/primary-boy-1.png";
                            }}
                          />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          {st.number && (
                            <span className="grid h-4 w-4 place-items-center rounded bg-[var(--wc-success-soft)] text-[10px] font-semibold text-[var(--wc-success)] font-mono">
                              {st.number}
                            </span>
                          )}
                          <p className="text-xs font-semibold text-[var(--wc-text-primary)]">{st.name}</p>
                        </div>
                        {st.points !== undefined && (
                          <p className="text-[10px] text-[var(--wc-text-muted)] font-bold">
                            ★ {st.points} ดาวสะสม
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--wc-wash-butter)] hover:bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-[var(--wc-warning)] shadow-2xs">
                      <Star className="h-3 w-3 fill-amber-950" />
                      <span>{awardingStudentId === st.id ? "กำลังบันทึก…" : "+1 ดาว"}</span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="py-6 text-center text-xs text-[var(--wc-text-muted)]">ไม่พบนักเรียน</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
