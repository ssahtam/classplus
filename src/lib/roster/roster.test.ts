// SYSTEM-2 B1: เรียก Roster contract จริงผ่าน @supabase/ssr createServerClient (client เดียวกับหน้าเว็บ)
// Supabase ถูกแทนด้วย stub ข้อมูลสังเคราะห์ใน process (ไม่มี network ออกนอกเครื่อง)
// หมายเหตุ: stub จำลอง RLS ตาม schema.sql เท่านั้น — ไม่ใช่การยืนยัน Live RLS
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createSupabaseRosterStub,
  stubSessionCookieValue,
  STUB_ANON_KEY,
  type StubData,
  type StubOptions,
  type StubUser,
} from "../../../scripts/fixtures/supabase-roster-stub";
import { listRooms, listRoomSummaries, listStudents, getExplicitDemoRoomSummaries } from "./index";
import { processReportLoad } from "../attendanceReportEngine";

const STUB_URL = "http://127.0.0.1:54399";
const COOKIE_NAME = "sb-127-auth-token";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000001", email: "a@test.local", token: "token-teacher-a" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000002", email: "b@test.local", token: "token-teacher-b" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000003", email: "c@test.local", token: "token-teacher-c" };

const ROOM_A1 = "a1a1a1a1-0000-4000-8000-0000000000a1";
const ROOM_A2 = "a2a2a2a2-0000-4000-8000-0000000000a2";
const ROOM_B1 = "b1b1b1b1-0000-4000-8000-0000000000b1";

