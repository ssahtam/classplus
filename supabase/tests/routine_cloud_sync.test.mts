// Usage: npx tsx --test supabase/tests/routine_cloud_sync.test.mts
// SYSTEM-13 integration (SIMULATED transport, not Hosted): the real sync engine + real cloud adapter + real store actions
// against the REAL migration on PGlite. Only the HTTP boundary is replaced: `rpc()` runs the SQL function as the signed-in
// user and can inject network loss, timeout-after-commit, held replies and malformed responses.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "../../scripts/fixtures/supabase-roster-stub";
import { listStudents } from "../../src/lib/roster/roster";
import { loadCheckDay, loadDayView, loadRoutineActivities, routineActivityActions, routineCheckActions, verifyRoomAccess, writeCheckDayDoc, type RoomAccess } from "../../src/lib/account-storage/routine-check-store";
import { loadRoutineReport } from "../../src/lib/account-storage/routine-report";
import type { StorageLike } from "../../src/lib/account-storage/account-storage";
import { isCheckDay, type CheckDay, type RoutineActivity } from "../../src/lib/routine-check/domain";
import { createRoutineCloudAdapter, classifyRpcError, type RpcClient } from "../../src/lib/routine-check/cloud/adapter";
import { contentHash, createRoutineSyncEngine, type SyncTarget } from "../../src/lib/routine-check/cloud/engine";
import { memoryLock } from "../../src/lib/routine-check/cloud/lock";
import { routineCloudConfigFrom } from "../../src/lib/routine-check/cloud/config";
import { A, B, setupDb } from "./pglite-harness";

const ROOM_A = "a0000000-0000-4000-8000-0000000000d1";
const ROOM_B = "b0000000-0000-4000-8000-0000000000d2";
const st = (n: number) => `${String(n).padStart(8, "0")}-cccc-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const D = "2026-11-09"; // Monday
let h: Awaited<ReturnType<typeof setupDb>>;
let accA: RoomAccess;
let accB: RoomAccess;
const must = <T,>(r: { ok: true; value: T } | { ok: false; message: string }): T => {
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

function memStorage(): StorageLike & { data: Map<string, string>; failWrites: (k: string) => boolean } {
  const data = new Map<string, string>();
  const s = {
    data,
    failWrites: ((): boolean => false) as (k: string) => boolean,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (s.failWrites(k)) throw new Error("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return s;
}

type Fault = { before?: "network"; after?: "network"; hold?: Promise<void>; respond?: { data: unknown; error: null; status: number } };
/** the HTTP boundary: runs the real SQL function as `who()`; faults are consumed per call */
function transport(who: () => typeof A | typeof B | null) {
  const faults: Array<(fn: string) => Fault | undefined> = [];
  const calls: string[] = [];
  const client: RpcClient = {
    rpc: async (fn, args) => {
      calls.push(fn);
      const f = faults.length ? faults[0](fn) : undefined;
      if (f) faults.shift();
      if (f?.before === "network") throw new TypeError("Failed to fetch");
      if (f?.respond) return f.respond;
      const names = Object.keys(args);
      const sql = `select public.${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
      const values = names.map((k) => (typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
      let data: unknown = null;
      let error: { code?: string; message?: string } | null = null;
      try {
        const user = who();
        const r = await h.as(user ?? "expired", () => h.db.query<{ r: unknown }>(sql, values));
        data = r.rows[0].r;
      } catch (e) {
        const code = (e as { code?: string }).code;
        error = { code, message: (e as Error).message };
      }
      if (f?.hold) await f.hold;
      if (f?.after === "network") throw new TypeError("Failed to fetch"); // committed, reply lost
      const status = !error ? 200 : error.code === "PT409" ? 409 : error.code === "42501" || error.code === "28000" ? 403 : 400;
      return { data, error, status };
    },
  };
  return { client, faults, calls };
}

function device(account: typeof A | typeof B, opts: { storage?: ReturnType<typeof memStorage>; lock?: ReturnType<typeof memoryLock>; session?: { user: typeof A | typeof B | null } } = {}) {
  const storage = opts.storage ?? memStorage();
  const session = opts.session ?? { user: account };
  const t = transport(() => session.user);
  const engine = createRoutineSyncEngine(account, {
    storage,
    adapter: createRoutineCloudAdapter(t.client),
    verifySession: async () => session.user,
    withLock: opts.lock ?? memoryLock(),
    newId: randomUUID,
  });
  return { storage, session, engine, t };
}
const day = (s: StorageLike, a = accA, d = D) => must(loadCheckDay(a, d, s));
const status = (dev: ReturnType<typeof device>, t: SyncTarget, a = accA) => {
  const r = dev.engine.stateOf(a, t);
  if ("error" in r) throw new Error(r.error);
  return r.status;
};
const T: SyncTarget = { kind: "day", date: D };
const cls = (s: StorageLike, a = accA) => must(loadRoutineActivities(a, s)).activities.find((x) => x.id === "default:class")!;
async function serverRow(date = D, room = ROOM_A) {
  const r = await h.db.query<{ version: number; doc: CheckDay }>("select version, doc from public.routine_check_days where classroom_id = $1 and check_date = $2", [room, date]);
  return r.rows[0] ?? null;
}
const ledger = async (date = D) => (await h.db.query<{ n: number }>("select count(*)::int n from public.routine_sync_ledger where classroom_id = $1 and check_date = $2", [ROOM_A, date])).rows[0].n;

before(async () => {
  h = await setupDb(
    `insert into public.classrooms (id, room_name, subject_name, user_id) values ('${ROOM_A}', 'SYN-SYNC-A', 'ประจำชั้น', '${A}'), ('${ROOM_B}', 'SYN-SYNC-B', 'ประจำชั้น', '${B}');`
  );
  const users: StubUser[] = [
    { id: A, email: "a@test.local", token: "token-a-13" },
    { id: B, email: "b@test.local", token: "token-b-13" },
  ];
  const stub = createSupabaseRosterStub(users, {
    classrooms: [
      { id: ROOM_A, room_name: "SYN-SYNC-A", subject_name: "ประจำชั้น", user_id: A },
      { id: ROOM_B, room_name: "SYN-SYNC-B", subject_name: "ประจำชั้น", user_id: B },
    ],
    students: [
      ...[1, 2, 3].map((n) => ({ id: st(n), classroom_id: ROOM_A, name: `SYN ${n}`, number: n, points: 0 })),
      { id: st(9), classroom_id: ROOM_B, name: "SYN B", number: 1, points: 0 },
    ],
    attendance: [],
  });
  const roster = async (u: StubUser, room: string) => {
    const client = createServerClient("http://127.0.0.1:54396", STUB_ANON_KEY, {
      cookies: { getAll: () => [{ name: "sb-127-auth-token", value: stubSessionCookieValue(u) }], setAll: () => {} },
      global: { fetch: stub.fetch },
    }) as unknown as SupabaseClient;
    return must(verifyRoomAccess({ userId: u.id, roomId: room, roster: await listStudents(client, [room], { expectedUserId: u.id }) }));
  };
  accA = await roster(users[0], ROOM_A);
  accB = await roster(users[1], ROOM_B);
});

