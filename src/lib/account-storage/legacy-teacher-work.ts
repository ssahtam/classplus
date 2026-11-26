// 📌 หน้าที่: ข้อมูลเก่าในเครื่องที่ไม่ทราบเจ้าของ (legacy-unowned) ของงานมอบหมาย/สมุดคะแนน (SYSTEM-6 / B5A)
// - คีย์เดิม `teacher_hub_assignments_v2`, `gradebook_assignments_<room>`, `gradebook_scores_<room>` อ่านอย่างเดียว ไม่ลบ/ไม่เขียนทับ
// - ไม่แสดงเป็นข้อมูลบัญชีใด และไม่ย้ายให้บัญชีแรกที่เปิด — ต้องผ่าน ดูตัวอย่าง → เลือก → ยืนยัน → คัดลอก
// - นำเข้าได้เฉพาะห้องที่ตรวจแล้วว่าเป็นของบัญชีนี้ · กันนำเข้าซ้ำด้วย fingerprint · ชนกับข้อมูลปัจจุบัน = ข้าม (ไม่ทับเงียบ)
// - คะแนนเก่าอาจเคยถูกระบบสร้างเอง: ห้องที่นำเข้าคะแนนถูกติดป้าย provenance "ที่มายังไม่ยืนยัน"
// - SYSTEM-6A: การนำเข้าเขียนผ่าน journal (legacy-import-journal.ts) — ข้อมูล/ที่มา/สถานะนำเข้า commit พร้อมกันหรือย้อนทั้งหมด
import type { PP5Assignment } from "@/lib/export-pp5";
import type { AssignmentItem } from "@/lib/assignments-data";
import { readAccountJson, storeError, type StorageLike, type StoreResult } from "./account-storage";
import { commitJournaledImport, recoverLegacyImport, textHash } from "./legacy-import-journal";
import {
  STORE_NAMES,
  isAssignmentList,
  isGradebookScores,
  isPP5AssignmentList,
  loadAccountAssignments,
  loadAccountGradebook,
  type GradebookProvenance,
  type GradebookScores,
} from "./teacher-work-store";

export const LEGACY_ASSIGNMENTS_KEY = "teacher_hub_assignments_v2";
export const LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX = "gradebook_assignments_";
export const LEGACY_GRADEBOOK_SCORES_PREFIX = "gradebook_scores_";

export const LEGACY_SCORE_NOTE =
  "คะแนนนี้คัดลอกจากข้อมูลเก่าในเครื่องที่ไม่ทราบเจ้าของ — อาจเคยถูกระบบสร้างเป็นตัวอย่าง ที่มายังไม่ยืนยัน และการนำเข้าไม่ใช่หลักฐานว่าบัญชีนี้เป็นผู้กรอก";

export type LegacyStatus = "importable" | "not-owned" | "already-imported" | "conflict" | "no-roster-match";

export interface LegacyAssignmentEntry {
  kind: "assignment";
  key: string;
  fingerprint: string;
  classId: string;
  title: string;
  submissionCount: number;
  assignment: AssignmentItem;
  status: LegacyStatus;
}

export interface LegacyGradebookEntry {
  kind: "gradebook";
  key: string;
  fingerprint: string;
  classId: string;
  assignments: PP5Assignment[] | null;
  scores: GradebookScores;
  /** จำนวนคะแนน (รวม 0) ของนักเรียนที่อยู่ในรายชื่อห้องจริง — null ไม่นับ */
  matchedScoreCount: number;
  matchedStudentCount: number;
  status: LegacyStatus;
}

export type LegacyEntry = LegacyAssignmentEntry | LegacyGradebookEntry;

export interface LegacyScan {
  assignments: AssignmentItem[];
  gradebooks: Array<{ classId: string; rawAssignments: string | null; rawScores: string | null; assignments: PP5Assignment[] | null; scores: GradebookScores | null }>;
  unreadable: string[];
}

