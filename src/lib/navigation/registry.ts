// 📌 หน้าที่: แหล่งข้อมูลเดียวของเมนู Class+ (SYSTEM-3 / B2)
// Sidebar, MobileBottomNav, แคตตาล็อก /dashboard/tools|games|documents และกฎ chrome ของ DashboardShell อ่านจากไฟล์นี้
//
// ⚠️ registry เป็น "metadata ของเมนู" เท่านั้น — ไม่ใช่หลักฐานสิทธิ์
// - การซ่อนเมนูผู้ดูแลเป็นเรื่องการแสดงผล; สิทธิ์จริงอยู่ที่ middleware (`src/utils/supabase/middleware.ts`) และ API ฝั่ง server
// - การล็อกสมาชิก (VIP) อยู่ที่ `isRouteLockedForGuest()` ใน renderer ไม่อยู่ใน registry

export type NavGroupId =
  | "today"
  | "classroom"
  | "teach"
  | "plan"
  | "grading"
  | "documents"
  | "account"
  | "admin";

/** shell = sidebar + bottom nav · tool-shell = shell แต่ปุ่มเมนูมือถือเป็นแถบบนแบบไม่ลอย (หน้าเครื่องมือที่มี header ของตัวเอง)
 *  focus = เต็มจอบน desktop (ไม่มี sidebar) แต่ยังมี bottom nav บนมือถือ · immersive = ไม่มีเมนูใดเลย (จอฉาย) */
export type RouteChrome = "shell" | "tool-shell" | "focus" | "immersive";

/** ready = ใช้งานได้ · pending = ยังค้างการพิสูจน์ (ดู PROGRESS.md) — ไม่ประกาศว่าเสร็จ */
export type NavSupport = "ready" | "pending";

export type NavAudience = "teacher" | "platform-admin";

export interface NavGroup {
  id: NavGroupId;
  label: string;
  /** ข้อความอธิบายงานในแคตตาล็อก */
  description: string;
}

export interface NavItem {
  id: string;
  group: NavGroupId;
  label: string;
  /** ป้ายสั้นสำหรับ bottom nav มือถือ (มีเฉพาะรายการที่อยู่บน bottom nav) */
  mobileLabel?: string;
  /** ลำดับบน bottom nav (1..5) */
  mobileOrder?: number;
  href: string;
  /** URL เดิมที่ยังเปิดได้และนับว่าเป็นรายการนี้ (ใช้คำนวณ active และ mapping) — ไม่ลบ page เดิม */
  legacyHrefs?: string[];
  /** href ตรงตัวเท่านั้น (ไม่รวม route ลูก) */
  exact?: boolean;
  description: string;
  section?: string;
  /** แสดงใน sidebar */
  sidebar?: boolean;
  /** แสดงในแคตตาล็อกเมนูทั้งหมด (ค่าเริ่มต้น true) */
  catalog?: boolean;
  /** รายการรวมหน้าเมนู (hub) ไม่แสดงเป็นการ์ดในแคตตาล็อก */
  hub?: boolean;
  chrome?: RouteChrome;
  support?: NavSupport;
  audience?: NavAudience;
  /** The destination renders its own membership form and rechecks access. */
  hasAccessScreen?: boolean;
  /** ซ่อนจากเมนูและแคตตาล็อก (route ยังเปิดได้) — ต้องมีเหตุผล */
  hiddenReason?: string;
  /** ไอคอนดินปั้นเดิมสำหรับ sidebar/มือถือ (ไม่สร้างรูปใหม่; ไม่มี = ไอคอนของกลุ่ม) */
  icon?: string;
  /** รูปประกอบการ์ดแคตตาล็อกเดิม (ไม่สร้างรูปใหม่) */
  image?: string;
  tags?: string[];
  /** แบบการเล่นของเกม/กิจกรรมหน้าชั้น (ตัวแรก = แบบหลัก ใช้จัดหมวดในแคตตาล็อก) */
  playModes?: PlayMode[];
}

/** แบบการเล่นหน้าชั้น — ใช้แยกหมวดเกมและกิจกรรมให้ครูเลือกตามอุปกรณ์ในห้อง */
export type PlayMode = "dual-screen" | "touch" | "projector";

