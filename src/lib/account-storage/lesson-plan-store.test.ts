// Usage: npx tsx --test src/lib/account-storage/lesson-plan-store.test.ts
// SYSTEM-7 / B5B: แผนการสอน + ข้อสอบ + ใบงาน แยกบัญชี และแผนเก่า legacy-unowned (ข้อมูลสังเคราะห์)
// SYSTEM-7A: ระบบแสตมป์ถูกถอดแล้ว — ตรวจว่าไม่มี API แสตมป์ และคีย์แสตมป์เดิมไม่ถูกอ่าน/เขียน/ลบ
import { test } from "node:test";
import assert from "node:assert/strict";
import { accountKey, type StorageLike } from "./account-storage";
import * as lessonStore from "./lesson-plan-store";
import {
  LESSON_STORE_NAMES,
  PLAN_NOT_FOUND_MESSAGE,
  RETIRED_LESSON_STAMPS_NAME,
  loadAccountLessonPlans,
  patchAccountLessonPlan,
  saveAccountLessonPlans,
  updateAccountLessonPlans,
} from "./lesson-plan-store";
import {
  LEGACY_LESSON_PLANS_KEY,
  LEGACY_LESSON_STAMPS_KEY,
  applyLegacyLessonImport,
  planLegacyLessonImport,
} from "./legacy-lesson-plans";
import { LEGACY_JOURNAL_NAME } from "./legacy-import-journal";
import type { SavedLessonPlan } from "@/lib/lesson-plan";

const A = "aaaaaaaa-0000-4000-8000-0000000007a1";
const B = "bbbbbbbb-0000-4000-8000-0000000007b2";

type Fault = StorageLike & { data: Map<string, string>; failSetAt: number | null; sets: number; stuck: boolean; stuckAfterFail: boolean };
function store(seed: Record<string, string> = {}): Fault {
  const s: Fault = {
    data: new Map(Object.entries(seed)),
    failSetAt: null,
    sets: 0,
    stuck: false,
    stuckAfterFail: false,
    getItem: (k) => (s.data.has(k) ? s.data.get(k)! : null),
    setItem: (k, v) => {
      if (s.stuck) throw new Error("QuotaExceededError");
      s.sets += 1;
      if (s.failSetAt !== null && s.sets === s.failSetAt) {
        if (s.stuckAfterFail) s.stuck = true;
        throw new Error("QuotaExceededError");
      }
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

/** แผนสังเคราะห์ที่มี K/P/A สั้น มาตรฐานสั้น ข้อสอบเฉลยข้อ 0 ใบงาน และช่องที่ครูล้างไว้ */
function planRecord(id: string, extra: Partial<SavedLessonPlan> = {}): SavedLessonPlan {
  return {
    id,
    status: "done",
    input: { title: `SYN ${id}`, topic: `SYN ${id}`, subject: "SYN", gradeLevel: "ป.1", objectiveK: "K", objectiveP: "P", objectiveA: "A", standards: ["ว 1.1"] } as SavedLessonPlan["input"],
    plan: { objectives: { k: "K", p: "P", a: "A" }, postTeachingNotes: "" } as unknown as SavedLessonPlan["plan"],
    exam: { questions: [{ question: "SYN?", options: ["ก", "ข", "ค", "ง"], answerIndex: 0, score: 0 }] } as unknown as SavedLessonPlan["exam"],
    activityWorksheet: { title: "SYN ใบงาน", conceptCheck: { question: "", answerPlaceholder: "" } } as unknown as SavedLessonPlan["activityWorksheet"],
    source: "gemini" as SavedLessonPlan["source"],
    generatedBy: { provider: "gemini", model: "SYN-model", generatedAt: "2026-01-01T00:00:00Z" } as unknown as SavedLessonPlan["generatedBy"],
    updatedAt: "2026-01-02T00:00:00Z",
    ...extra,
  };
}
const SAMPLE: SavedLessonPlan = planRecord("sample-animals-p1", { updatedAt: "2026-11-06T09:00:00Z" });
const acct = (u: string, n: string) => accountKey(u, n)!;

test("ไม่มีตัวตน → ไม่อ่าน/ไม่เขียน; บัญชีใหม่เริ่มว่าง ไม่ seed ตัวอย่าง", () => {
  const s = store({ [LEGACY_LESSON_PLANS_KEY]: JSON.stringify([planRecord("old")]), [LEGACY_LESSON_STAMPS_KEY]: JSON.stringify({ count: 99, lastRefill: "x" }) });
  for (const id of [null, undefined, ""]) {
    const r = loadAccountLessonPlans(id, s);
    assert.equal(!r.ok && r.code, "unauthenticated");
    assert.equal(saveAccountLessonPlans(id, [planRecord("x")], s).ok, false);
    assert.equal(patchAccountLessonPlan(id, "x", (p) => p, s).ok, false);
  }
  assert.equal(s.sets, 0);
  const fresh = loadAccountLessonPlans(A, s);
  assert.deepEqual(fresh.ok && fresh.value, [], "legacy plans are not account data");
  assert.equal(s.sets, 0);
});

test("A บันทึกแผน+ข้อสอบ+ใบงาน → อ่านกลับครบ (0 คง 0, ช่องว่างคงว่าง); B ไม่เห็น; B บันทึกแล้ว A ไม่เปลี่ยน", () => {
  const s = store();
  const a = planRecord("a-1");
  assert.ok(saveAccountLessonPlans(A, [a], s).ok);
  const back = loadAccountLessonPlans(A, s);
  assert.deepEqual(back.ok && back.value, [a]);
  assert.deepEqual(loadAccountLessonPlans(B, s).ok && loadAccountLessonPlans(B, s), { ok: true, value: [] });
  assert.ok(saveAccountLessonPlans(B, [planRecord("b-1")], s).ok);
  assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [a] });
  const updated = updateAccountLessonPlans(B, (l) => l.map((p) => ({ ...p, status: "draft" })), s);
  assert.ok(updated.ok);
  assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [a] }, "B update does not touch A");
});

