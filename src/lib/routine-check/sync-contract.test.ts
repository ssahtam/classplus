// Usage: npx tsx --test src/lib/routine-check/sync-contract.test.ts
// SYSTEM-12A / R7A: สัญญาซิงค์ (unit ล้วน — ไม่มีเครือข่าย ไม่ใช่ Live)
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyReply, canSend, localOnly, optInUpload, planLocalUpload, queueFor, recordLocalChange, resolveConflict, stableJson, undoUseServer, type SyncEntry, type SyncTarget } from "./sync-contract";

const T: SyncTarget = { accountId: "acct-A", roomId: "room-1", entity: "day", date: "2026-11-09" };
const doc = (n: number) => ({ v: 1, n });
const pending = (): SyncEntry<{ v: number; n: number }> => recordLocalChange({ ...localOnly(T, doc(0)), status: "synced", baseVersion: 3 }, doc(1), "m1");
const reply = (result: Parameters<typeof applyReply>[1]["result"], mutationId = "m1", accountId = "acct-A") => ({ accountId, mutationId, result });

test("แก้ในเครื่อง → รอซิงค์ (mutation ใหม่) · ซิงค์แล้วเฉพาะเมื่อ server ตอบ saved/duplicate ของคำขอนี้", () => {
  const e = pending();
  assert.equal(e.status, "pending");
  assert.equal(e.mutationId, "m1");
  const s = applyReply(e, reply({ kind: "saved", version: 4 }), "acct-A");
  assert.deepEqual([s.status, s.baseVersion, s.mutationId], ["synced", 4, null]);
  const d = applyReply(e, reply({ kind: "duplicate", version: 4 }), "acct-A");
  assert.equal(d.status, "synced", "resend that the server already applied");
});

test("คำตอบของบัญชีอื่น / หลังเปลี่ยนบัญชี / คำขอเก่า (mutation ไม่ตรง) ไม่เปลี่ยนสถานะ", () => {
  const e = pending();
  assert.equal(applyReply(e, reply({ kind: "saved", version: 4 }, "m1", "acct-B"), "acct-A"), e);
  assert.equal(applyReply(e, reply({ kind: "saved", version: 4 }), "acct-B"), e, "active account changed");
  assert.equal(applyReply(e, reply({ kind: "saved", version: 4 }), null), e, "signed out");
  const newer = recordLocalChange(e, doc(2), "m2");
  assert.equal(applyReply(newer, reply({ kind: "saved", version: 4 }, "m1"), "acct-A"), newer, "old request reply ignored");
  assert.equal(newer.status, "pending");
});

test("ขัดกัน: เก็บทั้งสองฉบับ ไม่ทับเอง · แก้ต่อในเครื่องไม่ส่งจนกว่าครูเลือก · เลือกได้ทั้งสองทางและย้อนได้", () => {
  const c = applyReply(pending(), reply({ kind: "conflict", serverVersion: 5, server: doc(9) }), "acct-A");
  assert.equal(c.status, "conflict");
  assert.deepEqual(c.local, doc(1));
  assert.deepEqual(c.conflict, { serverVersion: 5, server: doc(9) });
  const edited = recordLocalChange(c, doc(3), "m-x");
  assert.equal(edited.status, "conflict");
  assert.equal(canSend(edited, { userId: "acct-A", verifiedAt: 0 }, 0), false);
  const keep = resolveConflict(edited, "keep-local", "m3");
  assert.deepEqual([keep.status, keep.baseVersion, keep.mutationId], ["pending", 5, "m3"]);
  const use = resolveConflict(edited, "use-server", "m4");
  assert.deepEqual([use.status, use.local, use.baseVersion, use.replacedLocal], ["synced", doc(9), 5, doc(3)]);
  const undo = undoUseServer(use, "m5");
  assert.deepEqual([undo.status, undo.local, undo.baseVersion], ["pending", doc(3), 5]);
});

test("ล้มเหลว: เครือข่าย/หมด session ลองใหม่ได้ (mutation เดิม) · ไม่มีสิทธิ์/ข้อมูลผิด/ประวัติ ไม่ลองซ้ำ · ไม่แสดงซิงค์แล้ว", () => {
  const net = applyReply(pending(), reply({ kind: "error", reason: "network" }), "acct-A");
  assert.deepEqual([net.status, net.failure?.retryable, net.mutationId], ["failed", true, "m1"]);
  for (const reason of ["forbidden", "invalid", "history"] as const) {
    const f = applyReply(pending(), reply({ kind: "error", reason }), "acct-A");
    assert.deepEqual([f.status, f.failure?.retryable], ["failed", false]);
    assert.equal(canSend(f, { userId: "acct-A", verifiedAt: 0 }, 0), false);
  }
  assert.equal(applyReply(net, reply({ kind: "saved", version: 4 }), "acct-A").status, "synced", "retry of the same mutation lands");
});

test("ส่งได้เฉพาะ session ที่ตรวจใหม่ของบัญชีเดียวกัน · ไม่มี session/หมดอายุ/บัญชีอื่น = ไม่ส่ง", () => {
  const e = pending();
  assert.equal(canSend(e, { userId: "acct-A", verifiedAt: 1000 }, 2000), true);
  assert.equal(canSend(e, { userId: null, verifiedAt: null }, 2000), false);
  assert.equal(canSend(e, { userId: "acct-A", verifiedAt: 0 }, 120_000), false, "stale verification");
  assert.equal(canSend(e, { userId: "acct-B", verifiedAt: 1000 }, 2000), false, "never sends A's queue as B");
  assert.deepEqual(queueFor([e, { ...e, target: { ...T, accountId: "acct-B" } }], "acct-B").map((x) => x.target.accountId), ["acct-B"]);
  assert.deepEqual(queueFor([e], null), []);
});

test("ข้อมูลเดิมในเครื่อง: ไม่ส่งเอง · แผนอัปโหลด upload/same/review ไม่ทับ · เลือกแล้วจึงรอซิงค์", () => {
  const l = localOnly(T, doc(1));
  assert.equal(recordLocalChange(l, doc(2), "m").status, "local", "edits stay local until the teacher opts in");
  assert.equal(canSend(l, { userId: "acct-A", verifiedAt: 0 }, 0), false);
  const plan = planLocalUpload(
    [{ date: "2026-11-11", doc: { a: 1, b: 2 } }, { date: "2026-11-09", doc: doc(1) }, { date: "2026-11-10", doc: doc(2) }],
    new Map([["2026-11-10", { version: 2, doc: doc(7) }], ["2026-11-11", { version: 1, doc: { b: 2, a: 1 } }]])
  );
  assert.deepEqual(plan, [
    { date: "2026-11-09", action: "upload", cloudVersion: 0 },
    { date: "2026-11-10", action: "review", cloudVersion: 2 },
    { date: "2026-11-11", action: "same", cloudVersion: 1 },
  ]);
  assert.equal(optInUpload(l, "m9").status, "pending");
  assert.equal(stableJson({ b: [1, { d: 1, c: undefined }], a: "x" }), '{"a":"x","b":[1,{"d":1}]}');
});
