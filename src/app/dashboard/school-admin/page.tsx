"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Users,
  BookOpenCheck,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Printer,
  Search,
  Filter,
  Plus,
  ChevronRight,
  Award,
  TrendingUp,
  BarChart3,
  Layers,
  Sparkles,
  UserCheck,
  GraduationCap,
  Calendar,
  X,
  Trash2,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";

const SCHOOL_CLASSROOMS_KEY = "classplus_school_admin_classrooms_v1";
const SCHOOL_TEACHERS_KEY = "classplus_school_admin_teachers_v1";

interface ClassroomRecord {
  id: string;
  grade: string;
  roomName: string;
  homeroomTeacher: string;
  studentCount: number;
  subjectCount: number;
  pp5Status: "approved" | "pending" | "in_progress";
  submissionDate?: string;
  gpa: number;
}

interface TeacherRecord {
  id: string;
  name: string;
  role: "teacher" | "homeroom" | "head_academic";
  assignedRooms: string[];
  subjects: string[];
  status: "active" | "leave";
}

const INITIAL_CLASSROOMS: ClassroomRecord[] = [
  { id: "c1", grade: "ป.1", roomName: "ป.1/1", homeroomTeacher: "ครูกานดา มณีโชติ", studentCount: 32, subjectCount: 8, pp5Status: "approved", submissionDate: "28 ต.ค. 2569", gpa: 3.45 },
  { id: "c2", grade: "ป.1", roomName: "ป.1/2", homeroomTeacher: "ครูวิชัย สุขเกษม", studentCount: 30, subjectCount: 8, pp5Status: "approved", submissionDate: "29 ต.ค. 2569", gpa: 3.38 },
  { id: "c3", grade: "ป.2", roomName: "ป.2/1", homeroomTeacher: "ครูนภาลัย จิตผ่อง", studentCount: 34, subjectCount: 8, pp5Status: "approved", submissionDate: "27 ต.ค. 2569", gpa: 3.52 },
  { id: "c4", grade: "ป.3", roomName: "ป.3/1", homeroomTeacher: "ครูอภิสิทธิ์ วงศ์งาม", studentCount: 31, subjectCount: 9, pp5Status: "pending", submissionDate: "30 ต.ค. 2569", gpa: 3.25 },
  { id: "c5", grade: "ป.4", roomName: "ป.4/1", homeroomTeacher: "ครูสุมนทา แก้วมณี", studentCount: 35, subjectCount: 9, pp5Status: "pending", submissionDate: "30 ต.ค. 2569", gpa: 3.18 },
  { id: "c6", grade: "ป.5", roomName: "ป.5/1", homeroomTeacher: "ครูสมชาย สายสมร", studentCount: 35, subjectCount: 10, pp5Status: "approved", submissionDate: "29 ต.ค. 2569", gpa: 3.42 },
  { id: "c7", grade: "ป.5", roomName: "ป.5/2", homeroomTeacher: "ครูพรทิพย์ สว่างแดด", studentCount: 33, subjectCount: 10, pp5Status: "in_progress", gpa: 3.12 },
  { id: "c8", grade: "ป.6", roomName: "ป.6/1", homeroomTeacher: "ครูวีระยุทธ เกรียงไกร", studentCount: 36, subjectCount: 10, pp5Status: "approved", submissionDate: "28 ต.ค. 2569", gpa: 3.65 },
  { id: "c9", grade: "ม.1", roomName: "ม.1/1", homeroomTeacher: "ครูธนากร รุ่งเรือง", studentCount: 38, subjectCount: 12, pp5Status: "pending", submissionDate: "31 ต.ค. 2569", gpa: 3.20 },
  { id: "c10", grade: "ม.2", roomName: "ม.2/1", homeroomTeacher: "ครูกชกร บวรศิริ", studentCount: 37, subjectCount: 12, pp5Status: "in_progress", gpa: 2.98 },
  { id: "c11", grade: "ม.3", roomName: "ม.3/1", homeroomTeacher: "ครูพงษ์พันธ์ รักถิ่น", studentCount: 39, subjectCount: 12, pp5Status: "approved", submissionDate: "26 ต.ค. 2569", gpa: 3.35 },
  { id: "c12", grade: "ม.3", roomName: "ม.3/2", homeroomTeacher: "ครูอังคณา ศรีเจริญ", studentCount: 36, subjectCount: 12, pp5Status: "in_progress", gpa: 3.05 },
];

