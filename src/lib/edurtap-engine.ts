// 📌 Engine สำหรับคำนวณสถิติวิเคราะห์คุณภาพเครื่องมือวิจัยและประเมินผลทางการศึกษา
// ตรงตามมาตรฐาน RTAP (คณะศึกษาศาสตร์ มหาวิทยาลัยมหาสารคาม) ครบ 4 โมดูลหลัก

// ============================================================================
// 1. MODULE 01: IOC (Index of Item-Objective Congruence)
// ============================================================================

export interface IocItemInput {
  itemNo: number;
  questionText: string;
  objective?: string;
  ratings: number[]; // คะแนนจากผู้เชี่ยวชาญแต่ละท่าน (-1, 0, +1)
}

export interface IocItemResult {
  itemNo: number;
  questionText: string;
  objective: string;
  ratings: number[];
  sumScore: number;     // ผลรวมคะแนน (ΣR)
  ioc: number;          // ค่า IOC = ΣR / N
  sd: number;           // ส่วนเบี่ยงเบนมาตรฐาน
  min: number;
  max: number;
  isPassed: boolean;    // true เมื่อ IOC >= 0.50
  conclusion: 'ใช้ได้' | 'ควรปรับปรุง';
}

export interface IocAnalysisSummary {
  title: string;
  expertCount: number;
  totalItems: number;
  passedCount: number;
  failedCount: number;
  passedPercentage: number;
  meanIOC: number;
  items: IocItemResult[];
}

export function calculateIOC(
  title: string,
  items: IocItemInput[],
  expertCount: number
): IocAnalysisSummary {
  const n = Math.max(1, expertCount);
  const results: IocItemResult[] = items.map((item) => {
    const validRatings = Array.from({ length: n }, (_, idx) => item.ratings[idx] ?? 0);
    const sum = validRatings.reduce((acc, cur) => acc + cur, 0);
    const iocVal = Number((sum / n).toFixed(2));

    // คำนวณ SD ของคะแนนความคิดเห็น
    let variance = 0;
    if (n > 1) {
      const sqDiffSum = validRatings.reduce((acc, cur) => acc + Math.pow(cur - iocVal, 2), 0);
      variance = sqDiffSum / (n - 1);
    }
    const sdVal = Number(Math.sqrt(Math.max(0, variance)).toFixed(2));
    const minVal = Math.min(...validRatings);
    const maxVal = Math.max(...validRatings);
    const isPassed = iocVal >= 0.5;

    return {
      itemNo: item.itemNo,
      questionText: item.questionText || `ข้อที่ ${item.itemNo}`,
      objective: item.objective || 'วัดผลตามวัตถุประสงค์เชิงพฤติกรรม',
      ratings: validRatings,
      sumScore: sum,
      ioc: iocVal,
      sd: sdVal,
      min: minVal,
      max: maxVal,
      isPassed,
      conclusion: isPassed ? 'ใช้ได้' : 'ควรปรับปรุง',
    };
  });

  const passedCount = results.filter((r) => r.isPassed).length;
  const failedCount = results.length - passedCount;
  const passedPct = results.length > 0 ? Number(((passedCount / results.length) * 100).toFixed(2)) : 0;
  const avgIOC = results.length > 0
    ? Number((results.reduce((acc, r) => acc + r.ioc, 0) / results.length).toFixed(2))
    : 0;

  return {
    title,
    expertCount: n,
    totalItems: results.length,
    passedCount,
    failedCount,
    passedPercentage: passedPct,
    meanIOC: avgIOC,
    items: results,
  };
}

// ============================================================================
// 2. MODULE 02: MULTIPLE CHOICE (MC) ITEM ANALYSIS
// ============================================================================

export interface MCStudentResponse {
  studentId: string;
  studentName: string;
  answers: number[]; // ดัชนีตัวเลือกที่ตอบ (0=ก, 1=ข, 2=ค, 3=ง...)
}

export interface MCItemResult {
  itemNo: number;
  keyIndex: number;
  keyLabel: string;
  highCorrectCount: number; // RH
  lowCorrectCount: number;  // RL
  totalCorrectCount: number;
  p: number;                // ค่าความยากง่าย
  pInterpretation: string;
  r: number;                // ค่าอำนาจจำแนก (อิงกลุ่ม)
  rInterpretation: string;
  isPassed: boolean;        // 0.20 <= p <= 0.80 && r >= 0.20
  conclusion: 'คัดเลือกไว้ใช้' | 'ควรปรับปรุงหรือตัดทิ้ง';
  bIndex?: number;          // ค่าอำนาจจำแนกอิงเกณฑ์ (Brennan)
  bInterpretation?: string; // การแปลผล B-Index (อิงเกณฑ์)
  isPassedCriterion?: boolean; // ผ่านเกณฑ์อิงเกณฑ์ (0.20 <= p <= 0.80 && B >= 0.20)
  distractors: Array<{
    choiceIndex: number;
    choiceLabel: string;
    isKey: boolean;
    highCount: number;
    highPct: number;
    lowCount: number;
    lowPct: number;
    totalCount: number;
    totalPct: number;
    pw?: number;            // ความยากตัวลวง p_w = (H+L)/(2n)
    rw?: number;            // อำนาจจำแนกตัวลวง r_w = (L-H)/n (สำหรับตัวลวง) หรือ (H-L)/n (สำหรับตัวถูก)
    efficiency: 'ดี' | 'พอใช้' | 'ควรปรับปรุง';
  }>;
}

