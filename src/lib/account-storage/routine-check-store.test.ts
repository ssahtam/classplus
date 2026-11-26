// Usage: npx tsx --test src/lib/account-storage/routine-check-store.test.ts
// SYSTEM-8 / R2: store เช็คชื่อ/กิจวัตรแยกบัญชี + ห้อง + วันที่ไทย และข้อมูลเก่า legacy-unverified (ข้อมูลสังเคราะห์ ไม่มี Supabase จริง)
// SYSTEM-8A: สิทธิ์ห้องมาจาก listStudents จริงผ่าน Supabase stub ในเครื่อง (ไม่มี network) — ไม่ใช้ผล roster ที่สร้างเอง
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { accountKey, type StorageLike } from "./account-storage";
import { LEGACY_JOURNAL_NAME } from "./legacy-import-journal";
import {
  ROUTINE_STORE_NAMES,
  loadCheckDay,
  loadCheckDays,
  loadDayView,
  loadRoutineActivities,
  routineActivityActions,
  routineCheckActions,
  updateRoutineActivities,
  verifyRoomAccess,
  type RoomAccess,
} from "./routine-check-store";
import { LEGACY_ROUTINE_PREFIXES, importLegacyRoutineDays, scanLegacyRoutineData } from "./legacy-routine-checks";
import { summarizePresence, summarizeRoutine, type CheckDay } from "@/lib/routine-check/domain";
import type { RosterResult, RosterStudent } from "@/lib/roster/types";
import { listStudents } from "@/lib/roster/roster";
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

const A = "aaaaaaaa-0000-4000-8000-000000000801";
const B = "bbbbbbbb-0000-4000-8000-000000000802";
const ROOM1 = "11111111-1111-4111-8111-000000000801";
const ROOM2 = "22222222-2222-4222-8222-000000000802";
const ROOM_B = "33333333-3333-4333-8333-000000000803";
const UA: StubUser = { id: A, email: "sys8-a@test.local", token: "token-sys8-a" };
const UB: StubUser = { id: B, email: "sys8-b@test.local", token: "token-sys8-b" };
const st = (n: number) => `00000000-0000-4000-8000-0000000008${String(n).padStart(2, "0")}`;
const MON = "2026-11-09";
const NOW = new Date("2026-11-09T01:00:00.000Z");

type Fault = StorageLike & { data: Map<string, string>; failSetAt: number | null; sets: number; failKey: ((k: string) => boolean) | null; stuck: boolean; reads: string[] };
function store(seed: Record<string, string> = {}): Fault {
  const s: Fault = {
    data: new Map(Object.entries(seed)),
    failSetAt: null,
    sets: 0,
    failKey: null,
    stuck: false,
    reads: [],
    getItem: (k) => {
      s.reads.push(k);
      return s.data.has(k) ? s.data.get(k)! : null;
    },
    setItem: (k, v) => {
      if (s.stuck) throw new Error("QuotaExceededError");
      s.sets += 1;
      if ((s.failSetAt !== null && s.sets === s.failSetAt) || s.failKey?.(k)) throw new Error("QuotaExceededError");
      s.data.set(k, v);
    },
    removeItem: (k) => {
      if (s.stuck) throw new Error("blocked");
      s.data.delete(k);
    },
    key: (i) => [...s.data.keys()][i] ?? null,
    get length() {
      return s.data.size;
    },
  };
  return s;
}