const INITIAL_TEACHERS: TeacherRecord[] = [
  { id: "t1", name: "ครูกานดา มณีโชติ", role: "homeroom", assignedRooms: ["ป.1/1"], subjects: ["ภาษาไทย", "คณิตศาสตร์"], status: "active" },
  { id: "t2", name: "ครูวิชัย สุขเกษม", role: "homeroom", assignedRooms: ["ป.1/2"], subjects: ["วิทยาศาสตร์", "ศิลปะ"], status: "active" },
  { id: "t3", name: "ครูสมชาย สายสมร", role: "homeroom", assignedRooms: ["ป.5/1"], subjects: ["เทคโนโลยี", "สุขศึกษา"], status: "active" },
  { id: "t4", name: "ดร.ณรงค์ฤทธิ์ ธนกิจการ", role: "head_academic", assignedRooms: ["ทุกห้อง"], subjects: ["กำกับฝ่ายวิชาการ"], status: "active" },
  { id: "t5", name: "ครูวีระยุทธ เกรียงไกร", role: "homeroom", assignedRooms: ["ป.6/1"], subjects: ["คณิตศาสตร์", "ภาษาอังกฤษ"], status: "active" },
  { id: "t6", name: "ครูธนากร รุ่งเรือง", role: "homeroom", assignedRooms: ["ม.1/1"], subjects: ["สังคมศึกษา", "ประวัติศาสตร์"], status: "active" },
];

