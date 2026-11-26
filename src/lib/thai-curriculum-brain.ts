// 📌 หน้าที่: สมองกลหลัก AI วิเคราะห์หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน
// โฟกัส 100% ที่การสร้างและปรับปรุง "แผนการจัดการเรียนรู้ 10 องค์ประกอบ (ครบทั้ง 10 หน้า)" ให้ฉลาด ลึกซึ้ง และนำไปใช้สอนจริงได้ทันที
// เชื่อมต่อ Free Keyless LLM API ที่ https://text.pollinations.ai/openai (model: "openai", reasoning_effort: "low")

import {
  EMPTY_INPUT,
  cleanObjectiveText,
  generateTemplatePlan,
  getAutoSubjectCode,
  getCurrentBuddhistYear,
  getCurrentThaiDate,
  type LessonPlanContent,
  type LessonPlanInput,
  type MasterAssessmentRow,
  type MasterRubricRow,
  type MasterScoreScale,
  type MasterStepDetail,
  type WorksheetScoreBox,
} from "./lesson-plan";
import { SAMPLE_INDICATORS, SUBJECT_STANDARDS } from "./curriculum-standards";
import {
  buildTeacherDirectives,
  collectTeacherRequests,
  formatTeacherDirectives,
  resolveLessonPlanHours,
  resolveLessonPlanTimeLabel,
} from "./lesson-plan-directives";
import { pickAuthoredText } from "./lesson-plan-authorship";

export interface TypedExamQuestion {
  questionNumber: number;
  questionText: string;
  choices: string[];
  correctAnswer: string;
  explanation?: string;
}

export interface TypedExam {
  title?: string;
  totalQuestions?: number;
  questions: TypedExamQuestion[];
}

export interface TypedWorksheet {
  title?: string;
  instructions?: string;
  conceptCheck?: {
    question?: string;
    answerPlaceholder?: string;
  };
  creativeTask?: {
    title?: string;
    scenario?: string;
    drawingBoxPrompt?: string;
  };
  reflectionQuestions?: string[];
  imagePrompt?: string;
  isTeacherEdited?: boolean;
  editedAt?: string;
  source?: string;
}

// Legacy types kept for backward type compatibility in saved records
export type ActivityWorksheetContent = TypedWorksheet | Record<string, unknown>;
export type ExamContent = TypedExam | Record<string, unknown>;
export type ExamQuestion = TypedExamQuestion | Record<string, unknown>;

export interface BrainGenerationInput extends Partial<LessonPlanInput> {
  gradeLevel: string;
  subject: string;
  topic: string;
}

// 📌 ทำความสะอาดและกรองคำศัพท์ผิดเพี้ยน/คำหลอน (Zero-Hallucination Thai Language Sanitizer)
export function sanitizeThaiCurriculumText(text: string, _topic = ""): string {
  if (!text || typeof text !== "string") return "";
  let s = text;

  const replacements: [RegExp, string][] = [
    [/สลอก/g, "ตัวสะกด"],
    [/ตัวอักษรยึด/g, "พยัญชนะสะกด"],
    [/อักขระยึด/g, "พยัญชนะสะกด"],
    [/สัญลักษณ์ยึด/g, "พยัญชนะสะกด"],
    [/สัญญะตามกฎ/g, "หลักเกณฑ์ทางภาษา"],
    [/สัญญะ/g, "หลักภาษา"],
    [/กฎการเติมตัวสะกด/g, "หลักการใช้ตัวสะกด"],
    [/คำสัญญะ/g, "คำศัพท์"],
    [/การยึดคำ/g, "การประสมคำ"],
    [/การเติมเสียงยึด/g, "การออกเสียงตัวสะกด"],
    [/ตัวชี้นำคำ/g, "บริบทของคำ"],
    [/คำแปลกปลอม/g, "คำที่มีตัวสะกดไม่ตรงตามมาตรา"],
    [/สลักอักษร/g, "รูปพยัญชนะและสระ"],
    [/เช่น\s*เข้า\s*กลายเป็น\s*วี่/g, 'เช่น คำว่า "แมว" อยู่ในมาตราแม่เกอว'],
    [/เข้า\s*กลายเป็น\s*วี่/g, 'คำว่า "บ้าน" อยู่ในมาตราแม่กน'],
  ];

  for (const [pattern, rep] of replacements) {
    s = s.replace(pattern, rep);
  }

  s = s.replace(/[\uFFFD\uFEFF]/g, "");
  return s;
}

// 📌 Helper แปลงค่าใดๆ (string | array | object) ให้เป็นข้อความภาษาไทยที่สะอาด ไม่เกิด [object Object]
function toCleanText(val: unknown, fallback = ""): string {
  if (!val) return fallback;
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed || fallback;
  }
  if (Array.isArray(val)) {
    const lines = val
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          const code = obj.code || obj.standard_id || obj.id || "";
          const desc = obj.description || obj.text || obj.detail || obj.title || obj.content || "";
          if (code && desc) return `${code} ${desc}`.trim();
          return String(desc || code || "").trim();
        }
        return String(item || "").trim();
      })
      .filter(Boolean);
    return lines.length > 0 ? lines.join("\n") : fallback;
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    const parts: string[] = [];
    for (const [k, v] of Object.entries(obj)) {
      const str = toCleanText(v);
      if (str) parts.push(str);
    }
    return parts.length > 0 ? parts.join("\n") : fallback;
  }
  return String(val).trim() || fallback;
}

function toStringList(val: unknown, fallback: string[] = []): string[] {
  if (!val) return fallback;
  if (Array.isArray(val)) {
    const list = val
      .map((item) => toCleanText(item))
      .filter(Boolean);
    return list.length > 0 ? list : fallback;
  }
  if (typeof val === "string") {
    const list = val
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length > 0 ? list : fallback;
  }
  return fallback;
}

// 📌 Helper ดึงมาตรฐานการเรียนรู้และตัวชี้วัดจริงจากคลังหลักสูตรแกนกลางฯ
export function buildAuthenticStandardsText(input: BrainGenerationInput): string {
  const subject = input.subject || "วิทยาศาสตร์และเทคโนโลยี";
  const grade = input.gradeLevel || "ป.4";
  const topic = input.topic || "บทเรียน";
  const stdList = SUBJECT_STANDARDS[subject] || [];

  // เลือกมาตรฐานที่ครูติ๊กเลือก หรือค้นหามาตรฐานที่ตรงกับหัวข้อเรื่องมากที่สุด
  let matchedStds = stdList.filter((s) => input.standards?.includes(s.code));
  if (matchedStds.length === 0 && stdList.length > 0) {
    const topicLower = topic.toLowerCase();
    if (subject === "ภาษาไทย") {
      if (topicLower.includes("สะกด") || topicLower.includes("คำ") || topicLower.includes("ไวยากรณ์") || topicLower.includes("ประโยค") || topicLower.includes("อักษร") || topicLower.includes("สระ") || topicLower.includes("วรรณยุกต์")) {
        matchedStds = stdList.filter((s) => s.code === "ท 4.1" || s.code === "ท 1.1");
      } else if (topicLower.includes("เขียน") || topicLower.includes("เรียงความ") || topicLower.includes("จดหมาย")) {
        matchedStds = stdList.filter((s) => s.code === "ท 2.1");
      } else if (topicLower.includes("วรรณคดี") || topicLower.includes("กลอน") || topicLower.includes("นิทาน")) {
        matchedStds = stdList.filter((s) => s.code === "ท 5.1");
      }
    }
    if (matchedStds.length === 0) {
      matchedStds = [stdList[0]];
    }
  }

  const stdLines = matchedStds.length > 0
    ? matchedStds.map((s) => `มาตรฐาน ${s.code} (${s.strand}): ${s.description}`)
    : [`มาตรฐานการเรียนรู้กลุ่มสาระ${subject}: เข้าใจหลักการแนวคิดสำคัญและนำความรู้เรื่อง "${topic}" ไปใช้ในชีวิตประจำวันได้อย่างถูกต้อง`];

  const primaryCode = matchedStds[0]?.code || "ท 4.1";

  // ตัวชี้วัดชั้นปี
  let indLines: string[] = [];
  if (input.indicators && input.indicators.length > 0) {
    indLines = input.indicators.map((ind) => {
      const found = SAMPLE_INDICATORS.find((item) => item.code === ind);
      return found ? `• ${found.code} ${found.description}` : `• ${ind}`;
    });
  } else {
    const matchedInds = SAMPLE_INDICATORS.filter(
      (item) => matchedStds.some((s) => s.code === item.standardCode) && item.gradeLevel === grade
    );
    if (matchedInds.length > 0) {
      indLines = matchedInds.map((item) => `• ${item.code} ${item.description} (เน้นเรื่อง ${topic})`);
    } else {
      indLines = [
        `• ${primaryCode} ${grade}/1 อธิบายหลักการ ลักษณะสำคัญ และองค์ประกอบของเรื่อง "${topic}" ได้อย่างถูกต้อง`,
        `• ${primaryCode} ${grade}/2 จำแนก วิเคราะห์ และฝึกปฏิบัติทักษะเกี่ยวกับเรื่อง "${topic}" ไปประยุกต์ใช้ในการเรียนรู้และสื่อสารได้`,
      ];
    }
  }

  return `มาตรฐานการเรียนรู้:\n${stdLines.join("\n")}\n\nตัวชี้วัดชั้นปี (${grade}):\n${indLines.join("\n")}`;
}

// 📌 Helper ซ่อมแซม unescaped newlines ภายใน string literals ของ JSON
function repairUnescapedNewlinesInJson(str: string): string {
  let result = "";
  let inString = false;
  let escape = false;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (escape) {
      result += char;
      escape = false;
      continue;
    }
    if (char === "\\") {
      result += char;
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      result += char;
      continue;
    }
    if (inString && (char === "\n" || char === "\r")) {
      result += "\\n";
      continue;
    }
    result += char;
  }
  return result;
}

// 📌 Helper ปิดวงเล็บและ Quote ที่ค้างอยู่เมื่อ AI ส่งข้อความขาดท่อน
function balanceAndCloseJson(str: string): string {
  let inString = false;
  let escape = false;
  const stack: string[] = [];

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (char === "{" || char === "[") {
        stack.push(char === "{" ? "}" : "]");
      } else if (char === "}" || char === "]") {
        if (stack.length > 0 && stack[stack.length - 1] === char) {
          stack.pop();
        }
      }
    }
  }

  let repaired = str;
  if (inString) {
    repaired += '"';
  }
  repaired = repaired.replace(/,\s*$/, "");
  while (stack.length > 0) {
    repaired += stack.pop();
  }
  return repaired;
}

// 📌 ทำความสะอาด ซ่อมแซม และแปลง JSON ตอบกลับอย่างทนทานสูงสุด
export function cleanAndRepairJson(raw: string): unknown {
  if (!raw || typeof raw !== "string") return null;

  let text = raw.trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1].trim()) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  } else if (firstBrace !== -1) {
    text = text.slice(firstBrace);
  }

  try {
    return JSON.parse(text);
  } catch {}

  let sanitized = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  sanitized = repairUnescapedNewlinesInJson(sanitized);
  sanitized = sanitized
    .replace(/,\s*([\]}])/g, "$1")
    .replace(/([\]}"])\s*\n\s*(["{[])/g, "$1,$2")
    .replace(/([0-9]|true|false|null)\s*\n\s*(["{[])/g, "$1,$2")
    .replace(/\\'/g, "'");

  try {
    return JSON.parse(sanitized);
  } catch {}

  try {
    const balanced = balanceAndCloseJson(sanitized);
    if (balanced) {
      return JSON.parse(balanced);
    }
  } catch {}

  for (let i = sanitized.lastIndexOf("}"); i > firstBrace; i = sanitized.lastIndexOf("}", i - 1)) {
    try {
      return JSON.parse(sanitized.slice(0, i + 1));
    } catch {
      continue;
    }
  }

  return null;
}

// 📌 System Prompt โฟกัสเฉพาะการสร้างแผนการจัดการเรียนรู้ 10 องค์ประกอบมาตรฐาน ให้ฉลาด ลึกซึ้ง และครบทุกหัวข้อ
export function buildThaiCurriculumSystemPrompt(): string {
  return `คุณคือ "ดร.ปัญญา" ศึกษานิเทศก์เชี่ยวชาญพิเศษด้านหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560) ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน
หน้าที่ของคุณคือการเขียน "แผนการจัดการเรียนรู้ 10 องค์ประกอบ" ที่มีความลึกซึ้งทางวิชาการ มีเนื้อหาสาระจริง ยกตัวอย่างเนื้อหาจริง และออกแบบกิจกรรมการสอนที่ครูนำไปใช้สอนหน้าชั้นเรียนได้ทันที

กฎเหล็กสำคัญ:
1. ห้ามเขียนข้อความกว้างๆ หรือข้อความจำลองเด็ดขาด ต้องใส่เนื้อหาความรู้จริงของเรื่องที่สอน (เช่น ถ้าสอนเรื่อง "มาตราตัวสะกด" ต้องระบุแม่กง กม เกย เกอว กก กด กบ กน พร้อมตัวอย่างคำจริงในสาระการเรียนรู้และในขั้นสอน) และห้ามประดิษฐ์คำแปลกๆ ที่ไม่มีในพจนานุกรมราชบัณฑิตยสถาน เช่น 'สลอก', 'ตัวอักษรยึด', 'สัญญะตามกฎ' เด็ดขาด ต้องใช้ศัพท์วิชาการตามหลักสูตรแกนกลาง เช่น 'พยัญชนะต้น', 'สระ', 'วรรณยุกต์', 'ตัวสะกด', 'มาตราตัวสะกด'
2. ในส่วนกิจกรรมการเรียนรู้ (introSteps, instructionSteps, conclusionSteps) ทุกขั้นตอนต้องมี subBullets อย่างน้อย 2-4 ข้อย่อย ที่ระบุคำพูดครู คำถามกระตุ้นคิด แนวคำตอบนักเรียน และวิธีการจัดกิจกรรมอย่างชัดเจน
3. ตอบกลับเป็น JSON Object ภาษาไทยตามโครงสร้างด้านล่างทันที ห้ามมีข้อความอื่นนอก JSON:

{
  "standards": "มาตรฐานการเรียนรู้:\nมาตรฐาน [รหัส] [คำอธิบายมาตรฐาน]\n\nตัวชี้วัดชั้นปี:\n• [รหัสตัวชี้วัด] [คำอธิบายตัวชี้วัดที่ตรงกับเรื่องที่สอน]",
  "keyConcept": "อธิบายสาระสำคัญและความคิดรวบยอดของเรื่องที่สอนอย่างละเอียด 3-4 ประโยค เชื่อมโยงหลักการสำคัญและการนำไปใช้",
  "learningContent": "1. ความรู้หลัก: [อธิบายเนื้อหาและหลักการของเรื่องนี้โดยละเอียด พร้อมตัวอย่างจริง]\n2. ทักษะ/กระบวนการ: [ทักษะที่นักเรียนจะได้ฝึกปฏิบัติจริง]\n3. การประยุกต์ใช้: [การนำความรู้ไปใช้ในชีวิตประจำวัน]",
  "objectives": {
    "k": "อธิบาย/ระบุ/จำแนก [เนื้อหาความรู้เฉพาะของเรื่องนี้] ได้อย่างถูกต้อง",
    "p": "ปฏิบัติกิจกรรม/เขียน/วิเคราะห์ [ทักษะเฉพาะของเรื่องนี้และรีเควสครู] ได้อย่างคล่องแคล่ว",
    "a": "มีความกระตือรือร้น ใฝ่เรียนรู้ และเห็นคุณค่าของการนำความรู้เรื่อง [ชื่อเรื่อง] ไปใช้"
  },
  "competencies": [
    "1. ความสามารถในการสื่อสาร",
    "2. ความสามารถในการคิด",
    "4. ความสามารถในการใช้ทักษะชีวิต"
  ],
  "characteristics": [
    "3. มีวินัย",
    "4. ใฝ่เรียนรู้",
    "6. มุ่งมั่นในการทำงาน"
  ],
  "pedagogyTitle": "ชื่อรูปแบบการจัดการเรียนรู้ (เช่น Active Learning ร่วมกับเกมการเรียนรู้ / กระบวนการสืบเสาะหาความรู้ 5E)",
  "introSteps": [
    {
      "stepNumber": 1,
      "description": "ขั้นกระตุ้นความสนใจและเชื่อมโยงความรู้เดิม (Warm-up & Hook)",
      "subBullets": [
        "ครูทักทายนักเรียนและนำเข้าสู่บทเรียนด้วย [สื่อ/เกม/สถานการณ์จริงเกี่ยวกับเรื่องที่สอน]",
        "ครูตั้งคำถามชวนคิด: '[คำถามที่ 1 ที่เกี่ยวกับเนื้อหาจริง]?' (แนวคำตอบ: [คำตอบตัวอย่าง])",
        "ครูตั้งคำถามเชื่อมโยง: '[คำถามที่ 2]?' แล้วร่วมกันอภิปรายเพื่อเข้าสู่จุดประสงค์การเรียนรู้"
      ]
    }
  ],
  "instructionSteps": [
    {
      "stepNumber": 1,
      "description": "ขั้นสำรวจและนำเสนอเนื้อหาสาระหลัก (Concept Exploration & Direct Instruction)",
      "subBullets": [
        "ครูอธิบายหลักการสำคัญของเรื่อง [ชื่อเรื่อง] พร้อมยกตัวอย่างจริงบนกระดาน/สไลด์ ได้แก่ [ระบุตัวอย่างเนื้อหาจริง 4-5 ตัวอย่าง]",
        "นักเรียนร่วมกันสังเกต จำแนกความแตกต่าง และอ่านออกเสียง/วิเคราะห์ตัวอย่างร่วมกับครู"
      ]
    },
    {
      "stepNumber": 2,
      "description": "ขั้นลงมือปฏิบัติกิจกรรมกลุ่ม / เกมการเรียนรู้ (Active Learning Activity)",
      "subBullets": [
        "ครูแบ่งนักเรียนออกเป็นกลุ่มย่อย เพื่อทำกิจกรรม [ชื่อกิจกรรม/เกมที่สอดคล้องกับรีเควสของครู]",
        "กติกาและขั้นตอนกิจกรรม: [อธิบายวิธีเล่น/วิธีทำกิจกรรมอย่างละเอียดชัดเจน]",
        "ครูเดินสำรวจ ให้คำแนะนำ เสริมแรงเชิงบวก และตรวจสอบความเข้าใจของนักเรียนแต่ละกลุ่ม"
      ]
    },
    {
      "stepNumber": 3,
      "description": "ขั้นฝึกทักษะรายบุคคลและนำเสนอผลงาน (Individual Practice & Presentation)",
      "subBullets": [
        "ตัวแทนแต่ละกลุ่มออกมานำเสนอผลงาน/ข้อค้นพบหน้าชั้นเรียน เพื่อนและครูร่วมกันตรวจสอบความถูกต้อง",
        "นักเรียนแต่ละคนบันทึกสรุปองค์ความรู้และทำภาระงานรายบุคคลเรื่อง [ชื่อเรื่อง]"
      ]
    }
  ],
  "conclusionSteps": [
    {
      "stepNumber": 1,
      "description": "ขั้นสรุปรวบยอดและสะท้อนคิด (Wrap-up & Reflection)",
      "subBullets": [
        "ครูและนักเรียนร่วมกันสรุปหลักการสำคัญของเรื่อง [ชื่อเรื่อง] เป็นแผนผังความคิด (Mind Mapping) บนกระดาน",
        "ครูสุ่มถามคำถามทบทวนความเข้าใจ 2-3 ข้อ และเปิดโอกาสให้นักเรียนซักถามข้อสงสัย",
        "ครูชื่นชมความตั้งใจของนักเรียนและเชื่อมโยงการนำความรู้ไปใช้ในชีวิตประจำวัน"
      ]
    }
  ],
  "media": [
    "1. สไลด์นำเสนอเนื้อหาและตัวอย่างเรื่อง ...",
    "2. บัตรคำ / ชุดอุปกรณ์กิจกรรมกลุ่มเรื่อง ...",
    "3. แผนผังสรุปความรู้ / แบบบันทึกกิจกรรม เรื่อง ...",
    "4. หนังสือเรียนรายวิชา..."
  ],
  "studentTasks": [
    "• การมีส่วนร่วมในกิจกรรมกลุ่มและเกมการเรียนรู้เรื่อง ...",
    "• ชิ้นงาน/แบบบันทึกสรุปองค์ความรู้รายบุคคล เรื่อง ..."
  ],
  "postNotes": {
    "mentorFeedback": "",
    "observationsAndProblems": "",
    "suggestionsAndSolutions": "",
    "improvementsAfterFix": ""
  }
}`;
}

// 📌 สร้าง User Prompt จากข้อมูลฟอร์มของครู
// DOC-6: ทุกช่องที่ครูเลือก (วิธีสอน ชั่วโมง บริบทห้อง บูรณาการ ทักษะ สมรรถนะ คุณลักษณะ แนวทาง คำสั่งเพิ่มเติม)
// ต้องไปถึง prompt จริงผ่าน buildTeacherDirectives ชุดเดียวกับคำสั่งที่ครูคัดลอก
export function buildThaiCurriculumUserPrompt(input: BrainGenerationInput, customInstruction?: string): string {
  const authenticStds = buildAuthenticStandardsText(input);
  const customReq =
    collectTeacherRequests(input, customInstruction).join(" | ") ||
    "เน้นการจัดกิจกรรมแบบ Active Learning ที่นักเรียนได้มีส่วนร่วมคิด วิเคราะห์ เล่นเกมหรือทำกิจกรรมกลุ่ม และลงมือปฏิบัติจริง";
  const hours = resolveLessonPlanHours(input);
  const timeLabel = resolveLessonPlanTimeLabel({ ...input, hours });
  const directives = buildTeacherDirectives(input);
  const pedagogy = (input.pedagogy || "").trim();

  const planNum = Number(input.planNumber) || 1;
  const parts: string[] = [
    `จงสร้างแผนการจัดการเรียนรู้ 10 องค์ประกอบ มาตรฐานหลักสูตรแกนกลาง ที่มีเนื้อหาลึกซึ้ง ถูกต้องตามหลักวิชาการ และนำไปใช้สอนได้จริงทันที สำหรับข้อมูลต่อไปนี้:`,
    `- แผนการจัดการเรียนรู้ลำดับที่: แผนที่ ${planNum}${planNum > 1 ? ` (ต่อเนื่องจากแผนการจัดการเรียนรู้ที่ ${planNum - 1} และเตรียมส่งต่อสู่แผนที่ ${planNum + 1})` : ""}`,
    `- ระดับชั้น: ${input.gradeLevel || "ป.4"}`,
    `- รายวิชา / กลุ่มสาระการเรียนรู้: ${input.subject || "ภาษาไทย"}`,
    `- หน่วยการเรียนรู้: "${input.unit || `หน่วยการเรียนรู้เรื่อง ${input.topic}`}"`,
    `- หัวข้อเรื่องที่สอน: "${input.topic}"`,
    `- เวลาเรียน: ${hours} ชั่วโมง (${timeLabel}) — ระยะเวลาทุกขั้นกิจกรรมรวมกันต้องพอดี ${hours * 50} นาที`,
    `- ข้อมูลมาตรฐานและตัวชี้วัดอ้างอิง:
${authenticStds}`,
    directives.length > 0 ? `
📋 ข้อกำหนดที่ครูเลือกในฟอร์ม (ต้องนำไปใช้ทุกข้อ):
${formatTeacherDirectives(directives)}` : "",
    pedagogy ? `- ต้องจัดขั้นตอนใน introSteps, instructionSteps, conclusionSteps ให้ตรงตามชื่อขั้นทฤษฎีของรูปแบบ "${pedagogy}" 100% และระบุ "${pedagogy}" ใน pedagogyTitle` : "",
    input.competencies && input.competencies.length > 0 ? `- ฟิลด์ "competencies" ต้องใช้สมรรถนะที่ครูเลือกข้างต้น` : "",
    input.characteristics && input.characteristics.length > 0 ? `- ฟิลด์ "characteristics" ต้องใช้คุณลักษณะที่ครูเลือกข้างต้น` : "",
    "",
    `🎯 รีเควสพิเศษ / ความต้องการเฉพาะของคุณครู:`,
    `"${customReq}"`,
    "",
    `⚠️ ข้อกำหนดบังคับ:`,
    `1. ใน "learningContent" และ "instructionSteps" ต้องใส่ความรู้เนื้อหาจริงและตัวอย่างจริงของเรื่อง "${input.topic}" สำหรับเด็กชั้น ${input.gradeLevel} อย่างละเอียด (ห้ามเขียนแค่หัวข้อลอยๆ)`,
    `2. ใน "introSteps", "instructionSteps", "conclusionSteps" ต้องมี "subBullets" ที่แจกแจงขั้นตอนการสอน คำพูดครู คำถามกระตุ้นคิด แนวคำตอบนักเรียน และกติกากิจกรรมอย่างละเอียดตามรูปแบบ "${pedagogy || "Active Learning"}"${planNum > 1 ? ` โดยในขั้นนำต้องทบทวนความรู้จากแผนที่ ${planNum - 1} และในขั้นสรุปต้องเชื่อมโยงสู่แผนลำดับต่อไป (แผนที่ ${planNum + 1})` : ""}`,
    `3. ห้ามเขียนผลการสอนที่ยังไม่เกิดขึ้น: ใน "postNotes" ให้ "mentorFeedback", "observationsAndProblems", "suggestionsAndSolutions", "improvementsAfterFix" เป็นข้อความว่าง "" เพื่อให้ผู้เกี่ยวข้องบันทึกเอง และห้ามระบุชื่อหรือรหัสครู`,
    `4. ตอบกลับเป็น JSON Object ภาษาไทยเท่านั้น`,
  ];

  return parts.filter(Boolean).join("\n");
}

// 📌 เรียก Pollinations AI (โมเดล openai พร้อม reasoning_effort: "low" เพื่อความรวดเร็วและไม่ตัดทอน JSON)
export async function queryPollinationsBrain(
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 35000,
  retries = 1,
  model = "openai"
): Promise<unknown> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const isReasoning = model.includes("deepseek") || model.includes("r1");
      const res = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: model,
          reasoning_effort: isReasoning ? "medium" : "low",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content:
                attempt === 0
                  ? userPrompt
                  : `${userPrompt}\n\n[สำคัญมาก: ตอบกลับเป็น JSON Object ที่สมบูรณ์เท่านั้น ห้ามมีข้อความนอก JSON]`,
            },
          ],
        }),
      });

      if (!res.ok) {
        if (attempt < retries) continue;
        return null;
      }

      const data = await res.json().catch(() => null);
      const content = data?.choices?.[0]?.message?.content;
      if (!content || typeof content !== "string" || !content.trim()) {
        if (attempt < retries) continue;
        return null;
      }

      const parsed = cleanAndRepairJson(content);
      if (parsed && typeof parsed === "object") {
        return parsed;
      }

      if (attempt < retries) continue;
      return null;
    } catch {
      if (attempt < retries) continue;
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

// 📌 Helper แปลงขั้นตอนการสอน (introSteps / instructionSteps / conclusionSteps) ให้มีทั้ง description และ subBullets เสมอ
function normalizeSteps(
  rawSteps: unknown,
  fallbackSteps: MasterStepDetail[]
): MasterStepDetail[] {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    return fallbackSteps;
  }

  const parsed: MasterStepDetail[] = rawSteps
    .map((item, idx): MasterStepDetail | null => {
      if (typeof item === "string") {
        const lines = item.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        return {
          stepNumber: idx + 1,
          description: lines[0] || `ขั้นตอนที่ ${idx + 1}`,
          subBullets: lines.length > 1 ? lines.slice(1) : undefined,
        };
      }
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const desc = toCleanText(
          obj.description || obj.title || obj.phase || obj.step || obj.detail || obj.text,
          ""
        );
        let bullets = toStringList(
          obj.subBullets || obj.bullets || obj.details || obj.activities || obj.questions || obj.steps
        );
        // หาก description ยาวมากและไม่มี subBullets ให้แยกประโยคย่อยออกมาให้อ่านง่าย
        if (bullets.length === 0 && obj.detail && obj.title && obj.detail !== obj.title) {
          bullets = toStringList(obj.detail);
        }
        return {
          stepNumber: Number(obj.stepNumber) || idx + 1,
          description: desc || fallbackSteps[idx]?.description || `ขั้นตอนที่ ${idx + 1}`,
          subBullets: bullets.length > 0 ? bullets : fallbackSteps[idx]?.subBullets,
        };
      }
      return null;
    })
    .filter((x): x is MasterStepDetail => Boolean(x && x.description));

  if (parsed.length === 0) {
    return fallbackSteps;
  }

  // หาก AI ตอบกลับมาขาดท่อน (เช่น มีขั้นสอนแค่ 1 ขั้นจาก 3 ขั้น) ให้เติมขั้นตอนที่เหลือจากโครงสร้างมาตรฐานให้ครบสมบูรณ์
  if (parsed.length < fallbackSteps.length) {
    const remaining = fallbackSteps.slice(parsed.length).map((step, i) => ({
      ...step,
      stepNumber: parsed.length + i + 1,
    }));
    return [...parsed, ...remaining];
  }

  return parsed;
}

