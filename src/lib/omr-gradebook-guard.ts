// 📌 หน้าที่: ตรวจสอบและควบคุมความปลอดภัยก่อนส่งผลตรวจ OMR เข้าสู่สมุด ปพ.5 (Gradebook Guard)
// ป้องกันข้อมูลตัวอย่าง คะแนนจำลอง (simulation / demo) หรือคะแนนที่ยังไม่ได้ยืนยันตัวตนนักเรียนและห้องเรียน ไหลเข้าสู่ฐานข้อมูลหรือ LocalStorage จริง
// OMR-2C2: ป้องกันรายการตรวจซ้ำซ้อน และควบคุมการแก้ไขรายการเดิมอย่างถูกต้อง

import { getStoredDemoStudents } from "./demo-classroom-data";
import { accountKey } from "./account-storage/account-storage";
import { STORE_NAMES } from "./account-storage/teacher-work-store";

export type ExamRecordSource = "scanned" | "simulation";

export interface RosterStudent {
  id: string;
  classId: string;
  name: string;
  number: number;
}

export interface SyncCandidateStudent {
  id: string; // record ID สำหรับรายการตรวจ (เช่น rec-... หรือ score-...)
  recordId?: string; // รหัสรายการตรวจ
  studentId?: string; // รหัสนักเรียนจริงจาก Roster (เช่น demo-1, demo-201, UUID)
  classId?: string; // รหัสห้องเรียนที่นักเรียนสังกัด
  isConfirmed?: boolean; // สถานะการยืนยันตัวตนโดยครู
  name: string;
  number: number;
  score: number;
  source?: ExamRecordSource | string;
}

export interface ScoredStudent {
  id: string; // record ID สำหรับรายการตรวจ
  studentId?: string; // รหัสนักเรียนจริงจาก Roster
  classId?: string; // รหัสห้องเรียนที่สังกัด
  isConfirmed?: boolean; // ได้รับการยืนยันตัวตนโดยครูแล้ว
  number: number;
  name: string;
  answers: number[];
  score: number;
  totalQuestions: number;
  percentage: number;
  status: "pass" | "fail";
  source: ExamRecordSource;
}

export interface ValidateGradebookSyncOptions {
  targetClassId?: string;
  roster?: RosterStudent[];
}

