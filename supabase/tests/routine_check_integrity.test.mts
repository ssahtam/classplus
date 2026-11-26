// Usage: npx tsx --test supabase/tests/routine_check_integrity.test.mts
// SYSTEM-12A1 — the database must only accept documents the app can open (isCheckDay / isActivity) and every change to a
// confirmed round must carry history that matches the change. REAL migration on local Postgres (PGlite) — not Live.
// Valid documents come from the real domain (startRound/setMarks/confirmRound/discardDraftRound, addActivity…) and the real
// legacy importer; invalid ones are those documents with one field changed. Both RPC and direct table writes are checked.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalFixture } from "../../scripts/fixtures/routine-export-fixtures";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "../../scripts/fixtures/supabase-roster-stub";
import {
  addActivity,
  confirmRound,
  defaultActivities,
  discardDraftRound,
  emptyDay,
  isActivity,
  isCheckDay,
  setMarks,
  startRound,
  type CheckDay,
  type CheckRound,
  type RoutineActivity,
} from "../../src/lib/routine-check/domain";
import { listStudents } from "../../src/lib/roster/roster";
import { verifyRoomAccess, loadCheckDay } from "../../src/lib/account-storage/routine-check-store";
import { importLegacyRoutineDays, LEGACY_ROUTINE_PREFIXES } from "../../src/lib/account-storage/legacy-routine-checks";
import type { StorageLike } from "../../src/lib/account-storage/account-storage";
import { A, rejectsWith, setupDb, type RpcOut } from "./pglite-harness";

const ROOM = "a0000000-0000-4000-8000-0000000000f1";
const fx = normalFixture();
const S = fx.sid;
const ROSTER = [S(1), S(2), S(3), S(5)];
const ctx = (at: string, rosterIds = ROSTER) => ({ by: "teacher-a", at, rosterIds });
const must = <T,>(r: { ok: true; value: T } | { ok: false; message: string }): T => {
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const forRoom = (d: CheckDay): CheckDay => ({ ...clone(d), roomId: ROOM });

let h: Awaited<ReturnType<typeof setupDb>>;
const asA = <T,>(fn: () => Promise<T>) => h.as(A, fn);
const saveDays = (docs: Array<{ doc: CheckDay; v: number }>) => asA(() => h.save(ROOM, docs.map((d) => h.item(d.doc, d.v))));
const directInsert = (doc: unknown, date: string) =>
  asA(() => h.db.query("insert into public.routine_check_days (classroom_id, check_date, doc, version, last_mutation_id) values ($1, $2, $3, 1, gen_random_uuid())", [ROOM, date, JSON.stringify(doc)]));
const directUpdate = (doc: unknown, date: string, from: number) =>
  asA(() =>
    h.db.query("update public.routine_check_days set doc = $1, version = $2, last_mutation_id = gen_random_uuid() where classroom_id = $3 and check_date = $4 and version = $5", [
      JSON.stringify(doc),
      from + 1,
      ROOM,
      date,
      from,
    ])
  );
async function load(date: string) {
  const r = (await asA(() => h.rpc("routine_load_range", [ROOM, date, date]))) as RpcOut;
  return r.days[0] as { date: string; version: number; doc: CheckDay };
}
/** refused through BOTH the RPC and direct table DML, and nothing changed (rows, versions, ledger) */
async function refusedEverywhere(doc: unknown, re: RegExp, existing: { date: string; version: number } | null) {
  const date = existing?.date ?? (doc as CheckDay).date;
  const before = await h.fingerprint();
  await rejectsWith(asA(() => h.save(ROOM, [h.item(doc as CheckDay, existing?.version ?? 0)])), re);
  await rejectsWith(existing ? directUpdate(doc, date, existing.version) : directInsert(doc, date), re);
  assert.equal(await h.fingerprint(), before, "no row / version / ledger change");
}
const round = (d: CheckDay, id: string) => d.rounds.find((r) => r.id === id)!;
const withRound = (d: CheckDay, id: string, f: (r: CheckRound) => CheckRound): CheckDay => ({ ...d, rounds: d.rounds.map((r) => (r.id === id ? f(clone(r)) : r)) });

// ── documents from the real domain ───────────────────────────────────────────────────────────────────────
const D1 = forRoom(fx.days[0]); // 2026-11-30: confirmed rounds, a draft, a day-off, a student who later moved out (sid5)
const D2 = forRoom(fx.days[1]); // 2026-12-01
const D3 = forRoom(fx.days[2]); // 2026-12-02: confirmed with unknown roster
const CLASS1 = "default:class#1";

before(async () => {
  h = await setupDb(
    `insert into public.classrooms (id, room_name, subject_name, user_id) values ('${ROOM}', 'SYN-INT', 'ประจำชั้น', '${A}');
     insert into public.students (id, classroom_id, name, number) values ('${S(1)}', '${ROOM}', 'สังเคราะห์ 1', 1), ('${S(2)}', '${ROOM}', 'สังเคราะห์ 2', 2), ('${S(3)}', '${ROOM}', 'สังเคราะห์ 3', 3);`
  );
  for (const d of [D1, D2, D3]) assert.ok(isCheckDay(d), "fixtures are valid app documents");
  const r = await saveDays([{ doc: D1, v: 0 }, { doc: D2, v: 0 }, { doc: D3, v: 0 }]);
  assert.equal(r.status, "saved");
});

// ── PM findings A / B / C ─────────────────────────────────────────────────────────────────────────────────
test("A: changing a confirmed round's marks while history stays the same is refused (RPC + direct UPDATE)", async () => {
  const cur = await load("2026-11-30");
  const tampered = withRound(cur.doc, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(2)]: { status: "present", source: "teacher" } } }));
  await refusedEverywhere(tampered, /routine_history: confirmed round default:class#1 marks do not match its history/, cur);
  const cleared = withRound(cur.doc, CLASS1, (r) => {
    delete r.marks[S(3)];
    return r;
  });
  await refusedEverywhere(cleared, /marks do not match its history/, cur);
});

