"use client";

import { legacyAttendanceSummary } from "../legacy-attendance-summary";
import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Check,
  X,
  Plus,
  Trash2,
  Pencil,
  RotateCcw,
  CheckCheck,
  Star,
  Flag,
  Calendar,
  Save,
  Share2,
  Sparkles,
  BookOpen,
  Award,
  Target,
  Heart,
  FileText,
  Compass,
  Tent,
  Smile,
  Users,
  PiggyBank,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Clock,
  Printer,
  Download,
  Search,
  ExternalLink,
  ChevronDown,
  Camera,
  Layers,
  Edit3,
} from "lucide-react";
import type { ClassroomCategoryKey } from "./ClassroomSidebarNav";
import { sound } from "@/lib/sound";
import { useAuthUserId } from "@/lib/auth-identity";
import { loadAccountAssignments, saveAccountAssignments } from "@/lib/account-storage/teacher-work-store";
import type { AssignmentItem } from "@/lib/assignments-data";
import { launchConfetti } from "@/lib/confetti";
import { motion, AnimatePresence } from "framer-motion";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type {
  Student,
  AttendanceStatus,
  LeaveSubType,
  StudentAssessmentRecord,
  AssessmentRating,
  HomeworkStatus,
  HealthStatus,
  BinaryStatus,
  ActivityAttendance,
  ActivityRecord,
  PublicServiceRecord,
} from "../types";
import { ClassroomOverviewDashboard } from "./ClassroomOverviewDashboard";
import { roomScopedHref } from "@/lib/room-context/active-room";
import { STARS_ENABLED } from "@/lib/features";

export type AssessmentValue =
  | AssessmentRating
  | HomeworkStatus
  | HealthStatus
  | BinaryStatus
  | number
  | string
  | null
  | { hours?: number; status?: BinaryStatus; attendance?: ActivityAttendance; activityName?: string }
  | ActivityRecord
  | PublicServiceRecord
  | Record<number, AssessmentRating>
  | Record<string, unknown>;

interface ClassroomAttendanceTableProps {
  /** B4: ห้องที่ตรวจแล้ว — ใช้ส่งต่อไปหน้างานมอบหมาย (ปลายทางตรวจสิทธิ์เอง) */
  activeRoomId?: string;
  students: Student[];
  attendanceDate: string;
  onDateChange: (date: string) => void;
  activeCategory: ClassroomCategoryKey;
  showNickname: boolean;
  onUpdateAttendance: (studentId: string, status: AttendanceStatus, subType?: LeaveSubType) => void;
  onMarkAllPresent: () => void;
  onResetAttendance: () => void;
  onAwardAllStars: () => void;
  isAwardingAllStars?: boolean;
  onAddPoint: (studentId: string, delta: number) => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (studentId: string, studentName: string) => void;
  dailyRoutines: Record<string, Record<string, boolean>>;
  onToggleRoutine: (studentId: string, routineKey: string) => void;
  leaveSubTypes: Record<string, LeaveSubType>;
  // Assessment props
  assessments: Record<string, StudentAssessmentRecord>;
  onUpdateAssessment: (studentId: string, category: ClassroomCategoryKey, value: AssessmentValue) => void;
  onBulkAssess: (category: ClassroomCategoryKey, value: AssessmentValue) => void;
  onResetAssessments: (category: ClassroomCategoryKey) => void;
  onOpenDetailModal?: (student: Student, mode: "character" | "competency") => void;
  onSelectCategory?: (category: ClassroomCategoryKey) => void;
  onSnapStudentPhoto?: (student: Student) => void;
  onOpenPhotoStudio?: () => void;
}

