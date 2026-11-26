// Usage: npx tsx --test src/lib/account-storage/routine-report.test.ts
// SYSTEM-10 / R5: อ่านรายงานจาก store — วันใดเสียต้องไม่คืนยอดครบปลอม (Supabase stub ในเครื่อง ไม่มี network)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountKey, type StorageLike } from "./account-storage";
import { ROUTINE_STORE_NAMES, loadRoutineActivities, routineCheckActions, verifyRoomAccess } from "./routine-check-store";
import { loadRoutineReport } from "./routine-report";
import { listStudents } from "@/lib/roster/roster";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "../../../scripts/fixtures/supabase-roster-stub";

const U: StubUser = { id: "aaaaaaaa-0000-4000-8000-000000001001", email: "r10@test.local", token: "token-r10" };
const ROOM = "11111111-1111-4111-8111-000000001001";
const S1 = "00000000-0000-4000-8000-000000001011";

function memory(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k), key: (i) => [...data.keys()][i] ?? null, get length() { return data.size; } };
}

test("รายงาน: บันทึก → อ่านรายงานตรง · วันหนึ่งในช่วงเสีย = error ทั้งรายงาน ไม่มียอดบางส่วน", async () => {
  const stub = createSupabaseRosterStub([U], {
    classrooms: [{ id: ROOM, room_name: "SYN", subject_name: "SYN", user_id: U.id }],
    students: [{ id: S1, classroom_id: ROOM, name: "SYN 1", number: 1, points: 0 }],
    attendance: [],
  });
  const client = createServerClient("http://127.0.0.1:54397", STUB_ANON_KEY, {
    cookies: { getAll: () => [{ name: "sb-127-auth-token", value: stubSessionCookieValue(U) }], setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  const acc = verifyRoomAccess({ userId: U.id, roomId: ROOM, roster: await listStudents(client, [ROOM], { expectedUserId: U.id }) });
  assert.ok(acc.ok);
  const access = acc.value;
  const s = memory();
  const cls = loadRoutineActivities(access, s).ok ? (loadRoutineActivities(access, s) as { value: { activities: Array<{ id: string }> } }).value.activities.find((a) => a.id === "default:class")! : null!;
  for (const date of ["2026-11-09", "2026-11-10"]) {
    const started = routineCheckActions.startRound(access, date, cls as never, s);
    assert.ok(started.ok);
    assert.ok(routineCheckActions.setMarks(access, date, "default:class#1", [{ studentId: S1, mark: { status: "present" } }], s).ok);
    assert.ok(routineCheckActions.confirm(access, date, "default:class#1", s).ok);
  }
  const good = loadRoutineReport(access, { from: "2026-11-01", to: "2026-11-30" }, {}, s);
  assert.ok(good.ok);
  const t = good.ok ? good.value.activities.find((a) => a.activityId === "default:class")! : null!;
  assert.deepEqual([t.personDays.present, t.days.confirmed, t.days["no-record"]], [2, 2, 28]);
  s.data.set(accountKey(U.id, ROUTINE_STORE_NAMES.day(ROOM, "2026-11-10"))!, JSON.stringify({ v: 1, roomId: ROOM, date: "2026-11-10", rounds: [{ id: "x" }], dayOff: {}, reviewed: {} }));
  const bad = loadRoutineReport(access, { from: "2026-11-01", to: "2026-11-30" }, {}, s);
  assert.equal(bad.ok, false, "no partial totals");
  assert.match(!bad.ok ? bad.message : "", /2026-11-10/, "names the bad day");
});