interface ImportLog {
  fingerprints: string[];
  log: Array<{ fingerprint: string; kind: LegacyEntry["kind"]; classId: string; importedAt: string }>;
}

const isImportLog = (v: unknown): v is ImportLog =>
  !!v && typeof v === "object" && Array.isArray((v as ImportLog).fingerprints) && Array.isArray((v as ImportLog).log);

/** fingerprint คงที่ของข้อความ (djb2) — ใช้กันนำเข้าซ้ำ ไม่ใช่การเข้ารหัส */
export function fingerprintOf(text: string): string {
  return textHash(text);
}

function allKeys(storage: StorageLike): string[] {
  const keys: string[] = [];
  const n = typeof storage.length === "number" ? storage.length : 0;
  for (let i = 0; i < n; i++) {
    const k = storage.key?.(i);
    if (k) keys.push(k);
  }
  return keys;
}

/** อ่านคีย์เดิมแบบอ่านอย่างเดียว */
export function scanLegacyTeacherWork(storage: StorageLike | null): StoreResult<LegacyScan> {
  if (!storage) return storeError("unavailable");
  const unreadable: string[] = [];
  let assignments: AssignmentItem[] = [];
  try {
    const raw = storage.getItem(LEGACY_ASSIGNMENTS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isAssignmentList(parsed)) assignments = parsed;
      else unreadable.push(LEGACY_ASSIGNMENTS_KEY);
    }
  } catch {
    unreadable.push(LEGACY_ASSIGNMENTS_KEY);
  }

  const classIds = new Set<string>();
  let keys: string[];
  try {
    keys = allKeys(storage);
  } catch {
    return storeError("unavailable");
  }
  for (const k of keys) {
    if (k.startsWith(LEGACY_GRADEBOOK_SCORES_PREFIX)) classIds.add(k.slice(LEGACY_GRADEBOOK_SCORES_PREFIX.length));
    else if (k.startsWith(LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX)) classIds.add(k.slice(LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX.length));
  }
  const gradebooks: LegacyScan["gradebooks"] = [];
  for (const classId of [...classIds].filter(Boolean).sort()) {
    const rawAssignments = storage.getItem(LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX + classId);
    const rawScores = storage.getItem(LEGACY_GRADEBOOK_SCORES_PREFIX + classId);
    let parsedAssignments: PP5Assignment[] | null = null;
    let parsedScores: GradebookScores | null = null;
    try {
      if (rawAssignments) {
        const v: unknown = JSON.parse(rawAssignments);
        if (isPP5AssignmentList(v)) parsedAssignments = v;
        else unreadable.push(LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX + classId);
      }
      if (rawScores) {
        const v: unknown = JSON.parse(rawScores);
        if (isGradebookScores(v)) parsedScores = v;
        else unreadable.push(LEGACY_GRADEBOOK_SCORES_PREFIX + classId);
      }
    } catch {
      unreadable.push(classId);
      continue;
    }
    if (!parsedAssignments && !parsedScores) continue;
    gradebooks.push({ classId, rawAssignments, rawScores, assignments: parsedAssignments, scores: parsedScores });
  }
  return { ok: true, value: { assignments, gradebooks, unreadable } };
}

/** ห้องที่ตรวจแล้วว่าเป็นของบัญชีนี้ → รายชื่อนักเรียน (ตรวจครบแล้ว) ของห้องนั้น */
export type OwnedRoomRosters = Map<string, Set<string>>;

function filterScoresToRoster(scores: GradebookScores, roster: Set<string>): { scores: GradebookScores; count: number; students: number } {
  const out: GradebookScores = {};
  let count = 0;
  for (const [studentId, row] of Object.entries(scores)) {
    if (!roster.has(studentId)) continue;
    const kept: Record<string, number | null> = {};
    for (const [aid, v] of Object.entries(row)) {
      kept[aid] = v;
      if (typeof v === "number") count++;
    }
    out[studentId] = kept;
  }
  return { scores: out, count, students: Object.keys(out).length };
}

