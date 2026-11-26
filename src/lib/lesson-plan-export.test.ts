import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { buildPlanDocumentHtml } from "./lesson-plan";
import type { LessonPlanInput, LessonPlanContent } from "./lesson-plan";

const BASE_INPUT: LessonPlanInput = {
  title: "การสังเคราะห์ด้วยแสงของพืชสีเขียว",
  topic: "การสังเคราะห์ด้วยแสงของพืชสีเขียว",
  subject: "วิทยาศาสตร์และเทคโนโลยี",
  gradeLevel: "ป.4",
  unit: "หน่วยการเรียนรู้ที่ 2 ชีวิตพืช",
  timeLabel: "2 ชั่วโมง (100 นาที)",
  hours: 2,
  teacherName: "ครูทดสอบ เอกสารส่งออก",
  schoolName: "โรงเรียนสาธิต Class+ นวัตกรรม",
  teacherCode: "T-9988",
} as unknown as LessonPlanInput;

const BASE_PLAN: LessonPlanContent = {
  planNumber: 1,
  subjectCode: "ว14101",
  teachingDate: "10 พฤศจิกายน 2569",
  teachingDuration: "2 ชั่วโมง (100 นาที)",
  semester: "1",
  academicYear: "2569",
  teacherName: "ครูทดสอบ เอกสารส่งออก",
  teacherCode: "T-9988",
  schoolName: "โรงเรียนในแผนสำรอง",
  standards: "ว 1.2 ป.4/1",
  keyConcept: "พืชสร้างอาหารเองได้ผ่านกระบวนการสังเคราะห์ด้วยแสง",
  learningContent: "ปัจจัยและผลผลิตของการสังเคราะห์ด้วยแสง",
  objectives: {
    k: "อธิบายปัจจัยสำคัญและผลผลิตที่เกิดจากการสังเคราะห์ด้วยแสงได้",
    p: "ทดลองทดสอบแป้งในใบพืชด้วยสารละลายไอโอดีนได้ถูกต้อง",
    a: "มีความมุ่งมั่นและรับผิดชอบในการทำงานกลุ่ม",
  },
  pedagogyTitle: "การจัดการเรียนรู้แบบสืบเสาะหาความรู้ 5E",
  introSteps: [{ stepNumber: 1, description: "ขั้นสร้างความสนใจ", subBullets: ["ครูนำภาพต้นไม้เขียวสดมาแสดง"] }],
  instructionSteps: [{ stepNumber: 2, description: "ขั้นสำรวจและค้นหา", subBullets: ["นักเรียนทดลองสกัดคลอโรฟิลล์"] }],
  conclusionSteps: [{ stepNumber: 3, description: "ขั้นสรุปผล", subBullets: ["นักเรียนร่วมกันสรุปปัจจัยและผลผลิต"] }],
  media: ["ต้นชบาด่าง", "สารละลายไอโอดีน"],
  studentTasks: ["ใบงานทดลองแป้งในใบพืช"],
  assessmentTable: [
    { aspect: "1. ด้านความรู้ (K)", task: "แบบทดสอบท้ายบท 10 ข้อ", method: "ตรวจแบบทดสอบ", tool: "แบบทดสอบ 10 ข้อ", criteria: "ได้คะแนนร้อยละ 70 ขึ้นไป" },
    { aspect: "2. ด้านทักษะ/กระบวนการ (P)", task: "การทดลองทดสอบแป้งในใบพืช", method: "ประเมินทักษะการปฏิบัติการทดลอง", tool: "แบบประเมินทักษะการทดลอง", criteria: "ระดับคุณภาพ 2 (ดี) ขึ้นไป" },
    { aspect: "3. ด้านเจตคติ (A)", task: "การร่วมมือในกลุ่มและความรับผิดชอบ", method: "สังเกตพฤติกรรมการทำงานกลุ่ม", tool: "แบบสังเกตพฤติกรรม", criteria: "ระดับคุณภาพ 2 (ดี) ขึ้นไป" },
  ],
} as unknown as LessonPlanContent;

