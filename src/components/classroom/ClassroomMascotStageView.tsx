"use client";

import React, { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MascotSprite,
  preloadMascotSprites,
} from "./MascotSprite";
import {
  assignClassroomMascots,
  calculateMascotDirection,
  extractStudentNickname,
  detectStudentGender,
  GIRL_MASCOT_IDS,
  BOY_MASCOT_IDS,
  TEACHER_MASCOT_IDS,
  MASCOTS_DATA,
  type MascotId,
  type MascotReaction,
} from "@/lib/classroom-mascots";
import {
  playClassroomSound,
  isSoundMuted,
  toggleSoundMuted,
} from "@/lib/classroom-audio";
import {
  Star,
  Plus,
  Minus,
  Check,
  CheckCheck,
  RotateCcw,
  Clock,
  UserX,
  FileText,
  Volume2,
  VolumeX,
  Sparkles,
  Shuffle,
  Swords,
  Maximize2,
  Minimize2,
  LayoutGrid,
  Users,
  Grid3X3,
  Columns,
  RefreshCw,
  X,
  Move,
  QrCode,
  Moon,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  Award,
  Milk,
  Utensils,
  Smile,
  Coins,
  Settings,
  Flag,
  Save,
  Search,
  CheckSquare,
  ClipboardCheck,
  HeartPulse,
  Shirt,
  Trophy,
  Pencil,
  ArrowLeftRight,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import { STARS_ENABLED } from "@/lib/features";

export type StageTheme = "stage" | "desks";
export type StageLayoutType = "rows" | "pairs" | "232" | "split" | "groups4" | "ushape" | "teams2" | "teams3" | "teams4" | "teams5" | "teams6" | "teams";
export type StageInteractionMode = "attendance" | "stars" | "milk" | "teeth" | "lunch" | "savings";

export interface StageStudent {
  id: string;
  name: string;
  number: number;
  points: number;
  avatar?: string;
  photo?: string;
  leaveType?: "ลากิจ" | "ลาป่วย";
  attendanceStatus?: "present" | "late" | "leave" | "absent" | null;
  gender?: "ชาย" | "หญิง";
  milkChecked?: boolean;
  teethChecked?: boolean;
  lunchChecked?: boolean;
  savingsChecked?: boolean;
  homeworkSubmitted?: boolean;
}

export interface FloatingStarBurst {
  id: string;
  studentId: string;
  x: number;
  y: number;
  text: string;
}

export interface ClassroomMascotStageViewProps {
  students: StageStudent[];
  roomName: string;
  subjectName: string;
  teacherDisplayName?: string;
  teacherMascotId?: "T01" | "T02";
  onAddPoint?: (studentId: string, delta: number) => void;
  onAwardAllStars?: () => Promise<boolean>;
  isAwardingAllStars?: boolean;
  onUpdateAttendance?: (
    studentId: string,
    status: "present" | "late" | "leave" | "absent",
    leaveType?: "ลากิจ" | "ลาป่วย"
  ) => Promise<boolean>;
  onOpenRoutine: (category: "milk" | "teeth" | "lunch" | "saving" | "health") => void;
  onOpenAssignments: () => void;
  onMarkAllPresent: () => void;
  onResetAttendance: () => void;
  onChangeStudentMascot?: (studentId: string, mascotId: MascotId) => void;
  onOpenQrModal?: () => void;
  onClose?: () => void;
}

// ─── Team Grouping Definitions ───
export interface TeamMatData {
  teamIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  borderColor: string;
  bgTint: string;
  headerGrad: string;
  label: string;
  studentIds: string[];
  totalScore: number;
}

export const DEFAULT_TEAM_THEMES = [
  {
    name: "ทีมสิงโต 🦁 (กลุ่ม 1)",
    shortName: "สิงโต",
    emoji: "🦁",
    color: "#EF4444",
    borderColor: "border-rose-300",
    bgTint: "bg-rose-50/80",
    headerGrad: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)",
  },
  {
    name: "ทีมโลมา 🐬 (กลุ่ม 2)",
    shortName: "โลมา",
    emoji: "🐬",
    color: "#3B82F6",
    borderColor: "border-sky-300",
    bgTint: "bg-sky-50/80",
    headerGrad: "linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)",
  },
  {
    name: "ทีมมังกร 🐉 (กลุ่ม 3)",
    shortName: "มังกร",
    emoji: "🐉",
    color: "#10B981",
    borderColor: "border-emerald-300",
    bgTint: "bg-emerald-50/80",
    headerGrad: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
  },
  {
    name: "ทีมเสือโคร่ง 🐯 (กลุ่ม 4)",
    shortName: "เสือโคร่ง",
    emoji: "🐯",
    color: "#F59E0B",
    borderColor: "border-amber-300",
    bgTint: "bg-amber-50/80",
    headerGrad: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)",
  },
  {
    name: "ทีมยูนิคอร์น 🦄 (กลุ่ม 5)",
    shortName: "ยูนิคอร์น",
    emoji: "🦄",
    color: "#8B5CF6",
    borderColor: "border-purple-300",
    bgTint: "bg-purple-50/80",
    headerGrad: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)",
  },
  {
    name: "ทีมฟลามิงโก 🦩 (กลุ่ม 6)",
    shortName: "ฟลามิงโก",
    emoji: "🦩",
    color: "#EC4899",
    borderColor: "border-pink-300",
    bgTint: "bg-pink-50/80",
    headerGrad: "linear-gradient(135deg, #EC4899 0%, #DB2777 100%)",
  },
];

// ─── Radial Action Fan Nodes (Trigonometric Coordinates with Zero Overlap) ───
const ATTENDANCE_RADIAL_NODES = [
  {
    id: "absent" as const,
    status: "absent" as const,
    label: "ขาดเรียน",
    icon: UserX,
    angleDeg: 130, // top-left
    reaction: "dizzy" as const,
    badgeText: "❌ ขาดเรียน",
    sound: "whoosh" as const,
    bgClass: "bg-rose-500 hover:bg-rose-600 text-white",
    activeClass: "bg-rose-600 text-white ring-4 ring-rose-300 shadow-rose-500/40",
  },
  {
    id: "leave_affair" as const,
    status: "leave" as const,
    label: "ลากิจ",
    icon: FileText,
    angleDeg: 155, // mid-top-left
    reaction: "bashful" as const,
    badgeText: "📝 ลากิจเรียบร้อย",
    sound: "pop" as const,
    bgClass: "bg-orange-500 hover:bg-orange-600 text-white",
    activeClass: "bg-orange-600 text-white ring-4 ring-orange-300 shadow-orange-500/40",
  },
  {
    id: "leave_sick" as const,
    status: "leave" as const,
    label: "ลาป่วย",
    icon: HeartPulse,
    angleDeg: 180, // exact left
    reaction: "sleepy" as const,
    badgeText: "💊 ลาป่วย (หายไวๆ นะ)",
    sound: "whoosh" as const,
    bgClass: "bg-sky-500 hover:bg-sky-600 text-white",
    activeClass: "bg-sky-600 text-white ring-4 ring-sky-300 shadow-sky-500/40",
  },
  {
    id: "late" as const,
    status: "late" as const,
    label: "สาย",
    icon: Clock,
    angleDeg: 205, // mid-bottom-left
    reaction: "surprised" as const,
    badgeText: "⏰ มาสายนะจ๊ะ",
    sound: "beep" as const,
    bgClass: "bg-amber-500 hover:bg-amber-600 text-white",
    activeClass: "bg-amber-600 text-white ring-4 ring-amber-300 shadow-amber-500/40",
  },
  {
    id: "present" as const,
    status: "present" as const,
    label: "มาเรียน",
    icon: Check,
    angleDeg: 230, // bottom-left
    reaction: "delighted" as const,
    badgeText: "🎉 มาเรียนแล้ว!",
    sound: "saveChime" as const,
    bgClass: "bg-emerald-500 hover:bg-emerald-600 text-white",
    activeClass: "bg-emerald-600 text-white ring-4 ring-emerald-300 shadow-emerald-500/40",
  },
];

const ROUTINE_RADIAL_NODES = [
  {
    id: "milk" as const,
    label: "ดื่มนม",
    icon: Milk,
    angleDeg: 80, // top-right
    bgClass: "bg-cyan-500 hover:bg-cyan-600 text-white",
  },
  {
    id: "teeth" as const,
    label: "แปรงฟัน",
    icon: Smile,
    angleDeg: 50, // mid-top-right
    bgClass: "bg-purple-500 hover:bg-purple-600 text-white",
  },
  {
    id: "lunch" as const,
    label: "อาหาร",
    icon: Utensils,
    angleDeg: 20, // mid-right
    bgClass: "bg-orange-500 hover:bg-orange-600 text-white",
  },
  {
    id: "saving" as const,
    label: "ออมเงิน",
    icon: Coins,
    angleDeg: -10, // mid-bottom-right
    bgClass: "bg-amber-400 hover:bg-amber-500 text-amber-950",
  },
  {
    id: "health" as const,
    label: "สุขภาพ",
    icon: Shirt,
    angleDeg: -40, // bottom-right
    bgClass: "bg-pink-500 hover:bg-pink-600 text-white",
  },
];


export const MASCOT_CATALOG_OPTIONS: Array<{
  id: MascotId;
  name: string;
  personality: string;
  group: "boy" | "girl" | "teacher";
  badgeBg: string;
}> = [
  { id: "B01", name: "น้องแทน", personality: "สายทะเล้น ขี้เล่น", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "B02", name: "น้องกานต์", personality: "เด็กเนิร์ดแว่นโต", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "B03", name: "น้องหมูอ้วน", personality: "เด็กอวบอารมณ์ดี", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "G01", name: "น้องพิม", personality: "สายเรียบร้อย มารยาทงาม", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "G02", name: "น้องฟ้า", personality: "สาวสปอร์ตี้ขาลุย", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "G03", name: "น้องเบลล์", personality: "คุณหนูดราม่าทวินเทล", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "T01", name: "คุณครูเมย์", personality: "คุณครูผู้หญิงใจดี", group: "teacher", badgeBg: "bg-amber-100 text-amber-800" },
  { id: "T02", name: "คุณครูบอส", personality: "คุณครูผู้ชายพลังบวก", group: "teacher", badgeBg: "bg-amber-100 text-amber-800" },
];

