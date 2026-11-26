import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateGradebookSync,
  syncExamToGradebookStorage,
  commitScoredStudent,
  type SyncCandidateStudent,
  type ScoredStudent,
  type StorageLike,
  type RosterStudent,
} from './omr-gradebook-guard';
import { accountKey } from './account-storage/account-storage';
import { STORE_NAMES } from './account-storage/teacher-work-store';

// B5A: การซิงค์เขียนเฉพาะส่วนของบัญชีที่ยืนยันแล้ว
const OMR_USER = 'aaaaaaaa-0000-4000-8000-0000000000e1';
const ASSIGN_KEY = accountKey(OMR_USER, STORE_NAMES.assignments)!;
const SCORES_KEY = accountKey(OMR_USER, STORE_NAMES.gradebookScores('demo-room-1'))!;

function createMockStorage(): { storage: StorageLike; getWriteCount: () => number; data: Map<string, string> } {
  const map = new Map<string, string>();
  let writeCount = 0;
  const storage: StorageLike = {
    getItem: (key: string) => map.get(key) || null,
    setItem: (key: string, value: string) => {
      writeCount++;
      map.set(key, value);
    },
  };
  return {
    storage,
    getWriteCount: () => writeCount,
    data: map,
  };
}

// ─── OMR-2B Tests ───