test("B: emptying a confirmed round's roster.studentIds without a roster change is refused (RPC + direct UPDATE)", async () => {
  const cur = await load("2026-11-30");
  const tampered = withRound(cur.doc, CLASS1, (r) => ({ ...r, roster: { ...r.roster, studentIds: [] } as CheckRound["roster"] }));
  await refusedEverywhere(tampered, /routine_history: confirmed round default:class#1 roster/, cur);
});

test("C: a new document with invalid capturedAt and a routine status in an attendance round is refused (RPC + direct INSERT) — and the app rejects it too", async () => {
  const base = forRoom({ ...fx.days[1], date: "2026-12-07" });
  const bad = withRound(base, CLASS1, (r) => ({ ...r, roster: { ...r.roster, capturedAt: "invalid-date" } as CheckRound["roster"], marks: { ...r.marks, [S(1)]: { status: "done", source: "teacher" } } }));
  assert.equal(isCheckDay(bad), false);
  await refusedEverywhere(bad, /routine_invalid/, null);
  const onlyDate = withRound(base, CLASS1, (r) => ({ ...r, roster: { ...r.roster, capturedAt: "invalid-date" } as CheckRound["roster"] }));
  assert.equal(isCheckDay(onlyDate), false);
  await refusedEverywhere(onlyDate, /routine_invalid: round default:class#1 roster/, null);
  const onlyStatus = withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "done", source: "teacher" } } }));
  assert.equal(isCheckDay(onlyStatus), false);
  await refusedEverywhere(onlyStatus, /routine_invalid: round default:class#1 mark/, null);
});

