'use client';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  Volume2,
  VolumeX,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Zap,
  CheckCircle2,
  XCircle,
  Smartphone,
  Monitor,
  Copy,
  Check,
  ArrowUp,
  ArrowDown,
  HelpCircle,
  QrCode,
  X,
  Columns2,
  Users,
  Sparkles,
  UserPlus,
  Trash2,
  ExternalLink,
  ArrowLeft,
  BookOpenCheck,
} from 'lucide-react';
import { useGameGradebookSync } from '@/lib/use-game-gradebook-sync';
import { QuickAIQuizModal } from '@/components/tools/QuickAIQuizModal';
import { RacingQuestionBankModal } from './RacingQuestionBankModal';
import { QuizEditorModal } from '@/components/puffyquiz/QuizEditorModal';
import {
  getUnifiedCustomQuizSets,
  getAllMergedQuizSets,
  createEmptyQuizSet,
  restoreDefaultQuizSets,
  convertQuizSetToRacingQuestions,
  deleteUnifiedQuizSet,
  saveUnifiedQuizSet
} from '@/lib/shared-game-quizzes';
import type { QuizSet } from '@/lib/puffyquiz/quizSets';
import { trackResearch } from '@/lib/research/client';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';
type PlayMode = 'projector' | 'device' | 'student_pad' | 'split';
type VehicleType = 'gokart' | 'tricycle' | 'scooter' | 'ufo';
type HelmetType = 'hero' | 'dino' | 'cat' | 'crown';
type SuitColorType = 'red' | 'blue' | 'pink' | 'green' | 'purple';
type EyewearType = 'none' | 'visor' | 'star';
type SubjectFilter = 'all' | 'math' | 'thai' | 'science';
type ExpressionState = 'normal' | 'nitro' | 'skid';

interface QuizQuestion {
  id: string;
  subject: 'math' | 'thai' | 'science';
  subjectLabel: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface StudentCustomization {
  id: string;
  name: string;
  vehicle: VehicleType;
  helmet: HelmetType;
  suitColor: SuitColorType;
  eyewear: EyewearType;
  lane: number;
  speedKmh: number;
  rank: number;
  combo: number;
  accuracyPct: number;
  distanceMeters: number;
  progressPct: number;
  isNitro: boolean;
  lastAnswerStatus: 'idle' | 'correct' | 'wrong';
  lastChosenIndex: number | null;
  lastCallout: string;
  joinedAt: number;
}

interface RivalRacer {
  id: string;
  name: string;
  nickname: string;
  isHumanStudent: boolean;
  vehicle: VehicleType;
  helmet: HelmetType;
  suitColor: SuitColorType;
  eyewear: EyewearType;
  primaryColor: string;
  secondaryColor: string;
  helmetColor: string;
  lane: number;
  y: number;
  targetY: number;
  distance: number;
  speed: number;
  baseSpeed: number;
  laneTimer: number;
  nitroTimer: number;
  skidTimer: number;
  expression: ExpressionState;
  shoutBubble: string;
  shoutTimer: number;
  finishTime: number | null;
  questionsAnswered: number;
  correctAnswers: number;
  combo: number;
  accuracy: number;
}

interface RoadObstacle {
  id: number;
  x: number;
  lane: number;
  type: 'puddle' | 'cone' | 'boost_pad';
  triggered: boolean;
  wobblePhase: number;
}

interface RoadsideFriend {
  x: number;
  type: 'puppy' | 'friend_a' | 'friend_b' | 'friend_c';
  jumpPhase: number;
  shirtColor: string;
}

interface SuburbanHouse {
  x: number;
  width: number;
  height: number;
  wallColor: string;
  roofColor: string;
  hasTree: boolean;
}

interface PuffCloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  maxSize: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'flame' | 'smoke' | 'sparkle';
  rotation: number;
  vRot: number;
}

interface LeaderboardEntry {
  id: string;
  name: string;
  isPlayer: boolean;
  vehicle: VehicleType;
  helmet: HelmetType;
  suitColor: SuitColorType;
  eyewear: EyewearType;
  finishTime: number;
  accuracy: number;
}

export interface SyncedRoomState {
  roomPin: string;
  phase: GameState;
  currentQuestion: QuizQuestion;
  students: Record<string, StudentCustomization>;
  remainingTimeSec?: number;
  totalTimeSec?: number;
  playerStats: {
    name: string;
    vehicle: VehicleType;
    lane: number;
    speedKmh: number;
    rank: number;
    combo: number;
    accuracyPct: number;
    distanceMeters: number;
    progressPct: number;
    isNitro: boolean;
    lastAnswerStatus: 'idle' | 'correct' | 'wrong';
    lastChosenIndex: number | null;
    lastCallout: string;
  };
}

/** ผลที่เซิร์ฟเวอร์ตอบกลับเมื่อนักเรียนส่งคำตอบ */
export type StudentActionResult = { correct: boolean };

export type StudentControllerAction =
  | {
      type: 'JOIN_OR_UPDATE_PROFILE';
      student: {
        id: string;
        name: string;
        vehicle: VehicleType;
        helmet: HelmetType;
        suitColor: SuitColorType;
        eyewear: EyewearType;
      };
    }
  | { type: 'ANSWER'; studentId: string; studentName: string; choiceIndex: number }
  | { type: 'LANE_CHANGE'; studentId: string; studentName: string; delta: -1 | 1 }
  | { type: 'REMOVE_STUDENT'; studentId: string }
  | { type: 'CLEAR_ALL_STUDENTS'; studentId?: string };

// ============================================================================
// ตัวเลือกการแต่งตัวและรถซิ่ง (Costume & Vehicle Catalog)
// ============================================================================

const VEHICLE_OPTIONS: { id: VehicleType; label: string; badge: string }[] = [
  { id: 'gokart', label: 'โกคาร์ทเทอร์โบ', badge: '🏎️' },
  { id: 'tricycle', label: 'สามล้อสายฟ้า', badge: '🚲' },
  { id: 'scooter', label: 'สกู๊ตเตอร์ไอพ่น', badge: '🛵' },
  { id: 'ufo', label: 'จานบินมินิ', badge: '🛸' }
];

const HELMET_OPTIONS: { id: HelmetType; label: string; badge: string }[] = [
  { id: 'hero', label: 'หมวกฮีโร่สายฟ้า', badge: '⚡' },
  { id: 'dino', label: 'หมวกไดโนเสาร์', badge: '🦖' },
  { id: 'cat', label: 'หมวกหูแมวซิ่ง', badge: '🐱' },
  { id: 'crown', label: 'มงกุฎแชมเปี้ยน', badge: '👑' }
];

const SUIT_COLOR_OPTIONS: {
  id: SuitColorType;
  label: string;
  primary: string;
  secondary: string;
  helmetHex: string;
}[] = [
  { id: 'red', label: 'แดงเพลิง', primary: '#EF4444', secondary: '#FACC15', helmetHex: '#2563EB' },
  { id: 'blue', label: 'น้ำเงินซิ่ง', primary: '#2563EB', secondary: '#38BDF8', helmetHex: '#1D4ED8' },
  { id: 'pink', label: 'ชมพูพาวเวอร์', primary: '#EC4899', secondary: '#FDE047', helmetHex: '#DB2777' },
  { id: 'green', label: 'เขียวมรกต', primary: '#10B981', secondary: '#A3E635', helmetHex: '#047857' },
  { id: 'purple', label: 'ม่วงคอสมิก', primary: '#8B5CF6', secondary: '#F472B6', helmetHex: '#6D28D9' }
];

const EYEWEAR_OPTIONS: { id: EyewearType; label: string }[] = [
  { id: 'none', label: 'ตาโตการ์ตูน' },
  { id: 'visor', label: 'แว่นเลเซอร์' },
  { id: 'star', label: 'แว่นดาวซิ่ง' }
];

function getSuitTheme(colorId: SuitColorType) {
  return SUIT_COLOR_OPTIONS.find((c) => c.id === colorId) || SUIT_COLOR_OPTIONS[0];
}

// ============================================================================
// คลังคำถามกระชับ อ่านง่าย ไม่ล้นจอ
// ============================================================================

const QUESTION_BANK: QuizQuestion[] = [
  {
    id: 'm1',
    subject: 'math',
    subjectLabel: 'คณิต',
    prompt: '8 × 7 = ?',
    options: ['54', '56', '58', '64'],
    correctIndex: 1
  },
  {
    id: 't1',
    subject: 'thai',
    subjectLabel: 'ภาษาไทย',
    prompt: "คำตรงข้ามของ 'ขยัน' คือ?",
    options: ['เกียจคร้าน', 'อดทน', 'มุ่งมั่น', 'ประหยัด'],
    correctIndex: 0
  },
  {
    id: 's1',
    subject: 'science',
    subjectLabel: 'วิทย์',
    prompt: 'ดาวเคราะห์สีแดง คือดาวใด?',
    options: ['ดาวศุกร์', 'ดาวอังคาร', 'ดาวเสาร์', 'ดาวพุธ'],
    correctIndex: 1
  },
  {
    id: 'm2',
    subject: 'math',
    subjectLabel: 'คณิต',
    prompt: '9 × 6 = ?',
    options: ['45', '52', '54', '63'],
    correctIndex: 2
  },
  {
    id: 't2',
    subject: 'thai',
    subjectLabel: 'ภาษาไทย',
    prompt: "คำตรงข้ามของ 'มืดมิด' คือ?",
    options: ['สว่างไสว', 'เงียบเหงา', 'หนาวเหน็บ', 'ขุ่นมัว'],
    correctIndex: 0
  },
  {
    id: 's2',
    subject: 'science',
    subjectLabel: 'วิทย์',
    prompt: 'พืชใช้ก๊าซใดสังเคราะห์ด้วยแสง?',
    options: ['ออกซิเจน', 'ไนโตรเจน', 'คาร์บอนไดออกไซด์', 'ฮีเลียม'],
    correctIndex: 2
  },
  {
    id: 'm3',
    subject: 'math',
    subjectLabel: 'คณิต',
    prompt: '144 ÷ 12 = ?',
    options: ['11', '12', '13', '14'],
    correctIndex: 1
  },
  {
    id: 't3',
    subject: 'thai',
    subjectLabel: 'ภาษาไทย',
    prompt: "'น้ำขึ้นให้รีบตัก' หมายถึง?",
    options: ['ประหยัดน้ำ', 'รีบคว้าโอกาสดี', 'ทำงานหนัก', 'ช่วยเพื่อน'],
    correctIndex: 1
  },
  {
    id: 's3',
    subject: 'science',
    subjectLabel: 'วิทย์',
    prompt: 'น้ำเดือดที่อุณหภูมิกี่องศา?',
    options: ['0 °C', '50 °C', '90 °C', '100 °C'],
    correctIndex: 3
  },
  {
    id: 'm4',
    subject: 'math',
    subjectLabel: 'คณิต',
    prompt: '7 × 9 = ?',
    options: ['56', '63', '72', '49'],
    correctIndex: 1
  },
  {
    id: 't4',
    subject: 'thai',
    subjectLabel: 'ภาษาไทย',
    prompt: "คำใดแปลว่า 'ดวงอาทิตย์'?",
    options: ['ศศิธร', 'ทินกร', 'วารี', 'พสุธา'],
    correctIndex: 1
  },
  {
    id: 's4',
    subject: 'science',
    subjectLabel: 'วิทย์',
    prompt: 'แรงที่ดึงวัตถุลงสู่พื้นโลกคือ?',
    options: ['แรงเสียดทาน', 'แรงโน้มถ่วง', 'แรงแม่เหล็ก', 'แรงลอยตัว'],
    correctIndex: 1
  }
];

const SHOUT_CALLOUTS_NITRO = ['ลำแสงไนโตร พุ่งเลย!!', 'ฮ่าๆ เร็วทะลุคลาส!!', 'ซิ่งสายฟ้าฟาด!!'];
const SHOUT_CALLOUTS_SKID = ['แว้ก!! ลื่นปื๊ดๆ!', 'อุ๊ยตาย! เบรคหัวทิ่ม!'];

export interface RaceDurationOption {
  id: string;
  label: string;
  seconds: number;
  distance: number;
  desc: string;
}

export const RACE_DURATION_OPTIONS: RaceDurationOption[] = [
  { id: '30s', label: '30 วินาที', seconds: 30, distance: 1800, desc: 'ซิ่งสปรินต์ (~3-5 ข้อ)' },
  { id: '60s', label: '1 นาที', seconds: 60, distance: 3600, desc: '⚡ มาตรฐานคลาส (~8-12 ข้อ)' },
  { id: '90s', label: '1.5 นาที', seconds: 90, distance: 5400, desc: 'สนุกเข้มข้น (~12-16 ข้อ)' },
  { id: '120s', label: '2 นาที', seconds: 120, distance: 7200, desc: 'ศึกมาราธอน (~16-22 ข้อ)' },
  { id: '180s', label: '3 นาที', seconds: 180, distance: 10800, desc: 'เก็บแต้มจุใจ (~25-30 ข้อ)' },
];

export const DEFAULT_RACE_DURATION = RACE_DURATION_OPTIONS[1]; // 1 นาที (60 วินาที)
const TRACK_LENGTH_METERS = 3600;
const LANE_OFFSETS = [-48, 0, 48];

const KAHOOT_BUTTON_STYLES = [
  { bg: 'bg-[#D93348] hover:bg-[#D93348]', shape: '▲' },
  { bg: 'bg-[#1B6FE0] hover:bg-[#1D4ED8]', shape: '◆' },
  { bg: 'bg-[#F2A516] hover:bg-[#B87800]', shape: '●' },
  { bg: 'bg-[#168A4A] hover:bg-[#15803D]', shape: '■' }
];

// ============================================================================
// PURE WEB AUDIO API SYNTHESIZER ENGINE
// ============================================================================

class WebAudioSynthEngine {
  private ctx: AudioContext | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private motorFilter: BiquadFilterNode | null = null;
  private isMuted: boolean = false;
  private isMotorRunning: boolean = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.motorGain && this.ctx) {
      this.motorGain.gain.setTargetAtTime(muted ? 0 : 0.045, this.ctx.currentTime, 0.04);
    }
  }

  public startMotor() {
    const ctx = this.ensureContext();
    if (!ctx || this.isMotorRunning) return;

    try {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(62, ctx.currentTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, ctx.currentTime);

      gain.gain.setValueAtTime(this.isMuted ? 0 : 0.045, ctx.currentTime);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      this.motorOsc = osc;
      this.motorFilter = filter;
      this.motorGain = gain;
      this.isMotorRunning = true;
    } catch {
      // Ignore autoplay errors
    }
  }

  public updateMotorPitch(speedKmh: number, isNitro: boolean) {
    if (!this.ctx || !this.motorOsc || !this.motorFilter || !this.isMotorRunning) return;
    const now = this.ctx.currentTime;
    const targetFreq = Math.min(220, 48 + speedKmh * 0.36 + (isNitro ? 35 : 0));
    const targetCutoff = isNitro ? 680 : 260;
    this.motorOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    this.motorFilter.frequency.setTargetAtTime(targetCutoff, now, 0.05);
  }

  public stopMotor() {
    if (this.motorOsc) {
      try {
        this.motorOsc.stop();
        this.motorOsc.disconnect();
      } catch {
        // Ignore
      }
      this.motorOsc = null;
    }
    this.isMotorRunning = false;
  }

  public playCoinChime() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.setValueAtTime(1318.51, now + 0.075);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.39);
  }

  public playTurboWhoosh() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.65;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(3.2, now);
    bandpass.frequency.setValueAtTime(220, now);
    bandpass.frequency.exponentialRampToValueAtTime(1800, now + 0.32);
    bandpass.frequency.exponentialRampToValueAtTime(480, now + duration);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.24, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    whiteNoise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    whiteNoise.start(now);
    whiteNoise.stop(now + duration);
  }

  public playComicSkid() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(190, now + 0.14);
    osc.frequency.linearRampToValueAtTime(250, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.48);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playLaneHop() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.09);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playRaceWinFanfare() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [
      { freq: 523.25, delay: 0, dur: 0.13 },
      { freq: 659.25, delay: 0.13, dur: 0.13 },
      { freq: 783.99, delay: 0.26, dur: 0.13 },
      { freq: 1046.5, delay: 0.4, dur: 0.42 }
    ];

    notes.forEach((n) => {
      const now = ctx.currentTime + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + n.dur + 0.02);
    });
  }
}

// ============================================================================
// พรีวิวตัวละครแต่งตัวและรถซิ่งแบบ SVG การ์ตูนขอบหนา (RacerAvatarPreview)
// ============================================================================