export interface MCAnalysisSummary {
  title: string;
  totalStudents: number;
  totalQuestions: number;
  choiceCount: number;
  scoringMode?: 'choice' | 'binary';
  groupSize: number;       // n (จำนวนคนในกลุ่มสูงและกลุ่มต่ำ)
  groupRatio: number;      // 0.27, 0.33 หรือ 0.50
  cutOffScore: number;     // คะแนนจุดตัดอิงเกณฑ์
  passedStudentsCount?: number; // N1 (จำนวนผู้ผ่านเกณฑ์)
  failedStudentsCount?: number; // N2 (จำนวนผู้ไม่ผ่านเกณฑ์)
  kr20: number;            // ความเชื่อมั่น KR-20 (อิงกลุ่ม)
  kr21: number;            // ความเชื่อมั่น KR-21
  lovettRcc?: number;      // ความเชื่อมั่นของ Lovett (อิงเกณฑ์)
  selectedKr20?: number;   // ความเชื่อมั่น KR-20 เฉพาะข้อที่คัดเลือก
  selectedLovettRcc?: number; // ความเชื่อมั่น Lovett เฉพาะข้อที่คัดเลือก
  selectedQuestionCount?: number;
  meanScore: number;       // คะแนนเฉลี่ยทั้งฉบับ
  variance: number;        // ความแปรปรวน (S^2)
  sd: number;              // ส่วนเบี่ยงเบนมาตรฐาน
  passedCount: number;     // จำนวนข้อที่ผ่านเกณฑ์ (อิงกลุ่ม)
  passedCriterionCount?: number; // จำนวนข้อที่ผ่านเกณฑ์ (อิงเกณฑ์)
  items: MCItemResult[];
}

export const THAI_CHOICE_LABELS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ', 'ช', 'ซ'];