/** ห้อง ROOM1/ROOM2 ของ A, ROOM_B ของ B · นักเรียนตาม placement */
function stubData(placement: Array<[string, number[]]>): StubData {
  return {
    classrooms: [
      { id: ROOM1, room_name: "SYN-1", subject_name: "SYN", user_id: A },
      { id: ROOM2, room_name: "SYN-2", subject_name: "SYN", user_id: A },
      { id: ROOM_B, room_name: "SYN-B", subject_name: "SYN", user_id: B },
    ],
    students: placement.flatMap(([room, ids]) => ids.map((n, i) => ({ id: st(n), classroom_id: room, name: `SYN ${n}`, number: i + 1, points: 0 }))),
    attendance: [],
  };
}
const STUB_URL = "http://127.0.0.1:54398";
/** listStudents ของจริงผ่าน Supabase stub (ไม่มี network ออกนอกเครื่อง) */
async function rosterOf(user: StubUser | null, requested: string[] | "all", data: StubData, options: StubOptions = {}) {
  const stub = createSupabaseRosterStub([UA, UB], data, options);
  const cookies = user ? [{ name: "sb-127-auth-token", value: stubSessionCookieValue(user) }] : [];
  const client = createServerClient(STUB_URL, STUB_ANON_KEY, {
    cookies: { getAll: () => cookies, setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  return listStudents(client, requested, { expectedUserId: user?.id ?? null });
}
async function verified(user: StubUser, roomId: string, ids: number[]) {
  return verifyRoomAccess({ userId: user.id, roomId, roster: await rosterOf(user, [roomId], stubData([[roomId, ids]])), now: NOW });
}

/** RoomAccess ที่ตรวจผ่าน listStudents จริง เตรียมไว้ก่อนเทสต์ (เทสต์ใช้แบบ sync) */
const ACCESS = new Map<string, RoomAccess>();
const accKey = (u: string, room: string, ids: number[]) => `${u}|${room}|${ids.join(",")}`;
const NEEDED: Array<[StubUser, string, number[]]> = [
  [UA, ROOM1, [1, 2, 3, 4]],
  [UA, ROOM1, [1, 3, 4]],
  [UA, ROOM1, [1]],
  [UA, ROOM1, [1, 2]],
  [UA, ROOM2, [1, 2, 3, 4]],
  [UB, ROOM_B, [1, 2, 3, 4]],
];
before(async () => {
  for (const [u, room, ids] of NEEDED) {
    const r = await verified(u, room, ids);
    if (!r.ok) throw new Error(`setup access ${u.id} ${room}: ${r.message}`);
    ACCESS.set(accKey(u.id, room, ids), r.value);
  }
});
function access(userId: string, roomId: string, ids = [1, 2, 3, 4]): RoomAccess {
  const a = ACCESS.get(accKey(userId, roomId, ids));
  if (!a) throw new Error(`access not prepared: ${userId} ${roomId} ${ids}`);
  return a;
}
function must<T>(r: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}
const dayKey = (u: string, room: string, date: string) => accountKey(u, ROUTINE_STORE_NAMES.day(room, date))!;
const classAct = (acc: RoomAccess, s: Fault) => must(loadRoutineActivities(acc, s, NOW)).activities.find((a) => a.id === "default:class")!;

/** เช็คเข้าเรียน: s1 มา, s2 ขาด แล้วยืนยัน */
function checkClass(acc: RoomAccess, s: Fault, date = MON) {
  const a = classAct(acc, s);
  const started = must(routineCheckActions.startRound(acc, date, a, s, NOW));
  const roundId = started.day.rounds.at(-1)!.id;
  must(routineCheckActions.setMarks(acc, date, roundId, [{ studentId: st(1), mark: { status: "present" } }, { studentId: st(2), mark: { status: "absent" } }], s, NOW));
  return { roundId, day: must(routineCheckActions.confirm(acc, date, roundId, s, NOW)).day };
}

test("verifyRoomAccess: ไม่มีตัวตน/บัญชีไม่ตรง/forbidden/error/ไม่ได้ล็อกอิน/demo = ปฏิเสธ; ห้องที่ตรวจแล้วใช้ได้", async () => {
  const data = stubData([[ROOM1, [1, 2]]]);
  const good = await rosterOf(UA, [ROOM1], data);
  assert.ok(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: good }).ok);
  assert.equal(verifyRoomAccess({ userId: null, roomId: ROOM1, roster: good }).ok, false);
  assert.equal(verifyRoomAccess({ userId: "not-a-uuid", roomId: ROOM1, roster: good }).ok, false);
  assert.equal(verifyRoomAccess({ userId: B, roomId: ROOM1, roster: good }).ok, false, "roster of another account");
  assert.equal(verifyRoomAccess({ userId: A, roomId: "demo-1", roster: good }).ok, false, "room id from URL/demo");
  const forbidden = await rosterOf(UB, [ROOM1], data);
  assert.equal(forbidden.status, "forbidden");
  assert.equal(verifyRoomAccess({ userId: B, roomId: ROOM1, roster: forbidden }).ok, false);
  const failed = await rosterOf(UA, [ROOM1], data, { failTables: new Set(["students"]) });
  assert.equal(failed.status, "error");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: failed }).ok, false);
  const anon = await rosterOf(null, [ROOM1], data);
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: anon }).ok, false);
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: { ...good, source: "demo" } }).ok, false, "demo data never real");
  const s = store();
  const forged = { userId: A, roomId: ROOM1, studentIds: [st(1)], verifiedAt: "", __verified: false } as unknown as RoomAccess;
  assert.equal(loadCheckDay(forged, MON, s).ok, false, "access must come from verifyRoomAccess");
  assert.equal(s.sets, 0);
});