export interface GradebookSyncValidationResult {
  canSync: boolean;
  reason?: string;
  simulationCount: number;
  unknownCount: number;
  scannedCount: number;
  unconfirmedCount: number;
  mismatchedClassCount: number;
  notInRosterCount: number;
  duplicateCount: number;
  invalidStudentNames: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GradebookSyncResult {
  success: boolean;
  error?: string;
  columnId?: string;
}

export interface CommitScoredStudentOptions {
  editingRecordId?: string | null;
  allowReplace?: boolean;
}

export interface CommitScoredStudentResult {
  success: boolean;
  students: ScoredStudent[];
  error?: string;
  action: "created" | "updated" | "replaced" | "rejected";
  replacedRecordId?: string;
}

/**
 * จัดการการเพิ่ม/อัปเดต/แทนที่ผลการตรวจข้อสอบในตาราง
 * OMR-2C2:
 * 1. แก้ไขแถวเดิม (editingRecordId): อัปเดตข้อมูลแถวเดิม ไม่สร้าง ID ใหม่ ไม่เพิ่มจำนวนแถว รักษา source เดิม
 * 2. ตรวจสอบความซ้ำด้วย classId + studentId ห้ามใช้ชื่อหรือเลขที่เป็น key
 * 3. หากสแกนใหม่ตรงกับนักเรียนเดิม ให้บล็อกและขอยืนยันแทนที่ ห้ามทับคะแนนเงียบๆ
 * 4. หากแก้รายการเดิมแล้วเปลี่ยนนักเรียนไปชนแถวอื่น ให้ปฏิเสธทันที
 * 5. ข้อมูลทดลอง (simulation) ต้องไม่บันทึกทับผลการสแกนจริง
 */
export function commitScoredStudent(
  currentStudents: ScoredStudent[],
  candidate: ScoredStudent,
  options?: CommitScoredStudentOptions
): CommitScoredStudentResult {
  // 1. ตรวจสอบการยืนยันตัวตนและห้องเรียน
  if (!candidate.isConfirmed || !candidate.studentId) {
    return {
      success: false,
      students: currentStudents,
      error: "กรุณาเลือกและยืนยันตัวตนนักเรียนจากบัญชีรายชื่อห้องเรียนก่อนลงคะแนนครับ",
      action: "rejected",
    };
  }

  if (!candidate.classId || !candidate.classId.trim()) {
    return {
      success: false,
      students: currentStudents,
      error: "ไม่ได้ระบุห้องเรียน (classId)",
      action: "rejected",
    };
  }

  const editingRecordId = options?.editingRecordId;

  // 2. กรณีเปิดแก้ไขจากแถวเดิม (editingRecordId มีค่า)
  if (editingRecordId) {
    const existingIndex = currentStudents.findIndex((s) => s.id === editingRecordId);
    if (existingIndex === -1) {
      return {
        success: false,
        students: currentStudents,
        error: "ไม่พบรายการตรวจเดิมที่ต้องการแก้ไข",
        action: "rejected",
      };
    }

    const originalRecord = currentStudents[existingIndex];

    // OMR-2C2 กฎข้อ 5: หากแก้รายการเดิมแล้วเปลี่ยนนักเรียนไปชนอีกแถว ต้องปฏิเสธ ไม่รวม/ลบแถวอื่นอัตโนมัติ
    const collision = currentStudents.find(
      (s) =>
        s.id !== editingRecordId &&
        s.classId === candidate.classId &&
        s.studentId === candidate.studentId
    );

    if (collision) {
      return {
        success: false,
        students: currentStudents,
        error: `ไม่สามารถเปลี่ยนนักเรียนเป็นคนนี้ได้ เนื่องจากมีผลตรวจของนักเรียนรหัส ${candidate.studentId} ในห้อง ${candidate.classId} อยู่ในตารางแล้ว`,
        action: "rejected",
      };
    }

    // OMR-2C2 กฎข้อ 6: รักษา source ของรายการเดิม การแก้คำตอบหรือยืนยันนักเรียนต้องไม่เปลี่ยน simulation เป็น scanned
    const updatedRecord: ScoredStudent = {
      ...candidate,
      id: originalRecord.id, // OMR-2C2 กฎข้อ 1: ใช้ record ID เดิม ไม่สร้าง ID ใหม่
      source: originalRecord.source, // รักษา source เดิม
    };

    const nextList = [...currentStudents];
    nextList[existingIndex] = updatedRecord;

    return {
      success: true,
      students: nextList,
      action: "updated",
    };
  }

  // 3. กรณีสแกนใหม่หรือตรวจใหม่ (ไม่มี editingRecordId)
  // OMR-2C2 กฎข้อ 3: ตรวจสอบความซ้ำด้วย classId + studentId ห้ามใช้ชื่อหรือเลขที่เป็น key
  const existingStudent = currentStudents.find(
    (s) => s.classId === candidate.classId && s.studentId === candidate.studentId
  );

  if (existingStudent) {
    // OMR-2C2 กฎข้อ 6: ข้อมูลทดลองต้องไม่ทับรายการสแกนจริง
    if (candidate.source === "simulation" && existingStudent.source === "scanned") {
      return {
        success: false,
        students: currentStudents,
        error: `ไม่อนุญาตให้ใช้ข้อมูลทดลอง (Demo) บันทึกทับผลการสแกนจริงของนักเรียนรหัส ${candidate.studentId}`,
        action: "rejected",
      };
    }

    // OMR-2C2 กฎข้อ 4: หากสแกนใหม่ตรงกับนักเรียนที่มีรายการแล้ว ให้บล็อกพร้อมแจ้งเตือนหรือขอยืนยันแทนที่ ห้ามทับคะแนนเงียบๆ
    if (!options?.allowReplace) {
      return {
        success: false,
        students: currentStudents,
        error: "DUPLICATE_STUDENT_NEED_CONFIRM",
        action: "rejected",
      };
    }

    // เมื่อครูยืนยันแทนที่อย่างชัดเจน
    const replacedRecord: ScoredStudent = {
      ...candidate,
      id: existingStudent.id, // รักษา record ID เดิมของนักเรียน
      source: candidate.source,
    };

    const nextList = currentStudents.map((s) => (s.id === existingStudent.id ? replacedRecord : s));

    return {
      success: true,
      students: nextList,
      action: "replaced",
      replacedRecordId: existingStudent.id,
    };
  }

  // 4. กรณีเพิ่มรายการใหม่ที่ไม่ซ้ำกับใคร
  const newRecord: ScoredStudent = {
    ...candidate,
    id: candidate.id || `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };

  return {
    success: true,
    students: [...currentStudents, newRecord],
    action: "created",
  };
}

/**
 * ตรวจสอบความถูกต้องและแหล่งที่มาของข้อมูลคะแนนทั้งหมดก่อนอนุญาตให้บันทึกลง Gradebook
 * กฎ OMR-2B: หากมีแถวใดเป็น simulation หรือไม่ทราบที่มา ให้ปฏิเสธทั้งชุด ห้ามข้ามบางแถวเงียบๆ
 * กฎ OMR-2C1: ทุกแถวต้องยืนยันตัวตนนักเรียนแล้ว อยู่ใน roster ของห้องปลายทางเดียวกัน และ studentId ต้องมาจาก roster จริง
 * กฎ OMR-2C2:
 * 1. บังคับแต่ละแถวต้องมี classId และตรงกับห้องปลายทาง (ห้าม classId ว่างผ่าน guard)
 * 2. ปฏิเสธชุดข้อมูลที่มีคู่ classId/studentId ซ้ำซ้อน แทนการปล่อยให้แถวท้ายทับแถวแรก
 */
export function validateGradebookSync(
  students: SyncCandidateStudent[],
  options?: ValidateGradebookSyncOptions
): GradebookSyncValidationResult {
  if (!students || students.length === 0) {
    return {
      canSync: false,
      reason: "ไม่มีรายชื่อนักเรียนที่ตรวจแล้วสำหรับบันทึกลงสมุด ปพ.5",
      simulationCount: 0,
      unknownCount: 0,
      scannedCount: 0,
      unconfirmedCount: 0,
      mismatchedClassCount: 0,
      notInRosterCount: 0,
      duplicateCount: 0,
      invalidStudentNames: [],
    };
  }

  let simulationCount = 0;
  let unknownCount = 0;
  let scannedCount = 0;
  let unconfirmedCount = 0;
  let mismatchedClassCount = 0;
  let notInRosterCount = 0;
  let duplicateCount = 0;
  const invalidStudentNames: string[] = [];
  const seenStudentKeys = new Set<string>();

  const targetClassId = options?.targetClassId || (students[0]?.classId ? students[0].classId : undefined);

  // โหลด roster หากไม่ได้ส่งมา และเป็นห้องเดโม
  let effectiveRoster: RosterStudent[] | undefined = options?.roster;
  if (!effectiveRoster && targetClassId && targetClassId.startsWith("demo-room-")) {
    effectiveRoster = getStoredDemoStudents().filter((s) => s.classId === targetClassId);
  }

  // หาก targetClassId เป็นห้องที่ไม่มี roster (เช่น ห้องจริงที่ยังไม่รองรับการดึงออฟไลน์)
  if (targetClassId && (!effectiveRoster || effectiveRoster.length === 0)) {
    return {
      canSync: false,
      reason: `ไม่พบบัญชีรายชื่อของห้องเรียน ${targetClassId} (ปัจจุบันระบบรองรับเฉพาะห้องเดโม หรือต้องเชื่อมต่อ Roster ที่มีอยู่จริง) — บล็อกการส่งคะแนนเพื่อความปลอดภัยของข้อมูล`,
      simulationCount: 0,
      unknownCount: 0,
      scannedCount: 0,
      unconfirmedCount: 0,
      mismatchedClassCount: 0,
      notInRosterCount: students.length,
      duplicateCount: 0,
      invalidStudentNames: students.map((s) => `${s.name} (ไม่มี Roster ของห้อง ${targetClassId})`),
    };
  }

  for (const st of students) {
    // 1. OMR-2B Source Guard
    if (st.source === "simulation") {
      simulationCount++;
      invalidStudentNames.push(`${st.name || "ไม่ระบุชื่อ"} (ข้อมูลทดลอง Demo)`);
      continue;
    } else if (st.source !== "scanned") {
      unknownCount++;
      invalidStudentNames.push(`${st.name || "ไม่ระบุชื่อ"} (ไม่ทราบแหล่งที่มา)`);
      continue;
    } else {
      scannedCount++;
    }

    // 2. OMR-2C1 Identity Confirmation Guard
    const realStudentId = st.studentId;
    if (!st.isConfirmed || !realStudentId) {
      unconfirmedCount++;
      invalidStudentNames.push(`${st.name || "ไม่ระบุชื่อ"} (ยังไม่ยืนยันตัวตนนักเรียน)`);
      continue;
    }

    // ห้ามใช้ record ID หรือ score-* เป็น studentId
    if (realStudentId.startsWith("score-") || realStudentId.startsWith("rec-")) {
      unconfirmedCount++;
      invalidStudentNames.push(`${st.name || "ไม่ระบุชื่อ"} (ใช้ ID รายการตรวจ ${realStudentId} แทนรหัสนักเรียนจากบัญชีรายชื่อ)`);
      continue;
    }

    // 3. OMR-2C2 Classroom Presence & Matching Guard: บังคับแต่ละแถวต้องมี classId และตรงกับห้องปลายทาง
    if (!st.classId || !st.classId.trim()) {
      mismatchedClassCount++;
      invalidStudentNames.push(`${st.name || "ไม่ระบุชื่อ"} (ไม่ได้ระบุรหัสห้องเรียน classId)`);
      continue;
    }

    if (targetClassId && st.classId !== targetClassId) {
      mismatchedClassCount++;
      invalidStudentNames.push(`${st.name} (ห้องเรียน ${st.classId} ไม่ตรงกับห้องปลายทาง ${targetClassId})`);
      continue;
    }

    // 4. OMR-2C2 Duplicate Detection Guard: ปฏิเสธชุดข้อมูลที่มีคู่ classId/studentId ซ้ำ
    const pairKey = `${st.classId}::${realStudentId}`;
    if (seenStudentKeys.has(pairKey)) {
      duplicateCount++;
      invalidStudentNames.push(`${st.name} (พบรายการตรวจซ้ำซ้อน รหัส: ${realStudentId} ในห้อง ${st.classId})`);
      continue;
    }
    seenStudentKeys.add(pairKey);

    // 5. OMR-2C1 Roster Membership Guard
    if (effectiveRoster && effectiveRoster.length > 0) {
      const rosterItem = effectiveRoster.find(
        (r) => r.id === realStudentId && (!targetClassId || r.classId === targetClassId)
      );
      if (!rosterItem) {
        notInRosterCount++;
        invalidStudentNames.push(`${st.name} (รหัส ${realStudentId} ไม่อยู่ในบัญชีรายชื่อห้อง ${targetClassId || ""})`);
        continue;
      }

      // ตรวจสอบเลขที่ตรงกันเพื่อป้องกันสลับตัวตนกรณีชื่อซ้ำหรือเลขที่ชนกัน
      if (rosterItem.number !== st.number) {
        notInRosterCount++;
        invalidStudentNames.push(`${st.name} (เลขที่ ${st.number} ไม่ตรงกับเลขที่ ${rosterItem.number} ในบัญชีรายชื่อ)`);
        continue;
      }
    }
  }

  const hasErrors =
    simulationCount > 0 ||
    unknownCount > 0 ||
    unconfirmedCount > 0 ||
    mismatchedClassCount > 0 ||
    notInRosterCount > 0 ||
    duplicateCount > 0;

  if (hasErrors) {
    const errorParts: string[] = [];
    if (simulationCount > 0) errorParts.push(`${simulationCount} รายการทดลอง`);
    if (unknownCount > 0) errorParts.push(`${unknownCount} รายการไม่ทราบที่มา`);
    if (unconfirmedCount > 0) errorParts.push(`${unconfirmedCount} รายการยังไม่ยืนยันตัวตน`);
    if (mismatchedClassCount > 0) errorParts.push(`${mismatchedClassCount} รายการห้องเรียนไม่ถูกต้องหรือว่างเปล่า`);
    if (notInRosterCount > 0) errorParts.push(`${notInRosterCount} รายการไม่มีในบัญชีรายชื่อห้อง`);
    if (duplicateCount > 0) errorParts.push(`${duplicateCount} รายการซ้ำซ้อน`);

    const detailList = invalidStudentNames.join(", ");
    return {
      canSync: false,
      reason: `พบปัญหาความปลอดภัยก่อนส่งคะแนน (${errorParts.join(", ")}): ${detailList} — ระบบปฏิเสธการบันทึกทั้งชุด กรุณาตรวจทานและยืนยันข้อมูลให้ถูกต้องก่อนบันทึกคะแนนจริง`,
      simulationCount,
      unknownCount,
      scannedCount,
      unconfirmedCount,
      mismatchedClassCount,
      notInRosterCount,
      duplicateCount,
      invalidStudentNames,
    };
  }

  return {
    canSync: true,
    simulationCount: 0,
    unknownCount: 0,
    scannedCount,
    unconfirmedCount: 0,
    mismatchedClassCount: 0,
    notInRosterCount: 0,
    duplicateCount: 0,
    invalidStudentNames: [],
  };
}

/**
 * ดำเนินการซิงก์คะแนนเข้าสู่ Storage โดยผ่านการตรวจสอบ guard อย่างเข้มงวดก่อนเขียนข้อมูลใดๆ
 * OMR-2C1/OMR-2C2: ต้องยืนยันตัวตนนักเรียนแล้ว อยู่ใน Roster ของห้องปลายทาง ไม่มีรายการซ้ำ และใช้ studentId เป็น key
 */
export function syncExamToGradebookStorage(
  students: SyncCandidateStudent[],
  options: {
    classId: string;
    examTitle: string;
    questionCount: number;
    storage: StorageLike;
    roster?: RosterStudent[];
    /** B5A: บัญชีที่ยืนยันแล้ว — ไม่มี = ไม่เขียน storage ใดๆ */
    userId?: string | null;
  }
): GradebookSyncResult {
  const { classId, examTitle, questionCount, storage, roster, userId } = options;

  // 1. Guard Validation: ปฏิเสธทันทีก่อนเกิดการเขียน storage หรือสร้างคอลัมน์ใดๆ
  const validation = validateGradebookSync(students, {
    targetClassId: classId,
    roster,
  });
  if (!validation.canSync) {
    return {
      success: false,
      error: validation.reason,
    };
  }

  // B5A: เขียนเฉพาะส่วนของบัญชีที่ยืนยันแล้ว (userId + classId) — ไม่ใช้คีย์ global เดิม
  const assignmentsKey = accountKey(userId, STORE_NAMES.assignments);
  const assignKey = accountKey(userId, STORE_NAMES.gradebookAssignments(classId));
  const scoreKey = accountKey(userId, STORE_NAMES.gradebookScores(classId));
  if (!assignmentsKey || !assignKey || !scoreKey) {
    return {
      success: false,
      error: "ยังยืนยันบัญชีไม่ได้ จึงไม่บันทึกคะแนนลงสมุด ปพ.5",
    };
  }

  try {
    const columnId = `exam-${Date.now()}`;
    const columnTitle = `${examTitle} (${questionCount} ข้อ)`;

    // 1. บันทึกลงระบบงานมอบหมาย (Assignments v2)
    const raw = storage.getItem(assignmentsKey);
    const existing = raw ? JSON.parse(raw) : [];

    const newAssignment = {
      id: columnId,
      classroomId: classId,
      title: columnTitle,
      category: "สอบวัดผลสัมฤทธิ์",
      maxScore: questionCount,
      dueDate: new Date().toISOString().split("T")[0],
      weight: 15,
      submissions: students.map((st) => ({
        studentId: st.studentId || st.id,
        score: st.score,
        status: "graded",
        submittedAt: new Date().toISOString(),
      })),
    };

    existing.unshift(newAssignment);
    storage.setItem(assignmentsKey, JSON.stringify(existing));

    // 2. บันทึกเข้าคอลัมน์สมุด ปพ.5 (Gradebook Assignments)
    const savedAssignRaw = storage.getItem(assignKey);
    let currentAssigns = savedAssignRaw ? JSON.parse(savedAssignRaw) : [];
    if (!Array.isArray(currentAssigns) || currentAssigns.length === 0) {
      currentAssigns = [
        { id: "a1", title: "ใบงานที่ 1", category: "homework", maxScore: 10, weight: 10 },
        { id: "a2", title: "แบบฝึกหัดบทที่ 1", category: "homework", maxScore: 10, weight: 10 },
        { id: "a3", title: "สอบเก็บคะแนนย่อย", category: "quiz", maxScore: 20, weight: 15 },
        { id: "a4", title: "ชิ้นงาน/โครงงาน", category: "project", maxScore: 20, weight: 15 },
        { id: "a5", title: "จิตพิสัย/ดาวความดี", category: "behavior", maxScore: 10, weight: 10 },
        { id: "a6", title: "สอบกลางภาค", category: "midterm", maxScore: 20, weight: 15 },
        { id: "a7", title: "สอบปลายภาค", category: "final", maxScore: 30, weight: 25 },
      ];
    }
    currentAssigns.push({
      id: columnId,
      title: columnTitle,
      category: "quiz",
      maxScore: questionCount,
      weight: 15,
    });
    storage.setItem(assignKey, JSON.stringify(currentAssigns));

    // 3. บันทึกคะแนนนักเรียนแต่ละคนลงสมุด ปพ.5 (Gradebook Scores)
    // OMR-2C1: ต้องใช้ studentId จาก roster เป็น key ใน gradebook_scores
    const savedScoreRaw = storage.getItem(scoreKey);
    const currentScores: Record<string, Record<string, number | null>> = savedScoreRaw
      ? JSON.parse(savedScoreRaw)
      : {};

    students.forEach((st) => {
      const realId = st.studentId || st.id;
      if (!currentScores[realId]) currentScores[realId] = {};
      currentScores[realId][columnId] = st.score;
    });
    storage.setItem(scoreKey, JSON.stringify(currentScores));

    return {
      success: true,
      columnId,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "เกิดข้อผิดพลาดในการบันทึกคะแนน",
    };
  }
}