export const PLAY_MODES: Array<{ id: PlayMode; label: string; short: string; description: string; icon: string }> = [
  {
    id: "dual-screen",
    label: "เล่นสองจอ ครู + นักเรียน",
    short: "สองจอ",
    description: "จอครูฉายหน้าห้อง นักเรียนเข้าร่วมด้วยมือถือหรือแท็บเล็ตผ่าน PIN / QR",
    icon: "📱",
  },
  {
    id: "touch",
    label: "จอสัมผัส / Smartboard",
    short: "จอสัมผัส",
    description: "ครูหรือนักเรียนแตะเล่นที่จอหน้าห้องได้ทันที ไม่ต้องใช้มือถือ",
    icon: "👆",
  },
  {
    id: "projector",
    label: "จอฉายหน้าห้อง",
    short: "จอฉาย",
    description: "ครูควบคุมจากคอมพิวเตอร์ แล้วฉายขึ้นโปรเจกเตอร์หรือทีวี",
    icon: "📽️",
  },
];

export function getPlayMode(id: PlayMode) {
  return PLAY_MODES.find((m) => m.id === id)!;
}

export const NAV_GROUPS: NavGroup[] = [
  { id: "today", label: "วันนี้", description: "ภาพรวมห้องเรียนและงานของวันนี้" },
  { id: "classroom", label: "ห้องเรียน", description: "รายชื่อ เช็คชื่อ ผังที่นั่ง และลิงก์ถึงนักเรียน/ผู้ปกครอง" },
  { id: "teach", label: "สอนหน้าชั้น", description: "เกมสดและเครื่องมือฉายหน้าห้อง" },
  { id: "plan", label: "แผนและสื่อ", description: "แผนการสอน ข้อสอบ ใบงาน และกระดาษคำตอบ" },
  { id: "grading", label: "งานและคะแนน", description: "งานมอบหมาย สมุดคะแนน ตรวจและวิเคราะห์ข้อสอบ" },
  { id: "documents", label: "เอกสารและรายงาน", description: "รายงาน หนังสือ เลขหน้า งานวิจัย และบันทึกสุขภาพ" },
  { id: "account", label: "บัญชี", description: "โปรไฟล์ ลายเซ็น และแพ็กเกจ" },
  { id: "admin", label: "ผู้ดูแล", description: "ศูนย์ควบคุมสำหรับผู้ดูแลระบบที่ยืนยันสิทธิ์แล้ว" },
];

