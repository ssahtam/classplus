// SYSTEM-5 / B4: บริบทห้องที่เลือก — URL ก่อนค่าที่จำ, ตรวจกับ roster ของบัญชี, ไม่มีห้องแทน, วันไทย
// Usage: npx tsx --test src/lib/room-context/active-room.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createSupabaseRosterStub,
  stubSessionCookieValue,
  STUB_ANON_KEY,
  type StubUser,
} from "../../../scripts/fixtures/supabase-roster-stub";
import { listRooms, type RosterResult } from "@/lib/roster";
import { attendanceDateInThailand } from "@/lib/attendancePersistence";
import {
  ACTIVE_ROOM_STORAGE_KEY,
  describeRoomSelection,
  readRoomCandidate,
  resolveRoomSelection,
  roomScopedHref,
  thaiToday,
} from "./active-room";
import { accountKey } from "@/lib/account-storage/account-storage";
import { STORE_NAMES } from "@/lib/account-storage/teacher-work-store";

// B5A: ค่าที่จำอยู่ในส่วนของบัญชี (room.active.v1) — คีย์ global เดิมไม่ถูกอ่าน
const U = "aaaaaaaa-0000-4000-8000-00000000000a";
const storage = (value: string | null, owner = U) => ({
  getItem: (k: string) =>
    k === accountKey(owner, STORE_NAMES.activeRoom) && value ? JSON.stringify({ id: value }) : k === ACTIVE_ROOM_STORAGE_KEY ? "legacy-global" : null,
});
const ready = (ids: string[]): RosterResult<{ id: string; roomName: string; subjectName: string }> => ({
  status: "ready",
  source: "supabase",
  userId: "u",
  data: ids.map((id) => ({ id, roomName: `R-${id}`, subjectName: "S" })),
});

describe("readRoomCandidate", () => {
  it("URL ?room= wins over the stored room", () => {
    assert.deepEqual(readRoomCandidate("?room=url-1", storage("stored-1"), ["room"], U), { id: "url-1", source: "url" });
  });
  it("falls back to the stored room, then null", () => {
    assert.deepEqual(readRoomCandidate("", storage("stored-1"), ["room"], U), { id: "stored-1", source: "storage" });
    assert.equal(readRoomCandidate("", storage(null), ["room"], U), null);
    assert.equal(readRoomCandidate("?room=", storage(null), ["room"], U), null);
  });
  it("legacy keys are read after room, before storage", () => {
    assert.deepEqual(readRoomCandidate("?classId=old-1", storage("s"), ["room", "classId"], U), { id: "old-1", source: "url" });
    assert.deepEqual(readRoomCandidate("?classId=old-1&room=new-1", storage("s"), ["room", "classId"], U), { id: "new-1", source: "url" });
  });
  it("blocked storage does not throw", () => {
    const throwing = { getItem: () => { throw new Error("blocked"); } };
    assert.equal(readRoomCandidate("", throwing, ["room"], U), null);
  });
  it("B5A: stored room belongs to the account — another account / no identity / legacy global key are not read", () => {
    assert.equal(readRoomCandidate("", storage("a-room", U), ["room"], "bbbbbbbb-0000-4000-8000-00000000000b"), null);
    assert.equal(readRoomCandidate("", storage("a-room", U), ["room"], null), null);
    assert.equal(readRoomCandidate("", storage(null, U), ["room"], U), null, "legacy classroom_active_class_id ignored");
  });
});

describe("resolveRoomSelection", () => {
  it("loading / unauthenticated / error are distinct and carry no rooms", () => {
    assert.deepEqual(resolveRoomSelection(null, null), { status: "loading" });
    assert.equal(resolveRoomSelection({ status: "unauthenticated", source: "supabase", userId: null, data: [] }, null).status, "unauthenticated");
    const err = resolveRoomSelection({ status: "error", source: "supabase", userId: "u", data: [], message: "x" }, { id: "a", source: "url" });
    assert.equal(err.status, "error", "a requested room never turns an error into a selection");
  });
  it("owned room from URL or storage is selected with its source", () => {
    const sel = resolveRoomSelection(ready(["a", "b"]), { id: "b", source: "storage" });
    assert.equal(sel.status, "selected");
    if (sel.status === "selected") {
      assert.equal(sel.room.id, "b");
      assert.equal(sel.source, "storage");
    }
  });
  it("room not in the account → forbidden, never another room", () => {
    for (const source of ["url", "storage"] as const) {
      const sel = resolveRoomSelection(ready(["a", "b"]), { id: "room-of-B", source });
      assert.equal(sel.status, "forbidden");
      assert.ok(!("room" in sel));
      if (sel.status === "forbidden") assert.equal(sel.candidate.source, source);
    }
    // บัญชีว่าง + ลิงก์ห้องอื่น ก็ forbidden (ไม่ใช่ empty ที่ดูเหมือนปกติ)
    const emptyAccount: RosterResult<{ id: string }> = { status: "empty", source: "supabase", userId: "u", data: [] };
    assert.equal(resolveRoomSelection(emptyAccount, { id: "x", source: "url" }).status, "forbidden");
    assert.equal(resolveRoomSelection(emptyAccount, null).status, "empty");
  });
  it("no candidate → unselected (caller decides; nothing is opened silently)", () => {
    assert.equal(resolveRoomSelection(ready(["a"]), null).status, "unselected");
  });
  it("messages explain the state without numbers or substitutes", () => {
    const f = resolveRoomSelection(ready(["a"]), { id: "z", source: "url" });
    assert.match(describeRoomSelection(f) ?? "", /ไม่อยู่ในบัญชีนี้/);
    assert.equal(describeRoomSelection(resolveRoomSelection(ready(["a"]), { id: "a", source: "url" })), null);
  });
});

