// 📌 หน้าที่: สมุดบันทึกคะแนนและตัดเกรดอัจฉริยะ (Smart Gradebook) พร้อมระบบส่งออกไฟล์ Excel ตาราง ปพ.5
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { isExplicitDemoMode } from "@/lib/attendanceReportEngine";
import { describeRoomSelection } from "@/lib/room-context/active-room";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { listStudents } from "@/lib/roster";
import {
  loadAccountGradebook,
  saveAccountGradebookAssignments,
  saveAccountGradebookScores,
  type GradebookProvenance,
} from "@/lib/account-storage/teacher-work-store";
import { LegacyImportPanel } from "@/components/account/LegacyImportPanel";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import {
  exportPP5ToExcel,
  exportPP5ToPrintPDF,
  calculateGrade,
  calculateTotalScore,
  PP5Assignment,
  PP5Student,
} from "@/lib/export-pp5";
import { exportPP5ToOfficialExcel } from "@/lib/export-pp5-excel";
import { trackResearch } from "@/lib/research/client";
import { useTeacherProfile } from "@/lib/teacher-profile";
import {
  SHARED_DEMO_CLASSROOM,
  getStoredDemoStudents,
  saveStoredDemoStudents,
  INITIAL_DEMO_STUDENTS,
} from "@/lib/demo-classroom-data";
import ImportFromAssignmentsModal from "./components/ImportFromAssignmentsModal";
import RosterManagementModal, {
  StudentAvatarBadge,
  type GradebookStudent,
} from "./components/RosterManagementModal";
import AIVisionGradingModal from "./components/AIVisionGradingModal";
import {
  GraduationCap,
  Sparkles,
  Plus,
  Download,
  Printer,
  Calculator,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  ArrowLeft,
  Star,
  Users,
  X,
  Edit2,
  Check,
} from "lucide-react";
import { useSubscription } from "@/lib/subscription";
import { LockedFeatureScreen } from "@/components/auth/LockedFeatureScreen";
import { STARS_ENABLED } from "@/lib/features";
import { BarChart3 } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";


const supabase = createClient();

interface Classroom {
  id: string;
  roomName: string;
  subjectName: string;
}

interface Student {
  id: string;
  classroomId: string;
  number: number;
  name: string;
  avatar: string;
  points: number;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  studentName: string;
  assignmentTitle: string;
  oldScore: number | null;
  newScore: number | null;
}

const DEFAULT_ASSIGNMENTS: PP5Assignment[] = [
  { id: "a1", title: "ใบงานที่ 1", category: "homework", maxScore: 10, weight: 10 },
  { id: "a2", title: "แบบฝึกหัดบทที่ 1", category: "homework", maxScore: 10, weight: 10 },
  { id: "a3", title: "สอบเก็บคะแนนย่อย", category: "quiz", maxScore: 20, weight: 15 },
  { id: "a4", title: "ชิ้นงาน/โครงงาน", category: "project", maxScore: 20, weight: 15 },
  { id: "a5", title: "จิตพิสัย", category: "behavior", maxScore: 10, weight: 10 },
  { id: "a6", title: "สอบกลางภาค", category: "midterm", maxScore: 20, weight: 15 },
  { id: "a7", title: "สอบปลายภาค", category: "final", maxScore: 30, weight: 25 },
];

const CATEGORY_MAP: Record<
  PP5Assignment["category"],
  { label: string; badgeColor: string }
> = {
  homework: { label: "การบ้าน/ใบงาน", badgeColor: "bg-[var(--wc-success-soft)] text-[var(--wc-success)] border-[#C9E3D3]" },
  quiz: { label: "สอบย่อย", badgeColor: "bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] border-[var(--wc-border)]" },
  project: { label: "ชิ้นงาน/โครงงาน", badgeColor: "bg-[var(--wc-primary-wash)] text-sky-800 border-[var(--wc-border)]" },
  midterm: { label: "สอบกลางภาค", badgeColor: "bg-[var(--wc-warning-soft)] text-[var(--wc-warning)] border-[#EED9A8]" },
  final: { label: "สอบปลายภาค", badgeColor: "bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] border-[#F3C9D0]" },
  behavior: { label: "จิตพิสัย/พฤติกรรม", badgeColor: "bg-purple-100 text-purple-800 border-purple-200" },
};

/** query เดิมของสมุดคะแนน (?classId=) ยังเปิดได้ — ถูกแปลงเป็น ?room= หลังตรวจสิทธิ์ */
const GRADEBOOK_LEGACY_ROOM_KEYS = ["classId"];

