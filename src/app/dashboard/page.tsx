// 📌 หน้าที่: หน้า "วันนี้" ของครู — ธีม Watercolor (PHASE-1, แบบที่อนุมัติ: Claude Design "วันนี้ · เดสก์ท็อป/มือถือ")
// แสดงเฉพาะสิ่งที่มีแหล่งข้อมูลจริงและยืนยันเจ้าของได้:
// - ห้อง/จำนวนนักเรียน: Roster contract (classrooms.user_id) · สถานะเช็คชื่อวันนี้: Supabase attendance (`@/lib/today/today-status`)
// - เริ่มคาบเรียน: ยังไม่มีตารางสอนจริง → ครูเลือกห้องเองแล้วไปหน้าห้องเรียน (?room=) — ไม่แสดงเวลา/คาบที่เดาเอง
// - นักเรียนที่ต้องดูแล: ขาด ≥2 / สาย ≥3 จาก attendance 14 วัน (`@/lib/today/watch-list`) — ยังไม่นับงานค้าง
// - ใบลา/งานมอบหมาย: ยังไม่แยกบัญชี → "ยังตรวจสอบไม่ได้" พร้อมทางไปหน้างาน (ไม่แสดงเป็น 0/ไม่มีงาน)
// - วิดเจ็ตตัวอย่าง (ตารางสอน) แสดงเฉพาะโหมดตัวอย่างที่เปิด explicit และติดป้าย
// - SYSTEM-10: "บันทึกประจำวัน" = client boundary อ่าน routine-check store ในเครื่อง (TodayDailyCheck)
//   สถานะเช็คชื่อจาก Supabase attendance เดิมติดป้าย "ข้อมูลระบบเดิม" — ไม่รวม/ไม่ fallback ระหว่างสองระบบ
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getExplicitDemoRoomSummaries, listRoomSummaries } from "@/lib/roster";
import { isExplicitDemoMode } from "@/lib/attendanceReportEngine";
import { DashboardLiveScheduleWidget } from "@/components/dashboard/DashboardLiveScheduleWidget";
import { getNavItem, getPlayMode, type NavItem } from "@/lib/navigation/registry";
import {
  countRoomsByAttendance,
  loadTodayAttendance,
  UNVERIFIED_TASK_SOURCES,
  type RoomAttendanceToday,
  type TodayAttendanceResult,
} from "@/lib/today/today-status";
import { loadWatchList, WATCH_MIN_ABSENT, WATCH_MIN_LATE, WATCH_WINDOW_DAYS } from "@/lib/today/watch-list";
import { TodayDailyCheck } from "@/components/routine-check/TodayDailyCheck";
import { ResearchConsentCard } from "@/components/research/ResearchConsentCard";
import { TodayTimetable } from "@/components/timetable/TodayTimetable";

type DashboardSearchParams = Record<string, string | string[] | undefined>;

const heading = "font-[family-name:var(--font-prompt)]";
const card = "rounded-[20px] border border-[var(--wc-border)] bg-white shadow-[0_4px_16px_rgba(91,74,50,.06)]";
const cardTitle = `m-0 text-lg font-semibold sm:text-[19px] ${heading}`;
const pill = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";
const textLink = "text-sm font-semibold text-[var(--wc-primary)] hover:text-[var(--wc-primary-hover)] hover:underline";

function formatThaiLongDate(isoDate: string) {
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "full", timeZone: "Asia/Bangkok" }).format(
    new Date(`${isoDate}T12:00:00+07:00`)
  );
}

function formatThaiShortDate(isoDate: string) {
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }).format(
    new Date(`${isoDate}T12:00:00+07:00`)
  );
}

function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Bangkok" }).format(now));
  if (hour < 10) return "สวัสดีตอนเช้า";
  if (hour < 12) return "สวัสดีตอนสาย";
  if (hour < 16) return "สวัสดีตอนบ่าย";
  return "สวัสดีตอนเย็น";
}