describe("roomScopedHref", () => {
  it("adds ?room= and keeps other query", () => {
    assert.equal(roomScopedHref("/dashboard/gradebook", "abc"), "/dashboard/gradebook?room=abc");
    assert.equal(roomScopedHref("/dashboard/reports?tab=x", "abc"), "/dashboard/reports?tab=x&room=abc");
  });
  it("no room / demo room → plain link", () => {
    assert.equal(roomScopedHref("/dashboard/assignments", null), "/dashboard/assignments");
    assert.equal(roomScopedHref("/dashboard/assignments", "demo-room-1"), "/dashboard/assignments");
  });
});

describe("thaiToday (Asia/Bangkok, independent of device time zone)", () => {
  it("matches the server attendance date at day boundaries", () => {
    const instants = [
      "2026-11-05T16:59:59Z", // 23:59:59 ไทย 5 พ.ย.
      "2026-11-05T17:00:00Z", // 00:00 ไทย 6 พ.ย. (เครื่องที่ UTC/อเมริกา ยังเป็น 5 พ.ย.)
      "2026-11-05T18:30:00Z",
      "2026-12-31T17:00:00Z", // ข้ามปี
      "2028-02-28T17:00:00Z", // 29 ก.พ. ปีอธิกสุรทิน
    ];
    for (const iso of instants) assert.equal(thaiToday(new Date(iso)), attendanceDateInThailand(new Date(iso)), iso);
    assert.equal(thaiToday(new Date("2026-11-05T16:59:59Z")), "2026-11-05");
    assert.equal(thaiToday(new Date("2026-11-05T17:00:00Z")), "2026-11-06");
    assert.equal(thaiToday(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
    assert.equal(thaiToday(new Date("2028-02-28T17:00:00Z")), "2028-02-29");
  });
  it("differs from a device-local date in another zone (the bug B4 removes)", () => {
    const at = new Date("2026-11-05T18:30:00Z");
    const losAngeles = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(at);
    assert.equal(losAngeles, "2026-11-05");
    assert.equal(thaiToday(at), "2026-11-06");
  });
});

describe("ownership check against the real contract (stub Supabase, RLS emulated)", () => {
  const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000000061", email: "a6@test.local", token: "token-a6" };
  const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-000000000062", email: "b6@test.local", token: "token-b6" };
  const ROOM_A = "a6000000-0000-4000-8000-0000000006a1";
  const ROOM_B = "b6000000-0000-4000-8000-0000000006b1";
  const stub = createSupabaseRosterStub([A, B], {
    classrooms: [
      { id: ROOM_A, room_name: "SYN-A", subject_name: "S", user_id: A.id },
      { id: ROOM_B, room_name: "SYN-B", subject_name: "S", user_id: B.id },
    ],
    students: [],
    attendance: [],
  });
  const clientFor = (user: StubUser) =>
    createServerClient("http://127.0.0.1:54395", STUB_ANON_KEY, {
      cookies: { getAll: () => [{ name: "sb-127-auth-token", value: stubSessionCookieValue(user) }], setAll: () => {} },
      global: { fetch: stub.fetch },
    }) as unknown as SupabaseClient;

  it("A asking for B's room (URL or stale storage) is forbidden; A's own room is selected", async () => {
    const roster = await listRooms(clientFor(A), { expectedUserId: A.id });
    assert.equal(resolveRoomSelection(roster, { id: ROOM_B, source: "url" }).status, "forbidden");
    assert.equal(resolveRoomSelection(roster, { id: ROOM_B, source: "storage" }).status, "forbidden");
    assert.equal(resolveRoomSelection(roster, { id: ROOM_A, source: "url" }).status, "selected");
  });
  it("roster for the wrong expected account is not usable (switch A→B mid-load)", async () => {
    const roster = await listRooms(clientFor(B), { expectedUserId: A.id });
    assert.equal(roster.status, "unauthenticated");
    assert.equal(resolveRoomSelection(roster, { id: ROOM_B, source: "url" }).status, "unauthenticated");
    assert.equal(stub.writes.length, 0);
  });
});