export function calculateMCAnalysis(params: {
  title: string;
  answerKey: number[];
  responses: MCStudentResponse[];
  choiceCount?: number;
  groupRatio?: number; // 0.27, 0.33, or 0.50
  cutOffScore?: number;
  scoringMode?: 'choice' | 'binary';
  selectedQuestions?: number[]; // 1-based item numbers for subset reliability
}): MCAnalysisSummary {
  const {
    title,
    answerKey,
    responses,
    choiceCount = 4,
    groupRatio = 0.27,
    cutOffScore = Math.ceil(answerKey.length * 0.6),
    scoringMode = 'choice',
    selectedQuestions,
  } = params;

  const totalQuestions = answerKey.length;
  const totalStudents = responses.length;

  if (totalStudents === 0 || totalQuestions === 0) {
    return {
      title,
      totalStudents: 0,
      totalQuestions: 0,
      choiceCount,
      scoringMode,
      groupSize: 0,
      groupRatio,
      cutOffScore,
      passedStudentsCount: 0,
      failedStudentsCount: 0,
      kr20: 0,
      kr21: 0,
      lovettRcc: 0,
      selectedKr20: 0,
      selectedLovettRcc: 0,
      selectedQuestionCount: 0,
      meanScore: 0,
      variance: 0,
      sd: 0,
      passedCount: 0,
      passedCriterionCount: 0,
      items: [],
    };
  }

  // 1. ตรวจคำตอบและคำนวณคะแนนรวมของผู้เรียนแต่ละคน
  // รองรับทั้งโหมดตรวจจากตัวเลือก (choice: 0=ก, 1=ข...) และโหมดกรอกคะแนน 0/1 รายข้อโดยตรง (binary: 1=ถูก, 0=ผิด)
  const scoredStudents = responses.map((st) => {
    let score = 0;
    const itemCorrect: boolean[] = [];
    for (let i = 0; i < totalQuestions; i++) {
      const isCorrect =
        scoringMode === 'binary'
          ? Number(st.answers[i]) === 1
          : st.answers[i] === answerKey[i];
      if (isCorrect) score += 1;
      itemCorrect.push(isCorrect);
    }
    return { ...st, totalScore: score, itemCorrect };
  });

  // 2. จัดเรียงตามคะแนนรวมจากสูงสุดไปต่ำสุด
  scoredStudents.sort((a, b) => b.totalScore - a.totalScore);

  // 3. กำหนดขนาดกลุ่มสูงและกลุ่มต่ำ (เช่น 27%, 33%, 50%)
  const n = Math.max(1, Math.round(totalStudents * groupRatio));
  const highGroup = scoredStudents.slice(0, n);
  const lowGroup = scoredStudents.slice(Math.max(0, totalStudents - n));

  // นักเรียนกลุ่มผ่านเกณฑ์ vs ไม่ผ่านเกณฑ์ (อิงเกณฑ์: Brennan's B-index)
  const passedStudents = scoredStudents.filter((s) => s.totalScore >= cutOffScore);
  const failedStudents = scoredStudents.filter((s) => s.totalScore < cutOffScore);
  const np = Math.max(1, passedStudents.length);
  const nf = Math.max(1, failedStudents.length);

  // 4. วิเคราะห์รายข้อ (Item Analysis)
  let sumPq = 0;
  const items: MCItemResult[] = [];

  for (let q = 0; q < totalQuestions; q++) {
    const key = answerKey[q] ?? 0;
    const keyLabel =
      scoringMode === 'binary'
        ? '1 (ได้คะแนน)'
        : THAI_CHOICE_LABELS[key] || `ตัวเลือก ${key + 1}`;

    const rh = highGroup.filter((s) => s.itemCorrect[q]).length;
    const rl = lowGroup.filter((s) => s.itemCorrect[q]).length;
    const totalCorrect = scoredStudents.filter((s) => s.itemCorrect[q]).length;

    // ความยากง่าย p และอำนาจจำแนก r (กลุ่มสูง-กลุ่มต่ำ)
    const pVal = Number(((rh + rl) / (2 * n)).toFixed(2));
    const rVal = Number(((rh - rl) / n).toFixed(2));

    // สำหรับ KR-20 ใช้สัดส่วนผู้ตอบถูกทั้งกลุ่ม p_all * q_all (หรือ pVal * (1 - pVal))
    const pAll = totalCorrect / totalStudents;
    sumPq += pAll * (1 - pAll);

    // B-index (อิงเกณฑ์ของ Brennan: B = U/N1 - L/N2)
    const up = passedStudents.filter((s) => s.itemCorrect[q]).length;
    const uf = failedStudents.filter((s) => s.itemCorrect[q]).length;
    const bVal =
      passedStudents.length > 0 && failedStudents.length > 0
        ? Number((up / np - uf / nf).toFixed(2))
        : Number((up / np - uf / nf).toFixed(2));

    // การแปลความหมาย p
    let pInterp = 'ปานกลาง';
    if (pVal > 0.8) pInterp = 'ง่ายมาก';
    else if (pVal >= 0.6) pInterp = 'ค่อนข้างง่าย';
    else if (pVal >= 0.4) pInterp = 'ปานกลาง';
    else if (pVal >= 0.2) pInterp = 'ค่อนข้างยาก';
    else pInterp = 'ยากมาก';

    // การแปลความหมาย r
    let rInterp = 'พอใช้';
    if (rVal >= 0.4) rInterp = 'ดีมาก';
    else if (rVal >= 0.3) rInterp = 'ดี';
    else if (rVal >= 0.2) rInterp = 'พอใช้';
    else if (rVal >= 0) rInterp = 'ต่ำควรปรับปรุง';
    else rInterp = 'ติดลบต้องตัดทิ้ง';

    // การแปลความหมาย B-Index (อิงเกณฑ์)
    let bInterp = 'พอใช้';
    if (bVal >= 0.4) bInterp = 'จำแนกดีมาก';
    else if (bVal >= 0.2) bInterp = 'จำแนกได้ (ใช้ได้)';
    else if (bVal >= 0) bInterp = 'จำแนกต่ำ';
    else bInterp = 'จำแนกติดลบ (ปรับปรุง)';

    const isPassed = pVal >= 0.2 && pVal <= 0.8 && rVal >= 0.2;
    const isPassedCriterion = pVal >= 0.2 && pVal <= 0.8 && bVal >= 0.2;

    // วิเคราะห์ตัวลวง (Distractors)
    const distractors = Array.from({ length: choiceCount }, (_, cIdx) => {
      const cLabel = THAI_CHOICE_LABELS[cIdx] || `ตัวเลือก ${cIdx + 1}`;
      const isThisKey = cIdx === key;
      const hCount =
        scoringMode === 'binary'
          ? cIdx === 0
            ? rh
            : n - rh
          : highGroup.filter((s) => s.answers[q] === cIdx).length;
      const lCount =
        scoringMode === 'binary'
          ? cIdx === 0
            ? rl
            : n - rl
          : lowGroup.filter((s) => s.answers[q] === cIdx).length;
      const tCount =
        scoringMode === 'binary'
          ? cIdx === 0
            ? totalCorrect
            : totalStudents - totalCorrect
          : scoredStudents.filter((s) => s.answers[q] === cIdx).length;

      const hPct = Number(((hCount / n) * 100).toFixed(1));
      const lPct = Number(((lCount / n) * 100).toFixed(1));
      const tPct = Number(((tCount / totalStudents) * 100).toFixed(1));
      const pw = Number(((hCount + lCount) / (2 * n)).toFixed(2));
      const rw = isThisKey
        ? Number(((hCount - lCount) / n).toFixed(2))
        : Number(((lCount - hCount) / n).toFixed(2));

      let eff: 'ดี' | 'พอใช้' | 'ควรปรับปรุง' = 'พอใช้';
      if (isThisKey) {
        eff = hCount >= lCount && hCount > 0 ? 'ดี' : 'ควรปรับปรุง';
      } else {
        if (lCount > hCount && pw >= 0.05) eff = 'ดี';
        else if (tCount > 0 && lCount >= hCount) eff = 'พอใช้';
        else eff = 'ควรปรับปรุง';
      }

      return {
        choiceIndex: cIdx,
        choiceLabel: cLabel,
        isKey: isThisKey,
        highCount: hCount,
        highPct: hPct,
        lowCount: lCount,
        lowPct: lPct,
        totalCount: tCount,
        totalPct: tPct,
        pw,
        rw,
        efficiency: eff,
      };
    });

    items.push({
      itemNo: q + 1,
      keyIndex: key,
      keyLabel,
      highCorrectCount: rh,
      lowCorrectCount: rl,
      totalCorrectCount: totalCorrect,
      p: pVal,
      pInterpretation: pInterp,
      r: rVal,
      rInterpretation: rInterp,
      isPassed,
      conclusion: isPassed ? 'คัดเลือกไว้ใช้' : 'ควรปรับปรุงหรือตัดทิ้ง',
      bIndex: bVal,
      bInterpretation: bInterp,
      isPassedCriterion,
      distractors,
    });
  }

  // 5. สถิติรวมทั้งฉบับและค่าความเชื่อมั่น KR-20, KR-21 และ Lovett (r_cc)
  const totalScores = scoredStudents.map((s) => s.totalScore);
  const sumScores = totalScores.reduce((acc, c) => acc + c, 0);
  const rawMean = sumScores / totalStudents;
  const mean = Number(rawMean.toFixed(2));

  let varSum = 0;
  for (const sc of totalScores) {
    varSum += Math.pow(sc - rawMean, 2);
  }
  const rawVariance = totalStudents > 1 ? varSum / (totalStudents - 1) : 0;
  const variance = Number(rawVariance.toFixed(2));
  const sd = Number(Math.sqrt(Math.max(0, rawVariance)).toFixed(2));

  // KR-20 (Kuder-Richardson 20)
  let kr20 = 0;
  if (totalQuestions > 1 && rawVariance > 0) {
    kr20 = Number(
      ((totalQuestions / (totalQuestions - 1)) * (1 - sumPq / rawVariance)).toFixed(2)
    );
  }

  // KR-21
  let kr21 = 0;
  if (totalQuestions > 1 && rawVariance > 0) {
    kr21 = Number(
      (
        (totalQuestions / (totalQuestions - 1)) *
        (1 - (rawMean * (totalQuestions - rawMean)) / (totalQuestions * rawVariance))
      ).toFixed(2)
    );
  }

  // Lovett's Criterion-Referenced Reliability (r_cc)
  // สูตรคู่มือ RTAP หน้า 19: r_cc = 1 - (k * ΣX_i - ΣX_i^2) / ((k - 1) * Σ(X_i - C)^2)
  const computeLovett = (scores: number[], k: number, cScore: number): number => {
    if (k <= 1 || scores.length === 0) return 0;
    const sumX = scores.reduce((a, b) => a + b, 0);
    const sumX2 = scores.reduce((a, b) => a + b * b, 0);
    const sumDiffC2 = scores.reduce((a, b) => a + Math.pow(b - cScore, 2), 0);
    if (sumDiffC2 <= 0) return 0;
    const val = 1 - (k * sumX - sumX2) / ((k - 1) * sumDiffC2);
    return Number(Math.max(0, Math.min(1, val)).toFixed(2));
  };

  const lovettRcc = computeLovett(totalScores, totalQuestions, cutOffScore);

  // คำนวณความเชื่อมั่นเฉพาะข้อที่คัดเลือก (Selected Subset KR-20 & Lovett r_cc)
  const activeItemIndices =
    selectedQuestions && selectedQuestions.length > 0
      ? selectedQuestions.map((no) => no - 1).filter((idx) => idx >= 0 && idx < totalQuestions)
      : items.filter((it) => it.isPassed).map((it) => it.itemNo - 1);

  let selectedKr20 = kr20;
  let selectedLovettRcc = lovettRcc;
  const kSel = activeItemIndices.length;

  if (kSel > 1 && kSel <= totalQuestions) {
    const selStudentScores = scoredStudents.map((st) =>
      activeItemIndices.reduce((acc, qIdx) => acc + (st.itemCorrect[qIdx] ? 1 : 0), 0)
    );
    const selMean = selStudentScores.reduce((a, b) => a + b, 0) / totalStudents;
    const selVarSum = selStudentScores.reduce((a, b) => a + Math.pow(b - selMean, 2), 0);
    // คู่มือ RTAP ใช้ความแปรปรวนในการคำนวณ KR-20 เฉพาะข้อที่เลือก
    const selVarSample = totalStudents > 1 ? selVarSum / (totalStudents - 1) : 0;
    const selSumPq = activeItemIndices.reduce((acc, qIdx) => {
      const pItem = scoredStudents.filter((s) => s.itemCorrect[qIdx]).length / totalStudents;
      return acc + pItem * (1 - pItem);
    }, 0);

    if (selVarSample > 0) {
      selectedKr20 = Number(
        Math.max(0, Math.min(1, (kSel / (kSel - 1)) * (1 - selSumPq / selVarSample))).toFixed(2)
      );
    }
    const scaledCutOff =
      kSel === totalQuestions ? cutOffScore : Math.round((cutOffScore / totalQuestions) * kSel);
    selectedLovettRcc = computeLovett(selStudentScores, kSel, scaledCutOff);
  }

  const passedCount = items.filter((it) => it.isPassed).length;
  const passedCriterionCount = items.filter((it) => it.isPassedCriterion).length;

  return {
    title,
    totalStudents,
    totalQuestions,
    choiceCount,
    scoringMode,
    groupSize: n,
    groupRatio,
    cutOffScore,
    passedStudentsCount: passedStudents.length,
    failedStudentsCount: failedStudents.length,
    kr20: Math.max(0, Math.min(1, kr20)),
    kr21: Math.max(0, Math.min(1, kr21)),
    lovettRcc,
    selectedKr20,
    selectedLovettRcc,
    selectedQuestionCount: kSel,
    meanScore: mean,
    variance,
    sd,
    passedCount,
    passedCriterionCount,
    items,
  };
}

