// Usage: npx tsx --test src/lib/gradebook-server.test.ts
// SYSTEM-6A: /api/gradebook ฝั่ง DB — อ่านครบทุกหน้า + ตรวจเจ้าของ assignment ID ก่อนเขียน (Supabase stub ในเครื่อง ข้อมูลสังเคราะห์)
// หมายเหตุ: stub จำลอง RLS เท่านั้น ไม่ใช่การยืนยัน Live RLS
import { test } from "node:test";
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
} from "../../scripts/fixtures/supabase-roster-stub";
import { applyAssignmentWrites, planAssignmentWrites, readDbGradebook, uuidsInOtherRoomMemory } from "./gradebook-server";
import type { ClassGradebookData, GradebookAssignmentRecord } from "./gradebook-access";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-0000000006a1", email: "a@test.local", token: "token-6a-a" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-0000000006b2", email: "b@test.local", token: "token-6a-b" };
const A1 = "a6100000-0000-4000-8000-0000000006a1";
const A2 = "a6200000-0000-4000-8000-0000000006a2";
const B1 = "b6100000-0000-4000-8000-0000000006b1";
const X = "a5500000-0000-4000-8000-0000000000a1"; // งานห้อง A1
const Y = "a5500000-0000-4000-8000-0000000000a2"; // งานห้อง A2 (บัญชีเดียวกัน)
const Z = "b5500000-0000-4000-8000-0000000000b1"; // งานห้อง B1 (บัญชีอื่น)
const S = (n: number) => `57${String(n).padStart(6, "0")}-0000-4000-8000-0000000006a1`;

function fixture(): StubData {
  return {
    classrooms: [
      { id: A1, room_name: "SYN-A1", subject_name: "SYN", user_id: A.id },
      { id: A2, room_name: "SYN-A2", subject_name: "SYN", user_id: A.id },
      { id: B1, room_name: "SYN-B1", subject_name: "SYN", user_id: B.id },
    ],
    students: [1, 2, 3].map((n) => ({ id: S(n), classroom_id: A1, name: `SYN ${n}`, number: n, points: 0 })),
    attendance: [],
    assignments: [
      { id: X, classroom_id: A1, title: "SYN X", category: "quiz", max_score: 10, weight: 20 },
      { id: "a5500000-0000-4000-8000-0000000000a3", classroom_id: A1, title: "SYN X2", category: "quiz", max_score: 5, weight: 5 },
      { id: "a5500000-0000-4000-8000-0000000000a4", classroom_id: A1, title: "SYN X3", category: "quiz", max_score: 5, weight: 5 },
      { id: Y, classroom_id: A2, title: "SYN Y", category: "quiz", max_score: 10, weight: 10 },
      { id: Z, classroom_id: B1, title: "SYN Z ของครูบี", category: "quiz", max_score: 10, weight: 10 },
    ],
    student_scores: [
      { id: "c0000000-0000-4000-8000-000000000001", assignment_id: X, student_id: S(1), score: 0 },
      { id: "c0000000-0000-4000-8000-000000000002", assignment_id: X, student_id: S(2), score: 7.5 },
      { id: "c0000000-0000-4000-8000-000000000003", assignment_id: X, student_id: S(3), score: null },
      { id: "c0000000-0000-4000-8000-000000000009", assignment_id: Z, student_id: S(1), score: 9 },
    ],
  };
}