test("config: cloud only for the staging ref with its own URL; production / other / unset = local-only", () => {
  assert.equal(routineCloudConfigFrom({ ref: "txiessghglusnvjsgnpo", supabaseUrl: "https://txiessghglusnvjsgnpo.supabase.co" }).enabled, true);
  assert.equal(routineCloudConfigFrom({}).enabled, false);
  assert.equal(routineCloudConfigFrom({ ref: "fqqnmkklhfmosefqzszi", supabaseUrl: "https://fqqnmkklhfmosefqzszi.supabase.co" }).enabled, false);
  assert.equal(routineCloudConfigFrom({ ref: "txiessghglusnvjsgnpo", supabaseUrl: "https://fqqnmkklhfmosefqzszi.supabase.co" }).enabled, false);
  assert.equal(routineCloudConfigFrom({ ref: "abcdefghijklmnopqrst", supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co" }).enabled, false);
});

test("create/edit/confirm/clear + activities → synced; a second browser opens the same data; Today/report read it", async () => {
  const d1 = device(A);
  assert.equal(d1.engine.enroll(accA).ok, true);
  must(routineActivityActions.add(accA, { name: "ออมทรัพย์", kind: "routine", weekdays: [1, 3] }, d1.storage));
  const r = must(routineCheckActions.startRound(accA, D, cls(d1.storage), d1.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D, r.id, [{ studentId: st(1), mark: { status: "present" } }, { studentId: st(2), mark: { status: "absent" } }, { studentId: st(3), mark: { status: "leave", leaveType: "sick" } }], d1.storage));
  must(routineCheckActions.confirm(accA, D, r.id, d1.storage));
  must(routineCheckActions.setMarks(accA, D, r.id, [{ studentId: st(3), mark: null }], d1.storage)); // intentional clear after confirm (history)
  assert.equal(status(d1, T), "pending");
  const f = await d1.engine.flush(accA);
  assert.deepEqual([f.sent, f.stopped], [2, null]);
  assert.equal(status(d1, T), "synced");
  assert.equal(status(d1, { kind: "activities" }), "synced");
  const row = await serverRow();
  assert.equal(row.version, 1);
  assert.deepEqual(row.doc, JSON.parse(JSON.stringify(day(d1.storage))));
  // second browser of the same teacher: empty storage → pull
  const d2 = device(A);
  const p = await d2.engine.pull(accA, "2026-11-01", "2026-11-30");
  assert.ok(p.ok && p.written.includes(D) && p.written.includes("activities"), JSON.stringify(p));
  assert.deepEqual(day(d2.storage), day(d1.storage));
  assert.equal(day(d2.storage).rounds[0].marks[st(3)], undefined, "the clear survives the trip");
  assert.ok(must(loadRoutineActivities(accA, d2.storage)).activities.some((a) => a.names[0].name === "ออมทรัพย์"));
  assert.equal(status(d2, T), "synced");
  const view = must(loadDayView(accA, D, d2.storage));
  assert.equal(view.day.rounds.length, 1);
  const rep = must(loadRoutineReport(accA, { from: D, to: D }, {}, d2.storage));
  assert.ok(JSON.stringify(rep).includes("default:class"));
});

test("offline → 'reload' (new engine, same storage) → still pending with the same mutation → online → synced once", async () => {
  const D2 = "2026-11-10";
  const dev = device(A);
  dev.engine.enroll(accA);
  const r = must(routineCheckActions.startRound(accA, D2, cls(dev.storage), dev.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D2, r.id, [{ studentId: st(1), mark: { status: "present" } }], dev.storage));
  dev.t.faults.push(() => ({ before: "network" }));
  const off = await dev.engine.flush(accA, { maxSends: 1 });
  assert.equal(off.stopped, null);
  assert.equal(status(dev, { kind: "day", date: D2 }), "failed", "offline shows failed (retryable), never synced");
  const metaKey = [...dev.storage.data.keys()].find((k) => k.endsWith(`:day:${D2}`))!;
  const mid1 = JSON.parse(dev.storage.data.get(metaKey)!).inflight.mutationId;
  // reload: a fresh engine over the same storage
  const again = createRoutineSyncEngine(A, { storage: dev.storage, adapter: createRoutineCloudAdapter(dev.t.client), verifySession: async () => A, withLock: memoryLock(), newId: randomUUID });
  assert.equal((again.stateOf(accA, { kind: "day", date: D2 }) as { status: string }).status, "failed");
  const on = await again.flush(accA);
  assert.equal(on.sent, 1);
  assert.equal((again.stateOf(accA, { kind: "day", date: D2 }) as { status: string }).status, "synced");
  const sentMid = (await h.db.query<{ m: string }>("select mutation_id::text m from public.routine_sync_ledger where check_date = $1", [D2])).rows.map((x) => x.m);
  assert.deepEqual(sentMid, [mid1], "the queued mutation id was reused, one ledger row");
});

test("timeout after the server committed → retry the same mutation → duplicate, no extra version or ledger row", async () => {
  const D3 = "2026-11-11";
  const dev = device(A);
  dev.engine.enroll(accA);
  const r = must(routineCheckActions.startRound(accA, D3, cls(dev.storage), dev.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D3, r.id, [{ studentId: st(2), mark: { status: "present" } }], dev.storage));
  dev.t.faults.push(() => ({ after: "network" }));
  await dev.engine.flush(accA, { maxSends: 1 });
  assert.equal((await serverRow(D3)).version, 1, "server did commit");
  assert.equal(status(dev, { kind: "day", date: D3 }), "failed");
  await dev.engine.flush(accA);
  assert.equal(status(dev, { kind: "day", date: D3 }), "synced");
  assert.equal((await serverRow(D3)).version, 1);
  assert.equal(await ledger(D3), 1);
});

test("edit while the request is held → the old reply does not mark the latest content synced; next flush sends it", async () => {
  const D4 = "2026-11-12";
  const dev = device(A);
  dev.engine.enroll(accA);
  const r = must(routineCheckActions.startRound(accA, D4, cls(dev.storage), dev.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D4, r.id, [{ studentId: st(1), mark: { status: "present" } }], dev.storage));
  let release!: () => void;
  dev.t.faults.push(() => ({ hold: new Promise<void>((res) => (release = res)) }));
  const pending = dev.engine.flush(accA, { maxSends: 1 });
  await new Promise((r2) => setTimeout(r2, 20));
  must(routineCheckActions.setMarks(accA, D4, r.id, [{ studentId: st(2), mark: { status: "absent" } }], dev.storage)); // teacher keeps working
  release();
  await pending;
  assert.equal(status(dev, { kind: "day", date: D4 }), "pending", "latest edit not claimed as synced");
  await dev.engine.flush(accA);
  assert.equal(status(dev, { kind: "day", date: D4 }), "synced");
  const row = await serverRow(D4);
  assert.equal(row.version, 2);
  assert.equal(row.doc.rounds[0].marks[st(2)].status, "absent");
});

test("two sessions edit the same day → conflict keeps both copies; use-cloud keeps a backup and can be undone; keep-local obeys the server history rule", async () => {
  const D5 = "2026-11-13";
  const s1 = device(A);
  const s2 = device(A);
  s1.engine.enroll(accA);
  s2.engine.enroll(accA);
  const r = must(routineCheckActions.startRound(accA, D5, cls(s1.storage), s1.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D5, r.id, [{ studentId: st(1), mark: { status: "present" } }], s1.storage));
  must(routineCheckActions.confirm(accA, D5, r.id, s1.storage));
  await s1.engine.flush(accA);
  assert.ok((await s2.engine.pull(accA, D5, D5)).ok);
  // both edit the confirmed round from v1
  must(routineCheckActions.setMarks(accA, D5, r.id, [{ studentId: st(2), mark: { status: "absent" } }], s1.storage));
  must(routineCheckActions.setMarks(accA, D5, r.id, [{ studentId: st(3), mark: { status: "absent" } }], s2.storage));
  await s1.engine.flush(accA);
  await s2.engine.flush(accA);
  assert.equal(status(s2, { kind: "day", date: D5 }), "conflict", "no silent overwrite");
  const st2 = s2.engine.stateOf(accA, { kind: "day", date: D5 });
  assert.ok(!("error" in st2) && (st2.conflict?.server as CheckDay).rounds[0].marks[st(2)].status === "absent", "cloud copy kept");
  assert.equal(day(s2.storage, accA, D5).rounds[0].marks[st(3)].status, "absent", "local copy kept");
  // keep-local: S2's history lacks S1's edit → server refuses (history), both copies stay, nothing faked
  assert.equal(s2.engine.resolve(accA, { kind: "day", date: D5 }, "keep-local").ok, true);
  await s2.engine.flush(accA);
  const after = s2.engine.stateOf(accA, { kind: "day", date: D5 });
  assert.ok(!("error" in after) && after.status === "conflict" && after.failure?.reason === "history", JSON.stringify(after));
  assert.equal((await serverRow(D5)).version, 2, "server keeps S1's version");
  // use-cloud → local = cloud, backup kept → undo restores S2's copy and the review
  const mine = day(s2.storage, accA, D5);
  assert.equal(s2.engine.resolve(accA, { kind: "day", date: D5 }, "use-server").ok, true);
  assert.equal(status(s2, { kind: "day", date: D5 }), "synced");
  assert.equal(day(s2.storage, accA, D5).rounds[0].marks[st(2)].status, "absent");
  assert.equal(s2.engine.undoUseServer(accA, { kind: "day", date: D5 }).ok, true);
  assert.deepEqual(day(s2.storage, accA, D5), mine);
  assert.equal(status(s2, { kind: "day", date: D5 }), "conflict");
});

test("keep-local is accepted when it extends the cloud history (draft-only difference)", async () => {
  const D6 = "2026-11-16";
  const s1 = device(A);
  const s2 = device(A);
  s1.engine.enroll(accA);
  s2.engine.enroll(accA);
  const r = must(routineCheckActions.startRound(accA, D6, cls(s1.storage), s1.storage)).extra!.round;
  must(routineCheckActions.setMarks(accA, D6, r.id, [{ studentId: st(1), mark: { status: "present" } }], s1.storage));
  await s1.engine.flush(accA);
  await s2.engine.pull(accA, D6, D6);
  must(routineCheckActions.setMarks(accA, D6, r.id, [{ studentId: st(2), mark: { status: "present" } }], s1.storage));
  must(routineCheckActions.setMarks(accA, D6, r.id, [{ studentId: st(3), mark: { status: "absent" } }], s2.storage));
  await s1.engine.flush(accA);
  await s2.engine.flush(accA);
  assert.equal(status(s2, { kind: "day", date: D6 }), "conflict");
  s2.engine.resolve(accA, { kind: "day", date: D6 }, "keep-local");
  await s2.engine.flush(accA);
  assert.equal(status(s2, { kind: "day", date: D6 }), "synced");
  assert.equal((await serverRow(D6)).version, 3);
});

test("HTTP 409 race reply → adapter re-reads the latest copy for review (one save call, no retry loop, not a network error)", async () => {
  const D7 = "2026-11-17";
  const dev = device(A);
  dev.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, D7, cls(dev.storage), dev.storage));
  const other = device(A);
  other.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, D7, cls(other.storage), other.storage));
  must(routineCheckActions.setDayOff(accA, D7, "default:milk", "ไม่มีนม", other.storage));
  await other.engine.flush(accA); // cloud now has v1
  dev.t.faults.push((fn) => (fn === "routine_save_days" ? ({ respond: { data: null, error: { code: "PT409", message: "routine_conflict_race: 2026-11-17 changed during save" }, status: 409 } } as unknown as Fault) : undefined));
  await dev.engine.flush(accA, { maxSends: 1 });
  assert.equal(dev.t.calls.filter((c) => c === "routine_save_days").length, 1, "no retry loop");
  assert.ok(dev.t.calls.includes("routine_load_range"), "latest copy re-read");
  const s = dev.engine.stateOf(accA, { kind: "day", date: D7 });
  assert.ok(!("error" in s) && s.status === "conflict" && (s.conflict?.server as CheckDay).dayOff["default:milk"], JSON.stringify(s));
  assert.equal(classifyRpcError({ code: "PT409", message: "routine_version: x" }, 409), "race");
  assert.equal(classifyRpcError({ message: "Failed to fetch" }, 0), "network");
  assert.equal(classifyRpcError({ code: "42501", message: "routine_forbidden" }, 403), "forbidden");
});

