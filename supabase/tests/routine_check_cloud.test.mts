// Usage: npx tsx --test supabase/tests/routine_check_cloud.test.mts
// SYSTEM-12A / R7A — runs the REAL migration SQL + RLS in a local Postgres (PGlite 18, in-memory, no network, no real data).
// Not a Live RLS test: Supabase's auth/roles are reproduced by supabase-auth-shim.sql (auth.uid() from request.jwt.claims).
// Day documents are produced by the real routine-check domain (scripts/fixtures/routine-export-fixtures.ts).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { normalFixture } from "../../scripts/fixtures/routine-export-fixtures";
import { setMarks, discardDraftRound, setActivityHidden, renameActivity, type CheckDay, type RoutineActivity } from "../../src/lib/routine-check/domain";
import { A, B, MIGRATION_FILE, ROLLBACK_FILE, readSql, rejectsWith as rejects, setupDb, type RpcOut } from "./pglite-harness";

const MIGRATION = readSql(MIGRATION_FILE);
const ROLLBACK = readSql(ROLLBACK_FILE);
const ROOM_A = "a0000000-0000-4000-8000-0000000000a1";
const ROOM_A_EMPTY = "a0000000-0000-4000-8000-0000000000a2";
const ROOM_B = "b0000000-0000-4000-8000-0000000000b1";
const NO_ROOM = "c0000000-0000-4000-8000-0000000000c1";

type Out = Omit<RpcOut, "days"> & { days: Array<{ date: string; version: number; doc: CheckDay }> };
let db: PGlite;
let h: Awaited<ReturnType<typeof setupDb>>;
const as = <T,>(who: Parameters<typeof h.as>[0], fn: () => Promise<T>) => h.as(who, fn);
const rpc = async (name: string, args: unknown[]) => (await h.rpc(name, args)) as unknown as Out;
const count = (table: string, where = "true", args: unknown[] = []) => h.count(table, where, args);
const item = (doc: CheckDay, expectedVersion: number, mutationId?: string) => h.item(doc, expectedVersion, mutationId);
const save = async (room: string, items: unknown[]) => (await h.save(room, items)) as unknown as Out;