test("8A scope ห้อง: ผลว่างของห้องหนึ่งใช้กับห้องอื่นไม่ได้; คำขอ [] / all ที่ไม่ครอบห้องนั้นใช้ไม่ได้; ห้องว่างจริงที่ตรวจแล้วใช้ได้", async () => {
  const emptyRoom2 = await rosterOf(UA, [ROOM2], stubData([]));
  assert.equal(emptyRoom2.status, "empty");
  const ok2 = verifyRoomAccess({ userId: A, roomId: ROOM2, roster: emptyRoom2 });
  assert.ok(ok2.ok && ok2.value.studentIds.length === 0, "verified empty room works");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: emptyRoom2 }).ok, false, "empty ROOM2 result cannot open ROOM1");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM_B, roster: emptyRoom2 }).ok, false, "empty result cannot open B's room");
  const none = await rosterOf(UA, [], stubData([[ROOM1, [1]]]));
  assert.equal(none.status, "empty");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: none }).ok, false, "request [] verified no room");
  const allEmpty = await rosterOf(UA, "all", stubData([[ROOM_B, [7]]]));
  assert.equal(allEmpty.status, "empty");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM_B, roster: allEmpty }).ok, false, "'all' of A never covers B's room");
  const all = await rosterOf(UA, "all", stubData([[ROOM1, [1, 2]], [ROOM2, [5]]]));
  const viaAll = verifyRoomAccess({ userId: A, roomId: ROOM1, roster: all });
  assert.deepEqual(viaAll.ok && [...viaAll.value.studentIds].sort(), [st(1), st(2)].sort(), "'all' covering an owned room: only that room's students");
});

test("8A หลักฐาน scope มาจาก listStudents เท่านั้น: ผลที่สร้างเอง/คัดลอก = ปฏิเสธ; แก้ data ภายหลังไม่เพิ่มนักเรียน", async () => {
  const real = await rosterOf(UA, [ROOM1], stubData([[ROOM1, [1]]]));
  const handBuilt: RosterResult<RosterStudent> = { status: "empty", source: "supabase", userId: A, data: [] };
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: handBuilt }).ok, false, "hand-built empty result");
  const handReady: RosterResult<RosterStudent> = { status: "ready", source: "supabase", userId: A, data: [{ id: st(1), roomId: ROOM1, number: 1, name: "x", points: 0 }] };
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: handReady }).ok, false, "hand-built ready result");
  assert.equal(verifyRoomAccess({ userId: A, roomId: ROOM1, roster: { ...real } }).ok, false, "copied result loses provenance");
  real.data.push({ id: st(9), roomId: ROOM1, number: 9, name: "SYN injected", points: 0 });
  const acc = verifyRoomAccess({ userId: A, roomId: ROOM1, roster: real });
  assert.deepEqual(acc.ok && [...acc.value.studentIds], [st(1)], "students come from the verified fetch, not mutable data");
});