export const ClassroomMascotStageView: React.FC<ClassroomMascotStageViewProps> = ({
  students = [],
  roomName,
  subjectName,
  teacherDisplayName = "คุณครู",
  teacherMascotId = "T01",
  onAddPoint,
  onAwardAllStars,
  isAwardingAllStars,
  onUpdateAttendance,
  onOpenRoutine,
  onOpenAssignments,
  onMarkAllPresent,
  onResetAttendance,
  onChangeStudentMascot,
  onOpenQrModal,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageFloorRef = useRef<HTMLDivElement>(null);

  // ─── Teacher Mascot Selection (T01: ครูเมย์, T02: ครูบอส) ───
  const [selectedTeacherMascot, setSelectedTeacherMascot] = useState<"T01" | "T02">(teacherMascotId || "T01");

  // ─── Stage Mode (Stage without desks vs. Wooden Desks) ───
  const [stageTheme, setStageTheme] = useState<StageTheme>("stage");

  const [layoutType, setLayoutType] = useState<StageLayoutType>("pairs");
  const [interactionMode, setInteractionMode] = useState<StageInteractionMode>("attendance");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [hoveredStudentId, setHoveredStudentId] = useState<string | null>(null);
  const [jumpingStudentId, setJumpingStudentId] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<string, MascotReaction>>({});
  const [isMuted, setIsMuted] = useState<boolean>(() => isSoundMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);

  // Floating Star Bursts
  const [floatingStars, setFloatingStars] = useState<FloatingStarBurst[]>([]);

  // Viral One-Tap Radial Action Wheel Modal & Live Mascot Reactions
  const [radialStudentId, setRadialStudentId] = useState<string | null>(null);
  const activeRadialStudent = students.find(s => s.id === radialStudentId);
  const [radialMascotReaction, setRadialMascotReaction] = useState<MascotReaction | null>(null);
  const [radialMascotAnim, setRadialMascotAnim] = useState<"bounce" | "wobble" | "celebrate" | null>(null);
  const [radialToast, setRadialToast] = useState<{ text: string; id: number } | null>(null);
  const [radialAnimKey, setRadialAnimKey] = useState<number>(0);

  // Dynamic Grouping & Teams System (2 to 6 teams)
  const [teamCount, setTeamCount] = useState<number>(4);
  const [teamAssignments, setTeamAssignments] = useState<Record<string, number>>({});
  const [teamNames, setTeamNames] = useState<Record<number, string>>({});
  const [editingTeamIdx, setEditingTeamIdx] = useState<number | null>(null);
  const [tempTeamName, setTempTeamName] = useState<string>("");

  // Drag and Drop Mascot Movement & Swap State
  const [draggedStudent, setDraggedStudent] = useState<StageStudent | null>(null);
  const [dragOverStudentId, setDragOverStudentId] = useState<string | null>(null);
  const [dragOverTeamIdx, setDragOverTeamIdx] = useState<number | null>(null);
  const [isClickSwapMode, setIsClickSwapMode] = useState<boolean>(false);
  const [clickSwapFirstStudent, setClickSwapFirstStudent] = useState<StageStudent | null>(null);

  // Red Curtain Theater Spotlight Modal (สุ่มชื่อ)
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);
  const [theaterWinner, setTheaterWinner] = useState<StageStudent | null>(null);
  const [isTheaterSpinning, setIsTheaterSpinning] = useState(false);
  const [theaterCountdown, setTheaterCountdown] = useState<number | null>(null);
  const [pickedHistoryIds, setPickedHistoryIds] = useState<Set<string>>(new Set());

  // Edit / Move Seating Mode
  const [isMoveSeatingMode, setIsMoveSeatingMode] = useState(false);
  const [swapFirstId, setSwapFirstId] = useState<string | null>(null);
  const [hasBlackboard, setHasBlackboard] = useState(false);

  // Mascot Customizer / Picker Dialog
  const [isMascotPickerOpen, setIsMascotPickerOpen] = useState(false);
  const [mascotFilterTab, setMascotFilterTab] = useState<"all" | "boy" | "girl" | "teacher">("all");
  const [customMascotOverrides, setCustomMascotOverrides] = useState<Record<string, MascotId>>(() => {
    if (typeof window !== "undefined") {
      try {
        const roomKey = roomName || "default";
        const saved1 = localStorage.getItem(`classroom_mascot_overrides_${roomKey}`);
        const saved2 = localStorage.getItem(`teacher_hub_mascot_overrides_${roomKey}`);
        const o1 = saved1 ? JSON.parse(saved1) : {};
        const o2 = saved2 ? JSON.parse(saved2) : {};
        return { ...o2, ...o1 };
      } catch {
        /* fallback */
      }
    }
    return {};
  });

  const handleSelectMascotForStudent = useCallback(
    (studentId: string, mascotId: MascotId) => {
      setCustomMascotOverrides((prev) => {
        const next = { ...prev, [studentId]: mascotId };
        if (typeof window !== "undefined") {
          try {
            const roomKey = roomName || "default";
            localStorage.setItem(
              `classroom_mascot_overrides_${roomKey}`,
              JSON.stringify(next)
            );
            localStorage.setItem(
              `teacher_hub_mascot_overrides_${roomKey}`,
              JSON.stringify(next)
            );
          } catch {
            /* ignore */
          }
        }
        return next;
      });
      onChangeStudentMascot?.(studentId, mascotId);
    },
    [roomName, onChangeStudentMascot]
  );

  const AVAILABLE_MASCOTS_CYCLE: MascotId[] = ["B01", "B02", "B03", "G01", "G02", "G03", "T01", "T02"];

  const handleCycleStudentMascot = (delta: -1 | 1) => {
    if (!activeRadialStudent) return;
    const currentMascotId = mascotMap[activeRadialStudent.id] || "B01";
    let curIdx = AVAILABLE_MASCOTS_CYCLE.indexOf(currentMascotId);
    if (curIdx === -1) curIdx = 0;
    const nextIdx = (curIdx + delta + AVAILABLE_MASCOTS_CYCLE.length) % AVAILABLE_MASCOTS_CYCLE.length;
    const nextMascot = AVAILABLE_MASCOTS_CYCLE[nextIdx];

    handleSelectMascotForStudent(activeRadialStudent.id, nextMascot);

    setRadialMascotReaction("starstruck");
    setRadialMascotAnim("bounce");
    setRadialAnimKey((k) => k + 1);
    const mLabel = MASCOTS_DATA[nextMascot]?.label || nextMascot;
    setRadialToast({ text: `เปลี่ยนเป็น: ${mLabel} ✨`, id: Date.now() });
    playClassroomSound("pop");
    setTimeout(() => {
      setRadialToast((cur) => (cur?.text.startsWith("เปลี่ยนเป็น") ? null : cur));
    }, 2200);
  };

  // Sleeping / Nap Game State (แอบหลับ)
  const [isNapGameActive, setIsNapGameActive] = useState(false);
  const [sleepingStudentIds, setSleepingStudentIds] = useState<Set<string>>(new Set());

  // Countdown Timer Overlay State (นาฬิกา)
  const [isTimerOpen, setIsTimerOpen] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(180); // default 3 minutes
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Rock-Paper-Scissors Duel Modal State
  const [isRpsOpen, setIsRpsOpen] = useState(false);
  const [rpsStudents, setRpsStudents] = useState<[StageStudent, StageStudent] | null>(null);
  const [rpsCountdown, setRpsCountdown] = useState<number | null>(null);
  const [rpsResult, setRpsResult] = useState<{
    p1Choice: "rock" | "paper" | "scissors";
    p2Choice: "rock" | "paper" | "scissors";
    winnerIndex: 0 | 1 | "draw";
  } | null>(null);

  // Global mouse cursor in stage coordinates
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  // Assign deterministic mascots to students with custom overrides
  const mascotMap = useMemo(() => {
    return assignClassroomMascots(
      roomName || "room",
      students.map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, gender: s.gender })),
      customMascotOverrides
    );
  }, [roomName, students, customMascotOverrides]);

  // Preload mascot sprites
  useEffect(() => {
    const ids = Object.values(mascotMap);
    ids.push("T01", "T02");
    preloadMascotSprites(ids, true);
  }, [mascotMap]);

  // Desk and Free-standing Stage Dimensions
  const isStage = stageTheme === "stage";
  const DESK_W = isStage ? 136 : 132;
  const DESK_H = isStage ? 152 : 146;
  const GAP_X = isStage ? 26 : 14;
  const GAP_Y = isStage ? 26 : 18;
  const AISLE_GAP = 60;

  // Calculate Positions based on chosen layout
  const { spots, stageW, stageH, teamMats } = useMemo(() => {
    const total = students.length;
    const spotsList: Array<{ x: number; y: number }> = [];
    const topMargin = isStage ? 90 : hasBlackboard ? 180 : 80;
    const sideMargin = isStage ? 60 : 70;
    const mats: TeamMatData[] = [];

    if (layoutType.startsWith("teams")) {
      const activeCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
      const count = Math.max(2, Math.min(6, activeCount));
      const teamsPerRow = count <= 2 ? 2 : count <= 4 ? 2 : 3;

      // Group students by team based on persistent/shuffled assignments
      const teamMembers: StageStudent[][] = Array.from({ length: count }, () => []);
      students.forEach((s, idx) => {
        const assignedTeam = teamAssignments[s.id] ?? (idx % count);
        const safeTeam = Math.max(0, Math.min(count - 1, assignedTeam));
        teamMembers[safeTeam].push(s);
      });

      const maxMembers = Math.max(...teamMembers.map((m) => m.length), 1);
      const colsPerTeam = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(maxMembers * 1.25))));
      const rowsPerTeam = Math.ceil(maxMembers / colsPerTeam);

      const matW = colsPerTeam * DESK_W + (colsPerTeam - 1) * GAP_X + 48;
      const matH = rowsPerTeam * DESK_H + (rowsPerTeam - 1) * GAP_Y + 84;
      const spacingX = 36;
      const spacingY = 44;
      const teamTopMargin = 120; // Room for top Team Toolbar

      const studentSpotsMap: Record<string, { x: number; y: number }> = {};
      const matsList: TeamMatData[] = [];

      for (let t = 0; t < count; t++) {
        const tr = Math.floor(t / teamsPerRow);
        const tc = t % teamsPerRow;
        const matX = sideMargin + tc * (matW + spacingX);
        const matY = teamTopMargin + tr * (matH + spacingY);

        const theme = DEFAULT_TEAM_THEMES[t % DEFAULT_TEAM_THEMES.length];
        const members = teamMembers[t];
        const teamTotalScore = members.reduce((sum, s) => sum + (s.points || 0), 0);

        matsList.push({
          teamIndex: t,
          x: matX,
          y: matY,
          w: matW,
          h: matH,
          color: theme.color,
          borderColor: theme.borderColor,
          bgTint: theme.bgTint,
          headerGrad: theme.headerGrad,
          label: teamNames[t] || theme.name,
          studentIds: members.map((m) => m.id),
          totalScore: teamTotalScore,
        });

        members.forEach((student, i) => {
          const r = Math.floor(i / colsPerTeam);
          const c = i % colsPerTeam;
          studentSpotsMap[student.id] = {
            x: matX + 24 + c * (DESK_W + GAP_X),
            y: matY + 64 + r * (DESK_H + GAP_Y),
          };
        });
      }

      students.forEach((s) => {
        spotsList.push(studentSpotsMap[s.id] || { x: 100, y: 100 });
      });

      const numRows = Math.ceil(count / teamsPerRow);
      const totalW = sideMargin * 2 + teamsPerRow * (matW + spacingX);
      const totalH = teamTopMargin + numRows * (matH + spacingY) + 160;

      return {
        spots: spotsList,
        stageW: Math.max(1200, totalW),
        stageH: Math.max(780, totalH),
        teamMats: matsList,
      };
    }

    if (layoutType === "pairs") {
      const pairsPerRow = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(total / 2))));
      const desksPerRow = pairsPerRow * 2;
      const rowCount = Math.ceil(total / desksPerRow);

      let maxRowW = 0;
      let idx = 0;
      for (let r = 0; r < rowCount; r++) {
        let curX = sideMargin;
        const curY = topMargin + r * (DESK_H + GAP_Y);

        for (let p = 0; p < pairsPerRow; p++) {
          for (let d = 0; d < 2; d++) {
            if (idx < total) {
              spotsList.push({ x: curX + d * (DESK_W + GAP_X), y: curY });
              idx++;
            }
          }
          curX += 2 * DESK_W + GAP_X + AISLE_GAP;
        }
        maxRowW = Math.max(maxRowW, curX - AISLE_GAP + sideMargin);
      }
      return {
        spots: spotsList,
        stageW: Math.max(1050, maxRowW),
        stageH: topMargin + rowCount * (DESK_H + GAP_Y) + 140,
        teamMats: [],
      };
    }

    if (layoutType === "split") {
      const colsPerSide = Math.max(2, Math.min(3, Math.ceil(Math.sqrt(total / 2))));
      const rowCount = Math.ceil(total / (colsPerSide * 2));
      const leftW = colsPerSide * DESK_W + (colsPerSide - 1) * GAP_X;
      const centerAisle = 140;

      let idx = 0;
      for (let r = 0; r < rowCount; r++) {
        const curY = topMargin + r * (DESK_H + GAP_Y);
        for (let c = 0; c < colsPerSide; c++) {
          if (idx < total) {
            spotsList.push({ x: sideMargin + c * (DESK_W + GAP_X), y: curY });
            idx++;
          }
        }
        for (let c = 0; c < colsPerSide; c++) {
          if (idx < total) {
            spotsList.push({
              x: sideMargin + leftW + centerAisle + c * (DESK_W + GAP_X),
              y: curY,
            });
            idx++;
          }
        }
      }
      const totalW = sideMargin * 2 + leftW * 2 + centerAisle;
      return {
        spots: spotsList,
        stageW: Math.max(1100, totalW),
        stageH: topMargin + rowCount * (DESK_H + GAP_Y) + 140,
        teamMats: [],
      };
    }

    if (layoutType === "groups4") {
      const clustersCount = Math.ceil(total / 4);
      const clustersPerRow = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(clustersCount))));
      const clusterW = 2 * DESK_W + GAP_X;
      const clusterH = 2 * DESK_H + GAP_Y;
      const clusterGapX = 54;
      const clusterGapY = 44;

      let studentIdx = 0;
      for (let i = 0; i < clustersCount; i++) {
        const cr = Math.floor(i / clustersPerRow);
        const cc = i % clustersPerRow;
        const cx = sideMargin + cc * (clusterW + clusterGapX);
        const cy = topMargin + cr * (clusterH + clusterGapY);

        const deskOffsets = [
          { x: 0, y: 0 },
          { x: DESK_W + GAP_X, y: 0 },
          { x: 0, y: DESK_H + GAP_Y },
          { x: DESK_W + GAP_X, y: DESK_H + GAP_Y },
        ];

        for (const offset of deskOffsets) {
          if (studentIdx < total) {
            spotsList.push({ x: cx + offset.x, y: cy + offset.y });
            studentIdx++;
          }
        }
      }
      const numRows = Math.ceil(clustersCount / clustersPerRow);
      const totalW = sideMargin * 2 + clustersPerRow * (clusterW + clusterGapX) - clusterGapX;
      return {
        spots: spotsList,
        stageW: Math.max(1050, totalW),
        stageH: topMargin + numRows * (clusterH + clusterGapY) + 140,
        teamMats: [],
      };
    }

    if (layoutType === "ushape") {
      const sideDesks = Math.max(3, Math.floor(total / 3));
      const bottomDesks = Math.max(4, total - sideDesks * 2);
      const uWidth = Math.max(bottomDesks * (DESK_W + GAP_X), 720);

      let idx = 0;
      for (let i = 0; i < sideDesks; i++) {
        if (idx < total) {
          spotsList.push({ x: sideMargin, y: topMargin + i * (DESK_H + GAP_Y) });
          idx++;
        }
      }
      const botY = topMargin + sideDesks * (DESK_H + GAP_Y);
      for (let i = 0; i < bottomDesks; i++) {
        if (idx < total) {
          spotsList.push({ x: sideMargin + i * (DESK_W + GAP_X), y: botY });
          idx++;
        }
      }
      for (let i = sideDesks - 1; i >= 0; i--) {
        if (idx < total) {
          spotsList.push({ x: sideMargin + uWidth, y: topMargin + i * (DESK_H + GAP_Y) });
          idx++;
        }
      }
      return {
        spots: spotsList,
        stageW: sideMargin * 2 + uWidth + DESK_W + 60,
        stageH: botY + DESK_H + 140,
        teamMats: [],
      };
    }

    // Default: Rows (แถวเดี่ยว)
    const cols = Math.max(4, Math.min(8, Math.ceil(Math.sqrt(total * 1.3))));
    const rowCount = Math.ceil(total / cols);
    for (let i = 0; i < total; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      spotsList.push({
        x: sideMargin + c * (DESK_W + GAP_X),
        y: topMargin + r * (DESK_H + GAP_Y),
      });
    }
    const totalW = sideMargin * 2 + cols * (DESK_W + GAP_X);
    return {
      spots: spotsList,
      stageW: Math.max(1050, totalW),
      stageH: topMargin + rowCount * (DESK_H + GAP_Y) + 140,
      teamMats: [],
    };
  }, [layoutType, students, hasBlackboard, isStage, DESK_W, DESK_H, GAP_X, GAP_Y, teamCount, teamAssignments, teamNames]);

  // Track Pointer Move inside stage canvas
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageFloorRef.current || containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCursorPos({ x, y });
  }, []);

  const handlePointerLeave = useCallback(() => {
    setCursorPos(null);
  }, []);

  // Compute Active Focus Target for 9-Direction Gaze
  const targetCoords = useMemo(() => {
    const focusId = selectedStudentId || theaterWinner?.id || activeRadialStudent?.id;
    if (focusId) {
      const idx = students.findIndex((s) => s.id === focusId);
      if (idx !== -1 && spots[idx]) {
        return {
          x: spots[idx].x + DESK_W / 2,
          y: spots[idx].y + 40,
          exceptId: focusId,
        };
      }
    }
    if (cursorPos) {
      return { x: cursorPos.x, y: cursorPos.y, exceptId: null };
    }
    return null;
  }, [selectedStudentId, theaterWinner, activeRadialStudent, students, spots, cursorPos, DESK_W]);

  // Thai Date String
  const thaiDateStr = useMemo(() => {
    const now = new Date();
    const thaiMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const thaiDays = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
    return `วัน${thaiDays[now.getDay()]}ที่ ${now.getDate()} ${thaiMonths[now.getMonth()]} พ.ศ. ${now.getFullYear() + 543}`;
  }, []);

  // Attendance Counts Tally
  const attendanceCounts = useMemo(() => {
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    let none = 0;

    students.forEach((s) => {
      const st = s.attendanceStatus;
      if (st === "present") present++;
      else if (st === "late") late++;
      else if (st === "leave") leave++;
      else if (st === "absent") absent++;
      else none++;
    });

    return { present, late, leave, absent, none };
  }, [students]);

  // Action: Add Star Point
  const handleAddStar = (studentId: string, delta: number) => {
    if (!STARS_ENABLED) return; // ระบบดาวปิด
    if (delta > 0) {
      playClassroomSound("pop");
      setJumpingStudentId(studentId);
      setReactions((prev) => ({ ...prev, [studentId]: "starstruck" }));

      // Find student spot to trigger single floating star
      const idx = students.findIndex((s) => s.id === studentId);
      if (idx !== -1 && spots[idx]) {
        const spot = spots[idx];
        const newStar: FloatingStarBurst = {
          id: `star-${studentId}-${Date.now()}`,
          studentId,
          x: spot.x + DESK_W / 2,
          y: spot.y + 10,
          text: "+1 ★",
        };
        setFloatingStars((prev) => [...prev, newStar]);
        setTimeout(() => {
          setFloatingStars((prev) => prev.filter((s) => s.id !== newStar.id));
        }, 1800);
      }

      launchConfetti();
      setTimeout(() => {
        setJumpingStudentId(null);
        setReactions((prev) => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
      }, 1500);
    } else {
      playClassroomSound("tick");
    }
    onAddPoint?.(studentId, delta);
  };

  // Action: Award +1 Star to Whole Class with Floating Star Storm!
  const handleAwardAllStars = async () => {
    if (!STARS_ENABLED) return; // ระบบดาวปิด
    if (onAwardAllStars) {
      if (isAwardingAllStars || students.length === 0) return;
      const confirmed = await onAwardAllStars();
      if (!confirmed) return;
    } else {
      playClassroomSound("celebration");
      launchConfetti();
    }

    // Trigger floating +1 star above EVERY student on the stage!
    const newStarBursts: FloatingStarBurst[] = students.map((s, idx) => {
      const spot = spots[idx] || { x: 100, y: 100 };
      return {
        id: `burst-${s.id}-${Date.now()}-${Math.random()}`,
        studentId: s.id,
        x: spot.x + DESK_W / 2,
        y: spot.y + 10,
        text: "+1 ★",
      };
    });
    setFloatingStars((prev) => [...prev, ...newStarBursts]);
    setTimeout(() => {
      setFloatingStars((prev) => prev.filter((item) => !newStarBursts.some((ns) => ns.id === item.id)));
    }, 2200);

    if (!onAwardAllStars) {
      students.forEach((s) => {
        onAddPoint?.(s.id, 1);
      });
    }

    setReactions((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        next[s.id] = "delighted";
      });
      return next;
    });

    setTimeout(() => {
      setReactions({});
    }, 2500);
  };

  // Action: Nap Game (แอบหลับ)
  const handleToggleNapGame = () => {
    if (isNapGameActive) {
      setIsNapGameActive(false);
      setSleepingStudentIds(new Set());
      playClassroomSound("whoosh");
    } else {
      setIsNapGameActive(true);
      playClassroomSound("tick");
      const count = Math.min(students.length, Math.floor(Math.random() * 3) + 3);
      const sleeping = new Set<string>();
      while (sleeping.size < count) {
        const rand = students[Math.floor(Math.random() * students.length)];
        sleeping.add(rand.id);
      }
      setSleepingStudentIds(sleeping);
    }
  };

  // Action: Wake Up Sleeping Student
  const handleWakeUpStudent = (studentId: string) => {
    setSleepingStudentIds((prev) => {
      const next = new Set(prev);
      next.delete(studentId);
      return next;
    });
    playClassroomSound("pop");
    setJumpingStudentId(studentId);
    setReactions((prev) => ({ ...prev, [studentId]: "surprised" }));
    setTimeout(() => {
      setJumpingStudentId(null);
      setReactions((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
    }, 1200);
  };

  // Action: Red Curtain Theater Spotlight Picker (สุ่มชื่อ)
  const handleTriggerTheaterPicker = () => {
    if (students.length === 0) return;
    setIsTheaterOpen(true);
    setIsTheaterSpinning(true);
    setTheaterWinner(null);
    setTheaterCountdown(3);
    playClassroomSound("drumroll");

    // 3, 2, 1 Countdown
    let cd = 3;
    const cdInterval = setInterval(() => {
      cd--;
      if (cd > 0) {
        setTheaterCountdown(cd);
        playClassroomSound("beep");
      } else {
        clearInterval(cdInterval);
        setTheaterCountdown(null);

        // Rapid Shuffle Spin
        let spinCount = 0;
        const spinInterval = setInterval(() => {
          const randIdx = Math.floor(Math.random() * students.length);
          setTheaterWinner(students[randIdx]);
          playClassroomSound("tick", 0.4);
          spinCount++;

          if (spinCount >= 18) {
            clearInterval(spinInterval);
            let pool = students.filter((s) => !pickedHistoryIds.has(s.id));
            if (pool.length === 0) {
              pool = students;
              setPickedHistoryIds(new Set());
            }
            const final = pool[Math.floor(Math.random() * pool.length)];
            setTheaterWinner(final);
            setPickedHistoryIds((prev) => new Set([...prev, final.id]));
            setIsTheaterSpinning(false);
            playClassroomSound("fanfare", 0.95);
            launchConfetti();
          }
        }, 80);
      }
    }, 600);
  };

  // Action: Start Rock-Paper-Scissors Duel
  const handleStartRpsDuel = () => {
    if (students.length < 2) return;
    const s1Idx = Math.floor(Math.random() * students.length);
    let s2Idx = Math.floor(Math.random() * students.length);
    while (s2Idx === s1Idx) {
      s2Idx = Math.floor(Math.random() * students.length);
    }
    setRpsStudents([students[s1Idx], students[s2Idx]]);
    setRpsResult(null);
    setRpsCountdown(3);
    setIsRpsOpen(true);
    playClassroomSound("fight");

    let count = 3;
    const timer = setInterval(() => {
      count--;
      if (count > 0) {
        setRpsCountdown(count);
        playClassroomSound("beep");
      } else {
        clearInterval(timer);
        setRpsCountdown(0);

        const choices: Array<"rock" | "paper" | "scissors"> = ["rock", "paper", "scissors"];
        const p1 = choices[Math.floor(Math.random() * 3)];
        const p2 = choices[Math.floor(Math.random() * 3)];

        let winner: 0 | 1 | "draw" = "draw";
        if (p1 === p2) winner = "draw";
        else if (
          (p1 === "rock" && p2 === "scissors") ||
          (p1 === "scissors" && p2 === "paper") ||
          (p1 === "paper" && p2 === "rock")
        ) {
          winner = 0;
        } else {
          winner = 1;
        }

        setRpsResult({ p1Choice: p1, p2Choice: p2, winnerIndex: winner });

        if (winner === "draw") {
          playClassroomSound("draw");
        } else {
          playClassroomSound("celebration");
          launchConfetti();
          const winningStudent = winner === 0 ? students[s1Idx] : students[s2Idx];
          onAddPoint?.(winningStudent.id, 1);
        }
      }
    }, 700);
  };

  // Countdown Timer Effect
  useEffect(() => {
    if (!isTimerRunning || timerSeconds <= 0) return;
    const interval = setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          playClassroomSound("timerEnd");
          setIsTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, timerSeconds]);

  // Handle Mascot Click (Smooth Radial Wheel directly over stage!)
  const handleDeskClick = (student: StageStudent) => {
    // Click-to-Swap Mode (สลับตำแหน่งระหว่าง 2 คน)
    if (isClickSwapMode) {
      if (!clickSwapFirstStudent) {
        setClickSwapFirstStudent(student);
        playClassroomSound("pop");
      } else if (clickSwapFirstStudent.id === student.id) {
        setClickSwapFirstStudent(null);
        playClassroomSound("tick");
      } else {
        handleSwapStudents(clickSwapFirstStudent.id, student.id);
        setClickSwapFirstStudent(null);
      }
      return;
    }

    if (isMoveSeatingMode) {
      if (!swapFirstId) {
        setSwapFirstId(student.id);
        playClassroomSound("tick");
      } else if (swapFirstId === student.id) {
        setSwapFirstId(null);
      } else {
        handleSwapStudents(swapFirstId, student.id);
        setSwapFirstId(null);
      }
      return;
    }

    if (isNapGameActive && sleepingStudentIds.has(student.id)) {
      handleWakeUpStudent(student.id);
      return;
    }

    setRadialStudentId(student.id);
    setSelectedStudentId(student.id);
    const initialReaction = reactions[student.id] || "delighted";
    setRadialMascotReaction(initialReaction);
    setRadialMascotAnim("bounce");
    setRadialToast({ text: `สวัสดี! ${extractStudentNickname(student.name)} ✨`, id: Date.now() });
    setRadialAnimKey((k) => k + 1);
    playClassroomSound("pop");
  };

  // Radial Wheel: Next / Prev Student Navigation
  const handleCycleRadialStudent = (direction: -1 | 1) => {
    if (!activeRadialStudent || students.length <= 1) return;
    const curIdx = students.findIndex((s) => s.id === activeRadialStudent.id);
    const nextIdx = (curIdx + direction + students.length) % students.length;
    const nextStudent = students[nextIdx];
    setRadialStudentId(nextStudent.id);
    setSelectedStudentId(nextStudent.id);
    const initialReaction = reactions[nextStudent.id] || "delighted";
    setRadialMascotReaction(initialReaction);
    setRadialMascotAnim("bounce");
    setRadialToast({ text: `${extractStudentNickname(nextStudent.name)} (#${nextStudent.number}) ✨`, id: Date.now() });
    setRadialAnimKey((k) => k + 1);
    playClassroomSound("hover", 0.4);
  };

  // Radial Action: Attendance Button Click
  const handleRadialAttendanceClick = async (node: (typeof ATTENDANCE_RADIAL_NODES)[number]) => {
    if (!activeRadialStudent) return;
    const leaveType = node.id === "leave_sick" ? "ลาป่วย" : node.id === "leave_affair" ? "ลากิจ" : undefined;
    if (!await onUpdateAttendance?.(activeRadialStudent.id, node.status, leaveType)) return;

    setRadialMascotReaction(node.reaction);
    setRadialMascotAnim(node.status === "present" ? "bounce" : node.status === "late" ? "wobble" : "bounce");
    setRadialToast({ text: node.badgeText, id: Date.now() });
    setRadialAnimKey((k) => k + 1);

    playClassroomSound(node.sound);
    if (node.status === "present") {
      launchConfetti();
    }

    setReactions((prev) => ({ ...prev, [activeRadialStudent.id]: node.reaction }));
    setTimeout(() => {
      setRadialToast((cur) => (cur?.text === node.badgeText ? null : cur));
    }, 2400);
  };

  // Radial Action: +1 Star
  const handleRadialAddStar = () => {
    if (!activeRadialStudent) return;
    handleAddStar(activeRadialStudent.id, 1);
    setRadialMascotReaction("starstruck");
    setRadialMascotAnim("bounce");
    setRadialToast({ text: "⭐ +1 ดาว ยอดเยี่ยมมาก!", id: Date.now() });
    setRadialAnimKey((k) => k + 1);
    playClassroomSound("celebration");
    launchConfetti();
    setTimeout(() => {
      setRadialToast((cur) => (cur?.text === "⭐ +1 ดาว ยอดเยี่ยมมาก!" ? null : cur));
    }, 2400);
  };

  // Radial Action: Tap Center Mascot
  const handleTapCenterMascot = () => {
    if (!activeRadialStudent) return;
    const funReactions: MascotReaction[] = ["heart", "sparkles", "starstruck", "delighted", "blink"];
    const randReaction = funReactions[Math.floor(Math.random() * funReactions.length)];
    const funToasts = [
      "💖 จ๊ะเอ๋! รักคุณครูนะ",
      "✨ ตั้งใจเรียนเต็มที่ครับ/ค่ะ!",
      "🥰 พร้อมลุยทุกกิจกรรมแล้ว!",
      "⭐ วันนี้หนู/ผมพร้อมเรียนแล้ว!",
    ];
    const randToast = funToasts[Math.floor(Math.random() * funToasts.length)];

    setRadialMascotReaction(randReaction);
    setRadialMascotAnim("bounce");
    setRadialToast({ text: randToast, id: Date.now() });
    setRadialAnimKey((k) => k + 1);
    playClassroomSound("pop");
    setReactions((prev) => ({ ...prev, [activeRadialStudent.id]: randReaction }));
    setTimeout(() => {
      setRadialToast((cur) => (cur?.text === randToast ? null : cur));
    }, 2400);
  };

  // Radial Action: Quick Attendance Cycle
  const handleRadialAttendanceCycle = () => {
    if (!activeRadialStudent) return;
    const current = activeRadialStudent.attendanceStatus;
    const nextStatus = current === "present" ? "late" : current === "late" ? "leave" : current === "leave" ? "absent" : "present";
    const matchingNode = ATTENDANCE_RADIAL_NODES.find((n) => n.status === nextStatus) || ATTENDANCE_RADIAL_NODES[4];
    handleRadialAttendanceClick(matchingNode);
  };

  // Team Management: Reshuffle Teams
  const handleReshuffleTeams = () => {
    if (students.length === 0) return;
    const currentCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
    playClassroomSound("drumroll");

    const shuffled = [...students];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const newAssignments: Record<string, number> = {};
    shuffled.forEach((s, idx) => {
      newAssignments[s.id] = idx % currentCount;
    });
    setTeamAssignments(newAssignments);

    const funReactions: MascotReaction[] = ["surprised", "sparkles", "starstruck", "delighted"];
    const newReactions: Record<string, MascotReaction> = {};
    students.forEach((s) => {
      newReactions[s.id] = funReactions[Math.floor(Math.random() * funReactions.length)];
    });
    setReactions(newReactions);

    setTimeout(() => {
      playClassroomSound("fanfare");
      launchConfetti();
    }, 350);

    setTimeout(() => {
      setReactions({});
    }, 2200);
  };

  // Team Management: Balanced Boy-Girl Shuffle
  const handleBalancedGenderShuffle = () => {
    if (students.length === 0) return;
    const currentCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
    playClassroomSound("drumroll");

    const boys = students.filter((s) => (s.gender || detectStudentGender(s.name)) === "ชาย");
    const girls = students.filter((s) => (s.gender || detectStudentGender(s.name)) === "หญิง");

    for (let i = boys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [boys[i], boys[j]] = [boys[j], boys[i]];
    }
    for (let i = girls.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [girls[i], girls[j]] = [girls[j], girls[i]];
    }

    const newAssignments: Record<string, number> = {};
    boys.forEach((s, idx) => {
      newAssignments[s.id] = idx % currentCount;
    });
    const offset = boys.length % currentCount;
    girls.forEach((s, idx) => {
      newAssignments[s.id] = (offset + idx) % currentCount;
    });
    setTeamAssignments(newAssignments);

    setTimeout(() => {
      playClassroomSound("fanfare");
      launchConfetti();
    }, 350);
  };

  // Team Management: Award +1 Star to Entire Team
  const handleAwardTeamStars = (teamIdx: number) => {
    if (!STARS_ENABLED) return; // ระบบดาวปิด
    const currentCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
    const members = students.filter(
      (s, idx) => (teamAssignments[s.id] ?? (idx % currentCount)) === teamIdx
    );
    if (members.length === 0) return;

    playClassroomSound("celebration");
    launchConfetti();

    const bursts: FloatingStarBurst[] = members.map((s) => {
      const sIdx = students.findIndex((st) => st.id === s.id);
      const spot = spots[sIdx] || { x: 100, y: 100 };
      return {
        id: `burst-team-${s.id}-${Date.now()}-${Math.random()}`,
        studentId: s.id,
        x: spot.x + DESK_W / 2,
        y: spot.y + 10,
        text: "+1 ★",
      };
    });
    setFloatingStars((prev) => [...prev, ...bursts]);
    setTimeout(() => {
      setFloatingStars((prev) => prev.filter((item) => !bursts.some((b) => b.id === item.id)));
    }, 2200);

    members.forEach((s) => {
      onAddPoint?.(s.id, 1);
    });

    setReactions((prev) => {
      const next = { ...prev };
      members.forEach((s) => {
        next[s.id] = "starstruck";
      });
      return next;
    });

    setTimeout(() => {
      setReactions((prev) => {
        const next = { ...prev };
        members.forEach((s) => {
          delete next[s.id];
        });
        return next;
      });
    }, 2000);
  };

  // Move Student to a specific Team
  const handleMoveStudentToTeam = (studentId: string, targetTeamIdx: number) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    const currentCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
    const safeTargetIdx = Math.max(0, Math.min(currentCount - 1, targetTeamIdx));
    const targetTheme = DEFAULT_TEAM_THEMES[safeTargetIdx % DEFAULT_TEAM_THEMES.length];
    const teamLabel = teamNames[safeTargetIdx] || targetTheme.name;

    setTeamAssignments((prev) => ({
      ...prev,
      [studentId]: safeTargetIdx,
    }));

    playClassroomSound("saveChime");
    launchConfetti();
    setReactions((prev) => ({ ...prev, [studentId]: "starstruck" }));

    const sIdx = students.findIndex((s) => s.id === studentId);
    const spot = spots[sIdx] || { x: 100, y: 100 };
    setFloatingStars((prev) => [
      ...prev,
      {
        id: `move-${studentId}-${Date.now()}`,
        studentId,
        x: spot.x + DESK_W / 2,
        y: spot.y + 10,
        text: `ย้ายเข้า ${targetTheme.shortName} ✨`,
      },
    ]);

    setTimeout(() => {
      setReactions((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
    }, 2000);
  };

  // Swap Two Students (Between Teams or Seats)
  const handleSwapStudents = (studentIdA: string, studentIdB: string) => {
    if (studentIdA === studentIdB) return;
    const studentA = students.find((s) => s.id === studentIdA);
    const studentB = students.find((s) => s.id === studentIdB);
    if (!studentA || !studentB) return;

    const idxA = students.findIndex((s) => s.id === studentIdA);
    const idxB = students.findIndex((s) => s.id === studentIdB);
    const currentCount = layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;

    const teamA = teamAssignments[studentIdA] ?? (idxA % currentCount);
    const teamB = teamAssignments[studentIdB] ?? (idxB % currentCount);

    setTeamAssignments((prev) => ({
      ...prev,
      [studentIdA]: teamB,
      [studentIdB]: teamA,
    }));

    playClassroomSound("fanfare");
    launchConfetti();
    setReactions((prev) => ({
      ...prev,
      [studentIdA]: "surprised",
      [studentIdB]: "starstruck",
    }));

    const spotA = spots[idxA] || { x: 100, y: 100 };
    const spotB = spots[idxB] || { x: 200, y: 100 };
    setFloatingStars((prev) => [
      ...prev,
      {
        id: `swap-a-${studentIdA}-${Date.now()}`,
        studentId: studentIdA,
        x: spotA.x + DESK_W / 2,
        y: spotA.y + 10,
        text: `🔄 สลับกับ ${extractStudentNickname(studentB.name)}`,
      },
      {
        id: `swap-b-${studentIdB}-${Date.now()}`,
        studentId: studentIdB,
        x: spotB.x + DESK_W / 2,
        y: spotB.y + 10,
        text: `🔄 สลับกับ ${extractStudentNickname(studentA.name)}`,
      },
    ]);

    setTimeout(() => {
      setReactions((prev) => {
        const next = { ...prev };
        delete next[studentIdA];
        delete next[studentIdB];
        return next;
      });
    }, 2200);
  };

  // Keyboard navigation for Radial Wheel, Theater & Modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRadialStudentId(null);
        setIsTheaterOpen(false);
        setIsTimerOpen(false);
        setIsRpsOpen(false);
      } else if (e.key === "ArrowLeft") {
        handleCycleRadialStudent(-1);
      } else if (e.key === "ArrowRight") {
        handleCycleRadialStudent(1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeRadialStudent, students]);

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        backgroundColor: "#F7F4EC",
        backgroundImage: `
          radial-gradient(ellipse at 50% 12%, rgba(254, 243, 199, 0.45) 0%, transparent 60%),
          radial-gradient(at 10% 90%, rgba(209, 250, 229, 0.35) 0px, transparent 50%),
          radial-gradient(at 90% 90%, rgba(254, 215, 170, 0.25) 0px, transparent 50%),
          radial-gradient(#D5CBB5 1.5px, transparent 1.5px)
        `,
        backgroundSize: "100% 100%, 100% 100%, 100% 100%, 24px 24px",
      }}
      className={
        isFullscreen
          ? "fixed inset-0 z-[100] flex flex-col select-none touch-none overflow-hidden font-thai"
          : "relative w-full rounded-3xl overflow-hidden shadow-2xl border-2 border-amber-200/60 h-[calc(100vh-125px)] min-h-[680px] flex flex-col font-thai select-none touch-none"
      }
    >
      {/* ─── 1. TOP HEADER BAR (Soft Neo-Brutalism Theme) ─── */}
      <div className="relative z-30 flex items-center justify-between px-6 py-3 bg-[#FFFDF7] border-b-[2.5px] border-[#18181B] shadow-[0px_3px_0px_#18181B]">
        {/* Left: Class & Thai Date Badge */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-1.5 shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B]">
            <span className="text-sm font-black text-[#18181B]">
              🏫 {roomName || "ป.1"} {subjectName ? `(${subjectName})` : ""}
            </span>
            <span className="text-[#18181B]/40 font-black">|</span>
            <span className="text-xs font-black text-[#18181B]/80">{thaiDateStr}</span>
          </div>

          {/* Teacher Mascot Standing (Clickable to switch between T01 ครูเมย์ / T02 ครูบอส) */}
          <button
            type="button"
            onClick={() => {
              setSelectedTeacherMascot((prev) => (prev === "T01" ? "T02" : "T01"));
              playClassroomSound("pop");
            }}
            title="คลิกเพื่อสลับตัวละครครูหญิง / ครูชาย"
            className="hidden md:flex items-center gap-1.5 rounded-xl bg-[#FFE600] hover:bg-[#FFD700] px-3.5 py-1 shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
          >
            <MascotSprite id={selectedTeacherMascot} size={30} direction={4} />
            <span className="text-xs font-black text-[#18181B]">
              {teacherDisplayName
                ? (teacherDisplayName.startsWith("ครู") || teacherDisplayName.startsWith("คุณครู")
                    ? teacherDisplayName
                    : `คุณครู${teacherDisplayName}`)
                : (selectedTeacherMascot === "T01" ? "คุณครูเมย์" : "คุณครูบอส")}
            </span>
            <span className="text-[10px] text-[#18181B] bg-white border border-[#18181B] px-1.5 py-0.5 rounded-md font-black">
              สลับ
            </span>
          </button>
        </div>

        {/* Center: Stage View Mode (Stage vs. Desks) */}
        <div className="flex items-center gap-1 rounded-xl bg-[#FCEB95]/40 p-1 shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B]">
          <button
            type="button"
            onClick={() => {
              setStageTheme("stage");
              setHasBlackboard(false);
              playClassroomSound("pop");
            }}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-black transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] cursor-pointer ${
              isStage
                ? "bg-[#FFE600] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]"
                : "text-[#18181B]/70 hover:text-[#18181B]"
            }`}
          >
            <span>✨</span>
            <span>เวทีมาสคอต (Stage)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStageTheme("desks");
              setHasBlackboard(true);
              playClassroomSound("pop");
            }}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-black transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] cursor-pointer ${
              !isStage
                ? "bg-[#FFE600] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]"
                : "text-[#18181B]/70 hover:text-[#18181B]"
            }`}
          >
            <span>🪵</span>
            <span>ผังโต๊ะเรียนไม้ (Desks)</span>
          </button>
        </div>

        {/* Right: Sound, Fullscreen, Close */}
        <div className="flex items-center gap-2">
          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = toggleSoundMuted();
              setIsMuted(next);
            }}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#18181B] hover:bg-[#FCEB95]/40 shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-600 stroke-[2.2]" /> : <Volume2 className="w-4 h-4 text-emerald-600 stroke-[2.2]" />}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#18181B] hover:bg-[#FCEB95]/40 shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
            title={isFullscreen ? "ย่อหน้าจอ" : "เต็มจอ"}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 stroke-[2.2]" /> : <Maximize2 className="w-4 h-4 stroke-[2.2]" />}
          </button>

          {/* Close / Exit Button */}
          <button
            type="button"
            onClick={() => {
              if (isFullscreen) {
                setIsFullscreen(false);
              } else {
                onClose?.();
              }
            }}
            className="grid h-9 w-9 place-items-center rounded-xl bg-[#F87171] hover:bg-[#EF4444] text-[#18181B] shadow-[2px_2px_0px_#18181B] border-[2px] border-[#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
            title="ออก / ปิด Classroom"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* ─── 2. CLASSROOM STAGE CANVAS FLOOR ─── */}
      <div className="flex-1 w-full overflow-auto relative">
        <div
          ref={stageFloorRef}
          style={{ width: stageW, height: stageH, minWidth: "100%", minHeight: "100%" }}
          className="relative mx-auto"
        >
          {/* Blackboard (when in desks mode) */}
          {!isStage && hasBlackboard && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none">
              <div className="relative px-12 py-3.5 rounded-3xl bg-[#1e4a3d] border-4 border-[#85532a] shadow-[0_12px_28px_rgba(0,0,0,0.22)] flex flex-col items-center min-w-[360px] sm:min-w-[500px]">
                <div className="absolute -bottom-2 inset-x-2 h-2.5 bg-[#6b4221] rounded-b-md shadow-xs flex items-center justify-end px-5 gap-2">
                  <span className="w-5 h-1.5 bg-white/90 rounded-xs shadow-2xs" />
                  <span className="w-4 h-1.5 bg-amber-200/90 rounded-xs shadow-2xs" />
                </div>
                <p className="text-xl sm:text-2xl font-black text-amber-200 tracking-wide drop-shadow-sm flex items-center gap-2">
                  <span>🏫</span>
                  <span>{roomName || "ห้องเรียน"}</span>
                  {subjectName && <span className="text-white/80 text-base font-bold">({subjectName})</span>}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-emerald-100/90 mt-0.5">
                  {thaiDateStr}
                </p>
              </div>
            </div>
          )}

          {/* Floating Team Management Toolbar when in Team Mode */}
          {layoutType.startsWith("teams") && (
            <div className="sticky top-3 inset-x-0 z-30 flex items-center justify-center pointer-events-none px-4 mb-3">
              <div className="flex items-center gap-3 bg-white/95 backdrop-blur-md px-5 py-2 rounded-full shadow-lg border border-amber-200/80 pointer-events-auto">
                <div className="flex items-center gap-1.5 pr-2 border-r border-amber-200">
                  <span className="text-xs font-black text-amber-950 flex items-center gap-1">
                    <Users className="w-4 h-4 text-amber-600" />
                    <span>จัดกลุ่ม:</span>
                  </span>
                  {[2, 3, 4, 5, 6].map((count) => {
                    const currentCount =
                      layoutType === "teams2" ? 2 : layoutType === "teams4" ? 4 : teamCount;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          setTeamCount(count);
                          setLayoutType(count === 2 ? "teams2" : count === 4 ? "teams4" : ("teams" as any));
                          playClassroomSound("pop");
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-black transition cursor-pointer ${
                          currentCount === count
                            ? "bg-amber-500 text-white shadow-xs"
                            : "bg-amber-100/70 hover:bg-amber-200/80 text-amber-950"
                        }`}
                      >
                        {count} ทีม
                      </button>
                    );
                  })}
                </div>

                {/* Reshuffle Button */}
                <button
                  type="button"
                  onClick={handleReshuffleTeams}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-black shadow-md transition active:scale-95 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>🎲 สุ่มจัดกลุ่มใหม่</span>
                </button>

                {/* Balanced Gender Shuffle */}
                <button
                  type="button"
                  onClick={handleBalancedGenderShuffle}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition active:scale-95 cursor-pointer"
                >
                  <span>⚖️ สมดุล ชาย-หญิง</span>
                </button>

                {/* Click-to-Swap / Move Mascot Mode */}
                <button
                  type="button"
                  onClick={() => {
                    setIsClickSwapMode((prev) => !prev);
                    setClickSwapFirstStudent(null);
                    playClassroomSound("pop");
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black shadow-md transition active:scale-95 cursor-pointer ${
                    isClickSwapMode
                      ? "bg-rose-500 text-white ring-2 ring-rose-300 ring-offset-1 animate-pulse"
                      : "bg-white hover:bg-amber-50 text-amber-950 border border-amber-300"
                  }`}
                  title="คลิกสลับตัวนักเรียนหรือลากเมาส์ไปวางที่กลุ่มอื่นได้เลย"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>
                    {isClickSwapMode
                      ? clickSwapFirstStudent
                        ? `แตะคนที่ 2 เพื่อสลับกับ ${extractStudentNickname(clickSwapFirstStudent.name)}`
                        : "เลือกคนที่ 1 เพื่อสลับ"
                      : "🔄 สลับตัว/ย้ายกลุ่ม"}
                  </span>
                </button>

                {/* Return to Desks */}
                <button
                  type="button"
                  onClick={() => {
                    setLayoutType("pairs");
                    playClassroomSound("pop");
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-slate-700 text-xs font-black transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>ออก</span>
                </button>
              </div>
            </div>
          )}

          {/* Interactive Colored Team Floor Mats (when in team mode) */}
          {teamMats.map((mat) => {
            const isMatDropTarget = dragOverTeamIdx === mat.teamIndex;
            return (
              <div
                key={`team-mat-${mat.teamIndex}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverTeamIdx !== mat.teamIndex) {
                    setDragOverTeamIdx(mat.teamIndex);
                  }
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  if (dragOverTeamIdx === mat.teamIndex) {
                    setDragOverTeamIdx(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId = e.dataTransfer.getData("text/plain") || draggedStudent?.id;
                  if (sourceId) {
                    handleMoveStudentToTeam(sourceId, mat.teamIndex);
                  }
                  setDragOverTeamIdx(null);
                  setDraggedStudent(null);
                  setDragOverStudentId(null);
                }}
                style={{
                  position: "absolute",
                  left: mat.x,
                  top: mat.y,
                  width: mat.w,
                  height: mat.h,
                }}
                className={`rounded-[32px] shadow-lg border-2 transition-all duration-200 ${mat.borderColor} ${mat.bgTint} backdrop-blur-xs flex flex-col pt-3 px-4 z-10 ${
                  isMatDropTarget
                    ? "ring-4 ring-amber-400 ring-offset-2 scale-[1.01] bg-amber-300/30"
                    : ""
                }`}
              >
                {/* Visual Dropzone Highlight when dragging over this team */}
                {isMatDropTarget && (
                  <div className="absolute inset-2 rounded-[28px] border-2 border-dashed border-amber-500 bg-amber-400/20 backdrop-blur-xs flex items-center justify-center z-30 pointer-events-none animate-pulse">
                    <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 text-white font-black text-xs shadow-lg">
                      <span>📥</span>
                      <span>ปล่อยเพื่อย้ายเข้า {mat.label}</span>
                    </div>
                  </div>
                )}
              {/* Team Mat Header Bar */}
              <div
                className="relative -mt-6 mb-2 flex items-center justify-between gap-3 px-4 py-1.5 rounded-full shadow-lg border border-white text-white pointer-events-auto"
                style={{ background: mat.headerGrad }}
              >
                {/* Left: Team Name (Editable) + Count */}
                <div className="flex items-center gap-1.5">
                  {editingTeamIdx === mat.teamIndex ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={tempTeamName}
                        onChange={(e) => setTempTeamName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            setTeamNames((prev) => ({
                              ...prev,
                              [mat.teamIndex]: tempTeamName.trim() || mat.label,
                            }));
                            setEditingTeamIdx(null);
                          }
                        }}
                        className="rounded-md bg-white/95 px-2 py-0.5 text-xs font-black text-slate-800 outline-none w-36"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setTeamNames((prev) => ({
                            ...prev,
                            [mat.teamIndex]: tempTeamName.trim() || mat.label,
                          }));
                          setEditingTeamIdx(null);
                        }}
                        className="grid h-6 w-6 place-items-center rounded-md bg-emerald-500 hover:bg-emerald-600 text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => {
                        setEditingTeamIdx(mat.teamIndex);
                        setTempTeamName(mat.label);
                      }}
                      title="คลิกเพื่อแก้ไขชื่อทีม"
                      className="flex items-center gap-1.5 cursor-pointer hover:opacity-90 group"
                    >
                      <span className="text-sm font-black drop-shadow-sm">{mat.label}</span>
                      <Pencil className="w-3 h-3 opacity-70 group-hover:opacity-100 transition" />
                    </div>
                  )}
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    {mat.studentIds.length} คน
                  </span>
                </div>

                {/* Right: Team Total Score Pill + +1 ทั้งทีม Button */}
                <div className="flex items-center gap-2">
                  {STARS_ENABLED && (<>
                  <div className="flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-black text-amber-300 border border-amber-300/40">
                    <Trophy className="w-3.5 h-3.5 text-yellow-300" />
                    <span>{mat.totalScore} คะแนน</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAwardTeamStars(mat.teamIndex)}
                    title="ให้ +1 ดาวแก่สมาชิกทุกคนในทีมนี้"
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-black shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-950 text-amber-950" />
                    <span>+1 ทั้งทีม</span>
                  </button>
                  </>)}
                </div>
              </div>
            </div>
          );
        })}

          {/* Floating Stars Burst Animation across Stage */}
          <AnimatePresence>
            {floatingStars.map((star) => (
              <motion.div
                key={star.id}
                initial={{ opacity: 0, y: 0, scale: 0.6 }}
                animate={{ opacity: [0, 1, 1, 0], y: -55, scale: [0.6, 1.25, 1.1, 0.9] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.8, ease: "easeOut" }}
                style={{
                  position: "absolute",
                  left: star.x,
                  top: star.y,
                  transform: "translateX(-50%)",
                  pointerEvents: "none",
                  zIndex: 60,
                }}
                className="flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-3.5 py-1 font-black text-amber-950 shadow-xl border-2 border-white text-xs"
              >
                <span className="text-sm">⭐</span>
                <span>{star.text}</span>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Student Desks or Free-Standing Mascots with Gaze Tracking */}
          {students.map((student, idx) => {
            const spot = spots[idx] || { x: 50 + idx * 140, y: 150 };
            const mascotId = mascotMap[student.id] || "G01";
            const isSelected = selectedStudentId === student.id;
            const isHovered = hoveredStudentId === student.id;
            const isJumping = jumpingStudentId === student.id;
            const isSleeping = sleepingStudentIds.has(student.id);
            const activeReaction = isSleeping ? "sleepy" : reactions[student.id] || null;

            // Direction calculation: Vector from student center to target
            const studentCenterX = spot.x + DESK_W / 2;
            const studentCenterY = spot.y + 40;

            let direction = 4;
            if (targetCoords) {
              if (targetCoords.exceptId !== student.id) {
                const dx = targetCoords.x - studentCenterX;
                const dy = targetCoords.y - studentCenterY;
                direction = calculateMascotDirection(dx, dy, 45);
              }
            }

            const attendance = student.attendanceStatus;
            const attendanceBadge = attendance === "late" ? ["สาย", "bg-amber-500"] :
              attendance === "leave" ? ["ลา", "bg-sky-500"] :
              attendance === "absent" ? ["ขาด", "bg-rose-600"] : ["ยังไม่เช็ก", "bg-slate-500"];
            const isAway = attendance === "absent" || attendance === "leave";

            const isBeingDragged = draggedStudent?.id === student.id;
            const isDragTarget = dragOverStudentId === student.id;
            const isClickSwapSelected = clickSwapFirstStudent?.id === student.id;

            return (
              <div
                key={student.id}
                draggable={true}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", student.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDraggedStudent(student);
                  playClassroomSound("tick");
                }}
                onDragEnd={() => {
                  setDraggedStudent(null);
                  setDragOverStudentId(null);
                  setDragOverTeamIdx(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = "move";
                  if (draggedStudent && draggedStudent.id !== student.id && dragOverStudentId !== student.id) {
                    setDragOverStudentId(student.id);
                  }
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  if (dragOverStudentId === student.id) {
                    setDragOverStudentId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const sourceStudentId = e.dataTransfer.getData("text/plain") || draggedStudent?.id;
                  if (sourceStudentId && sourceStudentId !== student.id) {
                    handleSwapStudents(sourceStudentId, student.id);
                  }
                  setDraggedStudent(null);
                  setDragOverStudentId(null);
                  setDragOverTeamIdx(null);
                }}
                data-stage-student={student.id}
                onClick={() => handleDeskClick(student)}
                onMouseEnter={() => setHoveredStudentId(student.id)}
                onMouseLeave={() => setHoveredStudentId(null)}
                style={{
                  position: "absolute",
                  left: spot.x,
                  top: spot.y,
                  width: DESK_W,
                  height: DESK_H,
                }}
                className={`group cursor-grab active:cursor-grabbing transition-all duration-150 ${
                  isAway ? "opacity-50 grayscale-30" : ""
                } ${
                  isBeingDragged
                    ? "opacity-35 scale-95 ring-2 ring-dashed ring-amber-400 z-10"
                    : isDragTarget
                    ? "scale-110 z-50 ring-4 ring-purple-500 ring-offset-2 bg-purple-100/70 rounded-3xl shadow-2xl"
                    : isClickSwapSelected
                    ? "scale-110 z-50 ring-4 ring-rose-500 ring-offset-2 bg-rose-100/70 rounded-3xl shadow-2xl animate-pulse"
                    : isSelected || swapFirstId === student.id
                    ? "scale-105 z-30"
                    : "hover:scale-103 z-20"
                }`}
              >
                {/* Visual Drag / Swap Target Badges */}
                {isDragTarget && (
                  <div className="absolute -top-3.5 inset-x-0 mx-auto w-max z-50 pointer-events-none animate-bounce">
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-black shadow-lg flex items-center gap-1 border border-white">
                      <span>🔄</span>
                      <span>ปล่อยเพื่อสลับที่</span>
                    </span>
                  </div>
                )}
                {isClickSwapSelected && (
                  <div className="absolute -top-3.5 inset-x-0 mx-auto w-max z-50 pointer-events-none animate-bounce">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black shadow-lg flex items-center gap-1 border border-white">
                      <span>👉</span>
                      <span>เลือกคนที่ 2 เพื่อสลับ</span>
                    </span>
                  </div>
                )}
                {/* Stage Mode (Free-standing on warm floor) vs Wooden Desk */}
                {isStage ? (
                  /* ─── WARM CLASSROOM FREE-STANDING MASCOT (No Wooden Desk!) ─── */
                  <div className="relative w-full h-full flex flex-col items-center justify-end pb-2">
                    {/* Star Count Badge on Top Right */}
                    {STARS_ENABLED && (student.points ?? 0) > 0 && !isSleeping && (
                      <div className="absolute top-1 right-2 z-20 flex items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-2.5 py-0.5 text-[11px] font-black text-amber-950 shadow-md border-2 border-white">
                        <span>★</span>
                        <span>{student.points}</span>
                      </div>
                    )}

                    {/* Sleeping Zzz Indicator */}
                    {isSleeping && (
                      <span className="absolute top-1 right-2 text-2xl animate-bounce drop-shadow-md z-30">
                        💤
                      </span>
                    )}

                    {/* Mascot Sprite with Direction & Jump */}
                    <div
                      className={`relative z-10 pointer-events-none ${
                        isJumping ? "animate-bounce" : ""
                      }`}
                    >
                      <MascotSprite
                        id={mascotId}
                        size={118}
                        direction={direction}
                        reaction={activeReaction}
                      />
                    </div>

                    {/* Soft Drop Shadow under Mascot's Feet */}
                    <div className="w-16 h-3 bg-amber-950/15 rounded-full blur-[2px] -mt-1 pointer-events-none" />

                    {/* Clean White Capsule Pill: [เลขที่] ชื่อเล่น */}
                    <div className="mt-1 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 shadow-md border border-amber-200/60 pointer-events-none max-w-[130px]">
                      <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-600 text-[10px] font-black text-white shrink-0">
                        {student.number ?? idx + 1}
                      </span>
                      <span className="truncate text-xs font-black text-slate-800">
                        {extractStudentNickname(student.name)}
                      </span>
                    </div>

                    {/* Attendance Indicator Tag */}
                    {attendance !== "present" && (
                      <span
                        className={`absolute -bottom-1 z-20 rounded-full px-2 py-0.2 text-[9px] font-black text-white shadow-xs pointer-events-none ${
                          attendanceBadge[1]
                        }`}
                      >
                        {attendanceBadge[0]}
                      </span>
                    )}
                  </div>
                ) : (
                  /* ─── WOODEN DESK THEME ─── */
                  <>
                    <div
                      className={`absolute -inset-2 rounded-2xl transition-all duration-200 pointer-events-none ${
                        swapFirstId === student.id
                          ? "bg-rose-400/60 ring-4 ring-rose-500 opacity-100 animate-pulse"
                          : isSelected
                          ? "border-4 border-[#FFB800] bg-[#FFF8E1]/50 shadow-[0_0_20px_rgba(255,184,0,0.3)] opacity-100 ring-4 ring-amber-300/40"
                          : isHovered
                          ? "bg-white/40 opacity-100"
                          : "opacity-0"
                      }`}
                    />

                    {isSleeping && (
                      <span className="absolute top-1 right-2 text-2xl animate-bounce drop-shadow-md z-30">
                        💤
                      </span>
                    )}

                    {STARS_ENABLED && (student.points ?? 0) > 0 && !isSleeping && (
                      <div className="absolute top-0 right-1 z-20 flex items-center gap-0.5 rounded-full bg-[#FFB800] px-2 py-0.5 text-[11px] font-black text-neutral-900 shadow-md border border-white">
                        <span>★</span>
                        <span>{student.points}</span>
                      </div>
                    )}

                    <div
                      className={`absolute left-1/2 -translate-x-1/2 top-0 pointer-events-none ${
                        isJumping ? "animate-bounce" : ""
                      }`}
                    >
                      <MascotSprite
                        id={mascotId}
                        size={118}
                        direction={direction}
                        reaction={activeReaction}
                      />
                    </div>

                    <div
                      className="absolute left-2 top-[86px] h-4 rounded-lg bg-[#de9e64] border border-[#b8783d] shadow-sm pointer-events-none"
                      style={{ width: DESK_W - 16 }}
                    />

                    <div
                      className="absolute left-3 top-[100px] h-8 rounded-b-xl bg-[#c98348] border-x border-b border-[#a1622b] shadow-md flex items-center justify-between px-2.5 pointer-events-none"
                      style={{ width: DESK_W - 24 }}
                    >
                      <span className="grid h-5 w-5 place-items-center rounded-md bg-slate-900 text-[10px] font-black text-white shadow-2xs">
                        #{student.number ?? idx + 1}
                      </span>
                      <span className="truncate text-xs font-black text-white drop-shadow-xs max-w-[65px]">
                        {extractStudentNickname(student.name)}
                      </span>
                    </div>

                    <div className="absolute -bottom-1.5 inset-x-0 flex items-center justify-center gap-1 z-20 pointer-events-none">
                      {attendance !== "present" && (
                        <span
                          className={`rounded-full px-2 py-0.2 text-[9px] font-black text-white shadow-xs ${
                            attendanceBadge[1]
                          }`}
                        >
                          {attendanceBadge[0]}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── 3. VIRAL 10-TOOL CIRCULAR BOTTOM DOCK ─── */}
      <div className="absolute bottom-3 inset-x-0 z-40 flex flex-col items-center pointer-events-none">
        {/* Attendance Summary Pill floating just above the dock */}
        <div className="mb-2 flex items-center gap-3 rounded-2xl bg-[#FFFDF7] px-5 py-2 shadow-[3px_3px_0px_#18181B] border-[2px] border-[#18181B] pointer-events-auto text-xs font-black text-[#18181B]">
          <span className="flex items-center gap-1 text-emerald-600">
            <span>🟢</span>
            <span>มา {attendanceCounts.present}</span>
          </span>
          <span className="flex items-center gap-1 text-amber-500">
            <span>🟡</span>
            <span>สาย {attendanceCounts.late}</span>
          </span>
          <span className="flex items-center gap-1 text-sky-500">
            <span>🔵</span>
            <span>ลา {attendanceCounts.leave}</span>
          </span>
          <span className="flex items-center gap-1 text-rose-500">
            <span>🔴</span>
            <span>ขาด {attendanceCounts.absent}</span>
          </span>
          {attendanceCounts.none > 0 && (
            <span className="flex items-center gap-1 text-[#18181B]/60">
              <span>⚪</span>
              <span>ยังไม่เช็ก {attendanceCounts.none}</span>
            </span>
          )}
        </div>

        {/* The 10 Circular Tool Dock */}
        {!isDockCollapsed ? (
          <div className="flex items-center gap-2.5 sm:gap-3 rounded-[2.2rem] bg-[#FFFDF7] px-6 py-3 shadow-[5px_5px_0px_#18181B] border-[2.5px] border-[#18181B] pointer-events-auto max-w-[95vw] overflow-x-auto">
            {/* 1. เช็กชื่อทั้งห้อง */}
            <button
              type="button"
              onClick={onMarkAllPresent}
              title="เช็กชื่อทั้งห้อง (มาทุกคน)"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#68CE9E] hover:bg-[#52B788] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <CheckCheck className="w-5 h-5 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">เช็กชื่อทั้งห้อง</span>
            </button>

            {/* 2. ล้างการเช็ก */}
            <button
              type="button"
              onClick={onResetAttendance}
              title="ล้างสถานะเช็กชื่อ"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#FFE4E6] hover:bg-[#FECDD3] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">ล้างการเช็ก</span>
            </button>

            {/* 3. +1 ดาวทั้งห้อง */}
            {STARS_ENABLED && (
            <button
              type="button"
              onClick={() => void handleAwardAllStars()}
              disabled={isAwardingAllStars}
              title="+1 ดาวให้นักเรียนทุกคน"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:cursor-wait shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <Star className="w-5 h-5 fill-[#18181B]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">{isAwardingAllStars ? "กำลังมอบดาว…" : "+1 ดาวทั้งห้อง"}</span>
            </button>
            )}

            {/* 4. สุ่มชื่อ (Red Curtain Theater Spotlight) */}
            <button
              type="button"
              onClick={handleTriggerTheaterPicker}
              title="สุ่มชื่อนักเรียนขึ้นเวที Spotlight"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#A855F7] hover:bg-[#9333EA] text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <Shuffle className="w-5 h-5 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">สุ่มชื่อ</span>
            </button>

            {/* 5. แอบหลับ (Nap Game) */}
            <button
              type="button"
              onClick={handleToggleNapGame}
              title="เกมจับเด็กแอบหลับ"
              className={`flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0 ${
                isNapGameActive ? "scale-105" : ""
              }`}
            >
              <div
                className={`grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105 ${
                  isNapGameActive
                    ? "bg-[#FFE600] text-[#18181B] animate-pulse"
                    : "bg-[#818CF8] hover:bg-[#6366F1] text-white"
                }`}
              >
                <Moon className="w-4 h-4 fill-current" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">แอบหลับ</span>
            </button>

            {/* 6. เป่ายิงฉุบดวล */}
            <button
              type="button"
              onClick={handleStartRpsDuel}
              title="เป่ายิงฉุบดวลหน้าห้อง"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#F87171] hover:bg-[#EF4444] text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <Swords className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">เป่ายิงฉุบ</span>
            </button>

            {/* 7. 2 ทีม */}
            <button
              type="button"
              onClick={() => {
                setTeamCount(2);
                setLayoutType("teams2");
                playClassroomSound("pop");
              }}
              title="แบ่ง 2 ทีม"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div
                className={`grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105 ${
                  layoutType === "teams2"
                    ? "bg-[#FFE600] text-[#18181B]"
                    : "bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#18181B]"
                }`}
              >
                <Columns className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">2 ทีม</span>
            </button>

            {/* 8. 4 ทีม */}
            <button
              type="button"
              onClick={() => {
                setTeamCount(4);
                setLayoutType("teams4");
                playClassroomSound("pop");
              }}
              title="แบ่ง 4 ทีม"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div
                className={`grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105 ${
                  layoutType === "teams4"
                    ? "bg-[#FFE600] text-[#18181B]"
                    : "bg-[#FB923C] hover:bg-[#F97316] text-[#18181B]"
                }`}
              >
                <Grid3X3 className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">4 ทีม</span>
            </button>

            {/* 9. นาฬิกา */}
            <button
              type="button"
              onClick={() => {
                setIsTimerOpen(true);
                playClassroomSound("tick");
              }}
              title="นาฬิกานับถอยหลัง"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-[#FACC15] hover:bg-[#EAB308] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <Clock className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]">นาฬิกา</span>
            </button>

            {/* 10. ย่อเมนู */}
            <button
              type="button"
              onClick={() => setIsDockCollapsed(true)}
              title="ย่อเมนูเครื่องมือ"
              className="flex flex-col items-center gap-1 group cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] shrink-0 pl-1 border-l-2 border-dashed border-[#18181B]/20"
            >
              <div className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full bg-white hover:bg-[#FCEB95]/40 text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition group-hover:scale-105">
                <ChevronDown className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[10px] font-black text-[#18181B]/70">ย่อเมนู</span>
            </button>
          </div>
        ) : (
          /* Collapsed Dock Mini Pill */
          <button
            type="button"
            onClick={() => setIsDockCollapsed(false)}
            className="flex items-center gap-2 rounded-xl bg-[#FFE600] px-5 py-2.5 shadow-[3px_3px_0px_#18181B] border-[2px] border-[#18181B] text-xs font-black text-[#18181B] hover:bg-[#FFD700] transition-all active:translate-x-[1px] active:translate-y-[1px] pointer-events-auto cursor-pointer"
          >
            <ChevronUp className="w-4 h-4 stroke-[2.5]" />
            <span>แสดงเครื่องมือ (10 อย่าง)</span>
          </button>
        )}
      </div>

      {/* ─── 4. LIQUID-SMOOTH RADIAL ACTION BLOOM WHEEL (Trigonometric Arc Geometry) ─── */}
      <AnimatePresence>
        {activeRadialStudent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setRadialStudentId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md select-none p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl flex flex-col items-center justify-center py-4"
            >
              {/* Previous Student Arrow */}
              {students.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleCycleRadialStudent(-1)}
                  title="คนก่อนหน้า (ลูกศรซ้าย)"
                  className="absolute -left-2 sm:-left-8 top-1/2 -translate-y-1/2 z-50 grid h-12 w-12 place-items-center rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-xl transition hover:scale-110 active:scale-95 text-2xl font-black cursor-pointer border border-amber-200/60"
                >
                  ‹
                </button>
              )}

              {/* Next Student Arrow */}
              {students.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleCycleRadialStudent(1)}
                  title="คนถัดไป (ลูกศรขวา)"
                  className="absolute -right-2 sm:-right-8 top-1/2 -translate-y-1/2 z-50 grid h-12 w-12 place-items-center rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-xl transition hover:scale-110 active:scale-95 text-2xl font-black cursor-pointer border border-amber-200/60"
                >
                  ›
                </button>
              )}

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setRadialStudentId(null)}
                className="absolute top-0 right-2 sm:right-6 z-50 grid h-10 w-10 place-items-center rounded-full bg-white/95 hover:bg-white text-slate-600 hover:text-slate-900 shadow-lg transition hover:scale-110 active:scale-95 cursor-pointer border border-amber-200/60"
              >
                <X className="w-5 h-5 stroke-[2.5]" />
              </button>

              {/* ─── Radial Action Arena ─── */}
              <div className="relative w-[500px] h-[500px] flex items-center justify-center">
                {/* Orbital Track Ring */}
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 0.45 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  className="absolute inset-0 m-auto w-[410px] h-[410px] rounded-full border-2 border-dashed border-amber-300/70 pointer-events-none"
                />

                {/* ─── Center Mascot Stage Circle Card ─── */}
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.5, opacity: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 26,
                  }}
                  className="relative z-30 w-52 h-52 sm:w-56 sm:h-56 rounded-full bg-white/98 shadow-[0_20px_50px_rgba(69,26,3,0.16)] ring-4 ring-amber-300/80 border-2 border-white flex flex-col items-center justify-center p-3 select-none"
                >
                  {/* Floating Action / Reaction Toast above Mascot */}
                  <AnimatePresence>
                    {radialToast && (
                      <motion.div
                        key={radialToast.id}
                        initial={{ opacity: 0, y: 12, scale: 0.8 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -16, scale: 0.8 }}
                        transition={{ type: "spring", stiffness: 450, damping: 25 }}
                        className="absolute -top-7 left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900/95 text-amber-300 px-4 py-1.5 text-xs font-black shadow-2xl border border-amber-300 pointer-events-none whitespace-nowrap flex items-center gap-1.5 drop-shadow-md"
                      >
                        <span>{radialToast.text}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Floating 'เปลี่ยนตัว' Button on Top-Right */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMascotPickerOpen(true);
                      playClassroomSound("pop");
                    }}
                    title="เปิดเลือกตัวละครมาสคอต"
                    className="absolute top-2.5 right-2.5 z-40 flex items-center gap-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/90 px-2.5 py-0.5 text-[11px] font-black shadow-2xs transition hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    <span>🎭</span>
                    <span>เปลี่ยนตัว</span>
                  </button>

                  {/* Mascot Sprite with Direction, Bounce & Quick Cycle Arrows */}
                  <div className="relative flex items-center justify-center w-full">
                    {/* Left Quick Cycle Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCycleStudentMascot(-1);
                      }}
                      title="สลับตัวละครก่อนหน้า"
                      className="absolute -left-3 sm:-left-4 z-40 grid h-7 w-7 place-items-center rounded-full bg-white/95 hover:bg-amber-100 text-amber-900 border border-amber-300 shadow-md text-sm font-black transition hover:scale-110 active:scale-95 cursor-pointer select-none"
                    >
                      ‹
                    </button>

                    <motion.div
                      key={`${activeRadialStudent.id}-${radialAnimKey}`}
                      animate={
                        radialMascotAnim === "bounce"
                          ? { y: [0, -26, 4, -12, 0], scale: [1, 1.15, 0.95, 1.05, 1] }
                          : radialMascotAnim === "wobble"
                          ? { rotate: [0, -10, 10, -6, 6, 0], scale: [1, 1.1, 1] }
                          : { scale: [0.95, 1.03, 1] }
                      }
                      transition={{ duration: 0.55, ease: "easeOut" }}
                      onClick={handleTapCenterMascot}
                      title="แตะที่มาสคอตเพื่อทักทาย!"
                      className="relative -mt-2 cursor-pointer active:scale-95 transition-transform"
                    >
                      <MascotSprite
                        id={mascotMap[activeRadialStudent.id] || "G01"}
                        size={130}
                        direction={
                          cursorPos
                            ? calculateMascotDirection(
                                cursorPos.x - stageW / 2,
                                cursorPos.y - stageH / 2,
                                40
                              )
                            : 4
                        }
                        reaction={radialMascotReaction || reactions[activeRadialStudent.id] || "delighted"}
                      />
                    </motion.div>

                    {/* Right Quick Cycle Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCycleStudentMascot(1);
                      }}
                      title="สลับตัวละครถัดไป"
                      className="absolute -right-3 sm:-right-4 z-40 grid h-7 w-7 place-items-center rounded-full bg-white/95 hover:bg-amber-100 text-amber-900 border border-amber-300 shadow-md text-sm font-black transition hover:scale-110 active:scale-95 cursor-pointer select-none"
                    >
                      ›
                    </button>
                  </div>

                  {/* Student Pill: (เลขที่) ชื่อเล่น */}
                  <div className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1 text-white shadow-sm mt-1">
                    <span className="text-xs font-black">#{activeRadialStudent.number}</span>
                    <span className="text-xs font-black">{activeRadialStudent.name}</span>
                  </div>

                  {/* Micro Routine & Points Strip with Vector SVG Icons */}
                  {STARS_ENABLED && (
                  <div className="mt-1.5 flex items-center gap-2 rounded-full bg-amber-50/90 px-3 py-0.5 text-[11px] font-bold text-slate-700 border border-amber-200/60 shadow-2xs">
                    <span className="flex items-center gap-0.5 text-amber-600 font-black">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{activeRadialStudent.points ?? 0}</span>
                    </span>
                  </div>
                  )}
                </motion.div>

                {/* ─── Left Arc: Attendance Status Circular Bubbles (Zero Text Collision) ─── */}
                {ATTENDANCE_RADIAL_NODES.map((node, index) => {
                  const rad = (node.angleDeg * Math.PI) / 180;
                  const radius = 205;
                  const targetX = Math.round(Math.cos(rad) * radius);
                  const targetY = Math.round(-Math.sin(rad) * radius);
                  const isActive = activeRadialStudent.attendanceStatus === node.status &&
                    (node.status !== "leave" || activeRadialStudent.leaveType === node.label);
                  const NodeIcon = node.icon;

                  return (
                    <motion.div
                      key={node.id}
                      initial={{ scale: 0, opacity: 0, x: 0, y: 0 }}
                      animate={{
                        scale: 1,
                        opacity: 1,
                        x: targetX,
                        y: targetY,
                      }}
                      exit={{
                        scale: 0,
                        opacity: 0,
                        x: 0,
                        y: 0,
                        transition: { duration: 0.15 },
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 24,
                        delay: 0.04 + index * 0.025,
                      }}
                      style={{
                        position: "absolute",
                        left: "50%",
                        top: "50%",
                      }}
                      className="-translate-x-1/2 -translate-y-1/2 z-40"
                    >
                      <div className="relative flex items-center justify-center">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.18, transition: { type: "spring", stiffness: 500, damping: 15 } }}
                          whileTap={{ scale: 0.9 }}
                          aria-pressed={isActive}
                          onClick={() => void handleRadialAttendanceClick(node)}
                          title={node.label}
                          className={`grid h-11 w-11 sm:h-12 sm:w-12 place-items-center rounded-full shadow-lg border-2 border-white transition cursor-pointer ${
                            isActive ? node.activeClass : node.bgClass
                          }`}
                        >
                          <NodeIcon className="w-5 h-5 stroke-[2.5]" />
                        </motion.button>
                        {/* Outer Left Label Pill - Zero Overlap */}
                        <span className="absolute right-full mr-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-black text-slate-800 shadow-md border border-amber-200/80 whitespace-nowrap pointer-events-none">
                          {node.label}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}

                {/* ─── Top & Right Arc: Routine Circular Bubbles (Zero Text Collision) ─── */}
                {ROUTINE_RADIAL_NODES.map((node, index) => {
                  const rad = (node.angleDeg * Math.PI) / 180;
                  const radius = 205;
                  const targetX = Math.round(Math.cos(rad) * radius);
                  const targetY = Math.round(-Math.sin(rad) * radius);
                  const RoutineIcon = node.icon;

                  return (
                    <motion.div
                      key={node.id}
                      initial={{ scale: 0, opacity: 0, x: 0, y: 0 }}
                      animate={{
                        scale: 1,
                        opacity: 1,
                        x: targetX,
                        y: targetY,
                      }}
                      exit={{
                        scale: 0,
                        opacity: 0,
                        x: 0,
                        y: 0,
                        transition: { duration: 0.15 },
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 24,
                        delay: 0.06 + index * 0.025,
                      }}
                      style={{
                        position: "absolute",
                        left: "50%",
                        top: "50%",
                      }}
                      className="-translate-x-1/2 -translate-y-1/2 z-40"
                    >
                      <div className="relative flex items-center justify-center">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.18, transition: { type: "spring", stiffness: 500, damping: 15 } }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => onOpenRoutine(node.id)}
                          title={`เปิดบันทึก${node.label}`}
                          className={`relative grid h-11 w-11 sm:h-12 sm:w-12 place-items-center rounded-full shadow-lg border-2 border-white transition cursor-pointer ${node.bgClass}`}
                        >
                          <RoutineIcon className="w-5 h-5 stroke-[2.2]" />
                        </motion.button>
                        {/* Outer Right Label Pill - Zero Overlap */}
                        <span className="absolute left-full ml-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-black text-slate-800 shadow-md border border-amber-200/80 whitespace-nowrap pointer-events-none">
                          {node.label}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* ─── Bottom 3 Action Buttons (ให้ดาว / เช็กชื่อ / ส่งงาน) & Quick Team Mover ─── */}
              <motion.div
                initial={{ opacity: 0, y: 25, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 15, scale: 0.92 }}
                transition={{
                  type: "spring",
                  stiffness: 380,
                  damping: 25,
                  delay: 0.15,
                }}
                className="mt-6 flex flex-col items-center gap-3 z-40"
              >
                <div className="flex items-center gap-3.5">
                  {/* 1. ⭐ ให้ดาว */}
                  {STARS_ENABLED && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleRadialAddStar}
                    className="flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-500 hover:to-yellow-400 px-6 py-2.5 text-sm font-black text-amber-950 shadow-xl border-2 border-white transition cursor-pointer"
                  >
                    <span className="text-lg">⭐</span>
                    <span>ให้ดาว (+1)</span>
                  </motion.button>
                  )}

                  {/* 2. ✅ เช็กชื่อ */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleRadialAttendanceCycle}
                    className="flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-6 py-2.5 text-sm font-black text-white shadow-xl border-2 border-white transition cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>เช็กชื่อ</span>
                  </motion.button>

                  {/* 3. 📝 ส่งงาน */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onOpenAssignments}
                    className="flex items-center gap-2 rounded-full bg-pink-500 hover:bg-pink-600 px-6 py-2.5 text-sm font-black text-white shadow-xl border-2 border-white transition cursor-pointer"
                  >
                    <ClipboardCheck className="w-4 h-4 stroke-[2.5]" />
                    <span>ดูงานของห้อง</span>
                  </motion.button>

                  {/* 4. 🎭 เปลี่ยนตัว */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      setIsMascotPickerOpen(true);
                      playClassroomSound("pop");
                    }}
                    className="flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 px-6 py-2.5 text-sm font-black text-white shadow-xl border-2 border-white transition cursor-pointer"
                  >
                    <span className="text-base">🎭</span>
                    <span>เปลี่ยนตัว</span>
                  </motion.button>
                </div>

                {/* Quick Team Mover if in team layout */}
                {layoutType.startsWith("teams") && teamMats.length > 0 && (
                  <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-md border border-amber-200">
                    <span className="text-[11px] font-black text-amber-950 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-amber-600" />
                      <span>ย้ายกลุ่ม:</span>
                    </span>
                    {teamMats.map((mat) => {
                      const curIdx = students.findIndex((s) => s.id === activeRadialStudent.id);
                      const isCurrentTeam =
                        (teamAssignments[activeRadialStudent.id] ?? (curIdx % teamMats.length)) ===
                        mat.teamIndex;
                      return (
                        <button
                          key={mat.teamIndex}
                          type="button"
                          onClick={() => {
                            handleMoveStudentToTeam(activeRadialStudent.id, mat.teamIndex);
                            setRadialStudentId(null);
                          }}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                            isCurrentTeam
                              ? "bg-amber-500 text-white shadow-xs"
                              : "bg-amber-100/70 hover:bg-amber-200 text-amber-950"
                          }`}
                        >
                          {mat.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── 4.5. MASCOT CHARACTER SELECTOR DIALOG (เปลี่ยนตัวละคร) ─── */}
      <AnimatePresence>
        {isMascotPickerOpen && activeRadialStudent && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl border-4 border-amber-300 p-6 flex flex-col max-h-[90vh] overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-amber-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-100 text-xl text-indigo-800">
                    🎭
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">
                      เปลี่ยนตัวละครมาสคอต: {activeRadialStudent.name} (#{activeRadialStudent.number})
                    </h3>
                    <p className="text-xs font-bold text-slate-500">
                      เลือกลายเส้นคาแรคเตอร์ที่คุณครูหรือนักเรียนชื่นชอบ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMascotPickerOpen(false)}
                  className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs Filter */}
              <div className="flex items-center gap-2 mt-4 px-1">
                {(
                  [
                    { id: "all", label: "🌟 ทั้งหมด (8 ตัวละคร)" },
                    { id: "boy", label: "👦 นักเรียนชาย" },
                    { id: "girl", label: "👧 นักเรียนหญิง" },
                    { id: "teacher", label: "🧑‍🏫 คุณครู" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMascotFilterTab(tab.id);
                      playClassroomSound("pop");
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-black transition cursor-pointer ${
                      mascotFilterTab === tab.id
                        ? "bg-amber-400 text-amber-950 shadow-xs ring-2 ring-amber-300"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Mascot Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 overflow-y-auto p-1 max-h-[52vh]">
                {MASCOT_CATALOG_OPTIONS.filter(
                  (m) => mascotFilterTab === "all" || m.group === mascotFilterTab
                ).map((opt) => {
                  const currentMascotId = mascotMap[activeRadialStudent.id] || "B01";
                  const isSelected = currentMascotId === opt.id;

                  return (
                    <motion.button
                      key={opt.id}
                      type="button"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        handleSelectMascotForStudent(activeRadialStudent.id, opt.id);
                        setRadialMascotReaction("delighted");
                        setRadialMascotAnim("bounce");
                        setRadialAnimKey((k) => k + 1);
                        setRadialToast({
                          text: `🎉 เปลี่ยนเป็น ${opt.name} (${opt.personality}) เรียบร้อย!`,
                          id: Date.now(),
                        });
                        playClassroomSound("pop");
                        launchConfetti();
                        setIsMascotPickerOpen(false);
                      }}
                      className={`flex flex-col items-center rounded-2xl p-3 border-2 transition cursor-pointer text-center relative ${
                        isSelected
                          ? "bg-amber-50 border-amber-500 shadow-md ring-3 ring-amber-300/80"
                          : "bg-slate-50/70 hover:bg-white border-slate-200 hover:border-amber-300 hover:shadow-sm"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white text-[10px] font-black shadow-xs">
                          ✓
                        </span>
                      )}
                      <div className="h-20 w-20 flex items-center justify-center">
                        <MascotSprite id={opt.id} size={76} direction={4} />
                      </div>
                      <span className="mt-1 text-xs font-black text-slate-800">{opt.name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${opt.badgeBg}`}>
                        {opt.personality}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  กำลังใช้งาน:{" "}
                  <strong className="text-slate-800">
                    {MASCOTS_DATA[mascotMap[activeRadialStudent.id] || "B01"]?.label}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setIsMascotPickerOpen(false)}
                  className="rounded-full bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 text-xs font-black transition cursor-pointer"
                >
                  เสร็จสิ้น
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── 5. RED CURTAIN THEATER SPOTLIGHT MODAL (สุ่มชื่อ) ─── */}
      <AnimatePresence>
        {isTheaterOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md select-none p-4">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="relative w-full max-w-2xl h-[560px] rounded-3xl overflow-hidden shadow-2xl border-4 border-amber-400 flex flex-col items-center justify-between p-6"
              style={{
                background: "repeating-linear-gradient(90deg, #7f1d1d 0px, #991b1b 20px, #b91c1c 34px, #7f1d1d 50px)",
              }}
            >
              <button
                type="button"
                onClick={() => setIsTheaterOpen(false)}
                className="absolute top-4 right-4 z-50 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute top-0 inset-x-0 h-10 bg-gradient-to-b from-[#450a0a] via-[#7f1d1d] to-transparent pointer-events-none" />

              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 55% at 50% 48%, rgba(254, 240, 138, 0.45) 0%, rgba(253, 224, 71, 0.15) 50%, transparent 80%)",
                }}
              />

              <div className="relative z-30 flex flex-col items-center text-center mt-2">
                <span className="text-amber-300 font-extrabold text-xs uppercase tracking-widest">
                  ★ Class+ Spotlight Theater ★
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-white drop-shadow-lg flex items-center gap-2 mt-0.5">
                  <span>Who&apos;s next? 🎲</span>
                  <span className="text-amber-300">ลุ้นกันทั้งห้อง</span>
                </h3>
              </div>

              <div className="relative z-30 flex flex-col items-center justify-center my-auto">
                {theaterCountdown !== null ? (
                  <motion.div
                    key={theaterCountdown}
                    initial={{ scale: 2, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="text-8xl font-black text-amber-300 drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)]"
                  >
                    {theaterCountdown}
                  </motion.div>
                ) : theaterWinner ? (
                  <div className="flex flex-col items-center">
                    <div className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full bg-white shadow-[0_0_50px_rgba(253,224,71,0.8)] border-4 border-amber-300 flex flex-col items-center justify-center">
                      <MascotSprite
                        id={mascotMap[theaterWinner.id] || "G01"}
                        size={120}
                        direction={4}
                        reaction={isTheaterSpinning ? "surprised" : "starstruck"}
                      />
                    </div>

                    <div className="mt-3 flex items-center gap-2 rounded-full bg-white px-5 py-1.5 shadow-xl border border-amber-200">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-xs font-black text-white">
                        #{theaterWinner.number}
                      </span>
                      <span className="text-base font-black text-slate-800">
                        {theaterWinner.name}
                      </span>
                    </div>

                    {STARS_ENABLED && !isTheaterSpinning && (
                      <button
                        type="button"
                        onClick={() => {
                          handleAddStar(theaterWinner.id, 1);
                          playClassroomSound("celebration");
                          launchConfetti();
                        }}
                        className="mt-2 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-500 hover:to-yellow-400 px-5 py-1.5 text-xs font-black text-amber-950 shadow-lg border border-white transition active:scale-95 cursor-pointer"
                      >
                        <span>⭐</span>
                        <span>+1 ดาวให้คนเก่ง! (สะสม {theaterWinner.points ?? 0} ดาว)</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="relative z-30 w-full flex items-center justify-between pt-4 border-t border-amber-400/40">
                <span className="text-xs font-bold text-amber-200/90">
                  3 · 2 · 1... it&apos;s you! 😆
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isTheaterSpinning}
                    onClick={handleTriggerTheaterPicker}
                    className="flex items-center gap-1.5 px-6 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-sm shadow-xl transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>สุ่มใหม่อีกคน</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTheaterOpen(false)}
                    className="px-5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold text-sm cursor-pointer"
                  >
                    ปิดเวที
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── 6. FLOATING COUNTDOWN TIMER (นาฬิกา) ─── */}
      <AnimatePresence>
        {isTimerOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="absolute bottom-28 left-1/2 -translate-x-1/2 z-50 w-[min(380px,calc(100vw-32px))] rounded-3xl bg-white p-5 shadow-2xl border-2 border-orange-300"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-orange-500" />
                <span className="font-black text-slate-800 text-sm">นาฬิกานับถอยหลัง</span>
              </div>
              <button
                type="button"
                onClick={() => setIsTimerOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-4 text-center">
              <span className="text-5xl font-black text-orange-600 font-mono tracking-wider">
                {Math.floor(timerSeconds / 60)}:
                {String(timerSeconds % 60).padStart(2, "0")}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2 mb-4">
              <button
                type="button"
                onClick={() => setTimerSeconds((prev) => Math.max(30, prev - 30))}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-black text-slate-700 cursor-pointer"
              >
                -30 วินาที
              </button>
              <button
                type="button"
                onClick={() => setTimerSeconds((prev) => prev + 30)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-black text-slate-700 cursor-pointer"
              >
                +30 วินาที
              </button>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsTimerRunning(!isTimerRunning);
                  playClassroomSound("tick");
                }}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-sm shadow-md transition active:scale-95 cursor-pointer"
              >
                {isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isTimerRunning ? "หยุดชั่วคราว" : "เริ่ม"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTimerRunning(false);
                  setTimerSeconds(180);
                  playClassroomSound("whoosh");
                }}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm cursor-pointer"
              >
                เริ่มใหม่
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── 7. ROCK-PAPER-SCISSORS DUEL MODAL ─── */}
      <AnimatePresence>
        {isRpsOpen && rpsStudents && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg rounded-3xl bg-gradient-to-b from-[#2e1d4e] to-[#1a1033] p-6 text-white border-4 border-amber-400 shadow-2xl flex flex-col items-center"
            >
              <button
                type="button"
                onClick={() => setIsRpsOpen(false)}
                className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="text-2xl font-black text-amber-300 flex items-center gap-2">
                <span>⚔️</span>
                <span>เป่ายิงฉุบ ดวลหน้าห้อง</span>
                <span>⚔️</span>
              </h3>

              {rpsCountdown !== null && rpsCountdown > 0 ? (
                <div className="my-8 flex flex-col items-center">
                  <motion.div
                    key={rpsCountdown}
                    initial={{ scale: 2, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="text-7xl font-black text-amber-400"
                  >
                    {rpsCountdown}
                  </motion.div>
                  <p className="mt-2 text-sm text-purple-200 font-bold">เตรียมตัวออกอาวุธ…</p>
                </div>
              ) : rpsResult ? (
                <div className="w-full my-6 flex flex-col items-center">
                  <div className="w-full grid grid-cols-2 gap-4 items-center">
                    <div
                      className={`flex flex-col items-center p-4 rounded-2xl border-2 transition ${
                        rpsResult.winnerIndex === 0
                          ? "bg-emerald-500/30 border-emerald-400 scale-105"
                          : "bg-white/5 border-white/10"
                      }`}
                    >
                      <MascotSprite
                        id={mascotMap[rpsStudents[0].id] || "G01"}
                        size={90}
                        reaction={rpsResult.winnerIndex === 0 ? "delighted" : "dizzy"}
                      />
                      <p className="mt-2 font-black text-sm">{rpsStudents[0].name}</p>
                      <div className="mt-2 text-4xl">
                        {rpsResult.p1Choice === "rock" && "✊ ค้อน"}
                        {rpsResult.p1Choice === "paper" && "✋ กระดาษ"}
                        {rpsResult.p1Choice === "scissors" && "✌️ กรรไกร"}
                      </div>
                      {rpsResult.winnerIndex === 0 && (
                        <span className="mt-2 px-3 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs animate-bounce">
                          🏆 ผู้ชนะ (+1 ★)
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex flex-col items-center p-4 rounded-2xl border-2 transition ${
                        rpsResult.winnerIndex === 1
                          ? "bg-emerald-500/30 border-emerald-400 scale-105"
                          : "bg-white/5 border-white/10"
                      }`}
                    >
                      <MascotSprite
                        id={mascotMap[rpsStudents[1].id] || "B01"}
                        size={90}
                        reaction={rpsResult.winnerIndex === 1 ? "delighted" : "dizzy"}
                      />
                      <p className="mt-2 font-black text-sm">{rpsStudents[1].name}</p>
                      <div className="mt-2 text-4xl">
                        {rpsResult.p2Choice === "rock" && "✊ ค้อน"}
                        {rpsResult.p2Choice === "paper" && "✋ กระดาษ"}
                        {rpsResult.p2Choice === "scissors" && "✌️ กรรไกร"}
                      </div>
                      {rpsResult.winnerIndex === 1 && (
                        <span className="mt-2 px-3 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs animate-bounce">
                          🏆 ผู้ชนะ (+1 ★)
                        </span>
                      )}
                    </div>
                  </div>

                  {rpsResult.winnerIndex === "draw" && (
                    <div className="mt-4 px-4 py-1.5 rounded-full bg-amber-400 text-amber-950 font-black text-sm">
                      🤝 เสมอกัน! ไม่มีใครเสียแต้ม
                    </div>
                  )}

                  <div className="mt-6 flex gap-3">
                    <button
                      type="button"
                      onClick={handleStartRpsDuel}
                      className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-sm shadow-md cursor-pointer"
                    >
                      ดวลอีกรอบ
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRpsOpen(false)}
                      className="px-5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-sm cursor-pointer"
                    >
                      ปิด
                    </button>
                  </div>
                </div>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ClassroomMascotStageView;