test("SYSTEM-7A: ถอดแสตมป์ — ไม่มี API แสตมป์/โควตา; คีย์แสตมป์เดิมของบัญชีและคีย์เก่าไม่ถูกอ่าน เขียน หรือลบ", () => {
  for (const name of ["FREE_STAMPS", "DAILY_REFILL", "loadAccountStamps", "spendAccountStamp", "refillAccountStamps"]) {
    assert.equal(name in lessonStore, false, `${name} removed`);
  }
  assert.equal(Object.values(LESSON_STORE_NAMES).includes(RETIRED_LESSON_STAMPS_NAME as never), false, "stamp key not an active store");
  const oldA = JSON.stringify({ count: 0, lastRefill: "2026-11-01" });
  const oldLegacy = JSON.stringify({ count: 3, lastRefill: "x" });
  const s = store({ [acct(A, RETIRED_LESSON_STAMPS_NAME)]: oldA, [LEGACY_LESSON_STAMPS_KEY]: oldLegacy });
  const reads: string[] = [];
  const get = s.getItem;
  s.getItem = (k) => {
    reads.push(k);
    return get(k);
  };
  assert.ok(saveAccountLessonPlans(A, [planRecord("a-1")], s).ok);
  assert.ok(updateAccountLessonPlans(A, (l) => l.map((p) => ({ ...p, status: "draft" as const })), s).ok);
  assert.ok(patchAccountLessonPlan(A, "a-1", (p) => ({ ...p, exam: undefined }), s).ok);
  assert.ok(loadAccountLessonPlans(A, s).ok);
  assert.ok(!reads.includes(acct(A, RETIRED_LESSON_STAMPS_NAME)) && !reads.includes(LEGACY_LESSON_STAMPS_KEY), "stamp keys never read");
  assert.equal(s.data.get(acct(A, RETIRED_LESSON_STAMPS_NAME)), oldA, "old account stamp data kept as is");
  assert.equal(s.data.get(LEGACY_LESSON_STAMPS_KEY), oldLegacy, "old legacy stamp data kept as is");
});