// ─────────────────────────────────────────────────────────────────────────
// Resilient Avatar with Real Photo Support & Fallback
// ─────────────────────────────────────────────────────────────────────────
function StudentTableAvatar({
  student,
  onSnapPhoto,
}: {
  student: Student;
  onSnapPhoto?: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const model = getStudent3DModel({
    id: student.id,
    name: student.name,
    number: student.number,
    avatar: student.avatar,
  });

  const hasPhoto = Boolean(student.photo && !imgError);

  if (imgError && !student.photo) {
    return (
      <div
        onClick={onSnapPhoto}
        className="grid h-8 w-8 place-items-center rounded-full bg-amber-100 text-amber-900 text-xs font-semibold shadow-2xs shrink-0 cursor-pointer"
        title="คลิกเพื่อถ่ายรูปนักเรียน"
      >
        #{student.number}
      </div>
    );
  }

  return (
    <div className="relative group/avatar shrink-0">
      <motion.div
        animate={{ y: [0, -3, 0], rotate: [-1, 1, -1] }}
        transition={{
          repeat: Infinity,
          duration: 3,
          ease: "easeInOut",
          delay: (student.number % 5) * 0.3,
        }}
        whileHover={{ scale: 1.15, y: -3 }}
        onClick={(e) => {
          e.stopPropagation();
          onSnapPhoto?.();
        }}
        className="relative flex items-center justify-center shrink-0 cursor-pointer"
        title={hasPhoto ? "คลิกเพื่อดูรูป หรือถ่ายรูปใหม่" : "คลิกเพื่อถ่ายรูปนักเรียน"}
      >
        {hasPhoto ? (
          <div className="relative h-9 w-9 rounded-full ring-2 ring-amber-400 ring-offset-1 overflow-hidden shadow-xs bg-slate-100">
            <img
              src={student.photo}
              alt={student.name}
              className="h-full w-full object-cover"
              onError={() => setImgError(true)}
            />
          </div>
        ) : (
          <img
            src={model.src}
            alt={student.name}
            className="h-8 w-8 object-contain drop-shadow-sm"
            onError={() => setImgError(true)}
          />
        )}

        {/* Camera hover badge */}
        <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-slate-900 text-white opacity-0 group-hover/avatar:opacity-100 transition shadow-2xs text-[9px] pointer-events-none">
          📷
        </span>
      </motion.div>
    </div>
  );
}

// Assignment store item interface
interface StoredAssignment {
  id: string;
  classroomId?: string;
  title: string;
  category?: string;
  maxScore?: number;
  dueDate?: string;
  submissions?: Record<string, { status?: string; score?: number | null }>;
}

export function ClassroomAttendanceTable({
  activeRoomId,
  students,
  attendanceDate,
  onDateChange,
  activeCategory,
  showNickname,
  onUpdateAttendance,
  onMarkAllPresent,
  onResetAttendance,
  onAwardAllStars,
  isAwardingAllStars,
  onAddPoint,
  onEditStudent,
  onDeleteStudent,
  dailyRoutines,
  onToggleRoutine,
  leaveSubTypes,
  assessments,
  onUpdateAssessment,
  onBulkAssess,
  onResetAssessments,
  onOpenDetailModal,
  onSelectCategory,
  onSnapStudentPhoto,
  onOpenPhotoStudio,
}: ClassroomAttendanceTableProps) {
  const [filterKey, setFilterKey] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [saveToast, setSaveToast] = useState<string | null>(null);
  // B5A: งานมอบหมายอ่าน/เขียนเฉพาะส่วนของบัญชีที่ยืนยันแล้ว (ไม่ใช้คีย์ global เดิม)
  const authUserId = useAuthUserId();

  // ─── HOMEWORK ASSIGNMENT SELECTOR STATE ───
  const [assignmentsList, setAssignmentsList] = useState<StoredAssignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");
  const [customTaskTitle, setCustomTaskTitle] = useState<string>("");
  const [isAddingNewTask, setIsAddingNewTask] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>("");
  const [newTaskScore, setNewTaskScore] = useState<number>(10);
  const [newTaskCategory, setNewTaskCategory] = useState<string>("homework");

  // ─── 4 ACTIVITIES TOPIC / SESSION STATE ───
  const [activityTopic, setActivityTopic] = useState<string>("");
  const [isEditingTopic, setIsEditingTopic] = useState<boolean>(false);

  // Load assignments and saved state from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Load assignments of this account (B5A)
    setAssignmentsList([]);
    try {
      const loaded = loadAccountAssignments(authUserId);
      if (loaded.ok) {
        const parsed = loaded.value as unknown as StoredAssignment[];
        if (parsed.length > 0) {
          setAssignmentsList(parsed);
          // Load last selected assignment ID or pick first
          const savedId = localStorage.getItem(`classroom_task_id_${attendanceDate}`) || parsed[0].id;
          setSelectedAssignmentId(savedId);
          const found = parsed.find((a: StoredAssignment) => a.id === savedId);
          if (found) {
            setCustomTaskTitle(found.title);
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Load custom task title for date if no stored assignment
    const savedCustom = localStorage.getItem(`classroom_task_title_${attendanceDate}`);
    if (savedCustom) {
      setCustomTaskTitle(savedCustom);
    } else if (!customTaskTitle) {
      setCustomTaskTitle("ใบงานที่ 1: ตรรกะและการคิดวิเคราะห์");
    }

    // 3. Load activity topic for date
    const savedTopic = localStorage.getItem(`classroom_topic_${activeCategory}_${attendanceDate}`);
    if (savedTopic) {
      setActivityTopic(savedTopic);
    } else {
      // Default presets
      if (activeCategory === "guidance") setActivityTopic("การค้นพบตนเองและอาชีพในฝัน");
      else if (activeCategory === "scout") setActivityTopic("ระเบียบแถวและเงื่อนเชือกเบื้องต้น");
      else if (activeCategory === "club") setActivityTopic("กิจกรรมตามความสนใจและโครงงานกลุ่ม");
      else if (activeCategory === "public_service") setActivityTopic("จิตอาสาพัฒนาโรงเรียนและดูแลสิ่งแวดล้อม");
      else setActivityTopic("");
    }
  }, [attendanceDate, activeCategory, authUserId]);

  // Flash save toast feedback
  const triggerSaveToast = (msg = "บันทึกข้อมูลเรียบร้อย") => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2000);
  };

  /** บันทึกงานของบัญชีนี้ — ไม่สำเร็จ = แจ้ง (ไม่แสดงว่าบันทึกแล้ว) */
  const persistAssignments = (list: StoredAssignment[]): boolean => {
    const res = saveAccountAssignments(authUserId, list as unknown as AssignmentItem[]);
    if (!res.ok) {
      triggerSaveToast(`บันทึกงานไม่สำเร็จ: ${res.message}`);
      return false;
    }
    return true;
  };

  // Switch assignment handler
  const handleSelectAssignment = (id: string) => {
    sound.playPop();
    if (id === "__custom__") {
      setSelectedAssignmentId("__custom__");
      return;
    }
    if (id === "__new__") {
      setIsAddingNewTask(true);
      return;
    }
    setSelectedAssignmentId(id);
    const item = assignmentsList.find((a) => a.id === id);
    if (item) {
      setCustomTaskTitle(item.title);
      localStorage.setItem(`classroom_task_id_${attendanceDate}`, id);
      localStorage.setItem(`classroom_task_title_${attendanceDate}`, item.title);
      triggerSaveToast(`เลือกชิ้นงาน: ${item.title}`);
    }
  };

  // Create new task directly
  const handleCreateNewTask = () => {
    if (!newTaskTitle.trim()) return;
    const newId = `task_${Date.now()}`;
    const newAssignment: StoredAssignment & Omit<Partial<AssignmentItem>, "category" | "submissions"> = {
      id: newId,
      classroomId: activeRoomId ?? "",
      description: "",
      roomName: "",
      subjectName: "",
      dueTime: "23:59",
      createdAt: new Date().toISOString(),
      title: newTaskTitle.trim(),
      category: newTaskCategory,
      maxScore: newTaskScore,
      dueDate: attendanceDate,
      submissions: {},
    };

    const updated = [newAssignment, ...assignmentsList];
    if (!persistAssignments(updated)) return;
    setAssignmentsList(updated);
    setSelectedAssignmentId(newId);
    setCustomTaskTitle(newAssignment.title);
    localStorage.setItem(`classroom_task_id_${attendanceDate}`, newId);
    localStorage.setItem(`classroom_task_title_${attendanceDate}`, newAssignment.title);

    setIsAddingNewTask(false);
    setNewTaskTitle("");
    sound.playWin();
    launchConfetti();
    triggerSaveToast(`สร้างชิ้นงาน "${newAssignment.title}" แล้ว!`);
  };

  // Save activity topic
  const handleSaveActivityTopic = (topic: string) => {
    setActivityTopic(topic);
    setIsEditingTopic(false);
    localStorage.setItem(`classroom_topic_${activeCategory}_${attendanceDate}`, topic);
    sound.playPop();
    triggerSaveToast("บันทึกหัวข้อกิจกรรมแล้ว");
  };

  const categoryTitles: Record<ClassroomCategoryKey, string> = {
    overview: "ภาพรวมสถิติห้องเรียน",
    attendance: "บันทึกการเช็คชื่อมาเรียน",
    assembly: "บันทึกการเช็คชื่อเข้าแถว (หน้าเสาธง/โฮมรูม)",
    homework: "บันทึกการส่งงาน & การบ้าน",
    lunch: "บันทึกการรับประทานอาหารกลางวัน",
    teeth: "บันทึกการแปรงฟันหลังอาหาร",
    milk: "บันทึกการดื่มนมโรงเรียน",
    health: "บันทึกสุขภาพ & สุขอนามัย",
    saving: "บันทึกเงินออมประจำวัน",
    reading: "บันทึกการอ่าน คิด วิเคราะห์ เขียน",
    character: "บันทึกคุณลักษณะอันพึงประสงค์ 8 ประการ",
    competency: "บันทึกสมรรถนะสำคัญของผู้เรียน 5 ด้าน",
    public_service: "บันทึกกิจกรรมสาธารณประโยชน์",
    guidance: "บันทึกกิจกรรมแนะแนว",
    scout: "บันทึกกิจกรรมลูกเสือ - เนตรนารี",
    club: "บันทึกกิจกรรมชุมนุม / ชมรม",
  };

  // Helper getters
  const getStudentRecord = (studentId: string): StudentAssessmentRecord => {
    return assessments[studentId] || {};
  };

  // Normalize activity record
  const getActivityData = (studentId: string, category: "guidance" | "scout" | "club") => {
    const rec = getStudentRecord(studentId);
    const val = rec[category];
    if (!val) return { attendance: undefined, status: undefined };
    if (typeof val === "string") {
      return { attendance: "present" as ActivityAttendance, status: val as BinaryStatus };
    }
    return { attendance: val.attendance, status: val.status };
  };

  // Normalize public service record
  const getPublicServiceData = (studentId: string) => {
    const rec = getStudentRecord(studentId);
    const val = rec.public_service;
    if (!val) return { attendance: undefined, hours: 0, status: undefined };
    return {
      attendance: val.attendance,
      hours: val.hours ?? 0,
      status: val.status,
    };
  };

  // Active assignment title to display
  const activeTaskTitle = useMemo(() => {
    if (selectedAssignmentId && selectedAssignmentId !== "__custom__") {
      const found = assignmentsList.find((a) => a.id === selectedAssignmentId);
      if (found) return found.title;
    }
    return customTaskTitle || "ชิ้นงาน / การบ้านประจำวัน";
  }, [selectedAssignmentId, assignmentsList, customTaskTitle]);

  // Active assignment full object
  const activeAssignmentObj = useMemo(() => {
    if (selectedAssignmentId && selectedAssignmentId !== "__custom__") {
      return assignmentsList.find((a) => a.id === selectedAssignmentId);
    }
    return null;
  }, [selectedAssignmentId, assignmentsList]);

  // Update homework status with two-way sync
  const handleUpdateHomework = (studentId: string, status: HomeworkStatus | null) => {
    sound.playPop();
    // 1. Update classroom assessments
    onUpdateAssessment(studentId, "homework", status);

    // 2. Sync with teacher_hub_assignments_v2 if assignment is active
    if (activeAssignmentObj) {
      try {
        const updatedAssignments = assignmentsList.map((a) => {
          if (a.id === activeAssignmentObj.id) {
            const subs = { ...(a.submissions || {}) };
            if (status) {
              subs[studentId] = {
                status: status === "submitted" ? "on_time" : status === "late" ? "late" : "missing",
                // B5A: ไม่เติมคะแนนเอง — คงคะแนนที่กรอกไว้ (รวม 0) ไม่มี = null
                score: subs[studentId]?.score ?? null,
              };
            } else {
              delete subs[studentId];
            }
            return { ...a, submissions: subs };
          }
          return a;
        });
        if (persistAssignments(updatedAssignments)) setAssignmentsList(updatedAssignments);
      } catch {
        // ignore
      }
    }
    triggerSaveToast();
  };

  // Update activity attendance and status
  const handleUpdateActivity = (
    studentId: string,
    category: "guidance" | "scout" | "club",
    attendance: ActivityAttendance | null,
    status: BinaryStatus | null
  ) => {
    sound.playPop();
    const current = getActivityData(studentId, category);
    const newAtt = attendance !== undefined ? attendance : current.attendance;
    const newStatus = status !== undefined ? status : current.status;

    if (!newAtt && !newStatus) {
      onUpdateAssessment(studentId, category, null);
    } else {
      onUpdateAssessment(studentId, category, {
        attendance: newAtt || undefined,
        status: newStatus || undefined,
        topic: activityTopic,
      });
    }
    triggerSaveToast();
  };

  // Update public service
  const handleUpdatePublicService = (
    studentId: string,
    attendance: ActivityAttendance | null,
    hours: number,
    status: BinaryStatus | null
  ) => {
    sound.playPop();
    onUpdateAssessment(studentId, "public_service", {
      attendance: attendance || undefined,
      hours,
      status: status || undefined,
      activityName: activityTopic,
    });
    triggerSaveToast();
  };

  // Filter students based on filterKey and search query
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matches =
          s.name.toLowerCase().includes(q) ||
          String(s.number).includes(q) ||
          (s.studentCode && s.studentCode.toLowerCase().includes(q));
        if (!matches) return false;
      }

      if (filterKey === "all") return true;

      if (activeCategory === "attendance") {
        return s.attendanceStatus === filterKey;
      }

      if (activeCategory === "assembly") {
        const asmb = getStudentRecord(s.id).assembly;
        if (filterKey === "unscored") return !asmb;
        return asmb === filterKey;
      }

      const rec = getStudentRecord(s.id);

      if (activeCategory === "reading") {
        if (filterKey === "unscored") return !rec.reading;
        return rec.reading === filterKey;
      }

      if (activeCategory === "character") {
        if (filterKey === "unscored") return !rec.character;
        return rec.character === filterKey;
      }

      if (activeCategory === "competency") {
        if (filterKey === "unscored") return !rec.competency;
        return rec.competency === filterKey;
      }

      if (activeCategory === "homework") {
        const hwVal = typeof rec.homework === "string" ? rec.homework : rec.homework?.status;
        if (filterKey === "unscored") return !hwVal;
        return hwVal === filterKey;
      }

      if (activeCategory === "health") {
        if (filterKey === "unscored") return !rec.health;
        return rec.health === filterKey;
      }

      if (activeCategory === "guidance" || activeCategory === "scout" || activeCategory === "club") {
        const data = getActivityData(s.id, activeCategory as "guidance" | "scout" | "club");
        if (filterKey === "unscored") return !data.attendance && !data.status;
        if (["present", "absent", "leave", "late"].includes(filterKey)) {
          return data.attendance === filterKey;
        }
        if (["pass", "fail"].includes(filterKey)) {
          return data.status === filterKey;
        }
        return true;
      }

      if (activeCategory === "public_service") {
        const data = getPublicServiceData(s.id);
        if (filterKey === "unscored") return !data.attendance && !data.status;
        if (["present", "absent", "leave", "late"].includes(filterKey)) {
          return data.attendance === filterKey;
        }
        if (["pass", "fail"].includes(filterKey)) {
          return data.status === filterKey;
        }
        return true;
      }

      if (activeCategory === "lunch" || activeCategory === "teeth" || activeCategory === "milk") {
        const isDone = Boolean(dailyRoutines[s.id]?.[activeCategory]);
        return filterKey === "done" ? isDone : !isDone;
      }

      return true;
    });
  }, [students, filterKey, searchQuery, activeCategory, assessments, dailyRoutines]);

  // Calculate statistics per activeCategory
  const stats = useMemo(() => {
    let statA = 0; // present / level 3 / submitted / good / pass / done
    let statB = 0; // absent / level 2 / late / warning / fail / undone
    let statC = 0; // leave / level 1 / missing / sick
    let statD = 0; // late / level 0 / excused
    let unscored = 0;

    // Detailed activity stats
    let attPresent = 0;
    let attAbsent = 0;
    let attLeave = 0;
    let attLate = 0;
    let statusPass = 0;
    let statusFail = 0;
    let totalHours = 0;

    students.forEach((s) => {
      if (activeCategory === "attendance") {
        if (s.attendanceStatus === "present") statA++;
        else if (s.attendanceStatus === "absent") statB++;
        else if (s.attendanceStatus === "leave") statC++;
        else if (s.attendanceStatus === "late") statD++;
        else unscored++;
      } else if (activeCategory === "assembly") {
        const asmb = getStudentRecord(s.id).assembly;
        if (asmb === "present") statA++;
        else if (asmb === "absent") statB++;
        else if (asmb === "leave") statC++;
        else if (asmb === "late") statD++;
        else unscored++;
      } else if (
        activeCategory === "reading" ||
        activeCategory === "character" ||
        activeCategory === "competency"
      ) {
        const val = getStudentRecord(s.id)[activeCategory];
        if (val === "3") statA++;
        else if (val === "2") statB++;
        else if (val === "1") statC++;
        else if (val === "0") statD++;
        else unscored++;
      } else if (activeCategory === "homework") {
        const raw = getStudentRecord(s.id).homework;
        const val = typeof raw === "string" ? raw : raw?.status;
        if (val === "submitted") statA++;
        else if (val === "late") statB++;
        else if (val === "missing") statC++;
        else if (val === "excused") statD++;
        else unscored++;
      } else if (activeCategory === "health") {
        const val = getStudentRecord(s.id).health;
        if (val === "good") statA++;
        else if (val === "warning") statB++;
        else if (val === "sick") statC++;
        else unscored++;
      } else if (
        activeCategory === "guidance" ||
        activeCategory === "scout" ||
        activeCategory === "club"
      ) {
        const data = getActivityData(s.id, activeCategory as "guidance" | "scout" | "club");
        if (data.attendance === "present") attPresent++;
        else if (data.attendance === "absent") attAbsent++;
        else if (data.attendance === "leave") attLeave++;
        else if (data.attendance === "late") attLate++;

        if (data.status === "pass") statusPass++;
        else if (data.status === "fail") statusFail++;

        if (!data.attendance && !data.status) unscored++;
      } else if (activeCategory === "public_service") {
        const data = getPublicServiceData(s.id);
        if (data.attendance === "present") attPresent++;
        else if (data.attendance === "absent") attAbsent++;
        else if (data.attendance === "leave") attLeave++;
        else if (data.attendance === "late") attLate++;

        if (data.status === "pass") statusPass++;
        else if (data.status === "fail") statusFail++;

        totalHours += data.hours;
        if (!data.attendance && !data.status) unscored++;
      } else if (
        activeCategory === "lunch" ||
        activeCategory === "teeth" ||
        activeCategory === "milk"
      ) {
        if (dailyRoutines[s.id]?.[activeCategory]) statA++;
        else statB++;
      }
    });

    const totalSavings = students.reduce((acc, s) => {
      const val = getStudentRecord(s.id).saving || 0;
      return acc + val;
    }, 0);

    return {
      statA,
      statB,
      statC,
      statD,
      unscored,
      totalSavings,
      attPresent,
      attAbsent,
      attLeave,
      attLate,
      statusPass,
      statusFail,
      totalHours,
    };
  }, [students, activeCategory, assessments, dailyRoutines]);

  // Export CSV handler
  const handleExportCSV = () => {
    sound.playPop();
    const bom = "\uFEFF";
    let csv = `${bom}เลขที่,รหัสประจำตัว,ชื่อ - นามสกุล,หมวดบันทึก,วันที่,รายละเอียด / สถานะ${STARS_ENABLED ? ",ดาวสะสม" : ""}\n`;

    students.forEach((s) => {
      const rec = getStudentRecord(s.id);
      let detail = "-";

      if (activeCategory === "attendance") {
        detail = s.attendanceStatus === "present" ? "มาเรียน" : s.attendanceStatus === "absent" ? "ขาด" : s.attendanceStatus === "leave" ? "ลา" : s.attendanceStatus === "late" ? "สาย" : "ยังไม่เช็ค";
      } else if (activeCategory === "assembly") {
        const asmb = rec.assembly;
        detail = asmb === "present" ? "มาเข้าแถว" : asmb === "absent" ? "ขาดแถว" : asmb === "leave" ? "ลา" : asmb === "late" ? "สาย" : "ยังไม่เช็ค";
      } else if (activeCategory === "homework") {
        const hw = typeof rec.homework === "string" ? rec.homework : rec.homework?.status;
        detail = `${activeTaskTitle}: ${hw === "submitted" ? "ส่งแล้ว" : hw === "late" ? "ส่งช้า" : hw === "missing" ? "ยังไม่ส่ง" : hw === "excused" ? "ยกเว้น" : "ยังไม่ระบุ"}`;
      } else if (activeCategory === "guidance" || activeCategory === "scout" || activeCategory === "club") {
        const data = getActivityData(s.id, activeCategory as "guidance" | "scout" | "club");
        const attStr = data.attendance === "present" ? "มา" : data.attendance === "absent" ? "ขาด" : data.attendance === "leave" ? "ลา" : data.attendance === "late" ? "สาย" : "ยังไม่เช็ค";
        const stStr = data.status === "pass" ? "ผ่าน" : data.status === "fail" ? "ไม่ผ่าน" : "-";
        detail = `เช็คชื่อ: ${attStr} | ประเมิน: ${stStr}`;
      } else if (activeCategory === "public_service") {
        const data = getPublicServiceData(s.id);
        detail = `เช็คชื่อ: ${data.attendance || "-"} | ชั่วโมง: ${data.hours} ชม. | ผล: ${data.status === "pass" ? "ผ่านเกณฑ์" : "ไม่ผ่าน"}`;
      } else if (activeCategory === "reading" || activeCategory === "character" || activeCategory === "competency") {
        const val = rec[activeCategory];
        detail = val === "3" ? "ดีเยี่ยม (3)" : val === "2" ? "ดี (2)" : val === "1" ? "ผ่าน (1)" : val === "0" ? "ปรับปรุง (0)" : "ยังไม่ประเมิน";
      } else if (activeCategory === "health") {
        detail = rec.health === "good" ? "ปกติ/สะอาด" : rec.health === "warning" ? "ตักเตือน" : rec.health === "sick" ? "ป่วย" : "ยังไม่ตรวจ";
      } else if (activeCategory === "saving") {
        detail = `${rec.saving || 0} บาท`;
      } else if (activeCategory === "lunch" || activeCategory === "teeth" || activeCategory === "milk") {
        detail = dailyRoutines[s.id]?.[activeCategory] ? "เรียบร้อย" : "ยังไม่ทำ";
      }

      const code = s.studentCode || s.number.toString().padStart(4, "0");
      csv += `"${s.number}","${code}","${s.name}","${categoryTitles[activeCategory]}","${attendanceDate}","${detail}"${STARS_ENABLED ? `,"${s.points}"` : ""}\n`;
    });

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `รายงานห้องเรียน_${activeCategory}_${attendanceDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    triggerSaveToast("ดาวน์โหลดไฟล์ CSV เรียบร้อย");
  };

  // Print sheet handler
  const handlePrint = () => {
    sound.playPop();
    window.print();
  };

  if (activeCategory === "overview") {
    return (
      <ClassroomOverviewDashboard
        students={students}
        assessments={assessments}
        dailyRoutines={dailyRoutines}
        attendanceDate={attendanceDate}
        onSelectCategory={onSelectCategory || (() => {})}
      />
    );
  }

  
  const handleCopyLineSummary = async () => {
    const message = legacyAttendanceSummary(students, id => getStudentRecord(id).assembly,
      "🌅 สรุปยอดเข้าแถวหน้าเสาธง/โฮมรูม", attendanceDate);
    try {
      await navigator.clipboard.writeText(message);
      sound.playWin();
      triggerSaveToast("คัดลอกสรุปเข้าแถวจากตารางเดิมแล้ว");
    } catch {
      triggerSaveToast("คัดลอกไม่ได้ กรุณาตรวจสิทธิ์คลิปบอร์ดของเบราว์เซอร์");
    }
  };

  const isDevelopmentActivity =
    activeCategory === "guidance" ||
    activeCategory === "scout" ||
    activeCategory === "club" ||
    activeCategory === "public_service";

  return (
    <div className="space-y-4">
      {/* ─── Top Action Bar ─── */}
      <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--wc-border)] bg-white p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)] sm:flex-row sm:items-center sm:justify-between">
        {/* Title & Icon */}
        <div className="flex items-center gap-2.5">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-[var(--wc-border)] bg-[var(--wc-wash-butter)] text-[var(--wc-text-primary)] text-xl font-semibold shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            {activeCategory === "attendance" && "📋"}
            {activeCategory === "assembly" && "🚩"}
            {activeCategory === "reading" && "📖"}
            {activeCategory === "character" && "🏆"}
            {activeCategory === "competency" && "🎯"}
            {activeCategory === "homework" && "📝"}
            {activeCategory === "health" && "🩺"}
            {activeCategory === "guidance" && "🧭"}
            {activeCategory === "scout" && "🏕️"}
            {activeCategory === "club" && "🎭"}
            {activeCategory === "public_service" && "🤝"}
            {activeCategory === "saving" && "🪙"}
            {activeCategory === "lunch" && "🍱"}
            {activeCategory === "teeth" && "🪥"}
            {activeCategory === "milk" && "🥛"}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--wc-text-primary)] sm:text-base">
                {categoryTitles[activeCategory] || "บันทึกข้อมูลห้องเรียน"}
              </h2>
              {activeCategory === "assembly" && (
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-900 border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                  กิจกรรมหน้าเสาธง & โฮมรูม
                </span>
              )}
              {isDevelopmentActivity && (
                <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-900 border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                  เกณฑ์เวลา 80% + ประเมินผล
                </span>
              )}
            </div>
            <p className="text-xs font-bold text-[var(--wc-text-primary)]/70">
              ประจำวันที่ {attendanceDate} • นักเรียนทั้งหมด {students.length} คน
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {/* Date Picker */}
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <Calendar className="h-4 w-4 text-[var(--wc-text-primary)]" />
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="bg-transparent font-semibold text-[var(--wc-text-primary)] outline-none cursor-pointer"
            />
          </div>

          {/* Quick Action 1: Dynamic Bulk Action */}
          {activeCategory === "attendance" ? (
            <button
              type="button"
              onClick={onMarkAllPresent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-success-soft)] hover:bg-[#D3EBDC] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="เช็คชื่อว่ามาเรียนทุกคน"
            >
              <CheckCheck className="h-4 w-4 stroke-[2.5]" />
              <span>มาทั้งหมด</span>
            </button>
          ) : activeCategory === "assembly" ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playWin();
                  launchConfetti();
                  onBulkAssess("assembly", "present");
                  triggerSaveToast("บันทึกว่ามาเข้าแถวทุกคนแล้ว");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-indigo-500 hover:bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
                title="เช็คว่ามาเข้าแถวหน้าเสาธงทุกคน"
              >
                <CheckCheck className="h-4 w-4 stroke-[2.5]" />
                <span>✓ เข้าแถวทั้งหมด</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playWin();
                  students.forEach((st) => {
                    const att = st.attendanceStatus;
                    if (att === "present") onUpdateAssessment(st.id, "assembly", "present");
                    else if (att === "absent") onUpdateAssessment(st.id, "assembly", "absent");
                    else if (att === "leave") onUpdateAssessment(st.id, "assembly", "leave");
                    else if (att === "late") onUpdateAssessment(st.id, "assembly", "late");
                  });
                  triggerSaveToast("คัดลอกจากเช็คชื่อมาเรียนแล้ว");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-success-soft)] hover:bg-[#D3EBDC] px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
                title="คัดลอกสถานะจากเช็คชื่อมาเรียนเป็นผลการเข้าแถว"
              >
                <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">ซิงค์จากเช็คชื่อ</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLineSummary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[#06C755] hover:bg-[#05b34c] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
                title="คัดลอกสรุปยอดส่ง LINE ฝ่ายปกครอง"
              >
                <Share2 className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>📋 สรุปส่ง LINE</span>
              </button>
            </div>
          ) : activeCategory === "homework" ? (
            <button
              type="button"
              onClick={() => {
                sound.playWin();
                launchConfetti();
                onBulkAssess("homework", "submitted");
                triggerSaveToast("เช็คส่งครบทุกคนแล้ว");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[#38BDF8] hover:bg-[#0284C7] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="เช็คว่าส่งงานชิ้นนี้ครบทุกคน"
            >
              <CheckCheck className="h-4 w-4 stroke-[2.5]" />
              <span>✓ ส่งครบทุกคน</span>
            </button>
          ) : activeCategory === "guidance" ||
            activeCategory === "scout" ||
            activeCategory === "club" ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  sound.playWin();
                  launchConfetti();
                  onBulkAssess(activeCategory, {
                    attendance: "present",
                    status: "pass",
                    topic: activityTopic,
                  });
                  triggerSaveToast("เช็คว่ามาและผ่านกิจกรรมทุกคนแล้ว");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-success-soft)] hover:bg-[#D3EBDC] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
                title="เช็คว่ามาเรียนและผ่านกิจกรรมทุกคน"
              >
                <CheckCheck className="h-4 w-4 stroke-[2.5]" />
                <span>✓ มา & ผ่านทุกคน</span>
              </button>
            </div>
          ) : activeCategory === "public_service" ? (
            <button
              type="button"
              onClick={() => {
                sound.playWin();
                launchConfetti();
                onBulkAssess("public_service", {
                  attendance: "present",
                  hours: 2,
                  status: "pass",
                  activityName: activityTopic,
                });
                triggerSaveToast("บันทึกเข้าร่วม 2 ชม. ผ่านทุกคนแล้ว");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-success-soft)] hover:bg-[#D3EBDC] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="บันทึกว่ามาเข้าร่วมและผ่านกิจกรรมสาธารณประโยชน์ 2 ชม. ให้ทุกคน"
            >
              <CheckCheck className="h-4 w-4 stroke-[2.5]" />
              <span>✓ มา & ผ่านทุกคน (2 ชม.)</span>
            </button>
          ) : activeCategory === "reading" ||
            activeCategory === "character" ||
            activeCategory === "competency" ? (
            <button
              type="button"
              onClick={() => {
                sound.playWin();
                launchConfetti();
                onBulkAssess(activeCategory, "3");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="บันทึกผลการประเมินระดับ 3 (ดีเยี่ยม) ให้ทุกคน"
            >
              <Sparkles className="h-4 w-4 stroke-[2.5]" />
              <span>★ ดีเยี่ยมทุกคน (3)</span>
            </button>
          ) : activeCategory === "health" ? (
            <button
              type="button"
              onClick={() => {
                sound.playWin();
                launchConfetti();
                onBulkAssess("health", "good");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-success-soft)] hover:bg-[#D3EBDC] px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="บันทึกว่าสุขภาพปกติทุกคน"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>✓ ปกติทุกคน</span>
            </button>
          ) : null}

          {/* Quick Action 2: Reset / Clear */}
          <button
            type="button"
            onClick={() => {
              if (activeCategory === "attendance") {
                onResetAttendance();
                return;
              }
              sound.playPop();
              if (window.confirm("ต้องการรีเซ็ตข้อมูลในหมวดนี้หรือไม่?")) {
                onResetAssessments(activeCategory);
                triggerSaveToast("ล้างข้อมูลเรียบร้อย");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[#FFE4E6] hover:bg-[#FECDD3] px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
            title="ล้างข้อมูลในหมวดนี้"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
            <span>ล้าง</span>
          </button>

          {/* ★ ให้ดาวทุกคน (+1) */}
          {STARS_ENABLED && (
          <button
            type="button"
            onClick={onAwardAllStars}
            disabled={isAwardingAllStars}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] disabled:opacity-60 disabled:cursor-wait px-3.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
            title="มอบ +1 ดาวสะสมให้นักเรียนทุกคน"
          >
            <Star className="h-4 w-4 text-[var(--wc-text-primary)] fill-[#18181B]" />
            <span>{isAwardingAllStars ? "กำลังมอบดาว…" : "+1 ดาว"}</span>
          </button>
          )}

          {/* 📸 สตูดิโอถ่ายรูปนักเรียน */}
          {onOpenPhotoStudio && (
            <button
              type="button"
              onClick={onOpenPhotoStudio}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white hover:bg-[var(--wc-wash-butter)] px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="เปิดสตูดิโอถ่ายรูปนักเรียนทุกคนประจำห้อง"
            >
              <Camera className="h-4 w-4 text-[var(--wc-text-primary)]" />
              <span>ถ่ายรูปนักเรียน</span>
            </button>
          )}

          {/* 🖨️ พิมพ์ & 📥 CSV */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--wc-border)] bg-white hover:bg-[var(--wc-paper-grain)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="พิมพ์เอกสาร / ใบบันทึกนี้"
            >
              <Printer className="h-3.5 w-3.5 stroke-[2.2]" />
              <span className="hidden sm:inline">พิมพ์</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--wc-border)] bg-white hover:bg-[var(--wc-paper-grain)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer"
              title="ส่งออกรายงานเป็นไฟล์ Excel / CSV"
            >
              <Download className="h-3.5 w-3.5 stroke-[2.2]" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          </div>

          {/* 💾 บันทึก Status Toast Indicator */}
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-[0_2px_8px_rgba(91,74,50,.08)] border border-[var(--wc-border)] transition duration-300 ${
              saveToast
                ? "bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] animate-pulse"
                : "bg-white text-[var(--wc-text-primary)]/80"
            }`}
          >
            <Save className="h-3.5 w-3.5 stroke-[2.2]" />
            <span>{saveToast || "บันทึกอัตโนมัติ"}</span>
          </div>
        </div>
      </div>

      {/* ─── SPECIAL BANNER: HOMEWORK TASK SELECTOR ─── */}
      {activeCategory === "homework" && (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-white p-4 shadow-2xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-blue-600 text-white shadow-xs text-xl">
                📝
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-blue-900 uppercase tracking-wide">
                    กำลังเช็คชิ้นงาน / การบ้าน:
                  </span>
                  <span className="rounded-full bg-blue-100 text-blue-800 text-[10px] font-semibold px-2 py-0.5 border border-blue-200">
                    {activeAssignmentObj?.category === "worksheet"
                      ? "ใบงาน"
                      : activeAssignmentObj?.category === "quiz"
                      ? "แบบฝึกหัด"
                      : "การบ้าน"}
                  </span>
                  {activeAssignmentObj && (
                    <span className="text-xs font-bold text-slate-500">
                      (คะแนนเต็ม {activeAssignmentObj.maxScore || 10} คะแนน)
                    </span>
                  )}
                </div>

                {/* Dropdown Selector */}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <select
                      id="classroom-task-select"
                      value={selectedAssignmentId}
                      onChange={(e) => handleSelectAssignment(e.target.value)}
                      className="appearance-none rounded-xl border border-blue-300 bg-white pl-3 pr-8 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer max-w-[260px] sm:max-w-[340px] truncate"
                    >
                      {assignmentsList.map((a) => {
                        const count = Object.values(a.submissions || {}).filter(
                          (s) => s.status === "on_time" || s.status === "late"
                        ).length;
                        return (
                          <option key={a.id} value={a.id}>
                            {a.title} ({count}/{students.length} ส่งแล้ว)
                          </option>
                        );
                      })}
                      <option value="__custom__">✏️ กำหนดชื่องานเอง / หัวข้ออิสระ...</option>
                      <option value="__new__">➕ เพิ่มชิ้นงานใหม่เข้าระบบ...</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  </div>

                  {/* Preset quick buttons */}
                  <div className="hidden md:flex items-center gap-1 text-[11px] font-bold">
                    <span className="text-slate-500 mr-1">งานด่วน:</span>
                    {["ใบงานที่ 1", "ใบงานที่ 2", "การบ้านบทที่ 1", "แบบฝึกหัดท้ายบท"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setSelectedAssignmentId("__custom__");
                          setCustomTaskTitle(preset);
                          localStorage.setItem(`classroom_task_title_${attendanceDate}`, preset);
                          sound.playPop();
                          triggerSaveToast(`เลือกหัวข้อ: ${preset}`);
                        }}
                        className="rounded-lg border border-blue-200 bg-white hover:bg-blue-100 px-2 py-0.5 text-blue-800 transition"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAddingNewTask(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-white hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs transition active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>เพิ่มชิ้นงาน</span>
              </button>
              <Link
                href={roomScopedHref("/dashboard/assignments", activeRoomId)}
                data-room-scoped-link="assignments"
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition active:scale-95"
              >
                <span>ระบบตรวจละเอียด</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Custom Task Title Input if custom selected */}
          {selectedAssignmentId === "__custom__" && (
            <div className="mt-3 pt-3 border-t border-blue-100 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 shrink-0">พิมพ์ชื่องาน:</span>
              <input
                type="text"
                value={customTaskTitle}
                onChange={(e) => {
                  setCustomTaskTitle(e.target.value);
                  localStorage.setItem(`classroom_task_title_${attendanceDate}`, e.target.value);
                }}
                placeholder="เช่น ใบงานที่ 1 การสังเคราะห์ด้วยแสง หรือ การบ้านคณิตบทที่ 3"
                className="flex-1 rounded-xl border border-blue-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
          )}

          {/* Modal / Form: Add New Task */}
          {isAddingNewTask && (
            <div className="mt-3 pt-3 border-t border-blue-200 bg-white/80 rounded-xl p-3 flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="ชื่อชิ้นงานใหม่ เช่น ใบงานที่ 2 ระบบสุริยะ"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                autoFocus
              />
              <select
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700"
              >
                <option value="homework">การบ้าน</option>
                <option value="worksheet">ใบงาน</option>
                <option value="quiz">แบบฝึกหัด</option>
                <option value="project">โครงงาน</option>
              </select>
              <div className="flex items-center gap-1 text-xs font-bold text-slate-600">
                <span>เต็ม</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newTaskScore}
                  onChange={(e) => setNewTaskScore(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-300 px-2 py-1 text-center font-semibold"
                />
                <span>คะแนน</span>
              </div>
              <button
                type="button"
                onClick={handleCreateNewTask}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1 text-xs font-semibold text-white transition active:scale-95"
              >
                ✓ บันทึก
              </button>
              <button
                type="button"
                onClick={() => setIsAddingNewTask(false)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
              >
                ยกเลิก
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── SPECIAL BANNER: 4 ACTIVITIES TOPIC / SESSION ─── */}
      {isDevelopmentActivity && (
        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-r from-cyan-50/80 via-teal-50/40 to-white p-3.5 shadow-2xs">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-cyan-600 text-white shadow-2xs text-base">
                {activeCategory === "guidance" && "🧭"}
                {activeCategory === "scout" && "🏕️"}
                {activeCategory === "club" && "🎭"}
                {activeCategory === "public_service" && "🤝"}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-cyan-900 uppercase">
                    หัวข้อ / กิจกรรมประจำคาบนี้:
                  </span>
                  <span className="text-xs font-semibold text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-cyan-200 shadow-2xs">
                    {activityTopic || "ยังไม่ได้ระบุหัวข้อ"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingTopic(!isEditingTopic)}
                    className="text-cyan-700 hover:text-cyan-900 transition"
                    title="แก้ไขหัวข้อกิจกรรม"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-600">
                  <span>
                    เช็คชื่อเวลาเรียน: มา {stats.attPresent}/{students.length} คน (
                    {Math.round((stats.attPresent / (students.length || 1)) * 100)}%)
                  </span>
                  <span>•</span>
                  <span>
                    ประเมินผล: ผ่าน {stats.statusPass}/{students.length} คน
                  </span>
                  {activeCategory === "public_service" && (
                    <>
                      <span>•</span>
                      <span className="text-teal-800 font-semibold">
                        ชั่วโมงรวม: {stats.totalHours} ชม.
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Presets for Topic */}
            <div className="hidden lg:flex items-center gap-1 text-[11px] font-bold">
              <span className="text-slate-500 mr-1">หัวข้อแนะนำ:</span>
              {(activeCategory === "guidance"
                ? ["ค้นพบตนเอง", "วางแผนการเรียน", "สุขภาพจิต"]
                : activeCategory === "scout"
                ? ["ระเบียบแถว", "เงื่อนเชือก", "ปฐมพยาบาล"]
                : activeCategory === "club"
                ? ["ทดลองปฏิบัติ", "โครงงานกลุ่ม", "สรุปบทเรียน"]
                : ["ทำความสะอาด รร.", "บำเพ็ญประโยชน์วัด", "ปลูกต้นไม้"]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleSaveActivityTopic(preset)}
                  className="rounded-lg border border-cyan-200 bg-white hover:bg-cyan-100 px-2 py-0.5 text-cyan-900 transition"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Edit Topic Form */}
          {isEditingTopic && (
            <div className="mt-2.5 pt-2.5 border-t border-cyan-100 flex items-center gap-2">
              <input
                type="text"
                value={activityTopic}
                onChange={(e) => setActivityTopic(e.target.value)}
                placeholder="พิมพ์หัวข้อกิจกรรม หรือเรื่องที่สอนในคาบนี้..."
                className="flex-1 rounded-xl border border-cyan-300 bg-white px-3 py-1 text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-cyan-400"
                autoFocus
              />
              <button
                type="button"
                onClick={() => handleSaveActivityTopic(activityTopic)}
                className="rounded-xl bg-cyan-600 hover:bg-cyan-700 px-3 py-1 text-xs font-semibold text-white transition active:scale-95"
              >
                ✓ ตกลง
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── Search & Dynamic Summary Filter Pills ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilterKey("all")}
            className={`rounded-xl px-3 py-1.5 transition-all ${
              filterKey === "all"
                ? "bg-[var(--wc-wash-butter)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-paper-grain)]"
            }`}
          >
            ทั้งหมด {students.length} คน
          </button>

          {activeCategory === "attendance" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("present")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "present"
                    ? "bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-success-soft)]/20"
                }`}
              >
                ✓ มาเรียน {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("absent")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "absent"
                    ? "bg-[var(--wc-danger-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-danger-soft)]/20"
                }`}
              >
                ✕ ขาด {stats.statB}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("leave")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "leave"
                    ? "bg-[#38BDF8] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[#38BDF8]/20"
                }`}
              >
                ○ ลา {stats.statC}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("late")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "late"
                    ? "bg-[var(--wc-wash-butter)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-wash-butter)]/20"
                }`}
              >
                △ สาย {stats.statD}
              </button>
            </>
          ) : activeCategory === "assembly" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("present")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "present"
                    ? "bg-indigo-500 text-white border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-indigo-50"
                }`}
              >
                ✓ มาเข้าแถว {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("absent")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "absent"
                    ? "bg-[var(--wc-danger-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-danger-soft)]/20"
                }`}
              >
                ✕ ขาดแถว {stats.statB}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("late")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "late"
                    ? "bg-[var(--wc-wash-butter)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-wash-butter)]/20"
                }`}
              >
                △ สาย {stats.statD}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("leave")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "leave"
                    ? "bg-[#38BDF8] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[#38BDF8]/20"
                }`}
              >
                ○ ลา {stats.statC}
              </button>
            </>
          ) : activeCategory === "homework" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("submitted")}
                className={`rounded-xl px-3 py-1.5 transition-all ${
                  filterKey === "submitted"
                    ? "bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                    : "bg-white border border-[var(--wc-border)] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:bg-[var(--wc-success-soft)]/20"
                }`}
              >
                ✓ ส่งแล้ว {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("late")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "late"
                    ? "bg-amber-500 text-amber-950 shadow-2xs font-semibold"
                    : "bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
                }`}
              >
                ⏱️ ส่งช้า {stats.statB}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("missing")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "missing"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100"
                }`}
              >
                ✕ ยังไม่ส่ง {stats.statC}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("excused")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "excused"
                    ? "bg-slate-600 text-white shadow-2xs"
                    : "bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200"
                }`}
              >
                ⊘ ยกเว้น {stats.statD}
              </button>
            </>
          ) : isDevelopmentActivity ? (
            /* 4 Activities: Guidance, Scout, Club, Public Service */
            <>
              <button
                type="button"
                onClick={() => setFilterKey("present")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "present"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                ✓ มาเรียน {stats.attPresent}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("absent")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "absent"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100"
                }`}
              >
                ✕ ขาด {stats.attAbsent}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("leave")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "leave"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100"
                }`}
              >
                ○ ลา {stats.attLeave}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("pass")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "pass"
                    ? "bg-emerald-700 text-white shadow-2xs"
                    : "bg-emerald-50/80 border border-emerald-300 text-emerald-900 hover:bg-emerald-100"
                }`}
              >
                ★ ผ่านกิจกรรม {stats.statusPass}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("fail")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "fail"
                    ? "bg-rose-700 text-white shadow-2xs"
                    : "bg-rose-50/80 border border-rose-300 text-rose-900 hover:bg-rose-100"
                }`}
              >
                ✕ ไม่ผ่าน {stats.statusFail}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("unscored")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "unscored"
                    ? "bg-slate-700 text-white shadow-2xs"
                    : "bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200"
                }`}
              >
                ⏳ ยังไม่เช็ค {stats.unscored}
              </button>
            </>
          ) : activeCategory === "reading" ||
            activeCategory === "character" ||
            activeCategory === "competency" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("3")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "3"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                ★ ดีเยี่ยม (3) {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("2")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "2"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100"
                }`}
              >
                ◆ ดี (2) {stats.statB}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("1")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "1"
                    ? "bg-amber-500 text-amber-950 shadow-2xs font-semibold"
                    : "bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
                }`}
              >
                ● ผ่าน (1) {stats.statC}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("0")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "0"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100"
                }`}
              >
                ✕ ปรับปรุง (0) {stats.statD}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("unscored")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "unscored"
                    ? "bg-slate-700 text-white shadow-2xs"
                    : "bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200"
                }`}
              >
                ⏳ ยังไม่ประเมิน {stats.unscored}
              </button>
            </>
          ) : activeCategory === "health" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("good")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "good"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                ✓ ปกติ {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("warning")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "warning"
                    ? "bg-amber-500 text-amber-950 shadow-2xs font-semibold"
                    : "bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
                }`}
              >
                ⚠️ ตักเตือน {stats.statB}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("sick")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "sick"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100"
                }`}
              >
                🤒 ป่วย {stats.statC}
              </button>
            </>
          ) : activeCategory === "saving" ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-2xs">
              🪙 ยอดเงินออมรวมในห้อง:{" "}
              <span className="text-sm font-semibold text-amber-700">
                {stats.totalSavings.toLocaleString()} บาท
              </span>
            </div>
          ) : activeCategory === "lunch" ||
            activeCategory === "teeth" ||
            activeCategory === "milk" ? (
            <>
              <button
                type="button"
                onClick={() => setFilterKey("done")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "done"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                ✓ เรียบร้อย {stats.statA}
              </button>
              <button
                type="button"
                onClick={() => setFilterKey("undone")}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filterKey === "undone"
                    ? "bg-slate-700 text-white shadow-2xs"
                    : "bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200"
                }`}
              >
                ⏳ ยังไม่ทำ {stats.statB}
              </button>
            </>
          ) : null}
        </div>

        {/* Quick Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wc-text-primary)]/60 stroke-[2.5]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อ / เลขที่ / รหัสประจำตัว..."
            className="w-48 sm:w-60 rounded-xl border border-[var(--wc-border)] bg-white pl-8 pr-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--wc-text-primary)] hover:text-rose-600 text-xs font-semibold"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ─── Main Table Surface ─── */}
      <div className="overflow-hidden rounded-[20px] border border-[var(--wc-border)] bg-white shadow-[0_2px_8px_rgba(91,74,50,.08)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--wc-border)] bg-[var(--wc-paper-grain)] font-semibold text-[var(--wc-text-primary)]">
              <tr>
                <th className="py-3.5 px-3 text-center w-14">เลขที่</th>
                <th className="py-3.5 px-3 text-center w-24">รหัสประจำตัว</th>
                <th className="py-3.5 px-4 min-w-[170px]">ชื่อ - นามสกุล</th>

                {/* Dynamic Tracker Column Header */}
                {activeCategory === "attendance" ? (
                  <th className="py-3.5 px-4 text-center min-w-[280px]">สถานะการมาเรียน</th>
                ) : activeCategory === "assembly" ? (
                  <th className="py-3.5 px-4 text-center min-w-[280px]">
                    <div className="flex items-center justify-center gap-1.5">
                      <Flag className="h-4 w-4 text-indigo-600" />
                      <span>สถานะการเข้าแถวหน้าเสาธง</span>
                    </div>
                  </th>
                ) : activeCategory === "homework" ? (
                  <th className="py-3.5 px-4 text-center min-w-[280px]">
                    <div className="flex flex-col items-center">
                      <span>สถานะส่งงาน: &ldquo;{activeTaskTitle}&rdquo;</span>
                      <span className="text-[10px] font-normal text-slate-500">
                        {activeAssignmentObj?.dueDate ? `กำหนดส่ง: ${activeAssignmentObj.dueDate}` : `ประจำวันที่ ${attendanceDate}`}
                      </span>
                    </div>
                  </th>
                ) : isDevelopmentActivity ? (
                  <th className="py-3.5 px-4 text-center min-w-[340px]">
                    <div className="flex flex-col items-center">
                      <span>
                        {activeCategory === "guidance" && "แนะแนว: เช็คชื่อเวลาเรียน (80%) & ผลการประเมิน"}
                        {activeCategory === "scout" && "ลูกเสือ: เช็คชื่อเวลาเรียน (80%) & ผลการประเมิน"}
                        {activeCategory === "club" && "ชุมนุม: เช็คชื่อเวลาเรียน (80%) & ผลการประเมิน"}
                        {activeCategory === "public_service" && "สาธารณประโยชน์: เข้าร่วม, ชั่วโมงจิตอาสา & ผลการประเมิน"}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500">
                        {activityTopic ? `เรื่อง: "${activityTopic}"` : "หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน"}
                      </span>
                    </div>
                  </th>
                ) : activeCategory === "reading" ? (
                  <th className="py-3.5 px-4 text-center min-w-[280px]">
                    ผลการประเมินการอ่าน คิดวิเคราะห์ เขียน (4 ระดับ)
                  </th>
                ) : activeCategory === "character" ? (
                  <th className="py-3.5 px-4 text-center min-w-[320px]">
                    คุณลักษณะอันพึงประสงค์ 8 ประการตามหลักสูตร
                  </th>
                ) : activeCategory === "competency" ? (
                  <th className="py-3.5 px-4 text-center min-w-[320px]">
                    สมรรถนะสำคัญของผู้เรียน 5 ด้าน
                  </th>
                ) : activeCategory === "health" ? (
                  <th className="py-3.5 px-4 text-center min-w-[240px]">ผลการตรวจสุขภาพ / สุขอนามัย</th>
                ) : activeCategory === "saving" ? (
                  <th className="py-3.5 px-4 text-center min-w-[200px]">ยอดเงินออมวันนี้ (บาท)</th>
                ) : activeCategory === "lunch" ? (
                  <th className="py-3.5 px-4 text-center min-w-[160px]">อาหารกลางวัน</th>
                ) : activeCategory === "teeth" ? (
                  <th className="py-3.5 px-4 text-center min-w-[160px]">แปรงฟันหลังอาหาร</th>
                ) : activeCategory === "milk" ? (
                  <th className="py-3.5 px-4 text-center min-w-[160px]">ดื่มนมโรงเรียน</th>
                ) : (
                  <th className="py-3.5 px-4 text-center min-w-[180px]">การประเมิน</th>
                )}

                {STARS_ENABLED && <th className="py-3.5 px-3 text-center w-28 print:hidden">ดาวสะสม</th>}
                <th className="py-3.5 px-3 text-center w-20 print:hidden">จัดการ</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 font-bold text-slate-800">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500 font-semibold">
                    ไม่พบรายชื่อนักเรียนในหมวด/คำค้นหานี้
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st) => {
                  const studentRecord = getStudentRecord(st.id);

                  // Attendance flags
                  const isPresent = st.attendanceStatus === "present";
                  const isAbsent = st.attendanceStatus === "absent";
                  const isLate = st.attendanceStatus === "late";
                  const isLeave = st.attendanceStatus === "leave";
                  const leaveType = leaveSubTypes[st.id] || "personal";

                  return (
                    <tr key={st.id} className="hover:bg-[var(--wc-paper-grain)] border-b border-[var(--wc-border)] transition-colors">
                      {/* เลขที่ (Seat No.) */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-lg bg-[#18181B] font-semibold text-white text-xs shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                          {st.number}
                        </span>
                      </td>

                      {/* รหัสประจำตัว (Student ID) */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-white text-[var(--wc-text-primary)] border border-[var(--wc-border)] font-mono text-xs font-semibold shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                          {st.studentCode ? st.studentCode : st.number.toString().padStart(4, "0")}
                        </span>
                      </td>

                      {/* ชื่อ - นามสกุล + Avatar */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <StudentTableAvatar
                            student={st}
                            onSnapPhoto={() => onSnapStudentPhoto?.(st)}
                          />
                          <div className="min-w-0">
                            <span className="truncate font-semibold text-[var(--wc-text-primary)] text-xs sm:text-sm">
                              {st.name}
                            </span>
                            {showNickname && (
                              <span className="ml-1.5 text-xs font-bold text-[var(--wc-text-primary)]/60">
                                ({st.name.split(" ")[0]})
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* ─── DYNAMIC INTERACTIVE ASSESSMENTS BODY ─── */}

                      {/* 1. เช็คชื่อ (Attendance) */}
                      {activeCategory === "attendance" ? (
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {/* มา */}
                            <button
                              type="button"
                              onClick={() => {
                                sound.playPop();
                                onUpdateAttendance(st.id, isPresent ? null : "present");
                              }}
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] ${
                                isPresent
                                  ? "bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                                  : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:bg-[var(--wc-success-soft)]/20"
                              }`}
                            >
                              ✓ มา
                            </button>

                            {/* ขาด */}
                            <button
                              type="button"
                              onClick={() => {
                                sound.playPop();
                                onUpdateAttendance(st.id, isAbsent ? null : "absent");
                              }}
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] ${
                                isAbsent
                                  ? "bg-[var(--wc-danger-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                                  : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:bg-[var(--wc-danger-soft)]/20"
                              }`}
                            >
                              ✕ ขาด
                            </button>

                            {/* ลาป่วย */}
                            <button
                              type="button"
                              onClick={() => {
                                sound.playPop();
                                onUpdateAttendance(st.id, isLeave && leaveType === "ลาป่วย" ? null : "leave", "ลาป่วย");
                              }}
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] ${
                                isLeave && leaveType === "ลาป่วย"
                                  ? "bg-[#38BDF8] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                                  : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:bg-[#38BDF8]/20"
                              }`}
                            >
                              ○ ป่วย
                            </button>

                            {/* ลากิจ */}
                            <button
                              type="button"
                              onClick={() => {
                                sound.playPop();
                                onUpdateAttendance(st.id, isLeave && leaveType === "ลากิจ" ? null : "leave", "ลากิจ");
                              }}
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] ${
                                isLeave && leaveType === "ลากิจ"
                                  ? "bg-[#A855F7] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                                  : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:bg-[#A855F7]/20"
                              }`}
                            >
                              ○ กิจ
                            </button>

                            {/* สาย */}
                            <button
                              type="button"
                              onClick={() => {
                                sound.playPop();
                                onUpdateAttendance(st.id, isLate ? null : "late");
                              }}
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold transition-all active:translate-x-[0.5px] active:translate-y-[0.5px] ${
                                isLate
                                  ? "bg-[var(--wc-wash-butter)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
                                  : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:bg-[var(--wc-wash-butter)]/20"
                              }`}
                            >
                              △ สาย
                            </button>
                          </div>
                        </td>
                      ) : activeCategory === "assembly" ? (
                        /* 1.1 เช็คชื่อเข้าแถวหน้าเสาธง / โฮมรูม */
                        <td className="py-3 px-4">
                          {(() => {
                            const curAssembly = studentRecord.assembly;
                            const isPresent = curAssembly === "present";
                            const isAbsent = curAssembly === "absent";
                            const isLate = curAssembly === "late";
                            const isLeave = curAssembly === "leave";

                            return (
                              <div className="flex items-center justify-center gap-1.5">
                                {/* มาเข้าแถว */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "assembly", isPresent ? null : "present");
                                  }}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isPresent
                                      ? "bg-indigo-600 text-white shadow-2xs"
                                      : "border border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50"
                                  }`}
                                  title="มาเข้าแถวหน้าเสาธงทันเวลา"
                                >
                                  ✓ มา
                                </button>

                                {/* ขาดแถว */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "assembly", isAbsent ? null : "absent");
                                  }}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isAbsent
                                      ? "bg-rose-600 text-white shadow-2xs"
                                      : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                                  }`}
                                  title="ไม่มาเข้าแถว"
                                >
                                  ✕ ขาด
                                </button>

                                {/* สาย */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "assembly", isLate ? null : "late");
                                  }}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isLate
                                      ? "bg-amber-500 text-amber-950 shadow-2xs font-semibold"
                                      : "border border-amber-400 bg-white text-amber-800 hover:bg-amber-50"
                                  }`}
                                  title="มาเข้าแถวสาย"
                                >
                                  △ สาย
                                </button>

                                {/* ลา */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "assembly", isLeave ? null : "leave");
                                  }}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isLeave
                                      ? "bg-sky-600 text-white shadow-2xs"
                                      : "border border-sky-300 bg-white text-sky-800 hover:bg-sky-50"
                                  }`}
                                  title="มีใบลา / ลาป่วย / ลากิจ"
                                >
                                  ○ ลา
                                </button>
                              </div>
                            );
                          })()}
                        </td>
                      ) : activeCategory === "homework" ? (
                        /* 2. เช็คงาน / การบ้าน (ส่งแล้ว, ส่งช้า, ยังไม่ส่ง, ยกเว้น) พร้อมระบุชิ้นงานชัดเจน */
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(
                              [
                                { val: "submitted", label: "✓ ส่งแล้ว", bg: "bg-emerald-600 text-white shadow-2xs", inactive: "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" },
                                { val: "late", label: "⏱️ ส่งช้า", bg: "bg-amber-500 text-amber-950 shadow-2xs font-semibold", inactive: "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" },
                                { val: "missing", label: "✕ ยังไม่ส่ง", bg: "bg-rose-600 text-white shadow-2xs", inactive: "border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100" },
                                { val: "excused", label: "⊘ ยกเว้น", bg: "bg-slate-600 text-white shadow-2xs", inactive: "border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200" },
                              ] as const
                            ).map((b) => {
                              const hwVal = typeof studentRecord.homework === "string" ? studentRecord.homework : studentRecord.homework?.status;
                              const isSelected = hwVal === b.val;
                              return (
                                <button
                                  key={b.val}
                                  type="button"
                                  onClick={() => handleUpdateHomework(st.id, isSelected ? null : b.val)}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isSelected ? b.bg : b.inactive
                                  }`}
                                >
                                  {b.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      ) : activeCategory === "guidance" ||
                        activeCategory === "scout" ||
                        activeCategory === "club" ? (
                        /* 3. กิจกรรมพัฒนาผู้เรียน (แนะแนว, ลูกเสือ, ชุมนุม) -> เช็คชื่อเวลาเรียน (80%) + ผลประเมิน (ผ่าน/ไม่ผ่าน) */
                        <td className="py-3 px-4">
                          {(() => {
                            const actData = getActivityData(st.id, activeCategory as "guidance" | "scout" | "club");
                            const isAttPresent = actData.attendance === "present";
                            const isAttAbsent = actData.attendance === "absent";
                            const isAttLeave = actData.attendance === "leave";
                            const isAttLate = actData.attendance === "late";
                            const isPass = actData.status === "pass";
                            const isFail = actData.status === "fail";

                            return (
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {/* เช็คชื่อเวลาเรียน */}
                                <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-full border border-slate-200/90 shadow-2xs">
                                  <span className="text-[10px] font-semibold text-slate-500 pl-1.5 pr-0.5">เวลาเรียน:</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        isAttPresent ? null : "present",
                                        isAttPresent ? actData.status || null : actData.status || "pass"
                                      )
                                    }
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isAttPresent
                                        ? "bg-emerald-600 text-white shadow-2xs"
                                        : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                                    }`}
                                    title="เช็คว่ามาเรียน / เข้าร่วมกิจกรรม"
                                  >
                                    ✓ มา
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        isAttAbsent ? null : "absent",
                                        isAttAbsent ? actData.status || null : "fail"
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isAttAbsent
                                        ? "bg-rose-600 text-white shadow-2xs"
                                        : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                                    }`}
                                    title="เช็คว่าขาดกิจกรรม"
                                  >
                                    ✕ ขาด
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        isAttLeave ? null : "leave",
                                        actData.status || null
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isAttLeave
                                        ? "bg-sky-600 text-white shadow-2xs"
                                        : "border border-sky-300 bg-white text-sky-800 hover:bg-sky-50"
                                    }`}
                                    title="เช็คว่าลากิจ/ลาป่วย"
                                  >
                                    ○ ลา
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        isAttLate ? null : "late",
                                        actData.status || "pass"
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isAttLate
                                        ? "bg-amber-500 text-amber-950 shadow-2xs"
                                        : "border border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
                                    }`}
                                    title="เช็คว่ามาสาย"
                                  >
                                    △ สาย
                                  </button>
                                </div>

                                {/* ผลการประเมิน */}
                                <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-full border border-slate-200/90 shadow-2xs">
                                  <span className="text-[10px] font-semibold text-slate-500 pl-1.5 pr-0.5">ผลประเมิน:</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        actData.attendance || (isPass ? null : "present"),
                                        isPass ? null : "pass"
                                      )
                                    }
                                    className={`rounded-full px-3 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isPass
                                        ? "bg-emerald-600 text-white shadow-2xs ring-1 ring-emerald-400"
                                        : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                                    }`}
                                    title="ประเมินว่าผ่านกิจกรรม"
                                  >
                                    ✓ ผ่าน
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateActivity(
                                        st.id,
                                        activeCategory,
                                        actData.attendance || null,
                                        isFail ? null : "fail"
                                      )
                                    }
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isFail
                                        ? "bg-rose-600 text-white shadow-2xs ring-1 ring-rose-400"
                                        : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                                    }`}
                                    title="ประเมินว่าไม่ผ่านกิจกรรม"
                                  >
                                    ✕ ไม่ผ่าน
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                      ) : activeCategory === "public_service" ? (
                        /* 4. สาธารณประโยชน์ -> เช็คชื่อเข้าร่วม + ชั่วโมงจิตอาสา + ผ่าน/ไม่ผ่าน */
                        <td className="py-3 px-4 text-center">
                          {(() => {
                            const pub = getPublicServiceData(st.id);
                            const isPubPresent = pub.attendance === "present";
                            const isPubAbsent = pub.attendance === "absent";
                            const isPubLeave = pub.attendance === "leave";
                            const isPubLate = pub.attendance === "late";
                            const isPass = pub.status === "pass";

                            return (
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {/* เช็คชื่อเข้าร่วม */}
                                <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-full border border-slate-200/90 shadow-2xs">
                                  <span className="text-[10px] font-semibold text-slate-500 pl-1.5 pr-0.5">เข้าร่วม:</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePublicService(
                                        st.id,
                                        isPubPresent ? null : "present",
                                        pub.hours || 2,
                                        isPubPresent ? pub.status || null : "pass"
                                      )
                                    }
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isPubPresent
                                        ? "bg-teal-600 text-white shadow-2xs"
                                        : "border border-teal-300 bg-white text-teal-800 hover:bg-teal-50"
                                    }`}
                                  >
                                    ✓ มา
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePublicService(
                                        st.id,
                                        isPubAbsent ? null : "absent",
                                        0,
                                        "fail"
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isPubAbsent
                                        ? "bg-rose-600 text-white shadow-2xs"
                                        : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                                    }`}
                                  >
                                    ✕ ขาด
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePublicService(
                                        st.id,
                                        isPubLeave ? null : "leave",
                                        pub.hours || 0,
                                        pub.status || null
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isPubLeave
                                        ? "bg-sky-600 text-white shadow-2xs"
                                        : "border border-sky-300 bg-white text-sky-800 hover:bg-sky-50"
                                    }`}
                                  >
                                    ○ ลา
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePublicService(
                                        st.id,
                                        isPubLate ? null : "late",
                                        pub.hours || 2,
                                        "pass"
                                      )
                                    }
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                      isPubLate
                                        ? "bg-amber-500 text-amber-950 shadow-2xs"
                                        : "border border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
                                    }`}
                                  >
                                    △ สาย
                                  </button>
                                </div>

                                {/* ชั่วโมงจิตอาสา */}
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    max="20"
                                    placeholder="0"
                                    value={pub.hours || ""}
                                    onChange={(e) => {
                                      const hours = Number(e.target.value);
                                      handleUpdatePublicService(
                                        st.id,
                                        hours > 0 ? pub.attendance || "present" : pub.attendance || null,
                                        hours,
                                        hours >= 1 ? "pass" : "fail"
                                      );
                                    }}
                                    className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-center font-semibold text-xs text-slate-800 outline-none focus:border-teal-400"
                                  />
                                  <span className="text-xs text-slate-600 font-bold">ชม.</span>
                                </div>

                                {/* ผ่าน/ไม่ผ่าน */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playWin();
                                    handleUpdatePublicService(
                                      st.id,
                                      pub.attendance || "present",
                                      pub.hours || 2,
                                      isPass ? "fail" : "pass"
                                    );
                                  }}
                                  className={`rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                                    isPass
                                      ? "bg-teal-600 text-white shadow-2xs ring-1 ring-teal-400"
                                      : "border border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                                  }`}
                                >
                                  {isPass ? "✓ ผ่านเกณฑ์" : "ยังไม่ผ่าน"}
                                </button>
                              </div>
                            );
                          })()}
                        </td>
                      ) : activeCategory === "reading" ? (
                        /* 5. อ่านคิดเขียน (4 ระดับ: 3 ดีเยี่ยม, 2 ดี, 1 ผ่าน, 0 ปรับปรุง) */
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(
                              [
                                { val: "3", label: "★ 3 ดีเยี่ยม", bg: "bg-emerald-600 text-white shadow-2xs", inactive: "border border-emerald-300 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100" },
                                { val: "2", label: "◆ 2 ดี", bg: "bg-sky-600 text-white shadow-2xs", inactive: "border border-sky-300 bg-sky-50/60 text-sky-800 hover:bg-sky-100" },
                                { val: "1", label: "● 1 ผ่าน", bg: "bg-amber-500 text-amber-950 shadow-2xs font-semibold", inactive: "border border-amber-300 bg-amber-50/60 text-amber-800 hover:bg-amber-100" },
                                { val: "0", label: "✕ 0 ปรับปรุง", bg: "bg-rose-600 text-white shadow-2xs", inactive: "border border-rose-300 bg-rose-50/60 text-rose-700 hover:bg-rose-100" },
                              ] as const
                            ).map((b) => {
                              const isSelected = studentRecord.reading === b.val;
                              return (
                                <button
                                  key={b.val}
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "reading", isSelected ? null : b.val);
                                  }}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isSelected ? b.bg : b.inactive
                                  }`}
                                >
                                  {b.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      ) : activeCategory === "character" ? (
                        /* 6. คุณลักษณะอันพึงประสงค์ 8 ประการ (ระดับ 3,2,1,0 + ปุ่มเปิดดู 8 ข้อ) */
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(
                              [
                                { val: "3", label: "★ 3 ดีเยี่ยม", bg: "bg-emerald-600 text-white shadow-2xs", inactive: "border border-emerald-300 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100" },
                                { val: "2", label: "◆ 2 ดี", bg: "bg-sky-600 text-white shadow-2xs", inactive: "border border-sky-300 bg-sky-50/60 text-sky-800 hover:bg-sky-100" },
                                { val: "1", label: "● 1 ผ่าน", bg: "bg-amber-500 text-amber-950 shadow-2xs font-semibold", inactive: "border border-amber-300 bg-amber-50/60 text-amber-800 hover:bg-amber-100" },
                                { val: "0", label: "✕ 0 ปรับปรุง", bg: "bg-rose-600 text-white shadow-2xs", inactive: "border border-rose-300 bg-rose-50/60 text-rose-700 hover:bg-rose-100" },
                              ] as const
                            ).map((b) => {
                              const isSelected = studentRecord.character === b.val;
                              return (
                                <button
                                  key={b.val}
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "character", isSelected ? null : b.val);
                                  }}
                                  className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isSelected ? b.bg : b.inactive
                                  }`}
                                >
                                  {b.label}
                                </button>
                              );
                            })}

                            {/* ปุ่มเจาะลึก 8 ข้อ */}
                            {onOpenDetailModal && (
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playPop();
                                  onOpenDetailModal(st, "character");
                                }}
                                className="rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800 transition active:scale-95 shadow-2xs"
                                title="เปิดหน้าต่างประเมินแยกรายข้อ 8 คุณลักษณะ"
                              >
                                📋 8 ข้อ
                              </button>
                            )}
                          </div>
                        </td>
                      ) : activeCategory === "competency" ? (
                        /* 7. สมรรถนะสำคัญ 5 ด้าน (ระดับ 3,2,1,0 + ปุ่มเปิดดู 5 ด้าน) */
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(
                              [
                                { val: "3", label: "★ 3 ดีเยี่ยม", bg: "bg-emerald-600 text-white shadow-2xs", inactive: "border border-emerald-300 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100" },
                                { val: "2", label: "◆ 2 ดี", bg: "bg-sky-600 text-white shadow-2xs", inactive: "border border-sky-300 bg-sky-50/60 text-sky-800 hover:bg-sky-100" },
                                { val: "1", label: "● 1 ผ่าน", bg: "bg-amber-500 text-amber-950 shadow-2xs font-semibold", inactive: "border border-amber-300 bg-amber-50/60 text-amber-800 hover:bg-amber-100" },
                                { val: "0", label: "✕ 0 ปรับปรุง", bg: "bg-rose-600 text-white shadow-2xs", inactive: "border border-rose-300 bg-rose-50/60 text-rose-700 hover:bg-rose-100" },
                              ] as const
                            ).map((b) => {
                              const isSelected = studentRecord.competency === b.val;
                              return (
                                <button
                                  key={b.val}
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "competency", isSelected ? null : b.val);
                                  }}
                                  className={`rounded-full px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isSelected ? b.bg : b.inactive
                                  }`}
                                >
                                  {b.label}
                                </button>
                              );
                            })}

                            {/* ปุ่มเจาะลึก 5 ด้าน */}
                            {onOpenDetailModal && (
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playPop();
                                  onOpenDetailModal(st, "competency");
                                }}
                                className="rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800 transition active:scale-95 shadow-2xs"
                                title="เปิดหน้าต่างประเมินแยกรายด้าน 5 สมรรถนะ"
                              >
                                🎯 5 ด้าน
                              </button>
                            )}
                          </div>
                        </td>
                      ) : activeCategory === "health" ? (
                        /* 8. สุขภาพ / สุขอนามัย (ปกติ, ตักเตือน, ป่วย) */
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(
                              [
                                { val: "good", label: "✓ ปกติ/สะอาด", bg: "bg-emerald-600 text-white shadow-2xs", inactive: "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" },
                                { val: "warning", label: "⚠️ ตักเตือน", bg: "bg-amber-500 text-amber-950 shadow-2xs font-semibold", inactive: "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" },
                                { val: "sick", label: "🤒 ป่วย", bg: "bg-rose-600 text-white shadow-2xs", inactive: "border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100" },
                              ] as const
                            ).map((b) => {
                              const isSelected = studentRecord.health === b.val;
                              return (
                                <button
                                  key={b.val}
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    onUpdateAssessment(st.id, "health", isSelected ? null : b.val);
                                  }}
                                  className={`rounded-full px-3 py-0.5 text-xs font-semibold transition active:scale-95 ${
                                    isSelected ? b.bg : b.inactive
                                  }`}
                                >
                                  {b.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      ) : activeCategory === "saving" ? (
                        /* 9. เงินออม (บาท) พร้อมปุ่มด่วน */
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              placeholder="0"
                              value={studentRecord.saving ?? ""}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                onUpdateAssessment(st.id, "saving", val);
                              }}
                              className="w-18 rounded-lg border border-slate-200 px-2 py-1 text-center font-semibold text-xs text-slate-800 outline-none focus:border-amber-400"
                            />
                            <span className="text-xs text-slate-600 font-bold">บาท</span>

                            {/* Presets (+5, +10, +20) */}
                            <div className="flex items-center gap-1 ml-1">
                              {[5, 10, 20].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => {
                                    sound.playPop();
                                    const current = studentRecord.saving || 0;
                                    onUpdateAssessment(st.id, "saving", current + amt);
                                  }}
                                  className="rounded-md bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 transition active:scale-90"
                                >
                                  +{amt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </td>
                      ) : activeCategory === "lunch" ? (
                        /* 10. อาหารกลางวัน */
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              sound.playPop();
                              onToggleRoutine(st.id, "lunch");
                            }}
                            className={`rounded-full px-4 py-1 text-xs font-semibold transition active:scale-95 ${
                              dailyRoutines[st.id]?.lunch
                                ? "bg-orange-500 text-white shadow-2xs"
                                : "border border-orange-200 bg-orange-50/50 text-orange-700 hover:bg-orange-100"
                            }`}
                          >
                            {dailyRoutines[st.id]?.lunch ? "✓ ทานอาหารแล้ว" : "ยังไม่ทาน"}
                          </button>
                        </td>
                      ) : activeCategory === "teeth" ? (
                        /* 11. แปรงฟัน */
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              sound.playPop();
                              onToggleRoutine(st.id, "teeth");
                            }}
                            className={`rounded-full px-4 py-1 text-xs font-semibold transition active:scale-95 ${
                              dailyRoutines[st.id]?.teeth
                                ? "bg-teal-500 text-white shadow-2xs"
                                : "border border-teal-200 bg-teal-50/50 text-teal-700 hover:bg-teal-100"
                            }`}
                          >
                            {dailyRoutines[st.id]?.teeth ? "✓ แปรงฟันแล้ว" : "ยังไม่แปรง"}
                          </button>
                        </td>
                      ) : activeCategory === "milk" ? (
                        /* 12. ดื่มนม */
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              sound.playPop();
                              onToggleRoutine(st.id, "milk");
                            }}
                            className={`rounded-full px-4 py-1 text-xs font-semibold transition active:scale-95 ${
                              dailyRoutines[st.id]?.milk
                                ? "bg-sky-500 text-white shadow-2xs"
                                : "border border-sky-200 bg-sky-50/50 text-sky-700 hover:bg-sky-100"
                            }`}
                          >
                            {dailyRoutines[st.id]?.milk ? "✓ ดื่มนมแล้ว" : "ยังไม่ดื่ม"}
                          </button>
                        </td>
                      ) : (
                        <td className="py-3 px-4 text-center">
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                            ✓ ผ่านเกณฑ์
                          </span>
                        </td>
                      )}

                      {/* ดาวสะสม */}
                      {STARS_ENABLED && (
                      <td className="py-3 px-3 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              sound.playStarChime();
                              onAddPoint(st.id, 1);
                            }}
                            className="grid h-6 w-6 place-items-center rounded-full bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-transform text-xs font-semibold active:translate-x-[0.5px] active:translate-y-[0.5px] cursor-pointer"
                            title="เพิ่มดาว +1"
                          >
                            +
                          </button>
                          <span className="rounded-full bg-[var(--wc-wash-butter)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                            ★ {st.points}
                          </span>
                        </div>
                      </td>
                      )}

                      {/* จัดการ (Edit, Delete, Snap Photo) */}
                      <td className="py-3 px-3 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* ปุ่มถ่ายรูปนักเรียน */}
                          <button
                            type="button"
                            onClick={() => onSnapStudentPhoto?.(st)}
                            className="text-slate-500 hover:text-amber-600 transition"
                            title="ถ่ายรูป / เปลี่ยนรูปนักเรียน"
                          >
                            <Camera className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditStudent(st)}
                            className="text-slate-500 hover:text-amber-700 transition"
                            title="แก้ไขข้อมูลนักเรียน"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteStudent(st.id, st.name)}
                            className="text-slate-500 hover:text-rose-600 transition"
                            title="ลบนักเรียนคนนี้"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
