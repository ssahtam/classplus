// Usage: npx tsx --test src/lib/gradebook-access.test.ts
// SYSTEM-6 / B5A: กติกา /api/gradebook + ซิงค์งาน↔ปพ.5 แยกบัญชี + รวมการส่งงานจาก server (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGradebookPayload, gradebookMemoryKey } from "./gradebook-access";
import { mergeRemoteSubmissions, type AssignmentItem } from "./assignments-data";
import {
  getGradebookScores,
  pushGradebookScoresToAssignments,
  saveAllAssignments,
  syncAllAssignmentsToPP5,
  syncGameScoresToPP5,
  syncSingleAssignmentToPP5,
} from "./gradebook-sync";
import type { StorageLike } from "./account-storage/account-storage";

const A = "aaaaaaaa-0000-4000-8000-0000000000a1";
const B = "bbbbbbbb-0000-4000-8000-0000000000b2";
const ROOM = "a1000000-0000-4000-8000-0000000000aa";

function mem() {
  const data = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return { storage, data };
}

const item = (id: string, submissions: AssignmentItem["submissions"] = {}, classroomId = ROOM): AssignmentItem => ({
  id,
  title: `SYN ${id}`,
  description: "",
  classroomId,
  roomName: "SYN",
  subjectName: "SYN",
  category: "homework",
  dueDate: "2026-11-06",
  dueTime: "16:00",
  maxScore: 10,
  createdAt: "2026-11-06",
  submissions,
});

test("memory namespace = บัญชี + ห้อง", () => {
  assert.notEqual(gradebookMemoryKey(A, ROOM), gradebookMemoryKey(B, ROOM));
});

test("payload: รหัสนักเรียน/ชิ้นงานนอกห้อง → ปฏิเสธทั้งชุด; 0 คงเป็น 0, null คงเป็น null", () => {
  const roster = new Set(["s1", "s2"]);
  const assignments = [{ id: "a1", title: "SYN", category: "homework", maxScore: 10, weight: 10 }];
  const ok = checkGradebookPayload({ assignments, scores: { s1: { a1: 0 }, s2: { a1: null } } }, roster);
  assert.ok(ok.ok);
  assert.deepEqual(ok.ok && ok.scores, { s1: { a1: 0 }, s2: { a1: null } });

  const foreignStudent = checkGradebookPayload({ assignments, scores: { s1: { a1: 5 }, "b-student": { a1: 9 } } }, roster);
  assert.equal(foreignStudent.ok, false);
  assert.deepEqual(!foreignStudent.ok && foreignStudent.invalidStudentIds, ["b-student"]);

  const foreignAssignment = checkGradebookPayload({ assignments, scores: { s1: { zz: 5 } } }, roster);
  assert.equal(foreignAssignment.ok, false);
  assert.deepEqual(!foreignAssignment.ok && foreignAssignment.invalidAssignmentIds, ["zz"]);

  for (const bad of [null, {}, { assignments: "x", scores: {} }, { assignments, scores: { s1: { a1: "9" } } }, { assignments: [{ id: "", title: "x" }], scores: {} }]) {
    assert.equal(checkGradebookPayload(bad, roster).ok, false);
  }
});

test("ซิงค์งาน↔ปพ.5 อยู่ในบัญชีเดียว: B ไม่เห็นผลของ A; ไม่มีตัวตน = error ไม่เขียน", () => {
  const m = mem();
  saveAllAssignments(A, [item("t1", { s1: { status: "on_time", score: 0 }, s2: { status: "missing", score: null } })], m.storage);
  const single = syncSingleAssignmentToPP5(A, item("t1", { s1: { status: "on_time", score: 0 } }), undefined, m.storage);
  assert.ok(single.ok);
  const a = getGradebookScores(A, ROOM, m.storage);
  assert.deepEqual(a.ok && a.value, { s1: { t1: 0 } }, "0 synced as 0; null not synced");
  const b = getGradebookScores(B, ROOM, m.storage);
  assert.deepEqual(b.ok && b.value, {});
  const all = syncAllAssignmentsToPP5(B, ROOM, m.storage);
  assert.equal(all.ok && all.value.totalAssignmentsSynced, 0, "B has no assignments of A");
  const before = m.data.size;
  assert.equal(syncSingleAssignmentToPP5(null, item("t1"), undefined, m.storage).ok, false);
  assert.equal(m.data.size, before);

  const pushed = pushGradebookScoresToAssignments(A, ROOM, { s2: { t1: 7 } }, m.storage);
  assert.equal(pushed.ok && pushed.value.scoresPushedCount, 1);
});