test("SYSTEM-7A: patch แผนเดียว — ไม่พบแผน = error ไม่เขียน; บันทึกไม่ได้ = error ข้อมูลเดิมไม่เปลี่ยน; B ไม่ถูกแตะ", () => {
  const s = store();
  assert.ok(saveAccountLessonPlans(A, [planRecord("a-1"), planRecord("a-2")], s).ok);
  assert.ok(saveAccountLessonPlans(B, [planRecord("a-1")], s).ok);
  const beforeA = s.data.get(acct(A, LESSON_STORE_NAMES.plans));
  const beforeB = s.data.get(acct(B, LESSON_STORE_NAMES.plans));
  s.sets = 0;
  const missing = patchAccountLessonPlan(A, "deleted", (p) => p, s);
  assert.equal(!missing.ok && missing.message, PLAN_NOT_FOUND_MESSAGE);
  assert.equal(s.sets, 0, "missing plan writes nothing");
  s.failSetAt = 1;
  const failed = patchAccountLessonPlan(A, "a-1", (p) => ({ ...p, activityWorksheet: { title: "SYN_NEW" } as never }), s);
  assert.equal(!failed.ok && failed.code, "write-failed");
  assert.equal(s.data.get(acct(A, LESSON_STORE_NAMES.plans)), beforeA, "failed write leaves stored plans unchanged");
  s.failSetAt = null;
  const ok = patchAccountLessonPlan(A, "a-1", (p) => ({ ...p, activityWorksheet: { title: "SYN_NEW" } as never }), s);
  assert.ok(ok.ok);
  const back = loadAccountLessonPlans(A, s);
  assert.equal(back.ok && (back.value[0].activityWorksheet as { title: string }).title, "SYN_NEW");
  assert.equal(back.ok && back.value.length, 2, "other plan kept");
  assert.equal(s.data.get(acct(B, LESSON_STORE_NAMES.plans)), beforeB, "B untouched");
});

test("storage เสีย/บันทึกไม่ได้ → error ไม่แสดงสำเร็จ และไม่ทับข้อมูลเดิม", () => {
  const s = store({ [acct(A, LESSON_STORE_NAMES.plans)]: "{bad" });
  assert.equal(loadAccountLessonPlans(A, s).ok, false);
  const u = updateAccountLessonPlans(A, () => [planRecord("x")], s);
  assert.equal(!u.ok && u.code, "corrupt");
  assert.equal(s.data.get(acct(A, LESSON_STORE_NAMES.plans)), "{bad", "corrupt record not overwritten");
  const q = store();
  q.failSetAt = 1;
  const w = saveAccountLessonPlans(A, [planRecord("x")], q);
  assert.equal(!w.ok && w.code, "write-failed");
});

function legacySetup(extraAccountPlans: SavedLessonPlan[] = []) {
  const legacyList = [
    { ...SAMPLE, updatedAt: "2025-05-05T05:05:05Z" }, // ตัวอย่างที่ระบบเคย seed (เวลาต่าง)
    planRecord("teacher-old"),
    planRecord("dup-id", { input: { ...planRecord("dup-id").input, title: "SYN แผนเก่ารหัสชน" } }),
  ];
  const legacyRaw = JSON.stringify(legacyList);
  const seed: Record<string, string> = {
    [LEGACY_LESSON_PLANS_KEY]: legacyRaw,
    [LEGACY_LESSON_STAMPS_KEY]: JSON.stringify({ count: 77, lastRefill: "2025-01-01" }),
    "dossier_draft_v1_teacher@x_room_teacher-old": JSON.stringify({ observations: "LEGACY", solutions: "", outcomes: "" }),
    [`dossier_draft_v2::${B}::room::teacher-old`]: JSON.stringify({ observations: "B ONLY", solutions: "", outcomes: "" }),
  };
  const s = store(seed);
  if (extraAccountPlans.length) assert.ok(saveAccountLessonPlans(A, extraAccountPlans, s).ok);
  s.sets = 0;
  return { s, legacyRaw, seed };
}
const keyOf = (s: Fault, id: string) => {
  const scan = planLegacyLessonImport(s, A, [SAMPLE]);
  assert.ok(scan.ok);
  return scan.ok ? scan.value.entries.find((e) => e.record.id === id)! : null!;
};

