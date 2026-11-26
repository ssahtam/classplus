// 📌 โมดูลซิงค์คะแนน 2 ทางระหว่าง "ระบบงานมอบหมายและการบ้าน" กับ "สมุดตัดเกรด ปพ.5" (Smart Gradebook Sync Engine)
// SYSTEM-6 / B5A: ทุกฟังก์ชันอ่าน/เขียนผ่าน storage แยกบัญชี (userId ที่ยืนยันแล้ว + classId) เท่านั้น
// - ไม่มีตัวตน / storage ใช้ไม่ได้ / บันทึกไม่สำเร็จ → คืน { ok: false } ให้ผู้เรียกแจ้งผู้ใช้ ไม่แสดงว่าสำเร็จ
// - ไม่อ่าน/เขียนคีย์ global เดิม (teacher_hub_assignments_v2, gradebook_*_<room>) — ข้อมูลเก่ารับเข้าผ่าน legacy import
import { PP5Assignment } from "@/lib/export-pp5";
import type { AssignmentItem, AssignmentCategory, StudentSubmission } from "@/lib/assignments-data";
import { browserStorage, type StorageLike, type StoreResult } from "@/lib/account-storage/account-storage";
import {
  loadAccountAssignments,
  loadAccountGradebook,
  saveAccountAssignments,
  saveAccountGradebookAssignments,
  saveAccountGradebookScores,
  type GradebookScores,
} from "@/lib/account-storage/teacher-work-store";

export type { AssignmentItem, AssignmentCategory, StudentSubmission };

/** โครงคอลัมน์ ปพ.5 เริ่มต้น (โครงสร้างเท่านั้น ไม่มีคะแนน) */
export const DEFAULT_PP5_ASSIGNMENTS: PP5Assignment[] = [
  { id: "a1", title: "ใบงานที่ 1", category: "homework", maxScore: 10, weight: 10 },
  { id: "a2", title: "แบบฝึกหัดบทที่ 1", category: "homework", maxScore: 10, weight: 10 },
  { id: "a3", title: "สอบเก็บคะแนนย่อย", category: "quiz", maxScore: 20, weight: 15 },
  { id: "a4", title: "ชิ้นงาน/โครงงาน", category: "project", maxScore: 20, weight: 15 },
  { id: "a5", title: "จิตพิสัย/ดาวความดี", category: "behavior", maxScore: 10, weight: 10 },
  { id: "a6", title: "สอบกลางภาค", category: "midterm", maxScore: 20, weight: 15 },
  { id: "a7", title: "สอบปลายภาค", category: "final", maxScore: 30, weight: 25 },
];

type UserId = string | null | undefined;