test("account switch / expired session: no send under another account, old error replies not recorded, A's queue kept for A", async () => {
  const D8 = "2026-11-18";
  const sess = { user: A as typeof A | typeof B | null };
  const dev = device(A, { session: sess });
  dev.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, D8, cls(dev.storage), dev.storage));
  // expired: nothing sent
  sess.user = null;
  const r1 = await dev.engine.flush(accA);
  assert.equal(r1.stopped, "session");
  assert.equal(await serverRow(D8), null);
  assert.equal(status(dev, { kind: "day", date: D8 }), "pending");
  // switched to B on the same browser: A's engine refuses to send under B
  sess.user = B;
  assert.equal((await dev.engine.flush(accA)).stopped, "session");
  assert.equal(await serverRow(D8), null);
  // B's engine on the same storage never sees A's queue
  const engB = createRoutineSyncEngine(B, { storage: dev.storage, adapter: createRoutineCloudAdapter(dev.t.client), verifySession: async () => sess.user, withLock: memoryLock(), newId: randomUUID });
  const fb = await engB.flush(accB);
  assert.equal(fb.sent, 0);
  assert.equal((await h.db.query("select 1 from public.routine_check_days where owner_id = $1", [B])).rows.length, 0);
  // A's request in flight when A is disposed: an error reply is not recorded
  sess.user = A;
  let release!: () => void;
  dev.t.faults.push(() => ({ respond: undefined, hold: new Promise<void>((res) => (release = res)), after: "network" }));
  const flight = dev.engine.flush(accA, { maxSends: 1 });
  await new Promise((r2) => setTimeout(r2, 20));
  dev.engine.dispose(); // account switched while the request is out
  release();
  assert.equal((await flight).stopped, "disposed");
  const metaKey = [...dev.storage.data.keys()].find((k) => k.endsWith(`:day:${D8}`))!;
  const meta = JSON.parse(dev.storage.data.get(metaKey)!);
  assert.equal(meta.failure, null, "the old context's error reply was not recorded");
  assert.ok(meta.inflight?.mutationId, "the queued mutation stays for A");
  const back = device(A, { storage: dev.storage });
  await back.engine.flush(accA);
  assert.equal(status(back, { kind: "day", date: D8 }), "synced", "A's queue survived and went to A");
  assert.equal((await h.db.query<{ owner_id: string }>("select owner_id::text from public.routine_check_days where check_date = $1", [D8])).rows[0].owner_id, A);
});

test("storage failure / corrupt state / malformed cloud never overwrite existing data", async () => {
  const D9 = "2026-11-19";
  const dev = device(A);
  dev.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, D9, cls(dev.storage), dev.storage));
  const before = JSON.stringify(day(dev.storage, accA, D9));
  dev.storage.failWrites = (k) => k.includes(":routine.sync.v1:");
  const r = await dev.engine.flush(accA);
  assert.equal(r.stopped, "storage", "cannot record the queue → nothing sent");
  assert.equal(await serverRow(D9), null);
  assert.equal(JSON.stringify(day(dev.storage, accA, D9)), before, "draft kept");
  dev.storage.failWrites = () => false;
  // corrupt sync state → reported, not overwritten
  const key = [...dev.storage.data.keys()].find((k) => k.includes(":routine.sync.v1:") && k.endsWith(":enrolled"))!;
  const good = dev.storage.data.get(key)!;
  dev.storage.data.set(key, "{broken");
  assert.equal((await dev.engine.flush(accA)).stopped, "storage");
  assert.equal(dev.storage.data.get(key), "{broken");
  dev.storage.data.set(key, good);
  // malformed cloud reply on pull → refused, local untouched
  dev.t.faults.push((fn) => (fn === "routine_load_range" ? { respond: { data: { days: [{ date: D9, version: 1, doc: { v: 1, roomId: ROOM_A, date: D9, rounds: "x" } }], activities: null }, error: null, status: 200 } } : undefined));
  const p = await dev.engine.pull(accA, D9, D9);
  assert.ok(!p.ok && p.reason === "invalid-cloud");
  assert.equal(JSON.stringify(day(dev.storage, accA, D9)), before);
  // a cloud doc that fails the app validator is not written by the store either
  assert.equal(writeCheckDayDoc(accA, { v: 1, roomId: ROOM_A, date: D9, rounds: "x" }, dev.storage).ok, false);
});