test("บันทึก → เปิดกลับ → สรุปตรงเดิม; ยังไม่ตั้งกิจกรรม = ค่าเริ่มต้นที่ยังไม่เขียน; วันที่ผิด = error", () => {
  const s = store();
  const acc = access(A, ROOM1);
  const acts = must(loadRoutineActivities(acc, s, NOW));
  assert.equal(acts.isDefault, true);
  assert.equal(s.sets, 0, "defaults are not written on read");
  const { day } = checkClass(acc, s);
  const before = summarizePresence(day, "attendance");
  const reopened = must(loadCheckDay(acc, MON, s));
  assert.deepEqual(reopened, day);
  assert.deepEqual(summarizePresence(reopened, "attendance"), before);
  assert.deepEqual([before.counts.present, before.counts.absent, before.counts.unchecked, before.total], [1, 1, 2, 4]);
  assert.equal(loadCheckDay(acc, "2026-02-30", s).ok, false);
  const view = must(loadDayView(acc, MON, s));
  assert.equal(view.activitiesAreDefault, true);
  assert.equal(view.activities.find((e) => e.activity.id === "default:class")?.rounds.length, 1);
});

test("แยกบัญชี A/B และห้อง: ห้อง/บัญชีอื่นไม่เห็นและไม่ถูกแตะ", () => {
  const s = store();
  checkClass(access(A, ROOM1), s);
  const aRaw = s.data.get(dayKey(A, ROOM1, MON));
  assert.ok(aRaw);
  const b = access(B, ROOM_B);
  assert.deepEqual(must(loadCheckDay(b, MON, s)).rounds, [], "B's own room starts empty");
  assert.deepEqual(must(loadCheckDay(access(A, ROOM2), MON, s)).rounds, [], "other room of A is separate");
  checkClass(b, s);
  assert.equal(s.data.get(dayKey(A, ROOM1, MON)), aRaw, "B's write does not touch A");
  must(routineActivityActions.rename(b, "default:class", "SYN เข้าห้อง", s, NOW));
  assert.equal(must(loadRoutineActivities(access(A, ROOM1), s, NOW)).isDefault, true, "B's activities are separate");
});

test("นักเรียนนอก roster ที่ตรวจแล้วบันทึกไม่ได้ (รวมผลที่ฝังมาจาก mutate); ผลเดิมของคนที่ย้ายออกคงอยู่และแก้ล้างได้", () => {
  const s = store();
  const acc = access(A, ROOM1, [1, 2, 3, 4]);
  const { roundId } = checkClass(acc, s);
  const smaller = access(A, ROOM1, [1, 3, 4]); // st(2) ย้ายออก
  const kept = must(loadCheckDay(smaller, MON, s));
  assert.equal(kept.rounds[0].marks[st(2)].status, "absent", "old mark of moved student kept");
  const r = routineCheckActions.setMarks(smaller, MON, roundId, [{ studentId: st(2), mark: { status: "present" } }], s, NOW);
  assert.equal(r.ok, false, "cannot record a student outside the verified roster");
  assert.equal(routineCheckActions.setMarks(smaller, MON, roundId, [{ studentId: st(9), mark: { status: "present" } }], s, NOW).ok, false);
  assert.ok(routineCheckActions.setMarks(smaller, MON, roundId, [{ studentId: st(2), mark: null }], s, NOW).ok, "clearing is allowed");
  const h = must(loadCheckDay(smaller, MON, s)).rounds[0].history.at(-1)!;
  assert.deepEqual([h.action, h.by, h.before?.status], ["clear", A, "absent"]);
});

test("บันทึกล้ม → error จริง ข้อมูลเดิมคงอยู่ ลองใหม่ได้; ข้อมูลเสีย → error ไม่เขียนทับ; storage ใช้ไม่ได้ → error", () => {
  const s = store();
  const acc = access(A, ROOM1);
  const { roundId } = checkClass(acc, s);
  const raw = s.data.get(dayKey(A, ROOM1, MON));
  s.failSetAt = s.sets + 1;
  const failed = routineCheckActions.setMarks(acc, MON, roundId, [{ studentId: st(3), mark: { status: "present" } }], s, NOW);
  assert.equal(!failed.ok && failed.code, "write-failed");
  assert.equal(s.data.get(dayKey(A, ROOM1, MON)), raw, "stored day unchanged");
  s.failSetAt = null;
  assert.ok(routineCheckActions.setMarks(acc, MON, roundId, [{ studentId: st(3), mark: { status: "present" } }], s, NOW).ok, "retry works");
  assert.equal(must(loadCheckDay(acc, MON, s)).rounds[0].marks[st(3)].status, "present");

  s.data.set(dayKey(A, ROOM1, MON), "{bad");
  assert.equal(loadCheckDay(acc, MON, s).ok, false);
  assert.equal(routineCheckActions.setMarks(acc, MON, roundId, [{ studentId: st(4), mark: { status: "present" } }], s, NOW).ok, false);
  assert.equal(s.data.get(dayKey(A, ROOM1, MON)), "{bad", "corrupt record not overwritten");
  const tampered: CheckDay = { ...JSON.parse(raw!), roomId: ROOM2 };
  s.data.set(dayKey(A, ROOM1, MON), JSON.stringify(tampered));
  assert.equal(loadCheckDay(acc, MON, s).ok, false, "day stored under the wrong room = corrupt");
  assert.equal(loadCheckDay(acc, MON, null).ok, false, "no storage");
  const range = loadCheckDays(acc, "2026-11-08", "2026-11-10", s);
  assert.equal(range.ok, false, "range read fails as a whole, no partial report");
});

