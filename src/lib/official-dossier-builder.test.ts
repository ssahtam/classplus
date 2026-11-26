import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  buildOfficialDossierHtml,
  computePostLessonStatsFromGradebook,
  type PostLessonComputedData,
} from "./official-dossier-builder";
import type { LessonPlanContent, LessonPlanInput } from "./lesson-plan";
import type { PP5Assignment } from "./export-pp5";

describe("DOC-5A & DOC-5B1: Official Dossier Post-Lesson Reflection & Statistics Evidence Guards", () => {
  const BASE_INPUT: LessonPlanInput = {
    title: "ห่วงโซ่อาหารในระบบนิเวศ",
    topic: "ห่วงโซ่อาหาร",
    subject: "วิทยาศาสตร์",
    gradeLevel: "ป.2",
    subjectCode: "ว12101",
    timeLabel: "1 คาบ (50 นาที)",
    teacherName: "ครูสมใจ สอนดี",
    schoolName: "โรงเรียนอนุบาลสาธิตพัฒนา",
  } as unknown as LessonPlanInput;

  const BASE_PLAN: LessonPlanContent = {
    planNumber: 1,
    subjectCode: "ว12101",
    teachingDate: "10 พฤศจิกายน 2569",
    teachingDuration: "1 คาบ (50 นาที)",
    semester: "1",
    academicYear: "2569",
    teacherName: "ครูสมใจ สอนดี",
    schoolName: "โรงเรียนอนุบาลสาธิตพัฒนา",
    objectives: {
      k: "อธิบายความสัมพันธ์ของสิ่งมีชีวิตในห่วงโซ่อาหารได้",
      p: "เขียนแผนภาพสายใยอาหารได้ถูกต้อง",
      a: "มีความสนใจใฝ่รู้ในการทำกิจกรรม",
    },
  } as unknown as LessonPlanContent;

  // ─── Suite 1: No Automatic Fabricated Claims on Empty Data ───
  describe("1. Empty or Unrecorded Reflection Honesty", () => {
    it("computePostLessonStatsFromGradebook returns empty strings for reflections without scores", () => {
      const stats = computePostLessonStatsFromGradebook([], [], {});
      assert.strictEqual(stats.observations, "", "Observations must be empty when not entered");
      assert.strictEqual(stats.solutions, "", "Solutions must be empty when not entered");
      assert.strictEqual(stats.outcomes, "", "Outcomes must be empty when not entered");
    });

    it("computePostLessonStatsFromGradebook returns empty strings for reflections even with student scores", () => {
      const mockStudents = [
        { id: "s1", number: 1, name: "ด.ช. ก" },
        { id: "s2", number: 2, name: "ด.ญ. ข" },
      ];
      const mockAssignments: PP5Assignment[] = [
        { id: "a1", title: "ใบงาน", category: "quiz", maxScore: 10, weight: 10 },
      ];
      const mockScores = {
        s1: { a1: 8 },
        s2: { a1: 4 },
      };

      const stats = computePostLessonStatsFromGradebook(mockStudents, mockAssignments, mockScores, "a1");
      assert.strictEqual(stats.observations, "", "Gradebook scores must NOT fabricate teacher observations");
      assert.strictEqual(stats.solutions, "", "Gradebook scores must NOT fabricate remediation claims");
      assert.strictEqual(stats.outcomes, "", "Gradebook scores must NOT fabricate follow-up outcomes");
    });

    it("buildOfficialDossierHtml renders 'ยังไม่ได้บันทึก' instead of fabricated claims when reflections are empty", () => {
      const emptyPostData: PostLessonComputedData = {
        totalStudents: 30,
        passedCount: 28,
        passedPercent: 93.3,
        failedCount: 2,
        failedPercent: 6.7,
        kPassedCount: 28,
        kPassedPercent: 93.3,
        pPassedCount: 29,
        pPassedPercent: 96.7,
        aPassedCount: 30,
        aPassedPercent: 100.0,
        remedialStudents: [],
        observations: "",
        solutions: "",
        outcomes: "",
      };

      const html = buildOfficialDossierHtml({
        input: BASE_INPUT,
        plan: BASE_PLAN,
        postData: emptyPostData,
      });

      // Section 2: ปัญหาและอุปสรรค
      assert.ok(html.includes("2. ปัญหาและอุปสรรคที่พบในการจัดการเรียนรู้"), "Must render section 2 heading");
      assert.ok(html.includes("ยังไม่ได้บันทึก"), "Must display 'ยังไม่ได้บันทึก' for empty observations");

      // Section 3: ข้อเสนอแนะและแนวทางแก้ไข
      assert.ok(html.includes("3. ข้อเสนอแนะและแนวทางแก้ไข"), "Must render section 3 heading");

      // Section 4: ผลการแก้ปัญหาและการพัฒนา
      assert.ok(html.includes("4. ผลการแก้ปัญหาและการพัฒนา"), "Must render section 4 heading");

      // Verify NO fabricated strings exist
      assert.ok(!html.includes("มีความกระตือรือร้นในการร่วมกิจกรรม Active Learning"), "Must NOT fabricate active learning claim");
      assert.ok(!html.includes("Peer Tutoring"), "Must NOT fabricate peer tutoring claim");
      assert.ok(!html.includes("สอนซ่อมเสริม 2 สัปดาห์"), "Must NOT fabricate 2-week remedial claim");
      assert.ok(!html.includes("เกณฑ์ วPA ครบทุกคน"), "Must NOT fabricate 100% PA completion claim");
    });
  });

  // ─── Suite 2: DOC-5B1 Statistical & Roster Evidence Guards ───
  describe("2. DOC-5B1: Ungrounded Statistics & Remedial Roster Suspension", () => {
    it("returns suspended stats without 92% or sample names when students or scores are empty", () => {
      const stats = computePostLessonStatsFromGradebook([], [], {});
      assert.strictEqual(stats.totalStudents, 0, "totalStudents should be 0 for empty array");
      assert.strictEqual(stats.hasAssessmentData, false, "hasAssessmentData must be false");
      assert.strictEqual(stats.passedCount, null, "passedCount must be null");
      assert.strictEqual(stats.passedPercent, null, "passedPercent must NOT be 92%");
      assert.strictEqual(stats.failedCount, null, "failedCount must be null");
      assert.strictEqual(stats.failedPercent, null, "failedPercent must be null");
      assert.strictEqual(stats.kPassedCount, null, "kPassedCount must be null");
      assert.strictEqual(stats.pPassedCount, null, "pPassedCount must be null");
      assert.strictEqual(stats.aPassedCount, null, "aPassedCount must NOT be hardcoded total");
      assert.strictEqual(stats.aPassedPercent, null, "aPassedPercent must NOT be 100%");
      assert.deepStrictEqual(stats.remedialStudents, [], "remedialStudents must be empty, zero sample names");
    });

    it("suspends assessment summary when targetAssignmentId is omitted or unknown (no cumulative fallback)", () => {
      const mockStudents = [
        { id: "s1", number: 1, name: "ด.ช. ก" },
        { id: "s2", number: 2, name: "ด.ญ. ข" },
      ];
      const mockAssignments: PP5Assignment[] = [
        { id: "a1", title: "การบ้าน", category: "homework", maxScore: 10, weight: 10 },
      ];
      const mockScores = {
        s1: { a1: 10 },
        s2: { a1: 2 },
      };

      // targetAssignmentId is undefined
      const stats = computePostLessonStatsFromGradebook(mockStudents, mockAssignments, mockScores);
      assert.strictEqual(stats.hasAssessmentData, false, "Must suspend assessment when target assignment is unspecified");
      assert.strictEqual(stats.passedCount, null, "Must NOT pick assignments[0] silently");
      assert.deepStrictEqual(stats.remedialStudents, [], "Must NOT classify students as remedial without target assignment");
    });

    it("does NOT classify unassessed students as failed or remedial", () => {
      const mockStudents = [
        { id: "s1", number: 1, name: "ด.ช. ก" },
        { id: "s2", number: 2, name: "ด.ญ. ข" },
        { id: "s3", number: 3, name: "ด.ช. ค" },
      ];
      const mockAssignments: PP5Assignment[] = [
        { id: "target-1", title: "แบบทดสอบท้ายแผน", category: "quiz", maxScore: 10, weight: 10 },
      ];
      // s1 passed (8), s2 has genuine 0 (failed), s3 is unassessed (null/undefined)
      const mockScores = {
        s1: { "target-1": 8 },
        s2: { "target-1": 0 },
        s3: {},
      };

      const stats = computePostLessonStatsFromGradebook(mockStudents, mockAssignments, mockScores, "target-1");
      assert.strictEqual(stats.hasAssessmentData, true);
      assert.strictEqual(stats.passedCount, 1, "Only s1 passed");
      assert.strictEqual(stats.failedCount, 1, "Only s2 failed with true score 0");
      assert.strictEqual(stats.passedPercent, 50.0, "Evaluated total is 2, pass rate is 50%");
      assert.strictEqual(stats.failedPercent, 50.0);
      assert.strictEqual(stats.unassessedCount, 1, "s3 is unassessed");
      assert.strictEqual(stats.remedialStudents.length, 1);
      assert.strictEqual(stats.remedialStudents[0].name, "ด.ญ. ข");
      assert.strictEqual(stats.remedialStudents[0].score, 0, "True score 0 is preserved in remedial record");
      assert.strictEqual(stats.kPassedCount, null, "K/P/A breakdown must remain suspended (null)");
    });

    it("buildOfficialDossierHtml renders honest 'ยังไม่มีข้อมูลประเมิน' and '—' when assessment data is absent", () => {
      const suspendedPostData: PostLessonComputedData = {
        totalStudents: 0,
        hasAssessmentData: false,
        passedCount: null,
        passedPercent: null,
        failedCount: null,
        failedPercent: null,
        kPassedCount: null,
        kPassedPercent: null,
        pPassedCount: null,
        pPassedPercent: null,
        aPassedCount: null,
        aPassedPercent: null,
        remedialStudents: [],
        observations: "",
        solutions: "",
        outcomes: "",
      };

      const html = buildOfficialDossierHtml({
        input: BASE_INPUT,
        plan: BASE_PLAN,
        postData: suspendedPostData,
      });

      // No fake 92% or sample names
      assert.ok(!html.includes("92%"), "Must NOT contain fake 92%");
      assert.ok(!html.includes("ด.ช. ภูริพัฒน์ อุ่นใจ"), "Must NOT contain sample student 1");
      assert.ok(!html.includes("ด.ญ. กัญญารัตน์ สว่าง"), "Must NOT contain sample student 2");
      assert.ok(!html.includes("นักเรียนทุกคนผ่านเกณฑ์การประเมินขั้นต่ำครบถ้วน"), "Must NOT claim 100% pass when unassessed");

      // Honest notices
      assert.ok(html.includes("ยังไม่มีข้อมูลประเมิน"), "Must display 'ยังไม่มีข้อมูลประเมิน' for passed metric");
      assert.ok(html.includes("ยังไม่ได้ระบุชิ้นงานประเมินในระบบ ปพ.5"), "Must display honest remedial notice");
    });
  });

  // ─── Suite 3: Authentic Teacher Text Preservation (Including '2 สัปดาห์') ───
  describe("3. Authentic Teacher Reflection Preservation", () => {
    it("preserves exact teacher reflection text including '2 สัปดาห์' when entered by teacher", () => {
      const teacherPostData: PostLessonComputedData = {
        totalStudents: 30,
        passedCount: 28,
        passedPercent: 93.3,
        failedCount: 2,
        failedPercent: 6.7,
        kPassedCount: 28,
        kPassedPercent: 93.3,
        pPassedCount: 29,
        pPassedPercent: 96.7,
        aPassedCount: 30,
        aPassedPercent: 100.0,
        remedialStudents: [],
        observations: "นักเรียน 2 คนสับสนเรื่องลำดับขั้นของผู้บริโภคอันดับที่ 1 และ 2",
        solutions: "ครูใช้บัตรคำและภาพสัตว์มาให้นักเรียนจัดเรียงแบบจับคู่",
        outcomes: "หลังการติดตามผล 2 สัปดาห์ นักเรียนทั้งสองคนสามารถระบุห่วงโซ่อาหารได้ถูกต้อง",
      };

      const html = buildOfficialDossierHtml({
        input: BASE_INPUT,
        plan: BASE_PLAN,
        postData: teacherPostData,
      });

      assert.ok(html.includes("นักเรียน 2 คนสับสนเรื่องลำดับขั้นของผู้บริโภคอันดับที่ 1 และ 2"), "Preserves teacher observations");
      assert.ok(html.includes("ครูใช้บัตรคำและภาพสัตว์มาให้นักเรียนจัดเรียงแบบจับคู่"), "Preserves teacher solutions");
      assert.ok(html.includes("หลังการติดตามผล 2 สัปดาห์ นักเรียนทั้งสองคนสามารถระบุห่วงโซ่อาหารได้ถูกต้อง"), "Must preserve exact '2 สัปดาห์' text entered by teacher");
    });
  });

  // ─── Suite 4: Security & HTML Escaping in Reflection Fields ───
  describe("4. Security & HTML Escaping in Reflection Fields", () => {
    it("escapes malicious scripts and html tags in observations, solutions, and outcomes", () => {
      const maliciousPostData: PostLessonComputedData = {
        totalStudents: 30,
        passedCount: 30,
        passedPercent: 100,
        failedCount: 0,
        failedPercent: 0,
        kPassedCount: 30,
        kPassedPercent: 100,
        pPassedCount: 30,
        pPassedPercent: 100,
        aPassedCount: 30,
        aPassedPercent: 100,
        remedialStudents: [],
        observations: 'ปัญหา: <script>alert("hack")</script> & "ยากมาก"',
        solutions: 'วิธีแก้: <img onerror="steal()"/> & เพื่อนช่วยเพื่อน <จริง>',
        outcomes: 'ผล: บรรทัดที่ 1\nบรรทัดที่ 2 <ปลอดภัย>',
      };

      const html = buildOfficialDossierHtml({
        input: BASE_INPUT,
        plan: BASE_PLAN,
        postData: maliciousPostData,
      });

      assert.ok(!html.includes('<script>alert("hack")</script>'), "Raw script tag must NOT exist");
      assert.ok(!html.includes('onerror="steal()"'), "Raw onerror must NOT exist");
      assert.ok(html.includes('&lt;script&gt;alert(&quot;hack&quot;)&lt;/script&gt;'), "Script tag must be escaped");
      assert.ok(html.includes('&amp;'), "Ampersand must be escaped");
      assert.ok(html.includes('&quot;ยากมาก&quot;'), "Quotes must be escaped");
      assert.ok(html.includes('บรรทัดที่ 1<br/>บรรทัดที่ 2 &lt;ปลอดภัย&gt;'), "Newlines must be converted to <br/>");
    });
  });

  // ─── Suite 5: Source Code Static Contract Inspection ───
  describe("5. Static Code Quality & Contract Inspection", () => {
    it("ensures OfficialDossierModal.tsx has zero setTimeout pretending AI generation", () => {
      const modalPath = path.join(process.cwd(), "src", "components", "dashboard", "OfficialDossierModal.tsx");
      const modalSource = fs.readFileSync(modalPath, "utf8");

      assert.ok(!modalSource.includes("handleGenerateAiReflection"), "Must not have handleGenerateAiReflection");
      assert.ok(!modalSource.includes("หลังจากการสอนซ่อมเสริม 2 สัปดาห์"), "Must not hardcode fake 2-week template string in modal");
      assert.ok(!modalSource.includes("นักเรียนในชั้นเรียนมีพัฒนาการตามเกณฑ์ วPA ครบทุกคน"), "Must not hardcode fake PA claim in modal");
      assert.ok(modalSource.includes("ระบบ AI ช่วยร่างสะท้อนผลหลังสอน (ปิดปรับปรุงชั่วคราว)"), "Must display honest maintenance notice");
    });

    it("ensures official-dossier-builder.ts does not contain fake 92% or sample remedial students", () => {
      const builderPath = path.join(process.cwd(), "src", "lib", "official-dossier-builder.ts");
      const builderSource = fs.readFileSync(builderPath, "utf8");

      assert.ok(!builderSource.includes("92.0"), "Must not hardcode 92.0%");
      assert.ok(!builderSource.includes("ด.ช. ภูริพัฒน์ อุ่นใจ"), "Must not hardcode sample student 1");
      assert.ok(!builderSource.includes("ด.ญ. กัญญารัตน์ สว่าง"), "Must not hardcode sample student 2");
      assert.ok(!builderSource.includes("passed * 0.98"), "Must not approximate K with passed * 0.98");
    });
  });

  // ─── Suite 6: DOC-5B2: Context Scope Key & Draft Isolation ───
  describe("6. DOC-5B2: Context Scope Key & Draft Isolation", () => {
    it("builds correct isolated scope keys for account, classroom and permanent plan ID (DOC-6)", async () => {
      const { buildDossierDraftKey, getDossierStorageKey } = await import("./dossier-draft-scope");

      const keyA1 = buildDossierDraftKey("user-1", "room-A", "plan-1");
      const keyB1 = buildDossierDraftKey("user-1", "room-B", "plan-1");
      const keyA2 = buildDossierDraftKey("user-1", "room-A", "plan-2");
      const keyOtherUser = buildDossierDraftKey("user-2", "room-A", "plan-1");

      assert.strictEqual(keyA1, "user-1::room-A::plan-1");
      assert.notStrictEqual(keyA1, keyB1, "Room A and Room B must have distinct scope keys");
      assert.notStrictEqual(keyA1, keyA2, "Plan 1 and Plan 2 must have distinct scope keys");
      assert.notStrictEqual(keyA1, keyOtherUser, "Different accounts must have distinct scope keys");

      assert.strictEqual(getDossierStorageKey("user-1", "room-A", "plan-1"), "dossier_draft_v2::user-1::room-A::plan-1");
      assert.strictEqual(getDossierStorageKey(null, "room-A", "plan-1"), null, "No verified account → no storage");
      assert.strictEqual(getDossierStorageKey("user-1", "room-A", undefined), null, "No plan id → no storage");
    });

    it("ensures OfficialDossierModal does NOT leak prev.observations across classrooms", () => {
      const modalPath = path.join(process.cwd(), "src", "components", "dashboard", "OfficialDossierModal.tsx");
      const modalSource = fs.readFileSync(modalPath, "utf8");

      assert.ok(!modalSource.includes("prev.observations && prev.observations.trim()"), "Must NOT share prev.observations across selectedClassId");
      assert.ok(modalSource.includes("buildDossierDraftKey"), "Must use buildDossierDraftKey");
      assert.ok(modalSource.includes("reflectionDrafts"), "Must manage reflectionDrafts map");
    });
  });
});