// ============================================================================
// 3. MODULE 03: SUBJECTIVE (ESSAY) ITEM ANALYSIS
// ============================================================================

export interface SubjectiveStudentScore {
  studentId: string;
  studentName: string;
  scores: number[]; // คะแนนที่ได้แต่ละข้อ
}

export interface SubjectiveItemResult {
  itemNo: number;
  maxScore: number;
  minScore: number;
  mean: number;
  sd: number;
  variance: number;
  sumHigh: number;
  sumLow: number;
  p: number;            // ค่าความยาก P
  p3?: number;          // ค่าความยาก P (ทศนิยม 3 ตำแหน่ง ตามคู่มือ RTAP)
  pInterpretation: string;
  d: number;            // ค่าอำนาจจำแนก D / r
  d3?: number;          // ค่าอำนาจจำแนก r (ทศนิยม 3 ตำแหน่ง ตามคู่มือ RTAP)
  dInterpretation: string;
  isPassed: boolean;    // 0.20 <= P <= 0.80 && D >= 0.20
  conclusion: 'คัดเลือกไว้ใช้' | 'ควรปรับปรุงหรือตัดทิ้ง';
}

export interface SubjectiveAnalysisSummary {
  title: string;
  totalStudents: number;
  totalQuestions: number;
  groupSize: number;
  groupRatio?: number;
  cronbachAlpha: number;
  selectedCronbachAlpha?: number;
  selectedQuestionCount?: number;
  meanTotalScore: number;
  varianceTotal: number;
  sdTotal: number;
  passedCount: number;
  items: SubjectiveItemResult[];
}

