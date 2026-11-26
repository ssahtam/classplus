"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { usePortalMode } from "@/components/student/PortalMode";
import { HomeworkPublication, type PublishedAnswer } from "@/components/student/HomeworkPublication";
import { isExplicitDemoMode } from "@/lib/attendanceReportEngine";
import { shiftThaiDate } from "@/lib/routine-check/workspace";
import { describeRoomSelection, thaiToday } from "@/lib/room-context/active-room";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { sound } from "@/lib/sound";
import { trackResearch } from "@/lib/research/client";
import { launchConfetti } from "@/lib/confetti";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { BLANK_FILL_LINE } from "@/lib/lesson-plan-authorship";
import { useReportAuthor } from "@/lib/use-report-author";
import { csvCell, htmlText } from "@/lib/report-text";
import { exportAssignmentExcel } from "@/lib/export-assignment-excel";
import { SHARED_DEMO_CLASSROOM, getStoredDemoStudents, type DemoStudentItem } from "@/lib/demo-classroom-data";
import { listStudents } from "@/lib/roster";
import SyncToGradebookModal from "./components/SyncToGradebookModal";
import MissingWorkAlertModal from "./components/MissingWorkAlertModal";
import StudentViewPreviewModal from "./components/StudentViewPreviewModal";
import { useSubscription } from "@/lib/subscription";
import { LockedFeatureScreen } from "@/components/auth/LockedFeatureScreen";
import { computeClassroomPin } from "@/lib/classroom-pins";
import {
  INITIAL_ASSIGNMENTS,
  generateAssignmentSubmissionLink,
  mergeRemoteSubmissions,
  publishAssignmentsForStudents,
  subscribeToRemoteAssignments,
  type AssignmentItem as LibAssignmentItem,
} from "@/lib/assignments-data";
import { loadAccountAssignments, saveAccountAssignments } from "@/lib/account-storage/teacher-work-store";
import { LegacyImportPanel } from "@/components/account/LegacyImportPanel";
import {
  BookOpenCheck,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  FileText,
  Search,
  Filter,
  ArrowLeft,
  ChevronRight,
  Printer,
  FileSpreadsheet,
  Trash2,
  Edit3,
  Award,
  Layers,
  Zap,
  Check,
  X,
  Send,
  HelpCircle,
  Users,
  Copy,
  Smartphone,
  ChevronDown,
  Download,
  BarChart3,
  TrendingUp,
  SlidersHorizontal,
  FolderOpen,
  ExternalLink,
} from "lucide-react";

export type AssignmentCategory = "homework" | "worksheet" | "project" | "quiz";

export interface StudentSubmission {
  status: "on_time" | "late" | "missing";
  score: number | null;
  feedback?: string;
  submittedAt?: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  classroomId: string;
  roomName: string;
  subjectName: string;
  category: AssignmentCategory;
  dueDate: string;
  dueTime: string;
  maxScore: number;
  createdAt: string;
  submissions: Record<string, StudentSubmission>;
}

const CATEGORY_CONFIG: Record<
  AssignmentCategory,
  { label: string; badgeBg: string; border: string; text: string; icon: string }
> = {
  homework: { label: "การบ้าน", badgeBg: "bg-[var(--wc-primary-wash)]", border: "border-[var(--wc-border)]", text: "text-[var(--wc-primary)]", icon: "📚" },
  worksheet: { label: "ใบงาน", badgeBg: "bg-[var(--wc-success-soft)]", border: "border-[#C9E3D3]", text: "text-[var(--wc-success)]", icon: "📄" },
  project: { label: "ชิ้นงาน/โครงงาน", badgeBg: "bg-purple-50", border: "border-purple-200", text: "text-purple-700", icon: "🎨" },
  quiz: { label: "แบบฝึกหัด/ทดสอบ", badgeBg: "bg-[var(--wc-warning-soft)]", border: "border-[#EED9A8]", text: "text-[var(--wc-warning)]", icon: "✏️" },
};


const NO_ROOM = { id: "", roomName: "—", subjectName: "—" };

const subscribeToMount = () => () => {};

export default function AssignmentsPage() {
  const isClient = useSyncExternalStore(subscribeToMount, () => true, () => false);
  const subscription = useSubscription();
  if (!isClient) return <p role="status" className="p-6">กำลังเปิดงานมอบหมาย…</p>;
  if (!subscription.isVip) {
    const isExpired = Boolean(subscription.expiresAt && subscription.daysRemaining <= 0);
    return (
      <LockedFeatureScreen
        featureName="งานมอบหมายและการบ้าน"
        description={isExpired ? "สิทธิ์ Class+ PRO หมดอายุแล้ว ใช้รหัสใหม่เพื่อกลับไปตรวจงาน" : "การมอบหมายงาน ตรวจคำตอบ และออกใบคะแนนใช้สิทธิ์ Class+ PRO"}
      />
    );
  }

  return <AssignmentWorkspace />;
}