test("data that existed before sync is local-only: not sent until the teacher previews and picks it", async () => {
  const LD = "2026-11-02";
  const LR = "2026-11-03";
  const dev = device(A);
  must(routineCheckActions.startRound(accA, LD, cls(dev.storage), dev.storage)); // before enroll
  must(routineCheckActions.startRound(accA, LR, cls(dev.storage), dev.storage));
  // the cloud already has a different LR from another browser
  const other = device(A);
  other.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, LR, cls(other.storage), other.storage));
  must(routineCheckActions.setDayOff(accA, LR, "default:milk", undefined, other.storage));
  await other.engine.flush(accA);
  dev.engine.enroll(accA);
  assert.equal(status(dev, { kind: "day", date: LD }), "local");
  await dev.engine.flush(accA);
  assert.equal(await serverRow(LD), null, "not uploaded automatically");
  const plan = await dev.engine.uploadPlan(accA);
  assert.ok(plan.ok);
  const byDate = Object.fromEntries(plan.items.filter((i) => i.target.kind === "day").map((i) => [(i.target as { date: string }).date, i.action]));
  assert.deepEqual(byDate, { [LD]: "upload", [LR]: "review" });
  const chosen = await dev.engine.applyUploadChoice(accA, [{ kind: "day", date: LD }, { kind: "day", date: LR }]);
  assert.ok(chosen.ok && chosen.queued === 1);
  assert.equal(status(dev, { kind: "day", date: LR }), "conflict", "different copies kept for review, no default");
  await dev.engine.flush(accA);
  assert.equal(status(dev, { kind: "day", date: LD }), "synced");
  assert.ok(isCheckDay((await serverRow(LD)).doc));
});

test("two tabs (shared storage + lock) flushing at once: one sends, the other skips; one ledger row", async () => {
  const DT = "2026-11-20";
  const storage = memStorage();
  const lock = memoryLock();
  const tab1 = device(A, { storage, lock });
  const tab2 = device(A, { storage, lock });
  tab1.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, DT, cls(storage), storage));
  const [r1, r2] = await Promise.all([tab1.engine.flush(accA), tab2.engine.flush(accA)]);
  assert.deepEqual([r1.sent + r2.sent, [r1.stopped, r2.stopped].includes("busy")], [1, true]);
  assert.equal(await ledger(DT), 1);
});

test("activities: cloud edit from another browser fast-forwards an unchanged local copy; a local edit vs cloud edit = conflict", async () => {
  const d1 = device(A);
  const d2 = device(A);
  d1.engine.enroll(accA);
  d2.engine.enroll(accA);
  await d1.engine.pull(accA, D, D);
  await d2.engine.pull(accA, D, D);
  const before = must(loadRoutineActivities(accA, d2.storage)).activities.length;
  must(routineActivityActions.add(accA, { name: "แปรงฟันหลังอาหาร", kind: "routine" }, d1.storage));
  await d1.engine.flush(accA);
  await d2.engine.pull(accA, D, D);
  assert.equal(must(loadRoutineActivities(accA, d2.storage)).activities.length, before + 1, "fast-forward (no local edits)");
  must(routineActivityActions.add(accA, { name: "ล้างมือ", kind: "routine" }, d1.storage));
  must(routineActivityActions.add(accA, { name: "เก็บขยะ", kind: "routine" }, d2.storage));
  await d1.engine.flush(accA);
  await d2.engine.flush(accA);
  assert.equal(status(d2, { kind: "activities" }), "conflict");
  const list = (d2.engine.stateOf(accA, { kind: "activities" }) as { conflict: { server: RoutineActivity[] } }).conflict.server;
  assert.ok(list.some((a) => a.names[0].name === "ล้างมือ"));
});

// ─── SYSTEM-13A: recovery of "use cloud" / undo after a failure at any storage write, and malformed sync state ───
/** fail exactly the n-th matching storage write (1-based), once */
function failNth(storage: ReturnType<typeof memStorage>, match: RegExp, n: number) {
  let seen = 0;
  storage.failWrites = (k) => match.test(k) && ++seen === n;
}
const writesFor = (date: string) => new RegExp(`:routine\\.(day|sync)\\.v1:${ROOM_A}:(day:)?${date}$`);
/** two browsers start the same new day independently → device 2 holds the teacher's own copy in conflict with the cloud */
async function conflictDay(date: string) {
  const s1 = device(A);
  const s2 = device(A);
  s1.engine.enroll(accA);
  s2.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, date, cls(s1.storage), s1.storage));
  must(routineCheckActions.setDayOff(accA, date, "default:milk", "คลาวด์", s1.storage));
  await s1.engine.flush(accA);
  must(routineCheckActions.startRound(accA, date, cls(s2.storage), s2.storage));
  const r = day(s2.storage, accA, date).rounds[0];
  must(routineCheckActions.setMarks(accA, date, r.id, [{ studentId: st(1), mark: { status: "absent" } }], s2.storage));
  await s2.engine.flush(accA);
  assert.equal(status(s2, { kind: "day", date }), "conflict");
  return { s1, s2, mine: day(s2.storage, accA, date), theirs: day(s1.storage, accA, date), version: (await serverRow(date)).version };
}
const reopen = (dev: ReturnType<typeof device>) =>
  createRoutineSyncEngine(A, { storage: dev.storage, adapter: createRoutineCloudAdapter(dev.t.client), verifySession: async () => A, withLock: memoryLock(), newId: randomUUID });
const stOf = (eng: ReturnType<typeof createRoutineSyncEngine>, date: string) => {
  const s = eng.stateOf(accA, { kind: "day", date });
  if ("error" in s) throw new Error(s.error);
  return s;
};

let dayNo = 0;
/** a fresh calendar day per test (rolls into 2027 — every test gets its own row) */
const nextDate = () => new Date(Date.UTC(2026, 11, 1 + dayNo++)).toISOString().slice(0, 10);

for (const n of [1, 2, 3]) {
  for (const reload of [false, true]) {
    test(`13A use-cloud: storage write #${n} fails${reload ? " + reload" : ""} → not reported done; retry completes; undo returns the teacher's own copy`, async () => {
      const date = nextDate();
      const { s2, mine, theirs } = await conflictDay(date);
      failNth(s2.storage, writesFor(date), n);
      const r1 = s2.engine.resolve(accA, { kind: "day", date }, "use-server");
      s2.storage.failWrites = () => false;
      assert.equal(r1.ok, false, "a failed step is not reported as done");
      const eng = reload ? reopen(s2) : s2.engine;
      assert.notEqual(stOf(eng, date).status, "synced");
      assert.equal(eng.resolve(accA, { kind: "day", date }, "use-server").ok, true);
      assert.deepEqual(day(s2.storage, accA, date), theirs);
      assert.equal(stOf(eng, date).status, "synced");
      assert.equal(eng.undoUseServer(accA, { kind: "day", date }).ok, true);
      assert.deepEqual(day(s2.storage, accA, date), mine, "undo brings back the teacher's work, not the cloud copy");
      const after = stOf(eng, date);
      assert.equal(after.status, "conflict");
      assert.deepEqual(after.conflict?.server, theirs, "cloud copy still kept for review");
    });
  }
}

