import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normalizeCompleteLessonPlan, type BrainGenerationInput } from "./thai-curriculum-brain";
import { type MasterAssessmentRow, type WorksheetScoreBox } from "./lesson-plan";

describe("DOC-2A: normalizeCompleteLessonPlan Data Preservation Tests", () => {
  const baseInput: BrainGenerationInput = {
    topic: "การอ่านจับใจความ",
    gradeLevel: "ป.4",
    subject: "ภาษาไทย",
    hours: 1,
  };

  test("1. preserves teacher's 3-row K/P/A assessmentTable (count, order, content)", () => {
    const customAssessment: MasterAssessmentRow[] = [
      {
        aspect: "1. ด้านความรู้ (K)\nเข้าใจใจความสำคัญ",
        task: "ทำแบบฝึกหัดอ่านจับใจความ 5 ข้อ",
        method: "ตรวจแบบฝึกหัดการอ่าน",
        tool: "แบบประเมินความรู้การอ่าน",
        criteria: "ผ่านเกณฑ์ร้อยละ 70 ขึ้นไป",
      },
      {
        aspect: "2. ด้านทักษะ/กระบวนการ (P)\nเขียนแผนภาพความคิด",
        task: "สรุปใจความสำคัญลงใน Mind Map",
        method: "ประเมินชิ้นงานแผนภาพ",
        tool: "แบบประเมินทักษะกระบวนการ",
        criteria: "ระดับคุณภาพดี (3) ขึ้นไป",
      },
      {
        aspect: "3. ด้านเจตคติ (A)\nมีมารยาทในการอ่าน",
        task: "การมีสมาธิและเคารพสิทธิผู้อื่นขณะอ่าน",
        method: "สังเกตพฤติกรรมการอ่าน",
        tool: "แบบสังเกตพฤติกรรม",
        criteria: "ระดับคุณภาพผ่านเกณฑ์",
      },
    ];

    const raw = { assessmentTable: customAssessment };
    const normalized = normalizeCompleteLessonPlan(raw, baseInput);

    // Verify row count is strictly 3, not forced to 5
    assert.equal(normalized.assessmentTable.length, 3, "assessmentTable length must be exactly 3");
    assert.equal(normalized.assessment.length, 3, "derived assessment length must match assessmentTable");

    // Verify order and full content for each row
    for (let i = 0; i < customAssessment.length; i++) {
      assert.equal(normalized.assessmentTable[i].aspect, customAssessment[i].aspect, `Row ${i} aspect mismatch`);
      assert.equal(normalized.assessmentTable[i].task, customAssessment[i].task, `Row ${i} task mismatch`);
      assert.equal(normalized.assessmentTable[i].method, customAssessment[i].method, `Row ${i} method mismatch`);
      assert.equal(normalized.assessmentTable[i].tool, customAssessment[i].tool, `Row ${i} tool mismatch`);
      assert.equal(normalized.assessmentTable[i].criteria, customAssessment[i].criteria, `Row ${i} criteria mismatch`);
    }
  });

  test("2. preserves valid tables with 1 and 4 rows without replacing with defaults", () => {
    // 1-row table
    const singleRowTable: MasterAssessmentRow[] = [
      {
        aspect: "การประเมินรวบยอดแบบบูรณาการ",
        task: "โครงงานการอ่านและเขียนเชิงสร้างสรรค์",
        method: "ประเมินแฟ้มสะสมงาน",
        tool: "เกณฑ์รูบริกส์แบบองค์รวม",
        criteria: "คะแนนสะสม 8 จาก 10 คะแนน",
      },
    ];
    const norm1 = normalizeCompleteLessonPlan({ assessmentTable: singleRowTable }, baseInput);
    assert.equal(norm1.assessmentTable.length, 1, "Single row table must not be expanded or replaced");
    assert.equal(norm1.assessmentTable[0].task, singleRowTable[0].task);

    // 4-row table
    const fourRowTable: MasterAssessmentRow[] = [
      { aspect: "ด้าน K", task: "งาน 1", method: "วิธี 1", tool: "เครื่องมือ 1", criteria: "เกณฑ์ 1" },
      { aspect: "ด้าน P", task: "งาน 2", method: "วิธี 2", tool: "เครื่องมือ 2", criteria: "เกณฑ์ 2" },
      { aspect: "ด้าน A", task: "งาน 3", method: "วิธี 3", tool: "เครื่องมือ 3", criteria: "เกณฑ์ 3" },
      { aspect: "ด้านสมรรถนะ", task: "งาน 4", method: "วิธี 4", tool: "เครื่องมือ 4", criteria: "เกณฑ์ 4" },
    ];
    const norm4 = normalizeCompleteLessonPlan({ assessmentTable: fourRowTable }, baseInput);
    assert.equal(norm4.assessmentTable.length, 4, "4-row table must preserve exactly 4 rows");
    assert.equal(norm4.assessmentTable[3].task, "งาน 4");
  });

  test("3. preserves short standards text without expanding or prepending long boilerplates", () => {
    const shortCode = "มาตรฐาน ท 1.1";
    const normalized = normalizeCompleteLessonPlan({ standards: shortCode }, baseInput);

    assert.equal(normalized.standards, shortCode, "Short standards must remain exactly as entered");
    assert.ok(
      !normalized.standards.includes("ตัวชี้วัดระหว่างทาง"),
      "Must not auto-inject boilerplate indicators for custom short standards"
    );

    // Another short code variant
    const customCode = "ว 1.1 ป.1/1";
    const normCustom = normalizeCompleteLessonPlan({ standards: customCode }, baseInput);
    assert.equal(normCustom.standards, customCode);
  });

  test("4. preserves worksheetScoreBoxes with 1 box without forcing 2 boxes", () => {
    const singleScoreBox: WorksheetScoreBox[] = [
      {
        aspectTitle: "1) ด้านความรู้และทักษะแบบบูรณาการ",
        sheetName: "ใบงานสรุปองค์ความรู้เดี่ยว",
        totalScore: 10,
        scoreRanges: [
          { range: "8-10 คะแนน", meaning: "ระดับดีมาก" },
          { range: "5-7 คะแนน", meaning: "ระดับพอใช้" },
          { range: "0-4 คะแนน", meaning: "ต้องปรับปรุง" },
        ],
        passNote: "เกณฑ์ผ่าน: ได้ 5 คะแนนขึ้นไป",
      },
    ];

    const normalized = normalizeCompleteLessonPlan({ worksheetScoreBoxes: singleScoreBox }, baseInput);
    assert.equal(normalized.worksheetScoreBoxes.length, 1, "Must maintain exactly 1 score box");
    assert.equal(normalized.worksheetScoreBoxes[0].aspectTitle, singleScoreBox[0].aspectTitle);
    assert.equal(normalized.worksheetScoreBoxes[0].sheetName, singleScoreBox[0].sheetName);
    assert.equal(normalized.worksheetScoreBoxes[0].totalScore, 10);
    assert.equal(normalized.worksheetScoreBoxes[0].scoreRanges.length, 3);
    assert.equal(normalized.worksheetScoreBoxes[0].passNote, singleScoreBox[0].passNote);
  });

  test("5. idempotency: repeated normalize and JSON stringify/parse preserves data identically", () => {
    const initialRaw = {
      standards: "มาตรฐาน ท 1.1",
      assessmentTable: [
        { aspect: "K", task: "งาน K", method: "วิธี K", tool: "เครื่องมือ K", criteria: "เกณฑ์ K" },
        { aspect: "P", task: "งาน P", method: "วิธี P", tool: "เครื่องมือ P", criteria: "เกณฑ์ P" },
        { aspect: "A", task: "งาน A", method: "วิธี A", tool: "เครื่องมือ A", criteria: "เกณฑ์ A" },
      ],
      worksheetScoreBoxes: [
        {
          aspectTitle: "กล่องเดียว",
          sheetName: "ชีท 1",
          totalScore: 15,
          scoreRanges: [{ range: "10-15", meaning: "ผ่าน" }],
          passNote: "ผ่าน 10 คะแนน",
        },
      ],
    };

    // First normalization pass
    const pass1 = normalizeCompleteLessonPlan(initialRaw, baseInput);

    // Simulate save to LocalStorage (JSON stringify) and load back (JSON parse)
    const serialized = JSON.stringify(pass1);
    const parsed = JSON.parse(serialized);

    // Second normalization pass (as page.tsx does on handleSelectPlan / storage load)
    const pass2 = normalizeCompleteLessonPlan(parsed, baseInput, parsed);

    // Third normalization pass
    const pass3 = normalizeCompleteLessonPlan(pass2, baseInput, pass2);

    // Assert data stability across all cycles
    assert.equal(pass2.standards, initialRaw.standards);
    assert.equal(pass3.standards, initialRaw.standards);

    assert.equal(pass2.assessmentTable.length, 3);
    assert.equal(pass3.assessmentTable.length, 3);
    assert.equal(pass2.assessmentTable[0].task, "งาน K");
    assert.equal(pass3.assessmentTable[0].task, "งาน K");
    assert.equal(pass2.assessmentTable[2].task, "งาน A");
    assert.equal(pass3.assessmentTable[2].task, "งาน A");

    assert.equal(pass2.worksheetScoreBoxes.length, 1);
    assert.equal(pass3.worksheetScoreBoxes.length, 1);
    assert.equal(pass2.worksheetScoreBoxes[0].totalScore, 15);
    assert.equal(pass3.worksheetScoreBoxes[0].totalScore, 15);
  });

  test("6. null, undefined, and malformed inputs do not crash and fall back safely", () => {
    // null raw
    const normNull = normalizeCompleteLessonPlan(null, baseInput);
    assert.ok(normNull, "null raw should not crash");
    assert.ok(normNull.assessmentTable.length >= 5, "null raw should provide default 5-row table");
    assert.ok(normNull.standards.length > 0, "null raw should provide default standards");
    assert.ok(normNull.worksheetScoreBoxes.length >= 2, "null raw should provide default score boxes");

    // malformed types in assessmentTable: non-array, numbers, null entries
    const normMalformed = normalizeCompleteLessonPlan(
      {
        assessmentTable: "not an array",
        standards: null,
        worksheetScoreBoxes: [null, 123, "invalid", {}],
      },
      baseInput
    );
    assert.ok(normMalformed, "malformed raw should not crash");
    assert.ok(normMalformed.assessmentTable.length >= 5, "invalid assessmentTable falls back to default");
    assert.ok(normMalformed.worksheetScoreBoxes.length >= 2, "invalid scoreBoxes falls back to default");

    // array of objects with empty fields
    const normEmptyObjs = normalizeCompleteLessonPlan(
      {
        assessmentTable: [{}, {}],
      },
      baseInput
    );
    assert.ok(normEmptyObjs.assessmentTable.length >= 5, "empty objects in table fall back to default");
  });
});