export const NAV_ITEMS: NavItem[] = [
  // ─── วันนี้ ───
  {
    id: "today",
    group: "today",
    label: "วันนี้",
    mobileLabel: "วันนี้",
    mobileOrder: 1,
    href: "/dashboard",
    exact: true,
    description: "หน้าแรกของครู: ห้องของฉันและทางลัดงานประจำวัน",
    sidebar: true,
    catalog: false,
    icon: "/icons/3d-clay/school-trans.png",
  },
  // ─── เมนูทั้งหมด (hub ของแคตตาล็อก; URL เดิม 3 ตัวเปิด view ต่างกัน) ───
  {
    id: "catalog-all",
    group: "today",
    label: "เมนูทั้งหมด",
    mobileLabel: "เมนูทั้งหมด",
    mobileOrder: 5,
    href: "/dashboard/tools",
    exact: true,
    description: "ค้นหาทุกงานและเครื่องมือของ Class+",
    hub: true,
    catalog: false,
    icon: "/icons/3d-clay/wheel-trans.png",
  },
  {
    id: "catalog-games",
    group: "teach",
    label: "เกมและกิจกรรมทั้งหมด",
    href: "/dashboard/games",
    exact: true,
    description: "รายการเกมสดและเครื่องมือหน้าชั้นทั้งหมด",
    hub: true,
    sidebar: true,
    catalog: false,
    icon: "/icons/3d-clay/trophy-trans.png",
  },
  {
    id: "catalog-documents",
    group: "documents",
    label: "เอกสารทั้งหมด",
    href: "/dashboard/documents",
    exact: true,
    description: "รายการงานเอกสาร แบบฟอร์ม และงานวิชาการทั้งหมด",
    hub: true,
    sidebar: true,
    catalog: false,
    icon: "/icons/3d-clay/clipboard-trans.png",
  },

  // ─── ห้องเรียน ───
  {
    id: "classroom",
    image: "/cards/hub_banner_classroom.png",
    group: "classroom",
    label: "ห้องเรียนของฉัน",
    mobileLabel: "ห้องเรียน",
    mobileOrder: 2,
    href: "/dashboard/classroom",
    legacyHrefs: ["/dashboard/rewards"],
    description: "รายชื่อ เช็คชื่อ ผังที่นั่ง อนุมัติใบลา และจอฉายห้องเรียน",
    sidebar: true,
    chrome: "focus",
    icon: "/icons/3d-clay/lion-trans.png",
    tags: ["รายชื่อ", "เช็คชื่อ", "ใบลา", "ผังที่นั่ง"],
  },
  {
    // SYSTEM-9: หน้าทำงานเอกสาร (Mode A) ใต้ห้องเรียน — มี sidebar ต่างจากหน้าห้องเรียน (focus)
    id: "classroom-daily",
    group: "classroom",
    label: "บันทึกประจำวัน",
    href: "/dashboard/classroom/daily",
    description: "เช็คเข้าแถว เข้าเรียน ดื่มนม กินข้าว แปรงฟัน และกิจกรรมของห้อง แล้วครูยืนยันผล",
    sidebar: false,
    chrome: "shell",
    icon: "/icons/3d-clay/lion-trans.png",
    tags: ["เช็คชื่อ", "กิจวัตร", "ดื่มนม", "แปรงฟัน"],
  },
  {
    // 2026-11-26: ตารางสอน (วัน × คาบ) — ข้อมูลต่อบัญชี ใช้ในหน้าวันนี้และหน้าภาระงาน
    id: "timetable",
    group: "classroom",
    label: "ตารางสอน",
    href: "/dashboard/timetable",
    description: "จัดตารางสอนรายสัปดาห์ พิมพ์ A4 คัดลอก/วางกับ Excel และบอกคาบที่ต้องสอนในหน้าวันนี้",
    sidebar: true,
    chrome: "shell",
    icon: "/icons/3d-clay/school-trans.png",
    tags: ["ตารางสอน", "คาบเรียน", "ตารางเรียน", "timetable"],
  },
  {
    id: "teacher-links",
    icon: "/icons/3d-clay/school-trans.png",
    group: "classroom",
    label: "ลิงก์ห้องเรียน",
    href: "/dashboard/tools/teacher-links",
    description: "หน้ารวมลิงก์บทเรียน ใบงาน และช่องทางติดต่อ สำหรับแชร์ให้นักเรียนและผู้ปกครอง",
    chrome: "tool-shell",
    image: "/cards/card_bg_teacher_links.png",
    tags: ["รวมลิงก์", "Linktree", "ผู้ปกครอง"],
  },

  // ─── สอนหน้าชั้น ───
  {
    id: "racing",
    group: "teach",
    playModes: ["dual-screen", "projector"],
    section: "เกมสด",
    label: "แข่งรถตอบคำถาม",
    href: "/dashboard/tools/racing",
    description: "เกมแข่งรถตอบคำถาม จอฉายครู + มือถือนักเรียน",
    chrome: "focus",
    image: "/cards/card_bg_thunder_racing.png",
    tags: ["แข่งรถ", "Thunder Racing", "ควิซสด", "แยกจอ"],
  },
  {
    id: "tug-of-war",
    group: "teach",
    playModes: ["dual-screen", "touch"],
    section: "เกมสด",
    label: "ชักเย่อตอบคำถาม",
    href: "/dashboard/tools/tug-of-war",
    description: "เกมชักเย่อ 2 ทีม จอฉายครู + มือถือนักเรียน",
    chrome: "focus",
    image: "/cards/card_bg_tug_of_war.png",
    tags: ["ชักเย่อ", "Tug of war", "2 ทีม", "แยกจอ"],
  },
  {
    id: "live-quiz",
    group: "teach",
    playModes: ["dual-screen"],
    section: "เกมสด",
    label: "ควิซสด 4 สี",
    href: "/dashboard/live-quiz",
    legacyHrefs: ["/dashboard/tools/live-quiz"],
    description: "ตอบคำถามสดบนมือถือ ปุ่ม ▲ ◆ ● ■ พร้อมโพเดียมบนจอฉาย",
    chrome: "immersive",
    support: "pending",
    image: "/cards/card_bg_live_quiz.png",
    tags: ["ควิซสด", "Puffy Quiz", "Kahoot", "4 สี"],
  },
  {
    id: "randomizer-suite",
    icon: "/icons/3d-clay/wheel-trans.png",
    group: "teach",
    playModes: ["touch", "projector"],
    section: "เครื่องมือหน้าชั้น",
    label: "เครื่องมือสุ่ม",
    href: "/dashboard/tools/wheel",
    legacyHrefs: [
      "/dashboard/tools/color-cards",
      "/dashboard/tools/gift-cards",
      "/dashboard/tools/keyword-spinner",
      "/dashboard/tools/letter-randomizer",
      "/dashboard/tools/lucky-wheel",
      "/dashboard/tools/crayon-wheel",
      "/dashboard/tools/gachapon",
    ],
    description: "วงล้อมหาสนุก สล็อตสุ่มคำ/ตัวอักษร การ์ดสี และกล่องรางวัล ในที่เดียว",
    sidebar: true,
    chrome: "focus",
    image: "/cards/card_bg_randomizer_suite.png",
    tags: ["วงล้อ", "สุ่มชื่อ", "สุ่มคำศัพท์", "ก-ฮ", "การ์ดสี", "กล่องของขวัญ"],
  },
  {
    id: "timer-suite",
    icon: "/icons/3d-clay/timer-trans.png",
    group: "teach",
    playModes: ["touch", "projector"],
    section: "เครื่องมือหน้าชั้น",
    label: "จับเวลา",
    href: "/dashboard/tools/timer",
    legacyHrefs: ["/dashboard/tools/time-bomb"],
    description: "จับเวลากิจกรรม พักเบรก และโหมดระเบิดเวลา",
    sidebar: true,
    chrome: "focus",
    image: "/cards/card_bg_timer_suite.png",
    tags: ["จับเวลา", "นับถอยหลัง", "ระเบิดเวลา"],
  },
  {
    id: "scoreboard-suite",
    icon: "/icons/3d-clay/trophy-trans.png",
    group: "teach",
    playModes: ["touch", "projector"],
    section: "เครื่องมือหน้าชั้น",
    label: "คะแนนทีม",
    href: "/dashboard/tools/scoreboard",
    legacyHrefs: ["/dashboard/tools/ranking"],
    description: "กระดานคะแนน 2-6 ทีม และโพเดียมจัดอันดับ",
    sidebar: true,
    chrome: "focus",
    image: "/cards/card_bg_scoreboard.png",
    tags: ["คะแนนทีม", "โพเดียม", "จัดอันดับ"],
  },
  {
    id: "group-maker",
    group: "teach",
    playModes: ["projector"],
    section: "เครื่องมือหน้าชั้น",
    label: "สุ่มแบ่งกลุ่ม",
    href: "/dashboard/tools/group-maker",
    description: "แบ่งกลุ่ม 2-8 ทีมจากรายชื่อห้องหรือวางจาก Excel",
    chrome: "focus",
    image: "/cards/card_bg_group_maker.png",
    tags: ["แบ่งกลุ่ม", "จัดทีม", "Excel"],
  },
  {
    id: "noise-meter",
    icon: "/icons/3d-clay/noise-meter-trans.png",
    group: "teach",
    playModes: ["projector"],
    section: "เครื่องมือหน้าชั้น",
    label: "วัดระดับเสียง",
    href: "/dashboard/tools/noise-meter",
    description: "วัดเสียงในห้องผ่านไมโครโฟน ช่วยคุมระดับเสียง",
    chrome: "focus",
    image: "/cards/card_bg_noise_meter.png",
    tags: ["คุมเสียง", "เดซิเบล", "ไมโครโฟน"],
  },

  // ─── แผนและสื่อ ───
  {
    id: "lesson-plan",
    image: "/cards/card_bg_lesson_plan_ai.png",
    group: "plan",
    label: "แผนการสอน",
    mobileLabel: "แผน",
    mobileOrder: 3,
    href: "/dashboard/ai-lesson-plan",
    description: "เขียนแผนการจัดการเรียนรู้ บันทึกหลังสอน และส่งออกเอกสาร",
    sidebar: true,
    icon: "/icons/3d-clay/book-trans.png",
    tags: ["แผนการสอน", "บันทึกหลังสอน", "วPA"],
  },
  {
    id: "worksheet",
    image: "/cards/card_bg_ai_worksheet.png",
    group: "plan",
    label: "ข้อสอบและใบงาน",
    href: "/dashboard/ai-worksheet",
    description: "สร้างข้อสอบและใบงาน แล้วส่งลิงก์ให้นักเรียนทำออนไลน์",
    sidebar: true,
    icon: "/icons/3d-clay/clipboard-trans.png",
    tags: ["ข้อสอบ", "ใบงาน", "แบบทดสอบ"],
  },
  {
    id: "answer-sheet",
    icon: "/icons/3d-clay/clipboard-trans.png",
    group: "plan",
    label: "กระดาษคำตอบ",
    href: "/dashboard/tools/answer-sheet",
    description: "สร้างกระดาษคำตอบ A4 (2 ฉบับต่อแผ่น) พร้อมพิมพ์",
    sidebar: true,
    chrome: "tool-shell",
    image: "/cards/card_bg_answer_sheet.png",
    tags: ["กระดาษคำตอบ", "ปรนัย", "พิมพ์ A4"],
  },
  {
    id: "lesson-plan-prompt",
    group: "plan",
    label: "คลังคำสั่งแผนการสอน",
    href: "/dashboard/tools/lesson-plan-prompt",
    description: "คลังคำสั่งสำหรับเครื่องมือภายนอก",
    hiddenReason: "ไม่ใช่งานหลักของครู (คำสั่งสำหรับ AI ภายนอก) — เปิดได้จากหน้าแผนการสอน",
    catalog: false,
    chrome: "tool-shell",
  },

  // ─── งานและคะแนน ───
  {
    id: "assignments",
    hasAccessScreen: true,
    image: "/cards/card_bg_assignments_main.png",
    group: "grading",
    label: "งานมอบหมาย",
    href: "/dashboard/assignments",
    description: "มอบหมายงานและการบ้าน ติดตามการส่ง",
    sidebar: true,
    icon: "/icons/3d-clay/book-trans.png",
    tags: ["การบ้าน", "งานมอบหมาย", "ส่งงาน"],
  },
  {
    id: "gradebook",
    image: "/cards/card_bg_gradebook_sync.png",
    group: "grading",
    label: "สมุดคะแนน ปพ.5",
    mobileLabel: "คะแนน",
    mobileOrder: 4,
    href: "/dashboard/gradebook",
    description: "บันทึกคะแนน ตัดเกรด และพิมพ์ ปพ.5",
    sidebar: true,
    icon: "/icons/3d-clay/grad-cap-trans.png",
    tags: ["คะแนน", "ปพ.5", "ตัดเกรด"],
  },
  {
    id: "exam-grading",
    icon: "/icons/3d-clay/grad-cap-trans.png",
    group: "grading",
    label: "ตรวจข้อสอบ",
    href: "/dashboard/tools/exam-grading",
    description: "ตั้งเฉลยและตรวจกระดาษคำตอบแบบฝน",
    sidebar: true,
    chrome: "tool-shell",
    support: "pending",
    image: "/cards/card_bg_exam_grading.png",
    tags: ["ตรวจข้อสอบ", "OMR", "สแกน"],
  },
  {
    id: "item-analysis",
    icon: "/icons/3d-clay/exam-analysis-trans.png",
    group: "grading",
    label: "วิเคราะห์ข้อสอบ",
    href: "/dashboard/tools/item-analysis",
    description: "ค่าความยาก (p) และอำนาจจำแนก (r) รายข้อ",
    sidebar: true,
    chrome: "tool-shell",
    image: "/cards/card_bg_item_analysis.png",
    tags: ["วิเคราะห์ข้อสอบ", "ค่า p", "ค่า r"],
  },

  // ─── เอกสารและรายงาน ───
  {
    id: "reports",
    group: "documents",
    label: "รายงานการมาเรียน",
    href: "/dashboard/reports",
    description: "สรุปการมาเรียนรายห้องและส่งออก",
    sidebar: true,
    icon: "/icons/3d-clay/chart-trans.png",
    tags: ["รายงาน", "การมาเรียน", "สถิติ"],
  },
  {
    id: "student-letter",
    icon: "/icons/3d-clay/clipboard-trans.png",
    group: "documents",
    label: "หนังสือลาและขออนุญาต",
    href: "/dashboard/tools/student-letter",
    description: "แบบฟอร์มหนังสือลาป่วย ลากิจ และขออนุญาต พร้อมลายเซ็นและพิมพ์",
    sidebar: true,
    chrome: "tool-shell",
    image: "/cards/card_bg_student_letter.png",
    tags: ["หนังสือลา", "ลาป่วย", "ลากิจ", "เอกสารราชการ"],
  },
  {
    id: "page-number",
    icon: "/icons/3d-clay/book-trans.png",
    group: "documents",
    label: "เลขหน้าเอกสาร Word",
    href: "/dashboard/tools/page-number",
    description: "ใส่เลขหน้า ก ข ค / 1 2 3 แยก Section ในไฟล์ Word",
    sidebar: true,
    chrome: "tool-shell",
    image: "/cards/card_bg_page_number.png",
    tags: ["เลขหน้า", "Word", "ทำผลงาน"],
  },
  {
    id: "edurtap",
    icon: "/icons/3d-clay/chart-trans.png",
    group: "documents",
    label: "วิเคราะห์เครื่องมือวิจัย",
    href: "/dashboard/tools/research-analysis",
    legacyHrefs: ["/dashboard/tools/edurtap"], // ลิงก์เดิม (redirect มาหน้าใหม่)
    description: "IOC, ปรนัย KR-20, อัตนัย, แบบสอบถาม และคู่มือ สำหรับวิจัยในชั้นเรียน",
    sidebar: true,
    chrome: "tool-shell",
    image: "/cards/card_bg_ioc.png",
    tags: ["IOC", "KR-20", "Cronbach Alpha", "ความยาก", "อำนาจจำแนก", "วิจัย"],
  },
  {
    // 2026-11-26: ภาระงานครู 4 ด้าน (แนว ว9/2564 PA) — ชั่วโมงสอนคิดจากตารางสอน
    id: "workload",
    group: "documents",
    label: "ภาระงานครู",
    href: "/dashboard/workload",
    description: "คำนวณชั่วโมงการปฏิบัติงานต่อสัปดาห์ 4 ด้าน (PA) จากตารางสอน + งานอื่น พิมพ์สรุป A4",
    sidebar: true,
    chrome: "shell",
    icon: "/icons/3d-clay/chart-trans.png",
    tags: ["ภาระงาน", "PA", "วPA", "ชั่วโมงสอน", "ว9/2564"],
  },
  {
    id: "ioc-calculator",
    icon: "/icons/3d-clay/calculator-trans.png",
    group: "documents",
    label: "คำนวณ IOC",
    href: "/dashboard/tools/ioc-calculator",
    description: "ดัชนีความสอดคล้องข้อสอบกับวัตถุประสงค์จากผู้เชี่ยวชาญ",
    chrome: "tool-shell",
    image: "/cards/card_bg_ioc.png",
    tags: ["IOC", "ผู้เชี่ยวชาญ", "วPA"],
  },
  {
    id: "bmi-calculator",
    icon: "/icons/3d-clay/health-bmi-trans.png",
    group: "documents",
    label: "บันทึกน้ำหนัก-ส่วนสูง",
    href: "/dashboard/tools/bmi-calculator",
    description: "บันทึกน้ำหนักและส่วนสูงนักเรียน",
    chrome: "tool-shell",
    support: "pending",
    image: "/cards/card_bg_bmi.png",
    tags: ["BMI", "น้ำหนัก", "ส่วนสูง"],
  },

  // ─── บัญชี ───
  {
    id: "profile",
    group: "account",
    label: "โปรไฟล์และลายเซ็น",
    href: "/dashboard/profile",
    description: "ข้อมูลครู โรงเรียน และลายเซ็นสำหรับเอกสาร",
    sidebar: true,
    icon: "/icons/3d-clay/school-trans.png",
    tags: ["โปรไฟล์", "ลายเซ็น"],
  },
  {
    id: "plans",
    group: "account",
    label: "แพ็กเกจและสิทธิ์",
    href: "/dashboard/features",
    description: "ดูแพ็กเกจ สิทธิ์ใช้งาน และชำระเงิน",
    sidebar: true,
    icon: "/icons/3d-clay/trophy-trans.png",
    tags: ["แพ็กเกจ", "PRO", "ชำระเงิน"],
  },
  {
    id: "school-admin",
    group: "account",
    label: "ศูนย์ผู้บริหารโรงเรียน",
    href: "/dashboard/school-admin",
    description: "ภาพรวมครูและสมุดคะแนนระดับโรงเรียน",
    hiddenReason: "บทบาทผู้บริหารลงทะเบียนเองในเครื่อง (localStorage) ระบบยังไม่ตรวจยืนยันสิทธิ์ — ไม่แสดงเป็นเมนูผู้ดูแล; เปิดได้จากหน้าโปรไฟล์",
    catalog: false,
  },

  // ─── ผู้ดูแล (เฉพาะสิทธิ์ที่ server ตรวจแล้ว) ───
  {
    id: "admin-payments",
    group: "admin",
    label: "ตรวจการชำระเงิน",
    href: "/dashboard/admin/payments",
    legacyHrefs: ["/dashboard/admin"],
    description: "รายการชำระเงินและการเปิดสิทธิ์",
    sidebar: true,
    catalog: false,
    audience: "platform-admin",
  },
  {
    id: "admin-codes",
    group: "admin",
    label: "รหัสสิทธิ์ใช้งาน",
    href: "/dashboard/admin/codes",
    description: "ออกและตรวจรหัสสิทธิ์",
    sidebar: true,
    catalog: false,
    audience: "platform-admin",
  },
  {
    id: "admin-research",
    group: "admin",
    label: "สถิติวิจัย",
    href: "/dashboard/admin/research",
    description: "สถิติการใช้งานของครูที่ยินยอม สำหรับโครงงาน + ส่งออก CSV",
    sidebar: true,
    catalog: false,
    audience: "platform-admin",
  },
];