function roomAttendanceLabel(state: RoomAttendanceToday | undefined, overall: TodayAttendanceResult) {
  if (overall.status === "error") return { kind: "error", text: "สถานะเช็คชื่อ: ยังตรวจสอบไม่ได้ (โหลดไม่สำเร็จ)", tone: "danger" };
  if (overall.status === "unknown" || !state) return { kind: "unknown", text: "สถานะเช็คชื่อ: ยังตรวจสอบไม่ได้", tone: "muted" };
  switch (state.kind) {
    case "complete":
      return {
        kind: "complete",
        text: `เช็คชื่อวันนี้: บันทึกครบ ${state.recorded}/${state.total} คน · มา ${state.counts.present} สาย ${state.counts.late} ลา ${state.counts.leave} ขาด ${state.counts.absent}`,
        tone: "success",
      };
    case "partial":
      return { kind: "partial", text: `เช็คชื่อวันนี้: บันทึกแล้ว ${state.recorded} จาก ${state.total} คน`, tone: "warning" };
    case "none-found":
      return { kind: "none-found", text: "ยังไม่พบบันทึกการเช็คชื่อวันนี้ในระบบ", tone: "warning" };
    case "no-students":
      return { kind: "no-students", text: "ยังไม่มีนักเรียนในห้องนี้", tone: "muted" };
    default:
      return { kind: "unknown", text: `สถานะเช็คชื่อ: ยังตรวจสอบไม่ได้ (${state.reason})`, tone: "muted" };
  }
}

const TONE: Record<string, string> = {
  success: "bg-[var(--wc-success-soft)] text-[var(--wc-success)]",
  warning: "bg-[var(--wc-warning-soft)] text-[var(--wc-warning)]",
  danger: "bg-[var(--wc-danger-soft)] text-[var(--wc-danger)]",
  muted: "bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)]",
};

/** เปิดเร็ว: รายการจาก registry + คำอธิบายแบบการเล่น/การใช้งาน */
const QUICK: Array<{ id: string; hint?: string }> = [
  { id: "randomizer-suite" },
  { id: "live-quiz" },
  { id: "timer-suite" },
  { id: "gradebook", hint: "วาง/คัดลอก Excel" },
  { id: "student-letter", hint: "พิมพ์ A4" },
];