for (const n of [1, 2, 3]) {
  for (const reload of [false, true]) {
    test(`13A undo: storage write #${n} fails${reload ? " + reload" : ""} → never auto-sends the teacher's copy; retry restores it with the review`, async () => {
      const date = nextDate();
      const { s2, mine, theirs, version } = await conflictDay(date);
      assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, true);
      failNth(s2.storage, writesFor(date), n);
      const u1 = s2.engine.undoUseServer(accA, { kind: "day", date });
      s2.storage.failWrites = () => false;
      assert.equal(u1.ok, false);
      const eng = reload ? reopen(s2) : s2.engine;
      await eng.flush(accA);
      const row = await serverRow(date);
      assert.equal(row.version, version, "a half-finished undo did not push anything to the cloud");
      assert.deepEqual(row.doc, JSON.parse(JSON.stringify(theirs)));
      assert.equal(eng.undoUseServer(accA, { kind: "day", date }).ok, true);
      assert.deepEqual(day(s2.storage, accA, date), mine);
      assert.equal(stOf(eng, date).status, "conflict");
      assert.deepEqual(stOf(eng, date).conflict?.server, theirs);
      // and the teacher can still choose the cloud copy afterwards
      assert.equal(eng.resolve(accA, { kind: "day", date }, "use-server").ok, true);
      assert.deepEqual(day(s2.storage, accA, date), theirs);
    });
  }
}

test("13A keep-local after an interrupted use-cloud sends the teacher's copy (not the half-applied cloud copy)", async () => {
  const date = nextDate();
  const { s2, mine } = await conflictDay(date);
  failNth(s2.storage, writesFor(date), 3); // cloud copy already written locally, final state write lost
  assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, false);
  s2.storage.failWrites = () => false;
  assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "keep-local").ok, true);
  assert.deepEqual(day(s2.storage, accA, date), mine, "the teacher's copy is back before sending");
  await s2.engine.flush(accA);
  const row = await serverRow(date);
  assert.equal(row.doc.rounds[0].marks[st(1)]?.status, "absent", "server got the teacher's copy (drafts allow it)");
});

test("13A malformed sync state (valid JSON, wrong structure) → reported, no crash, no send, nothing overwritten", async () => {
  const date = nextDate();
  const dev = device(A);
  dev.engine.enroll(accA);
  must(routineCheckActions.startRound(accA, date, cls(dev.storage), dev.storage));
  const local = JSON.stringify(day(dev.storage, accA, date));
  const metaKey = `classplus:acct:${A}:routine.sync.v1:${ROOM_A}:day:${date}`;
  const enrolledKey = `classplus:acct:${A}:routine.sync.v1:${ROOM_A}:enrolled`;
  const goodEnrolled = dev.storage.data.get(enrolledKey)!;
  const other = emptyFor(date === "2026-12-31" ? "2026-12-30" : "2026-12-31");
  const base = { v: 1, baseVersion: 0, syncedHash: null, inflight: null, conflict: null, failure: null, localBackup: null };
  const fl = { mutationId: randomUUID(), hash: "0011223344556677", baseVersion: 0, at: "2026-12-01T00:00:00.000Z" };
  const metas: Array<[string, unknown]> = [
    ["inflight without snapshot (PM case)", { ...base, inflight: { mutationId: "example", hash: "x", baseVersion: 0 } }],
    ["inflight snapshot of another date", { ...base, inflight: { ...fl, snapshot: other } }],
    ["inflight snapshot of another room", { ...base, inflight: { ...fl, snapshot: { ...JSON.parse(local), roomId: ROOM_B } } }],
    ["inflight snapshot not a day", { ...base, inflight: { ...fl, snapshot: { v: 1, rounds: "x" } } }],
    ["inflight bad mutation id", { ...base, inflight: { ...fl, mutationId: 7, snapshot: JSON.parse(local) } }],
    ["inflight negative base version", { ...base, inflight: { ...fl, baseVersion: -1, snapshot: JSON.parse(local) } }],
    ["inflight empty object", { ...base, inflight: {} }],
    ["baseVersion as text", { ...base, baseVersion: "1" }],
    ["syncedHash number", { ...base, syncedHash: 5 }],
    ["conflict server not a day", { ...base, conflict: { serverVersion: 1, server: { v: 1 }, at: "2026-12-01T00:00:00.000Z" } }],
    ["conflict serverVersion text", { ...base, conflict: { serverVersion: "2", server: null, at: "2026-12-01T00:00:00.000Z" } }],
    ["failure unknown reason", { ...base, failure: { reason: "boom", retryable: true, message: "", at: "2026-12-01T00:00:00.000Z" } }],
    ["failure retryable missing", { ...base, failure: { reason: "network", message: "", at: "2026-12-01T00:00:00.000Z" } }],
    ["backup doc not a day", { ...base, localBackup: { doc: { v: 1 }, at: "2026-12-01T00:00:00.000Z" } }],
  ];
  for (const [name, bad] of metas) {
    const raw = JSON.stringify(bad);
    dev.storage.data.set(metaKey, raw);
    const calls = dev.t.calls.length;
    let r: Awaited<ReturnType<typeof dev.engine.flush>> | null = null;
    await assert.doesNotReject(async () => {
      r = await dev.engine.flush(accA);
    }, name);
    assert.equal(r!.stopped, "storage", `${name}: reported`);
    assert.equal(dev.t.calls.slice(calls).filter((c) => c === "routine_save_days").length, 0, `${name}: nothing sent`);
    assert.equal(dev.storage.data.get(metaKey), raw, `${name}: state not overwritten`);
    assert.equal(JSON.stringify(day(dev.storage, accA, date)), local, `${name}: teacher data untouched`);
    assert.ok("error" in dev.engine.stateOf(accA, { kind: "day", date }), `${name}: state shows an error`);
    const p = await dev.engine.pull(accA, date, date);
    assert.equal(dev.storage.data.get(metaKey), raw, `${name}: pull did not overwrite`);
    assert.ok(p.ok === false || !p.written.includes(date), `${name}: pull did not write the broken target`);
    assert.equal(JSON.stringify(day(dev.storage, accA, date)), local, `${name}: teacher data untouched after pull`);
  }
  dev.storage.data.delete(metaKey);
  const enrolls: Array<[string, unknown]> = [
    ["dates not dates", { v: 1, at: "2026-12-01T00:00:00.000Z", localOnlyDates: ["yesterday"], localOnlyActivities: false }],
    ["dates not strings", { v: 1, at: "2026-12-01T00:00:00.000Z", localOnlyDates: [20261201], localOnlyActivities: false }],
    ["missing at", { v: 1, localOnlyDates: [], localOnlyActivities: false }],
    ["activities flag text", { v: 1, at: "2026-12-01T00:00:00.000Z", localOnlyDates: [], localOnlyActivities: "no" }],
  ];
  for (const [name, bad] of enrolls) {
    const raw = JSON.stringify(bad);
    dev.storage.data.set(enrolledKey, raw);
    const calls = dev.t.calls.length;
    const r = await dev.engine.flush(accA);
    assert.equal(r.stopped, "storage", `enrolled ${name}: reported`);
    assert.equal(dev.t.calls.length, calls, `enrolled ${name}: no network`);
    assert.equal(dev.storage.data.get(enrolledKey), raw, `enrolled ${name}: not overwritten`);
  }
  dev.storage.data.set(enrolledKey, goodEnrolled);
  assert.equal((await dev.engine.flush(accA)).stopped, null, "valid state syncs again");
  assert.equal(stOf(dev.engine, date).status, "synced");
});