test("ไม่มีกิจกรรมวันนี้ / หลายรอบ / คัดลอกข้ามวัน ผ่าน store: ต้องยืนยันใหม่และสรุปไม่ซ้ำคน", () => {
  const s = store();
  const acc = access(A, ROOM1);
  checkClass(acc, s);
  must(routineCheckActions.setDayOff(acc, MON, "default:milk", "SYN นมไม่มา", s, NOW));
  const milk = must(loadRoutineActivities(acc, s, NOW)).activities.find((a) => a.id === "default:milk")!;
  assert.equal(summarizeRoutine(must(loadCheckDay(acc, MON, s)), milk).status, "no-activity");
  const second = must(routineCheckActions.startRound(acc, MON, classAct(acc, s), s, NOW)).day.rounds.at(-1)!;
  must(routineCheckActions.bulkFill(acc, MON, second.id, { status: "present" }, s, NOW));
  must(routineCheckActions.confirm(acc, MON, second.id, s, NOW));
  const sum = summarizePresence(must(loadCheckDay(acc, MON, s)), "attendance");
  assert.equal(sum.counts.present, 4, "distinct across rounds");
  assert.equal(must(loadDayView(acc, MON, s)).conflicts.some((c) => c.type === "rounds-disagree" && c.studentId === st(2)), true);
  const TUE = "2026-11-10";
  const copied = must(routineCheckActions.copyAsDraft(acc, { date: MON, roundId: "default:class#1" }, TUE, classAct(acc, s), s, NOW)).day;
  assert.equal(copied.rounds[0].state, "draft");
  assert.equal(summarizePresence(copied, "attendance").counts.present, 0, "copied is not confirmed");
  assert.deepEqual(must(loadCheckDay(acc, MON, s)).rounds.length, 2, "source day untouched");
});

test("กิจกรรม: เพิ่ม/เปลี่ยนชื่อ/ซ่อน/เรียง/วันใช้ บันทึกได้; ลบหรือเปลี่ยนชนิดไม่ได้; ประวัติยังเปิดได้", () => {
  const s = store();
  const acc = access(A, ROOM1);
  const added = must(routineActivityActions.add(acc, { name: "ออมทรัพย์", kind: "routine", weekdays: [1] }, s, NOW));
  const save = added.find((a) => a.kind === "routine" && a.names[0].name === "ออมทรัพย์")!;
  const r = must(routineCheckActions.startRound(acc, MON, save, s, NOW)).day.rounds[0];
  must(routineCheckActions.setMarks(acc, MON, r.id, [{ studentId: st(1), mark: { status: "done" } }], s, NOW));
  must(routineActivityActions.rename(acc, save.id, "ออมเงิน", s, new Date("2026-11-20T01:00:00Z")));
  must(routineActivityActions.setHidden(acc, save.id, true, s, NOW));
  must(routineActivityActions.setWeekdays(acc, save.id, [1, 3], s, NOW));
  const view = must(loadDayView(acc, MON, s));
  const entry = view.activities.find((e) => e.activity.id === save.id)!;
  assert.deepEqual([entry.status, entry.name], ["hidden", "ออมทรัพย์"]);
  const acts = must(loadRoutineActivities(acc, s, NOW)).activities;
  assert.equal(updateRoutineActivities(acc, (l) => ({ ok: true, value: l.filter((a) => a.id !== save.id) }), s, NOW).ok, false, "no delete");
  assert.equal(updateRoutineActivities(acc, (l) => ({ ok: true, value: l.map((a) => (a.id === save.id ? { ...a, kind: "attendance" as const } : a)) }), s, NOW).ok, false, "no kind change");
  assert.equal(acts.length, 6);
});