function quickHint(item: NavItem, hint?: string) {
  if (hint) return hint;
  return (item.playModes ?? []).map((m) => getPlayMode(m).short).join(" · ");
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<DashboardSearchParams>;
}) {
  const supabase = await createClient();
  const now = new Date();

  // Roster contract — demo เฉพาะเมื่อระบุ explicit (?demo=true / ?mode=demo / NEXT_PUBLIC_DEMO_MODE)
  const params = (await searchParams) ?? {};
  const search = new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))
  ).toString();
  const isDemo = isExplicitDemoMode({ search: search ? `?${search}` : "" });
  const roster = isDemo ? getExplicitDemoRoomSummaries() : await listRoomSummaries(supabase);
  const [attendance, watch] = await Promise.all([loadTodayAttendance(supabase, roster, now), loadWatchList(supabase, roster, now)]);
  const rosterPill =
    roster.source === "demo"
      ? "ข้อมูลตัวอย่าง"
      : roster.status === "ready"
        ? "ข้อมูลจริง"
        : roster.status === "empty"
          ? "ยังไม่มีห้อง"
          : roster.status === "unauthenticated"
            ? "ต้องเข้าสู่ระบบ"
            : "โหลดไม่สำเร็จ";

  let teacherName = "";
  if (!isDemo) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      teacherName = user?.user_metadata?.display_name || user?.user_metadata?.full_name || "";
    } catch {
      /* session — สถานะห้องแสดงจาก roster แล้ว */
    }
  }

  const classroomNav = getNavItem("classroom");
  const catalogNav = getNavItem("catalog-all");
  const reportsNav = getNavItem("reports");
  const summary = attendance.status === "ready" ? countRoomsByAttendance(attendance.rooms) : null;
  const rooms = roster.data;
  const totalStudents = rooms.reduce((sum, r) => sum + r.studentCount, 0);
  const hello = `${greeting(now)} ${teacherName ? (teacherName.startsWith("ครู") ? teacherName : `ครู${teacherName}`) : "คุณครู"}`;

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--wc-paper)] text-[var(--wc-text-primary)]">
      <div aria-hidden="true" className="wc-wash -right-[120px] -top-[60px] h-[210px] w-[300px] md:-right-[160px] md:-top-[90px] md:h-[340px] md:w-[520px]" style={{ background: "var(--wc-wash-blue)", opacity: 0.55 }} />
      <div aria-hidden="true" className="wc-wash -bottom-[150px] right-[120px] hidden h-[300px] w-[460px] md:block" style={{ background: "var(--wc-wash-lilac)", opacity: 0.45 }} />

      <div className="relative z-[1] mx-auto flex max-w-[1240px] flex-col gap-4 px-4 pb-8 pt-4 sm:gap-[22px] sm:px-6 lg:px-10 lg:pt-7">
        {/* ─── หัวหน้า ─── */}
        <header className="flex flex-wrap items-center gap-3 pl-12 sm:items-end sm:gap-4 lg:pl-0">
          <div className="min-w-0 flex-[1_1_220px]">
            <p className="m-0 text-[13px] font-medium text-[var(--wc-text-muted)] sm:text-sm" data-today-date={attendance.date}>
              {formatThaiLongDate(attendance.date)}
            </p>
            <h1 className={`m-0 mt-0.5 text-2xl font-bold sm:text-[32px] sm:leading-tight ${heading}`}>{hello}</h1>
          </div>
          <form action={catalogNav.href} method="get" role="search" className="flex w-full sm:w-[320px] sm:max-w-full">
            <label htmlFor="today-search" className="sr-only">ค้นหาเครื่องมือและเอกสาร</label>
            <input
              id="today-search"
              name="q"
              type="search"
              placeholder="ค้นหาเครื่องมือ เอกสาร เกม…"
              className="h-11 w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm outline-none placeholder:text-[var(--wc-text-muted)] focus:border-[var(--wc-primary)] focus:shadow-[0_0_0_4px_rgba(61,90,214,.15)]"
            />
          </form>
        </header>

        {roster.source === "demo" && (
          <p data-roster-state="demo" className="m-0 rounded-xl bg-[var(--wc-warning-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--wc-warning)]">
            โหมดข้อมูลตัวอย่าง — ห้อง ตารางสอน และการเช็คชื่อในหน้านี้ไม่ใช่ข้อมูลจริงของบัญชี และไม่ถูกนับใน &ldquo;ต้องทำวันนี้&rdquo;
          </p>
        )}

        {/* ─── ตารางสอนวันนี้ (จากหน้าตารางสอน; คำนวณเวลาในเครื่องครู) ─── */}
        <TodayTimetable />

        {/* ─── เริ่มคาบเรียน (เลือกห้องเอง) ─── */}
        {rooms.length > 0 && (
          <section aria-label="เริ่มคาบเรียน" data-today-section="start" className="relative flex flex-col gap-2.5 overflow-hidden rounded-[20px] bg-[var(--wc-primary)] p-[18px] text-white sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 sm:rounded-[22px] sm:px-7 sm:py-6">
            <div aria-hidden="true" className="wc-wash -right-[60px] -top-[80px] h-[220px] w-[360px]" style={{ background: "var(--wc-wash-blue)", opacity: 0.45 }} />
            <div className="relative min-w-0 sm:flex-[1_1_360px]">
              <p className="m-0 text-[13px] font-semibold opacity-90 sm:text-sm">
                <span data-today-room-count className="tabular-nums">{rooms.length}</span> ห้อง · นักเรียน{" "}
                <span data-today-student-count className="tabular-nums">{totalStudents}</span> คน
                {summary ? ` · เช็คชื่อครบแล้ว ${summary.complete}/${rooms.length} ห้อง` : ""}
              </p>
              <p className={`m-0 mt-0.5 text-[22px] font-bold sm:text-[28px] ${heading}`}>พร้อมเริ่มคาบเรียน</p>
              <p className="m-0 mt-1 text-sm opacity-90 sm:text-[15px]">เลือกห้อง → เช็คชื่อ → เปิดกิจกรรมหน้าชั้น</p>
            </div>
            <form action={classroomNav.href} method="get" className="relative flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <label htmlFor="start-room" className="sr-only">ห้องที่จะสอน</label>
              <select
                id="start-room"
                name="room"
                defaultValue={rooms[0].id}
                className="h-[54px] min-w-0 rounded-[14px] border-0 bg-white/15 px-3.5 text-base font-semibold text-white outline-none focus:ring-4 focus:ring-white/40 sm:h-14 sm:max-w-[240px] [&>option]:text-[var(--wc-text-primary)]"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.roomName} · {r.subjectName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                data-start-lesson
                className={`wc-btn inline-flex min-h-[54px] cursor-pointer items-center justify-center rounded-[14px] border-0 bg-white px-7 text-[17px] font-bold text-[var(--wc-primary)] hover:bg-[var(--wc-primary-wash)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50 sm:min-h-14 sm:rounded-2xl sm:text-lg ${heading}`}
              >
                เริ่มคาบเรียน
              </button>
            </form>
          </section>
        )}

        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
          {/* ─── ห้องของฉัน ─── */}
          <section className={`${card} flex flex-col gap-3 p-4 sm:p-[22px]`} data-today-section="rooms">
            <div className="flex items-center gap-2">
              <h2 className={`${cardTitle} flex-1`}>ห้องของฉัน</h2>
              <span className={`${pill} bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)]`}>{rosterPill}</span>
            </div>

            {roster.status === "unauthenticated" ? (
              <div role="alert" data-roster-state="unauthenticated" className="rounded-[14px] bg-[var(--wc-paper-grain)] p-4 text-center text-sm">
                <p className="m-0">{roster.message || "ต้องเข้าสู่ระบบก่อนดูข้อมูลห้องเรียน"}</p>
                <Link href="/login?redirectTo=/dashboard" className={`mt-2 inline-flex ${textLink}`}>เข้าสู่ระบบ</Link>
              </div>
            ) : roster.status === "error" || roster.status === "forbidden" ? (
              <div role="alert" data-roster-state="error" className="rounded-[14px] bg-[var(--wc-danger-soft)] p-4 text-center text-sm text-[var(--wc-danger)]">
                <p className="m-0 font-semibold">ไม่สามารถโหลดข้อมูลห้องเรียนได้</p>
                <p className="m-0 mt-1 text-xs">{roster.message}</p>
                <a href="/dashboard" className="mt-2 inline-flex text-sm font-semibold underline">ลองใหม่อีกครั้ง</a>
              </div>
            ) : roster.status === "empty" ? (
              <div data-roster-state="empty" className="rounded-[14px] bg-[var(--wc-paper-grain)] p-4 text-center text-sm text-[var(--wc-text-secondary)]">
                <p className="m-0">ยังไม่มีห้องเรียนในบัญชีนี้</p>
                <Link href={classroomNav.href} className={`mt-2 inline-flex ${textLink}`}>ไปที่{classroomNav.label}เพื่อสร้างห้อง</Link>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5" data-roster-source={roster.source}>
              {rooms.map((room) => {
                const att = roomAttendanceLabel(attendance.status === "ready" ? attendance.rooms[room.id] : undefined, attendance);
                // ?room= เป็นค่าที่เลือกเท่านั้น หน้า classroom ตรวจห้องจากข้อมูลของตัวเอง (ไม่ใช่หลักฐานสิทธิ์)
                const roomHref = `${classroomNav.href}?room=${encodeURIComponent(room.id)}`;
                return (
                  <div key={room.id} data-room-id={room.id} className="flex flex-col gap-2 rounded-[14px] bg-[var(--wc-paper-grain)] p-3.5">
                    <div className="flex items-center gap-3">
                      <p className="m-0 min-w-0 flex-1">
                        <b className={`text-[17px] ${heading}`}>{room.roomName}</b>{" "}
                        <span className="text-sm text-[var(--wc-text-muted)]">
                          {room.subjectName} · <span className="tabular-nums">{room.studentCount}</span> นักเรียน
                        </span>
                      </p>
                      <Link
                        href={roomHref}
                        data-room-link={room.id}
                        className="wc-btn inline-flex min-h-11 shrink-0 items-center rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-primary)] hover:border-[var(--wc-border-hover)]"
                      >
                        เข้าห้อง →
                      </Link>
                    </div>
                    <p data-attendance-kind={att.kind} className={`m-0 rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums ${TONE[att.tone]}`}>
                      <span data-legacy-label className="mr-1 rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-secondary)]">ข้อมูลระบบเดิม</span>
                      {att.text}
                    </p>
                  </div>
                );
              })}
            </div>
            <Link
              href={classroomNav.href}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border-[1.5px] border-dashed border-[var(--wc-border-hover)] text-sm font-semibold text-[var(--wc-text-secondary)] no-underline hover:bg-[var(--wc-paper-grain)]"
            >
              + เพิ่ม/จัดการห้องเรียน
            </Link>
          </section>

          {/* ─── ต้องทำวันนี้ ─── */}
          <section className={`${card} flex flex-col gap-2.5 p-4 sm:p-[22px]`} data-today-section="todo">
            <h2 className={cardTitle}>ต้องทำวันนี้</h2>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              <li
                data-todo="attendance"
                data-state={roster.source === "demo" ? "unknown" : attendance.status === "ready" && roster.status === "empty" ? "no-rooms" : attendance.status}
                className="flex flex-col gap-1 rounded-[14px] border border-[var(--wc-border)] p-3"
              >
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--wc-primary-wash)] font-bold text-[var(--wc-primary)] ${heading}`}>✓</span>
                  <p className="m-0 flex-1 font-semibold">การเช็คชื่อวันนี้ <span className="text-xs font-medium text-[var(--wc-text-muted)]">· ข้อมูลระบบเดิม</span></p>
                </div>
                {attendance.status === "error" ? (
                  <p role="alert" className="m-0 text-sm font-semibold text-[var(--wc-danger)]">ยังตรวจสอบไม่ได้: โหลดข้อมูลการเช็คชื่อไม่สำเร็จ</p>
                ) : attendance.status === "unknown" ? (
                  <p className="m-0 text-sm text-[var(--wc-text-secondary)]">ยังตรวจสอบไม่ได้: {attendance.reason}</p>
                ) : roster.status === "empty" ? (
                  <p className="m-0 text-sm text-[var(--wc-text-secondary)]">ยังไม่มีห้องเรียน</p>
                ) : summary ? (
                  <ul className="m-0 list-none p-0 text-sm text-[var(--wc-text-secondary)] tabular-nums">
                    <li data-count="none-found">ยังไม่พบบันทึกในระบบ: {summary.noneFound} ห้อง</li>
                    <li data-count="partial">บันทึกบางส่วน: {summary.partial} ห้อง</li>
                    <li data-count="complete">บันทึกครบทุกคน: {summary.complete} ห้อง</li>
                    {summary.unknown > 0 && <li data-count="unknown">ตรวจสอบไม่ได้: {summary.unknown} ห้อง</li>}
                    {summary.noStudents > 0 && <li data-count="no-students">ยังไม่มีนักเรียน: {summary.noStudents} ห้อง</li>}
                  </ul>
                ) : null}
                <p className="m-0 text-[11px] text-[var(--wc-text-muted)]">
                  จากการเช็คชื่อหน้าห้องเรียน (ไม่รวมบันทึกประจำวัน) · &ldquo;ยังไม่พบบันทึก&rdquo; ไม่ได้แปลว่ายังไม่ได้เช็คชื่อ
                </p>
                <Link href={classroomNav.href} className={textLink}>ไปที่{classroomNav.label} →</Link>
              </li>

              {UNVERIFIED_TASK_SOURCES.map((todo) => {
                const nav = getNavItem(todo.navId);
                return (
                  <li key={todo.id} data-todo={todo.id} data-state="unverified" className="flex flex-col gap-1 rounded-[14px] border border-[var(--wc-border)] p-3">
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--wc-warning-soft)] font-bold text-[var(--wc-warning)] ${heading}`}>?</span>
                      <p className="m-0 flex-1 font-semibold">{todo.label}</p>
                    </div>
                    <p className="m-0 text-sm text-[var(--wc-text-secondary)]">ยังตรวจสอบไม่ได้</p>
                    <p className="m-0 text-[11px] text-[var(--wc-text-muted)]">{todo.reason}</p>
                    <Link href={nav.href} className={textLink}>ไปที่{nav.label} →</Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* ─── นักเรียนที่ต้องดูแล ─── */}
          <section className={`${card} flex flex-col gap-2.5 p-4 sm:p-[22px] md:col-span-2 xl:col-span-1`} data-today-section="watch" data-watch-state={watch.status}>
            <h2 className={cardTitle}>นักเรียนที่ต้องดูแล</h2>
            <p className="m-0 text-[13px] text-[var(--wc-text-muted)]">
              ขาด {WATCH_MIN_ABSENT} ครั้งขึ้นไป หรือสาย {WATCH_MIN_LATE} ครั้งขึ้นไป ใน {WATCH_WINDOW_DAYS} วันล่าสุด
              {watch.status === "ready" ? ` (${formatThaiShortDate(watch.from)} – ${formatThaiShortDate(watch.to)})` : ""} · จากการเช็คชื่อหน้าห้อง ยังไม่รวมงานค้าง
            </p>
            {watch.status === "error" ? (
              <p role="alert" className="m-0 rounded-xl bg-[var(--wc-danger-soft)] px-3 py-2 text-sm text-[var(--wc-danger)]">ยังตรวจสอบไม่ได้: {watch.message}</p>
            ) : watch.status === "unknown" ? (
              <p className="m-0 rounded-xl bg-[var(--wc-paper-grain)] px-3 py-2 text-sm text-[var(--wc-text-secondary)]">ยังตรวจสอบไม่ได้: {watch.reason}</p>
            ) : watch.entries.length === 0 ? (
              <p className="m-0 rounded-xl bg-[var(--wc-success-soft)] px-3 py-2 text-sm text-[var(--wc-success)]">ไม่พบนักเรียนที่ถึงเกณฑ์ในช่วงนี้</p>
            ) : (
              <ul className="m-0 flex list-none flex-col p-0">
                {watch.entries.map((e, i) => (
                  <li
                    key={e.studentId}
                    data-watch-student={e.studentId}
                    className={`flex min-h-11 items-center gap-2.5 py-2 ${i < watch.entries.length - 1 ? "border-b border-[var(--wc-paper-grain)]" : ""}`}
                  >
                    <span className="min-w-0 flex-1 font-medium">
                      {e.name} <span className="text-sm font-normal text-[var(--wc-text-muted)]">· {e.roomName}</span>
                    </span>
                    {e.absent >= WATCH_MIN_ABSENT && <span className={`${pill} bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] tabular-nums`}>ขาด {e.absent} ครั้ง</span>}
                    {e.late >= WATCH_MIN_LATE && <span className={`${pill} bg-[var(--wc-warning-soft)] text-[var(--wc-warning)] tabular-nums`}>สาย {e.late} ครั้ง</span>}
                  </li>
                ))}
              </ul>
            )}
            {watch.status === "ready" && watch.total > watch.entries.length && (
              <p className="m-0 text-xs text-[var(--wc-text-muted)]">และอีก {watch.total - watch.entries.length} คน</p>
            )}
            <Link href={reportsNav.href} className={textLink}>ดูรายงานทั้งหมด →</Link>
          </section>
        </div>

        {/* ─── บันทึกประจำวัน (routine-check store ในเครื่อง) — เฉพาะห้องจริงของบัญชี ─── */}
        {roster.status === "ready" && roster.source === "supabase" && (
          <TodayDailyCheck date={attendance.date} rooms={rooms.map((r) => ({ id: r.id, roomName: r.roomName, subjectName: r.subjectName }))} />
        )}

        {/* ─── ขอความยินยอมเก็บสถิติวิจัย (เฉพาะบัญชีที่ยังไม่ตัดสินใจ และเมื่อระบบเปิดแล้ว) ─── */}
        <ResearchConsentCard />

        {/* ─── เปิดเร็ว ─── */}
        <section aria-label="เครื่องมือด่วน" className="flex flex-col gap-2.5 sm:gap-3" data-today-section="quick">
          <h2 className={cardTitle}>เปิดเร็ว</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] sm:gap-3">
            {QUICK.map(({ id, hint }) => {
              const item = getNavItem(id);
              const sub = quickHint(item, hint);
              return (
                <Link key={id} href={item.href} data-quick={id} className={`${card} flex min-h-16 flex-col gap-1 p-3.5 text-[var(--wc-text-primary)] no-underline hover:border-[var(--wc-border-hover)] sm:p-4`}>
                  <b className="font-semibold">{item.label}</b>
                  {sub && <span className="text-[13px] text-[var(--wc-text-muted)]">{sub}</span>}
                </Link>
              );
            })}
          </div>
        </section>

        {/* ─── วิดเจ็ตตัวอย่าง: เฉพาะโหมดตัวอย่างที่เปิด explicit ─── */}
        {isDemo && (
          <section className="space-y-4" data-today-section="demo-widgets">
            <p className="m-0 rounded-xl bg-[var(--wc-warning-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--wc-warning)]">
              ข้อมูลตัวอย่าง: ตารางสอนด้านล่างใช้ข้อมูลสาธิต ไม่ใช่ของบัญชีนี้
            </p>
            <DashboardLiveScheduleWidget />
          </section>
        )}
      </div>
    </div>
  );
}