function AssignmentWorkspace() {
  const verifiedPortal = usePortalMode();
  const { profile } = useTeacherProfile();
  // Classroom state
  // SYSTEM-5 B4: ห้องจาก Roster contract ของบัญชี; ห้องตัวอย่างเฉพาะโหมดตัวอย่าง explicit (ไม่ใช่ค่าเริ่มต้น)
  const [classrooms, setClassrooms] = useState<Array<{ id: string; roomName: string; subjectName: string }>>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [demoRooms] = useState<Array<{ id: string; roomName: string; subjectName: string }> | null>(() =>
    typeof window !== "undefined" && isExplicitDemoMode() ? [SHARED_DEMO_CLASSROOM] : null
  );
  const roomCtx = useActiveRoom({ demoRooms });
  const roomSelection = roomCtx.selection;

  // Students list for active classroom
  const [students, setStudents] = useState<DemoStudentItem[]>([]);
  // SYSTEM-5A: idle = ยังไม่มีห้องที่ตรวจแล้ว · ready/empty = รายชื่อตรวจครบแล้ว · error = ห้ามใช้จำนวน/รายชื่อ
  const [studentState, setStudentState] = useState<"idle" | "loading" | "ready" | "empty" | "error">("idle");
  const [studentError, setStudentError] = useState<string | null>(null);
  const [studentReloadToken, setStudentReloadToken] = useState(0);
  const isLoadingStudents = studentState === "loading";
  const rosterVerified = studentState === "ready" || studentState === "empty";

  // Assignments store — SYSTEM-6 / B5A: ส่วนของบัญชีที่ยืนยันแล้วเท่านั้น
  // - บัญชีจริงใหม่เริ่มว่าง (ไม่ seed งานตัวอย่าง) · คีย์ global เดิม = legacy-unowned (รับเข้าผ่าน LegacyImportPanel)
  // - เปลี่ยนบัญชี → ล้างรายการเดิมก่อน แล้วโหลดของบัญชีใหม่; การบันทึกเกิดเฉพาะเมื่อรายการเป็นของบัญชีปัจจุบัน
  // - โหมดตัวอย่าง explicit: งานตัวอย่างอยู่ในหน่วยความจำ ไม่บันทึก/ไม่เผยแพร่
  const authUserId = roomCtx.userId;
  const officialAuthor = useReportAuthor(authUserId);
  const isDemoMode = demoRooms !== null;
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [assignmentsState, setAssignmentsState] = useState<"loading" | "ready" | "error">("loading");
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  // เจ้าของรายการที่โหลดแล้ว — เป็น state เพื่อให้เปลี่ยนพร้อมรายการใน render เดียวกัน (ref ใช้ใน callback)
  const [hydratedOwner, setHydratedOwnerState] = useState<string | null>(null);
  const hydratedOwnerRef = useRef<string | null>(null);
  const lastLoadedRef = useRef<AssignmentItem[] | null>(null);
  const setHydratedOwner = (owner: string | null) => {
    hydratedOwnerRef.current = owner;
    setHydratedOwnerState(owner);
  };

  useEffect(() => {
    setHydratedOwner(null);
    lastLoadedRef.current = null;
    setAssignments([]);
    setAssignmentsError(null);
    if (isDemoMode) {
      setAssignments(INITIAL_ASSIGNMENTS as AssignmentItem[]);
      setAssignmentsState("ready");
      return;
    }
    if (!authUserId) {
      setAssignmentsState("error");
      setAssignmentsError("ยังยืนยันบัญชีไม่ได้ จึงไม่แสดงหรือบันทึกงานมอบหมาย");
      return;
    }
    const loaded = loadAccountAssignments(authUserId);
    if (!loaded.ok) {
      setAssignmentsState("error");
      setAssignmentsError(`อ่านงานมอบหมายของบัญชีนี้ไม่สำเร็จ: ${loaded.message}`);
      return;
    }
    lastLoadedRef.current = loaded.value as AssignmentItem[];
    setHydratedOwner(authUserId);
    setAssignments(lastLoadedRef.current);
    setAssignmentsState("ready");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUserId, isDemoMode]);

  const persistAssignments = useCallback((next: AssignmentItem[]) => {
    const saved = saveAccountAssignments(authUserId, next as LibAssignmentItem[]);
    if (!saved.ok) {
      setAssignmentsError(`บันทึกงานมอบหมายไม่สำเร็จ: ${saved.message}`);
      return false;
    }
    lastLoadedRef.current = next;
    setAssignmentsError(saved.value.droppedImages ? "บันทึกแล้ว แต่ตัดรูปแนบขนาดใหญ่ออกเพราะพื้นที่ในเครื่องไม่พอ" : null);
    if (!verifiedPortal) publishAssignmentsForStudents(next as LibAssignmentItem[]);
    return true;
  }, [authUserId, verifiedPortal]);

  useEffect(() => {
    if (isDemoMode || !authUserId || hydratedOwner !== authUserId) return;
    if (assignments !== lastLoadedRef.current) persistAssignments(assignments);
  }, [assignments, authUserId, isDemoMode, hydratedOwner, persistAssignments]);

  // รับการส่งงานของนักเรียนจาก server เฉพาะงานที่มีอยู่แล้วในบัญชีนี้ (ไม่รับงานของบัญชีอื่น/ตัวอย่าง)
  useEffect(() => {
    if (isDemoMode || !authUserId || verifiedPortal) return;
    const owner = authUserId;
    const unsubscribe = subscribeToRemoteAssignments((remoteList) => {
      if (hydratedOwnerRef.current !== owner) return;
      setAssignments((prev) => mergeRemoteSubmissions(prev as unknown as LibAssignmentItem[], remoteList) as unknown as AssignmentItem[]);
    });
    return () => unsubscribe();
  }, [authUserId, isDemoMode, verifiedPortal]);

  // ห้องที่ตรวจแล้วเท่านั้น: ?room= / ค่าที่จำไว้ต้องเป็นของบัญชีนี้; ไม่มีห้องที่ขอ → ห้องแรกของบัญชี
  useEffect(() => {
    if (roomSelection.status === "unselected" && roomSelection.rooms.length > 0) {
      roomCtx.select(roomSelection.rooms[0].id);
      return;
    }
    setClassrooms("rooms" in roomSelection ? roomSelection.rooms : []);
    setSelectedClassId(roomSelection.status === "selected" ? roomSelection.room.id : "");
    if (roomSelection.status !== "selected") setStudents([]);
    // roomCtx.select เปลี่ยนเฉพาะเมื่อ roster เปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomSelection]);

  // รายชื่อนักเรียนของห้องที่ตรวจแล้ว ผ่าน Roster contract (ตรวจบัญชี + อ่านครบทุกหน้า)
  // ล้มเหลว = error ชัดเจน: ไม่ใช้รายชื่อตัวอย่าง/legacy cache ในเครื่องแทนรายชื่อห้องจริง
  useEffect(() => {
    let isCancelled = false;
    setStudents([]);
    setStudentError(null);

    // 0. ยังไม่มีห้องที่ตรวจแล้ว → ไม่โหลดข้อมูลห้องใด
    if (!selectedClassId) {
      setStudentState("idle");
      return;
    }
    // 1. ห้องเรียนสาธิต (เปิดโหมดตัวอย่าง explicit เท่านั้น)
    if (selectedClassId === SHARED_DEMO_CLASSROOM.id && roomCtx.roster?.source === "demo") {
      const demo = getStoredDemoStudents();
      setStudents(demo);
      setStudentState(demo.length ? "ready" : "empty");
      return;
    }

    setStudentState("loading");
    const roomId = selectedClassId;
    void (async () => {
      try {
        const result = await listStudents(createClient(), [roomId], { expectedUserId: authUserId });
        if (isCancelled) return;
        if (result.userId && result.userId !== authUserId) return;
        if (result.status === "ready" || result.status === "empty") {
          let cachedPhotos: Record<string, string> = {};
          try {
            const raw = localStorage.getItem(`student_photos_${roomId}`);
            if (raw) cachedPhotos = JSON.parse(raw);
          } catch {
            /* ignore */
          }
          const mapped: DemoStudentItem[] = result.data
            .filter((s) => s.roomId === roomId)
            .map((s) => ({
              id: s.id,
              classId: s.roomId,
              name: s.name,
              number: s.number,
              points: s.points,
              avatar: "avatar-1",
              photo: cachedPhotos[s.id],
            }));
          setStudents(mapped);
          setStudentState(mapped.length ? "ready" : "empty");
          return;
        }
        setStudentError(
          result.status === "forbidden"
            ? "ห้องนี้ไม่อยู่ในบัญชีที่เข้าสู่ระบบ จึงไม่แสดงรายชื่อ"
            : result.message || "โหลดรายชื่อนักเรียนไม่สำเร็จ"
        );
        setStudentState("error");
      } catch (err) {
        if (isCancelled) return;
        console.error("Error loading students for classroom:", err);
        setStudentError("โหลดรายชื่อนักเรียนไม่สำเร็จ");
        setStudentState("error");
      }
    })();

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId, authUserId, studentReloadToken]);

  /** งานที่ต้องใช้รายชื่อ (ส่งออก/ซิงค์/ตามงาน/ตรวจทั้งห้อง) ทำได้เมื่อรายชื่อตรวจสำเร็จแล้วเท่านั้น */
  const requireVerifiedRoster = (): boolean => {
    if (rosterVerified) return true;
    alert(
      studentState === "loading"
        ? "กำลังโหลดรายชื่อนักเรียน กรุณารอสักครู่"
        : "ยังตรวจรายชื่อนักเรียนของห้องนี้ไม่สำเร็จ จึงยังทำรายการนี้ไม่ได้"
    );
    return false;
  };

  // Active assignment being graded
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>("assign-1");

  // สลับงานมอบหมายที่กำลังตรวจอัตโนมัติเมื่อเปลี่ยนห้องเรียน
  useEffect(() => {
    const classAssignments = assignments.filter((a) => a.classroomId === selectedClassId);
    if (classAssignments.length > 0) {
      if (!activeAssignmentId || !classAssignments.some((a) => a.id === activeAssignmentId)) {
        setActiveAssignmentId(classAssignments[0].id);
      }
    } else {
      setActiveAssignmentId(null);
    }
  }, [selectedClassId, assignments, activeAssignmentId]);

  // Grading desk mode: quick (ตรวจด่วน) vs detailed (ตรวจละเอียด)
  const [gradingMode, setGradingMode] = useState<"quick" | "detailed">("quick");

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [submissionFilter, setSubmissionFilter] = useState<"all" | "missing" | "submitted" | "ungraded">("all");
  const [studentSearchQuery, setStudentSearchQuery] = useState("");

  // Modals State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isMissingAlertModalOpen, setIsMissingAlertModalOpen] = useState(false);
  const [isStudentViewModalOpen, setIsStudentViewModalOpen] = useState(false);
  const [isScoreDistModalOpen, setIsScoreDistModalOpen] = useState(false);
  const [copiedAssignLinkId, setCopiedAssignLinkId] = useState<string | null>(null);

  const handleCopyDirectAssignmentLink = (assign: AssignmentItem) => {
    const pin = computeClassroomPin(assign.roomName, assign.classroomId);
    const link = generateAssignmentSubmissionLink(pin, assign.id);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(link);
      setCopiedAssignLinkId(assign.id);
      sound.playStar();
      setTimeout(() => setCopiedAssignLinkId(null), 2500);
    }
  };

  // Modal Form Inputs
  const receivePublishedAnswers = useCallback((answers: PublishedAnswer[]) => {
    if (!authUserId || hydratedOwnerRef.current !== authUserId || !answers.length) return;
    setAssignments(previous => {
      const task = previous.find(item => item.id === activeAssignmentId && item.classroomId === selectedClassId);
      if (!task) return previous;
      const remote = { ...task, submissions: Object.fromEntries(answers.map(answer => [answer.studentId, {
        status: answer.status, score: null, submittedAt: answer.receivedAt, studentNote: answer.answer,
      }])) };
      return mergeRemoteSubmissions(previous as LibAssignmentItem[], [remote]) as AssignmentItem[];
    });
  }, [authUserId, activeAssignmentId, selectedClassId]);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentItem | null>(null);
  const [modalTitle, setModalTitle] = useState("");
  const [modalDesc, setModalDesc] = useState("");
  const [modalCategory, setModalCategory] = useState<AssignmentCategory>("homework");
  const [modalDueDate, setModalDueDate] = useState(() => shiftThaiDate(thaiToday(), 7));
  const [modalDueTime, setModalDueTime] = useState("23:59");
  const [modalMaxScore, setModalMaxScore] = useState("10");
  const formScope = roomSelection.status === "selected" && selectedClassId === roomSelection.room.id &&
    assignmentsState === "ready" && (isDemoMode || (authUserId && hydratedOwner === authUserId))
    ? JSON.stringify([isDemoMode ? "demo" : authUserId, selectedClassId]) : null;
  const [openedScope, setOpenedScope] = useState<string | null>(null);
  const prefillConsumed = useRef(false);

  // Auto-open modal if navigated from Curriculum Hub with pre-filled data
  useEffect(() => {
    if (!formScope || prefillConsumed.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      prefillConsumed.current = true;
      setOpenedScope(formScope);
      const title = params.get("title") || "";
      const instructions = params.get("instructions") || "";
      const requested = params.get("category") as AssignmentCategory | null;
      const cat = requested && Object.hasOwn(CATEGORY_CONFIG, requested) ? requested : "homework";
      setEditingAssignment(null);
      setModalTitle(title);
      setModalDesc(instructions);
      setModalCategory(cat);
      setModalDueDate(shiftThaiDate(thaiToday(), 7));
      setModalDueTime("23:59");
      setModalMaxScore("10");
      setIsModalOpen(true);
    }
  }, [formScope]);

  const activeAssignment = useMemo(() => {
    return assignments.find((a) => a.id === activeAssignmentId) || null;
  }, [assignments, activeAssignmentId]);

  // B4: ไม่ใช้ห้องแรกแทนห้องที่เลือกไม่ได้ — ไม่มีห้องที่ตรวจแล้ว = NO_ROOM (สร้างงานไม่ได้)
  // จำนวนนักเรียนแสดงเฉพาะเมื่อรายชื่อตรวจสำเร็จ (โหลด/ล้มเหลว ≠ 0 คน)
  const studentCountLabel =
    studentState === "loading"
      ? "(กำลังโหลดรายชื่อ…)"
      : studentState === "error"
        ? "(โหลดรายชื่อไม่สำเร็จ)"
        : rosterVerified
          ? `(${students.length} คน)`
          : "";

  const activeClass = useMemo(() => {
    return classrooms.find((c) => c.id === selectedClassId) ?? NO_ROOM;
  }, [classrooms, selectedClassId]);

  // Filtered assignments
  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (a.classroomId !== selectedClassId) return false;
      if (categoryFilter !== "all" && a.category !== categoryFilter) return false;
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        return a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [assignments, selectedClassId, categoryFilter, searchQuery]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    if (!formScope) return;
    setOpenedScope(formScope);
    setEditingAssignment(null);
    setModalTitle("");
    setModalDesc("");
    setModalCategory("homework");
    setModalDueDate(shiftThaiDate(thaiToday(), 7));
    setModalDueTime("23:59");
    setModalMaxScore("10");
    setIsModalOpen(true);
    sound.playPop();
  };

  // Open Edit Modal
  const handleOpenEditModal = (item: AssignmentItem) => {
    if (!formScope) return;
    setOpenedScope(formScope);
    setEditingAssignment(item);
    setModalTitle(item.title);
    setModalDesc(item.description);
    setModalCategory(item.category);
    setModalDueDate(item.dueDate);
    setModalDueTime(item.dueTime);
    setModalMaxScore(String(item.maxScore));
    setIsModalOpen(true);
    sound.playPop();
  };

  // Save Assignment (Create / Update)
  const handleSaveAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formScope || openedScope !== formScope || !modalTitle.trim()) return;
    if (!isDemoMode && (!authUserId || hydratedOwner !== authUserId || assignmentsState !== "ready")) return;
    if (editingAssignment && !assignments.some(a => a.id === editingAssignment.id && a.classroomId === activeClass.id)) return;

    const fields = { title: modalTitle.trim(), description: modalDesc.trim(), category: modalCategory,
      dueDate: modalDueDate, dueTime: modalDueTime, maxScore: Number(modalMaxScore) };
    const id = editingAssignment?.id ?? `assign-${crypto.randomUUID?.() ?? Date.now()}`;
    const next: AssignmentItem[] = editingAssignment
      ? assignments.map(a => a.id === id ? { ...a, ...fields } : a)
      : [{ ...fields, id, classroomId: activeClass.id, roomName: activeClass.roomName,
          subjectName: activeClass.subjectName, createdAt: thaiToday(), submissions: {} }, ...assignments];

    if (!isDemoMode && !persistAssignments(next)) return;
    if (!editingAssignment && !isDemoMode) trackResearch("assignment_created"); // สถิติวิจัย (เฉพาะครูที่ยินยอม)
    setAssignments(next);
    setActiveAssignmentId(id);
    setIsModalOpen(false);
    sound.playWin();
    launchConfetti();
  };

  // Delete Assignment
  const handleDeleteAssignment = (id: string) => {
    if (window.confirm("คุณครูต้องการลบงานมอบหมายนี้ใช่หรือไม่?")) {
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      if (activeAssignmentId === id) {
        setActiveAssignmentId(null);
      }
      sound.playPop();
    }
  };

  // Update a student's submission status or score
  const handleUpdateSubmission = (
    studentId: string,
    updates: Partial<StudentSubmission>
  ) => {
    if (!activeAssignmentId) return;
    setAssignments((prev) =>
      prev.map((a) => {
        if (a.id !== activeAssignmentId) return a;
        const currentSub = a.submissions[studentId] || {
          status: "missing",
          score: null,
        };
        return {
          ...a,
          submissions: {
            ...a.submissions,
            [studentId]: {
              ...currentSub,
              ...updates,
            },
          },
        };
      })
    );
  };

  // Quick Action: Give max score to all who submitted
  const handleGiveMaxScoreToAllSubmitted = () => {
    if (!activeAssignment) return;
    const nextSubs = { ...activeAssignment.submissions };
    students.forEach((st) => {
      const sub = nextSubs[st.id];
      if (sub && (sub.status === "on_time" || sub.status === "late")) {
        nextSubs[st.id] = {
          ...sub,
          score: activeAssignment.maxScore,
        };
      }
    });
    setAssignments((prev) =>
      prev.map((a) => (a.id === activeAssignment.id ? { ...a, submissions: nextSubs } : a))
    );
    sound.playWin();
    launchConfetti();
  };

  // Quick Action: Mark all students as on time with full score
  const handleMarkAllOnTimeWithFullScore = () => {
    if (!activeAssignment || !requireVerifiedRoster()) return;
    const nextSubs = { ...activeAssignment.submissions };
    students.forEach((st) => {
      nextSubs[st.id] = {
        status: "on_time",
        score: activeAssignment.maxScore,
        feedback: "ส่งตรงเวลา ผลงานเรียบร้อยดีมากครับ",
      };
    });
    setAssignments((prev) =>
      prev.map((a) => (a.id === activeAssignment.id ? { ...a, submissions: nextSubs } : a))
    );
    sound.playWin();
    launchConfetti();
  };

  // 1-Click Export Official Styled Excel (.xlsx)
  const handleExportExcel = async () => {
    if (!activeAssignment || !requireVerifiedRoster()) return;
    try {
      await exportAssignmentExcel({
        schoolName: officialAuthor?.schoolName || "",
        roomName: activeAssignment.roomName,
        subjectName: activeAssignment.subjectName,
        teacherName: officialAuthor?.teacherName || BLANK_FILL_LINE,
        assignmentTitle: activeAssignment.title,
        categoryLabel: CATEGORY_CONFIG[activeAssignment.category]?.label || "งานมอบหมาย",
        dueDate: activeAssignment.dueDate,
        dueTime: activeAssignment.dueTime,
        maxScore: activeAssignment.maxScore,
        students: students.map((st) => {
          const sub = activeAssignment.submissions[st.id];
          return {
            number: st.number,
            name: st.name,
            studentCode: st.studentCode,
            status: sub?.status || "missing",
            score: sub?.score !== null && sub?.score !== undefined ? sub.score : null,
            feedback: sub?.feedback,
          };
        }),
      });
      sound.playWin();
    } catch {
      alert("ดาวน์โหลดใบคะแนน Excel ไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  };

  // 1-Click Export CSV (Excel Compatible with UTF-8 BOM)
  const handleExportCSV = () => {
    if (!activeAssignment || !requireVerifiedRoster()) return;
    const headers = ["เลขที่", "ชื่อ - สกุล", "สถานะการส่ง", "คะแนนที่ได้", "คะแนนเต็ม", "ข้อเสนอแนะครู"];
    const rows = students.map((st) => {
      const sub = activeAssignment.submissions[st.id];
      let statusText = "ยังไม่ส่ง";
      if (sub?.status === "on_time") statusText = "ส่งตรงเวลา";
      else if (sub?.status === "late") statusText = "ส่งช้า";
      return [st.number, st.name, statusText, sub?.score ?? "", activeAssignment.maxScore, sub?.feedback ?? ""]
        .map(csvCell).join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `คะแนน_${activeAssignment.title.replace(/[\/\\]/g, "_")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    sound.playWin();
  };

  // Print assignment score report (PDF)
  const handlePrintScoreReport = () => {
    if (!activeAssignment || !requireVerifiedRoster()) return;
    const printWin = window.open("", "_blank", "width=1000,height=800");
    if (!printWin) {
      alert("เบราว์เซอร์บล็อกหน้าพิมพ์ กรุณาอนุญาตป๊อปอัปแล้วกดพิมพ์อีกครั้ง");
      return;
    }

    const rows = students
      .map((st) => {
        const sub = activeAssignment.submissions[st.id];
        let statusText = "ยังไม่ส่ง";
        let statusColor = "#dc2626";
        if (sub?.status === "on_time") {
          statusText = "✓ ส่งตรงเวลา";
          statusColor = "#16a34a";
        } else if (sub?.status === "late") {
          statusText = "ส่งช้า";
          statusColor = "#d97706";
        }

        return `
        <tr>
          <td style="text-align:center; font-weight:bold;">${htmlText(st.number)}</td>
          <td style="font-weight:bold; text-align:left;">${htmlText(st.name)}</td>
          <td style="text-align:center; font-weight:bold; color:${statusColor};">${statusText}</td>
          <td style="text-align:center; font-weight:bold; font-size:14px;">${
            htmlText(sub?.score ?? "-")
          } / ${htmlText(activeAssignment.maxScore)}</td>
          <td style="text-align:left; color:#475569; white-space:pre-wrap; overflow-wrap:anywhere;">${htmlText(sub?.feedback || "-")}</td>
        </tr>
      `;
      })
      .join("");

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>รายงานคะแนนงานมอบหมาย — ${htmlText(activeAssignment.title)}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Sarabun', sans-serif; font-size: 13px; color: #0f172a; margin: 0; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .header h1 { margin: 0; font-size: 18px; }
          .header p { margin: 4px 0 0; color: #475569; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; }
          th, td { border: 1px solid #94a3b8; padding: 7px 10px; font-size: 12px; }
          th { background: #f1f5f9; font-weight: bold; }
          .footer { margin-top: 35px; display: flex; justify-content: flex-end; padding-right: 40px; }
          .sign { text-align: center; }
          .line { border-bottom: 1px dotted #0f172a; width: 180px; margin: 35px auto 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>แบบบันทึกผลการตรวจงานและการบ้านนักเรียน</h1>
          <p><strong>${htmlText(activeAssignment.title)}</strong> (${CATEGORY_CONFIG[activeAssignment.category].label})</p>
          <p>ห้อง: ${htmlText(activeAssignment.roomName)} | วิชา: ${htmlText(activeAssignment.subjectName)} | กำหนดส่ง: ${htmlText(activeAssignment.dueDate)} ${htmlText(activeAssignment.dueTime)} น.</p>
          <p>ครูผู้สอน: ${htmlText(officialAuthor?.teacherName || BLANK_FILL_LINE)}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 50px;">เลขที่</th>
              <th style="text-align:left;">ชื่อ - สกุล นักเรียน</th>
              <th style="width: 100px;">สถานะการส่ง</th>
              <th style="width: 100px;">คะแนนที่ได้</th>
              <th>ข้อเสนอแนะครู</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>

        <div class="footer">
          <div class="sign">
            <div>ลงชื่อผู้ตรวจงาน</div>
            <div class="line"></div>
            <div>(${htmlText(officialAuthor?.teacherName || BLANK_FILL_LINE)})</div>
            <div>${htmlText(officialAuthor?.schoolName)}</div>
          </div>
        </div>

        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 400); }
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
    sound.playWin();
  };

  // Compute stats for active assignment
  const activeStats = useMemo(() => {
    if (!activeAssignment) return { submitted: 0, missing: 0, graded: 0, ungraded: 0, avgScore: 0, distribution: { excellent: 0, good: 0, pass: 0, needHelp: 0 } };
    let submitted = 0;
    let graded = 0;
    let totalScore = 0;
    const dist = { excellent: 0, good: 0, pass: 0, needHelp: 0 };

    students.forEach((st) => {
      const sub = activeAssignment.submissions[st.id];
      const isSub = sub && (sub.status === "on_time" || sub.status === "late");
      if (isSub) submitted++;

      if (sub && sub.score !== null && sub.score !== undefined) {
        graded++;
        totalScore += sub.score;
        const ratio = sub.score / activeAssignment.maxScore;
        if (ratio >= 0.8) dist.excellent++;
        else if (ratio >= 0.7) dist.good++;
        else if (ratio >= 0.5) dist.pass++;
        else dist.needHelp++;
      }
    });

    const missing = students.length - submitted;
    const ungraded = submitted - graded;
    const avgScore = graded > 0 ? (totalScore / graded).toFixed(1) : "0";

    return { submitted, missing, graded, ungraded, avgScore, distribution: dist };
  }, [activeAssignment, students]);

  // Filter students based on submission status & student search query
  const displayedStudents = useMemo(() => {
    return students.filter((st) => {
      if (!activeAssignment) return true;
      const sub = activeAssignment.submissions[st.id];
      const isSubmitted = sub && (sub.status === "on_time" || sub.status === "late");
      const isGraded = isSubmitted && sub?.score !== null && sub?.score !== undefined;

      if (submissionFilter === "submitted" && !isSubmitted) return false;
      if (submissionFilter === "missing" && isSubmitted) return false;
      if (submissionFilter === "ungraded" && (!isSubmitted || isGraded)) return false;

      if (studentSearchQuery.trim() !== "") {
        const q = studentSearchQuery.toLowerCase().trim();
        const numMatch = String(st.number) === q || `#${st.number}` === q;
        const nameMatch = st.name.toLowerCase().includes(q);
        return numMatch || nameMatch;
      }
      return true;
    });
  }, [students, activeAssignment, submissionFilter, studentSearchQuery]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--wc-paper)] p-4 pt-16 sm:p-6 lg:p-8 lg:pt-6 text-[var(--wc-text-primary)]">
      <div aria-hidden="true" className="wc-wash -right-[150px] -top-[110px] h-[320px] w-[480px]" style={{ background: "var(--wc-wash-peach)", opacity: 0.55 }} />
      <div className="relative z-[1] mx-auto max-w-7xl space-y-5">
        
        {/* ─── 1. หัวหน้า (PHASE-1 แบบ Assignments) ─── */}
        <header className="relative flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_280px]">
            <h1 className="m-0 text-2xl font-bold sm:text-[28px] font-[family-name:var(--font-prompt)]">
              งานมอบหมาย{activeClass.roomName ? ` · ${activeClass.roomName}` : ""}
            </h1>
            <p className="m-0 text-sm text-[var(--wc-text-muted)]">
              {activeClass.subjectName ? `${activeClass.subjectName} ` : ""}{studentCountLabel}
            </p>
          </div>
          <Link
            href="/dashboard/classroom?view=table"
            className="wc-btn inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] no-underline hover:border-[var(--wc-border-hover)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>ห้องเรียน</span>
          </Link>
          <Link
            href="/dashboard/gradebook"
            className="wc-btn inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] no-underline hover:border-[var(--wc-border-hover)]"
          >
            <Award className="h-4 w-4" />
            <span>สมุดคะแนน ปพ.5</span>
          </Link>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            disabled={!formScope}
            className="wc-btn inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>มอบหมายงานใหม่</span>
          </button>
        </header>

        {/* B4: สถานะห้องของบัญชี — ไม่มีห้องแทน/ห้องตัวอย่างเมื่อโหลดหรือตรวจสิทธิ์ไม่ได้ */}
        {roomCtx.roster?.source === "demo" && (
          <p data-room-state="demo" className="rounded-2xl border border-[#EED9A8] bg-[var(--wc-warning-soft)] px-4 py-3 text-xs font-bold text-[var(--wc-warning)]">
            โหมดข้อมูลตัวอย่าง — ห้องและนักเรียนในหน้านี้ไม่ใช่ข้อมูลจริงของบัญชี
          </p>
        )}
        {roomSelection.status !== "selected" && roomSelection.status !== "unselected" && describeRoomSelection(roomSelection) && (
          <div
            role={roomSelection.status === "loading" ? "status" : "alert"}
            data-room-state={roomSelection.status}
            className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
              roomSelection.status === "error" || roomSelection.status === "forbidden"
                ? "border-[#F3C9D0] bg-[var(--wc-danger-soft)] text-[var(--wc-danger)]"
                : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)]"
            }`}
          >
            {describeRoomSelection(roomSelection)}
          </div>
        )}
        {assignmentsError && (
          <div role="alert" data-assignments-state="error" className="rounded-2xl border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--wc-danger)]">
            {assignmentsError}
          </div>
        )}
        {!isDemoMode && roomCtx.roster?.status === "ready" && (
          <LegacyImportPanel
            userId={authUserId}
            rooms={roomCtx.roster.data}
            onImported={() => {
              const loaded = loadAccountAssignments(authUserId);
              if (loaded.ok) {
                lastLoadedRef.current = loaded.value as AssignmentItem[];
                setHydratedOwner(authUserId);
                setAssignments(lastLoadedRef.current);
              }
            }}
          />
        )}
        {roomSelection.status === "selected" && studentState === "error" && (
          <div
            role="alert"
            data-student-state="error"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--wc-danger)]"
          >
            <span>
              โหลดรายชื่อนักเรียนของห้อง {activeClass.roomName} ไม่สำเร็จ: {studentError} — ยังไม่แสดงจำนวนนักเรียนและงานที่ต้องใช้รายชื่อ
            </span>
            <button
              type="button"
              onClick={() => setStudentReloadToken((t) => t + 1)}
              className="rounded-xl bg-[var(--wc-danger)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--wc-danger)]"
            >
              ลองโหลดใหม่
            </button>
          </div>
        )}

        {/* ─── 2. UNIFIED WORKSPACE CONTROL & FILTER BAR ─── */}
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-3.5 shadow-2xs border border-[var(--wc-border)] sm:flex-row sm:items-center sm:justify-between">
          {/* Left: Modern Classroom Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--wc-text-muted)] whitespace-nowrap flex items-center gap-1">
              <span>🏫</span>
              <span className="hidden sm:inline">ห้องเรียน:</span>
            </span>
            <div className="relative w-full sm:w-72">
              <select
                id="classroom-select"
                value={selectedClassId}
                data-room-select
                disabled={classrooms.length === 0}
                onChange={(e) => {
                  roomCtx.select(e.target.value);
                  sound.playPop();
                }}
                className="w-full appearance-none rounded-xl border border-[var(--wc-border)] bg-[var(--wc-primary-wash)] py-2 pl-3.5 pr-9 text-xs font-semibold text-[var(--wc-primary)] transition hover:border-[var(--wc-border)] focus:border-[var(--wc-border)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[rgba(61,90,214,.2)] cursor-pointer"
              >
                {!selectedClassId && <option value="">{classrooms.length === 0 ? "ไม่มีห้องเรียน" : "— เลือกห้องเรียน —"}</option>}
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id} className="py-1 text-[var(--wc-text-primary)] font-bold">
                    {c.roomName} • {c.subjectName}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wc-primary)]" />
            </div>
          </div>

          {/* Right: Category Tabs & Search Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Category Segmented Chips */}
            <div className="flex items-center rounded-xl bg-[var(--wc-paper-grain)] p-1 text-xs font-bold text-[var(--wc-text-secondary)]">
              {[
                { id: "all", label: "ทั้งหมด" },
                { id: "worksheet", label: "📄 ใบงาน" },
                { id: "homework", label: "📚 การบ้าน" },
                { id: "project", label: "🎨 ชิ้นงาน" },
                { id: "quiz", label: "✏️ แบบทดสอบ" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    categoryFilter === tab.id
                      ? "bg-white text-[var(--wc-text-primary)] shadow-2xs"
                      : "text-[var(--wc-text-muted)] hover:text-[var(--wc-text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wc-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหางาน..."
                className="w-full rounded-xl border border-[var(--wc-border)] bg-[var(--wc-paper)] py-1.5 pl-8 pr-3 text-xs font-bold text-[var(--wc-text-primary)] placeholder:text-[var(--wc-text-muted)] focus:border-[var(--wc-border)] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* ─── 3. SPLIT WORKSPACE: ASSIGNMENT LIST & LIVE GRADING DESK ─── */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          
          {/* LEFT: Assignment Cards Column (5 cols) */}
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--wc-text-secondary)] uppercase tracking-wide">
                  รายการงานมอบหมาย
                </span>
                <span className="rounded-full bg-[var(--wc-primary-wash)] px-2 py-0.2 text-[10px] font-semibold text-[var(--wc-primary)]">
                  {filteredAssignments.length}
                </span>
              </div>
            </div>

            {filteredAssignments.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[var(--wc-border)] bg-white p-8 text-center shadow-2xs">
                <FolderOpen className="mx-auto h-9 w-9 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-[var(--wc-text-secondary)]">ยังไม่มีงานมอบหมายในหมวดนี้</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredAssignments.map((item) => {
                  const isSelected = item.id === activeAssignmentId;
                  const cat = CATEGORY_CONFIG[item.category];

                  const subCount = students.filter(
                    (s) => item.submissions[s.id]?.status === "on_time" || item.submissions[s.id]?.status === "late"
                  ).length;
                  const percent = rosterVerified && students.length > 0 ? Math.round((subCount / students.length) * 100) : 0;

                  // Deadline status tag
                  const today = thaiToday();
                  const isOverdue = item.dueDate < today;
                  const isDueToday = item.dueDate === today;

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setActiveAssignmentId(item.id);
                        sound.playTick();
                      }}
                      className={`group relative cursor-pointer overflow-hidden rounded-2xl border transition-all duration-150 p-4 ${
                        isSelected
                          ? "border-[var(--wc-border)] bg-[var(--wc-primary-wash)] shadow-soft ring-2 ring-[rgba(61,90,214,.2)]"
                          : "border-[var(--wc-border)] bg-white hover:border-[var(--wc-border-hover)] hover:shadow-2xs"
                      }`}
                    >
                      {/* Left Accent Indicator when selected */}
                      {isSelected && (
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--wc-primary)] rounded-l-full" />
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${cat.badgeBg} ${cat.border} ${cat.text}`}
                          >
                            <span>{cat.icon}</span>
                            <span>{cat.label}</span>
                          </span>

                          {/* Due status pill */}
                          {isOverdue ? (
                            <span className="rounded-md bg-[var(--wc-danger-soft)] border border-[#F3C9D0] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--wc-danger)]">
                              เลยกำหนด
                            </span>
                          ) : isDueToday ? (
                            <span className="rounded-md bg-[var(--wc-warning-soft)] border border-[#EED9A8] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--wc-warning)]">
                              ครบกำหนดวันนี้
                            </span>
                          ) : (
                            <span className="rounded-md bg-[var(--wc-success-soft)] border border-[#C9E3D3] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--wc-success)]">
                              เปิดรับส่ง
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditModal(item);
                            }}
                            className="rounded-md p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)]"
                            title="แก้ไขข้อมูลงาน"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          {!verifiedPortal && <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAssignment(item.id);
                            }}
                            className="rounded-md p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)]"
                            title="ลบงานนี้"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>}
                        </div>
                      </div>

                      <h3 className="mt-2 text-xs sm:text-sm font-semibold text-[var(--wc-text-primary)] group-hover:text-[var(--wc-primary)] transition line-clamp-1">
                        {item.title}
                      </h3>

                      <p className="mt-0.5 text-[11px] font-medium text-[var(--wc-text-muted)] line-clamp-1">
                        {item.description || "ไม่มีคำอธิบายเพิ่มเติม"}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold text-[var(--wc-text-muted)]">
                        <span className="flex items-center gap-1 text-[var(--wc-text-muted)] text-[10px]">
                          <Clock className="h-3 w-3 text-[var(--wc-text-muted)]" />
                          <span>ส่งภายใน {item.dueDate}</span>
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--wc-text-secondary)] bg-[var(--wc-paper-grain)] px-2 py-0.5 rounded-md">
                          เต็ม {item.maxScore} คะแนน
                        </span>
                      </div>

                      {/* Clean Slim Progress Bar */}
                      <div className="mt-2 space-y-1">
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="text-[var(--wc-text-muted)]">
                            {rosterVerified ? `ส่งแล้ว ${subCount}/${students.length} คน` : "ยังตรวจรายชื่อไม่สำเร็จ"}
                          </span>
                          <span className={percent === 100 ? "font-semibold text-[var(--wc-success)]" : "font-semibold text-[var(--wc-primary)]"}>
                            {rosterVerified ? `${percent}%` : "—"}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--wc-paper-grain)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              percent === 100 ? "bg-[var(--wc-success)]" : percent > 50 ? "bg-[var(--wc-primary-hover)]" : "bg-amber-500"
                            }`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Live Grading Desk (7 cols) */}
          <div className="space-y-4 lg:col-span-7">
            {activeAssignment ? (
              <div className="overflow-hidden rounded-[20px] border border-[var(--wc-border)] bg-white shadow-soft-sm">
                
                {/* Desk Header */}
                <div className="border-b border-[var(--wc-border)] bg-[var(--wc-paper)] p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--wc-text-muted)] uppercase tracking-wide">
                          โต๊ะตรวจงาน:
                        </span>
                        <span className="rounded-md bg-[var(--wc-primary-wash)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wc-primary)]">
                          {CATEGORY_CONFIG[activeAssignment.category].label}
                        </span>
                        <span className="text-[10px] font-bold text-[var(--wc-text-muted)]">
                          กำหนด: {activeAssignment.dueDate} {activeAssignment.dueTime} น.
                        </span>
                      </div>
                      <h2 className="text-base sm:text-lg font-semibold text-[var(--wc-text-primary)] leading-snug">
                        {activeAssignment.title}
                      </h2>
                      {verifiedPortal && formScope && activeAssignment.classroomId === selectedClassId &&
                        <HomeworkPublication key={JSON.stringify([formScope,activeAssignment.id])} room={selectedClassId} id={activeAssignment.id}
                          marks={activeAssignment.submissions} onAnswers={receivePublishedAnswers} onDeleteDraft={() => handleDeleteAssignment(activeAssignment.id)}
                          content={{ title:activeAssignment.title,instructions:activeAssignment.description,date:activeAssignment.dueDate,
                            time:activeAssignment.dueTime,maxScore:activeAssignment.maxScore }} />}
                      <p className="text-xs font-medium text-[var(--wc-text-muted)] line-clamp-2">
                        {activeAssignment.description}
                      </p>
                    </div>

                    {/* Mode Toggle: Quick vs Detailed */}
                    <div className="inline-flex rounded-xl bg-[var(--wc-border)] p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setGradingMode("quick");
                          sound.playPop();
                        }}
                        className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                          gradingMode === "quick"
                            ? "bg-white text-[var(--wc-primary)] shadow-2xs"
                            : "text-[var(--wc-text-secondary)] hover:text-[var(--wc-text-primary)]"
                        }`}
                      >
                        ⚡ ตรวจด่วน
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGradingMode("detailed");
                          sound.playPop();
                        }}
                        className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                          gradingMode === "detailed"
                            ? "bg-white text-purple-700 shadow-2xs"
                            : "text-[var(--wc-text-secondary)] hover:text-[var(--wc-text-primary)]"
                        }`}
                      >
                        📝 ตรวจละเอียด
                      </button>
                    </div>
                  </div>

                  {/* Clean Action Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wc-border)] pt-3">
                    {/* Left: Quick Grading Batch Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleGiveMaxScoreToAllSubmitted}
                        className="rounded-xl bg-[var(--wc-success-soft)] border border-[#C9E3D3] px-3 py-1.5 text-xs font-semibold text-[var(--wc-success)] hover:bg-[var(--wc-success-soft)] transition shadow-2xs"
                        title="ให้คะแนนเต็มกับทุกคนที่ส่งแล้ว"
                      >
                        ✓ เต็ม ({activeAssignment.maxScore}) ทุกคนที่ส่ง
                      </button>
                      <button
                        type="button"
                        onClick={handleMarkAllOnTimeWithFullScore}
                        className="rounded-xl border border-[var(--wc-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper)] transition shadow-2xs"
                        title="เช็กส่งตรงเวลาและให้คะแนนเต็มทุกคน"
                      >
                        ✓ ส่งตรงเวลาทุกคน
                      </button>
                    </div>

                    {/* Right: Export & Tool Buttons */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => requireVerifiedRoster() && setIsSyncModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:from-blue-700 hover:to-indigo-700 transition"
                        title="ซิงค์คะแนนชิ้นงานนี้เข้าสมุด ปพ.5"
                      >
                        <Award className="h-3.5 w-3.5 text-amber-300" />
                        <span>ซิงค์ ปพ.5</span>
                      </button>

                      {/* 1-Click Export Official Excel (.xlsx) */}
                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:from-emerald-700 hover:to-teal-700 transition shadow-2xs"
                        title="ดาวน์โหลดคะแนนเป็นไฟล์ Excel (.xlsx) แบบฟอร์มทางการ"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-200" />
                        <span>Excel (.xlsx)</span>
                      </button>

                      {/* 1-Click Export CSV */}
                      <button
                        type="button"
                        onClick={handleExportCSV}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper)] transition shadow-2xs"
                        title="ดาวน์โหลดคะแนนเป็นไฟล์ CSV"
                      >
                        <Download className="h-3.5 w-3.5 text-[var(--wc-text-muted)]" />
                        <span className="hidden sm:inline">CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => requireVerifiedRoster() && setIsMissingAlertModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-danger)] hover:bg-[var(--wc-danger-soft)] transition shadow-2xs"
                        title="สร้างข้อความตามงานค้างส่งใน LINE"
                      >
                        <Copy className="h-3.5 w-3.5 text-[var(--wc-danger)]" />
                        <span className="hidden sm:inline">ตามงาน</span>
                      </button>

                      {/* 📋 ปุ่มคัดลอกลิงก์ส่งงานให้นักเรียน */}
                      {!verifiedPortal && <>
                      <button
                        type="button"
                        onClick={() => activeAssignment && handleCopyDirectAssignmentLink(activeAssignment)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-primary-wash)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-primary)] hover:bg-[var(--wc-primary-wash)] transition shadow-2xs cursor-pointer"
                        title="คัดลอกลิงก์ส่งงานให้นักเรียน (แชร์ใน LINE หรือ Google Classroom)"
                      >
                        {copiedAssignLinkId === activeAssignment?.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[var(--wc-success)] stroke-[3]" />
                            <span>คัดลอกแล้ว!</span>
                          </>
                        ) : (
                          <>
                            <ExternalLink className="h-3.5 w-3.5 text-[var(--wc-primary)]" />
                            <span className="hidden sm:inline">ลิงก์ส่งงาน</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsStudentViewModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-primary-wash)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wc-primary)] hover:bg-[var(--wc-primary-wash)] transition shadow-2xs"
                        title="ดูมุมมองจำลองแอปนักเรียนบนมือถือ"
                      >
                        <Smartphone className="h-3.5 w-3.5 text-[var(--wc-primary)]" />
                        <span className="hidden sm:inline">มุมมองนักเรียน</span>
                      </button>
                      </>}

                      <button
                        type="button"
                        onClick={handlePrintScoreReport}
                        className="rounded-xl border border-[var(--wc-border)] bg-white p-1.5 text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition shadow-2xs"
                        title="พิมพ์ใบคะแนน A4"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Clean Interactive KPI Strip (4 Chips) */}
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <button
                      type="button"
                      onClick={() => setSubmissionFilter("all")}
                      className={`rounded-xl p-2 border transition text-center ${
                        submissionFilter === "all"
                          ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                          : "bg-white text-[var(--wc-text-secondary)] border-[var(--wc-border)] hover:bg-[var(--wc-paper)]"
                      }`}
                    >
                      <p className={`text-[10px] font-bold ${submissionFilter === "all" ? "text-slate-300" : "text-[var(--wc-text-muted)]"}`}>
                        ทั้งหมด
                      </p>
                      <p className="font-semibold text-sm">{rosterVerified ? `${students.length} คน` : "—"}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmissionFilter("submitted")}
                      className={`rounded-xl p-2 border transition text-center ${
                        submissionFilter === "submitted"
                          ? "bg-[var(--wc-success)] text-white border-emerald-700 shadow-2xs"
                          : "bg-[var(--wc-success-soft)] text-[var(--wc-success)] border-[#C9E3D3] hover:bg-[var(--wc-success-soft)]"
                      }`}
                    >
                      <p className={`text-[10px] font-bold ${submissionFilter === "submitted" ? "text-emerald-100" : "text-[var(--wc-success)]"}`}>
                        ส่งแล้ว
                      </p>
                      <p className="font-semibold text-sm">{activeStats.submitted} คน</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmissionFilter("missing")}
                      className={`rounded-xl p-2 border transition text-center ${
                        submissionFilter === "missing"
                          ? "bg-[var(--wc-danger)] text-white border-rose-700 shadow-2xs"
                          : "bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] border-[#F3C9D0] hover:bg-[var(--wc-danger-soft)]"
                      }`}
                    >
                      <p className={`text-[10px] font-bold ${submissionFilter === "missing" ? "text-rose-100" : "text-[var(--wc-danger)]"}`}>
                        ยังไม่ส่ง
                      </p>
                      <p className="font-semibold text-sm">{activeStats.missing} คน</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsScoreDistModalOpen(true)}
                      className="rounded-xl bg-[var(--wc-warning-soft)] p-2 border border-[#EED9A8] hover:bg-[var(--wc-warning-soft)] transition text-center group"
                      title="คลิกเพื่อดูกราฟการกระจายคะแนนของห้อง"
                    >
                      <p className="text-[10px] font-bold text-[var(--wc-warning)] flex items-center justify-center gap-1">
                        <span>เฉลี่ย</span>
                        <BarChart3 className="h-2.5 w-2.5 text-[var(--wc-warning)] group-hover:scale-110 transition" />
                      </p>
                      <p className="font-semibold text-sm text-[var(--wc-warning)]">
                        {activeStats.avgScore} <span className="text-[10px] font-normal text-[var(--wc-warning)]">/ {activeAssignment.maxScore}</span>
                      </p>
                    </button>
                  </div>
                </div>

                {/* Desk Sub-Filter & In-Desk Student Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wc-border)] bg-white px-4 py-2 text-xs">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold text-[var(--wc-text-muted)]">แสดง:</span>
                    {[
                      { id: "all", label: "ทั้งหมด" },
                      { id: "submitted", label: "ส่งแล้ว" },
                      { id: "missing", label: "ยังไม่ส่ง" },
                      { id: "ungraded", label: "⏳ รอตรวจคะแนน" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSubmissionFilter(tab.id as any)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                          submissionFilter === tab.id
                            ? "bg-slate-800 text-white"
                            : "text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-40 sm:w-48">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--wc-text-muted)]" />
                    <input
                      type="text"
                      value={studentSearchQuery}
                      onChange={(e) => setStudentSearchQuery(e.target.value)}
                      placeholder="ค้นหาชื่อ หรือเลขที่..."
                      className="w-full rounded-lg border border-[var(--wc-border)] bg-[var(--wc-paper)] py-1 pl-7 pr-2 text-[11px] font-bold text-[var(--wc-text-secondary)] placeholder:text-[var(--wc-text-muted)] focus:border-[var(--wc-border)] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Students Grading List (Clean & Spacious) */}
                <div className="divide-y divide-[var(--wc-paper-grain)] max-h-[560px] overflow-y-auto">
                  {isLoadingStudents ? (
                    <div data-student-state="loading" className="flex flex-col items-center justify-center p-12 text-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-3 border-[var(--wc-border)] border-t-transparent mb-3" />
                      <p className="text-xs font-bold text-[var(--wc-text-muted)]">กำลังโหลดรายชื่อนักเรียนในห้อง {activeClass.roomName}...</p>
                    </div>
                  ) : studentState === "error" ? (
                    <div data-student-state="error" role="alert" className="flex flex-col items-center justify-center p-12 text-center space-y-3">
                      <p className="text-sm font-semibold text-[var(--wc-danger)]">โหลดรายชื่อนักเรียนของห้อง {activeClass.roomName} ไม่สำเร็จ</p>
                      <p className="text-xs font-medium text-[var(--wc-text-muted)] max-w-xs">
                        {studentError} — ระบบไม่ได้ใช้รายชื่อที่ค้างในเครื่องแทน และยังไม่นับการส่งงานของห้องนี้
                      </p>
                      <button
                        type="button"
                        onClick={() => setStudentReloadToken((t) => t + 1)}
                        className="rounded-xl bg-[var(--wc-danger)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--wc-danger)]"
                      >
                        ลองโหลดใหม่
                      </button>
                    </div>
                  ) : students.length === 0 ? (
                    <div data-student-state="empty" className="flex flex-col items-center justify-center p-12 text-center space-y-3">
                      <div className="h-14 w-14 rounded-2xl bg-[var(--wc-primary-wash)] flex items-center justify-center text-3xl shadow-inner text-[var(--wc-primary)]">
                        👥
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-[var(--wc-text-primary)]">
                          ยังไม่มีรายชื่อนักเรียนในห้อง {activeClass.roomName}
                        </h4>
                        <p className="mt-1 text-xs font-medium text-[var(--wc-text-muted)] max-w-xs">
                          คุณครูสามารถเพิ่มรายชื่อนักเรียนหรือนำเข้าไฟล์ในห้องนี้ได้ที่หน้าจัดการห้องเรียน
                        </p>
                      </div>
                      <Link
                        href="/dashboard/classroom"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--wc-primary)] shadow-sm transition"
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>ไปที่เมนูห้องเรียนเพื่อเพิ่มนักเรียน</span>
                      </Link>
                    </div>
                  ) : displayedStudents.length === 0 ? (
                    <div className="p-10 text-center text-[var(--wc-text-muted)]">
                      {submissionFilter === "missing" ? (
                        <div className="space-y-1">
                          <p className="text-3xl">🎉</p>
                          <p className="text-xs font-semibold text-[var(--wc-success)]">ยอดเยี่ยม! ส่งงานครบทุกคนแล้ว</p>
                        </div>
                      ) : submissionFilter === "ungraded" ? (
                        <div className="space-y-1">
                          <p className="text-3xl">✨</p>
                          <p className="text-xs font-semibold text-[var(--wc-primary)]">ตรวจให้คะแนนครบทุกคนที่ส่งแล้ว</p>
                        </div>
                      ) : (
                        <p className="text-xs font-bold">ไม่พบนักเรียนตามเงื่อนไขที่ค้นหา</p>
                      )}
                    </div>
                  ) : (
                    displayedStudents.map((st) => {
                      const sub = activeAssignment.submissions[st.id] || {
                        status: "missing",
                        score: null,
                      };

                      return (
                        <div
                          key={st.id}
                          className="p-3.5 hover:bg-[var(--wc-paper)] transition space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            
                            {/* Student Profile Info */}
                            <div className="flex items-center gap-2.5 min-w-[170px]">
                              <span className="w-6 text-center text-xs font-semibold text-[var(--wc-text-muted)]">
                                #{st.number}
                              </span>
                              <img
                                src={st.photo || (st.avatar && st.avatar.startsWith("avatar-") ? `/avatars/${st.avatar}.png` : `/avatars/avatar-${((st.number - 1) % 8) + 1}.png`)}
                                alt={st.name}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = "/avatars/avatar-1.png";
                                }}
                                className="h-8 w-8 rounded-full border border-[#EED9A8] object-cover bg-[var(--wc-warning-soft)] shadow-2xs"
                              />
                              <div>
                                <p className="text-xs font-semibold text-[var(--wc-text-primary)] leading-tight">{st.name}</p>
                                <p className="text-[10px] font-bold text-[var(--wc-warning)]">★ {st.points} ดาว</p>
                              </div>
                            </div>

                            {/* Clean Segmented Status Picker */}
                            <div className="inline-flex rounded-xl bg-[var(--wc-paper-grain)] p-0.5 border border-[var(--wc-border)]">
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateSubmission(st.id, {
                                    status: "on_time",
                                    score: sub.score === null ? activeAssignment.maxScore : sub.score,
                                  });
                                  sound.playPop();
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  sub.status === "on_time"
                                    ? "bg-[var(--wc-success)] text-white shadow-2xs"
                                    : "text-[var(--wc-text-muted)] hover:text-[var(--wc-success)]"
                                }`}
                              >
                                ✓ ส่งตรงเวลา
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateSubmission(st.id, {
                                    status: "late",
                                    score: sub.score === null ? activeAssignment.maxScore - 1 : sub.score,
                                  });
                                  sound.playPop();
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  sub.status === "late"
                                    ? "bg-amber-500 text-white shadow-2xs"
                                    : "text-[var(--wc-text-muted)] hover:text-[var(--wc-warning)]"
                                }`}
                              >
                                ส่งช้า
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateSubmission(st.id, { status: "missing", score: null });
                                  sound.playPop();
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  sub.status === "missing"
                                    ? "bg-[var(--wc-danger)] text-white shadow-2xs"
                                    : "text-[var(--wc-text-muted)] hover:text-[var(--wc-danger)]"
                                }`}
                              >
                                ✕ ยังไม่ส่ง
                              </button>
                            </div>

                            {/* Score Input & Clean Quick Increments */}
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                max={activeAssignment.maxScore}
                                value={sub.score === null || sub.score === undefined ? "" : sub.score}
                                onChange={(e) => {
                                  const val = e.target.value === "" ? null : Number(e.target.value);
                                  handleUpdateSubmission(st.id, {
                                    score: val,
                                    status: val !== null && sub.status === "missing" ? "on_time" : sub.status,
                                  });
                                }}
                                placeholder="0"
                                className="w-14 rounded-xl border border-[var(--wc-border)] bg-white py-1 text-center text-xs font-semibold text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none focus:ring-1 focus:ring-[rgba(61,90,214,.2)]"
                              />
                              <span className="text-[11px] font-bold text-[var(--wc-text-muted)]">
                                / {activeAssignment.maxScore}
                              </span>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateSubmission(st.id, {
                                      score: activeAssignment.maxScore,
                                      status: sub.status === "missing" ? "on_time" : sub.status,
                                    });
                                    sound.playPop();
                                  }}
                                  className="rounded-lg bg-[var(--wc-warning-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wc-warning)] hover:bg-amber-200 transition"
                                  title="ให้คะแนนเต็ม"
                                >
                                  เต็ม
                                </button>
                                {activeAssignment.maxScore >= 5 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newScore = Math.max(0, activeAssignment.maxScore - 1);
                                        handleUpdateSubmission(st.id, {
                                          score: newScore,
                                          status: sub.status === "missing" ? "on_time" : sub.status,
                                        });
                                        sound.playPop();
                                      }}
                                      className="rounded-lg bg-[var(--wc-paper-grain)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)] transition"
                                      title="หัก 1 คะแนน"
                                    >
                                      -1
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newScore = Math.max(0, activeAssignment.maxScore - 2);
                                        handleUpdateSubmission(st.id, {
                                          score: newScore,
                                          status: sub.status === "missing" ? "on_time" : sub.status,
                                        });
                                        sound.playPop();
                                      }}
                                      className="rounded-lg bg-[var(--wc-paper-grain)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)] transition"
                                      title="หัก 2 คะแนน"
                                    >
                                      -2
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Detailed Mode: Feedback Input & Quick Compliment Chips */}
                          {gradingMode === "detailed" && (
                            <div className="pl-9 space-y-1.5 pt-1">
                              <input
                                type="text"
                                value={sub.feedback || ""}
                                onChange={(e) => {
                                  handleUpdateSubmission(st.id, { feedback: e.target.value });
                                }}
                                placeholder="พิมพ์ข้อเสนอแนะครู... (เช่น ลายมือสวยงาม, ต้องปรับปรุงข้อ 2)"
                                className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3 py-1.5 text-xs text-[var(--wc-text-primary)] focus:border-purple-500 focus:outline-none"
                              />
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-bold text-[var(--wc-text-muted)]">คำชมสำเร็จรูป:</span>
                                {[
                                  "⭐ ยอดเยี่ยมมาก",
                                  "✍️ ลายมือสวยงาม",
                                  "🎯 ตอบครบถ้วน",
                                  "💡 ทำงานเรียบร้อย",
                                  "✏️ ปรับปรุงข้อที่ผิด",
                                  "⏰ ส่งตรงเวลาดีมาก",
                                ].map((chip, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      const current = sub.feedback || "";
                                      const next = current ? `${current} • ${chip}` : chip;
                                      handleUpdateSubmission(st.id, { feedback: next });
                                      sound.playPop();
                                    }}
                                    className="rounded-md border border-purple-200 bg-purple-50/70 px-2 py-0.5 text-[10px] font-bold text-purple-800 hover:bg-purple-100 transition"
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desk Bottom Ergonomic Tip */}
                <div className="border-t border-[var(--wc-border)] bg-[var(--wc-paper)] px-4 py-2.5 text-[11px] font-medium text-[var(--wc-text-muted)] flex items-center justify-between">
                  <span>💡 ทิป: คลิกที่ช่องคะแนนแล้วพิมพ์ตัวเลข หรือกดปุ่ม <strong>"เต็ม"</strong> เพื่อตรวจได้อย่างรวดเร็ว</span>
                  <span className="font-bold text-[var(--wc-primary)]">บันทึกอัตโนมัติแล้ว ✓</span>
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] border-2 border-dashed border-[var(--wc-border)] bg-white p-12 text-center shadow-2xs">
                <BookOpenCheck className="mx-auto h-12 w-12 text-slate-300 mb-2" />
                <h3 className="text-base font-semibold text-[var(--wc-text-primary)]">เลือกงานมอบหมายทางด้านซ้าย</h3>
                <p className="mt-1 text-xs font-medium text-[var(--wc-text-muted)]">
                  คลิกที่งานชิ้นใดก็ได้เพื่อเปิดโต๊ะตรวจงาน ตรวจสถานะ และกรอกคะแนนนักเรียน
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ─── MODAL: SCORE DISTRIBUTION & ANALYTICS ─── */}
        {isScoreDistModalOpen && activeAssignment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="relative w-full max-w-md overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[var(--wc-border)] pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[var(--wc-primary)]" />
                  <h3 className="text-base font-semibold text-[var(--wc-text-primary)]">การกระจายคะแนนของห้อง</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsScoreDistModalOpen(false)}
                  className="rounded-full p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold text-[var(--wc-text-muted)]">{activeAssignment.title}</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-semibold text-[var(--wc-text-primary)]">{activeStats.avgScore}</span>
                  <span className="text-xs text-[var(--wc-text-muted)] font-bold">/ {activeAssignment.maxScore} คะแนนเฉลี่ย</span>
                </div>
              </div>

              {/* Distribution Bars */}
              <div className="space-y-3">
                {[
                  { label: "80-100% (ดีเยี่ยม)", count: activeStats.distribution.excellent, color: "bg-[var(--wc-success)]", text: "text-[var(--wc-success)]" },
                  { label: "70-79% (ดี)", count: activeStats.distribution.good, color: "bg-[var(--wc-primary-hover)]", text: "text-[var(--wc-primary)]" },
                  { label: "50-69% (ผ่านเกณฑ์)", count: activeStats.distribution.pass, color: "bg-amber-500", text: "text-[var(--wc-warning)]" },
                  { label: "< 50% (ต้องปรับปรุง)", count: activeStats.distribution.needHelp, color: "bg-[var(--wc-danger)]", text: "text-[var(--wc-danger)]" },
                ].map((tier, idx) => {
                  const pct = activeStats.graded > 0 ? Math.round((tier.count / activeStats.graded) * 100) : 0;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span className={tier.text}>{tier.label}</span>
                        <span className="text-[var(--wc-text-secondary)]">{tier.count} คน ({pct}%)</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--wc-paper-grain)] overflow-hidden">
                        <div className={`h-full ${tier.color} rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[var(--wc-paper)] p-3 text-xs text-[var(--wc-text-secondary)] space-y-1 border border-[var(--wc-border)]">
                <p className="font-bold text-[var(--wc-text-primary)]">📌 สรุปภาพรวม:</p>
                <p>นักเรียนตรวจคะแนนแล้ว <strong>{activeStats.graded}/{activeStats.submitted} คน</strong> (ยังไม่ส่ง {activeStats.missing} คน)</p>
              </div>

              <button
                type="button"
                onClick={() => setIsScoreDistModalOpen(false)}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        )}

        {/* ─── MODAL: CREATE / EDIT ASSIGNMENT ─── */}
        {isModalOpen && formScope && openedScope === formScope && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="relative w-full max-w-lg overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)]">
              <div className="flex items-center justify-between bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 text-white">
                <div className="flex items-center gap-2">
                  <BookOpenCheck className="h-5 w-5" />
                  <h3 className="text-base font-semibold">
                    {editingAssignment ? "แก้ไขงานมอบหมาย" : "สร้างงานมอบหมายใหม่"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form aria-label="งานมอบหมาย" onSubmit={handleSaveAssignment} className="space-y-4 p-6">
                {assignmentsError && <p role="alert" className="text-sm text-[var(--wc-danger)]">{assignmentsError}</p>}
                <div>
                  <label htmlFor="assignment-title" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                    หัวข้องานมอบหมาย / ชื่อการบ้าน *
                  </label>
                  <input
                    type="text"
                    required
                    id="assignment-title" value={modalTitle}
                    pattern={".*\\S.*"}
                    title="กรอกหัวข้องานอย่างน้อยหนึ่งตัวอักษร"
                    onChange={(e) => setModalTitle(e.target.value)}
                    placeholder="เช่น ใบงานที่ 3: ระบบย่อยอาหาร, แบบฝึกหัดบทที่ 2..."
                    className="w-full rounded-xl border border-[var(--wc-border)] px-3.5 py-2.5 text-xs font-bold text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none"
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="assignment-desc" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                    รายละเอียดคำสั่งงาน / แนวทางการทำ
                  </label>
                  <textarea
                    rows={3}
                    id="assignment-desc" value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                    placeholder="ระบุคำสั่ง คำชี้แจง หรือหน้าที่ให้นักเรียนทำ..."
                    className="w-full rounded-xl border border-[var(--wc-border)] px-3.5 py-2 text-xs font-medium text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="assignment-category" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                      ประเภทงาน
                    </label>
                    <select
                      id="assignment-category" value={modalCategory}
                      onChange={(e) => setModalCategory(e.target.value as AssignmentCategory)}
                      className="w-full rounded-xl border border-[var(--wc-border)] bg-white px-3 py-2 text-xs font-bold text-[var(--wc-text-primary)] focus:outline-none cursor-pointer"
                    >
                      <option value="homework">📚 การบ้าน</option>
                      <option value="worksheet">📄 ใบงาน</option>
                      <option value="project">🎨 ชิ้นงาน/โครงงาน</option>
                      <option value="quiz">✏️ แบบฝึกหัด/ทดสอบ</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="assignment-score" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                      คะแนนเต็ม
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      required id="assignment-score" value={modalMaxScore}
                      onChange={(e) => setModalMaxScore(e.target.value)}
                      className="w-full rounded-xl border border-[var(--wc-border)] px-3 py-2 text-xs font-semibold text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="assignment-date" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                      วันกำหนดส่ง
                    </label>
                    <input
                      type="date" required
                      id="assignment-date" value={modalDueDate}
                      onChange={(e) => setModalDueDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--wc-border)] px-3 py-2 text-xs font-bold text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="assignment-time" className="mb-1 block text-xs font-semibold text-[var(--wc-text-secondary)]">
                      เวลากำหนดส่ง
                    </label>
                    <input
                      type="time" required
                      id="assignment-time" value={modalDueTime}
                      onChange={(e) => setModalDueTime(e.target.value)}
                      className="w-full rounded-xl border border-[var(--wc-border)] px-3 py-2 text-xs font-bold text-[var(--wc-text-primary)] focus:border-[var(--wc-border)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--wc-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl px-4 py-2 text-xs font-bold text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-5 py-2 text-xs font-semibold text-white shadow-md hover:bg-[var(--wc-primary-hover)] transition"
                  >
                    <Check className="h-4 w-4" />
                    <span>{editingAssignment ? "บันทึกการแก้ไข" : "สร้างงานมอบหมาย"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── MODAL: SYNC TO GRADEBOOK (ปพ.5) ─── */}
        <SyncToGradebookModal
          isOpen={isSyncModalOpen}
          onClose={() => setIsSyncModalOpen(false)}
          assignment={activeAssignment}
          totalStudents={students.length}
        />

        {/* ─── MODAL: MISSING WORK ALERT & LINE REMINDER ─── */}
        <MissingWorkAlertModal
          isOpen={isMissingAlertModalOpen}
          onClose={() => setIsMissingAlertModalOpen(false)}
          assignment={activeAssignment}
          students={students}
          teacherName={profile.displayName}
        />

        {/* ─── MODAL: STUDENT MOBILE VIEW PREVIEW ─── */}
        <StudentViewPreviewModal
          isOpen={isStudentViewModalOpen}
          onClose={() => setIsStudentViewModalOpen(false)}
          assignment={activeAssignment}
          students={students}
          teacherName={profile.displayName}
          roomPin={activeAssignment ? computeClassroomPin(activeAssignment.roomName, activeAssignment.classroomId) : undefined}
        />
      </div>
    </div>
  );
}
