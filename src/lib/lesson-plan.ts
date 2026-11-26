import { htmlText } from "./report-text";
import { BLANK_FILL_LINE, resolvePlanAuthor, resolvePlanSchoolName } from "./lesson-plan-authorship";
import {
  buildTeacherDirectives,
  collectTeacherRequests,
  formatTeacherDirectives,
  resolveLessonPlanHours,
  resolveLessonPlanTimeLabel,
} from "./lesson-plan-directives";
// 📌 หน้าที่: Logic กลางของระบบ AI สร้างแผนการจัดการเรียนรู้ (ชนิดข้อมูล, Prompt, แผนสำรอง, ส่งออกเอกสาร)

export const GRADE_LEVELS = [
  "อ.1", "อ.2", "อ.3",
  "ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6",
  "ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6",
] as const;

export function formatGradeLevelLabel(g: string): string {
  if (g.startsWith("อ.")) return `อนุบาลปีที่ ${g.replace("อ.", "")} (${g})`;
  if (g.startsWith("ป.")) return `ประถมศึกษาปีที่ ${g.replace("ป.", "")} (${g})`;
  if (g.startsWith("ม.")) return `มัธยมศึกษาปีที่ ${g.replace("ม.", "")} (${g})`;
  return g;
}

export const SUBJECTS = [
  "วิทยาศาสตร์และเทคโนโลยี",
  "ภาษาไทย",
  "คณิตศาสตร์",
  "ภาษาต่างประเทศ (ภาษาอังกฤษ)",
  "สังคมศึกษา ศาสนา และวัฒนธรรม",
  "ประวัติศาสตร์",
  "สุขศึกษาและพลศึกษา",
  "ศิลปะ",
  "การงานอาชีพ",
  "วิทยาการคำนวณ",
  "ปฐมวัย (บูรณาการพัฒนาการ 4 ด้าน)",
  "แนะแนว / กิจกรรมพัฒนาผู้เรียน",
] as const;

export const PEDAGOGIES = [
  "Active Learning",
  "5E (สืบเสาะหาความรู้)",
  "GPAS 5 Steps (กระบวนการคิดขั้นสูง)",
  "PBL (โครงงานเป็นฐาน)",
  "STEM / STEAM Education",
  "BBL (Brain-Based Learning)",
  "HighScope (วางแผน-ปฏิบัติ-ทบทวน)",
  "CLT / 2W3P (การสอนภาษาเพื่อการสื่อสาร)",
  "CIPPA Model (สร้างความรู้ 7 ขั้น)",
  "Flipped Classroom (ห้องเรียนกลับด้าน)",
  "Gamification",
  "เน้นสมรรถนะ (Backward Design)",
] as const;

export interface LessonPlanInput {
  title: string;
  gradeLevel: string;
  subject: string;
  unit: string;
  topic: string;
  hours: number;
  timeLabel?: string;
  // Master Template Meta Variables
  planNumber?: number;
  subjectCode?: string;
  teachingDate?: string;
  teachingDuration?: string;
  semester?: string;
  academicYear?: string;
  teacherName?: string;
  teacherCode?: string;
  schoolName?: string;
  /** DOC-6D: เขตพื้นที่/สังกัดของผู้จัดทำ บันทึกกับแผนตอนเริ่มแผนใหม่ (แผนเก่าไม่มี = ไม่ทราบ) */
  educationalServiceArea?: string;
  affiliation?: string;
  // Card 2: Standards & Indicators
  standards: string[];
  indicators: string[];
  // Card 3: Objectives & Classroom vision
  manualObjectives: boolean;
  objectiveK: string;
  objectiveP: string;
  objectiveA: string;
  classroomVision: string;
  // Card 4: Pedagogy
  pedagogy: string;
  // Card 5: Competencies & Characteristics
  competencies: string[];
  characteristics: string[];
  // Card 6: Classroom context, integration, 21st century skills
  classroomContext: string;
  integrationSubject: string;
  skills21: string[];
  // Tuning & Extra Details
  directionTags: string[];
  extraDetails: string;
  customRequest?: string;
  // Legacy / fallback
  pedagogies: string[];
  focus: string;
}

export interface ActivityStep {
  phase: string;
  minutes: number;
  detail: string;
}

export interface MasterStepDetail {
  stepNumber: number;
  description: string;
  subBullets?: string[];
}

export interface MasterTeachingSteps {
  approach: string;
  intro: {
    title: string;
    steps: string[];
    questions?: string[];
  };
  instruction: {
    title: string;
    steps: string[];
  };
  conclusion: {
    title: string;
    steps: string[];
  };
}

export interface MasterAssessmentRow {
  aspect: string;
  task: string;
  method: string;
  tool: string;
  criteria: string;
}

export interface WorksheetScoreBox {
  sheetName: string;
  totalScore: number;
  scoreRanges: { range: string; meaning: string }[];
  aspectTitle: string;
  passNote: string;
}

export interface AssessmentRow {
  aspect: string;
  method: string;
  tool: string;
  criteria: string;
}

export interface RubricRow {
  criterion: string;
  level4: string;
  level3: string;
  level2: string;
  level1: string;
}

export interface MasterRubricRow {
  aspect: string;
  level4: string;
  level3: string;
  level2: string;
  level1: string;
}

export interface MasterScoreScale {
  title: string;
  ranges: { level: string; scoreRange: string }[];
}

export interface MasterPostNotes {
  mentorFeedback: string;
  totalStudents: string;
  passedCount: string;
  passedPercent: string;
  failedCount: string;
  failedPercent: string;
  issues: { cause: string; solution: string }[];
  kpaSummary: {
    kPassed: string;
    kPassedPercent: string;
    kFailed: string;
    kFailedPercent: string;
    pPassed: string;
    pPassedPercent: string;
    pFailed: string;
    pFailedPercent: string;
    aPassed: string;
    aPassedPercent: string;
    aFailed: string;
    aFailedPercent: string;
    compPassed: string;
    compPassedPercent: string;
    compFailed: string;
    compFailedPercent: string;
    charPassed: string;
    charPassedPercent: string;
    charFailed: string;
    charFailedPercent: string;
  };
  observationsAndProblems: string;
  suggestionsAndSolutions: string;
  improvementsAfterFix: string;
}

export interface WorksheetQuestion {
  id: number;
  question: string;
  type: "choice" | "written";
  choices?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface WorksheetContent {
  title: string;
  description: string;
  questions: WorksheetQuestion[];
}

export interface LessonPlanContent {
  // Master Meta
  planNumber: number;
  subjectCode: string;
  teachingDate: string;
  teachingDuration: string;
  semester: string;
  academicYear: string;
  teacherName: string;
  teacherCode: string;
  schoolName?: string;

  // 10 Master Sections
  standards: string;
  keyConcept: string;
  learningContent: string;
  content?: string;
  learningBullets?: { text: string; subItems?: string[] }[];
  objectives: { k: string; p: string; a: string };
  competencies: string[];
  characteristics: string[];
  pedagogyTitle: string;
  introSteps: MasterStepDetail[];
  instructionSteps: MasterStepDetail[];
  conclusionSteps: MasterStepDetail[];
  masterTeachingSteps?: MasterTeachingSteps;
  activities: ActivityStep[];
  media: string[];
  studentTasks: string[];
  assessmentTable: MasterAssessmentRow[];
  assessment: AssessmentRow[];
  worksheetScoreBoxes: WorksheetScoreBox[];
  rubric: RubricRow[];
  masterRubricTable: MasterRubricRow[];
  scoreBreakdowns: MasterScoreScale[];
  passingCriteria: { individual: string; group: string };
  postNotes: MasterPostNotes;
  worksheet?: WorksheetContent;
  activityWorksheet?: import("./thai-curriculum-brain").ActivityWorksheetContent;
  exam?: import("./thai-curriculum-brain").ExamContent;
}

export type PlanSource = "gemini" | "openai" | "pollinations" | "imported" | "template";

/** DOC-6: เส้นทาง AI ที่สร้างแผนนี้จริง (บันทึกเพื่อเปิดกลับแล้วแสดงตรงกับที่ใช้จริง) */
export interface PlanGenerationMeta {
  provider: string;
  model: string;
  requestedProvider?: string;
  providerFallback?: boolean;
  generatedAt: string;
}

export interface SavedLessonPlan {
  id: string;
  status: "draft" | "done";
  input: LessonPlanInput;
  plan?: LessonPlanContent;
  activityWorksheet?: import("./thai-curriculum-brain").ActivityWorksheetContent;
  exam?: import("./thai-curriculum-brain").ExamContent;
  source?: PlanSource;
  generatedBy?: PlanGenerationMeta;
  updatedAt: string;
  /** SYSTEM-7: คัดลอกจากข้อมูลเก่าในเครื่องที่ไม่ทราบเจ้าของ (เนื้อหา/ที่มาเดิมคงไว้ ไม่ใช่การสร้างใหม่ของ AI) */
  legacyImport?: { source: "legacy-unowned-import"; importedAt: string; originalId: string; note: string };
}

export const EMPTY_INPUT: LessonPlanInput = {
  title: "",
  gradeLevel: "",
  subject: "",
  unit: "",
  topic: "",
  hours: 1,
  timeLabel: "",
  planNumber: 1,
  subjectCode: "",
  teachingDate: "",
  teachingDuration: "",
  semester: "1",
  academicYear: "",
  teacherName: "",
  teacherCode: "",
  schoolName: "",
  standards: [],
  indicators: [],
  manualObjectives: false,
  objectiveK: "",
  objectiveP: "",
  objectiveA: "",
  classroomVision: "",
  pedagogy: "",
  competencies: [],
  characteristics: [],
  classroomContext: "",
  integrationSubject: "",
  skills21: [],
  directionTags: [],
  extraDetails: "",
  customRequest: "",
  pedagogies: [],
  focus: "",
};

export interface PresetTopic {
  tag: string;
  gradeLevel: string;
  subject: string;
  unit: string;
  topic: string;
  title: string;
  hours: number;
  pedagogies: string[];
  focus: string;
}

export const PRESET_TOPICS: PresetTopic[] = [];

/* ───────────────────── Auto-fill Helpers (รหัสวิชา & วันที่) ───────────────────── */

const SUBJECT_PREFIX: Record<string, string> = {
  "วิทยาศาสตร์และเทคโนโลยี": "ว",
  "ภาษาไทย": "ท",
  "คณิตศาสตร์": "ค",
  "สังคมศึกษา ศาสนา และวัฒนธรรม": "ส",
  "ประวัติศาสตร์": "ส",
  "สุขศึกษาและพลศึกษา": "พ",
  "ศิลปะ": "ศ",
  "การงานอาชีพ": "ง",
  "ภาษาต่างประเทศ (ภาษาอังกฤษ)": "ต",
  "วิทยาการคำนวณ": "ว",
  "ปฐมวัย (บูรณาการพัฒนาการ 4 ด้าน)": "ปว",
  "แนะแนว / กิจกรรมพัฒนาผู้เรียน": "ก",
};

const SUBJECT_CODE: Record<string, string> = {
  "วิทยาศาสตร์และเทคโนโลยี": "ว 1.1",
  "ภาษาไทย": "ท 1.1",
  "คณิตศาสตร์": "ค 1.1",
  "สังคมศึกษา ศาสนา และวัฒนธรรม": "ส 2.1",
  "ประวัติศาสตร์": "ส 4.1",
  "สุขศึกษาและพลศึกษา": "พ 1.1",
  "ศิลปะ": "ศ 1.1",
  "การงานอาชีพ": "ง 1.1",
  "ภาษาต่างประเทศ (ภาษาอังกฤษ)": "ต 1.1",
  "วิทยาการคำนวณ": "ว 4.2",
  "ปฐมวัย (บูรณาการพัฒนาการ 4 ด้าน)": "มฐ.ปฐมวัย 1-12",
  "แนะแนว / กิจกรรมพัฒนาผู้เรียน": "กพ 1.1",
};

const SUBJECT_STD_DESC: Record<string, string> = {
  "วิทยาศาสตร์และเทคโนโลยี": "เข้าใจธรรมชาติและกระบวนการทางวิทยาศาสตร์ ความสัมพันธ์ของสิ่งมีชีวิตและสิ่งแวดล้อม การสำรวจตรวจสอบและการแก้ปัญหาอย่างเป็นระบบ",
  "ภาษาไทย": "ใช้กระบวนการอ่าน การเขียน การฟัง การดู และการพูด เพื่อสื่อสารความรู้ ความคิด และนำไปใช้ในชีวิตประจำวันได้อย่างมีประสิทธิภาพ",
  "คณิตศาสตร์": "เข้าใจแนวคิดทางคณิตศาสตร์ การคิดคำนวณ การแก้โจทย์ปัญหา และการให้เหตุผลทางคณิตศาสตร์เพื่อประยุกต์ใช้ในชีวิตจริง",
  "สังคมศึกษา ศาสนา และวัฒนธรรม": "เข้าใจการอยู่ร่วมกันในสังคม การปฏิบัติตนเป็นพลเมืองดี และการอนุรักษ์วัฒนธรรมไทย",
  "ประวัติศาสตร์": "เข้าใจพัฒนาการของมนุษยชาติจากอดีตสู่ปัจจุบัน วิเคราะห์เหตุการณ์สำคัญทางประวัติศาสตร์อย่างมีวิจารณญาณ",
  "สุขศึกษาและพลศึกษา": "เข้าใจการดูแลรักษาสุขภาพ การเจริญเติบโต และการเคลื่อนไหวร่างกายอย่างปลอดภัย",
  "ศิลปะ": "ริเริ่มสร้างสรรค์งานทัศนศิลป์ ดนตรี และนาฏศิลป์ เห็นคุณค่าของงานศิลปะในชีวิตประจำวัน",
  "การงานอาชีพ": "เข้าใจการทำงานอย่างมีกระบวนการ มีทักษะการดำรงชีวิตและทำงานร่วมกับผู้อื่นได้อย่างสร้างสรรค์",
  "ภาษาต่างประเทศ (ภาษาอังกฤษ)": "เข้าใจและใช้ภาษาต่างประเทศในการสื่อสารแลกเปลี่ยนข้อมูลและความคิดเห็นในสถานการณ์ต่าง ๆ",
  "วิทยาการคำนวณ": "ใช้แนวคิดเชิงคำนวณในการแก้ปัญหาอย่างเป็นขั้นตอนและสร้างสรรค์นวัตกรรมเทคโนโลยี",
  "ปฐมวัย (บูรณาการพัฒนาการ 4 ด้าน)": "ส่งเสริมพัฒนาการเด็กปฐมวัยครบทั้ง 4 ด้าน (ร่างกาย อารมณ์-จิตใจ สังคม และสติปัญญา) ผ่านการเล่นและการลงมือปฏิบัติอย่างมีความสุขตามหลักสูตรการศึกษาปฐมวัย",
  "แนะแนว / กิจกรรมพัฒนาผู้เรียน": "ส่งเสริมให้ผู้เรียนรู้จักและเข้าใจตนเอง ค้นพบความถนัด มีทักษะชีวิต ทักษะการตัดสินใจแก้ปัญหา และมีจิตอาสาทำประโยชน์เพื่อส่วนรวม",
};

export function getAutoSubjectCode(subject: string, gradeLevel: string): string {
  const prefix = SUBJECT_PREFIX[subject] || "ว";
  if (gradeLevel.startsWith("อ.")) {
    const kNum = Number(gradeLevel.replace("อ.", "")) || 1;
    return `ปว0${kNum}101`;
  }
  const match = gradeLevel.match(/(ป|ม)\.(\d+)/);
  if (!match) return `${prefix}11101`;
  const levelType = match[1];
  const gradeNum = Number(match[2]) || 1;
  if (levelType === "ป") {
    return `${prefix}1${gradeNum}101`;
  }
  const secDigit = gradeNum <= 3 ? 2 : 3;
  const subGrade = gradeNum <= 3 ? gradeNum : gradeNum - 3;
  return `${prefix}${secDigit}${subGrade}101`;
}

export interface UnitSequenceStep {
  planNumber: number;
  topicTitle: string;
  focusObjective: string;
  recommendedPedagogy: string;
  connectionNote: string;
}

/**
 * สร้างผังลำดับแผนการจัดการเรียนรู้ต่อเนื่องประจำหน่วย (Unit Sequence Roadmap: แผนที่ 1 -> N -> N+1)
 * เพื่อให้ครูเห็นลำดับก่อน-หลัง และสามารถกดสร้าง/เสนอแผนลำดับต่อไปได้อย่างต่อเนื่อง 100%
 */
export function getUnitSequenceRoadmap(
  topic: string,
  subject: string,
  gradeLevel: string,
  currentPlanNumber = 1
): UnitSequenceStep[] {
  const cleanBase = (topic || "บทเรียน")
    .replace(/^(?:ขั้น|ตอนที่|บทที่|แผนที่)\s*\d+\s*[:\-]?\s*/i, "")
    .replace(/\s*\((?:ขั้น|ตอนที่|คาบที่|ส่วนที่)[^)]+\)\s*$/i, "")
    .trim() || "บทเรียน";

  const isLanguage = subject.includes("ภาษา") || subject.includes("อังกฤษ");
  const isMath = subject.includes("คณิต");
  const isScience = subject.includes("วิทย์") || subject.includes("วิทยาศาสตร์") || subject.includes("คำนวณ");
  const isEarlyChildhood = gradeLevel.startsWith("อ.") || subject.includes("ปฐมวัย");

  const maxPlans = Math.max(5, currentPlanNumber + 1);
  const steps: UnitSequenceStep[] = [];