export default function GradebookPage() {
  const { profile } = useTeacherProfile();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [students, setStudents] = useState<Student[]>([]);
  const [term, setTerm] = useState<string>("1");
  const [academicYear, setAcademicYear] = useState<string>("2569");
  const [schoolName, setSchoolName] = useState<string>("โรงเรียนอนุบาลและประถมศึกษา");
  const [teacherName, setTeacherName] = useState<string>("คุณครูประจำวิชา");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [studentLoadError, setStudentLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatusText, setSaveStatusText] = useState<string>("พร้อมบันทึกอัตโนมัติ");
  const subscription = useSubscription();

  // Toast แจ้งเตือนการส่งออก ปพ.5 (Excel .xlsx)
  const [toast, setToast] = useState<{
    id: string;
    title: string;
    message: string;
    filename?: string;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 5500);
    return () => clearTimeout(timer);
  }, [toast]);

  // ซิงก์ชื่อครูผู้สอนจากโปรไฟล์ทั่วทั้งเว็บ
  useEffect(() => {
    if (profile.displayName) {
      setTeacherName(`ครู${profile.displayName}`);
    }
  }, [profile.displayName]);

  // ชิ้นงาน / การบ้าน (Assignments)
  const [assignments, setAssignments] = useState<PP5Assignment[]>(DEFAULT_ASSIGNMENTS);

  // ตารางคะแนนนักเรียน: studentId -> assignmentId -> score
  const [scores, setScores] = useState<Record<string, Record<string, number | null>>>({});

  // ประวัติการแก้ไขคะแนน (Audit Trail)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Modal เพิ่ม/แก้ไขชิ้นงาน & จัดการรายชื่อนักเรียน
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);
  const [isAIGradingModalOpen, setIsAIGradingModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<PP5Assignment | null>(null);
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [assignmentCategory, setAssignmentCategory] = useState<PP5Assignment["category"]>("homework");
  const [assignmentMaxScore, setAssignmentMaxScore] = useState<number>(10);
  const [assignmentWeight, setAssignmentWeight] = useState<number>(10);

  // แก้ไขชื่อและเลขที่นักเรียนในตารางโดยตรง (Inline Editing)
  const [inlineEditingStudentId, setInlineEditingStudentId] = useState<string | null>(null);
  const [inlineTempName, setInlineTempName] = useState<string>("");
  const [inlineEditingNumberId, setInlineEditingNumberId] = useState<string | null>(null);
  const [inlineTempNumber, setInlineTempNumber] = useState<number>(1);

  // 1. ห้องเรียนของบัญชีจาก Roster contract (SYSTEM-5 B4) — ?room= (หรือ ?classId= เดิม) / ค่าที่จำไว้เป็นเพียงตัวเลือก
  //    ห้องที่ไม่ใช่ของบัญชี → forbidden ไม่เลือกห้องอื่นแทน; ห้องตัวอย่างเฉพาะโหมดตัวอย่าง explicit
  const [demoRooms] = useState<Classroom[] | null>(() =>
    typeof window !== "undefined" && isExplicitDemoMode() ? [SHARED_DEMO_CLASSROOM] : null
  );
  const roomCtx = useActiveRoom<Classroom>({ demoRooms, legacyUrlKeys: GRADEBOOK_LEGACY_ROOM_KEYS });
  const roomSelection = roomCtx.selection;
  useEffect(() => {
    if (roomSelection.status === "loading") {
      setIsLoading(true);
      setClassrooms([]);
      setSelectedClassId("");
      setStudents([]);
      return;
    }
    if (roomSelection.status === "unselected" && roomSelection.rooms.length > 0) {
      roomCtx.select(roomSelection.rooms[0].id);
      return;
    }
    setClassrooms("rooms" in roomSelection ? roomSelection.rooms : []);
    // ใช้เฉพาะห้องที่ตรวจแล้ว; ไม่มีห้อง/ไม่มีสิทธิ์/ยังไม่เลือก → ไม่โหลดข้อมูลห้องใด
    setSelectedClassId(roomSelection.status === "selected" ? roomSelection.room.id : "");
    if (roomSelection.status !== "selected") {
      setStudents([]);
      setIsLoading(false);
    }
    // roomCtx.select เปลี่ยนเฉพาะเมื่อ roster เปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomSelection]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("openImport") === "1") setIsImportModalOpen(true);
  }, []);

  // 2. โหลดนักเรียน ชิ้นงาน และคะแนนเมื่อเปลี่ยนห้องเรียน
  // B5A: ทุกแหล่งผูกกับบัญชีที่ยืนยันแล้ว (authUserId) + ห้องที่ตรวจแล้ว — เปลี่ยนบัญชี/ห้องระหว่างรอ → ทิ้งผลเดิม
  const authUserId = roomCtx.userId;
  const authUserIdRef = useRef(authUserId);
  authUserIdRef.current = authUserId;
  const [storageError, setStorageError] = useState<string | null>(null);
  const [serverSyncNote, setServerSyncNote] = useState<string | null>(null);
  const [scoreProvenance, setScoreProvenance] = useState<GradebookProvenance | null>(null);
  const classroomDataRequestRef = useRef(0);
  const loadClassroomData = useCallback(async (classId: string) => {
    // B4: ผลของห้องก่อนหน้าที่กลับมาช้าต้องไม่ทับห้องปัจจุบัน · B5A: และต้องเป็นบัญชีเดิม
    const requestId = ++classroomDataRequestRef.current;
    const owner = authUserIdRef.current;
    const isCurrent = () => requestId === classroomDataRequestRef.current && authUserIdRef.current === owner;
    if (!classId) return;
    const isDemoRoom = classId === SHARED_DEMO_CLASSROOM.id && roomCtx.roster?.source === "demo";
    setIsLoading(true);
    setStudentLoadError(null);
    setStorageError(null);
    setServerSyncNote(null);
    setScoreProvenance(null);
    // ห้องใหม่: ไม่แสดงนักเรียน/ชิ้นงาน/คะแนนของห้องก่อนหน้าระหว่างโหลด
    setStudents([]);
    setScores({});
    setAssignments(DEFAULT_ASSIGNMENTS);
    try {
      let mappedStudents: Student[] = [];

      if (isDemoRoom) {
        mappedStudents = getStoredDemoStudents().map((s) => ({
          id: s.id,
          classroomId: s.classId,
          number: s.number,
          name: s.name,
          avatar: s.avatar || "🧒🏻",
          points: s.points,
        }));
      } else {
        // B5A: รายชื่อผ่าน Roster contract (ตรวจบัญชี + อ่านครบทุกหน้า; หน้าใดล้ม = error ไม่ใช้ผลบางส่วน)
        const roster = await listStudents(supabase, [classId], { expectedUserId: owner });
        if (!isCurrent()) return;
        if (roster.userId && roster.userId !== owner) return;
        if (roster.status !== "ready" && roster.status !== "empty") {
          setStudents([]);
          setStudentLoadError(
            roster.status === "forbidden"
              ? "ห้องนี้ไม่อยู่ในบัญชีที่เข้าสู่ระบบ จึงไม่แสดงรายชื่อ"
              : `โหลดรายชื่อนักเรียนไม่สำเร็จ${roster.message ? `: ${roster.message}` : ""} กรุณาลองใหม่`
          );
          return;
        }
        mappedStudents = roster.data
          .filter((s) => s.roomId === classId)
          .map((s) => ({ id: s.id, classroomId: s.roomId, number: s.number, name: s.name, avatar: "", points: s.points }));
      }

      // ปรับปรุงและทำความสะอาดรายชื่อ: ตัด "avatar-X " หากติดมา และใส่ชื่อทางการหากเป็นคำทดสอบ
      mappedStudents = mappedStudents.map((s, idx) => {
        let cleanName = (s.name || "").trim().replace(/^avatar-\d+\s*/i, "").trim();
        // ชื่อตัวอย่างแทนชื่อทดสอบใช้เฉพาะห้องตัวอย่าง — นักเรียนจริงคงชื่อที่บันทึกไว้
        const fallbackItem = isDemoRoom
          ? INITIAL_DEMO_STUDENTS.find((init) => init.id === s.id || init.number === s.number)
          : undefined;
        if (isDemoRoom && (!cleanName || ["บาส", "บา", "ดา", "ทอม"].includes(cleanName))) {
          cleanName = fallbackItem?.name || `ด.ช. นักเรียน ${idx + 1}`;
        }
        return {
          ...s,
          name: cleanName,
          avatar: s.avatar || (idx % 2 === 0 ? "avatar-1" : "avatar-5"),
        };
      });

      setStudents(mappedStudents);

      if (isDemoRoom) {
        // โหมดตัวอย่าง explicit เท่านั้น: คะแนนตัวอย่างอยู่ในหน่วยความจำ ไม่เขียนลง storage ไม่ส่ง server
        const initialScores: Record<string, Record<string, number | null>> = {};
        mappedStudents.forEach((student, index) => {
          initialScores[student.id] = {
            a1: Math.min(10, Math.max(6, 10 - (index % 3))),
            a2: Math.min(10, Math.max(5, 9 - (index % 4))),
            a3: Math.min(20, Math.max(11, 18 - (index % 5))),
            a4: Math.min(20, Math.max(12, 19 - (index % 4))),
            a5: Math.min(10, Math.max(5, Math.min(10, student.points || 8))),
            a6: Math.min(20, Math.max(9, 17 - (index % 6))),
            a7: Math.min(30, Math.max(13, 26 - (index % 8))),
          };
        });
        setScores(initialScores);
        return;
      }

      // ชิ้นงาน/คะแนนของบัญชีนี้ในห้องนี้ (ไม่อ่านคีย์ global เดิม; ยังไม่มี = โครงเริ่มต้น + คะแนนว่าง)
      const local = loadAccountGradebook(owner, classId);
      if (!local.ok) {
        setStorageError(`อ่านสมุดคะแนนในเครื่องไม่สำเร็จ: ${local.message}`);
        return;
      }
      setAssignments(local.value.assignments?.length ? local.value.assignments : DEFAULT_ASSIGNMENTS);
      setScores(local.value.scores ?? {});
      setScoreProvenance(local.value.provenance);

      // server (ตรวจบัญชี + เจ้าของห้องฝั่ง server) — ผลล้มเหลวไม่ทับข้อมูลในเครื่อง และแจ้งตามจริง
      // ข้อมูลที่บันทึกในเครื่องของบัญชีนี้ไม่ถูกทับเงียบ: server ใช้เติมเฉพาะห้องที่ยังไม่มีบันทึกในเครื่อง
      const hasLocalRecord = !!local.value.assignments || !!local.value.scores;
      try {
        const res = await fetch(`/api/gradebook?classId=${encodeURIComponent(classId)}`, { cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (!isCurrent()) return;
        if (!res.ok || !body?.ok) {
          setServerSyncNote(`ยังไม่ได้ซิงค์กับ server: ${body?.message || `HTTP ${res.status}`}`);
          return;
        }
        const srv = body.data;
        if (!srv || hasLocalRecord) return;
        if (Array.isArray(srv.assignments) && srv.assignments.length > 0) {
          setAssignments(srv.assignments);
          const saved = saveAccountGradebookAssignments(owner, classId, srv.assignments);
          if (!saved.ok) setStorageError(`บันทึกชิ้นงานลงเครื่องไม่สำเร็จ: ${saved.message}`);
        }
        if (srv.scores && typeof srv.scores === "object" && Object.keys(srv.scores).length > 0) {
          setScores(srv.scores);
          const saved = saveAccountGradebookScores(owner, classId, srv.scores);
          if (!saved.ok) setStorageError(`บันทึกคะแนนลงเครื่องไม่สำเร็จ: ${saved.message}`);
        }
      } catch {
        if (isCurrent()) setServerSyncNote("ยังไม่ได้ซิงค์กับ server (เชื่อมต่อไม่ได้)");
      }
    } catch (err) {
      if (!isCurrent()) return;
      console.error("Error loading students:", err);
      setStudents([]);
      setStudentLoadError("โหลดข้อมูลห้องเรียนไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedClassId && authUserId) {
      loadClassroomData(selectedClassId);
    } else {
      // ไม่มีห้องที่ตรวจแล้ว/ไม่มีตัวตน (เปลี่ยนบัญชี/ห้อง/หมดสิทธิ์): ผลที่ค้างอยู่ห้ามเขียน state หรือ storage
      classroomDataRequestRef.current++;
      setScores({});
      setAssignments(DEFAULT_ASSIGNMENTS);
      setScoreProvenance(null);
    }
  }, [selectedClassId, authUserId, loadClassroomData]);

  const isDemoSelection = selectedClassId === SHARED_DEMO_CLASSROOM.id && roomCtx.roster?.source === "demo";

  /** บันทึกคะแนนลงส่วนของบัญชีนี้ — ไม่สำเร็จ = แจ้ง ไม่แสดงว่าบันทึกแล้ว (ห้องตัวอย่างไม่บันทึก) */
  const persistScoresLocal = (next: Record<string, Record<string, number | null>>): boolean => {
    if (!selectedClassId || isDemoSelection) return true;
    const saved = saveAccountGradebookScores(authUserId, selectedClassId, next);
    if (!saved.ok) {
      setStorageError(`บันทึกคะแนนไม่สำเร็จ: ${saved.message}`);
      setSaveStatusText("บันทึกไม่สำเร็จ");
      return false;
    }
    setStorageError(null);
    return true;
  };

  /** ส่งสมุดคะแนนไป server (ตรวจบัญชี/ห้อง/รหัสนักเรียนฝั่ง server) — แจ้งผลตามจริง */
  const postGradebookToServer = (nextAssignments: PP5Assignment[], nextScores: Record<string, Record<string, number | null>>) => {
    if (!selectedClassId || isDemoSelection) return;
    const classId = selectedClassId;
    const owner = authUserId;
    void fetch("/api/gradebook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, assignments: nextAssignments, scores: nextScores }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (authUserIdRef.current !== owner) return;
        setServerSyncNote(res.ok && body?.ok ? null : `ยังไม่ได้ซิงค์กับ server: ${body?.message || `HTTP ${res.status}`}`);
      })
      .catch(() => {
        if (authUserIdRef.current === owner) setServerSyncNote("ยังไม่ได้ซิงค์กับ server (เชื่อมต่อไม่ได้)");
      });
  };

  // Helper บันทึกรายการชิ้นงานลงส่วนของบัญชีนี้ และ Server
  const persistAssignments = (updated: PP5Assignment[]) => {
    if (selectedClassId && !isDemoSelection) {
      const saved = saveAccountGradebookAssignments(authUserId, selectedClassId, updated);
      if (!saved.ok) {
        setStorageError(`บันทึกชิ้นงานไม่สำเร็จ: ${saved.message}`);
        setSaveStatusText("บันทึกไม่สำเร็จ");
        return;
      }
      setStorageError(null);
    }
    setAssignments(updated);
    postGradebookToServer(updated, scores);
  };

  // จัดการบันทึกรายชื่อนักเรียน (จากโมดอล หรือการแก้ไขโดยตรง)
  const handleSaveStudents = (newStudents: Student[]) => {
    setStudents(newStudents);
    // บันทึกลง Demo Store เพื่อแชร์ไปยังหน้า Classroom, Live Arena, และ Reports
    saveStoredDemoStudents(
      newStudents.map((s) => ({
        id: s.id,
        classId: s.classroomId || selectedClassId || SHARED_DEMO_CLASSROOM.id,
        name: s.name,
        number: s.number,
        studentCode: String(100 + s.number),
        points: s.points,
        avatar: s.avatar,
      }))
    );

    // บันทึกลง Supabase หากเชื่อมต่ออยู่
    try {
      newStudents.forEach(async (s) => {
        await supabase.from("students").upsert({
          id: s.id,
          classroom_id: s.classroomId || selectedClassId,
          name: s.name,
          number: s.number,
          avatar: s.avatar,
        });
      });
    } catch {
      /* ignore */
    }

    setSaveStatusText("บันทึกรายชื่อนักเรียนเรียบร้อย ✨");
  };

  // บันทึกคะแนนจากการสแกนด้วย Google AI Studio Vision
  const handleSaveAIGrade = (params: {
    studentId: string;
    studentName: string;
    studentNumber: number;
    assignmentId: string;
    assignmentTitle: string;
    score: number;
    maxScore: number;
  }) => {
    // B5A: บันทึกลงส่วนของบัญชีนี้ก่อน — ไม่สำเร็จ = ไม่เปลี่ยนตาราง
    const persisted = {
      ...scores,
      [params.studentId]: { ...(scores[params.studentId] || {}), [params.assignmentId]: params.score },
    };
    if (!persistScoresLocal(persisted)) return;
    postGradebookToServer(assignments, persisted);
    setScores((prev) => {
      const next = { ...prev };
      const studentScores = { ...(next[params.studentId] || {}) };
      const oldScore = studentScores[params.assignmentId] ?? null;
      studentScores[params.assignmentId] = params.score;
      next[params.studentId] = studentScores;

      // บันทึกลง Audit Trail
      const nowStr = new Date().toLocaleTimeString("th-TH", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setAuditLogs((prevLogs) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}_ai_grade`,
          timestamp: nowStr,
          studentName: params.studentName,
          assignmentTitle: `[AI Studio] ${params.assignmentTitle}`,
          oldScore,
          newScore: params.score,
        },
        ...prevLogs.slice(0, 9),
      ]);

      return next;
    });

    setSaveStatusText(`บันทึกคะแนน AI ของ ${params.studentName} สำเร็จ ✨`);
  };

  // Inline Name Editing Handlers
  const startInlineEditName = (student: Student) => {
    setInlineEditingStudentId(student.id);
    setInlineTempName(student.name);
  };

  const saveInlineEditName = (studentId: string) => {
    if (!inlineTempName.trim()) {
      setInlineEditingStudentId(null);
      return;
    }
    const updated = students.map((s) =>
      s.id === studentId ? { ...s, name: inlineTempName.trim() } : s
    );
    handleSaveStudents(updated);
    setInlineEditingStudentId(null);
    sound?.playTick?.();
  };

  // Inline Number Editing Handlers
  const startInlineEditNumber = (student: Student) => {
    setInlineEditingNumberId(student.id);
    setInlineTempNumber(student.number);
  };

  const saveInlineEditNumber = (studentId: string) => {
    const nextNum = Number(inlineTempNumber) || 1;
    const updated = students.map((s) =>
      s.id === studentId ? { ...s, number: nextNum } : s
    );
    updated.sort((a, b) => a.number - b.number);
    handleSaveStudents(updated);
    setInlineEditingNumberId(null);
    sound?.playTick?.();
  };

  // 3. จัดการคะแนน (Inline Edit & Auto-save + Audit Trail)
  const handleScoreChange = (studentId: string, assignmentId: string, value: string) => {
    const numValue = value.trim() === "" ? null : Number(value);
    const targetAssignment = assignments.find((a) => a.id === assignmentId);
    const max = targetAssignment ? targetAssignment.maxScore : 100;

    let finalScore = numValue;
    if (finalScore !== null) {
      if (isNaN(finalScore)) return;
      if (finalScore < 0) finalScore = 0;
      if (finalScore > max) finalScore = max;
    }

    const oldScore = scores[studentId]?.[assignmentId] ?? null;
    const studentObj = students.find((s) => s.id === studentId);

    // B5A: 0 คือคะแนน, ว่าง = null · บันทึกลงส่วนของบัญชีนี้ก่อน ไม่สำเร็จ = ไม่เปลี่ยนตาราง
    const updated = {
      ...scores,
      [studentId]: {
        ...(scores[studentId] || {}),
        [assignmentId]: finalScore,
      },
    };
    if (!persistScoresLocal(updated)) return;
    setScores(updated);
    postGradebookToServer(assignments, updated);

    // บันทึก Audit Trail
    if (studentObj && targetAssignment && oldScore !== finalScore) {
      const nowStr = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setAuditLogs((prev) => [
        {
          id: `${Date.now()}_${Math.random()}`,
          timestamp: nowStr,
          studentName: studentObj.name,
          assignmentTitle: targetAssignment.title,
          oldScore,
          newScore: finalScore,
        },
        ...prev.slice(0, 9),
      ]);
    }

    setIsSaving(true);
    setSaveStatusText("กำลังบันทึก...");
    setTimeout(() => {
      setIsSaving(false);
      setSaveStatusText("บันทึกข้อมูลอัตโนมัติเรียบร้อย");
    }, 350);
  };

  // 3.1 ดึงคะแนนดาวสะสมจากห้องเรียนมาแปลงเป็นคะแนนจิตพิสัยอัตโนมัติ
  const handleSyncStarPointsToBehavior = () => {
    let behaviorAssignment = assignments.find((a) => a.category === "behavior");
    const updatedAssignments = [...assignments];

    if (!behaviorAssignment) {
      behaviorAssignment = {
        id: `a_beh_${Date.now()}`,
        title: "จิตพิสัย (แปลงจากดาวสะสม)",
        category: "behavior",
        maxScore: 10,
        weight: 10,
      };
      updatedAssignments.push(behaviorAssignment);
      persistAssignments(updatedAssignments);
    }

    const targetId = behaviorAssignment.id;
    const maxScore = behaviorAssignment.maxScore;

    const nextScores = { ...scores };
    students.forEach((student) => {
      // แปลงดาวสะสมเป็นคะแนนเต็ม maxScore (เช่น 10 ดาว = เต็ม 10)
      const converted = Math.min(maxScore, Math.max(0, student.points));
      nextScores[student.id] = {
        ...(nextScores[student.id] || {}),
        [targetId]: converted,
      };
    });
    if (!persistScoresLocal(nextScores)) return;
    setScores(nextScores);
    postGradebookToServer(assignments, nextScores);

    sound.playStarChime();
    setSaveStatusText("ซิงก์ดาวสะสมเป็นคะแนนจิตพิสัยสำเร็จ! ⭐");
  };

  // 4. เพิ่ม / แก้ไข ชิ้นงาน
  const handleOpenAddAssignment = () => {
    setEditingAssignment(null);
    setAssignmentTitle("");
    setAssignmentCategory("homework");
    setAssignmentMaxScore(10);
    setAssignmentWeight(10);
    setIsAssignmentModalOpen(true);
  };

  const handleOpenEditAssignment = (assignment: PP5Assignment) => {
    setEditingAssignment(assignment);
    setAssignmentTitle(assignment.title);
    setAssignmentCategory(assignment.category);
    setAssignmentMaxScore(assignment.maxScore);
    setAssignmentWeight(assignment.weight);
    setIsAssignmentModalOpen(true);
  };

  const handleSaveAssignment = () => {
    if (!assignmentTitle.trim()) return;

    if (editingAssignment) {
      const updated = assignments.map((a) =>
        a.id === editingAssignment.id
          ? {
              ...a,
              title: assignmentTitle.trim(),
              category: assignmentCategory,
              maxScore: Number(assignmentMaxScore) || 10,
              weight: Number(assignmentWeight) || 10,
            }
          : a
      );
      persistAssignments(updated);
    } else {
      const newId = `a_${Date.now()}`;
      const newAssignment: PP5Assignment = {
        id: newId,
        title: assignmentTitle.trim(),
        category: assignmentCategory,
        maxScore: Number(assignmentMaxScore) || 10,
        weight: Number(assignmentWeight) || 10,
      };
      persistAssignments([...assignments, newAssignment]);
      sound.playPointUp();
    }

    setIsAssignmentModalOpen(false);
  };

  const handleDeleteAssignment = (id: string) => {
    if (confirm("คุณต้องการลบชิ้นงานนี้ใช่หรือไม่? (คะแนนของชิ้นงานนี้จะถูกนำออกจากการคำนวณ)")) {
      const updated = assignments.filter((a) => a.id !== id);
      persistAssignments(updated);
      sound.playWarning();
    }
  };

  // 5. คำนวณผลลัพธ์ของนักเรียนและสถิติภาพรวม
  const currentClassroom = classrooms.find((c) => c.id === selectedClassId);

  const studentComputed = useMemo(() => {
    // ยังไม่มีใครถูกบันทึกคะแนนเลย (ต้นภาค) → ยังไม่ตัดสินว่าใครเสี่ยง (เดิมทั้งห้องขึ้นกลุ่มเสี่ยงเพราะ "ขาดส่ง" ทุกชิ้น)
    const anyScoreEntered = students.some((s) =>
      assignments.some((a) => {
        const v = scores[s.id]?.[a.id];
        return v !== null && v !== undefined;
      })
    );
    return students.map((s) => {
      const studentScores = scores[s.id] || {};
      const totalScore = calculateTotalScore(studentScores, assignments);
      const gradeResult = calculateGrade(totalScore);
      const missingCount = assignments.filter(
        (a) => studentScores[a.id] === null || studentScores[a.id] === undefined
      ).length;
      const isAtRisk = anyScoreEntered && (totalScore < 55 || missingCount >= 2);

      return {
        ...s,
        totalScore,
        gradeResult,
        missingCount,
        isAtRisk,
      };
    });
  }, [students, scores, assignments]);

  const totalWeight = useMemo(() => {
    return assignments.reduce((sum, a) => sum + (a.weight || 0), 0);
  }, [assignments]);

  const stats = useMemo(() => {
    const count = studentComputed.length;
    const dist: Record<string, number> = {
      "4.0": 0, "3.5": 0, "3.0": 0, "2.5": 0,
      "2.0": 0, "1.5": 0, "1.0": 0, "0": 0,
    };

    if (count === 0) {
      return { mean: 0, max: 0, min: 0, passCount: 0, riskCount: 0, sd: 0, dist };
    }

    const totals = studentComputed.map((s) => s.totalScore);
    const mean = totals.reduce((a, b) => a + b, 0) / count;
    const max = Math.max(...totals);
    const min = Math.min(...totals);
    const passCount = studentComputed.filter((s) => s.gradeResult.passed).length;
    const riskCount = studentComputed.filter((s) => s.isAtRisk).length;
    const variance =
      count > 1 ? totals.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (count - 1) : 0;
    const sd = Math.sqrt(variance);

    studentComputed.forEach((s) => {
      dist[s.gradeResult.grade] = (dist[s.gradeResult.grade] || 0) + 1;
    });

    return { mean, max, min, passCount, riskCount, sd, dist };
  }, [studentComputed]);

  // 6. กด Export Excel ปพ.5 ฉบับสมบูรณ์ ๕ ชีตมาตรฐาน (.xlsx)
  const handleExportOfficialExcel = async () => {
    if (!currentClassroom) return;
    trackResearch("gradebook_exported", { kind: "pp5_excel" }); // สถิติวิจัย (เฉพาะครูที่ยินยอม)
    sound.playWin();
    launchConfetti();

    const pp5Students: PP5Student[] = studentComputed.map((s) => ({
      id: s.id,
      number: s.number,
      name: s.name,
      scores: scores[s.id] || {},
    }));

    await exportPP5ToOfficialExcel({
      schoolName: profile.schoolName || schoolName,
      educationalServiceArea: profile.educationalServiceArea,
      roomName: currentClassroom.roomName,
      subjectName: currentClassroom.subjectName,
      teacherName: profile.fullName || teacherName,
      academicHeadName: profile.academicHeadName,
      directorName: profile.directorName,
      coHomeroomTeacherName: profile.coHomeroomTeacherName,
      customSignatureName: profile.customSignatureName,
      customSignaturePosition: profile.customSignaturePosition,
      academicYear,
      term,
      assignments,
      students: pp5Students,
    });

    const cleanSubject = currentClassroom.subjectName.replace(/\s+/g, "_");
    const cleanRoom = currentClassroom.roomName.replace(/\s+/g, "_");
    const filename = `ปพ5_${cleanSubject}_${cleanRoom}_เทอม${term}_${academicYear}.xlsx`;

    setToast({
      id: String(Date.now()),
      title: "ส่งออกไฟล์ ปพ.5 (Excel .xlsx) สำเร็จ! 🎉",
      message: `สร้างเอกสารมาตรฐาน ปพ.5 สมบูรณ์แบบ ๕ ชีต พร้อมตารางสถิติและผลการประเมิน`,
      filename,
    });

    setSaveStatusText("ส่งออกไฟล์ ปพ.5 (Excel .xlsx) ๕ ชีตมาตรฐาน เรียบร้อย 📗");
  };

  // 6.2 พิมพ์ / บันทึก PDF ปพ.5 มาตรฐาน สพฐ. (TH Sarabun New 16pt, ขอบสันปก 20mm)
  const handlePrintPdfPP5 = () => {
    if (!currentClassroom) return;
    sound.playWin();

    const pp5Students: PP5Student[] = studentComputed.map((s) => ({
      id: s.id,
      number: s.number,
      name: s.name,
      scores: scores[s.id] || {},
    }));

    exportPP5ToPrintPDF({
      schoolName: profile.schoolName || schoolName,
      educationalServiceArea: profile.educationalServiceArea,
      roomName: currentClassroom.roomName,
      subjectName: currentClassroom.subjectName,
      teacherName: profile.fullName || teacherName,
      academicHeadName: profile.academicHeadName,
      directorName: profile.directorName,
      coHomeroomTeacherName: profile.coHomeroomTeacherName,
      customSignatureName: profile.customSignatureName,
      customSignaturePosition: profile.customSignaturePosition,
      academicYear,
      term,
      assignments,
      students: pp5Students,
    });
  };

  // 6.1 กด Export Excel ปพ.5 แบบตารางย่อ (.xls)
  const handleExportExcel = () => {
    if (!currentClassroom) return;
    sound.playWin();
    launchConfetti();

    const pp5Students: PP5Student[] = studentComputed.map((s) => ({
      id: s.id,
      number: s.number,
      name: s.name,
      scores: scores[s.id] || {},
    }));

    exportPP5ToExcel({
      schoolName: profile.schoolName || schoolName,
      educationalServiceArea: profile.educationalServiceArea,
      roomName: currentClassroom.roomName,
      subjectName: currentClassroom.subjectName,
      teacherName: profile.fullName || teacherName,
      academicHeadName: profile.academicHeadName,
      directorName: profile.directorName,
      coHomeroomTeacherName: profile.coHomeroomTeacherName,
      customSignatureName: profile.customSignatureName,
      customSignaturePosition: profile.customSignaturePosition,
      academicYear,
      term,
      assignments,
      students: pp5Students,
    });
  };

  const isExpired = Boolean(subscription.expiresAt && subscription.daysRemaining <= 0);
  if (isExpired) {
    return (
      <LockedFeatureScreen
        featureName="สมุดคะแนนและตัดเกรด ปพ.5 📊"
        description="สิทธิ์การใช้งาน Class+ PRO ของคุณครูหมดอายุแล้ว กรุณากรอกรหัสโค้ดหรือต่ออายุสิทธิ์เพื่อใช้งานสมุดคะแนนและตัดเกรด ปพ.5 ต่อเนื่อง"
      />
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[var(--wc-paper)] pb-24 pt-16 lg:pt-8 text-[var(--wc-text-primary)]">
      <div aria-hidden="true" className="wc-wash -left-[170px] -top-[120px] h-[320px] w-[480px]" style={{ background: "var(--wc-wash-lilac)", opacity: 0.5 }} />
      <div className="relative z-[1] mx-auto max-w-[1500px] space-y-5 px-4 sm:px-6 lg:px-8">
        {/* ─── หัวหน้า (PHASE-1 แบบ Gradebook) ─── */}
        <header className="relative flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[1_1_300px]">
            <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-[var(--wc-text-muted)] no-underline hover:text-[var(--wc-primary)]">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>วันนี้</span>
            </Link>
            <h1 className="m-0 text-2xl font-bold sm:text-[28px] font-[family-name:var(--font-prompt)]">
              สมุดคะแนน ปพ.5{currentClassroom ? ` · ${currentClassroom.roomName}` : ""}
            </h1>
            <p className="m-0 text-sm text-[var(--wc-text-muted)]">
              บันทึกคะแนน ตัดเกรดอัตโนมัติ และส่งออกแบบ ปพ.5 · ครู{profile.displayName}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportOfficialExcel}
            disabled={students.length === 0}
            className="wc-btn inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            title="ส่งออกรายงานผลการพัฒนาคุณภาพผู้เรียน ปพ.5 ฉบับสมบูรณ์ (Excel .xlsx) ๕ ชีตมาตรฐาน"
          >
            ส่งออก ปพ.5 (Excel 5 ชีต)
          </button>
        </header>

        {/* ─── แถบคำสั่ง ─── */}
        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsImportModalOpen(true);
              sound.playPop();
            }}
            className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            ดึงคะแนนจากการบ้าน
          </button>
          {STARS_ENABLED && (
          <button type="button" onClick={handleSyncStarPointsToBehavior} disabled={students.length === 0} className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40">
            <Star className="h-4 w-4 text-[var(--wc-secondary)]" />
            ดึงดาวห้องเรียน
          </button>
          )}
          <button type="button" onClick={handleOpenAddAssignment} className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40">
            <Plus className="h-4 w-4" />
            เพิ่มชิ้นงาน/สอบ
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAIGradingModalOpen(true);
              sound.playPop();
            }}
            className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            title="สแกนตรวจข้อสอบหรือการบ้านด้วย Google AI Studio (Gemini Multimodal Vision) บันทึกคะแนนเข้า ปพ.5 ทันที"
          >
            <Sparkles className="h-4 w-4 text-[var(--wc-primary)]" />
            ตรวจข้อสอบด้วย AI
          </button>
          <span className="hidden flex-1 lg:block" />
          <button
            type="button"
            onClick={handlePrintPdfPP5}
            disabled={students.length === 0}
            className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            title="พิมพ์ตารางคะแนนและผลการประเมิน หรือบันทึกเป็นไฟล์ PDF เข้าเล่มได้ทันที"
          >
            <Printer className="h-4 w-4" />
            พิมพ์ / PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={students.length === 0}
            className="wc-btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            title="ส่งออกเฉพาะตารางคะแนนแบบย่อ (.xls HTML table)"
          >
            <FileSpreadsheet className="h-4 w-4" />
            ตารางคะแนนย่อ (.xls)
          </button>
        </div>

        {roomCtx.roster?.source === "demo" && (
          <p data-room-state="demo" className="rounded-2xl border border-[#EED9A8] bg-[var(--wc-warning-soft)] px-4 py-3 text-xs font-bold text-[var(--wc-warning)]">
            โหมดข้อมูลตัวอย่าง — ห้องและนักเรียนในสมุดคะแนนนี้ไม่ใช่ข้อมูลจริงของบัญชี
          </p>
        )}
        {storageError && (
          <p role="alert" data-storage-state="error" className="rounded-2xl border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-4 py-3 text-xs font-bold text-[var(--wc-danger)]">
            {storageError}
          </p>
        )}
        {serverSyncNote && (
          <p role="status" data-server-sync="unsynced" className="rounded-2xl border border-[var(--wc-border)] bg-white px-4 py-3 text-xs font-semibold text-[var(--wc-text-secondary)]">
            {serverSyncNote} — คะแนนยังอยู่ในเครื่องนี้ของบัญชีนี้
          </p>
        )}
        {scoreProvenance && (
          <p role="note" data-score-provenance={scoreProvenance.source} className="rounded-2xl border border-[#EED9A8] bg-[var(--wc-warning-soft)] px-4 py-3 text-xs font-bold text-[var(--wc-warning)]">
            ⚠ สมุดคะแนนห้องนี้มีข้อมูลที่รับเข้าจากข้อมูลเก่าในเครื่อง ({scoreProvenance.importedAt.slice(0, 10)}): {scoreProvenance.note}
          </p>
        )}
        {roomCtx.roster?.source !== "demo" && roomCtx.roster?.status === "ready" && (
          <LegacyImportPanel
            userId={authUserId}
            rooms={roomCtx.roster.data}
            onImported={() => {
              if (selectedClassId) loadClassroomData(selectedClassId);
            }}
          />
        )}

        {/* ─── Filter & Setup Card ─── */}
        <div className="rounded-[20px] border border-[var(--wc-border)] bg-white p-5 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
            <div>
              <label className="mb-1.5 block font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-primary)]">
                ห้องเรียนและรายวิชา
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => roomCtx.select(e.target.value)}
                data-room-select
                disabled={classrooms.length === 0}
                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-body text-xs font-bold text-[var(--wc-text-primary)] outline-none shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:border-[#FF5A36]"
              >
                {!selectedClassId && <option value="">{classrooms.length === 0 ? "ไม่มีห้องเรียน" : "— เลือกห้องเรียน —"}</option>}
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    ห้อง {c.roomName} · {c.subjectName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-primary)]">
                ภาคเรียน
              </label>
              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-body text-xs font-bold text-[var(--wc-text-primary)] outline-none shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:border-[#FF5A36]"
              >
                <option value="1">ภาคเรียนที่ 1</option>
                <option value="2">ภาคเรียนที่ 2</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-primary)]">
                ปีการศึกษา (พ.ศ.)
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2569"
                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-body text-xs font-bold text-[var(--wc-text-primary)] outline-none shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:border-[#FF5A36]"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-primary)]">
                ชื่อโรงเรียน (แสดงบนหัว ปพ.5)
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="ชื่อโรงเรียน"
                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-body text-xs font-bold text-[var(--wc-text-primary)] outline-none shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:border-[#FF5A36]"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-primary)]">
                ชื่อครูผู้สอน (ท้ายใบ ปพ.5)
              </label>
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="ชื่อคุณครู"
                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-body text-xs font-bold text-[var(--wc-text-primary)] outline-none shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:border-[#FF5A36]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-[var(--wc-border)] pt-3 text-xs text-[var(--wc-text-muted)]">
            <div className="flex items-center gap-2">
              <span className={`inline-block h-2.5 w-2.5 rounded-full border border-[var(--wc-border)] ${isSaving ? "bg-[var(--wc-wash-butter)] animate-ping" : "bg-[var(--wc-success)]"}`} />
              <span className="font-body font-bold text-[var(--wc-text-primary)]">{saveStatusText}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-body font-bold text-[var(--wc-text-primary)]">
                สัดส่วนน้ำหนักรวมทั้งหมด:{" "}
                <span className={`rounded-lg border border-[var(--wc-border)] px-2 py-0.5 font-[family-name:var(--font-prompt)] font-semibold shadow-[0_2px_8px_rgba(91,74,50,.08)] ${totalWeight === 100 ? "bg-[var(--wc-success-soft)] text-[var(--wc-success)]" : "bg-[var(--wc-wash-butter)] text-[var(--wc-warning)]"}`}>
                  {totalWeight}% {totalWeight === 100 ? "✓ ครบ 100% ตามเกณฑ์" : "(ระบบจะเทียบสัดส่วนเป็น 100% อัตโนมัติ)"}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* ─── Metric Analytics Cards ─── */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <p className="font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-muted)]">นักเรียนทั้งหมด</p>
            <p className="mt-1 font-[family-name:var(--font-prompt)] text-2xl font-semibold text-[var(--wc-text-primary)]">
              {students.length} <span className="font-body text-xs font-bold text-[var(--wc-text-muted)]">คน</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <p className="font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-muted)]">คะแนนเฉลี่ย (Mean)</p>
            <p className="mt-1 font-[family-name:var(--font-prompt)] text-2xl font-semibold text-[var(--wc-success)]">
              {stats.mean.toFixed(1)} <span className="font-body text-xs font-bold text-[var(--wc-text-muted)]">/ 100</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <p className="font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-muted)]">ส่วนเบี่ยงเบน (S.D.)</p>
            <p className="mt-1 font-[family-name:var(--font-prompt)] text-2xl font-semibold text-[var(--wc-text-primary)]">{stats.sd.toFixed(2)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <p className="font-[family-name:var(--font-prompt)] text-xs font-bold text-[var(--wc-text-muted)]">ผ่านเกณฑ์ (เกรด 1 ขึ้นไป)</p>
            <p className="mt-1 font-[family-name:var(--font-prompt)] text-2xl font-semibold text-[var(--wc-success)]">
              {stats.passCount} <span className="font-body text-xs font-bold text-[var(--wc-text-muted)]">คน</span>
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[var(--wc-border)] bg-[var(--wc-danger-soft)] p-4 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <div className="flex items-center justify-between">
              <p className="font-[family-name:var(--font-prompt)] text-xs font-semibold text-[var(--wc-danger)]">กลุ่มเสี่ยง / ต้องติดตาม</p>
              <span className="rounded-full border border-[var(--wc-border)] bg-rose-200 px-2 py-0.5 font-[family-name:var(--font-prompt)] text-[10px] font-semibold text-[var(--wc-danger)]">
                Early Warning
              </span>
            </div>
            <p className="mt-1 font-[family-name:var(--font-prompt)] text-2xl font-semibold text-[var(--wc-danger)]">
              {stats.riskCount} <span className="font-body text-xs font-bold text-[var(--wc-danger)]">คน</span>
            </p>
          </div>
        </div>

        {/* ─── Interactive Gradebook Spreadsheet Matrix ─── */}
        <div className="overflow-hidden rounded-[20px] border border-[var(--wc-border)] bg-white shadow-[0_2px_8px_rgba(91,74,50,.08)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--wc-border)] bg-[#FFF9E6] p-4 sm:p-5">
            <div>
              <h2 className="font-[family-name:var(--font-prompt)] text-lg font-semibold text-[var(--wc-text-primary)]">
                ตารางกรอกคะแนนเก็บ & คำนวณเกรดอัตโนมัติ ({assignments.length} รายการ)
              </h2>
              <p className="mt-0.5 font-body text-xs text-[var(--wc-text-secondary)]">
                คลิกช่องคะแนนเพื่อกรอกตัวเลขหรือแก้ไขได้ทันที · สีเขียว = เต็ม · สีแดง = 0 หรือขาดส่ง
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsRosterModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2 font-[family-name:var(--font-prompt)] text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition hover:bg-[var(--wc-paper-grain)]"
              >
                <Users className="h-3.5 w-3.5 text-[var(--wc-warning)]" />
                <span>👥 จัดการรายชื่อ ({students.length})</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAddAssignment}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-wash-butter)] px-3.5 py-2 font-[family-name:var(--font-prompt)] text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition hover:bg-[var(--wc-wash-butter)]"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--wc-success)]" />
                <span>+ เพิ่มช่องคะแนนใหม่</span>
              </button>
            </div>
          </div>

          {roomSelection.status !== "selected" && roomSelection.status !== "unselected" && describeRoomSelection(roomSelection) ? (
            <div
              role={roomSelection.status === "loading" ? "status" : "alert"}
              data-room-state={roomSelection.status}
              className={`py-12 text-center text-sm font-semibold ${roomSelection.status === "error" || roomSelection.status === "forbidden" ? "text-[var(--wc-danger)]" : "text-[var(--wc-text-muted)]"}`}
            >
              {describeRoomSelection(roomSelection)}
            </div>
          ) : isLoading ? (
            <div className="py-16 text-center text-sm font-semibold text-[var(--wc-text-muted)]">
              กำลังโหลดข้อมูลตารางคะแนน...
            </div>
          ) : studentLoadError ? (
            <div role="alert" data-student-state="error" className="py-12 text-center text-sm font-semibold text-[var(--wc-danger)]">
              {studentLoadError}
            </div>
          ) : students.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-4xl">📋</p>
              <p className="mt-3 text-base font-semibold text-[var(--wc-text-secondary)]">ยังไม่มีรายชื่อนักเรียนในห้องเรียนนี้</p>
              <p className="mt-1 text-xs text-[var(--wc-text-muted)]">
                คุณครูสามารถเพิ่มรายชื่อหรือวางจาก Excel ได้ทันที เพื่อเริ่มบันทึกคะแนนและตัดเกรด
              </p>
              <button
                type="button"
                onClick={() => setIsRosterModalOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:bg-amber-700"
              >
                <Users className="h-4 w-4" />
                <span>+ จัดการ / นำเข้ารายชื่อนักเรียน</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--wc-border)] bg-[#FFF9E6] font-[family-name:var(--font-prompt)] text-[var(--wc-text-primary)]">
                    <th className="sticky left-0 z-20 w-14 bg-[#FFF9E6] px-3 py-3 text-center font-[family-name:var(--font-prompt)] font-semibold border-r border-[var(--wc-border)]">
                      เลขที่
                    </th>
                    <th className="sticky left-14 z-20 min-w-[190px] bg-[#FFF9E6] px-4 py-3 font-[family-name:var(--font-prompt)] font-semibold border-r border-[var(--wc-border)] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                      ชื่อ - นามสกุล
                    </th>

                    {/* Assignment Column Headers */}
                    {assignments.map((assignment) => (
                      <th
                        key={assignment.id}
                        className="min-w-[135px] border-r border-[var(--wc-border)] px-3 py-2.5 text-center align-top font-[family-name:var(--font-prompt)]"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`rounded-md border border-[var(--wc-border)] px-1.5 py-0.5 text-[9px] font-[family-name:var(--font-prompt)] font-semibold shadow-[0_2px_8px_rgba(91,74,50,.08)] ${
                              CATEGORY_MAP[assignment.category].badgeColor
                            }`}
                          >
                            {CATEGORY_MAP[assignment.category].label}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditAssignment(assignment)}
                              title="แก้ไขชิ้นงาน"
                              className="rounded p-0.5 text-[var(--wc-text-muted)] hover:bg-[var(--wc-border)] hover:text-[var(--wc-text-primary)]"
                            >
                              ✏️
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAssignment(assignment.id)}
                              title="ลบชิ้นงาน"
                              className="rounded p-0.5 text-[var(--wc-text-muted)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)]"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                        <p
                          className="mt-1.5 truncate font-[family-name:var(--font-prompt)] font-semibold text-[var(--wc-text-primary)]"
                          title={assignment.title}
                        >
                          {assignment.title}
                        </p>
                        <p className="mt-0.5 font-body text-[10px] font-bold text-[var(--wc-text-muted)]">
                          เต็ม {assignment.maxScore} คะแนน ({assignment.weight}%)
                        </p>
                      </th>
                    ))}

                    <th className="min-w-[95px] bg-[var(--wc-wash-butter)] px-4 py-3 text-center font-[family-name:var(--font-prompt)] font-semibold text-[var(--wc-text-primary)] border-r border-[var(--wc-border)]">
                      รวม (100%)
                    </th>
                    <th className="min-w-[80px] bg-[#FFF9E6] px-3 py-3 text-center font-[family-name:var(--font-prompt)] font-semibold text-[var(--wc-text-primary)] border-r border-[var(--wc-border)]">
                      เกรด
                    </th>
                    <th className="min-w-[120px] bg-[#FFF9E6] px-4 py-3 text-center font-[family-name:var(--font-prompt)] font-semibold text-[var(--wc-text-primary)]">
                      สถานะผลการเรียน
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--wc-paper-grain)]">
                  {studentComputed.map((item) => {
                    const studentScores = scores[item.id] || {};

                    return (
                      <tr key={item.id} className="group transition hover:bg-[var(--wc-success-soft)]">
                        {/* เลขที่ */}
                        <td className="sticky left-0 z-10 bg-white px-2 py-2 text-center font-semibold text-[var(--wc-text-muted)] group-hover:bg-[var(--wc-paper)]">
                          {inlineEditingNumberId === item.id ? (
                            <input
                              type="number"
                              value={inlineTempNumber}
                              onChange={(e) => setInlineTempNumber(Number(e.target.value))}
                              onBlur={() => saveInlineEditNumber(item.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") saveInlineEditNumber(item.id);
                                if (e.key === "Escape") setInlineEditingNumberId(null);
                              }}
                              className="w-10 rounded-lg border border-[#EED9A8] bg-[var(--wc-warning-soft)] text-center font-semibold text-[var(--wc-text-primary)] outline-none"
                              autoFocus
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEditNumber(item)}
                              title="คลิกเพื่อแก้ไขเลขที่"
                              className="rounded px-1.5 py-0.5 hover:bg-[var(--wc-border)] font-semibold transition cursor-pointer"
                            >
                              {item.number}
                            </button>
                          )}
                        </td>

                        {/* ชื่อนักเรียน */}
                        <td className="sticky left-14 z-10 bg-white px-3 py-2 font-bold text-[var(--wc-text-primary)] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)] group-hover:bg-[var(--wc-paper)]">
                          {inlineEditingStudentId === item.id ? (
                            <div className="flex items-center gap-1.5">
                              <StudentAvatarBadge
                                avatar={item.avatar}
                                number={item.number}
                                name={item.name}
                                size="sm"
                              />
                              <input
                                type="text"
                                value={inlineTempName}
                                onChange={(e) => setInlineTempName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveInlineEditName(item.id);
                                  if (e.key === "Escape") setInlineEditingStudentId(null);
                                }}
                                className="w-full max-w-xs rounded-lg border border-[#EED9A8] bg-[var(--wc-warning-soft)] px-2 py-1 text-xs font-bold text-[var(--wc-text-primary)] outline-none focus:ring-2 focus:ring-amber-500/20"
                                autoFocus
                                placeholder="ด.ช. ชื่อ นามสกุล"
                              />
                              <button
                                type="button"
                                onClick={() => saveInlineEditName(item.id)}
                                className="rounded-lg bg-[var(--wc-success)] p-1 text-white hover:bg-[var(--wc-success)] transition"
                                title="บันทึกชื่อ"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineEditingStudentId(null)}
                                className="rounded-lg bg-[var(--wc-border)] p-1 text-[var(--wc-text-secondary)] hover:bg-slate-300 transition"
                                title="ยกเลิก"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div
                                onClick={() => startInlineEditName(item)}
                                className="flex items-center gap-2 cursor-pointer group/name rounded-lg p-1 -m-1 hover:bg-[var(--wc-warning-soft)] transition"
                                title="คลิกเพื่อแก้ไขชื่อนักเรียนทันที"
                              >
                                <StudentAvatarBadge
                                  avatar={item.avatar}
                                  number={item.number}
                                  name={item.name}
                                  size="sm"
                                />
                                <span className="truncate group-hover/name:text-[var(--wc-warning)] transition">
                                  {item.name}
                                </span>
                                <span className="opacity-0 group-hover/name:opacity-100 text-[10px] text-[var(--wc-warning)] transition">
                                  ✏️
                                </span>
                              </div>
                              {item.isAtRisk && (
                                <span
                                  className="shrink-0 rounded-full bg-[var(--wc-danger-soft)] px-2 py-0.5 text-[9px] font-semibold text-[var(--wc-danger)]"
                                  title="คะแนนต่ำกว่าเกณฑ์ หรือค้างส่งงานเกิน 2 ชิ้น"
                                >
                                  ⚠️ เสี่ยง
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* ช่องกรอกคะแนนชิ้นงานแต่ละชิ้น */}
                        {assignments.map((assignment) => {
                          const currentScore = studentScores[assignment.id];
                          const isFull =
                            currentScore !== null &&
                            currentScore !== undefined &&
                            currentScore === assignment.maxScore;
                          const isZero =
                            currentScore !== null &&
                            currentScore !== undefined &&
                            currentScore === 0;
                          const isMissing = currentScore === null || currentScore === undefined;

                          return (
                            <td key={assignment.id} className="border-x border-[var(--wc-border)] p-1.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={assignment.maxScore}
                                step="any"
                                value={
                                  currentScore !== null && currentScore !== undefined
                                    ? currentScore
                                    : ""
                                }
                                onChange={(e) =>
                                  handleScoreChange(item.id, assignment.id, e.target.value)
                                }
                                placeholder="รอส่ง"
                                className={`w-20 rounded-xl border px-2 py-1.5 text-center text-xs font-semibold outline-none transition focus:ring-2 focus:ring-emerald-500 ${
                                  isFull
                                    ? "border-[#C9E3D3] bg-[var(--wc-success-soft)] text-[var(--wc-success)]"
                                    : isZero || isMissing
                                    ? "border-[#F3C9D0] bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] placeholder:text-rose-300"
                                    : "border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)]"
                                }`}
                              />
                            </td>
                          );
                        })}

                        {/* คะแนนรวม 100% */}
                        <td className="bg-[var(--wc-warning-soft)] px-4 py-3 text-center text-sm font-semibold text-[var(--wc-text-primary)]">
                          {item.totalScore.toFixed(1)}
                        </td>

                        {/* ระดับผลการเรียน (เกรด) */}
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`inline-block min-w-[42px] rounded-xl px-2.5 py-1 text-xs font-semibold shadow-2xs ${item.gradeResult.colorClass}`}
                          >
                            {item.gradeResult.grade}
                          </span>
                        </td>

                        {/* ผลการตัดสิน */}
                        <td className="px-4 py-3 text-center font-bold">
                          {item.gradeResult.passed ? (
                            <span className="font-semibold text-[var(--wc-success)]">
                              ✓ {item.gradeResult.label}
                            </span>
                          ) : (
                            <span className="rounded-lg bg-[var(--wc-danger-soft)] px-2 py-1 font-semibold text-[var(--wc-danger)]">
                              ✕ ติด 0 (ซ่อมเสริม)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ─── Bottom Analytics: Grade Distribution & Audit Trail ─── */}
        {students.length > 0 && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* กราฟแจกแจงระดับผลการเรียน (Grade Distribution) */}
            <div className="lg:col-span-2 rounded-[20px] border border-[var(--wc-border)] bg-white p-6 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-[var(--wc-text-primary)]">
                    📊 กราฟแจกแจงระดับผลการเรียน (Grade Distribution)
                  </h3>
                  <p className="text-xs text-[var(--wc-text-muted)]">
                    สัดส่วนจำนวนนักเรียนตามเกณฑ์ตัดเกรด 8 ระดับมาตรฐาน
                  </p>
                </div>
                <span className="rounded-xl bg-[var(--wc-paper-grain)] px-3 py-1 text-xs font-bold text-[var(--wc-text-secondary)]">
                  สูงสุด {stats.max.toFixed(1)} · ต่ำสุด {stats.min.toFixed(1)}
                </span>
              </div>

              <div className="grid grid-cols-8 gap-2 pt-4 items-end h-44">
                {(["4.0", "3.5", "3.0", "2.5", "2.0", "1.5", "1.0", "0"] as const).map((g) => {
                  const count = stats.dist[g] || 0;
                  const percent = students.length > 0 ? Math.round((count / students.length) * 100) : 0;
                  const barHeight = students.length > 0 ? Math.max(12, Math.round((count / students.length) * 120)) : 12;
                  const isZeroGrade = g === "0";

                  return (
                    <div key={g} className="flex flex-col items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--wc-text-secondary)]">{count} คน</span>
                      <div
                        style={{ height: `${barHeight}px` }}
                        className={`w-full max-w-[44px] rounded-t-2xl transition-all duration-300 ${
                          isZeroGrade
                            ? "bg-gradient-to-t from-rose-500 to-rose-400"
                            : Number(g) >= 3
                            ? "bg-gradient-to-t from-emerald-600 to-teal-400"
                            : "bg-gradient-to-t from-amber-500 to-yellow-400"
                        }`}
                      />
                      <span className={`text-xs font-semibold ${isZeroGrade ? "text-[var(--wc-danger)]" : "text-[var(--wc-text-primary)]"}`}>
                        เกรด {g}
                      </span>
                      <span className="text-[10px] font-bold text-[var(--wc-text-muted)]">{percent}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* บันทึกประวัติการแก้ไขคะแนนล่าสุด (Score Audit Trail) */}
            <div className="rounded-[20px] border border-[var(--wc-border)] bg-white p-6 shadow-soft">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-semibold text-[var(--wc-text-primary)]">
                  🛡️ ประวัติการแก้ไขคะแนน (Audit Log)
                </h3>
                <span className="rounded-full bg-[var(--wc-success-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-success)]">
                  Real-time
                </span>
              </div>
              <p className="mb-4 text-xs text-[var(--wc-text-muted)]">
                ระบบตรวจสอบย้อนหลังทุกครั้งที่มีการปรับแก้คะแนนเพื่อความโปร่งใส
              </p>

              {auditLogs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--wc-border)] py-8 text-center text-xs font-semibold text-[var(--wc-text-muted)]">
                  ยังไม่มีการแก้ไขคะแนนในเซสชันนี้
                </div>
              ) : (
                <ul className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between rounded-2xl bg-[var(--wc-paper)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="truncate font-semibold text-[var(--wc-text-primary)]">{log.studentName}</p>
                        <p className="truncate text-[11px] font-semibold text-[var(--wc-text-muted)]">
                          {log.assignmentTitle} · {log.timestamp}
                        </p>
                      </div>
                      <div className="shrink-0 font-semibold">
                        <span className="text-[var(--wc-text-muted)] line-through mr-1.5">
                          {log.oldScore ?? "-"}
                        </span>
                        <span className="text-[var(--wc-success)]">→ {log.newScore ?? "-"}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ─── Add/Edit Assignment Modal ─── */}
        {isAssignmentModalOpen && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[var(--wc-text-primary)]">
                  {editingAssignment ? "✏️ แก้ไขชิ้นงาน / การสอบ" : "➕ เพิ่มชิ้นงาน / การสอบใหม่"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAssignmentModalOpen(false)}
                  className="rounded-xl p-1.5 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)]"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--wc-text-secondary)]">
                    ชื่อชิ้นงาน / หัวข้อการประเมิน
                  </label>
                  <input
                    type="text"
                    value={assignmentTitle}
                    onChange={(e) => setAssignmentTitle(e.target.value)}
                    placeholder="เช่น ใบงานบทที่ 2, ทดสอบคำศัพท์, สอบปลายภาค"
                    className="w-full rounded-2xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-bold text-[var(--wc-text-primary)] outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--wc-text-secondary)]">หมวดหมู่คะแนน</label>
                  <select
                    value={assignmentCategory}
                    onChange={(e) =>
                      setAssignmentCategory(e.target.value as PP5Assignment["category"])
                    }
                    className="w-full rounded-2xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-bold text-[var(--wc-text-primary)] outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  >
                    <option value="homework">การบ้าน / ใบงาน</option>
                    <option value="quiz">สอบเก็บคะแนนย่อย</option>
                    <option value="project">ชิ้นงาน / โครงงาน</option>
                    <option value="midterm">สอบกลางภาค</option>
                    <option value="final">สอบปลายภาค</option>
                    <option value="behavior">จิตพิสัย / คุณลักษณะอันพึงประสงค์</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[var(--wc-text-secondary)]">คะแนนเต็ม (ดิบ)</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={assignmentMaxScore}
                      onChange={(e) => setAssignmentMaxScore(Number(e.target.value))}
                      className="w-full rounded-2xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-bold text-[var(--wc-text-primary)] outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[var(--wc-text-secondary)]">
                      สัดส่วนน้ำหนัก (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={assignmentWeight}
                      onChange={(e) => setAssignmentWeight(Number(e.target.value))}
                      className="w-full rounded-2xl border border-[var(--wc-border)] bg-white px-3.5 py-2.5 font-bold text-[var(--wc-text-primary)] outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAssignmentModalOpen(false)}
                  className="rounded-2xl px-4 py-2.5 text-xs font-bold text-[var(--wc-text-muted)] transition hover:bg-[var(--wc-paper-grain)]"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleSaveAssignment}
                  className="rounded-2xl bg-[var(--wc-success)] px-5 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:bg-[var(--wc-success)]"
                >
                  {editingAssignment ? "บันทึกการแก้ไข" : "เพิ่มชิ้นงาน"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── MODAL: IMPORT FROM ASSIGNMENTS ─── */}
        <ImportFromAssignmentsModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          classId={selectedClassId}
          classroomName={currentClassroom?.roomName || "ห้องเรียน"}
          currentAssignments={assignments}
          currentScores={scores}
          onAssignmentsUpdated={(updated) => persistAssignments(updated)}
          onScoresUpdated={(updated) => {
            // gradebook-sync บันทึกลงส่วนของบัญชีนี้แล้ว
            setScores(updated);
            postGradebookToServer(assignments, updated);
          }}
          onAuditLogAdded={(entry) => {
            const nowStr = new Date().toLocaleTimeString("th-TH", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });
            setAuditLogs((prev) => [
              {
                id: `${Date.now()}_${Math.random()}`,
                timestamp: nowStr,
                studentName: entry.studentName,
                assignmentTitle: entry.assignmentTitle,
                oldScore: entry.oldScore,
                newScore: entry.newScore,
              },
              ...prev.slice(0, 9),
            ]);
          }}
        />

        {/* ─── MODAL: ROSTER MANAGEMENT (จัดการรายชื่อ / วางจาก Excel) ─── */}
        <RosterManagementModal
          isOpen={isRosterModalOpen}
          onClose={() => setIsRosterModalOpen(false)}
          students={students}
          classroomId={selectedClassId}
          classroomName={currentClassroom?.roomName || ""}
          onSaveStudents={handleSaveStudents}
        />

        {/* ─── MODAL: GOOGLE AI STUDIO VISION GRADING (ตรวจข้อสอบ & การบ้าน) ─── */}
        <AIVisionGradingModal
          isOpen={isAIGradingModalOpen}
          onClose={() => setIsAIGradingModalOpen(false)}
          students={students}
          classId={selectedClassId}
          classroomName={currentClassroom?.roomName || "ห้องเรียน"}
          assignments={assignments}
          onSaveGrade={handleSaveAIGrade}
          onAddNewAssignment={(newAssign) => {
            const next = [newAssign, ...assignments];
            persistAssignments(next);
          }}
        />

        {/* ─── TOAST NOTIFICATION: OFFICIAL PP5 EXCEL EXPORT COMPLETED ─── */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 flex max-w-md w-[92vw] sm:w-[440px] items-start gap-3.5 rounded-[20px] border-2 border-emerald-500/80 bg-white/95 p-4 sm:p-5 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-5 duration-300">
            <div className="relative shrink-0 flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 via-teal-50 to-emerald-200 border border-[#C9E3D3] shadow-soft-sm">
              <ThemeIcon icon={BarChart3} tone="blue" size="md" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-success-soft)] px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--wc-success)] border border-[#C9E3D3]">
                  <CheckCircle2 className="h-3 w-3 text-[var(--wc-success)]" />
                  เกณฑ์มาตรฐานหลักสูตร 2569
                </span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="rounded-full p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)] transition"
                  aria-label="ปิดการแจ้งเตือน"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h4 className="mt-1.5 text-sm font-semibold text-[var(--wc-text-primary)] leading-tight">
                {toast.title}
              </h4>
              <p className="mt-1 text-xs font-medium text-[var(--wc-text-secondary)] leading-relaxed">
                {toast.message}
              </p>
              {toast.filename && (
                <p className="mt-1 font-mono text-[11px] font-bold text-[var(--wc-success)] truncate">
                  📄 {toast.filename}
                </p>
              )}
              <div className="mt-2.5 grid grid-cols-2 gap-1 text-[10px] font-bold text-[var(--wc-success)]">
                <span className="rounded-md bg-[var(--wc-success-soft)] px-1.5 py-0.5 border border-[#C9E3D3] truncate">✓ 1. ข้อมูลทั่วไป</span>
                <span className="rounded-md bg-[var(--wc-success-soft)] px-1.5 py-0.5 border border-[#C9E3D3] truncate">✓ 2. ทะเบียนผลการเรียน</span>
                <span className="rounded-md bg-[var(--wc-success-soft)] px-1.5 py-0.5 border border-[#C9E3D3] truncate">✓ 3. คุณลักษณะ 8 ด้าน</span>
                <span className="rounded-md bg-[var(--wc-success-soft)] px-1.5 py-0.5 border border-[#C9E3D3] truncate">✓ 4. อ่านคิดวิเคราะห์</span>
                <span className="col-span-2 rounded-md bg-[var(--wc-success-soft)] px-1.5 py-0.5 border border-[#C9E3D3] truncate">✓ 5. สรุปสถิติ & แจกแจงเกรด 0-4</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
