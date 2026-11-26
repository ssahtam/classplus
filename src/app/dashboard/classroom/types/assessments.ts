// 📌 หน้าที่: ข้อมูลและเกณฑ์การประเมินนักเรียนตามมาตรฐานหลักสูตรแกนกลาง
// ครอบคลุม: อ่านคิดเขียน, คุณลักษณะ 8 ประการ, สมรรถนะ 5 ด้าน, เช็คงาน, สุขภาพ, กิจกรรมพัฒนาผู้เรียน

export type AssessmentRating = "3" | "2" | "1" | "0"; // 3: ดีเยี่ยม, 2: ดี, 1: ผ่าน, 0: ปรับปรุง
export type BinaryStatus = "pass" | "fail";
export type HomeworkStatus = "submitted" | "late" | "missing" | "excused";
export type HealthStatus = "good" | "warning" | "sick";
export type ActivityAttendance = "present" | "absent" | "leave" | "late";

export interface ActivityRecord {
  attendance?: ActivityAttendance;
  status?: BinaryStatus;
  rating?: AssessmentRating;
  topic?: string;
  note?: string;
}

export interface PublicServiceRecord {
  attendance?: ActivityAttendance;
  hours?: number;
  status?: BinaryStatus;
  activityName?: string;
}

export interface HomeworkEvaluation {
  status?: HomeworkStatus;
  assignmentId?: string;
  assignmentTitle?: string;
  score?: number;
}

export interface StudentAssessmentRecord {
  reading?: AssessmentRating;
  character?: AssessmentRating;
  characterItems?: Record<number, AssessmentRating>; // 1 to 8
  competency?: AssessmentRating;
  competencyItems?: Record<number, AssessmentRating>; // 1 to 5
  homework?: HomeworkStatus | HomeworkEvaluation;
  health?: HealthStatus;
  guidance?: BinaryStatus | ActivityRecord;
  scout?: BinaryStatus | ActivityRecord;
  club?: BinaryStatus | ActivityRecord;
  public_service?: PublicServiceRecord;
  saving?: number;
  assembly?: ActivityAttendance;
}

// 8 คุณลักษณะอันพึงประสงค์ 8 ประการ
export const CHARACTER_ITEMS = [
  { id: 1, title: "รักชาติ ศาสน์ กษัตริย์", desc: "แสดงออกถึงความภูมิใจในความเป็นไทย ยึดมั่นในสถาบันหลักของชาติ" },
  { id: 2, title: "ซื่อสัตย์สุจริต", desc: "ประพฤติตรงตามความเป็นจริงต่อตนเองและผู้อื่น" },
  { id: 3, title: "มีวินัย", desc: "ปฏิบัติตามข้อตกลง กฎระเบียบของโรงเรียนและสังคม" },
  { id: 4, title: "ใฝ่เรียนรู้", desc: "ตั้งใจ เพียรพยายามในการเรียนรู้ แสวงหาความรู้จากแหล่งต่างๆ" },
  { id: 5, title: "อยู่อย่างพอเพียง", desc: "ดำเนินชีวิตอย่างพอประมาณ มีเหตุผล มีภูมิคุ้มกันที่ดี" },
  { id: 6, title: "มุ่งมั่นในการทำงาน", desc: "ตั้งใจและรับผิดชอบในการปฏิบัติหน้าที่การงานให้สำเร็จ" },
  { id: 7, title: "รักความเป็นไทย", desc: "ภาคภูมิใจ เห็นคุณค่า สืบทอดวัฒนธรรมและภูมิปัญญาไทย" },
  { id: 8, title: "มีจิตสาธารณะ", desc: "ช่วยเหลือผู้อื่น บำเพ็ญประโยชน์เพื่อส่วนรวม ร่วมดูแลสมบัติสาธารณะ" },
] as const;

// 5 สมรรถนะสำคัญของผู้เรียน (หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน)
export const COMPETENCY_ITEMS = [
  { id: 1, title: "ความสามารถในการสื่อสาร", desc: "การใช้ภาษาถ่ายทอดความคิด ความรู้ ความเข้าใจ ความรู้สึก และทัศนะของตนเอง" },
  { id: 2, title: "ความสามารถในการคิด", desc: "การคิดวิเคราะห์ คิดสังเคราะห์ คิดสร้างสรรค์ คิดอย่างมีวิจารณญาณ และคิดเป็นระบบ" },
  { id: 3, title: "ความสามารถในการแก้ปัญหา", desc: "การแก้ปัญหาและอุปสรรคต่างๆ บนพื้นฐานของเหตุผล ความถูกต้อง และคุณธรรม" },
  { id: 4, title: "ความสามารถในการใช้ทักษะชีวิต", desc: "การนำกระบวนการต่างๆ ไปใช้ในการดำเนินชีวิตประจำวัน การปรับตัว และการทำงานร่วมกับผู้อื่น" },
  { id: 5, title: "ความสามารถในการใช้เทคโนโลยี", desc: "การเลือกและใช้เทคโนโลยีด้านต่างๆ ในการพัฒนาตนเองและการเรียนรู้ได้อย่างถูกต้อง เหมาะสม มีคุณธรรม" },
] as const;