test("legacy: ไม่เป็นของบัญชีใดก่อนยืนยัน · ตัวอย่างที่ seed ไม่เสนอ · ยกเลิกไม่เปลี่ยน · ยืนยันแล้วเข้าเฉพาะบัญชีนั้น เนื้อหา/ที่มาเดิมครบ · ต้นฉบับอยู่ · ไม่ซ้ำ", () => {
  const { s, legacyRaw, seed } = legacySetup();
  const scan = planLegacyLessonImport(s, A, [SAMPLE]);
  assert.ok(scan.ok);
  const status = Object.fromEntries((scan.ok ? scan.value.entries : []).map((e) => [e.record.id, e.status]));
  assert.deepEqual(status, { "sample-animals-p1": "sample", "teacher-old": "importable", "dup-id": "importable" });
  assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [] });
  assert.deepEqual(loadAccountLessonPlans(B, s), { ok: true, value: [] });

  const cancel = applyLegacyLessonImport(s, A, [SAMPLE], []);
  assert.ok(cancel.ok);
  assert.equal(s.sets, 0, "cancel/empty selection writes nothing");

  const sampleKey = keyOf(s, "sample-animals-p1").key;
  const res = applyLegacyLessonImport(s, A, [SAMPLE], [{ key: keyOf(s, "teacher-old").key }, { key: sampleKey }], new Date("2026-11-06T00:00:00Z"));
  assert.ok(res.ok);
  assert.deepEqual(res.ok && res.value.imported, [{ originalId: "teacher-old", importedId: "teacher-old" }]);
  const a = loadAccountLessonPlans(A, s);
  assert.ok(a.ok);
  const got = a.ok ? a.value : [];
  assert.equal(got.length, 1);
  const { legacyImport, ...content } = got[0];
  assert.deepEqual(content, planRecord("teacher-old"), "content, exam, worksheet, source, generatedBy, updatedAt unchanged");
  assert.equal(legacyImport?.source, "legacy-unowned-import");
  assert.deepEqual(loadAccountLessonPlans(B, s), { ok: true, value: [] }, "B gets nothing");
  assert.equal(s.data.get(LEGACY_LESSON_PLANS_KEY), legacyRaw, "original untouched");
  for (const [k, v] of Object.entries(seed)) assert.equal(s.data.get(k), v, `${k} untouched`);
  assert.equal(s.data.has(acct(A, RETIRED_LESSON_STAMPS_NAME)), false, "old quota not imported");
  assert.ok(![...s.data.keys()].some((k) => k.startsWith(`dossier_draft_v2::${A}`)), "no dossier draft copied to A");

  const again = applyLegacyLessonImport(s, A, [SAMPLE], [{ key: keyOf(s, "teacher-old").key }]);
  assert.ok(again.ok);
  assert.equal(again.ok && again.value.imported.length, 0);
  assert.equal(keyOf(s, "teacher-old").status, "already-imported");
  assert.equal((loadAccountLessonPlans(A, s) as { value: SavedLessonPlan[] }).value.length, 1, "no duplicate");
});