test("review shows original lunch and assembly alongside absences and refuses an outdated preview", () => {
  const key = `classroom_routines_${ROOM1}_${MON}`;
  const s = store({
    [key]: JSON.stringify({ [st(1)]: { lunch: true, milk: true } }),
    [`classroom_attendance_${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: "absent" }),
    [`classroom_assessments_${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: { assembly: "present" }, [st(9)]: { assembly: "late" } }),
  });
  const acc = access(A, ROOM1);
  const [preview] = must(scanLegacyRoutineData(s, acc, [MON]));
  assert.equal(preview.rows[0].attendance?.status, "absent");
  assert.equal(preview.rows[0].lunch, true);
  assert.equal(preview.rows[0].assembly, "present");
  assert.equal(preview.outsideRoster, 1);
  s.setItem(key, JSON.stringify({ [st(1)]: { lunch: false, milk: true } }));
  assert.equal(importLegacyRoutineDays(s, acc, [MON], NOW, preview).ok, false);
  assert.deepEqual(must(loadCheckDay(acc, MON, s)).rounds, []);
  const [updated] = must(scanLegacyRoutineData(s, acc, [MON]));
  must(importLegacyRoutineDays(s, acc, [MON], NOW, updated));
  assert.deepEqual(must(loadCheckDay(acc, MON, s)).rounds.map(r => [r.activityId, r.state]), [["default:class", "draft"], ["default:milk", "draft"]]);
});

