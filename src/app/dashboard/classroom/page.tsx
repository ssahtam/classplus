"use client";

import { postAwardPoints, postAwardRoomPoints } from "@/features/classroom/api/classroom-client";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { trackResearchThrottled } from "@/lib/research/client";
import { attendanceReportRange, type ReportScope } from "@/lib/attendance-report-range";
import { fetchReportAttendance, isExplicitDemoMode, summarizeAttendance } from "@/lib/attendanceReportEngine";
import { resolveRosterUser, type RosterRoom } from "@/lib/roster";
import { describeRoomSelection, rememberRoom, roomScopedHref, thaiToday, type RoomSelection } from "@/lib/room-context/active-room";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { dailyEntryHref } from "@/lib/routine-check/workspace";
import { legacyAttendanceSummary } from "@/features/classroom/legacy-attendance-summary";
import { ClassroomDailyEntry } from "@/features/classroom/components/ClassroomDailyEntry";
import { StudentAccessCode } from "@/features/classroom/components/StudentAccessCode";
import { isThaiDate } from "@/lib/routine-check/domain";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { STARS_ENABLED } from "@/lib/features";
import {
  ActivityHubModal,
  StarStudentAwardsModal,
  TeamSettingsModal,
  ClassroomTeamArena,
  QrAttendanceModal,
  GamifiedActivitiesModal,
  type GamifiedToolType,
  ClassroomTableView,
  ClassroomSeatingChart,
  ClassroomHeader,
  type ClassroomCategoryKey,
  ClassroomAttendanceTable,
  StudentModal,
  StudentDeskCard3D,
  AssessmentDetailModal,
  useClassroomStore,
  QuickLuckyWheelModal,
  BatchImportStudentsModal,
  ClassroomDataBackupModal,
  ClassroomLeaveReviewModal,
  StudentPhotoCaptureModal,
  type StudentAssessmentRecord,
  type AssessmentRating,
  type ActivityAttendance,
} from "@/features/classroom";
import {
  getLeaveRequests,
  subscribeToLeaveSync,
  type ClassroomLeaveRequest,
} from "@/lib/classroom-leave";
import {
  TimeBombModal,
  KeywordSpinnerModal,
  ColorCardModal,
  LetterRandomizerModal,
  CircusWheelModal,
  NoiseMeterModal,
  GiftCardModal,
  ClassRankingModal,
} from "@/components/tools/activities";
import { ClassroomLobby } from "@/features/classroom/components/ClassroomLobby";
import { ClassroomToolsPanel } from "@/features/classroom/components/ClassroomToolsPanel";
import { ClassroomProjectorView } from "@/features/classroom/components/ClassroomProjectorView";
import { ClassroomMascotStageView } from "@/components/classroom/ClassroomMascotStageView";
import { MascotSprite } from "@/components/classroom/MascotSprite";
import { MASCOT_CATALOG_OPTIONS, type MascotId } from "@/lib/classroom-mascots";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import {
  getStoredDemoStudents,
  saveStoredDemoStudents,
  getStoredDemoClassrooms,
  saveStoredDemoClassrooms,
  getStoredDemoTimetableSlots,
  type TimetableSlot,
} from "@/lib/demo-classroom-data";
import {
  computeClassroomPin,
  generateUniqueClassroomPin,
  shuffleClassroomPin,
} from "@/lib/classroom-pins";
import { WeeklyTimetableModal } from "@/components/schedule/WeeklyTimetableModal";
import { getStudent3DModel } from "@/lib/student-3d-models";
import { SpotlightRandomizerModal } from "./components/SpotlightRandomizerModal";
import { subscribeToStudentAttendance } from "@/lib/classroom-broadcast";
import {
  Pencil,
  Trash2,
  MoreHorizontal,
  Sparkles,
  Check,
  ChevronDown,
  Camera,
  Plus,
  ArrowLeft,
  Users,
  FileText,
  FileSpreadsheet,
  X,
  Calendar,
  Home,
  MapPin,
  Clock,
} from "lucide-react";
import { useSubscription } from "@/lib/subscription";
import { GuestLimitPromptModal } from "@/components/auth/GuestLimitPromptModal";
import { exportAttendanceToExcel } from "@/lib/export-attendance-excel";
import { csvCell } from "@/lib/report-text";
import { useReportAuthor } from "@/lib/use-report-author";

const supabase = createClient();

import type { AttendanceStatus, LeaveSubType, Classroom, Student, ClassroomViewMode, StudentSortMode, AttendanceFilter, AttendanceRecord, StudentAttendanceSummary, RoutineKey } from "@/features/classroom/page-parts/types";
import { formatAttendanceDate } from "@/features/classroom/page-parts/types";
import { RadialSvgIcon, CHARACTER_PRESETS, ALL_BOY_PRESETS, ALL_GIRL_PRESETS, getAvatarIndexForStudent, PixarAvatar, ChibiStudentPortrait, getAttendanceStyle } from "@/features/classroom/page-parts/student-avatars";
import { ROUTINE_ITEMS, RADIAL_WHEEL_NODES, DEFAULT_DEMO_CLASS } from "@/features/classroom/page-parts/routine-config";
export type { AttendanceStatus, LeaveSubType, Classroom, Student, RoutineKey } from "@/features/classroom/page-parts/types";

const dailyActivities: Partial<Record<ClassroomCategoryKey, string>> = {
  attendance: "default:class",
  assembly: "default:assembly",
  milk: "default:milk",
  lunch: "default:lunch",
  teeth: "default:teeth",
};

