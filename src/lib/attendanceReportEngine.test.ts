import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterAttendanceLogs,
  calculateStudentSummaries,
  calculateReportTotals,
  summarizeAttendance,
  normalizeAttendanceStatus,
  isExplicitDemoMode,
  validateApiPayload,
  processReportLoad,
  type ReportStudent,
} from "./attendanceReportEngine";

describe("attendanceReportEngine - P2-10A Attendance Report Integrity", () => {
  const sampleStudents: ReportStudent[] = [
    { id: "stu-1", classroomId: "demo-room-1", number: 1, name: "สมชาย ใจดี", points: 15 },
    { id: "stu-2", classroomId: "demo-room-1", number: 2, name: "สมหญิง รักเรียน", points: 20 },
    { id: "stu-3", classroomId: "demo-room-1", number: 3, name: "ก้องเกียรติ สดใส", points: 10 },
  ];

  it("มาเรียนรวมสาย นับวันละครั้ง และแยกจำนวนครั้งที่มาสาย", () => {
    const result = summarizeAttendance([
      {status: "present"}, {status: "late"}, {status: "leave"}, {status: "absent"},
    ]);
    assert.equal(result.attendanceRate, 50);
    assert.equal(result.recordedDays, 4);
    assert.equal(result.late, 1);
  });

  it("1. ไม่มี logs: ต้องคืนค่าว่าง ไม่สร้างประวัติย้อนหลังหรือ default เป็น present", () => {
    const emptyLogs: any[] = [];
    const studentIds = new Set(sampleStudents.map((s) => s.id));

    const records = filterAttendanceLogs(emptyLogs, {
      studentIds,
      classroomId: "demo-room-1",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(records.length, 0, "เมื่อไม่มี logs ต้องได้ array ว่างเท่านั้น");

    const summaries = calculateStudentSummaries(sampleStudents, records);
    assert.equal(summaries.length, 3);

    for (const summary of summaries) {
      assert.equal(summary.recordedDays, 0, "ต้องระบุว่ายังไม่มีบันทึก (recordedDays = 0)");
      assert.equal(summary.attendanceRate, null, "อัตรามาเรียนต้องเป็น null ไม่ใช่ 0%");
      assert.equal(summary.present, 0);
      assert.equal(summary.absent, 0);
      assert.equal(summary.leave, 0);
      assert.equal(summary.late, 0);
    }

    const totals = calculateReportTotals(summaries);
    assert.equal(totals.recordedDays, 0, "ยอดรวมบันทึกต้องเป็น 0");
    assert.equal(totals.present, 0);
    assert.equal(totals.absent, 0);
  });

  it("2. มี logs: กรองเฉพาะห้อง นักเรียน และช่วงวันที่ตรงกัน", () => {
    const rawLogs = [
      { studentId: "stu-1", classId: "demo-room-1", status: "present", date: "2026-11-02" },
      { studentId: "stu-2", classId: "demo-room-1", status: "late", date: "2026-11-02" },
      { studentId: "stu-1", classId: "demo-room-1", status: "present", date: "2026-10-31" },
      { studentId: "stu-2", classId: "demo-room-1", status: "present", date: "2026-11-05" },
      { studentId: "stu-other", classId: "demo-room-1", status: "present", date: "2026-11-02" },
      { studentId: "stu-1", classId: "other-room-9", status: "present", date: "2026-11-02" },
    ];

    const studentIds = new Set(sampleStudents.map((s) => s.id));
    const records = filterAttendanceLogs(rawLogs, {
      studentIds,
      classroomId: "demo-room-1",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(records.length, 2, "ต้องมีบันทึกที่ผ่านเกณฑ์เพียง 2 รายการ");
    assert.deepEqual(
      records.map((r) => `${r.student_id}:${r.status}:${r.date}`),
      ["stu-1:present:2026-11-02", "stu-2:late:2026-11-02"]
    );

    const summaries = calculateStudentSummaries(sampleStudents, records);

    const stu1 = summaries.find((s) => s.student.id === "stu-1")!;
    assert.equal(stu1.present, 1);
    assert.equal(stu1.recordedDays, 1);
    assert.equal(stu1.attendanceRate, 100);

    const stu2 = summaries.find((s) => s.student.id === "stu-2")!;
    assert.equal(stu2.late, 1);
    assert.equal(stu2.present, 0);
    assert.equal(stu2.recordedDays, 1);
    assert.equal(stu2.attendanceRate, 100);

    const stu3 = summaries.find((s) => s.student.id === "stu-3")!;
    assert.equal(stu3.recordedDays, 0);
    assert.equal(stu3.attendanceRate, null, "นักเรียนที่ยังไม่มีบันทึกต้องได้ rate เป็น null");

    const totals = calculateReportTotals(summaries);
    assert.equal(totals.recordedDays, 2);
    assert.equal(totals.present, 1);
    assert.equal(totals.late, 1);
    assert.equal(totals.absent, 0);
  });

  it("3. normalizeAttendanceStatus รองรับทั้งรหัสภาษาอังกฤษและข้อความภาษาไทย", () => {
    assert.equal(normalizeAttendanceStatus("present"), "present");
    assert.equal(normalizeAttendanceStatus("มาเรียน"), "present");
    assert.equal(normalizeAttendanceStatus("เข้าเรียน"), "present");
    assert.equal(normalizeAttendanceStatus("absent"), "absent");
    assert.equal(normalizeAttendanceStatus("ขาด"), "absent");
    assert.equal(normalizeAttendanceStatus("leave"), "leave");
    assert.equal(normalizeAttendanceStatus("ลา"), "leave");
    assert.equal(normalizeAttendanceStatus("late"), "late");
    assert.equal(normalizeAttendanceStatus("สาย"), "late");
    assert.equal(normalizeAttendanceStatus("invalid_status"), null);
  });
});

describe("attendanceReportEngine - P2-10B Demo Mode & Empty/Error Segregation", () => {
  it("1. โหลดห้อง/นักเรียนผิดพลาด ต้องแสดง error และไม่เปลี่ยนไปเดโม", async () => {
    const resultRoomError = await processReportLoad({
      isDemo: false,
      supabaseQuery: {
        getClassrooms: async () => ({
          data: null,
          error: { message: "Database connection failed" },
        }),
        getStudents: async () => ({ data: [], error: null }),
        getAttendance: async () => ({ data: [], error: null }),
      },
      selectedClassId: "all",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(resultRoomError.errorMessage, "Database connection failed");
    assert.equal(resultRoomError.classrooms.length, 0);
    assert.equal(resultRoomError.students.length, 0);
    assert.equal(resultRoomError.attendance.length, 0);

    const resultStudentError = await processReportLoad({
      isDemo: false,
      supabaseQuery: {
        getClassrooms: async () => ({
          data: [{ id: "room-real-1", room_name: "ป.6/1", subject_name: "คณิตศาสตร์" }],
          error: null,
        }),
        getStudents: async () => ({
          data: null,
          error: { message: "Failed to query students table" },
        }),
        getAttendance: async () => ({ data: [], error: null }),
      },
      selectedClassId: "room-real-1",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(resultStudentError.errorMessage, "Failed to query students table");
    assert.equal(resultStudentError.classrooms[0].roomName, "ป.6/1");
    assert.equal(resultStudentError.students.length, 0);
    assert.equal(resultStudentError.attendance.length, 0);
  });

  it("2. ห้องจริงไม่มีนักเรียน ยังคงห้องเดิมและรายชื่อว่าง (ไม่เปลี่ยนเป็นเดโม)", async () => {
    const result = await processReportLoad({
      isDemo: false,
      supabaseQuery: {
        getClassrooms: async () => ({
          data: [{ id: "room-empty-1", room_name: "ป.4/3", subject_name: "ดนตรี" }],
          error: null,
        }),
        getStudents: async () => ({
          data: [],
          error: null,
        }),
        getAttendance: async () => ({ data: [], error: null }),
      },
      selectedClassId: "room-empty-1",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(result.errorMessage, null);
    assert.equal(result.classrooms.length, 1);
    assert.equal(result.classrooms[0].roomName, "ป.4/3", "ต้องคงห้องเดิมไว้");
    assert.equal(result.students.length, 0, "รายชื่อต้องเป็น array ว่าง");
    assert.equal(result.attendance.length, 0, "บันทึกต้องเป็น array ว่าง");
  });

  it("3. API ส่ง data: [] ต้องใช้ array ว่าง ไม่คืนรายชื่อจาก storage", async () => {
    const result = await processReportLoad({
      isDemo: true,
      demoRoom: { id: "demo-room-1", roomName: "ป.5/1", subjectName: "วิทยาการคำนวณ" },
      demoStudentsApi: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      }),
      demoAttendanceApi: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      }),
      selectedClassId: "all",
      fromDate: "2026-11-01",
      toDate: "2026-11-03",
    });

    assert.equal(result.errorMessage, null);
    assert.equal(result.students.length, 0, "ต้องได้ array ว่าง ไม่ดึงจาก local storage มาทับ");
    assert.equal(result.attendance.length, 0);
  });

  it("4. payload ผิดรูปแบบต้องแสดง error", () => {
    assert.throws(
      () => validateApiPayload(null, "นักเรียน"),
      /ไม่ใช่ JSON Object/
    );
    assert.throws(
      () => validateApiPayload({ success: false, error: "Server exploded" }, "นักเรียน"),
      /Server exploded/
    );
    assert.throws(
      () => validateApiPayload({ success: true, data: { notAnArray: true } }, "นักเรียน"),
      /data ต้องเป็น array/
    );
    assert.throws(
      () => validateApiPayload({ success: true, data: null }, "การเช็คชื่อ"),
      /data ต้องเป็น array/
    );

    const valid = validateApiPayload<string>({ success: true, data: ["a", "b"] }, "ทดสอบ");
    assert.deepEqual(valid, ["a", "b"]);
  });

  it("5. ตรวจสอบ isExplicitDemoMode ทำงานเฉพาะเมื่อมีตัวระบุชัดเจน", () => {
    assert.equal(isExplicitDemoMode({ search: "" }), false);
    assert.equal(isExplicitDemoMode({ search: "?room=room-1" }), false);
    assert.equal(isExplicitDemoMode({ search: "?demo=true" }), true);
    assert.equal(isExplicitDemoMode({ search: "?mode=demo" }), true);
    assert.equal(isExplicitDemoMode({ storageFlag: true }), true);
    assert.equal(isExplicitDemoMode({ envFlag: true }), true);
  });
});
