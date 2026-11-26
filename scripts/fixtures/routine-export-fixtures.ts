// SYSTEM-11 / R6: ข้อมูลสังเคราะห์สำหรับทดสอบ/ตรวจภาพฟอร์มส่งออก (สร้างผ่าน domain จริง ไม่ใช่ข้อมูลของบัญชีใด)
import {
  UNKNOWN_ROSTER_NOTE,
  addActivity,
  confirmRound,
  defaultActivities,
  emptyDay,
  renameActivity,
  setDayOff,
  setMarks,
  startRound,
  thaiDateRange,
  type CheckDay,
  type MarkInput,
  type RoutineActivity,
} from "../../src/lib/routine-check/domain";
import { buildRoutineReport } from "../../src/lib/routine-check/report";
import { exportSnapshotKey, type ExportForm, type ExportSnapshot, type ExportStudent } from "../../src/lib/routine-check/export-model";

export const ROOM_ID = "e1100000-0000-4000-8000-000000000e11";
const at = (date: string, h = 2) => `${date}T0${h}:00:00.000Z`;

function must<T>(r: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

/** หนึ่งรอบ: marks แล้วยืนยัน (confirm=false = ร่าง) */
export function addRound(day: CheckDay, a: RoutineActivity, roster: string[], marks: Record<string, MarkInput>, confirm = true, h = 2): CheckDay {
  const ctx = { by: "fixture-teacher", at: at(day.date, h), rosterIds: roster };
  const s = must(startRound(day, a, ctx));
  let d = must(setMarks(s.day, s.round.id, Object.entries(marks).map(([studentId, mark]) => ({ studentId, mark })), ctx));
  if (confirm) d = must(confirmRound(d, s.round.id, ctx));
  return d;
}

export function snapshotOf(p: {
  form: ExportForm;
  days: CheckDay[];
  activities: RoutineActivity[];
  students: ExportStudent[];
  date?: string | null;
  activityId?: string | null;
  includeDrafts?: boolean;
  header?: { schoolName: string; preparer: string };
  room?: { roomName: string; subjectName: string };
}): ExportSnapshot {
  const report = must(buildRoutineReport(p.days, p.activities));
  const range = { from: p.days[0].date, to: p.days[p.days.length - 1].date };
  return {
    key: exportSnapshotKey({ userId: "fixture", roomId: ROOM_ID, ...range, form: p.form, activityId: p.activityId ?? null, date: p.date ?? null, includeDrafts: !!p.includeDrafts }),
    createdAt: "2026-12-05T09:30:00.000Z",
    form: p.form,
    room: { id: ROOM_ID, roomName: p.room?.roomName ?? "ป.4/1", subjectName: p.room?.subjectName ?? "ประจำชั้น" },
    range,
    date: p.date ?? null,
    activityId: p.activityId ?? null,
    includeDrafts: !!p.includeDrafts,
    header: p.header ?? { schoolName: "", preparer: "" },
    report,
    days: p.days,
    activities: p.activities,
    students: p.students,
  };
}

/** ห้องปกติ 5 คน 3 วัน: หลายรอบ ร่าง งดกิจกรรม เพิ่ม/ย้ายออก ข้อความพิเศษ รายชื่อไม่ทราบ */
export function normalFixture() {
  const sid = (n: number) => `0000000${n}-aaaa-4000-8000-00000000000${n}`;
  const students: ExportStudent[] = [
    { id: sid(1), number: 1, name: "เด็กหญิงกมลชนก ใจดี" },
    { id: sid(2), number: 2, name: "เด็กชายณัฐวุฒิ แก้วประเสริฐ" },
    { id: sid(3), number: 3, name: "เด็กหญิงปิยะธิดา ศรีสุข" },
    { id: sid(4), number: 4, name: "เด็กชายภูมิพัฒน์ ทองคำ" }, // เข้าใหม่วันที่ 2
  ];
  let acts = defaultActivities("2026-11-01T00:00:00.000Z");
  acts = must(addActivity(acts, { name: "ออมทรัพย์ประจำสัปดาห์และบันทึกยอดเงินฝากของห้องเรียน", kind: "routine" }, "2026-11-01T00:00:00.000Z", "act-saving"));
  const A = (id: string) => acts.find((a) => a.id === id)!;
  const r1 = [sid(1), sid(2), sid(3), sid(5)]; // sid5 ย้ายออกหลังวันแรก (ไม่อยู่ในรายชื่อปัจจุบัน)
  const r2 = [sid(1), sid(2), sid(3), sid(4)];
  const days = must(thaiDateRange("2026-11-30", "2026-12-02")).map((d) => emptyDay(ROOM_ID, d));
  // วันที่ 1 (30 พ.ย.): เข้าเรียน 2 รอบ คนเดิม · ดื่มนม ยืนยัน · กินข้าว ร่าง · แปรงฟัน งด
  let d1 = addRound(days[0], A("default:class"), r1, {
    [sid(1)]: { status: "present", late: true, arrivedAt: "08:40", note: "=1+2 ผู้ปกครองมาส่งช้า" },
    [sid(2)]: { status: "absent", note: '+66 อักขระพิเศษ <ทดสอบ> & "อัญประกาศ"' },
    [sid(3)]: { status: "leave", leaveType: "sick" },
    [sid(5)]: { status: "present" },
  });
  d1 = addRound(d1, A("default:class"), r1, { [sid(1)]: { status: "present" }, [sid(3)]: { status: "leave", leaveType: "sick" }, [sid(5)]: { status: "present" } }, true, 6);
  d1 = addRound(d1, A("default:milk"), r1, { [sid(1)]: { status: "done" }, [sid(2)]: { status: "exempt", exemptReason: "แพ้นมวัว" }, [sid(5)]: { status: "not_done" } });
  d1 = addRound(d1, A("default:lunch"), r1, { [sid(1)]: { status: "done" } }, false);
  d1 = must(setDayOff(d1, "default:teeth", { by: "fixture-teacher", at: at(d1.date), rosterIds: r1 }, "แปรงฟันงดเพราะน้ำไม่ไหล"));
  d1 = addRound(d1, A("act-saving"), r1, { [sid(1)]: { status: "done", note: "หมายเหตุยาวมาก ".repeat(8).trim() } });
  // วันที่ 2 (1 ธ.ค.): นักเรียนใหม่ sid4 · เข้าเรียนครบ
  let d2 = addRound(days[1], A("default:class"), r2, { [sid(1)]: { status: "present" }, [sid(2)]: { status: "present", leftEarly: true, leftAt: "13:30" }, [sid(3)]: { status: "absent" }, [sid(4)]: { status: "present" } });
  d2 = addRound(d2, A("default:milk"), r2, { [sid(1)]: { status: "done" }, [sid(2)]: { status: "exempt", exemptReason: "แพ้นมวัว" }, [sid(3)]: { status: "not_done" }, [sid(4)]: { status: "done" } });
  // วันที่ 3 (2 ธ.ค.): รายชื่อไม่ทราบ (ข้อมูลเก่า) — ยืนยันแล้ว
  let d3 = addRound(days[2], A("default:class"), r2, { [sid(1)]: { status: "present" }, [sid(4)]: { status: "absent" } });
  d3 = { ...d3, rounds: d3.rounds.map((r) => ({ ...r, roster: { kind: "unknown" as const, note: UNKNOWN_ROSTER_NOTE } })) };
  acts = must(renameActivity(acts, "default:milk", "ดื่มนมโรงเรียน", "2026-12-03T00:00:00.000Z"));
  return { days: [d1, d2, d3], activities: acts, students, sid };
}

/** ห้องใหญ่ 45 คน ชื่อยาว ช่วงวันข้ามเดือน (25 พ.ย. – 5 ธ.ค.) */
export function largeFixture() {
  const sid = (n: number) => `${String(n).padStart(8, "0")}-bbbb-4000-8000-000000000000`;
  const first = ["ณัฐธิดา", "ปัณณวัฒน์", "กัญญาณัฐ", "ศุภวิชญ์", "พิมพ์ลภัส", "ธนกฤต", "วรินทร์ธร", "ภัทรพล", "ชนิสรา"];
  const last = ["เจริญรุ่งเรืองศรีสวัสดิ์", "ทองประเสริฐวงศ์", "วิริยะกุลธนาภิวัฒน์", "สุขสวัสดิ์", "รัตนวิจิตรศิลป์"];
  const students: ExportStudent[] = Array.from({ length: 45 }, (_, i) => ({
    id: sid(i + 1),
    number: i + 1,
    name: `${i % 2 ? "เด็กชาย" : "เด็กหญิง"}${first[i % first.length]} ${last[i % last.length]}`,
  }));
  const acts = defaultActivities("2026-11-01T00:00:00.000Z");
  const cls = acts.find((a) => a.id === "default:class")!;
  const roster = students.map((s) => s.id);
  const days = must(thaiDateRange("2026-11-25", "2026-12-05")).map((date, di) => {
    const day = emptyDay(ROOM_ID, date);
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) return day; // ไม่มีบันทึก (ไม่ถือเป็นวันขาด)
    const marks: Record<string, MarkInput> = {};
    roster.forEach((id, i) => {
      if ((i + di) % 17 === 0) return; // ยังไม่เช็ค
      marks[id] = (i + di) % 11 === 0 ? { status: "absent" } : (i + di) % 13 === 0 ? { status: "leave", leaveType: "personal" } : { status: "present" };
    });
    return addRound(day, cls, roster, marks);
  });
  return { days, activities: acts, students };
}