export function calculateSubjectiveAnalysis(params: {
  title: string;
  maxScores: number[];
  responses: SubjectiveStudentScore[];
  groupRatio?: number; // 0.27, 0.30, 0.33, or 0.50
  selectedQuestions?: number[]; // 1-based item numbers for subset Cronbach's Alpha
}): SubjectiveAnalysisSummary {
  const { title, maxScores, responses, groupRatio = 0.27, selectedQuestions } = params;
  const totalQuestions = maxScores.length;
  const totalStudents = responses.length;

  if (totalStudents === 0 || totalQuestions === 0) {
    return {
      title,
      totalStudents: 0,
      totalQuestions: 0,
      groupSize: 0,
      groupRatio,
      cronbachAlpha: 0,
      selectedCronbachAlpha: 0,
      selectedQuestionCount: 0,
      meanTotalScore: 0,
      varianceTotal: 0,
      sdTotal: 0,
      passedCount: 0,
      items: [],
    };
  }

  // 1. รวมคะแนนนักเรียนแต่ละคน
  const scoredStudents = responses.map((st) => {
    const total = st.scores.reduce((acc, c) => acc + (c || 0), 0);
    return { ...st, totalScore: total };
  });

  scoredStudents.sort((a, b) => b.totalScore - a.totalScore);

  const n = Math.max(1, Math.round(totalStudents * groupRatio));
  const highGroup = scoredStudents.slice(0, n);
  const lowGroup = scoredStudents.slice(Math.max(0, totalStudents - n));

  let sumItemVariances = 0;
  const rawItemVariances: number[] = [];
  const items: SubjectiveItemResult[] = [];

  for (let q = 0; q < totalQuestions; q++) {
    const xMax = maxScores[q] || 10;
    const xMin = 0;

    const allScores = scoredStudents.map((s) => s.scores[q] ?? 0);
    const sumAll = allScores.reduce((acc, c) => acc + c, 0);
    const rawMean = sumAll / totalStudents;
    const meanVal = Number(rawMean.toFixed(2));

    let varAcc = 0;
    for (const sc of allScores) {
      varAcc += Math.pow(sc - rawMean, 2);
    }
    const rawItemVar = totalStudents > 1 ? varAcc / (totalStudents - 1) : 0;
    const itemVar = Number(rawItemVar.toFixed(3));
    const itemSd = Number(Math.sqrt(Math.max(0, rawItemVar)).toFixed(2));
    rawItemVariances.push(rawItemVar);
    sumItemVariances += rawItemVar;

    const sumHigh = highGroup.reduce((acc, s) => acc + (s.scores[q] ?? 0), 0);
    const sumLow = lowGroup.reduce((acc, s) => acc + (s.scores[q] ?? 0), 0);

    // สูตรความยาก P = (ΣX_H + ΣX_L) / (I * (N_H + N_L)) และอำนาจจำแนก r = (ΣX_H - ΣX_L) / (I * N_H)
    const pDenom = 2 * n * (xMax - xMin);
    const rawP = pDenom > 0 ? (sumHigh + sumLow - 2 * n * xMin) / pDenom : 0;
    const pVal = Number(rawP.toFixed(2));
    const p3Val = Number(rawP.toFixed(3));

    const dDenom = n * (xMax - xMin);
    const rawD = dDenom > 0 ? (sumHigh - sumLow) / dDenom : 0;
    const dVal = Number(rawD.toFixed(2));
    const d3Val = Number(rawD.toFixed(3));

    let pInterp = 'ปานกลาง';
    if (rawP > 0.8) pInterp = 'ง่ายมาก';
    else if (rawP >= 0.6) pInterp = 'ค่อนข้างง่าย';
    else if (rawP >= 0.4) pInterp = 'ปานกลาง';
    else if (rawP >= 0.2) pInterp = 'ค่อนข้างยาก';
    else pInterp = 'ยากมาก';

    let dInterp = 'พอใช้';
    if (rawD >= 0.4) dInterp = 'ดีมาก';
    else if (rawD >= 0.3) dInterp = 'ดี';
    else if (rawD >= 0.2) dInterp = 'พอใช้';
    else if (rawD >= 0) dInterp = 'ต่ำควรปรับปรุง';
    else dInterp = 'ติดลบต้องตัดทิ้ง';

    const isPassed = rawP >= 0.2 && rawP <= 0.8 && rawD >= 0.2;

    items.push({
      itemNo: q + 1,
      maxScore: xMax,
      minScore: xMin,
      mean: meanVal,
      sd: itemSd,
      variance: itemVar,
      sumHigh,
      sumLow,
      p: pVal,
      p3: p3Val,
      pInterpretation: pInterp,
      d: dVal,
      d3: d3Val,
      dInterpretation: dInterp,
      isPassed,
      conclusion: isPassed ? 'คัดเลือกไว้ใช้' : 'ควรปรับปรุงหรือตัดทิ้ง',
    });
  }

  // คำนวณ Cronbach's Alpha ของข้อสอบอัตนัย (ทุกข้อ)
  const totalScores = scoredStudents.map((s) => s.totalScore);
  const rawTotalMean = totalScores.reduce((acc, c) => acc + c, 0) / totalStudents;
  const totalMean = Number(rawTotalMean.toFixed(2));
  let totalVarSum = 0;
  for (const sc of totalScores) {
    totalVarSum += Math.pow(sc - rawTotalMean, 2);
  }
  const rawVarianceTotal = totalStudents > 1 ? totalVarSum / (totalStudents - 1) : 0;
  const varianceTotal = Number(rawVarianceTotal.toFixed(2));
  const sdTotal = Number(Math.sqrt(Math.max(0, rawVarianceTotal)).toFixed(2));

  let cronbachAlpha = 0;
  if (totalQuestions > 1 && rawVarianceTotal > 0) {
    cronbachAlpha = Number(
      ((totalQuestions / (totalQuestions - 1)) * (1 - sumItemVariances / rawVarianceTotal)).toFixed(3)
    );
  }
  cronbachAlpha = Math.max(0, Math.min(1, cronbachAlpha));

  // คำนวณ Cronbach's Alpha เฉพาะข้อที่คัดเลือก (Selected Subset)
  const activeIndices =
    selectedQuestions && selectedQuestions.length > 0
      ? selectedQuestions.map((no) => no - 1).filter((idx) => idx >= 0 && idx < totalQuestions)
      : items.filter((it) => it.isPassed).map((it) => it.itemNo - 1);

  let selectedCronbachAlpha = cronbachAlpha;
  const kSel = activeIndices.length;

  if (kSel > 1 && kSel <= totalQuestions) {
    const selSumItemVar = activeIndices.reduce((acc, qIdx) => acc + (rawItemVariances[qIdx] || 0), 0);
    const selStudentTotals = scoredStudents.map((st) =>
      activeIndices.reduce((acc, qIdx) => acc + (st.scores[qIdx] ?? 0), 0)
    );
    const selMean = selStudentTotals.reduce((a, b) => a + b, 0) / totalStudents;
    const selTotalVarSum = selStudentTotals.reduce((a, b) => a + Math.pow(b - selMean, 2), 0);
    const selRawVarTotal = totalStudents > 1 ? selTotalVarSum / (totalStudents - 1) : 0;

    if (selRawVarTotal > 0) {
      selectedCronbachAlpha = Number(
        Math.max(0, Math.min(1, (kSel / (kSel - 1)) * (1 - selSumItemVar / selRawVarTotal))).toFixed(3)
      );
    }
  }

  const passedCount = items.filter((it) => it.isPassed).length;

  return {
    title,
    totalStudents,
    totalQuestions,
    groupSize: n,
    groupRatio,
    cronbachAlpha,
    selectedCronbachAlpha,
    selectedQuestionCount: kSel,
    meanTotalScore: totalMean,
    varianceTotal,
    sdTotal,
    passedCount,
    items,
  };
}