describe("DOC-3B1: Word Export (.doc) Unbiased Data & Real School Name Safeguards", () => {
  // ─── Suite 1: School Name Resolution Priority ───
  describe("1. School Name Resolution Priority", () => {
    it("Priority 1: explicitSchoolName takes highest priority when passed", () => {
      const html = buildPlanDocumentHtml(BASE_INPUT, BASE_PLAN, "โรงเรียนพิเศษส่งตรงจากแอดมิน");
      assert.ok(html.includes("โรงเรียนพิเศษส่งตรงจากแอดมิน"), "Must include explicit school name");
      assert.ok(!html.includes("ผู้อำนวยการโรงเรียนสาธิต Class+ นวัตกรรม"), "Must not use input school name as director suffix");
      assert.ok(html.includes("ผู้อำนวยการโรงเรียนพิเศษส่งตรงจากแอดมิน"), "Director line must reflect explicit school name");
    });

    it("Priority 2: input.schoolName is used when explicit is omitted or empty", () => {
      const html1 = buildPlanDocumentHtml(BASE_INPUT, BASE_PLAN);
      assert.ok(html1.includes("โรงเรียนสาธิต Class+ นวัตกรรม"), "Must use input.schoolName when explicit omitted");

      const html2 = buildPlanDocumentHtml(BASE_INPUT, BASE_PLAN, "   ");
      assert.ok(html2.includes("โรงเรียนสาธิต Class+ นวัตกรรม"), "Must use input.schoolName when explicit is whitespace");
    });

    it("Priority 3 (DOC-6D1): plan.schoolName is used only when input has no schoolName field", () => {
      const inputWithoutSchool = { ...BASE_INPUT } as Partial<LessonPlanInput>;
      delete inputWithoutSchool.schoolName;
      const planWithSchool: LessonPlanContent = { ...BASE_PLAN, schoolName: "โรงเรียนอนุบาลสวนดอก" };
      const html = buildPlanDocumentHtml(inputWithoutSchool as LessonPlanInput, planWithSchool);
      assert.ok(html.includes("โรงเรียนอนุบาลสวนดอก"), "Must use plan.schoolName when input has none");

      const cleared = buildPlanDocumentHtml({ ...BASE_INPUT, schoolName: "" }, planWithSchool);
      assert.ok(!cleared.includes("โรงเรียนอนุบาลสวนดอก"), "Explicitly cleared input stays empty");
    });

    it("Priority 4 (DOC-6C): blank fill line, no placeholder school, when all sources are missing", () => {
      const emptyInput: LessonPlanInput = { ...BASE_INPUT, schoolName: "" };
      const emptyPlan: LessonPlanContent = { ...BASE_PLAN, schoolName: "" };
      const html = buildPlanDocumentHtml(emptyInput, emptyPlan);
      assert.ok(!html.includes("สถานศึกษาในสังกัด"), "Must not invent a placeholder school");
      assert.ok(html.includes("<b>สถานศึกษา</b> ........................................"), "School slot is a blank fill line");
      assert.ok(html.includes("ผู้อำนวยการ........................................"), "Director line uses blank fill line");
    });
  });

  // ─── Suite 2: Missing PostNotes Guard (No Hallucinations) ───
  describe("2. Missing PostNotes Safeguard", () => {
    it("does NOT hallucinate fake statistics (30 students, 28 passed, 93.33%, etc.) when postNotes is undefined", () => {
      const planNoPostNotes: LessonPlanContent = { ...BASE_PLAN, postNotes: undefined as any };
      const html = buildPlanDocumentHtml(BASE_INPUT, planNoPostNotes);

      // Must not contain hardcoded dummy statistics
      assert.ok(!html.includes("จำนวนนักเรียนทั้งหมด 30 คน"), "Must not hallucinate 30 students");
      assert.ok(!html.includes("93.33"), "Must not hallucinate 93.33 percent");
      assert.ok(!html.includes("96.67"), "Must not hallucinate 96.67 percent");
      assert.ok(!html.includes("6.67"), "Must not hallucinate 6.67 percent");
      assert.ok(!html.includes("100.00"), "Must not hallucinate 100.00 percent");

      // Must indicate 'ยังไม่ได้บันทึก'
      assert.ok(html.includes("จำนวนนักเรียนทั้งหมด ยังไม่ได้บันทึก"), "Total students must show ยังไม่ได้บันทึก");
      assert.ok(html.includes("• <b>ด้านความรู้ (K):</b> ยังไม่ได้บันทึก"), "K must show ยังไม่ได้บันทึก");
      assert.ok(html.includes("• <b>ด้านทักษะ/กระบวนการ (P):</b> ยังไม่ได้บันทึก"), "P must show ยังไม่ได้บันทึก");
      assert.ok(html.includes("• <b>ด้านเจตคติ (A):</b> ยังไม่ได้บันทึก"), "A must show ยังไม่ได้บันทึก");
    });

    it("does NOT hallucinate mentor approval or pre-check approval boxes when teacher hasn't entered feedback", () => {
      const planNoPostNotes: LessonPlanContent = { ...BASE_PLAN, postNotes: undefined as any };
      const html = buildPlanDocumentHtml(BASE_INPUT, planNoPostNotes);

      // Must NOT contain dummy mentor feedback
      assert.ok(!html.includes("เห็นควรอนุมัติให้นำไปใช้จัดการเรียนรู้ได้"), "Mentor comment must not include hallucinated approval text");
      assert.ok(!html.includes("กิจกรรมการเรียนรู้เน้น Active Learning ชัดเจน เห็นควรอนุมัติ"), "Must not contain boilerplate approval");

      // Checkboxes in administrative approvals on Page 10 must NOT be pre-checked
      assert.ok(!html.includes("☑ อนุมัติให้นำแผนการจัดการเรียนรู้นี้ไปใช้จัดการเรียนรู้ได้"), "Director approval must not be pre-checked");
      assert.ok(!html.includes("☑ เห็นควรอนุมัติให้ใช้จัดการเรียนรู้ได้"), "Academic approval must not be pre-checked");
      assert.ok(html.includes("◻ อนุมัติให้นำแผนการจัดการเรียนรู้นี้ไปใช้จัดการเรียนรู้ได้"), "Director box must be blank ◻");
      assert.ok(html.includes("◻ เห็นควรอนุมัติให้ใช้จัดการเรียนรู้ได้"), "Academic box must be blank ◻");
    });
  });

  // ─── Suite 3: Partial PostNotes & Unentered Fields ───
  describe("3. Partial PostNotes Preservation & Missing Slot Honesty", () => {
    it("preserves teacher's entered feedback while leaving missing observations as ยังไม่ได้บันทึก", () => {
      const partialPlan: LessonPlanContent = {
        ...BASE_PLAN,
        postNotes: {
          mentorFeedback: "นักเรียนให้ความร่วมมือดีมาก ควรระวังเรื่องการใช้ตะเกียงแอลกอฮอล์",
          totalStudents: "25",
          passedCount: "23",
          passedPercent: "92.00",
          failedCount: "2",
          failedPercent: "8.00",
          issues: [],
          kpaSummary: {
            kPassed: "24", kPassedPercent: "96.00", kFailed: "1", kFailedPercent: "4.00",
            pPassed: "23", pPassedPercent: "92.00", pFailed: "2", pFailedPercent: "8.00",
            aPassed: "25", aPassedPercent: "100.00", aFailed: "0", aFailedPercent: "0.00",
            compPassed: "23", compPassedPercent: "92.00", compFailed: "2", compFailedPercent: "8.00",
            charPassed: "25", charPassedPercent: "100.00", charFailed: "0", charFailedPercent: "0.00",
          },
          observationsAndProblems: "หลอดทดลองบางส่วนล้างไม่สะอาด",
          suggestionsAndSolutions: "", // teacher left empty
          improvementsAfterFix: "",   // teacher left empty
        },
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, partialPlan);
      assert.ok(html.includes("นักเรียนให้ความร่วมมือดีมาก ควรระวังเรื่องการใช้ตะเกียงแอลกอฮอล์"), "Must preserve mentor feedback");
      assert.ok(html.includes("หลอดทดลองบางส่วนล้างไม่สะอาด"), "Must preserve teacher observations");
      assert.ok(html.includes("จำนวนนักเรียนทั้งหมด 25 คน"), "Must show 25 students");
      assert.ok(html.includes("ผ่านเกณฑ์ 24 คน (คิดเป็นร้อยละ 96.00)"), "Must show K passed stats");

      // Empty fields must NOT be replaced with defaults like 'ควรเพิ่มสื่อประกอบ...'
      assert.ok(!html.includes("ควรเพิ่มสื่อประกอบการจัดการเรียนรู้ให้มีความหลากหลายยิ่งขึ้น"), "Must not insert fake suggestions");
      assert.ok(!html.includes("นักเรียนมีความรู้ความเข้าใจและสามารถปฏิบัติภาระงานได้ตามเกณฑ์"), "Must not insert fake improvements");
    });

    it("handles partial kpaSummary where some metrics are filled and others are missing without filling defaults", () => {
      const partialKpaPlan: LessonPlanContent = {
        ...BASE_PLAN,
        postNotes: {
          mentorFeedback: "",
          totalStudents: "20",
          passedCount: "",
          passedPercent: "",
          failedCount: "",
          failedPercent: "",
          issues: [],
          kpaSummary: {
            kPassed: "18",
            kPassedPercent: "90.00",
            kFailed: "",
            kFailedPercent: "",
          } as any,
          observationsAndProblems: "",
          suggestionsAndSolutions: "",
          improvementsAfterFix: "",
        },
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, partialKpaPlan);
      assert.ok(html.includes("ผ่านเกณฑ์ 18 คน (คิดเป็นร้อยละ 90.00) / ไม่ผ่าน ยังไม่ได้บันทึก"), "K must show 18 passed and ยังไม่ได้บันทึก for failed");
      assert.ok(html.includes("• <b>ด้านทักษะ/กระบวนการ (P):</b> ยังไม่ได้บันทึก"), "P must show ยังไม่ได้บันทึก when not entered");
      assert.ok(html.includes("• <b>ด้านเจตคติ (A):</b> ยังไม่ได้บันทึก"), "A must show ยังไม่ได้บันทึก when not entered");
    });
  });

  // ─── Suite 4: Zero (0 and '0') Preservation ───
  describe("4. Numeric Zero Preservation", () => {
    it("preserves 0 and '0' for totalStudents, passedCount, and failedCount without treating as falsy", () => {
      const zeroPlan: LessonPlanContent = {
        ...BASE_PLAN,
        postNotes: {
          mentorFeedback: "ไม่มีนักเรียนเข้าเรียนเนื่องจากติดกิจกรรมโรงเรียน",
          totalStudents: "0",
          passedCount: "0",
          passedPercent: "0",
          failedCount: "0",
          failedPercent: "0",
          issues: [],
          kpaSummary: {
            kPassed: "0", kPassedPercent: "0.00", kFailed: "0", kFailedPercent: "0.00",
            pPassed: "0", pPassedPercent: "0.00", pFailed: "0", pFailedPercent: "0.00",
            aPassed: "0", aPassedPercent: "0.00", aFailed: "0", aFailedPercent: "0.00",
            compPassed: "0", compPassedPercent: "0.00", compFailed: "0", compFailedPercent: "0.00",
            charPassed: "0", charPassedPercent: "0.00", charFailed: "0", charFailedPercent: "0.00",
          },
          observationsAndProblems: "นักเรียน 0 คน",
          suggestionsAndSolutions: "สอนชดเชย",
          improvementsAfterFix: "รอสอนรอบใหม่",
        },
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, zeroPlan);
      assert.ok(html.includes("จำนวนนักเรียนทั้งหมด 0 คน"), "Must preserve totalStudents 0 คน");
      assert.ok(html.includes("ผ่านเกณฑ์ 0 คน (คิดเป็นร้อยละ 0.00) / ไม่ผ่าน 0 คน (ร้อยละ 0.00)"), "Must preserve 0 and 0.00 in KPA");
      assert.ok(html.includes("นักเรียน 0 คน"), "Must preserve 0 in text observation");
    });
  });

  // ─── Suite 5: Curriculum Content Preservation (Table & Short Standards) ───
  describe("5. Curriculum Content Preservation", () => {
    it("preserves exact short standards and 3-row K/P/A assessment table", () => {
      const html = buildPlanDocumentHtml(BASE_INPUT, BASE_PLAN);

      // Short standard preserved
      assert.ok(html.includes("<p>ว 1.2 ป.4/1</p>"), "Short standard must be preserved cleanly");

      // 3-row assessment table preserved
      assert.ok(html.includes("1. ด้านความรู้ (K)"), "Row 1 aspect must exist");
      assert.ok(html.includes("แบบทดสอบท้ายบท 10 ข้อ"), "Row 1 task must exist");
      assert.ok(html.includes("2. ด้านทักษะ/กระบวนการ (P)"), "Row 2 aspect must exist");
      assert.ok(html.includes("การทดลองทดสอบแป้งในใบพืช"), "Row 2 task must exist");
      assert.ok(html.includes("3. ด้านเจตคติ (A)"), "Row 3 aspect must exist");
      assert.ok(html.includes("การร่วมมือในกลุ่มและความรับผิดชอบ"), "Row 3 task must exist");
    });
  });

  // ─── Suite 6: HTML Escaping & Thai Characters ───
  describe("6. HTML Escaping & Thai Characters", () => {
    it("properly escapes HTML special characters while preserving Thai text and newlines", () => {
      const xssInput: LessonPlanInput = {
        ...BASE_INPUT,
        topic: "แสง & พลังงาน <ระดับประถม> \"ทดสอบ\"",
        teacherName: "ครูมานะ & ครูชูใจ <ก-ฮ>",
      };
      const xssPlan: LessonPlanContent = {
        ...BASE_PLAN,
        keyConcept: "บรรทัดที่ 1: พืชต้องการแสง\nบรรทัดที่ 2: สร้างสารอาหาร C6H12O6 & O2 <บริสุทธิ์>",
      };

      const html = buildPlanDocumentHtml(xssInput, xssPlan);
      assert.ok(html.includes("&amp;"), "Must escape &");
      assert.ok(html.includes("&lt;ระดับประถม&gt;"), "Must escape < > in topic");
      assert.ok(html.includes("&quot;ทดสอบ&quot;"), "Must escape quotes");
      assert.ok(html.includes("บรรทัดที่ 1: พืชต้องการแสง<br/>บรรทัดที่ 2:"), "Must convert newlines to <br/>");
      assert.ok(!html.includes("<ระดับประถม>"), "Raw unescaped tags must not exist");
      assert.ok(html.includes("ครูมานะ &amp; ครูชูใจ"), "Thai text must remain intact around escaped entities");
    });
  });

  // ─── Suite 7: Robustness Against Malformed Nested Inputs ───
  describe("7. Robustness Against Malformed Nested Inputs", () => {
    it("does not crash or produce undefined/NaN with malformed postNotes structures", () => {
      const malformedPlans: any[] = [
        { ...BASE_PLAN, postNotes: null },
        { ...BASE_PLAN, postNotes: "not-an-object" },
        { ...BASE_PLAN, postNotes: { kpaSummary: null } },
        { ...BASE_PLAN, postNotes: { kpaSummary: "invalid" } },
        { ...BASE_PLAN, postNotes: { totalStudents: NaN, kpaSummary: { kPassed: undefined } } },
      ];

      for (const p of malformedPlans) {
        assert.doesNotThrow(() => {
          const html = buildPlanDocumentHtml(BASE_INPUT, p);
          assert.ok(typeof html === "string", "Must return string");
          assert.ok(!html.includes("undefined"), "Must not contain literal 'undefined'");
          assert.ok(!html.includes("NaN"), "Must not contain literal 'NaN'");
        });
      }
    });
  });

  // ─── Suite 8: Sample File Generation ───
  describe("8. Sample Output File Generation", () => {
    it("generates a synthetic sample .doc file and confirms valid size and Word namespaces", () => {
      const outputDir = path.resolve(process.cwd(), "output");
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const sampleDocPath = path.join(outputDir, "sample_lesson_plan_export.doc");
      const samplePlanWithData: LessonPlanContent = {
        ...BASE_PLAN,
        competencies: [
          "1. ความสามารถในการสื่อสาร (อธิบายผลการทดลองปัจจัยแสง)",
          "2. ความสามารถในการคิดเชิงระบบและสรุปองค์ความรู้",
          "3. ความสามารถในการแก้ปัญหาเฉพาะหน้าระหว่างทดลอง",
        ],
        characteristics: [
          "1. มีวินัยและความรับผิดชอบต่องานกลุ่ม",
          "2. ใฝ่เรียนรู้และกระตือรือร้นในการค้นคว้า",
          "3. มุ่งมั่นในการทำงานให้บรรลุเป้าหมาย",
        ],
      };
      const sampleHtml = buildPlanDocumentHtml(BASE_INPUT, samplePlanWithData, BASE_INPUT.schoolName);

      fs.writeFileSync(sampleDocPath, "\ufeff" + sampleHtml, "utf-8");

      assert.ok(fs.existsSync(sampleDocPath), "Sample file must exist on disk");
      const stats = fs.statSync(sampleDocPath);
      assert.ok(stats.size > 10000, `Sample file size (${stats.size} bytes) must exceed 10KB`);

      const fileContent = fs.readFileSync(sampleDocPath, "utf-8");
      assert.ok(fileContent.includes("urn:schemas-microsoft-com:office:word"), "Must contain MS Word namespace");
      assert.ok(fileContent.includes("TH Sarabun New"), "Must contain Sarabun typography");
      assert.ok(fileContent.includes("โรงเรียนสาธิต Class+ นวัตกรรม"), "Must contain real school name");
      assert.ok(fileContent.includes("ความสามารถในการสื่อสาร (อธิบายผลการทดลองปัจจัยแสง)"), "Must contain real competencies");
      assert.ok(fileContent.includes("มีวินัยและความรับผิดชอบต่องานกลุ่ม"), "Must contain real characteristics");
    });
  });

  // ─── Suite 9: DOC-3B2 Dynamic Competencies & Characteristics ───
  describe("9. DOC-3B2: Dynamic Competencies & Characteristics in Sections 5 & 6", () => {
    const extractSectionScope = (html: string, startHeading: string, endHeading: string): string => {
      const startIdx = html.indexOf(startHeading);
      assert.ok(startIdx !== -1, `Start heading "${startHeading}" not found in HTML`);
      const endIdx = html.indexOf(endHeading, startIdx);
      assert.ok(endIdx !== -1, `End heading "${endHeading}" not found in HTML`);
      return html.slice(startIdx, endIdx);
    };

    it("exports exact teacher competencies & characteristics preserving count, content, and order", () => {
      const customPlan: LessonPlanContent = {
        ...BASE_PLAN,
        competencies: [
          "1. ความสามารถในการสื่อสาร (อธิบายผลการสังเคราะห์ด้วยแสง)",
          "2. ความสามารถในการคิดวิเคราะห์ผลการทดลอง",
          "3. ความสามารถในการแก้ปัญหาเชิงวิทยาศาสตร์",
        ],
        characteristics: [
          "1. มีวินัยในการใช้อุปกรณ์ห้องปฏิบัติการ",
          "2. ใฝ่เรียนรู้ในกระบวนการทางวิทยาศาสตร์",
        ],
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, customPlan);

      const sec5 = extractSectionScope(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์");
      assert.ok(sec5.includes("1. ความสามารถในการสื่อสาร (อธิบายผลการสังเคราะห์ด้วยแสง)"), "Sec 5 must include item 1");
      assert.ok(sec5.includes("2. ความสามารถในการคิดวิเคราะห์ผลการทดลอง"), "Sec 5 must include item 2");
      assert.ok(sec5.includes("3. ความสามารถในการแก้ปัญหาเชิงวิทยาศาสตร์"), "Sec 5 must include item 3");
      // Must NOT contain unselected standard competencies
      assert.ok(!sec5.includes("ความสามารถในการใช้เทคโนโลยี"), "Sec 5 must not include unselected technology competency");
      assert.ok(!sec5.includes("ความสามารถในการใช้ทักษะชีวิต"), "Sec 5 must not include unselected life skills competency");
      assert.ok(!sec5.includes("☑"), "Sec 5 must not contain hardcoded checkboxes");

      const sec6 = extractSectionScope(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้");
      assert.ok(sec6.includes("1. มีวินัยในการใช้อุปกรณ์ห้องปฏิบัติการ"), "Sec 6 must include item 1");
      assert.ok(sec6.includes("2. ใฝ่เรียนรู้ในกระบวนการทางวิทยาศาสตร์"), "Sec 6 must include item 2");
      // Must NOT contain unselected standard characteristics
      assert.ok(!sec6.includes("รักชาติ ศาสน์ กษัตริย์"), "Sec 6 must not include unselected patriotism");
      assert.ok(!sec6.includes("อยู่อย่างพอเพียง"), "Sec 6 must not include unselected sufficiency");
      assert.ok(!sec6.includes("กตัญญูกตเวที"), "Sec 6 must not include unselected gratitude");
      assert.ok(!sec6.includes("☑"), "Sec 6 must not contain hardcoded checkboxes");
    });

    it("exports single item without adding any other default items", () => {
      const singleItemPlan: LessonPlanContent = {
        ...BASE_PLAN,
        competencies: ["1. ความสามารถในการคิดเชิงนวัตกรรม"],
        characteristics: ["1. ความมุ่งมั่นในการทดลอง"],
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, singleItemPlan);

      const sec5 = extractSectionScope(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์");
      assert.ok(sec5.includes("1. ความสามารถในการคิดเชิงนวัตกรรม"), "Sec 5 must have single item");
      assert.ok(!sec5.includes("ความสามารถในการสื่อสาร"), "Sec 5 must not add communication");

      const sec6 = extractSectionScope(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้");
      assert.ok(sec6.includes("1. ความมุ่งมั่นในการทดลอง"), "Sec 6 must have single item");
      assert.ok(!sec6.includes("มีวินัย"), "Sec 6 must not add discipline if not in input");
    });

    it("displays 'ยังไม่ได้ระบุ' when competencies or characteristics are empty or missing", () => {
      const emptyPlan: LessonPlanContent = {
        ...BASE_PLAN,
        competencies: [],
        characteristics: undefined as any,
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, emptyPlan);

      const sec5 = extractSectionScope(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์");
      assert.ok(sec5.includes("<p>ยังไม่ได้ระบุ</p>"), "Sec 5 must show ยังไม่ได้ระบุ when empty");
      assert.ok(!sec5.includes("☑"), "Sec 5 must not have checked boxes when empty");

      const sec6 = extractSectionScope(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้");
      assert.ok(sec6.includes("<p>ยังไม่ได้ระบุ</p>"), "Sec 6 must show ยังไม่ได้ระบุ when undefined");
      assert.ok(!sec6.includes("☑"), "Sec 6 must not have checked boxes when undefined");
    });

    it("handles malformed data types gracefully without crashing or printing undefined / [object Object]", () => {
      const malformedPlan: any = {
        ...BASE_PLAN,
        competencies: ["สมรรถนะที่ 1", null, undefined, { invalid: "data" }, 888, "สมรรถนะที่ 2"],
        characteristics: { wrongType: "object instead of array" },
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, malformedPlan);

      const sec5 = extractSectionScope(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์");
      assert.ok(sec5.includes("สมรรถนะที่ 1"), "Sec 5 must keep valid string 1");
      assert.ok(sec5.includes("888"), "Sec 5 must keep number converted to string");
      assert.ok(sec5.includes("สมรรถนะที่ 2"), "Sec 5 must keep valid string 2");
      assert.ok(!sec5.includes("undefined"), "Sec 5 must not contain literal 'undefined'");
      assert.ok(!sec5.includes("[object Object]"), "Sec 5 must not contain literal '[object Object]'");

      const sec6 = extractSectionScope(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้");
      assert.ok(sec6.includes("<p>ยังไม่ได้ระบุ</p>"), "Sec 6 must fallback to ยังไม่ได้ระบุ on non-array object");
      assert.ok(!sec6.includes("[object Object]"), "Sec 6 must not contain literal '[object Object]'");
    });

    it("safely escapes HTML special characters in competencies and characteristics while preserving Thai", () => {
      const xssPlan: LessonPlanContent = {
        ...BASE_PLAN,
        competencies: [
          "สมรรถนะ: คิด & แก้ปัญหา <ระดับสูง> \"วิจัย\"",
          "การสื่อสาร: บรรทัด 1\nบรรทัด 2 <ทดสอบ>",
        ],
        characteristics: [
          "คุณลักษณะ: วินัย & ซื่อสัตย์ <100% ผ่านเกณฑ์>",
        ],
      };

      const html = buildPlanDocumentHtml(BASE_INPUT, xssPlan);

      const sec5 = extractSectionScope(html, "5. สมรรถนะสำคัญของผู้เรียน", "6. คุณลักษณะอันพึงประสงค์");
      assert.ok(sec5.includes("&amp;"), "Sec 5 must escape &");
      assert.ok(sec5.includes("&lt;ระดับสูง&gt;"), "Sec 5 must escape < >");
      assert.ok(sec5.includes("&quot;วิจัย&quot;"), "Sec 5 must escape quotes");
      assert.ok(!sec5.includes("<ระดับสูง>"), "Sec 5 must not contain raw tags");
      assert.ok(sec5.includes("บรรทัด 1<br/>บรรทัด 2"), "Sec 5 must convert newlines to <br/>");

      const sec6 = extractSectionScope(html, "6. คุณลักษณะอันพึงประสงค์", "7. กิจกรรมการเรียนรู้");
      assert.ok(sec6.includes("&amp;"), "Sec 6 must escape &");
      assert.ok(sec6.includes("&lt;100% ผ่านเกณฑ์&gt;"), "Sec 6 must escape < >");
      assert.ok(!sec6.includes("<100% ผ่านเกณฑ์>"), "Sec 6 must not contain raw tags");
      assert.ok(sec6.includes("วินัย &amp; ซื่อสัตย์"), "Sec 6 Thai text must remain intact around entities");
    });
  });
});
