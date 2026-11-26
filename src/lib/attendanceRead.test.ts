import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  readAttendance,
  AttendanceReadError,
} from "./attendancePersistence";
import { GET } from "../app/api/classroom/attendance/route";
import { recordServerAttendance } from "./classroomServerStore";

const VALID_ROOM_A = "11111111-1111-4111-8111-111111111111";
const VALID_ROOM_B = "22222222-2222-4222-8222-222222222222";
const VALID_STUDENT_A1 = "33333333-3333-4333-8333-333333333331";
const VALID_STUDENT_A2 = "33333333-3333-4333-8333-333333333332";
const VALID_STUDENT_B1 = "44444444-4444-4444-8444-444444444441";
const VALID_DATE_1 = "2026-11-03";
const VALID_DATE_2 = "2026-11-02";

function createTestFixtureClient(options: {
  classrooms?: { id: string; user_id: string }[];
  students?: { id: string; classroom_id: string }[];
  attendance?: { student_id: string; classroom_id: string; user_id: string; date: string; status: string }[];
  failAttendanceQuery?: boolean;
  failClassroomsQuery?: boolean;
}) {
  const classrooms = options.classrooms ?? [
    { id: VALID_ROOM_A, user_id: "user-a" },
    { id: VALID_ROOM_B, user_id: "user-b" },
  ];
  const students = options.students ?? [
    { id: VALID_STUDENT_A1, classroom_id: VALID_ROOM_A },
    { id: VALID_STUDENT_A2, classroom_id: VALID_ROOM_A },
    { id: VALID_STUDENT_B1, classroom_id: VALID_ROOM_B },
  ];
  const attendance = options.attendance ?? [
    { student_id: VALID_STUDENT_A1, classroom_id: VALID_ROOM_A, user_id: "user-a", date: VALID_DATE_1, status: "present" },
    { student_id: VALID_STUDENT_A2, classroom_id: VALID_ROOM_A, user_id: "user-a", date: VALID_DATE_1, status: "absent" },
    { student_id: VALID_STUDENT_A1, classroom_id: VALID_ROOM_A, user_id: "user-a", date: VALID_DATE_2, status: "late" },
    { student_id: VALID_STUDENT_B1, classroom_id: VALID_ROOM_B, user_id: "user-b", date: VALID_DATE_1, status: "present" },
  ];

  return {
    from(table: string) {
      let selectedCols = "*";
      const eqFilters: [string, string][] = [];
      const inFilters: [string, string[]][] = [];

      const chain = {
        select(cols: string) {
          selectedCols = cols;
          return chain;
        },
        eq(col: string, val: string) {
          eqFilters.push([col, val]);
          return chain;
        },
        in(col: string, vals: string[]) {
          inFilters.push([col, vals]);
          return chain;
        },
        then(resolve: (value: unknown) => unknown) {
          if (options.failAttendanceQuery && table === "attendance") {
            return Promise.resolve(resolve({ data: null, error: { message: "Simulated attendance DB failure" } }));
          }
          if (options.failClassroomsQuery && table === "classrooms") {
            return Promise.resolve(resolve({ data: null, error: { message: "Simulated classrooms DB failure" } }));
          }

          let data: any[] = [];
          if (table === "classrooms") data = [...classrooms];
          else if (table === "students") data = [...students];
          else if (table === "attendance") data = [...attendance];

          for (const [col, val] of eqFilters) {
            data = data.filter((row) => row[col] === val);
          }
          for (const [col, vals] of inFilters) {
            data = data.filter((row) => vals.includes(row[col]));
          }

          return Promise.resolve(resolve({ data, error: null }));
        },
      };
      return chain;
    },
  } as any;
}

test("1. ไม่มี authentication: GET ปกติปฏิเสธ 401 เมื่อไม่มีผู้ใช้", async () => {
  // Calling GET directly without Supabase session/cookies results in 401
  const req = new NextRequest("http://localhost/api/classroom/attendance");
  const res = await GET(req);
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.code, "UNAUTHORIZED");
});

test("2. ผู้ใช้ A ไม่ได้รับข้อมูลของผู้ใช้ B: แยกขอบเขตตามเจ้าของห้องและ user_id", async () => {
  const client = createTestFixtureClient({});
  // User A reads their attendance
  const resultsA = await readAttendance(client, "user-a");
  assert.equal(resultsA.length, 3);
  // All rows belong to User A's students and room
  for (const row of resultsA) {
    assert.equal(row.classId, VALID_ROOM_A);
    assert.notEqual(row.studentId, VALID_STUDENT_B1);
  }

  // User A attempting to query User B's classroom explicitly is rejected with 403
  await assert.rejects(
    readAttendance(client, "user-a", { classId: VALID_ROOM_B }),
    (err: any) => err instanceof AttendanceReadError && err.status === 403
  );

  // User A attempting to query User B's student explicitly is rejected with 403
  await assert.rejects(
    readAttendance(client, "user-a", { studentId: VALID_STUDENT_B1 }),
    (err: any) => err instanceof AttendanceReadError && err.status === 403
  );
});