/** a valid empty day for the room on another date (used as a wrong-date snapshot) */
function emptyFor(date: string): CheckDay {
  return { v: 1, roomId: ROOM_A, date, rounds: [], dayOff: {}, reviewed: {} };
}

// ─── SYSTEM-13A1: the teacher edits while a use-cloud / undo is half-done → never overwrite that edit ───
/** read the stored sync state of a day (raw, as the engine wrote it) */
const rawMeta = (dev: ReturnType<typeof device>, date: string) => JSON.parse(dev.storage.data.get(`classplus:acct:${A}:routine.sync.v1:${ROOM_A}:day:${date}`)!);
/** an edit the teacher makes through the normal store action while the review is still open */
const teethOff = (dev: ReturnType<typeof device>, date: string) => must(routineCheckActions.setDayOff(accA, date, "default:teeth", "แก้ระหว่างกู้คืน", dev.storage));

for (const phase of ["applying", "undoing"] as const) {
  for (const choice of ["keep-local", "use-server"] as const) {
    test(`13A1 edit during an interrupted ${phase === "applying" ? "use-cloud" : "undo"} → ${choice} stops with a message; latest edit, original copy and cloud copy all kept; nothing sent`, async () => {
      const date = nextDate();
      const { s2, mine, theirs, version } = await conflictDay(date);
      if (phase === "applying") {
        failNth(s2.storage, writesFor(date), 3); // use-cloud: cloud copy already in the browser, final state write lost
        assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, false);
      } else {
        assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, true);
        failNth(s2.storage, writesFor(date), 3); // undo: teacher copy already back, final state write lost
        assert.equal(s2.engine.undoUseServer(accA, { kind: "day", date }).ok, false);
      }
      s2.storage.failWrites = () => false;
      const eng = reopen(s2);
      teethOff(s2, date); // the teacher keeps working
      const latest = day(s2.storage, accA, date);
      assert.ok(latest.dayOff["default:teeth"], "edit is in the browser");
      const r = eng.resolve(accA, { kind: "day", date }, choice);
      assert.equal(r.ok, false, "not reported as done");
      assert.match(r.ok ? "" : r.message, /แก้ในเครื่องระหว่าง/);
      assert.deepEqual(day(s2.storage, accA, date), latest, "the latest edit is not overwritten");
      const meta = rawMeta(s2, date);
      assert.deepEqual(meta.localBackup.doc, JSON.parse(JSON.stringify(mine)), "the original teacher copy is still kept");
      assert.deepEqual(meta.conflict.server, JSON.parse(JSON.stringify(theirs)), "the cloud copy is still kept for review");
      const st = stOf(eng, date);
      assert.equal(st.status, "conflict");
      assert.equal(st.recovery, "edited", "the review shows why it stopped");
      assert.equal(eng.undoUseServer(accA, { kind: "day", date }).ok, false, "undo does not overwrite the edit either");
      await eng.flush(accA);
      const row = await serverRow(date);
      assert.equal(row.version, version, "nothing sent to the cloud");
      assert.deepEqual(day(s2.storage, accA, date), latest);
    });
  }
}

test("13A1 without an edit the interrupted steps still resume: keep-local after an interrupted undo, use-cloud after an interrupted undo", async () => {
  for (const choice of ["keep-local", "use-server"] as const) {
    const date = nextDate();
    const { s2, mine, theirs } = await conflictDay(date);
    assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, true);
    failNth(s2.storage, writesFor(date), 3);
    assert.equal(s2.engine.undoUseServer(accA, { kind: "day", date }).ok, false);
    s2.storage.failWrites = () => false;
    const eng = reopen(s2);
    assert.equal(stOf(eng, date).recovery, "interrupted");
    assert.equal(eng.resolve(accA, { kind: "day", date }, choice).ok, true, choice);
    assert.deepEqual(day(s2.storage, accA, date), choice === "keep-local" ? mine : theirs);
    assert.equal(stOf(eng, date).recovery, null);
  }
});

// ─── SYSTEM-13B: three-copy choice for a stopped recovery + kept copies (restore / discard) ───
type Which = "latest" | "original" | "cloud";
/** stopped recovery: conflict → use-cloud interrupted at its last write → reopen → the teacher edits (13A1 state) */
async function editedStop(date: string, opts: { confirmCloud?: boolean } = {}) {
  const s1 = device(A);
  const s2 = device(A);
  s1.engine.enroll(accA);
  s2.engine.enroll(accA);
  const r1 = must(routineCheckActions.startRound(accA, date, cls(s1.storage), s1.storage)).extra!.round;
  must(routineCheckActions.setDayOff(accA, date, "default:milk", "คลาวด์", s1.storage));
  if (opts.confirmCloud) {
    must(routineCheckActions.setMarks(accA, date, r1.id, [{ studentId: st(1), mark: { status: "present" } }], s1.storage));
    must(routineCheckActions.confirm(accA, date, r1.id, s1.storage));
  }
  await s1.engine.flush(accA);
  must(routineCheckActions.startRound(accA, date, cls(s2.storage), s2.storage));
  const r = day(s2.storage, accA, date).rounds[0];
  must(routineCheckActions.setMarks(accA, date, r.id, [{ studentId: st(1), mark: { status: "absent" } }], s2.storage));
  await s2.engine.flush(accA);
  const original = day(s2.storage, accA, date);
  const cloud = day(s1.storage, accA, date);
  failNth(s2.storage, writesFor(date), 3);
  assert.equal(s2.engine.resolve(accA, { kind: "day", date }, "use-server").ok, false);
  s2.storage.failWrites = () => false;
  const eng = reopen(s2);
  teethOff(s2, date);
  const latest = day(s2.storage, accA, date);
  assert.equal(stOf(eng, date).recovery, "edited");
  return { s1, s2, eng, latest, original, cloud, version: (await serverRow(date)).version };
}
const seenOf = (eng: ReturnType<typeof createRoutineSyncEngine>, date: string) => stOf(eng, date).seen;
const hashes = (eng: ReturnType<typeof createRoutineSyncEngine>, s: ReturnType<typeof device>, date: string) => {
  const st0 = stOf(eng, date);
  return new Set([contentHash(day(s.storage, accA, date)), ...st0.kept.map((k) => k.hash)]);
};
const docFor = (w: Which, x: { latest: CheckDay; original: CheckDay; cloud: CheckDay }) => x[w];

for (const which of ["latest", "original", "cloud"] as const) {
  test(`13B choose ${which}: chosen copy in the browser, the other two kept (cloud included), synced, all three reachable`, async () => {
    const date = nextDate();
    const x = await editedStop(date);
    const r = await x.eng.chooseCopy(accA, { kind: "day", date }, which, seenOf(x.eng, date));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(day(x.s2.storage, accA, date), docFor(which, x));
    await x.eng.flush(accA);
    assert.equal(stOf(x.eng, date).status, "synced");
    const all = hashes(x.eng, x.s2, date);
    for (const w of ["latest", "original", "cloud"] as const) assert.ok(all.has(contentHash(docFor(w, x))), `${w} still reachable`);
    const row = await serverRow(date);
    assert.equal(contentHash(row.doc), contentHash(docFor(which, x)), "server has the chosen copy");
    if (which === "cloud") assert.equal(row.version, x.version, "choosing the cloud copy sends nothing");
  });
}

