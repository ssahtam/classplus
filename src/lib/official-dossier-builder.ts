// 📌 เครื่องยนต์สร้างเอกสารราชการ วPA & แผนการสอน 5 ขั้นตอนฉบับสมบูรณ์ (Official Dossier Builder)
// รองรับการส่งออกเป็น Microsoft Word (.doc) และ Print A4 / PDF มาตรฐานวิชาการ 2569

import { BLANK_FILL_LINE, resolvePlanAuthor, withTeacherPrefix } from "./lesson-plan-authorship";
import {
  LessonPlanContent,
  LessonPlanInput,
  cleanObjectiveText,
  getCurrentThaiDate,
  getCurrentBuddhistYear,
  getAutoSubjectCode,
  sanitizeStringList,
} from "@/lib/lesson-plan";
import { PP5Assignment, calculateTotalScore, calculateGrade } from "@/lib/export-pp5";

export interface DossierSectionOptions {
  includeCover: boolean;
  includePlan: boolean;
  includeWorksheets: boolean;
  includeRubrics: boolean;
  includePostNotes: boolean;
}

export const DEFAULT_DOSSIER_SECTIONS: DossierSectionOptions = {
  includeCover: true,
  includePlan: true,
  includeWorksheets: true,
  includeRubrics: true,
  includePostNotes: true,
};

export interface PostLessonComputedData {
  totalStudents: number;
  hasAssessmentData?: boolean;
  passedCount: number | null;
  passedPercent: number | null;
  failedCount: number | null;
  failedPercent: number | null;
  unassessedCount?: number;
  kPassedCount: number | null;
  kPassedPercent: number | null;
  pPassedCount: number | null;
  pPassedPercent: number | null;
  aPassedCount: number | null;
  aPassedPercent: number | null;
  remedialStudents: Array<{ number: number; name: string; score: number | null; maxScore: number }>;
  observations: string;
  solutions: string;
  outcomes: string;
}

function esc(str: any): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatReflectionText(text?: string): string {
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    return "ยังไม่ได้บันทึก";
  }
  return esc(text.trim()).replace(/\n/g, "<br/>");
}