// ── document invariants (each mirrors domain isCheckDay / validateMark) ──────────────────────────────────
test("document invariants: every malformed variant the app would reject is refused; nothing written", async () => {
  const base = forRoom({ ...fx.days[1], date: "2026-12-08" });
  const variants: Array<[string, CheckDay | Record<string, unknown>]> = [
    ["v as string", { ...base, v: "1" }],
    ["date not a real day", { ...base, date: "2026-02-30" }],
    ["late time without late", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "present", source: "teacher", arrivedAt: "08:40" } } }))],
    ["late on absent", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(3)]: { status: "absent", source: "teacher", late: true } } }))],
    ["bad time format", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "present", source: "teacher", late: true, arrivedAt: "8:40" } } }))],
    ["left early on routine", withRound(base, "default:milk#1", (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "done", source: "teacher", leftEarly: true } } }))],
    ["leaveType on present", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "present", source: "teacher", leaveType: "sick" } } }))],
    ["exemptReason on done", withRound(base, "default:milk#1", (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "done", source: "teacher", exemptReason: "x" } } }))],
    ["unknown source", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "present", source: "robot" } as never } }))],
    ["note null", withRound(base, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "present", source: "teacher", note: null } as never } }))],
    ["round id ≠ activityId#roundNo", withRound(base, CLASS1, (r) => ({ ...r, roundNo: 2 }))],
    ["roundNo 0", { ...base, rounds: base.rounds.map((r) => (r.id === CLASS1 ? { ...r, id: "default:class#0", roundNo: 0 } : r)) }],
    ["confirmed without confirmedBy", withRound(base, CLASS1, (r) => ({ ...r, confirmedBy: null }))],
    ["draft with confirmedAt", withRound(forRoom({ ...fx.days[0], date: "2026-12-08" }), "default:lunch#1", (r) => ({ ...r, confirmedAt: "2026-12-08T02:00:00.000Z" }))],
    ["draft missing confirmedAt key", withRound(forRoom({ ...fx.days[0], date: "2026-12-08" }), "default:lunch#1", (r) => {
      delete (r as Partial<CheckRound>).confirmedAt;
      return r;
    })],
    ["createdAt invalid", withRound(base, CLASS1, (r) => ({ ...r, createdAt: "yesterday" }))],
    ["origin unknown", withRound(base, CLASS1, (r) => ({ ...r, origin: { kind: "import" } as never }))],
    ["history entry bad action", withRound(base, CLASS1, (r) => ({ ...r, history: [...r.history, { at: r.history[0].at, by: "t", action: "edit", studentId: S(1), before: null, after: null }] as never }))],
    ["history before missing", withRound(base, CLASS1, (r) => ({ ...r, history: [{ ...r.history[0], before: undefined }] as never }))],
    ["roster changes null", withRound(base, CLASS1, (r) => ({ ...r, roster: { ...r.roster, changes: null } as never }))],
    ["roster unknown without note", withRound(base, CLASS1, (r) => ({ ...r, roster: { kind: "unknown" } as never }))],
    ["dayOff entry bad at", { ...base, dayOff: { "default:teeth": { at: "?", by: "t" } } }],
    ["reviewed without signature", { ...base, reviewed: { x: { at: "2026-12-08T02:00:00.000Z", by: "t" } } }],
  ];
  for (const [name, doc] of variants) {
    assert.equal(isCheckDay(doc), false, `${name}: the app rejects it`);
    const date = "2026-12-08"; // row date; the document's own date may be the broken field
    const before = await h.fingerprint();
    await rejectsWith(asA(() => h.save(ROOM, [{ date, expectedVersion: 0, doc, mutationId: crypto.randomUUID() }])), /routine_invalid/).catch((e) => {
      throw new Error(`${name}: ${e.message}`);
    });
    await rejectsWith(directInsert(doc, date), /routine_invalid/).catch((e) => {
      throw new Error(`${name} (direct): ${e.message}`);
    });
    assert.equal(await h.fingerprint(), before, `${name}: nothing written`);
  }
  // duplicates that would distort totals (the app's summaries count roster length and round ids)
  const dupRoster = withRound(base, CLASS1, (r) => ({ ...r, roster: { ...r.roster, studentIds: [S(1), S(1), S(2)] } as CheckRound["roster"] }));
  await refusedEverywhere(dupRoster, /routine_invalid: round default:class#1 roster/, null);
  const dupRound = { ...base, rounds: [...base.rounds, base.rounds[0]] };
  assert.equal(isCheckDay(dupRound), false);
  await refusedEverywhere(dupRound, /routine_invalid: duplicate round id/, null);
});