test("3. ตัวกรองห้อง/นักเรียน/วันถูกส่งและใช้ครบ", async () => {
  const client = createTestFixtureClient({});

  // Filter by classId
  const byRoom = await readAttendance(client, "user-a", { classId: VALID_ROOM_A });
  assert.equal(byRoom.length, 3);

  // Filter by studentId
  const byStudent = await readAttendance(client, "user-a", { studentId: VALID_STUDENT_A1 });
  assert.equal(byStudent.length, 2);
  assert.ok(byStudent.every((r) => r.studentId === VALID_STUDENT_A1));

  // Filter by date
  const byDate = await readAttendance(client, "user-a", { date: VALID_DATE_2 });
  assert.equal(byDate.length, 1);
  assert.equal(byDate[0].date, VALID_DATE_2);
  assert.equal(byDate[0].status, "late");

  // Combined filters: room + student + date
  const combined = await readAttendance(client, "user-a", {
    classId: VALID_ROOM_A,
    studentId: VALID_STUDENT_A1,
    date: VALID_DATE_1,
  });
  assert.equal(combined.length, 1);
  assert.equal(combined[0].studentId, VALID_STUDENT_A1);
  assert.equal(combined[0].classId, VALID_ROOM_A);
  assert.equal(combined[0].date, VALID_DATE_1);
  assert.equal(combined[0].status, "present");
});

test("4. ตัวกรองผิดรูปแบบหรือค่าว่างไม่ทำให้ขยายขอบเขตข้อมูล (ตรวจจับ 422)", async () => {
  const client = createTestFixtureClient({});

  // Empty string classId
  await assert.rejects(
    readAttendance(client, "user-a", { classId: "" }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );

  // Malformed UUID classId
  await assert.rejects(
    readAttendance(client, "user-a", { classId: "not-a-uuid" }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );

  // Empty string studentId
  await assert.rejects(
    readAttendance(client, "user-a", { studentId: "   " }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );

  // Malformed studentId
  await assert.rejects(
    readAttendance(client, "user-a", { studentId: "12345" }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );

  // Invalid calendar date (February 30th)
  await assert.rejects(
    readAttendance(client, "user-a", { date: "2026-02-30" }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );

  // Malformed date
  await assert.rejects(
    readAttendance(client, "user-a", { date: "yesterday" }),
    (err: any) => err instanceof AttendanceReadError && err.status === 422
  );
});

test("5. ไม่มีประวัติจริงได้ data: [] และ total: 0", async () => {
  const client = createTestFixtureClient({ attendance: [] });
  const results = await readAttendance(client, "user-a", { classId: VALID_ROOM_A });
  assert.deepEqual(results, []);
});

test("6. ฐานข้อมูลผิดพลาดไม่ตอบ success พร้อม array ว่าง (ต้องเกิด error status 500)", async () => {
  const client = createTestFixtureClient({ failAttendanceQuery: true });
  await assert.rejects(
    readAttendance(client, "user-a", { classId: VALID_ROOM_A }),
    (err: any) => err instanceof AttendanceReadError && err.status === 500
  );
});

test("7. โหมดเดโม: อนุญาตเฉพาะ ?mode=demo ไม่คืน logs ของนักเรียนจริง และรองรับการกรอง", async () => {
  // Seed demo memory store with a demo record
  recordServerAttendance({
    studentId: "demo-stu-1",
    status: "present",
    date: "2026-11-03",
  });

  // Inject a real student id log into the server store to test leakage resistance
  const store = (globalThis as any).__classroomServerStore_v1;
  if (store) {
    store.attendanceLogs.push({
      studentId: "real-student-uuid-999",
      classId: "real-class-uuid-999",
      status: "present",
      date: "2026-11-03",
      updatedAt: new Date().toISOString(),
    });
  }

  // Request demo mode with demo room
  const req = new NextRequest("http://localhost/api/classroom/attendance?mode=demo&classId=demo-room-1");
  const res = await GET(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.ok(Array.isArray(body.data));
  assert.equal(body.total, body.data.length);

  // Ensure no real student record leaked into the demo response
  for (const log of body.data) {
    assert.ok(log.studentId.startsWith("demo-"), "Student ID must start with demo-");
    assert.notEqual(log.studentId, "real-student-uuid-999");
  }

  // Rejection in demo mode for invalid/non-demo classId
  const badReq = new NextRequest(`http://localhost/api/classroom/attendance?mode=demo&classId=${VALID_ROOM_A}`);
  const badRes = await GET(badReq);
  assert.equal(badRes.status, 403);

  // Rejection in demo mode for empty classId
  const emptyReq = new NextRequest("http://localhost/api/classroom/attendance?mode=demo&classId=");
  const emptyRes = await GET(emptyReq);
  assert.equal(emptyRes.status, 422);
});

test("8. สัญญาข้อมูล response เข้ากันได้กับตัวเรียกเดิม (studentId, classId, date, status)", async () => {
  const client = createTestFixtureClient({});
  const records = await readAttendance(client, "user-a", { classId: VALID_ROOM_A });
  assert.ok(records.length > 0);
  const sample = records[0];
  assert.equal(typeof sample.studentId, "string");
  assert.equal(typeof sample.classId, "string");
  assert.equal(typeof sample.date, "string");
  assert.equal(typeof sample.status, "string");
  // Ensure no internal DB column names leaked
  assert.equal((sample as any).student_id, undefined);
  assert.equal((sample as any).classroom_id, undefined);
  assert.equal((sample as any).user_id, undefined);
});
