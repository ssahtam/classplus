// SYSTEM-4 / B3: สถานะ "วันนี้" — พิสูจน์ว่าไม่มีตัวเลขที่ยืนยันไม่ได้ และแยกบัญชี
// Usage: npx tsx --test src/lib/today/today-status.test.ts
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
import { getExplicitDemoRoomSummaries, listRoomSummaries } from "@/lib/roster";
import { attendanceDateInThailand } from "@/lib/attendancePersistence";
import { countRoomsByAttendance, loadTodayAttendance, summarizeRoomAttendance, UNVERIFIED_TASK_SOURCES } from "./today-status";
import { getNavItem } from "@/lib/navigation/registry";

const STUB_URL = "http://127.0.0.1:54397";
const COOKIE_NAME = "sb-127-auth-token";
const NOW = new Date("2026-11-06T03:00:00Z"); // 10:00 เวลาไทย
const TODAY = attendanceDateInThailand(NOW);

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000041", email: "a4@test.local", token: "token-a4" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000042", email: "b4@test.local", token: "token-b4" };
const C: StubUser = { id: "cccccccc-0000-4000-8000-000000000043", email: "c4@test.local", token: "token-c4" };
const A_FULL = "a1000000-0000-4000-8000-0000000000a1";
const A_PART = "a2000000-0000-4000-8000-0000000000a2";
const A_NONE = "a3000000-0000-4000-8000-0000000000a3";
const A_EMPTY = "a4000000-0000-4000-8000-0000000000a4";
const B_ROOM = "b1000000-0000-4000-8000-0000000000b1";
const sid = (n: number) => `5${String(n).padStart(7, "0")}-0000-4000-8000-000000000000`;