  for (let num = 1; num <= maxPlans; num++) {
    if (num === currentPlanNumber) {
      steps.push({
        planNumber: num,
        topicTitle: topic || cleanBase,
        focusObjective: `เข้าใจหลักการสำคัญและปฏิบัติกิจกรรมเรื่อง "${topic || cleanBase}" ได้ตามตัวชี้วัดชั้น ${gradeLevel}`,
        recommendedPedagogy: isEarlyChildhood
          ? "HighScope (วางแผน-ปฏิบัติ-ทบทวน)"
          : isScience
          ? "5E (สืบเสาะหาความรู้)"
          : isLanguage
          ? "CLT / 2W3P (การสอนภาษาเพื่อการสื่อสาร)"
          : "Active Learning",
        connectionNote: num === 1
          ? "แผนเริ่มต้นของหน่วยการเรียนรู้ ปูพื้นฐานความรู้และกระตุ้นความสนใจ"
          : `เชื่อมต่อจากแผนการจัดการเรียนรู้ที่ ${num - 1} และปูทางสู่แผนการจัดการเรียนรู้ที่ ${num + 1}`,
      });
      continue;
    }

    if (num === 1) {
      steps.push({
        planNumber: 1,
        topicTitle: `ความรู้พื้นฐาน ความหมาย และองค์ประกอบของ${cleanBase}`,
        focusObjective: `อธิบายความหมาย ลักษณะเด่น และจำแนกองค์ประกอบพื้นฐานของ${cleanBase}ได้`,
        recommendedPedagogy: isEarlyChildhood ? "HighScope (วางแผน-ปฏิบัติ-ทบทวน)" : "Active Learning",
        connectionNote: "ปูพื้นฐานมโนทัศน์หลักและเชื่อมโยงประสบการณ์เดิมของผู้เรียนก่อนเข้าสู่ขั้นสำรวจเชิงลึก",
      });
    } else if (num === 2) {
      steps.push({
        planNumber: 2,
        topicTitle: isLanguage
          ? `การอ่าน เขียน สะกดคำ และจำแนกตัวอย่างเรื่อง ${cleanBase}`
          : isMath
          ? `หลักการคิดคำนวณและแสดงวิธีทำเรื่อง ${cleanBase}`
          : `การสำรวจ จำแนก และวิเคราะห์ความสัมพันธ์ของ${cleanBase}`,
        focusObjective: `จำแนก วิเคราะห์ และฝึกทักษะปฏิบัติเกี่ยวกับ${cleanBase}ได้อย่างถูกต้องคล่องแคล่ว`,
        recommendedPedagogy: isScience
          ? "5E (สืบเสาะหาความรู้)"
          : isLanguage
          ? "CLT / 2W3P (การสอนภาษาเพื่อการสื่อสาร)"
          : "GPAS 5 Steps (กระบวนการคิดขั้นสูง)",
        connectionNote: `ต่อยอดความรู้พื้นฐานจากแผนที่ 1 สู่การฝึกวิเคราะห์และลงมือปฏิบัติด้วยตนเอง`,
      });
    } else if (num === 3) {
      steps.push({
        planNumber: 3,
        topicTitle: isMath
          ? `การแก้โจทย์ปัญหาและสถานการณ์จำลองเรื่อง ${cleanBase}`
          : isLanguage
          ? `การแต่งประโยคและการสื่อสารสร้างสรรค์เรื่อง ${cleanBase}`
          : `การทดลอง ปฏิบัติการกลุ่ม และแก้ปัญหาเรื่อง ${cleanBase}`,
        focusObjective: `ทำงานกลุ่มร่วมมือรวมพลัง แก้ปัญหา และปฏิบัติกิจกรรมเชิงรุกเรื่อง ${cleanBase}`,
        recommendedPedagogy: isMath || isScience ? "PBL (โครงงานเป็นฐาน)" : "Gamification",
        connectionNote: `นำทักษะจากแผนที่ 2 มาฝึกแก้โจทย์และทำกิจกรรมกลุ่มเชิงลึกในสถานการณ์ที่ท้าทายขึ้น`,
      });
    } else if (num === 4) {
      steps.push({
        planNumber: 4,
        topicTitle: `การประยุกต์ใช้และสร้างสรรค์ชิ้นงานนวัตกรรมเรื่อง ${cleanBase}`,
        focusObjective: `ออกแบบและสร้างสรรค์ชิ้นงาน/โครงงานบูรณาการความรู้เรื่อง ${cleanBase} สู่ชีวิตประจำวัน`,
        recommendedPedagogy: isScience ? "STEM / STEAM Education" : "เน้นสมรรถนะ (Backward Design)",
        connectionNote: `สังเคราะห์ความรู้จากแผนที่ 1–3 เพื่อสร้างชิ้นงานรวบยอดประจำหน่วยการเรียนรู้`,
      });
    } else {
      steps.push({
        planNumber: num,
        topicTitle: num === 5
          ? `การนำเสนอผลงาน สรุปองค์ความรู้รวบยอด และประเมินผลเรื่อง ${cleanBase}`
          : `การขยายผลและพัฒนาต่อยอดองค์ความรู้เรื่อง ${cleanBase} (ระยะที่ ${num - 4})`,
        focusObjective: `นำเสนอผลงาน สะท้อนคิด (Reflection) และผ่านเกณฑ์การประเมินรวบยอดเรื่อง ${cleanBase}`,
        recommendedPedagogy: "GPAS 5 Steps (กระบวนการคิดขั้นสูง)",
        connectionNote: `สรุปรวบยอดผลการเรียนรู้จากแผนที่ 1–${num - 1} เพื่อวัดผลสัมฤทธิ์และเสนอรายงานผลหลังสอน`,
      });
    }
  }

  return steps;
}

/**
 * สร้างขั้นตอนการจัดการเรียนรู้ (ขั้นนำ ขั้นสอน ขั้นสรุป) ที่ตรงตามทฤษฎีการสอนทั้ง 12 รูปแบบ 100%
 * พร้อมเชื่อมโยงแผนก่อนหน้า (กรณี planNumber > 1) และปูทางสู่แผนลำดับต่อไป (แผนที่ N+1)
 */