const fx = normalFixture();
const forRoom = (d: CheckDay, room: string): CheckDay => ({ ...d, roomId: room });
const D1 = forRoom(fx.days[0], ROOM_A); // 2026-11-30: confirmed rounds, a draft, a day-off, a student who moved out
const D2 = forRoom(fx.days[1], ROOM_A);
const D3 = forRoom(fx.days[2], ROOM_A); // unknown roster (legacy)
const ctx = { by: "teacher-a", at: "2026-12-04T03:00:00.000Z", rosterIds: [fx.sid(1), fx.sid(2), fx.sid(3), fx.sid(5)] };
const must = <T,>(r: { ok: true; value: T } | { ok: false; message: string }): T => {
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

let policiesBefore = "";
let legacyBefore = "";

before(async () => {
  h = await setupDb(
    `insert into public.classrooms (id, room_name, subject_name, user_id) values
      ('${ROOM_A}', 'SYN-A', 'ประจำชั้น', '${A}'), ('${ROOM_A_EMPTY}', 'SYN-A-ว่าง', 'ประจำชั้น', '${A}'), ('${ROOM_B}', 'SYN-B', 'ประจำชั้น', '${B}');
    insert into public.students (id, classroom_id, name, number) values
      ('${fx.sid(1)}', '${ROOM_A}', 'สังเคราะห์ 1', 1), ('${fx.sid(2)}', '${ROOM_A}', 'สังเคราะห์ 2', 2), ('${fx.sid(3)}', '${ROOM_A}', 'สังเคราะห์ 3', 3);
    insert into public.attendance (student_id, classroom_id, user_id, date, status) values ('${fx.sid(1)}', '${ROOM_A}', '${A}', '2026-11-30', 'present');`,
    async (pre) => {
      policiesBefore = JSON.stringify((await pre.query("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where tablename in ('classrooms','students','attendance') order by 1,2")).rows);
      legacyBefore = JSON.stringify((await pre.query("select (select json_agg(c order by id) from public.classrooms c) c, (select json_agg(s order by id) from public.students s) s, (select json_agg(a order by id) from public.attendance a) a")).rows);
    }
  );
  db = h.db;
});

test("migration: applies on the repo schema; classrooms/students/attendance rows and policies unchanged; no new grants to anon", async () => {
  assert.equal(JSON.stringify((await db.query("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where tablename in ('classrooms','students','attendance') order by 1,2")).rows), policiesBefore);
  assert.equal(JSON.stringify((await db.query("select (select json_agg(c order by id) from public.classrooms c) c, (select json_agg(s order by id) from public.students s) s, (select json_agg(a order by id) from public.attendance a) a")).rows), legacyBefore);
  const anon = await db.query("select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_name like 'routine_%'");
  assert.deepEqual(anon.rows, []);
  const auth = await db.query<{ table_name: string; p: string }>("select table_name, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where grantee = 'authenticated' and table_name like 'routine_%' group by 1 order by 1");
  assert.deepEqual(auth.rows, [
    { table_name: "routine_activity_sets", p: "INSERT,SELECT,UPDATE" },
    { table_name: "routine_check_days", p: "INSERT,SELECT,UPDATE" },
    { table_name: "routine_sync_ledger", p: "SELECT" },
  ]);
  const rls = await db.query<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relname like 'routine_%' and relkind = 'r' order by 1");
  assert.ok(rls.rows.every((r) => r.relrowsecurity), "RLS on for every new table");
  const open = await db.query("select policyname from pg_policies where tablename like 'routine_%' and (qual = 'true' or with_check = 'true')");
  assert.deepEqual(open.rows, [], "no USING(true) / WITH CHECK(true)");
  // SYSTEM-12B: PostgREST retries SQLSTATE 40001 in a loop — application errors must never use class 40
  assert.doesNotMatch(MIGRATION, /errcode\s*=\s*'40/, "no 40xxx errcode for application errors");
});

test("owner A: real domain documents (confirmed, draft, day-off, moved-out student, unknown roster) save and read back exactly; Thai date kept", async () => {
  await db.exec("set timezone = 'America/Los_Angeles'"); // a client/server zone far from Bangkok must not shift the date
  const r = await as(A, () => save(ROOM_A, [item(D1, 0), item(D2, 0), item(D3, 0)]));
  assert.equal(r.status, "saved");
  assert.deepEqual(r.items.map((i) => [i.date, i.version, i.result]), [["2026-11-30", 1, "saved"], ["2026-12-01", 1, "saved"], ["2026-12-02", 1, "saved"]]);
  const back = await as(A, () => rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"]));
  assert.deepEqual(back.days.map((d) => d.date), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  assert.deepEqual(back.days[0].doc, JSON.parse(JSON.stringify(D1)), "document round-trips unchanged (history, roster snapshot, notes)");
  assert.equal(back.days[2].doc.rounds[0].roster.kind, "unknown");
  const direct = await as(A, () => db.query<{ d: string }>("select to_char(check_date, 'YYYY-MM-DD') d from public.routine_check_days where classroom_id = $1 order by 1", [ROOM_A]));
  assert.deepEqual(direct.rows.map((x) => x.d), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  await db.exec("reset timezone");
});

test("empty room the teacher owns works (no students); activity set saves", async () => {
  const empty: CheckDay = { v: 1, roomId: ROOM_A_EMPTY, date: "2026-11-09", rounds: [], dayOff: {}, reviewed: {} };
  assert.equal((await as(A, () => save(ROOM_A_EMPTY, [item(empty, 0)]))).status, "saved");
  const acts = await as(A, () => rpc("routine_save_activities", [ROOM_A_EMPTY, 0, JSON.stringify(fx.activities), randomUUID()]));
  assert.deepEqual([acts.status, acts.version], ["saved", 1]);
});

test("A/B isolation: B cannot read, list, update or write A's room; ledger invisible", async () => {
  await as(B, async () => {
    assert.equal(await count("public.routine_check_days"), 0);
    assert.equal(await count("public.routine_activity_sets"), 0);
    assert.equal(await count("public.routine_sync_ledger"), 0);
    await rejects(rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"]), /routine_forbidden/);
    await rejects(save(ROOM_A, [item(forRoom(D1, ROOM_A), 1)]), /routine_forbidden/);
    const upd = await db.query("update public.routine_check_days set version = version + 1, last_mutation_id = gen_random_uuid() where classroom_id = $1", [ROOM_A]);
    assert.equal(upd.affectedRows, 0, "update of another owner's rows touches nothing");
    await rejects(db.query("insert into public.routine_check_days (classroom_id, check_date, doc, version, last_mutation_id) values ($1, '2026-12-10', $2, 1, gen_random_uuid())", [ROOM_A, JSON.stringify({ ...D1, date: "2026-12-10" })]), /row-level security/);
  });
  assert.equal(await as(A, () => count("public.routine_check_days", "classroom_id = $1", [ROOM_A])), 3, "A's data untouched");
});

test("fake owner / another room's UUID / unknown room / moving a row to another room are refused", async () => {
  const doc = { ...D1, roomId: ROOM_A, date: "2026-12-11" };
  await as(A, async () => {
    await rejects(db.query("insert into public.routine_check_days (owner_id, classroom_id, check_date, doc, version, last_mutation_id) values ($1, $2, '2026-12-11', $3, 1, gen_random_uuid())", [B, ROOM_A, JSON.stringify(doc)]), /row-level security|routine_forbidden/);
    await rejects(save(ROOM_B, [item({ ...D1, roomId: ROOM_B, date: "2026-12-11" }, 0)]), /routine_forbidden/);
    await rejects(save(NO_ROOM, [item({ ...D1, roomId: NO_ROOM, date: "2026-12-11" }, 0)]), /routine_forbidden/);
    await rejects(db.query("update public.routine_check_days set classroom_id = $1, version = version + 1, last_mutation_id = gen_random_uuid() where check_date = '2026-11-30' and classroom_id = $2", [ROOM_A_EMPTY, ROOM_A]), /routine_immutable/);
    await rejects(db.query("update public.routine_check_days set owner_id = $1, version = version + 1, last_mutation_id = gen_random_uuid() where check_date = '2026-11-30' and classroom_id = $2", [B, ROOM_A]), /routine_immutable|row-level security/);
    await rejects(db.query("update public.routine_check_days set check_date = '2026-12-20', version = version + 1, last_mutation_id = gen_random_uuid() where check_date = '2026-11-30' and classroom_id = $1", [ROOM_A]), /routine_immutable/);
    // document that claims another room/date than its row
    await rejects(save(ROOM_A, [item({ ...D1, roomId: ROOM_B, date: "2026-12-12" }, 0)]), /routine_invalid: day roomId/);
    await rejects(save(ROOM_A, [{ ...item({ ...D1, date: "2026-12-12" }, 0), date: "2026-12-13" }]), /routine_invalid: day date/);
  });
});

test("no session: anon has no table or RPC access; authenticated without a subject (expired) is refused", async () => {
  await as("anon", async () => {
    await rejects(db.query("select * from public.routine_check_days"), /permission denied/);
    await rejects(rpc("routine_save_days", [ROOM_A, JSON.stringify([item(D1, 1)])]), /permission denied/);
    await rejects(rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"]), /permission denied/);
  });
  await as("expired", async () => {
    assert.equal(await count("public.routine_check_days"), 0);
    await rejects(save(ROOM_A, [item(D1, 1)]), /routine_unauthenticated/);
    await rejects(rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"]), /routine_unauthenticated/);
  });
});

test("resend: same mutation id + same content = duplicate, no extra row/version/ledger; same id with other content = error, nothing changes", async () => {
  const edited = must(setMarks(D2, D2.rounds[0].id, [{ studentId: fx.sid(3), mark: { status: "present" } }], { ...ctx, rosterIds: [fx.sid(1), fx.sid(2), fx.sid(3), fx.sid(4)] }));
  const mid = randomUUID();
  const first = await as(A, () => save(ROOM_A, [item(edited, 1, mid)]));
  assert.deepEqual(first.items[0], { date: "2026-12-01", version: 2, result: "saved" });
  const ledger = await count("public.routine_sync_ledger");
  const again = await as(A, () => save(ROOM_A, [item(edited, 1, mid)]));
  assert.equal(again.status, "saved");
  assert.deepEqual(again.items[0], { date: "2026-12-01", version: 2, result: "duplicate" });
  assert.equal(await count("public.routine_sync_ledger"), ledger, "no second ledger row");
  assert.equal(await count("public.routine_check_days", "check_date = '2026-12-01' and version = 2"), 1);
  await rejects(as(A, () => save(ROOM_A, [item({ ...edited, reviewed: { x: { at: ctx.at, by: "t", signature: "s" } } } as CheckDay, 2, mid)])), /routine_mutation_reused/);
  assert.equal(await count("public.routine_check_days", "check_date = '2026-12-01' and version = 2"), 1);
});

test("two devices: stale version gets conflict with the server copy and never overwrites; direct stale/unversioned writes also fail", async () => {
  // device 1 saves v2 of 30 Nov (edit after confirm → history grows)
  const dev1 = must(setMarks(D1, D1.rounds[0].id, [{ studentId: fx.sid(2), mark: { status: "leave", leaveType: "personal" } }], ctx));
  assert.equal((await as(A, () => save(ROOM_A, [item(dev1, 1)]))).items[0].version, 2);
  // device 2 still holds v1 and edits something else
  const dev2 = must(setMarks(D1, D1.rounds[0].id, [{ studentId: fx.sid(1), mark: { status: "absent" } }], ctx));
  const c = await as(A, () => save(ROOM_A, [item(dev2, 1)]));
  assert.equal(c.status, "conflict");
  assert.deepEqual([c.items[0].date, c.items[0].expectedVersion, c.items[0].serverVersion], ["2026-11-30", 1, 2]);
  assert.deepEqual(c.items[0].serverDoc, JSON.parse(JSON.stringify(dev1)), "server copy returned for review");
  const now = await as(A, () => rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-11-30"]));
  assert.equal(now.days[0].version, 2);
  assert.equal(now.days[0].doc.rounds[0].marks[fx.sid(2)].status, "leave", "device 1's change kept");
  assert.equal(now.days[0].doc.rounds[0].marks[fx.sid(1)].status, "present", "device 2's stale change not applied");
  await as(A, async () => {
    const stale = await db.query("update public.routine_check_days set doc = $1, version = 2, last_mutation_id = gen_random_uuid() where classroom_id = $2 and check_date = '2026-11-30' and version = 1", [JSON.stringify(dev2), ROOM_A]);
    assert.equal(stale.affectedRows, 0, "PostgREST-style update filtered on the old version matches nothing");
    await rejects(db.query("update public.routine_check_days set doc = $1, last_mutation_id = gen_random_uuid() where classroom_id = $2 and check_date = '2026-11-30'", [JSON.stringify(dev2), ROOM_A]), /routine_version/);
    await rejects(db.query("update public.routine_check_days set doc = $1, version = 9, last_mutation_id = gen_random_uuid() where classroom_id = $2 and check_date = '2026-11-30'", [JSON.stringify(dev2), ROOM_A]), /routine_version/);
  });
});

test("all-or-nothing: one conflicting item or one invalid item = no item written", async () => {
  const before = JSON.stringify((await db.query("select check_date, version from public.routine_check_days order by 1, 2")).rows);
  const ledger = await count("public.routine_sync_ledger");
  const n1 = { ...D1, date: "2026-12-14", rounds: [] } as CheckDay;
  const n2 = { ...D1, date: "2026-12-15", rounds: [] } as CheckDay;
  const conflict = await as(A, () => save(ROOM_A, [item(n1, 0), item(D2, 1) /* server is at 2 */, item(n2, 0)]));
  assert.equal(conflict.status, "conflict");
  assert.deepEqual(conflict.items.map((i) => i.date), ["2026-12-01"]);
  await rejects(as(A, () => save(ROOM_A, [item(n1, 0), item(n2, 0), item({ ...n2, date: "2026-12-16", v: 2 } as unknown as CheckDay, 0)])), /routine_invalid: day version/);
  await rejects(as(A, () => save(ROOM_A, [item(n1, 0), item({ ...n2, rounds: [{ id: "x" }] } as unknown as CheckDay, 0)])), /routine_invalid: round x/);
  assert.equal(JSON.stringify((await db.query("select check_date, version from public.routine_check_days order by 1, 2")).rows), before, "no partial write");
  assert.equal(await count("public.routine_sync_ledger"), ledger);
});

test("history: confirmed rounds cannot be removed, reverted, renamed or have history/roster rewritten; drafts can be discarded; intentional clears persist", async () => {
  const cur = (await as(A, () => rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-11-30"]))).days[0];
  const doc = cur.doc as CheckDay;
  const v = cur.version as number;
  const confirmed = doc.rounds.find((r) => r.state === "confirmed")!;
  const draft = doc.rounds.find((r) => r.state === "draft")!;
  const tryDoc = (d: CheckDay) => as(A, () => save(ROOM_A, [item(d, v)]));
  await rejects(tryDoc({ ...doc, rounds: doc.rounds.filter((r) => r.id !== confirmed.id) }), /routine_history: confirmed round .* removed/);
  await rejects(tryDoc({ ...doc, rounds: doc.rounds.map((r) => (r.id === confirmed.id ? { ...r, state: "draft" as const } : r)) }), /removed or reverted|draft must have confirmedAt/);
  await rejects(tryDoc({ ...doc, rounds: doc.rounds.map((r) => (r.id === confirmed.id ? { ...r, activityName: "ชื่อใหม่" } : r)) }), /activity cannot change/);
  await rejects(tryDoc({ ...doc, rounds: doc.rounds.map((r) => (r.id === confirmed.id ? { ...r, history: [] } : r)) }), /history (cannot be rewritten|must start with its confirm event)/);
  await rejects(tryDoc({ ...doc, rounds: doc.rounds.map((r) => (r.id === confirmed.id ? { ...r, roster: { kind: "unknown" as const, note: "x" } } : r)) }), /roster snapshot/);
  // a real edit after confirm appends history and is accepted, including an intentional clear of a mark
  const cleared = must(setMarks(doc, confirmed.id, [{ studentId: fx.sid(3), mark: null }], ctx));
  const discarded = must(discardDraftRound(cleared, draft.id));
  const ok = await tryDoc(discarded);
  assert.equal(ok.status, "saved");
  const back = (await as(A, () => rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-11-30"]))).days[0].doc as CheckDay;
  const r = back.rounds.find((x) => x.id === confirmed.id)!;
  assert.equal(r.marks[fx.sid(3)], undefined, "cleared mark stays cleared (no merge-back)");
  assert.ok(r.history.length > confirmed.history.length, "history appended");
  assert.equal(back.rounds.some((x) => x.id === draft.id), false, "draft discarded");
  assert.ok(back.rounds.find((x) => x.id === confirmed.id)!.marks[fx.sid(5)], "mark of the student who moved out is kept");
});

test("students leaving / activities hidden never remove history; activities cannot be deleted or re-kinded; names only grow", async () => {
  await db.exec(`delete from public.students where id = '${fx.sid(2)}'`); // existing module deletes a student
  const back = (await as(A, () => rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"])));
  assert.equal(back.days.length, 3);
  assert.ok(back.days[1].doc.rounds[0].marks[fx.sid(2)], "result of a removed student still there");
  const s0 = await as(A, () => rpc("routine_save_activities", [ROOM_A, 0, JSON.stringify(fx.activities), randomUUID()]));
  assert.equal(s0.version, 1);
  const hidden = must(setActivityHidden(fx.activities, "default:teeth", true));
  const renamed = must(renameActivity(hidden, "default:class", "เข้าเรียนคาบเช้า", "2026-12-05T00:00:00.000Z"));
  const s1 = await as(A, () => rpc("routine_save_activities", [ROOM_A, 1, JSON.stringify(renamed), randomUUID()]));
  assert.deepEqual([s1.status, s1.version], ["saved", 2]);
  const save3 = (acts: RoutineActivity[]) => as(A, () => rpc("routine_save_activities", [ROOM_A, 2, JSON.stringify(acts), randomUUID()]));
  await rejects(save3(renamed.filter((a) => a.id !== "default:teeth")), /cannot be removed/);
  await rejects(save3(renamed.map((a) => (a.id === "default:milk" ? { ...a, kind: "attendance" as const } : a))), /kind\/createdAt cannot change/);
  await rejects(save3(renamed.map((a) => (a.id === "default:class" ? { ...a, names: a.names.slice(-1) } : a))), /name history/);
  await rejects(save3([...renamed, renamed[0]]), /duplicate activity id/);
  const stale = await as(A, () => rpc("routine_save_activities", [ROOM_A, 1, JSON.stringify(renamed), randomUUID()]));
  assert.deepEqual([stale.status, stale.serverVersion], ["conflict", 2]);
});

test("no delete from the client (owner included); ledger is read-only for clients", async () => {
  await as(A, async () => {
    await rejects(db.query("delete from public.routine_check_days where classroom_id = $1", [ROOM_A]), /permission denied/);
    await rejects(db.query("delete from public.routine_activity_sets"), /permission denied/);
    await rejects(db.query("insert into public.routine_sync_ledger (owner_id, mutation_id, entity, classroom_id, version, body, body_hash) values ($1, gen_random_uuid(), 'activities', $2, 1, '[]', 'x')", [A, ROOM_A]), /permission denied/);
    await rejects(db.query("update public.routine_sync_ledger set version = 99"), /permission denied/);
    await rejects(db.query("delete from public.routine_sync_ledger"), /permission denied/);
    assert.ok((await count("public.routine_sync_ledger")) >= 8, "every accepted write is in the ledger");
  });
});

test("room deleted by the existing module: history rows stay (no cascade) but are unreadable; a new room re-using the UUID by B sees nothing", async () => {
  const rows = await count("public.routine_check_days", "classroom_id = $1", [ROOM_A]);
  await db.exec(`delete from public.classrooms where id = '${ROOM_A}'`);
  assert.equal(await count("public.routine_check_days", "classroom_id = $1", [ROOM_A]), rows, "no cascade delete of history");
  assert.equal(await as(A, () => count("public.routine_check_days", "classroom_id = $1", [ROOM_A])), 0, "not readable without owning the room");
  await db.exec(`insert into public.classrooms (id, room_name, subject_name, user_id) values ('${ROOM_A}', 'B reuse', 'x', '${B}')`);
  await as(B, async () => {
    assert.equal(await count("public.routine_check_days"), 0);
    const r = await rpc("routine_load_range", [ROOM_A, "2026-11-30", "2026-12-02"]);
    assert.deepEqual(r.days, []);
    assert.equal(r.activities, null);
  });
});

test("rollback stage 1: removes client access, keeps every row in place + private backups; legacy tables untouched", async () => {
  const days = await count("public.routine_check_days");
  const stage1 = ROLLBACK.split("-- ── Stage 2")[0];
  await db.exec(stage1);
  await as(A, async () => {
    await rejects(db.query("select * from public.routine_check_days"), /permission denied/);
    await rejects(rpc("routine_load_range", [ROOM_A_EMPTY, "2026-11-01", "2026-11-30"]), /does not exist/);
  });
  assert.equal(await count("public.routine_check_days"), days);
  assert.equal(await count("private.routine_check_days_backup_r7a"), days);
  assert.equal(JSON.stringify((await db.query("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where tablename in ('classrooms','students','attendance') order by 1,2")).rows), policiesBefore);
});

test("rollback stage 2 (hard): new objects gone, backups kept, legacy untouched; the migration can be applied again afterwards", async () => {
  const backup = await count("private.routine_check_days_backup_r7a");
  const stage2 = ROLLBACK.split("-- ── Stage 2")[1].split("\n").filter((l) => l.startsWith("-- ") && !/^-- (The|──|Verify)/.test(l)).map((l) => l.slice(3)).join("\n");
  assert.match(stage2, /drop table if exists public\.routine_check_days;/);
  await db.exec(stage2);
  const left = await db.query("select relname from pg_class where relname in ('routine_check_days','routine_activity_sets','routine_sync_ledger')");
  assert.deepEqual(left.rows, []);
  const fns = await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('private', 'public') and (p.proname like 'routine\_%' or p.proname = 'jsonb_is_prefix')");
  assert.deepEqual(fns.rows, [], "every function of the migration is dropped");
  assert.equal(await count("private.routine_check_days_backup_r7a"), backup);
  assert.equal(JSON.stringify((await db.query("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where tablename in ('classrooms','students','attendance') order by 1,2")).rows), policiesBefore);
  await db.exec(MIGRATION);
  const empty: CheckDay = { v: 1, roomId: ROOM_A_EMPTY, date: "2026-11-10", rounds: [], dayOff: {}, reviewed: {} };
  assert.equal((await as(A, () => save(ROOM_A_EMPTY, [item(empty, 0)]))).status, "saved");
});