test("review must be reopened when a teacher records that activity before importing", () => {
  const s = store({ [`classroom_attendance_${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: "absent" }) });
  const acc = access(A, ROOM1);
  const [reviewed] = must(scanLegacyRoutineData(s, acc, [MON]));
  checkClass(acc, s, MON);
  const before = must(loadCheckDay(acc, MON, s));
  assert.equal(importLegacyRoutineDays(s, acc, [MON], NOW, reviewed).ok, false);
  assert.deepEqual(must(loadCheckDay(acc, MON, s)), before);
});

test("Legacy: ดูตัวอย่างไม่เขียน · นำเข้าเฉพาะที่เลือกเป็นร่าง legacy-unverified (ไม่ยืนยัน ไม่เอาเวลา/มื้อกลางวัน) · ต้นฉบับไม่เปลี่ยน · ซ้ำไม่ได้ · ไม่ทับผลที่มี · นอก roster ข้าม · B ไม่ได้รับ", () => {
  const seed: Record<string, string> = {
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: "present", [st(2)]: "late", [st(3)]: "absent", [st(9)]: "present" }),
    [`${LEGACY_ROUTINE_PREFIXES.routines}${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: { milk: true, teeth: false, lunch: true }, [st(3)]: { milk: false, teeth: false, lunch: false } }),
    [`${LEGACY_ROUTINE_PREFIXES.times}${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: "07:45", [st(2)]: "08:15" }),
    [`${LEGACY_ROUTINE_PREFIXES.remarks}${ROOM1}_${MON}`]: JSON.stringify({ [st(3)]: "SYN ป่วย" }),
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM1}_2026-11-10`]: JSON.stringify({ [st(1)]: "absent" }),
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM2}_${MON}`]: JSON.stringify({ [st(1)]: "absent" }),
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM1}_2026-11-11`]: "{bad",
  };
  const s = store(seed);
  const acc = access(A, ROOM1);
  checkClass(acc, s, "2026-11-10"); // บัญชีมีผลเข้าเรียนวันอังคารแล้ว
  const setsBefore = s.sets;
  const scan = must(scanLegacyRoutineData(s, acc));
  assert.equal(s.sets, setsBefore, "preview writes nothing");
  const byDate = Object.fromEntries(scan.map((d) => [d.date, d]));
  assert.deepEqual(Object.keys(byDate).sort(), [MON, "2026-11-10", "2026-11-11"], "only this room");
  assert.equal(byDate[MON].status, "importable");
  assert.deepEqual(byDate[MON].counts, { attendance: 3, milk: 2, teeth: 2 });
  assert.equal(byDate[MON].outsideRoster, 1);
  assert.deepEqual(byDate[MON].ignored, { times: true, lunch: true });
  assert.equal(byDate["2026-11-10"].status, "conflict", "account already has class results that day");
  assert.equal(byDate["2026-11-11"].status, "unreadable");
  assert.deepEqual(must(loadCheckDay(acc, MON, s)).rounds, [], "nothing is account data before confirm");

  const res = must(importLegacyRoutineDays(s, acc, [MON, "2026-11-10", "2026-11-11"], NOW));
  assert.deepEqual(res, { imported: [MON], skipped: ["2026-11-10", "2026-11-11"] });
  const day = must(loadCheckDay(acc, MON, s));
  assert.deepEqual(day.rounds.map((r) => [r.activityId, r.state, r.origin.kind, r.roster.kind]), [
    ["default:class", "draft", "legacy-unverified", "unknown"],
    ["default:milk", "draft", "legacy-unverified", "unknown"],
    ["default:teeth", "draft", "legacy-unverified", "unknown"],
  ]);
  const cls = day.rounds[0];
  assert.deepEqual(cls.marks[st(2)], { status: "present", late: true, source: "legacy-unverified" }, "no imported time");
  assert.equal(cls.marks[st(3)].note, "SYN ป่วย");
  assert.equal(cls.marks[st(9)], undefined, "outside roster skipped");
  assert.equal(day.rounds.some((r) => r.activityId === "default:lunch"), false, "lunch was derived, not imported");
  const sum = summarizePresence(day, "attendance");
  assert.deepEqual([sum.counts.present, sum.rounds.draft], [0, 1], "legacy never counts as confirmed");
  for (const [k, v] of Object.entries(seed)) assert.equal(s.data.get(k), v, `${k} untouched`);
  assert.equal(must(scanLegacyRoutineData(s, acc)).find((d) => d.date === MON)?.status, "already-imported");
  assert.deepEqual(must(importLegacyRoutineDays(s, acc, [MON], NOW)).imported, [], "no duplicate import");
  assert.equal(s.data.has(dayKey(B, ROOM1, MON)), false, "B gets nothing");

  // ครูยืนยันเองภายหลัง: ยังไม่อ้างรายชื่อย้อนหลัง
  const confirmed = must(routineCheckActions.confirm(acc, MON, "default:class#1", s, NOW)).day;
  assert.equal(confirmed.rounds[0].roster.kind, "unknown");
  assert.equal(summarizePresence(confirmed, "attendance").total, null);
});