// ─── view ของแคตตาล็อก (URL เดิม → กลุ่มที่เปิด) ───
export type CatalogViewId = "all" | "games" | "documents";

export interface CatalogView {
  id: CatalogViewId;
  href: string;
  title: string;
  description: string;
  groups: NavGroupId[];
}

export const CATALOG_VIEWS: CatalogView[] = [
  {
    id: "all",
    href: "/dashboard/tools",
    title: "เมนูทั้งหมด",
    description: "ทุกงานและเครื่องมือของ Class+ จัดตามงานครู",
    groups: ["classroom", "teach", "plan", "grading", "documents", "account"],
  },
  {
    id: "games",
    href: "/dashboard/games",
    title: "เกมและกิจกรรมหน้าชั้น",
    description: "เกมสดและเครื่องมือฉายหน้าห้อง",
    groups: ["teach"],
  },
  {
    id: "documents",
    href: "/dashboard/documents",
    title: "เอกสาร แบบฟอร์ม และงานวิชาการ",
    description: "สื่อที่พิมพ์ได้ งานคะแนน และเอกสารรายงาน",
    groups: ["plan", "grading", "documents"],
  },
];

// ─── ตัวช่วยอ่าน registry ───
export interface NavVisibility {
  /** true เฉพาะเมื่อ server ตรวจอีเมลกับรายชื่อผู้ดูแลแล้ว — ห้ามคำนวณจากฝั่ง client */
  platformAdmin: boolean;
}