// 📌 คลังข้อสอบและแบบทดสอบมาตรฐานหลักสูตรแกนกลาง 4 ตัวเลือก (Authentic Curriculum Exam Generator)
export function generateAuthenticExam(
  topic: string,
  subject = "ภาษาไทย",
  gradeLevel = "ป.4",
  _customRequest = "",
  requestedCount = 5
): TypedExam {
  const t = (topic || "บทเรียน").trim();
  const tLower = t.toLowerCase();
  const subLower = (subject || "").toLowerCase();
  const g = (gradeLevel || "ป.4").trim();
  const isEarlyPrimary = /ป\s*\.?\s*[1-2]|อนุบาล|k[1-3]|grade\s*[1-2]/i.test(g);
  const targetCount = Math.max(1, Math.min(30, requestedCount || 5));

  // Helper ทำความสะอาดตัวเลือกให้ชัวร์ว่าไม่มี ก. ข. ค. ง. นำหน้า
  const formatQuestions = (rawList: Array<{
    questionNumber?: number;
    questionText: string;
    choices: string[];
    correctAnswer: string;
    explanation: string;
  }>) => {
    return rawList.slice(0, targetCount).map((q, idx) => ({
      questionNumber: idx + 1,
      questionText: q.questionText,
      choices: q.choices.map((c) => {
        let res = String(c || "").trim();
        const pattern = /^(\([ก-งA-Da-d1-4]\)|\[[ก-งA-Da-d1-4]\]|[ก-งA-Da-d1-4][\.\)\:\-\]])\s*/;
        while (pattern.test(res)) {
          res = res.replace(pattern, "").trim();
        }
        return res;
      }),
      correctAnswer: q.correctAnswer || "ก",
      explanation: q.explanation || "ดูคำอธิบายตามหลักสูตรแกนกลาง",
    }));
  };

  // 1. ภาษาไทย: มาตราตัวสะกด
  if (
    tLower.includes("สะกด") ||
    tLower.includes("มาตรา") ||
    tLower.includes("แม่กง") ||
    tLower.includes("แม่กด") ||
    tLower.includes("แม่กบ") ||
    tLower.includes("แม่กน") ||
    tLower.includes("แม่กก") ||
    tLower.includes("แม่กม") ||
    tLower.includes("แม่เกย") ||
    tLower.includes("แม่เกอว")
  ) {
    // 👶 ระดับประถมต้น (ป.1 - ป.2): สั้น ง่าย ชัดเจน เหมาะกับวัย 7-8 ขวบ ไม่ใช้ภาษาวิชาการยาก
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: 'คำว่า "ลิง" สะกดด้วยมาตราแม่ใด?',
          choices: ["มาตราแม่กง (มี ง สะกด)", "มาตราแม่กม (มี ม สะกด)", "มาตราแม่กด (มี ด สะกด)", "มาตราแม่กบ (มี บ สะกด)"],
          correctAnswer: "ก",
          explanation: 'คำว่า "ลิง" มีพยัญชนะ ง เป็นตัวสะกด จึงอยู่ในมาตราแม่กง',
        },
        {
          questionText: 'ข้อใดเป็นคำใน "แม่ ก กา" (คำที่ไม่มีตัวสะกด)?',
          choices: ["นก", "กะทิ", "มด", "ช้าง"],
          correctAnswer: "ข",
          explanation: 'คำว่า "กะทิ" ไม่มีตัวสะกด มีเพียงพยัญชนะต้นและสระ จึงเป็นคำในแม่ ก กา',
        },
        {
          questionText: 'คำว่า "ส้ม" มีพยัญชนะใดเป็นตัวสะกด?',
          choices: ["ง (มาตราแม่กง)", "ก (มาตราแม่กก)", "ม (มาตราแม่กม)", "ด (มาตราแม่กด)"],
          correctAnswer: "ค",
          explanation: 'คำว่า "ส้ม" มี ม เป็นตัวสะกด จึงอยู่ในมาตราแม่กม',
        },
        {
          questionText: 'คำในข้อใดมีตัวสะกดเหมือนคำว่า "กางเกง" (ง สะกด)?',
          choices: ["เป็ด", "ไก่", "ลม", "กุ้ง"],
          correctAnswer: "ง",
          explanation: 'คำว่า "กุ้ง" มี ง เป็นตัวสะกด อยู่ในมาตราแม่กง เหมือนคำว่า "กางเกง"',
        },
        {
          questionText: 'คำว่า "มด" มีตัวสะกดตรงกับมาตราแม่ใด?',
          choices: ["มาตราแม่กด", "มาตราแม่กบ", "มาตราแม่กง", "มาตราแม่เกย"],
          correctAnswer: "ก",
          explanation: 'คำว่า "มด" มี ด เป็นตัวสะกด จึงจัดอยู่ในมาตราแม่กด',
        },
        {
          questionText: 'คำว่า "กบ" มีตัวสะกดตรงกับมาตราใด?',
          choices: ["มาตราแม่กน", "มาตราแม่กบ", "มาตราแม่กง", "มาตราแม่เกอว"],
          correctAnswer: "ข",
          explanation: 'คำว่า "กบ" มี บ เป็นตัวสะกด จึงจัดอยู่ในมาตราแม่กบ',
        },
        {
          questionText: 'คำว่า "บ้าน" มีตัวสะกดอยู่ในมาตราใด?',
          choices: ["มาตราแม่กม", "มาตราแม่เกย", "มาตราแม่กน", "มาตราแม่กก"],
          correctAnswer: "ค",
          explanation: 'คำว่า "บ้าน" มี น เป็นตัวสะกด จึงอยู่ในมาตราแม่กน',
        },
        {
          questionText: 'คำว่า "เด็ก" มีตัวสะกดตรงกับพยัญชนะใด?',
          choices: ["ด", "เ", "บ", "ก"],
          correctAnswer: "ง",
          explanation: 'คำว่า "เด็ก" มี ก เป็นตัวสะกด อยู่ในมาตราแม่กก',
        },
        {
          questionText: 'คำว่า "เนย" มี ย เป็นตัวสะกด จัดอยู่ในมาตราใด?',
          choices: ["มาตราแม่เกย", "มาตราแม่เกอว", "มาตราแม่กง", "มาตราแม่กม"],
          correctAnswer: "ก",
          explanation: 'คำว่า "เนย" มี ย เป็นตัวสะกด จัดอยู่ในมาตราแม่เกย',
        },
        {
          questionText: 'คำว่า "แมว" มี ว เป็นตัวสะกด จัดอยู่ในมาตราใด?',
          choices: ["มาตราแม่เกย", "มาตราแม่เกอว", "มาตราแม่กบ", "มาตราแม่กน"],
          correctAnswer: "ข",
          explanation: 'คำว่า "แมว" มี ว เป็นตัวสะกด จัดอยู่ในมาตราแม่เกอว',
        },
        {
          questionText: 'ข้อใดสะกดแจกลูกคำ "ตา" ได้ถูกต้อง?',
          choices: ["ตอ - ออ - ตา", "ตอ - โท - ตา", "ตอ - อา - ตา", "อา - ตอ - ตา"],
          correctAnswer: "ค",
          explanation: 'การสะกดแจกลูกคำ "ตา" เริ่มจากพยัญชนะต้น ต (ตอ) ประสมกับสระ า (อา) เป็น "ตา"',
        },
        {
          questionText: 'ข้อใดสะกดแจกลูกคำ "นก" ได้ถูกต้อง?',
          choices: ["นอ - ออ - กอ - นก", "กอ - โอะ - นอ - นก", "นอ - สระกอ - นก", "นอ - โอะ - กอ - นก"],
          correctAnswer: "ง",
          explanation: 'คำว่า "นก" ประสมด้วยสระโอะลดรูป สะกดว่า นอ - โอะ - กอ - นก',
        },
        {
          questionText: 'คำในข้อใดเขียนสะกดคำได้ถูกต้องตามพจนานุกรม?',
          choices: ["ทะเล", "ทาเล", "ทะเลย", "เทเล"],
          correctAnswer: "ก",
          explanation: '"ทะเล" สะกดด้วย ท ทหาร สระอะ ล ลิง สระเอ ถูกต้องตามพจนานุกรม',
        },
        {
          questionText: 'คำใดอยู่ในมาตราแม่เดียวกันกับคำว่า "ปาก" (แม่กก)?',
          choices: ["ปลา", "รัก", "ป่าน", "ปัด"],
          correctAnswer: "ข",
          explanation: 'คำว่า "รัก" มี ก สะกด อยู่ในมาตราแม่กก เหมือนคำว่า "ปาก"',
        },
        {
          questionText: 'ประโยค "แม่ไปตลาดซื้อปลา" คำใดอยู่ในแม่ ก กา ทั้งหมด?',
          choices: ["แม่, ตลาด", "ซื้อ, ตลาด", "แม่, ไป, ซื้อ, ปลา", "ไป, ตลาด"],
          correctAnswer: "ค",
          explanation: 'คำว่า แม่, ไป, ซื้อ, ปลา ไม่มีตัวสะกด จึงเป็นคำในแม่ ก กา ทุกคำ',
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง มาตราตัวสะกด (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    // 🎓 ระดับประถมกลาง - มัธยม (ป.3 ขึ้นไป): มีกฎเกณฑ์ ตัวสะกดไม่ตรงตามมาตรา (เมฆ สุข ตรวจ ฯลฯ)
    const upperBank = [
      {
        questionText: 'ข้อใดคือความหมายที่ถูกต้องของ "มาตราตัวสะกด" ในภาษาไทย?',
        choices: [
          "พยัญชนะที่ผสมอยู่ข้างหลังคำหรือพยางค์และออกเสียงตามมาตรานั้นๆ",
          "พยัญชนะต้นที่อยู่หน้าสระและออกเสียงเป็นตัวแรก",
          "สระที่ใช้ประสมกับพยัญชนะเพื่อให้เกิดเสียงสั้นยาว",
          "วรรณยุกต์ที่ใช้บอกระดับเสียงสูงต่ำของคำ",
        ],
        correctAnswer: "ก",
        explanation: "มาตราตัวสะกด คือ พยัญชนะที่ผสมอยู่ข้างหลังคำหรือพยางค์ในแม่ ก กา และออกเสียงตามเสียงสะกดนั้นๆ",
      },
      {
        questionText: 'คำในข้อใดสะกดด้วย "มาตราแม่กง" (มี ง เป็นตัวสะกด) ทุกคำ?',
        choices: [
          "นก, เป็ด, ไก่",
          "ลิง, กุ้ง, ช้าง, กางเกง",
          "บ้าน, เรือน, นอน",
          "ดอกไม้, ใบหญ้า",
        ],
        correctAnswer: "ข",
        explanation: "ลิง กุ้ง ช้าง กางเกง มี ง เป็นตัวสะกดทุกคำ จึงอยู่ในมาตราแม่กง",
      },
      {
        questionText: 'คำว่า "เมฆ", "สุข", "เลข" จัดเป็นคำที่สะกดในมาตราใด?',
        choices: [
          "มาตราแม่กด",
          "มาตราแม่กบ",
          "มาตราแม่กก (ตัวสะกดไม่ตรงตามมาตรา)",
          "มาตราแม่กน",
        ],
        correctAnswer: "ค",
        explanation: 'เมฆ (ฆ), สุข (ข), เลข (ข) ออกเสียงเหมือนมี ก สะกด จัดอยู่ในมาตราแม่กก แบบไม่ตรงตามมาตรา',
      },
      {
        questionText: 'ข้อใดจัดเป็นคำใน "มาตรา ก กา" (คำที่ไม่มีตัวสะกด) ทุกคำ?',
        choices: [
          "โรงเรียน, ดินสอ",
          "ข้าวสาร, ผักกาด",
          "สุนัข, แมว",
          "กะทิ, มะละกอ, ตะกร้า, เสือ",
        ],
        correctAnswer: "ง",
        explanation: "กะทิ มะละกอ ตะกร้า เสือ เป็นคำที่ไม่มีตัวสะกด จัดอยู่ในมาตรา ก กา",
      },
      {
        questionText: 'ประโยค "คุณครูตรวจการบ้านวิชาภาษาไทย" คำใดสะกดใน "มาตราแม่กด"?',
        choices: [
          'ตรวจ (พยัญชนะ จ ออกเสียงเหมือน ด สะกด)',
          'คุณครู',
          'การบ้าน',
          'ภาษาไทย',
        ],
        correctAnswer: "ก",
        explanation: 'คำว่า "ตรวจ" มี จ เป็นตัวสะกด ออกเสียงเหมือน ด สะกด จึงอยู่ในมาตราแม่กด (ไม่ตรงตามมาตรา)',
      },
      {
        questionText: 'คำว่า "กุญแจ", "วาฬ", "อาหาร" จัดอยู่ในมาตราตัวสะกดใด?',
        choices: [
          "มาตราแม่กด",
          "มาตราแม่กน (ตัวสะกดไม่ตรงตามมาตรา)",
          "มาตราแม่กม",
          "มาตราแม่กบ",
        ],
        correctAnswer: "ข",
        explanation: "ญ, ฬ, ร เป็นตัวสะกดที่ออกเสียงเหมือน น จึงอยู่ในมาตราแม่กน",
      },
      {
        questionText: 'คำว่า "โลภ", "ทัพ", "รูป" มีตัวสะกดอยู่ในมาตราใด?',
        choices: [
          "มาตราแม่กก",
          "มาตราแม่กด",
          "มาตราแม่กบ (ตัวสะกดไม่ตรงตามมาตรา)",
          "มาตราแม่กง",
        ],
        correctAnswer: "ค",
        explanation: "ภ, พ, ป เป็นตัวสะกดที่ออกเสียงเหมือน บ จึงจัดอยู่ในมาตราแม่กบ",
      },
      {
        questionText: 'คำในข้อใดมีตัวสะกด "ตรงตามมาตรา" ทุกคำ?',
        choices: [
          "ลาภ, เมฆ, จิตร",
          "กาล, วิหค, บาป",
          "เขตร, วานร, พิศ",
          "ปาก, ข้าว, กัด, นม",
        ],
        correctAnswer: "ง",
        explanation: "ปาก (ก), ข้าว (ว), กัด (ด), นม (ม) ล้วนใช้พยัญชนะสะกดตรงตามรูปมาตรา",
      },
      {
        questionText: 'คำว่า "พุทธ", "รถ", "ก๊าซ" จัดอยู่ในมาตราตัวสะกดใด?',
        choices: [
          "มาตราแม่กด (ตัวสะกดไม่ตรงตามมาตรา)",
          "มาตราแม่กบ",
          "มาตราแม่กก",
          "มาตราแม่กน",
        ],
        correctAnswer: "ก",
        explanation: "ธ, ถ, ซ เป็นตัวสะกดที่ออกเสียงเหมือน ด จึงจัดอยู่ในมาตราแม่กด",
      },
      {
        questionText: 'คำว่า "โอกาส" คำว่า "กาส" สะกดด้วยพยัญชนะใดและจัดอยู่ในมาตราใด?',
        choices: [
          "สะกดด้วย ส อยู่ในมาตราแม่กบ",
          "สะกดด้วย ส อยู่ในมาตราแม่กด",
          "สะกดด้วย ส อยู่ในมาตราแม่กน",
          "สะกดด้วย ศ อยู่ในมาตราแม่กด",
        ],
        correctAnswer: "ข",
        explanation: 'คำว่า "โอกาส" สะกดด้วย ส เสือ และจัดอยู่ในมาตราแม่กด',
      },
      {
        questionText: 'คำในข้อใดเขียนสะกดถูกต้องตามพจนานุกรมทุกคำ?',
        choices: [
          "กะเพรา, อนุญาต",
          "กระเพรา, อณุญาต",
          "กะเพรา, อนุญาติ",
          "กระเพรา, อนุญาต",
        ],
        correctAnswer: "ก",
        explanation: '"กะเพรา" (ไม่มี ร) และ "อนุญาต" (ไม่มีสระอิ) เขียนถูกต้องตามพจนานุกรมฉบับราชบัณฑิตยสถาน',
      },
      {
        questionText: 'คำว่า "กัลปังหา" พยางค์ "กัล" มีตัวสะกดอยู่ในมาตราใด?',
        choices: [
          "มาตราแม่กง",
          "มาตราแม่กน",
          "มาตราแม่เกย",
          "มาตราแม่กก",
        ],
        correctAnswer: "ข",
        explanation: '"กัล" มี ล ลิง เป็นตัวสะกด ออกเสียงเหมือน น สะกด จึงอยู่ในมาตราแม่กน',
      },
      {
        questionText: 'ข้อใดมีคำที่สะกดด้วยมาตราแม่เกย (มี ย สะกด)?',
        choices: [
          "เลี้ยวรถ",
          "เปรี้ยวหวาน",
          "สายสร้อย",
          "มะม่วง",
        ],
        correctAnswer: "ค",
        explanation: '"สายสร้อย" มี ย เป็นตัวสะกดทั้งสองคำ จึงอยู่ในมาตราแม่เกย',
      },
      {
        questionText: 'ข้อใดคือคำที่มีตัวสะกดในมาตราแม่กดที่สะกดด้วยพยัญชนะ "ศ"?',
        choices: [
          "กระดาษ",
          "รสชาติ",
          "ปรากฏ",
          "อากาศ",
        ],
        correctAnswer: "ง",
        explanation: '"อากาศ" สะกดด้วย ศ ศาลา ออกเสียงเหมือน ด สะกด ในมาตราแม่กด',
      },
      {
        questionText: 'ประโยชน์สำคัญของการเรียนรู้มาตราตัวสะกดที่ไม่ตรงตามมาตราคือข้อใด?',
        choices: [
          "ทำให้อ่านและเขียนคำศัพท์ยากในภาษาไทยได้อย่างถูกต้องแม่นยำ",
          "ทำให้พิมพ์ข้อความได้เร็วขึ้น",
          "ทำให้จำแนกชนิดของสระได้",
          "ช่วยให้คัดลายมือตัวบรรจงได้สวยงาม",
        ],
        correctAnswer: "ก",
        explanation: "การรู้มาตราตัวสะกดไม่ตรงตามมาตราช่วยให้อ่านและเขียนคำศัพท์ได้อย่างถูกต้อง ไม่สับสนเรื่องตัวสะกด",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง มาตราตัวสะกด (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 2. ภาษาไทย: ไตรยางศ์ / อักษร 3 หมู่
  if (
    tLower.includes("ไตรยางศ์") ||
    tLower.includes("อักษร 3 หมู่") ||
    tLower.includes("อักษรสามหมู่") ||
    (tLower.includes("อักษร") && subLower.includes("ไทย"))
  ) {
    // 👶 ระดับประถมต้น (ป.1 - ป.2): เน้นพยัญชนะตัวอย่างง่ายๆ สั้น กระชับ
    if (isEarlyPrimary) {
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ไตรยางศ์ (อักษร 3 หมู่) (${gradeLevel})`,
        totalQuestions: 5,
        questions: [
          {
            questionNumber: 1,
            questionText: 'พยัญชนะ "ก" จัดอยู่ในหมู่อักษรใด?',
            choices: [
              "ก. อักษรกลาง",
              "ข. อักษรสูง",
              "ค. อักษรต่ำ",
              "ง. สระ",
            ],
            correctAnswer: "ก",
            explanation: 'พยัญชนะ "ก" เป็นอักษรกลาง (ไก่ จิก เด็ก ตาย บน ปาก โอ่ง)',
          },
          {
            questionNumber: 2,
            questionText: 'พยัญชนะในข้อใดคือ "อักษรกลาง" ทั้งหมด?',
            choices: [
              "ก. ก จ ด ต",
              "ข. ข ฉ ถ ผ",
              "ค. ค ช ท น",
              "ง. ร ล ว ย",
            ],
            correctAnswer: "ก",
            explanation: "ก จ ด ต เป็นพยัญชนะในกลุ่มอักษรกลาง",
          },
          {
            questionNumber: 3,
            questionText: 'พยัญชนะ "ข" จัดอยู่ในหมู่อักษรใด?',
            choices: [
              "ก. อักษรสูง",
              "ข. อักษรกลาง",
              "ค. อักษรต่ำ",
              "ง. ตัวสะกด",
            ],
            correctAnswer: "ก",
            explanation: 'พยัญชนะ "ข" มีพื้นเสียงจัตวา จัดเป็นอักษรสูง',
          },
          {
            questionNumber: 4,
            questionText: 'อักษรกลางสามารถผันเสียงวรรณยุกต์ได้กี่เสียง?',
            choices: [
              "ก. 5 เสียง (สามัญ เอก โท ตรี จัตวา)",
              "ข. 3 เสียง",
              "ค. 4 เสียง",
              "ง. 2 เสียง",
            ],
            correctAnswer: "ก",
            explanation: "อักษรกลางผันได้ครบทั้ง 5 เสียง เช่น กา ก่า ก้า ก๊า ก๋า",
          },
          {
            questionNumber: 5,
            questionText: 'คำว่า "ปลา" มีพยัญชนะต้น "ป" เป็นอักษรหมู่ใด?',
            choices: [
              "ก. อักษรกลาง",
              "ข. อักษรสูง",
              "ค. อักษรต่ำ",
              "ง. สระ",
            ],
            correctAnswer: "ก",
            explanation: 'ตัว "ป" จัดเป็นอักษรกลาง',
          },
        ],
      };
    }

    // 🎓 ระดับประถมกลาง - มัธยม (ป.3 ขึ้นไป)
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ไตรยางศ์ (อักษร 3 หมู่) (${gradeLevel})`,
      totalQuestions: 5,
      questions: [
        {
          questionNumber: 1,
          questionText: "การแบ่งพยัญชนะไทยทั้ง 44 ตัว ออกเป็น 3 หมู่ ตามระดับเสียง เรียกว่าอะไร?",
          choices: [
            "ก. ไตรยางศ์ (อักษร 3 หมู่)",
            "ข. มาตราตัวสะกด",
            "ค. การผันวรรณยุกต์",
            "ง. คำควบกล้ำ",
          ],
          correctAnswer: "ก",
          explanation:
            "ไตรยางศ์ คือ การแบ่งพยัญชนะไทย 44 ตัว ออกเป็น 3 หมู่ ตามระดับเสียง ได้แก่ อักษรสูง อักษรกลาง และอักษรต่ำ",
        },
        {
          questionNumber: 2,
          questionText: 'ข้อใดคือพยัญชนะในกลุ่ม "อักษรกลาง" (มี 9 ตัว)?',
          choices: [
            "ก. ก จ ด ต บ ป อ ฎ ฏ",
            "ข. ข ฉ ถ ผ ฝ ส ห ษ ศ",
            "ค. ค ง ช ซ ท ธ น พ ฟ",
            "ง. ร ล ว ย ม ณ ญ ฬ",
          ],
          correctAnswer: "ก",
          explanation:
            "อักษรกลาง มี 9 ตัว ได้แก่ ก จ ด ต บ ป อ ฎ ฏ (ท่องจำ: ไก่ จิก เด็ก ตาย บน ปาก โอ่ง)",
        },
        {
          questionNumber: 3,
          questionText: 'คำในข้อใดมีพยัญชนะต้นเป็น "อักษรสูง" (มี 11 ตัว) ทุกคำ?',
          choices: [
            "ก. ข้าว, ผึ้ง, ฝน, เสือ, หัว",
            "ข. ไก่, บ้าน, ปลา, ตา, อึ่งอ่าง",
            "ค. นก, แมว, ลิง, ม้า, วัว",
            "ง. ช้าง, ทหาร, ยักษ์, ควาย, เรือ",
          ],
          correctAnswer: "ก",
          explanation: "อักษรสูง มี 11 ตัว ได้แก่ ข ฃ ฉ ฐ ถ ผ ฝ ศ ษ ส ห เช่น ข้าว ผึ้ง ฝน เสือ หัว",
        },
        {
          questionNumber: 4,
          questionText: "อักษรต่ำ แบ่งออกเป็น 2 กลุ่มย่อย คือข้อใด?",
          choices: [
            "ก. อักษรต่ำเดี่ยว (10 ตัว) และ อักษรต่ำคู่ (14 ตัว)",
            "ข. อักษรต่ำแท้ และ อักษรต่ำไม่แท้",
            "ค. อักษรต่ำเสียงสั้น และ อักษรต่ำเสียงยาว",
            "ง. อักษรต่ำมีตัวสะกด และ อักษรต่ำไม่มีตัวสะกด",
          ],
          correctAnswer: "ก",
          explanation:
            "อักษรต่ำ มีทั้งหมด 24 ตัว แบ่งเป็น อักษรต่ำเดี่ยว 10 ตัว (ง ญ น ย ณ ร ว ม ล ฬ) และอักษรต่ำคู่ 14 ตัว",
        },
        {
          questionNumber: 5,
          questionText: "ประโยชน์สำคัญที่สุดของการเรียนรู้เรื่องไตรยางศ์คือข้อใด?",
          choices: [
            "ก. เพื่อให้สามารถผันวรรณยุกต์และออกเสียงคำได้อย่างถูกต้อง",
            "ข. เพื่อให้จำแนกสีของตัวอักษรได้",
            "ค. เพื่อให้นับจำนวนคำในประโยคได้เร็วขึ้น",
            "ง. เพื่อให้คัดลายมือได้สวยงามขึ้น",
          ],
          correctAnswer: "ก",
          explanation:
            "ไตรยางศ์เป็นพื้นฐานสำคัญที่สุดในการผันเสียงวรรณยุกต์ เพราะอักษรแต่ละหมู่มีกฎการผันเสียงวรรณยุกต์ที่แตกต่างกัน",
        },
      ],
    };
  }

  // 3A. คณิตศาสตร์: การนับ การเขียน การอ่าน และการเปรียบเทียบจำนวน / ค่าประจำหลัก / รูปกระจาย
  if (
    ((subLower.includes("คณิต") || subLower === "ma") &&
      (tLower.includes("นับ") ||
        tLower.includes("จำนวน") ||
        tLower.includes("เปรียบเทียบ") ||
        tLower.includes("หลัก") ||
        tLower.includes("กระจาย") ||
        tLower.includes("เรียงลำดับ") ||
        tLower.includes("เขียน") ||
        tLower.includes("อ่าน"))) ||
    tLower.includes("ค่าประจำหลัก") ||
    tLower.includes("จำนวนนับ") ||
    tLower.includes("รูปกระจาย")
  ) {
    // 👶 ระดับประถมต้น (ป.1 - ป.2): จำนวนนับไม่เกิน 1,000 การเขียนเลขอารบิก เลขไทย ค่าประจำหลัก การเปรียบเทียบ
    if (isEarlyPrimary) {
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: 5,
        questions: [
          {
            questionNumber: 1,
            questionText: "จำนวน '๔๕๒' เขียนเป็นตัวเลขฮินดูอารบิกและคำอ่านได้ตรงกับข้อใด?",
            choices: [
              "ก. 452 (สี่ร้อยห้าสิบสอง)",
              "ข. 425 (สี่ร้อยยี่สิบห้า)",
              "ค. 542 (ห้าร้อยสี่สิบสอง)",
              "ง. 254 (สองร้อยห้าสิบสี่)",
            ],
            correctAnswer: "ก",
            explanation: "๔๕๒ เขียนเป็นตัวเลขฮินดูอารบิกคือ 452 อ่านว่า 'สี่ร้อยห้าสิบสอง'",
          },
          {
            questionNumber: 2,
            questionText: "ในจำนวน 738 ตัวเลข 3 อยู่ในหลักใด และมีค่าเท่าใด?",
            choices: [
              "ก. หลักสิบ มีค่า 30",
              "ข. หลักร้อย มีค่า 300",
              "ค. หลักหน่วย มีค่า 3",
              "ง. หลักพัน มีค่า 3,000",
            ],
            correctAnswer: "ก",
            explanation: "7 อยู่หลักร้อยมีค่า 700, 3 อยู่หลักสิบมีค่า 30, และ 8 อยู่หลักหน่วยมีค่า 8",
          },
          {
            questionNumber: 3,
            questionText: "ข้อใดใช้เครื่องหมายเปรียบเทียบจำนวนได้ถูกต้อง?",
            choices: [
              "ก. 650 > 560",
              "ข. 312 < 213",
              "ค. 408 = 480",
              "ง. 721 < 699",
            ],
            correctAnswer: "ก",
            explanation: "650 มีค่ามากกว่า 560 ดังนั้น 650 > 560 ถูกต้องที่สุด",
          },
          {
            questionNumber: 4,
            questionText: "จำนวนในข้อใดเรียงลำดับจาก 'น้อยไปหามาก' ได้อย่างถูกต้อง?",
            choices: [
              "ก. 105, 230, 415, 680",
              "ข. 890, 750, 620, 310",
              "ค. 300, 150, 450, 200",
              "ง. 510, 505, 520, 500",
            ],
            correctAnswer: "ก",
            explanation: "105 < 230 < 415 < 680 เป็นการเรียงลำดับจากน้อยไปหามาก",
          },
          {
            questionNumber: 5,
            questionText: "รูปกระจายของ 846 ตรงกับข้อใด?",
            choices: [
              "ก. 800 + 40 + 6",
              "ข. 80 + 4 + 6",
              "ค. 800 + 60 + 4",
              "ง. 840 + 6 + 0",
            ],
            correctAnswer: "ก",
            explanation: "846 เขียนในรูปกระจายได้เป็น 800 + 40 + 6 (8 ในหลักร้อย + 4 ในหลักสิบ + 6 ในหลักหน่วย)",
          },
        ],
      };
    }

    // 🎓 ระดับประถมกลาง - มัธยม (ป.3 ขึ้นไป): จำนวนนับหลักหมื่น/หลักแสน ค่าประมาณ
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: 5,
      questions: [
        {
          questionNumber: 1,
          questionText: "ในจำนวน 58,429 ตัวเลข 8 อยู่ในหลักใดและมีค่าเท่าใด?",
          choices: [
            "ก. หลักพัน มีค่า 8,000",
            "ข. หลักหมื่น มีค่า 80,000",
            "ค. หลักร้อย มีค่า 800",
            "ง. หลักสิบ มีค่า 80",
          ],
          correctAnswer: "ก",
          explanation: "ตัวเลข 8 อยู่ในหลักพัน มีค่าเท่ากับ 8,000",
        },
        {
          questionNumber: 2,
          questionText: "ค่าประมาณเป็นจำนวนเต็มร้อยของ 4,762 คือข้อใด?",
          choices: [
            "ก. 4,800",
            "ข. 4,700",
            "ค. 5,000",
            "ง. 4,760",
          ],
          correctAnswer: "ก",
          explanation: "พิจารณาหลักสิบคือเลข 6 ซึ่งมากกว่า 5 จึงปัดขึ้นเป็น 4,800",
        },
        {
          questionNumber: 3,
          questionText: "ข้อใดเปรียบเทียบจำนวนได้ถูกต้อง?",
          choices: [
            "ก. 84,310 > 83,410",
            "ข. 25,190 < 25,090",
            "ค. 60,400 = 64,000",
            "ง. 91,200 < 89,900",
          ],
          correctAnswer: "ก",
          explanation: "84,310 มีหลักพันเป็น 4 ซึ่งมากกว่า 83,410 ที่มีหลักพันเป็น 3 ดังนั้น 84,310 > 83,410",
        },
        {
          questionNumber: 4,
          questionText: "จำนวนในข้อใดเรียงลำดับจาก 'มากไปหาน้อย' ได้ถูกต้อง?",
          choices: [
            "ก. 95,400, 82,100, 74,600, 51,900",
            "ข. 12,000, 24,000, 36,000, 48,000",
            "ค. 50,000, 60,000, 40,000, 30,000",
            "ง. 78,000, 89,000, 65,000, 43,000",
          ],
          correctAnswer: "ก",
          explanation: "95,400 > 82,100 > 74,600 > 51,900 เป็นการเรียงลำดับจากมากไปหาน้อย",
        },
        {
          questionNumber: 5,
          questionText: "จำนวน 70,000 + 4,000 + 300 + 5 เท่ากับจำนวนใด?",
          choices: [
            "ก. 74,305",
            "ข. 74,350",
            "ค. 74,035",
            "ง. 74,530",
          ],
          correctAnswer: "ก",
          explanation: "70,000 + 4,000 + 300 + 5 = 74,305 (หลักสิบไม่มีค่าเขียนแทนด้วย 0)",
        },
      ],
    };
  }

  // 3B. คณิตศาสตร์: การบวก การลบ การคูณ การหาร และโจทย์ปัญหา
  if (
    ((subLower.includes("คณิต") || subLower === "ma") &&
      (tLower.includes("บวก") ||
        tLower.includes("ลบ") ||
        tLower.includes("คูณ") ||
        tLower.includes("หาร") ||
        tLower.includes("คำนวณ") ||
        tLower.includes("โจทย์ปัญหา"))) ||
    tLower.includes("การบวก") ||
    tLower.includes("การลบ") ||
    tLower.includes("การคูณ") ||
    tLower.includes("การหาร")
  ) {
    if (isEarlyPrimary) {
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: 5,
        questions: [
          {
            questionNumber: 1,
            questionText: "ผลบวกของ 145 + 232 มีค่าเท่ากับข้อใด?",
            choices: ["ก. 377", "ข. 367", "ค. 477", "ง. 277"],
            correctAnswer: "ก",
            explanation: "บวกทีละหลัก: หลักหน่วย 5+2=7, หลักสิบ 4+3=7, หลักร้อย 1+2=3 รวมเป็น 377",
          },
          {
            questionNumber: 2,
            questionText: "ผลลบของ 586 - 243 มีค่าเท่ากับข้อใด?",
            choices: ["ก. 343", "ข. 323", "ค. 243", "ง. 353"],
            correctAnswer: "ก",
            explanation: "ลบทีละหลัก: หลักหน่วย 6-3=3, หลักสิบ 8-4=4, หลักร้อย 5-2=3 รวมเป็น 343",
          },
          {
            questionNumber: 3,
            questionText: "ต้นกล้ามีเงิน 45 บาท คุณแม่อีก 30 บาท ต้นกล้ามีเงินรวมทั้งหมดกี่บาท?",
            choices: ["ก. 75 บาท", "ข. 65 บาท", "ค. 85 บาท", "ง. 15 บาท"],
            correctAnswer: "ก",
            explanation: "โจทย์ถามเงินรวม นำ 45 + 30 = 75 บาท",
          },
          {
            questionNumber: 4,
            questionText: "แม่ค้ามีส้ม 60 ผล ขายไป 25 ผล แม่ค้าเหลือส้มกี่ผล?",
            choices: ["ก. 35 ผล", "ข. 45 ผล", "ค. 25 ผล", "ง. 85 ผล"],
            correctAnswer: "ก",
            explanation: "โจทย์ถามจำนวนที่เหลือ นำ 60 - 25 = 35 ผล",
          },
          {
            questionNumber: 5,
            questionText: "ถ้า 70 + 20 = 90 ประโยคสัญลักษณ์แสดงความสัมพันธ์ของการบวกและการลบตรงกับข้อใด?",
            choices: ["ก. 90 - 20 = 70", "ข. 90 + 20 = 70", "ค. 70 - 20 = 90", "ง. 20 - 70 = 90"],
            correctAnswer: "ก",
            explanation: "ความสัมพันธ์ของการบวกและการลบ: ผลบวก (90) ลบด้วยตัวบวกตัวใดตัวหนึ่ง (20) จะเท่ากับอีกตัวหนึ่ง (70)",
          },
        ],
      };
    }

    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: 5,
      questions: [
        {
          questionNumber: 1,
          questionText: "ผลลัพธ์ของ (450 + 250) × 3 เท่ากับข้อใด?",
          choices: ["ก. 2,100", "ข. 1,400", "ค. 2,400", "ง. 1,800"],
          correctAnswer: "ก",
          explanation: "คำนวณในวงเล็บก่อน 450 + 250 = 700 จากนั้นนำ 700 × 3 = 2,100",
        },
        {
          questionNumber: 2,
          questionText: "ผลหารและเศษของ 356 ÷ 5 คือข้อใด?",
          choices: ["ก. ได้ 71 เศษ 1", "ข. ได้ 70 เศษ 6", "ค. ได้ 72 เศษ 0", "ง. ได้ 71 เศษ 2"],
          correctAnswer: "ก",
          explanation: "356 ÷ 5 ได้ 71 (5 × 71 = 355) เหลือเศษ 1",
        },
        {
          questionNumber: 3,
          questionText: "โรงเรียนซื้อเก้าอี้ 12 แถว แถวละ 25 ตัว โรงเรียนซื้อเก้าอี้ทั้งหมดกี่ตัว?",
          choices: ["ก. 300 ตัว", "ข. 250 ตัว", "ค. 320 ตัว", "ง. 280 ตัว"],
          correctAnswer: "ก",
          explanation: "หาจำนวนเก้าอี้ทั้งหมดด้วยการคูณ: 12 × 25 = 300 ตัว",
        },
        {
          questionNumber: 4,
          questionText: "มีน้ำส้ม 1,500 มิลลิลิตร แบ่งใส่แก้ว 6 ใบ ใบละเท่าๆ กัน แก้วแต่ละใบจะมีน้ำส้มกี่มิลลิลิตร?",
          choices: ["ก. 250 มิลลิลิตร", "ข. 200 มิลลิลิตร", "ค. 300 มิลลิลิตร", "ง. 150 มิลลิลิตร"],
          correctAnswer: "ก",
          explanation: "การแบ่งเท่าๆ กัน ใช้การหาร: 1,500 ÷ 6 = 250 มิลลิลิตร",
        },
        {
          questionNumber: 5,
          questionText: "ข้อใดเป็นขั้นตอนแรกในการแก้โจทย์ปัญหาคณิตศาสตร์?",
          choices: [
            "ก. ทำความเข้าใจและวิเคราะห์ว่าโจทย์กำหนดอะไรและโจทย์ถามอะไร",
            "ข. ลงมือคิดคำนวณทันที",
            "ค. เขียนคำตอบลงในสมุด",
            "ง. ตรวจสอบคำตอบ",
          ],
          correctAnswer: "ก",
          explanation: "ขั้นตอนแรกในการแก้โจทย์ปัญหาคือการวิเคราะห์และทำความเข้าใจสิ่งที่โจทย์กำหนดให้และสิ่งที่โจทย์ถาม",
        },
      ],
    };
  }

  // 3C. คณิตศาสตร์: รูปเรขาคณิต แบบรูป เวลา เงิน มุม พื้นที่ ปริมาตร
  if (
    ((subLower.includes("คณิต") || subLower === "ma") &&
      (tLower.includes("เรขาคณิต") ||
        tLower.includes("รูปทรง") ||
        tLower.includes("เวลา") ||
        tLower.includes("นาฬิกา") ||
        tLower.includes("เงิน") ||
        tLower.includes("มุม") ||
        tLower.includes("พื้นที่") ||
        tLower.includes("ปริมาตร") ||
        tLower.includes("วงกลม") ||
        tLower.includes("สี่เหลี่ยม") ||
        tLower.includes("สามเหลี่ยม") ||
        tLower.includes("เส้นรอบรูป") ||
        tLower.includes("เส้นขนาน") ||
        tLower.includes("แบบรูป"))) ||
    tLower.includes("เรขาคณิต") ||
    tLower.includes("รูปทรงเรขาคณิต") ||
    tLower.includes("รูปเรขาคณิต")
  ) {
    if (isEarlyPrimary) {
      const earlyBank = [
        {
          questionText: "รูปที่มีด้าน 3 ด้าน และมุม 3 มุม คือรูปเรขาคณิตชนิดใด?",
          choices: ["รูปสามเหลี่ยม", "รูปสี่เหลี่ยม", "รูปวงกลม", "รูปวงรี"],
          correctAnswer: "ก",
          explanation: "รูปสามเหลี่ยมมี 3 ด้าน และ 3 มุม",
        },
        {
          questionText: "ธนบัตรใบละ 20 บาท จำนวน 2 ใบ รวมเป็นเงินกี่บาท?",
          choices: ["30 บาท", "40 บาท", "50 บาท", "22 บาท"],
          correctAnswer: "ข",
          explanation: "20 + 20 = 40 บาท",
        },
        {
          questionText: "บนหน้าปัดนาฬิกา เมื่อเข็มสั้นชี้ที่เลข 8 และเข็มยาวชี้ที่เลข 12 ในเวลากลางวัน คือเวลาใด?",
          choices: ["12 นาฬิกา", "20 นาฬิกา", "8 นาฬิกา (08:00 น.)", "6 นาฬิกา"],
          correctAnswer: "ค",
          explanation: "เข็มสั้นบอกชั่วโมง เข็มยาวบอกนาที ชี้เลข 8 ตรงกับเวลา 08:00 น.",
        },
        {
          questionText: "แบบรูป: 2, 4, 6, 8, ... จำนวนถัดไปคือจำนวนใด?",
          choices: ["9", "12", "7", "10"],
          correctAnswer: "ง",
          explanation: "เป็นแบบรูปของจำนวนที่เพิ่มขึ้นทีละ 2: 8 + 2 = 10",
        },
        {
          questionText: "เหรียญสิบบาท 3 เหรียญ มีค่าเท่ากับข้อใด?",
          choices: ["30 บาท", "20 บาท", "13 บาท", "35 บาท"],
          correctAnswer: "ก",
          explanation: "10 × 3 = 30 บาท",
        },
      ];
      const selected = formatQuestions(earlyBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    // 🎓 ระดับประถมปลาย (ป.3 - ป.6) และมัธยม: รูปเรขาคณิต 2 มิติ 3 มิติ มุม เส้นขนาน พื้นที่ เส้นรอบรูป ปริมาตร
    const upperGeomBank = [
      {
        questionText: "รูปสี่เหลี่ยมผืนผ้าที่มีความกว้าง 8 เซนติเมตร และความยาว 15 เซนติเมตร จะมีพื้นที่กี่ตารางเซนติเมตร?",
        choices: ["120 ตารางเซนติเมตร", "46 ตารางเซนติเมตร", "60 ตารางเซนติเมตร", "23 ตารางเซนติเมตร"],
        correctAnswer: "ก",
        explanation: "สูตรพื้นที่รูปสี่เหลี่ยมผืนผ้า = กว้าง × ยาว = 8 × 15 = 120 ตารางเซนติเมตร",
      },
      {
        questionText: "ผลบวกของขนาดของมุมภายในของรูปสามเหลี่ยมใดๆ มีค่าเท่ากับกี่องศา?",
        choices: ["90 องศา", "180 องศา", "270 องศา", "360 องศา"],
        correctAnswer: "ข",
        explanation: "ตามทฤษฎีเรขาคณิต ผลบวกของมุมภายในของรูปสามเหลี่ยมทุกรูปจะรวมกันได้เท่ากับ 180 องศาเสมอ",
      },
      {
        questionText: "วงกลมที่มีรัศมียาว 7 เซนติเมตร จะมีความยาวของเส้นรอบวงประมาณกี่เซนติเมตร? (กำหนดให้ π ≈ 22/7)",
        choices: ["22 เซนติเมตร", "33 เซนติเมตร", "44 เซนติเมตร", "154 เซนติเมตร"],
        correctAnswer: "ค",
        explanation: "สูตรความยาวเส้นรอบวง = 2πr = 2 × (22/7) × 7 = 44 เซนติเมตร",
      },
      {
        questionText: "กล่องทรงสี่เหลี่ยมมุมฉาก มีขนาดกว้าง 5 เซนติเมตร ยาว 12 เซนติเมตร และสูง 4 เซนติเมตร มีปริมาตรกี่ลูกบาศก์เซนติเมตร?",
        choices: ["60 ลูกบาศก์เซนติเมตร", "120 ลูกบาศก์เซนติเมตร", "200 ลูกบาศก์เซนติเมตร", "240 ลูกบาศก์เซนติเมตร"],
        correctAnswer: "ง",
        explanation: "สูตรปริมาตรทรงสี่เหลี่ยมมุมฉาก = กว้าง × ยาว × สูง = 5 × 12 × 4 = 240 ลูกบาศก์เซนติเมตร",
      },
      {
        questionText: "รูปเรขาคณิตสองมิติชนิดใดที่มีด้านทุกด้านยาวเท่ากัน และมุมทุกมุมเป็นมุมฉาก?",
        choices: ["รูปสี่เหลี่ยมจัตุรัส", "รูปสี่เหลี่ยมผืนผ้า", "รูปสี่เหลี่ยมขนมเปียกปูน", "รูปสี่เหลี่ยมด้านขนาน"],
        correctAnswer: "ก",
        explanation: "รูปสี่เหลี่ยมจัตุรัสมีด้านทั้งสี่ยาวเท่ากันและมีมุมทุกมุมเป็นมุมฉาก (90 องศา)",
      },
      {
        questionText: "รูปสามเหลี่ยมมุมฉากมีด้านประกอบมุมฉากยาว 6 เซนติเมตร และ 8 เซนติเมตร จะมีพื้นที่กี่ตารางเซนติเมตร?",
        choices: ["14 ตารางเซนติเมตร", "24 ตารางเซนติเมตร", "48 ตารางเซนติเมตร", "36 ตารางเซนติเมตร"],
        correctAnswer: "ข",
        explanation: "สูตรพื้นที่รูปสามเหลี่ยม = 1/2 × ฐาน × สูง = 1/2 × 6 × 8 = 24 ตารางเซนติเมตร",
      },
      {
        questionText: "รูปเรขาคณิตสามมิติที่มีฐานรูปวงกลม 2 ฐานขนานกัน และมีผิวโค้งเรียบเชื่อมระหว่างฐานทั้งสอง คือรูปทรงใด?",
        choices: ["กรวย", "พีระมิด", "ทรงกระบอก", "ปริซึมสามเหลี่ยม"],
        correctAnswer: "ค",
        explanation: "ทรงกระบอก (Cylinder) มีหน้าตัดหรือฐานทั้งสองเป็นรูปวงกลมที่เท่ากันทุกประการและอยู่บนระนาบที่ขนานกัน",
      },
      {
        questionText: "รูปหลายเหลี่ยม 'รูปห้าเหลี่ยมด้านเท่ามุมเท่า' จะมีขนาดของมุมภายในแต่ละมุมกี่องศา?",
        choices: ["72 องศา", "90 องศา", "100 องศา", "108 องศา"],
        correctAnswer: "ง",
        explanation: "ผลรวมมุมภายในรูป n เหลี่ยม = (n - 2) × 180° -> ห้าเหลี่ยม = 3 × 180° = 540° ดังนั้นมุมภายในแต่ละมุม = 540 ÷ 5 = 108 องศา",
      },
      {
        questionText: "วงกลมที่มีรัศมียาว 7 เซนติเมตร จะมีพื้นที่ประมาณกี่ตารางเซนติเมตร? (กำหนดให้ π ≈ 22/7)",
        choices: ["154 ตารางเซนติเมตร", "44 ตารางเซนติเมตร", "88 ตารางเซนติเมตร", "308 ตารางเซนติเมตร"],
        correctAnswer: "ก",
        explanation: "สูตรพื้นที่วงกลม = πr² = (22/7) × 7 × 7 = 154 ตารางเซนติเมตร",
      },
      {
        questionText: "รูปสี่เหลี่ยมชนิดใดที่ด้านตรงข้ามขนานกันเพียง 1 คู่เท่านั้น?",
        choices: ["รูปสี่เหลี่ยมด้านขนาน", "รูปสี่เหลี่ยมคางหมู", "รูปสี่เหลี่ยมรูปว่าว", "รูปสี่เหลี่ยมขนมเปียกปูน"],
        correctAnswer: "ข",
        explanation: "รูปสี่เหลี่ยมคางหมู คือรูปสี่เหลี่ยมที่มีด้านตรงข้ามขนานกันเพียงคู่เดียวเท่านั้น",
      },
      {
        questionText: "รูปสี่เหลี่ยมจัตุรัสที่มีความยาวด้านละ 9 เซนติเมตร จะมีความยาวรอบรูปเท่ากับกี่เซนติเมตร?",
        choices: ["18 เซนติเมตร", "81 เซนติเมตร", "36 เซนติเมตร", "27 เซนติเมตร"],
        correctAnswer: "ค",
        explanation: "ความยาวรอบรูปสี่เหลี่ยมจัตุรัส = 4 × ด้าน = 4 × 9 = 36 เซนติเมตร",
      },
      {
        questionText: "ข้อใดเป็นสมบัติของเส้นขนานที่ถูกต้อง?",
        choices: [
          "เส้นตรงสองเส้นที่ตัดกันเป็นมุมฉาก",
          "เส้นตรงสองเส้นที่อยู่บนระนาบเดียวกันและมีระยะห่างเท่ากันเสมอ",
          "เส้นตรงสองเส้นที่ลากมาบรรจบกันที่จุดหนึ่ง",
          "เส้นตรงสองเส้นที่เอียงเข้าหากันเรื่อยๆ",
        ],
        correctAnswer: "ข",
        explanation: "เส้นขนานคือเส้นตรงสองเส้นที่อยู่บนระนาบเดียวกัน มีระยะห่างระหว่างเส้นเท่ากันเสมอ และไม่มีวันตัดกัน",
      },
    ];
    const upperSelected = formatQuestions(upperGeomBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 3D. คณิตศาสตร์: เศษส่วน
  if (tLower.includes("เศษส่วน") || tLower.includes("ส่วน")) {
    // 👶 ระดับประถมต้น (ป.1 - ป.2): รูปภาพ ครึ่งหนึ่ง (1/2) หนึ่งในสี่ (1/4)
    if (isEarlyPrimary) {
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง เศษส่วนเบื้องต้น (${gradeLevel})`,
        totalQuestions: 5,
        questions: [
          {
            questionNumber: 1,
            questionText: "ขนมเค้ก 1 ชิ้น ถูกตัดแบ่งเป็น 2 ส่วนเท่าๆ กัน แต่ละส่วนเรียกว่าอะไร?",
            choices: [
              "ก. ครึ่งหนึ่ง (เศษหนึ่งส่วนสอง: 1/2)",
              "ข. สองชิ้นเต็ม",
              "ค. หนึ่งในสี่ส่วน",
              "ง. สามชิ้น",
            ],
            correctAnswer: "ก",
            explanation: "การแบ่งของ 1 สิ่ง ออกเป็น 2 ส่วนเท่ากัน แต่ละส่วนคือ ครึ่งหนึ่ง หรือ 1/2",
          },
          {
            questionNumber: 2,
            questionText: "รูปวงกลมแบ่งออกเป็น 4 ส่วนเท่าๆ กัน ระบายสีไป 1 ส่วน เขียนแทนด้วยข้อใด?",
            choices: [
              "ก. 1/4 (เศษหนึ่งส่วนสี่)",
              "ข. 4/1 (เศษสี่ส่วนหนึ่ง)",
              "ค. 2/4 (เศษสองส่วนสี่)",
              "ง. 1/2 (เศษหนึ่งส่วนสอง)",
            ],
            correctAnswer: "ก",
            explanation: "ระบายสี 1 ส่วน จากทั้งหมด 4 ส่วนเท่ากัน เขียนแทนด้วย 1/4",
          },
          {
            questionNumber: 3,
            questionText: "มีส้ม 4 ผล แบ่งให้เพื่อนไปครึ่งหนึ่ง เพื่อนจะได้ส้มกี่ผล?",
            choices: [
              "ก. 2 ผล",
              "ข. 1 ผล",
              "ค. 3 ผล",
              "ง. 4 ผล",
            ],
            correctAnswer: "ก",
            explanation: "ครึ่งหนึ่งของส้ม 4 ผล คือ 2 ผล",
          },
          {
            questionNumber: 4,
            questionText: 'ในเศษส่วน เช่น "1/2" ตัวเลขที่อยู่ข้างบนเรียกว่าอะไร?',
            choices: [
              "ก. ตัวเศษ",
              "ข. ตัวส่วน",
              "ค. ตัวบวก",
              "ง. ตัวคูณ",
            ],
            correctAnswer: "ก",
            explanation: "ตัวเลขด้านบนเรียกว่า ตัวเศษ แสดงส่วนที่ต้องการ",
          },
          {
            questionNumber: 5,
            questionText: 'ในเศษส่วน เช่น "1/2" ตัวเลขที่อยู่ข้างล่างเรียกว่าอะไร?',
            choices: [
              "ก. ตัวส่วน",
              "ข. ตัวเศษ",
              "ค. ตัวลบ",
              "ง. ตัวหาร",
            ],
            correctAnswer: "ก",
            explanation: "ตัวเลขด้านล่างเรียกว่า ตัวส่วน แสดงจำนวนส่วนทั้งหมดที่แบ่งเท่ากัน",
          },
        ],
      };
    }

    // 🎓 ระดับประถมกลาง - มัธยม (ป.3 ขึ้นไป)
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง เศษส่วน (${gradeLevel})`,
      totalQuestions: 5,
      questions: [
        {
          questionNumber: 1,
          questionText:
            "รูปสี่เหลี่ยมรูปหนึ่งถูกแบ่งออกเป็น 4 ส่วนเท่าๆ กัน และระบายสีไป 3 ส่วน เขียนเป็นเศษส่วนได้อย่างไร?",
          choices: [
            "ก. 3/4 (เศษสามส่วนสี่)",
            "ข. 4/3 (เศษสี่ส่วนสาม)",
            "ค. 1/4 (เศษหนึ่งส่วนสี่)",
            "ง. 3/1 (เศษสามส่วนหนึ่ง)",
          ],
          correctAnswer: "ก",
          explanation:
            "ตัวเศษ (3) แสดงจำนวนส่วนที่ระบายสี และตัวส่วน (4) แสดงจำนวนส่วนทั้งหมดที่แบ่งเท่ากัน",
        },
        {
          questionNumber: 2,
          questionText: 'ข้อใดจัดเป็น "เศษส่วนแท้" (ตัวเศษน้อยกว่าตัวส่วน)?',
          choices: ["ก. 3/7", "ข. 8/5", "ค. 9/4", "ง. 6/6"],
          correctAnswer: "ก",
          explanation: "เศษส่วนแท้ คือ เศษส่วนที่มีตัวเศษน้อยกว่าตัวส่วน เช่น 3/7",
        },
        {
          questionNumber: 3,
          questionText: "ผลบวกของ 2/9 + 4/9 มีค่าเท่ากับข้อใด?",
          choices: ["ก. 6/9", "ข. 6/18", "ค. 2/9", "ง. 8/9"],
          correctAnswer: "ก",
          explanation:
            "การบวกเศษส่วนที่มีตัวส่วนเท่ากัน ให้นำตัวเศษมาบวกกันโดยตัวส่วนคงเดิม: (2 + 4)/9 = 6/9",
        },
        {
          questionNumber: 4,
          questionText: "ข้อใดเปรียบเทียบเศษส่วนได้ถูกต้อง?",
          choices: ["ก. 5/8 > 3/8", "ข. 2/7 > 4/7", "ค. 1/5 = 3/5", "ง. 4/9 < 2/9"],
          correctAnswer: "ก",
          explanation:
            "เศษส่วนที่มีตัวส่วนเท่ากัน เศษส่วนที่มีตัวเศษมากกว่าจะมีค่ามากกว่า ดังนั้น 5/8 มากกว่า 3/8",
        },
        {
          questionNumber: 5,
          questionText:
            "คุณแม่มีพิซซ่า 1 ถาด แบ่งให้น้อง 2/6 ถาด และแบ่งให้พี่ 3/6 ถาด รวมแบ่งพิซซ่าไปเท่าใด?",
          choices: ["ก. 5/6 ถาด", "ข. 5/12 ถาด", "ค. 1/6 ถาด", "ง. เต็มถาดพอดี"],
          correctAnswer: "ก",
          explanation: "นำส่วนที่แบ่งให้น้องและพี่มารวมกัน: 2/6 + 3/6 = 5/6 ถาด",
        },
      ],
    };
  }

  // 3E. กลุ่มสาระการเรียนรู้คณิตศาสตร์ทั่วไป (ป้องกันข้อสอบวิชาคณิตศาสตร์กลายเป็นคำถามปรัชญานามธรรม)
  if (subLower.includes("คณิต") || subLower.includes("math") || subLower === "ma") {
    if (isEarlyPrimary) {
      const earlyMathBank = [
        {
          questionText: "จำนวน 'หนึ่งร้อยยี่สิบห้า' เขียนเป็นตัวเลขฮินดูอารบิกและตัวเลขไทยได้ตามข้อใด?",
          choices: ["152 และ ๑๕๒", "125 และ ๑๒๕", "215 และ ๒๑๕", "521 และ ๕๒๑"],
          correctAnswer: "ข",
          explanation: "หนึ่งร้อยยี่สิบห้า เขียนแทนด้วย 125 และ ๑๒๕",
        },
        {
          questionText: "ผลบวกของ 32 + 15 มีค่าเท่ากับข้อใด?",
          choices: ["45", "57", "47", "37"],
          correctAnswer: "ค",
          explanation: "32 + 15 = 47 (หลักหน่วย 2+5=7, หลักสิบ 3+1=4)",
        },
        {
          questionText: "ข้อใดใช้เครื่องหมายเปรียบเทียบจำนวนได้ถูกต้อง?",
          choices: ["42 < 24", "90 = 99", "31 > 35", "85 > 58"],
          correctAnswer: "ง",
          explanation: "85 มีค่ามากกว่า 58 ดังนั้น 85 > 58 ถูกต้อง",
        },
        {
          questionText: "แม่ให้เงิน 50 บาท ซื้อสมุดไป 20 บาท จะเหลือเงินกี่บาท?",
          choices: ["30 บาท", "25 บาท", "35 บาท", "70 บาท"],
          correctAnswer: "ก",
          explanation: "50 - 20 = 30 บาท",
        },
        {
          questionText: "ผลคูณของ 4 × 5 มีค่าเท่ากับข้อใด?",
          choices: ["9", "20", "25", "15"],
          correctAnswer: "ข",
          explanation: "4 × 5 = 20",
        },
      ];
      const selected = formatQuestions(earlyMathBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ วิชาคณิตศาสตร์ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperMathBank = [
      {
        questionText: "ผลลัพธ์ของ (120 × 5) - (250 ÷ 5) มีค่าเท่ากับข้อใด?",
        choices: ["550", "600", "500", "650"],
        correctAnswer: "ก",
        explanation: "คำนวณตามลำดับการดำเนินการ: (120 × 5) = 600 และ (250 ÷ 5) = 50 จากนั้น 600 - 50 = 550",
      },
      {
        questionText: "ร้านค้าติดป้ายราคาเสื้อ 500 บาท ลดราคา 20% ผู้ซื้อจะต้องจ่ายเงินกี่บาท?",
        choices: ["350 บาท", "400 บาท", "420 บาท", "450 บาท"],
        correctAnswer: "ข",
        explanation: "ส่วนลด 20% ของ 500 = (20/100) × 500 = 100 บาท ดังนั้นต้องจ่ายเงิน 500 - 100 = 400 บาท",
      },
      {
        questionText: "ตัวหารร่วมมากที่สุด (ห.ร.ม.) ของ 12 และ 18 คือจำนวนใด?",
        choices: ["2", "3", "6", "36"],
        correctAnswer: "ค",
        explanation: "ตัวหารของ 12 คือ 1, 2, 3, 4, 6, 12 และของ 18 คือ 1, 2, 3, 6, 9, 18 ตัวหารร่วมที่มากที่สุดคือ 6",
      },
      {
        questionText: "ถังน้ำทรงสี่เหลี่ยมมุมฉากมีน้ำอยู่ 3/5 ของถัง ถ้าถังมีความจุ 1,000 ลิตร จะมีน้ำอยู่ในถังกี่ลิตร?",
        choices: ["300 ลิตร", "400 ลิตร", "500 ลิตร", "600 ลิตร"],
        correctAnswer: "ง",
        explanation: "ปริมาณน้ำในถัง = (3/5) × 1,000 = 600 ลิตร",
      },
      {
        questionText: "สระว่ายน้ำทรงสี่เหลี่ยมมุมฉาก ยาว 50 เมตร กว้าง 20 เมตร และลึก 2 เมตร จุน้ำได้เต็มที่กี่ลูกบาศก์เมตร?",
        choices: ["2,000 ลูกบาศก์เมตร", "1,000 ลูกบาศก์เมตร", "500 ลูกบาศก์เมตร", "200 ลูกบาศก์เมตร"],
        correctAnswer: "ก",
        explanation: "ความจุ = กว้าง × ยาว × ลึก = 20 × 50 × 2 = 2,000 ลูกบาศก์เมตร",
      },
      {
        questionText: "สมการ 3x + 12 = 27 ค่าของ x มีค่าเท่ากับข้อใด?",
        choices: ["3", "5", "7", "9"],
        correctAnswer: "ข",
        explanation: "3x = 27 - 12 -> 3x = 15 -> x = 15 ÷ 3 = 5",
      },
      {
        questionText: "รถยนต์วิ่งด้วยความเร็วคงที่ 80 กิโลเมตรต่อชั่วโมง ในเวลา 3 ชั่วโมงครึ่ง (3.5 ชั่วโมง) จะแล่นได้ระยะทางกี่กิโลเมตร?",
        choices: ["240 กิโลเมตร", "260 กิโลเมตร", "280 กิโลเมตร", "300 กิโลเมตร"],
        correctAnswer: "ค",
        explanation: "ระยะทาง = ความเร็ว × เวลา = 80 × 3.5 = 280 กิโลเมตร",
      },
      {
        questionText: "ผลรวมของมุมภายในรูปหกเหลี่ยมมีค่าเท่ากับกี่องศา?",
        choices: ["360 องศา", "540 องศา", "600 องศา", "720 องศา"],
        correctAnswer: "ง",
        explanation: "ผลรวมมุมภายในรูป n เหลี่ยม = (n - 2) × 180° = (6 - 2) × 180° = 4 × 180° = 720 องศา",
      },
    ];
    const upperSelected = formatQuestions(upperMathBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ วิชาคณิตศาสตร์ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 4. วิทยาศาสตร์: สิ่งมีชีวิต พืช สัตว์ ระบบนิเวศ
  if (
    tLower.includes("สัตว์") ||
    tLower.includes("สิ่งมีชีวิต") ||
    tLower.includes("พืช") ||
    tLower.includes("นิเวศ") ||
    ((subLower.includes("วิทย์") || subLower === "sc") &&
      (tLower.includes("ชีวิต") || tLower.includes("ต้นไม้") || tLower.includes("เซลล์")))
  ) {
    if (isEarlyPrimary) {
      const earlyBank = [
        {
          questionText: "สัตว์ชนิดใดอาศัยอยู่ในน้ำและใช้ครีบในการว่ายน้ำ?",
          choices: ["ปลา", "นก", "ลิง", "กระต่าย"],
          correctAnswer: "ก",
          explanation: "ปลาเป็นสัตว์น้ำ อาศัยอยู่ในน้ำและมีครีบช่วยในการว่ายน้ำ",
        },
        {
          questionText: "สัตว์ชนิดใดจัดเป็นสัตว์กินพืชเป็นอาหาร?",
          choices: ["เสือ", "วัว และ ม้า", "จระเข้", "สิงโต"],
          correctAnswer: "ข",
          explanation: "วัวและม้ากินหญ้าและพืชเป็นอาหารหลัก จัดเป็นสัตว์กินพืช",
        },
        {
          questionText: "สัตว์เลี้ยงที่มี 4 ขา ร้อง 'เหมียวๆ' และชอบจับหนู คือสัตว์ชนิดใด?",
          choices: ["สุนัข", "ไก่", "แมว", "เป็ด"],
          correctAnswer: "ค",
          explanation: "แมวเป็นสัตว์เลี้ยงลูกด้วยน้ำนม ร้องเหมียวๆ และมีสัญชาตญาณจับหนู",
        },
        {
          questionText: "สิ่งใดจำเป็นที่สุดที่สิ่งมีชีวิตทุกชนิดต้องใช้ในการหายใจ?",
          choices: ["เสื้อผ้า", "ของเล่น", "แสงไฟ", "อากาศ (แก๊สออกซิเจน)"],
          correctAnswer: "ง",
          explanation: "สิ่งมีชีวิตต้องการแก๊สออกซิเจนในอากาศเพื่อใช้ในกระบวนการหายใจและดำรงชีวิต",
        },
        {
          questionText: "ส่วนใดของพืชทำหน้าที่ดูดน้ำและแร่ธาตุจากดินขึ้นไปเลี้ยงลำต้น?",
          choices: ["ราก", "ใบ", "ดอก", "ผล"],
          correctAnswer: "ก",
          explanation: "รากทำหน้าที่ยึดลำต้นและดูดน้ำพร้อมแร่ธาตุในดินขึ้นไปเลี้ยงส่วนต่างๆ ของพืช",
        },
      ];
      const selected = formatQuestions(earlyBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "โครงสร้างใดของเซลล์พืชที่ทำหน้าที่สร้างอาหารผ่านกระบวนการสังเคราะห์ด้วยแสง?",
        choices: ["คลอโรพลาสต์ (Chloroplast)", "ไมโทคอนเดรีย", "ผนังเซลล์", "ไรโบโซม"],
        correctAnswer: "ก",
        explanation: "คลอโรพลาสต์มีสารคลอโรฟิลล์สีเขียว ทำหน้าที่ดักจับพลังงานแสงเพื่อสร้างน้ำตาลกลูโคส",
      },
      {
        questionText: "สัตว์ในข้อใดจัดเป็นสัตว์มีกระดูกสันหลังกลุ่ม 'สัตว์ครึ่งน้ำครึ่งบก' (Amphibians)?",
        choices: ["จระเข้ และ เต่า", "กบ เขียด และ ปาด", "ปลาไหล และ ปลากัด", "เป็ด และ ห่าน"],
        correctAnswer: "ข",
        explanation: "กบและเขียดวางไข่ในน้ำ ตัวอ่อนหายใจด้วยเหงือก เมื่อโตเต็มวัยหายใจด้วยปอดและผิวหนัง จัดเป็นสัตว์ครึ่งน้ำครึ่งบก",
      },
      {
        questionText: "ในสายใยอาหาร (Food Web) สิ่งมีชีวิตที่ทำหน้าที่เป็น 'ผู้ผลิต' (Producer) คือข้อใด?",
        choices: ["ตั๊กแตน", "เหยี่ยว", "หญ้าและพืชสีเขียว", "เห็ดรา"],
        correctAnswer: "ค",
        explanation: "พืชสีเขียวสามารถสังเคราะห์ด้วยแสงสร้างอาหารได้เอง จึงจัดเป็นผู้ผลิตในระบบนิเวศ",
      },
      {
        questionText: "ปัจจัยสำคัญ 4 ประการที่จำเป็นต่อการเจริญเติบโตของพืชคือข้อใด?",
        choices: [
          "น้ำ แสงแดด อากาศ และแร่ธาตุในดิน",
          "น้ำตาล เกลือ ความมืด และสารเคมี",
          "ลมแรง แสงไฟนีออน น้ำมัน และทราย",
          "เสียงเพลง แสงจันทร์ ปุ๋ยเคมี และพลาสติก",
        ],
        correctAnswer: "ก",
        explanation: "พืชต้องการน้ำ แสงแดด อากาศ (คาร์บอนไดออกไซด์และออกซิเจน) และแร่ธาตุในการเจริญเติบโต",
      },
      {
        questionText: "พฤติกรรมการปรับตัวด้านสรีระของสัตว์ในเขตหนาวเพื่อรักษาอุณหภูมิร่างกายให้คงที่ตรงกับข้อใด?",
        choices: [
          "มีผิวหนังบางและไม่มีขน",
          "มีชั้นไขมันหนาใต้ผิวหนังและมีขนหนาแน่น",
          "จำศีลตลอดทั้งปีโดยไม่ตื่น",
          "เปลี่ยนสีผิวให้โปร่งใส",
        ],
        correctAnswer: "ข",
        explanation: "สัตว์ขั้วโลก เช่น หมีขาว เพนกวิน มีชั้นไขมันหนาใต้ผิวหนังและขนดกหนาเพื่อเป็นฉนวนกันความหนาวเย็น",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 5. วิทยาศาสตร์: สสาร พลังงาน แรง แสง เสียง ไฟฟ้า
  if (
    tLower.includes("แรง") ||
    tLower.includes("สาร") ||
    tLower.includes("พลังงาน") ||
    tLower.includes("ไฟฟ้า") ||
    tLower.includes("แสง") ||
    tLower.includes("เสียง") ||
    tLower.includes("สสาร")
  ) {
    if (isEarlyPrimary) {
      const earlyBank = [
        {
          questionText: "เมื่อเราออกแรงผลักสิ่งของ วัตถุจะเคลื่อนที่อย่างไร?",
          choices: [
            "เคลื่อนที่ไปข้างหน้าตามทิศทางที่เราออกแรง",
            "อยู่เฉยๆ ไม่ขยับ",
            "ลอยขึ้นบนฟ้าทันที",
            "หายไป",
          ],
          correctAnswer: "ก",
          explanation: "แรงผลักทำให้วัตถุเคลื่อนที่ไปข้างหน้าตามทิศทางของแรง",
        },
        {
          questionText: "สิ่งใดเป็นแหล่งกำเนิดแสงที่ใหญ่ที่สุดในธรรมชาติ?",
          choices: ["ไฟฉาย", "ดวงอาทิตย์", "หลอดไฟนีออน", "จอโทรทัศน์"],
          correctAnswer: "ข",
          explanation: "ดวงอาทิตย์ให้ทั้งแสงสว่างและความอบอุ่นแก่โลก",
        },
        {
          questionText: "อวัยวะใดของร่างกายที่ใช้ในการรับฟังเสียง?",
          choices: ["ตา", "จมูก", "หู", "ปาก"],
          correctAnswer: "ค",
          explanation: "หูมีหน้าที่รับคลื่นเสียงทำให้เราได้ยินเสียงรอบตัว",
        },
        {
          questionText: "ข้อใดเป็นวิธีใช้เครื่องใช้ไฟฟ้าอย่างปลอดภัย?",
          choices: [
            "ดึงสายไฟแรงๆ",
            "เสียบปลั๊กทิ้งไว้ตลอดเวลา",
            "สัมผัสสายไฟที่ชำรุด",
            "ไม่ใช้มือเปียกน้ำจับปลั๊กไฟ",
          ],
          correctAnswer: "ง",
          explanation: "น้ำเป็นตัวนำไฟฟ้า การใช้มือเปียกจับปลั๊กอาจเกิดอันตรายจากไฟดูดได้",
        },
        {
          questionText: "ของเล่นที่เคลื่อนที่ได้ด้วยแรงลมคือข้อใด?",
          choices: ["กังหันลม หรือ ว่าว", "ลูกแก้ว", "ตุ๊กตาผ้า", "ตัวต่อไม้"],
          correctAnswer: "ก",
          explanation: "ลมคืออากาศที่เคลื่อนที่ สามารถผลักใบพัดกังหันลมหรือดันว่าวให้ลอยขึ้นได้",
        },
      ];
      const selected = formatQuestions(earlyBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "เมื่อออกแรงดึงวัตถุไปทางขวา 10 นิวตัน และมีแรงเสียดทานต้านการเคลื่อนที่ไปทางซ้าย 4 นิวตัน แรงลัพธ์ที่กระทำต่อวัตถุมีขนาดและทิศทางใด?",
        choices: [
          "6 นิวตัน ไปทางขวา",
          "14 นิวตัน ไปทางขวา",
          "6 นิวตัน ไปทางซ้าย",
          "4 นิวตัน ไปทางขวา",
        ],
        correctAnswer: "ก",
        explanation: "แรงลัพธ์ = แรงดึง - แรงเสียดทาน = 10 - 4 = 6 นิวตัน ไปตามทิศทางของแรงที่มากกว่าคือทางขวา",
      },
      {
        questionText: "การที่น้ำแข็งเปลี่ยนสถานะกลายเป็นน้ำเหลว จัดเป็นการเปลี่ยนแปลงทางกายภาพชนิดใด?",
        choices: ["การระเหิด", "การหลอมเหลว", "การควบแน่น", "การแข็งตัว"],
        correctAnswer: "ข",
        explanation: "การที่ของแข็งเปลี่ยนสถานะเป็นของเหลวเมื่อได้รับความร้อน เรียกว่า การหลอมเหลว",
      },
      {
        questionText: "เสียงเดินทางผ่านตัวกลางชนิดใดได้เร็วที่สุด?",
        choices: ["ก๊าซ (อากาศ)", "ของเหลว (น้ำ)", "ของแข็ง (เหล็ก)", "สุญญากาศ"],
        correctAnswer: "ค",
        explanation: "เสียงเป็นคลื่นกลที่ต้องอาศัยตัวกลาง อนุภาคของของแข็งเรียงชิดติดกันมากที่สุด ทำให้ถ่ายทอดพลังงานเสียงได้เร็วที่สุด",
      },
      {
        questionText: "วงจรไฟฟ้าอย่างง่ายที่ต่อหลอดไฟแบบใด หากหลอดไฟดวงหนึ่งดับ หลอดไฟดวงอื่นจะยังคงสว่างอยู่?",
        choices: ["วงจรแบบอนุกรม", "วงจรแบบวงกลม", "วงจรเปิด", "วงจรแบบขนาน"],
        correctAnswer: "ง",
        explanation: "วงจรแบบขนาน (Parallel Circuit) มีเส้นทางเดินกระแสไฟฟ้าแยกกัน หากหลอดหนึ่งขาด หลอดอื่นยังทำงานได้ตามปกติ",
      },
      {
        questionText: "พลังงานแสงจากดวงอาทิตย์สามารถเปลี่ยนเป็นพลังงานไฟฟ้าได้โดยใช้อุปกรณ์ใด?",
        choices: ["เซลล์สุริยะ (Solar Cell)", "กังหันลม", "เครื่องกำเนิดไฟฟ้าพลังน้ำ", "หม้อแปลงไฟฟ้า"],
        correctAnswer: "ก",
        explanation: "เซลล์สุริยะ (Solar Cell) ทำหน้าที่เปลี่ยนพลังงานแสงอาทิตย์ให้เป็นพลังงานไฟฟ้าโดยตรง",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 5B. วิทยาศาสตร์และเทคโนโลยีทั่วไป (คลุมตัวชี้วัดหลักสูตรแกนกลาง ว1.1 - ว4.2 ทุกระดับชั้น)
  if (
    subLower.includes("วิทย์") ||
    subLower === "sc" ||
    subLower.includes("science") ||
    tLower.includes("วิทยาศาสตร์") ||
    tLower.includes("ระบบสุริยะ") ||
    tLower.includes("ดวงดาว") ||
    tLower.includes("อวกาศ") ||
    tLower.includes("ดิน") ||
    tLower.includes("หิน") ||
    tLower.includes("บรรยากาศ") ||
    tLower.includes("อากาศ")
  ) {
    if (isEarlyPrimary) {
      const earlyBank = [
        {
          questionText: "สิ่งใดช่วยให้พืชสามารถสร้างอาหารเองได้ผ่านการสังเคราะห์ด้วยแสง?",
          choices: ["แสงแดดและคลอโรฟิลล์", "ความมืด", "ลมพัดแรง", "เสียงดนตรี"],
          correctAnswer: "ก",
          explanation: "พืชใช้แสงแดด น้ำ แก๊สคาร์บอนไดออกไซด์ และสารสีเขียว (คลอโรฟิลล์) ในการสร้างอาหาร",
        },
        {
          questionText: "โลกของเราหมุนรอบตัวเองทำให้เกิดปรากฏการณ์ใด?",
          choices: ["ฤดูกาล", "กลางวันและกลางคืน", "น้ำขึ้นน้ำลง", "สุริยุปราคา"],
          correctAnswer: "ข",
          explanation: "การหมุนรอบตัวเองของโลกจากทิศตะวันตกไปทิศตะวันออกทำให้เกิดกลางวันและกลางคืน",
        },
        {
          questionText: "สัตว์ชนิดใดจัดเป็นสัตว์เลี้ยงลูกด้วยน้ำนมที่อาศัยอยู่ในน้ำ?",
          choices: ["ปลาฉลาม", "ปลาการ์ตูน", "วาฬ และ โลมา", "เต่าทะเล"],
          correctAnswer: "ค",
          explanation: "วาฬและโลมาหายใจด้วยปอด เลี้ยงลูกด้วยน้ำนม จัดเป็นสัตว์เลี้ยงลูกด้วยน้ำนม ไม่ใช่ปลา",
        },
        {
          questionText: "เมื่อนำแม่เหล็กขั้วเดียวกัน (เช่น ขั้วเหนือกับขั้วเหนือ) มาเข้าใกล้กัน จะเกิดแรงใด?",
          choices: ["แรงดึงดูด", "ไม่เกิดแรงใดๆ", "แรงหมุน", "แรงผลัก"],
          correctAnswer: "ง",
          explanation: "แม่เหล็กขั้วเหมือนกันจะผลักกัน ส่วนขั้วต่างกันจะดูดกัน",
        },
      ];
      const selected = formatQuestions(earlyBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "ในการทดลองเพื่อทดสอบว่า 'ปริมาณน้ำมีผลต่อการเจริญเติบโตของต้นถั่วหรือไม่' ข้อใดคือ 'ตัวแปรต้น' (ตัวแปรอิสระ)?",
        choices: [
          "ปริมาณน้ำที่รดให้ต้นถั่วในแต่ละวัน",
          "ความสูงของต้นถั่วที่วัดได้",
          "ชนิดของดินและกระถางที่ปลูก",
          "ปริมาณแสงแดดที่ต้นถั่วได้รับ",
        ],
        correctAnswer: "ก",
        explanation: "ตัวแปรต้น คือ สิ่งที่ผู้ทดลองกำหนดให้แตกต่างกันเพื่อศึกษาผล ในที่นี้คือ ปริมาณน้ำ",
      },
      {
        questionText: "กระบวนการสังเคราะห์ด้วยแสงของพืช (Photosynthesis) ผลิตภัณฑ์สำคัญที่ได้คือข้อใด?",
        choices: [
          "แก๊สคาร์บอนไดออกไซด์และน้ำตาล",
          "น้ำตาลกลูโคสและแก๊สออกซิเจน",
          "แก๊สไนโตรเจนและแร่ธาตุ",
          "กรดไขมันและโปรตีน",
        ],
        correctAnswer: "ข",
        explanation: "สมการการสังเคราะห์ด้วยแสง: น้ำ + คาร์บอนไดออกไซด์ + แสง -> น้ำตาลกลูโคส + ออกซิเจน + น้ำ",
      },
      {
        questionText: "หินประเภทใดที่เกิดจากการทับถมของตะกอน ซากพืชซากสัตว์ และสารเคมี เป็นเวลานานจนกลายเป็นหิน?",
        choices: ["หินอัคนี", "หินแปร", "หินตะกอน (หินชั้น)", "หินบะซอลต์"],
        correctAnswer: "ค",
        explanation: "หินตะกอน หรือ หินชั้น เกิดจากการทับถม อัดแน่น และเชื่อมประสานของตะกอนต่างๆ มักพบซากดึกดำบรรพ์ (ฟอสซิล)",
      },
      {
        questionText: "ดาวเคราะห์ดวงใดในระบบสุริยะที่ได้รับฉายาว่า 'ดาวเคราะห์สีแดง' เนื่องจากผิวมีสนิมเหล็กเป็นจำนวนมาก?",
        choices: ["ดาวศุกร์", "ดาวพุธ", "ดาวพฤหัสบดี", "ดาวอังคาร"],
        correctAnswer: "ง",
        explanation: "ดาวอังคาร (Mars) มีผิวเต็มไปด้วยออกไซด์ของเหล็ก (สนิมเหล็ก) จึงสะท้อนแสงเป็นสีส้มแดงเด่นชัด",
      },
      {
        questionText: "ความสัมพันธ์ระหว่าง 'นกเอี้ยงกับควาย' ในระบบนิเวศ จัดเป็นภาวะความสัมพันธ์แบบใด?",
        choices: [
          "ภาวะได้ประโยชน์ร่วมกัน (Protocooperation: +/+ แยกกันอยู่ได้)",
          "ภาวะพึ่งพากัน (Mutualism: แยกจากกันไม่ได้)",
          "ภาวะอิงอาศัย (Commensalism: +/0)",
          "ภาวะปรสิต (Parasitism: +/-)",
        ],
        correctAnswer: "ก",
        explanation: "นกเอี้ยงกินแมลงบนหลังควาย ทั้งคู่ได้ประโยชน์ (+/+) แต่สามารถแยกกันดำรงชีวิตได้ จัดเป็นภาวะได้ประโยชน์ร่วมกัน",
      },
      {
        questionText: "สิ่งมีชีวิตในข้อใดจัดเป็น 'ผู้บริโภคซากสัตว์' (Scavenger) ในโซ่อาหาร?",
        choices: ["เสือดาว", "แร้ง และ ไฮยีนา", "กวางป่า", "เห็ดรา"],
        correctAnswer: "ข",
        explanation: "แร้งและไฮยีนาเป็นสัตว์ที่กินซากสัตว์ที่ตายแล้วเป็นอาหาร ส่วนเห็ดราจัดเป็นผู้ย่อยสลายสารอินทรีย์ (Decomposer)",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ วิทยาศาสตร์ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 6. สังคมศึกษา ศาสนา และวัฒนธรรม
  if (
    subLower.includes("สังคม") ||
    subLower === "so" ||
    tLower.includes("ศาสนา") ||
    tLower.includes("พลเมือง") ||
    tLower.includes("ประชาธิปไตย") ||
    tLower.includes("เศรษฐศาสตร์") ||
    tLower.includes("ประวัติศาสตร์") ||
    tLower.includes("ภูมิศาสตร์") ||
    tLower.includes("วันสำคัญ")
  ) {
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: "ศาสนาพุทธมีใครเป็นศาสดาหรือผู้ก่อตั้งศาสนา?",
          choices: ["พระพุทธเจ้า", "พระสงฆ์", "พระมหากษัตริย์", "เทวดา"],
          correctAnswer: "ก",
          explanation: "พระพุทธเจ้า คือ ศาสดาเอกของพระพุทธศาสนา ผู้ตรัสรู้ชอบได้โดยพระองค์เอง",
        },
        {
          questionText: "วันสำคัญทางพระพุทธศาสนาที่ตรงกับวันเพ็ญเดือน 6 และเป็นวันประสูติ ตรัสรู้ ปรินิพพาน คือวันใด?",
          choices: ["วันมาฆบูชา", "วันวิสาขบูชา", "วันอาสาฬหบูชา", "วันเข้าพรรษา"],
          correctAnswer: "ข",
          explanation: "วันวิสาขบูชา ตรงกับวันขึ้น 15 ค่ำ เดือน 6 เป็นวันคล้ายวันประสูติ ตรัสรู้ และปรินิพพานของพระพุทธเจ้า",
        },
        {
          questionText: "การปฏิบัติตนเป็นพลเมืองดีในโรงเรียนตรงกับข้อใด?",
          choices: ["ทิ้งขยะลงบนพื้นห้อง", "ส่งเสียงดังรบกวนผู้อื่น", "ตั้งใจเรียนและเคารพกฎระเบียบของโรงเรียน", "แย่งของเล่นเพื่อน"],
          correctAnswer: "ค",
          explanation: "การตั้งใจเรียนและปฏิบัติตามกฎระเบียบ เป็นหน้าที่ของนักเรียนที่ดี",
        },
        {
          questionText: "ข้อใดคือ 'ความต้องการ' (สิ่งที่อยากได้แต่ไม่จำเป็นต่อการมีชีวิต) ต่างจาก 'ความจำเป็น'?",
          choices: ["อาหารและน้ำดื่ม", "ยารักษาโรค", "เสื้อผ้าเครื่องนุ่งห่ม", "ของเล่นราคาแพง"],
          correctAnswer: "ง",
          explanation: "ของเล่นจัดเป็นความต้องการ (Want) ส่วนอาหาร เสื้อผ้า ยารักษาโรค และที่อยู่อาศัยเป็นปัจจัย 4 ที่จำเป็น (Need)",
        },
        {
          questionText: "ทิศหลักในแผนที่มีกี่ทิศ และทิศที่พระอาทิตย์ขึ้นเรียกว่าทิศใด?",
          choices: ["4 ทิศ คือ ทิศตะวันออก", "2 ทิศ คือ ทิศเหนือ", "4 ทิศ คือ ทิศตะวันตก", "3 ทิศ คือ ทิศใต้"],
          correctAnswer: "ก",
          explanation: "ทิศหลักมี 4 ทิศ (เหนือ ใต้ ออก ตก) โดยทิศที่ดวงอาทิตย์ขึ้นคือ ทิศตะวันออก",
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ สังคมศึกษาฯ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "การปกครองระบอบประชาธิปไตยอันมีพระมหากษัตริย์ทรงเป็นประมุข อำนาจอธิปไตยแบ่งออกเป็น 3 ฝ่าย คือข้อใด?",
        choices: [
          "ฝ่ายนิติบัญญัติ ฝ่ายบริหาร และฝ่ายตุลาการ",
          "ฝ่ายตำรวจ ฝ่ายทหาร และฝ่ายข้าราชการ",
          "ฝ่ายศาสนา ฝ่ายกษัตริย์ และฝ่ายประชาชน",
          "ฝ่ายโรงเรียน ฝ่ายวัด และฝ่ายชุมชน",
        ],
        correctAnswer: "ก",
        explanation: "อำนาจอธิปไตยแบ่งออกเป็น 3 ฝ่าย ได้แก่ นิติบัญญัติ (รัฐสภา), บริหาร (คณะรัฐมนตรี) และตุลาการ (ศาล)",
      },
      {
        questionText: "ผู้ผลิตและผู้บริโภคมีความสัมพันธ์กันอย่างไรในระบบเศรษฐกิจ?",
        choices: [
          "ผู้ผลิตนำเงินไปแจกผู้บริโภคฟรี",
          "ผู้ผลิตแปรรูปทรัพยากรเป็นสินค้า ส่วนผู้บริโภคใช้เงินซื้อเพื่อสนองความต้องการ",
          "ผู้บริโภคเป็นผู้ผลิตสินค้าให้กับตนเองเท่านั้น",
          "ทั้งสองฝ่ายไม่จำเป็นต้องมีปฏิสัมพันธ์กัน",
        ],
        correctAnswer: "ข",
        explanation: "ผู้ผลิตนำปัจจัยการผลิตมาสร้างสินค้าและบริการ ส่วนผู้บริโภคใช้เงินซื้อเพื่อนำไปอุปโภคบริโภค",
      },
      {
        questionText: "บุคคลสำคัญในประวัติศาสตร์ไทยที่มีบทบาทกอบกู้เอกราชของชาติไทยในสมัยกรุงธนบุรีคือใคร?",
        choices: [
          "พ่อขุนรามคำแหงมหาราช",
          "สมเด็จพระนเรศวรมหาราช",
          "สมเด็จพระเจ้าตากสินมหาราช",
          "พระบาทสมเด็จพระพุทธยอดฟ้าจุฬาโลกมหาราช",
        ],
        correctAnswer: "ค",
        explanation: "สมเด็จพระเจ้าตากสินมหาราช ทรงกอบกู้เอกราชของชาติไทยหลังเสียกรุงศรีอยุธยาครั้งที่ 2 และสถาปนากรุงธนบุรี",
      },
      {
        questionText: "เส้นสมมติที่ลากผ่านรอบโลกในแนวนอนเพื่อใช้วัดพิกัดทางภูมิศาสตร์เรียกว่าเส้นอะไร?",
        choices: [
          "เส้นแวง (ลองจิจูด)",
          "เส้นศูนย์สูตรและละติจูด",
          "เส้นเมริเดียนปฐม",
          "เส้นแบ่งเขตวันสากล",
        ],
        correctAnswer: "ข",
        explanation: "เส้นละติจูด (Latitude) คือเส้นสมมติแนวนอน โดยมีเส้นศูนย์สูตรแบ่งซีกโลกเหนือและซีกโลกใต้",
      },
      {
        questionText: "หลักปรัชญาของเศรษฐกิจพอเพียง ประกอบด้วย 3 ห่วง 2 เงื่อนไข ข้อใดไม่ใช่ 3 ห่วงดังกล่าว?",
        choices: [
          "ความร่ำรวยรวดเร็ว",
          "ความพอประมาณ",
          "ความมีเหตุผล",
          "การมีภูมิคุ้มกันที่ดีในตัว",
        ],
        correctAnswer: "ก",
        explanation: "3 ห่วงของเศรษฐกิจพอเพียง คือ พอประมาณ มีเหตุผล และมีภูมิคุ้มกันที่ดีในตัว (ไม่มีความร่ำรวยรวดเร็ว)",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ สังคมศึกษาฯ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 7. สุขศึกษาและพลศึกษา
  if (
    subLower.includes("สุข") ||
    subLower.includes("พล") ||
    subLower === "hp" ||
    tLower.includes("อาหารหลัก") ||
    tLower.includes("สุขภาพ") ||
    tLower.includes("กีฬา") ||
    tLower.includes("อวัยวะ") ||
    tLower.includes("ความปลอดภัย")
  ) {
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: "อาหารหลักหมู่ที่ 1 ได้แก่ เนื้อสัตว์ นม ไข่ และถั่วเมล็ดแห้ง ให้สารอาหารประเภทใด?",
          choices: [
            "โปรตีน (ช่วยสร้างกล้ามเนื้อและซ่อมแซมส่วนที่สึกหรอ)",
            "คาร์โบไฮเดรต",
            "ไขมัน",
            "วิตามิน",
          ],
          correctAnswer: "ก",
          explanation: "อาหารหมู่ที่ 1 ให้สารอาหารโปรตีน ช่วยให้ร่างกายเจริญเติบโตและซ่อมแซมส่วนที่สึกหรอ",
        },
        {
          questionText: "อวัยวะใดทำหน้าที่สูบฉีดเลือดไปเลี้ยงส่วนต่างๆ ทั่วร่างกาย?",
          choices: ["ปอด", "หัวใจ", "กระเพาะอาหาร", "ตับ"],
          correctAnswer: "ข",
          explanation: "หัวใจ ทำหน้าที่เสมือนเครื่องปั๊มน้ำ สูบฉีดเลือดไปยังอวัยวะต่างๆ ตลอดเวลา",
        },
        {
          questionText: "เพื่อสุขอนามัยที่ดี นักเรียนควรแปรงฟันอย่างน้อยวันละกี่ครั้งและเวลาใดบ้าง?",
          choices: [
            "สัปดาห์ละ 1 ครั้ง",
            "วันละ 1 ครั้ง ตอนเที่ยง",
            "วันละอย่างน้อย 2 ครั้ง ตอนเช้าและก่อนนอน",
            "เดือนละ 1 ครั้ง",
          ],
          correctAnswer: "ค",
          explanation: "ควรแปรงฟันอย่างถูกวิธีอย่างน้อยวันละ 2 ครั้ง คือ ตอนเช้าหลังตื่นนอน และก่อนเข้านอน",
        },
        {
          questionText: "เมื่อเดินข้ามถนนอย่างปลอดภัย นักเรียนควรข้ามที่ใด?",
          choices: ["วิ่งข้ามตัดหน้ารถ", "ข้ามตรงทางโค้ง", "มุดใต้สะพาน", "ทางม้าลาย หรือ สะพานลอย"],
          correctAnswer: "ง",
          explanation: "ทางม้าลายและสะพานลอยเป็นจุดข้ามถนนที่ปลอดภัยและถูกกฎจราจร",
        },
        {
          questionText: "การมีน้ำใจนักกีฬา (Sportsmanship) แสดงออกผ่านข้อใดได้ดีที่สุด?",
          choices: [
            "รู้แพ้ รู้ชนะ รู้อภัย และแสดงความยินดีกับผู้ชนะ",
            "โกรธและทะเลาะเมื่อแพ้",
            "เยาะเย้ยคู่แข่งเมื่อชนะ",
            "โกงกติกาเพื่อให้ชนะ",
          ],
          correctAnswer: "ก",
          explanation: "น้ำใจนักกีฬาคือ การรู้แพ้ รู้ชนะ รู้อภัย เคารพกติกา และให้เกียรติซึ่งกันและกัน",
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ สุขศึกษาฯ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "ระบบย่อยอาหารเริ่มต้นที่อวัยวะใดและสิ้นสุดที่อวัยวะใด?",
        choices: [
          "เริ่มต้นที่ปาก และสิ้นสุดที่ทวารหนัก",
          "เริ่มต้นที่กระเพาะอาหาร และสิ้นสุดที่ลำไส้ใหญ่",
          "เริ่มต้นที่หลอดอาหาร และสิ้นสุดที่ตับ",
          "เริ่มต้นที่ลำไส้เล็ก และสิ้นสุดที่กระเพาะ",
        ],
        correctAnswer: "ก",
        explanation: "การย่อยอาหารเริ่มต้นที่ปาก (มีฟันบดเคี้ยวและน้ำลาย) ผ่านหลอดอาหาร กระเพาะ ลำไส้เล็ก และกากอาหารขับออกทางทวารหนัก",
      },
      {
        questionText: "สารอาหารใดทำหน้าที่ให้พลังงานและความอบอุ่นแก่ร่างกายเป็นหลัก?",
        choices: [
          "วิตามินและเกลือแร่",
          "คาร์โบไฮเดรตและไขมัน",
          "น้ำและกากใย",
          "โปรตีนอย่างเดียว",
        ],
        correctAnswer: "ข",
        explanation: "คาร์โบไฮเดรต (ข้าว แป้ง น้ำตาล) และไขมัน เป็นแหล่งพลังงานหลักและความอบอุ่นของร่างกาย",
      },
      {
        questionText: "วิธีปฐมพยาบาลเบื้องต้นเมื่อถูกน้ำร้อนลวกหรือแผลไฟไหม้ระดับแรกคือข้อใด?",
        choices: [
          "ใช้น้ำปลาหรือยาสีฟันทาแผลทันที",
          "นำน้ำแข็งก้อนมากดแผลแรงๆ",
          "ล้างด้วยน้ำสะอาดอุณหภูมิห้องไหลผ่านประมาณ 10-15 นาที",
          "เจาะตุ่มพองให้แตกทันที",
        ],
        correctAnswer: "ค",
        explanation: "การใช้น้ำสะอาดอุณหภูมิห้องไหลผ่านจะช่วยลดความร้อน บรรเทาอาการปวดแสบปวดร้อน ไม่ควรใช้ยาสีฟันหรือน้ำปลาทาเพราะอาจติดเชื้อ",
      },
      {
        questionText: "การเปลี่ยนแปลงทางร่างกายที่สำคัญของวัยรุ่นหญิงและวัยรุ่นชายเกิดจากอิทธิพลของสิ่งใด?",
        choices: [
          "ปริมาณอาหารที่รับประทานในแต่ละมื้อ",
          "สภาพภูมิอากาศ",
          "การออกกำลังกายเพียงอย่างเดียว",
          "ฮอร์โมนเพศจากต่อมไร้ท่อ",
        ],
        correctAnswer: "ง",
        explanation: "การเจริญเติบโตเข้าสู่วัยแรกรุ่นถูกควบคุมด้วยฮอร์โมนเพศจากต่อมไร้ท่อ",
      },
      {
        questionText: "ข้อใดคือโทษและพิษภัยร้ายแรงที่สุดของการเสพยาเสพติด?",
        choices: [
          "ทำให้ร่างกายทรุดโทรม ประสาทหลอน เสียอนาคต และทำลายสังคม",
          "ทำให้อ่านหนังสือสอบได้คะแนนดีขึ้น",
          "ทำให้เป็นที่ยอมรับของเพื่อนทุกคน",
          "ช่วยให้ร่างกายแข็งแรงขึ้น",
        ],
        correctAnswer: "ก",
        explanation: "ยาเสพติดทำลายระบบประสาท สุขภาพร่างกาย จิตใจ ครอบครัว และสร้างความเสียหายต่อสังคม",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ สุขศึกษาฯ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 8. ศิลปะ ดนตรี นาฏศิลป์
  if (
    subLower.includes("ศิลปะ") ||
    subLower.includes("ดนตรี") ||
    subLower.includes("นาฏศิลป์") ||
    subLower === "ar" ||
    tLower.includes("แม่สี") ||
    tLower.includes("วงจรสี") ||
    tLower.includes("ทัศนศิลป์")
  ) {
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: "แม่สีขั้นที่ 1 (Primary Colors) ในทางทัศนศิลป์มี 3 สี คือสีใดบ้าง?",
          choices: [
            "แดง เหลือง น้ำเงิน",
            "เขียว ส้ม ม่วง",
            "ขาว ดำ เทา",
            "ชมพู ฟ้า ทอง",
          ],
          correctAnswer: "ก",
          explanation: "แม่สีขั้นที่ 1 ประกอบด้วย สีแดง สีเหลือง และสีน้ำเงิน ซึ่งสามารถนำมาผสมกันเกิดเป็นสีอื่นๆ ได้",
        },
        {
          questionText: "เมื่อนำสีแดงผสมกับสีเหลืองในปริมาณเท่ากัน จะได้สีอะไร?",
          choices: ["สีเขียว", "สีส้ม", "สีม่วง", "สีน้ำตาล"],
          correctAnswer: "ข",
          explanation: "สีแดง + สีเหลือง = สีส้ม ซึ่งเป็นสีขั้นที่ 2",
        },
        {
          questionText: "เครื่องดนตรีไทยชนิดใดจัดอยู่ในประเภท 'เครื่องตี'?",
          choices: ["ซออู้", "ขลุ่ยเพียงออ", "ระนาดเอก และ ฆ้องวง", "จะเข้"],
          correctAnswer: "ค",
          explanation: "ระนาดเอกและฆ้องวงเป็นเครื่องดนตรีประเภทเครื่องตี",
        },
        {
          questionText: "การแสดงนาฏศิลป์ไทยที่ต้องใช้ท่าทางสื่อความหมายแทนคำพูด เรียกว่าอะไร?",
          choices: ["การแสดงกล", "การร้องเพลงสากล", "การเต้นฮิปฮอป", "ภาษาท่า หรือ นาฏยศัพท์"],
          correctAnswer: "ง",
          explanation: "ภาษาท่าทางนาฏศิลป์ คือ การใช้มือ แขน ศีรษะ สื่อความหมาย อารมณ์ ความรู้สึกแทนคำพูด",
        },
        {
          questionText: "เครื่องดนตรีสากลข้อใดจัดเป็นเครื่องดนตรีประเภท 'เครื่องสาย' (String Instruments)?",
          choices: ["ไวโอลิน และ กีตาร์", "ทรัมเป็ต", "กลองชุด", "ฟลูต"],
          correctAnswer: "ก",
          explanation: "ไวโอลินและกีตาร์ทำให้เกิดเสียงจากการสั่นสะเทือนของสาย จัดเป็นเครื่องสาย",
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ ศิลปะฯ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "สีคู่ตรงข้าม (Complementary Colors) ในวงจรสี คือสีคู่ใด?",
        choices: [
          "สีแดง กับ สีเขียว",
          "สีแดง กับ สีส้ม",
          "สีเหลือง กับ สีส้ม",
          "สีน้ำเงิน กับ สีม่วง",
        ],
        correctAnswer: "ก",
        explanation: "สีแดงกับสีเขียว, สีเหลืองกับสีม่วง, สีน้ำเงินกับสีส้ม เป็นสีคู่ตรงข้ามที่ตัดกันอย่างชัดเจน",
      },
      {
        questionText: "ระยะความลึกและมิติในงานวาดภาพทิวทัศน์ (Perspective) ข้อใดถูกต้อง?",
        choices: [
          "สิ่งที่อยู่ไกลจะมีขนาดใหญ่กว่าสิ่งที่อยู่ใกล้เสมอ",
          "สิ่งที่อยู่ใกล้จะมีขนาดใหญ่และสีชัดเจน ส่วนสิ่งที่อยู่ไกลจะมีขนาดเล็กลงและสีซีดจางลง",
          "ทุกอย่างในภาพต้องมีขนาดและสีสันเท่ากันทั้งหมด",
          "ไม่สามารถใช้สีสร้างมิติในภาพวาดได้",
        ],
        correctAnswer: "ข",
        explanation: "หลักทัศนียภาพ (Perspective) สิ่งที่อยู่ใกล้ตาจะเห็นขนาดใหญ่ สีเข้มชัด ส่วนสิ่งที่อยู่ไกลจะเล็กลงและเลือนราง",
      },
      {
        questionText: "วงดนตรีไทยประเภทใดที่ใช้บรรเลงในงานมงคลและพิธีการสำคัญ ประกอบด้วย ระนาด ฆ้อง ปี่ และกลอง?",
        choices: ["วงเครื่องสาย", "วงมโหรี", "วงปี่พาทย์", "วงโยธวาทิต"],
        correctAnswer: "ค",
        explanation: "วงปี่พาทย์ ประกอบด้วยเครื่องเป่า (ปี่) และเครื่องตี (ระนาด ฆ้อง กลอง) ให้เสียงดังกังวาน หนักแน่น",
      },
      {
        questionText: "เพลงรำวงมาตรฐานมีทั้งหมดกี่เพลง และพัฒนามาจากการละเล่นพื้นบ้านใด?",
        choices: [
          "5 เพลง พัฒนามาจากการเต้นบัลเลต์",
          "12 เพลง พัฒนามาจากลิเก",
          "8 เพลง พัฒนามาจากโขน",
          "10 เพลง พัฒนามาจากการรำโทน",
        ],
        correctAnswer: "ง",
        explanation: "รำวงมาตรฐานมีทั้งหมด 10 เพลง ปรับปรุงและพัฒนามาจากการรำโทนของชาวบ้านในสมัยจอมพล ป. พิบูลสงคราม",
      },
      {
        questionText: "ตัวโน้ตดนตรีสากล 'ตัวกลม' (Whole note) มีค่าความยาวเสียงเท่ากับกี่จังหวะในอัตราจังหวะ 4/4?",
        choices: ["4 จังหวะ", "2 จังหวะ", "1 จังหวะ", "1/2 จังหวะ"],
        correctAnswer: "ก",
        explanation: "ในอัตราจังหวะ 4/4 ตัวกลมมีค่าความยาวเสียงเท่ากับ 4 จังหวะ, ตัวขาว = 2 จังหวะ, ตัวดำ = 1 จังหวะ",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ ศิลปะฯ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 9. การงานอาชีพ
  if (
    subLower.includes("การงาน") ||
    subLower.includes("อาชีพ") ||
    subLower === "ot" ||
    tLower.includes("งานบ้าน") ||
    tLower.includes("เกษตร") ||
    tLower.includes("เครื่องมือช่าง")
  ) {
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: "ขั้นตอนแรกของการกวาดบ้านที่ถูกต้องคือข้อใด?",
          choices: [
            "กวาดจากที่สูงลงสู่ที่ต่ำ เช่น จากบันไดหรือโต๊ะลงมาที่พื้นห้อง",
            "กวาดจากพื้นขึ้นไปบนเพดาน",
            "ถูพื้นทันทีก่อนกวาด",
            "ใช้พัดลมเป่าฝุ่นให้ออกไปนอกบ้าน",
          ],
          correctAnswer: "ก",
          explanation: "ควรกวาดจากที่สูงลงสู่ที่ต่ำ และกวาดจากมุมห้องมารวมกันตรงกลางห้อง เพื่อป้องกันฝุ่นตกลงมาซ้ำ",
        },
        {
          questionText: "อุปกรณ์ใดใช้สำหรับรดน้ำต้นกล้าขนาดเล็กเพื่อไม่ให้ต้นไม้ชอกช้ำ?",
          choices: ["สายยางฉีดน้ำแรงสูง", "บัวรดน้ำ", "ขันน้ำสาดแรงๆ", "ถังน้ำใบใหญ่เทราด"],
          correctAnswer: "ข",
          explanation: "ฝักบัวของบัวรดน้ำช่วยให้น้ำกระจายตัวเป็นละอองฝอย นุ่มนวล ไม่ทำให้ดินกระเด็นและต้นกล้าไม่หัก",
        },
        {
          questionText: "การจัดเก็บเสื้อผ้าที่ซักและตากแห้งแล้วอย่างถูกวิธีตรงกับข้อใด?",
          choices: [
            "กองรวมกันไว้บนเตียงนอน",
            "ยัดไว้ใต้โต๊ะทำงาน",
            "พับหรือแขวนแยกประเภทเข้าตู้เสื้อผ้าให้เป็นระเบียบ",
            "ใส่ไว้ในตะกร้าผ้าสกปรก",
          ],
          correctAnswer: "ค",
          explanation: "การพับหรือแขวนแยกประเภทช่วยให้หยิบใช้งานง่ายและเสื้อผ้าไม่ยับ",
        },
        {
          questionText: "เมื่อล้างจานชามเสร็จแล้ว ควรทำสิ่งใดก่อนนำไปเก็บเข้าตู้?",
          choices: [
            "เก็บเข้าตู้ทันทีขณะที่ยังเปียก",
            "ใช้ผ้าสกปรกเช็ด",
            "วางไว้ที่พื้นหน้าห้องน้ำ",
            "คว่ำผึ่งลมให้แห้งสนิทบนตะแกรง",
          ],
          correctAnswer: "ง",
          explanation: "การคว่ำให้แห้งสนิทช่วยป้องกันการเกิดเชื้อราและกลิ่นอับ",
        },
        {
          questionText: "เครื่องมือช่างชนิดใดใช้สำหรับตอกตะปู?",
          choices: ["ค้อน", "กรรไกร", "คีมตัดลวด", "มีด"],
          correctAnswer: "ก",
          explanation: "ค้อนทำหน้าที่ส่งแรงกระแทก ใช้สำหรับตอกตะปูหรือถอนตะปู",
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ การงานอาชีพฯ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "การปลูกพืชผักสวนครัว การพรวนดินมีประโยชน์อย่างไรต่อพืช?",
        choices: [
          "ทำให้ดินร่วนซุย น้ำและอากาศซึมผ่านได้ดี รากพืชดูดซึมธาตุอาหารได้ง่าย",
          "ทำให้ดินแข็งและแน่นขึ้น",
          "ทำลายรากพืชให้สั้นลง",
          "ช่วยให้วัชพืชโตเร็วขึ้น",
        ],
        correctAnswer: "ก",
        explanation: "การพรวนดินช่วยให้ดินโปร่ง ร่วนซุย ระบายน้ำและอากาศได้ดี ทำให้รากพืชชอนไชหาอาหารได้สะดวก",
      },
      {
        questionText: "เครื่องมือเกษตรข้อใดใช้สำหรับ 'ขุดหลุมขนาดใหญ่ หรือขุดย้ายต้นไม้'?",
        choices: [
          "ช้อนปลูก",
          "จอบขุด หรือ พลั่ว",
          "ส้อมพรวน",
          "กรรไกรตัดหญ้า",
        ],
        correctAnswer: "ข",
        explanation: "จอบขุดและพลั่วเหมาะสำหรับขุดดินลึก ขุดหลุมขนาดใหญ่ ส่วนช้อนปลูกใช้สำหรับย้ายต้นกล้าและขุดหลุมเล็ก",
      },
      {
        questionText: "การดูแลรักษาเครื่องมือช่างและเครื่องมือเกษตรที่เป็นโลหะเพื่อป้องกันสนิม ควรทำอย่างไร?",
        choices: [
          "แช่ทิ้งไว้ในถังน้ำข้ามคืน",
          "วางทิ้งไว้กลางแดดและฝน",
          "ล้างทำความสะอาด เช็ดให้แห้งสนิท และชโลมน้ำมันกันสนิมก่อนเก็บ",
          "ล้างด้วยน้ำส้มสายชูแล้วเก็บทันที",
        ],
        correctAnswer: "ค",
        explanation: "โลหะทำปฏิกิริยากับน้ำและออกซิเจนเกิดสนิม การชโลมน้ำมันจะเคลือบผิวโลหะป้องกันการสัมผัสกับอากาศ",
      },
      {
        questionText: "ข้อใดเป็นการใช้พลังงานและทรัพยากรในบ้านอย่างประหยัดและคุ้มค่าที่สุด?",
        choices: [
          "เปิดโทรทัศน์ทิ้งไว้เป็นเพื่อน",
          "เปิดน้ำไหลทิ้งไว้ขณะแปรงฟัน",
          "เปิดตู้เย็นทิ้งไว้เพื่อระบายความร้อน",
          "ปิดสวิตช์ไฟและถอดปลั๊กเมื่อไม่ใช้งาน และตั้งอุณหภูมิเครื่องปรับอากาศที่ 25-26 องศาเซลเซียส",
        ],
        correctAnswer: "ง",
        explanation: "การถอดปลั๊กเมื่อเลิกใช้และปรับอุณหภูมิแอร์ที่ 25-26 องศาเซลเซียส ช่วยประหยัดค่าไฟได้อย่างมีประสิทธิภาพ",
      },
      {
        questionText: "ทักษะการทำงานร่วมกับผู้อื่น (Teamwork) ในงานอาชีพ ข้อใดสำคัญที่สุด?",
        choices: [
          "การรับฟังความคิดเห็น มีความรับผิดชอบในหน้าที่ และสื่อสารอย่างสร้างสรรค์",
          "การบังคับให้ทุกคนทำตามความคิดของตนเอง",
          "การเอาเปรียบเพื่อนร่วมงาน",
          "การปฏิเสธไม่ยอมช่วยเหลืองานกลุ่ม",
        ],
        correctAnswer: "ก",
        explanation: "การทำงานเป็นทีมต้องอาศัยการรับฟัง ความร่วมมือ ความรับผิดชอบ และการสื่อสารที่ดี",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ การงานอาชีพฯ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 10. ภาษาต่างประเทศ / ภาษาอังกฤษ
  if (
    subLower.includes("อังกฤษ") ||
    subLower.includes("ต่างประเทศ") ||
    subLower === "fl" ||
    tLower.includes("english") ||
    tLower.includes("vocabulary") ||
    tLower.includes("grammar") ||
    tLower.includes("phonics")
  ) {
    if (isEarlyPrimary) {
      const qBank = [
        {
          questionText: "เมื่อพบคุณครูในตอนเช้า นักเรียนควรกล่าวทักทายภาษาอังกฤษว่าอย่างไร?",
          choices: ["Good morning", "Good night", "Goodbye", "Good evening"],
          correctAnswer: "ก",
          explanation: "Good morning ใช้ทักทายในตอนเช้าจนถึงเที่ยงวัน",
        },
        {
          questionText: "คำว่า 'Cat' ขึ้นต้นด้วยพยัญชนะใดและออกเสียง Phonics อย่างไร?",
          choices: [
            "ขึ้นต้นด้วยตัว D",
            "ขึ้นต้นด้วยตัว C ออกเสียง /k/ (เคอะ)",
            "ขึ้นต้นด้วยตัว B",
            "ขึ้นต้นด้วยตัว M",
          ],
          correctAnswer: "ข",
          explanation: "Cat สะกด C-A-T พยัญชนะต้นคือ C ออกเสียง /k/ (เคอะ-แอะ-เทอะ -> Cat)",
        },
        {
          questionText: "ข้อใดใช้ Article 'a' หรือ 'an' หน้าคำนามได้ถูกต้อง?",
          choices: ["a apple", "an cat", "an apple (แอปเปิ้ล 1 ผล)", "an dog"],
          correctAnswer: "ค",
          explanation: "คำนามเอกพจน์ที่ขึ้นต้นด้วยเสียงสระ (A, E, I, O, U) จะใช้ 'an' นำหน้า เช่น an apple, an elephant",
        },
        {
          questionText: "คำว่า 'Yellow' ในภาษาไทยหมายถึงสีอะไร?",
          choices: ["สีแดง", "สีเขียว", "สีน้ำเงิน", "สีเหลือง"],
          correctAnswer: "ง",
          explanation: "Yellow หมายถึง สีเหลือง (Red = สีแดง, Green = สีเขียว, Blue = สีน้ำเงิน)",
        },
        {
          questionText: "ประโยค 'How are you?' ใช้ถามเรื่องใด และควรตอบอย่างไรเมื่อสบายดี?",
          choices: [
            "ถามสารทุกข์สุกดิบ ตอบว่า 'I am fine, thank you.'",
            "ถามชื่อ ตอบว่า 'My name is Tom.'",
            "ถามอายุ ตอบว่า 'I am seven years old.'",
            "ถามเวลา ตอบว่า 'It is eight o'clock.'",
          ],
          correctAnswer: "ก",
          explanation: "How are you? แปลว่า คุณสบายดีไหม ตอบว่า I am fine / I am good, thank you.",
        },
      ];
      const selected = formatQuestions(qBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ ภาษาอังกฤษ เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const upperBank = [
      {
        questionText: "จงเลือกใช้ Verb to be (is, am, are) เติมในช่องว่างให้ถูกต้อง: 'She ______ a doctor.'",
        choices: ["is", "am", "are", "be"],
        correctAnswer: "ก",
        explanation: "ประธานเอกพจน์บุรุษที่ 3 (He, She, It) ใช้กับกริยา 'is'",
      },
      {
        questionText: "คำนามรูปพหูพจน์ (Plural) ของคำว่า 'box' (กล่อง) เขียนสะกดถูกต้องตามข้อใด?",
        choices: ["boxs", "boxes", "boxies", "boxing"],
        correctAnswer: "ข",
        explanation: "คำนามที่ลงท้ายด้วย s, sh, ch, x, z เมื่อเปลี่ยนเป็นพหูพจน์ต้องเติม -es เป็น boxes",
      },
      {
        questionText: "จงเลือก Preposition เติมในช่องว่าง: 'The cat is sleeping ______ the table.' (แมวกำลังนอนอยู่ใต้โต๊ะ)",
        choices: ["above", "between", "under", "inside"],
        correctAnswer: "ค",
        explanation: "'under' แปลว่า ใต้ หรือ ข้างใต้ (under the table = ใต้โต๊ะ)",
      },
      {
        questionText: "ประโยคใดใช้ Present Continuous Tense แสดงการกระทำที่กำลังดำเนินอยู่ได้อย่างถูกต้อง?",
        choices: [
          "They plays football.",
          "They playing football.",
          "They is play football.",
          "They are playing football in the playground.",
        ],
        correctAnswer: "ง",
        explanation: "โครงสร้าง Present Continuous: Subject + is/am/are + V.ing (They are playing)",
      },
      {
        questionText: "เมื่อต้องการถามทางไปห้องสมุด ควรใช้ประโยคสุภาพข้อใด?",
        choices: [
          "Excuse me, where is the library?",
          "Go to the library now!",
          "Who are you library?",
          "What is your library?",
        ],
        correctAnswer: "ก",
        explanation: "Excuse me, where is the library? เป็นประโยคสุภาพที่ใช้ถามทาง (ขอโทษนะคะ ห้องสมุดอยู่ที่ไหนคะ)",
      },
    ];
    const upperSelected = formatQuestions(upperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ ภาษาอังกฤษ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 11. Generic High-Quality Bloom's Taxonomy Dynamic Generator (Domain-Aware & Quality-Gated)
  // ตรวจจับกลุ่มสาระ เพื่อสร้างข้อสอบมาตรฐานที่สมจริงและไม่มีคำหลอน placeholder เด็ดขาด

  // 11A. สาระภาษาไทย (ถ้าตกหล่นลงมาที่นี่)
  if (subLower.includes("ไทย") || subLower === "th") {
    if (isEarlyPrimary) {
      const thaiEarlyBank = [
        {
          questionText: "พยัญชนะไทยมีทั้งหมดกี่ตัว?",
          choices: ["40 ตัว", "44 ตัว", "42 ตัว", "46 ตัว"],
          correctAnswer: "ข",
          explanation: "พยัญชนะไทยมีทั้งหมด 44 รูป ตั้งแต่ ก ถึง ฮ",
        },
        {
          questionText: "สระในภาษาไทยข้อใดเป็น 'สระเสียงยาว'?",
          choices: ["สระ อะ", "สระ อิ", "สระ อา", "สระ อุ"],
          correctAnswer: "ค",
          explanation: "สระ อา ออกเสียงยาว ส่วน สระ อะ อิ อุ ออกเสียงสั้น",
        },
        {
          questionText: "คำลงท้ายที่แสดงความสุภาพสำหรับนักเรียนชายและนักเรียนหญิงคือข้อใด?",
          choices: ["เฮ้ย / วะ", "ฮะ / อะ", "นะ / จ๊ะ", "ครับ / ค่ะ"],
          correctAnswer: "ง",
          explanation: "การใช้คำลงท้าย ครับ (ชาย) และ ค่ะ/คะ (หญิง) แสดงถึงความสุภาพอ่อนน้อม",
        },
        {
          questionText: "คำว่า 'แม่' ประสมด้วยพยัญชนะต้นและสระใด?",
          choices: ["พยัญชนะต้น ม และ สระ แอ", "พยัญชนะต้น ม และ สระ เอ", "พยัญชนะต้น อ และ สระ แอ", "พยัญชนะต้น ม และ สระ อำ"],
          correctAnswer: "ก",
          explanation: "คำว่า 'แม่' เกิดจาก พยัญชนะ ม + สระ แอ + วรรณยุกต์เอก",
        },
        {
          questionText: "ข้อใดเป็นคำที่มีความหมายตรงข้ามกับคำว่า 'ดี'?",
          choices: ["งาม", "ชั่ว หรือ เลว", "สวย", "เก่ง"],
          correctAnswer: "ข",
          explanation: "คำตรงข้ามของ 'ดี' คือ 'ชั่ว' หรือ 'เลว'",
        },
      ];
      const selected = formatQuestions(thaiEarlyBank);
      return {
        title: `แบบทดสอบวัดผลการเรียนรู้ ภาษาไทย เรื่อง ${t} (${gradeLevel})`,
        totalQuestions: selected.length,
        questions: selected,
      };
    }

    const thaiUpperBank = [
      {
        questionText: "อักษรสามหมู่ (ไตรยางศ์) แบ่งพยัญชนะไทยออกเป็น 3 หมู่ คือข้อใด?",
        choices: [
          "อักษรสูง อักษรกลาง และอักษรต่ำ",
          "อักษรเอก อักษรโท และอักษรตรี",
          "อักษรเดี่ยว อักษรคู่ และอักษรผสม",
          "อักษรหน้า อักษรกลาง และอักษรหลัง",
        ],
        correctAnswer: "ก",
        explanation: "ไตรยางศ์แบ่งพยัญชนะตามระดับเสียงเป็น 3 หมู่ คือ อักษรสูง (11 ตัว), อักษรกลาง (9 ตัว), และอักษรต่ำ (24 ตัว)",
      },
      {
        questionText: "คำในข้อใดจัดเป็น 'คำนามชี้เฉพาะ' (วิสามานยนาม)?",
        choices: ["โรงเรียน", "โรงพยาบาลศิริราช", "ต้นไม้", "สุนัข"],
        correctAnswer: "ข",
        explanation: "โรงพยาบาลศิริราช เป็นชื่อเฉพาะของสถานที่ จัดเป็นวิสามานยนาม",
      },
      {
        questionText: "สำนวนไทยในข้อใดมีความหมายตรงกับ 'การทำสิ่งใดด้วยความยากลำบากแต่พยายามจนสำเร็จ'?",
        choices: [
          "น้ำขึ้นให้รีบตัก",
          "ขี่ช้างจับตั๊กแตน",
          "เข็นครกขึ้นภูเขา หรือ ฝนทั่งให้เป็นเข็ม",
          "ไก่เห็นตีนงู งูเห็นนมไก่",
        ],
        correctAnswer: "ค",
        explanation: "'ฝนทั่งให้เป็นเข็ม' หมายถึง เพียรพยายามทำงานที่ยากลำบากจนสำเร็จได้",
      },
      {
        questionText: "ข้อความใดจัดเป็น 'ข้อเท็จจริง' ไม่ใช่ข้อคิดเห็น?",
        choices: [
          "จังหวัดเชียงใหม่น่าอยู่ที่สุดในประเทศไทย",
          "อาหารจานนี้รสชาติอร่อยมากทุกคนต้องชอบ",
          "แมวเป็นสัตว์เลี้ยงที่น่ารักกว่าสุนัข",
          "ดวงอาทิตย์ขึ้นทางทิศตะวันออกและตกทางทิศตะวันตก",
        ],
        correctAnswer: "ง",
        explanation: "การขึ้นและตกของดวงอาทิตย์เป็นปรากฏการณ์ธรรมชาติที่มีหลักฐานพิสูจน์ได้ทางวิทยาศาสตร์ จึงเป็นข้อเท็จจริง",
      },
      {
        questionText: "คำสรรพนามบุรุษที่ 1 ที่ใช้แทนตัวผู้พูดเมื่อสนทนากับพระสงฆ์อย่างถูกต้องคือข้อใด?",
        choices: ["กระผม / ดิฉัน", "คุณโยม", "ข้าพระพุทธเจ้า", "พระคุณเจ้า"],
        correctAnswer: "ก",
        explanation: "เมื่อสนทนากับพระสงฆ์ทั่วไป ฆราวาสใช้คำแทนตัวว่า กระผม หรือ ดิฉัน",
      },
    ];
    const upperSelected = formatQuestions(thaiUpperBank);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ ภาษาไทย เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: upperSelected.length,
      questions: upperSelected,
    };
  }

  // 11B. ถ้าเป็นหัวข้อทั่วไปที่ไม่ได้ระบุวิชาเฉพาะเจาะจง (Active Learning & Critical Thinking)
  if (isEarlyPrimary) {
    const genericEarly = [
      {
        questionText: `สิ่งสำคัญที่สุดที่นักเรียนควรปฏิบัติในการเรียนรู้เรื่อง "${t}" คือข้อใด?`,
        choices: [
          "ตั้งใจฟังคุณครู ซักถามเมื่อสงสัย และมีส่วนร่วมในกิจกรรม",
          "นั่งคุยกับเพื่อนตลอดเวลา",
          "ไม่สนใจบทเรียนและไม่ทำแบบฝึกหัด",
          "หลับในห้องเรียน",
        ],
        correctAnswer: "ก",
        explanation: "ความตั้งใจฟังและการมีส่วนร่วมในกิจกรรมการเรียนรู้ช่วยให้เข้าใจบทเรียนได้ดียิ่งขึ้น",
      },
      {
        questionText: `เมื่อได้เรียนรู้เรื่อง "${t}" แล้ว นักเรียนสามารถนำไปใช้อย่างไรได้ดีที่สุด?`,
        choices: [
          "เก็บไว้ไม่บอกใคร",
          "นำไปปรับใช้ในการดูแลตนเองและช่วยเหลือผู้อื่นในชีวิตประจำวัน",
          "ลืมสิ่งที่เรียนทันทีหลังเลิกเรียน",
          "นำไปใช้ในทางที่ไม่ถูกต้อง",
        ],
        correctAnswer: "ข",
        explanation: "เป้าหมายของการเรียนรู้คือการนำความรู้ไปใช้ประโยชน์ในชีวิตจริงและช่วยเหลือผู้อื่น",
      },
      {
        questionText: `การทำงานร่วมกับเพื่อนในเรื่อง "${t}" ข้อใดแสดงถึงความมีน้ำใจ?`,
        choices: [
          "แย่งอุปกรณ์ของเพื่อนมาใช้คนเดียว",
          "ไม่ยอมให้เพื่อนในกลุ่มช่วยทำงาน",
          "แบ่งปันอุปกรณ์และรับฟังความคิดเห็นของเพื่อนด้วยความยิ้มแย้ม",
          "เกี่ยงงานให้เพื่อนทำทั้งหมด",
        ],
        correctAnswer: "ค",
        explanation: "การแบ่งปันอุปกรณ์และรับฟังเพื่อนแสดงถึงความมีน้ำใจและการทำงานเป็นทีม",
      },
      {
        questionText: `เมื่อทำแบบฝึกหัดเรื่อง "${t}" เสร็จแล้ว นักเรียนควรทำสิ่งใดต่อไป?`,
        choices: [
          "ฉีกกระดาษทิ้ง",
          "ส่งทันทีโดยไม่ดูอีกรอบ",
          "วางทิ้งไว้บนพื้นห้อง",
          "ตรวจสอบความถูกต้องเรียบร้อยก่อนนำส่งคุณครู",
        ],
        correctAnswer: "ง",
        explanation: "การตรวจทานผลงานก่อนส่งช่วยให้งานมีความประณีต ถูกต้อง และแสดงถึงความรับผิดชอบ",
      },
      {
        questionText: `หากนักเรียนไม่เข้าใจบทเรียนเรื่อง "${t}" ควรปฏิบัติตนอย่างไร?`,
        choices: [
          "ยกมือสอบถามคุณครูอย่างสุภาพเพื่อให้ครูอธิบายเพิ่มเติม",
          "แอบร้องไห้คนเดียวโดยไม่บอกใคร",
          "แกล้งทำเป็นเข้าใจแล้วลอกการบ้านเพื่อน",
          "ไม่ยอมมาโรงเรียนอีก",
        ],
        correctAnswer: "ก",
        explanation: "การกล้าซักถามเมื่อไม่เข้าใจเป็นทักษะสำคัญที่ช่วยพัฒนาการเรียนรู้ได้อย่างถูกต้อง",
      },
    ];
    const selected = formatQuestions(genericEarly);
    return {
      title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      totalQuestions: selected.length,
      questions: selected,
    };
  }

  // 🎓 สำหรับ ป.3 ขึ้นไป จนถึงมัธยม: ข้อสอบสมรรถนะการคิดวิเคราะห์ (Active Learning & Critical Thinking)
  const genericUpper = [
    {
      questionText: `เมื่อนักเรียนต้องการศึกษาหาความรู้ในเรื่อง "${t}" ให้ลึกซึ้งและถูกต้อง ขั้นตอนแรกที่ควรปฏิบัติคือข้อใด?`,
      choices: [
        "กำหนดประเด็นคำถามและสืบค้นข้อมูลจากแหล่งอ้างอิงที่เชื่อถือได้",
        "สอบถามเฉพาะความเห็นของเพื่อนสนิทในกลุ่ม",
        "คัดลอกข้อความจากอินเทอร์เน็ตโดยไม่ตรวจสอบแหล่งที่มา",
        "สรุปผลทันทีโดยไม่ต้องศึกษาข้อมูล",
      ],
      correctAnswer: "ก",
      explanation: "การศึกษาเรียนรู้ตามระเบียบวิธีทางวิชาการต้องเริ่มต้นจากการตั้งคำถามและสืบค้นข้อมูลจากแหล่งที่เชื่อถือได้",
    },
    {
      questionText: `ข้อใดเป็นการนำความรู้และทักษะจากเรื่อง "${t}" ไปปรับใช้ให้เกิดประโยชน์สูงสุด?`,
      choices: [
        "ท่องจำเนื้อหาเพื่อนำไปใช้สอบเพียงอย่างเดียว",
        "นำหลักการที่ได้ไปประยุกต์แก้ปัญหาจริงและแลกเปลี่ยนความรู้กับผู้อื่น",
        "เก็บความรู้ไว้คนเดียวโดยไม่นำไปลงมือปฏิบัติ",
        "หลีกเลี่ยงการนำความรู้ไปใช้เมื่อพบสถานการณ์ที่ซับซ้อน",
      ],
      correctAnswer: "ข",
      explanation: "การเรียนรู้เชิงรุก (Active Learning) มุ่งเน้นการนำความรู้ไปประยุกต์ใช้ในสถานการณ์จริงและการทำงานร่วมกัน",
    },
    {
      questionText: `ในการประเมินความถูกต้องและความน่าเชื่อถือของข้อมูลเกี่ยวกับ "${t}" ควรพิจารณาจากสิ่งใดเป็นสำคัญ?`,
      choices: [
        "จำนวนผู้กดถูกใจในสื่อสังคมออนไลน์",
        "ความยาวของบทความและภาพประกอบสวยงาม",
        "หลักฐานเชิงประจักษ์ ข้อมูลทางวิชาการ และผู้เชี่ยวชาญที่ได้รับการยอมรับ",
        "ความรู้สึกชอบหรือไม่ชอบส่วนบุคคล",
      ],
      correctAnswer: "ค",
      explanation: "การคิดเชิงวิพากษ์ (Critical Thinking) ต้องตรวจสอบความน่าเชื่อถือจากหลักฐานเชิงประจักษ์และแหล่งอ้างอิงทางวิชาการ",
    },
    {
      questionText: `หากเกิดปัญหาหรือข้อสงสัยระหว่างการทำโครงงานหรือกิจกรรมเรื่อง "${t}" วิธีแก้ปัญหาที่เหมาะสมที่สุดคือข้อใด?`,
      choices: [
        "ยกเลิกการทำงานและปล่อยทิ้งไว้",
        "ตำหนิเพื่อนร่วมงานที่ทำให้เกิดปัญหา",
        "คัดลอกผลงานของกลุ่มอื่นมาส่งแทน",
        "ปรึกษาครูผู้สอน ร่วมกันวิเคราะห์สาเหตุของปัญหา และวางแผนปรับปรุงแก้ไข",
      ],
      correctAnswer: "ง",
      explanation: "กระบวนการแก้ปัญหาอย่างสร้างสรรค์ต้องร่วมกันวิเคราะห์สาเหตุและขอคำแนะนำจากผู้สอนเพื่อพัฒนาผลงาน",
    },
    {
      questionText: `พฤติกรรมใดแสดงถึงการมีวินัยและคุณลักษณะอันพึงประสงค์ในการจัดการเรียนรู้เรื่อง "${t}"?`,
      choices: [
        "มีความรับผิดชอบ ส่งงานตรงเวลา และรับฟังความคิดเห็นของผู้อื่นด้วยความเคารพ",
        "ทำงานให้เสร็จเร็วที่สุดโดยไม่ใส่ใจคุณภาพงาน",
        "มอบหมายงานให้เพื่อนทำทั้งหมดโดยตนเองไม่ช่วย",
        "ปฏิเสธการร่วมกิจกรรมกลุ่ม",
      ],
      correctAnswer: "ก",
      explanation: "ความรับผิดชอบและการเคารพความคิดเห็นของผู้อื่นเป็นคุณลักษณะสำคัญของหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน",
    },
  ];
  const upperSelected = formatQuestions(genericUpper);
  return {
    title: `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
    totalQuestions: upperSelected.length,
    questions: upperSelected,
  };
}

// 📌 คลังใบงานกิจกรรมการเรียนรู้มาตรฐานหลักสูตรแกนกลาง 3 ตอน (Authentic Curriculum Worksheet Generator)
export function generateAuthenticWorksheet(
  topic: string,
  subject = "ภาษาไทย",
  gradeLevel = "ป.4",
  _customRequest = ""
): TypedWorksheet {
  const t = (topic || "บทเรียน").trim();
  const tLower = t.toLowerCase();
  const subLower = (subject || "").toLowerCase();

  // 1. ภาษาไทย: มาตราตัวสะกด
  if (
    tLower.includes("สะกด") ||
    tLower.includes("มาตรา") ||
    tLower.includes("แม่กง") ||
    tLower.includes("แม่กด") ||
    tLower.includes("แม่กบ") ||
    tLower.includes("แม่กน") ||
    tLower.includes("แม่กก") ||
    tLower.includes("แม่กม") ||
    tLower.includes("แม่เกย") ||
    tLower.includes("แม่เกอว")
  ) {
    return {
      title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง มาตราตัวสะกด (${gradeLevel})`,
      instructions:
        "ให้นักเรียนอ่านคำชี้แจงในแต่ละตอน แล้วปฏิบัติกิจกรรมให้ถูกต้องตามหลักภาษาไทยด้วยลายมือตัวบรรจง",
      conceptCheck: {
        question:
          "ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด\nคำถาม: มาตราตัวสะกดในภาษาไทยมีความสำคัญอย่างไร และแบ่งออกเป็นกี่กลุ่มใหญ่?",
        answerPlaceholder:
          "แนวคำตอบ: มีความสำคัญช่วยให้อ่านและเขียนสะกดคำได้ถูกต้อง แบ่งเป็น 2 กลุ่มคือ มาตราตัวสะกดตรงตามมาตรา (แม่กง กม เกย เกอว) และไม่ตรงตามมาตรา (แม่กก กด กบ กน) ส่วนคำไม่มีตัวสะกดคือ แม่ ก กา",
      },
      creativeTask: {
        title: "ตอนที่ 2: กิจกรรมจำแนกคำตามมาตราตัวสะกด (คลังคำ 12 คำ)",
        scenario:
          "ให้นักเรียนนำคำที่กำหนดให้ต่อไปนี้ ไปเขียนจำแนกลงในตารางมาตราตัวสะกดให้ถูกต้อง:\n[ กางเกง, ส้ม, ร่ม, ยีราฟ, รูปภาพ, ลิง, สมุด, ตำรวจ, กล้วย, แมว, ดินสอ, ตะกร้า ]",
        drawingBoxPrompt:
          "ตารางจำแนกมาตราตัวสะกด:\n• แม่กง (ง สะกด): ____________________________________\n• แม่กม (ม สะกด): ____________________________________\n• แม่เกย/เกอว (ย, ว สะกด): ____________________________\n• แม่กด (ด, จ, ต ฯลฯ): _________________________________\n• แม่กบ (บ, ป, ฟ, ภ ฯลฯ): ______________________________\n• แม่ ก กา (ไม่มีตัวสะกด): _____________________________",
      },
      reflectionQuestions: [
        "1. ตอนที่ 3: เติมตัวสะกดให้เป็นคำที่ถูกต้องสมบูรณ์:\n   1) ความสุ...... (ข/ค/ก)      2) ก้อนเม...... (ข/ค/ฆ)      3) ตำรว...... (จ/ด/ต)\n   4) ยีรา...... (ฟ/บ/ป)        5) ปราก......การณ์ (ฏ/ต/ฎ)    6) เคาร...... (พ/ภ/บ)",
        "2. ตอนที่ 4: เลือกคำจากตอนที่ 2 มาแต่งประโยคให้สื่อความหมายได้ถูกต้อง 2 ประโยค:\n   ประโยคที่ 1: ............................................................................................................\n   ประโยคที่ 2: ............................................................................................................",
      ],
      imagePrompt: `colorful 3D Thai alphabet spelling blocks, cute textbook, educational worksheet illustration, pastel clay style, isolated on white background`,
    };
  }

  // 2. ภาษาไทย: ไตรยางศ์
  if (
    tLower.includes("ไตรยางศ์") ||
    tLower.includes("อักษร 3 หมู่") ||
    tLower.includes("อักษรสามหมู่")
  ) {
    return {
      title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง ไตรยางศ์ (อักษร 3 หมู่) (${gradeLevel})`,
      instructions: "ให้นักเรียนจำแนกพยัญชนะต้นและคำตามหมู่อักษร 3 หมู่ให้ถูกต้องสมบูรณ์",
      conceptCheck: {
        question:
          "ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด\nคำถาม: ไตรยางศ์คืออะไร และแบ่งพยัญชนะไทยออกเป็นกี่หมู่ อะไรบ้าง?",
        answerPlaceholder:
          "แนวคำตอบ: ไตรยางศ์ คือ การแบ่งพยัญชนะไทย 44 ตัว ออกเป็น 3 หมู่ ตามระดับเสียง ได้แก่ อักษรสูง (11 ตัว), อักษรกลาง (9 ตัว), และอักษรต่ำ (24 ตัว)",
      },
      creativeTask: {
        title: "ตอนที่ 2: จำแนกคำตามหมู่อักษร (อักษรสูง / อักษรกลาง / อักษรต่ำ)",
        scenario:
          "ให้นักเรียนนำคำที่กำหนดให้ไปเขียนลงในช่องอักษรที่ถูกต้อง:\n[ ไก่, ข้าว, ปากกา, เสือ, ช้าง, ทหาร, บ้าน, ผึ้ง, ม้า, อ่าง, หัวใจ, เรือ ]",
        drawingBoxPrompt:
          "ตารางจำแนกหมู่อักษร:\n1. อักษรกลาง (ไก่ จิก เด็ก ตาย บน ปาก โอ่ง): ___________________________\n2. อักษรสูง (ข ฉ ถ ผ ฝ ส ห ฯลฯ): ___________________________________\n3. อักษรต่ำ (ค ช ท น พ ม ย ร ล ว ฯลฯ): ______________________________",
      },
      reflectionQuestions: [
        "1. ตอนที่ 3: ฝึกผันเสียงวรรณยุกต์คำอักษรกลาง (ผันได้ 5 เสียง):\n   คำว่า 'กา' -> กา, ก่า, ก้า, ก๊า, ก๋า\n   คำว่า 'ปา' -> ............, ............, ............, ............, ............ ",
        "2. ตอนที่ 4: การรู้เรื่องไตรยางศ์ช่วยให้นักเรียนอ่านออกเสียงและเขียนสะกดคำได้ดีขึ้นอย่างไร?",
      ],
      imagePrompt: `cute 3D cartoon owl teacher with chalkboard showing Thai alphabet 3 groups, pixar clay style`,
    };
  }

  // 3A. คณิตศาสตร์: การนับ การเขียน และการเปรียบเทียบจำนวน / ค่าประจำหลัก
  if (
    tLower.includes("นับ") ||
    tLower.includes("จำนวน") ||
    tLower.includes("เปรียบเทียบ") ||
    tLower.includes("หลัก") ||
    tLower.includes("กระจาย") ||
    tLower.includes("เรียงลำดับ") ||
    (subLower.includes("คณิต") && (tLower.includes("เขียน") || tLower.includes("อ่าน") || tLower.includes("จำนวน")))
  ) {
    return {
      title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      instructions: "ให้นักเรียนสังเกตจำนวน เขียนตัวเลข แสดงรูปกระจาย และเปรียบเทียบจำนวนให้ถูกต้อง",
      conceptCheck: {
        question:
          "ตอนที่ 1: เขียนตัวเลขอารบิก ตัวเลขไทย และตัวหนังสือ\n1) ๓๕๘ = .................... (ตัวเลขอารบิก) อ่านว่า ........................................................\n2) 720 = .................... (ตัวเลขไทย) อ่านว่า ........................................................",
        answerPlaceholder:
          "แนวคำตอบ:\n1) ๓๕๘ = 358 อ่านว่า สามร้อยห้าสิบแปด\n2) 720 = ๗๒๐ อ่านว่า เจ็ดร้อยยี่สิบ",
      },
      creativeTask: {
        title: "ตอนที่ 2: ค่าประจำหลักและการเขียนในรูปกระจาย",
        scenario:
          "ให้นักเรียนบอกค่าประจำหลักของตัวเลขที่กำหนด และเขียนในรูปกระจาย:\n1) 682 : ตัวเลข 8 อยู่ในหลัก.................... มีค่า....................\n2) 415 : ตัวเลข 4 อยู่ในหลัก.................... มีค่า....................\n3) เขียน 846 ในรูปกระจาย: 846 = ........................................................................\n4) เขียน 503 ในรูปกระจาย: 503 = ........................................................................",
        drawingBoxPrompt:
          "เติมเครื่องหมาย > , < หรือ = ลงใน [ ] ให้ถูกต้อง:\n• 452 [ ... ] 425        • 680 [ ... ] 860        • 719 [ ... ] 719        • 304 [ ... ] 340",
      },
      reflectionQuestions: [
        "1. ตอนที่ 3: จงเรียงลำดับจำนวนต่อไปนี้จาก 'น้อยไปหามาก':\n   245, 120, 680, 315  -->  ...................................................................................",
        "2. ตอนที่ 4: การรู้ค่าประจำหลักและการเปรียบเทียบจำนวน มีประโยชน์ในการซื้อของและใช้จ่ายเงินในชีวิตประจำวันอย่างไร?",
      ],
      imagePrompt: `cute 3D colorful math counting blocks, abacus, number flashcards, pastel clay style, isolated on white background`,
    };
  }

  // 3B. คณิตศาสตร์: การบวก การลบ การคูณ การหาร และโจทย์ปัญหา
  if (
    ((subLower.includes("คณิต") || subLower === "ma") &&
      (tLower.includes("บวก") ||
        tLower.includes("ลบ") ||
        tLower.includes("คูณ") ||
        tLower.includes("หาร") ||
        tLower.includes("คำนวณ") ||
        tLower.includes("โจทย์ปัญหา"))) ||
    tLower.includes("การบวก") ||
    tLower.includes("การลบ") ||
    tLower.includes("การคูณ") ||
    tLower.includes("การหาร")
  ) {
    return {
      title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
      instructions: "ให้นักเรียนแสดงวิธีทำ คิดคำนวณหาผลลัพธ์ และแก้โจทย์ปัญหาให้ถูกต้อง",
      conceptCheck: {
        question:
          "ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด\nคำถาม: การบวกและการลบมีความสัมพันธ์กันอย่างไร และมีหลักการคิดคำนวณอย่างไร?",
        answerPlaceholder:
          "แนวคำตอบ: การบวกคือการรวมจำนวนเข้าด้วยกัน การลบคือการหักออก ผลบวกสามารถตรวจคำตอบได้โดยนำผลบวกมาลบด้วยตัวบวกตัวใดตัวหนึ่งจะเท่ากับอีกตัวหนึ่ง",
      },
      creativeTask: {
        title: "ตอนที่ 2: แสดงวิธีคิดและหาผลคำนวณ (4 ข้อ)",
        scenario:
          "จงแสดงวิธีทำหาคำตอบ:\n1) 154 + 235 = ....................       2) 689 - 243 = ....................\n3) 24 × 5 = ....................         4) 120 ÷ 4 = ....................",
        drawingBoxPrompt:
          "[ กรอบสำหรับแสดงวิธีคิดคำนวณ วาดภาพจำลองโจทย์ปัญหา หรือเขียนประโยคสัญลักษณ์ ]",
      },
      reflectionQuestions: [
        "1. ตอนที่ 3: โจทย์ปัญหา: คุณแม่มีเงิน 500 บาท ซื้อผลไม้ไป 180 บาท คุณแม่จะเหลือเงินกี่บาท?\n   ประโยคสัญลักษณ์: .................................................... ตอบ: ....................................................",
        "2. ตอนที่ 4: ในชีวิตประจำวัน นักเรียนนำการบวกและการลบไปใช้ในสถานการณ์ใดมากที่สุด?",
      ],
      imagePrompt: `cute 3D cartoon calculator with colorful plus minus multiplication coins and gold stars, pastel clay style`,
    };
  }

  // 3C. คณิตศาสตร์: เศษส่วน
  if (tLower.includes("เศษส่วน") || tLower.includes("ส่วน")) {
    return {
      title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง เศษส่วน (${gradeLevel})`,
      instructions: "ให้นักเรียนสังเกตรูปภาพ แสดงวิธีคิด และคำนวณหาผลลัพธ์เศษส่วนให้ถูกต้อง",
      conceptCheck: {
        question:
          "ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด\nคำถาม: เศษส่วนประกอบด้วยอะไรบ้าง และตัวเศษกับตัวส่วนบอกความหมายใด?",
        answerPlaceholder:
          "แนวคำตอบ: เศษส่วนประกอบด้วย ตัวเศษ (ตัวเลขด้านบน บอกจำนวนส่วนที่ต้องการ) และ ตัวส่วน (ตัวเลขด้านล่าง บอกจำนวนส่วนทั้งหมดที่แบ่งเท่ากัน)",
      },
      creativeTask: {
        title: "ตอนที่ 2: วาดภาพและระบายสีแสดงเศษส่วน",
        scenario:
          "ให้นักเรียนวาดรูปทรงเรขาคณิต (วงกลมหรือสี่เหลี่ยม) แบ่งเป็นส่วนเท่าๆ กัน แล้วระบายสีแสดงเศษส่วนต่อไปนี้: 1) 2/4    2) 3/5    3) 1/3",
        drawingBoxPrompt:
          "[ กรอบสำหรับวาดรูปและระบายสีแสดงเศษส่วน 3 รูป พร้อมเขียนตัวเลขกำกับ ]",
      },
      reflectionQuestions: [
        "1. ตอนที่ 3: เติมเครื่องหมาย > , < หรือ = ลงในช่องว่าง:\n   1) 3/7 [ ... ] 5/7        2) 4/9 [ ... ] 2/9        3) 6/8 [ ... ] 6/8        4) 1/4 [ ... ] 3/4",
        "2. ตอนที่ 4: จงหาผลบวกและผลลบของเศษส่วนต่อไปนี้:\n   1) 2/8 + 3/8 = ...............      2) 7/10 - 4/10 = ...............",
      ],
      imagePrompt: `cute 3D geometric colorful fraction pie chart puzzle pieces, warm studio lighting, educational clay render`,
    };
  }

  // 4. Default / Generic Classroom Worksheet
  return {
    title: `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${t} (${gradeLevel})`,
    instructions: `ให้นักเรียนอ่านคำชี้แจงในแต่ละตอน แล้วปฏิบัติกิจกรรมเรื่อง "${t}" ให้ถูกต้องสมบูรณ์ตามหลักสูตร`,
    conceptCheck: {
      question: `ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด\nคำถาม: สาระสำคัญและหลักการที่สำคัญที่สุดของเรื่อง "${t}" ในวิชา${subject} คืออะไร?`,
      answerPlaceholder: `แนวคำตอบ: สรุปหลักการ ความหมาย และความสำคัญของเรื่อง "${t}" ที่ได้เรียนรู้ พร้อมยกตัวอย่างประกอบ...`,
    },
    creativeTask: {
      title: `ตอนที่ 2: กิจกรรมลงมือปฏิบัติและจำแนกข้อมูลเรื่อง ${t}`,
      scenario: `ให้นักเรียนวิเคราะห์ข้อมูล สรุปองค์ประกอบสำคัญ หรือออกแบบผังความคิด (Mind Mapping) เกี่ยวกับเรื่อง "${t}" ลงในกรอบด้านล่าง`,
      drawingBoxPrompt: `[ กรอบสำหรับบันทึกผลกิจกรรม จำแนกประเด็นสำคัญ หรือวาดแผนผังความคิดเรื่อง "${t}" ]`,
    },
    reflectionQuestions: [
      `1. ตอนที่ 3: คำถามเชื่อมโยงสู่การปฏิบัติจริง: นักเรียนสามารถนำความรู้เรื่อง "${t}" ไปประยุกต์ใช้ในชีวิตประจำวันได้อย่างไรบ้าง?`,
      `2. ตอนที่ 4: สิ่งที่นักเรียนรู้สึกว่าท้าทายที่สุดและสิ่งที่ได้เรียนรู้ใหม่จากบทเรียนนี้คืออะไร?`,
    ],
    imagePrompt: `cute 3D student desk with open workbook, pencil, golden star badge, warm education theme`,
  };
}

// 📌 สร้างเนื้อหาเชิงลึกตามรายวิชาและหัวข้อ (Deep Domain Knowledge Enricher) เพื่อให้แผนการสอนมีเนื้อหาจริงครบ 100%
function buildDeepSubjectBasePlan(input: BrainGenerationInput): LessonPlanContent {
  const fullInput: LessonPlanInput = {
    ...EMPTY_INPUT,
    ...input,
    gradeLevel: input.gradeLevel || "ป.2",
    subject: input.subject || "ภาษาไทย",
    topic: input.topic || "มาตราตัวสะกด",
    unit: input.unit || `หน่วยการเรียนรู้เรื่อง ${input.topic || "บทเรียน"}`,
    hours: Number(input.hours) || 1,
  };

  const base = generateTemplatePlan(fullInput);
  base.standards = buildAuthenticStandardsText(input);

  const topic = fullInput.topic.trim();
  const subject = fullInput.subject.trim();
  const grade = fullInput.gradeLevel.trim();
  const tLower = topic.toLowerCase();
  const customReq = [input.customRequest, input.extraDetails, input.focus, input.classroomVision]
    .map((s) => (s || "").trim())
    .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
    .join(" / ");

  // เติมเนื้อหาวิชาการเฉพาะทางมาตรฐาน 100% ตามหัวข้อเรื่อง (Deep Domain Knowledge)
  if (
    tLower.includes("สะกด") ||
    tLower.includes("มาตรา") ||
    tLower.includes("แม่กง") ||
    tLower.includes("แม่กด") ||
    tLower.includes("แม่กบ") ||
    tLower.includes("แม่กน") ||
    tLower.includes("แม่กก") ||
    tLower.includes("แม่กม") ||
    tLower.includes("แม่เกย") ||
    tLower.includes("แม่เกอว")
  ) {
    base.keyConcept = `มาตราตัวสะกด คือ พยัญชนะที่ผสมอยู่ข้างหลังคำหรือพยางค์ในแม่ ก กา ทำให้แม่ ก กา มีตัวสะกด แบ่งออกเป็น 8 มาตรา โดยแบ่งเป็น 2 กลุ่มใหญ่ คือ มาตราตัวสะกดตรงตามมาตรา (แม่กง แม่กม แม่เกย แม่เกอว มีพยัญชนะสะกดเพียงตัวเดียว) และมาตราตัวสะกดไม่ตรงตามมาตรา (แม่กก แม่กด แม่กบ แม่กน มีพยัญชนะสะกดหลายตัวแต่ออกเสียงเหมือนกัน) ส่วนคำที่ไม่มีตัวสะกดจัดอยู่ใน แม่ ก กา การเรียนรู้เรื่องนี้ช่วยให้ผู้เรียนอ่าน เขียน และสะกดคำภาษาไทยได้อย่างถูกต้องและสื่อสารได้อย่างมีประสิทธิภาพ`;
    base.learningContent = `1. ความรู้หลัก:
- มาตราตัวสะกดตรงตามมาตรา (มีตัวสะกดตัวเดียว): แม่กง (ง สะกด เช่น ลิง, กุ้ง, ช้าง, กางเกง), แม่กม (ม สะกด เช่น ส้ม, ร่ม, ลม, นม), แม่เกย (ย สะกด เช่น กล้วย, อ้อย, ควาย), แม่เกอว (ว สะกด เช่น แมว, ข้าว, ดาว)
- มาตราตัวสะกดไม่ตรงตามมาตรา (มีตัวสะกดหลายตัวแต่ออกเสียงเหมือนกัน): แม่กก (ก ข ค ฆ สะกด เช่น นก, สุข, เลข, เมฆ), แม่กด (ด จ ช ซ ฎ ฏ ฐ ฑ ฒ ต ถ ท ธ ศ ษ ส สะกด เช่น มด, ตำรวจ, สมุด, กระดาษ), แม่กบ (บ ป พ ฟ ภ สะกด เช่น กบ, บาป, รูปภาพ, ยีราฟ, ลาภ), แม่กน (น ณ ญ ร ล ฬ สะกด เช่น บ้าน, ปืน, บุญ, การงาน, บอล, วาฬ)
- แม่ ก กา: คำหรือพยางค์ที่ไม่มีพยัญชนะเป็นตัวสะกด (เช่น กะทิ, มะละกอ, ตะกร้า, เสือ, ปลา)
2. ทักษะ/กระบวนการ: การสังเกตและจำแนกคำตามมาตราตัวสะกด, การอ่านออกเสียงและเขียนสะกดคำ, การเติมตัวสะกดให้เป็นคำที่มีความหมาย, และการแต่งประโยคเพื่อการสื่อสาร
3. การประยุกต์ใช้: นำทักษะการใช้ตัวสะกดไปใช้ในการอ่านบทความ สื่อสารในชีวิตประจำวัน และเขียนข้อความได้อย่างถูกต้องตามอักขรวิธีไทย`;
    base.objectives = {
      k: "อธิบายความหมายและจำแนกลักษณะของมาตราตัวสะกดทั้ง 8 มาตราและแม่ ก กา ได้อย่างถูกต้อง",
      p: "จำแนกคำ อ่านออกเสียง เขียนสะกดคำ และทำใบงานกิจกรรมเรื่องมาตราตัวสะกดได้ถูกต้อง",
      a: "มีความกระตือรือร้น ใฝ่เรียนรู้ และเห็นคุณค่าของการใช้ภาษาไทยและสะกดคำได้อย่างถูกต้อง",
    };
    base.studentTasks = [
      "• การมีส่วนร่วมในกิจกรรมกลุ่มจำแนกบัตรคำมาตราตัวสะกด",
      "• ใบงานกิจกรรมการเรียนรู้ เรื่อง มาตราตัวสะกด (การจำแนกคำ เติมตัวสะกด และแต่งประโยค)",
    ];
  } else if (
    tLower.includes("ไตรยางศ์") ||
    tLower.includes("อักษร 3 หมู่") ||
    tLower.includes("อักษรสามหมู่")
  ) {
    base.keyConcept = `ไตรยางศ์ คือ การแบ่งพยัญชนะไทยทั้ง 44 ตัว ออกเป็น 3 หมู่ ตามระดับเสียง ได้แก่ อักษรสูง (11 ตัว), อักษรกลาง (9 ตัว), และอักษรต่ำ (24 ตัว) ซึ่งเป็นพื้นฐานสำคัญที่สุดในการเรียนรู้เรื่องการผันวรรณยุกต์ การเข้าใจไตรยางศ์ช่วยให้ผู้เรียนออกเสียงและเขียนคำภาษาไทยได้อย่างถูกต้องตรงตามระดับเสียง`;
    base.learningContent = `1. ความรู้หลัก:
- อักษรกลาง มี 9 ตัว ได้แก่ ก จ ด ต บ ป อ ฎ ฏ (ผันวรรณยุกต์ได้ครบ 5 เสียง: สามัญ เอก โท ตรี จัตวา)
- อักษรสูง มี 11 ตัว ได้แก่ ข ฃ ฉ ฐ ถ ผ ฝ ศ ษ ส ห (ผันวรรณยุกต์ได้ 3 เสียง: เอก โท จัตวา พื้นเสียงเป็นเสียงจัตวา)
- อักษรต่ำ มี 24 ตัว แบ่งเป็น อักษรต่ำเดี่ยว 10 ตัว (ง ญ น ย ณ ร ว ม ล ฬ) และอักษรต่ำคู่ 14 ตัว (ผันวรรณยุกต์ได้ 3 เสียง: สามัญ โท ตรี)
2. ทักษะ/กระบวนการ: การจำแนกพยัญชนะต้นตามหมู่อักษร, การฝึกผันวรรณยุกต์ตามกฎของอักษรแต่ละหมู่, และการเขียนสะกดคำ
3. การประยุกต์ใช้: การออกเสียงคำและวรรณยุกต์ได้อย่างถูกต้องในชีวิตประจำวัน`;
  } else if (tLower.includes("เศษส่วน") || tLower.includes("ส่วน")) {
    base.keyConcept = `เศษส่วน คือ การแสดงส่วนหนึ่งของจำนวนทั้งหมดหรือการแบ่งสิ่งของออกเป็นส่วนๆ ที่เท่ากัน ประกอบด้วย ตัวเศษ (บอกจำนวนส่วนที่ต้องการ) และ ตัวส่วน (บอกจำนวนส่วนทั้งหมดที่แบ่งเท่ากัน) การเข้าใจความหมายและชนิดของเศษส่วน (เศษส่วนแท้ เศษเกิน จำนวนคละ) เป็นพื้นฐานในการเปรียบเทียบและการคำนวณบวกลบเศษส่วนเพื่อแก้โจทย์ปัญหาในชีวิตประจำวัน`;
    base.learningContent = `1. ความรู้หลัก:
- ความหมายของเศษส่วน ตัวเศษและตัวส่วน
- ชนิดของเศษส่วน: เศษส่วนแท้ (ตัวเศษน้อยกว่าตัวส่วน), เศษเกิน (ตัวเศษมากกว่าหรือเท่ากับตัวส่วน), จำนวนคละ
- การเปรียบเทียบและการเรียงลำดับเศษส่วนที่มีตัวส่วนเท่ากัน
- การบวกและการลบเศษส่วนที่มีตัวส่วนเท่ากัน
2. ทักษะ/กระบวนการ: การเขียนเศษส่วนแทนรูปภาพ, การเปรียบเทียบเศษส่วน, และการแก้โจทย์ปัญหาเศษส่วน
3. การประยุกต์ใช้: การแบ่งอาหาร สิ่งของ การวัด และการคำนวณสัดส่วนในชีวิตจริง`;
  }

  // ใช้ขั้นตอนการสอนตามรูปแบบ Pedagogy ทั้ง 12 รูปแบบที่ generateTemplatePlan สร้างไว้แล้ว (เช่น 5E, GPAS 5 Steps, PBL, STEM, HighScope, CLT, CIPPA, BBL, Flipped, Gamification, Backward Design, Active Learning)
  base.exam = generateAuthenticExam(topic, subject, grade, customReq);
  base.activityWorksheet = generateAuthenticWorksheet(topic, subject, grade, customReq);

  return base;
}

// 📌 ประกอบและรับประกันความสมบูรณ์ของแผนการจัดการเรียนรู้ครบทั้ง 10 หน้า (100% Complete 10-Page LessonPlanContent)
export function normalizeCompleteLessonPlan(
  raw: unknown,
  input: BrainGenerationInput,
  existingPlan?: LessonPlanContent | null
): LessonPlanContent {
  const defaultBase = buildDeepSubjectBasePlan(input);
  const basePlan: LessonPlanContent = existingPlan
    ? {
        ...defaultBase,
        ...existingPlan,
        objectives: {
          ...defaultBase.objectives,
          ...(existingPlan.objectives || {}),
        },
      }
    : defaultBase;
  const rawObj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawPlan = ((rawObj.lessonPlan || rawObj.plan || rawObj) ?? {}) as Record<string, unknown>;

  const topic = input.topic || "บทเรียน";
  const grade = input.gradeLevel || "ป.4";
  const subject = input.subject || "ภาษาไทย";

  // 1. มาตรฐานการเรียนรู้และตัวชี้วัด (รักษามาตรฐานที่ครูกรอก แม้เป็นรหัสสั้น)
  let standards = toCleanText(rawPlan.standards, "");
  if (!standards || standards.startsWith("มาตรฐานการเรียนรู้ " + subject + ": สาระที่เกี่ยวข้องกับ")) {
    const authentic = buildAuthenticStandardsText(input);
    standards = (basePlan.standards && basePlan.standards.trim().length > 0) ? basePlan.standards : authentic;
  }
  standards = sanitizeThaiCurriculumText(standards, topic);

  // 2. สาระสำคัญ / ความคิดรวบยอด
  const rawKeyConcept = toCleanText(rawPlan.keyConcept, basePlan.keyConcept);
  const keyConcept = sanitizeThaiCurriculumText(rawKeyConcept, topic);

  // 3. สาระการเรียนรู้
  const rawLearningContent = toCleanText(
    rawPlan.learningContent || rawPlan.content,
    basePlan.learningContent
  );
  const learningContent = sanitizeThaiCurriculumText(rawLearningContent, topic);

  // 4. จุดประสงค์การเรียนรู้ (K-P-A)
  const rawObjectives = (rawPlan.objectives && typeof rawPlan.objectives === "object"
    ? rawPlan.objectives
    : {}) as Record<string, unknown>;

  // รองรับกรณี AI ส่ง objectives เป็น array
  let objK = toCleanText(rawObjectives.k || rawObjectives.K || rawObjectives.knowledge, "");
  let objP = toCleanText(rawObjectives.p || rawObjectives.P || rawObjectives.process || rawObjectives.skill, "");
  let objA = toCleanText(rawObjectives.a || rawObjectives.A || rawObjectives.attitude, "");

  if (Array.isArray(rawPlan.objectives)) {
    const arr = rawPlan.objectives.map((x) => toCleanText(x)).filter(Boolean);
    if (arr[0] && !objK) objK = arr[0];
    if (arr[1] && !objP) objP = arr[1];
    if (arr[2] && !objA) objA = arr[2];
  }

  const objectives = {
    k: sanitizeThaiCurriculumText(cleanObjectiveText(objK || basePlan.objectives?.k || defaultBase.objectives?.k || ""), topic),
    p: sanitizeThaiCurriculumText(cleanObjectiveText(objP || basePlan.objectives?.p || defaultBase.objectives?.p || ""), topic),
    a: sanitizeThaiCurriculumText(cleanObjectiveText(objA || basePlan.objectives?.a || defaultBase.objectives?.a || ""), topic),
  };

  // 5 & 6. สมรรถนะสำคัญ & คุณลักษณะอันพึงประสงค์
  // DOC-6C: รายการที่มีในข้อมูล (รวมรายการว่างที่ครูล้าง) ใช้ตามจริงทั้งจำนวนและลำดับ ไม่มีฟิลด์จึงใช้ฐาน (ที่ครูเลือก หรือว่าง)
  const pickList = (val: unknown, fallback: string[]) =>
    (Array.isArray(val) ? toStringList(val, []) : toStringList(val, fallback)).map((c) =>
      sanitizeThaiCurriculumText(c, topic)
    );
  // ผลสร้างใหม่ (ไม่มีแผนเดิม): รายการที่ครูเลือกในฟอร์มเป็นรายการของแผนตามลำดับที่เลือก provider ห้ามแทน
  const selected = (val: unknown) => (existingPlan ? [] : toStringList(Array.isArray(val) ? val : [], []));
  const selectedCompetencies = selected(input.competencies);
  const selectedCharacteristics = selected(input.characteristics);
  const competencies = selectedCompetencies.length
    ? selectedCompetencies
    : pickList(rawPlan.competencies, basePlan.competencies);
  const characteristics = selectedCharacteristics.length
    ? selectedCharacteristics
    : pickList(rawPlan.characteristics, basePlan.characteristics);

  // 7. กิจกรรมการเรียนรู้ (ขั้นนำ ขั้นสอน ขั้นสรุป พร้อม subBullets ครบถ้วน)
  const pedagogyTitle = sanitizeThaiCurriculumText(
    toCleanText(rawPlan.pedagogyTitle || rawPlan.pedagogy, basePlan.pedagogyTitle),
    topic
  );
  const rawIntroSteps = normalizeSteps(rawPlan.introSteps, basePlan.introSteps);
  const rawInstructionSteps = normalizeSteps(rawPlan.instructionSteps, basePlan.instructionSteps);
  const rawConclusionSteps = normalizeSteps(rawPlan.conclusionSteps, basePlan.conclusionSteps);

  const sanitizeStepList = (steps: MasterStepDetail[]): MasterStepDetail[] =>
    steps.map((s) => ({
      ...s,
      description: sanitizeThaiCurriculumText(s.description, topic),
      subBullets: s.subBullets?.map((b) => sanitizeThaiCurriculumText(b, topic)),
    }));

  const introSteps = sanitizeStepList(rawIntroSteps);
  const instructionSteps = sanitizeStepList(rawInstructionSteps);
  const conclusionSteps = sanitizeStepList(rawConclusionSteps);

  const totalMinutes = Math.max(50, (Number(input.hours) || 1) * 50);
  const activities = [
    {
      phase: "ขั้นนำเข้าสู่บทเรียน",
      minutes: Math.max(5, Math.round(totalMinutes * 0.15)),
      detail: introSteps
        .map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`)
        .join("\n"),
    },
    {
      phase: "ขั้นนำเสนอเนื้อหาสาระ หรือขั้นสอน",
      minutes: Math.max(15, Math.round(totalMinutes * 0.7)),
      detail: instructionSteps
        .map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`)
        .join("\n"),
    },
    {
      phase: "ขั้นสรุปบทเรียน",
      minutes: Math.max(5, totalMinutes - Math.max(5, Math.round(totalMinutes * 0.15)) - Math.max(15, Math.round(totalMinutes * 0.7))),
      detail: conclusionSteps
        .map((s) => `${s.stepNumber}. ${s.description}${s.subBullets ? `\n   ${s.subBullets.join("\n   ")}` : ""}`)
        .join("\n"),
    },
  ];

  // 8 & 9. สื่อการเรียนรู้ และ ชิ้นงาน/ภาระงานของผู้เรียน
  const media = toStringList(rawPlan.media, basePlan.media);
  const studentTasks = toStringList(rawPlan.studentTasks || rawPlan.tasks, basePlan.studentTasks);

  // 10.1 ตารางการวัดและประเมินผล 5 ด้าน (รับประกันครบ 5 แถวเสมอ: K, P, A, สมรรถนะ, คุณลักษณะ)
  const defaultAssessmentTable: MasterAssessmentRow[] = [
    {
      aspect: `1. ด้านความรู้ (K)\n${objectives.k}`,
      task: studentTasks[1] || `แบบบันทึกสรุปความรู้ เรื่อง ${topic}`,
      method: "ตรวจผลงาน/การตอบคำถามสรุปความรู้",
      tool: `แบบประเมินความรู้เรื่อง ${topic}`,
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ได้คะแนนร้อยละ 70 ขึ้นไป)",
    },
    {
      aspect: `2. ด้านทักษะ/กระบวนการ (P)\n${objectives.p}`,
      task: studentTasks[0] || `การปฏิบัติกิจกรรมเรื่อง ${topic}`,
      method: "สังเกตการปฏิบัติกิจกรรมและตรวจชิ้นงาน",
      tool: "แบบประเมินทักษะกระบวนการและชิ้นงาน",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ได้คะแนนร้อยละ 70 ขึ้นไป)",
    },
    {
      aspect: `3. ด้านเจตคติ (A)\n${objectives.a}`,
      task: "ความกระตือรือร้นและการมีส่วนร่วมในชั้นเรียน",
      method: "สังเกตพฤติกรรมระหว่างเรียน",
      tool: "แบบสังเกตพฤติกรรมรายบุคคล",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
    {
      aspect: competencies.length ? `4. สมรรถนะสำคัญของผู้เรียน\n(${competencies.join(", ")})` : "4. สมรรถนะสำคัญของผู้เรียน",
      task: `การสื่อสาร การคิดวิเคราะห์ และการทำงานร่วมกันในเรื่อง "${topic}"`,
      method: "สังเกตพฤติกรรมการทำงานกลุ่มและการนำเสนอ",
      tool: "แบบประเมินสมรรถนะสำคัญของผู้เรียน",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
    {
      aspect: characteristics.length ? `5. คุณลักษณะอันพึงประสงค์\n(${characteristics.join(", ")})` : "5. คุณลักษณะอันพึงประสงค์",
      task: "ความมีวินัย ใฝ่เรียนรู้ และความรับผิดชอบในการส่งงาน",
      method: "สังเกตพฤติกรรมตามคุณลักษณะอันพึงประสงค์",
      tool: "แบบประเมินคุณลักษณะอันพึงประสงค์",
      criteria: "ผ่านเกณฑ์ระดับคุณภาพดีขึ้นไป (ระดับคุณภาพ 3 ขึ้นไป)",
    },
  ];

  const isValidAssessmentRow = (r: unknown): r is Record<string, unknown> => {
    if (!r || typeof r !== "object" || Array.isArray(r)) return false;
    const obj = r as Record<string, unknown>;
    const aspect = typeof obj.aspect === "string" ? obj.aspect.trim() : "";
    const task = typeof obj.task === "string" ? obj.task.trim() : "";
    const method = typeof obj.method === "string" ? obj.method.trim() : "";
    const tool = typeof obj.tool === "string" ? obj.tool.trim() : "";
    const criteria = typeof obj.criteria === "string" ? obj.criteria.trim() : "";
    return aspect.length > 0 || task.length > 0 || method.length > 0 || tool.length > 0 || criteria.length > 0;
  };

  let assessmentTable: MasterAssessmentRow[] = defaultAssessmentTable;
  if (Array.isArray(rawPlan.assessmentTable)) {
    const validRows = rawPlan.assessmentTable.filter(isValidAssessmentRow);
    if (validRows.length >= 1) {
      assessmentTable = validRows.map((row, idx) => {
        const fb = defaultAssessmentTable[idx] || defaultAssessmentTable[0];
        return {
          aspect: toCleanText(row.aspect, fb.aspect),
          task: toCleanText(row.task, fb.task),
          method: toCleanText(row.method, fb.method),
          tool: toCleanText(row.tool, fb.tool),
          criteria: toCleanText(row.criteria, fb.criteria),
        };
      });
    }
  } else if (
    Array.isArray(basePlan.assessmentTable) &&
    basePlan.assessmentTable.filter(isValidAssessmentRow).length >= 1
  ) {
    assessmentTable = basePlan.assessmentTable;
  }

  // 10.2 ส่วนที่ 5 (หน้า 5 จาก 10): เกณฑ์คะแนนรูบริกส์ของชิ้นงาน/ภาระงาน ด้าน K และ P (รักษาตั้งแต่ 1 กล่องขึ้นไป)
  const isValidWorksheetScoreBox = (b: unknown): b is WorksheetScoreBox => {
    if (!b || typeof b !== "object" || Array.isArray(b)) return false;
    const obj = b as Record<string, unknown>;
    const hasTitle = typeof obj.aspectTitle === "string" && obj.aspectTitle.trim().length > 0;
    const hasSheet = typeof obj.sheetName === "string" && obj.sheetName.trim().length > 0;
    const hasRanges = Array.isArray(obj.scoreRanges) && obj.scoreRanges.length > 0;
    return hasTitle || hasSheet || hasRanges;
  };

  const defaultWorksheetScoreBoxes: WorksheetScoreBox[] = [
    {
      aspectTitle: "1) ด้านความรู้ (K)",
      sheetName: `เกณฑ์การประเมินภาระงานสรุปความรู้ เรื่อง ${topic} (${ objectives.k })`,
      totalScore: 10,
      scoreRanges: [
        { range: "ช่วงคะแนน 9 - 10 คะแนน", meaning: "ระดับ 4 (ดีมาก): อธิบายและจำแนกเนื้อหาได้ถูกต้องครบถ้วนสมบูรณ์ 90-100%" },
        { range: "ช่วงคะแนน 7 - 8 คะแนน", meaning: "ระดับ 3 (ดี): อธิบายและจำแนกเนื้อหาได้ถูกต้องเป็นส่วนใหญ่ 70-89%" },
        { range: "ช่วงคะแนน 5 - 6 คะแนน", meaning: "ระดับ 2 (พอใช้): อธิบายเนื้อหาได้ถูกต้องบางส่วน 50-69%" },
        { range: "ช่วงคะแนน 0 - 4 คะแนน", meaning: "ระดับ 1 (ปรับปรุง): อธิบายเนื้อหาได้น้อยกว่าร้อยละ 50 ต้องสอนเสริม" },
      ],
      passNote: '* เกณฑ์การผ่าน: นักเรียนต้องได้คะแนน 7 คะแนนขึ้นไป (ร้อยละ 70) หรือระดับคุณภาพ "ดี" (ระดับ 3) ขึ้นไป',
    },
    {
      aspectTitle: "2) ด้านทักษะ/กระบวนการ (P)",
      sheetName: `เกณฑ์การประเมินการปฏิบัติกิจกรรมและชิ้นงาน เรื่อง ${topic} (${ objectives.p })`,
      totalScore: 10,
      scoreRanges: [
        { range: "ช่วงคะแนน 9 - 10 คะแนน", meaning: "ระดับ 4 (ดีมาก): ปฏิบัติกิจกรรมและสร้างชิ้นงานได้ถูกต้อง คล่องแคล่ว ประณีต" },
        { range: "ช่วงคะแนน 7 - 8 คะแนน", meaning: "ระดับ 3 (ดี): ปฏิบัติกิจกรรมและสร้างชิ้นงานได้ถูกต้องตามขั้นตอนเป็นส่วนใหญ่" },
        { range: "ช่วงคะแนน 5 - 6 คะแนน", meaning: "ระดับ 2 (พอใช้): ปฏิบัติกิจกรรมได้แต่ต้องมีครูหรือเพื่อนคอยชี้แนะ" },
        { range: "ช่วงคะแนน 0 - 4 คะแนน", meaning: "ระดับ 1 (ปรับปรุง): ยังไม่สามารถปฏิบัติกิจกรรมตามขั้นตอนได้ด้วยตนเอง" },
      ],
      passNote: '* เกณฑ์การผ่าน: นักเรียนต้องได้คะแนน 7 คะแนนขึ้นไป (ร้อยละ 70) หรือระดับคุณภาพ "ดี" (ระดับ 3) ขึ้นไป',
    },
  ];

  let worksheetScoreBoxes: WorksheetScoreBox[] = defaultWorksheetScoreBoxes;
  if (Array.isArray(rawPlan.worksheetScoreBoxes)) {
    const validBoxes = (rawPlan.worksheetScoreBoxes as unknown[]).filter(isValidWorksheetScoreBox);
    if (validBoxes.length >= 1) {
      worksheetScoreBoxes = validBoxes.map((box, idx) => {
        const fb = defaultWorksheetScoreBoxes[idx] || defaultWorksheetScoreBoxes[0];
        return {
          aspectTitle: toCleanText(box.aspectTitle, fb.aspectTitle),
          sheetName: toCleanText(box.sheetName, fb.sheetName),
          totalScore:
            typeof box.totalScore === "number" && !isNaN(box.totalScore)
              ? box.totalScore
              : (Number(box.totalScore) || fb.totalScore),
          scoreRanges: Array.isArray(box.scoreRanges)
            ? box.scoreRanges.map((sr: any) => ({
                range: toCleanText(sr?.range, ""),
                meaning: toCleanText(sr?.meaning, ""),
              }))
            : fb.scoreRanges,
          passNote: toCleanText(box.passNote, fb.passNote),
        };
      });
    }
  } else if (
    Array.isArray(basePlan.worksheetScoreBoxes) &&
    basePlan.worksheetScoreBoxes.filter(isValidWorksheetScoreBox).length >= 1
  ) {
    worksheetScoreBoxes = basePlan.worksheetScoreBoxes;
  }

  // ส่วนที่ 6 (หน้า 6 จาก 10): ตารางรูบริกส์ 4 ระดับ (K, P, A, สมรรถนะ, คุณลักษณะ) ห้ามว่างเด็ดขาด!
  const masterRubricTable: MasterRubricRow[] =
    Array.isArray(rawPlan.masterRubricTable) && rawPlan.masterRubricTable.length >= 3
      ? (rawPlan.masterRubricTable as MasterRubricRow[])
      : [
          {
            aspect: `1. ด้านความรู้ (K)\n${objectives.k}`,
            level4: `อธิบายหลักการและจำแนกประเด็นสำคัญของเรื่อง "${topic}" ได้ถูกต้องครบถ้วน 90-100% พร้อมยกตัวอย่างประกอบได้ชัดเจน`,
            level3: `อธิบายหลักการและจำแนกประเด็นสำคัญของเรื่อง "${topic}" ได้ถูกต้องเป็นส่วนใหญ่ (ร้อยละ 70-89)`,
            level2: `อธิบายเนื้อหาเรื่อง "${topic}" ได้ถูกต้องบางส่วน (ร้อยละ 50-69) ต้องได้รับคำแนะนำเพิ่มเติม`,
            level1: `ยังไม่สามารถอธิบายเนื้อหาเรื่อง "${topic}" ได้ถูกต้อง หรือทำได้ต่ำกว่าร้อยละ 50`,
          },
          {
            aspect: `2. ด้านทักษะ/กระบวนการ (P)\n${objectives.p}`,
            level4: `ลงมือปฏิบัติกิจกรรมและทำภาระงานเรื่อง "${topic}" ได้ถูกต้องครบทุกขั้นตอน มีความคิดสร้างสรรค์และเสร็จทันเวลา`,
            level3: `ลงมือปฏิบัติกิจกรรมและทำภาระงานเรื่อง "${topic}" ได้ถูกต้องตามขั้นตอนเป็นส่วนใหญ่และเสร็จทันเวลา`,
            level2: `ปฏิบัติกิจกรรมเรื่อง "${topic}" ได้บางส่วน ต้องมีครูคอยกระตุ้นและให้ความช่วยเหลือ`,
            level1: `ไม่สามารถปฏิบัติกิจกรรมหรือทำภาระงานให้สำเร็จตามเกณฑ์ที่กำหนดได้`,
          },
          {
            aspect: `3. ด้านเจตคติ (A)\n${objectives.a}`,
            level4: `แสดงความกระตือรือร้น สนใจใฝ่รู้ และมีส่วนร่วมในกิจกรรมเรื่อง "${topic}" อย่างสม่ำเสมอตลอดคาบเรียน`,
            level3: `แสดงความกระตือรือร้นและมีส่วนร่วมในกิจกรรมการเรียนรู้อย่างสม่ำเสมอเป็นส่วนใหญ่`,
            level2: `เข้าร่วมกิจกรรมการเรียนรู้เป็นบางครั้งเมื่อได้รับการกระตุ้นเตือนจากครู`,
            level1: `ขาดความกระตือรือร้นหรือหลีกเลี่ยงการเข้าร่วมกิจกรรมการเรียนรู้ในชั้นเรียน`,
          },
          {
            aspect: `4. สมรรถนะสำคัญของผู้เรียน\n(การสื่อสาร การคิด การใช้ทักษะชีวิต)`,
            level4: `สื่อสารแลกเปลี่ยนความคิดเห็น คิดวิเคราะห์เชื่อมโยงเรื่อง "${topic}" และทำงานร่วมกับกลุ่มได้อย่างยอดเยี่ยม`,
            level3: `สื่อสารและคิดเชื่อมโยงข้อมูลเรื่อง "${topic}" ได้ถูกต้อง ทำงานร่วมกับผู้อื่นได้อย่างราบรื่น`,
            level2: `สื่อสารและทำงานร่วมกับเพื่อนในกลุ่มได้บางส่วนเมื่อมีครูคอยประสานงาน`,
            level1: `ยังไม่สามารถสื่อสารความคิดหรือทำงานร่วมกับสมาชิกในกลุ่มได้`,
          },
          {
            aspect: `5. คุณลักษณะอันพึงประสงค์\n(มีวินัย ใฝ่เรียนรู้ มุ่งมั่นในการทำงาน)`,
            level4: `ปฏิบัติตามข้อตกลงของห้องเรียนอย่างเคร่งครัด ตั้งใจทำงานด้วยความเพียรพยายามและส่งงานตรงเวลา`,
            level3: `ปฏิบัติตามข้อตกลง ตั้งใจเรียน และส่งงานที่ได้รับมอบหมายตรงตามเวลาที่กำหนด`,
            level2: `ปฏิบัติตามข้อตกลงและทำงานเสร็จแต่ต้องได้รับการตักเตือนเป็นระยะ`,
            level1: `ไม่ปฏิบัติตามข้อตกลงของชั้นเรียน หรือไม่ส่งงานตามกำหนดเวลา`,
          },
        ];

  // ส่วนที่ 6 & 7 (หน้า 6-7 จาก 10): ตารางเกณฑ์การให้คะแนนระดับคุณภาพครบทั้ง 4 ตาราง (K, P, A, สมรรถนะ/คุณลักษณะ)
  const scoreBreakdowns: MasterScoreScale[] =
    Array.isArray(rawPlan.scoreBreakdowns) && rawPlan.scoreBreakdowns.length >= 4
      ? (rawPlan.scoreBreakdowns as MasterScoreScale[])
      : basePlan.scoreBreakdowns;

  const passingCriteria =
    rawPlan.passingCriteria && typeof rawPlan.passingCriteria === "object"
      ? {
          individual: toCleanText((rawPlan.passingCriteria as Record<string, unknown>).individual, basePlan.passingCriteria.individual),
          group: toCleanText((rawPlan.passingCriteria as Record<string, unknown>).group, basePlan.passingCriteria.group),
        }
      : basePlan.passingCriteria;

  // ส่วนที่ 8 & 9 (หน้า 8-9 จาก 10): บันทึกหลังสอน & ความเห็นครูพี่เลี้ยงครบทุกช่อง
  const rawPost = (rawPlan.postNotes && typeof rawPlan.postNotes === "object"
    ? rawPlan.postNotes
    : {}) as Record<string, unknown>;

  // DOC-6B: ข้อความของผู้กรอกใช้ตามจริงทุกตัวอักษร (รวมค่าว่างที่ครูตั้งใจล้าง) ไม่เติมคำอนุมัติหรือสถิติแทน
  const basePost = basePlan.postNotes;
  const recordedStats: Partial<typeof basePost> = {};
  for (const key of ["totalStudents", "passedCount", "passedPercent", "failedCount", "failedPercent"] as const) {
    if (typeof rawPost[key] === "string") recordedStats[key] = rawPost[key] as string;
  }
  const postNotes = {
    ...basePost,
    ...recordedStats,
    issues: Array.isArray(rawPost.issues) ? (rawPost.issues as typeof basePost.issues) : basePost.issues,
    kpaSummary:
      rawPost.kpaSummary && typeof rawPost.kpaSummary === "object" && !Array.isArray(rawPost.kpaSummary)
        ? { ...basePost.kpaSummary, ...(rawPost.kpaSummary as Partial<typeof basePost.kpaSummary>) }
        : basePost.kpaSummary,
    mentorFeedback: pickAuthoredText(rawPost.mentorFeedback, basePost.mentorFeedback),
    observationsAndProblems: pickAuthoredText(rawPost.observationsAndProblems, basePost.observationsAndProblems),
    suggestionsAndSolutions: pickAuthoredText(rawPost.suggestionsAndSolutions, basePost.suggestionsAndSolutions),
    improvementsAfterFix: pickAuthoredText(rawPost.improvementsAfterFix, basePost.improvementsAfterFix),
  };

  // 11. แบบทดสอบ 4 ตัวเลือก (Exam) ที่ตรงกับหัวข้อเรื่อง 100%
  let exam: TypedExam;
  if (rawPlan.exam && typeof rawPlan.exam === "object") {
    const rawExam = rawPlan.exam as Record<string, unknown>;
    const rawQuestions = Array.isArray(rawExam.questions) ? rawExam.questions : [];
    if (rawQuestions.length >= 3) {
      exam = {
        title: sanitizeThaiCurriculumText(toCleanText(rawExam.title, `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${topic}`), topic),
        totalQuestions: rawQuestions.length,
        questions: rawQuestions.map((q: any, idx: number) => ({
          questionNumber: Number(q.questionNumber) || idx + 1,
          questionText: sanitizeThaiCurriculumText(toCleanText(q.questionText || q.question, `ข้อที่ ${idx + 1}`), topic),
          choices: Array.isArray(q.choices) ? q.choices.map((c: any) => sanitizeThaiCurriculumText(toCleanText(c), topic)) : [],
          correctAnswer: toCleanText(q.correctAnswer, "ก"),
          explanation: sanitizeThaiCurriculumText(toCleanText(q.explanation, ""), topic),
        })),
      };
    } else {
      exam = generateAuthenticExam(topic, subject, grade);
    }
  } else if (basePlan.exam && typeof basePlan.exam === "object" && Array.isArray((basePlan.exam as any).questions)) {
    exam = basePlan.exam as TypedExam;
  } else {
    exam = generateAuthenticExam(topic, subject, grade);
  }

  // 12. ใบงานกิจกรรมการเรียนรู้ (Activity Worksheet) มาตรฐาน
  let activityWorksheet: TypedWorksheet;
  if (rawPlan.activityWorksheet && typeof rawPlan.activityWorksheet === "object") {
    const rawWs = rawPlan.activityWorksheet as Record<string, unknown>;
    activityWorksheet = {
      title: sanitizeThaiCurriculumText(toCleanText(rawWs.title, `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${topic}`), topic),
      instructions: sanitizeThaiCurriculumText(toCleanText(rawWs.instructions, "ให้นักเรียนสังเกต จำแนกข้อมูล และทำแบบฝึกหัดให้ถูกต้อง"), topic),
      conceptCheck:
        rawWs.conceptCheck && typeof rawWs.conceptCheck === "object"
          ? {
              question: sanitizeThaiCurriculumText(toCleanText((rawWs.conceptCheck as any).question, ""), topic),
              answerPlaceholder: sanitizeThaiCurriculumText(toCleanText((rawWs.conceptCheck as any).answerPlaceholder, ""), topic),
            }
          : undefined,
      creativeTask:
        rawWs.creativeTask && typeof rawWs.creativeTask === "object"
          ? {
              title: sanitizeThaiCurriculumText(toCleanText((rawWs.creativeTask as any).title, ""), topic),
              scenario: sanitizeThaiCurriculumText(toCleanText((rawWs.creativeTask as any).scenario, ""), topic),
              drawingBoxPrompt: sanitizeThaiCurriculumText(toCleanText((rawWs.creativeTask as any).drawingBoxPrompt, ""), topic),
            }
          : undefined,
      reflectionQuestions: toStringList(rawWs.reflectionQuestions).map((q) => sanitizeThaiCurriculumText(q, topic)),
      imagePrompt: toCleanText(rawWs.imagePrompt, `${topic} educational kids 3D pastel`),
    };
  } else if (basePlan.activityWorksheet && typeof basePlan.activityWorksheet === "object") {
    activityWorksheet = basePlan.activityWorksheet as TypedWorksheet;
  } else {
    activityWorksheet = generateAuthenticWorksheet(topic, subject, grade);
  }

  return {
    ...basePlan,
    planNumber: Number(rawPlan.planNumber) || Number(input.planNumber) || basePlan.planNumber || 1,
    subjectCode: toCleanText(rawPlan.subjectCode, input.subjectCode || getAutoSubjectCode(subject, grade)),
    teachingDate: toCleanText(rawPlan.teachingDate, input.teachingDate || getCurrentThaiDate()),
    teachingDuration: toCleanText(rawPlan.teachingDuration, input.teachingDuration || input.timeLabel || `เวลา ${totalMinutes} นาที / ${input.hours || 1} คาบ`),
    semester: toCleanText(rawPlan.semester, input.semester || "1"),
    academicYear: toCleanText(rawPlan.academicYear, input.academicYear || getCurrentBuddhistYear()),
    teacherName: toCleanText(rawPlan.teacherName, input.teacherName || basePlan.teacherName),
    teacherCode: toCleanText(rawPlan.teacherCode, input.teacherCode || basePlan.teacherCode),
    // DOC-6C: ชื่อโรงเรียนเป็นข้อมูลของครู — มีในแผนแล้วใช้ตามจริง (รวมค่าว่าง) ผลสร้างใหม่ใช้ค่าที่ครูกรอก
    schoolName: typeof rawPlan.schoolName === "string" ? rawPlan.schoolName : pickAuthoredText(input.schoolName, basePlan.schoolName),
    standards,
    keyConcept,
    learningContent,
    content: learningContent,
    objectives,
    competencies,
    characteristics,
    pedagogyTitle,
    introSteps,
    instructionSteps,
    conclusionSteps,
    activities,
    media,
    studentTasks,
    assessmentTable,
    assessment: assessmentTable.map((r) => ({
      aspect: r.aspect.split("\n")[0],
      method: r.method,
      tool: r.tool,
      criteria: r.criteria,
    })),
    worksheetScoreBoxes,
    rubric: masterRubricTable.map((r) => ({
      criterion: r.aspect.split("\n")[0],
      level4: r.level4,
      level3: r.level3,
      level2: r.level2,
      level1: r.level1,
    })),
    masterRubricTable,
    scoreBreakdowns,
    passingCriteria,
    postNotes,
    exam,
    activityWorksheet,
  };
}

// 📌 ฟังก์ชันปรับแก้แผนการสอนตามคำสั่งครู (AI Co-Pilot Refine Plan) ที่ทำงานได้จริง 100%
export async function refineCurriculumSection(
  _section: string,
  currentData: LessonPlanContent | null | undefined,
  userInstruction: string,
  input: BrainGenerationInput
): Promise<LessonPlanContent> {
  // DOC-6C: แผนปัจจุบันเป็นฐาน (ไม่ใช่ผลสร้างใหม่) — ค่าที่ครูกรอก/ล้างไว้จึงไม่ถูกแทนด้วยรายการที่เลือกหรือเทมเพลต
  const baseCurrent = normalizeCompleteLessonPlan(currentData, input, currentData ?? null);
  const instruction = userInstruction.trim();
  if (!instruction) return baseCurrent;

  const systemPrompt = `คุณคือ "ดร.ปัญญา" ศึกษานิเทศก์ผู้เชี่ยวชาญการปรับปรุงแผนการจัดการเรียนรู้ มาตรฐาน
หน้าที่ของคุณคือรับ "แผนการจัดการเรียนรู้ปัจจุบัน" และ "คำสั่งแก้ไขจากคุณครู" แล้วปรับปรุงเนื้อหาในแผนการสอนให้เป็นไปตามคำสั่งของคุณครูอย่างชัดเจน ทันที และครบถ้วน
ตอบกลับเป็น JSON Object ภาษาไทยเท่านั้น ห้ามมีข้อความอื่นนอก JSON`;

  const compactSummary = {
    standards: baseCurrent.standards,
    keyConcept: baseCurrent.keyConcept,
    learningContent: baseCurrent.learningContent,
    objectives: baseCurrent.objectives,
    pedagogyTitle: baseCurrent.pedagogyTitle,
    introSteps: baseCurrent.introSteps,
    instructionSteps: baseCurrent.instructionSteps,
    conclusionSteps: baseCurrent.conclusionSteps,
    media: baseCurrent.media,
    studentTasks: baseCurrent.studentTasks,
  };

  const userPrompt = `กรุณาปรับปรุงแผนการจัดการเรียนรู้ต่อไปนี้ตามคำสั่งของคุณครูอย่างเคร่งครัด:
- รายวิชา: ${input.subject} | ชั้น: ${input.gradeLevel} | เรื่อง: "${input.topic}"
- คำสั่งแก้ไขจากคุณครู: "${instruction}"

ข้อมูลแผนการสอนปัจจุบัน:
${JSON.stringify(compactSummary)}

ข้อกำหนดการปรับแก้:
1. ปรับแก้ keyConcept, learningContent, objectives (k, p, a), pedagogyTitle, introSteps, instructionSteps, conclusionSteps, media, studentTasks ให้สอดคล้องกับคำสั่ง "${instruction}" อย่างชัดเจน
2. ใน introSteps, instructionSteps, conclusionSteps ต้องมี subBullets แจกแจงรายละเอียดกิจกรรมที่ปรับใหม่ครบทุกขั้นตอน
3. ส่งกลับเป็น JSON โครงสร้างเดียวกับข้อมูลปัจจุบันเท่านั้น`;

  const raw = await queryPollinationsBrain(systemPrompt, userPrompt, 35000, 1);

  // DOC-2C: ตรวจสอบความถูกต้องของข้อมูลจาก AI ก่อนรวมกับแผนเดิม
  // หาก Provider ล้มเหลว คืน null หรือข้อมูลไม่สมบูรณ์ ต้อง throw error ห้ามสร้าง heuristic ท้องถิ่นแทน AI
  if (!isValidRefinementPayload(raw)) {
    throw new Error("AI_REFINE_FAILED: ไม่สามารถปรับปรุงแผนการสอนด้วย AI ได้ในขณะนี้ (AI ไม่ตอบกลับหรือข้อมูลไม่สมบูรณ์)");
  }

  const rawObj = raw as Record<string, unknown>;
  const candidate = ((rawObj.lessonPlan || rawObj.plan || rawObj.refinedPlan || rawObj) ?? {}) as Record<string, unknown>;

  // รวมข้อมูลที่ AI ปรับแก้เข้ากับแผนเดิม โดยรักษาข้อมูลครูเดิมส่วนที่ไม่ได้ส่งมาแก้ 100%
  const mergedRaw: Record<string, unknown> = {
    ...baseCurrent,
    ...candidate,
    // รักษาส่วนสำคัญ: ตารางประเมิน กล่องคะแนน และรูบริกส์ ห้ามล้างเป็น undefined
    assessmentTable: (Array.isArray(candidate.assessmentTable) && candidate.assessmentTable.length > 0)
      ? candidate.assessmentTable
      : baseCurrent.assessmentTable,
    worksheetScoreBoxes: (Array.isArray(candidate.worksheetScoreBoxes) && candidate.worksheetScoreBoxes.length > 0)
      ? candidate.worksheetScoreBoxes
      : baseCurrent.worksheetScoreBoxes,
    masterRubricTable: (Array.isArray(candidate.masterRubricTable) && candidate.masterRubricTable.length > 0)
      ? candidate.masterRubricTable
      : baseCurrent.masterRubricTable,
    // DOC-6B: ช่องของผู้กรอกจริง — รักษาค่าเดิมเสมอ (รวมค่าว่าง) แม้ provider จะส่งข้อความมา
    postNotes: baseCurrent.postNotes,
    teacherName: baseCurrent.teacherName,
    teacherCode: baseCurrent.teacherCode,
    // DOC-6C: โรงเรียนและรายการสมรรถนะ/คุณลักษณะเป็นค่าที่ครูกรอก — refine ไม่รับจาก provider
    schoolName: baseCurrent.schoolName,
    competencies: baseCurrent.competencies,
    characteristics: baseCurrent.characteristics,
  };

  return normalizeCompleteLessonPlan(mergedRaw, input, baseCurrent);
}

function extractImportedPlanSection(rawText: string, secNum: number, nextSecNum: number, secKeywords: string[]): string {
  const pattern = new RegExp(
    `(?:^|\\n)(?:${secNum}[\\.\\)]|หัวข้อที่\\s*${secNum}|${secKeywords.join("|")})[\\s\\S]*?(?=(?:^|\\n)(?:${nextSecNum}[\\.\\)]|หัวข้อที่\\s*${nextSecNum}|$))`,
    "i"
  );
  const match = rawText.match(pattern);
  if (!match) return "";
  const lines = match[0].trim().split("\n");
  return lines.slice(1).join("\n").trim();
}

/** หัวข้อหลักของแผนที่ใช้ตรวจว่าข้อความนำเข้าเป็นแผนจริง ไม่ใช่ข้อความทั่วไป */
const IMPORT_CORE_SECTIONS: Array<[number, number, string[]]> = [
  [1, 2, ["มาตรฐานการเรียนรู้", "ตัวชี้วัด"]],
  [2, 3, ["สาระสำคัญ", "ความคิดรวบยอด"]],
  [3, 4, ["จุดประสงค์การเรียนรู้"]],
  [4, 5, ["สาระการเรียนรู้"]],
  [7, 8, ["กิจกรรมการเรียนรู้", "กระบวนการจัดการเรียนรู้"]],
  [8, 9, ["สื่อและแหล่งการเรียนรู้", "สื่อการเรียนรู้"]],
];

/** DOC-6: นับหัวข้อแผนที่มีเนื้อหาจริงในข้อความนำเข้า */
export function countImportedPlanSections(rawText: string): number {
  if (!rawText || !rawText.trim()) return 0;
  return IMPORT_CORE_SECTIONS.filter(
    ([n, next, kw]) => extractImportedPlanSection(rawText, n, next, kw).length > 0
  ).length;
}

/**
 * แปลงข้อความแผนการจัดการเรียนรู้ที่คัดลอกมาจาก ChatGPT, Claude หรือ Gemini
 * ให้กลายเป็น LessonPlanContent 10 องค์ประกอบอัตโนมัติ ตามมาตรฐานหลักสูตรแกนกลาง
 */
export function parseImportedPlanText(rawText: string, input: LessonPlanInput): LessonPlanContent {
  const basePlan = generateTemplatePlan(input);
  if (!rawText || !rawText.trim()) return basePlan;

  const extractSection = (secNum: number, nextSecNum: number, secKeywords: string[]): string =>
    extractImportedPlanSection(rawText, secNum, nextSecNum, secKeywords);

  const sec1 = extractSection(1, 2, ["มาตรฐานการเรียนรู้", "ตัวชี้วัด"]);
  const sec2 = extractSection(2, 3, ["สาระสำคัญ", "ความคิดรวบยอด"]);
  const sec3 = extractSection(3, 4, ["จุดประสงค์การเรียนรู้"]);
  const sec4 = extractSection(4, 5, ["สาระการเรียนรู้"]);
  const sec5 = extractSection(5, 6, ["สมรรถนะสำคัญของผู้เรียน", "สมรรถนะ"]);
  const sec6 = extractSection(6, 7, ["คุณลักษณะอันพึงประสงค์"]);
  const sec7 = extractSection(7, 8, ["กิจกรรมการเรียนรู้", "กระบวนการจัดการเรียนรู้"]);
  const sec8 = extractSection(8, 9, ["สื่อและแหล่งการเรียนรู้", "สื่อการเรียนรู้"]);
  const sec9 = extractSection(9, 10, ["การวัดและประเมินผล"]);
  const sec10 = extractSection(10, 11, ["บันทึกผลหลังการจัดการเรียนรู้", "บันทึกหลังแผน"]);

  let kVal = "";
  let pVal = "";
  let aVal = "";
  if (sec3) {
    const kMatch = sec3.match(/(?:K|ความรู้|ด้านความรู้)[:\s\-]+([^\n]+)/i);
    const pMatch = sec3.match(/(?:P|ทักษะ|ด้านทักษะ|กระบวนการ)[:\s\-]+([^\n]+)/i);
    const aMatch = sec3.match(/(?:A|เจตคติ|ด้านเจตคติ|คุณลักษณะ)[:\s\-]+([^\n]+)/i);
    if (kMatch) kVal = kMatch[1].trim();
    if (pMatch) pVal = pMatch[1].trim();
    if (aMatch) aVal = aMatch[1].trim();
  }

  let introList: MasterStepDetail[] = basePlan.introSteps;
  let instructionList: MasterStepDetail[] = basePlan.instructionSteps;
  let conclusionList: MasterStepDetail[] = basePlan.conclusionSteps;

  if (sec7) {
    const lines = sec7.split("\n").map((l) => l.trim()).filter(Boolean);
    const customSteps = lines.filter(
      (l) =>
        l.startsWith("ขั้น") ||
        l.startsWith("1.") ||
        l.startsWith("2.") ||
        l.startsWith("3.") ||
        l.startsWith("4.") ||
        l.startsWith("•") ||
        l.startsWith("-")
    );
    if (customSteps.length >= 2) {
      introList = [{ stepNumber: 1, description: customSteps[0], subBullets: [] }];
      instructionList = customSteps
        .slice(1, customSteps.length - 1)
        .map((s, idx) => ({ stepNumber: idx + 1, description: s, subBullets: [] }));
      conclusionList = [{ stepNumber: 1, description: customSteps[customSteps.length - 1], subBullets: [] }];
    }
  }

  const rawCandidate: Partial<LessonPlanContent> = {
    ...basePlan,
    standards: sec1 || basePlan.standards,
    keyConcept: sec2 || basePlan.keyConcept,
    objectives: {
      k: kVal || basePlan.objectives.k,
      p: pVal || basePlan.objectives.p,
      a: aVal || basePlan.objectives.a,
    },
    learningContent: sec4 || basePlan.learningContent,
    introSteps: introList,
    instructionSteps: instructionList,
    conclusionSteps: conclusionList,
    media: sec8 ? sec8.split("\n").filter(Boolean) : basePlan.media,
  };

  return normalizeCompleteLessonPlan(rawCandidate, input, basePlan);
}

// ─────────────────────────────────────────────────────────────
// 📌 AI ข้อสอบเฉพาะทาง (Dedicated AI Exam Generator)
// เจนข้อสอบแบบโฟกัส 100% ตรงตามโจทย์และระดับชั้น ไม่มีข้อความนามธรรม
// ─────────────────────────────────────────────────────────────
export async function generateDedicatedExamAI(
  topic: string,
  subject = "ภาษาไทย",
  gradeLevel = "ป.4",
  customRequest = "",
  provider = "gemini",
  apiKey?: string
): Promise<{ exam: TypedExam; provider: string; model: string }> {
  const t = (topic || "บทเรียน").trim();
  const s = (subject || "ภาษาไทย").trim();
  const g = (gradeLevel || "ป.4").trim();

  const isMath =
    s.includes("คณิต") ||
    s.toLowerCase().includes("math") ||
    t.includes("บวก") ||
    t.includes("ลบ") ||
    t.includes("คูณ") ||
    t.includes("หาร") ||
    t.includes("จำนวน") ||
    t.includes("นับ") ||
    t.includes("เปรียบเทียบ");

  const systemPrompt = `คุณคือครูผู้เชี่ยวชาญการออกข้อสอบวัดผลสัมฤทธิ์ทางการเรียน มาตรฐาน
วิชา: ${s}
ระดับชั้น: ${g}
หน้าที่ของคุณคือออกข้อสอบปรนัย 4 ตัวเลือก (ก, ข, ค, ง) จำนวน 5 ข้อ ที่ตรงกับเนื้อหาเรื่อง "${t}" และความยากง่ายเหมาะกับระดับชั้น ${g} 100%

กฎเหล็กเรื่องภาษาและการออกข้อสอบ:
1. ใช้ภาษาไทยมาตรฐานที่เป็นธรรมชาติ สำนวนภาษาทางการสำหรับครูไทย 100% สั้น กระชับ ชัดเจน
2. ห้ามใช้คำศัพท์ที่ฟังดูแปลกหรือแปลไทยผิดเพี้ยนเด็ดขาด
${
  isMath
    ? `3. สำหรับวิชาคณิตศาสตร์: ต้องเป็นโจทย์ตัวเลข การคำนวณ หรือโจทย์ปัญหาคณิตศาสตร์จริง ห้ามออกคำถามเชิงนิยามปรัชญาหรือความหมายทั่วไปเด็ดขาด!
   - ถ้าเป็นระดับประถมต้น (ป.1 - ป.2): โฟกัสที่การอ่านและเขียนตัวเลขอารบิก/เลขไทย, ค่าประจำหลัก (หลักหน่วย สิบ ร้อย), การเปรียบเทียบจำนวน (> , < , =), การเรียงลำดับจำนวน, การเขียนรูปกระจาย (เช่น 300 + 40 + 5), และการบวกลบเลขง่ายๆ ในชีวิตประจำวัน`
    : `3. คำถามและตัวเลือกต้องตรงกับตัวชี้วัดของกลุ่มสาระ ${s} สำหรับระดับชั้น ${g}`
}
4. ตัวเลือกทั้ง 4 ตัวเลือก (ก, ข, ค, ง) ต้องมีความน่าเชื่อถือและสมเหตุสมผล
5. ระบุตัวเลือกที่ถูกต้องชัดเจน พร้อมคำอธิบายเฉลยสั้นๆ

ตอบกลับเป็น JSON Object ภาษาไทยเท่านั้น ห้ามมีข้อความอื่นนอก JSON โครงสร้าง:
{
  "title": "แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${g})",
  "totalQuestions": 5,
  "questions": [
    {
      "questionNumber": 1,
      "questionText": "คำถามข้อที่ 1",
      "choices": ["ก. ...", "ข. ...", "ค. ...", "ง. ..."],
      "correctAnswer": "ก",
      "explanation": "คำอธิบายเหตุผลสั้นกระชับเข้าใจง่าย"
    }
  ]
}`;

  const userPrompt = `จงออกข้อสอบ 4 ตัวเลือก จำนวน 5 ข้อ สำหรับ:
- วิชา: ${s}
- ชั้น: ${g}
- เรื่อง: "${t}"
${customRequest ? `- ข้อกำหนดเพิ่มเติมจากคุณครู: "${customRequest}"` : ""}

ข้อกำหนดคุณภาพ:
1. ภาษาไทยธรรมชาติ สั้น ชัดเจน ตรงตามระดับชั้น ${g}
2. ตัวเลือก 4 ข้อ (ก, ข, ค, ง) สมเหตุสมผล ไม่กำกวม
3. มีเฉลย (ก/ข/ค/ง) และคำอธิบายเชิงวิชาการครบทุกข้อ
4. ส่งผลลัพธ์เป็น JSON โครงสร้างตามที่ระบุเท่านั้น`;

  let raw: unknown = null;
  let usedProvider = provider;
  let usedModel = "gemini-flash-lite-latest";

  try {
    if (provider === "gemini") {
      const { queryGeminiBrain } = await import("./gemini-brain");
      raw = await queryGeminiBrain(systemPrompt, userPrompt, "gemini-flash-lite-latest", apiKey);
      if (raw) {
        usedProvider = "gemini";
        usedModel = "gemini-flash-lite-latest";
      }
    } else if (provider === "deepseek") {
      raw = await queryPollinationsBrain(systemPrompt, userPrompt, 35000, 1, "deepseek");
      if (raw) {
        usedProvider = "deepseek";
        usedModel = "deepseek-r1";
      }
    } else if (provider === "qwen") {
      raw = await queryPollinationsBrain(systemPrompt, userPrompt, 35000, 1, "qwen-coder");
      if (raw) {
        usedProvider = "qwen";
        usedModel = "qwen-2.5-72b";
      }
    }

    if (!raw) {
      raw = await queryPollinationsBrain(systemPrompt, userPrompt, 30000, 1, "openai");
      usedProvider = provider === "pollinations" ? "pollinations" : `${provider}-fallback`;
      usedModel = "openai-cloud";
    }

    if (raw && typeof raw === "object") {
      const rawObj = raw as Record<string, unknown>;
      const candidate = (rawObj.exam || rawObj) as Record<string, unknown>;
      const rawQuestions = Array.isArray(candidate.questions) ? candidate.questions : [];
      // DOC-6A: ต้องมีโจทย์ ตัวเลือก และเฉลยจริงก่อนจัดรูป (ไม่นับ [{},{},{}])
      if (isValidAiExamContent(candidate)) {
        const formattedExam: TypedExam = {
          title: sanitizeThaiCurriculumText(toCleanText(candidate.title, `แบบทดสอบวัดผลการเรียนรู้ เรื่อง ${t} (${g})`), t),
          totalQuestions: rawQuestions.length,
          questions: rawQuestions.map((q: any, idx: number) => ({
            questionNumber: Number(q.questionNumber) || idx + 1,
            questionText: sanitizeThaiCurriculumText(toCleanText(q.questionText || q.question, `ข้อที่ ${idx + 1}`), t),
            choices: Array.isArray(q.choices) ? q.choices.map((c: any) => sanitizeThaiCurriculumText(toCleanText(c), t)) : [],
            correctAnswer: toCleanText(q.correctAnswer, "ก"),
            explanation: sanitizeThaiCurriculumText(toCleanText(q.explanation, ""), t),
          })),
        };
        return { exam: formattedExam, provider: usedProvider, model: usedModel };
      }
    }
  } catch (err) {
    console.warn("generateDedicatedExamAI error, using fallback:", err);
  }

  const fallbackExam = generateAuthenticExam(t, s, g, customRequest);
  return { exam: fallbackExam, provider: "authentic-curriculum", model: "standard-bank" };
}

// ─────────────────────────────────────────────────────────────
// 📌 AI ใบงานเฉพาะทาง (Dedicated AI Worksheet Generator)
// เจนใบงานกิจกรรม Active Learning แบบโฟกัสตรงตามโจทย์ 100%
// ─────────────────────────────────────────────────────────────
export async function generateDedicatedWorksheetAI(
  topic: string,
  subject = "ภาษาไทย",
  gradeLevel = "ป.4",
  customRequest = "",
  provider = "gemini",
  apiKey?: string
): Promise<{ worksheet: TypedWorksheet; provider: string; model: string }> {
  const t = (topic || "บทเรียน").trim();
  const s = (subject || "ภาษาไทย").trim();
  const g = (gradeLevel || "ป.4").trim();

  const systemPrompt = `คุณคือศึกษานิเทศก์ผู้เชี่ยวชาญการออกแบบใบงานและกิจกรรม Active Learning มาตรฐาน
วิชา: ${s}
ระดับชั้น: ${g}
หน้าที่ของคุณคือออกแบบใบงานกิจกรรม 4 ตอน เรื่อง "${t}" ที่เน้นให้ผู้เรียนได้คิดวิเคราะห์และลงมือปฏิบัติจริง
ตอบกลับเป็น JSON Object ภาษาไทยเท่านั้น ห้ามมีข้อความอื่นนอก JSON โครงสร้าง:
{
  "title": "ใบงานกิจกรรมการเรียนรู้ เรื่อง ${t} (${g})",
  "instructions": "คำชี้แจง...",
  "conceptCheck": {
    "question": "คำถามตรวจสอบความเข้าใจรวบยอด (ตอนที่ 1)...",
    "answerPlaceholder": "แนวคำตอบ..."
  },
  "creativeTask": {
    "title": "ชื่อตอนที่ 2 (กิจกรรมลงมือปฏิบัติ/แบบฝึกหัด)",
    "scenario": "สถานการณ์หรือโจทย์...",
    "drawingBoxPrompt": "คำสั่งในกรอบปฏิบัติงาน..."
  },
  "reflectionQuestions": [
    "1. คำถามสะท้อนคิด/เชื่อมโยงชีวิตจริง...",
    "2. คำถามที่ 2..."
  ],
  "imagePrompt": "prompt ภาษาอังกฤษสำหรับวาดภาพประกอบแบบ 3D clay"
}`;

  const userPrompt = `จงออกแบบใบงานกิจกรรมการเรียนรู้สำหรับ:
- วิชา: ${s}
- ชั้น: ${g}
- เรื่อง: "${t}"
${customRequest ? `- ข้อกำหนดเพิ่มเติมจากคุณครู: "${customRequest}"` : ""}

ส่งผลลัพธ์เป็น JSON โครงสร้างตามที่ระบุเท่านั้น`;

  let raw: unknown = null;
  let usedProvider = provider;
  let usedModel = "gemini-flash-lite-latest";

  if (provider === "gemini") {
    try {
      const { queryGeminiBrain } = await import("./gemini-brain");
      const geminiResult = await queryGeminiBrain(systemPrompt, userPrompt, "gemini-flash-lite-latest", apiKey);
      if (isValidAiWorksheetContent(geminiResult)) {
        raw = geminiResult;
        usedProvider = "gemini";
        usedModel = "gemini-flash-lite-latest";
      }
    } catch (geminiErr) {
      console.warn("Gemini worksheet generation failed, falling back to Pollinations:", geminiErr);
    }
  } else if (provider === "deepseek") {
    try {
      const deepseekResult = await queryPollinationsBrain(systemPrompt, userPrompt, 35000, 1, "deepseek");
      if (isValidAiWorksheetContent(deepseekResult)) {
        raw = deepseekResult;
        usedProvider = "deepseek";
        usedModel = "deepseek-r1";
      }
    } catch (dsErr) {
      console.warn("Deepseek worksheet generation failed, falling back to Pollinations:", dsErr);
    }
  } else if (provider === "qwen") {
    try {
      const qwenResult = await queryPollinationsBrain(systemPrompt, userPrompt, 35000, 1, "qwen-coder");
      if (isValidAiWorksheetContent(qwenResult)) {
        raw = qwenResult;
        usedProvider = "qwen";
        usedModel = "qwen-2.5-72b";
      }
    } catch (qwenErr) {
      console.warn("Qwen worksheet generation failed, falling back to Pollinations:", qwenErr);
    }
  }

  // หาก provider หลักไม่ได้ผลหรือเกิด error ให้ fallback ข้าม provider ไปยัง Pollinations (openai)
  if (!raw) {
    try {
      const fallbackResult = await queryPollinationsBrain(systemPrompt, userPrompt, 30000, 1, "openai");
      if (isValidAiWorksheetContent(fallbackResult)) {
        raw = fallbackResult;
        usedProvider = provider === "pollinations" ? "pollinations" : `${provider}-fallback`;
        usedModel = "openai-cloud";
      }
    } catch (fallbackErr) {
      console.warn("Pollinations fallback worksheet generation failed:", fallbackErr);
    }
  }

  // 📌 DOC-4B1: หาก provider ทั้งหมดล้มเหลว หรือได้ข้อมูลที่ไม่สมบูรณ์ ให้ throw error ทันที
  // ห้ามคืน generateAuthenticWorksheet เป็นผลสำเร็จปลอมโดยเด็ดขาด
  if (!raw || !isValidAiWorksheetContent(raw)) {
    throw new Error(`AI providers failed to generate valid worksheet content for topic "${t}"`);
  }

  const rawObj = raw as Record<string, unknown>;
  const candidate = ((rawObj.activityWorksheet || rawObj.worksheet || rawObj) ?? {}) as Record<string, unknown>;

  const formattedWs: TypedWorksheet = {
    title: sanitizeThaiCurriculumText(toCleanText(candidate.title, `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${t} (${g})`), t),
    instructions: sanitizeThaiCurriculumText(toCleanText(candidate.instructions, "ให้นักเรียนสังเกต จำแนกข้อมูล และทำแบบฝึกหัดให้ถูกต้อง"), t),
    conceptCheck: candidate.conceptCheck && typeof candidate.conceptCheck === "object" && !Array.isArray(candidate.conceptCheck) ? {
      question: sanitizeThaiCurriculumText(toCleanText((candidate.conceptCheck as any).question, ""), t),
      answerPlaceholder: sanitizeThaiCurriculumText(toCleanText((candidate.conceptCheck as any).answerPlaceholder, ""), t),
    } : undefined,
    creativeTask: candidate.creativeTask && typeof candidate.creativeTask === "object" && !Array.isArray(candidate.creativeTask) ? {
      title: sanitizeThaiCurriculumText(toCleanText((candidate.creativeTask as any).title, ""), t),
      scenario: sanitizeThaiCurriculumText(toCleanText((candidate.creativeTask as any).scenario, ""), t),
      drawingBoxPrompt: sanitizeThaiCurriculumText(toCleanText((candidate.creativeTask as any).drawingBoxPrompt, ""), t),
    } : undefined,
    reflectionQuestions: toStringList(candidate.reflectionQuestions).map((q) => sanitizeThaiCurriculumText(q, t)),
    imagePrompt: toCleanText(candidate.imagePrompt, `${t} educational 3D clay pastel`),
  };

  if (!isValidAiWorksheetContent(formattedWs)) {
    throw new Error(`AI generated worksheet content was invalid after formatting for topic "${t}"`);
  }

  return { worksheet: formattedWs, provider: usedProvider, model: usedModel };
}

/**
 * 📌 DOC-2B: ตรวจสอบความถูกต้องของข้อมูลแผนการสอนที่ AI ตอบกลับมา ก่อนส่งเข้า normalizeCompleteLessonPlan
 * ป้องกันกรณี AI ล้มเหลว หรือคืนอ็อบเจกต์ว่าง/ผิดโครงสร้าง แล้วถูก normalize เติมเทมเพลตจนดูเหมือนสำเร็จ
 */
export function isValidAiPlanContent(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const rawObj = raw as Record<string, unknown>;
  const candidate = ((rawObj.lessonPlan || rawObj.plan || rawObj) ?? {}) as Record<string, unknown>;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;

  const hasKeyConcept = typeof candidate.keyConcept === "string" && candidate.keyConcept.trim().length > 0;
  const hasLearningContent = (
    (typeof candidate.learningContent === "string" && candidate.learningContent.trim().length > 0) ||
    (typeof candidate.content === "string" && candidate.content.trim().length > 0)
  );
  const hasObjectives = candidate.objectives && (
    (typeof candidate.objectives === "object" && Object.keys(candidate.objectives).length > 0) ||
    (Array.isArray(candidate.objectives) && candidate.objectives.length > 0)
  );
  const hasSteps = (
    (Array.isArray(candidate.introSteps) && candidate.introSteps.length > 0) ||
    (Array.isArray(candidate.instructionSteps) && candidate.instructionSteps.length > 0) ||
    (Array.isArray(candidate.conclusionSteps) && candidate.conclusionSteps.length > 0) ||
    (typeof candidate.introSteps === "string" && candidate.introSteps.trim().length > 0) ||
    (typeof candidate.instructionSteps === "string" && candidate.instructionSteps.trim().length > 0)
  );
  const hasStandards = typeof candidate.standards === "string" && candidate.standards.trim().length > 0;
  const hasStudentTasks = Array.isArray(candidate.studentTasks) && candidate.studentTasks.length > 0;

  // ต้องมีเนื้อหาสาระของแผนอย่างน้อย 2 ส่วนขึ้นไปที่สร้างจาก AI จริง
  const validSectionsCount = [
    hasKeyConcept,
    hasLearningContent,
    Boolean(hasObjectives),
    Boolean(hasSteps),
    hasStandards,
    hasStudentTasks,
  ].filter(Boolean).length;

  return validSectionsCount >= 2;
}

export interface PlanApiResponse {
  success?: boolean;
  plan?: any;
  isFallback?: boolean;
  isSimulated?: boolean;
  provider?: string;
  model?: string;
  error?: string;
  message?: string;
  [key: string]: any;
}

/**
 * 📌 DOC-2B: ตรวจสอบความถูกต้องของการตอบกลับจาก API ฝั่งไคลเอนต์
 * ปฏิเสธผลลัพธ์ที่เป็น fallback จำลอง, ผล simulated, หรือเทมเพลตมาตรฐาน
 */
export function isValidPlanResponse(
  data: unknown
): data is PlanApiResponse & { plan: Record<string, unknown>; success: true } {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const d = data as PlanApiResponse;
  if (d.success !== true) return false;
  if (d.isFallback === true || d.isSimulated === true) return false;
  if (d.provider === "template" || d.model === "standard-curriculum") return false;
  if (!d.plan || typeof d.plan !== "object" || Array.isArray(d.plan)) return false;
  return true;
}

/**
 * 📌 DOC-6A: ตรวจผลสร้างแผนเต็ม (action: generate) ก่อน normalize ฝั่ง client
 * ต้องผ่าน isValidPlanResponse และแผนต้องมีเนื้อหาจริงอย่างน้อย 2 ส่วน ไม่มี error — ปฏิเสธ plan:{} หรือโครงสร้างผิด
 */
export function isValidFullPlanResponse(data: unknown): data is PlanApiResponse & { plan: Record<string, unknown>; success: true } {
  if (!isValidPlanResponse(data)) return false;
  if (typeof data.error === "string" && data.error.trim().length > 0) return false;
  return isValidAiPlanContent(data.plan);
}

/**
 * 📌 DOC-6A: ตรวจผลปรับแก้แผน (action: refine) — ยอมรับการปรับเฉพาะส่วนตาม isValidRefinementPayload
 * แต่ปฏิเสธ plan:{} / error payload
 */
export function isValidRefinementResponse(data: unknown): data is PlanApiResponse & { plan: Record<string, unknown>; success: true } {
  if (!isValidPlanResponse(data)) return false;
  if (typeof data.error === "string" && data.error.trim().length > 0) return false;
  return isValidRefinementPayload(data.plan);
}

const EXAM_CHOICE_LETTERS = ["ก", "ข", "ค", "ง", "จ", "A", "B", "C", "D", "E"];

/**
 * 📌 DOC-6A: ตรวจข้อสอบจาก AI ว่ามีเนื้อหาใช้ได้จริง (ก่อนเติมค่าเริ่มต้นใดๆ)
 * ต้องมีอย่างน้อย 3 ข้อ และทุกข้อมีโจทย์ ตัวเลือกที่ไม่ว่างอย่างน้อย 2 ตัว และเฉลยที่ชี้ไปยังตัวเลือกที่มีอยู่จริง
 * ปฏิเสธ [{},{},{}], error payload, fallback/simulated และข้อสอบจากคลังเทมเพลต
 */
export function isValidAiExamContent(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const rawObj = raw as Record<string, unknown>;
  if (rawObj.success === false) return false;
  if (typeof rawObj.error === "string" && rawObj.error.trim().length > 0) return false;
  if (rawObj.isFallback === true || rawObj.isSimulated === true) return false;
  if (rawObj.provider === "authentic-curriculum" || rawObj.provider === "template" || rawObj.model === "standard-bank") {
    return false;
  }

  const candidate = ((rawObj.exam && typeof rawObj.exam === "object" ? rawObj.exam : rawObj) ?? {}) as Record<string, unknown>;
  const questions = candidate.questions;
  if (!Array.isArray(questions) || questions.length < 3) return false;

  return questions.every((q) => {
    if (!q || typeof q !== "object" || Array.isArray(q)) return false;
    const qq = q as Record<string, unknown>;
    const text = typeof qq.questionText === "string" ? qq.questionText : typeof qq.question === "string" ? qq.question : "";
    if (!text.trim()) return false;
    const choices = Array.isArray(qq.choices)
      ? qq.choices.filter((c): c is string => typeof c === "string" && c.trim().length > 0).map((c) => c.trim())
      : [];
    if (choices.length < 2) return false;
    const answer = typeof qq.correctAnswer === "string" ? qq.correctAnswer.trim() : "";
    if (!answer) return false;
    if (choices.some((c) => c === answer)) return true;
    // เฉลยแบบตัวอักษร เช่น "ข" หรือ "ข. คำตอบ" ต้องตรงกับตัวเลือกลำดับนั้นที่มีอยู่จริง
    const letter = answer.replace(/[.)\s].*$/, "");
    const idx = EXAM_CHOICE_LETTERS.indexOf(letter);
    if (idx < 0) return false;
    const letterIdx = idx % 5;
    return letterIdx < choices.length;
  });
}

/**
 * 📌 DOC-2C: ตรวจสอบความถูกต้องของข้อมูลปรับแก้แผน (AI Refinement Payload) ก่อนนำไป merge กับแผนเดิม
 * ปฏิเสธผลลัพธ์ที่เป็น null, ว่างเปล่า, มีแต่ error, หรือไม่มีเนื้อหาสาระการปรับแก้จริง
 * โดยไม่บังคับให้การปรับแก้เฉพาะส่วนต้องส่งข้อมูลครบทุกหน้าเหมือนแผนเต็ม
 */
export function isValidRefinementPayload(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const rawObj = raw as Record<string, unknown>;
  const candidate = ((rawObj.lessonPlan || rawObj.plan || rawObj.refinedPlan || rawObj) ?? {}) as Record<string, unknown>;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;

  // ปฏิเสธ payload ที่เป็น error หรือไม่มีเนื้อหา
  if (candidate.error || candidate.status === "error" || candidate.status === "fail") return false;

  const hasKeyConcept = typeof candidate.keyConcept === "string" && candidate.keyConcept.trim().length > 0;
  const hasLearningContent = (
    (typeof candidate.learningContent === "string" && candidate.learningContent.trim().length > 0) ||
    (typeof candidate.content === "string" && candidate.content.trim().length > 0)
  );
  const hasPedagogyTitle = typeof candidate.pedagogyTitle === "string" && candidate.pedagogyTitle.trim().length > 0;
  const hasObjectives = candidate.objectives && (
    (typeof candidate.objectives === "object" && Object.values(candidate.objectives as Record<string, unknown>).some((v) => typeof v === "string" && v.trim().length > 0)) ||
    (Array.isArray(candidate.objectives) && candidate.objectives.length > 0)
  );
  const hasSteps = (
    (Array.isArray(candidate.introSteps) && candidate.introSteps.length > 0) ||
    (Array.isArray(candidate.instructionSteps) && candidate.instructionSteps.length > 0) ||
    (Array.isArray(candidate.conclusionSteps) && candidate.conclusionSteps.length > 0) ||
    (typeof candidate.introSteps === "string" && candidate.introSteps.trim().length > 0) ||
    (typeof candidate.instructionSteps === "string" && candidate.instructionSteps.trim().length > 0) ||
    (typeof candidate.conclusionSteps === "string" && candidate.conclusionSteps.trim().length > 0)
  );
  const hasStudentTasks = (Array.isArray(candidate.studentTasks) && candidate.studentTasks.length > 0) || (typeof candidate.studentTasks === "string" && candidate.studentTasks.trim().length > 0);
  const hasMedia = (Array.isArray(candidate.media) && candidate.media.length > 0) || (typeof candidate.media === "string" && candidate.media.trim().length > 0);
  const hasAssessmentTable = Array.isArray(candidate.assessmentTable) && candidate.assessmentTable.length > 0;
  const hasPostNotes = candidate.postNotes && typeof candidate.postNotes === "object" && Object.values(candidate.postNotes as Record<string, unknown>).some((v) => typeof v === "string" && v.trim().length > 0);
  const hasStandards = typeof candidate.standards === "string" && candidate.standards.trim().length > 0;

  return Boolean(
    hasKeyConcept ||
    hasLearningContent ||
    hasPedagogyTitle ||
    hasObjectives ||
    hasSteps ||
    hasStudentTasks ||
    hasMedia ||
    hasAssessmentTable ||
    hasPostNotes ||
    hasStandards
  );
}

export interface WorksheetApiResponse {
  success?: boolean;
  worksheet?: unknown;
  provider?: string;
  model?: string;
  isFallback?: boolean;
  isSimulated?: boolean;
  error?: string;
  message?: string;
}

/**
 * 📌 DOC-4B1: ตรวจสอบความถูกต้องของข้อมูลใบงานที่ AI ตอบกลับมา (Server-side Validator)
 * ป้องกันกรณี AI ล้มเหลว, คืนวัตถุว่างเปล่า, มีแต่ title/instructions, conceptCheck:{}, หรือ object ผิดโครงสร้าง
 * ต้องมีคำถามหรือกิจกรรมที่มีเนื้อหาจริง (conceptCheck.question, creativeTask, หรือ reflectionQuestions)
 */
export function isValidAiWorksheetContent(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const rawObj = raw as Record<string, unknown>;

  // ปฏิเสธ payload ที่เป็น error หรือสถานะล้มเหลว
  if (rawObj.success === false) return false;
  if (typeof rawObj.error === "string" && rawObj.error.trim().length > 0) return false;
  if (rawObj.status === "error" || rawObj.status === "fail") return false;

  // ปฏิเสธ fallback จำลอง หรือ provider เทมเพลตมาตรฐาน
  if (rawObj.isFallback === true || rawObj.isSimulated === true) return false;
  if (
    rawObj.provider === "authentic-curriculum" ||
    rawObj.provider === "template" ||
    rawObj.model === "standard-bank" ||
    rawObj.model === "standard-curriculum"
  ) {
    return false;
  }

  const candidate = ((rawObj.activityWorksheet || rawObj.worksheet || rawObj) ?? {}) as Record<string, unknown>;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;

  if (candidate.isFallback === true || candidate.isSimulated === true) return false;

  // 1. ตรวจสอบ conceptCheck: ต้องมี question ที่เป็น string และไม่เป็นช่องว่าง
  const hasConceptQuestion =
    candidate.conceptCheck &&
    typeof candidate.conceptCheck === "object" &&
    !Array.isArray(candidate.conceptCheck) &&
    typeof (candidate.conceptCheck as Record<string, unknown>).question === "string" &&
    ((candidate.conceptCheck as Record<string, unknown>).question as string).trim().length > 0;

  // 2. ตรวจสอบ creativeTask: ต้องมี scenario หรือ drawingBoxPrompt ที่เป็นคำสั่งหรือเนื้อหากิจกรรมจริง (title อย่างเดียวไม่ผ่าน)
  const hasCreativeTask =
    candidate.creativeTask &&
    typeof candidate.creativeTask === "object" &&
    !Array.isArray(candidate.creativeTask) &&
    (
      (typeof (candidate.creativeTask as Record<string, unknown>).scenario === "string" &&
        ((candidate.creativeTask as Record<string, unknown>).scenario as string).trim().length > 0) ||
      (typeof (candidate.creativeTask as Record<string, unknown>).drawingBoxPrompt === "string" &&
        ((candidate.creativeTask as Record<string, unknown>).drawingBoxPrompt as string).trim().length > 0)
    );

  // 3. ตรวจสอบ reflectionQuestions: ต้องเป็น Array ที่มีคำถามอย่างน้อย 1 ข้อที่มีเนื้อหาจริง
  const reflectionQuestions = candidate.reflectionQuestions;
  const hasReflectionQuestions =
    Array.isArray(reflectionQuestions) &&
    reflectionQuestions.some((q) => typeof q === "string" && q.trim().length > 0);

  // ต้องมีอย่างน้อย 1 ส่วนที่เป็นโจทย์หรือกิจกรรมจริง (ไม่ยอมรับกรณีมีเฉพาะ title หรือ instructions หรือ object ว่าง)
  return Boolean(hasConceptQuestion || hasCreativeTask || hasReflectionQuestions);
}

/**
 * 📌 DOC-4B1: ตรวจสอบความถูกต้องของการตอบกลับจาก API ฝั่งไคลเอนต์สำหรับใบงาน
 * ปฏิเสธผลลัพธ์ที่เป็น fallback จำลอง, ผล simulated, หรือเทมเพลตมาตรฐาน
 */
export function isValidWorksheetResponse(
  data: unknown
): data is WorksheetApiResponse & { success: true; worksheet: TypedWorksheet; provider: string; model?: string } {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const d = data as WorksheetApiResponse;
  if (d.success !== true) return false;
  if (d.isFallback === true || d.isSimulated === true) return false;
  if (
    d.provider === "template" ||
    d.provider === "authentic-curriculum" ||
    d.model === "standard-bank" ||
    d.model === "standard-curriculum"
  ) {
    return false;
  }
  if (!d.worksheet || typeof d.worksheet !== "object" || Array.isArray(d.worksheet)) return false;
  return isValidAiWorksheetContent(d.worksheet);
}