test('OMR-2B: ปฏิเสธการบันทึกเมื่อตารางนักเรียนว่างเปล่า', () => {
  const result = validateGradebookSync([]);
  assert.equal(result.canSync, false);
  assert.equal(result.scannedCount, 0);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage([], {
    classId: 'demo-room-1',
    examTitle: 'ทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'ต้องไม่มีการเขียน storage ใดๆ เมื่อตารางว่าง');
});

test('OMR-2B: ข้อมูลจากการทดลองสแกน (Simulation/Demo) ต้องถูกบล็อกจากการบันทึกลง Gradebook', () => {
  const demoStudent: SyncCandidateStudent = {
    id: 'rec-demo-1',
    studentId: 'demo-1',
    classId: 'demo-room-1',
    isConfirmed: true,
    name: 'ด.ช. กิตติศักดิ์ เจริญดี',
    number: 1,
    score: 18,
    source: 'simulation',
  };

  const validation = validateGradebookSync([demoStudent], { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.simulationCount, 1);
  assert.match(validation.reason || '', /พบปัญหาความปลอดภัยก่อนส่งคะแนน/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage([demoStudent], {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบตัวอย่าง',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'Storage ต้องไม่ถูกเขียนเมื่อมีรายการทดลอง');
  assert.equal(mock.data.has(ASSIGN_KEY), false);
  assert.equal(mock.data.has(SCORES_KEY), false);
});

test('OMR-2B: เปิดแก้รายการทดลอง (เปลี่ยนชื่อ/คำตอบ) แล้วกดยืนยัน ยังคงต้องถูกบล็อก (Source ไม่เปลี่ยน)', () => {
  const editedDemoStudent: SyncCandidateStudent = {
    id: 'rec-demo-1',
    studentId: 'demo-1',
    classId: 'demo-room-1',
    isConfirmed: true,
    name: 'ด.ช. กิตติศักดิ์ เจริญดี',
    number: 1,
    score: 20,
    source: 'simulation', // OMR-2B: การแก้ไขด้วยมือต้องไม่เปลี่ยน simulation ให้เป็น scanned
  };

  const validation = validateGradebookSync([editedDemoStudent], { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.simulationCount, 1);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage([editedDemoStudent], {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบตัวอย่าง',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'การแก้ไขด้วยมือต้องไม่ทำให้ข้อมูลทดลองถูกเขียนลง storage');
});

test('OMR-2B: ชุดข้อมูลผสมผลสแกนจริงกับผลทดลอง ต้องถูกปฏิเสธทั้งชุด (ห้ามข้ามแถวเงียบๆ)', () => {
  const mixedStudents: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      studentId: 'demo-2',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 19,
      source: 'scanned',
    },
    {
      id: 'rec-demo-1',
      studentId: 'demo-1',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. กิตติศักดิ์ เจริญดี',
      number: 1,
      score: 18,
      source: 'simulation',
    },
  ];

  const validation = validateGradebookSync(mixedStudents, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false, 'ต้องปฏิเสธทั้งชุดเมื่อมีรายการ simulation ปน');
  assert.equal(validation.scannedCount, 1);
  assert.equal(validation.simulationCount, 1);
  assert.equal(validation.invalidStudentNames.length, 1);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(mixedStudents, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'ห้ามเขียนข้อมูลแม้จะมีแถวสแกนจริงปนอยู่ด้วย');
});

test('OMR-2B: แถวที่ไม่มีข้อมูลที่มา (undefined/unknown source) ไม่ถือเป็นผลสแกนจริงโดยอัตโนมัติ', () => {
  const legacyUnknownStudent: SyncCandidateStudent = {
    id: 'rec-legacy-1',
    studentId: 'demo-3',
    classId: 'demo-room-1',
    isConfirmed: true,
    name: 'ด.ช. ณัฐวุฒิ มีปัญญา',
    number: 3,
    score: 15,
  };

  const validation = validateGradebookSync([legacyUnknownStudent], { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false, 'ต้องปฏิเสธแถวที่ไม่ทราบแหล่งที่มา');
  assert.equal(validation.unknownCount, 1);
  assert.equal(validation.scannedCount, 0);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage([legacyUnknownStudent], {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0);
});

// ─── OMR-2C1 Tests ───

test('OMR-2C1: ปฏิเสธการบันทึกเมื่อนักเรียนยังไม่ได้รับการยืนยันตัวตน (isConfirmed: false หรือไม่มี studentId) -> write count = 0', () => {
  const unconfirmedStudents: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      classId: 'demo-room-1',
      name: 'ด.ช. กิตติศักดิ์ เจริญดี',
      number: 1,
      score: 18,
      source: 'scanned',
      isConfirmed: false, // ยังไม่ได้ยืนยันตัวตน
    },
  ];

  const validation = validateGradebookSync(unconfirmedStudents, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.unconfirmedCount, 1);
  assert.match(validation.reason || '', /ยังไม่ยืนยันตัวตน/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(unconfirmedStudents, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'ต้องไม่เขียน storage เมื่อมีนักเรียนที่ยังไม่ยืนยัน');
});

test('OMR-2C1: ปฏิเสธเมื่อใช้ record ID (score-* หรือ rec-*) เป็น studentId -> write count = 0', () => {
  const invalidIdStudent: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      studentId: 'score-1730640000', // PM bug: ห้ามใช้ score-* เป็น studentId
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 19,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(invalidIdStudent, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.unconfirmedCount, 1);
  assert.match(validation.reason || '', /ใช้ ID รายการตรวจ/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(invalidIdStudent, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0);
});

test('OMR-2C1: ปฏิเสธเมื่อนักเรียนไม่มีใน Roster ของห้องปลายทาง -> write count = 0', () => {
  const notInRosterStudent: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-99',
      studentId: 'unknown-student-99',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'นายสมชาย ไม่อยู่ในห้อง',
      number: 99,
      score: 15,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(notInRosterStudent, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.notInRosterCount, 1);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(notInRosterStudent, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0);
});

test('OMR-2C1: ปฏิเสธเมื่อ classId ของนักเรียนไม่ตรงกับห้องปลายทาง (classId mismatch) -> write count = 0', () => {
  const roomMismatchStudents: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      studentId: 'demo-201', // นักเรียนของ demo-room-2
      classId: 'demo-room-2', // อยู่ห้อง 2
      isConfirmed: true,
      name: 'ด.ช. ธนกร พลอยดี',
      number: 1,
      score: 18,
      source: 'scanned',
    },
  ];

  // พยายามส่งเข้าห้อง demo-room-1
  const validation = validateGradebookSync(roomMismatchStudents, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.mismatchedClassCount, 1);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(roomMismatchStudents, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'ห้องไม่ตรงกันต้องไม่เขียน storage เด็ดขาด');
});

test('OMR-2C1: นักเรียนเลขที่เหมือนกันในคนละห้องไม่ถือเป็นคนเดียวกัน (demo-1 ใน demo-room-1 vs demo-201 ใน demo-room-2)', () => {
  const studentRoom1: SyncCandidateStudent = {
    id: 'rec-1',
    studentId: 'demo-1',
    classId: 'demo-room-1',
    isConfirmed: true,
    name: 'ด.ช. กิตติศักดิ์ เจริญดี',
    number: 1,
    score: 18,
    source: 'scanned',
  };

  const studentRoom2: SyncCandidateStudent = {
    id: 'rec-2',
    studentId: 'demo-201',
    classId: 'demo-room-2',
    isConfirmed: true,
    name: 'ด.ช. ธนกร พลอยดี',
    number: 1,
    score: 19,
    source: 'scanned',
  };

  assert.notEqual(studentRoom1.studentId, studentRoom2.studentId);
  assert.notEqual(studentRoom1.classId, studentRoom2.classId);

  const validation = validateGradebookSync([studentRoom2], { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.mismatchedClassCount, 1);
});

test('OMR-2C1: ชื่อซ้ำในคนละห้อง/คนละ ID แยกกันเด็ดขาดด้วย studentId จาก roster (demo-5 vs demo-202)', () => {
  const studentInRoom1: SyncCandidateStudent = {
    id: 'rec-1',
    studentId: 'demo-5',
    classId: 'demo-room-1',
    isConfirmed: true,
    name: 'ด.ช. ปวริศ เกียรติชัย',
    number: 5,
    score: 17,
    source: 'scanned',
  };

  const studentInRoom2: SyncCandidateStudent = {
    id: 'rec-2',
    studentId: 'demo-202',
    classId: 'demo-room-2',
    isConfirmed: true,
    name: 'ด.ช. ปวริศ เกียรติชัย',
    number: 2,
    score: 16,
    source: 'scanned',
  };

  assert.equal(studentInRoom1.name, studentInRoom2.name);
  assert.notEqual(studentInRoom1.studentId, studentInRoom2.studentId);
  assert.notEqual(studentInRoom1.number, studentInRoom2.number);

  const validation1 = validateGradebookSync([studentInRoom1], { targetClassId: 'demo-room-1' });
  assert.equal(validation1.canSync, true);

  const validation2 = validateGradebookSync([studentInRoom2], { targetClassId: 'demo-room-1' });
  assert.equal(validation2.canSync, false);
});

test('OMR-2C1: ผลการสแกนจริงทั้งหมดที่ยืนยันตัวตนแล้ว ได้รับอนุญาตให้บันทึกลง Gradebook Storage ได้ และใช้ studentId เป็น key', () => {
  const confirmedScannedStudents: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      studentId: 'demo-2',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 19,
      source: 'scanned',
    },
    {
      id: 'rec-scan-2',
      studentId: 'demo-3',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ณัฐวุฒิ มีปัญญา',
      number: 3,
      score: 17,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(confirmedScannedStudents, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, true);
  assert.equal(validation.scannedCount, 2);
  assert.equal(validation.simulationCount, 0);
  assert.equal(validation.unconfirmedCount, 0);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(confirmedScannedStudents, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, true);
  assert.equal(mock.getWriteCount() > 0, true, 'ต้องมีการเขียน storage เมื่อข้อมูลถูกต้องครบถ้วน');

  const scoresRaw = mock.data.get(SCORES_KEY);
  assert.ok(scoresRaw);
  const parsedScores = JSON.parse(scoresRaw);
  assert.ok(parsedScores['demo-2'], 'ต้องมี key demo-2');
  assert.ok(parsedScores['demo-3'], 'ต้องมี key demo-3');
  assert.equal(parsedScores['rec-scan-1'], undefined, 'ต้องไม่มี key rec-scan-1');

  const assignRaw = mock.data.get(ASSIGN_KEY);
  assert.ok(assignRaw);
  const parsedAssign = JSON.parse(assignRaw);
  const submissionIds = parsedAssign[0].submissions.map((s: any) => s.studentId);
  assert.deepEqual(submissionIds, ['demo-2', 'demo-3']);
});

test('OMR-2C1: บล็อกการส่งคะแนนหากห้องปลายทางไม่มี Roster หรือเป็นห้องจริงที่ยังไม่รองรับ -> write count = 0', () => {
  const students: SyncCandidateStudent[] = [
    {
      id: 'rec-scan-1',
      studentId: 'real-std-101',
      classId: 'real-room-99',
      isConfirmed: true,
      name: 'นายกิตติ ทดสอบ',
      number: 1,
      score: 18,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(students, { targetClassId: 'real-room-99' });
  assert.equal(validation.canSync, false);
  assert.match(validation.reason || '', /ไม่พบบัญชีรายชื่อของห้องเรียน/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(students, {
    classId: 'real-room-99',
    examTitle: 'แบบทดสอบห้องจริง',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'ต้องไม่เขียน storage เมื่อห้องไม่มี roster');
});

// ─── OMR-2C2 Tests: ป้องกันรายการตรวจซ้ำและการแก้ไขรายการเดิมอย่างถูกต้อง ───

test('OMR-2C2: เปิดแก้แถวเดิม เปลี่ยนคำตอบ บันทึกแล้ว record ID เดิม จำนวนแถวเท่าเดิม และคะแนนเปลี่ยนถูกต้อง', () => {
  const initialRow: ScoredStudent = {
    id: 'rec-fixed-100',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 3],
    score: 15,
    totalQuestions: 20,
    percentage: 75,
    status: 'pass',
    source: 'scanned',
  };

  const initialList = [initialRow];

  // แก้ไขคำตอบจนคะแนนเปลี่ยนเป็น 18
  const candidateEdit: ScoredStudent = {
    ...initialRow,
    answers: [0, 1, 2, 0],
    score: 18,
    percentage: 90,
  };

  const result = commitScoredStudent(initialList, candidateEdit, {
    editingRecordId: 'rec-fixed-100',
  });

  assert.equal(result.success, true);
  assert.equal(result.action, 'updated');
  assert.equal(result.students.length, 1, 'จำนวนแถวต้องเท่าเดิม (ไม่เกิดแถวซ้ำ)');
  assert.equal(result.students[0].id, 'rec-fixed-100', 'record ID ต้องเป็น ID เดิมเสมอ');
  assert.equal(result.students[0].score, 18, 'คะแนนต้องอัปเดตเป็นคะแนนใหม่');
  assert.equal(result.students[0].source, 'scanned', 'ต้องรักษา source เดิม');
});

test('OMR-2C2: สแกนใหม่สำหรับนักเรียนคนเดิม ต้องขอยืนยันแทนที่ (DUPLICATE_STUDENT_NEED_CONFIRM) ไม่ทับเงียบ', () => {
  const initialRow: ScoredStudent = {
    id: 'rec-original-1',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 3],
    score: 14,
    totalQuestions: 20,
    percentage: 70,
    status: 'pass',
    source: 'scanned',
  };

  const candidateNewScan: ScoredStudent = {
    id: 'rec-new-scan-999',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 0],
    score: 19,
    totalQuestions: 20,
    percentage: 95,
    status: 'pass',
    source: 'scanned',
  };

  // เรียกโดยไม่ระบุ allowReplace
  const result = commitScoredStudent([initialRow], candidateNewScan, {
    editingRecordId: null,
    allowReplace: false,
  });

  assert.equal(result.success, false);
  assert.equal(result.error, 'DUPLICATE_STUDENT_NEED_CONFIRM', 'ต้องแจ้งเตือนขอการยืนยันก่อน ห้ามทับคะแนนเงียบๆ');
  assert.equal(result.students.length, 1);
  assert.equal(result.students[0].score, 14, 'ข้อมูลเดิมต้องไม่ถูกเปลี่ยน');
});

test('OMR-2C2: สแกนใหม่สำหรับนักเรียนคนเดิม เมื่อยืนยันแทนที่ (allowReplace: true) อัปเดตแถวเดิม รักษา record ID เดิม และไม่เพิ่มแถว', () => {
  const initialRow: ScoredStudent = {
    id: 'rec-original-1',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 3],
    score: 14,
    totalQuestions: 20,
    percentage: 70,
    status: 'pass',
    source: 'scanned',
  };

  const candidateNewScan: ScoredStudent = {
    id: 'rec-new-scan-999',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 0],
    score: 19,
    totalQuestions: 20,
    percentage: 95,
    status: 'pass',
    source: 'scanned',
  };

  const result = commitScoredStudent([initialRow], candidateNewScan, {
    editingRecordId: null,
    allowReplace: true, // ผู้ใช้กดยืนยันแทนที่
  });

  assert.equal(result.success, true);
  assert.equal(result.action, 'replaced');
  assert.equal(result.students.length, 1, 'ต้องไม่เพิ่มแถวใหม่');
  assert.equal(result.students[0].id, 'rec-original-1', 'ต้องรักษา record ID เดิมของนักเรียน');
  assert.equal(result.students[0].score, 19, 'คะแนนต้องถูกแทนที่');
});

test('OMR-2C2: เปลี่ยนตัวตนของแถวเดิมไปชนนักเรียนอีกแถวในตาราง ต้องถูกบล็อก (ไม่รวม/ลบแถวอื่น)', () => {
  const row1: ScoredStudent = {
    id: 'rec-1',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 3],
    score: 15,
    totalQuestions: 20,
    percentage: 75,
    status: 'pass',
    source: 'scanned',
  };

  const row2: ScoredStudent = {
    id: 'rec-2',
    studentId: 'demo-3',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 3,
    name: 'ด.ช. ณัฐวุฒิ มีปัญญา',
    answers: [1, 1, 2, 3],
    score: 16,
    totalQuestions: 20,
    percentage: 80,
    status: 'pass',
    source: 'scanned',
  };

  const tableList = [row1, row2];

  // พยายามเปิดแก้ไข row1 แล้วเปลี่ยน studentId เป็น demo-3 (ไปชนกับ row2)
  const candidateCollide: ScoredStudent = {
    ...row1,
    studentId: 'demo-3', // ไปชนกับ row2
    name: 'ด.ช. ณัฐวุฒิ มีปัญญา',
    number: 3,
  };

  const result = commitScoredStudent(tableList, candidateCollide, {
    editingRecordId: 'rec-1',
  });

  assert.equal(result.success, false, 'ต้องปฏิเสธเมื่อเปลี่ยนไปชนแถวอื่น');
  assert.match(result.error || '', /มีผลตรวจของนักเรียนรหัส demo-3/);
  assert.equal(result.students.length, 2, 'ตารางต้องไม่เปลี่ยนรูปและไม่รวม/ลบแถวอื่น');
});

test('OMR-2C2: ข้อมูลทดลอง (simulation) ต้องถูกบล็อกจากการบันทึกทับผลการสแกนจริง', () => {
  const realScannedRow: ScoredStudent = {
    id: 'rec-real-1',
    studentId: 'demo-2',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 1, 2, 3],
    score: 17,
    totalQuestions: 20,
    percentage: 85,
    status: 'pass',
    source: 'scanned',
  };

  const simulationCandidate: ScoredStudent = {
    id: 'rec-sim-1',
    studentId: 'demo-2', // นักเรียนคนเดียวกัน
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 2,
    name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
    answers: [0, 0, 0, 0],
    score: 20,
    totalQuestions: 20,
    percentage: 100,
    status: 'pass',
    source: 'simulation',
  };

  const result = commitScoredStudent([realScannedRow], simulationCandidate, {
    editingRecordId: null,
    allowReplace: true,
  });

  assert.equal(result.success, false);
  assert.match(result.error || '', /ไม่อนุญาตให้ใช้ข้อมูลทดลอง.*ทับผลการสแกนจริง/);
  assert.equal(result.students[0].source, 'scanned');
});

test('OMR-2C2: การแก้ไขแถวเดิมต้องรักษา source เดิม (simulation ไม่เปลี่ยนเป็น scanned)', () => {
  const simRow: ScoredStudent = {
    id: 'rec-sim-100',
    studentId: 'demo-1',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 1,
    name: 'ด.ช. กิตติศักดิ์ เจริญดี',
    answers: [0, 1, 2, 3],
    score: 15,
    totalQuestions: 20,
    percentage: 75,
    status: 'pass',
    source: 'simulation',
  };

  // แสร้งว่าหน้า UI ส่ง source: "scanned" มาตอนเปิดแก้
  const editedCandidate: ScoredStudent = {
    ...simRow,
    answers: [1, 1, 2, 3],
    score: 18,
    source: 'scanned',
  };

  const result = commitScoredStudent([simRow], editedCandidate, {
    editingRecordId: 'rec-sim-100',
  });

  assert.equal(result.success, true);
  assert.equal(result.students[0].source, 'simulation', 'source เดิมต้องเป็น simulation เสมอ');
});

test('OMR-2C2: ชื่อหรือเลขที่เหมือนกันแต่คนละห้อง (classId ต่างกัน) ไม่ถือว่าซ้ำกัน เพิ่มได้ทั้งสองรายการ', () => {
  const studentRoom1: ScoredStudent = {
    id: 'rec-r1-1',
    studentId: 'demo-1',
    classId: 'demo-room-1',
    isConfirmed: true,
    number: 1,
    name: 'ด.ช. กิตติศักดิ์ เจริญดี',
    answers: [0, 1, 2, 3],
    score: 15,
    totalQuestions: 20,
    percentage: 75,
    status: 'pass',
    source: 'scanned',
  };

  // เลขที่ 1 เหมือนกันแต่อยู่ demo-room-2 (ID: demo-201)
  const studentRoom2: ScoredStudent = {
    id: 'rec-r2-1',
    studentId: 'demo-201',
    classId: 'demo-room-2',
    isConfirmed: true,
    number: 1,
    name: 'ด.ช. ธนกร พลอยดี',
    answers: [1, 2, 3, 0],
    score: 16,
    totalQuestions: 20,
    percentage: 80,
    status: 'pass',
    source: 'scanned',
  };

  const result = commitScoredStudent([studentRoom1], studentRoom2, {
    editingRecordId: null,
    allowReplace: false,
  });

  assert.equal(result.success, true);
  assert.equal(result.action, 'created');
  assert.equal(result.students.length, 2, 'ต้องเพิ่มได้ทั้งสองคนเพราะคนละห้องเรียน');
});

test('OMR-2C2 Guard: ปฏิเสธชุดข้อมูลที่มีคู่ classId/studentId ซ้ำซ้อนก่อนเขียน storage -> write count = 0', () => {
  const duplicateRows: SyncCandidateStudent[] = [
    {
      id: 'rec-1',
      studentId: 'demo-2',
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 15,
      source: 'scanned',
    },
    {
      id: 'rec-2',
      studentId: 'demo-2', // ซ้ำรหัส demo-2 ใน demo-room-1
      classId: 'demo-room-1',
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 19,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(duplicateRows, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.duplicateCount, 1);
  assert.match(validation.reason || '', /พบรายการตรวจซ้ำซ้อน/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(duplicateRows, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'เมื่อมีรายการซ้ำซ้อน ต้องไม่มีการเขียน storage เด็ดขาด');
});

test('OMR-2C2 Guard: ปฏิเสธแถวที่มี classId หายไปหรือเป็นค่าว่าง -> write count = 0', () => {
  const missingClassRows: SyncCandidateStudent[] = [
    {
      id: 'rec-1',
      studentId: 'demo-2',
      classId: '', // classId ว่างเปล่า
      isConfirmed: true,
      name: 'ด.ช. ชัยวัฒน์ สุขสวัสดิ์',
      number: 2,
      score: 15,
      source: 'scanned',
    },
  ];

  const validation = validateGradebookSync(missingClassRows, { targetClassId: 'demo-room-1' });
  assert.equal(validation.canSync, false);
  assert.equal(validation.mismatchedClassCount, 1);
  assert.match(validation.reason || '', /ไม่ได้ระบุรหัสห้องเรียน classId/);

  const mock = createMockStorage();
  const syncResult = syncExamToGradebookStorage(missingClassRows, {
    classId: 'demo-room-1',
    examTitle: 'แบบทดสอบปลายภาค',
    questionCount: 20,
    storage: mock.storage,
    userId: OMR_USER,
  });

  assert.equal(syncResult.success, false);
  assert.equal(mock.getWriteCount(), 0, 'เมื่อ classId ว่าง ต้องไม่เขียน storage');
});

test('B5A: ข้อมูลผ่าน guard ครบแต่ไม่มีบัญชีที่ยืนยัน → ไม่เขียน storage และไม่แตะคีย์ global เดิม', () => {
  const students: SyncCandidateStudent[] = [
    { id: 'rec-scan-1', studentId: 'demo-2', classId: 'demo-room-1', isConfirmed: true, name: 'SYN', number: 2, score: 15, source: 'scanned' },
  ];
  for (const userId of [undefined, null, '', 'bad id']) {
    const mock = createMockStorage();
    const res = syncExamToGradebookStorage(students, { classId: 'demo-room-1', examTitle: 'SYN', questionCount: 20, storage: mock.storage, userId });
    assert.equal(res.success, false);
    assert.equal(mock.getWriteCount(), 0);
  }
  const mock = createMockStorage();
  const ok = syncExamToGradebookStorage(students, { classId: 'demo-room-1', examTitle: 'SYN', questionCount: 20, storage: mock.storage, userId: OMR_USER });
  assert.equal(ok.success, true);
  assert.equal(mock.data.has('teacher_hub_assignments_v2'), false, 'global legacy key untouched');
  assert.equal(mock.data.has('gradebook_scores_demo-room-1'), false, 'global legacy key untouched');
  assert.ok(mock.data.has(SCORES_KEY));
});