test("Legacy: เขียนล้มกลางทาง → ย้อนทั้งหมด ไม่มีข้อมูลครึ่งทาง; journal ค้าง → ผู้อ่านกู้ก่อน; กู้ไม่ได้ → ไม่แสดงข้อมูล; ลองใหม่สำเร็จ", () => {
  const TUE = "2026-11-10";
  const seed: Record<string, string> = {
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM1}_${MON}`]: JSON.stringify({ [st(1)]: "present" }),
    [`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM1}_${TUE}`]: JSON.stringify({ [st(2)]: "absent" }),
  };
  const s = store(seed);
  const acc = access(A, ROOM1);
  const tueKey = dayKey(A, ROOM1, TUE);
  s.failKey = (k) => k === tueKey; // วันที่สองเขียนไม่ได้
  const failed = importLegacyRoutineDays(s, acc, [MON, TUE], NOW);
  assert.equal(failed.ok, false);
  assert.equal(s.data.has(dayKey(A, ROOM1, MON)), false, "first day rolled back");
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), false, "journal cleared after rollback");
  assert.equal(must(scanLegacyRoutineData(s, acc)).every((d) => d.status === "importable"), true, "not marked imported");

  // จำลองเครื่องดับระหว่างนำเข้า (ก่อนย้อนกลับ): วันแรกถูกเขียนเป็นค่าที่ไม่ตรง hash ของ journal + journal ค้าง
  s.failKey = null;
  s.data.set(dayKey(A, ROOM1, MON), JSON.stringify({ v: 1, roomId: ROOM1, date: MON, rounds: [], dayOff: {}, reviewed: {} }));
  const journal = { v: 1, startedAt: NOW.toISOString(), logName: ROUTINE_STORE_NAMES.legacyImports(ROOM1), fingerprints: ["x"], keys: [{ name: ROUTINE_STORE_NAMES.day(ROOM1, MON), prior: null, wrote: "zz" }], assignmentList: null };
  s.data.set(accountKey(A, LEGACY_JOURNAL_NAME)!, JSON.stringify(journal));
  s.stuck = true; // กู้ไม่ได้
  assert.equal(loadCheckDay(acc, MON, s).ok, false, "half-written state is not shown");
  s.stuck = false;
  const recovered = loadCheckDay(acc, MON, s);
  assert.equal(recovered.ok, false, "value differs from journal hash → recovery refuses to guess");
  s.data.delete(dayKey(A, ROOM1, MON));
  assert.ok(loadCheckDay(acc, MON, s).ok, "after restoring, the reader recovers first");
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), false);
  assert.deepEqual(must(importLegacyRoutineDays(s, acc, [MON, TUE], NOW)).imported, [MON, TUE], "retry succeeds");
  for (const [k, v] of Object.entries(seed)) assert.equal(s.data.get(k), v);
});

test("8A เพิ่มนักเรียนเข้าห้องหลังยืนยันรอบ (ผ่าน store): บันทึกได้และนับในยอด ไม่ถูกตัดเงียบ", () => {
  const s = store();
  const one = access(A, ROOM1, [1]);
  const a = classAct(one, s);
  const roundId = must(routineCheckActions.startRound(one, MON, a, s, NOW)).day.rounds[0].id;
  must(routineCheckActions.setMarks(one, MON, roundId, [{ studentId: st(1), mark: { status: "present" } }], s, NOW));
  must(routineCheckActions.confirm(one, MON, roundId, s, NOW));
  const two = access(A, ROOM1, [1, 2]);
  const later = new Date("2026-11-09T03:00:00.000Z");
  must(routineCheckActions.setMarks(two, MON, roundId, [{ studentId: st(2), mark: { status: "present" } }], s, later));
  const sum = summarizePresence(must(loadCheckDay(two, MON, s)), "attendance");
  assert.deepEqual(
    { present: sum.counts.present, total: sum.total, notInRoster: sum.notInRoster, incomplete: sum.incomplete },
    { present: 2, total: 2, notInRoster: [], incomplete: false }
  );
});

test("8A timestamp เสียใน storage → corrupt ไม่ crash และไม่เขียนทับ (store → summary)", () => {
  const s = store();
  const acc = access(A, ROOM1);
  const { roundId } = checkClass(acc, s);
  const key = dayKey(A, ROOM1, MON);
  for (const tamper of [
    (d: any) => (d.rounds[0].roster.capturedAt = "invalid-date"),
    (d: any) => (d.rounds[0].createdAt = "not-a-time"),
    (d: any) => (d.rounds[0].history[0].at = "nope"),
    (d: any) => (d.rounds[0].confirmedAt = null),
    (d: any) => (d.rounds[0].id = "default:class#7"),
  ]) {
    const good = s.data.get(key)!;
    const bad = JSON.parse(good);
    tamper(bad);
    const raw = JSON.stringify(bad);
    s.data.set(key, raw);
    const day = loadCheckDay(acc, MON, s);
    assert.equal(!day.ok && day.code, "corrupt");
    assert.doesNotThrow(() => loadDayView(acc, MON, s));
    assert.equal(loadDayView(acc, MON, s).ok, false);
    assert.equal(routineCheckActions.setMarks(acc, MON, roundId, [{ studentId: st(3), mark: { status: "present" } }], s, NOW).ok, false);
    assert.equal(s.data.get(key), raw, "corrupt record not overwritten");
    s.data.set(key, good);
  }
  assert.ok(loadCheckDay(acc, MON, s).ok);
});
