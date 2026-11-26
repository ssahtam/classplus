"use client";

// SYSTEM-10 / R5: หน้ารายงานมี 2 มุมมองแยกกันชัดเจน (ไม่รวม/ไม่ fallback ข้อมูลข้ามระบบ)
// - `?view=daily-check` = รายงานบันทึกประจำวัน (routine-check store ในเครื่อง) — DailyCheckReport · ไม่มีปุ่มส่งออกของระบบเดิม
// - ค่าเริ่มต้น = ข้อมูลระบบเดิม (Supabase attendance ของการเช็คชื่อหน้าห้องเรียน) — LegacyAttendanceReports (โค้ดเดิม)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DailyCheckReport } from "@/components/routine-check/DailyCheckReport";
import { ReportViewTabs } from "@/components/routine-check/ReportViewTabs";
import { useLocationSearch } from "@/lib/room-context/location-search";
import { thaiToday } from "@/lib/room-context/active-room";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import { SHARED_DEMO_CLASSROOM } from "@/lib/demo-classroom-data";
import { exportAttendanceToExcel } from "@/lib/export-attendance-excel";
import { useSubscription } from "@/lib/subscription";
import { LockedFeatureScreen } from "@/components/auth/LockedFeatureScreen";
import { sound } from "@/lib/sound";
import { useAuthUserId } from "@/lib/auth-identity";
import { attendanceReportRange, type ReportScope } from "@/lib/attendance-report-range";
import { csvCell } from "@/lib/report-text";
import { useReportAuthor } from "@/lib/use-report-author";
import { listRooms, listStudents } from "@/lib/roster";
import {
  type ReportAccessState,
  type AttendanceRecord,
  type ReportStudent as Student,
  type ReportClassroom as Classroom,
  type StudentSummary,
  calculateStudentSummaries,
  calculateReportTotals,
  fetchReportAttendance,
  isExplicitDemoMode,
  processReportLoad,
} from "@/lib/attendanceReportEngine";
import {
  ArrowLeft,
  FileSpreadsheet,
  TrendingUp,
  BarChart3,
  Sparkles,
  Download,
  Calendar,
  School,
  Star,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { STARS_ENABLED } from "@/lib/features";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

const supabase = createClient();

export default function ReportsPage() {
  const search = useLocationSearch();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // อ่าน URL หลัง mount เท่านั้น (server ไม่รู้ ?view) — ไม่เปิดรายงานระบบเดิมชั่วคราวก่อนรู้ว่าครูเลือกมุมมองใด
  if (!mounted) {
    return <p role="status" data-report-view="loading" className="p-6 text-sm text-slate-500">กำลังเปิดรายงาน…</p>;
  }
  const view = new URLSearchParams(search).get("view") === "daily-check" ? "daily-check" : "legacy";
  return (
    <div data-report-view={view}>
      <ReportViewTabs view={view} />
      {view === "daily-check" ? <DailyCheckReport /> : <LegacyAttendanceReports />}
    </div>
  );
}

function LegacyAttendanceReports() {
  const { profile } = useTeacherProfile();
  // B4: ค่าเริ่มต้น = วันปฏิทินไทย (ตรงกับหน้า "วันนี้" และหน้าห้องเรียน) · วันที่ครูเลือกเองไม่เปลี่ยน
  const today = thaiToday();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("all");
  const selectedClassIdRef = useRef(selectedClassId);
  selectedClassIdRef.current = selectedClassId;
  const [reportScope, setReportScope] = useState<ReportScope>("daily");
  const [selectedDate, setSelectedDate] = useState(today);
  const [termStartDate, setTermStartDate] = useState(`${today.slice(0, 4)}-01-01`);
  const [termEndDate, setTermEndDate] = useState(today);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [accessState, setAccessState] = useState<ReportAccessState>("ok");
  const [activeTabFeature, setActiveTabFeature] = useState<string | null>(null);
  const subscription = useSubscription();
  const reportRequestId = useRef(0);
  // SYSTEM-2 B1: บัญชีที่ยืนยันจาก server — ใช้ตรวจว่าผลที่ได้เป็นของบัญชีปัจจุบัน
  const authUserId = useAuthUserId();
  const officialAuthor = useReportAuthor(authUserId);
  const loadedForUserRef = useRef<string | null | undefined>(undefined);

  // สลับบัญชี: ล้างข้อมูลเดิมทันทีและกลับไปดูรวมทุกห้อง (ห้องที่เลือกไว้ของบัญชีก่อนหน้าไม่ใช่หลักฐานสิทธิ์)
  useEffect(() => {
    if (loadedForUserRef.current === undefined) {
      loadedForUserRef.current = authUserId;
      return;
    }
    if (loadedForUserRef.current !== authUserId) {
      loadedForUserRef.current = authUserId;
      reportRequestId.current += 1;
      setClassrooms([]);
      setStudents([]);
      setAttendance([]);
      // ห้องใน URL (ถ้ามี) ยังเป็นเพียงค่าที่เลือก → ตรวจกับบัญชีใหม่อีกครั้ง; ไม่มี = รวมทุกห้อง
      setSelectedClassId(urlRoomRef.current || "all");
    }
  }, [authUserId]);

  // B4/5A: ?room= เป็นค่าที่เลือกเท่านั้น — processReportLoad ตรวจกับ Roster contract ทุกครั้ง (ไม่ใช่ห้องของบัญชี → forbidden)
  // ติดตาม URL ของหน้าเดิม (pushState/Back/Forward): ห้องที่แสดงต้องตรงกับ URL เสมอ ไม่มี ?room= = รวมทุกห้อง
  const locationSearch = useLocationSearch();
  const urlRoom = new URLSearchParams(locationSearch).get("room")?.trim() || "";
  const urlRoomRef = useRef(urlRoom);
  useEffect(() => {
    urlRoomRef.current = urlRoom;
    const next = urlRoom || "all";
    if (selectedClassIdRef.current === next) return;
    // ห้องเปลี่ยน: เลิกแสดงนักเรียน/การเข้าเรียนของห้องเดิมทันที (ผลคำขอเดิมถูกทิ้งโดย reportRequestId)
    reportRequestId.current += 1;
    setStudents([]);
    setAttendance([]);
    setSelectedClassId(next);
  }, [urlRoom]);

  const selectRoom = (roomId: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (roomId && roomId !== "all") url.searchParams.set("room", roomId);
    else url.searchParams.delete("room");
    // คง history.state ของ Next; useSearchParams จะอัปเดตห้องที่เลือกตาม URL
    if (url.toString() !== window.location.href) window.history.replaceState(window.history.state, "", url.toString());
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab) {
        setActiveTabFeature(tab);
        if (tab === "csv_monthly") {
          setReportScope("monthly");
        }
      }
    }
  }, []);

  const dateRange = attendanceReportRange(reportScope, selectedDate, termStartDate, termEndDate);
  const reportKey = JSON.stringify([authUserId, selectedClassId, reportScope, dateRange.from, dateRange.to]);
  const [loadedReportKey, setLoadedReportKey] = useState("");
  const fetchReport = useCallback(async () => {
    const requestId = ++reportRequestId.current;
    setLoadedReportKey("");
    setIsLoading(true);
    setErrorMessage(null);

    if (dateRange.error) {
      setStudents([]);
      setAttendance([]);
      setIsLoading(false);
      return;
    }
    const { from: fromDate, to: toDate } = dateRange;
    const isDemo = isExplicitDemoMode();

    try {
      const result = await processReportLoad({
        isDemo,
        demoRoom: SHARED_DEMO_CLASSROOM,
        demoStudentsApi: () => fetch("/api/classroom/students", { cache: "no-store" }),
        demoAttendanceApi: () =>
          fetch(
            `/api/classroom/attendance?mode=demo&classId=${encodeURIComponent(SHARED_DEMO_CLASSROOM.id)}`,
            { cache: "no-store" }
          ),
        // ห้อง/นักเรียนผ่าน Roster contract: ตรวจ session + ขอบเขตบัญชี/ห้องจาก Supabase ทุกครั้ง
        roster: {
          listRooms: () => listRooms(supabase, { expectedUserId: authUserId }),
          listStudents: (roomIds: string[]) => listStudents(supabase, roomIds, { expectedUserId: authUserId }),
        },
        supabaseQuery: {
          // SYSTEM-2A: อ่านครบทุกหน้า (ตัวกรองเดิม); หน้าใดล้ม → error ไม่แสดง/ส่งออกผลบางส่วน
          getAttendance: (selectedClassIds: string[], studentIds: string[], fDate: string, tDate: string) =>
            fetchReportAttendance(supabase, selectedClassIds, studentIds, fDate, tDate),
        },
        selectedClassId,
        fromDate,
        toDate,
      });

      if (requestId !== reportRequestId.current) return;
      // ผลของบัญชีอื่น (สลับบัญชีระหว่างโหลด) ห้ามแทนผลปัจจุบัน
      if (!isDemo && result.userId && result.userId !== authUserId) return;

      setClassrooms(result.classrooms);
      setStudents(result.students);
      setAttendance(result.attendance);
      setErrorMessage(result.errorMessage);
      setAccessState(result.accessState ?? "ok");
      if (!result.errorMessage) setLoadedReportKey(reportKey);
    } catch (err) {
      if (requestId === reportRequestId.current) {
        setErrorMessage(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดรายงาน");
        setAccessState("ok");
        setClassrooms([]);
        setStudents([]);
        setAttendance([]);
      }
    } finally {
      if (requestId === reportRequestId.current) setIsLoading(false);
    }
  }, [selectedClassId, dateRange.from, dateRange.to, dateRange.error, reportScope, authUserId, reportKey]);

  useEffect(() => {
    const requestId = window.setTimeout(() => {
      void fetchReport();
    }, 0);
    return () => {
      window.clearTimeout(requestId);
      reportRequestId.current += 1;
    };
  }, [fetchReport]);

  useEffect(() => {
    const refreshReport = () => {
      if (document.visibilityState === "visible") void fetchReport();
    };
    window.addEventListener("focus", refreshReport);
    document.addEventListener("visibilitychange", refreshReport);

    const channel = supabase
      .channel("dashboard-reports-attendance")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance" },
        () => void fetchReport()
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Attendance report realtime subscription failed:", error ?? status);
        }
      });

    return () => {
      window.removeEventListener("focus", refreshReport);
      document.removeEventListener("visibilitychange", refreshReport);
      void supabase.removeChannel(channel);
    };
  }, [fetchReport]);

  const summaries: StudentSummary[] = useMemo(
    () => calculateStudentSummaries(students, attendance),
    [students, attendance]
  );


  const selectedClass = classrooms.find((room) => room.id === selectedClassId);
  const totals = useMemo(() => calculateReportTotals(summaries), [summaries]);

  const canExport = !isLoading && !errorMessage && !dateRange.error && summaries.length > 0 && loadedReportKey === reportKey;
  const downloadCsv = () => {
    if (!canExport) {
      return;
    }
    const rows = [
      ["ห้องเรียน", "เลขที่", "ชื่อ-นามสกุล", "มาเรียน (วัน)", "ขาด (วัน)", "ลา (วัน)", "ในจำนวนนี้มาสาย (วัน)", "ร้อยละการมาเรียน (%)", ...(STARS_ENABLED ? ["คะแนนดาวสะสม"] : [])],
      ...summaries.map(({ student, present, absent, leave, late, recordedDays, attendanceRate }) => [
        classrooms.find((room) => room.id === student.classroomId)?.roomName ?? "",
        student.number,
        student.name,
        recordedDays === 0 ? "—" : present + late,
        recordedDays === 0 ? "—" : absent,
        recordedDays === 0 ? "—" : leave,
        recordedDays === 0 ? "—" : late,
        recordedDays === 0 || attendanceRate === null ? "—" : attendanceRate.toFixed(2),
        ...(STARS_ENABLED ? [student.points] : []),
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const scopeLabel = reportScope === "daily" ? "รายวัน" : reportScope === "monthly" ? "รายเดือน" : "รายเทอม";
    const roomLabel = selectedClass?.roomName ?? "ทุกห้อง";
    link.href = url;
    link.download = `รายงาน-${roomLabel}-${scopeLabel}-${dateRange.from}-${dateRange.to}.csv`
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadExcel = async () => {
    if (!canExport) {
      return;
    }
    try {
      const roomLabel = selectedClassId === "all" ? "ทุกห้องเรียนของครู" : (selectedClass?.roomName || "ห้องเรียน");
      await exportAttendanceToExcel({
        schoolName: officialAuthor?.schoolName,
        roomName: roomLabel,
        subjectName: selectedClass?.subjectName || "สถิติการเข้าเรียนรวม",
        teacherName: officialAuthor?.teacherName,
        dateRange: {
          from: dateRange.from,
          to: dateRange.to,
        },
        scope: reportScope === "monthly" ? "รายเดือน" : reportScope === "daily" ? "รายวัน" : "ตลอดภาคเรียน",
        students: summaries.map(({ student, present, absent, leave, late, attendanceRate }) => ({
          student: {
            id: student.id,
            number: student.number,
            name: student.name,
            points: student.points,
          },
          present,
          absent,
          leave,
          late,
          attendanceRate,
        })),
      });
      sound.playWin();
    } catch (err) {
      console.error("Failed to export attendance excel:", err);
    }
  };

  if (!subscription.isVip) {
    const isExpired = Boolean(subscription.expiresAt && subscription.daysRemaining <= 0);
    return (
      <LockedFeatureScreen
        featureName="รายงานสถิติและผลการเรียน 📈"
        description={
          isExpired
            ? "สิทธิ์ใช้งาน Class+ PRO ของคุณครูหมดอายุแล้ว (ขณะนี้อยู่ในแพ็กเกจฟรีเริ่มต้น) กรุณากรอกรหัสโค้ดหรือต่ออายุสิทธิ์เพื่อดูรายงานและส่งออกสถิติ Excel ต่อเนื่อง"
            : "บัญชีของคุณครูยังไม่ได้เปิดใช้งานสิทธิ์ Class+ PRO กรุณากรอกรหัสโค้ดสิทธิ์ (เช่น TEACHERVIP หรือ CLASSPLUS30) หรือสมัครสมาชิกเพื่อเริ่มใช้งานระบบรายงานสถิติ"
        }
      />
    );
  }

  return (
    <main className="min-h-screen bg-mesh-teacher p-4 pt-16 sm:p-6 lg:p-8 lg:pt-8 text-slate-800">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-soft-sm backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              aria-label="กลับหน้าแดชบอร์ด"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-600 transition hover:bg-amber-50 hover:text-amber-900 btn-3d"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="relative hidden sm:flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-200/80 bg-gradient-to-b from-amber-50 via-orange-50/60 to-amber-100/80 p-1.5 shadow-sm">
              <GenderAwareTeacherImg
                pose={1}
                alt={`ครู${profile.displayName}`}
                className="max-h-full max-w-full object-contain drop-shadow-md transition-transform duration-300 hover:scale-105"
              />
              <ThemeIcon icon={BarChart3} tone="blue" size="sm" className="absolute right-1 top-1" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-black text-amber-900 border border-amber-200/80">
                  <TrendingUp className="h-3 w-3 text-amber-600" />
                  ภาพรวมชั้นเรียน
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-black text-emerald-700 border border-emerald-200/80">
                  ครู{profile.displayName}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                  สถิติแบบ Real-time
                </span>
              </div>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl text-balance">
                รายงานและสถิติสรุปชั้นเรียน
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-500 sm:text-sm text-pretty">
                ติดตามการเข้าเรียนและคะแนนสะสม แยกตามห้องเรียนหรือดูภาพรวมทั้งโรงเรียนได้ในที่เดียว
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={!canExport}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              title="ดาวน์โหลดไฟล์ Excel (.xlsx) จัดหน้าทางการพร้อมพิมพ์"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-200" />
              <span>ดาวน์โหลด Excel ทางการ (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={!canExport}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-black text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              title="ดาวน์โหลดไฟล์ CSV สำหรับเปิดต่อใน Google Sheets"
            >
              <Download className="h-4 w-4 text-slate-500" />
              <span>CSV</span>
            </button>
          </div>
        </header>

        {activeTabFeature && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-4 text-white shadow-lg animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20 text-lg">
                👑
              </span>
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-200">
                  เปิดใช้งานจากคลัง Feature Premium
                </p>
                <p className="text-sm font-black">
                  {activeTabFeature === "csv_monthly" && "ดาวน์โหลดเช็กชื่อรายเดือน CSV พร้อมสถิติร้อยละเวลาเรียน"}
                  {activeTabFeature === "individual_a4" && "รายงานสรุปรายบุคคลกระดาษ A4 สรุปการมาเรียนและพฤติกรรม"}
                  {activeTabFeature === "signature_config" && "ระบบช่องลายเซ็นเพิ่มเติมและผู้ลงนามอัตโนมัติ"}
                  {activeTabFeature === "special_days" && "ระบบกำหนดวันพิเศษและกิจกรรมสำคัญของห้องเรียน"}
                  {activeTabFeature === "thai_holidays" && "ระบบแสดงวันหยุดราชการไทยในรายงานอัตโนมัติ"}
                  {activeTabFeature === "template_builder" && "ระบบตัวสร้างเทมเพลตตารางบันทึกประจำเดือน"}
                  {activeTabFeature === "cloud_backup" && "ระบบบันทึกเอกสารประจำเดือนขึ้น Google Drive"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTabFeature(null)}
              className="rounded-xl bg-black/20 px-3 py-1.5 text-xs font-black hover:bg-black/30 transition"
            >
              รับทราบ
            </button>
          </div>
        )}

        <section className="grid gap-4 rounded-3xl border border-amber-200/80 bg-white/95 p-4 shadow-soft-sm sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
          <div className="sm:col-span-2">
            <label htmlFor="report-classroom" className="mb-2 block text-sm font-bold text-slate-700">เลือกห้องเรียน</label>
            <select
              id="report-classroom"
              value={selectedClassId}
              onChange={(event) => selectRoom(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
            >
              <option value="all">ดูรวมทุกห้อง</option>
              {classrooms.map((room) => (
                <option key={room.id} value={room.id}>ห้อง {room.roomName} · {room.subjectName}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <span className="mb-2 block text-sm font-bold text-slate-700">ช่วงเวลารายงาน</span>
            <div className="flex flex-wrap gap-2">
              {([
                ["daily", "ประจำวัน"],
                ["monthly", "ประจำเดือน"],
                ["term", "ประจำเทอม"],
              ] as const).map(([scope, label]) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setReportScope(scope)}
                  aria-pressed={reportScope === scope}
                  className={`rounded-xl px-4 py-2.5 text-sm font-bold transition btn-3d ${reportScope === scope ? "bg-emerald-600 text-white shadow-sm" : "border border-slate-200 bg-white text-slate-600 hover:bg-emerald-50"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {reportScope !== "term" ? (
            <div className="sm:col-span-2">
              <label htmlFor="report-date" className="mb-2 block text-sm font-bold text-slate-700">
                {reportScope === "daily" ? "วันที่รายงาน" : "เดือนที่รายงาน"}
              </label>
              <input
                id="report-date"
                type={reportScope === "daily" ? "date" : "month"}
                value={reportScope === "daily" ? selectedDate : selectedDate.slice(0, 7)}
                onChange={(event) => setSelectedDate(reportScope === "monthly" && event.target.value ? `${event.target.value}-01` : event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="report-term-from" className="mb-2 block text-sm font-bold text-slate-700">เริ่มวันที่</label>
                <input
                  id="report-term-from"
                  type="date"
                  value={termStartDate}
                  max={termEndDate}
                  onChange={(event) => setTermStartDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </div>
              <div>
                <label htmlFor="report-term-to" className="mb-2 block text-sm font-bold text-slate-700">ถึงวันที่</label>
                <input
                  id="report-term-to"
                  type="date"
                  value={termEndDate}
                  min={termStartDate}
                  onChange={(event) => setTermEndDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </div>
            </>
          )}
        </section>

        {Boolean(dateRange.error) && (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{dateRange.error}</p>
        )}

        <section className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${STARS_ENABLED ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
          {[
            ["นักเรียน", summaries.length, "bg-violet-50 text-violet-700 border-violet-200/80"],
            ["มาเรียน", totals.recordedDays === 0 ? "—" : totals.present + totals.late, "bg-emerald-50 text-emerald-700 border-emerald-200/80"],
            ["ขาด", totals.recordedDays === 0 ? "—" : totals.absent, "bg-rose-50 text-rose-700 border-rose-200/80"],
            ["ลา / สาย", totals.recordedDays === 0 ? "—" : `${totals.leave} / ${totals.late}`, "bg-sky-50 text-sky-700 border-sky-200/80"],
            ...(STARS_ENABLED ? [["ดาวสะสม", totals.points, "bg-amber-50 text-amber-700 border-amber-200/80"]] : []),
          ].map(([label, value, color]) => (
            <div key={label} className={`rounded-3xl border p-4 shadow-soft-sm ${color}`}>
              <p className="text-xs font-bold opacity-80">{label}</p>
              <p className="mt-1 text-2xl font-black font-mono tabular-nums">{isLoading ? "…" : errorMessage ? "—" : value}</p>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-3xl border border-amber-200/80 bg-white/95 shadow-soft-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 p-4 sm:p-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{selectedClass ? `ห้อง ${selectedClass.roomName} · ${selectedClass.subjectName}` : "ภาพรวมทุกห้อง"}</h2>
              <p className="mt-1 text-sm text-slate-500">ช่วงรายงาน: {dateRange.from === dateRange.to ? dateRange.from : `${dateRange.from} ถึง ${dateRange.to}`}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">{selectedClass ? "รายงานรายห้อง" : `ทั้งหมด ${classrooms.length} ห้อง`}</span>
              <button
                type="button"
                onClick={() => void fetchReport()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 btn-3d disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
                <span>{isLoading ? "กำลังโหลด..." : "รีเฟรช"}</span>
              </button>
            </div>
          </div>

          {errorMessage && accessState === "unauthenticated" ? (
            <div role="alert" data-report-state="unauthenticated" className="p-8 text-center sm:p-12">
              <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-700 shadow-xs">
                <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-base font-bold">ต้องเข้าสู่ระบบก่อนดูรายงาน</p>
                <p className="mt-1 text-xs font-medium text-slate-500">{errorMessage}</p>
                <Link
                  href="/login?redirectTo=/dashboard/reports"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  เข้าสู่ระบบ
                </Link>
              </div>
            </div>
          ) : errorMessage && accessState === "forbidden" ? (
            <div role="alert" data-report-state="forbidden" className="p-8 text-center sm:p-12">
              <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50/90 p-6 text-amber-900 shadow-xs">
                <AlertCircle className="mx-auto h-8 w-8 text-amber-500" />
                <p className="mt-2 text-base font-bold">ไม่มีสิทธิ์เข้าถึงห้องเรียนที่เลือก</p>
                <button
                  type="button"
                  onClick={() => setSelectedClassId("all")}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700"
                >
                  ดูรวมทุกห้องของฉัน
                </button>
              </div>
            </div>
          ) : errorMessage ? (
            <div role="alert" data-report-state="error" className="p-8 text-center sm:p-12">
              <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50/90 p-6 text-rose-800 shadow-xs">
                <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
                <p className="mt-2 text-base font-bold">ไม่สามารถโหลดข้อมูลรายงานได้</p>
                <p className="mt-1 text-xs text-rose-600 font-medium">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => void fetchReport()}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>ลองใหม่อีกครั้ง</span>
                </button>
              </div>
            </div>
          ) : isLoading ? (
            <p role="status" className="px-4 py-14 text-center text-sm font-medium text-slate-500">กำลังโหลดรายงาน...</p>
          ) : summaries.length === 0 ? (
            <p data-report-state="empty" className="px-4 py-14 text-center text-sm font-medium text-slate-500">
              {classrooms.length === 0
                ? "ยังไม่มีข้อมูลห้องเรียน"
                : "ไม่พบข้อมูลนักเรียนในห้องหรือช่วงเวลาที่เลือก"}
            </p>
          ) : (
            <div>
              {attendance.length === 0 && (
                <div className="border-b border-amber-100 bg-amber-50/60 px-4 py-3 text-xs font-semibold text-amber-800 flex flex-wrap items-center justify-between gap-2 sm:px-5">
                  <span className="flex items-center gap-1.5">
                    <span className="text-amber-600">ℹ️</span>
                    <span>ยังไม่มีบันทึกการเช็คชื่อในช่วงเวลาที่เลือก</span>
                  </span>
                  <span className="text-slate-500 font-normal">ระบบแสดงข้อมูลตามบันทึกจริงเท่านั้น โดยไม่สร้างรายการย้อนหลังอัตโนมัติ</span>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-amber-50/50 text-xs font-black uppercase tracking-wider text-slate-600 border-b border-amber-100">
                    <tr>
                      {selectedClassId === "all" && <th className="px-4 py-3">ห้อง</th>}
                      <th className="px-4 py-3">เลขที่</th>
                      <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                      <th className="px-4 py-3 text-center">มาเรียน</th>
                      <th className="px-4 py-3 text-center">ขาด</th>
                      <th className="px-4 py-3 text-center">ลา</th>
                      <th className="px-4 py-3 text-center">สาย</th>
                      <th className="px-4 py-3 text-right">อัตรามาเรียน</th>
                      {STARS_ENABLED && <th className="px-4 py-3 text-right">คะแนนดาว</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summaries.map(({ student, present, absent, leave, late, recordedDays, attendanceRate }) => (
                      <tr key={student.id} className="text-slate-700 transition hover:bg-amber-50/30">
                        {selectedClassId === "all" && (
                          <td className="px-4 py-3 font-semibold">
                            {classrooms.find((room) => room.id === student.classroomId)?.roomName ?? "—"}
                          </td>
                        )}
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500">{student.number}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{student.name}</td>
                        <td className="px-4 py-3 text-center font-bold font-mono tabular-nums text-emerald-700">
                          {recordedDays === 0 ? "—" : present + late}
                        </td>
                        <td className="px-4 py-3 text-center font-bold font-mono tabular-nums text-rose-700">
                          {recordedDays === 0 ? "—" : absent}
                        </td>
                        <td className="px-4 py-3 text-center font-bold font-mono tabular-nums text-sky-700">
                          {recordedDays === 0 ? "—" : leave}
                        </td>
                        <td className="px-4 py-3 text-center font-bold font-mono tabular-nums text-amber-700">
                          {recordedDays === 0 ? "—" : late}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold font-mono tabular-nums">
                          {recordedDays === 0 ? (
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500" title="ยังไม่มีบันทึกการเช็คชื่อ">
                              ยังไม่มีบันทึก (—)
                            </span>
                          ) : (
                            `${attendanceRate?.toFixed(2)}%`
                          )}
                        </td>
                        {STARS_ENABLED && (
                        <td className="px-4 py-3 text-right font-bold text-amber-700">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500 inline" />
                            <span>{student.points}</span>
                          </span>
                        </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