export default function ClassroomManagerPage() {
  const router = useRouter();
  const { profile } = useTeacherProfile();
  // SYSTEM-5 B4: ห้องมาจาก Roster contract ของบัญชีปัจจุบันเท่านั้น (ไม่มีห้อง/นักเรียนตัวอย่างเป็นค่าเริ่มต้นหรือ fallback)
  // ห้องตัวอย่างใช้ได้เฉพาะโหมดตัวอย่างที่เปิด explicit (?demo=true / ?mode=demo / ธงโหมดตัวอย่าง)
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [activeClass, setActiveClass] = useState<Classroom | null>(null);
  const [demoRooms] = useState<(RosterRoom & { source: Classroom })[] | null>(() => {
    if (typeof window === "undefined" || !isExplicitDemoMode()) return null;
    const stored = getStoredDemoClassrooms();
    const list: Classroom[] = stored.length
      ? stored.map((c) => ({
          id: c.id,
          roomName: c.roomName,
          subjectName: c.subjectName,
          isHomeroom: Boolean(c.isHomeroom),
          buildingRoom: c.buildingRoom || "",
          gradeLevel: c.gradeLevel || "ป.5",
          colorTag: c.colorTag || "amber",
          pin: (c as { pin?: string }).pin || computeClassroomPin(c.roomName, c.id),
        }))
      : [DEFAULT_DEMO_CLASS];
    return list.map((c) => ({ id: c.id, roomName: c.roomName, subjectName: c.subjectName, source: c }));
  });
  const roomCtx = useActiveRoom({ demoRooms });
  const officialAuthor = useReportAuthor(roomCtx.userId);
  // สถานะห้องที่ตัดสินแล้วต่อการโหลด roster หนึ่งครั้ง (แสดงในหน้ารวมห้อง จนกว่าครูเลือกห้องเอง)
  const [roomNotice, setRoomNotice] = useState<RoomSelection<{ id: string }>>({ status: "loading" });
  // roster + ห้องที่ตัดสินแล้วที่ใช้ล่าสุด — ห้องใหม่จาก URL/การเลือกต้องถูกใช้แม้ roster เป็น object เดิม
  const appliedRoomRef = useRef<{ roster: unknown; key: string } | null | undefined>(undefined);
  const classesRef = useRef<Classroom[]>([]);
  classesRef.current = classes;
  const activeClassRef = useRef<Classroom | null>(null);
  activeClassRef.current = activeClass;
  const [addClassError, setAddClassError] = useState<string | null>(null);
  const [isAddingClass, setIsAddingClass] = useState(false);

  const activeRoomPin = useMemo(() => {
    return activeClass?.pin || computeClassroomPin(activeClass?.roomName || "ป.5/1", activeClass?.id);
  }, [activeClass?.pin, activeClass?.roomName, activeClass?.id]);

  const handleShuffleRoomPin = useCallback((classId: string) => {
    const newPin = shuffleClassroomPin(classId);
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, pin: newPin } : c))
    );
    setActiveClass((curr) => (curr && curr.id === classId ? { ...curr, pin: newPin } : curr));
    setAttendanceNotice({
      type: "success",
      message: `🎲 สุ่มรหัส PIN ห้องเรียนใหม่เป็น "${newPin}" สำเร็จ! ไม่ซ้ำกับห้องอื่น`,
    });
    sound.playWin();
    setTimeout(() => setAttendanceNotice(null), 3500);
  }, []);

  const [isOpenAddClassModal, setIsOpenAddClassModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newIsHomeroom, setNewIsHomeroom] = useState(false);
  const [newBuildingRoom, setNewBuildingRoom] = useState("");
  const [newGradeLevel, setNewGradeLevel] = useState("ป.5");
  const [isWeeklyScheduleModalOpen, setIsWeeklyScheduleModalOpen] = useState(false);

  const [isOpenAddStudentModal, setIsOpenAddStudentModal] = useState(false);
  const [isOpenBatchImportModal, setIsOpenBatchImportModal] = useState(false);
  const [isOpenDataBackupModal, setIsOpenDataBackupModal] = useState(false);
  const [isOpenLeaveReviewModal, setIsOpenLeaveReviewModal] = useState(false);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);

  // Sync pending leave count in real-time
  useEffect(() => {
    const updateCount = () => {
      try {
        const all = getLeaveRequests(activeClass?.id);
        const pending = all.filter((l) => l.status === "pending").length;
        setPendingLeaveCount(pending);
      } catch (e) {
        console.error("Failed to load leave count", e);
      }
    };
    updateCount();
    const unsubscribe = subscribeToLeaveSync(() => {
      updateCount();
    });
    return () => unsubscribe();
  }, [activeClass?.id]);

  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState("boy_classic");
  const [newStudentNumber, setNewStudentNumber] = useState<number | null>(null);
  const [newStudentCode, setNewStudentCode] = useState("");

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isRadialWheelModalOpen, setIsRadialWheelModalOpen] = useState(false);
  const [isQuickWheelOpen, setIsQuickWheelOpen] = useState(false);
  const [isAttendanceFanOpen, setIsAttendanceFanOpen] = useState(false);
  const [isStarFanOpen, setIsStarFanOpen] = useState(false);
  const [isCostumeDrawerOpen, setIsCostumeDrawerOpen] = useState(false);
  const [costumeTab, setCostumeTab] = useState<"quick" | "boys" | "girls">("quick");
  const [isShowSpotlightActive, setIsShowSpotlightActive] = useState(false);
  const [floatingBadge, setFloatingBadge] = useState<{ studentId: string; text: string } | null>(null);

  // Classroom Experience states (Interactive Classroom UX)
  const [isBottomDockExpanded, setIsBottomDockExpanded] = useState(false);
  const [isNapMode, setIsNapMode] = useState(false);
  const [awakeStudentIds, setAwakeStudentIds] = useState<Record<string, boolean>>({});
  const [pickedStudentIds, setPickedStudentIds] = useState<string[]>([]);
  const [isCountdownTimerOpen, setIsCountdownTimerOpen] = useState(false);
  const [isClassSettingsOpen, setIsClassSettingsOpen] = useState(false);
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const [copiedLinkNotice, setCopiedLinkNotice] = useState(false);
  const [liveCheckInNotice, setLiveCheckInNotice] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<ClassroomCategoryKey>("attendance");
  const [showNicknameColumn, setShowNicknameColumn] = useState(true);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editStudentName, setEditStudentName] = useState("");
  const [editStudentNumber, setEditStudentNumber] = useState<number>(1);
  const [editStudentCode, setEditStudentCode] = useState("");
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [photoTargetStudentId, setPhotoTargetStudentId] = useState<string | undefined>(undefined);
  const [isGuestLimitModalOpen, setIsGuestLimitModalOpen] = useState(false);
  const [guestLimitPromptText, setGuestLimitPromptText] = useState<{ title?: string; description?: string }>({});
  const subscription = useSubscription();
  const isTrialOrFree = !subscription.isVip;

  // Teacher Mascot State (T01: ครูเมย์, T02: ครูบอส)
  const [selectedTeacherMascot, setSelectedTeacherMascot] = useState<"T01" | "T02">(() => {
    if (typeof window !== "undefined") {
      const saved = (localStorage.getItem("teacher_selected_mascot_character") ?? localStorage.getItem("teacher_selected_shinchan_character"));
      if (saved === "T01" || saved === "T02") return saved;
    }
    return "T01";
  });

  const [isStudentMascotModalOpen, setIsStudentMascotModalOpen] = useState(false);
  const [mascotFilterTab, setMascotFilterTab] = useState<"all" | "boy" | "girl" | "teacher">("all");

  useEffect(() => {
    const handleSync = (e: CustomEvent<string>) => {
      if (e.detail === "T01" || e.detail === "T02") {
        setSelectedTeacherMascot(e.detail);
      }
    };
    window.addEventListener("teacher-mascot-changed", handleSync as EventListener);
    return () => window.removeEventListener("teacher-mascot-changed", handleSync as EventListener);
  }, []);

  const handleUpdateTeacherMascot = (newMascot: "T01" | "T02") => {
    setSelectedTeacherMascot(newMascot);
    if (typeof window !== "undefined") {
      localStorage.setItem("teacher_selected_mascot_character", newMascot);
      window.dispatchEvent(new CustomEvent("teacher-mascot-changed", { detail: newMascot }));
    }
  };

  const handleOpenAddClassModal = useCallback((isHomeroom = false) => {
    sound.playPop();
    if (isTrialOrFree && classes.length >= 1) {
      setGuestLimitPromptText({
        title: "🔒 จำกัด 1 ห้องเรียนสำหรับแพ็กเกจเริ่มต้น (Free Starter)",
        description: "แพ็กเกจเริ่มต้นรองรับ 1 ห้องเรียน หากต้องการสร้างห้องเรียนไม่จำกัด กรุณาอัปเกรดเป็น Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP",
      });
      setIsGuestLimitModalOpen(true);
      return;
    }
    setNewIsHomeroom(isHomeroom);
    setAddClassError(null);
    setIsOpenAddClassModal(true);
  }, [isTrialOrFree, classes.length]);

  // B4: ค่าเริ่มต้น = วันปฏิทินไทย (ตรงกับหน้า "วันนี้"/server) · วันที่ครูเลือกเองยังคงเดิม
  const [attendanceDate, setAttendanceDate] = useState(() => thaiToday());
  const [viewMode, setViewMode] = useState<ClassroomViewMode>("table");
  const [sortMode, setSortMode] = useState<StudentSortMode>("number");
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [isTimerPanelOpen, setIsTimerPanelOpen] = useState(false);
  const [isOpenReportModal, setIsOpenReportModal] = useState(false);
  const [isOpenGroupModal, setIsOpenGroupModal] = useState(false);
  const [groupCount, setGroupCount] = useState(2);
  const [studentGroups, setStudentGroups] = useState<Student[][]>([]);
  const [isPickingName, setIsPickingName] = useState(false);
  const [pickedStudent, setPickedStudent] = useState<Student | null>(null);

  const [isOpenActivityHub, setIsOpenActivityHub] = useState(false);
  const [isOpenAwardsModal, setIsOpenAwardsModal] = useState(false);
  const [isOpenTeamSettingsModal, setIsOpenTeamSettingsModal] = useState(false);
  useEffect(() => {
    if (isOpenTeamSettingsModal) {
      setViewMode("teams");
      setIsOpenTeamSettingsModal(false);
    }
  }, [isOpenTeamSettingsModal]);
  const [isOpenQrModal, setIsOpenQrModal] = useState(false);
  const [activeGamifiedTool, setActiveGamifiedTool] = useState<GamifiedToolType>(null);
  const [isOpenTimeBomb, setIsOpenTimeBomb] = useState(false);
  const [isOpenKeywordSpinner, setIsOpenKeywordSpinner] = useState(false);
  const [isOpenColorCard, setIsOpenColorCard] = useState(false);
  const [isOpenLetterRandomizer, setIsOpenLetterRandomizer] = useState(false);
  const [isOpenCircusWheel, setIsOpenCircusWheel] = useState(false);
  const [isOpenNoiseMeter, setIsOpenNoiseMeter] = useState(false);
  const [isOpenGiftCard, setIsOpenGiftCard] = useState(false);
  const [isOpenClassRanking, setIsOpenClassRanking] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<Classroom | null>(null);
  const [editRoomName, setEditRoomName] = useState("");
  const [editSubjectName, setEditSubjectName] = useState("");
  const [editBuildingRoom, setEditBuildingRoom] = useState("");
  const [editIsHomeroom, setEditIsHomeroom] = useState(false);

  const handleSelectActivityTool = (toolId: string) => {
    setIsOpenActivityHub(false);
    switch (toolId) {
      case "wheel":
      case "circus_wheel":
        setIsOpenCircusWheel(true);
        break;
      case "lucky_wheel_3d":
      case "lucky_wheel":
        setIsOpenCircusWheel(true);
        break;
      case "crayon_wheel":
      case "crayon_lucky_wheel":
        setIsOpenCircusWheel(true);
        break;
      case "tug_of_war":
      case "futaba_tug_of_war":
        router.push("/dashboard/tools/tug-of-war?from=classroom");
        break;
      case "gachapon":
      case "chocostar_gachapon":
        router.push("/dashboard/tools/wheel?mode=gacha&from=classroom");
        break;
      case "timer_suite":
        router.push("/dashboard/tools/timer?from=classroom");
        break;
      case "bomb_timer":
      case "time_bomb":
        setIsOpenTimeBomb(true);
        break;
      case "random_topic":
      case "keyword_spinner":
        setIsOpenKeywordSpinner(true);
        break;
      case "color_cards":
        setIsOpenColorCard(true);
        break;
      case "random_letter":
      case "letter_randomizer":
        setIsOpenLetterRandomizer(true);
        break;
      case "noise_meter":
        setIsOpenNoiseMeter(true);
        break;
      case "gift_box":
      case "gift_card":
        setIsOpenGiftCard(true);
        break;
      case "leaderboard":
      case "class_ranking":
        setIsOpenClassRanking(true);
        break;
      case "live_quiz":
        router.push("/dashboard/live-quiz");
        break;
      case "thunder_racing":
      case "racing":
        router.push("/dashboard/tools/racing?from=classroom");
        break;
      case "group_maker":
        setViewMode("teams");
        break;
      case "random_student":
        handlePickRandomStudent();
        break;
      case "timer":
        setIsTimerPanelOpen(true);
        break;
      case "twist_cards":
      case "musical_chairs":
      case "team_battle":
      case "lab_rolling":
        sound.playPop();
        setActiveGamifiedTool(toolId as GamifiedToolType);
        break;
      case "rps_battle":
      case "face_picker":
        // ⚠️ ปิดการใช้งานฟีเจอร์ที่ไม่เสถียรไว้ก่อนตามคำสั่ง
        sound.playPop();
        break;
      default:
        sound.playWin();
        launchConfetti();
        break;
    }
  };

  // Auto-launch activity tool from URL query parameter (e.g. ?tool=time_bomb or ?tool=bomb_timer)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tool = params.get("tool");
    if (tool) {
      handleSelectActivityTool(tool);
    }
  }, []);

  const [timerSeconds, setTimerSeconds] = useState(60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [reportScope, setReportScope] = useState<ReportScope>("daily");
  const [termStartDate, setTermStartDate] = useState(() => `${thaiToday().slice(0, 4)}-01-01`);
  const [termEndDate, setTermEndDate] = useState(() => thaiToday());
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportReadError, setReportReadError] = useState(false);
  const [reportRetry, setReportRetry] = useState(0);
  const [loadedReportKey, setLoadedReportKey] = useState("");
  const [attendanceReadFailed, setAttendanceReadFailed] = useState(false);
  const [attendanceRetry, setAttendanceRetry] = useState(0);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [studentLoadError, setStudentLoadError] = useState<string | null>(null);
  const [studentActionError, setStudentActionError] = useState<string | null>(null);
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  
  const [isPresentationMode, setIsPresentationMode] = useState(false);

  const togglePresentationMode = useCallback(() => {
    sound.playPop();
    setIsPresentationMode((prev) => {
      const next = !prev;
      if (next && typeof document !== "undefined" && !document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (!next && typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  const handleTestAudio = useCallback(() => {
    try {
      sound.playWin();
      showAttendanceNotice("success", "🔊 ทดสอบระบบเสียงสำเร็จ! สัญญาณเสียงพร้อมใช้งานผ่าน HDMI/ลำโพง");
    } catch {
      showAttendanceNotice("error", "⚠️ บราวเซอร์บล็อกเสียง กรุณาแตะหน้าจอหนึ่งครั้งเพื่อเปิดใช้งาน");
    }
  }, []);

  const [attendanceNotice, setAttendanceNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [bouncingStudentId, setBouncingStudentId] = useState<string | null>(null);
  const [floatingStars, setFloatingStars] = useState<Array<{ id: number; studentId: string; amount: number; customText?: string }>>([]);

  // โหมดบันทึกกิจวัตรประจำวัน & รายละเอียดการลา (ลากิจ / ลาป่วย)
  const [activeRoutineMode, setActiveRoutineMode] = useState<RoutineKey | null>(null);
  const [dailyRoutines, setDailyRoutines] = useState<Record<string, Record<RoutineKey, boolean>>>({});
  const [leaveSubTypes, setLeaveSubTypes] = useState<Record<string, LeaveSubType>>({});
  const [autoStarOnRoutine, setAutoStarOnRoutine] = useState<boolean>(STARS_ENABLED);

  // ระบบประเมินนักเรียนตามมาตรฐานหลักสูตรแกนกลาง (อ่านคิดเขียน, คุณลักษณะ 8 ข้อ, สมรรถนะ 5 ด้าน, เช็คงาน, สุขภาพ, กิจกรรมพัฒนาผู้เรียน)
  const [classroomAssessments, setClassroomAssessments] = useState<Record<string, StudentAssessmentRecord>>({});
  const [detailModalStudent, setDetailModalStudent] = useState<Student | null>(null);
  const [detailModalMode, setDetailModalMode] = useState<"character" | "competency">("character");

  // แผนการสอนที่กำลังสอนอยู่ (ส่งมาจากระบบ AI Lesson Plan)
  const [activeLesson, setActiveLesson] = useState<{
    title: string;
    topic: string;
    gradeLevel: string;
    subject: string;
    keyConcept: string;
    activities: { phase: string; minutes: number; detail: string }[];
    startedAt: string;
  } | null>(null);
  const [showLessonDetails, setShowLessonDetails] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("active_classroom_lesson");
      if (raw) {
        setActiveLesson(JSON.parse(raw));
      }
      const params = new URLSearchParams(window.location.search);
      const selectedDate = params.get("date");
      if (selectedDate !== null) setAttendanceDate(isThaiDate(selectedDate) ? selectedDate : "");
      const toolParam = params.get("tool");
      const viewParam = params.get("view");
      const routineParam = params.get("routine");

      if (toolParam === "qr_scanner" || toolParam === "auto_record") {
        setIsOpenQrModal(true);
      } else if (toolParam === "time_bomb" || toolParam === "bomb_timer") {
        setIsOpenTimeBomb(true);
      } else if (toolParam === "gift_cards" || toolParam === "gift_card") {
        setIsOpenGiftCard(true);
      } else if (toolParam === "circus_wheel" || toolParam === "wheel" || toolParam === "magic_wheel") {
        setIsOpenCircusWheel(true);
      } else if (toolParam === "keyword_spinner") {
        setIsOpenKeywordSpinner(true);
      } else if (toolParam === "noise_meter") {
        setIsOpenNoiseMeter(true);
      } else if (toolParam === "color_cards" || toolParam === "color_card") {
        setIsOpenColorCard(true);
      } else if (toolParam === "letter_randomizer") {
        setIsOpenLetterRandomizer(true);
      } else if (
        toolParam &&
        [
          "team_battle",
          "gift_box",
          "twist_cards",
          "musical_chairs",
          "lab_rolling",
        ].includes(toolParam)
      ) {
        setActiveGamifiedTool(toolParam as GamifiedToolType);
      }
      if (
        viewParam === "radial_stage" ||
        viewParam === "table" ||
        viewParam === "seating" ||
        viewParam === "grid" ||
        viewParam === "cards" ||
        viewParam === "mascot_stage" ||
        viewParam === "teams"
      ) {
        setViewMode(viewParam === "cards" ? "grid" : (viewParam as ClassroomViewMode));
      }
      // ?room= ถูกตรวจและเลือกโดย useActiveRoom (Roster contract) — ไม่เลือกจากรายการในเครื่องที่นี่
      if (routineParam && ["milk", "teeth", "lunch", "saving", "cleaning"].includes(routineParam)) {
        setActiveRoutineMode(routineParam as RoutineKey);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const handleFinishActiveLesson = () => {
    try {
      sessionStorage.removeItem("active_classroom_lesson");
    } catch {
      /* ignore */
    }
    setActiveLesson(null);
    setShowLessonDetails(false);
    launchConfetti();
    sound.playWin();
    setAttendanceNotice({
      type: "success",
      message: "🎉 สอนจบตามแผน AI เรียบร้อย! กิจกรรมการเรียนรู้สำเร็จลุล่วง",
    });
  };

  const studentRequestRef = useRef(0);
  const fetchStudents = useCallback(async () => {
    // B4: ผลของห้อง/บัญชีก่อนหน้าที่กลับมาช้าต้องไม่ทับห้องปัจจุบัน
    const requestId = ++studentRequestRef.current;
    if (!activeClass) {
      setStudents([]);
      setStudentLoadError(null);
      setIsLoadingStudents(false);
      return;
    }

    const getCachedPhotos = (): Record<string, string> => {
      try {
        const raw = localStorage.getItem(`student_photos_${activeClass.id}`);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    };
    const cachedPhotos = getCachedPhotos();

    const getCachedCodes = (): Record<string, string> => {
      try {
        const raw = localStorage.getItem(`student_codes_${activeClass.id}`);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    };
    const cachedCodes = getCachedCodes();

    if (activeClass.id === "demo-room-1") {
      const stored = getStoredDemoStudents();
      setStudents(
        stored.map((s) => ({
          id: s.id,
          classId: "demo-room-1",
          name: s.name,
          number: s.number,
          studentCode: s.studentCode || cachedCodes[s.id] || String(100 + s.number),
          points: s.points,
          avatar: s.avatar,
          photo: s.photo || cachedPhotos[s.id],
          attendanceStatus: s.attendanceStatus,
        }))
      );
      setIsLoadingStudents(false);
      setStudentLoadError(null);
      return;
    }

    setIsLoadingStudents(true);
    setStudentLoadError(null);
    setStudents([]);

    try {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("classroom_id", activeClass.id)
        .order("number", { ascending: true });

      if (requestId !== studentRequestRef.current) return;
      if (error) {
        console.error("Error fetching students:", error);
        setStudents([]);
        setStudentLoadError(`โหลดรายชื่อนักเรียนไม่สำเร็จ: ${error.message}`);
        return;
      }

      const loaded = (data ?? []).map((student) => ({
        id: String(student.id),
        classId: String(student.classroom_id),
        name: student.name,
        number: student.number,
        studentCode:
          (student as { student_code?: string; studentCode?: string }).student_code ||
          (student as { student_code?: string; studentCode?: string }).studentCode ||
          cachedCodes[String(student.id)] ||
          undefined,
        points: student.points,
        avatar: student.avatar,
        photo: (student as { photo?: string }).photo || cachedPhotos[String(student.id)],
        attendanceStatus: null,
      }));
      setStudents(loaded);
    } catch (error) {
      if (requestId !== studentRequestRef.current) return;
      console.error("Unexpected error fetching students:", error);
      setStudents([]);
      setStudentLoadError("โหลดรายชื่อนักเรียนไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      if (requestId === studentRequestRef.current) setIsLoadingStudents(false);
    }
  }, [activeClass]);

  const studentIdKey = students.map((student) => student.id).join(",");

  // ซิงก์ข้อมูลนักเรียนห้องสาธิตลง LocalStorage อัตโนมัติเพื่อให้เชื่อมกับสมุดเกรด ปพ.5, รายงาน และร้านค้าแลกรางวัล
  useEffect(() => {
    if (activeClass?.id === "demo-room-1" && students.length > 0) {
      saveStoredDemoStudents(
        students.map((s) => ({
          id: s.id,
          classId: "demo-room-1",
          number: s.number,
          studentCode: s.studentCode,
          name: s.name,
          avatar: s.avatar,
          photo: s.photo,
          points: s.points,
          attendanceStatus: s.attendanceStatus ?? null,
        }))
      );
    }
  }, [activeClass?.id, students]);

  const reportDateRange = attendanceReportRange(reportScope, attendanceDate, termStartDate, termEndDate);
  const reportKey = JSON.stringify([roomCtx.userId, activeClass?.id, studentIdKey, reportScope, reportDateRange.from, reportDateRange.to]);
  const displayedReportError = reportDateRange.error || studentLoadError || (reportReadError ? "โหลดข้อมูลเช็กชื่อสำหรับรายงานไม่ได้" : null);
  const reportReady = !displayedReportError && !reportLoading && !isLoadingStudents && loadedReportKey === reportKey;

  const attendanceSummaries: StudentAttendanceSummary[] = students.map((student) => {
    const studentRecords = attendanceRecords.filter((record) => record.student_id === student.id);
    return { student, ...summarizeAttendance(studentRecords) };
  });

  // กรองและเรียงลำดับนักเรียน
  const filteredAndSortedStudents = useMemo(() => {
    const list = students.filter((s) => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !String(s.number).includes(q)) {
          return false;
        }
      }
      if (attendanceFilter === "all") return true;
      if (attendanceFilter === "unchecked") return !s.attendanceStatus;
      return s.attendanceStatus === attendanceFilter;
    });

    return [...list].sort((a, b) => {
      if (sortMode === "points_desc") return b.points - a.points || a.number - b.number;
      if (sortMode === "name") return a.name.localeCompare(b.name, "th");
      return a.number - b.number;
    });
  }, [students, searchQuery, attendanceFilter, sortMode]);

  const classStats = useMemo(() => {
    const totalPoints = students.reduce((sum, s) => sum + s.points, 0);
    const presentCount = students.filter((s) => s.attendanceStatus === "present").length;
    const absentCount = students.filter((s) => s.attendanceStatus === "absent").length;
    const leaveCount = students.filter((s) => s.attendanceStatus === "leave").length;
    const lateCount = students.filter((s) => s.attendanceStatus === "late").length;
    const uncheckedCount = students.filter((s) => !s.attendanceStatus).length;
    return {
      totalPoints,
      presentCount,
      absentCount,
      leaveCount,
      lateCount,
      uncheckedCount,
    };
  }, [students]);

  const handleDownloadAttendanceReport = () => {
    if (!activeClass) return;
    if (reportDateRange.error) return;
    if (!reportReady) return;

    const rows = [
      ["เลขที่", "ชื่อ-นามสกุล", "มาเรียน (วัน)", "ขาด (วัน)", "ลา (วัน)", "ในจำนวนนี้มาสาย (วัน)", "ร้อยละการมาเรียน (%)"],
      ...attendanceSummaries.map(({ student, present, absent, leave, late, attendanceRate }) => [
        student.number,
        student.name,
        attendanceRate === null ? "—" : present + late,
        attendanceRate === null ? "—" : absent,
        attendanceRate === null ? "—" : leave,
        attendanceRate === null ? "—" : late,
        attendanceRate?.toFixed(2) ?? "—",
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const filename = `รายงานเช็คชื่อ-${activeClass.roomName}-${activeClass.subjectName}-${reportScope}-${reportDateRange.from}-${reportDateRange.to}`
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
      .trim();

    link.href = url;
    link.download = `${filename}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadAttendanceExcel = async () => {
    if (!activeClass) return;
    if (reportDateRange.error) return;
    if (!reportReady) return;

    sound.playWin();
    launchConfetti();
    await exportAttendanceToExcel({
      schoolName: officialAuthor?.schoolName,
      roomName: activeClass.roomName,
      subjectName: activeClass.subjectName,
      teacherName: officialAuthor?.teacherName,
      dateRange: reportDateRange,
      scope: reportScope === "term" ? "ตลอดภาคเรียน" : reportScope === "monthly" ? "รายเดือน" : "รายวัน",
      students: attendanceSummaries.map(s => ({ ...s, student: {
        id: s.student.id, name: s.student.name, number: s.student.number,
        studentCode: s.student.studentCode, points: s.student.points,
      } })),
    });
  };

  useEffect(() => {
    setAttendanceReadFailed(false);
    if (!activeClass || !studentIdKey) return;

    // ถ้าเป็นห้องเรียนตัวอย่าง (demo) หรือนักเรียนเดโม ไม่ต้องดึงจาก Supabase
    if (activeClass.id.startsWith("demo-") || activeClass.id === "demo-room-1") {
      return;
    }

    const studentIds = studentIdKey
      .split(",")
      .filter((id) => Boolean(id) && !id.startsWith("demo-"));

    if (studentIds.length === 0) return;

    let isCurrent = true;
    setStudents(previous => previous.map(student => student.attendanceStatus ? { ...student, attendanceStatus: null } : student));
    const fetchDailyAttendance = async () => {
      try {
        const { data, error } = await supabase
          .from("attendance")
          .select("student_id, date, status")
          .in("student_id", studentIds)
          .eq("date", attendanceDate);

        if (error) {
          if (isCurrent) setAttendanceReadFailed(true);
          console.warn("Notice fetching daily attendance:", error.message || error);
          return;
        }

        if (isCurrent && data) {
          const statusByStudent = new Map<string, AttendanceStatus>(
            data.map((record) => [String(record.student_id), record.status as AttendanceStatus])
          );
          setStudents((previous) =>
            previous.map((student) => ({
              ...student,
              attendanceStatus: statusByStudent.get(student.id) ?? null,
            }))
          );
        }
      } catch (error) {
        if (isCurrent) setAttendanceReadFailed(true);
        console.warn("Notice fetching daily attendance:", error);
      }
    };

    fetchDailyAttendance();
    return () => {
      isCurrent = false;
    };
  }, [activeClass, attendanceDate, studentIdKey, attendanceRetry]);

  useEffect(() => {
    setLoadedReportKey("");
    setReportReadError(false);
    if (!activeClass || !isOpenReportModal || reportDateRange.error) return;

    let isCurrent = true;
    const loadAttendanceReport = async () => {
      setReportLoading(true);

      // สำหรับห้องเรียนตัวอย่าง (demo) ให้สร้างสถิติรายงานจากสถานะนักเรียนในเครื่อง
      if (activeClass.id.startsWith("demo-") || activeClass.id === "demo-room-1") {
        if (isCurrent) {
          const mockRecords: AttendanceRecord[] = students.filter(s => s.attendanceStatus).map((s) => ({
            student_id: s.id,
            date: attendanceDate,
            status: s.attendanceStatus as Exclude<AttendanceStatus, null>,
          }));
          setAttendanceRecords(mockRecords);
          setLoadedReportKey(reportKey);
          setReportLoading(false);
        }
        return;
      }

      const studentIds = studentIdKey
        .split(",")
        .filter((id) => Boolean(id) && !id.startsWith("demo-"));

      if (studentIds.length === 0) {
        if (isCurrent) {
          setAttendanceRecords([]);
          setLoadedReportKey(reportKey);
          setReportLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await fetchReportAttendance(
          supabase, [activeClass.id], studentIds, reportDateRange.from, reportDateRange.to
        );

        if (error) {
          console.warn("Notice fetching report attendance:", error.message || error);
          if (isCurrent) {
            setReportReadError(true);
            setAttendanceRecords([]);
            setReportLoading(false);
          }
          return;
        }

        if (isCurrent && data) {
          setLoadedReportKey(reportKey);
          setAttendanceRecords(
            data.map((record) => ({
              student_id: String(record.student_id),
              date: record.date,
              status: record.status as Exclude<AttendanceStatus, null>,
            }))
          );
          setReportLoading(false);
        }
      } catch (error) {
        console.warn("Notice fetching report attendance error:", error);
        if (isCurrent) {
          setReportReadError(true);
          setAttendanceRecords([]);
          setReportLoading(false);
        }
      }
    };

    void loadAttendanceReport();
    return () => {
      isCurrent = false;
    };
  }, [activeClass, studentIdKey, reportScope, attendanceDate, termStartDate, termEndDate, reportDateRange.error, reportDateRange.from, reportDateRange.to, isOpenReportModal, students, reportRetry, reportKey]);


  useEffect(() => {
    if (!isTimerRunning) return;

    const timeout = window.setTimeout(() => {
      if (timerSeconds <= 1) {
        setTimerSeconds(0);
        setIsTimerRunning(false);
        sound.playAlarm();
      } else {
        if (timerSeconds <= 6) sound.playTick();
        setTimerSeconds(timerSeconds - 1);
      }
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [isTimerRunning, timerSeconds]);

  const handlePickRandomStudent = () => {
    if (students.length === 0 || isPickingName) return;
    setPickedStudent(null);
    setIsPickingName(true);
  };

  const handleCreateGroups = () => {
    const shuffledStudents = [...students];
    for (let index = shuffledStudents.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [shuffledStudents[index], shuffledStudents[randomIndex]] = [
        shuffledStudents[randomIndex],
        shuffledStudents[index],
      ];
    }

    const groups = Array.from({ length: groupCount }, () => [] as Student[]);
    shuffledStudents.forEach((student, index) => {
      groups[index % groupCount].push(student);
    });
    setStudentGroups(groups);
    sound.playStarChime();
  };

  const formattedTimer = `${String(Math.floor(timerSeconds / 60)).padStart(2, "0")}:${String(timerSeconds % 60).padStart(2, "0")}`;

  const showAttendanceNotice = (type: "success" | "error", message: string) => {
    setAttendanceNotice({ type, message });
  };

  useEffect(() => {
    if (!attendanceNotice) return;
    const timeoutId = window.setTimeout(() => setAttendanceNotice(null), 2600);
    return () => window.clearTimeout(timeoutId);
  }, [attendanceNotice]);

  const saveAttendanceRecord = async (studentId: string, status: Exclude<AttendanceStatus, null>) => {
    if (!activeClass) return false;
    const student = students.find((item) => item.id === studentId);
    if (!student || student.classId !== activeClass.id) return false;
    if (studentId.startsWith("demo-")) return true;

    let date: string;
    try {
      date = formatAttendanceDate(attendanceDate);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
      return false;
    }

    const target = attendanceTarget.current;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (target !== attendanceTarget.current) return false;
      if (userError || !userData.user || userData.user.id !== roomCtx.userId) {
        const message = userError?.message ?? "ไม่พบผู้ใช้ที่เข้าสู่ระบบ";
        showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
        return false;
      }

      const { data: saved, error } = await supabase
        .from("attendance")
        .upsert(
          {
            student_id: studentId,
            classroom_id: activeClass.id,
            user_id: userData.user.id,
            date,
            status,
          },
          { onConflict: "student_id,date" }
        )
        .select("student_id, classroom_id, date, status");

      if (target !== attendanceTarget.current) return false;
      if (error) {
        showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${error.message}`);
        return false;
      }

      const row = saved?.[0];
      if (saved?.length !== 1 || row?.date !== date || row.student_id !== studentId ||
          row.classroom_id !== activeClass.id || row.status !== status) {
        showAttendanceNotice("error", "ยังยืนยันผลเช็กชื่อไม่ได้ กำลังโหลดวันที่เลือกอีกครั้ง");
        setAttendanceRetry(n => n + 1);
        return false;
      }
      if (date >= reportDateRange.from && date <= reportDateRange.to) {
        setAttendanceRecords((previous) => {
          const existingRecord = previous.some(
            (record) => record.student_id === studentId && record.date === date
          );
          if (existingRecord) {
            return previous.map((record) =>
              record.student_id === studentId && record.date === date
                ? { ...record, status }
                : record
            );
          }
          return [...previous, { student_id: studentId, date, status }];
        });
      }
      // สถิติวิจัย: นับ 1 ครั้งต่อห้องต่อ 10 นาที (= การเช็คชื่อ 1 รอบ) เฉพาะครูที่ยินยอม — ไม่ส่งชื่อ/สถานะนักเรียน
      trackResearchThrottled("attendance_saved", `att:${activeClass.id}`, 10 * 60_000);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
      return false;
    }
  };

  const attendanceTarget = useRef("");
  const attendanceTargetKey = JSON.stringify([roomCtx.userId, activeClass?.id, attendanceDate]);
  useEffect(() => {
    attendanceTarget.current = attendanceTargetKey;
    return () => { attendanceTarget.current = ""; };
  }, [attendanceTargetKey]);

  const handleUpdateAttendanceForDate = async (
    studentId: string,
    status: Exclude<AttendanceStatus, null>,
    leaveSubType?: LeaveSubType
  ) => {
    const target = attendanceTarget.current;
    if (!await saveAttendanceRecord(studentId, status) || target !== attendanceTarget.current) return false;
    sound.playStarChime();
    setBouncingStudentId(studentId);
    setTimeout(() => setBouncingStudentId(null), 500);

    if (leaveSubType && activeClass) {
      const nextLeaveMap = { ...leaveSubTypes, [studentId]: leaveSubType };
      setLeaveSubTypes(nextLeaveMap);
      localStorage.setItem(
        `classroom_leave_subtypes_${activeClass.id}_${attendanceDate}`,
        JSON.stringify(nextLeaveMap)
      );
    }

    // Attendance is independent of routines and assembly; never infer another result.
    const labelText =
      status === "present"
        ? "✓ มาเรียน"
        : status === "absent"
        ? "✕ ขาดเรียน"
        : status === "late"
        ? "△ มาสาย"
        : `○ ${leaveSubType || "ลา"}`;

    const effectId = Date.now() + Math.random();
    setFloatingStars((prev) => [
      ...prev,
      { id: effectId, studentId, amount: 0, customText: labelText },
    ]);
    setTimeout(() => {
      setFloatingStars((prev) => prev.filter((item) => item.id !== effectId));
    }, 950);

    await handleUpdateAttendance(studentId, status);
    return target === attendanceTarget.current;
  };

  // Handle Leave Approval -> auto-updates attendance to 'leave'
  const handleApproveLeave = useCallback(
    async (leave: ClassroomLeaveRequest) => {
      sound.playStarChime();
      const targetStudent = students.find(
        (s) =>
          s.id === leave.studentId ||
          s.number === leave.studentNumber ||
          s.name === leave.studentName
      );

      const subType = leave.kind === "sick" ? "ลาป่วย" : "ลากิจ";

      if (targetStudent) {
        await handleUpdateAttendanceForDate(targetStudent.id, "leave", subType);

        if (activeClass && leave.schoolDates) {
          leave.schoolDates.forEach((dateStr) => {
            try {
              const attKey = `classroom_attendance_${activeClass.id}_${dateStr}`;
              const raw = localStorage.getItem(attKey);
              const map = raw ? JSON.parse(raw) : {};
              map[targetStudent.id] = "leave";
              localStorage.setItem(attKey, JSON.stringify(map));

              const subKey = `classroom_leave_subtypes_${activeClass.id}_${dateStr}`;
              const subRaw = localStorage.getItem(subKey);
              const subMap = subRaw ? JSON.parse(subRaw) : {};
              subMap[targetStudent.id] = subType;
              localStorage.setItem(subKey, JSON.stringify(subMap));
            } catch (e) {
              console.error("Failed to sync leave date", dateStr, e);
            }
          });
        }
      }
    },
    [students, activeClass, handleUpdateAttendanceForDate]
  );

  // Listen for real-time student mobile self check-ins
  useEffect(() => {
    const unsubscribe = subscribeToStudentAttendance((checkIn) => {
      const targetStudent = students.find(
        (s) =>
          s.number === checkIn.studentNumber ||
          s.name === checkIn.studentName ||
          s.id === checkIn.studentId
      );

      if (targetStudent) {
        void handleUpdateAttendanceForDate(targetStudent.id, "present");
        sound.playStar();
        setLiveCheckInNotice(
          `🎒 ${checkIn.studentName} (#${checkIn.studentNumber}) เช็คชื่อเข้าเรียนผ่านมือถือแล้ว! (เวลา ${checkIn.checkInTime} น.)`
        );
        setTimeout(() => setLiveCheckInNotice(null), 4500);
      }
    });

    return () => unsubscribe();
  }, [students, handleUpdateAttendanceForDate]);

  const pendingAttendanceBatches = useRef(new Set<string>());
  const [batchInView, setBatchInView] = useState<string | null>(null);
  const handleMarkAllPresentForDate = async () => {
    if (!activeClass || students.length === 0) return;

    if (activeClass.id === "demo-room-1" || activeClass.id.startsWith("demo-")) {
      await handleMarkAllPresent(students.map(student => student.id));
      sound.playStarChime();
      showAttendanceNotice(
        "success",
        "✓ เช็คชื่อมาเรียนครบทุกคนเรียบร้อย!"
      );
      return;
    }

    let date: string;
    try {
      date = formatAttendanceDate(attendanceDate);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
      return;
    }

    const records = students
      .filter((student) => student.classId === activeClass.id && !student.id.startsWith("demo-"))
      .map((student) => ({
        student_id: student.id,
        classroom_id: activeClass.id,
        date,
        status: "present" as const,
      }));
    if (records.length === 0) return;
    const target = attendanceTarget.current;
    if (pendingAttendanceBatches.current.has(target)) return;
    pendingAttendanceBatches.current.add(target);
    setBatchInView(target);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (attendanceTarget.current !== target) return;
      if (userError || !userData.user || userData.user.id !== roomCtx.userId) {
        const message = userError?.message ?? "ไม่พบผู้ใช้ที่เข้าสู่ระบบ";
        showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
        return;
      }

      const recordsWithOwner = records.map((record) => ({
        ...record,
        user_id: userData.user.id,
      }));
      const { data: saved, error } = await supabase
        .from("attendance")
        .upsert(recordsWithOwner, { onConflict: "student_id,date" })
        .select("student_id, classroom_id, date, status");

      if (attendanceTarget.current !== target) return;
      if (error) {
        showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${error.message}`);
        return;
      }
      const confirmed = new Set((saved ?? [])
        .filter(row => row.date === date && row.classroom_id === activeClass.id && row.status === "present")
        .map(row => row.student_id));
      if (records.some(row => !confirmed.has(row.student_id))) {
        showAttendanceNotice("error", "ยังยืนยันผลเช็กชื่อได้ไม่ครบ กำลังโหลดผลของวันที่เลือกอีกครั้ง");
        setAttendanceRetry(n => n + 1);
        return;
      }
      await handleMarkAllPresent(records.map(row => row.student_id));
      if (attendanceTarget.current !== target) return;
      if (date >= reportDateRange.from && date <= reportDateRange.to) {
        setAttendanceRecords((previous) => [
          ...previous.filter((record) => record.date !== date || !records.some((item) => item.student_id === record.student_id)),
          ...records,
        ]);
      }
      sound.playStarChime();
      showAttendanceNotice("success", "✓ เช็คชื่อมาเรียนครบทุกคนเรียบร้อย!");
    } catch (error) {
      if (attendanceTarget.current !== target) return;
      const message = error instanceof Error ? error.message : String(error);
      showAttendanceNotice("error", `บันทึกการเข้าเรียนไม่สำเร็จ: ${message}`);
    } finally {
      pendingAttendanceBatches.current.delete(target);
      setBatchInView(current => current === target ? null : current);
    }
  };

  // 1. ห้องเรียนของบัญชีจาก Roster contract (useActiveRoom) — ตัดสินห้องที่เลือกครั้งเดียวต่อการโหลด roster
  //    ไม่มี fallback เป็นห้องตัวอย่างเมื่อว่าง/ล้มเหลว; ห้องจาก ?room=/ค่าที่จำไว้ต้องเป็นของบัญชีนี้
  useEffect(() => {
    const selection = roomCtx.selection;
    if (selection.status === "loading") {
      // กำลังโหลด/เปลี่ยนบัญชี: ล้างห้องและนักเรียนเดิมทันที
      if (appliedRoomRef.current !== null) {
        appliedRoomRef.current = null;
        setClasses([]);
        setActiveClass(null);
        setStudents([]);
      }
      setRoomNotice(selection);
      return;
    }
    const key =
      selection.status === "selected"
        ? `selected:${selection.room.id}`
        : selection.status === "forbidden"
          ? `forbidden:${selection.candidate.id}`
          : selection.status;
    const applied = appliedRoomRef.current;
    if (applied && applied.roster === roomCtx.roster && applied.key === key) return;
    const rosterChanged = !applied || applied.roster !== roomCtx.roster;
    appliedRoomRef.current = { roster: roomCtx.roster, key };
    if (!rosterChanged) {
      // roster เดิมแต่ห้องที่ตัดสินเปลี่ยน (URL/Back/Forward/เลือกเอง) → ใช้ห้องใหม่ เลิกแสดงนักเรียนห้องเดิม
      const nextActive =
        selection.status === "selected" ? classesRef.current.find((c) => c.id === selection.room.id) ?? null : null;
      if (activeClassRef.current?.id !== nextActive?.id) setStudents([]);
      setActiveClass(nextActive);
      setRoomNotice(selection);
      return;
    }
    const rooms = "rooms" in selection ? selection.rooms : [];
    const mapped: Classroom[] = rooms.map((room, idx) => {
      const demoSource = (room as Partial<{ source: Classroom }>).source;
      if (demoSource) return demoSource;
      return {
        id: room.id,
        roomName: room.roomName,
        subjectName: room.subjectName,
        isHomeroom: idx === 0,
        buildingRoom: idx === 0 ? "ห้อง 214 อาคาร 2" : "ห้องคอมพิวเตอร์ 1",
        gradeLevel: "ป.5",
        colorTag: idx === 0 ? "amber" : "emerald",
      };
    });
    setClasses(mapped);
    setActiveClass(selection.status === "selected" ? mapped.find((c) => c.id === selection.room.id) ?? null : null);
    setRoomNotice(selection);
  }, [roomCtx.selection, roomCtx.roster]);

  // Keep active classroom in localStorage & URL bar for external tools & modals (Leave, Daily Trio)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (activeClass) {
      // ห้องตัวอย่างไม่ถูกจำเป็นห้องที่เลือกของบัญชี
      if (!activeClass.id.startsWith("demo-")) rememberRoom(roomCtx.userId, activeClass.id, activeClass.roomName);
      const url = new URL(window.location.href);
      if (url.searchParams.get("room") !== activeClass.id) {
        url.searchParams.set("room", activeClass.id);
        // คง history.state ของ Next router ไว้ เพื่อให้ Back/Forward ทำงานถูกต้อง
        window.history.replaceState(window.history.state, "", url.toString());
      }
      // ครูเลือกห้องที่ตรวจแล้ว → ปิดแจ้งเตือนห้องที่เปิดไม่ได้
      setRoomNotice((prev) => (prev.status === "forbidden" ? { status: "unselected", rooms: prev.rooms } : prev));
    }
  }, [activeClass]);

  // 2. ดึงรายชื่อนักเรียนของห้องที่เลือกจาก Supabase
  useEffect(() => {
    const requestId = window.setTimeout(() => {
      void fetchStudents();
    }, 0);
    return () => window.clearTimeout(requestId);
  }, [fetchStudents]);

  // 3. บันทึกการเช็คชื่อลง Supabase
  const handleUpdateAttendance = async (studentId: string, status: AttendanceStatus) => {
    setStudents((prev) =>
      prev.map((student) => (student.id === studentId ? { ...student, attendanceStatus: status } : student))
    );
    setSelectedStudent((prev) => (prev && prev.id === studentId ? { ...prev, attendanceStatus: status } : prev));
    if (studentId.startsWith("demo-")) return;

    try {
      await supabase
        .from("students")
        .update({ attendance_status: status })
        .eq("id", studentId);
    } catch (error) {
      console.warn("Notice updating student attendance status:", error);
    }
  };

  // 4. เช็คมาเรียนทุกคน
  const handleMarkAllPresent = async (studentIds: string[]) => {
    const included = new Set(studentIds);
    setStudents((prev) => prev.map((student) => included.has(student.id) ? { ...student, attendanceStatus: "present" } : student));

    const realStudentIds = studentIds.filter((id) => !id.startsWith("demo-"));
    if (realStudentIds.length === 0) return;

    try {
      await supabase
        .from("students")
        .update({ attendance_status: "present" })
        .in("id", realStudentIds);
    } catch (error) {
      console.warn("Notice marking all students present:", error);
    }
  };

  // 5. รีเซ็ตการเช็คชื่อทั้งหมดในห้อง
  const handleResetAttendance = async () => {
    if (!activeClass || !isThaiDate(attendanceDate)) {
      showAttendanceNotice("error", "เลือกห้องและวันที่ก่อนล้างผลเช็กชื่อ");
      return;
    }
    const target = attendanceTargetKey;
    const demo = roomCtx.roster?.source === "demo";
    if ((!verifiedClass && !demo) || target !== attendanceTarget.current) return;
    if (pendingAttendanceBatches.current.has(target)) {
      showAttendanceNotice("error", "กำลังบันทึกผลของห้องนี้ กรุณารอสักครู่");
      return;
    }
    const ids = students.filter(s => s.classId === activeClass.id).map(s => s.id);
    if (!ids.length || !window.confirm(
      `ล้างผลในทะเบียนเช็กชื่อเดิมของห้อง ${activeClass.roomName} วันที่ ${attendanceDate} สำหรับนักเรียน ${ids.length} คนหรือไม่?`
    )) return;

    pendingAttendanceBatches.current.add(target);
    try {
      if (!demo) {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (attendanceTarget.current !== target) return;
        if (authError || !auth.user || auth.user.id !== roomCtx.userId) {
          showAttendanceNotice("error", "กรุณาเข้าสู่ระบบด้วยบัญชีเจ้าของห้องอีกครั้ง");
          return;
        }
        const { error } = await supabase.from("attendance").delete()
          .eq("user_id", auth.user.id).eq("classroom_id", activeClass.id)
          .eq("date", attendanceDate).in("student_id", ids);
        if (error) throw error;
        const { data: remaining, error: readError } = await supabase.from("attendance")
          .select("student_id").eq("classroom_id", activeClass.id)
          .eq("date", attendanceDate).in("student_id", ids).limit(1);
        if (readError || !remaining || remaining.length) throw new Error("Reset unconfirmed");
      }
      if (attendanceTarget.current !== target) return;
      const roster = new Set(ids);
      setStudents(prev => prev.map(s => roster.has(s.id) ? { ...s, attendanceStatus: null } : s));
      setSelectedStudent(s => s && roster.has(s.id) ? { ...s, attendanceStatus: null } : s);
      setAttendanceRecords(prev => prev.filter(r => r.date !== attendanceDate || !roster.has(r.student_id)));
      showAttendanceNotice("success", "ล้างผลเช็กชื่อของวันที่เลือกแล้ว");
    } catch {
      if (attendanceTarget.current !== target) return;
      showAttendanceNotice("error", "ยังยืนยันการล้างไม่ได้ กำลังตรวจผลของวันที่เลือกอีกครั้ง");
      setAttendanceRetry(n => n + 1);
    } finally {
      pendingAttendanceBatches.current.delete(target);
    }
  };

  // 6. บันทึกห้องเรียน/วิชาใหม่ลง Supabase & LocalStorage
  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || !newSubjectName.trim()) return;

    // จำกัดห้องเรียนในแพ็กเกจฟรีเริ่มต้น เหลือ 1 ห้องเท่านั้น
    if (isTrialOrFree && classes.length >= 1) {
      setGuestLimitPromptText({
        title: "🔒 จำกัด 1 ห้องเรียนสำหรับแพ็กเกจเริ่มต้น (Free Starter)",
        description: "แพ็กเกจเริ่มต้นรองรับ 1 ห้องเรียน หากต้องการสร้างห้องเรียนไม่จำกัด กรุณาอัปเกรดเป็น Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP",
      });
      setIsGuestLimitModalOpen(true);
      return;
    }

    if (isAddingClass) return;
    const resetAddClassForm = () => {
      setNewRoomName("");
      setNewSubjectName("");
      setNewIsHomeroom(false);
      setNewBuildingRoom("");
      setAddClassError(null);
      setIsOpenAddClassModal(false);
    };

    // โหมดตัวอย่าง explicit เท่านั้น: ห้องอยู่ในเครื่อง (ไม่ใช่ห้องของบัญชี)
    if (roomCtx.roster?.source === "demo") {
      const demoClassItem: Classroom = {
        id: `demo-room-${Date.now()}`,
        roomName: newRoomName.trim(),
        subjectName: newSubjectName.trim(),
        isHomeroom: newIsHomeroom,
        buildingRoom: newBuildingRoom.trim() || undefined,
        gradeLevel: newGradeLevel.trim() || "ป.5",
        colorTag: newIsHomeroom ? "amber" : "emerald",
        pin: generateUniqueClassroomPin(classes),
      };
      setClasses((prev) => {
        const next = newIsHomeroom ? [...prev.map((c) => ({ ...c, isHomeroom: false })), demoClassItem] : [...prev, demoClassItem];
        saveStoredDemoClassrooms(next);
        return next;
      });
      resetAddClassForm();
      sound.playWin();
      return;
    }

    // SYSTEM-5A: ห้องจริง — ตรวจตัวตนก่อน; ล้มเหลวทุกกรณี = แจ้งข้อผิดพลาด คงฟอร์มไว้ ไม่สร้างห้องทดแทน
    setIsAddingClass(true);
    setAddClassError(null);
    try {
      const auth = await resolveRosterUser(supabase, { expectedUserId: roomCtx.userId });
      if (auth.kind !== "user") {
        setAddClassError(`สร้างห้องเรียนไม่สำเร็จ: ${auth.message}`);
        return;
      }
      const { data, error } = await supabase
        .from("classrooms")
        .insert([{ room_name: newRoomName.trim(), subject_name: newSubjectName.trim(), user_id: auth.userId }])
        .select("id");
      const created = Array.isArray(data) ? data[0] : null;
      if (error || !created || typeof created.id !== "string" || !created.id) {
        if (error) console.warn("Insert classroom failed:", error.message);
        setAddClassError("สร้างห้องเรียนไม่สำเร็จ ระบบยังไม่ได้บันทึกห้องนี้ — ข้อมูลในฟอร์มยังอยู่ กรุณาลองใหม่");
        return;
      }
      resetAddClassForm();
      sound.playWin();
      // โหลดรายการห้องกลับผ่าน Roster contract (ไม่เพิ่มห้องลงรายการเอง)
      roomCtx.reload();
    } catch (error) {
      console.error("Unexpected error adding class:", error);
      setAddClassError("สร้างห้องเรียนไม่สำเร็จ ระบบยังไม่ได้บันทึกห้องนี้ — ข้อมูลในฟอร์มยังอยู่ กรุณาลองใหม่");
    } finally {
      setIsAddingClass(false);
    }
  };

  // 6.1 บันทึกการแก้ไขห้องเรียน/วิชา
  const handleEditClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass || !editRoomName.trim() || !editSubjectName.trim()) return;

    try {
      const { error } = await supabase
        .from("classrooms")
        .update({
          room_name: editRoomName.trim(),
          subject_name: editSubjectName.trim(),
        })
        .eq("id", editingClass.id);

      if (error) {
        console.warn("Notice updating classroom in Supabase:", error.message);
      }

      const updatedClass: Classroom = {
        ...editingClass,
        roomName: editRoomName.trim(),
        subjectName: editSubjectName.trim(),
        buildingRoom: editBuildingRoom.trim() || undefined,
        isHomeroom: editIsHomeroom,
        colorTag: editIsHomeroom ? "amber" : (editingClass.colorTag || "emerald"),
      };

      setClasses((prev) => {
        const next = prev.map((c) => {
          if (c.id === editingClass.id) return updatedClass;
          if (editIsHomeroom && c.isHomeroom) {
            return { ...c, isHomeroom: false };
          }
          return c;
        });
        saveStoredDemoClassrooms(next);
        return next;
      });

      if (activeClass?.id === editingClass.id) {
        setActiveClass(updatedClass);
      }

      setEditingClass(null);
      sound.playSuccess();
    } catch (err) {
      console.error("Error editing classroom:", err);
    }
  };

  // 6.2 ลบห้องเรียนและนักเรียนในห้อง
  const handleDeleteClass = async (
    classId: string,
    roomName: string,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const confirmed = window.confirm(
      `คุณต้องการลบห้องเรียน "${roomName}" หรือไม่?\nรายชื่อนักเรียนและข้อมูลการเช็คชื่อทั้งหมดในห้องนี้จะถูกลบออกด้วย`
    );
    if (!confirmed) return;

    try {
      await supabase.from("students").delete().eq("classroom_id", classId);
      const { error } = await supabase.from("classrooms").delete().eq("id", classId);
      if (error) {
        console.warn("Notice deleting classroom in Supabase:", error.message);
      }

      setClasses((prev) => {
        const next = prev.filter((c) => c.id !== classId);
        saveStoredDemoClassrooms(next);
        return next;
      });
      setStudents((prev) => prev.filter((s) => s.classId !== classId));

      if (activeClass?.id === classId) {
        setActiveClass(null);
      }

      sound.playPop();
    } catch (err) {
      console.error("Error deleting classroom:", err);
    }
  };

  // 7.0 นำเข้านักเรียนเป็นชุด (SGS / DMC / Excel)
  const handleBatchImportStudents = async (
    newStudents: Array<{ name: string; number: number; code?: string; avatar: string; gender?: "male" | "female" }>
  ) => {
    if (!activeClass || newStudents.length === 0) return;

    if (activeClass.id.startsWith("trial-") || activeClass.id === "demo-room-1") {
      const createdStudents: Student[] = newStudents.map((s, idx) => ({
        id: `trial-student-${Date.now()}-${idx}`,
        classId: activeClass.id,
        name: s.name,
        number: s.number,
        studentCode: s.code,
        points: 0,
        avatar: s.avatar,
        attendanceStatus: null,
      }));

      try {
        const key = `student_codes_${activeClass.id}`;
        const raw = localStorage.getItem(key);
        const map = raw ? JSON.parse(raw) : {};
        createdStudents.forEach((cs) => {
          if (cs.studentCode) {
            map[cs.id] = cs.studentCode;
          }
        });
        localStorage.setItem(key, JSON.stringify(map));
      } catch {
        /* ignore */
      }

      setStudents((prev) => [...prev, ...createdStudents]);
      sound.playWin();
      launchConfetti();
      return;
    }

    try {
      const inserts = newStudents.map((s) => ({
        classroom_id: activeClass.id,
        name: s.name,
        number: s.number,
        points: 0,
        avatar: s.avatar,
        attendance_status: null,
      }));

      const { data, error } = await supabase.from("students").insert(inserts).select();
      if (error) {
        console.error("Batch insert error:", error);
      } else if (data && data.length > 0) {
        try {
          const key = `student_codes_${activeClass.id}`;
          const raw = localStorage.getItem(key);
          const map = raw ? JSON.parse(raw) : {};
          data.forEach((row: any, idx: number) => {
            const studentCode = newStudents[idx]?.code;
            if (studentCode) {
              map[String(row.id)] = studentCode;
            }
          });
          localStorage.setItem(key, JSON.stringify(map));
        } catch {
          /* ignore */
        }
      }
      await fetchStudents();
      sound.playWin();
      launchConfetti();
    } catch (err) {
      console.error("Batch import error:", err);
    }
  };

  // 7. บันทึกนักเรียนใหม่ลง Supabase
  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !activeClass || isAddingStudent) return;
    setStudentActionError(null);

    const classStudents = students.filter((s) => s.classId === activeClass.id);
    const studentNum = newStudentNumber && newStudentNumber > 0 ? newStudentNumber : classStudents.length + 1;
    const studentCodeVal = newStudentCode.trim();

    // จำกัดจำนวนนักเรียนในแพ็กเกจฟรีเริ่มต้น
    if (isTrialOrFree && classStudents.length >= 12) {
      setGuestLimitPromptText({
        title: "🔒 จำกัด 12 คนต่อห้องสำหรับแพ็กเกจเริ่มต้น (Free Starter)",
        description: "แพ็กเกจเริ่มต้นรองรับนักเรียน 12 คนต่อห้อง หากต้องการเพิ่มนักเรียนไม่จำกัด กรุณาอัปเกรดเป็น Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP",
      });
      setIsGuestLimitModalOpen(true);
      return;
    }

    if (activeClass.id.startsWith("trial-") || activeClass.id === "demo-room-1") {
      const studentId = `trial-student-${Date.now()}`;
      const newSt: Student = {
        id: studentId,
        classId: activeClass.id,
        name: newName.trim(),
        number: studentNum,
        studentCode: studentCodeVal || undefined,
        points: 0,
        avatar: newAvatar,
        attendanceStatus: null,
      };
      if (studentCodeVal && activeClass?.id) {
        try {
          const key = `student_codes_${activeClass.id}`;
          const raw = localStorage.getItem(key);
          const map = raw ? JSON.parse(raw) : {};
          map[studentId] = studentCodeVal;
          localStorage.setItem(key, JSON.stringify(map));
        } catch {
          /* ignore */
        }
      }
      setStudents((prev) => [...prev, newSt]);
      setNewName("");
      setNewStudentCode("");
      setNewStudentNumber(null);
      setIsOpenAddStudentModal(false);
      sound.playWin();
      return;
    }

    setIsAddingStudent(true);
    try {
      const { data, error } = await supabase
        .from("students")
        .insert([
          {
            classroom_id: activeClass.id,
            name: newName.trim(),
            number: studentNum,
            points: 0,
            avatar: newAvatar,
            attendance_status: null,
          },
        ])
        .select();

      if (error) {
        setStudentActionError(`เพิ่มนักเรียนไม่สำเร็จ: ${error.message}`);
        return;
      }

      if (data && data.length > 0) {
        const createdId = String(data[0].id);
        if (studentCodeVal && activeClass?.id) {
          try {
            const key = `student_codes_${activeClass.id}`;
            const raw = localStorage.getItem(key);
            const map = raw ? JSON.parse(raw) : {};
            map[createdId] = studentCodeVal;
            localStorage.setItem(key, JSON.stringify(map));
          } catch {
            /* ignore */
          }
        }
        setNewName("");
        setNewStudentCode("");
        setNewStudentNumber(null);
        setIsOpenAddStudentModal(false);
        await fetchStudents();
      } else {
        setStudentActionError("เพิ่มนักเรียนไม่สำเร็จ กรุณาลองอีกครั้ง");
      }
    } catch {
      setStudentActionError("เกิดข้อผิดพลาดขณะเพิ่มนักเรียน กรุณาลองอีกครั้ง");
    } finally {
      setIsAddingStudent(false);
    }
  };

  // 7.1 เปลี่ยนตัวละคร/ชุดนักเรียน (ปุ่ม "เปลี่ยนตัวละคร" ใน Radial Wheel)
  const handleChangeCharacterPreset = async (studentId: string, presetId: string) => {
    sound.playStarChime();
    setBouncingStudentId(studentId);
    setTimeout(() => setBouncingStudentId(null), 500);

    setStudents((prev) => {
      const next = prev.map((s) => (s.id === studentId ? { ...s, avatar: presetId } : s));
      // บันทึกลง demo storage ทันทีหากเป็นห้องทดลอง demo
      if (activeClass?.id === "demo-room-1" || studentId.startsWith("demo-")) {
        saveStoredDemoStudents(
          next.map((s) => ({
            id: s.id,
            classId: s.classId || "demo-room-1",
            number: s.number,
            name: s.name,
            avatar: s.avatar,
            points: s.points,
            attendanceStatus: s.attendanceStatus ?? null,
          }))
        );
      }
      return next;
    });

    setSelectedStudent((prev) =>
      prev && prev.id === studentId ? { ...prev, avatar: presetId } : prev
    );

    try {
      if (!studentId.startsWith("demo-")) {
        await supabase.from("students").update({ avatar: presetId }).eq("id", studentId);
      }
      showAttendanceNotice("success", "👕 เปลี่ยนชุดตัวละครเรียบร้อย!");
    } catch (err) {
      console.error("Error updating avatar:", err);
    }
  };

  // 7.1 บันทึกรูปถ่ายจริงของนักเรียน (Webcam Capture / Upload) พร้อมบันทึก LocalStorage & Supabase
  const handleSaveStudentPhoto = useCallback((studentId: string, photoDataUrl: string | null) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, photo: photoDataUrl || undefined } : s))
    );

    setSelectedStudent((prev) =>
      prev && prev.id === studentId ? { ...prev, photo: photoDataUrl || undefined } : prev
    );

    setEditingStudent((curr) => {
      if (curr && curr.id === studentId) {
        return { ...curr, photo: photoDataUrl || undefined };
      }
      return curr;
    });

    if (activeClass?.id) {
      try {
        const key = `student_photos_${activeClass.id}`;
        const raw = localStorage.getItem(key);
        const map = raw ? JSON.parse(raw) : {};
        if (photoDataUrl) {
          map[studentId] = photoDataUrl;
        } else {
          delete map[studentId];
        }
        localStorage.setItem(key, JSON.stringify(map));
      } catch (e) {
        console.warn("Could not save photo to localStorage:", e);
      }
    }

    if (activeClass?.id && !studentId.startsWith("demo-")) {
      void supabase
        .from("students")
        .update({ photo: photoDataUrl })
        .eq("id", studentId)
        .then(({ error }) => {
          if (error) console.warn("Supabase photo update notice:", error.message);
        });
    }

    sound.playWin();
    showAttendanceNotice("success", photoDataUrl ? "📸 บันทึกรูปถ่ายนักเรียนเรียบร้อย!" : "🗑️ รีเซ็ตรูปถ่ายกลับเป็นโมเดล 3D แล้ว");
  }, [activeClass?.id, showAttendanceNotice]);

  // 8. บันทึกดาวสะสมลง Supabase พร้อม Animation & เสียง Chime
  const pendingPointWrites = useRef(new Map<string, Promise<boolean>>());
  const pointScope = JSON.stringify([roomCtx.userId, activeClass?.id]);
  const pointVisit = useMemo(() => ({ scope: pointScope }), [pointScope]);
  const pointScopeRef = useRef<typeof pointVisit | null>(pointVisit);
  useEffect(() => {
    pointScopeRef.current = pointVisit;
    return () => { pointScopeRef.current = null; };
  }, [pointVisit]);
  const handleAddPoints = (id: string, pointAdd: number, reason = "รางวัลจากห้องเรียน", mutationId?: string) => {
    if (!STARS_ENABLED) return Promise.resolve(false); // ระบบดาวปิด (ผู้ใช้สั่งเอาออกทั้งเว็บ)
    const student = students.find(s => s.id === id);
    if (!student) return Promise.resolve(false);
    const key = JSON.stringify([pointScope, id]);
    const apply = async () => {
      if (pointScopeRef.current !== pointVisit) return false;
      try {
        const demo = id.startsWith("demo-");
        const receipt = demo ? null : await postAwardPoints({ studentId: id, amount: pointAdd, reason, mutationId });
        if (pointScopeRef.current !== pointVisit) return false;
        const updated = (previous: number) => receipt?.newTotalPoints ?? Math.max(0, previous + pointAdd);
        setStudents(prev => prev.map(s => s.id === id ? { ...s, points: updated(s.points) } : s));
        setSelectedStudent(prev => prev?.id === id ? { ...prev, points: updated(prev.points) } : prev);
        if (pointAdd > 0) {
          sound.playStarChime();
        } else {
          sound.playTakeStar();
        }

        setBouncingStudentId(id);
        setTimeout(() => setBouncingStudentId(null), 500);

        const starEffectId = Date.now() + Math.random();
        setFloatingStars((prev) => [...prev, { id: starEffectId, studentId: id, amount: pointAdd }]);
        setTimeout(() => {
          setFloatingStars((prev) => prev.filter((s) => s.id !== starEffectId));
        }, 950);

        return true;
      } catch {
        if (pointScopeRef.current === pointVisit) showAttendanceNotice("error", "ยังยืนยันยอดดาวไม่ได้ กรุณาตรวจยอดอีกครั้ง");
        return false;
      }
    };
    const pending = pendingPointWrites.current;
    const result = (pending.get(key) ?? Promise.resolve(true)).then(apply);
    pending.set(key, result);
    void result.finally(() => { if (pending.get(key) === result) pending.delete(key); });
    return result;
  };

  const handleAwardActivityScore = (studentName: string, delta: number, reason: string) => {
    const matches = students.filter(s => s.name.trim() === studentName.trim());
    if (matches.length === 1) void handleAddPoints(matches[0].id, delta, reason);
    else showAttendanceNotice("error", "ระบุตัวนักเรียนไม่ได้ กรุณาให้ดาวจากรายชื่อในห้อง");
  };

  // 8.1 มอบดาวให้ทั้งห้อง (+1 ให้ทุกคน พร้อมพลุกระดาษและเสียงฉลอง หลังได้รับใบรับยืนยัน)
  const pendingRoomAwardIds = useRef(new Map<string, string>());
  const inFlightRoomAwardScopes = useRef(new Set<string>());
  const [awardingRoomScope, setAwardingRoomScope] = useState<string | null>(null);
  const handleAwardAll = async (): Promise<boolean> => {
    if (!STARS_ENABLED) return false; // ระบบดาวปิด
    if (!activeClass || students.length === 0) return false;

    const isDemo =
      activeClass.id === "demo-room-1" ||
      activeClass.id.startsWith("demo-") ||
      students.every((s) => s.id.startsWith("demo-"));
    if (isDemo) {
      sound.playWin();
      launchConfetti();
      students.forEach((s) => {
        const starEffectId = Date.now() + Math.random();
        setFloatingStars((prev) => [...prev, { id: starEffectId, studentId: s.id, amount: 1 }]);
        setTimeout(() => {
          setFloatingStars((prev) => prev.filter((item) => item.id !== starEffectId));
        }, 950);
      });
      setStudents((prev) => prev.map((s) => ({ ...s, points: s.points + 1 })));
      setSelectedStudent((prev) => (prev ? { ...prev, points: prev.points + 1 } : prev));
      showAttendanceNotice("success", `มอบ +1 ดาวให้ทั้งห้องครบ ${students.length} คนแล้ว`);
      return true;
    }

    if (!verifiedClass || !roomCtx.userId) {
      showAttendanceNotice("error", "ยังยืนยันสิทธิ์ห้องเรียนไม่ได้ กรุณาโหลดหน้านี้ใหม่");
      return false;
    }

    const targetStudents = students.filter((s) => s.classId === activeClass.id && !s.id.startsWith("demo-"));
    if (targetStudents.length === 0) return false;

    const visit = pointVisit;
    const scope = pointScope;
    const classroomId = activeClass.id;
    if (inFlightRoomAwardScopes.current.has(scope)) return false;

    let mutationId = pendingRoomAwardIds.current.get(scope);
    if (!mutationId) {
      mutationId = crypto.randomUUID();
      pendingRoomAwardIds.current.set(scope, mutationId);
    }

    inFlightRoomAwardScopes.current.add(scope);
    setAwardingRoomScope(scope);

    const keys = targetStudents.map((s) => JSON.stringify([scope, s.id]));
    const pending = pendingPointWrites.current;
    const prior = Promise.allSettled(keys.map((key) => pending.get(key) ?? Promise.resolve(true)));

    const run = prior.then(async (): Promise<boolean> => {
      try {
        if (pointScopeRef.current !== visit) return false;
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (pointScopeRef.current !== visit) return false;
        if (userError || !userData.user || userData.user.id !== roomCtx.userId) {
          showAttendanceNotice("error", "ยังยืนยันบัญชีครูไม่ได้ กรุณาเข้าสู่ระบบอีกครั้ง");
          return false;
        }

        const receipts = await postAwardRoomPoints({
          classroomId,
          amount: 1,
          reason: "มอบดาวให้ทั้งห้อง",
          mutationId,
        });
        const byStudent = new Map(receipts.map((r) => [r.studentId, r.newTotalPoints]));
        if (targetStudents.some((s) => !byStudent.has(s.id))) {
          if (pointScopeRef.current === visit) {
            showAttendanceNotice("error", "ยังยืนยันยอดดาวทั้งห้องได้ไม่ครบ กรุณาตรวจยอดอีกครั้ง");
          }
          return false;
        }

        pendingRoomAwardIds.current.delete(scope);
        if (pointScopeRef.current !== visit) return false;

        setStudents((prev) =>
          prev.map((s) => (byStudent.has(s.id) ? { ...s, points: byStudent.get(s.id)! } : s))
        );
        setSelectedStudent((prev) =>
          prev && byStudent.has(prev.id) ? { ...prev, points: byStudent.get(prev.id)! } : prev
        );

        sound.playWin();
        launchConfetti();
        targetStudents.forEach((s) => {
          const starEffectId = Date.now() + Math.random();
          setFloatingStars((prev) => [...prev, { id: starEffectId, studentId: s.id, amount: 1 }]);
          setTimeout(() => {
            setFloatingStars((prev) => prev.filter((item) => item.id !== starEffectId));
          }, 950);
        });
        showAttendanceNotice("success", `มอบ +1 ดาวให้ทั้งห้องครบ ${targetStudents.length} คนแล้ว`);
        return true;
      } catch {
        if (pointScopeRef.current === visit) {
          showAttendanceNotice("error", "ยังยืนยันยอดดาวทั้งห้องไม่ได้ กดมอบ +1 ดาวอีกครั้งเพื่อตรวจยอด");
        }
        return false;
      } finally {
        inFlightRoomAwardScopes.current.delete(scope);
        setAwardingRoomScope((curr) => (curr === scope ? null : curr));
      }
    });

    for (const key of keys) pending.set(key, run);
    void run.finally(() => {
      for (const key of keys) {
        if (pending.get(key) === run) pending.delete(key);
      }
    });
    return run;
  };

  // 8.2 โหลดข้อมูลกิจวัตรประจำวันตามห้องเรียนและวันที่เช็คชื่อ
  useEffect(() => {
    if (!activeClass) {
      setDailyRoutines({});
      setLeaveSubTypes({});
      return;
    }
    const storageKey = `classroom_routines_${activeClass.id}_${attendanceDate}`;
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        setDailyRoutines(JSON.parse(raw));
      } catch {
        setDailyRoutines({});
      }
    } else {
      setDailyRoutines({});
    }

    const leaveKey = `classroom_leave_subtypes_${activeClass.id}_${attendanceDate}`;
    const rawLeave = localStorage.getItem(leaveKey);
    if (rawLeave) {
      try {
        setLeaveSubTypes(JSON.parse(rawLeave));
      } catch {
        setLeaveSubTypes({});
      }
    } else {
      setLeaveSubTypes({});
    }

    const assessKey = `classroom_assessments_${activeClass.id}_${attendanceDate}`;
    const rawAssess = localStorage.getItem(assessKey);
    if (rawAssess) {
      try {
        setClassroomAssessments(JSON.parse(rawAssess));
      } catch {
        setClassroomAssessments({});
      }
    } else {
      setClassroomAssessments({});
    }
  }, [activeClass, attendanceDate]);

  // 8.3 สลับสถานะกิจวัตรประจำวันของนักเรียน (พร้อมแอนิเมชันเด้ง + เสียง + แจกดาวอัตโนมัติ)
  const handleToggleRoutine = async (studentId: string, routineKey: RoutineKey) => {
    if (!activeClass) return;
    if (roomCtx.roster?.source !== "demo" && (routineKey === "milk" || routineKey === "teeth" || routineKey === "lunch")) {
      if (openDailyCategory(routineKey)) {
        setSelectedStudent(null);
        setIsRadialWheelModalOpen(false);
      }
      return;
    }
    const routineConfig = ROUTINE_ITEMS.find((r) => r.key === routineKey);
    if (!routineConfig) return;

    const currentStudentRoutines = dailyRoutines[studentId] || {
      milk: false,
      teeth: false,
      lunch: false,
      saving: false,
      cleaning: false,
    };
    const nextCompleted = !currentStudentRoutines[routineKey];

    const nextRoutines = {
      ...dailyRoutines,
      [studentId]: {
        ...currentStudentRoutines,
        [routineKey]: nextCompleted,
      },
    };
    setDailyRoutines(nextRoutines);
    localStorage.setItem(
      `classroom_routines_${activeClass.id}_${attendanceDate}`,
      JSON.stringify(nextRoutines)
    );

    setBouncingStudentId(studentId);
    setTimeout(() => setBouncingStudentId(null), 500);

    if (nextCompleted) {
      sound.playStarChime();
      const effectId = Date.now() + Math.random();
      const popLabel = autoStarOnRoutine
        ? `✓ ${routineConfig.shortLabel} +1 ★`
        : `✓ ${routineConfig.shortLabel}`;
      setFloatingStars((prev) => [
        ...prev,
        { id: effectId, studentId, amount: 1, customText: popLabel },
      ]);
      setTimeout(() => {
        setFloatingStars((prev) => prev.filter((item) => item.id !== effectId));
      }, 1050);

      if (autoStarOnRoutine) {
        const targetStudent = students.find((s) => s.id === studentId);
        if (targetStudent) {
          const newPts = targetStudent.points + 1;
          setStudents((prev) =>
            prev.map((s) => (s.id === studentId ? { ...s, points: newPts } : s))
          );
          setSelectedStudent((prev) => (prev && prev.id === studentId ? { ...prev, points: newPts } : prev));
          await supabase.from("students").update({ points: newPts }).eq("id", studentId);
        }
      }
    } else {
      sound.playTakeStar();
    }
  };

  // 8.4 บันทึกผลการประเมินนักเรียน (อ่านคิดเขียน, คุณลักษณะ 8 ข้อ, สมรรถนะ 5 ด้าน, เช็คงาน, สุขภาพ, ฯลฯ)
  const handleUpdateAssessment = (studentId: string, category: ClassroomCategoryKey, value: any) => {
    if (!activeClass) return;
    setClassroomAssessments((prev) => {
      const next = {
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [category]: value,
        },
      };
      try {
        localStorage.setItem(`classroom_assessments_${activeClass.id}_${attendanceDate}`, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const handleBulkAssess = (category: ClassroomCategoryKey, value: any) => {
    if (!activeClass) return;
    setClassroomAssessments((prev) => {
      const next = { ...prev };
      students.forEach((st) => {
        next[st.id] = {
          ...(next[st.id] || {}),
          [category]: value,
        };
      });
      try {
        localStorage.setItem(`classroom_assessments_${activeClass.id}_${attendanceDate}`, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const handleResetAssessments = (category: ClassroomCategoryKey) => {
    if (!activeClass) return;
    setClassroomAssessments((prev) => {
      const next = { ...prev };
      students.forEach((st) => {
        if (next[st.id]) {
          const copy = { ...next[st.id] };
          delete (copy as any)[category];
          next[st.id] = copy;
        }
      });
      try {
        localStorage.setItem(`classroom_assessments_${activeClass.id}_${attendanceDate}`, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const handleCopyMorningLineSummary = useCallback(async () => {
    const message = legacyAttendanceSummary(students, id => classroomAssessments[id]?.assembly,
      "🌅 สรุปยอดเข้าแถวหน้าเสาธง/โฮมรูม", attendanceDate, [
        `🏫 ชั้นเรียน: ${activeClass?.roomName || "ห้องเรียน"} (${activeClass?.subjectName || "ทั่วไป"})`,
        `👩‍🏫 ครูประจำชั้น: ${profile.displayName || "ครูประจำชั้น"}`,
      ]);
    try {
      await navigator.clipboard.writeText(message);
      sound.playWin();
      showAttendanceNotice("success", "คัดลอกสรุปเข้าแถวจากตารางเดิมแล้ว");
    } catch {
      showAttendanceNotice("error", "คัดลอกไม่ได้ กรุณาตรวจสิทธิ์คลิปบอร์ดของเบราว์เซอร์");
    }
  }, [students, classroomAssessments, attendanceDate, activeClass, profile.displayName]);

  const handleSaveAssessmentDetail = (
    studentId: string,
    overall: AssessmentRating,
    subScores: Record<number, AssessmentRating>
  ) => {
    if (!activeClass) return;
    const cat = detailModalMode;
    const subKey = cat === "character" ? "characterItems" : "competencyItems";
    setClassroomAssessments((prev) => {
      const next = {
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [cat]: overall,
          [subKey]: subScores,
        },
      };
      try {
        localStorage.setItem(`classroom_assessments_${activeClass.id}_${attendanceDate}`, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  // 8.4 เช็กกิจวัตรสำเร็จครบทุกคนในห้องพร้อมกัน
  const handleCompleteRoutineForAll = async (routineKey: RoutineKey) => {
    if (!activeClass || students.length === 0) return;
    const routineConfig = ROUTINE_ITEMS.find((r) => r.key === routineKey);
    if (!routineConfig) return;

    sound.playWin();
    launchConfetti();

    const nextRoutines = { ...dailyRoutines };
    const newlyCompletedStudents: Student[] = [];

    students.forEach((student) => {
      const current = nextRoutines[student.id] || {
        milk: false,
        teeth: false,
        lunch: false,
        saving: false,
        cleaning: false,
      };
      if (!current[routineKey]) {
        newlyCompletedStudents.push(student);
      }
      nextRoutines[student.id] = {
        ...current,
        [routineKey]: true,
      };

      const effectId = Date.now() + Math.random();
      setFloatingStars((prev) => [
        ...prev,
        {
          id: effectId,
          studentId: student.id,
          amount: 1,
          customText: `✓ ${routineConfig.shortLabel}!${autoStarOnRoutine ? " +1 ★" : ""}`,
        },
      ]);
      setTimeout(() => {
        setFloatingStars((prev) => prev.filter((item) => item.id !== effectId));
      }, 1050);
    });

    setDailyRoutines(nextRoutines);
    localStorage.setItem(
      `classroom_routines_${activeClass.id}_${attendanceDate}`,
      JSON.stringify(nextRoutines)
    );

    if (autoStarOnRoutine && newlyCompletedStudents.length > 0) {
      const newlyIds = new Set(newlyCompletedStudents.map((s) => s.id));
      setStudents((prev) =>
        prev.map((s) => (newlyIds.has(s.id) ? { ...s, points: s.points + 1 } : s))
      );
      try {
        await Promise.all(
          newlyCompletedStudents.map((s) =>
            supabase.from("students").update({ points: s.points + 1 }).eq("id", s.id)
          )
        );
      } catch (err) {
        console.error("Error updating bonus points for routine:", err);
      }
    }
  };

  // 9. ลบรายชื่อนักเรียนใน Supabase
  const handleDeleteStudent = async (id: string) => {
    if (confirm("คุณต้องการลบรายชื่อนักเรียนคนนี้ใช่หรือไม่?")) {
      const deletedStudent = students.find((student) => student.id === id);
      setStudents((prev) => prev.filter((student) => student.id !== id));
      setSelectedStudent(null);

      try {
        const { error } = await supabase.from("students").delete().eq("id", id);
        if (error && deletedStudent) {
          setStudents((prev) =>
            [...prev, deletedStudent].sort((first, second) => first.number - second.number)
          );
        }
      } catch {
        if (deletedStudent) {
          setStudents((prev) =>
            [...prev, deletedStudent].sort((first, second) => first.number - second.number)
          );
        }
      }
    }
  };

  /* ═══════════════════════════════════════════════════════════════════════════
     COMPONENT: INTERACTIVE RADIAL ACTION WHEEL (ตรงตามภาพ Classroom OS: UX Redesign)
     ═══════════════════════════════════════════════════════════════════════════ */
  const renderRadialWheelStage = (targetStudent: Student, isModalOverlay: boolean) => {
    const studentRoutines = (roomCtx.roster?.source === "demo" && dailyRoutines[targetStudent.id]) || {
      milk: false,
      teeth: false,
      lunch: false,
      saving: false,
      cleaning: false,
    };
    const isBouncing = bouncingStudentId === targetStudent.id;
    const activeStudentStars = floatingStars.filter((f) => f.studentId === targetStudent.id);
    const currentIndex = students.findIndex((s) => s.id === targetStudent.id);

    const handlePrevStudent = () => {
      if (students.length <= 1) return;
      const nextIdx = (currentIndex - 1 + students.length) % students.length;
      setSelectedStudent(students[nextIdx]);
      setIsCostumeDrawerOpen(false);
      setIsShowSpotlightActive(false);
    };

    const handleNextStudent = () => {
      if (students.length <= 1) return;
      const nextIdx = (currentIndex + 1) % students.length;
      setSelectedStudent(students[nextIdx]);
      setIsCostumeDrawerOpen(false);
      setIsShowSpotlightActive(false);
    };

    return (
      <div
        className="relative flex flex-col items-center justify-center select-none w-full max-w-4xl min-h-[560px] pointer-events-auto"
      >
        {/* แสงประกายดาวนุ่มนวลรอบวงล้อ */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <span className="animate-sparkle absolute left-[15%] top-[18%] text-2xl text-[#FFE600]">✦</span>
          <span className="animate-sparkle absolute right-[15%] top-[16%] text-3xl text-[#FFE600]" style={{ animationDelay: "0.6s" }}>✦</span>
          <span className="animate-sparkle absolute right-[12%] bottom-[20%] text-2xl text-[#FFE600]" style={{ animationDelay: "1.1s" }}>★</span>
          <span className="animate-sparkle absolute left-[20%] bottom-[16%] text-xl text-[#FFE600]" style={{ animationDelay: "1.5s" }}>✦</span>
        </div>

        {/* ปุ่มเลื่อนนักเรียนคนก่อนหน้า (ด้านซ้ายจอ) */}
        {students.length > 1 && (
          <button
            type="button"
            onClick={handlePrevStudent}
            title="นักเรียนคนก่อนหน้า"
            className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-50 grid h-12 w-12 place-items-center rounded-2xl bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] border-[2.5px] border-[#18181B] shadow-[3.5px_3.5px_0px_#18181B] transition-all hover:scale-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-2xl font-black cursor-pointer"
          >
            ‹
          </button>
        )}

        {/* ปุ่มเลื่อนนักเรียนคนถัดไป (ด้านขวาจอ) */}
        {students.length > 1 && (
          <button
            type="button"
            onClick={handleNextStudent}
            title="นักเรียนคนถัดไป"
            className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-50 grid h-12 w-12 place-items-center rounded-2xl bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] border-[2.5px] border-[#18181B] shadow-[3.5px_3.5px_0px_#18181B] transition-all hover:scale-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-2xl font-black cursor-pointer"
          >
            ›
          </button>
        )}

        {/* ปุ่มปิดวงล้อ (มุมขวาบน) */}
        {isModalOverlay && (
          <button
            type="button"
            onClick={() => {
              setSelectedStudent(null);
              setIsAttendanceFanOpen(false);
              setIsStarFanOpen(false);
              setIsCostumeDrawerOpen(false);
              setIsShowSpotlightActive(false);
            }}
            title="ปิดวงล้อ"
            className="fixed top-4 sm:top-6 right-4 sm:right-6 z-50 grid h-11 w-11 place-items-center rounded-2xl bg-white hover:bg-[#F87171] hover:text-white text-[#18181B] border-[2.5px] border-[#18181B] shadow-[3px_3px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-base font-black cursor-pointer"
          >
            ✕
          </button>
        )}

        {/* ป้าย Spotlight เมื่อกดปุ่ม "โชว์!" */}
        {isShowSpotlightActive && (
          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: -12 }}
            animate={{ scale: [1, 1.02, 1], opacity: 1, y: 0 }}
            transition={{
              scale: { repeat: Infinity, duration: 2.4, ease: "easeInOut" },
              duration: 0.35,
              ease: "easeOut",
            }}
            className="relative z-30 mb-2 rounded-[1.5rem] border-[2.5px] border-[#18181B] bg-[#FFE600] px-6 py-2.5 text-sm font-black text-[#18181B] shadow-[4px_4px_0px_#18181B]"
          >
            🎙️ ช่วงเวลาโชว์คนเก่ง: ขอเสียงปรบมือให้ &ldquo;{targetStudent.name}&rdquo; หน่อย{profile.politeParticle}! 👏✨
          </motion.div>
        )}

        {/* ─── โซนกลาง: วงล้อรัศมี (Radial Action Wheel) ─── */}
        <div className="relative my-4 flex h-[490px] w-full max-w-[860px] items-center justify-center sm:h-[520px]">
          {/* เส้นวงโคจรเชื่อมต่อรอบวงล้อ (Dashed Orbit Ring) */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-[448px] h-[400px] rounded-full border-[3px] border-dashed border-[#18181B]/20 -mt-2" />
          </div>

          {/* 1. แผงตัวเลือกเช็คชื่อแนวโค้งด้านซ้าย */}
          {isAttendanceFanOpen && (
            <div className="animate-pop-bounce absolute left-1 sm:left-6 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2 rounded-[2rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-3.5 shadow-[4px_4px_0px_#18181B]">
              <button
                type="button"
                onClick={() => setIsAttendanceFanOpen(false)}
                title="ปิดแถบเช็คชื่อ"
                className="grid h-9 w-9 place-items-center rounded-full border-[2px] border-[#18181B] bg-white hover:bg-[#F87171] hover:text-white text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-sm font-black cursor-pointer"
              >
                ✕
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleUpdateAttendanceForDate(targetStudent.id, "absent");
                  setFloatingBadge({ studentId: targetStudent.id, text: "✕ ขาดเรียน" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                  setIsAttendanceFanOpen(false);
                }}
                className={`w-28 rounded-xl border-[2px] border-[#18181B] py-2 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer ${
                  targetStudent.attendanceStatus === "absent"
                    ? "bg-[#DC2626] ring-2 ring-[#18181B]"
                    : "bg-[#F87171] hover:bg-[#DC2626]"
                }`}
              >
                ขาดเรียน
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleUpdateAttendanceForDate(targetStudent.id, "leave", "ลากิจ");
                  setFloatingBadge({ studentId: targetStudent.id, text: "○ ลากิจ" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                  setIsAttendanceFanOpen(false);
                }}
                className={`w-28 rounded-xl border-[2px] border-[#18181B] py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer ${
                  targetStudent.attendanceStatus === "leave" && leaveSubTypes[targetStudent.id] === "ลากิจ"
                    ? "bg-[#EA580C] text-white ring-2 ring-[#18181B]"
                    : "bg-[#FB923C] hover:bg-[#F97316]"
                }`}
              >
                ลากิจ
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleUpdateAttendanceForDate(targetStudent.id, "leave", "ลาป่วย");
                  setFloatingBadge({ studentId: targetStudent.id, text: "○ ลาป่วย" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                  setIsAttendanceFanOpen(false);
                }}
                className={`w-28 rounded-xl border-[2px] border-[#18181B] py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer ${
                  targetStudent.attendanceStatus === "leave" && leaveSubTypes[targetStudent.id] !== "ลากิจ"
                    ? "bg-[#0284C7] text-white ring-2 ring-[#18181B]"
                    : "bg-[#38BDF8] hover:bg-[#0EA5E9]"
                }`}
              >
                ลาป่วย
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleUpdateAttendanceForDate(targetStudent.id, "late");
                  setFloatingBadge({ studentId: targetStudent.id, text: "△ มาสาย" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                  setIsAttendanceFanOpen(false);
                }}
                className={`w-28 rounded-xl border-[2px] border-[#18181B] py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer ${
                  targetStudent.attendanceStatus === "late"
                    ? "bg-[#CA8A04] ring-2 ring-[#18181B]"
                    : "bg-[#FFE600] hover:bg-[#FACC15]"
                }`}
              >
                สาย
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleUpdateAttendanceForDate(targetStudent.id, "present");
                  setFloatingBadge({ studentId: targetStudent.id, text: "✓ มาเรียน" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                  setIsAttendanceFanOpen(false);
                }}
                className={`w-28 rounded-xl border-[2px] border-[#18181B] py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer ${
                  targetStudent.attendanceStatus === "present"
                    ? "bg-[#16A34A] text-white ring-2 ring-[#18181B]"
                    : "bg-[#68CE9E] hover:bg-[#56BA8C]"
                }`}
              >
                มาเรียน
              </button>
            </div>
          )}

          {/* 2. แผงตัวเลือกดาวด้านขวา (+1 ดาว / ลด 1 ดาว) */}
          {STARS_ENABLED && isStarFanOpen && (
            <div className="animate-pop-bounce absolute right-1 sm:right-6 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2.5 rounded-[2rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-3.5 shadow-[4px_4px_0px_#18181B]">
              <button
                type="button"
                onClick={() => setIsStarFanOpen(false)}
                title="ปิดแถบดาว"
                className="grid h-9 w-9 place-items-center rounded-full border-[2px] border-[#18181B] bg-white hover:bg-[#F87171] hover:text-white text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-sm font-black cursor-pointer"
              >
                ✕
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleAddPoints(targetStudent.id, 1);
                  sound.playStarChime();
                  setFloatingBadge({ studentId: targetStudent.id, text: "★ +1" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                }}
                className="flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FFD700] px-4 py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
              >
                <span className="text-sm font-black">★</span>
                <span>+1 ดาว</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleAddPoints(targetStudent.id, -1);
                  sound.playPop();
                  setFloatingBadge({ studentId: targetStudent.id, text: "★ -1" });
                  setTimeout(() => setFloatingBadge(null), 1500);
                }}
                className="flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-slate-100 px-4 py-2 text-xs font-black text-rose-600 shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
              >
                <span className="text-sm font-black">★</span>
                <span>ลด 1 ดาว</span>
              </button>
            </div>
          )}

          {/* 3. ปุ่มวงล้อรัศมีทั้ง 7 ปุ่มรอบตัวนักเรียน */}
          {RADIAL_WHEEL_NODES.filter((node) => STARS_ENABLED || node.id !== "star").map((node, index) => {
            const rad = (node.angleDeg * Math.PI) / 180;
            const radiusX = 224;
            const radiusY = 200;
            const offsetX = Math.cos(rad) * radiusX;
            const offsetY = -Math.sin(rad) * radiusY + 36;

            const isRoutineDone =
              node.id === "milk"
                ? studentRoutines.milk
                : node.id === "teeth"
                ? studentRoutines.teeth
                : node.id === "lunch"
                ? studentRoutines.lunch
                : false;

            const handleRadialClick = () => {
              setBouncingStudentId(targetStudent.id);
              setTimeout(() => setBouncingStudentId(null), 750);

              if (node.id === "attendance") {
                sound.playTick();
                setIsAttendanceFanOpen((prev) => !prev);
                setIsStarFanOpen(false);
              } else if (node.id === "star") {
                sound.playTick();
                setIsStarFanOpen((prev) => !prev);
                setIsAttendanceFanOpen(false);
              } else if (node.id === "milk" || node.id === "teeth" || node.id === "lunch") {
                void handleToggleRoutine(targetStudent.id, node.id);
              } else if (node.id === "show") {
                sound.playWin();
                launchConfetti();
                setIsShowSpotlightActive((prev) => !prev);
              } else if (node.id === "costume") {
                sound.playTick();
                setIsCostumeDrawerOpen((prev) => !prev);
              }
            };

            return (
              <motion.div
                key={node.id}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 420,
                  damping: 24,
                  delay: index * 0.04,
                }}
                style={{
                  left: `calc(50% + ${offsetX}px)`,
                  top: `calc(50% + ${offsetY}px)`,
                }}
                className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center select-none"
              >
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.12, rotate: [-1, 1, 0] }}
                  whileTap={{ scale: 0.92, y: 2 }}
                  onClick={handleRadialClick}
                  aria-label={node.label}
                  className={`group relative z-10 grid h-16 w-16 place-items-center rounded-full border-[2.5px] border-[#18181B] shadow-[3.5px_3.5px_0px_#18181B] transition-colors cursor-pointer ${node.colorClass}`}
                >
                  <RadialSvgIcon type={node.iconType} className="h-7 w-7 stroke-[2.2]" />

                  {/* เครื่องหมายถูกเมื่อทำกิจวัตรสำเร็จแล้ว */}
                  {isRoutineDone && (
                    <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full border-[2px] border-[#18181B] bg-[#68CE9E] text-xs font-black text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]">
                      ✓
                    </span>
                  )}
                </motion.button>

                {/* ป้ายชื่อแคปซูลใต้ปุ่มกลม */}
                <span className="relative z-30 whitespace-nowrap rounded-full border-[2px] border-[#18181B] bg-[#FFFDF7] px-3 py-0.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] mt-1.5">
                  {node.label}
                </span>
              </motion.div>
            );
          })}

          {/* 4. วงกลมใหญ่ตรงกลาง (Central Medallion + 3D Portrait + เลขที่ + ชื่อนักเรียน) */}
          <div
            className={`relative z-10 mt-8 flex h-52 w-52 sm:h-56 sm:w-56 flex-col items-center justify-center rounded-full border-[3.5px] border-[#18181B] bg-[#FFFDF7] text-[#18181B] shadow-[6px_6px_0px_#18181B] transition-transform duration-300 ${
              isBouncing ? "animate-pop-bounce ring-4 ring-[#FFE600]" : ""
            }`}
          >
            {/* แอนิเมชันป้าย Toast ลอยขึ้นเหนือหัว */}
            {floatingBadge?.studentId === targetStudent.id && (
              <div className="animate-float-up-star pointer-events-none absolute -top-5 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#68CE9E] text-[#18181B] font-black px-4 py-1 text-xs border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B]">
                {floatingBadge.text}
              </div>
            )}

            {activeStudentStars.map((star) => (
              <div
                key={star.id}
                className="animate-float-up-star pointer-events-none absolute -top-6 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FFE600] border-[2px] border-[#18181B] px-4 py-1.5 text-sm font-black text-[#18181B] shadow-[3px_3px_0px_#18181B]"
              >
                {star.customText ?? (star.amount > 0 ? `+${star.amount} ★` : `${star.amount} ★`)}
              </div>
            ))}

            <div className="relative group/center-avatar">
              <PixarAvatar
                avatar={targetStudent.avatar}
                studentNumber={targetStudent.number}
                name={targetStudent.name}
                photo={targetStudent.photo}
                className="h-32 w-32 sm:h-36 sm:w-36"
                isBouncing={isBouncing}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoTargetStudentId(targetStudent.id);
                  setIsPhotoModalOpen(true);
                }}
                title="ถ่ายรูป / เปลี่ยนรูปนักเรียน"
                className="absolute bottom-1 right-1 grid h-8 w-8 place-items-center rounded-full bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all hover:scale-110 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
              >
                <Camera className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {/* ป้ายเลขที่และชื่อนักเรียน */}
            <div className="mt-1 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#FFE600] text-xs font-black text-[#18181B] border border-[#18181B]">
                {targetStudent.number}
              </span>
              <span className="max-w-[130px] truncate text-base font-black text-[#18181B] sm:text-lg">
                {targetStudent.name}
              </span>
            </div>
          </div>
        </div>

        {/* ─── 5. แคปซูลแสดงสถานะด้านล่างวงกลม (Bottom Status Pill Bar) ─── */}
        <div className="relative z-20 mt-3 flex items-center gap-2 sm:gap-3 rounded-full border-[2.5px] border-[#18181B] bg-[#FFFDF7] px-5 py-2.5 shadow-[4px_4px_0px_#18181B]">
          {/* ดาวสะสม (ปิดเมื่อ STARS_ENABLED=false) */}
          {STARS_ENABLED && (
          <button
            type="button"
            onClick={() => setIsStarFanOpen((prev) => !prev)}
            title="คลิกเพื่อเปิดเมนูดาว"
            className="flex items-center gap-1.5 rounded-full border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FFD700] px-3 py-1 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
          >
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[#18181B] border border-[#18181B]">
              <RadialSvgIcon type="star" className="h-3.5 w-3.5 fill-[#18181B]" />
            </span>
            <span>{targetStudent.points}</span>
          </button>
          )}

          {/* สถานะเช็คชื่อ */}
          <button
            type="button"
            onClick={() => setIsAttendanceFanOpen((prev) => !prev)}
            title="สถานะการมาเรียน"
            className={`grid h-8 w-8 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] transition active:scale-95 cursor-pointer ${
              targetStudent.attendanceStatus === "present"
                ? "bg-[#68CE9E] text-[#18181B]"
                : targetStudent.attendanceStatus === "absent"
                ? "bg-[#F87171] text-white"
                : targetStudent.attendanceStatus === "late"
                ? "bg-[#FFE600] text-[#18181B]"
                : targetStudent.attendanceStatus === "leave"
                ? "bg-[#38BDF8] text-[#18181B]"
                : "bg-white text-[#18181B]/40"
            }`}
          >
            <RadialSvgIcon type="check" className="h-4 w-4 stroke-[2.5]" />
          </button>

          {/* สถานะดื่มนม */}
          <button
            type="button"
            onClick={() => void handleToggleRoutine(targetStudent.id, "milk")}
            title="ดื่มนมโรงเรียน"
            className={`grid h-8 w-8 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] transition active:scale-95 cursor-pointer ${
              studentRoutines.milk
                ? "bg-[#38BDF8] text-[#18181B]"
                : "bg-white text-[#18181B]/40 hover:text-sky-600"
            }`}
          >
            <RadialSvgIcon type="milk" className="h-4 w-4 stroke-[2.2]" />
          </button>

          {/* สถานะแปรงฟัน */}
          <button
            type="button"
            onClick={() => void handleToggleRoutine(targetStudent.id, "teeth")}
            title="แปรงฟันหลังอาหาร"
            className={`grid h-8 w-8 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] transition active:scale-95 cursor-pointer ${
              studentRoutines.teeth
                ? "bg-[#2DD4BF] text-[#18181B]"
                : "bg-white text-[#18181B]/40 hover:text-teal-600"
            }`}
          >
            <RadialSvgIcon type="teeth" className="h-4 w-4 stroke-[2.2]" />
          </button>

          {/* สถานะอาหารกลางวัน */}
          <button
            type="button"
            onClick={() => void handleToggleRoutine(targetStudent.id, "lunch")}
            title="อาหารกลางวัน"
            className={`grid h-8 w-8 place-items-center rounded-full border-[2px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] transition active:scale-95 cursor-pointer ${
              studentRoutines.lunch
                ? "bg-[#FB923C] text-[#18181B]"
                : "bg-white text-[#18181B]/40 hover:text-orange-600"
            }`}
          >
            <RadialSvgIcon type="lunch" className="h-4 w-4 stroke-[2.2]" />
          </button>
        </div>

        {/* ลิ้นชักเลือกเปลี่ยนชุดและท่าทางตัวละคร (เมื่อกดปุ่ม "เปลี่ยนตัวละคร") */}
        {isCostumeDrawerOpen && (
          <div className="animate-pop-bounce relative z-30 mt-4 w-full max-w-xl rounded-[2rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-4 text-[#18181B] shadow-[5px_5px_0px_#18181B]">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-black text-[#18181B] flex items-center gap-1.5">
                <span>👕</span>
                <span>เลือกชุดและท่าทางตัวละครของ {targetStudent.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setIsCostumeDrawerOpen(false)}
                className="rounded-xl border-[1.5px] border-[#18181B] bg-white hover:bg-[#F87171] hover:text-white px-2.5 py-1 text-xs font-black text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] transition cursor-pointer"
              >
                ✕ ปิด
              </button>
            </div>

            {/* แถบสลับหมวดหมู่ตัวละคร */}
            <div className="mb-3 flex gap-1 rounded-2xl bg-slate-100 p-1 text-xs font-black">
              <button
                type="button"
                onClick={() => setCostumeTab("quick")}
                className={`flex-1 rounded-xl py-1.5 text-center transition ${
                  costumeTab === "quick"
                    ? "bg-white text-violet-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                ⭐ ยอดนิยม (8 แบบ)
              </button>
              <button
                type="button"
                onClick={() => setCostumeTab("boys")}
                className={`flex-1 rounded-xl py-1.5 text-center transition ${
                  costumeTab === "boys"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                👦 เด็กชาย (12 ท่า)
              </button>
              <button
                type="button"
                onClick={() => setCostumeTab("girls")}
                className={`flex-1 rounded-xl py-1.5 text-center transition ${
                  costumeTab === "girls"
                    ? "bg-white text-pink-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                👧 เด็กหญิง (12 ท่า)
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto pr-1">
              {costumeTab === "quick" && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-4">
                  {CHARACTER_PRESETS.map((preset) => {
                    const currentModel = getStudent3DModel({
                      number: targetStudent.number,
                      avatar: targetStudent.avatar,
                      name: targetStudent.name,
                    });
                    const presetModel = getStudent3DModel({
                      avatar: preset.id,
                      number: preset.index,
                      name: preset.label,
                    });
                    const isSelected =
                      targetStudent.avatar === preset.id || currentModel.src === presetModel.src;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => void handleChangeCharacterPreset(targetStudent.id, preset.id)}
                        className={`group relative flex flex-col items-center rounded-2xl border-2 p-2 transition hover:scale-105 active:scale-95 ${
                          isSelected
                            ? "border-violet-600 bg-violet-50 shadow-md ring-2 ring-violet-300"
                            : "border-slate-200 bg-white hover:border-violet-300"
                        }`}
                      >
                        <ChibiStudentPortrait
                          avatar={preset.id}
                          studentNumber={preset.index}
                          name={preset.label}
                          className="h-12 w-12 sm:h-14 sm:w-14"
                        />
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-slate-700">
                          {preset.label.split(" ")[0]}
                        </span>
                        {isSelected && (
                          <span className="mt-0.5 rounded-full bg-violet-600 px-1.5 py-0.2 text-[9px] font-black text-white shadow-xs">
                            ✓ กำลังใช้
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {costumeTab === "boys" && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-4">
                  {ALL_BOY_PRESETS.map((item) => {
                    const currentModel = getStudent3DModel({
                      number: targetStudent.number,
                      avatar: targetStudent.avatar,
                      name: targetStudent.name,
                    });
                    const itemModel = getStudent3DModel({
                      avatar: item.id,
                      number: item.index,
                      name: "ด.ช. นักเรียน",
                    });
                    const isSelected =
                      targetStudent.avatar === item.id || currentModel.src === itemModel.src;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handleChangeCharacterPreset(targetStudent.id, item.id)}
                        className={`group relative flex flex-col items-center rounded-2xl border-2 p-2 transition hover:scale-105 active:scale-95 ${
                          isSelected
                            ? "border-blue-600 bg-blue-50 shadow-md ring-2 ring-blue-300"
                            : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <ChibiStudentPortrait
                          avatar={item.id}
                          studentNumber={item.index}
                          name="ด.ช. นักเรียน"
                          className="h-12 w-12 sm:h-14 sm:w-14"
                        />
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-slate-700">
                          {item.label}
                        </span>
                        {isSelected && (
                          <span className="mt-0.5 rounded-full bg-blue-600 px-1.5 py-0.2 text-[9px] font-black text-white shadow-xs">
                            ✓ กำลังใช้
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {costumeTab === "girls" && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-4">
                  {ALL_GIRL_PRESETS.map((item) => {
                    const currentModel = getStudent3DModel({
                      number: targetStudent.number,
                      avatar: targetStudent.avatar,
                      name: targetStudent.name,
                    });
                    const itemModel = getStudent3DModel({
                      avatar: item.id,
                      number: item.index,
                      name: "ด.ญ. นักเรียน",
                    });
                    const isSelected =
                      targetStudent.avatar === item.id || currentModel.src === itemModel.src;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handleChangeCharacterPreset(targetStudent.id, item.id)}
                        className={`group relative flex flex-col items-center rounded-2xl border-2 p-2 transition hover:scale-105 active:scale-95 ${
                          isSelected
                            ? "border-pink-600 bg-pink-50 shadow-md ring-2 ring-pink-300"
                            : "border-slate-200 bg-white hover:border-pink-300"
                        }`}
                      >
                        <ChibiStudentPortrait
                          avatar={item.id}
                          studentNumber={item.index}
                          name="ด.ญ. นักเรียน"
                          className="h-12 w-12 sm:h-14 sm:w-14"
                        />
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-slate-700">
                          {item.label}
                        </span>
                        {isSelected && (
                          <span className="mt-0.5 rounded-full bg-pink-600 px-1.5 py-0.2 text-[9px] font-black text-white shadow-xs">
                            ✓ กำลังใช้
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const thaiDateFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("th-TH", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date());
    } catch {
      return "วันเสาร์ที่ 18 ม.ค. 2568";
    }
  }, []);

  const pairedDeskColumns = useMemo(() => {
    const pairs: (Student | null)[][] = [];
    for (let i = 0; i < filteredAndSortedStudents.length; i += 2) {
      pairs.push([filteredAndSortedStudents[i], filteredAndSortedStudents[i + 1] ?? null]);
    }
    const perCol = Math.ceil(pairs.length / 3);
    return [
      pairs.slice(0, perCol),
      pairs.slice(perCol, perCol * 2),
      pairs.slice(perCol * 2),
    ];
  }, [filteredAndSortedStudents]);



  const renderStudentDeskCard = (student: Student) => {
    const isSleeping = isNapMode && !awakeStudentIds[student.id];
    const isAwake = isNapMode && awakeStudentIds[student.id];
    const isBouncing = bouncingStudentId === student.id;
    const activeStudentStars = floatingStars.filter((f) => f.studentId === student.id);

    return (
      <StudentDeskCard3D
        key={student.id}
        student={student}
        isSleeping={isSleeping}
        isAwake={isAwake}
        isBouncing={isBouncing}
        floatingBadge={floatingBadge}
        activeStudentStars={activeStudentStars}
        onClick={() => {
          if (isNapMode && isSleeping) {
            setAwakeStudentIds((prev) => ({ ...prev, [student.id]: true }));
            sound.playStarChime();
            setFloatingBadge({ studentId: student.id, text: "ตื่นแล้ว!" });
            setTimeout(() => setFloatingBadge(null), 1500);
          } else {
            sound.playTick();
            setBouncingStudentId(student.id);
            setTimeout(() => setBouncingStudentId(null), 400);
            setSelectedStudent(student);
            setIsRadialWheelModalOpen(false);
            setIsAttendanceFanOpen(false);
            setIsStarFanOpen(false);
            setIsCostumeDrawerOpen(false);
          }
        }}
        onAddPoint={(studentId, amount) => {
          void handleAddPoints(studentId, amount);
        }}
        onSnapPhoto={(st) => {
          setPhotoTargetStudentId(st.id);
          setIsPhotoModalOpen(true);
        }}
        onChangeMascotClick={(st) => {
          setSelectedStudent(st);
          setIsStudentMascotModalOpen(true);
        }}
      />
    );
  };

  const verifiedClass = roomCtx.roster?.source === "supabase" && roomCtx.selection.status === "selected" && roomCtx.selection.room.id === activeClass?.id;
  function changeClassroomDate(date: string) {
    setAttendanceDate(date);
    const url = new URL(window.location.href);
    url.searchParams.set("date", date);
    window.history.replaceState(window.history.state, "", url);
  }
  function openDailyCategory(category: ClassroomCategoryKey) {
    const activity = dailyActivities[category];
    if (!activeClass || !verifiedClass || !activity) return false;
    if (isThaiDate(attendanceDate)) router.push(dailyEntryHref(activeClass.id, attendanceDate, activity));
    else {
      setActiveCategory(category);
      setViewMode("table");
    }
    return true;
  }

  function selectClassroomCategory(category: ClassroomCategoryKey) {
    if (!openDailyCategory(category)) setActiveCategory(category);
  }

  // PHASE-1: เปลี่ยนมุมมอง (ตาราง/ผังห้อง/โหมดฉาย + มุมมองเดิม) — โหมดฉายไม่เขียนลง URL
  function changeViewMode(mode: ClassroomViewMode) {
    if (mode !== "projector" && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("view", mode);
      window.history.replaceState(window.history.state, "", url.toString());
    }
    setViewMode(mode);
  }

  // PHASE-1: เลือกบันทึกจากแผงเครื่องมือ (ตรรกะเดียวกับแถบหมวดเดิม: บันทึกประจำวัน → หน้า daily, อื่น ๆ → ตาราง)
  function selectRecordCategory(cat: ClassroomCategoryKey) {
    if (openDailyCategory(cat)) return;
    setActiveCategory(cat);
    changeViewMode(cat === "overview" ? "seating" : "table");
  }

  function selectRoomFromHeader(roomId: string) {
    const cls = classes.find((c) => c.id === roomId);
    if (!cls || cls.id === activeClass?.id) return;
    setSelectedStudent(null);
    setActiveClass(cls);
    roomCtx.select(cls.id);
    if (!cls.isHomeroom && activeCategory === "assembly") setActiveCategory("attendance");
  }

  return (
    <div className={`min-h-screen bg-[var(--wc-paper)] text-[var(--wc-text-primary)] ${activeClass ? "pb-32" : "p-4 pb-28 sm:p-6 lg:p-8"}`}>
      <div className="mx-auto max-w-[1440px]">
        {!activeClass ? (
          /* ═══════════════════════════════════════════════════════════════════════
             มุมมองเลือกห้องเรียน (Classroom Studio Lobby)
             ═══════════════════════════════════════════════════════════════════════ */
          <div className="space-y-6">
            <ClassroomLobby
              classes={classes}
              notice={{
                message: describeRoomSelection(roomNotice),
                status: roomNotice.status,
                candidateSource: roomNotice.status === "forbidden" ? roomNotice.candidate.source : undefined,
              }}
              isDemo={roomCtx.roster?.source === "demo"}
              addDisabled={roomNotice.status === "loading" || roomNotice.status === "unauthenticated" || roomNotice.status === "error"}
              activeLesson={activeLesson}
              onReload={roomCtx.reload}
              onEnterRoom={(cls) => {
                setActiveClass(cls);
                roomCtx.select(cls.id);
                if (!cls.isHomeroom && activeCategory === "assembly") {
                  setActiveCategory("attendance");
                }
              }}
              onEditRoom={(cls) => {
                setEditingClass(cls);
                setEditRoomName(cls.roomName);
                setEditSubjectName(cls.subjectName);
                setEditBuildingRoom(cls.buildingRoom || "");
                setEditIsHomeroom(Boolean(cls.isHomeroom));
              }}
              onDeleteRoom={(cls, e) => handleDeleteClass(cls.id, cls.roomName, e)}
              onAddRoom={(homeroom) => handleOpenAddClassModal(homeroom)}
              onOpenSchedule={() => {
                sound.playPop();
                setIsWeeklyScheduleModalOpen(true);
              }}
              onFinishLesson={handleFinishActiveLesson}
            />

            {isOpenAddClassModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                <div role="dialog" aria-modal="true" aria-labelledby="add-class-title" className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8">
                  <p className="mb-1 text-xs font-black uppercase tracking-wider text-emerald-700">New Classroom</p>
                  <h2 id="add-class-title" className="mb-6 text-xl font-black text-slate-900">เพิ่มห้องเรียนและวิชาที่สอน</h2>
                  <form onSubmit={handleAddClass} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">ชื่อห้องเรียน / ระดับชั้น</label>
                      <input
                        type="text"
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        placeholder="เช่น ป.3/1 หรือ ม.1/2"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">ชื่อวิชาที่สอน</label>
                      <input
                        type="text"
                        value={newSubjectName}
                        onChange={(e) => setNewSubjectName(e.target.value)}
                        placeholder="เช่น ภาษาไทย, คณิตศาสตร์, วิทยาศาสตร์"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">สถานที่ / ห้องปฏิบัติการ (ถ้ามี)</label>
                      <input
                        type="text"
                        value={newBuildingRoom}
                        onChange={(e) => setNewBuildingRoom(e.target.value)}
                        placeholder="เช่น ห้อง 214 อาคาร 2 หรือ แล็บวิทย์ 1"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                      />
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsHomeroom}
                          onChange={(e) => setNewIsHomeroom(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                            🏠 กำหนดเป็นห้องประจำชั้น (Homeroom)
                          </span>
                          <p className="mt-0.5 text-[11px] text-amber-800/80">
                            เปิดโหมดเช็คชื่อแถวเช้า กิจวัตรนม แปรงฟัน และประเมิน ปพ.5 สำหรับห้องนี้
                          </p>
                        </div>
                      </label>
                    </div>
                    {addClassError && (
                      <p role="alert" data-add-class-error className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                        {addClassError}
                      </p>
                    )}
                    <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                      <button
                        type="button"
                        onClick={() => {
                          setAddClassError(null);
                          setIsOpenAddClassModal(false);
                        }}
                        className="rounded-xl px-4 py-2.5 font-bold text-slate-600 transition hover:bg-slate-100"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        disabled={isAddingClass}
                        className="rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                      >
                        {isAddingClass ? "กำลังบันทึก…" : "บันทึกห้องเรียน"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {editingClass && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                <div role="dialog" aria-modal="true" aria-labelledby="edit-class-title" className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8">
                  <p className="mb-1 text-xs font-black uppercase tracking-wider text-amber-700">Edit Classroom</p>
                  <h2 id="edit-class-title" className="mb-6 text-xl font-black text-slate-900">แก้ไขข้อมูลห้องเรียนและวิชา</h2>
                  <form onSubmit={handleEditClass} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">ชื่อห้องเรียน / ระดับชั้น</label>
                      <input
                        type="text"
                        value={editRoomName}
                        onChange={(e) => setEditRoomName(e.target.value)}
                        placeholder="เช่น ป.3/1 หรือ ม.1/2"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">ชื่อวิชาที่สอน</label>
                      <input
                        type="text"
                        value={editSubjectName}
                        onChange={(e) => setEditSubjectName(e.target.value)}
                        placeholder="เช่น ภาษาไทย, คณิตศาสตร์, วิทยาศาสตร์"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">สถานที่ / ห้องปฏิบัติการ</label>
                      <input
                        type="text"
                        value={editBuildingRoom}
                        onChange={(e) => setEditBuildingRoom(e.target.value)}
                        placeholder="เช่น ห้อง 214 อาคาร 2 หรือ แล็บวิทย์ 1"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10"
                      />
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editIsHomeroom}
                          onChange={(e) => setEditIsHomeroom(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                            🏠 กำหนดเป็นห้องประจำชั้น (Homeroom)
                          </span>
                          <p className="mt-0.5 text-[11px] text-amber-800/80">
                            เปิดโหมดเช็คชื่อแถวเช้า กิจวัตรนม แปรงฟัน และประเมิน ปพ.5 สำหรับห้องนี้
                          </p>
                        </div>
                      </label>
                    </div>
                    <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                      <button
                        type="button"
                        onClick={() => setEditingClass(null)}
                        className="rounded-xl px-4 py-2.5 font-bold text-slate-600 transition hover:bg-slate-100"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-amber-500 px-6 py-2.5 font-black text-white shadow-md transition hover:bg-amber-600"
                      >
                        บันทึกการแก้ไข
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ═══════════════════════════════════════════════════════════════════════
             TEACHER HUB STANDALONE CLASSROOM OS (Interactive Classroom Studio)
             ═══════════════════════════════════════════════════════════════════════ */
          <div className="min-h-screen select-none text-[var(--wc-text-primary)] flex flex-col">
            {/* Copied Link Toast */}
            {copiedLinkNotice && (
              <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900/90 text-white font-black px-4 py-2 text-xs shadow-xl backdrop-blur-md animate-pop-bounce">
                ✓ คัดลอกลิงก์ห้องเรียนเรียบร้อยแล้ว
              </div>
            )}

            {/* Real-time Student Self Check-In Banner */}
            {liveCheckInNotice && (
              <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black px-5 py-3 text-sm shadow-2xl border-2 border-emerald-300 backdrop-blur-md animate-pop-bounce flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping shrink-0" />
                <span>{liveCheckInNotice}</span>
              </div>
            )}

            {/* ─── 1. TOP HEADER (Matching Image 3 & 4) ─── */}
            <ClassroomHeader
              isPresentationMode={isPresentationMode}
              onTogglePresentationMode={togglePresentationMode}
              activeCategory={activeCategory}
              onSelectCategory={selectClassroomCategory}
              onCopyMorningLineSummary={handleCopyMorningLineSummary}
              roomName={activeClass.roomName}
              subjectName={activeClass.subjectName}
              roomPin={activeRoomPin}
              onShufflePin={() => handleShuffleRoomPin(activeClass.id)}
              teacherDisplayName={profile.displayName}
              viewMode={viewMode}
              isHomeroom={Boolean(activeClass.isHomeroom)}
              onOpenScheduleModal={() => setIsWeeklyScheduleModalOpen(true)}
              onViewModeChange={changeViewMode}
              rooms={classes.map((c) => ({ id: c.id, label: `${c.roomName} ${c.subjectName}` }))}
              activeRoomId={activeClass.id}
              onSelectRoom={selectRoomFromHeader}
              attendanceDate={attendanceDate}
              onDateChange={changeClassroomDate}
              onBack={() => {
                setActiveClass(null);
                setSelectedStudent(null);
                // B5A: ลืมห้องที่จำไว้ของบัญชีนี้เท่านั้น (คีย์ global เดิมไม่ถูกลบ)
                rememberRoom(roomCtx.userId, null);
                // ล้างห้องใน hook และ URL พร้อมกัน (ไม่ถือเป็นค่าใหม่ที่ต้องโหลด roster ซ้ำ)
                roomCtx.clear();
              }}
              onOpenCsvImport={() => setIsOpenBatchImportModal(true)}
              onOpenDataBackup={() => setIsOpenDataBackupModal(true)}
              onOpenLeaveReview={() => setIsOpenLeaveReviewModal(true)}
              pendingLeaveCount={pendingLeaveCount}
              onOpenAddStudent={() => {
                setStudentActionError(null);
                setIsOpenAddStudentModal(true);
              }}
              showNickname={showNicknameColumn}
              onToggleNickname={() => setShowNicknameColumn((prev) => !prev)}
              onOpenQrModal={() => setIsOpenQrModal(true)}
              onOpenWheelModal={() => {
                setIsOpenCircusWheel(true);
              }}
              onOpenTimeBomb={() => {
                setIsOpenTimeBomb(true);
              }}
              onOpenGiftCards={() => {
                setIsOpenGiftCard(true);
              }}
              onOpenGroupModal={() => {
                setViewMode("teams");
              }}
              onOpenTimerModal={() => {
                setIsCountdownTimerOpen((prev) => !prev);
              }}
              onOpenNoiseMeter={() => {
                setIsOpenNoiseMeter(true);
              }}
              onOpenTeamScoreboard={() => {
                setViewMode("teams");
              }}
              onOpenAwardsModal={STARS_ENABLED ? () => setIsOpenAwardsModal(true) : undefined}
              onOpenActivityHub={() => setIsOpenActivityHub(true)}
              onExportCsv={() => setIsOpenReportModal(true)}
              onExportPdf={() => window.print()}
              onExportP5={() => {
                // B4: ส่งห้องที่เลือกไปสมุดคะแนน (ปลายทางตรวจสิทธิ์ห้องเองผ่าน Roster contract)
                window.location.href = roomScopedHref("/dashboard/gradebook", activeClass?.id);
              }}
              onMarkAllPresent={() => void handleMarkAllPresentForDate()}
              onResetAttendance={() => void handleResetAttendance()}
              onAwardAllStars={STARS_ENABLED ? () => void handleAwardAll() : undefined}
              isAwardingAllStars={awardingRoomScope === pointScope}
              onToggleNapMode={() => {
                setIsNapMode((m) => !m);
                sound.playStarChime();
              }}
              isNapMode={isNapMode}
              onOpenClassSettings={() => {
                setEditRoomName(activeClass.roomName);
                setEditSubjectName(activeClass.subjectName);
                setIsClassSettingsOpen(true);
              }}
              onOpenPhotoStudio={() => {
                setPhotoTargetStudentId(undefined);
                setIsPhotoModalOpen(true);
              }}
            />

            {/* ─── 2. MAIN WORKSPACE (PHASE-1: เนื้อหา + แผงเครื่องมือห้องนี้ด้านขวา) ─── */}
            <div className="flex-1 flex flex-col xl:flex-row gap-4 xl:gap-[18px] px-3 py-4 sm:px-5 lg:px-8 max-w-[1600px] w-full mx-auto items-start">
              {/* Main Content Surface */}
              <main className="flex w-full min-w-0 flex-1 flex-col gap-4">
                {students.length > 0 && viewMode !== "projector" && (
                  <div className="grid grid-cols-4 gap-2 sm:gap-3" data-classroom-summary aria-label="สรุปการเช็คชื่อของวันที่เลือก">
                    {[
                      { label: "มา", value: classStats.presentCount, tone: "text-[var(--wc-success)]", bg: "bg-[var(--wc-success-soft)]" },
                      { label: "สาย", value: classStats.lateCount, tone: "text-[var(--wc-warning)]", bg: "bg-[var(--wc-warning-soft)]" },
                      { label: "ลา", value: classStats.leaveCount, tone: "text-[var(--wc-primary)]", bg: "bg-[var(--wc-primary-wash)]" },
                      { label: "ขาด", value: classStats.absentCount, tone: "text-[var(--wc-danger)]", bg: "bg-[var(--wc-danger-soft)]" },
                    ].map((c) => (
                      <div key={c.label} className={`rounded-xl px-2 py-2 text-center sm:rounded-[20px] sm:border sm:border-[var(--wc-border)] sm:bg-white sm:px-[18px] sm:py-3.5 sm:text-left sm:shadow-[0_4px_16px_rgba(91,74,50,.06)] ${c.bg}`}>
                        <div className="flex flex-col-reverse sm:flex-col">
                          <div className={`text-xs sm:text-[13px] sm:text-[var(--wc-text-secondary)] ${c.tone}`}>{c.label}</div>
                          <div className={`text-xl font-bold tabular-nums sm:text-[28px] font-[family-name:var(--font-prompt)] ${c.tone}`}>{c.value}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {viewMode === "projector" && activeClass && (
                  <ClassroomProjectorView
                    roomName={activeClass.roomName}
                    subjectName={activeClass.subjectName}
                    students={students}
                    isAwarding={awardingRoomScope === pointScope}
                    gamesHref="/dashboard/games"
                    onPickRandom={handlePickRandomStudent}
                    onToggleTimer={() => setIsCountdownTimerOpen((prev) => !prev)}
                    onAwardAll={() => void handleAwardAll()}
                    onExit={() => changeViewMode("table")}
                  />
                )}
                {students.length === 0 ? (
                  <div className="rounded-3xl border-2 border-dashed border-amber-300 bg-white p-12 text-center shadow-sm">
                    <h2 className="text-xl font-black text-slate-800">ยังไม่มีรายชื่อนักเรียนในห้องนี้</h2>
                    <p className="mt-1 text-sm text-slate-500">เพิ่มรายชื่อนักเรียนเพื่อเริ่มใช้งาน</p>
                    <button
                      onClick={() => {
                        setStudentActionError(null);
                        setIsOpenAddStudentModal(true);
                      }}
                      className="mt-4 rounded-full bg-emerald-600 px-6 py-2.5 text-xs font-black text-white shadow-md hover:bg-emerald-500"
                    >
                      + เพิ่มนักเรียนคนแรก
                    </button>
                  </div>
                ) : viewMode === "teams" ? (
                  <ClassroomTeamArena
                    students={students}
                    classroomName={`${activeClass.roomName} ${activeClass.subjectName}`}
                    onSelectStudent={(student) => {
                      setSelectedStudent(student);
                      setIsAttendanceFanOpen(false);
                      setIsStarFanOpen(false);
                      setIsCostumeDrawerOpen(false);
                    }}
                    onAwardTeamPoints={(studentIds, amount) => {
                      studentIds.forEach((id) => void handleAddPoints(id, amount));
                    }}
                    onClose={() => setViewMode("table")}
                  />
                ) : viewMode === "mascot_stage" ? (
                  <ClassroomMascotStageView
                    students={filteredAndSortedStudents.map((s) => ({
                      id: s.id,
                      name: s.name,
                      number: s.number,
                      points: s.points,
                      avatar: s.avatar,
                      photo: s.photo,
                      attendanceStatus: s.attendanceStatus,
                      leaveType: leaveSubTypes[s.id],
                      gender: (s.gender === "female" ? "หญิง" : s.gender === "male" ? "ชาย" : undefined) as "ชาย" | "หญิง" | undefined,
                    }))}
                    roomName={activeClass.roomName}
                    subjectName={activeClass.subjectName}
                    teacherDisplayName={profile.displayName}
                    teacherMascotId={selectedTeacherMascot}
                    onAddPoint={(stId, delta) => void handleAddPoints(stId, delta)}
                    onAwardAllStars={() => handleAwardAll()}
                    isAwardingAllStars={awardingRoomScope === pointScope}
                    onUpdateAttendance={handleUpdateAttendanceForDate}
                    onMarkAllPresent={() => void handleMarkAllPresentForDate()}
                    onResetAttendance={() => void handleResetAttendance()}
                    onOpenAssignments={() => router.push(`/dashboard/assignments?room=${encodeURIComponent(activeClass.id)}`)}
                    onOpenRoutine={category => {
                      if (!openDailyCategory(category)) {
                        setActiveCategory(category);
                        setViewMode("table");
                      }
                    }}
                    onChangeStudentMascot={(studentId, mascotId) => {
                      setStudents((prev) =>
                        prev.map((s) => {
                          if (s.id !== studentId) return s;
                          return { ...s, avatar: mascotId, photo: undefined };
                        })
                      );
                      setSelectedStudent((curr) =>
                        curr && curr.id === studentId ? { ...curr, avatar: mascotId, photo: undefined } : curr
                      );
                      if (activeClass) {
                        try {
                          const key1 = `classroom_mascot_overrides_${activeClass.roomName}`;
                          const existing1 = JSON.parse(localStorage.getItem(key1) || "{}");
                          existing1[studentId] = mascotId;
                          localStorage.setItem(key1, JSON.stringify(existing1));
                        } catch {}
                        if (activeClass.id === "demo-room-1" || studentId.startsWith("demo-")) {
                          saveStoredDemoStudents(
                            students.map((s) =>
                              s.id === studentId ? { ...s, avatar: mascotId, photo: undefined } : s
                            ).map((s) => ({
                              id: s.id,
                              classId: s.classId || activeClass.id,
                              number: s.number,
                              name: s.name,
                              studentCode: s.studentCode,
                              avatar: s.avatar,
                              photo: s.photo,
                              points: s.points,
                              attendanceStatus: s.attendanceStatus ?? null,
                            }))
                          );
                        } else {
                          void supabase.from("students").update({ avatar: mascotId, photo: null }).eq("id", studentId);
                        }
                      }
                    }}
                    onClose={() => setViewMode("grid")}
                  />
                ) : viewMode === "radial_stage" ? (
                  renderRadialWheelStage(selectedStudent ?? students[0], false)
                ) : viewMode === "table" ? (
                  /* ─── TABLE VIEW (Matching Image 3) ─── */
                  <>
                  <ClassroomDailyEntry key={activeClass.id + activeCategory} roomId={activeClass.id} activityId={verifiedClass ? dailyActivities[activeCategory] : undefined} date={attendanceDate}>
                  <ClassroomAttendanceTable
                    activeRoomId={activeClass.id}
                    students={filteredAndSortedStudents}
                    attendanceDate={attendanceDate}
                    onDateChange={changeClassroomDate}
                    activeCategory={activeCategory}
                    showNickname={showNicknameColumn}
                    onUpdateAttendance={(studentId, status, subType) => {
                      if (status) {
                        void handleUpdateAttendanceForDate(studentId, status, subType);
                      } else {
                        void handleUpdateAttendance(studentId, null);
                      }
                    }}
                    onMarkAllPresent={() => void handleMarkAllPresentForDate()}
                    onResetAttendance={() => void handleResetAttendance()}
                    onAwardAllStars={() => void handleAwardAll()}
                    isAwardingAllStars={awardingRoomScope === pointScope}
                    onAddPoint={(studentId, delta) => void handleAddPoints(studentId, delta)}
                    onEditStudent={(st) => {
                      setEditingStudent(st);
                      setEditStudentName(st.name);
                      setEditStudentNumber(st.number);
                      setEditStudentCode(st.studentCode || "");
                    }}
                    onDeleteStudent={(studentId) => {
                      void handleDeleteStudent(studentId);
                    }}
                    dailyRoutines={dailyRoutines}
                    onToggleRoutine={(studentId, routineKey) => void handleToggleRoutine(studentId, routineKey as RoutineKey)}
                    leaveSubTypes={leaveSubTypes}
                    assessments={classroomAssessments}
                    onUpdateAssessment={handleUpdateAssessment}
                    onBulkAssess={handleBulkAssess}
                    onResetAssessments={handleResetAssessments}
                    onOpenDetailModal={(student, mode) => {
                      setDetailModalStudent(student);
                      setDetailModalMode(mode);
                    }}
                    onSelectCategory={selectClassroomCategory}
                    onSnapStudentPhoto={(st) => {
                      setPhotoTargetStudentId(st.id);
                      setIsPhotoModalOpen(true);
                    }}
                    onOpenPhotoStudio={() => {
                      setPhotoTargetStudentId(undefined);
                      setIsPhotoModalOpen(true);
                    }}
                  />
                  </ClassroomDailyEntry>
                  </>
                ) : viewMode === "seating" ? (
                  /* ─── SEATING VIEW ─── */
                  <ClassroomSeatingChart
                    students={filteredAndSortedStudents}
                    classId={activeClass.id}
                    roomName={activeClass.roomName}
                    subjectName={activeClass.subjectName}
                    teacherDisplayName={profile.displayName}
                    teacherMascotId={selectedTeacherMascot}
                    onTeacherChange={handleUpdateTeacherMascot}
                    onChangeStudentMascot={(studentId, mascotId) => {
                      setStudents((prev) =>
                        prev.map((s) => {
                          if (s.id !== studentId) return s;
                          return { ...s, avatar: mascotId, photo: undefined };
                        })
                      );
                      setSelectedStudent((curr) =>
                        curr && curr.id === studentId
                          ? { ...curr, avatar: mascotId, photo: undefined }
                          : curr
                      );
                    }}
                    onSelectStudent={(student) => {
                      setSelectedStudent(student);
                      setIsAttendanceFanOpen(false);
                      setIsStarFanOpen(false);
                    }}
                    leaveSubTypes={leaveSubTypes}
                    getAttendanceStyle={getAttendanceStyle}
                    bouncingStudentId={bouncingStudentId}
                    PixarAvatarComponent={PixarAvatar}
                  />
                ) : (
                  /* ─── GRID MODE: 3D STUDENT DESK CARDS ─── */
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--wc-border)] bg-white p-3.5 shadow-[0_4px_16px_rgba(91,74,50,.06)]">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">
                          การ์ดนักเรียน ({filteredAndSortedStudents.length} คน)
                        </span>
                        <span className="rounded-full bg-[var(--wc-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-success)]">
                          มา {classStats.presentCount}
                        </span>
                        <span className="rounded-full bg-[var(--wc-danger-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-danger)]">
                          ขาด {classStats.absentCount}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleMarkAllPresentForDate()}
                          disabled={batchInView === attendanceTargetKey}
                          className="wc-btn min-h-10 cursor-pointer rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold hover:border-[var(--wc-border-hover)] disabled:cursor-wait disabled:opacity-60"
                        >
                          {batchInView === attendanceTargetKey ? "กำลังบันทึกทั้งห้อง…" : "✓ มาเรียนทุกคน"}
                        </button>
                        {STARS_ENABLED && (
                        <button
                          type="button"
                          onClick={() => void handleAwardAll()}
                          disabled={awardingRoomScope === pointScope}
                          className="wc-btn min-h-10 cursor-pointer rounded-xl bg-[var(--wc-secondary-wash)] px-3.5 text-sm font-semibold text-[var(--wc-secondary)] disabled:cursor-wait disabled:opacity-60"
                        >
                          {awardingRoomScope === pointScope ? "กำลังมอบดาวทั้งห้อง…" : "★ +1 ดาวทั้งห้อง"}
                        </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {filteredAndSortedStudents.map((st) => renderStudentDeskCard(st))}
                    </div>
                  </div>
                )}
              </main>

              <ClassroomToolsPanel
                isHomeroom={Boolean(activeClass.isHomeroom)}
                activeCategory={activeCategory}
                viewMode={viewMode}
                pendingLeaveCount={pendingLeaveCount}
                onSelectCategory={selectRecordCategory}
                onViewModeChange={changeViewMode}
                onOpenQr={() => setIsOpenQrModal(true)}
                onOpenLeaveReview={() => setIsOpenLeaveReviewModal(true)}
                onCopyLineSummary={() => void handleCopyMorningLineSummary()}
                onAddStudent={() => {
                  setStudentActionError(null);
                  setIsOpenAddStudentModal(true);
                }}
                onImportStudents={() => setIsOpenBatchImportModal(true)}
                onOpenPhotoStudio={() => {
                  setPhotoTargetStudentId(undefined);
                  setIsPhotoModalOpen(true);
                }}
                onPickRandom={handlePickRandomStudent}
                onToggleTimer={() => setIsCountdownTimerOpen((prev) => !prev)}
                onOpenActivityHub={() => setIsOpenActivityHub(true)}
                onExportReport={() => setIsOpenReportModal(true)}
                onPrint={() => window.print()}
                onOpenGradebook={() => {
                  window.location.href = roomScopedHref("/dashboard/gradebook", activeClass.id);
                }}
                onOpenClassSettings={() => {
                  setEditRoomName(activeClass.roomName);
                  setEditSubjectName(activeClass.subjectName);
                  setIsClassSettingsOpen(true);
                }}
                onOpenSchedule={() => setIsWeeklyScheduleModalOpen(true)}
                onOpenBackup={() => setIsOpenDataBackupModal(true)}
              />
            </div>

            {/* ─── 3. CUTE BOUNCY STUDENT MODAL (Framer Motion Spring Physics: stiffness 350, damping 22) ─── */}
            <StudentModal
              accessCodeControl={verifiedClass && selectedStudent && activeClass && roomCtx.userId &&
                students.some(s => s.id === selectedStudent.id && s.classId === activeClass.id) ?
                <StudentAccessCode key={JSON.stringify([roomCtx.userId, activeClass.id, selectedStudent.id, activeRoomPin])}
                  roomId={activeClass.id} pin={activeRoomPin} studentId={selectedStudent.id} name={selectedStudent.name} /> : undefined}
              isOpen={Boolean(selectedStudent && !isRadialWheelModalOpen && !isStudentMascotModalOpen)}
              onClose={() => {
                setSelectedStudent(null);
                setIsRadialWheelModalOpen(false);
              }}
              student={
                selectedStudent
                  ? {
                      id: selectedStudent.id,
                      name: selectedStudent.name,
                      no: selectedStudent.number,
                      studentCode: selectedStudent.studentCode,
                      avatar: selectedStudent.avatar,
                      photo: selectedStudent.photo,
                      room: activeClass?.roomName || "ห้องเรียน",
                      points: selectedStudent.points,
                      attendanceStatus: students.find(student => student.id === selectedStudent.id)?.attendanceStatus ?? null,
                    }
                  : null
              }
              onChangeMascot={() => {
                setIsStudentMascotModalOpen(true);
              }}
              onAwardPoints={(studentId, amount) => {
                void handleAddPoints(String(studentId), amount);
              }}
              onUpdateAttendance={(studentId, status) => {
                void handleUpdateAttendanceForDate(String(studentId), status);
              }}
              onToggleRoutine={(studentId, routine) => {
                void handleToggleRoutine(String(studentId), routine);
              }}
              opensDailyEntry={verifiedClass}
              routines={
                selectedStudent && roomCtx.roster?.source === "demo"
                  ? dailyRoutines[selectedStudent.id] || { milk: false, teeth: false, lunch: false }
                  : undefined
              }
              onOpenRadialStage={() => {
                setIsRadialWheelModalOpen(true);
              }}
              onSnapPhoto={(studentId) => {
                setPhotoTargetStudentId(studentId);
                setIsPhotoModalOpen(true);
              }}
              onClearPhoto={(studentId) => {
                setStudents((prev) =>
                  prev.map((s) => (s.id === studentId ? { ...s, photo: undefined } : s))
                );
                setSelectedStudent((curr) =>
                  curr && curr.id === studentId ? { ...curr, photo: undefined } : curr
                );
              }}
            />

            {/* ─── 3.01 MASCOT CHARACTER PICKER MODAL FOR STUDENT ─── */}
            <AnimatePresence>
              {isStudentMascotModalOpen && selectedStudent && (
                <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.9, opacity: 0, y: 20 }}
                    transition={{ type: "spring", stiffness: 400, damping: 28 }}
                    className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl border-4 border-amber-300 p-6 flex flex-col max-h-[90vh] overflow-hidden"
                  >
                    <div className="flex items-center justify-between border-b border-amber-100 pb-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-100 text-xl text-indigo-800">
                          🎭
                        </span>
                        <div>
                          <h3 className="text-lg font-black text-slate-800">
                            เปลี่ยนตัวละครมาสคอต: {selectedStudent.name} (#{selectedStudent.number})
                          </h3>
                          <p className="text-xs font-bold text-slate-500">
                            เลือกลายเส้นมาสคอตที่คุณครูหรือนักเรียนชื่นชอบ
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsStudentMascotModalOpen(false)}
                        className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Notice if student currently has real photo */}
                    {selectedStudent.photo && (
                      <div className="mt-3 flex items-center justify-between rounded-2xl bg-amber-50 border border-amber-200 p-3">
                        <div className="flex items-center gap-2">
                          <img
                            src={selectedStudent.photo}
                            alt=""
                            className="h-9 w-9 rounded-full object-cover border border-amber-300"
                          />
                          <span className="text-xs font-bold text-amber-900">
                            นักเรียนมีรูปภาพจริงอยู่ เมื่อเลือกมาสคอตจะเปลี่ยนเป็นตัวการ์ตูนทันที
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updatedList = students.map((s) => (s.id === selectedStudent.id ? { ...s, photo: undefined } : s));
                            setStudents(updatedList);
                            setSelectedStudent((curr) => (curr ? { ...curr, photo: undefined } : null));
                            if (activeClass) {
                              if (activeClass.id === "demo-room-1" || selectedStudent.id.startsWith("demo-")) {
                                saveStoredDemoStudents(
                                  updatedList.map((s) => ({
                                    id: s.id,
                                    classId: s.classId || activeClass.id,
                                    number: s.number,
                                    name: s.name,
                                    studentCode: s.studentCode,
                                    avatar: s.avatar,
                                    photo: s.photo,
                                    points: s.points,
                                    attendanceStatus: s.attendanceStatus ?? null,
                                  }))
                                );
                              } else {
                                void supabase.from("students").update({ photo: null }).eq("id", selectedStudent.id);
                              }
                            }
                            sound.playPop();
                          }}
                          className="rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black px-3 py-1.5 text-xs shadow-xs transition cursor-pointer whitespace-nowrap"
                        >
                          ✕ นำรูปถ่ายออก
                        </button>
                      </div>
                    )}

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
                            sound.playPop();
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

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 overflow-y-auto p-1 max-h-[52vh]">
                      {MASCOT_CATALOG_OPTIONS.filter(
                        (m) => mascotFilterTab === "all" || m.group === mascotFilterTab
                      ).map((opt) => (
                        <motion.button
                          key={opt.id}
                          type="button"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => {
                            const updatedList = students.map((s) =>
                              s.id === selectedStudent.id
                                ? { ...s, avatar: opt.id, photo: undefined }
                                : s
                            );
                            setStudents(updatedList);
                            setSelectedStudent((curr) =>
                              curr ? { ...curr, avatar: opt.id, photo: undefined } : null
                            );
                            if (typeof window !== "undefined" && activeClass) {
                              try {
                                const key1 = `classroom_mascot_overrides_${activeClass.roomName}`;
                                const key2 = `teacher_hub_mascot_overrides_${activeClass.roomName}`;
                                const existing1 = JSON.parse(localStorage.getItem(key1) || "{}");
                                const existing2 = JSON.parse(localStorage.getItem(key2) || "{}");
                                existing1[selectedStudent.id] = opt.id;
                                existing2[selectedStudent.id] = opt.id;
                                localStorage.setItem(key1, JSON.stringify(existing1));
                                localStorage.setItem(key2, JSON.stringify(existing2));
                              } catch {}

                              if (activeClass.id === "demo-room-1" || selectedStudent.id.startsWith("demo-")) {
                                saveStoredDemoStudents(
                                  updatedList.map((s) => ({
                                    id: s.id,
                                    classId: s.classId || activeClass.id,
                                    number: s.number,
                                    name: s.name,
                                    studentCode: s.studentCode,
                                    avatar: s.avatar,
                                    photo: s.photo,
                                    points: s.points,
                                    attendanceStatus: s.attendanceStatus ?? null,
                                  }))
                                );
                              } else {
                                void supabase.from("students").update({ avatar: opt.id, photo: null }).eq("id", selectedStudent.id);
                              }
                            }
                            sound.playWin();
                            launchConfetti();
                            setIsStudentMascotModalOpen(false);
                          }}
                          className="flex flex-col items-center rounded-2xl p-3 border-2 border-slate-200 hover:border-amber-300 hover:bg-amber-50/50 bg-white transition cursor-pointer text-center relative"
                        >
                          <div className="h-24 w-24 flex items-center justify-center">
                            <MascotSprite id={opt.id} size={90} direction={4} />
                          </div>
                          <span className="mt-2 text-sm font-black text-slate-800">{opt.name}</span>
                          <span className="text-[11px] font-bold text-slate-500">{opt.personality}</span>
                          <span className={`mt-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${opt.badgeBg}`}>
                            {opt.group === "teacher" ? "คุณครู" : opt.group === "boy" ? "นักเรียนชาย" : "นักเรียนหญิง"}
                          </span>
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* ─── 3.0 ASSESSMENT DETAIL MODAL (8 คุณลักษณะอันพึงประสงค์ / 5 สมรรถนะสำคัญ) ─── */}
            <AssessmentDetailModal
              isOpen={Boolean(detailModalStudent)}
              onClose={() => setDetailModalStudent(null)}
              student={detailModalStudent}
              mode={detailModalMode}
              initialSubScores={
                detailModalStudent
                  ? detailModalMode === "character"
                    ? classroomAssessments[detailModalStudent.id]?.characterItems
                    : classroomAssessments[detailModalStudent.id]?.competencyItems
                  : undefined
              }
              initialOverallScore={
                detailModalStudent
                  ? detailModalMode === "character"
                    ? classroomAssessments[detailModalStudent.id]?.character
                    : classroomAssessments[detailModalStudent.id]?.competency
                  : undefined
              }
              onSave={handleSaveAssessmentDetail}
            />

            {/* ─── 3.1 OPTIONAL RADIAL WHEEL STAGE MODAL (เมื่อเลือก 'วงล้อเต็มรูปแบบ') ─── */}
            {selectedStudent && isRadialWheelModalOpen && viewMode !== "radial_stage" && (
              <div
                onClick={() => setIsRadialWheelModalOpen(false)}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-3 backdrop-blur-md select-none"
              >
                <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl flex items-center justify-center">
                  {renderRadialWheelStage(selectedStudent, true)}
                </div>
              </div>
            )}

            {/* ─── 4. GRAND 3D CLAY SPOTLIGHT RANDOM PICKER MODAL (รูปนักเรียนจริง / 3D Mascot) ─── */}
            <SpotlightRandomizerModal
              isOpen={isPickingName || Boolean(pickedStudent)}
              onClose={() => {
                setIsPickingName(false);
                setPickedStudent(null);
              }}
              students={students}
              classroomName={activeClass?.roomName || "ห้องเรียน"}
              onAddPoints={STARS_ENABLED ? (studentId, amount) => void handleAddPoints(studentId, amount) : undefined}
            />

            {/* ─── 5. FLOATING COUNTDOWN TIMER MODAL (frame_068s.jpg) ─── */}
            {isCountdownTimerOpen && (
              <div className="fixed bottom-20 right-4 sm:right-8 z-50 animate-pop-bounce w-80 rounded-3xl bg-white p-5 shadow-2xl border-2 border-amber-300/60 select-none">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">⏱️</span>
                    <span className="text-xs font-black text-slate-800">นาฬิกาจับเวลา</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCountdownTimerOpen(false)}
                    className="grid h-7 w-7 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-black"
                  >
                    ✕
                  </button>
                </div>

                <div className="my-4 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => setTimerSeconds((s) => Math.max(0, s - 10))}
                    className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-lg font-black text-slate-700 active:scale-95 transition"
                  >
                    -
                  </button>
                  <div className={`font-mono text-4xl font-black tabular-nums tracking-wider ${
                    timerSeconds === 0 ? "text-rose-600 animate-pulse" : "text-slate-900"
                  }`}>
                    {formattedTimer}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTimerSeconds((s) => s + 10)}
                    className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-lg font-black text-slate-700 active:scale-95 transition"
                  >
                    +
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4">
                  {[1, 2, 3, 5, 10].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setTimerSeconds(mins * 60);
                        setIsTimerRunning(false);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-black transition ${
                        timerSeconds === mins * 60
                          ? "bg-amber-400 text-amber-950 font-black shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {mins} นาที
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (timerSeconds === 0) setTimerSeconds(60);
                      setIsTimerRunning((r) => !r);
                    }}
                    className={`flex-1 rounded-2xl py-2.5 text-xs font-black text-white shadow-md transition active:scale-95 ${
                      isTimerRunning ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-500"
                    }`}
                  >
                    {isTimerRunning ? "⏸ พักการจับเวลา" : "▶ เริ่มจับเวลา"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTimerRunning(false);
                      setTimerSeconds(60);
                    }}
                    className="rounded-2xl bg-slate-100 hover:bg-slate-200 px-3.5 py-2.5 text-xs font-black text-slate-700 transition"
                  >
                    ↺ รีเซ็ต
                  </button>
                </div>
              </div>
            )}

            {/* ─── 6. CLASSROOM SETTINGS MODAL: EDIT NAME & DELETE ROOM ─── */}
            {isClassSettingsOpen && activeClass && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 select-none">
                <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-[11px] font-black text-amber-600 uppercase tracking-wider">
                        Classroom Settings
                      </span>
                      <h2 className="text-lg font-black text-slate-900">
                        ตั้งค่าห้องเรียน: {activeClass.roomName}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsClassSettingsOpen(false)}
                      className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      setEditingClass(activeClass);
                      handleEditClass(e);
                      setIsClassSettingsOpen(false);
                    }}
                    className="space-y-4 mt-4"
                  >
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        ชื่อห้องเรียน / ระดับชั้น
                      </label>
                      <input
                        type="text"
                        value={editRoomName}
                        onChange={(e) => setEditRoomName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        ชื่อวิชาที่สอน
                      </label>
                      <input
                        type="text"
                        value={editSubjectName}
                        onChange={(e) => setEditSubjectName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                        required
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsClassSettingsOpen(false)}
                        className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-amber-500 hover:bg-amber-600 px-5 py-2 text-xs font-black text-white shadow-sm"
                      >
                        ✓ บันทึกการแก้ไข
                      </button>
                    </div>
                  </form>

                  {/* Danger Zone: Delete Classroom */}
                  <div className="mt-6 pt-4 border-t border-rose-100 bg-rose-50/50 -mx-6 -mb-6 p-6 rounded-b-3xl">
                    <h3 className="text-xs font-black text-rose-800">
                      ⚠️ พื้นที่อันตราย (Danger Zone)
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-1">
                      หากลบห้องเรียนนี้ รายชื่อนักเรียนและข้อมูลการเช็คชื่อทั้งหมดจะถูกลบถาวร
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        setIsClassSettingsOpen(false);
                        handleDeleteClass(activeClass.id, activeClass.roomName, e);
                      }}
                      className="mt-3 flex items-center justify-center gap-1.5 w-full rounded-xl bg-rose-600 hover:bg-rose-700 py-2.5 text-xs font-black text-white shadow-sm transition active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>ลบห้องเรียนนี้</span>
                    </button>
                  </div>
                </div>
              </div>
            )}



            {/* ─── MODALS (REPORT, GROUP, ADD STUDENT, ACTIVITY HUB, QR, GAMIFIED TOOLS, STAMP CARD, AWARDS, TEAM SETTINGS) ─── */}
            {isOpenReportModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6">
                <section role="dialog" aria-modal="true" aria-labelledby="attendance-report-title" className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl sm:p-7">
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                      <div>
                        <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-black text-emerald-800">
                          ATTENDANCE ANALYTICS
                        </span>
                        <h2 id="attendance-report-title" className="mt-1 text-xl font-black text-slate-900">
                          รายงานสถิติการเข้าเรียน ({activeClass.roomName} · {activeClass.subjectName})
                        </h2>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={handleDownloadAttendanceExcel}
                          disabled={!reportReady}
                          className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-4 py-2.5 text-xs font-black text-white shadow-md transition active:scale-95 disabled:opacity-60 sm:text-sm cursor-pointer"
                        >
                          📊 ดาวน์โหลด Excel (.xlsx) แบบฟอร์มทางการ
                        </button>
                        <button
                          onClick={handleDownloadAttendanceReport}
                          disabled={!reportReady}
                          className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-black text-slate-700 shadow-2xs transition active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          ดาวน์โหลด CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsOpenReportModal(false)}
                          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-base font-bold text-slate-500"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 p-4">
                      {([
                        ["daily", "รายวัน"],
                        ["monthly", "สรุปรายเดือน"],
                        ["term", "สรุปรายเทอม"],
                      ] as const).map(([scope, label]) => (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => setReportScope(scope)}
                          aria-pressed={reportScope === scope}
                          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                            reportScope === scope ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {reportScope === "term" && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-sm font-bold">เริ่มวันที่
                          <input type="date" required value={termStartDate} max={termEndDate || undefined}
                            className="rounded-xl border border-slate-300 px-3 py-2" onChange={e => setTermStartDate(e.target.value)} />
                        </label>
                        <label className="grid gap-1 text-sm font-bold">ถึงวันที่
                          <input type="date" required value={termEndDate} min={termStartDate || undefined}
                            className="rounded-xl border border-slate-300 px-3 py-2" onChange={e => setTermEndDate(e.target.value)} />
                        </label>
                      </div>
                    )}
                    {displayedReportError && <p role="alert">{displayedReportError} {reportReadError && !reportDateRange.error && <button type="button" className="underline" onClick={() => setReportRetry(n => n + 1)}>ลองอีกครั้ง</button>}</p>}
                    {!displayedReportError && !reportReady && <p role="status">กำลังโหลดรายงาน…</p>}
                    <div hidden={!reportReady} className="overflow-x-auto rounded-2xl border border-slate-200">
                      <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-extrabold text-slate-500">
                          <tr>
                            <th className="px-4 py-3">เลขที่</th>
                            <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                            <th className="px-4 py-3 text-center">มาเรียน</th>
                            <th className="px-4 py-3 text-center">ขาด</th>
                            <th className="px-4 py-3 text-center">ลา</th>
                            <th className="px-4 py-3 text-center">สาย</th>
                            <th className="px-4 py-3 text-right">ร้อยละการมาเรียน</th>
                            {STARS_ENABLED && <th className="px-4 py-3 text-right">คะแนนดาว</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {attendanceSummaries.map(({ student, present, absent, leave, late, attendanceRate }) => (
                            <tr key={student.id} className="text-slate-700 hover:bg-slate-50/80">
                              <td className="px-4 py-3 font-bold">#{student.number}</td>
                              <td className="px-4 py-3 font-bold text-slate-900">{student.name}</td>
                              <td className="px-4 py-3 text-center font-bold text-emerald-700">{attendanceRate === null ? "—" : present + late}</td>
                              <td className="px-4 py-3 text-center font-bold text-rose-700">{attendanceRate === null ? "—" : absent}</td>
                              <td className="px-4 py-3 text-center font-bold text-sky-700">{attendanceRate === null ? "—" : leave}</td>
                              <td className="px-4 py-3 text-center font-bold text-amber-700">{attendanceRate === null ? "—" : late}</td>
                              <td className="px-4 py-3 text-right font-black">{attendanceRate === null ? "—" : `${attendanceRate.toFixed(1)}%`}</td>
                              {STARS_ENABLED && <td className="px-4 py-3 text-right font-black text-amber-600">★ {student.points}</td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {isOpenGroupModal && (
              <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
                <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8">
                  <div className="mb-5 flex items-start justify-between">
                    <h2 className="text-2xl font-black text-slate-900">สุ่มจัดกลุ่มทำกิจกรรม</h2>
                    <button
                      type="button"
                      onClick={() => setIsOpenGroupModal(false)}
                      className="grid h-10 w-10 place-items-center rounded-xl text-lg text-slate-500 hover:bg-slate-100"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="mb-5 flex flex-wrap items-center gap-2">
                    {[2, 3, 4, 5, 6].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          setGroupCount(count);
                          setStudentGroups([]);
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                          groupCount === count ? "bg-sky-600 text-white" : "border border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {count} กลุ่ม
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleCreateGroups}
                      className="ml-auto rounded-xl bg-sky-600 px-5 py-2 text-xs font-black text-white"
                    >
                      สุ่มจัดกลุ่มทันที
                    </button>
                  </div>
                  {studentGroups.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {studentGroups.map((group, index) => (
                        <section key={index} className="rounded-2xl border-2 border-sky-200 bg-sky-50/60 p-4">
                          <h3 className="mb-2 text-sm font-black text-slate-800">
                            ทีมที่ {index + 1} ({group.length} คน)
                          </h3>
                          <ul className="space-y-1.5">
                            {group.map((student) => (
                              <li key={student.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700">
                                <span className="rounded-full bg-violet-600 px-1.5 py-0.2 text-[10px] font-black text-white">#{student.number}</span>
                                <span className="truncate">{student.name}</span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {isOpenAddStudentModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8">
                  <p className="mb-1 text-xs font-black text-emerald-700">ห้อง {activeClass.roomName} · เลขที่ {students.length + 1}</p>
                  <h2 className="mb-3 text-xl font-black text-slate-900">เพิ่มนักเรียนในวิชา {activeClass.subjectName}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAddStudentModal(false);
                      setIsOpenBatchImportModal(true);
                    }}
                    className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <span>📥 นำเข้าเป็นชุดจาก Excel / สพฐ. (SGS / DMC)</span>
                  </button>

                  <form onSubmit={handleAddStudent} className="space-y-4">
                    {studentActionError && (
                      <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
                        {studentActionError}
                      </p>
                    )}
                    {/* 2-column grid: เลขที่ vs รหัสประจำตัว */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-black text-slate-800">เลขที่ (ลำดับที่นั่ง)</label>
                          <span className="text-[10px] text-slate-400 font-bold">1, 2, 3...</span>
                        </div>
                        <input
                          type="number"
                          min="1"
                          value={newStudentNumber ?? (students.length + 1)}
                          onChange={(e) => setNewStudentNumber(Number(e.target.value))}
                          placeholder={`เช่น ${students.length + 1}`}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                        <p className="mt-1 text-[10px] text-slate-400">เลขที่นั่งในห้อง</p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-black text-slate-800">รหัสประจำตัวนักเรียน</label>
                          <span className="text-[10px] text-emerald-600 font-bold">Student ID</span>
                        </div>
                        <input
                          type="text"
                          value={newStudentCode}
                          onChange={(e) => setNewStudentCode(e.target.value)}
                          placeholder="เช่น 101, 54321, ป.5-01"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-black text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                        <p className="mt-1 text-[10px] text-slate-400">รหัสประจำตัวโรงเรียน</p>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-extrabold text-slate-700">ชื่อ - นามสกุล หรือ ชื่อเล่น</label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="เช่น ด.ช. ศุภกร เจริญดี หรือ มานี"
                        className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-emerald-500"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-extrabold text-slate-700">เลือกตัวละครประจำตัว</label>
                      <div className="grid grid-cols-3 gap-2">
                        {CHARACTER_PRESETS.map((preset, idx) => (
                          <button
                            type="button"
                            key={preset.id}
                            onClick={() => setNewAvatar(preset.id)}
                            className={`flex flex-col items-center rounded-2xl border-2 p-2 transition ${
                              newAvatar === preset.id
                                ? "border-emerald-500 bg-emerald-50 scale-105"
                                : "border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <ChibiStudentPortrait avatar={preset.id} studentNumber={idx + 1} className="h-14 w-14" />
                            <span className="mt-1 line-clamp-1 text-[10px] font-bold text-slate-700">
                              {preset.label.split(" ")[0]}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-5">
                      <button
                        type="button"
                        onClick={() => setIsOpenAddStudentModal(false)}
                        className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        disabled={isAddingStudent}
                        className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-700"
                      >
                        {isAddingStudent ? "กำลังบันทึก..." : "+ บันทึกนักเรียน"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {attendanceReadFailed && (
              <div role="alert" className="fixed bottom-5 left-1/2 z-[80] flex w-max max-w-[95vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white">
                <span>โหลดผลเช็กชื่อของวันที่เลือกไม่ได้</span>
                <button type="button" className="p-2 font-bold underline" onClick={() => setAttendanceRetry(n => n + 1)}>ลองอีกครั้ง</button>
              </div>
            )}
            {attendanceNotice && (
              <div
                role="status"
                className={`fixed left-1/2 top-4 z-[80] w-fit max-w-md -translate-x-1/2 rounded-2xl px-5 py-3 text-center text-xs font-black text-white shadow-xl ${
                  attendanceNotice.type === "success" ? "bg-emerald-600" : "bg-rose-600"
                }`}
              >
                {attendanceNotice.message}
              </div>
            )}

            
            {/* 📺 SmartBoard Interactive Floating Dock (ฉายขึ้นจอยักษ์) */}
            {isPresentationMode && (
              <aside aria-label="SmartBoard Quick Tools" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 sm:gap-3 bg-slate-950/90 border-2 border-amber-400/80 p-2 sm:p-2.5 rounded-3xl backdrop-blur-xl shadow-2xl text-white select-none">
                <button
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setIsOpenCircusWheel(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm transition active:scale-95 cursor-pointer shadow-md min-h-[44px]"
                >
                  <span>🎡 วงล้อสุ่ม</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setIsTimerPanelOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm transition active:scale-95 cursor-pointer shadow-md min-h-[44px]"
                >
                  <span>⏱️ จับเวลา</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setIsOpenNoiseMeter(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm transition active:scale-95 cursor-pointer shadow-md min-h-[44px]"
                >
                  <span>🔊 วัดเสียง</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    handlePickRandomStudent();
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs sm:text-sm transition active:scale-95 cursor-pointer shadow-md min-h-[44px]"
                >
                  <span>🎓 สุ่มนักเรียน</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestAudio}
                  className="hidden md:flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition active:scale-95 cursor-pointer min-h-[44px]"
                  title="ทดสอบระบบเสียงลำโพง / HDMI"
                >
                  <span>🔊 ทดสอบเสียง</span>
                </button>

                <div className="h-6 w-[1px] bg-white/20 mx-0.5 sm:mx-1" />

                <button
                  type="button"
                  onClick={togglePresentationMode}
                  className="flex items-center gap-1 px-3 py-2 sm:py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition active:scale-95 cursor-pointer min-h-[44px]"
                  title="ปิดโหมด SmartBoard"
                >
                  <span>✕ ปิดโหมด</span>
                </button>
              </aside>
            )}

            <ActivityHubModal
              isOpen={isOpenActivityHub}
              onClose={() => setIsOpenActivityHub(false)}
              onSelectTool={handleSelectActivityTool}
            />

            <TimeBombModal
              isOpen={isOpenTimeBomb}
              onClose={() => setIsOpenTimeBomb(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
              onAwardScore={STARS_ENABLED ? handleAwardActivityScore : undefined}
            />

            <KeywordSpinnerModal
              key={`keyword-${pointScope}`}
              isOpen={isOpenKeywordSpinner}
              onClose={() => setIsOpenKeywordSpinner(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
            />

            <ColorCardModal
              key={`color-${pointScope}`}
              isOpen={isOpenColorCard}
              onClose={() => setIsOpenColorCard(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
            />

            <LetterRandomizerModal
              key={`letter-${pointScope}`}
              isOpen={isOpenLetterRandomizer}
              onClose={() => setIsOpenLetterRandomizer(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
                points: s.points,
                photo: s.photo,
                avatar: s.avatar,
              }))}
            />

            <CircusWheelModal
              isOpen={isOpenCircusWheel}
              onClose={() => setIsOpenCircusWheel(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
            />

            <NoiseMeterModal
              isOpen={isOpenNoiseMeter}
              onClose={() => setIsOpenNoiseMeter(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
              onAwardScore={STARS_ENABLED ? handleAwardActivityScore : undefined}
            />

            <GiftCardModal
              key={pointScope}
              isOpen={isOpenGiftCard}
              onClose={() => setIsOpenGiftCard(false)}
              students={students.map((s) => ({
                id: s.id,
                name: s.name,
                number: s.number,
              }))}
            />

            <ClassRankingModal
              isOpen={isOpenClassRanking}
              onClose={() => setIsOpenClassRanking(false)}
              students={students}
              classroomName={`${activeClass?.roomName || "ห้องเรียน"} ${activeClass?.subjectName || ""}`}
              onAwardPoints={STARS_ENABLED ? (studentId, amount) => void handleAddPoints(studentId, amount) : undefined}
            />

            <QrAttendanceModal
              isOpen={isOpenQrModal}
              onClose={() => setIsOpenQrModal(false)}
              students={students}
              roomName={activeClass?.roomName || "ป.5/1"}
              subjectName={activeClass?.subjectName || "เทคโนโลยีและการคำนวณ"}
              classId={activeClass?.id}
              roomPin={activeRoomPin}
              onShufflePin={() => activeClass && handleShuffleRoomPin(activeClass.id)}
              onScanStudent={(studentId, status) => {
                void handleUpdateAttendanceForDate(studentId, status);
              }}
            />

            {activeGamifiedTool && (
              <GamifiedActivitiesModal
                activeTool={activeGamifiedTool}
                onClose={() => setActiveGamifiedTool(null)}
                students={students}
                onAwardPoints={STARS_ENABLED ? (studentId, delta) => {
                  void handleAddPoints(studentId, delta);
                } : undefined}
                roomPin={activeRoomPin}
              />
            )}

            <StarStudentAwardsModal
              isOpen={isOpenAwardsModal}
              onClose={() => setIsOpenAwardsModal(false)}
              students={students}
              classroomName={activeClass?.roomName || "ห้องเรียนป.5/1"}
            />

            <TeamSettingsModal
              isOpen={isOpenTeamSettingsModal}
              onClose={() => setIsOpenTeamSettingsModal(false)}
              students={students}
              classroomName={activeClass?.roomName || "ห้องเรียน"}
              onAwardTeamPoints={STARS_ENABLED ? (studentIds, amount) => {
                studentIds.forEach((id) => void handleAddPoints(id, amount));
              } : undefined}
            />

            <QuickLuckyWheelModal
              isOpen={isQuickWheelOpen}
              onClose={() => setIsQuickWheelOpen(false)}
              students={students}
              onAwardPoints={handleAddPoints}
              roomName={activeClass?.roomName || "ห้องเรียน"}
              roomPin={activeRoomPin}
            />

            {editingStudent && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm animate-in fade-in duration-150">
                <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 font-black text-sm shadow-2xs">
                        ✏️
                      </div>
                      <div>
                        <h2 className="text-base font-black text-slate-900">แก้ไขข้อมูลนักเรียน</h2>
                        <p className="text-[11px] text-slate-500 font-bold">ปรับปรุงเลขที่, รหัสประจำตัว และชื่อนักเรียน</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingStudent(null)}
                      className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 text-sm font-bold transition"
                    >
                      ✕
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editStudentName.trim()) return;
                      const updatedNumber = Number(editStudentNumber) || 1;
                      const updatedCode = editStudentCode.trim();

                      // 1. Update students state
                      setStudents((prev) =>
                        prev.map((s) =>
                          s.id === editingStudent.id
                            ? {
                                ...s,
                                name: editStudentName.trim(),
                                number: updatedNumber,
                                studentCode: updatedCode || undefined,
                              }
                            : s
                        )
                      );

                      // 2. Persist code to localStorage map for this class
                      if (activeClass?.id) {
                        try {
                          const key = `student_codes_${activeClass.id}`;
                          const raw = localStorage.getItem(key);
                          const map = raw ? JSON.parse(raw) : {};
                          if (updatedCode) {
                            map[editingStudent.id] = updatedCode;
                          } else {
                            delete map[editingStudent.id];
                          }
                          localStorage.setItem(key, JSON.stringify(map));
                        } catch (err) {
                          console.warn("Could not save student code:", err);
                        }
                      }

                      // 3. If Supabase real classroom, update name and number
                      if (activeClass?.id && !activeClass.id.startsWith("demo-") && !activeClass.id.startsWith("trial-")) {
                        void supabase
                          .from("students")
                          .update({ name: editStudentName.trim(), number: updatedNumber })
                          .eq("id", editingStudent.id);
                      }

                      setEditingStudent(null);
                      sound.playWin();
                    }}
                    className="space-y-4 pt-4"
                  >
                    {/* Student Photo Section */}
                    <div className="flex items-center gap-3.5 p-3 bg-amber-50/60 rounded-2xl border border-amber-200/70">
                      <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border-2 border-white shadow-md flex items-center justify-center shrink-0">
                        {editingStudent.photo ? (
                          <img
                            src={editingStudent.photo}
                            alt={editingStudent.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-400">
                            <span className="text-2xl">👤</span>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-slate-800">รูปถ่ายประจำตัวนักเรียน</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {editingStudent.photo ? "มีรูปถ่ายจริงแล้ว" : "ยังไม่มีรูปถ่ายจริง (ใช้โมเดล 3D การ์ตูน)"}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoTargetStudentId(editingStudent.id);
                            setIsPhotoModalOpen(true);
                          }}
                          className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] font-black text-amber-700 border border-amber-200 shadow-2xs hover:bg-amber-50 active:scale-95 transition-all"
                        >
                          <Camera className="w-3.5 h-3.5 text-amber-500" />
                          {editingStudent.photo ? "ถ่ายใหม่ / อัปโหลดใหม่" : "ถ่ายรูปนักเรียน"}
                        </button>
                      </div>
                    </div>

                    {/* SEPARATE: เลขที่ vs รหัสประจำตัว (Side-by-Side 2 columns) */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-black text-slate-800">เลขที่ (ลำดับที่นั่ง)</label>
                          <span className="text-[10px] text-slate-400 font-bold">1, 2, 3...</span>
                        </div>
                        <input
                          type="number"
                          min="1"
                          value={editStudentNumber}
                          onChange={(e) => setEditStudentNumber(Number(e.target.value))}
                          placeholder="เช่น 1"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                        />
                        <p className="mt-1 text-[10px] text-slate-400">เลขที่นั่งในห้อง</p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-black text-slate-800">รหัสประจำตัวนักเรียน</label>
                          <span className="text-[10px] text-amber-600 font-bold">Student ID</span>
                        </div>
                        <input
                          type="text"
                          value={editStudentCode}
                          onChange={(e) => setEditStudentCode(e.target.value)}
                          placeholder="เช่น 101, 54321, ป.5-01"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-black text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                        />
                        <p className="mt-1 text-[10px] text-slate-400">รหัสประจำตัวโรงเรียน</p>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-black text-slate-800">ชื่อ - นามสกุล (พร้อมคำนำหน้า)</label>
                      <input
                        type="text"
                        value={editStudentName}
                        onChange={(e) => setEditStudentName(e.target.value)}
                        placeholder="เช่น ด.ช. ศุภกร เจริญดี หรือ ผึ้ง"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                        autoFocus
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setEditingStudent(null)}
                        className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-amber-500 hover:bg-amber-600 px-5 py-2 text-xs font-black text-white shadow-sm transition active:scale-95"
                      >
                        บันทึกการแก้ไข
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
            {isOpenBatchImportModal && activeClass && (
              <BatchImportStudentsModal
                isOpen={isOpenBatchImportModal}
                onClose={() => setIsOpenBatchImportModal(false)}
                onImport={handleBatchImportStudents}
                existingCount={students.filter((s) => s.classId === activeClass.id).length}
                roomName={activeClass.roomName}
              />
            )}
            {isOpenDataBackupModal && (
              <ClassroomDataBackupModal
                isOpen={isOpenDataBackupModal}
                onClose={() => setIsOpenDataBackupModal(false)}
                activeClass={activeClass}
                students={students}
                onRestoreData={(restoredClass, restoredStudents) => {
                  setActiveClass(restoredClass);
                  setStudents(restoredStudents);
                }}
              />
            )}
            {isOpenLeaveReviewModal && (
              <ClassroomLeaveReviewModal
                isOpen={isOpenLeaveReviewModal}
                onClose={() => setIsOpenLeaveReviewModal(false)}
                classId={activeClass?.id || "demo-room-1"}
                className={activeClass?.roomName ? (activeClass.roomName.startsWith("ชั้น ") ? activeClass.roomName : `ชั้น ${activeClass.roomName}`) : "ชั้น ป.5/1"}
                teacherName={profile.fullName || (profile.displayName ? (profile.displayName.startsWith("ครู") ? profile.displayName : `คุณครู${profile.displayName}`) : "คุณครูประจำชั้น")}
                students={students}
                onApproveLeave={handleApproveLeave}
              />
            )}



            {/* 📸 โมดอลสตูดิโอถ่ายรูปนักเรียน (Webcam Capture / File Upload / Batch Mode) */}
            <StudentPhotoCaptureModal
              isOpen={isPhotoModalOpen}
              onClose={() => {
                setIsPhotoModalOpen(false);
                setPhotoTargetStudentId(undefined);
              }}
              students={students}
              initialStudentId={photoTargetStudentId}
              onSavePhoto={handleSaveStudentPhoto}
            />

            {/* 🔒 โมดอลแจ้งเตือนขีดจำกัดโหมดทดลองสอน (Guest Limit Modal) */}
            <GuestLimitPromptModal
              isOpen={isGuestLimitModalOpen}
              onClose={() => setIsGuestLimitModalOpen(false)}
              title={guestLimitPromptText.title}
              description={guestLimitPromptText.description}
            />
          </div>
        )}

        {/* 📅 โมดอลตารางสอนรายสัปดาห์ (Weekly Timetable Modal) */}
        <WeeklyTimetableModal
          isOpen={isWeeklyScheduleModalOpen}
          onClose={() => setIsWeeklyScheduleModalOpen(false)}
        />
      </div>
    </div>
  );
}