function setup(user: StubUser, options: StubOptions = {}, data = fixture()) {
  const stub = createSupabaseRosterStub([A, B], data, options);
  const client = createServerClient("http://127.0.0.1:54398", STUB_ANON_KEY, {
    cookies: { getAll: () => [{ name: "sb-127-auth-token", value: stubSessionCookieValue(user) }], setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  return { stub, client, data };
}

const rec = (id: string, title = "SYN แก้ไข"): GradebookAssignmentRecord => ({ id, title, category: "quiz", maxScore: 10, weight: 20 });

test("GET: db-max-rows=2 แต่มี 3 ชิ้นงานและ 3 คะแนน → ได้ครบ 3 (0 คงเป็น 0, null คงเป็น null) ไม่เห็นคะแนนห้องอื่น", async () => {
  const { client, stub } = setup(A, { maxRows: 2 });
  const r = await readDbGradebook(client, A1);
  assert.ok(r.ok, !r.ok ? r.message : "");
  assert.equal(r.ok && r.assignments.length, 3);
  assert.deepEqual(r.ok && r.scores, { [S(1)]: { [X]: 0 }, [S(2)]: { [X]: 7.5 }, [S(3)]: { [X]: null } });
  const scorePages = stub.log.filter((e) => e.path === "/rest/v1/student_scores");
  assert.ok(scorePages.length >= 2, "paged");
  for (const e of [...scorePages, ...stub.log.filter((x) => x.path === "/rest/v1/assignments")]) {
    const q = decodeURIComponent(e.query);
    assert.match(q, /order=id\.asc/, "stable order every page");
    assert.ok(/classroom_id=eq\.|assignment_id=in\./.test(q), "filter every page");
  }
  assert.equal(stub.writes.length, 0);
});

test("GET: หน้าถัดไปล้ม → error ไม่คืนผลบางส่วน", async () => {
  for (const table of ["assignments", "student_scores"]) {
    const { client } = setup(A, { maxRows: 2, failWhen: (t, q) => t === table && /offset=2/.test(q) });
    const r = await readDbGradebook(client, A1);
    assert.equal(r.ok, false, table);
  }
});

test("GET: count เปลี่ยนระหว่างหน้า / แถวคะแนนผิดรูป → error", async () => {
  const data = fixture();
  let injected = false;
  const { client } = setup(
    A,
    {
      maxRows: 2,
      failWhen: (t, q) => {
        if (t === "student_scores" && /offset=2/.test(q) && !injected) {
          injected = true;
          data.student_scores!.push({ id: "c0000000-0000-4000-8000-000000000004", assignment_id: X, student_id: S(1), score: 1 });
        }
        return false;
      },
    },
    data
  );
  assert.equal((await readDbGradebook(client, A1)).ok, false, "count changed");

  const bad = fixture();
  bad.student_scores![0].score = "abc" as unknown as number;
  const { client: c2 } = setup(A, {}, bad);
  assert.equal((await readDbGradebook(c2, A1)).ok, false, "malformed score");
});

test("POST plan: UUID งานห้อง A2 (บัญชีเดียวกัน) ใน payload ห้อง A1 → ปฏิเสธก่อน mutation", async () => {
  const { client, stub } = setup(A, { writable: true });
  const plan = await planAssignmentWrites(client, A1, [rec(X), rec(Y, "ย้ายมา")], new Set());
  assert.equal(plan.ok, false);
  assert.equal(!plan.ok && plan.status, "invalid");
  assert.deepEqual(!plan.ok && plan.invalidAssignmentIds, [Y]);
  assert.equal(stub.writes.length, 0, "no mutation");
});

test("POST plan: UUID งานห้องบัญชีอื่น (RLS ซ่อน/ไม่ซ่อน) หรือ UUID ที่ไม่มีในห้อง → ปฏิเสธ ไม่ INSERT/UPSERT", async () => {
  for (const emulateRls of [true, false]) {
    const { client, stub, data } = setup(A, { writable: true, emulateRls });
    for (const id of [Z, "d0000000-0000-4000-8000-00000000dead"]) {
      const plan = await planAssignmentWrites(client, A1, [rec(id)], new Set());
      assert.equal(plan.ok, false, `${id} rls=${emulateRls}`);
      assert.deepEqual(!plan.ok && plan.invalidAssignmentIds, [id]);
    }
    assert.equal(stub.writes.length, 0);
    assert.deepEqual(data.assignments!.find((a) => a.id === Z), fixture().assignments!.find((a) => a.id === Z), "B row unchanged");
  }
});

test("POST plan: UUID ที่อยู่ในหน่วยความจำห้องอื่นของบัญชีเดียวกัน → ปฏิเสธก่อนอ่าน/เขียน DB", async () => {
  const { client, stub } = setup(A, { writable: true });
  const store = new Map<string, ClassGradebookData>([
    [`${A.id}::${A2}`, { classId: A2, assignments: [rec(Y)], scores: {}, updatedAt: "" }],
    [`${B.id}::${B1}`, { classId: B1, assignments: [rec(X)], scores: {}, updatedAt: "" }],
  ]);
  const others = uuidsInOtherRoomMemory(store, A.id, A1);
  assert.deepEqual([...others], [Y], "only same account, other rooms");
  const plan = await planAssignmentWrites(client, A1, [rec(Y)], others);
  assert.equal(plan.ok, false);
  assert.equal(stub.log.filter((e) => e.path.startsWith("/rest/v1/")).length, 0);
});

test("POST plan: ตรวจ DB ไม่สำเร็จ → error (ไม่ใช้หน่วยความจำกลบ) และไม่ mutation", async () => {
  const { client, stub } = setup(A, { writable: true, failTables: new Set(["assignments"]) });
  const plan = await planAssignmentWrites(client, A1, [rec(X)], new Set());
  assert.equal(!plan.ok && plan.status, "error");
  assert.equal(stub.writes.length, 0);
});

test("POST: งานเดิมของห้อง → UPDATE เฉพาะแถว id + classroom_id ของห้องนี้; งานใหม่ (รหัสไม่ใช่ UUID) ไม่แตะ DB", async () => {
  const { client, stub, data } = setup(A, { writable: true, maxRows: 2 });
  const plan = await planAssignmentWrites(client, A1, [rec(X, "SYN X ใหม่"), rec("a_1730000000000")], new Set());
  assert.ok(plan.ok);
  assert.deepEqual(plan.ok && plan.existing.map((a) => a.id), [X]);
  assert.equal(await applyAssignmentWrites(client, A1, plan.ok ? plan : { existing: [] }), "saved");
  assert.equal(stub.writes.length, 1);
  assert.equal(stub.writes[0].method, "PATCH");
  const q = decodeURIComponent(stub.writes[0].query);
  assert.match(q, new RegExp(`id=eq\\.${X}`));
  assert.match(q, new RegExp(`classroom_id=eq\\.${A1}`));
  assert.equal(data.assignments!.find((a) => a.id === X)?.title, "SYN X ใหม่");
  assert.equal(data.assignments!.find((a) => a.id === Z)?.title, "SYN Z ของครูบี");
  assert.equal(await applyAssignmentWrites(client, A1, { existing: [] }), "skipped");
});