function fixture(): StubData {
  return {
    classrooms: [
      { id: ROOM_A2, room_name: "SYN-ม.2/2", subject_name: "SYN วิทย์", user_id: A.id },
      { id: ROOM_A1, room_name: "SYN-ม.1/1", subject_name: "SYN คณิต", user_id: A.id },
      { id: ROOM_B1, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครู B", user_id: B.id },
    ],
    students: [
      { id: "51000000-0000-4000-8000-000000000001", classroom_id: ROOM_A1, name: "SYN นักเรียน A1-2", number: 2, points: 3 },
      { id: "51000000-0000-4000-8000-000000000002", classroom_id: ROOM_A1, name: "SYN นักเรียน A1-1", number: 1, points: 5 },
      { id: "52000000-0000-4000-8000-000000000003", classroom_id: ROOM_A2, name: "SYN นักเรียน A2-1", number: 1, points: 0 },
      { id: "5b000000-0000-4000-8000-000000000004", classroom_id: ROOM_B1, name: "SYN ความลับครู B", number: 1, points: 9 },
    ],
    attendance: [
      { student_id: "51000000-0000-4000-8000-000000000002", classroom_id: ROOM_A1, user_id: A.id, date: "2026-11-03", status: "present" },
      { student_id: "5b000000-0000-4000-8000-000000000004", classroom_id: ROOM_B1, user_id: B.id, date: "2026-11-03", status: "absent" },
    ],
  };
}

function setup(user: StubUser | null, options: StubOptions = {}, data = fixture()) {
  const stub = createSupabaseRosterStub([A, B, C], data, options);
  const cookies = user ? [{ name: COOKIE_NAME, value: stubSessionCookieValue(user) }] : [];
  const client = createServerClient(STUB_URL, STUB_ANON_KEY, {
    cookies: { getAll: () => cookies, setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  return { stub, client };
}

function assertReadOnlyAnon(stub: ReturnType<typeof createSupabaseRosterStub>) {
  assert.equal(stub.writes.length, 0, "contract ต้องไม่เขียน Supabase");
  for (const entry of stub.log) {
    assert.equal(entry.apikey, STUB_ANON_KEY, `ต้องใช้ anon key ของผู้ใช้เท่านั้น (ไม่ใช่ service-role): ${entry.path}`);
  }
}

describe("SYSTEM-2 B1 Roster contract — สถานะและที่มา", () => {
  it("negative control: assert ทำงานจริง", () => {
    assert.throws(() => assert.equal(1, 2));
  });

  it("ready: คืนเฉพาะห้องของบัญชีที่ล็อกอิน เรียงชื่อ และกรอง user_id ใน query", async () => {
    const { stub, client } = setup(A);
    const res = await listRooms(client);
    assert.equal(res.status, "ready");
    assert.equal(res.source, "supabase");
    assert.equal(res.userId, A.id);
    assert.deepEqual(res.data.map((r) => r.id), [ROOM_A1, ROOM_A2]);
    assert.ok(!JSON.stringify(res).includes("SYN-B-ห้องลับ"));
    const roomQuery = stub.log.find((e) => e.path === "/rest/v1/classrooms");
    assert.ok(roomQuery?.query.includes(`user_id=eq.${A.id}`), "ต้องกรอง user_id ซ้ำกับ RLS");
    assert.equal(roomQuery?.bearer, A.token, "ต้องส่ง JWT ของผู้ใช้ ไม่ใช่ anon/service");
    assertReadOnlyAnon(stub);
  });

  it("empty: ห้องจริงว่าง → empty ไม่สร้างห้อง/นักเรียน/ตัวเลขตัวอย่าง", async () => {
    const { stub, client } = setup(C);
    const rooms = await listRooms(client);
    const sums = await listRoomSummaries(client);
    const students = await listStudents(client, "all");
    for (const res of [rooms, sums, students]) {
      assert.equal(res.status, "empty");
      assert.equal(res.source, "supabase");
      assert.deepEqual(res.data, []);
    }
    assertReadOnlyAnon(stub);
  });

  it("error: query ล้มเหลว → error ไม่ใช่ empty และไม่มี demo", async () => {
    for (const table of ["classrooms", "students"]) {
      const { client } = setup(A, { failTables: new Set([table]) });
      const sums = await listRoomSummaries(client);
      assert.equal(sums.status, "error", table);
      assert.equal(sums.source, "supabase");
      assert.deepEqual(sums.data, []);
      assert.ok(!JSON.stringify(sums).includes("demo"));
    }
  });

  it("unauthenticated: ไม่มี session → ไม่ query ข้อมูลจริงและไม่เปิด demo", async () => {
    const { stub, client } = setup(null);
    const res = await listRoomSummaries(client);
    assert.equal(res.status, "unauthenticated");
    assert.equal(res.source, "supabase");
    assert.equal(res.userId, null);
    assert.deepEqual(res.data, []);
    assert.equal(stub.log.filter((e) => e.path.startsWith("/rest/v1/")).length, 0);
  });

  it("unauthenticated: token ใช้ไม่ได้ (401) → unauthenticated; auth server ล่ม → error", async () => {
    const ghost: StubUser = { id: "dddddddd-0000-4000-8000-000000000004", email: "x@test.local", token: "revoked" };
    const { client } = setup(ghost);
    assert.equal((await listRooms(client)).status, "unauthenticated");
    const { client: down } = setup(A, { failAuth: true });
    assert.equal((await listRooms(down)).status, "error");
  });

  it("unauthenticated: บัญชีที่หน้าคาดไว้ไม่ตรงกับ session (สลับบัญชี) → ไม่คืนข้อมูล", async () => {
    const { client } = setup(A);
    const res = await listRooms(client, { expectedUserId: B.id });
    assert.equal(res.status, "unauthenticated");
    assert.deepEqual(res.data, []);
  });

  it("forbidden: ขอห้องของบัญชีอื่น / ปนห้องตัวเอง / id ไม่ใช่ uuid → ไม่คืนรายชื่อนักเรียน", async () => {
    for (const ids of [[ROOM_B1], [ROOM_A1, ROOM_B1], ["demo-room-1"]]) {
      const { stub, client } = setup(A);
      const res = await listStudents(client, ids);
      assert.equal(res.status, "forbidden", ids.join());
      assert.deepEqual(res.data, []);
      assert.ok(res.deniedRoomIds?.length);
      assert.equal(stub.log.filter((e) => e.path === "/rest/v1/students").length, 0, "ห้ามโหลดนักเรียนเมื่อไม่มีสิทธิ์");
    }
  });

  it("ขอบเขตบัญชีไม่พึ่ง RLS: ปิด RLS จำลองแล้ว contract ยังไม่คืนข้อมูลครู B", async () => {
    const { client } = setup(A, { emulateRls: false });
    const sums = await listRoomSummaries(client);
    assert.deepEqual(sums.data.map((r) => r.id), [ROOM_A1, ROOM_A2]);
    const all = await listStudents(client, "all");
    assert.ok(all.data.every((s) => s.roomId !== ROOM_B1));
    const denied = await listStudents(client, [ROOM_B1]);
    assert.equal(denied.status, "forbidden");
  });

  it("summaries: นับนักเรียนจริงต่อห้อง; students เรียงตามเลขที่", async () => {
    const { client } = setup(A);
    const sums = await listRoomSummaries(client);
    assert.deepEqual(sums.data.map((r) => [r.id, r.studentCount]), [[ROOM_A1, 2], [ROOM_A2, 1]]);
    const one = await listStudents(client, [ROOM_A1]);
    assert.equal(one.status, "ready");
    assert.deepEqual(one.data.map((s) => s.number), [1, 2]);
  });

  it("demo explicit: แยก source=demo และฟังก์ชันจริงไม่เคยคืน demo", async () => {
    const demo = getExplicitDemoRoomSummaries();
    assert.equal(demo.source, "demo");
    assert.equal(demo.status, "ready");
    assert.ok(demo.data.every((r) => r.id.startsWith("demo-")));
    const { client } = setup(null);
    assert.notEqual((await listRoomSummaries(client)).source, "demo");
  });
});

describe("SYSTEM-2 B1 Reports ผ่าน Roster contract", () => {
  const attendanceQuery = (client: SupabaseClient) => ({
    getClassrooms: async () => ({ data: null, error: { message: "legacy path must not run" } }),
    getStudents: async () => ({ data: null, error: { message: "legacy path must not run" } }),
    getAttendance: async (roomIds: string[], studentIds: string[], from: string, to: string) => {
      const { data, error } = await client
        .from("attendance")
        .select("student_id, classroom_id, date, status")
        .in("classroom_id", roomIds)
        .in("student_id", studentIds)
        .gte("date", from)
        .lte("date", to);
      return { data, error };
    },
  });
  const load = (client: SupabaseClient, selectedClassId: string, expectedUserId?: string) =>
    processReportLoad({
      isDemo: false,
      roster: {
        listRooms: () => listRooms(client, { expectedUserId }),
        listStudents: (ids) => listStudents(client, ids, { expectedUserId }),
      },
      supabaseQuery: attendanceQuery(client),
      selectedClassId,
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
    });

  it("ชุดห้องและรหัสเดียวกับหน้าแรกเมื่อใช้ fixture เดียวกัน", async () => {
    const { client } = setup(A);
    const report = await load(client, "all", A.id);
    const home = await listRoomSummaries(setup(A).client, { expectedUserId: A.id });
    assert.deepEqual(report.classrooms.map((r) => r.id), home.data.map((r) => r.id));
    assert.deepEqual(report.classrooms.map((r) => r.roomName), home.data.map((r) => r.roomName));
    assert.equal(report.students.length, 3);
    assert.equal(report.attendance.length, 1);
    assert.equal(report.errorMessage, null);
    assert.equal(report.userId, A.id);
  });

  it("ห้องที่ไม่มีสิทธิ์ → forbidden ไม่มีรายชื่อนักเรียน/การเช็คชื่อ", async () => {
    const { client } = setup(A);
    const report = await load(client, ROOM_B1, A.id);
    assert.equal(report.accessState, "forbidden");
    assert.deepEqual(report.students, []);
    assert.deepEqual(report.attendance, []);
    assert.ok(!JSON.stringify(report).includes("ความลับครู B"));
  });

  it("ไม่มี session → unauthenticated, query ล้ม → error, ห้องว่าง → empty (ไม่มี demo ทุกกรณี)", async () => {
    const unauth = await load(setup(null).client, "all");
    assert.equal(unauth.accessState, "unauthenticated");
    assert.deepEqual(unauth.classrooms, []);
    const failed = await load(setup(A, { failTables: new Set(["classrooms"]) }).client, "all", A.id);
    assert.ok(failed.errorMessage);
    assert.deepEqual(failed.classrooms, []);
    const failedStudents = await load(setup(A, { failTables: new Set(["students"]) }).client, "all", A.id);
    assert.ok(failedStudents.errorMessage);
    assert.deepEqual(failedStudents.students, []);
    const empty = await load(setup(C).client, "all", C.id);
    assert.equal(empty.errorMessage, null);
    assert.deepEqual(empty.classrooms, []);
    for (const r of [unauth, failed, failedStudents, empty]) {
      assert.ok(!JSON.stringify(r).includes("demo-room"));
    }
  });
});

// ─── SYSTEM-2A: pagination ครบทุกหน้า + ลำดับ status/identity ────────────────
const ROOM_A3 = "a3a3a3a3-0000-4000-8000-0000000000a3";
const sid = (n: number) => `5${String(n).padStart(7, "0")}-0000-4000-8000-000000000000`;

/** A มี 3 ห้อง (ชื่อซ้ำ 2 ห้อง) นักเรียน 6 คน เลขที่ซ้ำข้ามห้อง; B มี 1 ห้อง; การเช็คชื่อของ A 7 แถว */
function pagedFixture(): StubData {
  const roomOf = (n: number) => (n <= 3 ? ROOM_A1 : n <= 5 ? ROOM_A2 : ROOM_A3);
  return {
    classrooms: [
      { id: ROOM_A3, room_name: "SYN-ห้องซ้ำ", subject_name: "SYN ซ้ำ-3", user_id: A.id },
      { id: ROOM_A1, room_name: "SYN-ห้องซ้ำ", subject_name: "SYN ซ้ำ-1", user_id: A.id },
      { id: ROOM_A2, room_name: "SYN-ม.2/2", subject_name: "SYN วิทย์", user_id: A.id },
      { id: ROOM_B1, room_name: "SYN-B-ห้องลับ", subject_name: "SYN ของครู B", user_id: B.id },
    ],
    students: [
      { id: sid(6), classroom_id: ROOM_A3, name: "SYN A3-1 (แถวท้ายห้อง)", number: 1, points: 1 },
      { id: sid(3), classroom_id: ROOM_A1, name: "SYN A1-3 (แถวท้ายสุด)", number: 3, points: 1 },
      { id: sid(1), classroom_id: ROOM_A1, name: "SYN A1-1", number: 1, points: 1 },
      { id: sid(5), classroom_id: ROOM_A2, name: "SYN A2-2", number: 2, points: 1 },
      { id: sid(2), classroom_id: ROOM_A1, name: "SYN A1-2", number: 2, points: 1 },
      { id: sid(4), classroom_id: ROOM_A2, name: "SYN A2-1", number: 1, points: 1 },
      { id: sid(9), classroom_id: ROOM_B1, name: "SYN ความลับครู B", number: 1, points: 9 },
    ],
    attendance: [
      ...[1, 2, 3, 4, 5, 6].map((n) => ({
        student_id: sid(n), classroom_id: roomOf(n), user_id: A.id, date: "2026-11-02", status: "present",
      })),
      { student_id: sid(1), classroom_id: ROOM_A1, user_id: A.id, date: "2026-11-03", status: "late" },
    ],
  };
}
const EXPECTED_ROOMS = [ROOM_A2, ROOM_A1, ROOM_A3]; // room_name แล้ว id
const EXPECTED_STUDENTS = [sid(1), sid(4), sid(6), sid(2), sid(5), sid(3)]; // number → classroom_id → id

function rosterReport(client: SupabaseClient, getAttendance: NonNullable<Parameters<typeof processReportLoad>[0]["supabaseQuery"]>["getAttendance"]) {
  return processReportLoad({
    isDemo: false,
    roster: {
      listRooms: () => listRooms(client, { expectedUserId: A.id }),
      listStudents: (ids) => listStudents(client, ids, { expectedUserId: A.id }),
    },
    supabaseQuery: { getAttendance },
    selectedClassId: "all",
    fromDate: "2026-11-01",
    toDate: "2026-11-30",
  });
}

describe("SYSTEM-2A Roster pagination (stub จำกัดแถวแบบ PostgREST db-max-rows)", () => {
  it("fixture control: stub ตัดผลตาม max-rows และ count=exact บอกจำนวนจริง", async () => {
    const { client } = setup(A, { maxRows: 2 }, pagedFixture());
    const { data, count } = await client.from("students").select("id", { count: "exact" });
    assert.equal(data?.length, 2, "คำขอเดียวต้องถูกตัดที่ 2 แถว");
    assert.equal(count, 6);
  });

  it("listRooms/listRoomSummaries: ห้องและจำนวนนักเรียนครบทุกหน้า ชื่อห้องซ้ำตัดสินด้วย id", async () => {
    const { client } = setup(A, { maxRows: 2 }, pagedFixture());
    const rooms = await listRooms(client);
    assert.deepEqual(rooms.data.map((r) => r.id), EXPECTED_ROOMS);
    const sums = await listRoomSummaries(client);
    assert.equal(sums.status, "ready");
    assert.deepEqual(sums.data.map((r) => [r.id, r.studentCount]), [[ROOM_A2, 2], [ROOM_A1, 3], [ROOM_A3, 1]]);
  });

  it("listStudents all: ครบ 6 คน ไม่ซ้ำ เรียง number→classroom_id→id รวมแถวท้าย; ไม่มีครู B", async () => {
    const { client } = setup(A, { maxRows: 2 }, pagedFixture());
    const res = await listStudents(client, "all");
    assert.equal(res.status, "ready");
    assert.deepEqual(res.data.map((s) => s.id), EXPECTED_STUDENTS);
    assert.ok(res.data.some((s) => s.name.includes("แถวท้ายสุด")));
    assert.ok(!res.data.some((s) => s.roomId === ROOM_B1));
  });

  it("ทุกหน้ายังมีตัวกรองเจ้าของ และใช้ anon key ของผู้ใช้เท่านั้น", async () => {
    const { stub, client } = setup(A, { maxRows: 1 }, pagedFixture());
    await listRoomSummaries(client);
    const roomPages = stub.log.filter((e) => e.path === "/rest/v1/classrooms");
    const studentPages = stub.log.filter((e) => e.path === "/rest/v1/students");
    assert.ok(roomPages.length >= 3 && studentPages.length >= 6, `pages rooms=${roomPages.length} students=${studentPages.length}`);
    for (const e of roomPages) assert.ok(decodeURIComponent(e.query).includes(`user_id=eq.${A.id}`), e.query);
    for (const e of studentPages) assert.ok(!decodeURIComponent(e.query).includes(ROOM_B1), e.query);
    assertReadOnlyAnon(stub);
  });

  it("หน้าถัดไปล้มเหลว → error ไม่คืนผลบางส่วน (ห้อง/นักเรียน)", async () => {
    for (const table of ["students", "classrooms"]) {
      const { client } = setup(A, { maxRows: 2, failWhen: (t, q) => t === table && /offset=[1-9]/.test(q) }, pagedFixture());
      const sums = await listRoomSummaries(client);
      assert.equal(sums.status, "error", table);
      assert.deepEqual(sums.data, []);
      const all = await listStudents(client, "all");
      assert.equal(all.status, "error", table);
      assert.deepEqual(all.data, []);
    }
  });

  it("รายงาน: รายชื่อครบและตรงกับจำนวนต่อห้องของหน้าแรก; การเช็คชื่อครบทุกหน้า", async () => {
    const home = await listRoomSummaries(setup(A, { maxRows: 2 }, pagedFixture()).client, { expectedUserId: A.id });
    const { client } = setup(A, { maxRows: 2 }, pagedFixture());
    const { fetchReportAttendance } = await import("../attendanceReportEngine");
    const report = await rosterReport(client, (roomIds, studentIds, from, to) =>
      fetchReportAttendance(client, roomIds, studentIds, from, to));
    assert.equal(report.errorMessage, null);
    assert.deepEqual(report.classrooms.map((r) => r.id), home.data.map((r) => r.id));
    for (const room of home.data) {
      assert.equal(report.students.filter((s) => s.classroomId === room.id).length, room.studentCount, room.id);
    }
    assert.deepEqual(report.students.map((s) => s.id), EXPECTED_STUDENTS);
    assert.equal(report.attendance.length, 7, "การเช็คชื่อต้องครบทุกหน้า");
  });

  it("รายงาน: การเช็คชื่อหน้าถัดไปล้มเหลว → error ไม่แสดงสถิติบางส่วน", async () => {
    const { client } = setup(A, { maxRows: 2, failWhen: (t, q) => t === "attendance" && /offset=[1-9]/.test(q) }, pagedFixture());
    const { fetchReportAttendance } = await import("../attendanceReportEngine");
    const report = await rosterReport(client, (roomIds, studentIds, from, to) =>
      fetchReportAttendance(client, roomIds, studentIds, from, to));
    assert.ok(report.errorMessage);
    assert.deepEqual(report.attendance, []);
  });
});

describe("SYSTEM-2A รายงาน: ประเมิน status ก่อน identity", () => {
  const room = { id: ROOM_A1, roomName: "SYN-ม.1/1", subjectName: "SYN" };
  const student = { id: sid(1), roomId: ROOM_A1, number: 1, name: "SYN A1-1", points: 0 };
  const run = (studentsResult: Awaited<ReturnType<typeof listStudents>>) =>
    processReportLoad({
      isDemo: false,
      roster: {
        listRooms: async () => ({ status: "ready", source: "supabase", userId: A.id, data: [room] }),
        listStudents: async () => studentsResult,
      },
      supabaseQuery: { getAttendance: async () => ({ data: [], error: null }) },
      selectedClassId: "all",
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
    });

  it("listStudents error (userId=null, auth server ล่ม) → error UI ไม่ใช่ session หาย", async () => {
    const r = await run({ status: "error", source: "supabase", userId: null, data: [], message: "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ" });
    assert.equal(r.accessState, "ok");
    assert.equal(r.errorMessage, "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ");
    assert.deepEqual(r.students, []);
  });

  it("session หายจริง → unauthenticated (เส้นทาง login)", async () => {
    const r = await run({ status: "unauthenticated", source: "supabase", userId: null, data: [], message: "ต้องเข้าสู่ระบบ" });
    assert.equal(r.accessState, "unauthenticated");
    assert.deepEqual(r.classrooms, []);
  });

  it("ready แต่เป็นของบัญชีอื่น → ปฏิเสธ ไม่คืนห้อง/รายชื่อ", async () => {
    const r = await run({ status: "ready", source: "supabase", userId: B.id, data: [student] });
    assert.equal(r.accessState, "unauthenticated");
    assert.deepEqual(r.students, []);
    assert.deepEqual(r.classrooms, []);
  });

  it("forbidden ของบัญชีเดียวกัน → forbidden; empty/forbidden ของบัญชีอื่น → ปฏิเสธ", async () => {
    const f = await run({ status: "forbidden", source: "supabase", userId: A.id, data: [], message: "ไม่มีสิทธิ์" });
    assert.equal(f.accessState, "forbidden");
    assert.deepEqual(f.students, []);
    const e = await run({ status: "empty", source: "supabase", userId: B.id, data: [] });
    assert.equal(e.accessState, "unauthenticated");
    const fb = await run({ status: "forbidden", source: "supabase", userId: B.id, data: [], message: "x" });
    assert.equal(fb.accessState, "unauthenticated");
  });

  it("contract จริง: auth server ล่มตอนโหลดรายชื่อ (หลังโหลดห้องแล้ว) → error ไม่ใช่ unauthenticated", async () => {
    const { client } = setup(A, { failAuthFromCall: 2 }, pagedFixture());
    const r = await rosterReport(client, async () => ({ data: [], error: null }));
    assert.equal(r.accessState, "ok");
    assert.ok(r.errorMessage);
    assert.deepEqual(r.students, []);
  });

  it("contract จริง: session หายตอนโหลดรายชื่อ / บัญชีเปลี่ยน / ขอห้องไม่มีสิทธิ์ → ถูกปฏิเสธ", async () => {
    const lost = await processReportLoad({
      isDemo: false,
      roster: {
        listRooms: () => listRooms(setup(A).client, { expectedUserId: A.id }),
        listStudents: (ids) => listStudents(setup(null).client, ids, { expectedUserId: A.id }),
      },
      supabaseQuery: { getAttendance: async () => ({ data: [], error: null }) },
      selectedClassId: "all", fromDate: "2026-11-01", toDate: "2026-11-30",
    });
    assert.equal(lost.accessState, "unauthenticated");
    const switched = await processReportLoad({
      isDemo: false,
      roster: {
        listRooms: () => listRooms(setup(A).client),
        listStudents: (ids) => listStudents(setup(B).client, ids),
      },
      supabaseQuery: { getAttendance: async () => ({ data: [], error: null }) },
      selectedClassId: "all", fromDate: "2026-11-01", toDate: "2026-11-30",
    });
    assert.equal(switched.accessState, "unauthenticated");
    assert.deepEqual(switched.students, []);
    const { client } = setup(A);
    const denied = await processReportLoad({
      isDemo: false,
      roster: { listRooms: () => listRooms(client), listStudents: (ids) => listStudents(client, ids) },
      supabaseQuery: { getAttendance: async () => ({ data: [], error: null }) },
      selectedClassId: ROOM_B1, fromDate: "2026-11-01", toDate: "2026-11-30",
    });
    assert.equal(denied.accessState, "forbidden");
    assert.deepEqual(denied.students, []);
  });
});