export function buildPedagogyStructuredSteps(
  pedagogy: string,
  topic: string,
  subject: string,
  gradeLevel: string,
  unit: string,
  customReq = "",
  planNumber = 1
): {
  pedagogyTitle: string;
  introSteps: MasterStepDetail[];
  instructionSteps: MasterStepDetail[];
  conclusionSteps: MasterStepDetail[];
} {
  const pLower = (pedagogy || "").toLowerCase();
  const prevConnectBullet =
    planNumber > 1
      ? `• ครูทบทวนสาระสำคัญจากแผนการจัดการเรียนรู้ที่ ${planNumber - 1} ในหน่วย "${unit}" แล้วตั้งคำถามเชื่อมโยงเข้าสู่เรื่อง "${topic}" (แผนที่ ${planNumber})`
      : `• ครูทักทายนักเรียนและกระตุ้นความสนใจด้วยสื่อภาพ/สถานการณ์จริงใกล้ตัวเกี่ยวกับเรื่อง "${topic}" สำหรับระดับชั้น${gradeLevel}`;
  const nextPreviewBullet = `• ครูชี้แจงแนวทางการนำความรู้เรื่อง "${topic}" ไปเตรียมพร้อมต่อยอดในแผนการจัดการเรียนรู้ลำดับที่ ${planNumber + 1} ถัดไป`;

  // 1. รูปแบบ 5E (Inquiry-Based Learning 5 ขั้นตอน)
  if (pLower.includes("5e") || pLower.includes("สืบเสาะ")) {
    return {
      pedagogyTitle: `กระบวนการสืบเสาะหาความรู้ 5 ขั้นตอน (5E Inquiry-Based Learning)${customReq ? ` ร่วมกับ ${customReq}` : ""}`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นสร้างความสนใจ (Engagement)`,
          subBullets: [
            prevConnectBullet,
            `• ครูนำเสนอสถานการณ์ชวนสงสัยหรือสื่อของจริงเกี่ยวกับ "${topic}" แล้วตั้งคำถามกระตุ้นคิด: "นักเรียนสังเกตเห็นอะไร และคิดว่าสิ่งนี้เกิดขึ้นหรือมีหลักการอย่างไร?"`,
            `• นักเรียนร่วมกันแสดงความคิดเห็นและตั้งสมมติฐานเบื้องต้นก่อนเข้าสู่การสำรวจค้นหา`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นสำรวจและค้นหา (Exploration)`,
          subBullets: [
            `• ครูแบ่งนักเรียนเป็นกลุ่มคละความสามารถ (4–5 คน) เพื่อสำรวจ สังเกต และสืบค้นข้อมูลเรื่อง "${topic}"${customReq ? ` โดยเน้นกิจกรรม "${customReq}"` : ""}`,
            `• นักเรียนแต่ละกลุ่มลงมือปฏิบัติการสำรวจ รวบรวมข้อมูล และบันทึกผลที่ค้นพบลงในแบบบันทึกกิจกรรม`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ขั้นอธิบายและลงข้อสรุป (Explanation)`,
          subBullets: [
            `• ตัวแทนแต่ละกลุ่มออกมานำเสนอข้อมูลและข้อค้นพบเกี่ยวกับ "${topic}" หน้าชั้นเรียน`,
            `• ครูและนักเรียนร่วมกันอภิปรายเชื่อมโยงผลการสำรวจเข้ากับหลักวิชาการในรายวิชา${subject} จนได้ข้อสรุปที่ถูกต้องชัดเจน`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ขั้นขยายความรู้ (Elaboration)`,
          subBullets: [
            `• ครูยกสถานการณ์ใหม่หรือโจทย์ท้าทายเกี่ยวกับ "${topic}" ให้นักเรียนนำความรู้ที่เพิ่งสรุปไปประยุกต์ใช้แก้ปัญหา`,
            `• นักเรียนทำใบงานกิจกรรมการเรียนรู้เรื่อง "${topic}" เพื่อเชื่อมโยงความรู้สู่การนำไปใช้ในชีวิตจริง`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 ขั้นประเมินผล (Evaluation)`,
          subBullets: [
            `• นักเรียนและครูร่วมกันตรวจสอบความถูกต้องของใบงานและสรุปผังมโนทัศน์ (Concept Map) เรื่อง "${topic}"`,
            `• นักเรียนทำแบบทดสอบวัดความเข้าใจและสะท้อนคิดสิ่งที่ได้เรียนรู้ (Self-Reflection)`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 2. รูปแบบ GPAS 5 Steps
  if (pLower.includes("gpas")) {
    return {
      pedagogyTitle: `กระบวนการคิดขั้นสูงเชิงระบบ GPAS 5 Steps${customReq ? ` ร่วมกับ ${customReq}` : ""}`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นสังเกต รวบรวมข้อมูล (Gathering)`,
          subBullets: [
            prevConnectBullet,
            `• นักเรียนสังเกตสื่อ ตัวอย่างจริง และแหล่งเรียนรู้ที่ครูจัดเตรียมไว้เกี่ยวกับเรื่อง "${topic}"`,
            `• นักเรียนตั้งประเด็นคำถามและรวบรวมข้อมูลสำคัญของเรื่อง "${topic}" จากการสังเกตและการสืบค้น`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นคิดวิเคราะห์และสรุปความรู้ (Processing)`,
          subBullets: [
            `• นักเรียนนำข้อมูลที่ได้จากขั้น Gathering มาจำแนก เปรียบเทียบ วิเคราะห์ความสัมพันธ์เรื่อง "${topic}" ร่วมกับกลุ่ม`,
            `• นักเรียนสรุปแก่นความรู้สำคัญในรูปแบบผังกราฟิก (Graphic Organizer / Mind Mapping)`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ขั้นปฏิบัติและสรุปความรู้หลังการปฏิบัติ (Applying and Constructing the Knowledge: Applying 1)`,
          subBullets: [
            `• นักเรียนนำองค์ความรู้ที่วิเคราะห์ได้มาลงมือปฏิบัติกิจกรรมสร้างชิ้นงานและทำใบงานเรื่อง "${topic}"${customReq ? ` (${customReq})` : ""}`,
            `• นักเรียนตรวจสอบความถูกต้องของผลงานและสรุปองค์ความรู้ด้วยภาษาของตนเองหลังลงมือปฏิบัติจริง`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ขั้นสื่อสารและนำเสนอ (Applying the Communication Skill: Applying 2)`,
          subBullets: [
            `• นักเรียนออกมานำเสนอผลงานและแลกเปลี่ยนเรียนรู้หน้าชั้นเรียน (หรือจัดกิจกรรม Gallery Walk)`,
            `• เพื่อนและครูร่วมกันชื่นชม ให้ข้อเสนอแนะเชิงสร้างสรรค์ และเติมเต็มเนื้อหาเรื่อง "${topic}"`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 ขั้นประเมินเพื่อเพิ่มคุณค่าบริการสังคมและจิตสาธารณะ (Self-Regulating)`,
          subBullets: [
            `• นักเรียนประเมินตนเองและสะท้อนคิดคุณค่าของการนำความรู้เรื่อง "${topic}" ไปใช้ประโยชน์ต่อตนเอง ครอบครัว และชุมชน`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 3. รูปแบบ PBL (Problem-Based / Project-Based Learning)
  if (pLower.includes("pbl") || pLower.includes("โครงงาน") || pLower.includes("ปัญหาเป็นฐาน")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้โดยใช้ปัญหา/โครงงานเป็นฐาน (PBL: Problem & Project-Based Learning)${customReq ? ` (${customReq})` : ""}`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นกำหนดปัญหาและสร้างแรงจูงใจ (Define the Problem)`,
          subBullets: [
            prevConnectBullet,
            `• ครูนำเสนอสถานการณ์ปัญหาในชีวิตจริงที่เกี่ยวข้องกับเรื่อง "${topic}" เพื่อท้าทายความคิดของนักเรียนชั้น${gradeLevel}`,
            `• นักเรียนร่วมกันระบุประเด็นปัญหาและสิ่งที่ต้องการหาคำตอบจากสถานการณ์ดังกล่าว`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นทำความเข้าใจปัญหาและวางแผนสืบค้น (Understand & Plan)`,
          subBullets: [
            `• นักเรียนแบ่งกลุ่มระดมสมองวิเคราะห์สาเหตุของปัญหาและเชื่อมโยงกับหลักความรู้เรื่อง "${topic}"`,
            `• สมาชิกกลุ่มแบ่งหน้าที่และวางแผนขั้นตอนการค้นคว้าหรือการสร้างชิ้นงานแก้ปัญหา`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ขั้นดำเนินการศึกษาค้นคว้าและลงมือปฏิบัติ (Research & Action)`,
          subBullets: [
            `• นักเรียนศึกษาหลักการเรื่อง "${topic}" จากสื่อที่ครูจัดให้ และลงมือปฏิบัติกิจกรรมแก้ปัญหา${customReq ? ` โดยเน้น "${customReq}"` : ""}`,
            `• ครูทำหน้าที่เป็นโค้ช (Facilitator) เดินให้คำปรึกษาและตั้งคำถามชี้แนะแต่ละกลุ่มอย่างใกล้ชิด`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ขั้นสังเคราะห์ความรู้และจัดทำผลงาน (Synthesize & Create)`,
          subBullets: [
            `• นักเรียนรวบรวมผลการปฏิบัติมาสรุปเป็นแนวทางแก้ไขปัญหาและจัดทำชิ้นงาน/ใบงานเรื่อง "${topic}" ให้สมบูรณ์`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 ขั้นนำเสนอและประเมินผลลัพธ์ (Present & Evaluate)`,
          subBullets: [
            `• แต่ละกลุ่มนำเสนอวิธีการแก้ปัญหาและชิ้นงานเรื่อง "${topic}" พร้อมรับฟังข้อเสนอแนะจากเพื่อนและครู`,
            `• ครูสรุปรวบยอดหลักวิชาการและชื่นชมกระบวนการทำงานร่วมกันของนักเรียน`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 4. รูปแบบ STEM / STEAM Education (Engineering Design Process)
  if (pLower.includes("stem") || pLower.includes("steam") || pLower.includes("สะเต็ม")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้บูรณาการสะเต็มศึกษา (STEM / STEAM Education - Engineering Design Process)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ระบุปัญหาในชีวิตจริง (Problem Identification)`,
          subBullets: [
            prevConnectBullet,
            `• ครูนำเสนอโจทย์สถานการณ์ท้าทายที่ต้องใช้ความรู้เรื่อง "${topic}" มาออกแบบแนวทางแก้ไขหรือสร้างชิ้นงาน`,
            `• นักเรียนร่วมกันวิเคราะห์เงื่อนไขและข้อจำกัดของภารกิจ STEM/STEAM ในคาบเรียนนี้`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 รวบรวมข้อมูลและแนวคิดที่เกี่ยวข้อง (Related Information Search)`,
          subBullets: [
            `• ครูและนักเรียนร่วมกันศึกษาหลักการเรื่อง "${topic}" (บูรณาการวิทยาศาสตร์ คณิตศาสตร์ เทคโนโลยี และศิลปะการออกแบบ)`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ออกแบบวิธีการแก้ปัญหาและวางแผน (Solution Design & Planning)`,
          subBullets: [
            `• นักเรียนแต่ละกลุ่มร่างแบบชิ้นงาน/แผนผังแนวคิดเรื่อง "${topic}" ลงในใบงาน${customReq ? ` (${customReq})` : ""}`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ดำเนินการสร้าง ทดสอบ และปรับปรุงแก้ไข (Development, Testing & Improvement)`,
          subBullets: [
            `• นักเรียนลงมือสร้างชิ้นงานหรือแก้โจทย์ตามแบบที่วางไว้ พร้อมทดสอบความถูกต้องและปรับปรุงให้ดียิ่งขึ้น`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 นำเสนอผลงานและสะท้อนคิด (Presentation & Evaluation)`,
          subBullets: [
            `• นักเรียนนำเสนอผลงานและอธิบายหลักการของ "${topic}" ที่นำมาใช้ในการออกแบบ`,
            `• ครูและนักเรียนร่วมกันสรุปองค์ความรู้และประเมินผลตามเกณฑ์รูบริกส์`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 5. รูปแบบ HighScope (ปฐมวัย Plan-Do-Review)
  if (pLower.includes("highscope") || pLower.includes("วางแผน-ปฏิบัติ-ทบทวน") || gradeLevel.startsWith("อ.")) {
    return {
      pedagogyTitle: `การจัดประสบการณ์การเรียนรู้แบบ HighScope (วางแผน - ปฏิบัติ - ทบทวน : Plan-Do-Review)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นวางแผน (Plan) — กิจกรรมเคลื่อนไหวและนำเข้าสู่ประสบการณ์`,
          subBullets: [
            prevConnectBullet,
            `• ครูพาเด็กทำกิจกรรมเคลื่อนไหวและจังหวะ/ร้องเพลงประกอบท่าทางเกี่ยวกับ "${topic}" เพื่อเตรียมความพร้อมของร่างกายและสมอง`,
            `• ครูแนะนำสื่อ ของจริง และมุมประสบการณ์เรื่อง "${topic}" แล้วให้เด็กร่วมกันวางแผนเลือกกิจกรรมที่จะลงมือทำ`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นปฏิบัติ (Do) — กิจกรรมเสริมประสบการณ์และสร้างสรรค์`,
          subBullets: [
            `• เด็กลงมือสำรวจ สังเกต จับต้องสื่อของจริง และทำกิจกรรมเรียนรู้เรื่อง "${topic}"${customReq ? ` (${customReq})` : ""} อย่างอิสระและปลอดภัย`,
            `• เด็กทำใบงานกิจกรรมสร้างสรรค์ (ระบายสี/ลากเส้น/จำแนกภาพ) เรื่อง "${topic}" เพื่อส่งเสริมพัฒนาการทั้ง 4 ด้าน (ร่างกาย อารมณ์-จิตใจ สังคม สติปัญญา)`,
            `• ครูเดินสังเกตพฤติกรรม พูดคุยใช้คำถามปลายเปิด และเสริมแรงเชิงบวกแก่เด็กเป็นรายบุคคล`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 3 ขั้นทบทวน (Review) — เล่าผลงานและเก็บของเข้าที่`,
          subBullets: [
            `• เด็กช่วยกันเก็บสื่อและอุปกรณ์เข้าที่ให้เรียบร้อยเพื่อฝึกวินัยและความรับผิดชอบ`,
            `• เด็กออกมานั่งล้อมวงเล่าผลงานและสิ่งที่ได้ทำในเรื่อง "${topic}" ให้เพื่อนและครูฟังด้วยความภาคภูมิใจ`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 6. รูปแบบ CLT / 2W3P (การสอนภาษาเพื่อการสื่อสาร)
  if (pLower.includes("clt") || pLower.includes("2w3p") || pLower.includes("ppp") || pLower.includes("สื่อสาร")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้ภาษาเพื่อการสื่อสาร (CLT / 2W3P: Warm-up, Presentation, Practice, Production, Wrap-up)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นนำเข้าสู่บทเรียน (Warm-up)`,
          subBullets: [
            prevConnectBullet,
            `• ครูจัดกิจกรรมเกมคำศัพท์ เพลง หรือบทสนทนาสั้นๆ เพื่อกระตุ้นความสนใจและทบทวนพื้นฐานก่อนเรียนเรื่อง "${topic}"`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นนำเสนอเนื้อหาและโครงสร้างภาษา (Presentation)`,
          subBullets: [
            `• ครูนำเสนอคำศัพท์ หลักการใช้ภาษา และตัวอย่างประโยคเรื่อง "${topic}" ผ่านบัตรคำ สื่อภาพ และการออกเสียงที่ชัดเจน`,
            `• นักเรียนฝึกออกเสียง อ่านสะกดคำ และสังเกตหลักการใช้เรื่อง "${topic}" ร่วมกับครู`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ขั้นฝึกทักษะ (Practice)`,
          subBullets: [
            `• นักเรียนจับคู่และเข้ากลุ่มฝึกทักษะการฟัง-พูด-อ่าน-เขียน เรื่อง "${topic}"${customReq ? ` โดยเน้นกิจกรรม "${customReq}"` : ""}`,
            `• ครูเดินตรวจสอบความถูกต้องของการออกเสียงและการใช้ภาษา พร้อมช่วยเหลือแก้ไขทันที`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ขั้นนำไปใช้สื่อสารจริง (Production)`,
          subBullets: [
            `• นักเรียนนำความรู้เรื่อง "${topic}" มาสร้างสรรค์ประโยค บทสนทนา หรือทำใบงานกิจกรรมด้วยตนเอง`,
            `• ตัวแทนนักเรียนออกมาแสดงบทบาทสมมติหรือนำเสนอผลงานหน้าชั้นเรียน`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 ขั้นสรุปบทเรียน (Wrap-up)`,
          subBullets: [
            `• ครูและนักเรียนร่วมกันทบทวนคำศัพท์และหลักการสำคัญของเรื่อง "${topic}" อีกครั้ง`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 7. รูปแบบ BBL (Brain-Based Learning)
  if (pLower.includes("bbl") || pLower.includes("brain")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้ตามหลักพัฒนาการสมอง (Brain-Based Learning: BBL 5 ขั้นตอน)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 ขั้นอุ่นเครื่องและกระตุ้นสมอง (Warm-up & Brain Gym)`,
          subBullets: [
            prevConnectBullet,
            `• ครูนำนักเรียนทำกิจกรรม Brain Gym (บริหารสมอง) และคลายความตึงเครียดเพื่อเปิดรับการเรียนรู้เรื่อง "${topic}"`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ขั้นนำเสนอความรู้ผ่านประสาทสัมผัสที่หลากหลาย (Multi-Sensory Presentation)`,
          subBullets: [
            `• ครูนำเสนอเรื่อง "${topic}" โดยใช้สีสัน รูปภาพ เสียง และสื่อสัมผัสที่ช่วยให้สมองจดจำและเชื่อมโยงข้อมูลได้ง่าย`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ขั้นลงมือเรียนรู้และฝึกปฏิบัติ (Hands-on Learning)`,
          subBullets: [
            `• นักเรียนลงมือทำกิจกรรมกลุ่มและเกมฝึกสมองเรื่อง "${topic}"${customReq ? ` (${customReq})` : ""} เพื่อสร้างโครงข่ายใยประสาทความจำระยะยาว`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 4 ขั้นสรุปความรู้เป็นผังมโนทัศน์ (Summary & Graphic Organizer)`,
          subBullets: [
            `• นักเรียนจัดระเบียบความรู้เรื่อง "${topic}" ลงในใบงานและผังความคิด (Mind Map) ที่ใช้สีและสัญลักษณ์ช่วยจำ`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 5 ขั้นประยุกต์ใช้และชื่นชม (Application & Positive Reinforcement)`,
          subBullets: [
            `• นักเรียนนำเสนอผลงาน ครูกล่าวชื่นชมเสริมแรงเชิงบวกเพื่อสร้างความมั่นใจและแรงจูงใจใฝ่สัมฤทธิ์`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 8. รูปแบบ CIPPA Model
  if (pLower.includes("cippa")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้รูปแบบซิปปาโมเดล (CIPPA Model 7 ขั้นตอน)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 การทบทวนความรู้เดิม (Review)`,
          subBullets: [
            prevConnectBullet,
            `• ครูตั้งคำถามดึงความรู้เดิมของนักเรียนมาเชื่อมโยงเข้าสู่เรื่อง "${topic}"`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2–3 การแสวงหาความรู้ใหม่ และการศึกษาทำความเข้าใจเชื่อมโยงความรู้ (Constructivism)`,
          subBullets: [
            `• นักเรียนศึกษาข้อมูลเรื่อง "${topic}" จากสื่อที่ครูจัดเตรียม และสร้างความเข้าใจด้วยตนเอง`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 4–5 การแลกเปลี่ยนความรู้กับกลุ่ม และการจัดระเบียบความรู้ (Interaction & Process)`,
          subBullets: [
            `• นักเรียนแลกเปลี่ยนความเข้าใจภายในกลุ่ม${customReq ? ` (${customReq})` : ""} และร่วมกันสรุปจัดระเบียบข้อมูลเรื่อง "${topic}"`,
          ],
        },
        {
          stepNumber: 3,
          description: `ขั้นที่ 6 การปฏิบัติและแสดงผลงาน (Physical Participation)`,
          subBullets: [
            `• นักเรียนทำใบงาน/ชิ้นงานเรื่อง "${topic}" และออกมานำเสนอผลงานหน้าชั้นเรียน`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 7 การประยุกต์ใช้ความรู้ (Application)`,
          subBullets: [
            `• นักเรียนและครูร่วมกันอภิปรายแนวทางการนำความรู้เรื่อง "${topic}" ไปใช้ประโยชน์ในชีวิตประจำวัน`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 9. รูปแบบ Flipped Classroom (ห้องเรียนกลับด้าน)
  if (pLower.includes("flipped") || pLower.includes("กลับด้าน")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้แบบห้องเรียนกลับด้าน (Flipped Classroom & Active Workshop)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 เชื่อมโยงความรู้จากการศึกษาล่วงหน้าและตรวจสอบความเข้าใจ (Pre-Class to In-Class Check)`,
          subBullets: [
            prevConnectBullet,
            `• ครูทบทวนประเด็นสำคัญจากสื่อ/คลิปสั้นเรื่อง "${topic}" ที่มอบหมายให้นักเรียนศึกษามาล่วงหน้า และตอบข้อซักถามคาใจ`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ปฏิบัติการเชิงลึกและเวิร์กชอปกลุ่มในชั้นเรียน (In-Class Active Workshop)`,
          subBullets: [
            `• ใช้เวลาในห้องเรียนเน้นการลงมือปฏิบัติจริง แก้โจทย์สถานการณ์เรื่อง "${topic}"${customReq ? ` (${customReq})` : ""} ร่วมกับเพื่อนในกลุ่ม`,
            `• ครูเดินให้คำแนะนำรายบุคคล (Personalized Coaching) แก่นักเรียนที่ต้องการความช่วยเหลือเพิ่มเติม`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 สร้างสรรค์ชิ้นงานและแลกเปลี่ยนเรียนรู้ (Collaborative Creation & Peer Review)`,
          subBullets: [
            `• นักเรียนทำใบงานกิจกรรมเรื่อง "${topic}" และแลกเปลี่ยนกันตรวจทานผลงานร่วมกับเพื่อน`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 4 สรุปรวบยอดและต่อยอดหลังเรียน (Wrap-up & Next Mission)`,
          subBullets: [
            `• ครูและนักเรียนสรุปแก่นความรู้เรื่อง "${topic}" และแนะนำสื่อเตรียมความพร้อมสำหรับแผนลำดับถัดไป`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 10. รูปแบบ Gamification (เกมมิฟิเคชัน)
  if (pLower.includes("gamif") || pLower.includes("เกม")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้โดยใช้เกมมิฟิเคชันเป็นฐาน (Gamification & Game-Based Learning)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 เปิดภารกิจและชี้แจงกติกาการพิชิตด่าน (Mission Briefing & Onboarding)`,
          subBullets: [
            prevConnectBullet,
            `• ครูเปิดตัวภารกิจการเรียนรู้เรื่อง "${topic}" ชี้แจงกติกาการสะสมแต้มดาว (XP) และแบ่งทีมผู้พิชิต`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 ปลดล็อกคลังความรู้ (Knowledge Unlocking)`,
          subBullets: [
            `• ครูอธิบายหลักการและเทคนิคสำคัญของเรื่อง "${topic}" เพื่อเป็นอาวุธความรู้ให้แต่ละทีมใช้ในการแข่งขัน`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ลงสนามภารกิจพิชิตด่านกลุ่มและเดี่ยว (Quest & Challenge Arena)`,
          subBullets: [
            `• นักเรียนแต่ละทีมร่วมทำภารกิจตอบคำถามและแก้โจทย์เรื่อง "${topic}"${customReq ? ` (${customReq})` : ""} สะสมคะแนนขึ้นกระดาน Leaderboard`,
            `• นักเรียนทำภารกิจด่านสุดท้ายรายบุคคลในใบงานเรื่อง "${topic}"`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 4 ถอดบทเรียนและมอบเหรียญเกียรติยศ (Debriefing & Reward Ceremony)`,
          subBullets: [
            `• ครูประกาศคะแนนทีมผู้พิชิต มอบคำชมเชย และร่วมกันถอดบทเรียนสรุปความรู้เรื่อง "${topic}"`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 11. รูปแบบ Backward Design & เน้นสมรรถนะ
  if (pLower.includes("สมรรถนะ") || pLower.includes("backward")) {
    return {
      pedagogyTitle: `การจัดการเรียนรู้ฐานสมรรถนะและการออกแบบย้อนกลับ (Competency-Based & Backward Design)`,
      introSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 1 เชื่อมโยงเป้าหมายสมรรถนะและคำถามสำคัญ (Essential Question & Authentic Context)`,
          subBullets: [
            prevConnectBullet,
            `• ครูแจ้งเป้าหมายการเรียนรู้ ชิ้นงานรวบยอด และตั้งคำถามสำคัญ (Essential Question) เกี่ยวกับเรื่อง "${topic}" ในชีวิตจริง`,
          ],
        },
      ],
      instructionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 2 สืบค้นและสร้างความเข้าใจที่คงทน (Enduring Understanding)`,
          subBullets: [
            `• ครูและนักเรียนร่วมกันศึกษาหลักการและตัวอย่างจริงของเรื่อง "${topic}" เพื่อให้เกิดความเข้าใจเชิงลึก`,
          ],
        },
        {
          stepNumber: 2,
          description: `ขั้นที่ 3 ปฏิบัติภาระงานสมรรถนะ (Authentic Performance Task)`,
          subBullets: [
            `• นักเรียนนำความรู้ ทักษะ และเจตคติ (K-P-A) มาลงมือปฏิบัติภาระงานและใบงานเรื่อง "${topic}"${customReq ? ` (${customReq})` : ""}`,
          ],
        },
      ],
      conclusionSteps: [
        {
          stepNumber: 1,
          description: `ขั้นที่ 4 ประเมินตามเกณฑ์รูบริกส์และสะท้อนคิด (Rubric Assessment & Reflection)`,
          subBullets: [
            `• นักเรียนตรวจสอบคุณภาพผลงานตามเกณฑ์รูบริกส์ (Rubrics) และสรุปการนำสมรรถนะเรื่อง "${topic}" ไปใช้จริง`,
            nextPreviewBullet,
          ],
        },
      ],
    };
  }

  // 12. Default: Active Learning (การเรียนรู้เชิงรุก ครบขั้นตอนมาตรฐาน)
  return {
    pedagogyTitle: `${pedagogy || "Active Learning (การจัดการเรียนรู้เชิงรุก)"}${customReq ? ` ร่วมกับ ${customReq}` : ""}`,
    introSteps: [
      {
        stepNumber: 1,
        description: `ขั้นที่ 1 กระตุ้นความสนใจและเชื่อมโยงความรู้เดิม (Warm-up & Hook)`,
        subBullets: [
          prevConnectBullet,
          customReq
            ? `• ครูนำเข้าสู่บทเรียนเรื่อง "${topic}" โดยเชื่อมโยงกับกิจกรรม "${customReq}" เพื่อดึงดูดความสนใจของผู้เรียน`
            : `• ครูตั้งคำถามชวนคิดเพื่อทบทวนประสบการณ์เดิมและเชื่อมโยงเข้าสู่จุดประสงค์การเรียนรู้เรื่อง "${topic}"`,
        ],
      },
    ],
    instructionSteps: [
      {
        stepNumber: 1,
        description: `ขั้นที่ 2 นำเสนอสาระสำคัญและสำรวจตัวอย่างจริง (Concept Exploration)`,
        subBullets: [
          `• ครูอธิบายหลักการสำคัญของเรื่อง "${topic}" (หน่วยการเรียนรู้: ${unit}) พร้อมยกตัวอย่างประกอบที่ชัดเจนและเหมาะสมกับระดับชั้น${gradeLevel}`,
          `• นักเรียนร่วมกันสังเกต วิเคราะห์ และจำแนกประเด็นสำคัญร่วมกับครู`,
        ],
      },
      {
        stepNumber: 2,
        description: `ขั้นที่ 3 ลงมือปฏิบัติกิจกรรมเชิงรุก (Active Learning Activity)`,
        subBullets: [
          customReq
            ? `• นักเรียนแบ่งกลุ่มทำกิจกรรมเชิงรุกตามแนวทาง "${customReq}" ในหัวข้อ "${topic}"`
            : `• นักเรียนแบ่งกลุ่มทำกิจกรรมร่วมมือรวมพลัง (Collaborative Learning) วิเคราะห์และฝึกทักษะเรื่อง "${topic}"`,
          `• ครูเดินสำรวจ คอยชี้แนะคำถามกระตุ้นคิด และให้แรงเสริมทางบวกอย่างทั่วถึง`,
        ],
      },
      {
        stepNumber: 3,
        description: `ขั้นที่ 4 ฝึกทักษะรายบุคคลและนำเสนอผลงาน (Individual Practice & Presentation)`,
        subBullets: [
          `• ตัวแทนนักเรียนนำเสนอผลการทำกิจกรรมหน้าชั้นเรียน เพื่อนและครูร่วมกันตรวจสอบความถูกต้อง`,
          `• นักเรียนแต่ละคนลงมือทำใบงานที่ 1 (ด้านทักษะ P) และใบงานที่ 2 (ด้านความรู้ K) เรื่อง "${topic}"`,
        ],
      },
    ],
    conclusionSteps: [
      {
        stepNumber: 1,
        description: `ขั้นที่ 5 สรุปรวบยอดและสะท้อนคิด (Wrap-up & Reflection)`,
        subBullets: [
          `• ครูและนักเรียนร่วมกันสรุปรวบยอดแนวคิดสำคัญของเรื่อง "${topic}" เป็นผังความคิดบนกระดาน`,
          `• นักเรียนสะท้อนคิดสิ่งที่ได้เรียนรู้และแนวทางการนำไปประยุกต์ใช้ในชีวิตประจำวัน`,
          nextPreviewBullet,
        ],
      },
    ],
  };
}

export function getCurrentThaiDate(): string {
  const months = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ];
  const now = new Date();
  return `วันที่ ${now.getDate()} เดือน ${months[now.getMonth()]} พ.ศ. ${now.getFullYear() + 543}`;
}

export function getCurrentBuddhistYear(): string {
  return String(new Date().getFullYear() + 543);
}

/* ───────────────────────── Dynamic 4-Block AI Prompt Architecture ───────────────────────── */

const JSON_SHAPE = `{
  "standards": "มาตรฐานการเรียนรู้และตัวชี้วัด เช่น มาตรฐาน ค 1.1 ป.4/1...",
  "keyConcept": "สาระสำคัญ 2-3 ประโยคของเรื่องนี้โดยตรง",
  "learningContent": "สาระการเรียนรู้ของเรื่องนี้ แยกเป็น 3 ข้อย่อย",
  "objectives": {
    "k": "อธิบายเนื้อหาความรู้...",
    "p": "ปฏิบัติกิจกรรมตามรีเควส...",
    "a": "แสดงความกระตือรือร้นและมุ่งมั่น..."
  },
  "worksheet": {
    "title": "ใบงานเรื่อง...",
    "description": "คำชี้แจง...",
    "questions": [
      { "id": 1, "question": "โจทย์ปรนัย 1 ที่ถามความรู้เรื่องนี้จริงๆ", "type": "choice", "choices": ["ก. ...", "ข. ...", "ค. ...", "ง. ..."], "correctAnswer": "ก. ...", "explanation": "เหตุผล" },
      { "id": 2, "question": "โจทย์ปรนัย 2 ที่ถามความรู้เรื่องนี้จริงๆ", "type": "choice", "choices": ["ก. ...", "ข. ...", "ค. ...", "ง. ..."], "correctAnswer": "ข. ...", "explanation": "เหตุผล" },
      { "id": 3, "question": "โจทย์ปรนัย 3 ที่ถามความรู้เรื่องนี้จริงๆ", "type": "choice", "choices": ["ก. ...", "ข. ...", "ค. ...", "ง. ..."], "correctAnswer": "ค. ...", "explanation": "เหตุผล" },
      { "id": 4, "question": "โจทย์อัตนัย 4 ให้นักเรียนเขียนอธิบายเนื้อหาเรื่องนี้", "type": "written", "correctAnswer": "แนวคำตอบ...", "explanation": "เกณฑ์คะแนน" },
      { "id": 5, "question": "โจทย์อัตนัย 5 ให้นักเรียนเขียนยกตัวอย่างการนำไปใช้จริง", "type": "written", "correctAnswer": "แนวคำตอบ...", "explanation": "เกณฑ์คะแนน" }
    ]
  },
  "pedagogyTitle": "Active Learning ร่วมกับกิจกรรมตามรีเควส",
  "introSteps": [
    { "stepNumber": 1, "description": "ครูกระตุ้นความสนใจและทบทวนความรู้เดิม..." },
    { "stepNumber": 2, "description": "ครูตั้งคำถามเชื่อมโยงเข้าสู่บทเรียน...", "subBullets": ["1) คำถาม 1...", "2) คำถาม 2..."] }
  ],
  "instructionSteps": [
    { "stepNumber": 1, "description": "ครูอธิบายและสาธิต..." },
    { "stepNumber": 2, "description": "นักเรียนทำกิจกรรมปฏิบัติจริงตามรีเควสพิเศษ..." },
    { "stepNumber": 3, "description": "นักเรียนร่วมกันวิเคราะห์และบันทึกผล..." }
  ],
  "conclusionSteps": [
    { "stepNumber": 1, "description": "นักเรียนนำเสนอและสรุปบทเรียนร่วมกัน..." },
    { "stepNumber": 2, "description": "ครูสรุปรวบยอดและมอบหมายใบงาน..." }
  ],
  "media": ["1. สื่อสไลด์...", "2. อุปกรณ์ตามรีเควส...", "3. ใบงาน..."],
  "studentTasks": ["• กิจกรรมการทดลอง/เรียนรู้", "• ใบงานประจำบทเรียน"]
}`;

export function repairJson(str: string): any {
  if (!str) return null;
  let trimmed = str.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* continue repair */
  }

  trimmed = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* continue repair */
  }

  // ตัด key/value ที่ค้างคาไม่สมบูรณ์ด้านท้ายสุดออกก่อน เช่น , "description": " หรือ , "id":
  trimmed = trimmed.replace(/,\s*"[^"]*"?\s*:?\s*"?[^"]*$/, "");
  trimmed = trimmed.replace(/,\s*$/, "");

  let inString = false;
  let isEscaped = false;
  const stack: string[] = [];

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (isEscaped) {
      isEscaped = false;
      continue;
    }
    if (ch === "\\") {
      isEscaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === "{" || ch === "[") {
        stack.push(ch);
      } else if (ch === "}" || ch === "]") {
        stack.pop();
      }
    }
  }

  if (inString) {
    trimmed += '"';
  }

  for (let i = stack.length - 1; i >= 0; i--) {
    const open = stack[i];
    if (open === "{") trimmed += "}";
    else if (open === "[") trimmed += "]";
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const cleaned = trimmed
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/,\s*"[^"]*":?\s*([}\]])/g, "$1");
    try {
      return JSON.parse(cleaned);
    } catch {
      const lastBrace = trimmed.lastIndexOf("}");
      if (lastBrace > 0) {
        try {
          return JSON.parse(trimmed.slice(0, lastBrace + 1));
        } catch {
          /* ignore */
        }
      }
    }
  }
  return null;
}

export function cleanObjectiveText(text: string): string {
  if (!text) return "";
  const cleaned = text
    .replace(/^[\s•\-\d.)]+/g, "")
    .replace(/^(?:4\.[123]\s*)?(?:ด้านความรู้|ด้านทักษะ[\/\s]*กระบวนการ|ด้านเจตคติ|จุดประสงค์ด้านความรู้|จุดประสงค์ด้านทักษะ|จุดประสงค์ด้านเจตคติ)?\s*(?:\([KPA]\))?[:\s-]*/gi, "")
    .replace(/\s*\([KPA]\)\s*$/gi, "")
    .replace(/^ของหัวข้อนี้[:\s-]*/gi, "")
    .replace(/^ระบุจุดประสงค์[:\s-]*/gi, "")
    .trim();
  return cleaned || text.trim();
}

export function buildSystemPrompt(): string {
  return [
    "คุณคือศึกษานิเทศก์และครูเชี่ยวชาญพิเศษระดับประถมศึกษา ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560)",
    "หน้าที่ของคุณคือวิเคราะห์หัวข้อเรื่องและรีเควสพิเศษของครูอย่างละเอียด แล้วเขียนแผนการจัดการเรียนรู้ 10 ส่วน และชุดข้อสอบใบงาน 5 ข้อขึ้นมาใหม่ทั้งหมดให้ตรงกับเนื้อหาวิชานั้นจริงๆ 100%",
    "",
    "กฎเหล็กสำคัญ:",
    "1. ชุดข้อสอบใบงาน 5 ข้อ (worksheet): ต้องมีครบทั้ง 5 ข้อ โดยข้อ 1-3 เป็นปรนัย 4 ตัวเลือก ก, ข, ค, ง ที่ถามความรู้เรื่องนั้นจริงๆ พร้อมเฉลย (correctAnswer) และข้อ 4-5 เป็นอัตนัย พร้อมแนวคำตอบ (เขียนตัวเลือกและคำเฉลยสั้นกระชับ 1 บรรทัดต่อข้อ)",
    "2. จุดประสงค์การเรียนรู้ (K, P, A): ต้องระบุเนื้อหาเฉพาะเจาะจงตามเรื่องที่สอน โดยดึงรีเควสพิเศษมาใส่ใน P (1 บรรทัดต่อข้อ)",
    "   - k: จุดประสงค์ความรู้ (ขึ้นต้นด้วยกริยา เช่น 'อธิบายลักษณะ...', 'จำแนกความแตกต่างของ...' ห้ามใส่คำนำหน้า 'ด้านความรู้' หรือ '(K)')",
    "   - p: จุดประสงค์ทักษะกระบวนการ (ขึ้นต้นด้วยกริยา เช่น 'ทดลองและบันทึกผล...', 'เขียนสะกดคำ...' ห้ามใส่คำนำหน้า 'ด้านทักษะ' หรือ '(P)')",
    "   - a: จุดประสงค์เจตคติ (ขึ้นต้นด้วยกริยา เช่น 'มีความกระตือรือร้นและมุ่งมั่นในการเรียนรู้...' ห้ามใส่ '(A)')",
    "3. กิจกรรมการเรียนรู้ (Active Learning): แบ่งขั้นนำ (introSteps), ขั้นสอน (instructionSteps), ขั้นสรุป (conclusionSteps) โดยนำ customRequest (รีเควสพิเศษของครู) มาออกแบบเป็นบทบาทครูและนักเรียนที่นำไปสอนหน้าห้องได้จริง (1-2 ประโยคต่อขั้นตอน)",
    "4. เขียนเนื้อหากระชับ ชัดเจน ตรงประเด็น (1 ประโยคต่อรายการ) เพื่อให้ตอบข้อมูลครบถ้วนสมบูรณ์ 100%",
    "5. ตอบกลับเป็น JSON ที่ถูกต้องสมบูรณ์เท่านั้น ห้ามมี markdown codeblock หรือข้อความอื่นนอก JSON:",
    JSON_SHAPE,
  ].join("\n");
}

export function buildWorksheetSystemPrompt(): string {
  return [
    "คุณคือศึกษานิเทศก์และครูเชี่ยวชาญพิเศษระดับประถมศึกษาตามมาตรฐานหลักสูตรแกนกลาง",
    "หน้าที่ของคุณคือออกชุดข้อสอบและใบงาน 5 ข้อ ให้ตรงกับเนื้อหาวิชาที่สอนจริงๆ 100%",
    "กฎเหล็ก:",
    "1. ข้อ 1-3 เป็นข้อสอบปรนัย (type: 'choice') ที่มี 4 ตัวเลือก ก, ข, ค, ง ที่ทดสอบความรู้ในเรื่องนั้นจริงๆ พร้อมเฉลย (correctAnswer)",
    "2. ข้อ 4-5 เป็นข้อสอบอัตนัย (type: 'written') ให้นักเรียนเขียนตอบ พร้อมแนวคำตอบ",
    "3. ตอบกลับเป็น JSON โครงสร้างนี้เท่านั้น:",
    JSON_SHAPE
  ].join("\n");
}

export function buildUserPrompt(input: LessonPlanInput): string {
  const customReq =
    [input.customRequest, input.extraDetails, input.focus, input.classroomVision]
      .map((s) => (s || "").trim())
      .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
      .join("\n") || "เน้นกิจกรรมการเรียนรู้แบบ Active Learning ที่ผู้เรียนได้ลงมือปฏิบัติจริง มีเกมหรือกิจกรรมกลุ่มที่สนุกสนานและเหมาะสมกับวัย";

  const stds = input.standards?.length ? input.standards.join(", ") : SUBJECT_CODE[input.subject] || "ตามหลักสูตรแกนกลางฯ";
  const indics = input.indicators?.length ? input.indicators.join(", ") : "วิเคราะห์ตัวชี้วัดที่ตรงกับระดับชั้นและหัวข้อเรื่องโดยอัตโนมัติ";
  const kpa =
    input.objectiveK || input.objectiveP || input.objectiveA
      ? `K: ${cleanObjectiveText(input.objectiveK || "ตามตัวชี้วัด")} | P: ${cleanObjectiveText(input.objectiveP || "ตามกิจกรรม")} | A: ${cleanObjectiveText(input.objectiveA || "ใฝ่เรียนรู้และมุ่งมั่นในการทำงาน")}`
      : "ให้ AI วิเคราะห์จุดประสงค์ K-P-A ที่สอดคล้องกับหัวข้อเรื่องและรีเควสพิเศษโดยตรง";

  return [
    "[ข้อมูลเป้าหมายการสอน (Target Lesson Details)]",
    `- ระดับชั้น: ${input.gradeLevel}`,
    `- รายวิชา / กลุ่มสาระการเรียนรู้: ${input.subject}`,
    `- หน่วยการเรียนรู้: ${input.unit || `หน่วยการเรียนรู้เรื่อง ${input.topic}`}`,
    `- หัวข้อเรื่องที่ต้องการสอน: ${input.topic}`,
    `- เวลาเรียน: ${input.hours || 1} ชั่วโมง (${input.timeLabel || `${(input.hours || 1) * 50} นาที`})`,
    `- มาตรฐานการเรียนรู้: ${stds}`,
    `- ตัวชี้วัด: ${indics}`,
    `- จุดประสงค์การเรียนรู้ (K-P-A): ${kpa}`,
    `- รูปแบบการสอนหลัก: ${input.pedagogy || input.pedagogies?.join(", ") || "Active Learning"}`,
    "",
    "[รีเควสพิเศษจากผู้ใช้ (User Customization Request)]",
    customReq,
    "",
    "[คำสั่งสำคัญในการประมวลผล]",
    `จงเขียนเนื้อหาแผนการจัดการเรียนรู้ 10 หน้า และชุดข้อสอบใบงาน 5 ข้อขึ้นมาใหม่สดๆ สำหรับหัวข้อ "${input.topic}" (วิชา ${input.subject} ระดับชั้น ${input.gradeLevel}) ให้สอดคล้องกับรีเควสพิเศษข้างต้น 100% โดยต้องมีชุดข้อสอบ worksheet ครบทั้ง 5 ข้อตามรูปแบบที่กำหนด และห้ามมีข้อความหลุดรอดเด็ดขาด`,
  ].join("\n");
}

/** Mega-Prompt สำหรับคัดลอกไปวางใน ChatGPT / Claude / Gemini (มาตรฐานโครงสร้างแผน 10 หน้ามาตรฐาน) */
export function buildMegaPrompt(input: LessonPlanInput): string {
  // DOC-6: ใช้ข้อกำหนดชุดเดียวกับ prompt ที่ระบบส่ง AI จริง และไม่แทรกค่าที่ครูไม่ได้เลือกเสมือนครูเลือก
  const stds = input.standards?.length
    ? input.standards.join(", ")
    : "ตามมาตรฐานหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560)";
  const indics = input.indicators?.length
    ? input.indicators.join(", ")
    : "ตัวชี้วัดชั้นปีที่สอดคล้องกับระดับชั้นและหัวข้อเรื่องโดยตรง";
  const customReq = collectTeacherRequests(input).join("\n");
  const hours = resolveLessonPlanHours(input);
  const timeLabel = resolveLessonPlanTimeLabel({ ...input, hours });
  const directives = buildTeacherDirectives(input);

  return `คุณคือศึกษานิเทศก์และผู้เชี่ยวชาญด้านการออกแบบแผนการจัดการเรียนรู้ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560)

โปรดเขียน "แผนการจัดการเรียนรู้" ฉบับสมบูรณ์ที่สามารถนำไปจัดการเรียนการสอนและใช้ประเมินผลได้จริง 100% ตามข้อมูลและข้อกำหนดต่อไปนี้:

[ข้อมูลรายวิชาและบทเรียน]
- ระดับชั้น: ${input.gradeLevel || "ประถมศึกษาปีที่ 1 (ป.1)"}
- รายวิชา: ${input.subject || "วิทยาศาสตร์และเทคโนโลยี"}
- หน่วยการเรียนรู้: ${input.unit || `หน่วยการเรียนรู้เรื่อง ${input.topic}`}
- หัวข้อ/เรื่องที่สอน: ${input.topic}
- จำนวนเวลาสอน: ${hours} ชั่วโมง (${timeLabel}) รวม ${hours * 50} นาที
- มาตรฐานการเรียนรู้: ${stds}
- ตัวชี้วัด: ${indics}
${directives.length > 0 ? `
[ข้อกำหนดที่ครูเลือก (ต้องนำไปใช้ทุกข้อ)]
${formatTeacherDirectives(directives)}
` : ""}
${customReq ? `[คำสั่งเพิ่มเติม / รีเควสพิเศษ]
${customReq}
` : ""}
[ข้อกำหนดโครงสร้างแผน 10 หัวข้อมาตรฐานหลักสูตรแกนกลาง]
1. มาตรฐานการเรียนรู้และตัวชี้วัด
   - ระบุรหัสมาตรฐานและตัวชี้วัดที่ถูกต้อง ตรงตามระดับชั้นและกลุ่มสาระ
2. สาระสำคัญ
   - เขียนเป็น "ความเรียง" อธิบายแนวคิดหลักของบทเรียน ความสำคัญ และความเชื่อมโยงกับชีวิตจริง (ห้ามใช้รูปแบบหัวข้อย่อยหรือ bullet point)
3. จุดประสงค์การเรียนรู้ (K-P-A)
   - ด้านความรู้ (K): ขึ้นต้นด้วยคำกริยาเชิงพฤติกรรม เช่น อธิบาย, ระบุ, จำแนก
   - ด้านทักษะ/กระบวนการ (P): ขึ้นต้นด้วยคำกริยา เช่น ฝึกปฏิบัติ, สร้างสรรค์, ทดลอง, เขียน
   - ด้านเจตคติ/คุณลักษณะ (A): ขึ้นต้นด้วยคำกริยา เช่น ตระหนักถึง, มีความกระตือรือร้น, ให้ความร่วมมือ
4. สาระการเรียนรู้
   - สรุปเนื้อหาสำคัญและมโนทัศน์หลักที่นักเรียนต้องเรียนรู้ในคาบนี้
5. สมรรถนะสำคัญของผู้เรียน (5 ด้านตามหลักสูตรแกนกลาง)
   - ระบุสมรรถนะที่สอดคล้องกับกิจกรรมในบทเรียน (ความสามารถในการสื่อสาร, การคิด, การแก้ปัญหา, ทักษะชีวิต, การใช้เทคโนโลยี)
6. คุณลักษณะอันพึงประสงค์ (8 ประการตามหลักสูตรแกนกลาง)
   - ระบุคุณลักษณะที่ส่งเสริมในบทเรียนนี้
7. กิจกรรมการเรียนรู้ (${input.pedagogy || "Active Learning"})
   - แบ่งเป็น 3-4 ขั้นตอนพร้อมระบุระยะเวลาเป็นนาทีอย่างชัดเจน โดยรวมกันให้พอดี ${hours * 50} นาที
   - อธิบายบทบาทครูและบทบาทนักเรียนแบบ Hands-on ที่สนุกสนานและเกิดขึ้นได้จริงในห้องเรียน
8. สื่อและแหล่งการเรียนรู้
   - 8.1 สื่อที่ใช้จัดการเรียนรู้ (เช่น บัตรภาพ, ใบงาน, สื่อของจริง, สไลด์)
   - 8.2 แหล่งการเรียนรู้ที่เกี่ยวข้อง (เช่น หนังสือเรียน, ห้องสมุด, อินเทอร์เน็ต)
9. การวัดและประเมินผล (K-P-A)
   - จัดทำเป็น "ตาราง 5 คอลัมน์": [ด้าน (K/P/A)] | [สิ่งที่วัด] | [วิธีการวัด] | [เครื่องมือวัด] | [เกณฑ์การประเมินผล (เช่น ได้คะแนนร้อยละ 70 ขึ้นไป, ผ่านระดับคุณภาพ 2 ขึ้นไป)]
10. บันทึกผลหลังการจัดการเรียนรู้
   - จัดทำเป็นหัวข้อว่างให้ครูกรอกเองหลังสอน (ผลการจัดการเรียนรู้, ปัญหา/อุปสรรค, แนวทางแก้ไข, ช่องลงชื่อครูผู้สอน) ห้ามเขียนผลการสอนที่ยังไม่เกิดขึ้น

โปรดเขียนภาษาไทยที่สละสลวย ถูกต้องตามระเบียบแบบแผนทางวิชาการมาตรฐาน 100%`;
}

/* ───────────────────────── Validation & Normalization ───────────────────────── */

const asText = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : Array.isArray(v) ? v.map(String).join("\n") : fallback;

const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => asText(x)).filter(Boolean) : typeof v === "string" ? v.split("\n").filter(Boolean) : [];

/** แปลงผลลัพธ์จาก AI ให้อยู่ในรูปแบบที่ปลอดภัยต่อการแสดงผลตาม Master Template 10 หน้า โดยอ้างอิงจาก input ของครูโดยตรง */
export function normalizePlan(raw: unknown, inputContext?: LessonPlanInput): LessonPlanContent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const obj = (r.objectives ?? {}) as Record<string, unknown>;
  const activities = Array.isArray(r.activities)
    ? r.activities.map((a) => {
        const x = (a ?? {}) as Record<string, unknown>;
        return { phase: asText(x.phase), minutes: Number(x.minutes) || 0, detail: asText(x.detail) };
      })
    : [];
  const hasSteps = Array.isArray(r.introSteps) || Array.isArray(r.instructionSteps);
  if (!activities.length && !hasSteps && !r.standards && !r.content && !r.learningContent) return null;

  const baseInput: LessonPlanInput = {
    ...EMPTY_INPUT,
    ...(inputContext ?? {}),
    topic: asText(inputContext?.topic || r.topic || r.title, "หัวข้อการเรียนรู้"),
    subject: asText(inputContext?.subject || r.subject, "วิทยาศาสตร์และเทคโนโลยี"),
    gradeLevel: asText(inputContext?.gradeLevel || r.gradeLevel, "ป.1"),
    unit: asText(inputContext?.unit || r.unit, ""),
  };

  const defaultTemplate = generateTemplatePlan(baseInput);

  const parseSteps = (arr: unknown, fallback: MasterStepDetail[]): MasterStepDetail[] => {
    if (!Array.isArray(arr) || !arr.length) return fallback;
    return arr.map((item, idx) => {
      if (typeof item === "string") {
        return { stepNumber: idx + 1, description: item };
      }
      const objItem = (item ?? {}) as Record<string, unknown>;
      return {
        stepNumber: Number(objItem.stepNumber) || idx + 1,
        description: asText(objItem.description || objItem.detail || objItem.text, ""),
        subBullets: Array.isArray(objItem.subBullets) ? objItem.subBullets.map(String) : undefined,
      };
    }).filter((s) => Boolean(s.description));
  };

  const introSteps = parseSteps(r.introSteps, defaultTemplate.introSteps);
  const instructionSteps = parseSteps(r.instructionSteps, defaultTemplate.instructionSteps);
  const conclusionSteps = parseSteps(r.conclusionSteps, defaultTemplate.conclusionSteps);

  return {
    ...defaultTemplate,
    planNumber: Number(r.planNumber) || defaultTemplate.planNumber,
    subjectCode: asText(r.subjectCode, defaultTemplate.subjectCode),
    teachingDate: asText(r.teachingDate, defaultTemplate.teachingDate),
    teachingDuration: asText(r.teachingDuration, defaultTemplate.teachingDuration),
    semester: asText(r.semester, defaultTemplate.semester),
    academicYear: asText(r.academicYear, defaultTemplate.academicYear),
    teacherName: asText(r.teacherName, defaultTemplate.teacherName),
    teacherCode: asText(r.teacherCode, defaultTemplate.teacherCode),
    schoolName: asText(r.schoolName, defaultTemplate.schoolName),
    standards: asText(r.standards, defaultTemplate.standards),
    keyConcept: asText(r.keyConcept, defaultTemplate.keyConcept),
    learningContent: asText(r.learningContent || r.content, defaultTemplate.learningContent),
    content: asText(r.learningContent || r.content, defaultTemplate.learningContent),
    learningBullets: Array.isArray(r.learningBullets) && r.learningBullets.length
      ? (r.learningBullets as { text: string; subItems?: string[] }[])
      : defaultTemplate.learningBullets,
    objectives: {
      k: cleanObjectiveText(asText(obj.k, defaultTemplate.objectives.k)),
      p: cleanObjectiveText(asText(obj.p, defaultTemplate.objectives.p)),
      a: cleanObjectiveText(asText(obj.a, defaultTemplate.objectives.a)),
    },
    competencies: asList(r.competencies).length ? asList(r.competencies) : defaultTemplate.competencies,
    characteristics: asList(r.characteristics).length ? asList(r.characteristics) : defaultTemplate.characteristics,
    pedagogyTitle: asText(r.pedagogyTitle || r.pedagogy, defaultTemplate.pedagogyTitle),
    introSteps,
    instructionSteps,
    conclusionSteps,
    activities: activities.length ? activities : defaultTemplate.activities,
    media: asList(r.media).length ? asList(r.media) : defaultTemplate.media,
    studentTasks: asList(r.studentTasks).length ? asList(r.studentTasks) : defaultTemplate.studentTasks,
    assessmentTable: Array.isArray(r.assessmentTable) && r.assessmentTable.length
      ? (r.assessmentTable as MasterAssessmentRow[])
      : defaultTemplate.assessmentTable,
    assessment: Array.isArray(r.assessment) && r.assessment.length
      ? r.assessment.map((a) => {
          const x = (a ?? {}) as Record<string, unknown>;
          return { aspect: asText(x.aspect), method: asText(x.method), tool: asText(x.tool), criteria: asText(x.criteria) };
        })
      : defaultTemplate.assessment,
    worksheetScoreBoxes: Array.isArray(r.worksheetScoreBoxes) && r.worksheetScoreBoxes.length
      ? (r.worksheetScoreBoxes as WorksheetScoreBox[])
      : defaultTemplate.worksheetScoreBoxes,
    rubric: Array.isArray(r.rubric) && r.rubric.length
      ? r.rubric.map((a) => {
          const x = (a ?? {}) as Record<string, unknown>;
          return {
            criterion: asText(x.criterion),
            level4: asText(x.level4),
            level3: asText(x.level3),
            level2: asText(x.level2),
            level1: asText(x.level1),
          };
        })
      : defaultTemplate.rubric,
    masterRubricTable: Array.isArray(r.masterRubricTable) && r.masterRubricTable.length
      ? (r.masterRubricTable as MasterRubricRow[])
      : defaultTemplate.masterRubricTable,
    scoreBreakdowns: Array.isArray(r.scoreBreakdowns) && r.scoreBreakdowns.length
      ? (r.scoreBreakdowns as MasterScoreScale[])
      : defaultTemplate.scoreBreakdowns,
    passingCriteria:
      r.passingCriteria && typeof r.passingCriteria === "object"
        ? {
            individual: asText((r.passingCriteria as Record<string, unknown>).individual, defaultTemplate.passingCriteria.individual),
            group: asText((r.passingCriteria as Record<string, unknown>).group, defaultTemplate.passingCriteria.group),
          }
        : defaultTemplate.passingCriteria,
    postNotes:
      r.postNotes && typeof r.postNotes === "object"
        ? { ...defaultTemplate.postNotes, ...(r.postNotes as Partial<MasterPostNotes>) }
        : defaultTemplate.postNotes,
    worksheet:
      r.worksheet && typeof r.worksheet === "object"
        ? (() => {
            const ws = r.worksheet as Record<string, unknown>;
            const questions = Array.isArray(ws.questions) && ws.questions.length
              ? ws.questions.map((q, idx) => {
                  const item = (q ?? {}) as Record<string, unknown>;
                  return {
                    id: Number(item.id) || idx + 1,
                    question: asText(item.question, `คำถามข้อที่ ${idx + 1}`),
                    type: item.type === "choice" ? ("choice" as const) : ("written" as const),
                    choices: Array.isArray(item.choices) ? item.choices.map(String) : undefined,
                    correctAnswer: asText(item.correctAnswer, "-"),
                    explanation: asText(item.explanation, ""),
                  };
                })
              : defaultTemplate.worksheet?.questions || [];
            return {
              title: asText(ws.title, defaultTemplate.worksheet?.title || `ใบงานกิจกรรม: เรื่อง ${baseInput.topic}`),
              description: asText(ws.description, defaultTemplate.worksheet?.description || "คำชี้แจง: ให้นักเรียนอ่านคำถามและตอบให้ถูกต้อง"),
              questions,
            };
          })()
        : defaultTemplate.worksheet,
  };
}

/* ───────────────────── Dynamic 10-Page Master Template Engine ───────────────────── */

/** สร้างแผนการจัดการเรียนรู้แบบ Dynamic 100% ตามข้อมูลวิชา หัวข้อ และรีเควสพิเศษของครู (ไม่มีเนื้อหาเก่าปะปน) */
export function generateTemplatePlan(rawInput: LessonPlanInput): LessonPlanContent {
  const input: LessonPlanInput = {
    ...EMPTY_INPUT,
    ...rawInput,
    pedagogies: rawInput.pedagogies ?? [],
    focus: rawInput.focus ?? "",
    standards: rawInput.standards ?? [],
    indicators: rawInput.indicators ?? [],
    competencies: rawInput.competencies ?? [],
    characteristics: rawInput.characteristics ?? [],
    skills21: rawInput.skills21 ?? [],
    directionTags: rawInput.directionTags ?? [],
  };

  const gradeLevel = (input.gradeLevel || "").trim() || "ป.1";
  const subject = (input.subject || "").trim() || "วิทยาศาสตร์และเทคโนโลยี";
  const topic = (input.topic || "").trim() || "หัวข้อการเรียนรู้";
  const unit = (input.unit || "").trim() || `หน่วยการเรียนรู้เรื่อง ${topic}`;
  const hours = Math.max(1, Number(input.hours) || 1);
  const totalMinutes = hours * 50;

  // รีเควสพิเศษจากครูผู้สอน
  const customReq = [input.customRequest, input.extraDetails, input.focus, input.classroomVision]
    .map((s) => (s || "").trim())
    .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
    .join(" / ");

  // Auto-fill ข้อมูลส่วนหัวเอกสารแบบคลีน
  const subjectCode = (input.subjectCode || "").trim() || getAutoSubjectCode(subject, gradeLevel);
  const planNumber = Number(input.planNumber) || 1;
  const teachingDate = (input.teachingDate || "").trim() || getCurrentThaiDate();
  const teachingDuration = (input.teachingDuration || "").trim() || (input.timeLabel || `เวลา ${totalMinutes} นาที / ${hours} คาบ`);
  const semester = (input.semester || "").trim() || "1";
  const academicYear = (input.academicYear || "").trim() || getCurrentBuddhistYear();
  // DOC-6B: ไม่มีชื่อ/รหัสครู → เว้นว่าง ห้ามเติมค่าตายตัว
  const teacherName = (input.teacherName || "").trim();
  const teacherCode = (input.teacherCode || "").trim();
  // DOC-6C: ไม่มีชื่อโรงเรียน → ว่าง (ห้ามเติมป้ายหรือชื่อเดโม)
  const schoolName = (input.schoolName || "").trim();

  // 1. มาตรฐานการเรียนรู้ / ตัวชี้วัด (Dynamic ตามรายวิชาและระดับชั้น)
  const stdCode = input.standards?.length ? input.standards.join(", ") : SUBJECT_CODE[subject] || "ว 1.1";
  const stdDesc = SUBJECT_STD_DESC[subject] || `เข้าใจสาระสำคัญและกระบวนการเรียนรู้ในรายวิชา${subject} สามารถนำความรู้ไปประยุกต์ใช้ในชีวิตประจำวัน`;
  const indList = input.indicators?.length
    ? input.indicators
    : [
        `${stdCode.split(",")[0].trim()} ${gradeLevel}/1 อธิบายความหมาย หลักการ และลักษณะสำคัญของเรื่อง "${topic}" ได้ถูกต้อง`,
        `${stdCode.split(",")[0].trim()} ${gradeLevel}/2 ปฏิบัติกิจกรรม จำแนก วิเคราะห์ และนำความรู้เรื่อง "${topic}" ไปประยุกต์ใช้ได้`,
      ];

  const standardsFormatted = `มาตรฐานการเรียนรู้:\nมาตรฐาน ${stdCode} ${stdDesc}\n\nตัวชี้วัด:\n${indList.map((ind) => `• ${ind}`).join("\n")}`;

  // 2. สาระสำคัญ / ความคิดรวบยอด
  const keyConcept = customReq
    ? `การศึกษาเรียนรู้เรื่อง "${topic}" ในหน่วยการเรียนรู้ "${unit}" รายวิชา${subject} ระดับชั้น${gradeLevel} มุ่งเน้นให้ผู้เรียนเข้าใจแนวคิดหลักและองค์ประกอบสำคัญของ ${topic} ผ่านการจัดกิจกรรมแบบ ${input.pedagogy || "Active Learning"} โดยเน้น ${customReq} เพื่อให้ผู้เรียนสามารถเชื่อมโยงความรู้สู่การปฏิบัติจริงและนำไปประยุกต์ใช้ในชีวิตประจำวันได้อย่างมีประสิทธิภาพ`
    : `การศึกษาเรียนรู้เรื่อง "${topic}" ในหน่วยการเรียนรู้ "${unit}" รายวิชา${subject} ระดับชั้น${gradeLevel} เป็นพื้นฐานสำคัญที่ช่วยให้ผู้เรียนเกิดความเข้าใจในหลักการ ลักษณะสำคัญ และความสัมพันธ์ของเนื้อหา สามารถวิเคราะห์ จำแนก และลงมือปฏิบัติกิจกรรมร่วมกับผู้อื่น เพื่อนำความรู้ไปใช้แก้ปัญหาในชีวิตประจำวันได้อย่างเหมาะสม`;

  // 3. สาระการเรียนรู้ (Dynamic ตามหัวข้อเรื่องและรีเควสพิเศษ)
  const learningContentLines = [
    `สาระการเรียนรู้ประจำเรื่อง "${topic}" ประกอบด้วยประเด็นสำคัญดังนี้:`,
    `• ความหมาย แนวคิดหลัก และความสำคัญของเรื่อง "${topic}"`,
    `• องค์ประกอบ ลักษณะเฉพาะ และการจำแนกประเด็นสำคัญในเรื่อง "${topic}"`,
    `• กระบวนการฝึกทักษะและการลงมือปฏิบัติกิจกรรมเกี่ยวกับ "${topic}"${customReq ? ` (${customReq})` : ""}`,
    `• การสรุปองค์ความรู้และการนำเรื่อง "${topic}" ไปประยุกต์ใช้ในชีวิตประจำวัน`,
  ];
  const learningContent = learningContentLines.join("\n");

  const learningBullets = [
    { text: `แนวคิดหลักและความสำคัญของ ${topic}`, subItems: ["ความหมายและหลักการพื้นฐาน", "ตัวอย่างที่พบเห็นในชีวิตจริง"] },
    { text: `องค์ประกอบและการวิเคราะห์ ${topic}`, subItems: ["การสังเกตและจำแนกลักษณะสำคัญ", "การเชื่อมโยงความสัมพันธ์ของเนื้อหา"] },
    { text: `การปฏิบัติกิจกรรมและการประยุกต์ใช้`, subItems: [customReq || "การทำกิจกรรมกลุ่มและใบงาน", "การนำความรู้ไปใช้ในชีวิตประจำวัน"] },
  ];

  // 4. จุดประสงค์การเรียนรู้ (K-P-A) - สะอาด ไม่มีป้ายคำซ้ำซ้อน
  const objectives = {
    k: cleanObjectiveText(input.objectiveK?.trim() || `อธิบายความหมาย ลักษณะสำคัญ และหลักการของเรื่อง "${topic}" ได้ถูกต้อง`),
    p: cleanObjectiveText(input.objectiveP?.trim() || `ปฏิบัติกิจกรรม เขียนสรุปเชื่อมโยงข้อมูล${customReq ? ` (${customReq})` : ""} และทำใบงานเรื่อง "${topic}" ได้ถูกต้อง`),
    a: cleanObjectiveText(input.objectiveA?.trim() || `มีความกระตือรือร้น ใฝ่เรียนรู้ มุ่งมั่นในการทำงาน และเห็นคุณค่าของการเรียนรู้เรื่อง "${topic}"`),
  };

  // 5–6. สมรรถนะสำคัญ & คุณลักษณะอันพึงประสงค์
  // DOC-6C: ใช้เฉพาะรายการที่ครูเลือกตามลำดับ ไม่ได้เลือก → ว่าง (ไม่เติมครบทุกข้อแทนครู)
  const allCompetencies = sanitizeStringList(input.competencies);
  const allCharacteristics = sanitizeStringList(input.characteristics);

  // 7. กิจกรรมการเรียนรู้ (ขั้นนำ ขั้นสอน ขั้นสรุป สอดคล้องกับรูปแบบการสอนทั้ง 12 รูปแบบและรีเควสพิเศษของครู 100%)
  const selectedPedagogy = input.pedagogy || (input.pedagogies?.length ? input.pedagogies.join(", ") : "Active Learning");
  const structuredPedagogy = buildPedagogyStructuredSteps(
    selectedPedagogy,
    topic,
    subject,
    gradeLevel,
    unit,
    customReq,
    planNumber
  );
  const pedagogyTitle = structuredPedagogy.pedagogyTitle;
  const introSteps = structuredPedagogy.introSteps;
  const instructionSteps = structuredPedagogy.instructionSteps;
  const conclusionSteps = structuredPedagogy.conclusionSteps;

  const activities: ActivityStep[] = [
    {
      phase: "ขั้นนำเข้าสู่บทเรียน",
      minutes: Math.max(5, Math.round(totalMinutes * 0.15)),
      detail: introSteps.map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`).join("\n"),
    },
    {
      phase: "ขั้นนำเสนอเนื้อหาสาระ หรือขั้นสอน",
      minutes: Math.max(15, Math.round(totalMinutes * 0.7)),
      detail: instructionSteps.map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`).join("\n"),
    },
    {
      phase: "ขั้นสรุปบทเรียน",
      minutes: Math.max(5, totalMinutes - Math.max(5, Math.round(totalMinutes * 0.15)) - Math.max(15, Math.round(totalMinutes * 0.7))),
      detail: conclusionSteps.map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`).join("\n"),
    },
  ];

  // 8. สื่อ / แหล่งการเรียนรู้ / นวัตกรรม
  const media = [
    `1. สไลด์นำเสนอ / สื่อประกอบการสอน เรื่อง "${topic}"`,
    customReq
      ? `2. สื่อและอุปกรณ์กิจกรรมพิเศษ: ${customReq}`
      : `2. บัตรกิจกรรม / เกมการเรียนรู้ เรื่อง "${topic}"`,
    `3. ใบงานที่ 1 และใบงานที่ 2 เรื่อง "${topic}"`,
    `4. หนังสือเรียนรายวิชา${subject} ชั้น${gradeLevel} และแหล่งเรียนรู้ในห้องเรียน`,
  ];

  // 9. ชิ้นงานหรือภาระของผู้เรียน
  const studentTasks = [
    `• ใบงานที่ 1 เรื่อง การฝึกทักษะและเชื่อมโยงความรู้ "${topic}" (ด้านทักษะ/กระบวนการ P)`,
    `• ใบงานที่ 2 เรื่อง ความรู้ความเข้าใจเกี่ยวกับ "${topic}" (ด้านความรู้ K)`,
    ...(customReq ? [`• กิจกรรม/ภาระงานพิเศษตามที่เน้นย้ำ: ${customReq}`] : []),
  ];

  // 10.1 ตารางการวัดและประเมินผล 5 คอลัมน์ (5 แถวตาม Master Template)
  const assessmentTable: MasterAssessmentRow[] = [
    {
      aspect: `1. ด้านความรู้ (K)\n${objectives.k}`,
      task: `ใบงานที่ 2 เรื่อง ${topic}`,
      method: "ตรวจใบงานที่ 2",
      tool: "แบบประเมินใบงานที่ 2",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ได้คะแนนร้อยละ 70 ขึ้นไป)",
    },
    {
      aspect: `2. ด้านทักษะ/กระบวนการ (P)\n${objectives.p}`,
      task: `ใบงานที่ 1 เรื่อง ${topic}${customReq ? ` และกิจกรรม (${customReq})` : ""}`,
      method: "ตรวจใบงานที่ 1 / สังเกตการปฏิบัติกิจกรรม",
      tool: "แบบประเมินใบงานที่ 1 / แบบประเมินทักษะกระบวนการ",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ได้คะแนนร้อยละ 70 ขึ้นไป)",
    },
    {
      aspect: `3. ด้านเจตคติ (A)\n${objectives.a}`,
      task: "พฤติกรรมการมีส่วนร่วม ความตั้งใจ และการตอบคำถามในชั้นเรียน",
      method: "สังเกตพฤติกรรมระหว่างเรียน",
      tool: "แบบสังเกตพฤติกรรมรายบุคคล",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
    {
      aspect: "4. สมรรถนะสำคัญของผู้เรียน\nความสามารถในการสื่อสาร การคิด และการใช้ทักษะชีวิต",
      task: `การร่วมกิจกรรม การคิดวิเคราะห์ และการนำเสนอในเรื่อง "${topic}"`,
      method: "สังเกตพฤติกรรมการสื่อสารและการทำงานร่วมกับผู้อื่น",
      tool: "แบบประเมินสมรรถนะสำคัญของผู้เรียน",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
    {
      aspect: "5. คุณลักษณะอันพึงประสงค์\nมีวินัย ใฝ่เรียนรู้ และมุ่งมั่นในการทำงาน",
      task: "การส่งงานตรงเวลา ความตั้งใจทำงาน และการปฏิบัติตามข้อตกลง",
      method: "สังเกตพฤติกรรมตามคุณลักษณะอันพึงประสงค์",
      tool: "แบบประเมินคุณลักษณะอันพึงประสงค์",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
  ];

  const assessment: AssessmentRow[] = assessmentTable.map((row) => ({
    aspect: row.aspect.split("\n")[0],
    method: row.method,
    tool: row.tool,
    criteria: row.criteria,
  }));

  // 10.2 กล่องเกณฑ์คะแนนใบงานที่ 2 และ 1 (หน้า 5)
  const worksheetScoreBoxes: WorksheetScoreBox[] = [
    {
      sheetName: `เกณฑ์คะแนนใบงานที่ 2 เรื่อง ${topic} (ด้านความรู้)`,
      totalScore: 10,
      aspectTitle: "1) ด้านความรู้ (K)",
      scoreRanges: [
        { range: "ช่วงคะแนน 9 - 10 คะแนน", meaning: "หมายถึง ดีมาก" },
        { range: "ช่วงคะแนน 7 - 8 คะแนน", meaning: "หมายถึง ดี" },
        { range: "ช่วงคะแนน 5 - 6 คะแนน", meaning: "หมายถึง พอใช้" },
        { range: "ช่วงคะแนน 0 - 4 คะแนน", meaning: "หมายถึง ปรับปรุง" },
      ],
      passNote: "* เกณฑ์การผ่าน: นักเรียนต้องได้คะแนน 7 คะแนนขึ้นไป หรือระดับคุณภาพ \"ดี\" ขึ้นไป",
    },
    {
      sheetName: `เกณฑ์คะแนนใบงานที่ 1 เรื่อง ${topic} (ด้านทักษะ/กระบวนการ)`,
      totalScore: 10,
      aspectTitle: "2) ด้านทักษะ/กระบวนการ (P)",
      scoreRanges: [
        { range: "ช่วงคะแนน 9 - 10 คะแนน", meaning: "หมายถึง ดีมาก" },
        { range: "ช่วงคะแนน 7 - 8 คะแนน", meaning: "หมายถึง ดี" },
        { range: "ช่วงคะแนน 5 - 6 คะแนน", meaning: "หมายถึง พอใช้" },
        { range: "ช่วงคะแนน 0 - 4 คะแนน", meaning: "หมายถึง ปรับปรุง" },
      ],
      passNote: "* เกณฑ์การผ่าน: นักเรียนต้องได้คะแนน 7 คะแนนขึ้นไป หรือระดับคุณภาพ \"ดี\" ขึ้นไป",
    },
  ];

  // ตาราง Rubric ด้านเจตคติ สมรรถนะ และคุณลักษณะ (หน้า 6)
  const masterRubricTable: MasterRubricRow[] = [
    {
      aspect: `ด้านเจตคติ (A)\nเห็นคุณค่าและตั้งใจเรียนรู้เรื่อง ${topic}`,
      level4: "แสดงความกระตือรือร้น ใฝ่เรียนรู้ และมีส่วนร่วมในกิจกรรมด้วยความตั้งใจอย่างสม่ำเสมอตลอดคาบเรียน",
      level3: "แสดงความกระตือรือร้น ใฝ่เรียนรู้ และมีส่วนร่วมในกิจกรรมการเรียนรู้อย่างสม่ำเสมอเป็นส่วนใหญ่",
      level2: "แสดงความกระตือรือร้นและร่วมกิจกรรมบางครั้งเมื่อได้รับการกระตุ้นเตือนจากครู",
      level1: "ไม่ค่อยสนใจเข้าร่วมกิจกรรม หรือไม่ให้ความร่วมมือในการเรียน",
    },
    {
      aspect: "สมรรถนะสำคัญของผู้เรียน\n(การสื่อสาร การคิด การใช้ทักษะชีวิต)",
      level4: `สื่อสารความคิดได้ชัดเจน วิเคราะห์และเชื่อมโยงความรู้เรื่อง "${topic}" ได้ถูกต้อง และทำงานร่วมกับผู้อื่นได้ดีเยี่ยม`,
      level3: `สื่อสารและคิดเชื่อมโยงข้อมูลเรื่อง "${topic}" ได้ถูกต้องเป็นส่วนใหญ่ ทำงานร่วมกับผู้อื่นได้อย่างราบรื่น`,
      level2: "สื่อสารหรือคิดเชื่อมโยงข้อมูลได้บางส่วน ต้องได้รับคำชี้แนะจากครูหรือเพื่อน",
      level1: "ไม่สามารถสื่อสารหรือเชื่อมโยงข้อมูลได้ หรือไม่ร่วมมือทำงานกับกลุ่ม",
    },
    {
      aspect: "คุณลักษณะอันพึงประสงค์\n(มีวินัย ใฝ่เรียนรู้ มุ่งมั่นในการทำงาน)",
      level4: "ปฏิบัติตามข้อตกลงอย่างเคร่งครัด ตั้งใจเรียน ทำงานเสร็จทันเวลาและมีความประณีตเรียบร้อยดีมาก",
      level3: "ปฏิบัติตามข้อตกลง ตั้งใจเรียน และส่งงานที่ได้รับมอบหมายตรงต่อเวลา",
      level2: "ปฏิบัติตามข้อตกลงและส่งงานได้ตามกำหนด แต่ต้องได้รับการตักเตือนเป็นบางครั้ง",
      level1: "ไม่ปฏิบัติตามข้อตกลง ไม่ตั้งใจทำงาน หรือไม่ส่งงานตามกำหนดเวลา",
    },
  ];

  const rubric: RubricRow[] = masterRubricTable.map((r) => ({
    criterion: r.aspect.split("\n")[0],
    level4: r.level4,
    level3: r.level3,
    level2: r.level2,
    level1: r.level1,
  }));

  // เกณฑ์การให้คะแนนระดับคุณภาพ 4-1 (หน้า 6-7)
  const scoreBreakdowns: MasterScoreScale[] = [
    {
      title: "เกณฑ์การให้คะแนนระดับคุณภาพ (ด้านความรู้ K)",
      ranges: [
        { level: "ระดับ 4 (ดีมาก)", scoreRange: "ตอบคำถามในใบงานถูกต้อง 9 - 10 คะแนน (หรือได้คะแนนร้อยละ 90 ขึ้นไป)" },
        { level: "ระดับ 3 (ดี)", scoreRange: "ตอบคำถามในใบงานถูกต้อง 7 - 8 คะแนน (หรือได้คะแนนร้อยละ 70 - 89)" },
        { level: "ระดับ 2 (พอใช้)", scoreRange: "ตอบคำถามในใบงานถูกต้อง 5 - 6 คะแนน (หรือได้คะแนนร้อยละ 50 - 69)" },
        { level: "ระดับ 1 (ปรับปรุง)", scoreRange: "ตอบคำถามในใบงานถูกต้อง 0 - 4 คะแนน (หรือได้คะแนนต่ำกว่าร้อยละ 50)" },
      ],
    },
    {
      title: "เกณฑ์การให้คะแนนระดับคุณภาพ (ด้านทักษะกระบวนการ P)",
      ranges: [
        { level: "ระดับ 4 (ดีมาก)", scoreRange: "ปฏิบัติกิจกรรมและเชื่อมโยงความรู้ได้ถูกต้องสมบูรณ์ ได้คะแนน 9 - 10 คะแนน" },
        { level: "ระดับ 3 (ดี)", scoreRange: "ปฏิบัติกิจกรรมและเชื่อมโยงความรู้ได้ถูกต้องเป็นส่วนใหญ่ ได้คะแนน 7 - 8 คะแนน" },
        { level: "ระดับ 2 (พอใช้)", scoreRange: "ปฏิบัติกิจกรรมและเชื่อมโยงความรู้ได้บางส่วน ได้คะแนน 5 - 6 คะแนน" },
        { level: "ระดับ 1 (ปรับปรุง)", scoreRange: "ไม่สามารถปฏิบัติกิจกรรมตามเกณฑ์ได้ หรือได้คะแนน 0 - 4 คะแนน" },
      ],
    },
    {
      title: "เกณฑ์การให้คะแนนระดับคุณภาพ (ด้านเจตคติ A)",
      ranges: [
        { level: "ระดับ 4 (ดีมาก)", scoreRange: "มีพฤติกรรมบ่งชี้ชัดเจน สม่ำเสมอ คิดเป็นร้อยละ 80 ขึ้นไป" },
        { level: "ระดับ 3 (ดี)", scoreRange: "มีพฤติกรรมบ่งชี้ชัดเจน คิดเป็นร้อยละ 70 - 79" },
        { level: "ระดับ 2 (พอใช้)", scoreRange: "มีพฤติกรรมบ่งชี้บางครั้ง คิดเป็นร้อยละ 50 - 69" },
        { level: "ระดับ 1 (ปรับปรุง)", scoreRange: "มีพฤติกรรมบ่งชี้น้อยมาก หรือต่ำกว่าร้อยละ 50" },
      ],
    },
    {
      title: "เกณฑ์การให้คะแนนระดับคุณภาพ (สมรรถนะสำคัญ & คุณลักษณะอันพึงประสงค์)",
      ranges: [
        { level: "ระดับ 4 (ดีมาก)", scoreRange: "แสดงพฤติกรรมหรือสมรรถนะได้โดดเด่น สม่ำเสมอ และเป็นแบบอย่างได้" },
        { level: "ระดับ 3 (ดี)", scoreRange: "แสดงพฤติกรรมหรือสมรรถนะได้สม่ำเสมอตามเกณฑ์ที่กำหนด" },
        { level: "ระดับ 2 (พอใช้)", scoreRange: "แสดงพฤติกรรมหรือสมรรถนะได้เป็นบางครั้งเมื่อมีคำแนะนำ" },
        { level: "ระดับ 1 (ปรับปรุง)", scoreRange: "แสดงพฤติกรรมหรือสมรรถนะน้อยมาก ต้องได้รับการกระตุ้นเตือนอยู่เสมอ" },
      ],
    },
  ];

  const passingCriteria = {
    individual: "นักเรียนต้องผ่านเกณฑ์การประเมินทุกด้าน ไม่ต่ำกว่าระดับคุณภาพ 3 (ดี) ขึ้นไป (ได้คะแนนร้อยละ 70 ขึ้นไป)",
    group: "นักเรียนไม่น้อยกว่าร้อยละ 80 ของจำนวนนักเรียนทั้งหมด ต้องผ่านเกณฑ์การประเมินไม่ต่ำกว่าระดับคุณภาพ 3 (ดี)",
  };

  // DOC-6B: บันทึกหลังสอนและความเห็นครูพี่เลี้ยงต้องมาจากผู้กรอกจริง — แผนใหม่ทุกช่องว่าง (ไม่มีคำอนุมัติหรือสถิติสมมุติ)
  const postNotes: MasterPostNotes = {
    mentorFeedback: "",
    totalStudents: "",
    passedCount: "",
    passedPercent: "",
    failedCount: "",
    failedPercent: "",
    issues: [],
    kpaSummary: {
      kPassed: "",
      kPassedPercent: "",
      kFailed: "",
      kFailedPercent: "",
      pPassed: "",
      pPassedPercent: "",
      pFailed: "",
      pFailedPercent: "",
      aPassed: "",
      aPassedPercent: "",
      aFailed: "",
      aFailedPercent: "",
      compPassed: "",
      compPassedPercent: "",
      compFailed: "",
      compFailedPercent: "",
      charPassed: "",
      charPassedPercent: "",
      charFailed: "",
      charFailedPercent: "",
    },
    observationsAndProblems: "",
    suggestionsAndSolutions: "",
    improvementsAfterFix: "",
  };

  // ใบงานและแบบฝึกหัด 5 ข้อ (Dynamic ตามวิชา ระดับชั้น และหัวข้อเรื่อง)
  const worksheet: WorksheetContent = {
    title: `ใบงานกิจกรรม: เรื่อง ${topic}`,
    description: `คำชี้แจง: ให้นักเรียนศึกษาความรู้เรื่อง "${topic}" (รายวิชา${subject} ชั้น${gradeLevel}) แล้วเลือกคำตอบที่ถูกต้องที่สุด หรือเขียนอธิบายคำตอบให้สมบูรณ์`,
    questions: [
      {
        id: 1,
        question: `ข้อใดกล่าวถึงความหมายหรือแนวคิดสำคัญของเรื่อง "${topic}" ในวิชา${subject} ได้ถูกต้องที่สุด?`,
        type: "choice",
        choices: [
          `ก. เป็นหลักการและองค์ความรู้สำคัญในหน่วย "${unit}" ที่สามารถนำไปประยุกต์ใช้ในชีวิตจริงได้`,
          `ข. เป็นข้อมูลที่ไม่เกี่ยวข้องกับรายวิชา${subject} และไม่สามารถตรวจสอบได้`,
          `ค. เป็นเรื่องที่เกิดขึ้นเฉพาะในจินตนาการ ไม่สามารถนำมาปฏิบัติจริงได้`,
          `ง. ไม่มีข้อใดกล่าวถูกต้องเกี่ยวกับเรื่อง "${topic}"`,
        ],
        correctAnswer: `ก. เป็นหลักการและองค์ความรู้สำคัญในหน่วย "${unit}" ที่สามารถนำไปประยุกต์ใช้ในชีวิตจริงได้`,
        explanation: `เรื่อง "${topic}" เป็นสาระสำคัญตามตัวชี้วัดระดับชั้น${gradeLevel} ที่มุ่งเน้นให้ผู้เรียนเข้าใจและนำไปใช้ได้จริง`,
      },
      {
        id: 2,
        question: `ในการปฏิบัติกิจกรรมการเรียนรู้เรื่อง "${topic}"${customReq ? ` (${customReq})` : ""} ข้อใดเป็นวิธีการที่ช่วยให้เกิดความเข้าใจได้ดีที่สุด?`,
        type: "choice",
        choices: [
          `ก. สังเกต วิเคราะห์ ลงมือปฏิบัติจริง และแลกเปลี่ยนเรียนรู้ร่วมกับเพื่อนในชั้นเรียน`,
          `ข. ท่องจำเฉพาะหัวข้อโดยไม่ฝึกปฏิบัติหรือทำใบงาน`,
          `ค. คาดเดาคำตอบล่วงหน้าโดยไม่ต้องศึกษาข้อมูลประกอบ`,
          `ง. คัดลอกคำตอบของเพื่อนโดยไม่ร่วมทำกิจกรรม`,
        ],
        correctAnswer: `ก. สังเกต วิเคราะห์ ลงมือปฏิบัติจริง และแลกเปลี่ยนเรียนรู้ร่วมกับเพื่อนในชั้นเรียน`,
        explanation: "การเรียนรู้แบบ Active Learning ช่วยให้ผู้เรียนสร้างองค์ความรู้ได้ด้วยตนเองผ่านการปฏิบัติจริง",
      },
      {
        id: 3,
        question: `ข้อใดคือประโยชน์ของการนำความรู้เรื่อง "${topic}" ไปประยุกต์ใช้ในชีวิตประจำวัน?`,
        type: "choice",
        choices: [
          `ก. ช่วยให้วิเคราะห์ แก้ปัญหา และตัดสินใจในสถานการณ์ต่าง ๆ ได้อย่างถูกต้องเหมาะสม`,
          `ข. ใช้สำหรับการตอบคำถามในห้องเรียนเพียงอย่างเดียว`,
          `ค. ทำให้ไม่ต้องเรียนรู้เรื่องอื่น ๆ ในวิชา${subject} อีก`,
          `ง. ไม่มีผลต่อการพัฒนาทักษะของผู้เรียน`,
        ],
        correctAnswer: `ก. ช่วยให้วิเคราะห์ แก้ปัญหา และตัดสินใจในสถานการณ์ต่าง ๆ ได้อย่างถูกต้องเหมาะสม`,
        explanation: `การประยุกต์ใช้ความรู้เรื่อง "${topic}" ช่วยพัฒนาสมรรถนะการคิดและการแก้ปัญหาในชีวิตจริง`,
      },
      {
        id: 4,
        question: `ให้นักเรียนสรุปสาระสำคัญของเรื่อง "${topic}" ตามความเข้าใจของตนเอง พร้อมยกตัวอย่างประกอบอย่างน้อย 1 ตัวอย่าง`,
        type: "written",
        correctAnswer: `แนวคำตอบ: นักเรียนอธิบายหลักการสำคัญของเรื่อง "${topic}" ได้ถูกต้องตามเนื้อหาที่เรียนในชั้น${gradeLevel} พร้อมยกตัวอย่างที่สอดคล้องกัน`,
        explanation: "เกณฑ์การให้คะแนน: สรุปหลักการถูกต้อง (2 คะแนน) และยกตัวอย่างสอดคล้องกับเนื้อหา (1 คะแนน) รวม 3 คะแนน",
      },
      {
        id: 5,
        question: `นักเรียนสามารถนำความรู้และทักษะที่ได้จากกิจกรรมเรื่อง "${topic}" ไปประยุกต์ใช้ในชีวิตประจำวันหรือแนะนำเพื่อนได้อย่างไร?`,
        type: "written",
        correctAnswer: `แนวคำตอบ: นำหลักการของเรื่อง "${topic}" ไปใช้ในการเรียน การทำงาน และการแก้ปัญหาในชีวิตประจำวัน รวมถึงอธิบายแบ่งปันความรู้ให้เพื่อนเข้าใจ`,
        explanation: "ประเมินการเชื่อมโยงความรู้สู่การนำไปใช้จริง (K-P-A) และสมรรถนะการสื่อสาร",
      },
    ],
  };

  return {
    planNumber,
    subjectCode,
    teachingDate,
    teachingDuration,
    semester,
    academicYear,
    teacherName,
    teacherCode,
    schoolName,
    standards: standardsFormatted,
    keyConcept,
    learningContent,
    content: learningContent,
    learningBullets,
    objectives,
    competencies: allCompetencies,
    characteristics: allCharacteristics,
    pedagogyTitle,
    introSteps,
    instructionSteps,
    conclusionSteps,
    activities,
    media,
    studentTasks,
    assessmentTable,
    assessment,
    worksheetScoreBoxes,
    rubric,
    masterRubricTable,
    scoreBreakdowns,
    passingCriteria,
    postNotes,
    worksheet,
  };
}

/* ───────────────────────── Export (Word / Print) ───────────────────────── */

export const esc = (s: unknown) => htmlText(s).replace(/\n/g, "<br/>");

const hasValue = (val: unknown): boolean => {
  if (val === undefined || val === null) return false;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "number") return !isNaN(val);
  return true;
};

export const sanitizeStringList = (input: unknown): string[] => {
  if (!input) return [];
  if (Array.isArray(input)) {
    const list: string[] = [];
    for (const item of input) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed.length > 0) list.push(trimmed);
      } else if (typeof item === "number" && !isNaN(item)) {
        list.push(String(item));
      }
    }
    return list;
  }
  if (typeof input === "string") {
    return input
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
};

/** สร้าง HTML เอกสารแผนการจัดการเรียนรู้ 10 หน้าเต็ม ตรงตาม Master Template ต้นแบบ 100% */
export function buildPlanDocumentHtml(
  input: LessonPlanInput,
  plan: LessonPlanContent,
  explicitSchoolName?: string
): string {
  const p = plan || ({} as Partial<LessonPlanContent>);
  const inGrade = input?.gradeLevel || "ป.1";
  const inSubject = input?.subject || "วิทยาศาสตร์และเทคโนโลยี";
  const inTopic = input?.topic || p.worksheet?.title?.replace(/^ใบงานกิจกรรม:\s*เรื่อง\s*/, "") || "หัวข้อการเรียนรู้";
  const inUnit = input?.unit || `หน่วยการเรียนรู้เรื่อง ${inTopic}`;
  // DOC-6B: ไม่มีชื่อ/รหัสครู → เส้นให้เขียนด้วยมือ ไม่แต่งชื่อหรือรหัส
  // DOC-6D1: ค่าว่างที่ครูล้างใน input คงว่าง (ไม่ย้อนไปใช้ค่าเก่าใน plan)
  const author = resolvePlanAuthor(input, p);
  const inTeacher = author.teacherName || BLANK_FILL_LINE;
  const inCode = author.teacherCode || BLANK_FILL_LINE;
  const inSubCode = input?.subjectCode || p.subjectCode || getAutoSubjectCode(inSubject, inGrade);
  const inDate = input?.teachingDate || p.teachingDate || getCurrentThaiDate();
  const inDuration = input?.teachingDuration || p.teachingDuration || (input?.timeLabel || `เวลา ${(input?.hours || 1) * 50} นาที / ${input?.hours || 1} คาบ`);
  const inSem = input?.semester || p.semester || "1";
  const inYear = input?.academicYear || p.academicYear || getCurrentBuddhistYear();
  const inPlanNum = input?.planNumber || p.planNumber || 1;
  // DOC-6C: โรงเรียนตามที่ครูกรอกในแผน ไม่มี → เส้นให้เขียนด้วยมือ (ห้ามเติมป้าย/ชื่อเดโม)
  const resolvedSchool =
    explicitSchoolName?.trim() ||
    resolvePlanSchoolName(input, p) ||
    BLANK_FILL_LINE;

  // 🛡️ Safe fallbacks for nested objects
  const safeObjectives = p.objectives || { k: "", p: "", a: "" };
  const safePassingCriteria = p.passingCriteria || {
    individual: "ผ่านเกณฑ์การประเมินระดับคุณภาพ 2 (พอใช้) ขึ้นไป หรือได้คะแนนไม่ต่ำกว่าร้อยละ 60",
    group: "ผ่านเกณฑ์การประเมินระดับคุณภาพ 2 (พอใช้) ขึ้นไป ทุกรายการประเมิน",
  };

  // 🛡️ DOC-3B2: ดึงสมรรถนะและคุณลักษณะจากข้อมูลแผนจริง ไม่ใช้ชุด checkbox hardcode
  const competenciesList = sanitizeStringList(p.competencies);
  const characteristicsList = sanitizeStringList(p.characteristics);

  // 🛡️ DOC-3B1: ไม่สร้างข้อมูลสถิติหรือผลการสอนสมมุติเมื่อครูยังไม่ได้บันทึก
  const postNotes = p && typeof p.postNotes === "object" && p.postNotes !== null ? p.postNotes : undefined;
  const kpa = postNotes && typeof postNotes.kpaSummary === "object" && postNotes.kpaSummary !== null ? postNotes.kpaSummary : undefined;
  const hasPostNotesOutcome = Boolean(
    postNotes &&
      (hasValue(postNotes.totalStudents) ||
        hasValue(postNotes.observationsAndProblems) ||
        hasValue(postNotes.suggestionsAndSolutions) ||
        hasValue(postNotes.improvementsAfterFix) ||
        hasValue(postNotes.mentorFeedback) ||
        kpa)
  );

  const totalStudentsDisplay = hasValue(postNotes?.totalStudents)
    ? `${esc(postNotes!.totalStudents)} คน`
    : "ยังไม่ได้บันทึก";

  const renderKpaLine = (
    label: string,
    passedVal?: unknown,
    passedPctVal?: unknown,
    failedVal?: unknown,
    failedPctVal?: unknown
  ) => {
    const hasP = hasValue(passedVal);
    const hasPPct = hasValue(passedPctVal);
    const hasF = hasValue(failedVal);
    const hasFPct = hasValue(failedPctVal);

    if (!hasP && !hasPPct && !hasF && !hasFPct) {
      return `• <b>${label}:</b> ยังไม่ได้บันทึก`;
    }

    const passedText = hasP
      ? `${esc(passedVal)} คน${hasPPct ? ` (คิดเป็นร้อยละ ${esc(passedPctVal)})` : ""}`
      : "ยังไม่ได้บันทึก";
    const failedText = hasF
      ? `${esc(failedVal)} คน${hasFPct ? ` (ร้อยละ ${esc(failedPctVal)})` : ""}`
      : "ยังไม่ได้บันทึก";

    return `• <b>${label}:</b> ผ่านเกณฑ์ ${passedText} / ไม่ผ่าน ${failedText}`;
  };

  const unitSequence = getUnitSequenceRoadmap(inTopic, inSubject, inGrade, inPlanNum);
  const nextPlanInfo = unitSequence.find((s) => s.planNumber === inPlanNum + 1) || unitSequence[unitSequence.length - 1];

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8"/>
<title>แผนการจัดการเรียนรู้ที่ ${inPlanNum} ${esc(inTopic)}</title>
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
  h1.title {
    font-size: 18pt;
    font-weight: bold;
    text-align: center;
    margin: 0 0 10pt 0;
  }
  h2.sec-heading {
    font-size: 16pt;
    font-weight: bold;
    margin: 10pt 0 4pt 0;
  }
  h3.sub-heading {
    font-size: 16pt;
    font-weight: bold;
    margin: 6pt 0 2pt 0;
  }
  p {
    margin: 0 0 6pt 0;
    text-align: justify;
    text-justify: inter-cluster;
  }
  .indent {
    text-indent: 1.5cm;
  }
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
    margin: 6pt 0 12pt 0;
  }
  table.content-table th, table.content-table td {
    border: 1px solid #000;
    padding: 4pt 6pt;
    font-size: 14pt;
    vertical-align: top;
  }
  table.content-table th {
    background-color: #f2f2f2;
    text-align: center;
    font-weight: bold;
  }
  .score-box {
    border: 1.5px solid #000;
    padding: 8pt 14pt;
    margin: 8pt 0 14pt 0;
    background: #fff;
  }
  .score-box-title {
    font-weight: bold;
    font-size: 16pt;
    margin-bottom: 4pt;
  }
  .checkbox-row {
    margin: 2pt 0;
    font-size: 15pt;
  }
  ul.bullet-list {
    margin: 2pt 0 6pt 24pt;
    padding: 0;
  }
  ul.bullet-list li {
    margin-bottom: 2pt;
    font-size: 15pt;
  }
  .sign-table {
    width: 100%;
    margin-top: 24pt;
    border-collapse: collapse;
  }
  .sign-table td {
    border: none;
    text-align: center;
    font-size: 15pt;
    padding: 8pt;
    vertical-align: top;
  }
  .dots {
    border-bottom: 1px dotted #333;
    display: inline-block;
    min-width: 160px;
    height: 14pt;
  }
  @media print {
    body { margin: 0; }
    .page { page-break-after: always !important; break-after: page !important; }
    .page:last-child { page-break-after: avoid !important; break-after: avoid !important; }
  }
</style>
</head>
<body>

<!-- ══════════════════════════════════════════════════
     PAGE 1: Master Header & Sections 1 - 3
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 1 จาก 10</div>
  <h1 class="title">แผนการจัดการเรียนรู้ที่ ${inPlanNum}</h1>

  <table class="meta-table">
    <tr>
      <td style="width: 50%;">
        <b>กลุ่มสาระการเรียนรู้</b> ${esc(inSubject)}<br/>
        <b>รหัสวิชา</b> ${esc(inSubCode)} <b>รายวิชา</b> ${esc(inSubject)}<br/>
        <b>หน่วยการเรียนรู้ที่ 1</b> เรื่อง ${esc(inUnit)}<br/>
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
        <b>ชื่อผู้สอน</b> ${esc(inTeacher)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <b>สถานศึกษา</b> ${esc(resolvedSchool)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <b>รหัสประจำตัว</b> ${esc(inCode)}
      </td>
    </tr>
  </table>

  <h2 class="sec-heading">1. มาตรฐานการเรียนรู้ / ตัวชี้วัด</h2>
  <p>${esc(p.standards)}</p>

  <h2 class="sec-heading">2. สาระสำคัญ / ความคิดรวบยอด</h2>
  <p class="indent">${esc(p.keyConcept)}</p>

  <h2 class="sec-heading">3. สาระการเรียนรู้</h2>
  <p>${esc(p.learningContent)}</p>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 2: Sections 4 - 7 (Intro Phase)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 2 จาก 10</div>
  <h2 class="sec-heading">4. จุดประสงค์การเรียนรู้</h2>
  <p style="margin-left: 18pt;">
    <b>4.1 ด้านความรู้ (K) :</b> ${esc(cleanObjectiveText(safeObjectives.k))}<br/>
    <b>4.2 ด้านทักษะ/กระบวนการ (P) :</b> ${esc(cleanObjectiveText(safeObjectives.p))}<br/>
    <b>4.3 ด้านเจตคติ (A) :</b> ${esc(cleanObjectiveText(safeObjectives.a))}
  </p>

  <h2 class="sec-heading">5. สมรรถนะสำคัญของผู้เรียน</h2>
  <div style="margin-left: 18pt;">
    ${competenciesList.length > 0
      ? competenciesList.map((comp) => `<p>${esc(comp)}</p>`).join("")
      : "<p>ยังไม่ได้ระบุ</p>"}
  </div>

  <h2 class="sec-heading">6. คุณลักษณะอันพึงประสงค์</h2>
  <div style="margin-left: 18pt;">
    ${characteristicsList.length > 0
      ? characteristicsList.map((ch) => `<p>${esc(ch)}</p>`).join("")
      : "<p>ยังไม่ได้ระบุ</p>"}
  </div>

  <h2 class="sec-heading">7. กิจกรรมการเรียนรู้ (รูปแบบการจัดการเรียนรู้: ${esc(p.pedagogyTitle || "Active Learning")})</h2>
  <h3 class="sub-heading">ขั้นนำเข้าสู่บทเรียน</h3>
  <div style="margin-left: 18pt;">
    ${(p.introSteps || []).map((s) => `
      <p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>
      ${s.subBullets ? `<div style="margin-left: 18pt; margin-bottom: 6pt;">${s.subBullets.map((b) => `<div>${esc(b)}</div>`).join("")}</div>` : ""}
    `).join("")}
  </div>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 3: Sections 7 (Instruction & Conclusion) - 9
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 3 จาก 10</div>
  <h3 class="sub-heading">ขั้นนำเสนอเนื้อหาสาระ หรือขั้นสอน</h3>
  <div style="margin-left: 18pt;">
    ${(p.instructionSteps || []).map((s) => `
      <p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>
      ${s.subBullets ? `<div style="margin-left: 18pt; margin-bottom: 6pt;">${s.subBullets.map((b) => `<div>${esc(b)}</div>`).join("")}</div>` : ""}
    `).join("")}
  </div>

  <h3 class="sub-heading">ขั้นสรุป</h3>
  <div style="margin-left: 18pt;">
    ${(p.conclusionSteps || []).map((s) => `
      <p><b>${s.stepNumber}.</b> ${esc(s.description)}</p>
      ${s.subBullets ? `<div style="margin-left: 18pt; margin-bottom: 6pt;">${s.subBullets.map((b) => `<div>${esc(b)}</div>`).join("")}</div>` : ""}
    `).join("")}
  </div>

  <h2 class="sec-heading">8. สื่อ / แหล่งการเรียนรู้ / นวัตกรรม</h2>
  <ul class="bullet-list">
    ${(p.media || []).map((m) => `<li>${esc(m)}</li>`).join("")}
  </ul>

  <h2 class="sec-heading">9. ชิ้นงานหรือภาระของผู้เรียน</h2>
  <ul class="bullet-list">
    ${(p.studentTasks || []).map((t) => `<li>${esc(t)}</li>`).join("")}
  </ul>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 4: Section 10.1 Assessment Table (5 Columns)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 4 จาก 10</div>
  <h2 class="sec-heading">10. การวัดและประเมินผล</h2>
  <h3 class="sub-heading">10.1 การวัดผล</h3>

  <table class="content-table">
    <thead>
      <tr>
        <th style="width: 26%;">จุดประสงค์การเรียนรู้</th>
        <th style="width: 22%;">ภาระงาน / ชิ้นงาน</th>
        <th style="width: 17%;">วิธีการวัด</th>
        <th style="width: 17%;">เครื่องมือวัด</th>
        <th style="width: 18%;">เกณฑ์การประเมิน</th>
      </tr>
    </thead>
    <tbody>
      ${(p.assessmentTable || []).map((row) => `
        <tr>
          <td><b>${esc(row.aspect)}</b></td>
          <td>${esc(row.task)}</td>
          <td>${esc(row.method)}</td>
          <td>${esc(row.tool)}</td>
          <td>${esc(row.criteria)}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 5: Section 10.2 Rubrics (Worksheets 2 & 1)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 5 จาก 10</div>
  <h3 class="sub-heading">10.2 เกณฑ์การประเมินผล (รูบริกส์)</h3>

  ${(p.worksheetScoreBoxes || []).map((box) => `
    <h3 class="sub-heading">${esc(box.aspectTitle)}</h3>
    <div class="score-box">
      <div class="score-box-title">${esc(box.sheetName)} (คะแนนเต็ม ${box.totalScore} คะแนน)</div>
      <table style="width: 100%; border-collapse: collapse; font-size: 15pt; margin: 6pt 0;">
        ${box.scoreRanges.map((sr) => `
          <tr>
            <td style="width: 45%; padding: 3pt 0;">${esc(sr.range)}</td>
            <td style="width: 55%; padding: 3pt 0;">${esc(sr.meaning)}</td>
          </tr>
        `).join("")}
      </table>
      <div style="font-weight: bold; margin-top: 6pt; font-size: 14pt;">${esc(box.passNote)}</div>
    </div>
  `).join("")}
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 6: Attitude Rubric Table & Knowledge Scale
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 6 จาก 10</div>
  <h3 class="sub-heading">3) ด้านเจตคติ ด้านคุณลักษณะอันพึงประสงค์ และด้านสมรรถนะสำคัญของผู้เรียน</h3>

  <table class="content-table">
    <thead>
      <tr>
        <th style="width: 25%;">ประเด็นการประเมิน</th>
        <th style="width: 18.75%;">4 (ดีมาก)</th>
        <th style="width: 18.75%;">3 (ดี)</th>
        <th style="width: 18.75%;">2 (พอใช้)</th>
        <th style="width: 18.75%;">1 (ปรับปรุง)</th>
      </tr>
    </thead>
    <tbody>
      ${(p.masterRubricTable || []).map((row) => `
        <tr>
          <td><b>${esc(row.aspect)}</b></td>
          <td>${esc(row.level4)}</td>
          <td>${esc(row.level3)}</td>
          <td>${esc(row.level2)}</td>
          <td>${esc(row.level1)}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <h3 class="sub-heading" style="margin-top: 14pt;">เกณฑ์การให้คะแนนระดับคุณภาพ (ด้านความรู้)</h3>
  <table class="content-table">
    <thead>
      <tr>
        <th style="width: 30%;">ระดับคุณภาพ</th>
        <th style="width: 70%;">เกณฑ์การพิจารณาคะแนน</th>
      </tr>
    </thead>
    <tbody>
      ${((p.scoreBreakdowns && p.scoreBreakdowns[0]?.ranges) || []).map((r) => `
        <tr>
          <td style="text-align: center; font-weight: bold;">${esc(r.level)}</td>
          <td>${esc(r.scoreRange)}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 7: Score Scales (P, A, Competency) & Passing Rules
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 7 จาก 10</div>
  ${(p.scoreBreakdowns || []).slice(1).map((scale) => `
    <h3 class="sub-heading">${esc(scale.title)}</h3>
    <table class="content-table" style="margin-bottom: 8pt;">
      <thead>
        <tr>
          <th style="width: 30%;">ระดับคุณภาพ</th>
          <th style="width: 70%;">เกณฑ์การพิจารณาคะแนน</th>
        </tr>
      </thead>
      <tbody>
        ${scale.ranges.map((r) => `
          <tr>
            <td style="text-align: center; font-weight: bold;">${esc(r.level)}</td>
            <td>${esc(r.scoreRange)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `).join("")}

  <h3 class="sub-heading" style="margin-top: 12pt;">เกณฑ์การตัดสินระดับคุณภาพ</h3>
  <div style="margin-left: 18pt; font-size: 15pt;">
    <p><b>1. เกณฑ์การตัดสินรายบุคคล:</b> ${esc(safePassingCriteria.individual || "ผ่านเกณฑ์ระดับคุณภาพ 2 (พอใช้) ขึ้นไป หรือได้คะแนนไม่ต่ำกว่าร้อยละ 60")}</p>
    <p><b>2. เกณฑ์การตัดสินรายกลุ่ม/ภาพรวม:</b> ${esc(safePassingCriteria.group || "ผ่านเกณฑ์ระดับคุณภาพ 2 (พอใช้) ขึ้นไป ร้อยละ 80 ของจำนวนนักเรียนทั้งหมด")}</p>
  </div>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 8: Mentor Comments & Post Notes (Part 1)
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 8 จาก 10</div>
  <h2 class="sec-heading">1. ความคิดเห็นและข้อเสนอแนะของครูพี่เลี้ยง</h2>
  <div style="border: 1px solid #000; padding: 10pt 14pt; margin: 8pt 0 14pt 0; min-height: 80pt;">
    <p>${hasValue(postNotes?.mentorFeedback) ? esc(postNotes!.mentorFeedback) : "ยังไม่ได้บันทึก"}</p>
  </div>

  <table class="sign-table" style="margin-top: 10pt; margin-bottom: 20pt;">
    <tr>
      <td style="width: 50%;"></td>
      <td style="width: 50%;">
        ลงชื่อ <span class="dots"></span> ครูพี่เลี้ยง<br/>
        (............................................................)<br/>
        ตำแหน่ง ${BLANK_FILL_LINE}<br/>
        วันที่ ...... เดือน ........................ พ.ศ. ..........
      </td>
    </tr>
  </table>

  <h2 class="sec-heading">2. บันทึกผลหลังการสอน</h2>
  <h3 class="sub-heading">2.1 ผลการเรียนรู้</h3>
  <p class="indent">${hasPostNotesOutcome ? `นักเรียนสามารถเรียนรู้และเข้าใจเนื้อหาเรื่อง ${esc(inTopic)} บรรลุตามจุดประสงค์การเรียนรู้ที่กำหนดไว้` : "ยังไม่ได้บันทึก"}</p>

  <h3 class="sub-heading">2.2 สรุปผลภาพรวม</h3>
  <p style="margin-left: 18pt;">
    จำนวนนักเรียนทั้งหมด ${totalStudentsDisplay}<br/>
    ${renderKpaLine("ด้านความรู้ (K)", kpa?.kPassed, kpa?.kPassedPercent, kpa?.kFailed, kpa?.kFailedPercent)}<br/>
    ${renderKpaLine("ด้านทักษะ/กระบวนการ (P)", kpa?.pPassed, kpa?.pPassedPercent, kpa?.pFailed, kpa?.pFailedPercent)}
  </p>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 9: Post Notes (Part 2) & Teacher Signature
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 9 จาก 10</div>
  <p style="margin-left: 18pt;">
    ${renderKpaLine("ด้านเจตคติ (A)", kpa?.aPassed, kpa?.aPassedPercent, kpa?.aFailed, kpa?.aFailedPercent)}<br/>
    ${renderKpaLine("ด้านสมรรถนะสำคัญ", kpa?.compPassed, kpa?.compPassedPercent, kpa?.compFailed, kpa?.compFailedPercent)}<br/>
    ${renderKpaLine("ด้านคุณลักษณะอันพึงประสงค์", kpa?.charPassed, kpa?.charPassedPercent, kpa?.charFailed, kpa?.charFailedPercent)}
  </p>

  <h3 class="sub-heading">2.3 ข้อสังเกต / ปัญหาที่พบในการจัดการเรียนรู้</h3>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 4pt 0 10pt 0;">
    <p>${hasValue(postNotes?.observationsAndProblems) ? esc(postNotes!.observationsAndProblems) : "ยังไม่ได้บันทึก"}</p>
  </div>

  <h3 class="sub-heading">2.4 ข้อเสนอแนะ / แนวทางการแก้ไขปัญหา</h3>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 4pt 0 10pt 0;">
    <p>${hasValue(postNotes?.suggestionsAndSolutions) ? esc(postNotes!.suggestionsAndSolutions) : "ยังไม่ได้บันทึก"}</p>
  </div>

  <h3 class="sub-heading">2.5 ผลการพัฒนาหลังแก้ไขปัญหา</h3>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 4pt 0 10pt 0;">
    <p>${hasValue(postNotes?.improvementsAfterFix) ? esc(postNotes!.improvementsAfterFix) : "ยังไม่ได้บันทึก"}</p>
  </div>

  <h3 class="sub-heading">2.6 แนวทางการพัฒนาต่อเนื่องและเสนอแผนการจัดการเรียนรู้ลำดับต่อไป (แผนที่ ${inPlanNum + 1})</h3>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 4pt 0 10pt 0; background: #fafafa;">
    <p><b>เรื่องที่สอนในแผนลำดับต่อไป (แผนที่ ${inPlanNum + 1}):</b> ${esc(nextPlanInfo?.topicTitle || `การประยุกต์ใช้ความรู้เรื่อง ${inTopic}`)}<br/>
    <b>การเชื่อมโยงผลการเรียนรู้:</b> นำผลการประเมินจากแผนการจัดการเรียนรู้ที่ ${inPlanNum} เรื่อง "${esc(inTopic)}" ไปทบทวนในช่วงขั้นนำของแผนที่ ${inPlanNum + 1} โดยใช้รูปแบบการจัดการเรียนรู้ ${esc(nextPlanInfo?.recommendedPedagogy || "Active Learning")} เพื่อยกระดับสมรรถนะของผู้เรียนอย่างต่อเนื่อง</p>
  </div>

  <table class="sign-table" style="margin-top: 14pt;">
    <tr>
      <td style="width: 50%;"></td>
      <td style="width: 50%;">
        ลงชื่อ <span class="dots"></span> ครูผู้สอน<br/>
        (${esc(inTeacher)})<br/>
        ครูผู้สอนประจำรายวิชา${esc(inSubject)}<br/>
        ${esc(inDate)}
      </td>
    </tr>
  </table>
</div>

<!-- ══════════════════════════════════════════════════
     PAGE 10: Department & Leadership Approvals (5 Levels) + Unit Sequence
══════════════════════════════════════════════════ -->
<div class="page">
  <div class="page-num">หน้า 10 จาก 10</div>
  <div style="border: 1px solid #000; padding: 6pt 10pt; margin-bottom: 8pt; background: #f8fafc; font-size: 13.5pt;">
    <b>สรุปความต่อเนื่องของแผนการจัดการเรียนรู้ประจำหน่วย (${esc(inUnit)}):</b><br/>
    • <b>แผนปัจจุบัน (แผนที่ ${inPlanNum}):</b> เรื่อง ${esc(inTopic)} (${esc(p.pedagogyTitle || "Active Learning")})<br/>
    • <b>แผนลำดับต่อไปที่เสนอต่อเนื่อง (แผนที่ ${inPlanNum + 1}):</b> เรื่อง ${esc(nextPlanInfo?.topicTitle || "")} (${esc(nextPlanInfo?.recommendedPedagogy || "Active Learning")})
  </div>
  <h2 class="sec-heading">3. ความคิดเห็นของหัวหน้ากลุ่มสาระการเรียนรู้ / หัวหน้าสายชั้น</h2>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 6pt 0 10pt 0;">
    <div class="checkbox-row">◻ แผนการจัดการเรียนรู้มีความสอดคล้องตามมาตรฐานและตัวชี้วัด เห็นควรให้นำไปใช้จัดการเรียนรู้ได้</div>
    <div class="checkbox-row">◻ ข้อเสนอแนะเพิ่มเติม: .................................................................................................................................</div>
    <table class="sign-table" style="margin-top: 10pt;">
      <tr>
        <td style="width: 50%;"></td>
        <td style="width: 50%;">
          ลงชื่อ <span class="dots"></span><br/>
          (............................................................)<br/>
          หัวหน้ากลุ่มสาระการเรียนรู้${esc(inSubject)}<br/>
          วันที่ ...... เดือน ........................ พ.ศ. ..........
        </td>
      </tr>
    </table>
  </div>

  <h2 class="sec-heading" style="margin-top: 10pt;">4. ความคิดเห็นของฝ่ายวิชาการ</h2>
  <div style="border: 1px solid #000; padding: 8pt 12pt; margin: 6pt 0 10pt 0;">
    <div class="checkbox-row">◻ สอดคล้องตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐานและหลักสูตรสถานศึกษา</div>
    <div class="checkbox-row">◻ กิจกรรมการเรียนรู้เน้นผู้เรียนเป็นสำคัญ (Active Learning)</div>
    <div class="checkbox-row">◻ เห็นควรอนุมัติให้ใช้จัดการเรียนรู้ได้</div>
    <div class="checkbox-row">◻ ควรปรับปรุงแก้ไขก่อนนำไปใช้: ................................................................................................</div>
    <table class="sign-table" style="margin-top: 10pt;">
      <tr>
        <td style="width: 50%;"></td>
        <td style="width: 50%;">
          ลงชื่อ <span class="dots"></span><br/>
          (............................................................)<br/>
          รองผู้อำนวยการกลุ่มบริหารวิชาการ<br/>
          วันที่ ...... เดือน ........................ พ.ศ. ..........
        </td>
      </tr>
    </table>
  </div>

  <h2 class="sec-heading" style="margin-top: 10pt;">5. ความคิดเห็นและคำอนุมัติของผู้อำนวยการโรงเรียน</h2>
  <div style="border: 1.5px solid #000; padding: 10pt 14pt; margin: 6pt 0 10pt 0; background: #fafafa;">
    <div class="checkbox-row" style="font-weight: bold; font-size: 16pt;">◻ อนุมัติให้นำแผนการจัดการเรียนรู้นี้ไปใช้จัดการเรียนรู้ได้</div>
    <div class="checkbox-row">◻ ไม่อนุมัติ เนื่องจาก ................................................................................................................................</div>
    <table class="sign-table" style="margin-top: 14pt;">
      <tr>
        <td style="width: 50%;"></td>
        <td style="width: 50%;">
          ลงชื่อ <span class="dots"></span><br/>
          (............................................................)<br/>
          ผู้อำนวยการ${esc(resolvedSchool)}<br/>
          วันที่ ...... เดือน ........................ พ.ศ. ..........
        </td>
      </tr>
    </table>
  </div>
</div>

</body>
</html>`;
}

/** สร้าง HTML เอกสารใบงานและแบบฝึกหัด (สั่งพิมพ์ A4 หรือดาวน์โหลด Word) */
export function buildWorksheetDocumentHtml(
  input: LessonPlanInput,
  worksheet: WorksheetContent,
  includeAnswerKey = false,
  schoolName = "โรงเรียน........................................"
): string {
  const choicesHtml = (choices?: string[]) => {
    if (!choices || !choices.length) return "";
    return `<div style="margin-left: 18pt; margin-top: 4pt; display: grid; grid-template-columns: 1fr 1fr; gap: 6pt 12pt;">
      ${choices.map((c) => `<div><span style="display:inline-block; width:14pt; height:14pt; border:1px solid #444; border-radius:50%; vertical-align:middle; margin-right:4pt;"></span> ${esc(c)}</div>`).join("")}
    </div>`;
  };

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>${esc(worksheet.title)}</title>
<style>
  @page { size: A4; margin: 1.8cm; }
  body { font-family: "TH Sarabun New", "Sarabun", "Prompt", sans-serif; font-size: 16pt; line-height: 1.4; color: #111; }
  h1 { font-size: 19pt; text-align: center; margin: 0; }
  .head-box { border: 1.5px solid #333; border-radius: 8pt; padding: 10pt 14pt; margin: 8pt 0 14pt; background: #fafafa; }
  .meta-grid { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6pt; font-size: 14pt; margin-top: 6pt; }
  .instr { font-size: 14pt; margin: 6pt 0 12pt; font-style: italic; color: #333; }
  .q-item { margin-bottom: 14pt; page-break-inside: avoid; }
  .q-title { font-weight: bold; }
  .line-box { border-bottom: 1px dotted #666; height: 26pt; margin: 4pt 0; }
  .page-break { page-break-before: always; }
  .ans-badge { background: #dcfce7; color: #166534; padding: 2pt 8pt; border-radius: 4pt; font-weight: bold; font-size: 13pt; display: inline-block; margin-top: 4pt; }
</style></head>
<body>
  <h1>${esc(worksheet.title)}</h1>
  <div style="text-align: center; font-size: 14pt; color: #555;">${esc(schoolName)} · กลุ่มสาระการเรียนรู้${esc(input.subject)} ชั้น${esc(input.gradeLevel)}</div>

  <div class="head-box">
    <div class="meta-grid">
      <div><b>ชื่อ-นามสกุล:</b> ................................................................................</div>
      <div><b>ชั้น:</b> ${esc(input.gradeLevel)} / .........</div>
      <div><b>เลขที่:</b> ...........</div>
      <div><b>คะแนน:</b> ............. / 10</div>
    </div>
  </div>

  <div class="instr"><b>คำชี้แจง:</b> ${esc(worksheet.description)}</div>

  ${worksheet.questions
    .map(
      (q, i) => `
    <div class="q-item">
      <div class="q-title">ข้อที่ ${i + 1}. ${esc(q.question)}</div>
      ${
        q.type === "choice"
          ? choicesHtml(q.choices)
          : `<div style="margin-top: 6pt;">
              <div class="line-box"></div>
              <div class="line-box"></div>
            </div>`
      }
    </div>`
    )
    .join("")}

  ${
    includeAnswerKey
      ? `
  <div class="page-break"></div>
  <h1 style="color: #047857; margin-top: 14pt;">เฉลยใบงานสำหรับคุณครูผู้สอน (Answer Key)</h1>
  <div style="text-align: center; font-size: 14pt; color: #555; margin-bottom: 12pt;">${esc(worksheet.title)} · ชั้น${esc(input.gradeLevel)}</div>
  ${worksheet.questions
    .map(
      (q, i) => `
    <div class="q-item" style="border-left: 3px solid #10b981; padding-left: 10pt; margin-bottom: 12pt;">
      <div class="q-title">ข้อที่ ${i + 1}. ${esc(q.question)}</div>
      <div class="ans-badge">เฉลย: ${esc(q.correctAnswer)}</div>
      ${q.explanation ? `<div style="font-size: 13pt; color: #555; margin-top: 3pt;"><b>คำอธิบาย:</b> ${esc(q.explanation)}</div>` : ""}
    </div>`
    )
    .join("")}
  `
      : ""
  }
</body></html>`;
}

export interface ActivityWorksheetExportOptions {
  schoolName?: string;
  subject?: string;
  gradeLevel?: string;
  topic?: string;
  planNumber?: number | string;
  isTemplateDraft?: boolean;
  isTeacherEdited?: boolean;
}

/** 🛡️ DOC-4C2: สร้าง HTML เอกสารใบงานกิจกรรม (TypedWorksheet) สำหรับเปิดใน Microsoft Word (.doc) อย่างปลอดภัย 100% */
export function buildActivityWorksheetDocumentHtml(
  worksheet?: import("./thai-curriculum-brain").TypedWorksheet,
  options?: ActivityWorksheetExportOptions
): string {
  const ws = worksheet || {};
  const schoolName = options?.schoolName?.trim() || `โรงเรียน${BLANK_FILL_LINE}`;
  const subject = options?.subject?.trim() || "ทั่วไป";
  const gradeLevel = options?.gradeLevel?.trim() || "ประถมศึกษา";
  const topic = options?.topic?.trim() || "กิจกรรมการเรียนรู้";
  const planNumber = options?.planNumber ?? 1;

  // Determine badge state
  const isTeacherEdited = Boolean(options?.isTeacherEdited ?? ws.isTeacherEdited);
  const hasContent = Boolean(
    (ws.conceptCheck?.question && ws.conceptCheck.question.trim().length > 0) ||
    (ws.creativeTask && ((ws.creativeTask.scenario && ws.creativeTask.scenario.trim().length > 0) || (ws.creativeTask.drawingBoxPrompt && ws.creativeTask.drawingBoxPrompt.trim().length > 0))) ||
    (Array.isArray(ws.reflectionQuestions) && ws.reflectionQuestions.some((q) => typeof q === "string" && q.trim().length > 0))
  );
  const isTemplateDraft = Boolean(options?.isTemplateDraft ?? (!isTeacherEdited && !hasContent));

  let badgeLabel = "📄 เอกสารใบงานกิจกรรมการเรียนรู้";
  let badgeColor = "#2563eb";
  let badgeBg = "#eff6ff";
  let badgeBorder = "#bfdbfe";

  if (isTeacherEdited) {
    badgeLabel = "✏️ ใบงานที่ครูแก้ไข";
    badgeColor = "#0369a1";
    badgeBg = "#f0f9ff";
    badgeBorder = "#bae6fd";
  } else if (isTemplateDraft) {
    badgeLabel = "📋 แบบร่างเทมเพลตมาตรฐาน (ยังไม่ได้ผ่านการเจนด้วย AI)";
    badgeColor = "#b45309";
    badgeBg = "#fffbeb";
    badgeBorder = "#fde68a";
  }

  const title = ws.title?.trim() || `ใบงานกิจกรรม: เรื่อง ${topic}`;
  const instructions = ws.instructions?.trim() || "ให้นักเรียนปฏิบัติกิจกรรมและตอบคำถามต่อไปนี้ให้ถูกต้องและครบถ้วนสมบูรณ์";

  const hasConceptCheck = Boolean(ws.conceptCheck?.question && ws.conceptCheck.question.trim().length > 0);
  const hasCreativeTask = Boolean(
    ws.creativeTask &&
    ((ws.creativeTask.scenario && ws.creativeTask.scenario.trim().length > 0) ||
     (ws.creativeTask.drawingBoxPrompt && ws.creativeTask.drawingBoxPrompt.trim().length > 0))
  );
  const validReflectionQuestions = Array.isArray(ws.reflectionQuestions)
    ? ws.reflectionQuestions
        .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
        .map((q) => q.trim())
    : [];
  const hasReflection = validReflectionQuestions.length > 0;

  return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset='utf-8'/>
<title>${esc(title)}</title>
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
  @page { size: A4; margin: 2cm 1.5cm; }
  body { font-family: 'TH Sarabun New', 'TH Sarabun PSK', 'Sarabun', sans-serif; font-size: 16pt; line-height: 1.4; color: #111; padding: 1cm; }
  h1 { font-size: 20pt; text-align: center; font-weight: bold; margin-bottom: 2pt; margin-top: 0; }
  h2 { font-size: 17pt; text-align: center; font-weight: bold; margin-top: 2pt; margin-bottom: 4pt; }
  h3 { font-size: 16pt; font-weight: bold; margin-top: 14pt; margin-bottom: 4pt; }
  p, li { font-size: 16pt; margin: 4pt 0; }
  .badge { display: inline-block; padding: 2pt 8pt; font-size: 12pt; font-weight: bold; border-radius: 4pt; margin-bottom: 6pt; }
  .school-header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8pt; margin-bottom: 10pt; }
  .box { border: 1px solid #333; padding: 10pt; margin-top: 6pt; min-height: 80pt; background: #fff; }
  .drawing-box { border: 1.5px dashed #444; padding: 12pt; margin-top: 6pt; min-height: 140pt; background: #fafafa; }
  .rubric-table { width: 100%; border-collapse: collapse; margin-top: 14pt; font-size: 14pt; }
  .rubric-table th, .rubric-table td { border: 1px solid #000; padding: 6pt 8pt; text-align: left; }
  .rubric-table th { background-color: #f2f2f2; text-align: center; }
</style>
</head>
<body>
  <div class="school-header">
    <div style="text-align: center;">
      <span class="badge" style="background-color: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder};">${esc(badgeLabel)}</span>
    </div>
    <h1>${esc(schoolName)}</h1>
    <h2>${esc(title)}</h2>
    <p>ใบงานกิจกรรมประกอบแผนการจัดการเรียนรู้ที่ ${esc(planNumber)} · กลุ่มสาระการเรียนรู้${esc(subject)} ระดับชั้น${esc(gradeLevel)} · เรื่อง "${esc(topic)}"</p>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 10pt;">
    <tr>
      <td style="vertical-align: top; width: 65%;">
        <p><b>ชื่อ-สกุล:</b> ........................................................................................ <b>เลขที่:</b> ..........</p>
        <p><b>ชั้น:</b> ${esc(gradeLevel)} <b>วันที่:</b> ................................................................</p>
      </td>
      <td style="vertical-align: top; width: 35%; border: 1px solid #000; padding: 6pt 8pt; text-align: center;">
        <b>คะแนนที่ได้</b><br/>
        <span style="font-size: 20pt; font-weight: bold;">.........</span> / 10 คะแนน<br/>
        <span style="font-size: 13pt;">[ ] ผ่านเกณฑ์ &nbsp; [ ] ไม่ผ่านเกณฑ์</span>
      </td>
    </tr>
  </table>

  <p style="background-color: #f5f5f5; padding: 6pt 10pt; border-left: 4px solid #333; margin: 8pt 0 12pt;"><b>คำชี้แจง:</b> ${esc(instructions)}</p>

  ${hasConceptCheck ? `
  <h3>ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด</h3>
  <p><b>คำถาม:</b> ${esc(ws.conceptCheck!.question)}</p>
  <div class="box">
    <p><b>ตอบ:</b> ${esc(ws.conceptCheck!.answerPlaceholder || "....................................................................................................................................")}</p>
  </div>
  ` : ""}

  ${hasCreativeTask ? `
  <h3>ตอนที่ 2: ${esc(ws.creativeTask!.title || "กิจกรรมลงมือปฏิบัติ")}</h3>
  ${ws.creativeTask!.scenario?.trim() ? `<p>${esc(ws.creativeTask!.scenario)}</p>` : ""}
  <div class="drawing-box">
    <p style="white-space: pre-line; color: #444;">${esc(ws.creativeTask!.drawingBoxPrompt || "[ กรอบสำหรับวาดภาพ สรุปแผนผังความคิด หรือบันทึกผลการปฏิบัติ ]")}</p>
  </div>
  ` : ""}

  ${hasReflection ? `
  <h3>ตอนที่ 3: คำถามสะท้อนคิดและการนำไปใช้</h3>
  ${validReflectionQuestions.map((q, idx) => `
    <p style="margin-top: 8pt;"><b>${idx + 1}. ${esc(q)}</b></p>
    <p style="border-bottom: 1px dotted #888; height: 26pt; margin: 4pt 0 12pt;"></p>
  `).join("")}
  ` : ""}

  <h3 style="margin-top: 20pt;">เกณฑ์การประเมินใบงาน (Rubrics)</h3>
  <table class="rubric-table">
    <thead>
      <tr>
        <th style="width: 25%;">ประเด็นการประเมิน</th>
        <th style="width: 20%;">ดีมาก (4)</th>
        <th style="width: 20%;">ดี (3)</th>
        <th style="width: 20%;">พอใช้ (2)</th>
        <th style="width: 15%;">ปรับปรุง (1)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><b>1. ความถูกต้องของเนื้อหา</b></td>
        <td>เนื้อหาถูกต้องครบถ้วนสมบูรณ์ 90-100%</td>
        <td>เนื้อหาถูกต้องเป็นส่วนใหญ่ 70-89%</td>
        <td>เนื้อหาถูกต้องบางส่วน 50-69%</td>
        <td>เนื้อหาถูกต้องต่ำกว่า 50%</td>
      </tr>
      <tr>
        <td><b>2. ความคิดสร้างสรรค์/ทักษะ</b></td>
        <td>ออกแบบชิ้นงานประณีต เรียบร้อย ตรงประเด็น</td>
        <td>ทำงานได้เรียบร้อยตามขั้นตอนส่วนใหญ่</td>
        <td>ทำงานได้บางส่วน มีครูแนะนำ</td>
        <td>ต้องได้รับการช่วยเหลืออย่างใกล้ชิด</td>
      </tr>
      <tr>
        <td><b>3. ความตรงต่อเวลาและระเบียบ</b></td>
        <td>ส่งงานตรงเวลา ลายมืออ่านง่ายสะอาด</td>
        <td>ส่งงานตรงเวลา ลายมืออ่านง่าย</td>
        <td>ส่งงานช้ากว่ากำหนดเล็กน้อย</td>
        <td>ไม่ส่งงานตามกำหนดเวลา</td>
      </tr>
    </tbody>
  </table>
  <p style="font-size: 13pt; text-align: right; margin-top: 18pt;">
    ลงชื่อครูผู้สอน .............................................................. ผู้ประเมิน
  </p>
</body>
</html>`;
}