// ── confirmed-round edits must match their history ────────────────────────────────────────────────────
test("valid edit after confirm: set + clear through setMarks (history matches delta) is saved and opens in the app", async () => {
  const cur = await load("2026-11-30");
  const edited = must(setMarks(cur.doc, CLASS1, [{ studentId: S(2), mark: { status: "leave", leaveType: "personal" } }, { studentId: S(3), mark: null }], ctx("2026-12-04T03:00:00.000Z")));
  const r = await saveDays([{ doc: edited, v: cur.version }]);
  assert.equal(r.status, "saved");
  const back = await load("2026-11-30");
  assert.ok(isCheckDay(back.doc), "stored document passes the app validator");
  assert.equal(round(back.doc, CLASS1).marks[S(3)], undefined, "clear kept");
  assert.equal(round(back.doc, CLASS1).marks[S(5)].status, "present", "moved-out student's result kept");
  assert.deepEqual(round(back.doc, CLASS1).history.slice(-2).map((e) => [e.action, e.studentId]), [["set", S(2)], ["clear", S(3)]]);
});

test("forged history is refused: wrong before, after ≠ marks, set entry with no real change, confirm again, non-teacher source, rewritten old entry", async () => {
  const cur = await load("2026-11-30");
  const r0 = round(cur.doc, CLASS1);
  const at = "2026-12-04T04:00:00.000Z";
  const entry = (studentId: string, before: unknown, after: unknown, action = after ? "set" : "clear") => ({ at, by: "teacher-a", action, studentId, before, after });
  const m1 = r0.marks[S(1)];
  const newM = { status: "absent", source: "teacher" };
  const cases: Array<[string, CheckDay, RegExp]> = [
    ["wrong before", withRound(cur.doc, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: newM as never }, history: [...r.history, entry(S(1), { status: "leave", source: "teacher" }, newM)] as never })), /history does not match/],
    ["after ≠ marks", withRound(cur.doc, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "leave", source: "teacher" } }, history: [...r.history, entry(S(1), m1, newM)] as never })), /marks do not match its history/],
    ["history claims a change marks do not have", withRound(cur.doc, CLASS1, (r) => ({ ...r, history: [...r.history, entry(S(1), m1, newM)] as never })), /marks do not match its history/],
    ["no-op entry", withRound(cur.doc, CLASS1, (r) => ({ ...r, history: [...r.history, entry(S(1), m1, m1)] as never })), /history/],
    ["second confirm", withRound(cur.doc, CLASS1, (r) => ({ ...r, history: [...r.history, { at, by: "teacher-a", action: "confirm", studentId: null, before: null, after: null }] as never })), /history/],
    ["bulk source after confirm", withRound(cur.doc, CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "absent", source: "bulk" } }, history: [...r.history, entry(S(1), m1, { status: "absent", source: "bulk" })] as never })), /history/],
    ["old entry rewritten", withRound(cur.doc, CLASS1, (r) => ({ ...r, history: r.history.map((e, i) => (i === 1 ? { ...e, by: "someone-else" } : e)) })), /history cannot be rewritten/],
    ["old entry removed", withRound(cur.doc, CLASS1, (r) => ({ ...r, history: r.history.slice(1) })), /history/],
    ["confirmedAt changed", withRound(cur.doc, CLASS1, (r) => ({ ...r, confirmedAt: at })), /routine_(history|invalid)/],
  ];
  for (const [name, doc, re] of cases) await refusedEverywhere(doc, re, cur).catch((e) => assert.fail(`${name}: ${e.message}`));
});