export const TEACHER_VISIBILITY: NavVisibility = { platformAdmin: false };

export function isItemVisible(item: NavItem, visibility: NavVisibility): boolean {
  if (item.audience === "platform-admin") return visibility.platformAdmin;
  return true;
}

function matchLength(pathname: string, target: string, exact: boolean): number {
  if (pathname === target) return target.length + 1; // ตรงตัวชนะ prefix ที่ยาวเท่ากัน
  if (exact) return -1;
  return pathname.startsWith(target + "/") ? target.length : -1;
}

/** รายการที่ตรงกับ pathname ที่สุด (prefix ตามขอบ segment, ยาวสุดชนะ) — legacy href นับเป็นรายการเดียวกัน */
export function resolveActiveItem(pathname: string, items: NavItem[] = NAV_ITEMS): NavItem | null {
  const path = normalizePath(pathname);
  let best: NavItem | null = null;
  let bestLen = -1;
  for (const item of items) {
    const targets = [item.href, ...(item.legacyHrefs ?? [])];
    for (const target of targets) {
      const len = matchLength(path, target, Boolean(item.exact) && target === item.href);
      if (len > bestLen) {
        best = item;
        bestLen = len;
      }
    }
  }
  return best;
}

export function normalizePath(pathname: string): string {
  const noQuery = pathname.split(/[?#]/)[0] || "/";
  return noQuery.length > 1 ? noQuery.replace(/\/+$/, "") : noQuery;
}

/** กฎ chrome ของ DashboardShell จาก route metadata ของแต่ละรายการ (ไม่เหมารวม /dashboard/tools/*)
 *  route ที่ไม่มีใน registry = shell (มีทางนำทางกลับเสมอ) */
export function resolveRouteChrome(pathname: string): RouteChrome {
  const item = resolveActiveItem(pathname);
  return item?.chrome ?? "shell";
}

/** รายการตาม id (หน้าแรกใช้ชื่อ/ปลายทางจาก registry) — id ไม่มีจริง = โยน error ตอน render/test */
export function getNavItem(id: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`unknown nav item ${id}`);
  return item;
}

export function getGroup(id: NavGroupId): NavGroup {
  const group = NAV_GROUPS.find((g) => g.id === id);
  if (!group) throw new Error(`unknown nav group ${id}`);
  return group;
}

export function getSidebarSections(visibility: NavVisibility) {
  return NAV_GROUPS.map((group) => ({
    group,
    items: NAV_ITEMS.filter((i) => i.group === group.id && i.sidebar && !i.hiddenReason && isItemVisible(i, visibility)),
  })).filter((s) => s.items.length > 0);
}

export function getMobileItems(visibility: NavVisibility = TEACHER_VISIBILITY): NavItem[] {
  return NAV_ITEMS.filter((i) => i.mobileOrder && isItemVisible(i, visibility)).sort(
    (a, b) => (a.mobileOrder ?? 0) - (b.mobileOrder ?? 0)
  );
}

export function getCatalogItems(groups?: NavGroupId[], visibility: NavVisibility = TEACHER_VISIBILITY): NavItem[] {
  return NAV_ITEMS.filter(
    (i) =>
      i.catalog !== false &&
      !i.hiddenReason &&
      !i.hub &&
      isItemVisible(i, visibility) &&
      (!groups || groups.includes(i.group))
  );
}

export function getCatalogView(id: CatalogViewId): CatalogView {
  return CATALOG_VIEWS.find((v) => v.id === id) ?? CATALOG_VIEWS[0];
}

/** query เดิมของ /dashboard/tools: ?cat=|?tab= games/activities/documents/forms และใหม่ ?group=<NavGroupId> */
export function resolveCatalogQuery(
  base: CatalogViewId,
  params: { get(name: string): string | null }
): { view: CatalogViewId; group: NavGroupId | null } {
  const cat = params.get("cat") || params.get("tab");
  let view = base;
  if (cat === "games" || cat === "activities") view = "games";
  else if (cat === "documents" || cat === "forms") view = "documents";
  const groupParam = params.get("group");
  const viewGroups = getCatalogView(view).groups;
  const group = viewGroups.find((g) => g === groupParam) ?? null;
  return { view, group };
}

export function matchesSearch(item: NavItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [item.label, item.description, getGroup(item.group).label, item.section ?? "", ...(item.tags ?? [])].some((t) =>
    t.toLowerCase().includes(q)
  );
}
