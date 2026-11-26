import { test } from "node:test";
import assert from "node:assert/strict";
import { persistAttendance, requireAttendanceDate, attendanceDateInThailand } from "./attendancePersistence";

function fixture() {
  const students = [{ id: "s1", classroom_id: "c1" }, { id: "s2", classroom_id: "c1" }];
  const history = new Map<string, Record<string, string>>();
  const state = { deny: false, failWrite: false, failUpdate: false, updates: 0, writes: 0 };
  const client = { from(table: string) {
    let operation = "select";
    let rows: Record<string, string>[] = [];
    let ids: string[] = [];
    const chain = {
      select(_columns: string) { return chain; },
      in(_column: string, values: string[]) { ids = values; return chain; },
      eq(_column: string, _value: string) { return chain; },
      upsert(values: Record<string, string>[], options: { onConflict: string }) {
        assert.equal(options.onConflict, "student_id,date"); operation = "upsert"; rows = values; return chain;
      },
      update(_value: unknown) { operation = "update"; return chain; },
      then(resolve: (value: unknown) => unknown) {
        if (table === "classrooms") return Promise.resolve(resolve({ data: state.deny ? [] : [{ id: "c1" }], error: null }));
        if (table === "students" && operation === "select") return Promise.resolve(resolve({ data: students.filter(s => ids.includes(s.id)), error: null }));
        if (table === "students") {
          state.updates++;
          return Promise.resolve(resolve({ data: state.failUpdate ? null : ids.map(id => ({ id })), error: state.failUpdate ? { message: "failure" } : null }));
        }
        state.writes++;
        if (state.failWrite) return Promise.resolve(resolve({ data: null, error: { message: "failure" } }));
        rows.forEach(row => history.set(`${row.student_id}:${row.date}`, row));
        return Promise.resolve(resolve({ data: rows, error: null }));
      },
    };
    return chain;
  } };
  return { client: client as unknown as Parameters<typeof persistAttendance>[0], state, history };
}
const today = "2026-11-03";
test("single and batch persist rows readable by reports, retaining owner and classroom", async () => {
  const f = fixture();
  await persistAttendance(f.client, "u1", { studentIds: ["s1", "s2"], classId: "c1", status: "present" }, today);
  assert.equal(f.history.size, 2);
  assert.deepEqual(f.history.get(`s1:${today}`), { student_id: "s1", classroom_id: "c1", user_id: "u1", date: today, status: "present" });
  assert.equal(f.state.updates, 1);
});
test("repeated student/day updates; separate days remain separate; historic edits preserve cache", async () => {
  const f = fixture();
  for (const status of ["present", "late"] as const) await persistAttendance(f.client, "u1", { studentIds: ["s1"], status, date: "2026-11-02" }, today);
  assert.equal(f.history.size, 1);
  assert.equal(f.history.get("s1:2026-11-02")?.status, "late");
  assert.equal(f.state.updates, 0);
  await persistAttendance(f.client, "u1", { studentIds: ["s1"], status: "absent", date: today }, today);
  assert.equal(f.history.size, 2);
});
test("foreign or missing students reject the entire batch before writing", async () => {
  const f = fixture();
  await assert.rejects(persistAttendance(f.client, "u1", { studentIds: ["s1", "foreign"], status: "present" }, today), { status: 403 });
  assert.equal(f.state.writes, 0);
});
test("wrong batch classroom rejected before writing", async () => {
  const f = fixture();
  await assert.rejects(persistAttendance(f.client, "u1", { studentIds: ["s1"], classId: "c2", status: "present" }, today), { status: 403 });
  assert.equal(f.state.writes, 0);
});
test("room ownership denial rejects before writing", async () => {
  const f = fixture(); f.state.deny = true;
  await assert.rejects(persistAttendance(f.client, "u2", { studentIds: ["s1"], status: "present" }, today), { status: 403 });
  assert.equal(f.state.writes, 0);
});
test("database failure throws rather than returning a successful store fallback", async () => {
  const f = fixture(); f.state.failWrite = true;
  await assert.rejects(persistAttendance(f.client, "u1", { studentIds: ["s1"], status: "present" }, today), { status: 500 });
  assert.equal(f.state.updates, 0);
});
test("cache failure reports partial persistence explicitly", async () => {
  const f = fixture(); f.state.failUpdate = true;
  await assert.rejects(persistAttendance(f.client, "u1", { studentIds: ["s1"], status: "present" }, today), /History saved/);
  assert.equal(f.history.size, 1);
});
test("dates validate calendar days and use Thailand midnight for the default", () => {
  assert.throws(() => requireAttendanceDate("2026-02-30"));
  assert.equal(requireAttendanceDate("2024-02-29"), "2024-02-29");
  assert.equal(attendanceDateInThailand(new Date("2026-11-02T17:01:00Z")), today);
});