/** ดูตัวอย่าง: สถานะของข้อมูลเก่าแต่ละรายการสำหรับบัญชีนี้ (ไม่เขียนอะไร) */
export function planLegacyImport(
  storage: StorageLike | null,
  userId: string | null | undefined,
  owned: OwnedRoomRosters
): StoreResult<LegacyEntry[]> {
  const scan = scanLegacyTeacherWork(storage);
  if (!scan.ok) return scan;
  const logRes = readAccountJson(storage, userId, STORE_NAMES.legacyImports, isImportLog);
  if (!logRes.ok) return logRes;
  const imported = new Set(logRes.value?.fingerprints ?? []);
  const current = loadAccountAssignments(userId, storage);
  if (!current.ok) return current;
  const currentIds = new Set(current.value.map((a) => a.id));

  const entries: LegacyEntry[] = [];
  for (const assignment of scan.value.assignments) {
    const fingerprint = fingerprintOf(`assignment|${JSON.stringify(assignment)}`);
    const status: LegacyStatus = imported.has(fingerprint)
      ? "already-imported"
      : !owned.has(assignment.classroomId)
        ? "not-owned"
        : currentIds.has(assignment.id)
          ? "conflict"
          : "importable";
    entries.push({
      kind: "assignment",
      key: `assignment:${fingerprint}`,
      fingerprint,
      classId: assignment.classroomId,
      title: String(assignment.title ?? ""),
      submissionCount: Object.keys(assignment.submissions || {}).length,
      assignment,
      status,
    });
  }

  for (const gb of scan.value.gradebooks) {
    const fingerprint = fingerprintOf(`gradebook|${gb.classId}|${gb.rawAssignments ?? ""}|${gb.rawScores ?? ""}`);
    const roster = owned.get(gb.classId);
    const filtered = roster ? filterScoresToRoster(gb.scores ?? {}, roster) : { scores: {}, count: 0, students: 0 };
    let status: LegacyStatus;
    if (imported.has(fingerprint)) status = "already-imported";
    else if (!roster) status = "not-owned";
    else {
      const existing = loadAccountGradebook(userId, gb.classId, storage);
      if (!existing.ok) return existing;
      const hasCurrent = !!existing.value.assignments?.length || Object.keys(existing.value.scores ?? {}).length > 0;
      status = hasCurrent ? "conflict" : !gb.assignments && filtered.students === 0 ? "no-roster-match" : "importable";
    }
    entries.push({
      kind: "gradebook",
      key: `gradebook:${fingerprint}`,
      fingerprint,
      classId: gb.classId,
      assignments: gb.assignments,
      scores: filtered.scores,
      matchedScoreCount: filtered.count,
      matchedStudentCount: filtered.students,
      status,
    });
  }
  return { ok: true, value: entries };
}

export interface LegacyImportOutcome {
  importedAssignments: number;
  importedGradebooks: string[];
  skipped: Array<{ key: string; status: LegacyStatus }>;
}

/**
 * ยืนยันนำเข้า: คัดลอกเฉพาะรายการที่เลือกและยัง importable (ตรวจซ้ำตอนยืนยัน) เข้าส่วนของบัญชีนี้
 * SYSTEM-6A: journal ก่อนเขียน → provenance → ชิ้นงาน → คะแนน (ต่อห้อง) → list งาน → import log (= commit) → ลบ journal
 * ขั้นใดล้ม → ย้อนทุกคีย์ที่เขียนแล้วกลับเป็นค่าเดิมทันที (ย้อนไม่ได้ = ผู้อ่านไม่แสดงข้อมูลครึ่งทาง และกู้ต่อในการอ่านครั้งถัดไป)
 * คีย์เดิมไม่ถูกลบหรือแก้ไข; list งานเดิมของครูไม่ถูกตัดภาพแนบ (ไม่ใช้การบีบอัดตอนพื้นที่เต็ม)
 */