test("student added after confirm: setMarks extends the roster with a matching change (saved) · forged roster deltas refused", async () => {
  const cur = await load("2026-11-30");
  const withNew = [...ROSTER, S(4)];
  const added = must(setMarks(cur.doc, CLASS1, [{ studentId: S(4), mark: { status: "present" } }], ctx("2026-12-05T01:00:00.000Z", withNew)));
  const r = round(added, CLASS1).roster;
  assert.ok(r.kind === "verified" && r.changes?.at(-1)?.added.includes(S(4)), "domain recorded the change");
  // forged: added to studentIds without a change · change for a student with no new mark · capturedAt moved · removal after confirm
  const noChange = withRound(added, CLASS1, (x) => ({ ...x, roster: { ...x.roster, changes: (x.roster as { changes?: unknown[] }).changes?.slice(0, -1) } as never }));
  await refusedEverywhere(noChange, /roster/, cur);
  const ghost = withRound(added, CLASS1, (x) => {
    const ro = x.roster as Extract<CheckRound["roster"], { kind: "verified" }>;
    return { ...x, roster: { ...ro, studentIds: [...ro.studentIds, S(6)], changes: [...(ro.changes ?? []).slice(0, -1), { ...ro.changes!.at(-1)!, added: [S(4), S(6)] }] } };
  });
  await refusedEverywhere(ghost, /roster/, cur);
  const moved = withRound(added, CLASS1, (x) => ({ ...x, roster: { ...x.roster, capturedAt: "2026-12-05T01:00:00.000Z" } as never }));
  await refusedEverywhere(moved, /roster/, cur);
  const removal = withRound(added, CLASS1, (x) => {
    const ro = x.roster as Extract<CheckRound["roster"], { kind: "verified" }>;
    return { ...x, roster: { ...ro, studentIds: ro.studentIds.filter((id) => id !== S(5)), changes: [...(ro.changes ?? []), { at: "2026-12-05T01:00:00.000Z", by: "t", added: [], removed: [S(5)], reason: "confirm-roster-check" as const }] } };
  });
  await refusedEverywhere(removal, /roster/, cur);
  // the real one is accepted and opens in the app
  assert.equal((await saveDays([{ doc: added, v: cur.version }])).status, "saved");
  const back = await load("2026-11-30");
  assert.ok(isCheckDay(back.doc));
  assert.ok((round(back.doc, CLASS1).roster as { studentIds: string[] }).studentIds.includes(S(4)));
});