export default function SchoolAdminPage() {
  const [activeTab, setActiveTab] = useState<"pp5_center" | "teachers" | "analytics">("pp5_center");
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>(INITIAL_CLASSROOMS);
  const [teachers, setTeachers] = useState<TeacherRecord[]>(INITIAL_TEACHERS);
  const [filterGrade, setFilterGrade] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state for adding / editing teacher assignments
  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [teacherFormName, setTeacherFormName] = useState("");
  const [teacherFormRole, setTeacherFormRole] = useState<TeacherRecord["role"]>("homeroom");
  const [teacherFormRooms, setTeacherFormRooms] = useState("");
  const [teacherFormSubjects, setTeacherFormSubjects] = useState("");

  useEffect(() => {
    try {
      const savedClassrooms = localStorage.getItem(SCHOOL_CLASSROOMS_KEY);
      if (savedClassrooms) {
        const parsed = JSON.parse(savedClassrooms);
        if (Array.isArray(parsed) && parsed.length > 0) setClassrooms(parsed);
      }
      const savedTeachers = localStorage.getItem(SCHOOL_TEACHERS_KEY);
      if (savedTeachers) {
        const parsed = JSON.parse(savedTeachers);
        if (Array.isArray(parsed) && parsed.length > 0) setTeachers(parsed);
      }
    } catch {
      /* ignore */
    }

    fetch("/api/admin/hub", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((resData) => {
        const srv = resData?.data;
        if (!srv) return;
        if (Array.isArray(srv.schoolClassrooms) && srv.schoolClassrooms.length > 0) {
          setClassrooms(srv.schoolClassrooms);
          localStorage.setItem(SCHOOL_CLASSROOMS_KEY, JSON.stringify(srv.schoolClassrooms));
        }
        if (Array.isArray(srv.schoolTeachers) && srv.schoolTeachers.length > 0) {
          setTeachers(srv.schoolTeachers);
          localStorage.setItem(SCHOOL_TEACHERS_KEY, JSON.stringify(srv.schoolTeachers));
        }
      })
      .catch(() => {});
  }, []);

  const persistSchoolState = (nextClassrooms: ClassroomRecord[], nextTeachers: TeacherRecord[]) => {
    try {
      localStorage.setItem(SCHOOL_CLASSROOMS_KEY, JSON.stringify(nextClassrooms));
      localStorage.setItem(SCHOOL_TEACHERS_KEY, JSON.stringify(nextTeachers));
      void fetch("/api/admin/hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolClassrooms: nextClassrooms,
          schoolTeachers: nextTeachers,
        }),
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  };

  // Statistics
  const totalStudents = useMemo(() => classrooms.reduce((acc, c) => acc + c.studentCount, 0), [classrooms]);
  const approvedCount = useMemo(() => classrooms.filter((c) => c.pp5Status === "approved").length, [classrooms]);
  const pendingCount = useMemo(() => classrooms.filter((c) => c.pp5Status === "pending").length, [classrooms]);
  const averageSchoolGPA = useMemo(() => {
    const sum = classrooms.reduce((acc, c) => acc + c.gpa, 0);
    return (sum / Math.max(1, classrooms.length)).toFixed(2);
  }, [classrooms]);

  const handleApprovePP5 = (roomId: string) => {
    sound.playWin();
    launchConfetti();
    setClassrooms((prev) => {
      const next = prev.map((c) =>
        c.id === roomId ? { ...c, pp5Status: "approved" as const, submissionDate: "อนุมัติแล้ววันนี้" } : c
      );
      persistSchoolState(next, teachers);
      return next;
    });
    setNotice("✅ ลงนามอนุมัติเล่ม ปพ.5 เรียบร้อยแล้ว ข้อมูลถูกบันทึกเข้าระบบโรงเรียน");
    setTimeout(() => setNotice(null), 3500);
  };

  const openAddTeacherModal = () => {
    sound.playPop();
    setEditingTeacher(null);
    setTeacherFormName("");
    setTeacherFormRole("homeroom");
    setTeacherFormRooms("ป.1/1");
    setTeacherFormSubjects("ภาษาไทย, คณิตศาสตร์");
    setIsTeacherModalOpen(true);
  };

  const openEditTeacherModal = (teacher: TeacherRecord) => {
    sound.playPop();
    setEditingTeacher(teacher);
    setTeacherFormName(teacher.name);
    setTeacherFormRole(teacher.role);
    setTeacherFormRooms(teacher.assignedRooms.join(", "));
    setTeacherFormSubjects(teacher.subjects.join(", "));
    setIsTeacherModalOpen(true);
  };

  const handleSaveTeacherModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = teacherFormName.trim();
    if (!cleanName) return;
    const rooms = teacherFormRooms
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const subjects = teacherFormSubjects
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const record: TeacherRecord = {
      id: editingTeacher?.id || `t_${Date.now()}`,
      name: cleanName,
      role: teacherFormRole,
      assignedRooms: rooms.length > 0 ? rooms : ["ไม่ระบุ"],
      subjects: subjects.length > 0 ? subjects : ["ทั่วไป"],
      status: "active",
    };

    const nextTeachers = editingTeacher
      ? teachers.map((t) => (t.id === editingTeacher.id ? record : t))
      : [...teachers, record];

    setTeachers(nextTeachers);
    persistSchoolState(classrooms, nextTeachers);
    setIsTeacherModalOpen(false);
    sound.playWin();
    setNotice(editingTeacher ? `อัปเดตข้อมูลและผูกชั้นเรียนของ ${cleanName} สำเร็จ` : `เพิ่ม ${cleanName} เข้าทำเนียบครูสำเร็จ`);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleDeleteTeacher = (teacherId: string) => {
    const nextTeachers = teachers.filter((t) => t.id !== teacherId);
    setTeachers(nextTeachers);
    persistSchoolState(classrooms, nextTeachers);
    setIsTeacherModalOpen(false);
    sound.playPop();
  };

  const filteredClassrooms = useMemo(() => {
    return classrooms.filter((c) => {
      const matchGrade = filterGrade === "all" || c.grade === filterGrade;
      const matchSearch =
        searchQuery === "" ||
        c.roomName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.homeroomTeacher.toLowerCase().includes(searchQuery.toLowerCase());
      return matchGrade && matchSearch;
    });
  }, [classrooms, filterGrade, searchQuery]);

  return (
    <main className="min-h-screen bg-slate-50 pb-24 pt-16 lg:pt-8 text-slate-800">
      <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* ─── Breadcrumb & Top Bar ─── */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 transition hover:text-amber-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>แดชบอร์ด</span>
            </Link>
            <span>/</span>
            <span className="text-amber-800">ศูนย์บริหารสถานศึกษา & ฝ่ายวิชาการ</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>สิทธิ์: ผู้อำนวยการ / หัวหน้าฝ่ายวิชาการ</span>
            </span>
          </div>
        </div>

        {/* ─── Header Banner ─── */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-amber-100 text-amber-900 border border-amber-200 shadow-inner shrink-0">
                <Building2 className="h-8 w-8 text-amber-700" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    ระบบบริหารสถานศึกษา Class+
                  </h1>
                  <span className="rounded-xl bg-amber-500 text-white text-xs font-black px-2.5 py-0.5 shadow-2xs">
                    ปีการศึกษา 2569 (เทอม 1)
                  </span>
                </div>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 font-medium">
                  ศูนย์กลางฝ่ายบริหาร ตรวจเล่ม ปพ.5 อนุมัติผลการเรียน และกำกับมาตรฐานวิชาการทั้งโรงเรียน
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 print:hidden">
              <button
                type="button"
                onClick={() => {
                  sound.playWin();
                  setNotice("🖨️ กำลังเปิดหน้าต่างพิมพ์รายงานสรุปผล ปพ.5 ทั้งโรงเรียน...");
                  setTimeout(() => {
                    window.print();
                    setNotice(null);
                  }, 250);
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-black text-white shadow-sm transition active:scale-95 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-amber-400" />
                <span>พิมพ์รายงาน ปพ.5 ทั้งโรงเรียน</span>
              </button>
            </div>
          </div>

          {/* Quick KPI Cards */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>ห้องเรียนทั้งหมด</span>
                <Layers className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl sm:text-3xl font-black text-slate-900">{classrooms.length} ห้อง</p>
              <span className="text-[11px] text-slate-400 font-medium">ระดับ ป.1 ถึง ม.3</span>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>นักเรียนในสังกัด</span>
                <GraduationCap className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl sm:text-3xl font-black text-slate-900">{totalStudents.toLocaleString()} คน</p>
              <span className="text-[11px] text-emerald-600 font-bold">ข้อมูลซิงค์ครบ 100%</span>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>เล่ม ปพ.5 ที่อนุมัติแล้ว</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl sm:text-3xl font-black text-emerald-700">
                {approvedCount}/{classrooms.length} ห้อง
              </p>
              <span className="text-[11px] text-slate-500 font-medium">
                {pendingCount > 0 ? `รอตรวจ ${pendingCount} ห้อง` : "ครบทุกห้องแล้ว"}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>GPA เฉลี่ยทั้งโรงเรียน</span>
                <Award className="h-4 w-4 text-purple-600" />
              </div>
              <p className="mt-2 text-2xl sm:text-3xl font-black text-purple-700">{averageSchoolGPA}</p>
              <span className="text-[11px] text-slate-400 font-medium">เกณฑ์มาตรฐาน สพฐ.</span>
            </div>
          </div>
        </div>

        {/* Notice alert */}
        {notice && (
          <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 text-xs sm:text-sm font-black text-emerald-900 shadow-sm transition-all animate-in fade-in">
            {notice}
          </div>
        )}

        {/* ─── Tabs Navigation ─── */}
        <div className="flex rounded-2xl bg-white p-1.5 border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setActiveTab("pp5_center");
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[48px] ${
              activeTab === "pp5_center"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <BookOpenCheck className="h-4 w-4 text-amber-400" />
            <span>📑 ศูนย์รวมเล่ม & อนุมัติ ปพ.5 ({classrooms.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setActiveTab("teachers");
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[48px] ${
              activeTab === "teachers"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <Users className="h-4 w-4 text-blue-400" />
            <span>👩‍🏫 จัดการครูและผูกชั้นเรียน ({teachers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setActiveTab("analytics");
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[48px] ${
              activeTab === "analytics"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            <span>📈 สถิติผลสัมฤทธิ์ทางการเรียน</span>
          </button>
        </div>

        {/* ─── TAB 1: PP5 Approval Center ─── */}
        {activeTab === "pp5_center" && (
          <div className="space-y-4">
            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  <Filter className="h-3.5 w-3.5" /> ระดับชั้น:
                </span>
                {["all", "ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6", "ม.1", "ม.2", "ม.3"].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFilterGrade(g)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      filterGrade === g
                        ? "bg-amber-500 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {g === "all" ? "ทุกระดับชั้น" : g}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="ค้นหาห้องเรียน หรือชื่อครู..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400 w-full sm:w-64"
                />
              </div>
            </div>

            {/* Classrooms Grid Table */}
            <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">ชั้นเรียน</th>
                      <th className="py-3.5 px-4">ครูประจำชั้น</th>
                      <th className="py-3.5 px-4 text-center">นักเรียน</th>
                      <th className="py-3.5 px-4 text-center">วิชาที่ประเมิน</th>
                      <th className="py-3.5 px-4 text-center">GPA เฉลี่ย</th>
                      <th className="py-3.5 px-4 text-center">สถานะเล่ม ปพ.5</th>
                      <th className="py-3.5 px-4 text-right">ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredClassrooms.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 px-4 font-black text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-100 text-amber-900 font-black text-xs border border-amber-200">
                              {c.roomName}
                            </span>
                            <span>ห้อง {c.roomName}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{c.homeroomTeacher}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-600">{c.studentCount} คน</td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-600">{c.subjectCount} รายวิชา</td>
                        <td className="py-3.5 px-4 text-center font-black text-purple-700">{c.gpa.toFixed(2)}</td>
                        <td className="py-3.5 px-4 text-center">
                          {c.pp5Status === "approved" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>อนุมัติแล้ว</span>
                            </span>
                          )}
                          {c.pp5Status === "pending" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800 border border-amber-200">
                              <Clock className="h-3.5 w-3.5" />
                              <span>รอตรวจอนุมัติ</span>
                            </span>
                          )}
                          {c.pp5Status === "in_progress" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600 border border-slate-200">
                              <AlertCircle className="h-3.5 w-3.5 text-slate-400" />
                              <span>ยังไม่ส่งเล่ม</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href="/dashboard/gradebook"
                              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition"
                            >
                              ตรวจดูเล่ม
                            </Link>

                            {c.pp5Status === "pending" && (
                              <button
                                type="button"
                                onClick={() => handleApprovePP5(c.id)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white shadow-2xs transition active:scale-95 cursor-pointer"
                              >
                                ✍️ ลงนามอนุมัติ
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 2: Teachers & Classroom Assignment ─── */}
        {activeTab === "teachers" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
              <div>
                <h3 className="font-black text-slate-900 text-base">ทำเนียบครู & การมอบหมายห้องเรียน</h3>
                <p className="text-xs text-slate-500 mt-0.5">กำหนดครูประจำชั้นและครูประจำวิชาตลอดภาคเรียน</p>
              </div>

              <button
                type="button"
                onClick={openAddTeacherModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-xs transition active:scale-95 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>เพิ่มคุณครูในสังกัด</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {teachers.map((t) => (
                <div key={t.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-800 font-black text-sm border border-slate-200">
                          {t.name[3] || "ค"}
                        </div>
                        <div>
                          <h4 className="font-black text-slate-900 text-sm">{t.name}</h4>
                          <span className="text-[11px] font-bold text-amber-700">
                            {t.role === "head_academic" ? "หัวหน้าฝ่ายวิชาการ" : t.role === "homeroom" ? "ครูประจำชั้น" : "ครูผู้สอน"}
                          </span>
                        </div>
                      </div>

                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <span className="text-slate-400 font-bold">ห้องที่ดูแล:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {t.assignedRooms.map((r) => (
                            <span key={r} className="rounded-lg bg-amber-100 text-amber-900 font-black px-2 py-0.5 text-[10px]">
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400 font-bold">วิชาที่สอน:</span>
                        <p className="text-slate-700 font-semibold mt-0.5">{t.subjects.join(", ")}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => openEditTeacherModal(t)}
                      className="text-xs font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer"
                    >
                      แก้ไขการผูกชั้นเรียน →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── Modal: เพิ่ม/แก้ไขคุณครูและการผูกชั้นเรียน ─── */}
        {isTeacherModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-slate-900">
                  {editingTeacher ? "แก้ไขข้อมูลครูและการผูกชั้นเรียน" : "เพิ่มคุณครูในสังกัด"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTeacherModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTeacherModal} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ชื่อ-นามสกุล คุณครู</label>
                  <input
                    type="text"
                    required
                    value={teacherFormName}
                    onChange={(e) => setTeacherFormName(e.target.value)}
                    placeholder="เช่น ครูกานดา มณีโชติ"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">บทบาทหน้าที่</label>
                  <select
                    value={teacherFormRole}
                    onChange={(e) => setTeacherFormRole(e.target.value as TeacherRecord["role"])}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="homeroom">ครูประจำชั้น</option>
                    <option value="teacher">ครูผู้สอนประจำวิชา</option>
                    <option value="head_academic">หัวหน้าฝ่ายวิชาการ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ห้องเรียนที่รับผิดชอบ (คั่นด้วยเครื่องหมายจุลภาค ,)
                  </label>
                  <input
                    type="text"
                    value={teacherFormRooms}
                    onChange={(e) => setTeacherFormRooms(e.target.value)}
                    placeholder="เช่น ป.1/1, ป.1/2"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    กลุ่มสาระ/วิชาที่สอน (คั่นด้วยเครื่องหมายจุลภาค ,)
                  </label>
                  <input
                    type="text"
                    value={teacherFormSubjects}
                    onChange={(e) => setTeacherFormSubjects(e.target.value)}
                    placeholder="เช่น ภาษาไทย, คณิตศาสตร์"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  {editingTeacher ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteTeacher(editingTeacher.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>ลบรายชื่อ</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsTeacherModalOpen(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-xs cursor-pointer"
                    >
                      บันทึกข้อมูล
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── TAB 3: Academic Analytics ─── */}
        {activeTab === "analytics" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* GPA Distribution */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="font-black text-slate-900 text-base mb-1">การกระจายตัวของเกรดเฉลี่ย (GPA Distribution)</h3>
                <p className="text-xs text-slate-500 mb-6">ภาพรวมผลสัมฤทธิ์ทางการเรียนของนักเรียนทั้งโรงเรียน {totalStudents} คน</p>

                <div className="space-y-3">
                  {[
                    { grade: "เกรด 4 (ยอดเยี่ยม)", pct: 38, count: 160, color: "bg-emerald-500" },
                    { grade: "เกรด 3.5 (ดีมาก)", pct: 28, count: 118, color: "bg-teal-500" },
                    { grade: "เกรด 3.0 (ดี)", pct: 18, count: 76, color: "bg-blue-500" },
                    { grade: "เกรด 2.5 (ค่อนข้างดี)", pct: 10, count: 42, color: "bg-amber-500" },
                    { grade: "เกรด 2.0 - 0 (ต้องส่งเสริม)", pct: 6, count: 24, color: "bg-rose-500" },
                  ].map((bar) => (
                    <div key={bar.grade}>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-slate-700">{bar.grade}</span>
                        <span className="text-slate-500">{bar.count} คน ({bar.pct}%)</span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Outstanding vs Support Needed */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="font-black text-slate-900 text-base mb-1">การประเมินเพื่อการพัฒนา (Actionable Insights)</h3>
                  <p className="text-xs text-slate-500 mb-4">ข้อมูลวิเคราะห์ระดับสถานศึกษาเพื่อยกระดับผลการเรียน</p>

                  <div className="space-y-3">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                      <div className="flex items-center gap-2 font-black text-emerald-900 text-xs mb-1">
                        <Award className="h-4 w-4 text-emerald-600" />
                        <span>กลุ่มสาระที่มีผลการเรียนยอดเยี่ยม</span>
                      </div>
                      <p className="text-xs text-emerald-800 font-medium">
                        วิทยาศาสตร์และเทคโนโลยี และศิลปะ มีอัตรานักเรียนได้เกรด 3.5 ขึ้นไปเกิน 75%
                      </p>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                      <div className="flex items-center gap-2 font-black text-amber-900 text-xs mb-1">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        <span>จุดที่ต้องส่งเสริมเร่งด่วน</span>
                      </div>
                      <p className="text-xs text-amber-800 font-medium">
                        ห้อง ม.2/1 มีสถิติส่งงานล่าช้ากว่าเกณฑ์ แนะนำให้ครูประจำชั้นติดตามงานค้างผ่านระบบแจ้งเตือน
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4 flex justify-between items-center text-xs text-slate-400 font-medium">
                  <span>ข้อมูลประมวลผลตามอัลกอริทึม Omega Academic Standard</span>
                  <Link href="/dashboard/gradebook" className="text-amber-800 font-black hover:underline">
                    เปิดดูรายวิชาเดี่ยว →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