// ============================================================================
// 4. MODULE 04: QUESTIONNAIRE / SURVEY (LIKERT SCALE) ANALYSIS
// ============================================================================

export interface SurveyRespondent {
  respondentId: string;
  respondentName?: string;
  ratings: number[]; // คะแนนมาตราส่วน 1-5
}

export interface SurveyItemResult {
  itemNo: number;
  questionText: string;
  mean: number;
  sd: number;
  variance: number;
  levelInterpretation?: string; // แปลผลระดับค่าเฉลี่ย (มากที่สุด, มาก, ปานกลาง, น้อย, น้อยที่สุด)
  itemTotalR: number;     // ค่าอำนาจจำแนก Corrected Item-Total Correlation r_Xi(Y-Xi)
  rawItemTotalR?: number; // ค่าสหสัมพันธ์อย่างง่าย r_XY
  tStat?: number;         // ค่าสถิติ t-test สำหรับทดสอบนัยสำคัญของอำนาจจำแนก
  isSignificant05?: boolean; // มีนัยสำคัญทางสถิติที่ระดับ .05 (*)
  rInterpretation: string;
  isPassed: boolean;      // r >= 0.20 หรือมีนัยสำคัญทางสถิติที่ .05
  conclusion: 'ใช้ได้' | 'ควรปรับปรุงหรือตัดทิ้ง';
}

export interface SurveyAnalysisSummary {
  title: string;
  totalRespondents: number;
  totalQuestions: number;
  scalePoints: number;    // ปกติ 5 ระดับ
  cronbachAlpha: number;  // สัมประสิทธิ์แอลฟาความเชื่อมั่น
  selectedCronbachAlpha?: number; // สัมประสิทธิ์แอลฟาเฉพาะข้อที่คัดเลือก
  selectedQuestionCount?: number;
  alphaInterpretation: string;
  meanTotalScore: number;
  sdTotal: number;
  varianceTotal: number;
  passedCount: number;
  items: SurveyItemResult[];
}