test("legacy ชนกับแผนปัจจุบัน → ข้าม ไม่ทับ; เลือกทำสำเนา → รหัสใหม่ แผนเดิมของครูไม่เปลี่ยน; ลองซ้ำไม่สร้างสำเนาซ้ำ", () => {
  const mine = planRecord("dup-id", { input: { ...planRecord("dup-id").input, title: "SYN แผนปัจจุบันของครู" } });
  const { s } = legacySetup([mine]);
  const e = keyOf(s, "dup-id");
  assert.equal(e.status, "conflict");
  const skip = applyLegacyLessonImport(s, A, [SAMPLE], [{ key: e.key }]);
  assert.ok(skip.ok);
  assert.deepEqual(skip.ok && skip.value.skipped, [{ key: e.key, status: "conflict-not-copied" }]);
  assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [mine] }, "not overwritten");

  const copy = applyLegacyLessonImport(s, A, [SAMPLE], [{ key: e.key, asCopy: true }]);
  assert.ok(copy.ok);
  const list = (loadAccountLessonPlans(A, s) as { value: SavedLessonPlan[] }).value;
  assert.equal(list.length, 2);
  assert.deepEqual(list.find((p) => p.id === "dup-id"), mine, "teacher plan unchanged");
  const copied = list.find((p) => p.id === e.copyId);
  assert.equal(copied?.input.title, "SYN แผนเก่ารหัสชน");
  assert.equal(copied?.legacyImport?.originalId, "dup-id");
  assert.ok(applyLegacyLessonImport(s, A, [SAMPLE], [{ key: e.key, asCopy: true }]).ok);
  assert.equal((loadAccountLessonPlans(A, s) as { value: SavedLessonPlan[] }).value.length, 2, "retry does not duplicate");
});

for (const [step, label] of [
  [1, "journal"],
  [2, "plan list"],
  [3, "import log"],
] as const) {
  test(`legacy quota ล้มตอนเขียน ${label} → error ย้อนครบ (แผนเดิมของครูคงเดิม) ลองใหม่สำเร็จ`, () => {
    const mine = planRecord("mine");
    const { s, legacyRaw } = legacySetup([mine]);
    const sel = [{ key: keyOf(s, "teacher-old").key }];
    s.sets = 0;
    s.failSetAt = step;
    const res = applyLegacyLessonImport(s, A, [SAMPLE], sel);
    assert.equal(res.ok, false);
    s.failSetAt = null;
    assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [mine] });
    assert.equal(s.data.has(acct(A, LEGACY_JOURNAL_NAME)), false);
    assert.equal(s.data.has(acct(A, LESSON_STORE_NAMES.legacyImports)), false);
    assert.equal(s.data.get(LEGACY_LESSON_PLANS_KEY), legacyRaw);
    assert.equal(keyOf(s, "teacher-old").status, "importable", "retry not blocked");
    assert.ok(applyLegacyLessonImport(s, A, [SAMPLE], [{ key: keyOf(s, "teacher-old").key }]).ok);
    assert.deepEqual((loadAccountLessonPlans(A, s) as { value: SavedLessonPlan[] }).value.map((p) => p.id), ["teacher-old", "mine"]);
  });
}

test("legacy ล้มและย้อนไม่ได้ → อ่านแผนได้ error (ไม่แสดงข้อมูลครึ่งทาง) · พื้นที่กลับมาแล้วกู้และลองใหม่ได้", () => {
  const mine = planRecord("mine");
  const { s } = legacySetup([mine]);
  const sel = [{ key: keyOf(s, "teacher-old").key }];
  s.sets = 0;
  s.failSetAt = 3; // log
  s.stuckAfterFail = true;
  assert.equal(applyLegacyLessonImport(s, A, [SAMPLE], sel).ok, false);
  assert.equal(loadAccountLessonPlans(A, s).ok, false, "half-imported list must not load");
  assert.equal(updateAccountLessonPlans(A, (l) => l, s).ok, false, "no write on top of half state");
  s.stuck = false;
  s.failSetAt = null;
  assert.deepEqual(loadAccountLessonPlans(A, s), { ok: true, value: [mine] }, "recovered");
  assert.ok(applyLegacyLessonImport(s, A, [SAMPLE], [{ key: keyOf(s, "teacher-old").key }]).ok);
});