function fixture(): StubData {
  return {
    classrooms: [
      { id: A_FULL, room_name: "SYN-ครบ", subject_name: "SYN", user_id: A.id },
      { id: A_PART, room_name: "SYN-บางส่วน", subject_name: "SYN", user_id: A.id },
      { id: A_NONE, room_name: "SYN-ไม่พบ", subject_name: "SYN", user_id: A.id },
      { id: A_EMPTY, room_name: "SYN-ว่าง", subject_name: "SYN", user_id: A.id },
      { id: B_ROOM, room_name: "SYN-B", subject_name: "SYN", user_id: B.id },
    ],
    students: [
      { id: sid(1), classroom_id: A_FULL, name: "s1", number: 1, points: 0 },
      { id: sid(2), classroom_id: A_FULL, name: "s2", number: 2, points: 0 },
      { id: sid(3), classroom_id: A_PART, name: "s3", number: 1, points: 0 },
      { id: sid(4), classroom_id: A_PART, name: "s4", number: 2, points: 0 },
      { id: sid(5), classroom_id: A_NONE, name: "s5", number: 1, points: 0 },
      { id: sid(9), classroom_id: B_ROOM, name: "b9", number: 1, points: 0 },
    ],
    attendance: [
      { student_id: sid(1), classroom_id: A_FULL, user_id: A.id, date: TODAY, status: "present" },
      { student_id: sid(2), classroom_id: A_FULL, user_id: A.id, date: TODAY, status: "late" },
      { student_id: sid(3), classroom_id: A_PART, user_id: A.id, date: TODAY, status: "absent" },
      // เมื่อวาน: ไม่นับเป็นวันนี้
      { student_id: sid(5), classroom_id: A_NONE, user_id: A.id, date: "2026-11-05", status: "present" },
      { student_id: sid(9), classroom_id: B_ROOM, user_id: B.id, date: TODAY, status: "present" },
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

describe("summarizeRoomAttendance (pure)", () => {
  const rooms = [{ id: "r", studentCount: 2 }];
  const students = [{ id: "s1", roomId: "r" }, { id: "s2", roomId: "r" }];
  it("no rows → none-found (not 'not checked', not 0 complete)", () => {
    assert.deepEqual(summarizeRoomAttendance(rooms, students, [], "2026-11-06").r, { kind: "none-found", total: 2 });
  });
  it("some rows → partial, never complete", () => {
    const r = summarizeRoomAttendance(rooms, students, [{ student_id: "s1", classroom_id: "r", date: "2026-11-06", status: "present" }], "2026-11-06").r;
    assert.deepEqual(r, { kind: "partial", recorded: 1, total: 2 });
  });
  it("every current student has a row → complete with counts", () => {
    const r = summarizeRoomAttendance(rooms, students, [
      { student_id: "s1", classroom_id: "r", date: "2026-11-06", status: "present" },
      { student_id: "s2", classroom_id: "r", date: "2026-11-06", status: "leave" },
    ], "2026-11-06").r;
    assert.equal(r.kind, "complete");
    assert.deepEqual(r.kind === "complete" && r.counts, { present: 1, absent: 0, leave: 1, late: 0 });
  });
  it("rows of other rooms / unknown students / other days are ignored or rejected", () => {
    const r = summarizeRoomAttendance(rooms, students, [
      { student_id: "x", classroom_id: "r", date: "2026-11-06", status: "present" },
      { student_id: "s1", classroom_id: "other", date: "2026-11-06", status: "present" },
    ], "2026-11-06").r;
    assert.equal(r.kind, "none-found");
    const bad = summarizeRoomAttendance(rooms, students, [{ student_id: "s1", classroom_id: "r", date: "2026-11-05", status: "present" }], "2026-11-06").r;
    assert.equal(bad.kind, "unknown", "a row for another date in today's result is not trusted");
    const badStatus = summarizeRoomAttendance(rooms, students, [{ student_id: "s1", classroom_id: "r", date: "2026-11-06", status: "maybe" }], "2026-11-06").r;
    assert.equal(badStatus.kind, "unknown");
  });
  it("roster count drift → unknown; empty room → no-students", () => {
    assert.equal(summarizeRoomAttendance([{ id: "r", studentCount: 3 }], students, [], "2026-11-06").r.kind, "unknown");
    assert.deepEqual(summarizeRoomAttendance([{ id: "e", studentCount: 0 }], [], [], "2026-11-06").e, { kind: "no-students" });
  });
});

describe("loadTodayAttendance (stub Supabase, RLS emulated)", () => {
  it("A: per-room states from today's Thai date, B's rows never counted", async () => {
    const { client } = setup(A);
    const roster = await listRoomSummaries(client);
    const res = await loadTodayAttendance(client, roster, NOW);
    assert.equal(res.status, "ready");
    if (res.status !== "ready") return;
    assert.equal(res.date, "2026-11-06");
    assert.deepEqual(Object.keys(res.rooms).sort(), [A_FULL, A_PART, A_NONE, A_EMPTY].sort());
    assert.equal(res.rooms[A_FULL].kind, "complete");
    assert.deepEqual(res.rooms[A_PART], { kind: "partial", recorded: 1, total: 2 });
    assert.deepEqual(res.rooms[A_NONE], { kind: "none-found", total: 1 });
    assert.deepEqual(res.rooms[A_EMPTY], { kind: "no-students" });
    assert.ok(!(B_ROOM in res.rooms));
    assert.deepEqual(countRoomsByAttendance(res.rooms), { complete: 1, partial: 1, noneFound: 1, unknown: 0, noStudents: 1 });
  });

  it("B sees only its own room", async () => {
    const { client } = setup(B);
    const res = await loadTodayAttendance(client, await listRoomSummaries(client), NOW);
    assert.equal(res.status, "ready");
    if (res.status === "ready") assert.deepEqual(Object.keys(res.rooms), [B_ROOM]);
  });

  it("empty account → ready with no rooms (no demo rooms)", async () => {
    const { client } = setup(C);
    const roster = await listRoomSummaries(client);
    assert.equal(roster.status, "empty");
    const res = await loadTodayAttendance(client, roster, NOW);
    assert.deepEqual(res, { status: "ready", date: "2026-11-06", rooms: {} });
  });

  it("attendance query error → error, never none-found/0", async () => {
    const { client } = setup(A, { failTables: new Set(["attendance"]) });
    const res = await loadTodayAttendance(client, await listRoomSummaries(client), NOW);
    assert.equal(res.status, "error");
  });

  it("attendance truncated by db-max-rows → still complete via paging", async () => {
    const { client } = setup(A, { maxRows: 1 });
    const res = await loadTodayAttendance(client, await listRoomSummaries(client), NOW);
    assert.equal(res.status, "ready");
    if (res.status === "ready") assert.equal(res.rooms[A_FULL].kind, "complete");
  });

  it("roster error / no session / demo → not ready (unknown), never counts", async () => {
    const err = setup(A, { failTables: new Set(["classrooms"]) });
    const rosterErr = await listRoomSummaries(err.client);
    assert.equal(rosterErr.status, "error");
    assert.equal((await loadTodayAttendance(err.client, rosterErr, NOW)).status, "unknown");
    const anon = setup(null);
    const rosterAnon = await listRoomSummaries(anon.client);
    assert.equal((await loadTodayAttendance(anon.client, rosterAnon, NOW)).status, "unknown");
    const demo = await loadTodayAttendance(anon.client, getExplicitDemoRoomSummaries(), NOW);
    assert.equal(demo.status, "unknown");
  });

  it("read-only: no writes to Supabase", async () => {
    const { client, stub } = setup(A);
    await loadTodayAttendance(client, await listRoomSummaries(client), NOW);
    assert.equal(stub.writes.length, 0);
  });
});

describe("unverified to-do sources", () => {
  it("leave and assignments are shown as unverifiable with registry destinations", () => {
    assert.deepEqual(UNVERIFIED_TASK_SOURCES.map((t) => t.id), ["leave", "assignments"]);
    for (const t of UNVERIFIED_TASK_SOURCES) {
      assert.ok(getNavItem(t.navId).href.startsWith("/dashboard/"));
      assert.ok(t.reason.length > 10);
    }
  });
});