for (const which of ["latest", "original", "cloud"] as const) {
  for (const n of which === "latest" ? [1, 2] : [1, 2, 3]) {
    for (const reload of [false, true]) {
      test(`13B choose ${which}: storage write #${n} fails${reload ? " + reload" : ""} → not done, nothing sent, retry completes, no copy lost`, async () => {
        const date = nextDate();
        const x = await editedStop(date);
        const seen = seenOf(x.eng, date);
        failNth(x.s2.storage, writesFor(date), n);
        const r1 = await x.eng.chooseCopy(accA, { kind: "day", date }, which, seen);
        x.s2.storage.failWrites = () => false;
        assert.equal(r1.ok, false);
        const eng = reload ? reopen(x.s2) : x.eng;
        assert.notEqual(stOf(eng, date).status, "synced");
        await eng.flush(accA);
        assert.equal((await serverRow(date)).version, x.version, "nothing sent while the choice is unfinished");
        const r2 = await eng.chooseCopy(accA, { kind: "day", date }, which, seenOf(eng, date));
        assert.equal(r2.ok, true, JSON.stringify(r2));
        assert.deepEqual(day(x.s2.storage, accA, date), docFor(which, x));
        const all = hashes(eng, x.s2, date);
        for (const w of ["latest", "original", "cloud"] as const) assert.ok(all.has(contentHash(docFor(w, x))), `${w} still reachable`);
      });
    }
  }
}

test("13B after the choice is synced: restore the original copy, then the cloud copy — work before each restore is kept; server history rules apply", async () => {
  const date = nextDate();
  const x = await editedStop(date);
  assert.equal((await x.eng.chooseCopy(accA, { kind: "day", date }, "latest", seenOf(x.eng, date))).ok, true);
  await x.eng.flush(accA);
  assert.equal(stOf(x.eng, date).status, "synced");
  for (const w of ["original", "cloud"] as const) {
    const before = day(x.s2.storage, accA, date);
    const k = stOf(x.eng, date).kept.find((e) => e.hash === contentHash(x[w]))!;
    const r = await x.eng.restoreKept(accA, { kind: "day", date }, k.id, seenOf(x.eng, date));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(day(x.s2.storage, accA, date), x[w]);
    assert.ok(stOf(x.eng, date).kept.some((e) => e.hash === contentHash(before)), "work before the restore is kept");
    await x.eng.flush(accA);
    assert.equal(stOf(x.eng, date).status, "synced");
    assert.equal(contentHash((await serverRow(date)).doc), contentHash(x[w]));
  }
});

test("13B server history rule refuses the chosen copy → data kept, reason shown, nothing faked", async () => {
  const date = nextDate();
  const x = await editedStop(date, { confirmCloud: true });
  assert.equal((await x.eng.chooseCopy(accA, { kind: "day", date }, "original", seenOf(x.eng, date))).ok, true);
  await x.eng.flush(accA);
  const s = stOf(x.eng, date);
  assert.equal(s.failure?.reason, "history");
  assert.notEqual(s.status, "synced");
  assert.equal((await serverRow(date)).version, x.version, "server unchanged");
  assert.deepEqual(day(x.s2.storage, accA, date), x.original);
  const all = hashes(x.eng, x.s2, date);
  for (const w of ["latest", "cloud"] as const) assert.ok(all.has(contentHash(x[w])), `${w} kept`);
});

test("13B restore after sync refused by the server history rule → data kept, reason shown", async () => {
  const date = nextDate();
  const x = await editedStop(date, { confirmCloud: true });
  assert.equal((await x.eng.chooseCopy(accA, { kind: "day", date }, "cloud", seenOf(x.eng, date))).ok, true);
  assert.equal(stOf(x.eng, date).status, "synced");
  const k = stOf(x.eng, date).kept.find((e) => e.hash === contentHash(x.original))!;
  assert.equal((await x.eng.restoreKept(accA, { kind: "day", date }, k.id, seenOf(x.eng, date))).ok, true);
  await x.eng.flush(accA);
  const s = stOf(x.eng, date);
  assert.equal(s.status, "failed");
  assert.equal(s.failure?.reason, "history");
  assert.deepEqual(day(x.s2.storage, accA, date), x.original);
  assert.ok(s.kept.some((e) => e.hash === contentHash(x.cloud)), "the copy before the restore is kept");
  assert.equal((await serverRow(date)).version, x.version);
});

test("13B confirm re-checks what the teacher saw: an edit between view and confirm, another account/room/target, or a stale view → review again, nothing written", async () => {
  const date = nextDate();
  const x = await editedStop(date);
  const seen = seenOf(x.eng, date);
  const metaBefore = JSON.stringify(rawMeta(x.s2, date));
  must(routineCheckActions.setMarks(accA, date, day(x.s2.storage, accA, date).rounds[0].id, [{ studentId: st(2), mark: { status: "present" } }], x.s2.storage));
  const r = await x.eng.chooseCopy(accA, { kind: "day", date }, "cloud", seen);
  assert.ok(!r.ok && r.code === "changed", JSON.stringify(r));
  assert.equal(JSON.stringify(rawMeta(x.s2, date)), metaBefore);
  const fresh = seenOf(x.eng, date);
  assert.ok(!(await x.eng.chooseCopy(accB, { kind: "day", date }, "cloud", fresh)).ok, "another account/room refused");
  assert.ok(!(await x.eng.chooseCopy(accA, { kind: "day", date: "2026-12-31" }, "cloud", fresh)).ok, "another target refused");
  assert.ok(!(await x.eng.chooseCopy(accA, { kind: "day", date }, "cloud", { ...fresh, cloud: "0000000000000000" })).ok, "stale cloud view refused");
  assert.equal(JSON.stringify(rawMeta(x.s2, date)), metaBefore, "still nothing written");
  assert.equal((await x.eng.chooseCopy(accA, { kind: "day", date }, "cloud", fresh)).ok, true, "a fresh view goes through");
});

test("13B two tabs choose at once (shared storage + lock): one wins, the other is told; every copy still reachable", async () => {
  const date = nextDate();
  const x = await editedStop(date);
  const lock = memoryLock();
  const mk = () => createRoutineSyncEngine(A, { storage: x.s2.storage, adapter: createRoutineCloudAdapter(x.s2.t.client), verifySession: async () => A, withLock: lock, newId: randomUUID });
  const t1 = mk();
  const t2 = mk();
  const seen = seenOf(t1, date);
  const [a1, a2] = await Promise.all([t1.chooseCopy(accA, { kind: "day", date }, "latest", seen), t2.chooseCopy(accA, { kind: "day", date }, "cloud", seen)]);
  assert.equal([a1, a2].filter((r) => r.ok).length, 1, JSON.stringify([a1, a2]));
  const loser = a1.ok ? a2 : a1;
  assert.ok(!loser.ok && (loser.code === "busy" || loser.code === "changed"));
  const all = hashes(t1, x.s2, date);
  for (const w of ["latest", "original", "cloud"] as const) assert.ok(all.has(contentHash(x[w])), `${w} still reachable`);
});

