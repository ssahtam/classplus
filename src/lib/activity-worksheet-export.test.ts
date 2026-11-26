import { describe, it } from "node:test";
import assert from "node:assert";
import {
  buildActivityWorksheetDocumentHtml,
  esc,
  type ActivityWorksheetExportOptions,
} from "./lesson-plan";
import type { TypedWorksheet } from "./thai-curriculum-brain";

describe("DOC-4C2: Activity Worksheet Word Export (.doc) Production Helper", () => {
  const BASE_OPTIONS: ActivityWorksheetExportOptions = {
    schoolName: "โรงเรียนอนุบาลสาธิตพัฒนา",
    subject: "วิทยาศาสตร์และเทคโนโลยี",
    gradeLevel: "ป.4",
    topic: "การสังเคราะห์ด้วยแสงของพืช",
    planNumber: 2,
    isTemplateDraft: false,
    isTeacherEdited: false,
  };

  const FULL_WORKSHEET: TypedWorksheet = {
    title: "ใบงานการสังเคราะห์ด้วยแสงและการทดสอบแป้ง",
    instructions: "ให้นักเรียนศึกษาการทดลองและบันทึกผลลงในช่องว่าง",
    conceptCheck: {
      question: "สารใดเป็นผลผลิตหลักจากการสังเคราะห์ด้วยแสงของพืช?",
      answerPlaceholder: "น้ำตาลกลูโคสและก๊าซออกซิเจน",
    },
    creativeTask: {
      title: "กิจกรรมวาดแผนผังปัจจัยการสังเคราะห์ด้วยแสง",
      scenario: "สมมติว่านักเรียนเป็นนักพฤกษศาสตร์รุ่นเยาว์...",
      drawingBoxPrompt: "[ วาดภาพต้นไม้ แสดงแสงแดด น้ำ คลอโรฟิลล์ และก๊าซคาร์บอนไดออกไซด์ ]",
    },
    reflectionQuestions: [
      "หากโลกนี้ไม่มีแสงแดด พืชและสิ่งมีชีวิตจะเป็นอย่างไร?",
      "เราสามารถช่วยให้พืชในชุมชนเติบโตได้อย่างไรบ้าง?",
    ],
  };

  // ─── Suite 1: Full Authentic AI Worksheet ───
  describe("1. Full Authentic Worksheet Export", () => {
    it("generates valid HTML document with correct headers, metadata, and default badge", () => {
      const html = buildActivityWorksheetDocumentHtml(FULL_WORKSHEET, BASE_OPTIONS);

      // Document structure
      assert.ok(html.includes("<!DOCTYPE html>"), "Must be HTML document");
      assert.ok(html.includes("xmlns:w='urn:schemas-microsoft-com:office:word'"), "Must have Word XML namespace");
      assert.ok(html.includes("<title>ใบงานการสังเคราะห์ด้วยแสงและการทดสอบแป้ง</title>"), "Must have correct title");

      // School and metadata
      assert.ok(html.includes("<h1>โรงเรียนอนุบาลสาธิตพัฒนา</h1>"), "Must display school name");
      assert.ok(html.includes("กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี"), "Must display subject");
      assert.ok(html.includes("ระดับชั้นป.4"), "Must display gradeLevel");
      assert.ok(html.includes('เรื่อง "การสังเคราะห์ด้วยแสงของพืช"'), "Must display topic");
      assert.ok(html.includes("ใบงานกิจกรรมประกอบแผนการจัดการเรียนรู้ที่ 2"), "Must display plan number");

      // Official Neutral Badge
      assert.ok(html.includes("📄 เอกสารใบงานกิจกรรมการเรียนรู้"), "Must have neutral official badge");

      // Parts 1, 2, and 3
      assert.ok(html.includes("ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด"), "Must render Part 1");
      assert.ok(html.includes("สารใดเป็นผลผลิตหลักจากการสังเคราะห์ด้วยแสงของพืช?"), "Must include concept question");
      assert.ok(html.includes("ตอนที่ 2: กิจกรรมวาดแผนผังปัจจัยการสังเคราะห์ด้วยแสง"), "Must render Part 2");
      assert.ok(html.includes("สมมติว่านักเรียนเป็นนักพฤกษศาสตร์รุ่นเยาว์..."), "Must include scenario");
      assert.ok(html.includes("ตอนที่ 3: คำถามสะท้อนคิดและการนำไปใช้"), "Must render Part 3");
      assert.ok(html.includes("หากโลกนี้ไม่มีแสงแดด พืชและสิ่งมีชีวิตจะเป็นอย่างไร?"), "Must include reflection question 1");
      assert.ok(html.includes("เราสามารถช่วยให้พืชในชุมชนเติบโตได้อย่างไรบ้าง?"), "Must include reflection question 2");

      // Score box and rubrics
      assert.ok(html.includes(".........</span> / 10 คะแนน"), "Must preserve blank score placeholder");
      assert.ok(html.includes("[ ] ผ่านเกณฑ์ &nbsp; [ ] ไม่ผ่านเกณฑ์"), "Must preserve blank checkboxes");
      assert.ok(html.includes("เกณฑ์การประเมินใบงาน (Rubrics)"), "Must render rubric table");
      assert.ok(html.includes("ลงชื่อครูผู้สอน .............................................................. ผู้ประเมิน"), "Must have teacher signature line");
    });
  });

  // ─── Suite 2: Teacher-Edited Worksheet ───
  describe("2. Teacher-Edited Worksheet Export", () => {
    it("renders 'ใบงานที่ครูแก้ไข' badge when isTeacherEdited is true on worksheet or options", () => {
      const editedWs: TypedWorksheet = {
        ...FULL_WORKSHEET,
        title: "ใบงานฉบับปรับปรุงโดยครูประจำวิชา",
        isTeacherEdited: true,
      };

      const html = buildActivityWorksheetDocumentHtml(editedWs, {
        ...BASE_OPTIONS,
        isTeacherEdited: true,
      });

      assert.ok(html.includes("✏️ ใบงานที่ครูแก้ไข"), "Must have teacher edited badge");
      assert.ok(!html.includes("📋 แบบร่างเทมเพลตมาตรฐาน"), "Must NOT be template draft badge");
      assert.ok(html.includes("ใบงานฉบับปรับปรุงโดยครูประจำวิชา"), "Must display teacher edited title");
    });

    it("respects isTeacherEdited property on worksheet even if options.isTeacherEdited is omitted", () => {
      const editedWs: TypedWorksheet = {
        title: "ใบงานที่แก้ไขแล้ว",
        instructions: "คำชี้แจงพิเศษ",
        isTeacherEdited: true,
      };

      const html = buildActivityWorksheetDocumentHtml(editedWs, {
        schoolName: "โรงเรียนบ้านหนองบัว",
      });

      assert.ok(html.includes("✏️ ใบงานที่ครูแก้ไข"), "Must detect isTeacherEdited from worksheet");
      assert.ok(html.includes("คำชี้แจงพิเศษ"), "Must render teacher instructions");
    });
  });

  // ─── Suite 3: Template Draft Worksheet ───
  describe("3. Template Draft Worksheet Export", () => {
    it("renders 'แบบร่างเทมเพลตมาตรฐาน' badge for draft worksheets without AI or edits", () => {
      const draftWs: TypedWorksheet = {
        title: "แบบร่างใบงานกิจกรรม",
        instructions: "คำชี้แจงแบบร่าง",
      };

      const html = buildActivityWorksheetDocumentHtml(draftWs, {
        ...BASE_OPTIONS,
        isTemplateDraft: true,
      });

      assert.ok(html.includes("📋 แบบร่างเทมเพลตมาตรฐาน (ยังไม่ได้ผ่านการเจนด้วย AI)"), "Must have template draft badge");
      assert.ok(!html.includes("✏️ ใบงานที่ครูแก้ไข"), "Must NOT be teacher edited");
    });
  });

  // ─── Suite 4: Reflection-Only & Creative-Only Worksheets ───
  describe("4. Reflection-Only and Creative-Only Worksheets", () => {
    it("renders only Part 3 for reflection-only worksheets and omits Part 1 and Part 2", () => {
      const reflectionOnlyWs: TypedWorksheet = {
        title: "ใบงานสะท้อนคิดการทดลอง",
        instructions: "ให้นักเรียนตอบคำถามสะท้อนคิด",
        reflectionQuestions: [
          "คำถามสะท้อนคิดข้อที่ 1 สำหรับนักเรียน",
          "คำถามสะท้อนคิดข้อที่ 2 สำหรับนักเรียน",
        ],
      };

      const html = buildActivityWorksheetDocumentHtml(reflectionOnlyWs, BASE_OPTIONS);

      assert.ok(html.includes("ตอนที่ 3: คำถามสะท้อนคิดและการนำไปใช้"), "Part 3 must be rendered");
      assert.ok(html.includes("คำถามสะท้อนคิดข้อที่ 1 สำหรับนักเรียน"), "Questions must be present");
      assert.ok(!html.includes("ตอนที่ 1:"), "Part 1 must NOT be rendered when conceptCheck is absent");
      assert.ok(!html.includes("ตอนที่ 2:"), "Part 2 must NOT be rendered when creativeTask is absent");
    });

    it("renders only Part 2 for creative-only worksheets and omits Part 1 and Part 3", () => {
      const creativeOnlyWs: TypedWorksheet = {
        title: "ใบงานกิจกรรมสร้างสรรค์",
        instructions: "ให้นักเรียนวาดภาพสรุปความคิด",
        creativeTask: {
          title: "ภารกิจวาดภาพสรุปความรู้",
          scenario: "จากกิจกรรมการสำรวจพืชรอบโรงเรียน...",
          drawingBoxPrompt: "[ วาดภาพส่วนประกอบของดอกไม้ ]",
        },
      };

      const html = buildActivityWorksheetDocumentHtml(creativeOnlyWs, BASE_OPTIONS);

      assert.ok(html.includes("ตอนที่ 2: ภารกิจวาดภาพสรุปความรู้"), "Part 2 must be rendered");
      assert.ok(html.includes("จากกิจกรรมการสำรวจพืชรอบโรงเรียน..."), "Scenario must be present");
      assert.ok(html.includes("[ วาดภาพส่วนประกอบของดอกไม้ ]"), "Drawing box prompt must be present");
      assert.ok(!html.includes("ตอนที่ 1:"), "Part 1 must NOT be rendered");
      assert.ok(!html.includes("ตอนที่ 3:"), "Part 3 must NOT be rendered");
    });
  });

  // ─── Suite 5: HTML Escaping & Security (XSS Prevention) ───
  describe("5. HTML Escaping and Special Characters Protection", () => {
    it("escapes malicious scripts, img onerror, tags, and quotes across all user-controlled fields", () => {
      const xssWs: TypedWorksheet = {
        title: 'ใบงาน "วิทยาศาสตร์" <script>alert("XSS")</script>',
        instructions: 'คำชี้แจง & ข้อควรระวัง: ห้ามคลิก <a href="javascript:alert(1)">ลิงก์นี้</a> หรือ <img onerror="hack()"/>',
        conceptCheck: {
          question: 'ถ้าค่า pH < 7 เรียกว่าอะไร? "กรด" & "ด่าง"',
          answerPlaceholder: '< กรด > & "pH ต่ำ"',
        },
        creativeTask: {
          title: 'กิจกรรม <วาดภาพ> & "สังเคราะห์"',
          scenario: 'สถานการณ์: นำสาร A + สาร B -> สาร C <ใหม่>\nบรรทัดที่ 2: สังเกตฟองก๊าซ',
          drawingBoxPrompt: '[ กรอบ <วาดภาพ> & บันทึกผล ]',
        },
        reflectionQuestions: [
          'ข้อ 1: ทำไมสารเคมี <อันตราย> จึงต้องระวัง? "ตอบสั้นๆ"',
          'ข้อ 2: บรรทัดที่ 1\nบรรทัดที่ 2 <ต่อมา>',
        ],
      };

      const xssOptions: ActivityWorksheetExportOptions = {
        schoolName: 'โรงเรียน <อนุบาล> & "ประถม"',
        subject: 'เคมี & ฟิสิกส์ <ม.ต้น>',
        gradeLevel: 'ป.5 <ห้อง 1>',
        topic: 'กรด-เบส & อินดิเคเตอร์ "ธรรมชาติ"',
        planNumber: 1,
      };

      const html = buildActivityWorksheetDocumentHtml(xssWs, xssOptions);

      // Verify NO raw executable tags exist
      assert.ok(!html.includes('<script>'), "Raw <script> must NOT exist");
      assert.ok(!html.includes('onerror="hack()"'), "Raw onerror must NOT exist");
      assert.ok(!html.includes('<a href='), "Raw <a href> must NOT exist");
      assert.ok(!html.includes('<วาดภาพ>'), "Raw unescaped tags must NOT exist");
      assert.ok(!html.includes('<อนุบาล>'), "Raw school name tag must NOT exist");

      // Verify correctly escaped entities
      assert.ok(html.includes("&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;"), "Must escape script tag");
      assert.ok(html.includes("&lt;img onerror=&quot;hack()&quot;/&gt;"), "Must escape img onerror");
      assert.ok(html.includes("โรงเรียน &lt;อนุบาล&gt; &amp; &quot;ประถม&quot;"), "Must escape schoolName");
      assert.ok(html.includes("เคมี &amp; ฟิสิกส์ &lt;ม.ต้น&gt;"), "Must escape subject");
      assert.ok(html.includes("ป.5 &lt;ห้อง 1&gt;"), "Must escape gradeLevel");
      assert.ok(html.includes("&quot;วิทยาศาสตร์&quot;"), "Must escape double quotes");
      assert.ok(html.includes("&amp;"), "Must escape ampersand");
      assert.ok(html.includes("ถ้าค่า pH &lt; 7"), "Must escape < comparison");

      // Verify newline conversion
      assert.ok(html.includes("บรรทัดที่ 1: สังเกตฟองก๊าซ<br/>บรรทัดที่ 2: สังเกตฟองก๊าซ") || html.includes("<br/>บรรทัดที่ 2:"), "Newlines must convert to <br/>");
    });
  });

  // ─── Suite 6: Robustness & Safe Fallbacks ───
  describe("6. Robustness and Safe Fallbacks", () => {
    it("handles null, undefined, and empty worksheet without crashing", () => {
      assert.doesNotThrow(() => {
        const html = buildActivityWorksheetDocumentHtml(undefined as any, undefined);
        assert.ok(html.includes("<!DOCTYPE html>"));
        assert.ok(!html.includes("สถานศึกษาในสังกัด"));
        assert.ok(html.includes("โรงเรียน........................................"));
      });

      assert.doesNotThrow(() => {
        const html = buildActivityWorksheetDocumentHtml({} as any, {});
        assert.ok(html.includes("<!DOCTYPE html>"));
      });
    });
  });
});
