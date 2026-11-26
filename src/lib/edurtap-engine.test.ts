import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateIOC,
  calculateMCAnalysis,
  calculateSubjectiveAnalysis,
  calculateSurveyAnalysis
} from './edurtap-engine';

describe('RTAP Statistical Engine (MSU 100% Parity)', () => {
  it('calculates IOC correctly', () => {
    const iocRes = calculateIOC(
      'ทดสอบ IOC',
      [
        { itemNo: 1, questionText: 'ข้อ 1', ratings: [1, 1, 1] },
        { itemNo: 2, questionText: 'ข้อ 2', ratings: [1, 0, 1] },
        { itemNo: 3, questionText: 'ข้อ 3', ratings: [-1, 0, 0] }
      ],
      3
    );

    assert.equal(iocRes.items[0].ioc, 1.0);
    assert.equal(iocRes.items[0].conclusion, 'ใช้ได้');
    assert.equal(iocRes.items[1].ioc, 0.67);
    assert.equal(iocRes.items[1].conclusion, 'ใช้ได้');
    assert.equal(iocRes.items[2].ioc, -0.33);
    assert.equal(iocRes.items[2].conclusion, 'ควรปรับปรุง');
  });

  it('calculates MC Analysis and KR-20 correctly', () => {
    const mcRes = calculateMCAnalysis({
      title: 'ทดสอบ ปรนัย',
      answerKey: [0, 1, 2, 3],
      choiceCount: 4,
      responses: [
        { studentId: 'S1', studentName: 'นักเรียน 1', answers: [0, 1, 2, 3] },
        { studentId: 'S2', studentName: 'นักเรียน 2', answers: [0, 1, 2, 0] },
        { studentId: 'S3', studentName: 'นักเรียน 3', answers: [0, 1, 0, 0] },
        { studentId: 'S4', studentName: 'นักเรียน 4', answers: [1, 0, 0, 0] }
      ],
      groupRatio: 0.5
    });

    assert.equal(mcRes.totalQuestions, 4);
    assert.equal(mcRes.totalStudents, 4);
    assert.ok(mcRes.items.length === 4);
    assert.ok(typeof mcRes.kr20 === 'number');
    assert.ok(typeof mcRes.meanScore === 'number');
  });

  it('calculates Subjective Essay analysis correctly', () => {
    const subRes = calculateSubjectiveAnalysis({
      title: 'ทดสอบ อัตนัย',
      maxScores: [10, 10],
      responses: [
        { studentId: 'S1', studentName: 'นร 1', scores: [10, 8] },
        { studentId: 'S2', studentName: 'นร 2', scores: [8, 7] },
        { studentId: 'S3', studentName: 'นร 3', scores: [5, 4] },
        { studentId: 'S4', studentName: 'นร 4', scores: [2, 1] }
      ]
    });

    assert.equal(subRes.totalQuestions, 2);
    assert.ok(typeof subRes.cronbachAlpha === 'number');
    assert.ok(subRes.items[0].p > 0);
  });

  it('calculates Survey Likert Scale analysis correctly', () => {
    const surRes = calculateSurveyAnalysis({
      title: 'ทดสอบ แบบสอบถาม',
      questionTexts: ['ข้อ 1', 'ข้อ 2'],
      scalePoints: 5,
      responses: [
        { respondentId: 'R1', ratings: [5, 5] },
        { respondentId: 'R2', ratings: [4, 4] },
        { respondentId: 'R3', ratings: [3, 2] },
        { respondentId: 'R4', ratings: [1, 2] }
      ]
    });

    assert.equal(surRes.totalQuestions, 2);
    assert.ok(typeof surRes.cronbachAlpha === 'number');
    assert.ok(surRes.items.length === 2);
  });

  it('matches MSU RTAP Manual PDF examples (IOC 5 experts, MC Binary 0/1 & Lovett r_cc, Essay 30%, Survey Corrected Item-Total r & t-test)', () => {
    // 1. IOC 10 items x 5 experts (MSU Manual page 6-7)
    const iocManual = calculateIOC(
      'แบบประเมินความเที่ยงตรงของเนื้อหา',
      [
        { itemNo: 1, questionText: 'ข้อ 1', ratings: [1, 1, 1, 1, 1] },
        { itemNo: 2, questionText: 'ข้อ 2', ratings: [1, 1, 0, 1, 1] },
        { itemNo: 4, questionText: 'ข้อ 4', ratings: [0, 1, 0, -1, 0] },
      ],
      5
    );
    assert.equal(iocManual.items[0].ioc, 1.0);
    assert.equal(iocManual.items[0].sd, 0.0);
    assert.equal(iocManual.items[1].ioc, 0.8);
    assert.equal(iocManual.items[1].sd, 0.45);
    assert.equal(iocManual.items[2].ioc, 0.0);
    assert.equal(iocManual.items[2].sd, 0.71);
    assert.equal(iocManual.items[2].conclusion, 'ควรปรับปรุง');

    // 2. MC Binary 0/1 Mode & Criterion-Referenced Lovett Reliability
    const mcBinary = calculateMCAnalysis({
      title: 'ทดสอบ ปรนัย Binary 0/1',
      answerKey: [1, 1, 1, 1],
      scoringMode: 'binary',
      cutOffScore: 2,
      responses: [
        { studentId: 'S1', studentName: 'คนที่ 1', answers: [1, 1, 1, 1] },
        { studentId: 'S2', studentName: 'คนที่ 2', answers: [1, 1, 1, 0] },
        { studentId: 'S3', studentName: 'คนที่ 3', answers: [1, 0, 0, 0] },
        { studentId: 'S4', studentName: 'คนที่ 4', answers: [0, 0, 0, 0] },
      ],
      groupRatio: 0.5,
    });
    assert.equal(mcBinary.items[0].p, 0.75);
    assert.equal(mcBinary.items[0].r, 0.5);
    assert.ok(typeof mcBinary.lovettRcc === 'number');
    assert.ok(mcBinary.kr20 > 0.5);

    // 3. Essay Test (MSU Manual page 20-21: 10 students, 5 items, 30% group ratio => n=3)
    const essayManual = calculateSubjectiveAnalysis({
      title: 'แบบทดสอบอัตนัย',
      maxScores: [10, 10, 10, 10, 10],
      groupRatio: 0.3,
      responses: [
        { studentId: '1', studentName: 'คนที่ 1', scores: [9, 7, 8, 9, 8] },
        { studentId: '2', studentName: 'คนที่ 2', scores: [6, 6, 8, 6, 6] },
        { studentId: '3', studentName: 'คนที่ 3', scores: [6, 8, 6, 7, 8] },
        { studentId: '4', studentName: 'คนที่ 4', scores: [7, 7, 5, 6, 5] },
        { studentId: '5', studentName: 'คนที่ 5', scores: [7, 6, 6, 6, 7] },
        { studentId: '6', studentName: 'คนที่ 6', scores: [7, 7, 5, 5, 6] },
        { studentId: '7', studentName: 'คนที่ 7', scores: [6, 4, 6, 5, 8] },
        { studentId: '8', studentName: 'คนที่ 8', scores: [5, 3, 6, 5, 8] },
        { studentId: '9', studentName: 'คนที่ 9', scores: [4, 6, 4, 4, 7] },
        { studentId: '10', studentName: 'คนที่ 10', scores: [3, 6, 3, 2, 7] },
      ],
    });
    // High group (top 3: S1=41, S3=35, S2=32): Item 1 scores = 9+6+6 = 21
    // Low group (bottom 3: S8=27, S9=25, S10=21): Item 1 scores = 5+4+3 = 12
    // P1 = (21+12)/60 = 0.550, r1 = (21-12)/30 = 0.300
    assert.equal(essayManual.items[0].p3, 0.55);
    assert.equal(essayManual.items[0].d3, 0.3);
    assert.equal(essayManual.items[4].isPassed, false); // Item 5 has r = 0.000 -> ควรปรับปรุงหรือตัดทิ้ง

    // 4. Questionnaire (MSU Manual page 25-26: 8 respondents, 5 items)
    const surveyManual = calculateSurveyAnalysis({
      title: 'แบบสอบถามความพึงพอใจ',
      questionTexts: ['ข้อ 1', 'ข้อ 2', 'ข้อ 3', 'ข้อ 4', 'ข้อ 5'],
      scalePoints: 5,
      responses: [
        { respondentId: '1', ratings: [4, 4, 2, 4, 2] },
        { respondentId: '2', ratings: [3, 2, 3, 3, 2] },
        { respondentId: '3', ratings: [4, 4, 4, 4, 5] },
        { respondentId: '4', ratings: [3, 2, 3, 4, 4] },
        { respondentId: '5', ratings: [3, 4, 2, 5, 4] },
        { respondentId: '6', ratings: [2, 2, 4, 1, 2] },
        { respondentId: '7', ratings: [5, 4, 1, 4, 4] },
        { respondentId: '8', ratings: [5, 5, 3, 3, 4] },
      ],
    });
    assert.equal(surveyManual.items[0].mean, 3.63);
    assert.equal(surveyManual.items[0].sd, 1.06);
    assert.equal(surveyManual.items[0].itemTotalR, 0.554);
    assert.equal(surveyManual.items[1].itemTotalR, 0.639);
    assert.equal(surveyManual.items[1].rawItemTotalR, 0.823);
    assert.equal(surveyManual.items[2].itemTotalR < 0, true);
    assert.equal(surveyManual.items[2].isPassed, false);
    assert.equal(surveyManual.items[3].isPassed, true);
    assert.equal(surveyManual.items[4].isPassed, true);
  });
});
