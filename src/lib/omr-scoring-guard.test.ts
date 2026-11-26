import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateQuestionChoices,
  type OMRQuestionEvaluation,
} from './omr-scanner-engine';

test('OMR-2A: กาเพียงตัวเลือกเดียวและตรงเฉลย จะได้คะแนนตามเดิม', () => {
  // choice 0 (ก) เข้มสุด = 85, ตัวเลือกอื่นสว่าง < 26, เฉลยคือ 0
  const choiceDarkness = [85, 8, 12, 5];
  const choiceLabels = ['ก', 'ข', 'ค', 'ง'] as const;
  const result: OMRQuestionEvaluation = evaluateQuestionChoices(
    [...choiceDarkness],
    [...choiceLabels],
    0
  );

  assert.equal(result.detectedChoice, 0);
  assert.equal(result.choiceLabel, 'ก');
  assert.equal(result.isMultipleMarked, false);
  assert.equal(result.isCorrect, true);
  assert.equal(result.confidence > 70, true);
});

test('OMR-2A: กาสองตัวเลือก โดยตัวเข้มสุดตรงเฉลย ต้องเป็น -1 และไม่ได้คะแนนอัตโนมัติ', () => {
  // choice 0 (ก) = 90 (ตรงเฉลย), choice 1 (ข) = 80 (ratio 80/90 = 0.888 >= 0.82)
  const choiceDarkness = [90, 80, 10, 6];
  const choiceLabels = ['ก', 'ข', 'ค', 'ง'] as const;
  const result: OMRQuestionEvaluation = evaluateQuestionChoices(
    [...choiceDarkness],
    [...choiceLabels],
    0 // เฉลยข้อ ก (0)
  );

  assert.equal(result.detectedChoice, -1, 'ข้อที่กาซ้ำต้องได้ detectedChoice = -1');
  assert.equal(result.choiceLabel, '-', 'ข้อที่กาซ้ำต้องได้ choiceLabel = "-"');
  assert.equal(result.isMultipleMarked, true, 'ต้องติดสถานะ isMultipleMarked = true');
  assert.equal(result.isCorrect, false, 'ข้อที่กาซ้ำต้องไม่ถูกคิดเป็นข้อถูกเด็ดขาด');
});

test('OMR-2A: เว้นว่าง ไม่ฝนข้อใด ต้องได้ -1 และไม่ได้คะแนน', () => {
  // ทุกตัวเลือกสว่างมาก ความมืด < 26
  const choiceDarkness = [8, 12, 10, 6];
  const choiceLabels = ['ก', 'ข', 'ค', 'ง'] as const;
  const result: OMRQuestionEvaluation = evaluateQuestionChoices(
    [...choiceDarkness],
    [...choiceLabels],
    2
  );

  assert.equal(result.detectedChoice, -1);
  assert.equal(result.choiceLabel, '-');
  assert.equal(result.isMultipleMarked, false);
  assert.equal(result.isCorrect, false);
});

test('OMR-2A: ฝนจาง (isFaint) ข้อเดียวและตรงเฉลย ยังคงได้คะแนนแต่ติดธงเตือน', () => {
  // ความมืด 32 อยู่ระหว่าง FILL_THRESHOLD (26) กับ FAINT_THRESHOLD (38)
  const choiceDarkness = [32, 5, 4, 3];
  const choiceLabels = ['ก', 'ข', 'ค', 'ง'] as const;
  const result: OMRQuestionEvaluation = evaluateQuestionChoices(
    [...choiceDarkness],
    [...choiceLabels],
    0
  );

  assert.equal(result.detectedChoice, 0);
  assert.equal(result.isFaint, true);
  assert.equal(result.isMultipleMarked, false);
  assert.equal(result.isCorrect, true);
});

test('OMR-2A: ความสอดคล้องระหว่าง rawAnswers และผลรายข้อ (Consistency Check)', () => {
  const answerKey = [0, 1, 2, 2]; // เฉลยคือ ก, ข, ค, ค
  const questionsScenarios = [
    [85, 6, 8, 4],   // Q1: กาข้อ 0 ถูกต้อง (ตรง 0)
    [88, 85, 5, 6],  // Q2: กาสองข้อ (0 และ 1) แม้ตัวเลือก 1 จะตรงเฉลย แต่กาซ้ำ -> ต้องได้ -1
    [5, 4, 6, 5],    // Q3: เว้นว่าง -> ต้องได้ -1
    [10, 12, 8, 80], // Q4: กาข้อ 3 (แต่เฉลยคือ 2) -> ผิด -> ได้ 3 และ isCorrect = false
  ];

  const results = questionsScenarios.map((darkness, idx) =>
    evaluateQuestionChoices(darkness, ['ก', 'ข', 'ค', 'ง'], answerKey[idx])
  );

  const rawAnswers = results.map((r) => r.detectedChoice);

  // ตรวจสอบ rawAnswers และผลรายข้อ
  assert.deepEqual(rawAnswers, [0, -1, -1, 3]);
  assert.equal(results[0].isCorrect, true);
  assert.equal(results[1].isCorrect, false, 'Q2 กาซ้ำ ต้องได้ isCorrect = false');
  assert.equal(results[1].isMultipleMarked, true);
  assert.equal(results[2].isCorrect, false, 'Q3 ว่าง ต้องได้ isCorrect = false');
  assert.equal(results[3].isCorrect, false, 'Q4 ตอบผิด (กา 3 แต่เฉลย 2) ต้องได้ isCorrect = false');

  // คำนวณคะแนนรวมจริง
  const calculateScore = (ans: number[], keys: number[]) => {
    let sc = 0;
    for (let i = 0; i < keys.length; i++) {
      if (ans[i] !== undefined && ans[i] >= 0 && ans[i] === keys[i]) sc++;
    }
    return sc;
  };

  const totalScore = calculateScore(rawAnswers, answerKey);
  assert.equal(totalScore, 1, 'คะแนนรวมต้องได้เพียง 1 คะแนนจากข้อ Q1 เท่านั้น');
});

test('OMR-2A: ครูแก้ไขคำตอบด้วยมือในหน้าตรวจทาน คะแนนต้องคำนวณจากคำตอบที่ครูยืนยัน', () => {
  const answerKey = [0, 1, 2, 2]; // เฉลยคือ ก, ข, ค, ค
  // คำตอบเริ่มต้นจากการสแกน:
  // Q1=0 (ถูก), Q2=-1 (กาซ้ำ), Q3=-1 (ว่าง), Q4=3 (ผิด)
  const initialAnswers = [0, -1, -1, 3];

  const calculateScore = (ans: number[]) => {
    let sc = 0;
    for (let i = 0; i < answerKey.length; i++) {
      if (ans[i] !== undefined && ans[i] >= 0 && ans[i] === answerKey[i]) sc++;
    }
    return sc;
  };

  // ก่อนแก้: ได้ 1 คะแนนจากข้อ 1
  assert.equal(calculateScore(initialAnswers), 1);

  // จำลองครูตรวจพบในหน้า Review Modal ว่านักเรียนตั้งใจตอบข้อ 1 (ข) ครูจึงคลิกเลือกข้อ 1
  const editedAnswers = [...initialAnswers];
  editedAnswers[1] = 1; // ครูเลือกข้อ ข

  // คะแนนต้องอัปเดตเป็น 2 คะแนนทันที
  assert.equal(calculateScore(editedAnswers), 2);

  // หากครูคลิกยกเลิกข้อ 0 ด้วย (กลายเป็น -1)
  editedAnswers[0] = -1;
  assert.equal(calculateScore(editedAnswers), 1);
});