// ตารางค่าวิกฤต t (Two-tailed, alpha = 0.05) สำหรับทดสอบนัยสำคัญทางสถิติของค่า r
function getCriticalT05(df: number): number {
  const table: Record<number, number> = {
    1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571,
    6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
    11: 2.201, 12: 2.179, 13: 2.160, 14: 2.145, 15: 2.131,
    16: 2.120, 17: 2.110, 18: 2.101, 19: 2.093, 20: 2.086,
    25: 2.060, 30: 2.042, 40: 2.021, 60: 2.000, 120: 1.980,
  };
  if (df <= 0) return Infinity;
  if (table[df]) return table[df];
  if (df > 120) return 1.96;
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
  for (let i = 0; i < keys.length - 1; i++) {
    if (df > keys[i] && df < keys[i + 1]) {
      const ratio = (df - keys[i]) / (keys[i + 1] - keys[i]);
      return table[keys[i]] + ratio * (table[keys[i + 1]] - table[keys[i]]);
    }
  }
  return 1.96;
}

export function calculateSurveyAnalysis(params: {
  title: string;
  questionTexts?: string[];
  responses: SurveyRespondent[];
  scalePoints?: number;
  selectedQuestions?: number[]; // ดัชนีข้อ 0-based หรือหมายเลขข้อ 1-based สำหรับคำนวณ Alpha
}): SurveyAnalysisSummary {
  const { title, questionTexts = [], responses, scalePoints = 5, selectedQuestions } = params;
  const totalRespondents = responses.length;
  const totalQuestions = Math.max(questionTexts.length, responses[0]?.ratings?.length || 0);

  if (totalRespondents === 0 || totalQuestions === 0) {
    return {
      title,
      totalRespondents: 0,
      totalQuestions: 0,
      scalePoints,
      cronbachAlpha: 0,
      selectedCronbachAlpha: 0,
      selectedQuestionCount: 0,
      alphaInterpretation: 'ข้อมูลไม่เพียงพอ',
      meanTotalScore: 0,
      sdTotal: 0,
      varianceTotal: 0,
      passedCount: 0,
      items: [],
    };
  }

  // รวมคะแนนของผู้ตอบแต่ละคน
  const scoredRespondents = responses.map((resp) => {
    let total = 0;
    for (let q = 0; q < totalQuestions; q++) {
      total += Number(resp.ratings[q] ?? 0);
    }
    return { ...resp, totalScore: total };
  });

  const allTotals = scoredRespondents.map((r) => r.totalScore);
  const rawMeanTotal = allTotals.reduce((acc, c) => acc + c, 0) / totalRespondents;
  const meanTotal = Number(rawMeanTotal.toFixed(2));
  let varTotalSum = 0;
  for (const t of allTotals) {
    varTotalSum += Math.pow(t - rawMeanTotal, 2);
  }
  const varTotal = totalRespondents > 1 ? varTotalSum / (totalRespondents - 1) : 0;
  const sdTotal = Number(Math.sqrt(Math.max(0, varTotal)).toFixed(2));

  // วิเคราะห์รายข้อ: Mean, SD, Corrected Item-Total Correlation r_Xi(Y - Xi) และ t-test
  const items: SurveyItemResult[] = [];
  const rawItemVariances: number[] = [];
  let sumItemVariances = 0;
  const df = totalRespondents - 2;
  const tCrit05 = getCriticalT05(df);

  for (let q = 0; q < totalQuestions; q++) {
    const itemScores = scoredRespondents.map((r) => Number(r.ratings[q] ?? 3));
    const itemSum = itemScores.reduce((acc, c) => acc + c, 0);
    const rawItemMean = itemSum / totalRespondents;
    const itemMean = Number(rawItemMean.toFixed(2));

    let itemVarSum = 0;
    for (const sc of itemScores) {
      itemVarSum += Math.pow(sc - rawItemMean, 2);
    }
    const itemVar = totalRespondents > 1 ? itemVarSum / (totalRespondents - 1) : 0;
    const itemSd = Number(Math.sqrt(Math.max(0, itemVar)).toFixed(2));
    rawItemVariances.push(itemVar);
    sumItemVariances += itemVar;

    // 1. Corrected Item-Total Correlation: สหสัมพันธ์ระหว่าง X_i กับ (Y - X_i) ตามคู่มือ RTAP หน้า 28
    let sumX = 0;
    let sumRest = 0;
    let sumXRest = 0;
    let sumX2 = 0;
    let sumRest2 = 0;

    // 2. Simple Item-Total Correlation: สหสัมพันธ์ระหว่าง X_i กับ Y
    let sumY = 0;
    let sumXY = 0;
    let sumY2 = 0;

    for (let s = 0; s < totalRespondents; s++) {
      const x = itemScores[s];
      const y = allTotals[s];
      const rest = y - x; // Y - X_i

      sumX += x;
      sumRest += rest;
      sumXRest += x * rest;
      sumX2 += x * x;
      sumRest2 += rest * rest;

      sumY += y;
      sumXY += x * y;
      sumY2 += y * y;
    }

    const numCorrected = totalRespondents * sumXRest - sumX * sumRest;
    const denomX = totalRespondents * sumX2 - sumX * sumX;
    const denomRest = totalRespondents * sumRest2 - sumRest * sumRest;
    const denomCorrected = Math.sqrt(Math.max(0, denomX * denomRest));
    const correctedR = denomCorrected > 0 ? Number((numCorrected / denomCorrected).toFixed(3)) : 0;

    const numRaw = totalRespondents * sumXY - sumX * sumY;
    const denomY = totalRespondents * sumY2 - sumY * sumY;
    const denomRaw = Math.sqrt(Math.max(0, denomX * denomY));
    const rawR = denomRaw > 0 ? Number((numRaw / denomRaw).toFixed(3)) : 0;

    // ทดสอบนัยสำคัญทางสถิติ t-test ของค่า Corrected Item-Total Correlation (r)
    let tStat = 0;
    if (df > 0 && Math.abs(correctedR) < 1) {
      tStat = Number(
        ((correctedR * Math.sqrt(df)) / Math.sqrt(Math.max(1e-9, 1 - correctedR * correctedR))).toFixed(3)
      );
    } else if (df > 0 && correctedR >= 1) {
      tStat = 99.999;
    }
    const isSignificant05 = correctedR > 0 && tStat >= tCrit05;

    let rInterp = 'พอใช้';
    if (correctedR >= 0.4) rInterp = 'ดีมาก';
    else if (correctedR >= 0.3) rInterp = 'ดี';
    else if (correctedR >= 0.2) rInterp = 'พอใช้';
    else if (correctedR >= 0) rInterp = 'ต่ำควรปรับปรุง';
    else rInterp = 'ติดลบต้องตัดทิ้ง';

    // แปลผลระดับค่าเฉลี่ย (มาตรวัด 5 ระดับ)
    let levelInterp = 'ปานกลาง';
    if (itemMean >= 4.5) levelInterp = 'มากที่สุด';
    else if (itemMean >= 3.5) levelInterp = 'มาก';
    else if (itemMean >= 2.5) levelInterp = 'ปานกลาง';
    else if (itemMean >= 1.5) levelInterp = 'น้อย';
    else levelInterp = 'น้อยที่สุด';

    const isPassed = correctedR >= 0.2 || isSignificant05;

    items.push({
      itemNo: q + 1,
      questionText: questionTexts[q] || `ข้อคำถามที่ ${q + 1}`,
      mean: itemMean,
      sd: itemSd,
      variance: Number(itemVar.toFixed(3)),
      levelInterpretation: levelInterp,
      itemTotalR: correctedR,
      rawItemTotalR: rawR,
      tStat,
      isSignificant05,
      rInterpretation: rInterp,
      isPassed,
      conclusion: isPassed ? 'ใช้ได้' : 'ควรปรับปรุงหรือตัดทิ้ง',
    });
  }

  // ฟังก์ชันคำนวณ Cronbach's Alpha จากชุดดัชนีข้อคำถาม (0-based)
  const computeAlphaForIndices = (qIndices: number[]): number => {
    const k = qIndices.length;
    if (k <= 1 || totalRespondents <= 1) return 0;
    const sumVar = qIndices.reduce((acc, idx) => acc + (rawItemVariances[idx] || 0), 0);
    const subTotals = scoredRespondents.map((r) =>
      qIndices.reduce((acc, idx) => acc + Number(r.ratings[idx] ?? 0), 0)
    );
    const subMean = subTotals.reduce((a, b) => a + b, 0) / totalRespondents;
    const subVarSum = subTotals.reduce((a, b) => a + Math.pow(b - subMean, 2), 0);
    const subVarTotal = subVarSum / (totalRespondents - 1);
    if (subVarTotal <= 0) return 0;
    const val = (k / (k - 1)) * (1 - sumVar / subVarTotal);
    return Number(Math.max(0, Math.min(1, val)).toFixed(3));
  };

  const allIndices = Array.from({ length: totalQuestions }, (_, i) => i);
  const fullAlpha = computeAlphaForIndices(allIndices);

  let selectedIndices: number[];
  if (selectedQuestions && selectedQuestions.length > 0) {
    // รองรับทั้งดัชนี 0-based และหมายเลขข้อ 1-based
    const isOneBased = selectedQuestions.some((v) => v === totalQuestions) && !selectedQuestions.includes(0);
    selectedIndices = selectedQuestions
      .map((v) => (isOneBased ? v - 1 : v))
      .filter((idx) => idx >= 0 && idx < totalQuestions);
  } else {
    selectedIndices = items.filter((it) => it.isPassed).map((it) => it.itemNo - 1);
  }

  const selectedAlpha =
    selectedIndices.length > 1 ? computeAlphaForIndices(selectedIndices) : fullAlpha;

  const alpha = selectedQuestions && selectedQuestions.length > 1 ? selectedAlpha : fullAlpha;

  let alphaInterp = 'ยอมรับได้';
  if (alpha >= 0.9) alphaInterp = 'ความเชื่อมั่นสูงมาก (ดีเยี่ยม)';
  else if (alpha >= 0.8) alphaInterp = 'ความเชื่อมั่นสูง (มาตรฐานดีมาก)';
  else if (alpha >= 0.7) alphaInterp = 'ความเชื่อมั่นยอมรับได้';
  else alphaInterp = 'ความเชื่อมั่นต่ำ ควรปรับปรุง';

  const passedCount = items.filter((it) => it.isPassed).length;

  return {
    title,
    totalRespondents,
    totalQuestions,
    scalePoints,
    cronbachAlpha: alpha,
    selectedCronbachAlpha: selectedAlpha,
    selectedQuestionCount: selectedIndices.length,
    alphaInterpretation: alphaInterp,
    meanTotalScore: meanTotal,
    sdTotal,
    varianceTotal: Number(varTotal.toFixed(2)),
    passedCount,
    items,
  };
}