test("เกม → ปพ.5: ไม่มีบัญชี/ห้อง → throw (ไม่เขียน); ผู้เล่นไม่มี studentId ไม่ถูกสร้างรหัสสมมุติ", () => {
  const m = mem();
  assert.throws(() => syncGameScoresToPP5({ gameTitle: "SYN", players: [{ name: "x", score: 1, studentId: "s1" }], storage: m.storage }));
  assert.equal(m.data.size, 0);
  const res = syncGameScoresToPP5({
    userId: A,
    classroomId: ROOM,
    gameTitle: "SYN",
    players: [
      { name: "x", score: 10, studentId: "s1" },
      { name: "guest", score: 5 },
    ],
    storage: m.storage,
  });
  assert.equal(res.syncedCount, 1);
  const scores = getGradebookScores(A, ROOM, m.storage);
  assert.deepEqual(scores.ok && Object.keys(scores.value), ["s1"]);
});

test("รวมการส่งงานจาก server: เฉพาะงานของบัญชีนี้, ไม่รับ demo-s*, คะแนนครูไม่ถูกทับ, ไม่รับคะแนนจาก server", () => {
  const own = [item("mine", { s1: { status: "on_time", score: 0, feedback: "ครู" } })];
  const remote = [
    item("mine", {
      s1: { status: "late", score: 9, image: "img" },
      s2: { status: "on_time", score: 8, studentNote: "ส่งแล้ว" },
      "demo-s1": { status: "on_time", score: 10 },
    }),
    item("someone-else", { s9: { status: "on_time", score: 10 } }),
  ];
  const merged = mergeRemoteSubmissions(own, remote);
  assert.deepEqual(merged.map((a) => a.id), ["mine"], "no foreign assignment adopted");
  const subs = merged[0].submissions;
  assert.equal(subs.s1.score, 0, "teacher score 0 kept");
  assert.equal(subs.s1.feedback, "ครู");
  assert.equal(subs.s1.image, "img");
  assert.equal(subs.s2.score, null, "server score not trusted");
  assert.equal(subs.s2.studentNote, "ส่งแล้ว");
  assert.equal(subs["demo-s1"], undefined);
  assert.equal(mergeRemoteSubmissions(own, []), own, "no change → same reference");
});

test("ฉบับส่งใหม่แทนคำตอบเดิมและเอารูปออกได้ โดยยังเก็บคะแนนศูนย์และคำแนะนำของครู", () => {
  const first = [item("mine", { s1: { status: "on_time", score: 0, feedback: "อ่านอีกครั้ง",
    image: "รูปเดิม", studentNote: "ฉบับแรก", submittedAt: "2026-11-18T08:00:00.000Z" } })];
  const revision = [item("mine", { s1: { status: "late", score: null,
    studentNote: "ฉบับแก้", submittedAt: "2026-11-18T09:00:00.000Z" } })];
  const updated = mergeRemoteSubmissions(first, revision);
  assert.deepEqual([updated[0].submissions.s1.studentNote, updated[0].submissions.s1.image,
    updated[0].submissions.s1.score, updated[0].submissions.s1.feedback], ["ฉบับแก้", undefined, 0, "อ่านอีกครั้ง"]);
  assert.equal(mergeRemoteSubmissions(updated, first), updated);
});