function RacerAvatarPreview({
  vehicle,
  helmet,
  suitColor,
  eyewear,
  size = 'md'
}: {
  vehicle: VehicleType;
  helmet: HelmetType;
  suitColor: SuitColorType;
  eyewear: EyewearType;
  size?: 'sm' | 'md' | 'lg';
}) {
  const theme = getSuitTheme(suitColor);
  const sizeClass =
    size === 'sm'
      ? 'w-14 h-14'
      : size === 'lg'
      ? 'w-28 h-24 sm:w-32 sm:h-28'
      : 'w-20 h-16';

  return (
    <div
      className={`${sizeClass} bg-sky-100 border-3 border-[#2B2A33] rounded-2xl flex items-center justify-center overflow-hidden relative shrink-0 shadow-[2px_2px_0px_#0F172A]`}
    >
      <svg viewBox="-65 -85 130 115" className="w-full h-full">
        {/* พื้นถนนเล็กๆ */}
        <ellipse cx="0" cy="22" rx="46" ry="8" fill="rgba(15,23,42,0.18)" />

        {/* ผ้าคลุมฮีโร่ */}
        <path
          d="M -8 -26 Q -38 -36 -54 -20 L -46 -4 Q -25 -10 -8 -12 Z"
          fill={theme.secondary}
          stroke="#0F172A"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* ลำตัวผู้ขับ */}
        <rect
          x="-14"
          y="-34"
          width="24"
          height="24"
          rx="7"
          fill={theme.primary}
          stroke="#0F172A"
          strokeWidth="3.5"
        />

        {/* รถที่ขี่ (4 แบบ) */}
        {vehicle === 'gokart' && (
          <g>
            <path
              d="M -42 -8 L -28 -2 L -28 8 L -42 4 Z"
              fill="#64748B"
              stroke="#0F172A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M -34 14 L -30 -8 L -8 -8 L 14 2 L 34 -14 L 44 6 L 40 16 Z"
              fill={theme.primary}
              stroke="#0F172A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M -16 4 L 8 4 L 4 12 L -20 12 Z"
              fill={theme.secondary}
              stroke="#0F172A"
              strokeWidth="3"
            />
          </g>
        )}

        {vehicle === 'tricycle' && (
          <g>
            <rect
              x="-38"
              y="-14"
              width="16"
              height="20"
              rx="4"
              fill="#FACC15"
              stroke="#0F172A"
              strokeWidth="3.5"
            />
            <path
              d="M -24 14 L -4 -8 L 24 14 M 16 -22 L 28 14"
              stroke={theme.primary}
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
        )}

        {vehicle === 'scooter' && (
          <g>
            <path
              d="M -34 12 Q -32 -6 -12 -4 L 16 8 L 24 -22 L 30 -22 L 24 14 L -30 14 Z"
              fill={theme.primary}
              stroke="#0F172A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <rect
              x="-42"
              y="2"
              width="14"
              height="8"
              rx="3"
              fill="#F97316"
              stroke="#0F172A"
              strokeWidth="3"
            />
          </g>
        )}

        {vehicle === 'ufo' && (
          <g>
            <ellipse
              cx="0"
              cy="8"
              rx="44"
              ry="13"
              fill={theme.primary}
              stroke="#0F172A"
              strokeWidth="3.5"
            />
            <ellipse
              cx="0"
              cy="8"
              rx="28"
              ry="6"
              fill={theme.secondary}
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <circle cx="-22" cy="10" r="3.5" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
            <circle cx="0" cy="12" r="3.5" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
            <circle cx="22" cy="10" r="3.5" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
          </g>
        )}

        {/* ล้อรถ (ยกเว้น UFO) */}
        {vehicle !== 'ufo' && (
          <g>
            <circle cx="-23" cy="16" r="11" fill="#1E293B" stroke="#0F172A" strokeWidth="3.5" />
            <circle cx="-23" cy="16" r="4.5" fill="#FACC15" />
            <circle cx="26" cy="16" r="11" fill="#1E293B" stroke="#0F172A" strokeWidth="3.5" />
            <circle cx="26" cy="16" r="4.5" fill="#FACC15" />
          </g>
        )}

        {/* ใบหน้า */}
        <circle
          cx="-1"
          cy="-48"
          r="16"
          fill="#FDE68A"
          stroke="#0F172A"
          strokeWidth="3.5"
        />

        {/* หมวกแฟนซี 4 แบบ */}
        {helmet === 'hero' && (
          <g>
            <path
              d="M -18 -50 A 17 17 0 1 1 16 -50 Z"
              fill={theme.helmetHex}
              stroke="#0F172A"
              strokeWidth="3.5"
            />
            <path
              d="M 5 -64 L 15 -79 L 13 -60 Z"
              fill="#FACC15"
              stroke="#0F172A"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {helmet === 'dino' && (
          <g>
            <path
              d="M -18 -50 A 17 17 0 1 1 16 -50 Z"
              fill="#22C55E"
              stroke="#0F172A"
              strokeWidth="3.5"
            />
            <path
              d="M -14 -63 L -8 -75 L -2 -65 L 5 -77 L 11 -63 Z"
              fill="#FACC15"
              stroke="#0F172A"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {helmet === 'cat' && (
          <g>
            <path
              d="M -18 -50 A 17 17 0 1 1 16 -50 Z"
              fill={theme.primary}
              stroke="#0F172A"
              strokeWidth="3.5"
            />
            <path
              d="M -14 -59 L -16 -76 L -3 -64 Z"
              fill={theme.secondary}
              stroke="#0F172A"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M 2 -64 L 14 -76 L 14 -59 Z"
              fill={theme.secondary}
              stroke="#0F172A"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {helmet === 'crown' && (
          <g>
            <path
              d="M -14 -60 L -16 -77 L -6 -68 L 0 -80 L 6 -68 L 16 -77 L 14 -60 Z"
              fill="#FACC15"
              stroke="#0F172A"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-68" r="3" fill="#EF4444" />
          </g>
        )}

        {/* แว่นตา / ดวงตา */}
        {eyewear === 'none' && (
          <g>
            <circle cx="6" cy="-47" r="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="7.5" cy="-47" r="2" fill="#0F172A" />
          </g>
        )}

        {eyewear === 'visor' && (
          <rect
            x="-4"
            y="-53"
            width="20"
            height="8"
            rx="3"
            fill="#38BDF8"
            stroke="#0F172A"
            strokeWidth="2.8"
          />
        )}

        {eyewear === 'star' && (
          <g>
            <circle cx="7" cy="-48" r="6" fill="#FACC15" stroke="#0F172A" strokeWidth="2.8" />
            <circle cx="7" cy="-48" r="2" fill="#EF4444" />
          </g>
        )}
      </svg>
    </div>
  );
}

// ============================================================================
// หน้าจอนักเรียน: แต่งตัว + เลือกรถ + รอครูกดเริ่ม + จอยตอบคำถามขณะแข่ง
// ============================================================================

interface StudentControllerPadProps {
  roomPin: string;
  syncedState: SyncedRoomState;
  onSendAction: (action: StudentControllerAction) => void | Promise<StudentActionResult | null>;
  isEmbeddedInSplit?: boolean;
}

export function StudentControllerPad({
  roomPin,
  syncedState,
  onSendAction,
  isEmbeddedInSplit = false
}: StudentControllerPadProps) {
  const [studentId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'stu_guest';
    const saved = sessionStorage.getItem('classplus_student_id');
    if (saved) return saved;
    const generated = `stu_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('classplus_student_id', generated);
    return generated;
  });

  const [studentName, setStudentName] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return params.get('name') || sessionStorage.getItem('classplus_student_name') || '';
  });

  const [vehicle, setVehicle] = useState<VehicleType>('gokart');
  const [helmet, setHelmet] = useState<HelmetType>('hero');
  const [suitColor, setSuitColor] = useState<SuitColorType>('red');
  const [eyewear, setEyewear] = useState<EyewearType>('none');

  const [hasJoined, setHasJoined] = useState<boolean>(false);
  const [isEditingCostume, setIsEditingCostume] = useState<boolean>(false);
  const [localSynth] = useState(() => new WebAudioSynthEngine());

  const syncProfileToServer = useCallback(
    (
      nextName: string,
      nextVehicle: VehicleType,
      nextHelmet: HelmetType,
      nextSuitColor: SuitColorType,
      nextEyewear: EyewearType
    ) => {
      const cleanName = nextName.trim() || 'นักซิ่งสายฟ้า';
      if (typeof window !== 'undefined') sessionStorage.setItem('classplus_student_name', cleanName);

      const studentPayload = {
        id: studentId,
        name: cleanName,
        vehicle: nextVehicle,
        helmet: nextHelmet,
        suitColor: nextSuitColor,
        eyewear: nextEyewear
      };

      onSendAction({
        type: 'JOIN_OR_UPDATE_PROFILE',
        student: studentPayload
      });

      fetch(`/api/rooms/${roomPin}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(studentPayload)
      })
        .then((res) => res.json())
        .then((data) => {
          if (data?.room) {
            // sync complete
          }
        })
        .catch(() => {});
    },
    [onSendAction, roomPin, studentId]
  );

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentName.trim() || `นักซิ่ง #${studentId.slice(-3)}`;
    setStudentName(cleanName);
    setHasJoined(true);
    setIsEditingCostume(false);
    localSynth.playCoinChime();
    syncProfileToServer(cleanName, vehicle, helmet, suitColor, eyewear);
  };

  const handleUpdateAppearance = (
    nextVehicle: VehicleType,
    nextHelmet: HelmetType,
    nextSuit: SuitColorType,
    nextEye: EyewearType
  ) => {
    setVehicle(nextVehicle);
    setHelmet(nextHelmet);
    setSuitColor(nextSuit);
    setEyewear(nextEye);
    localSynth.playLaneHop();
    if (hasJoined) {
      syncProfileToServer(studentName, nextVehicle, nextHelmet, nextSuit, nextEye);
    }
  };

  const [localCooldown, setLocalCooldown] = useState<boolean>(false);
  const [localChosenIdx, setLocalChosenIdx] = useState<number | null>(null);
  const [localStatus, setLocalStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [localCallout, setLocalCallout] = useState<string>('');

  const { phase, currentQuestion, students, playerStats } = syncedState;
  const myStat = students?.[studentId] || playerStats;
  const joinedCount = Object.keys(students || {}).length;
  const laneNames = ['เลนบน', 'เลนกลาง', 'เลนล่าง'];

  // Auto-reset whenever new question appears
  const prevPromptRef = useRef<string>(currentQuestion?.prompt || '');
  useEffect(() => {
    if (currentQuestion?.prompt && currentQuestion.prompt !== prevPromptRef.current) {
      prevPromptRef.current = currentQuestion.prompt;
      setLocalCooldown(false);
      setLocalChosenIdx(null);
      setLocalStatus('idle');
      setLocalCallout('');
    }
  }, [currentQuestion?.prompt]);

  const handlePressAnswer = (idx: number) => {
    if (localCooldown) return;
    setLocalCooldown(true);
    setLocalChosenIdx(idx);
    localSynth.playLaneHop();
    const questionAtPress = currentQuestion?.prompt;

    const showResult = (isCorrect: boolean) => {
      if (questionAtPress !== prevPromptRef.current) return; // โจทย์เปลี่ยนแล้ว
      setLocalStatus(isCorrect ? 'correct' : 'wrong');
      setLocalCallout(isCorrect ? 'ถูกต้อง! ไนโตรทำงาน!' : 'ผิดจ้า! ระวังตกเลน!');
      window.setTimeout(() => {
        setLocalCooldown(false);
        setLocalStatus('idle');
        setLocalChosenIdx(null);
        setLocalCallout('');
      }, isCorrect ? 650 : 850);
    };

    const sent = onSendAction({
      type: 'ANSWER',
      studentId,
      studentName: studentName.trim() || 'นักซิ่งสายฟ้า',
      choiceIndex: idx
    });

    // เล่นบนเครื่องเดียวกับครู (สถานะไม่ผ่านเซิร์ฟเวอร์) ยังมีเฉลยในเครื่อง → ตอบผลทันที
    const localAnswer = currentQuestion?.correctIndex;
    if (typeof localAnswer === 'number' && localAnswer >= 0) {
      showResult(idx === localAnswer);
      return;
    }
    // มือถือ: รอผลตรวจจากเซิร์ฟเวอร์ ถ้าเน็ตหลุดก็ปลดล็อกปุ่มเองไม่ให้ค้าง
    setLocalCallout('กำลังตรวจคำตอบ…');
    let settled = false;
    const unlock = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      setLocalCooldown(false);
      setLocalChosenIdx(null);
      setLocalCallout('');
    }, 2500);
    Promise.resolve(sent).then((result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(unlock);
      if (result && typeof result.correct === 'boolean') showResult(result.correct);
      else {
        setLocalCooldown(false);
        setLocalChosenIdx(null);
        setLocalCallout('');
      }
    });
  };

  const handlePressLane = (delta: -1 | 1) => {
    localSynth.playLaneHop();
    onSendAction({
      type: 'LANE_CHANGE',
      studentId,
      studentName: studentName.trim() || 'นักซิ่งสายฟ้า',
      delta
    });
  };

  const handleExitRoom = () => {
    if (studentId) {
      onSendAction({
        type: 'REMOVE_STUDENT',
        studentId
      });
    }
    try {
      sessionStorage.removeItem('classplus_student_id');
      sessionStorage.removeItem('classplus_student_name');
    } catch {}
    if (typeof window !== 'undefined') {
      window.location.href = '/play';
    }
  };

  return (
    <div
      className={`${
        isEmbeddedInSplit ? 'h-full' : 'h-dvh w-screen'
      } bg-[#2B2A33] text-[#2B2A33] flex flex-col justify-between p-3 sm:p-4 select-none overflow-y-auto touch-manipulation`}
    >
      {/* แถบสถานะบนสุด กระชับ ไม่ล้น */}
      <div className="bg-[#FFFFFF] comic-border-sm rounded-xl px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="bg-[#F2A516] border-2 border-[#2B2A33] px-2 py-0.5 rounded-md font-mono-tabular font-black text-xs shrink-0">
            PIN {roomPin}
          </span>
          <span className="font-extrabold text-sm truncate">
            {studentName || 'ตั้งชื่อนักซิ่ง'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 font-mono-tabular text-xs font-black shrink-0">
          {syncedState.remainingTimeSec !== undefined && syncedState.remainingTimeSec > 0 && (
            <span className="bg-amber-200 border-2 border-[#2B2A33] px-2 py-0.5 rounded-md flex items-center gap-1 font-bold">
              ⏱️ {Math.floor(syncedState.remainingTimeSec / 60)}:
              {String(syncedState.remainingTimeSec % 60).padStart(2, '0')}
            </span>
          )}
          {phase === 'PLAYING' || phase === 'PAUSED' ? (
            <>
              <span className="bg-[#168A4A] border-2 border-[#2B2A33] px-2 py-0.5 rounded-md">
                ที่ {myStat.rank}
              </span>
              <span
                className={`border-2 border-[#2B2A33] px-2 py-0.5 rounded-md ${
                  myStat.isNitro ? 'bg-[#D93348] text-white' : 'bg-white'
                }`}
              >
                {myStat.speedKmh} กม./ชม.
              </span>
            </>
          ) : (
            <span className="bg-[#5BA8F5] border-2 border-[#2B2A33] px-2 py-0.5 rounded-md flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span>ในห้อง {Math.max(joinedCount, hasJoined ? 1 : 0)} คน</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleExitRoom}
            className="touch-hit bg-rose-100 hover:bg-rose-200 text-rose-700 border-2 border-[#2B2A33] px-3 py-2 rounded-md text-xs font-black cursor-pointer"
            title="ออกจากห้อง / เปลี่ยนชื่อ"
          >
            ออก
          </button>
        </div>
      </div>

      {/* ====================================================================
          1. หน้าห้องรอเริ่ม (TITLE_MENU) หรือยังไม่ได้กดเข้าร่วม: แต่งตัว + เลือกรถ
          ==================================================================== */}
      {(!hasJoined || phase === 'TITLE_MENU') && (
        <div className="my-auto w-full max-w-md mx-auto bg-[#FFFFFF] comic-border rounded-2xl p-4 sm:p-5 space-y-3.5">
          {/* ส่วนหัว + พรีวิวตัวละคร */}
          <div className="flex items-center gap-3.5 bg-white comic-border-sm rounded-xl p-3">
            <RacerAvatarPreview
              vehicle={vehicle}
              helmet={helmet}
              suitColor={suitColor}
              eyewear={eyewear}
              size="lg"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="inline-block bg-[#F2A516] border-2 border-[#2B2A33] px-2 py-0.5 rounded text-[11px] font-black">
                แต่งตัว & เลือกรถซิ่ง
              </div>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="พิมพ์ชื่อเล่นของคุณ..."
                maxLength={16}
                className="w-full bg-slate-50 border-2 border-[#2B2A33] rounded-lg px-2.5 py-1.5 text-sm sm:text-base font-extrabold text-[#2B2A33] focus:outline-none focus:bg-yellow-50"
              />
            </div>
          </div>

          {/* ถ้านักเรียนกดเข้าร่วมแล้ว และไม่ได้เปิดแก้ไขชุด แสดงหน้ารอคุณครูกดเริ่ม */}
          {hasJoined && phase === 'TITLE_MENU' && !isEditingCostume ? (
            <div className="space-y-3 text-center py-2">
              <div className="bg-[#E5F2EA] border-3 border-[#2B2A33] rounded-xl p-4 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 bg-[#168A4A] border-2 border-[#2B2A33] px-3 py-0.5 rounded-full text-xs font-black">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>เข้าห้องแข่งสำเร็จแล้ว!</span>
                </div>
                <div className="font-[family-name:var(--font-prompt)] font-black text-xl text-[#2B2A33]">
                  รอคุณครูกดเริ่มการแข่งขัน...
                </div>
                <div className="text-xs font-extrabold text-[#15803D]">
                  ดูตัวละครของคุณบนจอคุณครูได้เลย!
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditingCostume(true)}
                className="w-full comic-button bg-[#F2A516] text-[#2B2A33] py-3 rounded-xl font-[family-name:var(--font-prompt)] font-black text-base flex items-center justify-center gap-2 touch-manipulation"
              >
                <Sparkles className="w-5 h-5" />
                <span>เปลี่ยนชุด / เปลี่ยนรถที่ขี่</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-3">
              {/* เลือกรถที่ขี่ (4 คัน) */}
              <div>
                <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                  1. เลือกรถคู่ใจ
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {VEHICLE_OPTIONS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleUpdateAppearance(v.id, helmet, suitColor, eyewear)}
                      className={`comic-button rounded-xl py-2 px-2.5 text-left flex items-center gap-2 touch-manipulation ${
                        vehicle === v.id ? 'bg-[#F2A516]' : 'bg-white'
                      }`}
                    >
                      <span className="text-lg shrink-0">{v.badge}</span>
                      <span className="font-[family-name:var(--font-prompt)] font-black text-xs sm:text-sm truncate">
                        {v.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* เลือกหมวกแฟนซี (4 แบบ) */}
              <div>
                <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                  2. เลือกหมวกเท่ๆ
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {HELMET_OPTIONS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleUpdateAppearance(vehicle, h.id, suitColor, eyewear)}
                      className={`comic-button rounded-xl py-2 px-2.5 text-left flex items-center gap-2 touch-manipulation ${
                        helmet === h.id ? 'bg-[#5BA8F5]' : 'bg-white'
                      }`}
                    >
                      <span className="text-base shrink-0">{h.badge}</span>
                      <span className="font-[family-name:var(--font-prompt)] font-black text-xs sm:text-sm truncate">
                        {h.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* เลือกสีชุด & แว่นตา */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                    3. สีชุดและผ้าคลุม
                  </div>
                  <div className="flex items-center gap-2">
                    {SUIT_COLOR_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleUpdateAppearance(vehicle, helmet, c.id, eyewear)}
                        style={{ backgroundColor: c.primary }}
                        className={`touch-hit w-11 h-11 rounded-full border-3 border-[#2B2A33] transition-transform touch-manipulation ${
                          suitColor === c.id ? 'scale-115 ring-2 ring-[#2B2A33]' : 'opacity-80'
                        }`}
                        aria-label={c.label}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                    4. แว่นตาซิ่ง
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {EYEWEAR_OPTIONS.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => handleUpdateAppearance(vehicle, helmet, suitColor, e.id)}
                        className={`comic-button min-h-[48px] rounded-lg py-2 px-1.5 text-[11px] font-black truncate touch-manipulation ${
                          eyewear === e.id ? 'bg-[#F2A516]' : 'bg-white'
                        }`}
                      >
                        {e.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                onClick={(e) => handleJoinSubmit(e)}
                className="w-full comic-button bg-[#168A4A] hover:bg-[#168A4A] text-[#2B2A33] py-3.5 rounded-xl font-[family-name:var(--font-prompt)] font-black text-lg flex items-center justify-center gap-2 touch-manipulation"
              >
                <Zap className="w-5 h-5 fill-[#F2A516]" />
                <span>{hasJoined ? 'บันทึกชุดแล้วรอเริ่มแข่ง!' : 'พร้อมเข้าห้องรอแข่ง!'}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* ====================================================================
          2. หน้าจอยควบคุมขณะแข่ง: มือถือเรียงแนวตั้ง 1 คอลัมน์ / iPad เรียงกริด 2x2
          ==================================================================== */}
      {hasJoined && (phase === 'PLAYING' || phase === 'PAUSED') && (
        <div className="flex-1 flex flex-col justify-between gap-2.5 my-2 min-h-0">
          {/* ปุ่มเปลี่ยนเลนขนาดใหญ่ */}
          <div className="bg-[#FFFFFF] comic-border-sm rounded-2xl p-2.5 shrink-0">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handlePressLane(-1)}
                className="comic-button bg-[#5BA8F5] text-[#2B2A33] h-12 sm:h-14 rounded-xl font-[family-name:var(--font-prompt)] font-black text-base sm:text-lg flex items-center justify-center gap-1.5 active:scale-95 touch-manipulation"
              >
                <ArrowUp className="w-6 h-6 stroke-[3]" />
                <span>เลนบน</span>
              </button>

              <button
                type="button"
                onClick={() => handlePressLane(1)}
                className="comic-button bg-[#F2A516] text-[#2B2A33] h-12 sm:h-14 rounded-xl font-[family-name:var(--font-prompt)] font-black text-base sm:text-lg flex items-center justify-center gap-1.5 active:scale-95 touch-manipulation"
              >
                <ArrowDown className="w-6 h-6 stroke-[3]" />
                <span>เลนล่าง</span>
              </button>
            </div>
          </div>

          {/* แถบโจทย์สั้นกระชับ */}
          {(() => {
            const isAnsweringDisabled = localCooldown;
            const effectiveStatus = localCooldown ? localStatus : 'idle';
            const effectiveChosenIdx = localCooldown ? localChosenIdx : null;
            const effectiveCallout = localCallout;

            return (
              <>
                <div
                  className={`comic-border-sm rounded-xl px-3.5 py-2 flex items-center justify-between shrink-0 ${
                    effectiveStatus === 'correct'
                      ? 'bg-[#168A4A] text-[#2B2A33]'
                      : effectiveStatus === 'wrong'
                      ? 'bg-[#D93348] text-white'
                      : 'bg-[#FFFFFF] text-[#2B2A33]'
                  }`}
                >
                  <div className="font-[family-name:var(--font-prompt)] font-black text-base sm:text-lg truncate pr-2">
                    {effectiveStatus !== 'idle' && effectiveCallout
                      ? effectiveCallout
                      : (currentQuestion?.prompt || 'เตรียมพร้อมซิ่ง!')}
                  </div>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-black/10 shrink-0">
                    {laneNames[myStat.lane] || 'เลนกลาง'}
                  </span>
                </div>

                {/* ปุ่มคำตอบ: มือถือ (grid-cols-1 แนวตั้งกดง่าย) | iPad/แท็บเล็ต (sm:grid-cols-2 กริด 2x2 พอดีจอ) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5 flex-1 min-h-0 max-h-[460px] my-auto">
                  {currentQuestion?.options?.map((opt, idx) => {
                    const style = KAHOOT_BUTTON_STYLES[idx] || KAHOOT_BUTTON_STYLES[0];
                    const isChosen = effectiveChosenIdx === idx;
                    const isCorrectOption = idx === currentQuestion.correctIndex;

                    let overrideClass = `${style.bg} text-white`;
                    if (effectiveStatus !== 'idle') {
                      if (isCorrectOption) {
                        overrideClass = 'bg-[#168A4A] text-[#2B2A33] scale-102';
                      } else if (isChosen && effectiveStatus === 'wrong') {
                        overrideClass = 'bg-[#A3202F] text-white opacity-90';
                      } else {
                        overrideClass = 'bg-slate-700 text-slate-400 opacity-60';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isAnsweringDisabled}
                        onClick={() => handlePressAnswer(idx)}
                        className={`comic-button rounded-2xl px-4 py-3 sm:p-5 flex sm:flex-col items-center sm:items-start justify-between text-left transition-all touch-manipulation cursor-pointer ${overrideClass}`}
                      >
                        <span className="text-2xl sm:text-3xl font-black leading-none drop-shadow shrink-0">
                          {style.shape}
                        </span>
                        <span className="font-[family-name:var(--font-prompt)] font-black text-lg sm:text-2xl md:text-3xl truncate max-w-full">
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ====================================================================
          3. เมื่อจบการแข่งขัน (ROUND_SUMMARY)
          ==================================================================== */}
      {hasJoined && phase === 'ROUND_SUMMARY' && (
        <div className="my-auto w-full max-w-sm mx-auto bg-[#FFFFFF] comic-border rounded-2xl p-6 text-center space-y-4">
          <div className="flex justify-center">
            <RacerAvatarPreview
              vehicle={vehicle}
              helmet={helmet}
              suitColor={suitColor}
              eyewear={eyewear}
              size="lg"
            />
          </div>
          <Trophy className="w-12 h-12 text-[#F2A516] mx-auto" />
          <h2 className="font-[family-name:var(--font-prompt)] font-black text-3xl text-[#2B2A33]">
            อันดับที่ #{myStat.rank}
          </h2>
          <div className="font-mono-tabular text-base font-extrabold text-[#15803D]">
            ความแม่นยำ {myStat.accuracyPct}%
          </div>
          <div className="text-xs font-extrabold text-slate-600">
            รอคุณครูกดเริ่มรอบถัดไป...
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION (จอครู + ห้องรอนักเรียน Kahoot Lobby + สนามแข่ง 2D Canvas)
// ============================================================================

interface ThunderRacingGameProps {
  initialMode?: PlayMode;
}

const subscribeNoop = () => () => {};
const RACING_HOST_PIN_KEY = 'classplus_racing_host_pin';

/**
 * ประตูก่อนเข้าเกม (แก้บัคตรวจ 2026-11-21)
 * - ทุกห้องต้องมี PIN ใน URL: เดิม fallback เป็น 8899 → ครูทุกคนชนห้องเดียวกัน / นักเรียนหลงห้อง
 * - ครูไม่มี PIN → สุ่ม PIN 4 หลักต่อแท็บ (รีเฟรชแล้วได้ห้องเดิม) แล้วใส่ ?room= ใน URL
 * - นักเรียนไม่มี PIN → ไปหน้า /play (ช่องใส่ Game PIN กลาง)
 * - เรนเดอร์หลัง mount เท่านั้น (ตัวเกมอ่าน window.location ตอน render → เดิม HTML server/client ไม่ตรงกัน)
 */
export default function ThunderRacingGame(props: ThunderRacingGameProps = {}) {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  if (!mounted) {
    return (
      <div className="w-screen h-dvh bg-[#2B2A33] flex items-center justify-center text-white font-bold">กำลังเตรียมห้องแข่ง…</div>
    );
  }
  return <RacingRoomGate {...props} />;
}

function RacingRoomGate(props: ThunderRacingGameProps) {
  const [decision] = useState<'play' | 'need-pin'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room') || params.get('pin')) return 'play';
    const m = params.get('mode');
    if (props.initialMode === 'student_pad' || m === 'student' || m === 'student_pad') return 'need-pin';
    let pin = '';
    try {
      pin = sessionStorage.getItem(RACING_HOST_PIN_KEY) || '';
    } catch {}
    if (!/^\d{4}$/.test(pin) || pin === '8899') {
      pin = String(1000 + Math.floor(Math.random() * 9000));
      if (pin === '8899') pin = '8898';
      try {
        sessionStorage.setItem(RACING_HOST_PIN_KEY, pin);
      } catch {}
    }
    params.set('room', pin);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
    return 'play';
  });

  useEffect(() => {
    if (decision === 'need-pin') window.location.replace('/play');
  }, [decision]);

  if (decision === 'need-pin') {
    return (
      <div className="w-screen h-dvh bg-[#2B2A33] flex items-center justify-center text-white font-bold">ไปหน้าใส่ Game PIN…</div>
    );
  }
  return <ThunderRacingGameMain {...props} />;
}

function ThunderRacingGameMain({ initialMode }: ThunderRacingGameProps = {}) {
  const initialUrlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const [playMode, setPlayMode] = useState<PlayMode>(() => {
    const m = initialUrlParams.get('mode');
    if (m === 'student' || m === 'student_pad') return 'student_pad';
    if (m === 'split') return 'split';
    if (m === 'projector') return 'projector';
    if (m === 'device' || m === 'lobby') return 'device';
    if (initialMode) return initialMode;
    return 'device'; // ค่าเริ่มต้นเป็นโหมดห้องเรียน Kahoot (เชื่อมอุปกรณ์ + ห้องรอนักเรียน)
  });

  const [roomPin] = useState<string>(
    () => initialUrlParams.get('room') || initialUrlParams.get('pin') || ''
  );
  const isCleanEmbed = useMemo(() => initialUrlParams.get('embed') === 'true', [initialUrlParams]);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');

  // การแต่งตัวของตัวหลัก (เมื่อเล่นโหมดโปรเจกเตอร์หน้าห้อง หรือเป็นหัวหน้าทีม)
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>('gokart');
  const [selectedHelmet, setSelectedHelmet] = useState<HelmetType>('hero');
  const [selectedSuitColor, setSelectedSuitColor] = useState<SuitColorType>('red');
  const [selectedEyewear, setSelectedEyewear] = useState<EyewearType>('none');
  const [playerName, setPlayerName] = useState<string>('กัปตันสายฟ้า');

  // รายชื่อนักเรียนที่เข้ามาในห้องรอเริ่ม (Lobby)
  const [joinedStudents, setJoinedStudents] = useState<Record<string, StudentCustomization>>({});

  // เลือกระยะเวลาการแข่งขัน (30s, 60s, 90s, 120s, 180s)
  const [selectedDurationId, setSelectedDurationId] = useState<string>('60s');
  const [remainingTimeSec, setRemainingTimeSec] = useState<number>(60);

  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>('all');
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [copiedStudentLink, setCopiedStudentLink] = useState<boolean>(false);
  const [copiedTeacherLink, setCopiedTeacherLink] = useState<boolean>(false);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [networkPort, setNetworkPort] = useState<number | string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      fetch('/api/network-ip')
        .then((res) => res.json())
        .then((data) => {
          if (data?.hasLanIp && data?.lanIp) {
            setLanIp(data.lanIp);
          }
          if (data?.port) {
            setNetworkPort(data.port);
          }
        })
        .catch(() => {});
    }
  }, []);

  const [customQuizSets, setCustomQuizSets] = useState<QuizSet[]>(() => getAllMergedQuizSets());
  const [isRacingBankOpen, setIsRacingBankOpen] = useState(false);
  const [editingQuizForRacing, setEditingQuizForRacing] = useState<QuizSet | null>(null);
  const [selectedCustomQuizId, setSelectedCustomQuizId] = useState<string | null>(null);
  const [isOpenQuickQuizModal, setIsOpenQuickQuizModal] = useState<boolean>(false);
  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion>(QUESTION_BANK[0]);
  const [answerFeedback, setAnswerFeedback] = useState<{
    status: 'idle' | 'correct' | 'wrong';
    chosenIndex: number | null;
    calloutText: string;
  }>({ status: 'idle', chosenIndex: null, calloutText: '' });

  const [hudStats, setHudStats] = useState({
    speedKmh: 165,
    rank: 1,
    progressPct: 0,
    distanceMeters: 0,
    combo: 0,
    accuracyPct: 100,
    answeredCount: 0,
    isNitro: false,
    lane: 1
  });

  const [remoteSyncedState, setRemoteSyncedState] = useState<SyncedRoomState | null>(null);
  const [isRoomClosed, setIsRoomClosed] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  // SYSTEM-6A: บันทึก ปพ.5 ผ่านบัญชี + ห้องที่ตรวจแล้ว; id ในตารางอันดับ (รถครู/บอท/เครื่องนักเรียน) ไม่ใช่รหัสนักเรียน
  const racingGameSync = useGameGradebookSync();
  const racingSyncStatus = racingGameSync.busy ? 'กำลังตรวจห้องและรายชื่อ…' : racingGameSync.outcome?.message ?? null;

  const handleSyncRacingToGradebook = useCallback(() => {
    void racingGameSync.sync(
      'ฮีโร่สายฟ้า ซิ่งทะลุคลาส (Thunder Racing)',
      leaderboard.map((p) => ({ playerId: p.id, name: p.name, score: p.accuracy || 10 }))
    );
  }, [leaderboard, racingGameSync]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const synthRef = useRef<WebAudioSynthEngine | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const questionDeckRef = useRef<QuizQuestion[]>([]);
  const questionPointerRef = useRef<number>(0);
  const joinedStudentsRef = useRef<Record<string, StudentCustomization>>({});

  useEffect(() => {
    joinedStudentsRef.current = joinedStudents;
  }, [joinedStudents]);

  const simRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    trackLengthMeters: DEFAULT_RACE_DURATION.distance,
    targetDurationSec: DEFAULT_RACE_DURATION.seconds,
    vehicle: 'gokart' as VehicleType,
    helmet: 'hero' as HelmetType,
    suitColor: 'red' as SuitColorType,
    eyewear: 'none' as EyewearType,
    playerName: 'กัปตันสายฟ้า',
    raceElapsedSec: 0,
    hitstopTimer: 0,
    shakeTimer: 0,
    shakeMagnitude: 0,
    flashAlpha: 0,
    flashColor: '#FFFFFF',
    hudSyncAccumulator: 0,

    player: {
      x: 240,
      lane: 1,
      y: 0,
      targetY: 0,
      speed: 145,
      baseSpeed: 165,
      distance: 0,
      expression: 'normal' as ExpressionState,
      nitroTimer: 0,
      skidTimer: 0,
      wheelAngle: 0,
      capePhase: 0,
      shoutBubble: '',
      shoutTimer: 0,
      questionsAnswered: 0,
      correctAnswers: 0,
      combo: 0,
      finishTime: null as number | null
    },

    rivals: [] as RivalRacer[],
    clouds: [] as PuffCloud[],
    houses: [] as SuburbanHouse[],
    friends: [] as RoadsideFriend[],
    obstacles: [] as RoadObstacle[],
    particles: [] as Particle[],
    roadScrollX: 0
  });

  const currentRoomStateSnapshot: SyncedRoomState = useMemo(
    () => ({
      roomPin,
      phase: gameState,
      currentQuestion,
      students: joinedStudents,
      remainingTimeSec,
      totalTimeSec: RACE_DURATION_OPTIONS.find((o) => o.id === selectedDurationId)?.seconds ?? 60,
      playerStats: {
        name: playerName,
        vehicle: selectedVehicle,
        lane: hudStats.lane,
        speedKmh: hudStats.speedKmh,
        rank: hudStats.rank,
        combo: hudStats.combo,
        accuracyPct: hudStats.accuracyPct,
        distanceMeters: hudStats.distanceMeters,
        progressPct: hudStats.progressPct,
        isNitro: hudStats.isNitro,
        lastAnswerStatus: answerFeedback.status,
        lastChosenIndex: answerFeedback.chosenIndex,
        lastCallout: answerFeedback.calloutText
      }
    }),
    [roomPin, gameState, currentQuestion, joinedStudents, remainingTimeSec, selectedDurationId, playerName, selectedVehicle, hudStats, answerFeedback]
  );

  // เริ่มต้นระบบเสียงและฉากหลัง
  useEffect(() => {
    synthRef.current = new WebAudioSynthEngine();
    const sim = simRef.current;

    sim.clouds = Array.from({ length: 6 }, (_, i) => ({
      x: i * 260 + Math.random() * 80,
      y: 36 + (i % 3) * 28,
      scale: 0.75 + (i % 3) * 0.2,
      speed: 18 + (i % 4) * 6
    }));

    const wallPalette = ['#FEF3C7', '#FFEDD5', '#E0F2FE', '#FCE7F3', '#ECFCCB'];
    const roofPalette = ['#EF4444', '#2563EB', '#D97706', '#059669', '#7C3AED'];
    sim.houses = Array.from({ length: 9 }, (_, i) => ({
      x: i * 230,
      width: 135 + (i % 3) * 20,
      height: 82 + (i % 2) * 16,
      wallColor: wallPalette[i % wallPalette.length],
      roofColor: roofPalette[i % roofPalette.length],
      hasTree: i % 2 === 0
    }));

    const friendTypes: RoadsideFriend['type'][] = ['puppy', 'friend_a', 'friend_b', 'friend_c'];
    const shirtColors = ['#FFFFFF', '#38BDF8', '#F472B6', '#FACC15'];
    sim.friends = Array.from({ length: 7 }, (_, i) => ({
      x: i * 280 + 80,
      type: friendTypes[i % friendTypes.length],
      jumpPhase: i * 1.1,
      shirtColor: shirtColors[i % shirtColors.length]
    }));

    sim.particles = Array.from({ length: 130 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      maxSize: 16,
      alpha: 1,
      life: 0,
      maxLife: 0.5,
      color: '#EF4444',
      kind: 'flame',
      rotation: 0,
      vRot: 0
    }));

    // ดึงข้อมูลห้องเริ่มต้นจากเซิร์ฟเวอร์
    fetch(`/api/rooms/${roomPin}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.state?.students) {
          setJoinedStudents(data.state.students);
        }
      })
      .catch(() => {});

    return () => {
      synthRef.current?.stopMotor();
    };
  }, [roomPin]);

  useEffect(() => {
    simRef.current.vehicle = selectedVehicle;
    simRef.current.helmet = selectedHelmet;
    simRef.current.suitColor = selectedSuitColor;
    simRef.current.eyewear = selectedEyewear;
    simRef.current.playerName = playerName;
  }, [selectedVehicle, selectedHelmet, selectedSuitColor, selectedEyewear, playerName]);

  const buildQuestionDeck = useCallback((filter: SubjectFilter) => {
    let pool: QuizQuestion[] = [];
    if (selectedCustomQuizId) {
      const found = customQuizSets.find((s) => s.id === selectedCustomQuizId);
      if (found && found.questions.length > 0) {
        pool = convertQuizSetToRacingQuestions(found);
      }
    }
    if (pool.length === 0) {
      pool =
        filter === 'all'
          ? [...QUESTION_BANK]
          : QUESTION_BANK.filter((q) => q.subject === filter);
    }

    const head = pool.slice(0, 2);
    const tail = pool.slice(2).sort(() => Math.random() - 0.5);
    questionDeckRef.current = [...head, ...tail];
    questionPointerRef.current = 0;
    setCurrentQuestion(questionDeckRef.current[0] || pool[0] || QUESTION_BANK[0]);
  }, [selectedCustomQuizId, customQuizSets]);

  useEffect(() => {
    buildQuestionDeck(subjectFilter);
  }, [selectedCustomQuizId, buildQuestionDeck, subjectFilter]);

  const spawnParticle = useCallback(
    (
      x: number,
      y: number,
      vx: number,
      vy: number,
      color: string,
      kind: Particle['kind'],
      maxSize: number,
      maxLife: number
    ) => {
      const pool = simRef.current.particles;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.size = maxSize * 0.4;
          p.maxSize = maxSize;
          p.alpha = 1;
          p.life = 0;
          p.maxLife = maxLife;
          p.color = color;
          p.kind = kind;
          p.rotation = Math.random() * Math.PI * 2;
          p.vRot = (Math.random() - 0.5) * 8;
          break;
        }
      }
    },
    []
  );

  const changePlayerLane = useCallback((delta: number, studentId?: string) => {
    const sim = simRef.current;
    if (sim.phase !== 'PLAYING') return;

    // ถ้านักเรียนเป็นคนกดเปลี่ยนเลนของตัวเอง
    if (studentId) {
      const targetRival = sim.rivals.find((r) => r.id === studentId);
      if (targetRival) {
        const nextRivalLane = Math.max(0, Math.min(2, targetRival.lane + delta));
        targetRival.lane = nextRivalLane;
        targetRival.targetY = LANE_OFFSETS[nextRivalLane];
      }
    }

    const nextLane = Math.max(0, Math.min(2, sim.player.lane + delta));
    if (nextLane !== sim.player.lane) {
      sim.player.lane = nextLane;
      sim.player.targetY = LANE_OFFSETS[nextLane];
      setHudStats((prev) => ({ ...prev, lane: nextLane }));
      synthRef.current?.playLaneHop();
    }
  }, []);

  // เริ่มการแข่งขัน (ครูกดปุ่มเริ่มเกมเท่านั้น)
  const startNewRace = useCallback(
    (overrideVehicle?: VehicleType, overrideFilter?: SubjectFilter) => {
      // สถิติวิจัย: นับการเริ่มแข่ง + จำนวนนักเรียนที่เข้าห้อง (เฉพาะครูที่ยินยอม; มือถือนักเรียนไม่มีสถานะยินยอมจึงไม่นับ)
      trackResearch("live_game_opened", { game: "racing", count: Object.keys(joinedStudentsRef.current || {}).length });
      const activeVehicle = overrideVehicle ?? selectedVehicle;
      const activeFilter = overrideFilter ?? subjectFilter;

      const durationOpt =
        RACE_DURATION_OPTIONS.find((o) => o.id === selectedDurationId) ||
        DEFAULT_RACE_DURATION;

      buildQuestionDeck(activeFilter);
      setAnswerFeedback({ status: 'idle', chosenIndex: null, calloutText: '' });

      const sim = simRef.current;
      sim.phase = 'PLAYING';
      sim.trackLengthMeters = durationOpt.distance;
      sim.targetDurationSec = durationOpt.seconds;
      sim.raceElapsedSec = 0;
      setRemainingTimeSec(durationOpt.seconds);
      sim.hitstopTimer = 0;
      sim.shakeTimer = 0;
      sim.flashAlpha = 0;

      const studentList = Object.values(joinedStudentsRef.current);

      // หากมีนักเรียนเข้ามาในห้อง ให้คนแรกเป็นตัวนำกล้องหลัก และคนที่เหลือวิ่งเคียงข้างในสนาม!
      if (studentList.length > 0) {
        const lead = studentList[0];
        sim.playerName = lead.name;
        sim.vehicle = lead.vehicle;
        sim.helmet = lead.helmet;
        sim.suitColor = lead.suitColor;
        sim.eyewear = lead.eyewear;
        setPlayerName(lead.name);
        setSelectedVehicle(lead.vehicle);
        setSelectedHelmet(lead.helmet);
        setSelectedSuitColor(lead.suitColor);
        setSelectedEyewear(lead.eyewear);
      } else {
        sim.vehicle = activeVehicle;
      }

      sim.player = {
        x: 230,
        lane: 1,
        y: LANE_OFFSETS[1],
        targetY: LANE_OFFSETS[1],
        speed: 165,
        baseSpeed: 166,
        distance: 0,
        expression: 'normal',
        nitroTimer: 0,
        skidTimer: 0,
        wheelAngle: 0,
        capePhase: 0,
        shoutBubble: 'ออกตัวซิ่งเลย!!',
        shoutTimer: 1.4,
        questionsAnswered: 0,
        correctAnswers: 0,
        combo: 0,
        finishTime: null
      };

      // สร้างนักซิ่งจากนักเรียนที่เข้าร่วมจริง + เติมเพื่อนร่วมชั้น AI ให้ครบอย่างน้อย 4 คัน
      const humanRivals: RivalRacer[] = studentList.map((st, idx) => {
        const theme = getSuitTheme(st.suitColor);
        const startLane = idx % 3;
        return {
          id: st.id,
          name: st.name,
          nickname: st.name,
          isHumanStudent: true,
          vehicle: st.vehicle,
          helmet: st.helmet,
          suitColor: st.suitColor,
          eyewear: st.eyewear,
          primaryColor: theme.primary,
          secondaryColor: theme.secondary,
          helmetColor: theme.helmetHex,
          lane: startLane,
          y: LANE_OFFSETS[startLane],
          targetY: LANE_OFFSETS[startLane],
          distance: idx === 0 ? 0 : 4 + (idx % 3) * 4,
          speed: 165,
          baseSpeed: 165,
          laneTimer: 999,
          nitroTimer: 0,
          skidTimer: 0,
          expression: 'normal',
          shoutBubble: 'ลุยเลย!',
          shoutTimer: 1.2,
          finishTime: null,
          questionsAnswered: 0,
          correctAnswers: 0,
          combo: 0,
          accuracy: 100
        };
      });

      const aiTemplates: Omit<
        RivalRacer,
        'y' | 'targetY' | 'distance' | 'speed' | 'laneTimer' | 'nitroTimer' | 'skidTimer' | 'expression' | 'shoutBubble' | 'shoutTimer' | 'finishTime' | 'questionsAnswered' | 'correctAnswers' | 'combo'
      >[] = [
        {
          id: 'ai_tonkla',
          name: 'ต้นกล้า (บอท)',
          nickname: 'ต้นกล้า',
          isHumanStudent: false,
          vehicle: 'gokart',
          helmet: 'hero',
          suitColor: 'blue',
          eyewear: 'visor',
          primaryColor: '#2563EB',
          secondaryColor: '#38BDF8',
          helmetColor: '#1E40AF',
          lane: 0,
          baseSpeed: 172,
          accuracy: 90
        },
        {
          id: 'ai_namsai',
          name: 'น้ำใส (บอท)',
          nickname: 'น้ำใส',
          isHumanStudent: false,
          vehicle: 'scooter',
          helmet: 'cat',
          suitColor: 'pink',
          eyewear: 'star',
          primaryColor: '#EC4899',
          secondaryColor: '#FDE047',
          helmetColor: '#DB2777',
          lane: 2,
          baseSpeed: 167,
          accuracy: 86
        },
        {
          id: 'ai_punjun',
          name: 'ปั้นจั่น (บอท)',
          nickname: 'ปั้นจั่น',
          isHumanStudent: false,
          vehicle: 'ufo',
          helmet: 'dino',
          suitColor: 'green',
          eyewear: 'none',
          primaryColor: '#10B981',
          secondaryColor: '#A3E635',
          helmetColor: '#047857',
          lane: 0,
          baseSpeed: 162,
          accuracy: 82
        },
        {
          id: 'ai_khaopun',
          name: 'ข้าวปั้น (บอท)',
          nickname: 'ข้าวปั้น',
          isHumanStudent: false,
          vehicle: 'tricycle',
          helmet: 'crown',
          suitColor: 'purple',
          eyewear: 'none',
          primaryColor: '#8B5CF6',
          secondaryColor: '#F472B6',
          helmetColor: '#6D28D9',
          lane: 2,
          baseSpeed: 156,
          accuracy: 78
        }
      ];

      const otherHumans = humanRivals.slice(1);
      // มีนักเรียนจริงในห้อง → ไม่เติมบอท (เดิมบอทลงแข่งและขึ้นโพเดียม/บันทึกคะแนนปนกับนักเรียนจริง)
      // บอทใช้เฉพาะโหมดเล่นคนเดียวหน้าห้องที่ยังไม่มีนักเรียนเข้า
      const neededAiCount = studentList.length > 0 ? 0 : Math.max(0, 4 - otherHumans.length);
      const aiRivals: RivalRacer[] = aiTemplates.slice(0, neededAiCount).map((tpl, i) => ({
        ...tpl,
        y: LANE_OFFSETS[tpl.lane],
        targetY: LANE_OFFSETS[tpl.lane],
        distance: 6 + i * 5,
        speed: tpl.baseSpeed,
        laneTimer: 2 + i * 0.6,
        nitroTimer: 0,
        skidTimer: 0,
        expression: 'normal',
        shoutBubble: '',
        shoutTimer: 0,
        finishTime: null,
        questionsAnswered: 0,
        correctAnswers: 0,
        combo: 0
      }));

      sim.rivals = [...otherHumans, ...aiRivals];

      sim.obstacles = Array.from({ length: 12 }, (_, i) => ({
        id: i,
        x: 750 + i * 350,
        lane: i % 3,
        type: i % 3 === 1 ? 'boost_pad' : i % 2 === 0 ? 'puddle' : 'cone',
        triggered: false,
        wobblePhase: i * 0.7
      }));

      synthRef.current?.startMotor();
      setGameState('PLAYING');
    },
    [buildQuestionDeck, selectedDurationId, selectedVehicle, subjectFilter]
  );

  const finishRace = useCallback(() => {
    const sim = simRef.current;
    sim.phase = 'ROUND_SUMMARY';
    synthRef.current?.stopMotor();
    synthRef.current?.playRaceWinFanfare();

    const accuracyOf = (answered: number, correct: number) => (answered > 0 ? Math.round((correct / answered) * 100) : 0);
    const playerAccuracy = accuracyOf(sim.player.questionsAnswered, sim.player.correctAnswers);
    const trackMeters = sim.trackLengthMeters || TRACK_LENGTH_METERS;

    // ยังไม่เข้าเส้นชัย → ประมาณเวลาเข้าเส้นจากระยะที่เหลือเหมือนคันอื่น (เดิมใช้เวลาที่หมด → คนที่ยังไม่ถึงเส้นชัยได้ที่ 1 เสมอ)
    const playerTime =
      sim.player.finishTime ??
      sim.raceElapsedSec + Math.max(0, trackMeters - sim.player.distance) / (Math.max(60, sim.player.baseSpeed) / 3.6);

    const entries: LeaderboardEntry[] = [
      {
        id: 'player',
        name: sim.playerName,
        isPlayer: true,
        vehicle: sim.vehicle,
        helmet: sim.helmet,
        suitColor: sim.suitColor,
        eyewear: sim.eyewear,
        finishTime: Number(playerTime.toFixed(1)),
        accuracy: playerAccuracy
      },
      ...sim.rivals.map((r) => {
        const remainingMeters = Math.max(0, trackMeters - r.distance);
        const estimatedFinish =
          r.finishTime ?? sim.raceElapsedSec + remainingMeters / (r.baseSpeed / 3.6);
        return {
          id: r.id,
          name: r.name,
          isPlayer: r.isHumanStudent,
          vehicle: r.vehicle,
          helmet: r.helmet,
          suitColor: r.suitColor,
          eyewear: r.eyewear,
          finishTime: Number(estimatedFinish.toFixed(1)),
          accuracy: r.isHumanStudent ? accuracyOf(r.questionsAnswered, r.correctAnswers) : r.accuracy
        };
      })
    ];

    entries.sort((a, b) => a.finishTime - b.finishTime);
    setLeaderboard(entries);
    setGameState('ROUND_SUMMARY');
  }, []);

  const handleSelectAnswer = useCallback(
    (choiceIndex: number, answeringStudentId?: string, answeringStudentName?: string) => {
      const sim = simRef.current;
      if (sim.phase !== 'PLAYING') return;

      const q = currentQuestion;
      const isCorrect = choiceIndex === q.correctIndex;

      // หากเป็นนักเรียนคนที่ 2, 3, ... ในห้องกดตอบ ให้บูสต์รถของนักเรียนคนนั้นด้วย
      if (answeringStudentId) {
        const rival = sim.rivals.find((r) => r.id === answeringStudentId);
        if (rival) {
          rival.questionsAnswered += 1;
          if (isCorrect) {
            rival.correctAnswers += 1;
            rival.combo += 1;
            rival.nitroTimer = 2.6;
            rival.expression = 'nitro';
            rival.speed = Math.min(430, 340 + rival.combo * 15);
            rival.shoutBubble = 'ไนโตรพุ่ง!!';
            rival.shoutTimer = 1.8;
          } else {
            rival.combo = 0;
            rival.skidTimer = 1.4;
            rival.expression = 'skid';
            rival.speed = Math.max(85, rival.speed * 0.55);
            rival.shoutBubble = 'แว้ก! ลื่น!';
            rival.shoutTimer = 1.4;
          }
          rival.accuracy = Math.round((rival.correctAnswers / rival.questionsAnswered) * 100);
        }
      }

      if (answerFeedback.status !== 'idle') return;

      sim.player.questionsAnswered += 1;

      if (isCorrect) {
        sim.player.correctAnswers += 1;
        sim.player.combo += 1;
        sim.player.nitroTimer = 2.85;
        sim.player.skidTimer = 0;
        sim.player.expression = 'nitro';
        sim.player.speed = Math.min(440, 345 + sim.player.combo * 18);

        sim.hitstopTimer = 0.045;
        sim.shakeTimer = 0.4;
        sim.shakeMagnitude = 8;
        sim.flashAlpha = 0.4;
        sim.flashColor = '#FEF08A';

        const prefix = answeringStudentName ? `${answeringStudentName}: ` : '';
        const callout =
          prefix + SHOUT_CALLOUTS_NITRO[Math.floor(Math.random() * SHOUT_CALLOUTS_NITRO.length)];
        sim.player.shoutBubble = callout;
        sim.player.shoutTimer = 2.2;

        synthRef.current?.playCoinChime();
        synthRef.current?.playTurboWhoosh();

        const rainbow = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#06B6D4', '#A855F7', '#EC4899'];
        for (let i = 0; i < 26; i++) {
          const col = rainbow[i % rainbow.length];
          spawnParticle(
            sim.player.x - 44,
            sim.player.y + (Math.random() - 0.5) * 26,
            -260 - Math.random() * 280,
            (Math.random() - 0.5) * 110,
            col,
            i % 4 === 0 ? 'sparkle' : 'flame',
            18 + Math.random() * 14,
            0.45 + Math.random() * 0.35
          );
        }

        setAnswerFeedback({ status: 'correct', chosenIndex: choiceIndex, calloutText: callout });
      } else {
        sim.player.combo = 0;
        sim.player.nitroTimer = 0;
        sim.player.skidTimer = 1.6;
        sim.player.expression = 'skid';
        sim.player.speed = Math.max(75, sim.player.speed * 0.48);

        sim.hitstopTimer = 0.05;
        sim.shakeTimer = 0.35;
        sim.shakeMagnitude = 10;
        sim.flashAlpha = 0.32;
        sim.flashColor = '#FCA5A5';

        const callout = SHOUT_CALLOUTS_SKID[Math.floor(Math.random() * SHOUT_CALLOUTS_SKID.length)];
        sim.player.shoutBubble = callout;
        sim.player.shoutTimer = 1.8;

        synthRef.current?.playComicSkid();

        for (let i = 0; i < 16; i++) {
          spawnParticle(
            sim.player.x - 20 + (Math.random() - 0.5) * 40,
            sim.player.y + 15 + (Math.random() - 0.5) * 20,
            -120 - Math.random() * 140,
            -35 - Math.random() * 65,
            i % 2 === 0 ? '#E2E8F0' : '#CBD5E1',
            'smoke',
            22 + Math.random() * 16,
            0.65 + Math.random() * 0.35
          );
        }

        setAnswerFeedback({ status: 'wrong', chosenIndex: choiceIndex, calloutText: callout });
      }

      // อัปเดตสถานะของนักเรียนที่กดตอบเพื่อให้จอมือถือของนักเรียนแสดงผลทันที
      if (answeringStudentId) {
        setJoinedStudents((prev) => {
          const existing = prev[answeringStudentId];
          if (!existing) return prev;
          return {
            ...prev,
            [answeringStudentId]: {
              ...existing,
              isNitro: isCorrect,
              lastAnswerStatus: isCorrect ? 'correct' : 'wrong',
              lastChosenIndex: choiceIndex,
              lastCallout: isCorrect ? 'ถูกต้อง! ไนโตรทำงาน!' : 'ผิดจ้า! รถสะบัดเลย!'
            }
          };
        });
      }

      window.setTimeout(() => {
        const deck = questionDeckRef.current.length > 0 ? questionDeckRef.current : QUESTION_BANK;
        questionPointerRef.current = (questionPointerRef.current + 1) % deck.length;
        const nextQ = deck[questionPointerRef.current];
        setCurrentQuestion(nextQ);
        setAnswerFeedback({ status: 'idle', chosenIndex: null, calloutText: '' });
        setJoinedStudents((prev) => {
          const resetMap: Record<string, StudentCustomization> = {};
          for (const [k, v] of Object.entries(prev)) {
            resetMap[k] = {
              ...v,
              lastAnswerStatus: 'idle',
              lastChosenIndex: null,
              lastCallout: ''
            };
          }
          return resetMap;
        });

        // 🚀 Push immediate state to server and BroadcastChannel so students get new question instantly
        const instantRoomState: SyncedRoomState = {
          roomPin,
          phase: simRef.current.phase,
          currentQuestion: nextQ,
          students: joinedStudentsRef.current,
          remainingTimeSec: Math.max(0, Math.ceil((simRef.current.targetDurationSec || 60) - simRef.current.raceElapsedSec)),
          totalTimeSec: simRef.current.targetDurationSec || 60,
          playerStats: {
            name: simRef.current.playerName,
            vehicle: simRef.current.vehicle,
            lane: simRef.current.player.lane,
            speedKmh: Math.round(simRef.current.player.speed),
            rank: 1,
            combo: simRef.current.player.combo,
            accuracyPct: 100,
            distanceMeters: Math.round(simRef.current.player.distance),
            progressPct: Math.min(100, Math.round((simRef.current.player.distance / (simRef.current.trackLengthMeters || 3600)) * 100)),
            isNitro: simRef.current.player.nitroTimer > 0,
            lastAnswerStatus: 'idle',
            lastChosenIndex: null,
            lastCallout: ''
          }
        };

        broadcastChannelRef.current?.postMessage({
          type: 'ROOM_STATE',
          state: instantRoomState
        });

        fetch(`/api/rooms/${roomPin}/state`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(instantRoomState)
        }).catch(() => {});
      }, isCorrect ? 520 : 900);
    },
    [answerFeedback.status, currentQuestion, roomPin, spawnParticle]
  );

  // ประมวลผลคำสั่งจากจอนักเรียนบนจอครู
  const executeStudentActionOnTeacher = useCallback(
    (action: StudentControllerAction) => {
      if (action.type === 'JOIN_OR_UPDATE_PROFILE') {
        const s = action.student;
        synthRef.current?.playCoinChime();
        setJoinedStudents((prev) => {
          // ค้นหานักเรียนเดิมด้วย ID หรือชื่อเดียวกัน (Case-insensitive) เพื่อป้องกันชื่อซ้ำและรองรับ Reconnect
          const cleanName = s.name.trim().toLowerCase();
          const existingKey = Object.keys(prev).find(
            (k) => k === s.id || prev[k].name.trim().toLowerCase() === cleanName
          );
          const existing = existingKey ? prev[existingKey] : undefined;
          const next = { ...prev };
          if (existingKey && existingKey !== s.id) {
            delete next[existingKey];
          }

          const updated: StudentCustomization = {
            id: s.id,
            name: s.name,
            vehicle: s.vehicle,
            helmet: s.helmet,
            suitColor: s.suitColor,
            eyewear: s.eyewear,
            lane: existing?.lane ?? 1,
            speedKmh: existing?.speedKmh ?? 165,
            rank: existing?.rank ?? 1,
            combo: existing?.combo ?? 0,
            accuracyPct: existing?.accuracyPct ?? 100,
            distanceMeters: existing?.distanceMeters ?? 0,
            progressPct: existing?.progressPct ?? 0,
            isNitro: existing?.isNitro ?? false,
            lastAnswerStatus: existing?.lastAnswerStatus ?? 'idle',
            lastChosenIndex: existing?.lastChosenIndex ?? null,
            lastCallout: existing?.lastCallout ?? '',
            joinedAt: existing?.joinedAt ?? Date.now()
          };
          next[s.id] = updated;
          return next;
        });

        // ล้างรถผี (Ghost rivals) ที่ชื่อเดียวกันออกจาก Track เพื่อป้องกันรถซ้ำ
        simRef.current.rivals = simRef.current.rivals.filter(
          (r) => r.id === s.id || r.name.trim().toLowerCase() !== s.name.trim().toLowerCase()
        );

        // อัปเดตตัวหลักให้แสดงชุดของนักเรียนล่าสุดขณะอยู่ใน Lobby
        setPlayerName(s.name);
        setSelectedVehicle(s.vehicle);
        setSelectedHelmet(s.helmet);
        setSelectedSuitColor(s.suitColor);
        setSelectedEyewear(s.eyewear);
        simRef.current.player.shoutBubble = `${s.name} เข้าร่วมแล้ว!`;
        simRef.current.player.shoutTimer = 1.8;
      } else if (action.type === 'ANSWER') {
        handleSelectAnswer(action.choiceIndex, action.studentId, action.studentName);
      } else if (action.type === 'LANE_CHANGE') {
        changePlayerLane(action.delta, action.studentId);
      } else if (action.type === 'REMOVE_STUDENT') {
        setJoinedStudents((prev) => {
          const next = { ...prev };
          delete next[action.studentId];
          return next;
        });
      } else if (action.type === 'CLEAR_ALL_STUDENTS') {
        setJoinedStudents({});
        simRef.current.rivals = [];
      }
    },
    [changePlayerLane, handleSelectAnswer]
  );

  // ซิงค์เรียลไทม์ (SSE + BroadcastChannel + postMessage)
  useEffect(() => {
    const channelName = `classplus_nitro_room_${roomPin}`;
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelName) : null;
    broadcastChannelRef.current = bc;

    if (bc) {
      bc.onmessage = (event) => {
        const data = event.data;
        if (!data) return;
        if (data.action?.type === 'ROOM_CLOSED') {
          setIsRoomClosed(true);
          return;
        }
        if (data.type === 'STUDENT_ACTION' && playMode !== 'student_pad') {
          executeStudentActionOnTeacher(data.action);
        } else if (data.type === 'ROOM_STATE' && playMode === 'student_pad') {
          setRemoteSyncedState(data.state);
        }
      };
    }

    const handleWindowMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.action?.type === 'ROOM_CLOSED') {
        setIsRoomClosed(true);
        return;
      }
      if (data.type === 'CLASSPLUS_STUDENT_ACTION' && playMode !== 'student_pad') {
        executeStudentActionOnTeacher(data.action);
      } else if (data.type === 'CLASSPLUS_ROOM_STATE' && playMode === 'student_pad') {
        setRemoteSyncedState(data.state);
      }
    };
    window.addEventListener('message', handleWindowMessage);

    const eventSource = new EventSource(`/api/rooms/${roomPin}/stream`);
    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.action?.type === 'ROOM_CLOSED') {
          setIsRoomClosed(true);
          return;
        }
        if (parsed.type === 'STUDENT_ACTION' && playMode !== 'student_pad') {
          executeStudentActionOnTeacher(parsed.action);
        } else if (parsed.type === 'ROOM_STATE') {
          if (playMode === 'student_pad') {
            setRemoteSyncedState(parsed.state);
          } else if (parsed.state?.students !== undefined) {
            setJoinedStudents(parsed.state.students);
          }
        }
      } catch {
        // Ignore parse error
      }
    };

    // 🛡️ Fallback Polling 1.2 วินาที ดึงรายชื่อนักเรียนอัตโนมัติแม้ SSE จะหลุด
    const pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/rooms/${roomPin}/state`, { cache: 'no-store' });
        if (res.status === 404 && playMode === 'student_pad') {
          setIsRoomClosed(true);
          return;
        }
        if (res.ok) {
          const remoteState = await res.json();
          if (remoteState?.students !== undefined && playMode !== 'student_pad') {
            setJoinedStudents(remoteState.students);
          }
          if (playMode === 'student_pad' && remoteState) {
            setRemoteSyncedState(remoteState);
          }
        }
      } catch {}
    }, 1200);

    return () => {
      clearInterval(pollTimer);
      bc?.close();
      window.removeEventListener('message', handleWindowMessage);
      eventSource.close();
    };
  }, [executeStudentActionOnTeacher, roomPin, playMode]);

  const lastStatePostRef = useRef<number>(0);
  useEffect(() => {
    if (playMode === 'student_pad') return;

    broadcastChannelRef.current?.postMessage({
      type: 'ROOM_STATE',
      state: currentRoomStateSnapshot
    });

    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'CLASSPLUS_ROOM_STATE', state: currentRoomStateSnapshot },
        '*'
      );
    }

    const now = Date.now();
    // 🛡️ ควบคุมไม่ให้ยิง POST ถี่เกินไป (ไม่เกิน 1 ครั้งต่อวินาที) ป้องกัน Network Flooding
    if (now - lastStatePostRef.current > 1200 || gameState !== 'PLAYING') {
      lastStatePostRef.current = now;
      fetch(`/api/rooms/${roomPin}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentRoomStateSnapshot)
      }).catch(() => {});
    }
  }, [gameState, currentQuestion, joinedStudents, currentRoomStateSnapshot, roomPin, playMode]);

  const sendStudentControllerAction = useCallback(
    (action: StudentControllerAction) => {
      if (playMode !== 'student_pad') {
        executeStudentActionOnTeacher(action);
      }

      broadcastChannelRef.current?.postMessage({
        type: 'STUDENT_ACTION',
        action
      });

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'CLASSPLUS_STUDENT_ACTION', action }, '*');
      }

      // ผลตรวจจากเซิร์ฟเวอร์ (ANSWER → { correct }) — มือถือไม่มีเฉลยในสถานะเกมแล้ว (audit O1)
      return fetch(`/api/rooms/${roomPin}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action)
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data): StudentActionResult | null => (data && typeof data.correct === 'boolean' ? { correct: data.correct } : null))
        .catch(() => null);
    },
    [executeStudentActionOnTeacher, roomPin, playMode]
  );

  // ปุ่มจำลองเพิ่มนักเรียนเข้าห้องรอเริ่ม (เพื่อให้ครูหรือผู้พัฒนาทดสอบระบบ Lobby ได้ทันทีในคลิกเดียว)
  const addDemoStudentToLobby = () => {
    const demoNames = ['น้องภูมิ', 'น้องเมย์', 'น้องภัทร', 'น้องแพรว', 'น้องกาย', 'น้องออม'];
    const vehicles: VehicleType[] = ['gokart', 'tricycle', 'scooter', 'ufo'];
    const helmets: HelmetType[] = ['hero', 'dino', 'cat', 'crown'];
    const suits: SuitColorType[] = ['red', 'blue', 'pink', 'green', 'purple'];
    const eyes: EyewearType[] = ['none', 'visor', 'star'];

    const count = Object.keys(joinedStudents).length;
    const id = `demo_${Date.now().toString(36)}`;
    const student = {
      id,
      name: demoNames[count % demoNames.length],
      vehicle: vehicles[count % vehicles.length],
      helmet: helmets[count % helmets.length],
      suitColor: suits[count % suits.length],
      eyewear: eyes[count % eyes.length]
    };

    sendStudentControllerAction({
      type: 'JOIN_OR_UPDATE_PROFILE',
      student
    });
  };

  const clearAllStudentsFromLobby = useCallback(async () => {
    setJoinedStudents({});
    simRef.current.rivals = [];
    sendStudentControllerAction({
      type: 'CLEAR_ALL_STUDENTS',
      studentId: 'ALL'
    });
    try {
      await fetch(`/api/rooms/${roomPin}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'CLEAR_ALL_STUDENTS', studentId: 'ALL' })
      });
    } catch {}
  }, [roomPin, sendStudentControllerAction]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      synthRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'PLAYING') {
      sim.phase = 'PAUSED';
      synthRef.current?.stopMotor();
      setGameState('PAUSED');
    } else if (sim.phase === 'PAUSED') {
      sim.phase = 'PLAYING';
      synthRef.current?.startMotor();
      setGameState('PLAYING');
    }
  }, []);

  // ลิงก์สำหรับจอนักเรียน (QR Code / URL สำหรับมือถือเข้าเล่น) และ ลิงก์สำหรับจอครู
  const studentJoinUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/play/racing?room=${roomPin}&mode=student`;
    let origin = window.location.origin;
    if (lanIp && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      const activePort = window.location.port || networkPort || '3000';
      origin = `${window.location.protocol}//${lanIp}:${activePort}`;
    }
    return `${origin}/play/racing?room=${encodeURIComponent(roomPin)}&mode=student`;
  }, [roomPin, lanIp, networkPort]);

  const teacherScreenUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/dashboard/tools/racing?mode=device&room=${roomPin}`;
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'device');
    url.searchParams.set('room', roomPin);
    return url.toString();
  }, [roomPin]);

  const copyStudentLink = () => {
    navigator.clipboard.writeText(studentJoinUrl);
    setCopiedStudentLink(true);
    window.setTimeout(() => setCopiedStudentLink(false), 2000);
  };

  const copyTeacherLink = () => {
    navigator.clipboard.writeText(teacherScreenUrl);
    setCopiedTeacherLink(true);
    window.setTimeout(() => setCopiedTeacherLink(false), 2000);
  };

  useEffect(() => {
    if (playMode === 'student_pad') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;

      if (e.key === 'm' || e.key === 'M') {
        toggleMute();
        return;
      }

      if (e.key === 'Escape') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') {
          togglePause();
        }
        return;
      }

      if (gameState === 'PLAYING') {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          changePlayerLane(-1);
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          changePlayerLane(1);
        } else if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          handleSelectAnswer(parseInt(e.key, 10) - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [changePlayerLane, gameState, handleSelectAnswer, playMode, toggleMute, togglePause]);

  // ============================================================================
  // 60FPS HTML5 CANVAS SIMULATION & CARTOON RENDERER LOOP
  // ============================================================================
  useEffect(() => {
    if (playMode === 'student_pad') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTimestamp = performance.now();

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const drawComicCloud = (x: number, y: number, scale: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(22, -14, 26, Math.PI * 1.0, Math.PI * 1.85);
      ctx.arc(52, -8, 22, Math.PI * 1.15, Math.PI * 1.95);
      ctx.arc(68, 6, 18, Math.PI * 1.4, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const drawSuburbanHouse = (h: SuburbanHouse, groundY: number) => {
      ctx.save();
      const topY = groundY - h.height;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#0F172A';

      ctx.fillStyle = h.wallColor;
      ctx.fillRect(h.x, topY, h.width, h.height);
      ctx.strokeRect(h.x, topY, h.width, h.height);

      ctx.fillStyle = h.roofColor;
      ctx.beginPath();
      ctx.moveTo(h.x - 14, topY);
      ctx.lineTo(h.x + 18, topY - 36);
      ctx.lineTo(h.x + h.width - 18, topY - 36);
      ctx.lineTo(h.x + h.width + 14, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#BAE6FD';
      ctx.fillRect(h.x + 20, topY + 18, 36, 30);
      ctx.strokeRect(h.x + 20, topY + 18, 36, 30);

      ctx.fillStyle = '#B45309';
      ctx.fillRect(h.x + h.width - 46, topY + 24, 26, h.height - 24);
      ctx.strokeRect(h.x + h.width - 46, topY + 24, 26, h.height - 24);

      if (h.hasTree) {
        const tx = h.x + h.width + 36;
        ctx.fillStyle = '#92400E';
        ctx.fillRect(tx - 8, groundY - 50, 16, 50);
        ctx.strokeRect(tx - 8, groundY - 50, 16, 50);

        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(tx, groundY - 72, 30, 0, Math.PI * 2);
        ctx.arc(tx - 20, groundY - 56, 22, 0, Math.PI * 2);
        ctx.arc(tx + 20, groundY - 56, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawRoadsideCheeringFriend = (f: RoadsideFriend, baseRoadY: number, timeSec: number) => {
      const bounce = Math.abs(Math.sin(timeSec * 8 + f.jumpPhase)) * 12;
      const fx = f.x;
      const fy = baseRoadY - 16 - bounce;

      ctx.save();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;

      if (f.type === 'puppy') {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(fx, fy - 12, 17, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(fx + 10, fy - 25, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(fx + 14, fy - 27, 2.2, 0, Math.PI * 2);
        ctx.arc(fx + 19, fy - 24, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = f.shirtColor;
        ctx.beginPath();
        ctx.roundRect(fx - 11, fy - 32, 22, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.moveTo(fx + 18, fy - 42);
        ctx.lineTo(fx + 18, fy - 70);
        ctx.lineTo(fx + 46, fy - 58);
        ctx.lineTo(fx + 18, fy - 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(fx, fy - 45, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(fx - 4, fy - 47, 2, 0, Math.PI * 2);
        ctx.arc(fx + 4, fy - 47, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawTrackObstacle = (obs: RoadObstacle, roadCenterY: number, timeSec: number) => {
      const oy = roadCenterY + LANE_OFFSETS[obs.lane];
      const ox = obs.x;

      ctx.save();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;

      if (obs.type === 'boost_pad') {
        const pulse = 1 + Math.sin(timeSec * 10 + obs.wobblePhase) * 0.08;
        ctx.translate(ox, oy + 12);
        ctx.scale(pulse, pulse * 0.55);

        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.roundRect(-32, -20, 64, 40, 10);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 5;
        for (let i = -14; i <= 14; i += 14) {
          ctx.beginPath();
          ctx.moveTo(i - 7, -10);
          ctx.lineTo(i + 5, 0);
          ctx.lineTo(i - 7, 10);
          ctx.stroke();
        }
      } else if (obs.type === 'puddle') {
        ctx.translate(ox, oy + 16);
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.ellipse(0, 0, 30, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.translate(ox, oy + 14);
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(-15, 4);
        ctx.lineTo(0, -30);
        ctx.lineTo(15, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    // วาดตัวละครพร้อมชุดแต่งตัว หมวก แว่นตา และรถทั้ง 4 แบบบนสนามแข่ง!
    const drawComicRacer = (params: {
      x: number;
      y: number;
      vehicle: VehicleType;
      helmet: HelmetType;
      suitColor: SuitColorType;
      eyewear: EyewearType;
      expression: ExpressionState;
      label: string;
      isPlayer: boolean;
      wheelAngle: number;
      capePhase: number;
      bounceY: number;
      shoutBubble?: string;
    }) => {
      const {
        x,
        y,
        vehicle,
        helmet,
        suitColor,
        eyewear,
        expression,
        label,
        isPlayer,
        wheelAngle,
        capePhase,
        bounceY,
        shoutBubble
      } = params;

      const theme = getSuitTheme(suitColor);

      ctx.save();
      ctx.translate(x, y + bounceY);

      if (expression === 'nitro') {
        ctx.rotate(-0.08);
      } else if (expression === 'skid') {
        ctx.rotate(Math.sin(capePhase * 4) * 0.16);
      }

      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // เงาใต้ท้องรถ
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 26 - bounceY, vehicle === 'gokart' ? 50 : 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // ผ้าคลุมฮีโร่พริ้วไหว
      const capeWave1 =
        Math.sin(capePhase * (expression === 'nitro' ? 18 : 9)) *
        (expression === 'nitro' ? 14 : 7);
      const capeWave2 =
        Math.cos(capePhase * (expression === 'nitro' ? 18 : 9)) *
        (expression === 'nitro' ? 10 : 5);
      ctx.fillStyle = theme.secondary;
      ctx.beginPath();
      ctx.moveTo(-8, -26);
      ctx.quadraticCurveTo(
        -38,
        -34 + capeWave1,
        -64 - (expression === 'nitro' ? 14 : 0),
        -22 + capeWave2
      );
      ctx.lineTo(-54 - (expression === 'nitro' ? 10 : 0), -4 + capeWave1);
      ctx.quadraticCurveTo(-28, -10, -8, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // ตัวรถ 4 สไตล์
      if (vehicle === 'gokart') {
        ctx.fillStyle = '#64748B';
        ctx.beginPath();
        ctx.moveTo(-46, -8);
        ctx.lineTo(-30, -2);
        ctx.lineTo(-30, 8);
        ctx.lineTo(-46, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.beginPath();
        ctx.moveTo(-36, 14);
        ctx.lineTo(-32, -8);
        ctx.lineTo(-8, -8);
        ctx.lineTo(14, 2);
        ctx.lineTo(36, -14);
        ctx.lineTo(46, 6);
        ctx.lineTo(42, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.secondary;
        ctx.beginPath();
        ctx.moveTo(-16, 4);
        ctx.lineTo(8, 4);
        ctx.lineTo(4, 12);
        ctx.lineTo(-20, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (vehicle === 'tricycle') {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.roundRect(-38, -14, 16, 20, 4);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-24, 14);
        ctx.lineTo(-4, -8);
        ctx.lineTo(24, 14);
        ctx.moveTo(16, -22);
        ctx.lineTo(28, 14);
        ctx.stroke();

        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3.5;

        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.ellipse(-6, -10, 12, 5, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (vehicle === 'scooter') {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.roundRect(-42, 2, 14, 8, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.beginPath();
        ctx.moveTo(-34, 12);
        ctx.quadraticCurveTo(-32, -6, -12, -4);
        ctx.lineTo(16, 8);
        ctx.lineTo(24, -22);
        ctx.lineTo(30, -22);
        ctx.lineTo(24, 14);
        ctx.lineTo(-30, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // จานบิน UFO
        ctx.fillStyle = theme.primary;
        ctx.beginPath();
        ctx.ellipse(0, 8, 46, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.secondary;
        ctx.beginPath();
        ctx.ellipse(0, 8, 28, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // ลำตัวคนขับ
      ctx.fillStyle = theme.primary;
      ctx.beginPath();
      ctx.roundRect(-14, -34, 24, 24, 7);
      ctx.fill();
      ctx.stroke();

      // ศีรษะ
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(-2, -48, 16, 0, Math.PI * 2);
      ctx.arc(10, -43, 10, -0.5, Math.PI * 0.8);
      ctx.fill();
      ctx.stroke();

      // หมวกแฟนซี 4 แบบ
      if (helmet === 'hero') {
        ctx.fillStyle = theme.helmetHex;
        ctx.beginPath();
        ctx.arc(-1, -52, 17, Math.PI * 0.95, Math.PI * 2.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(6, -66);
        ctx.lineTo(15, -80);
        ctx.lineTo(13, -62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (helmet === 'dino') {
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(-1, -52, 17, Math.PI * 0.95, Math.PI * 2.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(-14, -63);
        ctx.lineTo(-8, -76);
        ctx.lineTo(-2, -65);
        ctx.lineTo(5, -78);
        ctx.lineTo(11, -63);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (helmet === 'cat') {
        ctx.fillStyle = theme.primary;
        ctx.beginPath();
        ctx.arc(-1, -52, 17, Math.PI * 0.95, Math.PI * 2.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.secondary;
        ctx.beginPath();
        ctx.moveTo(-14, -60);
        ctx.lineTo(-16, -77);
        ctx.lineTo(-3, -65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(2, -65);
        ctx.lineTo(14, -77);
        ctx.lineTo(14, -60);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (helmet === 'crown') {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(-14, -60);
        ctx.lineTo(-16, -78);
        ctx.lineTo(-6, -68);
        ctx.lineTo(0, -81);
        ctx.lineTo(6, -68);
        ctx.lineTo(16, -78);
        ctx.lineTo(14, -60);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // แว่นตา หรือ ดวงตาแสดงอารมณ์
      if (eyewear === 'visor') {
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(-2, -53, 19, 8, 3);
        ctx.fill();
        ctx.stroke();
      } else if (eyewear === 'star') {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(8, -48, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        if (expression === 'nitro') {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(8, -48, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (expression === 'skid') {
          ctx.beginPath();
          ctx.moveTo(4, -51);
          ctx.lineTo(11, -47);
          ctx.lineTo(4, -43);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(8, -48, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(9.5, -48, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ล้อหมุน (ยกเว้น UFO)
      if (vehicle !== 'ufo') {
        const drawWheel = (wx: number, wy: number, radius: number) => {
          ctx.save();
          ctx.translate(wx, wy);
          ctx.rotate(wheelAngle);
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        };

        if (vehicle === 'gokart') {
          drawWheel(-25, 16, 13);
          drawWheel(28, 16, 12);
        } else {
          drawWheel(-23, 16, 11);
          drawWheel(25, 15, 13);
        }
      }

      // ป้ายชื่อและบอลลูนคำพูด
      if (shoutBubble) {
        ctx.save();
        ctx.font = '800 13px "Sarabun", sans-serif';
        const textWidth = ctx.measureText(shoutBubble).width;
        const bw = textWidth + 22;
        const bh = 28;
        const bx = -bw / 2 + 8;
        const by = -114;

        ctx.fillStyle =
          expression === 'nitro' ? '#FEF08A' : expression === 'skid' ? '#FECDD3' : '#FFFFFF';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shoutBubble, bx + bw / 2, by + bh / 2 + 1);
        ctx.restore();
      } else {
        ctx.save();
        ctx.font = '800 12px "Sarabun", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isPlayer ? '#FACC15' : '#FFFFFF';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3;
        ctx.strokeText(label, 0, -86);
        ctx.fillText(label, 0, -86);
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTimestamp) / 1000;
      lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : window.innerWidth;
      const height = parent ? parent.clientHeight : window.innerHeight;
      const timeSec = now / 1000;

      const horizonY = Math.round(height * 0.33);
      const roadTopY = horizonY + 24;
      const roadHeight = Math.min(200, Math.max(155, Math.round(height * 0.27)));
      const roadCenterY = roadTopY + roadHeight * 0.5;

      if (sim.hitstopTimer > 0) {
        sim.hitstopTimer -= dt;
      } else {
        const isPlaying = sim.phase === 'PLAYING';
        const activeSpeed = isPlaying ? sim.player.speed : 115;
        const worldScrollPixelsPerSec = activeSpeed * 2.55;

        sim.roadScrollX = (sim.roadScrollX + worldScrollPixelsPerSec * dt) % 120;

        for (const c of sim.clouds) {
          c.x -= (c.speed + worldScrollPixelsPerSec * 0.08) * dt;
          if (c.x < -140) c.x = width + 120;
        }

        for (const h of sim.houses) {
          h.x -= worldScrollPixelsPerSec * 0.42 * dt;
          if (h.x + h.width < -120) h.x += sim.houses.length * 230;
        }

        for (const f of sim.friends) {
          f.x -= worldScrollPixelsPerSec * 0.72 * dt;
          if (f.x < -100) f.x += sim.friends.length * 280;
        }

        if (isPlaying) {
          sim.raceElapsedSec += dt;

          if (sim.player.nitroTimer > 0) {
            sim.player.nitroTimer -= dt;
            sim.player.expression = 'nitro';
            const rainbow = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#06B6D4', '#EC4899'];
            const col = rainbow[Math.floor(Math.random() * rainbow.length)];
            spawnParticle(
              sim.player.x - 42,
              roadCenterY + sim.player.y + (Math.random() - 0.5) * 18,
              -320 - Math.random() * 180,
              (Math.random() - 0.5) * 60,
              col,
              'flame',
              16 + Math.random() * 10,
              0.28
            );
            if (sim.player.nitroTimer <= 0) sim.player.expression = 'normal';
          } else if (sim.player.skidTimer > 0) {
            sim.player.skidTimer -= dt;
            sim.player.expression = 'skid';
            if (Math.random() < 0.45) {
              spawnParticle(
                sim.player.x - 24,
                roadCenterY + sim.player.y + 16,
                -110 - Math.random() * 60,
                -30 - Math.random() * 35,
                '#E2E8F0',
                'smoke',
                18 + Math.random() * 10,
                0.45
              );
            }
            if (sim.player.skidTimer <= 0) sim.player.expression = 'normal';
          } else {
            sim.player.speed += (sim.player.baseSpeed - sim.player.speed) * Math.min(1, dt * 2.4);
          }

          if (sim.player.shoutTimer > 0) {
            sim.player.shoutTimer -= dt;
            if (sim.player.shoutTimer <= 0) sim.player.shoutBubble = '';
          }

          sim.player.y += (sim.player.targetY - sim.player.y) * Math.min(1, dt * 14);
          sim.player.wheelAngle += sim.player.speed * 0.085 * dt;
          sim.player.capePhase += dt;
          sim.player.distance += (sim.player.speed / 3.6) * dt;

          synthRef.current?.updateMotorPitch(sim.player.speed, sim.player.nitroTimer > 0);

          for (const obs of sim.obstacles) {
            obs.x -= worldScrollPixelsPerSec * dt;
            if (obs.x < -120) {
              obs.x += sim.obstacles.length * 350;
              obs.lane = Math.floor(Math.random() * 3);
              obs.triggered = false;
            }

            if (
              !obs.triggered &&
              Math.abs(obs.x - sim.player.x) < 42 &&
              obs.lane === sim.player.lane
            ) {
              obs.triggered = true;
              if (obs.type === 'boost_pad') {
                sim.player.speed = Math.min(420, sim.player.speed + 85);
                sim.player.nitroTimer = Math.max(sim.player.nitroTimer, 1.15);
                sim.player.expression = 'nitro';
                sim.player.shoutBubble = 'แท่นสายฟ้า พุ่งเลย!!';
                sim.player.shoutTimer = 1.2;
                synthRef.current?.playTurboWhoosh();
              } else if (sim.player.nitroTimer <= 0) {
                sim.player.skidTimer = 0.95;
                sim.player.expression = 'skid';
                sim.player.speed = Math.max(95, sim.player.speed * 0.68);
                sim.shakeTimer = 0.25;
                sim.shakeMagnitude = 7;
                sim.player.shoutBubble = 'อุ๊ย! ชนสิ่งกีดขวาง!';
                sim.player.shoutTimer = 1.2;
                synthRef.current?.playComicSkid();
              }
            }
          }

          for (const r of sim.rivals) {
            if (!r.isHumanStudent) {
              r.laneTimer -= dt;
              if (r.laneTimer <= 0) {
                r.laneTimer = 1.8 + Math.random() * 2.4;
                r.lane = Math.floor(Math.random() * 3);
                r.targetY = LANE_OFFSETS[r.lane];
              }
            }
            r.y += (r.targetY - r.y) * Math.min(1, dt * 8);

            if (r.shoutTimer > 0) {
              r.shoutTimer -= dt;
              if (r.shoutTimer <= 0) r.shoutBubble = '';
            }

            if (r.nitroTimer > 0) {
              r.nitroTimer -= dt;
              r.expression = 'nitro';
            } else if (r.skidTimer > 0) {
              r.skidTimer -= dt;
              r.expression = 'skid';
            } else {
              const distDiff = sim.player.distance - r.distance;
              const rubberBand = Math.max(-18, Math.min(26, distDiff * 0.22));
              const targetRivalSpeed =
                r.baseSpeed + rubberBand + Math.sin(timeSec * 2 + r.baseSpeed) * 10;
              r.speed += (targetRivalSpeed - r.speed) * Math.min(1, dt * 3);
              r.expression = r.speed > r.baseSpeed + 14 ? 'nitro' : 'normal';
            }

            r.distance += (r.speed / 3.6) * dt;

            const currentTrackLen = sim.trackLengthMeters || TRACK_LENGTH_METERS;
            if (r.distance >= currentTrackLen && r.finishTime === null) {
              r.finishTime = sim.raceElapsedSec;
            }
          }

          const currentTrackLen = sim.trackLengthMeters || TRACK_LENGTH_METERS;
          const currentTargetDuration = sim.targetDurationSec || 60;
          const isDistanceDone = sim.player.distance >= currentTrackLen;
          const isTimeUp = sim.raceElapsedSec >= currentTargetDuration;

          if (isDistanceDone || isTimeUp) {
            // หมดเวลาแต่ยังไม่ถึงเส้นชัย → ไม่วาร์ปเข้าเส้น (เดิมคันแรกได้เวลา = เวลาที่หมด จึงชนะทุกครั้ง)
            if (isDistanceDone && sim.player.finishTime === null) sim.player.finishTime = sim.raceElapsedSec;
            finishRace();
          }

          sim.hudSyncAccumulator += dt;
          if (sim.hudSyncAccumulator >= 0.12) {
            sim.hudSyncAccumulator = 0;
            const higherRivals = sim.rivals.filter((r) => r.distance > sim.player.distance).length;
            const accuracyPct =
              sim.player.questionsAnswered > 0
                ? Math.round((sim.player.correctAnswers / sim.player.questionsAnswered) * 100)
                : 100;

            const remaining = Math.max(0, Math.ceil(currentTargetDuration - sim.raceElapsedSec));
            setRemainingTimeSec(remaining);

            setHudStats({
              speedKmh: Math.round(sim.player.speed),
              rank: higherRivals + 1,
              progressPct: Math.min(
                100,
                Math.round((sim.player.distance / currentTrackLen) * 100)
              ),
              distanceMeters: Math.round(sim.player.distance),
              combo: sim.player.combo,
              accuracyPct,
              answeredCount: sim.player.questionsAnswered,
              isNitro: sim.player.nitroTimer > 0,
              lane: sim.player.lane
            });
          }
        } else {
          sim.player.wheelAngle += 9 * dt;
          sim.player.capePhase += dt;
          sim.player.y += (0 - sim.player.y) * Math.min(1, dt * 10);
        }

        for (const p of sim.particles) {
          if (!p.active) continue;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
          const progress = p.life / p.maxLife;
          p.size =
            p.maxSize * (p.kind === 'smoke' ? 0.5 + progress * 0.9 : 1 - progress * 0.65);
          p.alpha = 1 - progress;
        }
      }

      let shakeX = 0;
      let shakeY = 0;
      if (sim.shakeTimer > 0) {
        sim.shakeTimer -= dt;
        const mag = sim.shakeMagnitude * (sim.shakeTimer / 0.4);
        shakeX = (Math.random() - 0.5) * mag * 2;
        shakeY = (Math.random() - 0.5) * mag * 2;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // ท้องฟ้า
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, sim.player.nitroTimer > 0 ? '#38BDF8' : '#7DD3FC');
      skyGrad.addColorStop(1, '#E0F2FE');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, horizonY);

      for (const c of sim.clouds) drawComicCloud(c.x, c.y, c.scale);
      for (const h of sim.houses) {
        if (h.x + h.width > -100 && h.x < width + 100) drawSuburbanHouse(h, horizonY);
      }

      // สนามหญ้าและทางเท้า
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(0, horizonY, width, 24);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.moveTo(0, roadTopY);
      ctx.lineTo(width, roadTopY);
      ctx.stroke();

      for (const f of sim.friends) {
        if (f.x > -80 && f.x < width + 80) drawRoadsideCheeringFriend(f, roadTopY + 6, timeSec);
      }

      // ถนน
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, roadTopY, width, roadHeight);

      const curbStripeWidth = 60;
      for (let cx = -sim.roadScrollX; cx < width + curbStripeWidth; cx += curbStripeWidth) {
        const isRed = Math.floor((cx + sim.roadScrollX) / curbStripeWidth) % 2 === 0;
        ctx.fillStyle = isRed ? '#EF4444' : '#FFFFFF';
        ctx.fillRect(cx, roadTopY, curbStripeWidth, 9);
        ctx.fillRect(cx, roadTopY + roadHeight - 9, curbStripeWidth, 9);
      }

      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(-4, roadTopY, width + 8, roadHeight);

      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([36, 34]);
      ctx.lineDashOffset = -sim.roadScrollX * 2;
      ctx.beginPath();
      ctx.moveTo(0, roadTopY + roadHeight * 0.36);
      ctx.lineTo(width, roadTopY + roadHeight * 0.36);
      ctx.moveTo(0, roadTopY + roadHeight * 0.66);
      ctx.lineTo(width, roadTopY + roadHeight * 0.66);
      ctx.stroke();
      ctx.setLineDash([]);

      // เส้นชัย
      const remainingMeters = (sim.trackLengthMeters || TRACK_LENGTH_METERS) - sim.player.distance;
      if (remainingMeters < 220 && sim.phase === 'PLAYING') {
        const finishScreenX = sim.player.x + remainingMeters * 9.5;
        if (finishScreenX < width + 100) {
          const sq = 16;
          for (let row = 0; row < Math.floor(roadHeight / sq); row++) {
            for (let col = 0; col < 3; col++) {
              ctx.fillStyle = (row + col) % 2 === 0 ? '#FFFFFF' : '#0F172A';
              ctx.fillRect(finishScreenX + col * sq, roadTopY + row * sq, sq, sq);
            }
          }
        }
      }

      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, roadTopY + roadHeight, width, height - (roadTopY + roadHeight));

      if (sim.phase === 'PLAYING' || sim.phase === 'PAUSED') {
        for (const obs of sim.obstacles) {
          if (obs.x > -60 && obs.x < width + 60) drawTrackObstacle(obs, roadCenterY, timeSec);
        }
      }

      for (const p of sim.particles) {
        if (!p.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const renderQueue: { sortY: number; draw: () => void }[] = [];

      // ขณะอยู่ในหน้าห้องรอเริ่ม (TITLE_MENU) แสดงตัวละครของนักเรียนทุกคนที่เข้ามาจอดเรียงกันที่จุดปล่อยตัว!
      if (sim.phase === 'TITLE_MENU') {
        const lobbyStudents = Object.values(joinedStudentsRef.current);
        lobbyStudents.slice(0, 6).forEach((st, idx) => {
          const laneIdx = idx % 3;
          const colIdx = Math.floor(idx / 3);
          const lx = Math.min(280, width * 0.25) - colIdx * 115 + (laneIdx - 1) * 28;
          const ly = roadCenterY + LANE_OFFSETS[laneIdx];
          const bounce = Math.sin(timeSec * 14 + idx * 1.3) * 2.5;
          renderQueue.push({
            sortY: ly,
            draw: () =>
              drawComicRacer({
                x: lx,
                y: ly,
                vehicle: st.vehicle,
                helmet: st.helmet,
                suitColor: st.suitColor,
                eyewear: st.eyewear,
                expression: 'nitro',
                label: `★ ${st.name}`,
                isPlayer: idx === 0,
                wheelAngle: sim.player.wheelAngle,
                capePhase: sim.player.capePhase + idx,
                bounceY: bounce
              })
          });
        });
      }

      if (sim.phase === 'PLAYING' || sim.phase === 'PAUSED') {
        for (const r of sim.rivals) {
          const relMeters = r.distance - sim.player.distance;
          const screenX = sim.player.x + relMeters * 11;
          if (screenX > -120 && screenX < width + 140) {
            const ry = roadCenterY + r.y;
            const bounce = Math.sin(timeSec * 16 + r.baseSpeed) * 2.5;
            renderQueue.push({
              sortY: ry,
              draw: () =>
                drawComicRacer({
                  x: screenX,
                  y: ry,
                  vehicle: r.vehicle,
                  helmet: r.helmet,
                  suitColor: r.suitColor,
                  eyewear: r.eyewear,
                  expression: r.expression,
                  label: r.isHumanStudent ? `★ ${r.nickname}` : r.nickname,
                  isPlayer: r.isHumanStudent,
                  wheelAngle: sim.player.wheelAngle,
                  capePhase: sim.player.capePhase,
                  bounceY: bounce,
                  shoutBubble: r.shoutBubble
                })
            });
          }
        }
      }

      // วาดผู้เล่นหลัก (เมื่อกำลังแข่ง หรือเมื่อยังไม่มีนักเรียนในห้องรอ)
      if (
        sim.phase !== 'TITLE_MENU' ||
        Object.keys(joinedStudentsRef.current).length === 0
      ) {
        const playerWorldY = roadCenterY + sim.player.y;
        const playerBounce = Math.sin(timeSec * (sim.player.nitroTimer > 0 ? 28 : 16)) * 3;
        const playerScreenX =
          sim.phase === 'TITLE_MENU' ? Math.min(200, width * 0.2) : sim.player.x;

        if (sim.player.nitroTimer > 0 && sim.phase === 'PLAYING') {
          ctx.save();
          const beamY = playerWorldY + playerBounce;
          const rainbowStripes = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#06B6D4', '#A855F7'];
          rainbowStripes.forEach((col, idx) => {
            ctx.fillStyle = col;
            const sy = beamY - 14 + idx * 6;
            const len = 130 + Math.sin(timeSec * 35 + idx) * 35;
            ctx.fillRect(playerScreenX - 42 - len, sy, len, 6);
          });
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3;
          ctx.strokeRect(playerScreenX - 180, beamY - 14, 138, 36);
          ctx.restore();
        }

        renderQueue.push({
          sortY: playerWorldY,
          draw: () =>
            drawComicRacer({
              x: playerScreenX,
              y: playerWorldY,
              vehicle: sim.vehicle,
              helmet: sim.helmet,
              suitColor: sim.suitColor,
              eyewear: sim.eyewear,
              expression: sim.phase === 'TITLE_MENU' ? 'nitro' : sim.player.expression,
              label: `★ ${sim.playerName}`,
              isPlayer: true,
              wheelAngle: sim.player.wheelAngle,
              capePhase: sim.player.capePhase,
              bounceY: playerBounce,
              shoutBubble: sim.player.shoutBubble
            })
        });
      }

      renderQueue.sort((a, b) => a.sortY - b.sortY);
      for (const item of renderQueue) item.draw();

      if (sim.player.nitroTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 3.5;
        for (let i = 0; i < 14; i++) {
          const ly =
            (i * 89 + Math.floor(timeSec * 40) * 23) % Math.floor(roadTopY + roadHeight);
          const lx = (((i * 193 - Math.floor(timeSec * 950)) % width) + width) % width;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + 110, ly);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (sim.flashAlpha > 0) {
        sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 2.2);
        ctx.fillStyle = sim.flashColor;
        ctx.globalAlpha = sim.flashAlpha;
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      animationFrameId = window.requestAnimationFrame(tick);
    };

    animationFrameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [finishRace, playMode, spawnParticle]);

  // ============================================================================
  // แถบด้านบนของจอครู (Title Badge + PIN & QR + วิธีเล่น + เสียง)
  // ============================================================================

  const renderTopModeBar = () => {
    if (isCleanEmbed || playMode === 'student_pad') return null;

    return (
      <header className="bg-[#2B2A33] border-b-2 border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-40 shrink-0">
        {/* ซ้าย: ชื่อเกมและบทบาทจอครู */}
        <div className="flex items-center gap-2">
          <span className="bg-[#F2A516] text-[#2B2A33] px-3 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 shadow-[2px_2px_0px_#0F172A]">
            <Zap className="w-3.5 h-3.5 fill-[#2B2A33]" />
            <span>ฮีโร่สายฟ้า ซิ่งทะลุคลาส</span>
          </span>
          <span className="bg-slate-800 border border-slate-700 text-slate-300 px-2.5 py-1 rounded-lg text-xs font-bold hidden sm:inline-block">
            🎮 จอครู
          </span>
        </div>

        {/* ขวา: ปุ่มยกเลิกห้อง + ปุ่ม PIN/QR + ปุ่ม [ ❓ วิธีเล่น ] + ปุ่มเสียง */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await fetch(`/api/rooms/${roomPin}/state`, { method: 'DELETE' });
              } catch {}
              if (typeof window !== 'undefined') {
                window.location.href = '/dashboard/tools/racing';
              }
            }}
            className="bg-[#D93348] hover:bg-rose-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 shadow-[2px_2px_0px_#0F172A]"
            title="ยกเลิกห้องเรียนนี้"
          >
            <XCircle className="w-4 h-4" />
            <span>ยกเลิกห้อง</span>
          </button>

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="bg-[#5BA8F5] hover:bg-sky-300 text-[#2B2A33] px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 whitespace-nowrap touch-manipulation shadow-[2px_2px_0px_#0F172A]"
          >
            <QrCode className="w-4 h-4" />
            <span>QR & ลิงก์จอนักเรียน (PIN: {roomPin})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            className="bg-[#FFE7A3] hover:bg-[#F2A516] text-[#2B2A33] px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 whitespace-nowrap touch-manipulation shadow-[2px_2px_0px_#0F172A]"
          >
            <HelpCircle className="w-4 h-4" />
            <span>วิธีเล่น</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="bg-slate-800 hover:bg-slate-700 text-white p-1.5 rounded-lg touch-manipulation border border-slate-700"
            aria-label="เปิด/ปิดเสียง"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-[#D93348]" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>
    );
  };

  // ============================================================================
  // โหมดจอนักเรียนล้วน (?mode=student)
  // ============================================================================
  if (playMode === 'student_pad') {
    if (isRoomClosed) {
      return (
        <div className="w-screen h-dvh bg-[#2B2A33] flex flex-col items-center justify-center p-4 select-none">
          <div className="bg-[#FFFFFF] comic-border rounded-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto bg-rose-100 rounded-full flex items-center justify-center text-3xl border-2 border-rose-400">
              🚪
            </div>
            <div className="space-y-1">
              <h2 className="font-[family-name:var(--font-prompt)] font-black text-2xl text-[#2B2A33]">
                คุณครูได้ยกเลิกห้องเรียนนี้แล้ว
              </h2>
              <p className="text-xs font-bold text-slate-600">
                Game PIN <span className="text-rose-600 font-mono text-sm font-black">{roomPin}</span> สิ้นสุดการแข่งขันหรือถูกปิดแล้ว
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/play';
              }}
              className="w-full comic-button bg-[#168A4A] hover:bg-emerald-600 text-white py-3 rounded-xl font-black text-sm"
            >
              กลับสู่หน้าแรก / เข้าห้องใหม่
            </button>
          </div>
        </div>
      );
    }

    const activeSyncedState = remoteSyncedState ?? currentRoomStateSnapshot;
    return (
      <div className="w-screen h-dvh flex flex-col overflow-hidden bg-[#2B2A33]">
        <div className="flex-1 overflow-hidden">
          <StudentControllerPad
            roomPin={roomPin}
            syncedState={activeSyncedState}
            onSendAction={sendStudentControllerAction}
            isEmbeddedInSplit={false}
          />
        </div>
      </div>
    );
  }

  const studentList = Object.values(joinedStudents);

  // ============================================================================
  // หน้าจอหลักของครู (ห้องรอนักเรียน Kahoot Lobby + สนามแข่ง 2D Canvas)
  // ============================================================================
  return (
    <div className="w-screen h-dvh flex flex-col overflow-hidden bg-[#2B2A33] select-none">
      {renderTopModeBar()}

      <div className="relative flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* พื้นที่สนามแข่ง 2D Canvas */}
        <div className="relative flex-1 h-full min-h-[260px] overflow-hidden">
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* ================================================================
              1. หน้าห้องรอนักเรียนก่อนครูกดเริ่ม (Kahoot Lobby + แต่งตัว/เลือกรถ)
              ================================================================ */}
          {gameState === 'TITLE_MENU' && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
              {playMode === 'projector' ? (
                /* 1A: โหมดจอโปรเจกเตอร์อย่างเดียว (นักเรียนไม่มีอุปกรณ์ แต่งตัวหน้าห้องแล้วเริ่มเลย) */
                <div className="w-full max-w-lg pointer-events-auto bg-[#FFFFFF] comic-border rounded-2xl p-5 space-y-4 my-auto">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="inline-block bg-[#F2A516] border-2 border-[#2B2A33] px-2.5 py-0.5 rounded-md text-xs font-black">
                        โหมดจอโปรเจกเตอร์หน้าห้อง
                      </span>
                      <h1 className="font-[family-name:var(--font-prompt)] font-black text-2xl sm:text-3xl text-[#D93348] mt-1">
                        ฮีโร่สายฟ้า ซิ่งทะลุคลาส!
                      </h1>
                    </div>
                    <RacerAvatarPreview
                      vehicle={selectedVehicle}
                      helmet={selectedHelmet}
                      suitColor={selectedSuitColor}
                      eyewear={selectedEyewear}
                      size="md"
                    />
                  </div>

                  {/* เลือกรถ 4 คัน */}
                  <div>
                    <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                      เลือกรถที่ขี่
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {VEHICLE_OPTIONS.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVehicle(v.id)}
                          className={`comic-button rounded-xl py-2 px-2 text-center font-[family-name:var(--font-prompt)] font-black text-xs touch-manipulation ${
                            selectedVehicle === v.id ? 'bg-[#F2A516]' : 'bg-white'
                          }`}
                        >
                          <div>{v.badge}</div>
                          <div className="truncate">{v.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* เลือกหมวกแฟนซี + สีชุด */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                        แต่งหมวกแฟนซี
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {HELMET_OPTIONS.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setSelectedHelmet(h.id)}
                            className={`comic-button min-h-[48px] rounded-lg py-2 px-2 text-xs font-black truncate touch-manipulation ${
                              selectedHelmet === h.id ? 'bg-[#5BA8F5]' : 'bg-white'
                            }`}
                          >
                            {h.badge} {h.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                        สีชุดฮีโร่ & แว่นตา
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        {SUIT_COLOR_OPTIONS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedSuitColor(c.id)}
                            style={{ backgroundColor: c.primary }}
                            className={`w-7 h-7 rounded-full border-2 border-[#2B2A33] ${
                              selectedSuitColor === c.id ? 'scale-115 ring-2 ring-[#2B2A33]' : ''
                            }`}
                          />
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {EYEWEAR_OPTIONS.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => setSelectedEyewear(e.id)}
                            className={`comic-button rounded-md py-1 px-1 text-[11px] font-black truncate ${
                              selectedEyewear === e.id ? 'bg-[#F2A516]' : 'bg-white'
                            }`}
                          >
                            {e.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* เลือกหมวดวิชา */}
                  <div>
                    <div className="text-xs font-extrabold text-[#334155] mb-1.5">
                      เลือกหมวดวิชา
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'all', label: 'รวมทุกวิชา' },
                          { id: 'math', label: 'คณิต' },
                          { id: 'thai', label: 'ภาษาไทย' },
                          { id: 'science', label: 'วิทย์' }
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSubjectFilter(tab.id)}
                          className={`comic-button py-2 px-2 rounded-xl text-xs font-black truncate touch-manipulation ${
                            subjectFilter === tab.id ? 'bg-[#D93348] text-white' : 'bg-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startNewRace()}
                    className="w-full comic-button bg-[#168A4A] hover:bg-[#168A4A] text-[#2B2A33] py-3.5 px-6 rounded-xl font-[family-name:var(--font-prompt)] font-black text-xl flex items-center justify-center gap-2 touch-manipulation"
                  >
                    <Zap className="w-6 h-6 fill-[#F2A516]" />
                    <span>เริ่มการแข่งขัน!</span>
                  </button>
                </div>
              ) : (
                /* 1B: โหมดห้องรอนักเรียนสไตล์ Kahoot (แสดง QR Code + รายชื่อนักเรียนที่แต่งตัวเข้ามา + ปุ่มครูกดเริ่ม) */
                <div className="w-full max-w-4xl pointer-events-auto bg-[#FFFFFF] comic-border rounded-2xl p-4 sm:p-6 space-y-4 my-auto">
                  {/* แถบด้านบนของ Lobby: ชื่อเกม + หมวดวิชา */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-3 border-[#2B2A33] pb-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 bg-[#5BA8F5] border-2 border-[#2B2A33] px-2.5 py-0.5 rounded-md text-xs font-black text-[#2B2A33]">
                        <Users className="w-3.5 h-3.5" />
                        <span>ห้องรอนักซิ่ง</span>
                      </div>
                      <h1 className="font-[family-name:var(--font-prompt)] font-black text-2xl sm:text-3xl text-[#D93348] mt-1">
                        ฮีโร่สายฟ้า ซิ่งทะลุคลาส!
                      </h1>
                    </div>

                    {/* หมวดวิชา & คลังชุดคำถาม */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsRacingBankOpen(true)}
                        className="comic-button py-1.5 px-3 rounded-xl text-xs font-black bg-[#FFE600] hover:bg-[#FFD700] text-[#2B2A33] flex items-center gap-1 touch-manipulation shadow-sm cursor-pointer"
                        title="เปิดคลังคำถามเพื่อเพิ่มโจทย์ใหม่ ลบชุดเก่า หรือแก้ไขข้อสอบ"
                      >
                        <BookOpenCheck className="w-3.5 h-3.5" />
                        <span>📖 คลังโจทย์ ({customQuizSets.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsOpenQuickQuizModal(true)}
                        className="comic-button py-1.5 px-3 rounded-xl text-xs font-black bg-[#10B981] hover:bg-[#059669] text-white flex items-center gap-1 touch-manipulation shadow-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>+ สร้างโจทย์ AI</span>
                      </button>
                      {(
                        [
                          { id: 'all', label: 'รวมทุกวิชา' },
                          { id: 'math', label: 'คณิต' },
                          { id: 'thai', label: 'ภาษาไทย' },
                          { id: 'science', label: 'วิทย์' }
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomQuizId(null);
                            setSubjectFilter(tab.id);
                          }}
                          className={`comic-button py-1.5 px-3 rounded-xl text-xs font-black touch-manipulation ${
                            !selectedCustomQuizId && subjectFilter === tab.id
                              ? 'bg-[#D93348] text-white'
                              : 'bg-white text-[#2B2A33]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}

                      {customQuizSets.map((qs) => {
                        const isChosen = selectedCustomQuizId === qs.id;
                        return (
                          <div key={qs.id} className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedCustomQuizId(qs.id)}
                              className={`comic-button py-1.5 px-3 rounded-xl text-xs font-black touch-manipulation ${
                                isChosen ? 'bg-[#F2A516] text-[#2B2A33]' : 'bg-amber-100 text-[#2B2A33]'
                              }`}
                            >
                              ⭐ {qs.title} ({qs.questions.length} ข้อ)
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!window.confirm(`ลบชุดคำถาม "${qs.title}" ใช่หรือไม่?`)) return;
                                deleteUnifiedQuizSet(qs.id);
                                const updated = getAllMergedQuizSets();
                                setCustomQuizSets(updated);
                                if (selectedCustomQuizId === qs.id) setSelectedCustomQuizId(null);
                              }}
                              className="comic-button p-1 rounded-lg bg-red-100 text-red-600 hover:bg-red-200"
                              title="ลบชุดคำถามนี้"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* เนื้อหาหลักของ Lobby: ซ้าย = QR & PIN สแกนเข้าห้อง | ขวา = รายชื่อนักเรียนที่เข้ามาแต่งตัวรอเริ่ม */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                    {/* กล่อง QR & ลิงก์เข้าจอนักเรียน */}
                    <div className="md:col-span-4 bg-white comic-border-sm rounded-2xl p-4 flex flex-col items-center justify-between text-center gap-3">
                      <div className="bg-[#F2A516] border-2 border-[#2B2A33] px-4 py-1 rounded-xl font-mono-tabular font-black text-xl text-[#2B2A33]">
                        PIN: {roomPin}
                      </div>

                      <div className="bg-white p-2.5 rounded-xl border-3 border-[#2B2A33]">
                        <QRCodeSVG value={studentJoinUrl} size={132} level="M" />
                      </div>

                      <div className="w-full space-y-2">
                        <button
                          type="button"
                          onClick={copyStudentLink}
                          className="w-full comic-button bg-[#5BA8F5] text-[#2B2A33] py-2 px-3 rounded-xl font-[family-name:var(--font-prompt)] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 touch-manipulation"
                        >
                          {copiedStudentLink ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>
                            {copiedStudentLink ? 'คัดลอกลิงก์นักเรียนแล้ว!' : 'คัดลอกลิงก์จอนักเรียน'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowQrModal(true)}
                          className="w-full comic-button bg-slate-100 text-[#2B2A33] py-1.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>ดูลิงก์แยกจอครู / จอนักเรียน</span>
                        </button>
                      </div>
                    </div>

                    {/* กล่องรวมรายชื่อนักเรียนที่เข้ามาแล้ว (Waiting Players Grid) */}
                    <div className="md:col-span-8 bg-white comic-border-sm rounded-2xl p-4 flex flex-col justify-between min-h-[220px]">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="bg-[#168A4A] border-2 border-[#2B2A33] px-2.5 py-0.5 rounded-lg font-mono-tabular font-black text-sm">
                            {studentList.length} คน
                          </span>
                          <span className="font-[family-name:var(--font-prompt)] font-black text-base sm:text-lg text-[#2B2A33]">
                            นักซิ่งที่พร้อมในห้องรอเริ่ม
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {studentList.length > 0 && (
                            <button
                              type="button"
                              onClick={clearAllStudentsFromLobby}
                              className="comic-button bg-rose-100 hover:bg-rose-200 text-rose-700 px-2 py-1 rounded-lg text-xs font-black flex items-center gap-1 touch-manipulation cursor-pointer"
                              title="ล้างรายชื่อนักเรียนทั้งหมดในห้อง"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ล้างรายชื่อ</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={addDemoStudentToLobby}
                            className="comic-button bg-[#FFE7A3] hover:bg-[#F2A516] text-[#2B2A33] px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 touch-manipulation"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>+ จำลองนักเรียนเข้าห้อง</span>
                          </button>
                        </div>
                      </div>

                      {studentList.length === 0 ? (
                        <div className="my-auto text-center py-8 px-4 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl space-y-2">
                          <div className="font-[family-name:var(--font-prompt)] font-black text-lg text-slate-600">
                            รอนักเรียนสแกน QR หรือเปิดลิงก์จอนักเรียนเพื่อแต่งตัวเข้าห้อง...
                          </div>
                          <div className="text-xs font-bold text-slate-500">
                            (ให้นักเรียนสแกน QR Code หรือเปิดลิงก์จอนักเรียนเพื่อแต่งตัวเข้าห้องแข่ง)
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[190px] overflow-y-auto pr-1">
                          {studentList.map((st) => {
                            const vInfo =
                              VEHICLE_OPTIONS.find((v) => v.id === st.vehicle) ||
                              VEHICLE_OPTIONS[0];
                            return (
                              <div
                                key={st.id}
                                className="bg-[#FFFFFF] border-2 border-[#2B2A33] rounded-xl p-2 flex items-center gap-2 shadow-[2px_2px_0px_#0F172A]"
                              >
                                <RacerAvatarPreview
                                  vehicle={st.vehicle}
                                  helmet={st.helmet}
                                  suitColor={st.suitColor}
                                  eyewear={st.eyewear}
                                  size="sm"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="font-[family-name:var(--font-prompt)] font-black text-sm text-[#2B2A33] truncate">
                                    {st.name}
                                  </div>
                                  <div className="text-[11px] font-extrabold text-slate-600 truncate">
                                    {vInfo.badge} {vInfo.label}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendStudentControllerAction({
                                      type: 'REMOVE_STUDENT',
                                      studentId: st.id
                                    })
                                  }
                                  className="text-slate-400 hover:text-red-600 p-1"
                                  title="นำออกจากห้อง"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* เลือกระยะเวลาการแข่งขัน */}
                      <div className="mt-3 p-2.5 bg-amber-50/90 border-2 border-[#2B2A33] rounded-xl flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-black text-[#2B2A33]">
                          <span>⏱️ เลือกเวลาแข่ง:</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {RACE_DURATION_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setSelectedDurationId(opt.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 border-[#2B2A33] transition-all cursor-pointer ${
                                selectedDurationId === opt.id
                                  ? 'bg-[#F2A516] shadow-[2px_2px_0px_#0F172A] scale-105'
                                  : 'bg-white hover:bg-slate-100 text-slate-700'
                              }`}
                              title={opt.desc}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* ปุ่มครูเริ่มการแข่งขัน */}
                      <div className="mt-3 pt-3 border-t-2 border-slate-200 flex items-center justify-between gap-3">
                        <div className="text-xs font-extrabold text-slate-600 truncate">
                          เมื่อนักเรียนแต่งตัวครบแล้ว คุณครูกดปุ่มเริ่มได้เลย
                        </div>
                        <button
                          type="button"
                          onClick={() => startNewRace()}
                          className="comic-button bg-[#168A4A] hover:bg-[#168A4A] text-[#2B2A33] py-3 px-6 rounded-xl font-[family-name:var(--font-prompt)] font-black text-lg sm:text-xl flex items-center gap-2 shrink-0 touch-manipulation cursor-pointer"
                        >
                          <Zap className="w-6 h-6 fill-[#F2A516]" />
                          <span>ครูกดเริ่มการแข่งขัน!</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              2. หน้าจอขณะแข่งขัน (โปร่ง โล่ง เห็นสนามชัด ปุ่มใหญ่)
              ================================================================ */}
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
              {/* แถบสถิติด้านบน */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="bg-[#F2A516] comic-border-sm px-3 py-1 rounded-xl font-mono-tabular font-black text-base sm:text-xl text-[#2B2A33]">
                    ที่ {hudStats.rank}/{simRef.current.rivals.length + 1}
                  </div>

                  <div
                    className={`comic-border-sm px-3 py-1 rounded-xl font-mono-tabular font-black text-base sm:text-xl ${
                      hudStats.isNitro ? 'bg-[#D93348] text-white' : 'bg-[#FFFFFF] text-[#2B2A33]'
                    }`}
                  >
                    {hudStats.speedKmh} กม./ชม.
                  </div>

                  {/* ⏱️ Live Countdown Timer */}
                  <div className="flex items-center bg-amber-200 comic-border-sm px-3 py-1 rounded-xl font-mono-tabular font-black text-base sm:text-xl text-[#2B2A33] gap-1 shadow-sm">
                    <span>⏱️</span>
                    <span>
                      {Math.floor(remainingTimeSec / 60)}:
                      {String(remainingTimeSec % 60).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="hidden md:flex items-center bg-[#FFFFFF] comic-border-sm px-3 py-1.5 rounded-xl font-mono-tabular text-xs font-black text-[#2B2A33]">
                    ระยะทาง {hudStats.progressPct}%
                  </div>
                </div>

                {/* ปุ่มเปลี่ยนเลนบนจอใหญ่ + ปุ่มพักเกม */}
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => changePlayerLane(-1)}
                    className="comic-button bg-[#5BA8F5] text-[#2B2A33] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1 touch-manipulation"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[3]" />
                    <span>เลนบน</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => changePlayerLane(1)}
                    className="comic-button bg-[#F2A516] text-[#2B2A33] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1 touch-manipulation"
                  >
                    <ArrowDown className="w-4 h-4 stroke-[3]" />
                    <span>เลนล่าง</span>
                  </button>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="comic-button bg-[#FFFFFF] text-[#2B2A33] p-2 rounded-xl touch-manipulation"
                    aria-label="พักเกม"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* แผงคำถามด้านล่างบนจอครู */}
              <div className="w-full max-w-4xl mx-auto pointer-events-auto">
                <div className="bg-[#FFFFFF] comic-border rounded-2xl p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="bg-[#D93348] text-white px-2.5 py-0.5 rounded-md border border-[#2B2A33] text-xs font-black">
                      {currentQuestion.subjectLabel}
                    </span>

                    {answerFeedback.status !== 'idle' && (
                      <span
                        className={`text-xs sm:text-sm font-black flex items-center gap-1 ${
                          answerFeedback.status === 'correct'
                            ? 'text-[#15803D]'
                            : 'text-[#D93348]'
                        }`}
                      >
                        {answerFeedback.status === 'correct' ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                        {answerFeedback.calloutText}
                      </span>
                    )}
                  </div>

                  <div className="text-xl sm:text-2xl md:text-3xl font-[family-name:var(--font-prompt)] font-black text-[#2B2A33] mb-3 truncate">
                    {currentQuestion.prompt}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {currentQuestion.options.map((opt, idx) => {
                      const kStyle = KAHOOT_BUTTON_STYLES[idx];
                      const isChosen = answerFeedback.chosenIndex === idx;
                      const isCorrectOption = idx === currentQuestion.correctIndex;

                      let btnColor = `${kStyle.bg} text-white`;
                      if (answerFeedback.status !== 'idle') {
                        if (isCorrectOption) {
                          btnColor = 'bg-[#168A4A] text-[#2B2A33]';
                        } else if (isChosen && answerFeedback.status === 'wrong') {
                          btnColor = 'bg-[#A3202F] text-white';
                        } else {
                          btnColor = 'bg-slate-200 text-slate-400';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={answerFeedback.status !== 'idle'}
                          onClick={() => handleSelectAnswer(idx)}
                          className={`comic-button min-h-[50px] sm:min-h-[58px] px-4 py-2.5 rounded-xl font-[family-name:var(--font-prompt)] font-black text-base sm:text-xl flex items-center justify-between gap-2 touch-manipulation ${btnColor}`}
                        >
                          <span className="text-lg sm:text-xl font-black shrink-0">
                            {kStyle.shape}
                          </span>
                          <span className="truncate">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              3. หน้าต่างพักเกม
              ================================================================ */}
          {gameState === 'PAUSED' && (
            <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-30">
              <div className="bg-[#FFFFFF] comic-border rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
                <h2 className="font-[family-name:var(--font-prompt)] font-black text-2xl text-[#2B2A33]">
                  พักการแข่งขัน
                </h2>
                <button
                  type="button"
                  onClick={togglePause}
                  className="w-full comic-button bg-[#168A4A] text-[#2B2A33] py-3 rounded-xl font-[family-name:var(--font-prompt)] font-black text-lg flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>แข่งต่อ</span>
                </button>
                <button
                  type="button"
                  onClick={() => startNewRace()}
                  className="w-full comic-button bg-[#F2A516] text-[#2B2A33] py-3 rounded-xl font-[family-name:var(--font-prompt)] font-black text-lg flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-5 h-5" />
                  <span>เริ่มใหม่</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    simRef.current.phase = 'TITLE_MENU';
                    synthRef.current?.stopMotor();
                    setGameState('TITLE_MENU');
                  }}
                  className="w-full comic-button bg-white text-[#2B2A33] py-2.5 rounded-xl font-bold text-sm"
                >
                  กลับหน้าห้องรอนักเรียน (Lobby)
                </button>
              </div>
            </div>
          )}

          {/* ================================================================
              4. หน้าจอโพเดียมสรุปผล (แสดงตัวละครที่แต่งตัวของแต่ละอันดับ)
              ================================================================ */}
          {gameState === 'ROUND_SUMMARY' && (
            <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto z-30">
              <div className="bg-[#FFFFFF] comic-border rounded-2xl p-5 sm:p-6 max-w-xl w-full my-auto space-y-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#2B2A33] pb-3">
                  <h2 className="font-[family-name:var(--font-prompt)] font-black text-2xl sm:text-3xl text-[#2B2A33]">
                    สรุปอันดับผู้ชนะ
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        simRef.current.phase = 'TITLE_MENU';
                        setGameState('TITLE_MENU');
                      }}
                      className="comic-button bg-white text-[#2B2A33] px-3 py-2 rounded-xl font-bold text-xs sm:text-sm"
                    >
                      กลับห้องรอ
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewRace()}
                      className="comic-button bg-[#168A4A] text-[#2B2A33] px-4 py-2 rounded-xl font-[family-name:var(--font-prompt)] font-black text-sm sm:text-base flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>แข่งอีกครั้ง</span>
                    </button>
                  </div>
                </div>

                {/* โพเดียม 3 อันดับแรก พร้อมอวตารแต่งตัว */}
                {leaderboard.length >= 3 && (
                  <div className="grid grid-cols-3 gap-2.5 items-end pt-2">
                    <div className="flex flex-col items-center">
                      <RacerAvatarPreview
                        vehicle={leaderboard[1].vehicle}
                        helmet={leaderboard[1].helmet}
                        suitColor={leaderboard[1].suitColor}
                        eyewear={leaderboard[1].eyewear}
                        size="sm"
                      />
                      <span className="text-xs font-extrabold truncate max-w-full my-1">
                        {leaderboard[1].name}
                      </span>
                      <div className="w-full bg-[#E2E8F0] comic-border-sm rounded-t-xl h-16 flex flex-col items-center justify-center">
                        <span className="font-[family-name:var(--font-prompt)] font-black text-lg">ที่ 2</span>
                        <span className="font-mono-tabular text-xs font-bold">
                          {leaderboard[1].accuracy}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <Trophy className="w-6 h-6 text-[#F2A516] mb-0.5" />
                      <RacerAvatarPreview
                        vehicle={leaderboard[0].vehicle}
                        helmet={leaderboard[0].helmet}
                        suitColor={leaderboard[0].suitColor}
                        eyewear={leaderboard[0].eyewear}
                        size="md"
                      />
                      <span className="text-xs sm:text-sm font-black truncate max-w-full my-1">
                        {leaderboard[0].name}
                      </span>
                      <div className="w-full bg-[#F2A516] comic-border-sm rounded-t-xl h-24 flex flex-col items-center justify-center">
                        <span className="font-[family-name:var(--font-prompt)] font-black text-xl">ที่ 1</span>
                        <span className="font-mono-tabular text-xs font-black">
                          {leaderboard[0].accuracy}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <RacerAvatarPreview
                        vehicle={leaderboard[2].vehicle}
                        helmet={leaderboard[2].helmet}
                        suitColor={leaderboard[2].suitColor}
                        eyewear={leaderboard[2].eyewear}
                        size="sm"
                      />
                      <span className="text-xs font-extrabold truncate max-w-full my-1">
                        {leaderboard[2].name}
                      </span>
                      <div className="w-full bg-[#FED7AA] comic-border-sm rounded-t-xl h-14 flex flex-col items-center justify-center">
                        <span className="font-[family-name:var(--font-prompt)] font-black text-base">ที่ 3</span>
                        <span className="font-mono-tabular text-xs font-bold">
                          {leaderboard[2].accuracy}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ตารางคะแนนกระชับ */}
                <div className="bg-white comic-border-sm rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-sm font-bold">
                    <thead>
                      <tr className="bg-slate-100 border-b-2 border-[#2B2A33] text-xs font-black text-[#334155]">
                        <th className="py-2 px-3">อันดับ</th>
                        <th className="py-2 px-3">นักซิ่ง</th>
                        <th className="py-2 px-3 text-right">ความแม่นยำ</th>
                        <th className="py-2 px-3 text-right">เวลา</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {leaderboard.map((row, idx) => (
                        <tr key={row.id} className={row.isPlayer ? 'bg-[#FFF3CF] font-black' : ''}>
                          <td className="py-2 px-3 font-mono-tabular">#{idx + 1}</td>
                          <td className="py-2 px-3 truncate max-w-[160px]">{row.name}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular">
                            {row.accuracy}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular">
                            {row.finishTime}s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={handleSyncRacingToGradebook}
                    disabled={racingGameSync.busy}
                    data-testid="game-sync-pp5"
                    className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm flex items-center gap-2 shadow-lg active:scale-95 transition cursor-pointer disabled:opacity-60"
                  >
                    <BookOpenCheck className="w-4 h-4" />
                    <span>{racingGameSync.busy ? "กำลังตรวจ…" : "💾 บันทึกคะแนนลง ปพ.5"}</span>
                  </button>
                </div>
                {racingSyncStatus && (
                  <p
                    role="status"
                    data-testid="game-sync-status"
                    className={`mt-2 text-center text-xs font-bold ${racingGameSync.outcome?.ok ? 'text-emerald-700' : 'text-amber-800'}`}
                  >
                    {racingSyncStatus}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* โหมดทดสอบ 2 จอคู่กัน (ซ้าย = จอครู / ขวา = จอนักเรียน) */}
        {playMode === 'split' && (
          <div className="w-full lg:w-[420px] h-[54%] lg:h-full border-t-4 lg:border-t-0 lg:border-l-4 border-[#F2A516] bg-[#2B2A33] shrink-0">
            <StudentControllerPad
              roomPin={roomPin}
              syncedState={currentRoomStateSnapshot}
              onSendAction={sendStudentControllerAction}
              isEmbeddedInSplit={true}
            />
          </div>
        )}
      </div>

      {/* ====================================================================
          ป็อปอัป [ ❓ วิธีเล่น ] สั้นกระชับ 3 ข้อ (เข้าใจใน 3 วินาที)
          ==================================================================== */}
      {showHowToPlay && (
        <div className="fixed inset-0 bg-slate-950/75 flex items-center justify-center p-4 z-50">
          <div className="bg-[#FFFFFF] comic-border rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[#2B2A33] pb-2.5">
              <h3 className="font-[family-name:var(--font-prompt)] font-black text-2xl text-[#2B2A33]">
                วิธีเล่นใน 3 วินาที
              </h3>
              <button
                type="button"
                onClick={() => setShowHowToPlay(false)}
                className="comic-button bg-white p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-base font-extrabold text-[#2B2A33]">
              <div className="bg-white comic-border-sm rounded-xl p-3 flex items-center gap-3">
                <span className="bg-[#F2A516] border-2 border-[#2B2A33] w-8 h-8 rounded-lg flex items-center justify-center font-black shrink-0">
                  1
                </span>
                <span>นักเรียนสแกน QR แต่งตัวและเลือกรถเข้าห้องรอ เมื่อครบแล้วครูกดเริ่ม</span>
              </div>

              <div className="bg-white comic-border-sm rounded-xl p-3 flex items-center gap-3">
                <span className="bg-[#168A4A] border-2 border-[#2B2A33] w-8 h-8 rounded-lg flex items-center justify-center font-black shrink-0">
                  2
                </span>
                <span>กดเลือกคำตอบที่ถูก เพื่อปล่อยไนโตรสายรุ้งพุ่งแซง</span>
              </div>

              <div className="bg-white comic-border-sm rounded-xl p-3 flex items-center gap-3">
                <span className="bg-[#5BA8F5] border-2 border-[#2B2A33] w-8 h-8 rounded-lg flex items-center justify-center font-black shrink-0">
                  3
                </span>
                <span>กดเปลี่ยนเลนบน-ล่าง เพื่อหลบสิ่งกีดขวางเข้าเส้นชัย!</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowHowToPlay(false)}
              className="w-full comic-button bg-[#168A4A] text-[#2B2A33] py-3 rounded-xl font-[family-name:var(--font-prompt)] font-black text-lg"
            >
              เข้าใจแล้ว ลุยเลย!
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          ป็อปอัป QR Code & ลิงก์แยกจอครู / จอนักเรียน (ใช้เปิดบนอุปกรณ์อื่น)
          ==================================================================== */}
      {showQrModal && (
        <div className="fixed inset-0 bg-slate-950/75 flex items-center justify-center p-4 z-50">
          <div className="bg-[#FFFFFF] comic-border rounded-2xl p-6 max-w-md w-full text-center space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[#2B2A33] pb-2.5">
              <h3 className="font-[family-name:var(--font-prompt)] font-black text-xl text-[#2B2A33]">
                QR & ลิงก์แยกจอ (ครู / นักเรียน)
              </h3>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="comic-button bg-white p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 py-1">
              <div className="bg-white p-3 rounded-2xl border-3 border-[#2B2A33]">
                <QRCodeSVG value={studentJoinUrl} size={160} level="M" />
              </div>
              <div className="bg-[#F2A516] comic-border-sm px-5 py-1 rounded-xl font-mono-tabular font-black text-2xl text-[#2B2A33]">
                PIN: {roomPin}
              </div>
            </div>

            <div className="space-y-2 text-left">
              <div className="bg-white comic-border-sm rounded-xl p-2.5">
                <div className="text-[11px] font-black text-slate-500 mb-1">
                  ลิงก์สำหรับจอนักเรียน (แต่งตัว + จอยตอบคำถาม):
                </div>
                <div className="font-mono text-xs bg-slate-100 p-1.5 rounded truncate mb-2">
                  {studentJoinUrl}
                </div>
                <button
                  type="button"
                  onClick={copyStudentLink}
                  className="w-full comic-button bg-[#5BA8F5] text-[#2B2A33] py-2 rounded-lg font-[family-name:var(--font-prompt)] font-black text-sm flex items-center justify-center gap-1.5"
                >
                  {copiedStudentLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>
                    {copiedStudentLink ? 'คัดลอกลิงก์นักเรียนแล้ว!' : 'คัดลอกลิงก์จอนักเรียน'}
                  </span>
                </button>
              </div>

              <div className="bg-white comic-border-sm rounded-xl p-2.5">
                <div className="text-[11px] font-black text-slate-500 mb-1">
                  ลิงก์สำหรับจอครู (หน้าห้องรอเริ่ม + สนามแข่ง):
                </div>
                <div className="font-mono text-xs bg-slate-100 p-1.5 rounded truncate mb-2">
                  {teacherScreenUrl}
                </div>
                <button
                  type="button"
                  onClick={copyTeacherLink}
                  className="w-full comic-button bg-[#F2A516] text-[#2B2A33] py-2 rounded-lg font-[family-name:var(--font-prompt)] font-black text-sm flex items-center justify-center gap-1.5"
                >
                  {copiedTeacherLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedTeacherLink ? 'คัดลอกลิงก์จอครูแล้ว!' : 'คัดลอกลิงก์จอครู'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full comic-button bg-[#168A4A] text-[#2B2A33] py-2.5 rounded-xl font-[family-name:var(--font-prompt)] font-black text-base"
            >
              กลับสู่ห้องรอเริ่มเกม
            </button>
          </div>
        </div>
      )}

      {/* Racing Question Bank Management Modal */}
      <RacingQuestionBankModal
        isOpen={isRacingBankOpen}
        onClose={() => setIsRacingBankOpen(false)}
        quizSets={customQuizSets}
        selectedQuizId={selectedCustomQuizId}
        onSelectQuizSet={(id) => setSelectedCustomQuizId(id)}
        onEditQuizSet={(qs) => setEditingQuizForRacing(qs)}
        onDeleteQuizSet={(id) => {
          if (!window.confirm('คุณต้องการลบชุดคำถามนี้ใช่หรือไม่?')) return;
          deleteUnifiedQuizSet(id);
          const all = getAllMergedQuizSets();
          setCustomQuizSets(all);
          if (selectedCustomQuizId === id) setSelectedCustomQuizId(null);
        }}
        onCreateNewQuizSet={() => {
          const newSet = createEmptyQuizSet('ชุดโจทย์แข่งรถใหม่');
          setEditingQuizForRacing(newSet);
        }}
        onOpenAIModal={() => {
          setIsRacingBankOpen(false);
          setIsOpenQuickQuizModal(true);
        }}
        onRestoreDefaults={() => {
          restoreDefaultQuizSets();
          const all = getAllMergedQuizSets();
          setCustomQuizSets(all);
          if (all.length > 0) setSelectedCustomQuizId(all[0].id);
        }}
      />

      {/* Inline Full Quiz Editor Modal */}
      {editingQuizForRacing && (
        <QuizEditorModal
          initialQuiz={editingQuizForRacing}
          onSave={(updated) => {
            saveUnifiedQuizSet(updated);
            const all = getAllMergedQuizSets();
            setCustomQuizSets(all);
            setSelectedCustomQuizId(updated.id);
            setEditingQuizForRacing(null);
          }}
          onClose={() => setEditingQuizForRacing(null)}
        />
      )}

      {/* Quick AI Quiz Generation Modal */}
      <QuickAIQuizModal
        isOpen={isOpenQuickQuizModal}
        onClose={() => setIsOpenQuickQuizModal(false)}
        onSelectQuizSet={(quizSet: QuizSet) => {
          saveUnifiedQuizSet(quizSet);
          const updated = getUnifiedCustomQuizSets();
          setCustomQuizSets(updated);
          setSelectedCustomQuizId(quizSet.id);
          setIsOpenQuickQuizModal(false);
        }}
      />
    </div>
  );
}