test("drafts stay free: edit a draft without history, confirm it (with roster check), discard another draft, start + discard a new one", async () => {
  let cur = await load("2026-11-30");
  // draft lunch#1: change marks freely (no history needed for drafts)
  let doc = must(setMarks(cur.doc, "default:lunch#1", [{ studentId: S(2), mark: { status: "not_done" } }, { studentId: S(1), mark: null }], ctx("2026-12-05T02:00:00.000Z")));
  assert.equal(round(doc, "default:lunch#1").history.length, 0);
  assert.equal((await saveDays([{ doc, v: cur.version }])).status, "saved");
  cur = await load("2026-11-30");
  // a draft with forged history is not a valid document
  const forged = withRound(cur.doc, "default:lunch#1", (r) => ({ ...r, history: [{ at: "2026-12-05T02:00:00.000Z", by: "t", action: "set", studentId: S(2), before: null, after: { status: "done", source: "teacher" } }] }));
  await refusedEverywhere(forged, /routine_invalid: round default:lunch#1 draft/, cur);
  // confirm the draft — S(5) left the room before confirm and has no mark → removed by the domain's roster check
  doc = must(confirmRound(cur.doc, "default:lunch#1", ctx("2026-12-05T03:00:00.000Z", [S(1), S(2), S(3), S(4)])));
  assert.equal((await saveDays([{ doc, v: cur.version }])).status, "saved");
  cur = await load("2026-11-30");
  assert.equal(round(cur.doc, "default:lunch#1").state, "confirmed");
  // start a new draft round and discard it again
  const act = fx.activities.find((a) => a.id === "default:milk")!;
  const started = must(startRound(cur.doc, act, ctx("2026-12-05T04:00:00.000Z")));
  assert.equal((await saveDays([{ doc: started.day, v: cur.version }])).status, "saved");
  cur = await load("2026-11-30");
  const discarded = must(discardDraftRound(cur.doc, started.round.id));
  assert.equal((await saveDays([{ doc: discarded, v: cur.version }])).status, "saved");
  const back = await load("2026-11-30");
  assert.ok(isCheckDay(back.doc));
  assert.equal(back.doc.rounds.some((r) => r.id === started.round.id), false);
});

test("legacy import (real importer, unknown roster, legacy-unverified drafts) saves, opens in the app, and can be confirmed later", async () => {
  const user: StubUser = { id: A, email: "a@test.local", token: "token-a-12a1" };
  const stub = createSupabaseRosterStub([user], {
    classrooms: [{ id: ROOM, room_name: "SYN-INT", subject_name: "ประจำชั้น", user_id: A }],
    students: [1, 2, 3].map((n) => ({ id: S(n), classroom_id: ROOM, name: `SYN ${n}`, number: n, points: 0 })),
    attendance: [],
  });
  const client = createServerClient("http://127.0.0.1:54397", STUB_ANON_KEY, {
    cookies: { getAll: () => [{ name: "sb-127-auth-token", value: stubSessionCookieValue(user) }], setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  const access = must(verifyRoomAccess({ userId: A, roomId: ROOM, roster: await listStudents(client, [ROOM], { expectedUserId: A }) }));
  const mem = new Map<string, string>();
  const storage: StorageLike = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
  const LDATE = "2026-11-16";
  storage.setItem(`${LEGACY_ROUTINE_PREFIXES.attendance}${ROOM}_${LDATE}`, JSON.stringify({ [S(1)]: "present", [S(2)]: "late", [S(3)]: "absent" }));
  storage.setItem(`${LEGACY_ROUTINE_PREFIXES.routines}${ROOM}_${LDATE}`, JSON.stringify({ [S(1)]: { milk: true, teeth: false } }));
  assert.deepEqual(must(importLegacyRoutineDays(storage, access, [LDATE], new Date("2026-11-20T01:00:00.000Z"))).imported, [LDATE]);
  const legacy = must(loadCheckDay(access, LDATE, storage));
  assert.ok(legacy.rounds.every((r) => r.roster.kind === "unknown" && r.origin.kind === "legacy-unverified" && r.state === "draft"));
  assert.equal((await saveDays([{ doc: legacy, v: 0 }])).status, "saved");
  let back = await load(LDATE);
  assert.ok(isCheckDay(back.doc), "legacy document opens in the app");
  assert.deepEqual(back.doc, JSON.parse(JSON.stringify(legacy)));
  const confirmed = must(confirmRound(back.doc, CLASS1, ctx("2026-11-20T02:00:00.000Z", [S(1), S(2), S(3)])));
  assert.equal((await saveDays([{ doc: confirmed, v: back.version }])).status, "saved");
  back = await load(LDATE);
  assert.equal(round(back.doc, CLASS1).roster.kind, "unknown", "confirming later still does not claim a roster");
  // an unknown roster cannot be swapped for a made-up one after confirm
  const claimed = withRound(back.doc, CLASS1, (r) => ({ ...r, roster: { kind: "verified", studentIds: [S(1)], capturedAt: "2026-11-16T01:00:00.000Z" } }));
  await refusedEverywhere(claimed, /roster/, back);
});

test("multi-day batch with one invalid day writes nothing", async () => {
  const before = await h.fingerprint();
  const ok1 = forRoom({ ...emptyDay(ROOM, "2026-12-09") });
  const ok2 = forRoom({ ...fx.days[1], date: "2026-12-10" });
  const bad = withRound(forRoom({ ...fx.days[1], date: "2026-12-11" }), CLASS1, (r) => ({ ...r, marks: { ...r.marks, [S(1)]: { status: "done", source: "teacher" } } }));
  await rejectsWith(saveDays([{ doc: ok1, v: 0 }, { doc: ok2, v: 0 }, { doc: bad, v: 0 }]), /routine_invalid: round default:class#1 mark/);
  assert.equal(await h.fingerprint(), before);
  // the same batch without the bad day goes through and every stored day opens in the app
  assert.equal((await saveDays([{ doc: ok1, v: 0 }, { doc: ok2, v: 0 }])).status, "saved");
  const all = (await asA(() => h.rpc("routine_load_range", [ROOM, "2026-11-01", "2026-12-31"]))) as RpcOut;
  assert.ok(all.days.length >= 6);
  for (const d of all.days) assert.ok(isCheckDay(d.doc), `${d.date} opens in the app`);
});

test("activities: real domain lists save and open in the app · malformed activity data refused (RPC + direct INSERT)", async () => {
  const acts = must(addActivity(defaultActivities("2026-11-01T00:00:00.000Z"), { name: "ออมทรัพย์", kind: "routine", weekdays: [1, 3] }, "2026-11-02T00:00:00.000Z", "act-save"));
  const bad: Array<[string, unknown]> = [
    ["names empty", acts.map((a, i) => (i === 0 ? { ...a, names: [] } : a))],
    ["name from invalid", acts.map((a, i) => (i === 0 ? { ...a, names: [{ name: "x", from: "soon" }] } : a))],
    ["weekday 7", acts.map((a, i) => (i === 0 ? { ...a, weekdays: [1, 7] } : a))],
    ["weekday duplicate", acts.map((a, i) => (i === 0 ? { ...a, weekdays: [1, 1] } : a))],
    ["order string", acts.map((a, i) => (i === 0 ? { ...a, order: "1" } : a))],
    ["hidden missing", acts.map((a, i) => (i === 0 ? Object.fromEntries(Object.entries(a).filter(([k]) => k !== "hidden")) : a))],
    ["createdAt invalid", acts.map((a, i) => (i === 0 ? { ...a, createdAt: "?" } : a))],
    ["kind unknown", acts.map((a, i) => (i === 0 ? { ...a, kind: "meal" } : a))],
    ["empty id", acts.map((a, i) => (i === 0 ? { ...a, id: "" } : a))],
    ["not an object", [...acts, "x"]],
  ];
  for (const [name, list] of bad) {
    assert.equal((list as unknown[]).every(isActivity), false, `${name}: the app rejects it`);
    const before = await h.fingerprint();
    await rejectsWith(asA(() => h.rpc("routine_save_activities", [ROOM, 0, JSON.stringify(list), crypto.randomUUID()])), /routine_invalid/).catch((e) => assert.fail(`${name}: ${e.message}`));
    await rejectsWith(asA(() => h.db.query("insert into public.routine_activity_sets (classroom_id, activities, version, last_mutation_id) values ($1, $2, 1, gen_random_uuid())", [ROOM, JSON.stringify(list)])), /routine_invalid/).catch((e) =>
      assert.fail(`${name} (direct): ${e.message}`)
    );
    assert.equal(await h.fingerprint(), before, `${name}: nothing written`);
  }
  assert.equal((await asA(() => h.rpc("routine_save_activities", [ROOM, 0, JSON.stringify(acts), crypto.randomUUID()]))).status, "saved");
  const back = (await asA(() => h.rpc("routine_load_range", [ROOM, "2026-11-30", "2026-11-30"]))) as RpcOut;
  const list = back.activities!.activities as RoutineActivity[];
  assert.ok(list.every(isActivity) && new Set(list.map((a) => a.id)).size === list.length, "stored activities open in the app");
});
