// 📌 หน้าที่: คลังข้อมูล Feature Premium ทั้ง 30 ฟีเจอร์ + 3 ธีมห้องเรียน 3D
// รองรับทั้งโหมดหน้าร้านจำลองการกดติดตั้ง (สำหรับต่อยอดขายแพ็กเกจ/รายฟีเจอร์ในอนาคต) และโหมดปลดล็อก VIP 100%

export type FeatureCategory =
  | "all"
  | "attendance"
  | "documents"
  | "gamification"
  | "academic";

export interface PremiumFeatureItem {
  id: string;
  codeTitle: string;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  discountBadge?: string;
  scopeText: string;
  category: Exclude<FeatureCategory, "all">;
  gradientHeader: string;
  iconImg: string;
  teacherSticker: string;
  href: string;
  actionQuery?: string;
  isDefaultInstalled?: boolean;
  isReady?: boolean; // ✨ พร้อมใช้งานจริง 100%
}

export interface ClassroomThemeItem {
  id: string;
  codeTitle: string;
  title: string;
  description: string;
  price: number;
  gradientHeader: string;
  previewBg: string;
  teacherSticker: string;
}

export const PREMIUM_FEATURES: PremiumFeatureItem[] = [
  // ─── ระบบเช็กชื่อและบันทึกประจำวัน ───
  {
    id: "qr-attendance-pro",
    codeTitle: "QR ATTENDANCE PRO",
    title: "ระบบสแกนเช็กชื่อ",
    description:
      "พิมพ์บัตร QR ประจำตัวนักเรียน แล้วใช้กล้องสแกนบันทึกมา สาย ลา ขาด ได้ในคาบ",
    price: 139,
    scopeText: "ทุกห้อง",
    category: "attendance",
    gradientHeader: "from-fuchsia-500 via-pink-500 to-purple-500",
    iconImg: "/icons/3d-clay/clipboard-trans.png",
    teacherSticker: "/teachers/teacher-female-6-trans.png",
    href: "/dashboard/classroom?tool=qr_scanner",
    isDefaultInstalled: true,
    isReady: true,
  },
  {
    id: "monthly-attendance-csv",
    codeTitle: "MONTHLY ATTENDANCE CSV",
    title: "ดาวน์โหลดเช็กชื่อรายเดือน CSV",
    description:
      "ส่งออกการมาเรียนทั้งเดือนของห้องเป็นไฟล์ CSV สำหรับ Excel พร้อมยอดรวมและร้อยละของแต่ละคน",
    price: 49,
    scopeText: "ห้อง Pro หรือห้องโควต้า",
    category: "documents",
    gradientHeader: "from-emerald-600 via-teal-500 to-emerald-500",
    iconImg: "/icons/3d-clay/chart-trans.png",
    teacherSticker: "/teachers/teacher-male-4-trans.png",
    href: "/dashboard/reports?tab=csv_monthly",
    isReady: true,
  },
  {
    id: "custom-daily-record",
    codeTitle: "CUSTOM DAILY RECORD",
    title: "แบบบันทึกประจำวัน",
    description:
      "ตั้งหัวข้อบันทึกประจำวันของห้องได้เอง เลือกกรอกแบบติ๊ก ตัวย่อ หรือตัวเลข แล้วพิมพ์เป็นรายงาน",
    price: 129,
    scopeText: "ทุกห้อง",
    category: "documents",
    gradientHeader: "from-teal-600 via-emerald-600 to-teal-700",
    iconImg: "/icons/3d-clay/clipboard-trans.png",
    teacherSticker: "/teachers/teacher-female-1-trans.png",
    href: "/dashboard/classroom?view=table",
    isReady: true,
  },

  // ─── บันทึกอัตโนมัติ, การบ้าน, ห้องเรียนมาสคอต, หนังสือขออนุญาต, เงินห้องเรียน, BMI ───
  {
    id: "auto-record",
    codeTitle: "AUTO RECORD",
    title: "บันทึกอัตโนมัติ",
    description:
      "เช็กชื่อครั้งเดียวแล้วเติมบันทึกนม แปรงฟัน และอาหารกลางวันตามสถานะการมาเรียนให้ ลดการกรอกซ้ำ",
    price: 69,
    originalPrice: 199,
    discountBadge: "ลด 65%",
    scopeText: "ทุกห้องที่เป็นประจำชั้น",
    category: "attendance",
    gradientHeader: "from-cyan-500 via-sky-500 to-blue-600",
    iconImg: "/icons/3d-clay/clipboard-trans.png",
    teacherSticker: "/teachers/teacher-male-6-trans.png",
    href: "/dashboard/classroom?tool=auto_record",
    isDefaultInstalled: true,
    isReady: true,
  },
  {
    id: "homework-submission",
    codeTitle: "HOMEWORK SUBMISSION",
    title: "ระบบส่งการบ้านออนไลน์",
    description:
      "มอบหมายงาน รับงานจากนักเรียน ตรวจ ให้คะแนน และส่งกลับให้แก้ไข แยกตามห้องและชิ้นงาน",
    price: 199,
    originalPrice: 250,
    discountBadge: "ลด 20%",
    scopeText: "ทุกห้องที่เป็นประจำชั้น",
    category: "academic",
    gradientHeader: "from-blue-600 via-indigo-600 to-violet-600",
    iconImg: "/icons/3d-clay/book-trans.png",
    teacherSticker: "/teachers/teacher-female-5-trans.png",
    href: "/dashboard/assignments",
    isReady: true,
  },
  {
    id: "mascot-classroom",
    codeTitle: "MASCOT CLASSROOM",
    title: "ห้องเรียนมาสคอต 3D",
    description:
      "แสดงนักเรียนเป็นตัวการ์ตูนบนจอหน้าห้อง ใช้เช็กชื่อ เรียกชื่อ และให้คะแนนจากหน้าเดียว",
    price: 199,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-amber-500 via-orange-500 to-rose-500",
    iconImg: "/icons/3d-clay/school-trans.png",
    teacherSticker: "/teachers/teacher-female-2-trans.png",
    href: "/dashboard/classroom?view=mascot_stage",
    isDefaultInstalled: true,
    isReady: true,
  },
  {
    id: "student-letter-studio",
    codeTitle: "OFFICIAL STUDENT LETTER STUDIO",
    title: "ระบบหนังสือขออนุญาตผู้ปกครอง & แบบฟอร์มราชการ",
    description:
      "กรอกแบบฟอร์มหนังสือถึงผู้ปกครองและแบบฟอร์มราชการ จัดหน้าด้วย Sarabun แล้วพิมพ์หรือส่งออก Word",
    price: 99,
    scopeText: "ทุกห้อง",
    category: "documents",
    gradientHeader: "from-amber-600 via-orange-600 to-amber-700",
    iconImg: "/icons/3d-clay/book-trans.png",
    teacherSticker: "/teachers/teacher-male-1-trans.png",
    href: "/dashboard/tools/student-letter",
    isReady: true,
  },
  {
    id: "classroom-ranking-leaderboard",
    codeTitle: "CLASSROOM RANKING & LEADERBOARD",
    title: "ระบบจัดอันดับและวิเคราะห์ผลสัมฤทธิ์ห้องเรียน",
    description:
      "เรียงอันดับคะแนนและการมาเรียนของนักเรียนในห้อง พร้อมกราฟสรุปสำหรับมอบรางวัล",
    price: 89,
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-pink-500 via-rose-500 to-red-500",
    iconImg: "/icons/3d-clay/trophy-trans.png",
    teacherSticker: "/teachers/teacher-female-4-trans.png",
    href: "/dashboard/tools/ranking",
    isReady: true,
  },
  {
    id: "weight-height-report",
    codeTitle: "WEIGHT & HEIGHT REPORT",
    title: "รายงานน้ำหนักส่วนสูงและ BMI",
    description:
      "บันทึกน้ำหนักและส่วนสูง คำนวณ BMI และเกณฑ์การเจริญเติบโตของเด็ก แล้วดาวน์โหลดรายงาน PDF",
    price: 99,
    originalPrice: 190,
    discountBadge: "ลด 48%",
    scopeText: "ทุกห้อง",
    category: "documents",
    gradientHeader: "from-rose-500 via-pink-500 to-fuchsia-600",
    iconImg: "/icons/3d-clay/health-bmi-trans.png",
    teacherSticker: "/teachers/teacher-female-8-trans.png",
    href: "/dashboard/tools/bmi-calculator",
    isReady: true,
  },

  // ─── ชุดเครื่องมือจัดการเรียนรู้และกิจกรรม Gamification ───
  {
    id: "group-maker-pro",
    codeTitle: "SMART GROUP MAKER PRO",
    title: "ระบบจัดกลุ่มนักเรียนอัจฉริยะ",
    description:
      "สุ่มแบ่งกลุ่มตามจำนวนที่ต้องการ คละนักเรียนให้สมดุล และพิมพ์รายชื่อกลุ่มบนกระดาษ A4",
    price: 79,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-blue-600 via-sky-500 to-cyan-500",
    iconImg: "/icons/3d-clay/school-trans.png",
    teacherSticker: "/teachers/teacher-male-4-trans.png",
    href: "/dashboard/tools/group-maker",
    isReady: true,
  },
  {
    id: "live-team-scoreboard",
    codeTitle: "LIVE TEAM SCOREBOARD",
    title: "กระดานคะแนนกิจกรรมแบบทีมสด",
    description:
      "นับคะแนนทีมบนจอใหญ่ เพิ่มหรือลดคะแนนได้ทันที มีเสียงและพลุตอนประกาศผู้ชนะ",
    price: 69,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-teal-600 via-cyan-600 to-blue-600",
    iconImg: "/icons/3d-clay/trophy-trans.png",
    teacherSticker: "/teachers/teacher-female-4-trans.png",
    href: "/dashboard/tools/scoreboard",
    isReady: true,
  },
  {
    id: "time-bomb-arena",
    codeTitle: "TIME BOMB ARENA",
    title: "เกมระเบิดเวลาทบทวนบทเรียน",
    description:
      "ตั้งเวลาแบบระเบิดนับถอยหลัง ให้นักเรียนตอบและส่งต่อก่อนหมดเวลา",
    price: 59,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-orange-500 via-red-500 to-rose-500",
    iconImg: "/icons/3d-clay/timer-trans.png",
    teacherSticker: "/teachers/teacher-male-2-trans.png",
    href: "/dashboard/tools/time-bomb",
    isReady: true,
  },
  {
    id: "ioc-calculator-pro",
    codeTitle: "EXPERT IOC CALCULATOR PRO",
    title: "เครื่องมือวิเคราะห์ค่าความสอดคล้อง IOC",
    description:
      "กรอกคะแนนผู้เชี่ยวชาญ คำนวณค่า IOC รายข้อ บอกข้อที่ผ่านเกณฑ์ และส่งออกรายงาน",
    price: 89,
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-emerald-600 via-teal-600 to-cyan-600",
    iconImg: "/icons/3d-clay/exam-analysis-trans.png",
    teacherSticker: "/teachers/teacher-female-1-trans.png",
    href: "/dashboard/tools/ioc-calculator",
    isReady: true,
  },
  {
    id: "keyword-spinner-pro",
    codeTitle: "VOCABULARY KEYWORD SPINNER",
    title: "วงล้อคำศัพท์สุ่มกิจกรรมภาษา",
    description:
      "สุ่มคำศัพท์หรือหัวข้อด้วยวงล้อ แก้รายการคำเองและบันทึกชุดคำไว้ใช้ซ้ำ",
    price: 49,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-purple-600 via-fuchsia-600 to-pink-600",
    iconImg: "/icons/3d-clay/wheel-trans.png",
    teacherSticker: "/teachers/teacher-male-5-trans.png",
    href: "/dashboard/tools/keyword-spinner",
    isReady: true,
  },
  {
    id: "color-cards-interactive",
    codeTitle: "COLOR CARDS INTERACTIVE",
    title: "การ์ดสีสุ่มกิจกรรมและการตอบสนอง",
    description:
      "สุ่มการ์ดสีบนจอใหญ่ ใช้ถามความเข้าใจหรือกำหนดกิจกรรมตามสี",
    price: 49,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-amber-500 via-orange-500 to-yellow-500",
    iconImg: "/icons/3d-clay/gift-trans.png",
    teacherSticker: "/teachers/teacher-female-6-trans.png",
    href: "/dashboard/tools/color-cards",
    isReady: true,
  },

  // ─── โหมดแบทเทิล, เป่ายิงฉุบ, การ์ดของขวัญ, จับเวลา, การ์ดพลิกเกม, สุ่มจากใบหน้า ───
  {
    id: "battle-mode",
    codeTitle: "BATTLE MODE",
    title: "โหมดแบทเทิลแบ่งทีม",
    description:
      "แบ่งห้องเป็นทีมแล้วแข่งตอบคำถามบนจอหน้าห้อง ระบบนับคะแนนให้",
    price: 35,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-indigo-600 via-blue-500 to-sky-500",
    iconImg: "/icons/3d-clay/trophy-trans.png",
    teacherSticker: "/teachers/teacher-male-8-trans.png",
    href: "/dashboard/classroom?tool=team_battle",
    isReady: true,
  },
  {
    id: "rock-paper-scissors",
    codeTitle: "ROCK PAPER SCISSORS",
    title: "เป่ายิงฉุบ",
    description:
      "เล่นเป่ายิงฉุบหน้าชั้นเป็นกิจกรรมคั่นเวลาหรือใช้ตัดสินลำดับ",
    price: 40,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-amber-500 via-orange-500 to-red-500",
    iconImg: "/icons/3d-clay/lion-trans.png",
    teacherSticker: "/teachers/teacher-female-8-trans.png",
    href: "/dashboard/classroom?tool=rps_battle",
    isReady: true,
  },
  {
    id: "mystic-gift-cards",
    codeTitle: "MYSTIC GIFT CARDS",
    title: "การ์ดของขวัญลึกลับ",
    description:
      "ใส่รายการรางวัลของห้อง แล้วให้นักเรียนเลือกเปิดการ์ดทีละใบ",
    price: 35,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-orange-400 via-pink-500 to-purple-600",
    iconImg: "/icons/3d-clay/gift-trans.png",
    teacherSticker: "/teachers/teacher-female-1-trans.png",
    href: "/dashboard/classroom?tool=gift_box",
    isReady: true,
  },
  {
    id: "classroom-timer",
    codeTitle: "TIMER",
    title: "ระบบจับเวลาห้องเรียน",
    description:
      "นาฬิกาจับเวลาบนจอใหญ่ เลือกได้หลายรูปแบบตามชนิดกิจกรรม",
    price: 35,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-orange-500 via-amber-500 to-yellow-500",
    iconImg: "/icons/3d-clay/timer-trans.png",
    teacherSticker: "/teachers/teacher-male-6-trans.png",
    href: "/dashboard/tools/timer",
    isReady: true,
  },
  {
    id: "classroom-twist-cards",
    codeTitle: "CLASSROOM TWIST CARDS",
    title: "การ์ดพลิกเกม",
    description:
      "จั่วการ์ดเปลี่ยนกติการะหว่างถามตอบ เช่น ขอคำใบ้ จับคู่คิด หรือส่งต่อให้เพื่อน",
    price: 35,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-fuchsia-600 via-purple-600 to-indigo-600",
    iconImg: "/icons/3d-clay/wheel-trans.png",
    teacherSticker: "/teachers/teacher-male-3-trans.png",
    href: "/dashboard/classroom?tool=twist_cards",
    isReady: true,
  },
  {
    id: "face-randomizer",
    codeTitle: "FACE RANDOMIZER",
    title: "สุ่มจากใบหน้า",
    description:
      "ใช้กล้องช่วยสุ่มเลือกนักเรียนหนึ่งคนจากภาพบนจอหน้าห้อง",
    price: 69,
    originalPrice: 150,
    discountBadge: "ลด 54%",
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-teal-500 via-emerald-500 to-green-500",
    iconImg: "/icons/3d-clay/lion-trans.png",
    teacherSticker: "/teachers/teacher-female-7-trans.png",
    href: "/dashboard/classroom?tool=face_picker",
    isReady: true,
  },

  // ─── เก้าอี้ดนตรี, แล็ปกริ่ง, AI ใบงาน, AI แผนการสอน, ชุดประเมิน 3 ด้าน ───
  {
    id: "musical-chairs",
    codeTitle: "MUSICAL CHAIRS",
    title: "เก้าอี้ดนตรี",
    description:
      "เกมเก้าอี้ดนตรีบนจอ เปิดเพลง หยุดเพลง และคัดผู้เล่นออกทีละรอบ",
    price: 99,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-amber-500 via-orange-500 to-rose-500",
    iconImg: "/icons/3d-clay/wheel-trans.png",
    teacherSticker: "/teachers/teacher-female-8-trans.png",
    href: "/dashboard/classroom?tool=musical_chairs",
    isReady: true,
  },
  {
    id: "lab-bell",
    codeTitle: "LAB BELL",
    title: "แล็ปกริ่ง (Station Rotation)",
    description:
      "จับเวลาการเวียนฐานกิจกรรม แจ้งเสียงเมื่อถึงเวลาเปลี่ยนฐาน",
    price: 79,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-emerald-600 via-teal-500 to-cyan-500",
    iconImg: "/icons/3d-clay/timer-trans.png",
    teacherSticker: "/teachers/teacher-male-2-trans.png",
    href: "/dashboard/classroom?tool=lab_rolling",
    isReady: true,
  },
  {
    id: "ai-visual-worksheet-studio",
    codeTitle: "AI VISUAL WORKSHEET STUDIO",
    title: "สตูดิโอสร้างใบงานภาพสี A4 & เกมฝึกทักษะ",
    description:
      "สร้างใบงาน A4 หลายรูปแบบจากหัวข้อที่เลือก มีโหมดขาวดำ หน้าเฉลย และลิงก์ให้นักเรียนทำออนไลน์",
    price: 159,
    originalPrice: 290,
    discountBadge: "ลด 45%",
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-indigo-600 via-purple-600 to-pink-600",
    iconImg: "/icons/3d-clay/book-trans.png",
    teacherSticker: "/teachers/teacher-female-5-trans.png",
    href: "/dashboard/ai-worksheet",
    isDefaultInstalled: true,
    isReady: true,
  },
  {
    id: "ai-lesson-plan-prompt",
    codeTitle: "AI LESSON PLAN PROMPT",
    title: "คำสั่ง AI สร้างแผนการจัดการเรียนรู้",
    description:
      "เลือกกลุ่มสาระ ระดับชั้น และตัวชี้วัด แล้วได้ร่างแผนการสอนกับคำสั่ง AI ส่งออกเป็น Word",
    price: 149,
    originalPrice: 250,
    discountBadge: "ลด 40%",
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-purple-700 via-indigo-700 to-slate-800",
    iconImg: "/icons/3d-clay/book-trans.png",
    teacherSticker: "/teachers/teacher-female-2-trans.png",
    href: "/dashboard/ai-lesson-plan",
    isReady: true,
  },
  {
    id: "academic-quality-tools",
    codeTitle: "ACADEMIC QUALITY ASSESSMENT TOOLS",
    title: "ชุดเครื่องมือตรวจสอบและประเมินคุณภาพวิชาการ",
    description:
      "รวมเครื่องมือหา IOC วิเคราะห์ข้อสอบรายข้อ และความเชื่อมั่น KR-20 / Cronbach พร้อมไฟล์รายงาน",
    price: 99,
    originalPrice: 250,
    discountBadge: "ลด 60%",
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-teal-600 via-emerald-600 to-teal-500",
    iconImg: "/icons/3d-clay/exam-analysis-trans.png",
    teacherSticker: "/teachers/teacher-male-3-trans.png",
    href: "/dashboard/tools/item-analysis",
    isReady: true,
  },
  {
    id: "assessment-suite-3",
    codeTitle: "ASSESSMENT SUITE",
    title: "ชุดประเมิน 3 ด้าน (สมุด ปพ.5)",
    description:
      "บันทึกผลการอ่าน คิดวิเคราะห์ เขียน คุณลักษณะ และสมรรถนะผู้เรียน สรุปผลและส่งออก Excel",
    price: 299,
    scopeText: "ห้องเรียนทุกประเภท",
    category: "academic",
    gradientHeader: "from-slate-900 via-sky-950 to-blue-900",
    iconImg: "/icons/3d-clay/grad-cap-trans.png",
    teacherSticker: "/teachers/teacher-female-4-trans.png",
    href: "/dashboard/gradebook",
    isReady: true,
  },
  {
    id: "answer-sheet-studio",
    codeTitle: "ANSWER SHEET STUDIO",
    title: "ระบบจัดพิมพ์กระดาษคำตอบ A4",
    description:
      "สร้างกระดาษคำตอบ A4 สองชุดต่อแผ่น เลือกจำนวนข้อได้ มีช่องรหัสนักเรียน",
    price: 79,
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-blue-600 via-cyan-600 to-teal-500",
    iconImg: "/icons/3d-clay/clipboard-trans.png",
    teacherSticker: "/teachers/teacher-female-7-trans.png",
    href: "/dashboard/tools/answer-sheet",
    isReady: true,
  },
  {
    id: "exam-grading-scanner",
    codeTitle: "EXAM GRADING SCANNER",
    title: "ระบบสแกนตรวจกระดาษคำตอบ & ตัดเกรด",
    description:
      "ใช้กล้องสแกนกระดาษคำตอบปรนัย ตรวจคะแนน สรุปสถิติ และดาวน์โหลด CSV",
    price: 129,
    scopeText: "ทุกห้อง",
    category: "academic",
    gradientHeader: "from-indigo-700 via-purple-600 to-pink-500",
    iconImg: "/icons/3d-clay/exam-analysis-trans.png",
    teacherSticker: "/teachers/teacher-male-5-trans.png",
    href: "/dashboard/tools/exam-grading",
    isReady: true,
  },
  {
    id: "wheel-3d-pro",
    codeTitle: "3D MAGIC WHEEL PRO",
    title: "วงล้อมหัศจรรย์ 3D สุ่มชื่อ & รางวัล",
    description:
      "สุ่มชื่อหรือรางวัลด้วยวงล้อ มีเสียงประกอบ และเลือกตัดชื่อที่ออกแล้วได้",
    price: 39,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-rose-500 via-orange-500 to-amber-500",
    iconImg: "/icons/3d-clay/wheel-trans.png",
    teacherSticker: "/teachers/teacher-female-8-trans.png",
    href: "/dashboard/tools/wheel",
    isReady: true,
  },
  {
    id: "noise-meter-pro",
    codeTitle: "CLASSROOM NOISE METER",
    title: "เครื่องวัดระดับเสียงห้องเรียนอัจฉริยะ",
    description:
      "วัดความดังในห้องผ่านไมโครโฟน แสดงระดับบนจอ และเตือนเมื่อเกินค่าที่ครูตั้ง",
    price: 39,
    scopeText: "ทุกห้อง",
    category: "gamification",
    gradientHeader: "from-teal-500 via-cyan-500 to-sky-500",
    iconImg: "/icons/3d-clay/noise-meter-trans.png",
    teacherSticker: "/teachers/teacher-male-7-trans.png",
    href: "/dashboard/tools/noise-meter",
    isReady: true,
  },
  {
    id: "school-admin-hub",
    codeTitle: "SCHOOL ADMIN LICENSE",
    title: "ระบบบริหารสถานศึกษาและจัดการครูทั้งโรงเรียน",
    description:
      "แดชบอร์ดแอดมินโรงเรียน จัดการคุณครูทุกกลุ่มสาระ ซิงก์รายชื่อนักเรียนกลาง ออกใบเสร็จรับเงินทางราชการ และสิทธิ์สมาชิก 365 วัน (99 บาท/ปี)",
    price: 99,
    scopeText: "ทั้งโรงเรียน",
    category: "academic",
    gradientHeader: "from-amber-500 via-orange-500 to-amber-600",
    iconImg: "/icons/3d-clay/school-trans.png",
    teacherSticker: "/teachers/teacher-female-1-trans.png",
    href: "/dashboard/school-admin",
    isReady: true,
  },
];