/** รายการชิ้นงาน ปพ.5 ของห้องในบัญชีนี้ (ยังไม่เคยบันทึก = โครงเริ่มต้น) */
export function getGradebookAssignments(
  userId: UserId,
  classId: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<PP5Assignment[]> {
  const res = loadAccountGradebook(userId, classId, storage);
  if (!res.ok) return res;
  return { ok: true, value: res.value.assignments?.length ? res.value.assignments : DEFAULT_PP5_ASSIGNMENTS };
}

/** คะแนน ปพ.5 ของห้องในบัญชีนี้ (studentId -> assignmentId -> score); ไม่มี = {} */
export function getGradebookScores(
  userId: UserId,
  classId: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<GradebookScores> {
  const res = loadAccountGradebook(userId, classId, storage);
  if (!res.ok) return res;
  return { ok: true, value: res.value.scores ?? {} };
}

export function saveGradebookAssignments(
  userId: UserId,
  classId: string,
  assignments: PP5Assignment[],
  storage: StorageLike | null = browserStorage()
) {
  return saveAccountGradebookAssignments(userId, classId, assignments, storage);
}

export function saveGradebookScores(
  userId: UserId,
  classId: string,
  scores: GradebookScores,
  storage: StorageLike | null = browserStorage()
) {
  return saveAccountGradebookScores(userId, classId, scores, storage);
}

/** งานมอบหมายทั้งหมดของบัญชีนี้ */
export function getAllAssignments(userId: UserId, storage: StorageLike | null = browserStorage()): StoreResult<AssignmentItem[]> {
  return loadAccountAssignments(userId, storage);
}

export function saveAllAssignments(
  userId: UserId,
  items: AssignmentItem[],
  storage: StorageLike | null = browserStorage()
): StoreResult<void> {
  const res = saveAccountAssignments(userId, items, storage);
  return res.ok ? { ok: true, value: undefined } : res;
}

/** แปลงประเภทงานมอบหมายให้ตรงกับหมวด ปพ.5 */
export function mapCategoryToPP5(category: AssignmentCategory): PP5Assignment["category"] {
  switch (category) {
    case "worksheet":
    case "homework":
      return "homework";
    case "project":
      return "project";
    case "quiz":
      return "quiz";
    default:
      return "homework";
  }
}

const sameColumn = (a: PP5Assignment, assignment: AssignmentItem) =>
  a.id === assignment.id || a.title.trim().toLowerCase() === assignment.title.trim().toLowerCase();

/**
 * ซิงค์งานมอบหมาย 1 ชิ้นเข้า ปพ.5 ของบัญชีนี้
 * ป้องกันการสร้างคอลัมน์ซ้ำซ้อน: ถ้ามี id หรือชื่อตรงกันจะทำการอัปเดตคะแนนในคอลัมน์เดิม
 */
export function syncSingleAssignmentToPP5(
  userId: UserId,
  assignment: AssignmentItem,
  customWeight?: number,
  storage: StorageLike | null = browserStorage()
): StoreResult<{
  updatedAssignments: PP5Assignment[];
  updatedScores: GradebookScores;
  studentsSyncedCount: number;
  isNewColumn: boolean;
  targetColumnId: string;
}> {
  const classId = assignment.classroomId;
  const cols = getGradebookAssignments(userId, classId, storage);
  if (!cols.ok) return cols;
  const sc = getGradebookScores(userId, classId, storage);
  if (!sc.ok) return sc;
  const currentAssignments = [...cols.value];
  const currentScores: GradebookScores = { ...sc.value };

  const existingIndex = currentAssignments.findIndex((a) => sameColumn(a, assignment));
  const pp5Cat = mapCategoryToPP5(assignment.category);
  const weight = customWeight !== undefined ? customWeight : assignment.maxScore;

  let targetColumnId = assignment.id;
  let isNewColumn = false;
  if (existingIndex >= 0) {
    targetColumnId = currentAssignments[existingIndex].id;
    currentAssignments[existingIndex] = {
      ...currentAssignments[existingIndex],
      title: assignment.title,
      category: pp5Cat,
      maxScore: assignment.maxScore,
      weight: weight || currentAssignments[existingIndex].weight,
    };
  } else {
    isNewColumn = true;
    currentAssignments.push({ id: assignment.id, title: assignment.title, category: pp5Cat, maxScore: assignment.maxScore, weight });
  }

  let studentsSyncedCount = 0;
  for (const [studentId, sub] of Object.entries(assignment.submissions || {})) {
    if (sub && sub.score !== null && sub.score !== undefined) {
      currentScores[studentId] = { ...(currentScores[studentId] || {}), [targetColumnId]: sub.score };
      studentsSyncedCount++;
    }
  }

  const a = saveGradebookAssignments(userId, classId, currentAssignments, storage);
  if (!a.ok) return a;
  const s = saveGradebookScores(userId, classId, currentScores, storage);
  if (!s.ok) return s;
  return {
    ok: true,
    value: { updatedAssignments: currentAssignments, updatedScores: currentScores, studentsSyncedCount, isNewColumn, targetColumnId },
  };
}

/** ดึงคะแนนงานมอบหมายทุกชิ้นที่ตรวจแล้วของห้อง (ในบัญชีนี้) เข้าสู่ ปพ.5 ในคราวเดียว */
export function syncAllAssignmentsToPP5(
  userId: UserId,
  classId: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<{
  updatedAssignments: PP5Assignment[];
  updatedScores: GradebookScores;
  totalAssignmentsSynced: number;
  totalStudentsSynced: number;
}> {
  const all = getAllAssignments(userId, storage);
  if (!all.ok) return all;
  const cols = getGradebookAssignments(userId, classId, storage);
  if (!cols.ok) return cols;
  const sc = getGradebookScores(userId, classId, storage);
  if (!sc.ok) return sc;
  const assignmentsAcc = [...cols.value];
  const scoresAcc: GradebookScores = { ...sc.value };
  let totalAssignmentsSynced = 0;
  let totalStudentsSynced = 0;

  for (const assignment of all.value.filter((a) => a.classroomId === classId)) {
    const hasGraded = Object.values(assignment.submissions || {}).some((s) => s && s.score !== null && s.score !== undefined);
    if (!hasGraded) continue;
    const existingIdx = assignmentsAcc.findIndex((a) => sameColumn(a, assignment));
    const pp5Cat = mapCategoryToPP5(assignment.category);
    let colId = assignment.id;
    if (existingIdx >= 0) {
      colId = assignmentsAcc[existingIdx].id;
      assignmentsAcc[existingIdx] = { ...assignmentsAcc[existingIdx], title: assignment.title, category: pp5Cat, maxScore: assignment.maxScore };
    } else {
      assignmentsAcc.push({ id: assignment.id, title: assignment.title, category: pp5Cat, maxScore: assignment.maxScore, weight: assignment.maxScore });
    }
    for (const [studentId, sub] of Object.entries(assignment.submissions || {})) {
      if (sub && sub.score !== null && sub.score !== undefined) {
        scoresAcc[studentId] = { ...(scoresAcc[studentId] || {}), [colId]: sub.score };
        totalStudentsSynced++;
      }
    }
    totalAssignmentsSynced++;
  }

  const a = saveGradebookAssignments(userId, classId, assignmentsAcc, storage);
  if (!a.ok) return a;
  const s = saveGradebookScores(userId, classId, scoresAcc, storage);
  if (!s.ok) return s;
  return { ok: true, value: { updatedAssignments: assignmentsAcc, updatedScores: scoresAcc, totalAssignmentsSynced, totalStudentsSynced } };
}

/**
 * 2-WAY SYNC: ผลักคะแนนจากสมุดตัดเกรด ปพ.5 กลับไปยังงานมอบหมายของห้องเดียวกันในบัญชีนี้
 * เฉพาะคะแนนที่กรอกแล้ว (0 คือคะแนน, null/ว่าง = ไม่ผลัก)
 */
export function pushGradebookScoresToAssignments(
  userId: UserId,
  classId: string,
  pp5Scores: GradebookScores,
  storage: StorageLike | null = browserStorage()
): StoreResult<{ updatedAssignments: AssignmentItem[]; assignmentsAffectedCount: number; scoresPushedCount: number }> {
  const all = getAllAssignments(userId, storage);
  if (!all.ok) return all;
  let assignmentsAffectedCount = 0;
  let scoresPushedCount = 0;
  const updatedAssignments = all.value.map((assignment) => {
    if (assignment.classroomId !== classId) return assignment;
    let changed = false;
    const nextSubmissions = { ...(assignment.submissions || {}) };
    for (const [studentId, studentScores] of Object.entries(pp5Scores)) {
      const newScore = studentScores[assignment.id];
      if (newScore === undefined || newScore === null) continue;
      const currentSub: StudentSubmission = nextSubmissions[studentId] || { status: "on_time", score: null };
      if (currentSub.score !== newScore) {
        nextSubmissions[studentId] = {
          ...currentSub,
          score: newScore,
          status: currentSub.status === "missing" ? "on_time" : currentSub.status,
        };
        changed = true;
        scoresPushedCount++;
      }
    }
    if (!changed) return assignment;
    assignmentsAffectedCount++;
    return { ...assignment, submissions: nextSubmissions };
  });
  if (assignmentsAffectedCount > 0) {
    const saved = saveAllAssignments(userId, updatedAssignments, storage);
    if (!saved.ok) return saved;
  }
  return { ok: true, value: { updatedAssignments, assignmentsAffectedCount, scoresPushedCount } };
}

/**
 * ซิงค์คะแนนจากเกมสด (Live Quiz, Racing) เข้า ปพ.5 และงานมอบหมาย ของบัญชีที่ยืนยันแล้ว
 * B5A: ต้องมี userId + ห้อง (ระบุเอง หรือห้องที่จำไว้ของบัญชีนี้) — ไม่มี = throw (ผู้เรียกแสดงข้อผิดพลาด ไม่เขียนอะไร)
 * ไม่จับคู่ชื่อกับรายชื่อจาก storage global เดิม; ผู้เล่นที่ไม่มี studentId ถูกข้าม (ไม่สร้างรหัสนักเรียนสมมุติ)
 */
export function syncGameScoresToPP5({
  userId,
  gameTitle,
  classroomId,
  roomName = "ห้องเรียน",
  subjectName = "กิจกรรมเสริมทักษะ",
  maxScore = 10,
  players,
  storage = browserStorage(),
}: {
  userId?: UserId;
  gameTitle: string;
  classroomId?: string;
  roomName?: string;
  subjectName?: string;
  maxScore?: number;
  players: Array<{ name: string; score: number; studentId?: string }>;
  storage?: StorageLike | null;
}): { success: boolean; syncedCount: number; assignmentTitle: string } {
  if (!players || players.length === 0) return { success: false, syncedCount: 0, assignmentTitle: gameTitle };
  // SYSTEM-6A: ห้องต้องมาจากผู้เรียกที่ตรวจเจ้าของแล้ว (ดู game-gradebook-sync.ts) — ไม่ใช้ค่าห้องที่จำไว้แทน
  const roomId = classroomId;
  if (!userId || !roomId) {
    throw new Error("ต้องเข้าสู่ระบบและเลือกห้องเรียนของบัญชีนี้ก่อนบันทึกคะแนนเกมเข้า ปพ.5");
  }
  // ไม่มีผู้เล่นที่ผูกรหัสนักเรียนแล้ว → ไม่สร้างชิ้นงานว่าง ไม่เขียนอะไร
  if (!players.some((p) => !!p.studentId)) return { success: false, syncedCount: 0, assignmentTitle: gameTitle };

  const highestScore = Math.max(1, ...players.map((p) => p.score));
  const submissions: Record<string, StudentSubmission> = {};
  for (const player of players) {
    if (!player.studentId) continue;
    submissions[player.studentId] = {
      status: "on_time",
      score: Math.min(maxScore, Math.max(1, Math.round((player.score / highestScore) * maxScore))),
      feedback: `อันดับคะแนนจากเกม ${gameTitle}: ${player.score.toLocaleString()} แต้ม`,
      submittedAt: new Date().toISOString(),
    };
  }

  const assignmentTitle = `คะแนนเกม: ${gameTitle}`;
  const newAssignment: AssignmentItem = {
    id: `game_quiz_${Date.now()}`,
    title: assignmentTitle,
    description: `คะแนนจากการเข้าร่วมกิจกรรมแข่งขันตอบคำถามสด ${gameTitle}`,
    classroomId: roomId,
    roomName,
    subjectName,
    category: "quiz",
    dueDate: new Date().toISOString().split("T")[0],
    dueTime: "23:59",
    maxScore,
    createdAt: new Date().toISOString(),
    submissions,
  };

  const all = getAllAssignments(userId, storage);
  if (!all.ok) throw new Error(all.message);
  const saved = saveAllAssignments(userId, [newAssignment, ...all.value], storage);
  if (!saved.ok) throw new Error(saved.message);
  const syncResult = syncSingleAssignmentToPP5(userId, newAssignment, undefined, storage);
  if (!syncResult.ok) throw new Error(syncResult.message);
  return { success: true, syncedCount: syncResult.value.studentsSyncedCount, assignmentTitle };
}