/** คำนวณสถิติบันทึกหลังสอนจากข้อมูลจริงในสมุดคะแนน ปพ.5 */
export function computePostLessonStatsFromGradebook(
  students: Array<{ id: string; number: number; name: string }>,
  assignments: PP5Assignment[],
  scores: Record<string, Record<string, number | null>>,
  targetAssignmentId?: string
): PostLessonComputedData {
  const total = Array.isArray(students) ? students.length : 0;

  // 🛡️ DOC-5B1: ต้องระบุ targetAssignmentId และพบชิ้นงานจริงใน assignments
  // ห้ามเดางานแรก ห้ามใช้คะแนนสะสมต่างงานแทนโดยเงียบ
  const targetAssign = targetAssignmentId
    ? assignments.find((a) => a.id === targetAssignmentId)
    : undefined;

  if (!targetAssign || total === 0 || !scores || Object.keys(scores).length === 0) {
    return {
      totalStudents: total,
      hasAssessmentData: false,
      passedCount: null,
      passedPercent: null,
      failedCount: null,
      failedPercent: null,
      unassessedCount: total,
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
  }

  const maxScore = targetAssign.maxScore && targetAssign.maxScore > 0 ? targetAssign.maxScore : 10;
  const passThreshold = maxScore * 0.6; // เกณฑ์ผ่าน 60%

  let evaluatedCount = 0;
  let passed = 0;
  let failed = 0;
  let unassessed = 0;
  const remedial: Array<{ number: number; name: string; score: number | null; maxScore: number }> = [];

  students.forEach((st) => {
    const studentScores = scores[st.id] || {};
    const score = studentScores[targetAssign.id];

    // 🛡️ DOC-5B1: แยก "ยังไม่ประเมิน" (null/undefined) ออกจากคะแนนจริง 0 อย่างชัดเจน
    // ห้ามตีความยังไม่ประเมินเป็นคะแนน 0 หรือไม่ผ่าน
    if (typeof score === "number" && !isNaN(score)) {
      evaluatedCount++;
      if (score >= passThreshold) {
        passed++;
      } else {
        failed++;
        remedial.push({ number: st.number, name: st.name, score, maxScore });
      }
    } else {
      unassessed++;
    }
  });

  if (evaluatedCount === 0) {
    return {
      totalStudents: total,
      hasAssessmentData: false,
      passedCount: null,
      passedPercent: null,
      failedCount: null,
      failedPercent: null,
      unassessedCount: total,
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
  }

  const passedPct = Number(((passed / evaluatedCount) * 100).toFixed(1));
  const failedPct = Number(((failed / evaluatedCount) * 100).toFixed(1));

  // 🛡️ DOC-5B1: ด้าน K, P, A ใน ปพ.5 ปัจจุบันยังไม่มีเกณฑ์ย่อยแยกเฉพาะแผน
  // ระงับการประมาณผล kPassed/pPassed/aPassed ห้ามทึกทัก A ผ่าน 100% หรือ K ผ่าน 98%
  return {
    totalStudents: total,
    hasAssessmentData: true,
    passedCount: passed,
    passedPercent: passedPct,
    failedCount: failed,
    failedPercent: failedPct,
    unassessedCount: unassessed,
    kPassedCount: null,
    kPassedPercent: null,
    pPassedCount: null,
    pPassedPercent: null,
    aPassedCount: null,
    aPassedPercent: null,
    remedialStudents: remedial,
    observations: "",
    solutions: "",
    outcomes: "",
  };
}

/** ฟังก์ชันหลักในการสร้าง HTML แฟ้มเอกสารราชการ วPA & แผนการสอน 5 ขั้นตอน */
export function buildOfficialDossierHtml(options: {
  input: LessonPlanInput;
  plan: LessonPlanContent;
  sections?: DossierSectionOptions;
  postData?: PostLessonComputedData;
  schoolName?: string;
  teacherRank?: string;
  teacherOffice?: string;
}): string {
  const {
    input,
    plan,
    sections = DEFAULT_DOSSIER_SECTIONS,
    postData,
    schoolName: explicitSchoolName,
    teacherRank: explicitRank,
    teacherOffice: explicitOffice,
  } = options;
  const author = resolvePlanAuthor(input, plan);

  const inGrade = input?.gradeLevel || "ป.1";
  const inSubject = input?.subject || "วิทยาศาสตร์และเทคโนโลยี";
  const inTopic = input?.topic || plan?.worksheet?.title?.replace(/^ใบงานกิจกรรม:\s*เรื่อง\s*/, "") || "หัวข้อการเรียนรู้";
  const inUnit = input?.unit || `หน่วยการเรียนรู้เรื่อง ${inTopic}`;
  // DOC-6B: ไม่มีชื่อ/รหัสครู → เส้นให้เขียนด้วยมือ ไม่แต่งชื่อหรือรหัส
  const inTeacher = author.teacherName || BLANK_FILL_LINE;
  const teacherLine = withTeacherPrefix(inTeacher);
  const inCode = author.teacherCode || BLANK_FILL_LINE;
  // DOC-6D: โปรไฟล์ไม่มีช่องตำแหน่งทางราชการ (rankTitle เป็นระดับในระบบเกม) → เส้นให้เขียนด้วยมือ ห้ามแต่งตำแหน่ง
  const teacherRank = explicitRank?.trim() || BLANK_FILL_LINE;
  // เขตพื้นที่/สังกัดจากข้อมูลผู้จัดทำที่บันทึกกับแผน ไม่มี → เส้นเขียนมือ / ไม่แสดง (ห้ามใช้ค่าตายตัว)
  const teacherOffice = explicitOffice?.trim() || author.educationalServiceArea || BLANK_FILL_LINE;
  const inSubCode = input?.subjectCode || plan?.subjectCode || getAutoSubjectCode(inSubject, inGrade);
  const inDate = input?.teachingDate || plan?.teachingDate || getCurrentThaiDate();
  const inDuration = input?.teachingDuration || plan?.teachingDuration || (input?.timeLabel || `1 คาบ (50 นาที)`);
  const inSem = input?.semester || plan?.semester || "1";
  const inYear = input?.academicYear || plan?.academicYear || getCurrentBuddhistYear();
  const inPlanNum = input?.planNumber || plan?.planNumber || 1;

  // DOC-6C: โรงเรียนตามที่ครูกรอกในแผน (ค่าเดียวกับหน้าแผนและไฟล์แผน) ไม่มี → เส้นให้เขียนด้วยมือ
  const schoolName = explicitSchoolName?.trim() || author.schoolName || BLANK_FILL_LINE;
  // ครูมักกรอก "โรงเรียน…" มาแล้ว — ไม่เติมคำนำหน้าซ้ำ
  const schoolLine = schoolName.startsWith("โรงเรียน") ? schoolName : `โรงเรียน${schoolName}`;
  // DOC-6C (ตรรกะเดียวกับ DOC-3B2): สมรรถนะ/คุณลักษณะจากแผนจริงตามจำนวนและลำดับ ไม่ติ๊กชุดตายตัว
  const competenciesList = sanitizeStringList(plan?.competencies);
  const characteristicsList = sanitizeStringList(plan?.characteristics);
  const safeObjectives = plan?.objectives || { k: "", p: "", a: "" };
  const safePost = postData || computePostLessonStatsFromGradebook([], [], {});

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8"/>
<title>แฟ้มเอกสารราชการ วPA และแผนการจัดการเรียนรู้ที่ ${inPlanNum} ${esc(inTopic)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page {
    size: A4 portrait;
    margin: 2cm 2cm 2cm 2.5cm;
    mso-page-orientation: portrait;
  }
  body {
    font-family: "TH Sarabun New", "TH Sarabun PSK", "Sarabun", "Angsana New", CordiaUPC, sans-serif;
    font-size: 16pt;
    line-height: 1.35;
    color: #000;
    background: #fff;
    margin: 0;
    padding: 0;
  }
  .page {
    width: 100%;
    page-break-after: always;
    break-after: page;
    position: relative;
    box-sizing: border-box;
    padding: 0;
  }
  .page:last-child {
    page-break-after: avoid;
    break-after: avoid;
  }
  .page-num {
    text-align: right;
    font-size: 13pt;
    color: #444;
    margin-bottom: 6pt;
  }
  
  /* COVER STYLING */
  .cover-container {
    text-align: center;
    padding: 30pt 20pt 20pt;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 24cm;
  }
  .emblem {
    width: 80px;
    height: auto;
    margin: 0 auto 16pt;
    display: block;
  }
  .cover-title-main {
    font-size: 24pt;
    font-weight: bold;
    margin: 0 0 6pt 0;
    line-height: 1.25;
    color: #0f172a;
  }
  .cover-title-sub {
    font-size: 19pt;
    font-weight: bold;
    margin: 0 0 20pt 0;
    color: #1e3a8a;
  }
  .cover-box {
    border: 2px solid #0f172a;
    border-radius: 4px;
    padding: 14pt 18pt;
    margin: 16pt auto;
    max-width: 90%;
    text-align: center;
    background: #f8fafc;
  }
  .cover-box p {
    font-size: 17pt;
    margin: 4pt 0;
  }
  .cover-footer {
    margin-top: 40pt;
    font-size: 16pt;
    line-height: 1.5;
  }

  /* HEADINGS & TEXT */
  h1.title {
    font-size: 18pt;
    font-weight: bold;
    text-align: center;
    margin: 0 0 10pt 0;
  }
  h2.sec-heading {
    font-size: 16.5pt;
    font-weight: bold;
    margin: 12pt 0 4pt 0;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 2pt;
  }
  h3.sub-heading {
    font-size: 16pt;
    font-weight: bold;
    margin: 8pt 0 2pt 0;
  }
  p {
    margin: 0 0 6pt 0;
    text-align: justify;
    text-justify: inter-cluster;
  }
  .indent {
    text-indent: 1.5cm;
  }

  /* TABLES */
  table.meta-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12pt;
    border: 1.5px solid #000;
  }
  table.meta-table td {
    border: 1px solid #000;
    padding: 5pt 8pt;
    font-size: 15pt;
    vertical-align: top;
  }
  table.content-table {
    width: 100%;
    border-collapse: collapse;
    margin: 8pt 0 12pt 0;
  }
  table.content-table th, table.content-table td {
    border: 1px solid #000;
    padding: 5pt 7pt;
    font-size: 14pt;
    vertical-align: top;
  }
  table.content-table th {
    background-color: #f1f5f9;
    text-align: center;
    font-weight: bold;
  }

  /* POST LESSON SPECIFIC */
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8pt;
    margin: 10pt 0 14pt;
  }
  .stat-card {
    border: 1px solid #94a3b8;
    padding: 6pt;
    text-align: center;
    background: #f8fafc;
  }
  .stat-card-title {
    font-size: 13pt;
    font-weight: bold;
    color: #475569;
  }
  .stat-card-num {
    font-size: 18pt;
    font-weight: bold;
    color: #0f172a;
  }

  /* SIGNATURE BLOCKS */
  .sign-grid {
    width: 100%;
    margin-top: 24pt;
    border-collapse: collapse;
  }
  .sign-grid td {
    border: 1px solid #e2e8f0;
    text-align: center;
    font-size: 14pt;
    padding: 10pt;
    vertical-align: top;
    background: #ffffff;
  }
  .dots {
    border-bottom: 1px dotted #333;
    display: inline-block;
    min-width: 150px;
    height: 14pt;
    margin-top: 25pt;
  }

  @media print {
    body { margin: 0; background: #fff; }
    .page { page-break-after: always !important; break-after: page !important; }
    .page:last-child { page-break-after: avoid !important; break-after: avoid !important; }
  }
</style>
</head>
<body>

${
  sections.includeCover
    ? `
<!-- ══════════════════════════════════════════════════
     COVER PAGE: หน้าปกราชการ วPA & แผนการสอน
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="cover-container">
    <div>
      <div style="font-size: 40pt; text-align: center; margin-bottom: 10pt;">🏛️</div>
      <div class="cover-title-main">แผนการจัดการเรียนรู้เชิงรุก (Active Learning)</div>
      <div class="cover-title-sub">และเอกสารประกอบการประเมินผลการพัฒนางานตามข้อตกลง (วPA)</div>
      
      <div class="cover-box">
        <p><b>กลุ่มสาระการเรียนรู้:</b> ${esc(inSubject)}</p>
        <p><b>รายวิชา:</b> ${esc(inSubject)} (รหัสวิชา ${esc(inSubCode)})</p>
        <p><b>หน่วยการเรียนรู้:</b> ${esc(inUnit)}</p>
        <p><b>แผนการจัดการเรียนรู้ที่ ${inPlanNum}:</b> เรื่อง ${esc(inTopic)}</p>
        <p><b>ระดับชั้น:</b> ${esc(inGrade)} &nbsp;|&nbsp; <b>ภาคเรียนที่:</b> ${esc(inSem)} &nbsp;|&nbsp; <b>ปีการศึกษา:</b> ${esc(inYear)}</p>
        <p><b>เวลาที่ใช้จัดการเรียนรู้:</b> ${esc(inDuration)}</p>
      </div>
    </div>

    <div class="cover-footer">
      <p style="font-size: 18pt; font-weight: bold; margin: 4pt 0;">
        จัดทำโดย<br/>
        ${esc(teacherLine)}
      </p>
      <p style="margin: 2pt 0;">ตำแหน่ง ${esc(teacherRank)} &nbsp;|&nbsp; รหัสประจำตัวครู ${esc(inCode)}</p>
      <p style="margin: 2pt 0; font-weight: bold;">${esc(schoolLine)}</p>
      <p style="margin: 2pt 0; color: #475569;">${esc(teacherOffice)}</p>
      ${author.affiliation ? `<p style="margin: 2pt 0; color: #475569;">${esc(author.affiliation)}</p>` : ""}
    </div>
  </div>
</div>
`
    : ""
}

${
  sections.includePlan
    ? `
<!-- ══════════════════════════════════════════════════
     SECTION: แผนการจัดการเรียนรู้ 5 ขั้นตอน (10 องค์ประกอบ)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">แผนการจัดการเรียนรู้ (10 องค์ประกอบมาตรฐาน)</div>
  <h1 class="title">แผนการจัดการเรียนรู้ที่ ${inPlanNum}</h1>

  <table class="meta-table">
    <tr>
      <td style="width: 50%;">
        <b>กลุ่มสาระการเรียนรู้</b> ${esc(inSubject)}<br/>
        <b>รหัสวิชา</b> ${esc(inSubCode)} <b>รายวิชา</b> ${esc(inSubject)}<br/>
        <b>หน่วยการเรียนรู้</b> ${esc(inUnit)}<br/>
        <b>วันที่สอน:</b> ${esc(inDate)}
      </td>
      <td style="width: 50%;">
        <b>แผนการจัดการเรียนรู้ที่ ${inPlanNum}</b><br/>
        <b>เรื่อง</b> ${esc(inTopic)}<br/>
        <b>ระดับชั้น</b> ${esc(inGrade)} <b>ภาคเรียนที่</b> ${esc(inSem)} <b>ปีการศึกษา</b> ${esc(inYear)}<br/>
        <b>เวลาที่ใช้สอน</b> ${esc(inDuration)}
      </td>
    </tr>
    <tr>
      <td colspan="2" style="text-align: center;">
        <b>ชื่อผู้สอน</b> ${esc(teacherLine)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <b>ตำแหน่ง</b> ${esc(teacherRank)}
      </td>
    </tr>
  </table>

  <h2 class="sec-heading">1. มาตรฐานการเรียนรู้ / ตัวชี้วัด</h2>
  <p>${esc(plan?.standards || input?.standards?.join(", ") || "-")}</p>

  <h2 class="sec-heading">2. สาระสำคัญ / ความคิดรวบยอด</h2>
  <p class="indent">${esc(plan?.keyConcept || "-")}</p>

  <h2 class="sec-heading">3. สาระการเรียนรู้</h2>
  <p>${esc(plan?.learningContent || plan?.content || "-")}</p>

  <h2 class="sec-heading">4. จุดประสงค์การเรียนรู้ (K-P-A)</h2>
  <div style="margin-left: 14pt;">
    <p><b>4.1 ด้านความรู้ (Knowledge - K) :</b> ${esc(cleanObjectiveText(safeObjectives.k))}</p>
    <p><b>4.2 ด้านทักษะ/กระบวนการ (Process - P) :</b> ${esc(cleanObjectiveText(safeObjectives.p))}</p>
    <p><b>4.3 ด้านเจตคติ (Attitude - A) :</b> ${esc(cleanObjectiveText(safeObjectives.a))}</p>
  </div>
</div>

<div class="page">
  <div class="page-num">แผนการจัดการเรียนรู้ (ต่อ)</div>

  <h2 class="sec-heading">5. สมรรถนะสำคัญของผู้เรียน</h2>
  <div style="margin-left: 14pt;">
    ${competenciesList.length > 0
      ? competenciesList.map((comp) => `<p style="margin: 2pt 0;">${esc(comp)}</p>`).join("")
      : "<p style=\"margin: 2pt 0;\">ยังไม่ได้ระบุ</p>"}
  </div>

  <h2 class="sec-heading">6. คุณลักษณะอันพึงประสงค์</h2>
  <div style="margin-left: 14pt;">
    ${characteristicsList.length > 0
      ? characteristicsList.map((ch) => `<p style="margin: 2pt 0;">${esc(ch)}</p>`).join("")
      : "<p style=\"margin: 2pt 0;\">ยังไม่ได้ระบุ</p>"}
  </div>

  <h2 class="sec-heading">7. กิจกรรมการเรียนรู้ (รูปแบบ: ${esc(plan?.pedagogyTitle || input?.pedagogy || "Active Learning 5 ขั้นตอน")})</h2>
  
  <h3 class="sub-heading">ขั้นที่ 1: ขั้นนำเข้าสู่บทเรียน (กระตุ้นความสนใจ)</h3>
  <div style="margin-left: 14pt;">
    ${(plan?.introSteps || [
      { stepNumber: 1, description: "ครูกล่าวทักทายนักเรียนและเปิดคลิปวิดีโอ/คำถามกระตุ้นความอยากรู้เกี่ยวกับเรื่องบทเรียน" },
      { stepNumber: 2, description: "นักเรียนร่วมกันแสดงความคิดเห็นและเชื่อมโยงประสบการณ์เดิมสู่เนื้อหาใหม่" },
    ])
      .map((s) => `<p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>`)
      .join("")}
  </div>

  <h3 class="sub-heading">ขั้นที่ 2-4: ขั้นจัดกิจกรรมการเรียนรู้เชิงรุก (Active Learning)</h3>
  <div style="margin-left: 14pt;">
    ${(plan?.instructionSteps || [
      { stepNumber: 1, description: "นักเรียนแบ่งกลุ่มกลุ่มละ 4-5 คน ร่วมกันศึกษาและลงมือปฏิบัติกิจกรรมตามใบงาน" },
      { stepNumber: 2, description: "ครูเดินสังเกตการทำกิจกรรม ให้คำแนะนำแบบรายกลุ่ม และกระตุ้นการแลกเปลี่ยนเรียนรู้" },
      { stepNumber: 3, description: "ตัวแทนกลุ่มออกมานำเสนอผลงานและนวัตกรรมที่ได้จากการคิดวิเคราะห์หน้าชั้นเรียน" },
    ])
      .map((s) => `<p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>`)
      .join("")}
  </div>

  <h3 class="sub-heading">ขั้นที่ 5: ขั้นสรุปและประเมินผล</h3>
  <div style="margin-left: 14pt;">
    ${(plan?.conclusionSteps || [
      { stepNumber: 1, description: "ครูและนักเรียนร่วมกันสรุปองค์ความรู้สำคัญและเชื่อมโยงสู่การนำไปใช้จริง" },
      { stepNumber: 2, description: "นักเรียนทำแบบประเมินตนเองและส่งใบงานกิจกรรมท้ายคาบ" },
    ])
      .map((s) => `<p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>`)
      .join("")}
  </div>

  <h2 class="sec-heading">8. สื่อและแหล่งการเรียนรู้</h2>
  <ul style="margin: 2pt 0 6pt 24pt;">
    ${(plan?.media || ["ใบงานกิจกรรมการเรียนรู้", "สไลด์นำเสนอ / คลิปวิดีโอตัวอย่าง", "ใบความรู้ประจำกลุ่ม"]).map((m) => `<li>${esc(m)}</li>`).join("")}
  </ul>

  <h2 class="sec-heading">9. การวัดและประเมินผลการเรียนรู้ (5 คอลัมน์)</h2>
  <table class="content-table">
    <thead>
      <tr>
        <th style="width: 25%;">จุดประสงค์ (K-P-A)</th>
        <th style="width: 25%;">ภาระงาน / ชิ้นงาน</th>
        <th style="width: 17%;">วิธีการวัด</th>
        <th style="width: 17%;">เครื่องมือวัด</th>
        <th style="width: 16%;">เกณฑ์การประเมิน</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><b>ด้านความรู้ (K)</b></td>
        <td>ใบงานกิจกรรม / ตอบคำถาม</td>
        <td>ตรวจใบงาน / สังเกต</td>
        <td>แบบประเมินใบงาน</td>
        <td>ผ่านเกณฑ์ร้อยละ 60 ขึ้นไป</td>
      </tr>
      <tr>
        <td><b>ด้านทักษะกระบวนการ (P)</b></td>
        <td>การปฏิบัติกิจกรรมกลุ่ม</td>
        <td>สังเกตพฤติกรรมการทำงาน</td>
        <td>แบบสังเกตกระบวนการ</td>
        <td>ระดับคุณภาพ 2 (พอใช้) ขึ้นไป</td>
      </tr>
      <tr>
        <td><b>ด้านเจตคติ (A)</b></td>
        <td>การมีส่วนร่วมและมีวินัย</td>
        <td>สังเกตพฤติกรรม</td>
        <td>แบบประเมินคุณลักษณะ</td>
        <td>ระดับคุณภาพ 2 (พอใช้) ขึ้นไป</td>
      </tr>
    </tbody>
  </table>
</div>
`
    : ""
}

${
  sections.includeWorksheets
    ? `
<!-- ══════════════════════════════════════════════════
     SECTION: ใบงานกิจกรรม & เฉลยแนวคำตอบ
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">ใบงานกิจกรรมการเรียนรู้</div>
  
  <div style="border: 2px solid #0f172a; padding: 12pt; border-radius: 4px;">
    <div style="text-align: center; margin-bottom: 12pt;">
      <h2 style="margin: 0; font-size: 18pt; font-weight: bold;">ใบงานกิจกรรม: เรื่อง ${esc(inTopic)}</h2>
      <p style="margin: 2pt 0 0; font-size: 14pt;">กลุ่มสาระการเรียนรู้ ${esc(inSubject)} ชั้น ${esc(inGrade)}</p>
    </div>

    <div style="border-top: 1px dashed #94a3b8; border-bottom: 1px dashed #94a3b8; padding: 6pt 0; margin-bottom: 10pt; font-size: 14pt; display: flex; justify-content: space-between;">
      <span>ชื่อ-สกุล ............................................................................................</span>
      <span>เลขที่ .......... ชั้น ............</span>
      <span>คะแนนเต็ม ${plan?.worksheet?.questions?.length ? plan.worksheet.questions.length * 2 : 10} คะแนน</span>
    </div>

    <p><b>คำชี้แจง:</b> ${esc(plan?.worksheet?.description || "ให้นักเรียนอ่านโจทย์และเขียนคำตอบที่ถูกต้องลงในช่องว่างที่กำหนดให้สมบูรณ์")}</p>

    <div style="margin-top: 12pt;">
      ${(plan?.worksheet?.questions || [
        { id: 1, question: `จงอธิบายความหมายและองค์ประกอบสำคัญของ ${inTopic}`, choices: [] },
        { id: 2, question: `ยกตัวอย่างการนำความรู้เรื่อง ${inTopic} ไปใช้ประโยชน์ในชีวิตประจำวันมาอย่างน้อย 2 ข้อ`, choices: [] },
        { id: 3, question: `หากพบปัญหาเกี่ยวกับเรื่องนี้ นักเรียนมีแนวทางแก้ไขและประยุกต์ใช้นวัตกรรมอย่างไร`, choices: [] },
      ])
        .map(
          (q, idx) => `
        <div style="margin-bottom: 16pt;">
          <p><b>ข้อที่ ${idx + 1}.</b> ${esc(q.question)}</p>
          <div style="min-height: 40pt; border-bottom: 1px dotted #94a3b8; margin: 4pt 0 8pt;"></div>
          <div style="min-height: 20pt; border-bottom: 1px dotted #94a3b8; margin: 4pt 0 8pt;"></div>
        </div>
      `
        )
        .join("")}
    </div>
  </div>
</div>

<div class="page">
  <div class="page-num">ภาคผนวก: เฉลยแนวคำตอบใบงาน</div>
  <h2 class="sec-heading">เฉลยแนวคำตอบและเกณฑ์การให้คะแนน (สำหรับครูผู้สอน)</h2>
  
  <div style="margin-top: 10pt;">
    ${(plan?.worksheet?.questions || [
      { id: 1, question: `จงอธิบายความหมายและองค์ประกอบสำคัญของ ${inTopic}`, correctAnswer: `อธิบายได้ตรงประเด็นตามนิยามและระบุองค์ประกอบสำคัญได้ครบถ้วนอย่างน้อย 2 ส่วน` },
      { id: 2, question: `ยกตัวอย่างการนำความรู้เรื่อง ${inTopic} ไปใช้ประโยชน์ในชีวิตประจำวัน`, correctAnswer: `ยกตัวอย่างได้สมเหตุสมผล สอดคล้องกับบริบทชีวิตจริงของนักเรียน 2 ตัวอย่าง` },
      { id: 3, question: `แนวทางแก้ไขและประยุกต์ใช้นวัตกรรม`, correctAnswer: `เสนอแนวทางที่เป็นรูปธรรม มีความคิดริเริ่มสร้างสรรค์ และแก้ปัญหาได้อย่างเป็นระบบ` },
    ])
      .map(
        (q, idx) => `
      <div style="margin-bottom: 12pt; border-left: 3px solid #10b981; padding-left: 10pt;">
        <p><b>ข้อที่ ${idx + 1}:</b> ${esc(q.question)}</p>
        <p style="color: #047857; margin-top: 2pt;"><b>แนวคำตอบ:</b> ${esc(q.correctAnswer || "คำตอบควรครอบคลุมสาระสำคัญและมีการวิเคราะห์ตามตัวชี้วัด")}</p>
      </div>
    `
      )
      .join("")}
  </div>
</div>
`
    : ""
}

${
  sections.includeRubrics
    ? `
<!-- ══════════════════════════════════════════════════
     SECTION: เกณฑ์การประเมินรูบริกส์ วPA (4 ระดับ)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">เกณฑ์การประเมินตามมาตรฐาน วPA</div>
  <h1 class="title">เกณฑ์การประเมินผลรูบริกส์ (Rubric Assessment Scales)</h1>
  <p>เกณฑ์การให้คะแนนตามระดับคุณภาพ 4 ระดับ (เกณฑ์มาตรฐาน วPA และเกณฑ์ประเมินวิชาการ)</p>

  <table class="content-table">
    <thead>
      <tr>
        <th style="width: 20%;">รายการประเมิน</th>
        <th style="width: 20%;">ดีเยี่ยม (4)</th>
        <th style="width: 20%;">ดี (3)</th>
        <th style="width: 20%;">พอใช้ (2)</th>
        <th style="width: 20%;">ปรับปรุง (1)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><b>1. ด้านความรู้ (K)</b><br/>ความรู้ความเข้าใจในเนื้อหา</td>
        <td>ตอบคำถามและอธิบายหลักการได้ถูกต้องครบถ้วน ชัดเจน และเชื่อมโยงได้</td>
        <td>อธิบายหลักการได้ถูกต้องเป็นส่วนใหญ่ สื่อสารเข้าใจได้ดี</td>
        <td>อธิบายหลักการได้บางส่วน มีข้อผิดพลาดเล็กน้อย</td>
        <td>ไม่สามารถอธิบายได้ หรือมีความเข้าใจที่คลาดเคลื่อนเป็นส่วนมาก</td>
      </tr>
      <tr>
        <td><b>2. ด้านทักษะ (P)</b><br/>การลงมือปฏิบัติและกระบวนการกลุ่ม</td>
        <td>วางแผนและปฏิบัติกิจกรรมเป็นขั้นตอน ร่วมมือทำงานกลุ่มอย่างยอดเยี่ยม</td>
        <td>ปฏิบัติกิจกรรมได้ครบถ้วน มีส่วนร่วมในการทำงานกลุ่มได้ดี</td>
        <td>ปฏิบัติกิจกรรมได้แต่ต้องมีครูคอยแนะนำเป็นระยะ</td>
        <td>ไม่ให้ความร่วมมือในการทำงานกลุ่ม หรือทำกิจกรรมไม่เสร็จตามเวลา</td>
      </tr>
      <tr>
        <td><b>3. ด้านเจตคติ (A)</b><br/>คุณลักษณะและวินัยในการเรียนรู้</td>
        <td>ตั้งใจ ใฝ่เรียนรู้ มีวินัยสูง และช่วยเหลือเพื่อนร่วมชั้นอย่างสม่ำเสมอ</td>
        <td>มีความตั้งใจและรับผิดชอบต่องานที่ได้รับมอบหมายอย่างดี</td>
        <td>รับผิดชอบงานแต่ยังต้องมีการกระตุ้นเตือนในบางครั้ง</td>
        <td>ขาดความกระตือรือร้นและไม่ส่งงานตามกำหนด</td>
      </tr>
      <tr>
        <td><b>4. สมรรถนะสำคัญ</b><br/>การคิดแก้ปัญหาและการสื่อสาร</td>
        <td>แสดงความคิดริเริ่มสร้างสรรค์ สื่อสารนำเสนอได้อย่างมั่นใจและชัดเจน</td>
        <td>แก้ปัญหาได้ตามกระบวนการ สื่อสารได้เข้าใจง่าย</td>
        <td>แก้ปัญหาเบื้องต้นได้ นำเสนอผลงานได้พอใช้</td>
        <td>ยังไม่สามารถแก้ปัญหาได้ตามเป้าหมายของกิจกรรม</td>
      </tr>
    </tbody>
  </table>

  <div style="margin-top: 14pt; border: 1px solid #94a3b8; padding: 8pt 12pt; background: #f8fafc;">
    <p style="margin: 0;"><b>เกณฑ์การตัดสินระดับคุณภาพ:</b></p>
    <p style="margin: 2pt 0 0; font-size: 14pt;">
      คะแนน 14 - 16 = ดีเยี่ยม (4) &nbsp;|&nbsp;
      คะแนน 11 - 13 = ดี (3) &nbsp;|&nbsp;
      คะแนน 8 - 10 = พอใช้ (2) (เกณฑ์ผ่านขั้นต่ำ) &nbsp;|&nbsp;
      คะแนน 1 - 7 = ปรับปรุง (1)
    </p>
  </div>
</div>
`
    : ""
}

${
  sections.includePostNotes
    ? `
<!-- ══════════════════════════════════════════════════
     SECTION: บันทึกหลังการจัดการเรียนรู้ (Post-Lesson Report)
     ดึงคะแนนจริงจาก ปพ.5 พร้อมสรุปผลสัมฤทธิ์ วPA
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">บันทึกผลหลังการจัดการเรียนรู้ (วPA)</div>
  <h1 class="title">บันทึกผลหลังการจัดการเรียนรู้</h1>
  <p style="text-align: center; color: #475569; margin-top: -6pt; margin-bottom: 12pt;">
    (เอกสารประกอบการประเมินผลสัมฤทธิ์ตามข้อตกลง วPA ตามเกณฑ์มาตรฐาน)
  </p>

  <h2 class="sec-heading">1. ผลการจัดการเรียนรู้ตามจุดประสงค์ (K-P-A)</h2>
  <div class="stat-grid">
    <div class="stat-card">
      <div class="stat-card-title">จำนวนนักเรียนทั้งหมด</div>
      <div class="stat-card-num">${
        safePost.totalStudents > 0
          ? `${safePost.totalStudents} <span style="font-size: 14pt; font-weight: normal;">คน</span>`
          : `<span style="font-size: 14pt; font-weight: normal; color: #64748b;">—</span>`
      }</div>
    </div>
    <div class="stat-card" style="border-color: #10b981; background: #ecfdf5;">
      <div class="stat-card-title" style="color: #047857;">ผ่านเกณฑ์การประเมิน</div>
      <div class="stat-card-num" style="color: #065f46;">${
        safePost.passedCount !== null && safePost.passedPercent !== null
          ? `${safePost.passedCount} <span style="font-size: 14pt; font-weight: normal;">คน (${safePost.passedPercent}%)</span>`
          : `<span style="font-size: 14pt; font-weight: normal; color: #64748b;">ยังไม่มีข้อมูลประเมิน</span>`
      }</div>
    </div>
    <div class="stat-card" style="border-color: #f43f5e; background: #fff1f2;">
      <div class="stat-card-title" style="color: #b91c1c;">ไม่ผ่านเกณฑ์ / ต้องสอนเสริม</div>
      <div class="stat-card-num" style="color: #9f1239;">${
        safePost.failedCount !== null && safePost.failedPercent !== null
          ? `${safePost.failedCount} <span style="font-size: 14pt; font-weight: normal;">คน (${safePost.failedPercent}%)</span>`
          : `<span style="font-size: 14pt; font-weight: normal; color: #64748b;">—</span>`
      }</div>
    </div>
  </div>

  <table class="content-table">
    <thead>
      <tr>
        <th>ด้านการประเมิน</th>
        <th>จำนวนที่ผ่าน (คน)</th>
        <th>ร้อยละที่ผ่าน (%)</th>
        <th>จำนวนที่ไม่ผ่าน (คน)</th>
        <th>ร้อยละที่ไม่ผ่าน (%)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><b>ด้านความรู้ (Knowledge - K)</b></td>
        <td style="text-align: center;">${safePost.kPassedCount !== null ? safePost.kPassedCount : "—"}</td>
        <td style="text-align: center;">${safePost.kPassedPercent !== null ? `${safePost.kPassedPercent}%` : "—"}</td>
        <td style="text-align: center;">${
          safePost.kPassedCount !== null && safePost.totalStudents > 0
            ? safePost.totalStudents - safePost.kPassedCount
            : "—"
        }</td>
        <td style="text-align: center;">${
          safePost.kPassedPercent !== null
            ? `${(100 - safePost.kPassedPercent).toFixed(1)}%`
            : "—"
        }</td>
      </tr>
      <tr>
        <td><b>ด้านทักษะกระบวนการ (Process - P)</b></td>
        <td style="text-align: center;">${safePost.pPassedCount !== null ? safePost.pPassedCount : "—"}</td>
        <td style="text-align: center;">${safePost.pPassedPercent !== null ? `${safePost.pPassedPercent}%` : "—"}</td>
        <td style="text-align: center;">${
          safePost.pPassedCount !== null && safePost.totalStudents > 0
            ? safePost.totalStudents - safePost.pPassedCount
            : "—"
        }</td>
        <td style="text-align: center;">${
          safePost.pPassedPercent !== null
            ? `${(100 - safePost.pPassedPercent).toFixed(1)}%`
            : "—"
        }</td>
      </tr>
      <tr>
        <td><b>ด้านเจตคติ (Attitude - A)</b></td>
        <td style="text-align: center;">${safePost.aPassedCount !== null ? safePost.aPassedCount : "—"}</td>
        <td style="text-align: center;">${safePost.aPassedPercent !== null ? `${safePost.aPassedPercent}%` : "—"}</td>
        <td style="text-align: center;">${
          safePost.aPassedCount !== null && safePost.totalStudents > 0
            ? safePost.totalStudents - safePost.aPassedCount
            : "—"
        }</td>
        <td style="text-align: center;">${
          safePost.aPassedPercent !== null
            ? `${(100 - safePost.aPassedPercent).toFixed(1)}%`
            : "—"
        }</td>
      </tr>
    </tbody>
  </table>

  ${
    safePost.hasAssessmentData && safePost.remedialStudents.length > 0
      ? `
    <h3 class="sub-heading" style="color: #b91c1c;">รายชื่อนักเรียนที่ต้องได้รับการสอนซ่อมเสริม:</h3>
    <ul style="margin: 2pt 0 8pt 20pt; font-size: 14pt;">
      ${safePost.remedialStudents
        .map(
          (s) =>
            `<li>เลขที่ ${s.number} <b>${esc(s.name)}</b> (คะแนนที่ได้ ${s.score !== null ? s.score : "-"} / ${s.maxScore})</li>`
        )
        .join("")}
    </ul>
  `
      : safePost.hasAssessmentData
      ? `<p style="color: #047857; font-weight: bold;">✓ นักเรียนทุกคนผ่านเกณฑ์การประเมินขั้นต่ำครบถ้วน</p>`
      : `<p style="color: #64748b; font-style: italic;">(ยังไม่มีข้อมูลประเมินผลการเรียนรู้ หรือยังไม่ได้ระบุชิ้นงานประเมินในระบบ ปพ.5)</p>`
  }

  <h2 class="sec-heading">2. ปัญหาและอุปสรรคที่พบในการจัดการเรียนรู้</h2>
  <p class="indent">${formatReflectionText(safePost.observations)}</p>

  <h2 class="sec-heading">3. ข้อเสนอแนะและแนวทางแก้ไข (การพัฒนาและนวัตกรรม)</h2>
  <p class="indent">${formatReflectionText(safePost.solutions)}</p>

  <h2 class="sec-heading">4. ผลการแก้ปัญหาและการพัฒนา</h2>
  <p class="indent">${formatReflectionText(safePost.outcomes)}</p>

  <h2 class="sec-heading">5. แนวทางการพัฒนาต่อเนื่องและเสนอแผนการจัดการเรียนรู้ลำดับต่อไป (แผนที่ ${Number(inPlanNum || 1) + 1})</h2>
  <p class="indent">นำผลการประเมินจุดประสงค์ K-P-A จากแผนการจัดการเรียนรู้ที่ ${inPlanNum} เรื่อง "${esc(inTopic)}" ไปออกแบบขั้นนำเข้าสู่บทเรียนและปรับระดับความท้าทายของใบงานกิจกรรมในแผนการจัดการเรียนรู้ที่ ${Number(inPlanNum || 1) + 1} ประจำ${esc(inUnit)} ให้สอดคล้องกับพัฒนาการของผู้เรียนรายบุคคลอย่างต่อเนื่อง</p>

  <!-- ตารางลงนามเสนอตรวจตามลำดับขั้น (5 ระดับ) -->
  <table class="sign-grid">
    <tr>
      <td style="width: 33.3%;">
        <b>1. ลงชื่อครูผู้สอน / ผู้เสนอแผน</b><br/>
        <div class="dots"></div><br/>
        (${esc(teacherLine)})<br/>
        ตำแหน่ง ${esc(teacherRank)}<br/>
        วันที่ ...... / ...... / ..........
      </td>
      <td style="width: 33.3%;">
        <b>2. ความเห็นครูพี่เลี้ยง / หัวหน้ากลุ่มสาระฯ</b><br/>
        <p style="font-size: 12pt; text-align: left; margin: 4pt 0;">
          [ &nbsp; ] แผนและผลการสอนมีความสมบูรณ์<br/>
          [ &nbsp; ] เห็นควรเสนอใช้แผนลำดับที่ ${Number(inPlanNum || 1) + 1} ต่อไป
        </p>
        <div class="dots"></div><br/>
        (......................................................)<br/>
        ครูพี่เลี้ยง / หัวหน้ากลุ่มสาระการเรียนรู้<br/>
        วันที่ ...... / ...... / ..........
      </td>
      <td style="width: 33.3%;">
        <b>3. ความเห็นฝ่ายวิชาการ / ผู้บริหารสถานศึกษา</b><br/>
        <p style="font-size: 12pt; text-align: left; margin: 4pt 0;">
          [ &nbsp; ] อนุมัติให้ใช้แผนและดำเนินการสอนแผนต่อไปได้<br/>
          [ &nbsp; ] มีการสะท้อนผลตามเกณฑ์ วPA ครบถ้วน
        </p>
        <div class="dots"></div><br/>
        (......................................................)<br/>
        ผู้อำนวยการ${esc(schoolLine)}<br/>
        วันที่ ...... / ...... / ..........
      </td>
    </tr>
  </table>
</div>
`
    : ""
}

</body>
</html>`;
}