test("13B kept copies: storage full during restore → retry completes; cap of 5 refuses instead of dropping; discard is explicit", async () => {
  const date = nextDate();
  const x = await editedStop(date);
  assert.equal((await x.eng.chooseCopy(accA, { kind: "day", date }, "latest", seenOf(x.eng, date))).ok, true);
  const k = stOf(x.eng, date).kept[0];
  failNth(x.s2.storage, writesFor(date), 2);
  const before = day(x.s2.storage, accA, date);
  assert.equal((await x.eng.restoreKept(accA, { kind: "day", date }, k.id, seenOf(x.eng, date))).ok, false);
  x.s2.storage.failWrites = () => false;
  const eng = reopen(x.s2);
  assert.equal((await eng.restoreKept(accA, { kind: "day", date }, k.id, seenOf(eng, date))).ok, true);
  assert.equal(contentHash(day(x.s2.storage, accA, date)), k.hash);
  assert.ok(stOf(eng, date).kept.some((e) => e.hash === contentHash(before)));
  // fill to the cap with distinct synthetic copies, then a restore that needs one more slot is refused
  const meta = rawMeta(x.s2, date);
  while (meta.kept.length < 5) {
    const d = { ...before, dayOff: { ...before.dayOff, [`x${meta.kept.length}`]: { at: "2026-12-01T00:00:00.000Z", by: A } } };
    meta.kept.push({ id: randomUUID(), label: "latest", doc: d, at: "2026-12-01T00:00:00.000Z" });
  }
  x.s2.storage.data.set(`classplus:acct:${A}:routine.sync.v1:${ROOM_A}:day:${date}`, JSON.stringify(meta));
  must(routineCheckActions.setMarks(accA, date, day(x.s2.storage, accA, date).rounds[0].id, [{ studentId: st(3), mark: { status: "present" } }], x.s2.storage));
  const raw = JSON.stringify(rawMeta(x.s2, date));
  const full = await eng.restoreKept(accA, { kind: "day", date }, meta.kept[0].id, seenOf(eng, date));
  assert.ok(!full.ok && full.code === "cap", JSON.stringify(full));
  assert.equal(JSON.stringify(rawMeta(x.s2, date)), raw, "nothing dropped or written");
  assert.equal((await eng.discardKept(accA, { kind: "day", date }, meta.kept[4].id)).ok, true);
  assert.equal(stOf(eng, date).kept.length, 4);
});

test("13B malformed kept/choice state (valid JSON) → reported, nothing sent, nothing overwritten", async () => {
  const date = nextDate();
  const x = await editedStop(date);
  const key = `classplus:acct:${A}:routine.sync.v1:${ROOM_A}:day:${date}`;
  const good = rawMeta(x.s2, date);
  const variants: Array<[string, unknown]> = [
    ["kept not a list", { ...good, kept: {} }],
    ["kept item without doc", { ...good, kept: [{ id: randomUUID(), label: "latest", at: "2026-12-01T00:00:00.000Z" }] }],
    ["kept doc of another date", { ...good, kept: [{ id: randomUUID(), label: "cloud", doc: emptyFor("2026-12-31"), at: "2026-12-01T00:00:00.000Z" }] }],
    ["kept bad label", { ...good, kept: [{ id: randomUUID(), label: "mine", doc: x.latest, at: "2026-12-01T00:00:00.000Z" }] }],
    ["kept over cap", { ...good, kept: Array.from({ length: 6 }, () => ({ id: randomUUID(), label: "latest", doc: x.latest, at: "2026-12-01T00:00:00.000Z" })) }],
    ["choice without doc", { ...good, choice: { which: "cloud", from: "0011223344556677", at: "2026-12-01T00:00:00.000Z" } }],
    ["choice bad which", { ...good, choice: { which: "best", doc: x.cloud, from: "0011223344556677", at: "2026-12-01T00:00:00.000Z" } }],
  ];
  for (const [name, bad] of variants) {
    const raw = JSON.stringify(bad);
    x.s2.storage.data.set(key, raw);
    const calls = x.s2.t.calls.filter((c) => c === "routine_save_days").length;
    const r = await x.eng.flush(accA);
    assert.equal(r.stopped, "storage", name);
    assert.equal(x.s2.t.calls.filter((c) => c === "routine_save_days").length, calls, `${name}: nothing sent`);
    assert.ok("error" in x.eng.stateOf(accA, { kind: "day", date }), name);
    assert.ok(!(await x.eng.chooseCopy(accA, { kind: "day", date }, "cloud", { local: "", original: null, cloud: null, cloudVersion: null })).ok, `${name}: choice refused`);
    assert.equal(x.s2.storage.data.get(key), raw, `${name}: not overwritten`);
  }
});

test("13B1 cancel an interrupted choice after another edit, preserving every version", async () => {
  const date = nextDate();
  const t = { kind: "day", date } as const;
  const x = await editedStop(date);
  failNth(x.s2.storage, writesFor(date), 2);
  assert.equal((await x.eng.chooseCopy(accA, t, "latest", seenOf(x.eng, date))).ok, false);
  x.s2.storage.failWrites = () => false;
  must(routineCheckActions.setDayOff(accA, date, "default:teeth", "ครูแก้รอบสอง", x.s2.storage));
  const newest = day(x.s2.storage, accA, date);
  const eng = reopen(x.s2);
  const view = stOf(eng, date);
  assert.equal(view.recovery, "edited");
  assert.equal(typeof eng.cancelChoice, "function", "a teacher must be able to exit the interrupted choice");
  failNth(x.s2.storage, writesFor(date), 1);
  assert.equal((await eng.cancelChoice(accA, t, view.choice!.at, view.seen)).ok, false);
  x.s2.storage.failWrites = () => false;
  assert.ok(stOf(eng, date).choice, "the journal survives a failed cancellation");
  assert.equal((await eng.cancelChoice(accA, t, view.choice!.at, view.seen)).ok, true);
  assert.equal(stOf(eng, date).choice, null);
  assert.deepEqual(day(x.s2.storage, accA, date), newest);
  const available = hashes(eng, x.s2, date);
  for (const doc of [x.latest, x.original, x.cloud, newest]) assert.ok(available.has(contentHash(doc)));
  await eng.flush(accA);
  assert.equal((await serverRow(date)).version, x.version, "cancelling does not resolve the conflict");
  assert.equal(eng.resolve(accA, t, "use-server").ok, true, "normal review works again");
});

test("13B1 cannot finish an old cloud choice after a pull observes a newer version", async () => {
  const date = nextDate();
  const t = { kind: "day", date } as const;
  const x = await editedStop(date);
  failNth(x.s2.storage, writesFor(date), 3);
  assert.equal((await x.eng.chooseCopy(accA, t, "cloud", seenOf(x.eng, date))).ok, false);
  x.s2.storage.failWrites = () => false;
  teethOff(x.s1, date);
  await x.s1.engine.flush(accA);
  const newer = await serverRow(date);
  assert.ok(newer.version > x.version);
  await x.eng.pull(accA, date, date);
  const eng = reopen(x.s2);
  const view = stOf(eng, date);
  assert.equal(view.conflict?.serverVersion, newer.version);
  assert.equal((await eng.chooseCopy(accA, t, "cloud", view.seen)).ok, false);
  assert.equal(view.recovery, "changed");
  assert.equal((await eng.cancelChoice(accA, t, view.choice!.at, view.seen)).ok, true);
  assert.equal(stOf(eng, date).conflict?.serverVersion, newer.version);
  assert.equal((await serverRow(date)).version, newer.version);
});

test("13B1 pulling a newer cloud copy cannot overwrite a pending restore", async () => {
  const date = nextDate();
  const t = { kind: "day", date } as const;
  const x = await editedStop(date);
  assert.equal((await x.eng.chooseCopy(accA, t, "cloud", seenOf(x.eng, date))).ok, true);
  const kept = stOf(x.eng, date).kept.find((k) => k.hash === contentHash(x.original))!;
  failNth(x.s2.storage, writesFor(date), 2);
  assert.equal((await x.eng.restoreKept(accA, t, kept.id, seenOf(x.eng, date))).ok, false);
  x.s2.storage.failWrites = () => false;
  teethOff(x.s1, date);
  await x.s1.engine.flush(accA);
  await x.eng.pull(accA, date, date);
  assert.deepEqual(day(x.s2.storage, accA, date), x.cloud, "pull does not change the local copy while the restore is pending");
  assert.ok(stOf(x.eng, date).choice);
  assert.equal(stOf(x.eng, date).status, "pending", "a pending restore is not reported as synced");
});