export const CLASSROOM_THEMES: ClassroomThemeItem[] = [
  {
    id: "theme-thai-classroom",
    codeTitle: "3D THAI CLASSROOM",
    title: "ธีมห้องเรียนไทย 3D อบอุ่นยามเช้า (Default)",
    description:
      "ห้องเรียนไม้โทนครีม แสงเช้าจากหน้าต่าง และกระดานดำสีเขียว",
    price: 0,
    gradientHeader: "from-amber-500 via-orange-500 to-rose-500",
    previewBg: "/backgrounds/hero-classroom-bg.jpg",
    teacherSticker: "/teachers/teacher-female-1-trans.png",
  },
  {
    id: "theme-pastel-studio",
    codeTitle: "PASTEL CLOUD STUDIO",
    title: "ธีมสตูดิโอพาสเทลก้อนเมฆ 3D",
    description:
      "พื้นหลังโทนพาสเทลพีช-มิ้นต์-ครีม สว่างสดใส สบายตา พร้อมดวงดาว 3D ลอยตัว เหมาะสำหรับเปิดขึ้นจอโปรเจกเตอร์หน้าห้องเรียน",
    price: 99,
    gradientHeader: "from-amber-400 via-orange-400 to-rose-400",
    previewBg: "/backgrounds/web-pastel-bg.jpg",
    teacherSticker: "/teachers/teacher-male-6-trans.png",
  },
];