export function applyLegacyImport(
  storage: StorageLike | null,
  userId: string | null | undefined,
  owned: OwnedRoomRosters,
  selectedKeys: string[],
  now: Date = new Date()
): StoreResult<LegacyImportOutcome> {
  if (!storage) return storeError("unavailable");
  const recovered = recoverLegacyImport(storage, userId);
  if (!recovered.ok) return recovered;
  const plan = planLegacyImport(storage, userId, owned);
  if (!plan.ok) return plan;
  const selected = new Set(selectedKeys);
  const outcome: LegacyImportOutcome = { importedAssignments: 0, importedGradebooks: [], skipped: [] };
  const toImport = plan.value.filter((e) => selected.has(e.key));
  for (const e of toImport) if (e.status !== "importable") outcome.skipped.push({ key: e.key, status: e.status });
  const ready = toImport.filter((e) => e.status === "importable");
  if (ready.length === 0) return { ok: true, value: outcome };

  const logRes = readAccountJson(storage, userId, STORE_NAMES.legacyImports, isImportLog);
  if (!logRes.ok) return logRes;
  const log: ImportLog = logRes.value ?? { fingerprints: [], log: [] };
  const stamp = now.toISOString();

  // เตรียมค่าทั้งหมดก่อนเขียน (journal ต้องรู้ค่าก่อนหน้าและ hash ของค่าที่จะเขียน)
  const writes: Array<{ name: string; value: unknown }> = [];
  for (const e of ready.filter((x): x is LegacyGradebookEntry => x.kind === "gradebook")) {
    const provenance: GradebookProvenance = { source: "legacy-unowned-import", importedAt: stamp, note: LEGACY_SCORE_NOTE };
    writes.push({ name: STORE_NAMES.gradebookProvenance(e.classId), value: provenance });
    if (e.assignments) writes.push({ name: STORE_NAMES.gradebookAssignments(e.classId), value: e.assignments });
    writes.push({ name: STORE_NAMES.gradebookScores(e.classId), value: e.scores });
    outcome.importedGradebooks.push(e.classId);
    log.fingerprints.push(e.fingerprint);
    log.log.push({ fingerprint: e.fingerprint, kind: "gradebook", classId: e.classId, importedAt: stamp });
  }

  let listWrite: { name: string; value: AssignmentItem[]; added: Array<{ id: string; hash: string }> } | null = null;
  const assignmentEntries = ready.filter((e): e is LegacyAssignmentEntry => e.kind === "assignment");
  if (assignmentEntries.length) {
    const current = loadAccountAssignments(userId, storage);
    if (!current.ok) return current;
    const ids = new Set(current.value.map((a) => a.id));
    const additions = assignmentEntries.filter((e) => !ids.has(e.assignment.id)).map((e) => e.assignment);
    listWrite = {
      name: STORE_NAMES.assignments,
      value: [...current.value, ...additions],
      added: additions.map((a) => ({ id: a.id, hash: textHash(JSON.stringify(a)) })),
    };
    outcome.importedAssignments = additions.length;
    for (const e of assignmentEntries) {
      log.fingerprints.push(e.fingerprint);
      log.log.push({ fingerprint: e.fingerprint, kind: "assignment", classId: e.classId, importedAt: stamp });
    }
  }
  // ลำดับ: ข้อมูลห้อง (provenance ก่อนคะแนน) → list งาน → import log สุดท้าย (= commit)
  const committed = commitJournaledImport(storage, userId, {
    stamp,
    fingerprints: ready.map((e) => e.fingerprint),
    writes,
    list: listWrite,
    log: { name: STORE_NAMES.legacyImports, value: log },
  });
  return committed.ok ? { ok: true, value: outcome } : committed;
}
