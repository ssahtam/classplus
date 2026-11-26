// 📌 หน้าที่: บันทึก mapping ของรายการเมนูเดิมทุกตัว (ก่อน SYSTEM-3/B2) → รายการใน registry
// ใช้ใน test เพื่อพิสูจน์ว่าไม่มีรายการเดิมหาย: ทุกตัวต้อง คงไว้ / รวม / ย้าย / ซ่อน พร้อมเหตุผล

export type LegacySource =
  | "sidebar-core" // เมนูหลัก 6 รายการของ sidebar เดิม
  | "sidebar-quick" // เครื่องมือด่วน 5 รายการของ sidebar เดิม
  | "sidebar-links" // ลิงก์ hub/ฟีเจอร์/โปรไฟล์ใน sidebar เดิม
  | "mobile" // bottom nav เดิม 5 ปุ่ม
  | "tools-data" // GAME_TOOLS + DOCUMENT_TOOLS ที่ hub tools/games/documents ใช้
  | "tool-directory" // ToolDirectory.tsx (ไม่ถูก mount ที่ใด — ตรวจด้วย grep)
  | "route-only"; // page ที่มีจริงแต่ไม่มีทางเข้าเมนูเดิม

export type LegacyDecision = "keep" | "merge" | "move" | "hide";

export interface LegacyEntry {
  source: LegacySource;
  label: string;
  href: string;
  decision: LegacyDecision;
  /** id ใน NAV_ITEMS ที่รับช่วง */
  target: string;
  reason: string;
}

const RENAME = "คงปลายทางเดิม ชื่อเปลี่ยนเป็นงานครู";

export const LEGACY_NAV_MAPPING: LegacyEntry[] = [
  // ─── sidebar เดิม: เมนูหลัก ───
  { source: "sidebar-core", label: "แดชบอร์ด", href: "/dashboard", decision: "keep", target: "today", reason: `${RENAME} (วันนี้)` },
  { source: "sidebar-core", label: "ห้องเรียนของฉัน", href: "/dashboard/classroom", decision: "keep", target: "classroom", reason: "คงเดิม" },
  { source: "sidebar-core", label: "เกม & กิจกรรมห้องเรียน (11 เกม)", href: "/dashboard/games", decision: "merge", target: "catalog-games", reason: "เป็น view ของแคตตาล็อกกลาง; badge นับมือถูกแทนด้วยจำนวนจาก registry" },
  { source: "sidebar-core", label: "เอกสาร & แบบฟอร์ม (8 ฟอร์ม)", href: "/dashboard/documents", decision: "merge", target: "catalog-documents", reason: "เป็น view ของแคตตาล็อกกลาง; badge นับมือถูกแทนด้วยจำนวนจาก registry" },
  { source: "sidebar-core", label: "งานมอบหมาย & การบ้าน", href: "/dashboard/assignments", decision: "move", target: "assignments", reason: "ย้ายเข้ากลุ่มงานและคะแนน" },
  { source: "sidebar-core", label: "สมุดคะแนน & ปพ.5", href: "/dashboard/gradebook", decision: "move", target: "gradebook", reason: "ย้ายเข้ากลุ่มงานและคะแนน" },
  // ─── sidebar เดิม: เครื่องมือด่วน ───
  { source: "sidebar-quick", label: "AI แผนการสอน", href: "/dashboard/ai-lesson-plan", decision: "move", target: "lesson-plan", reason: "ชื่อไม่ใช้เทคโนโลยีเป็นหมวด; อยู่กลุ่มแผนและสื่อ" },
  { source: "sidebar-quick", label: "สร้างข้อสอบ AI", href: "/dashboard/ai-worksheet", decision: "move", target: "worksheet", reason: "ชื่อไม่ใช้เทคโนโลยีเป็นหมวด; อยู่กลุ่มแผนและสื่อ" },
  { source: "sidebar-quick", label: "เครื่องมือสุ่ม 5-in-1", href: "/dashboard/tools/wheel", decision: "merge", target: "randomizer-suite", reason: "หนึ่งรายการต่อ suite" },
  { source: "sidebar-quick", label: "จับเวลา & ระเบิดเวลา", href: "/dashboard/tools/timer", decision: "merge", target: "timer-suite", reason: "หนึ่งรายการต่อ suite" },
  { source: "sidebar-quick", label: "หนังสือลา & ขออนุญาต", href: "/dashboard/tools/student-letter", decision: "move", target: "student-letter", reason: "ย้ายเข้ากลุ่มเอกสารและรายงาน" },
  // ─── sidebar เดิม: ลิงก์อื่น ───
  { source: "sidebar-links", label: "ศูนย์รวม (เครื่องมือครู)", href: "/dashboard/tools", decision: "keep", target: "catalog-all", reason: `${RENAME} (เมนูทั้งหมด)` },
  { source: "sidebar-links", label: "🎮 คลังเกมห้องเรียน (11 เกม)", href: "/dashboard/games", decision: "merge", target: "catalog-games", reason: "ลิงก์ซ้ำกับเมนูหลักเดิม รวมเป็นรายการเดียว" },
  { source: "sidebar-links", label: "📄 คลังเอกสาร & ฟอร์ม (8 ฟอร์ม)", href: "/dashboard/documents", decision: "merge", target: "catalog-documents", reason: "ลิงก์ซ้ำกับเมนูหลักเดิม รวมเป็นรายการเดียว" },
  { source: "sidebar-links", label: "ฟีเจอร์พรีเมียม (30)", href: "/dashboard/features", decision: "move", target: "plans", reason: "ย้ายเข้ากลุ่มบัญชี; ตัดตัวเลขคงที่ 30" },
  { source: "sidebar-links", label: "ชิปโปรไฟล์ครู", href: "/dashboard/profile", decision: "keep", target: "profile", reason: "ชิปเดิมคงอยู่ และมีรายการในกลุ่มบัญชี" },
  // ─── bottom nav เดิม ───
  { source: "mobile", label: "แดชบอร์ด", href: "/dashboard", decision: "keep", target: "today", reason: `${RENAME} (วันนี้)` },
  { source: "mobile", label: "ห้องเรียน", href: "/dashboard/classroom", decision: "keep", target: "classroom", reason: "คงเดิม" },
  { source: "mobile", label: "การบ้าน", href: "/dashboard/assignments", decision: "move", target: "assignments", reason: "ปุ่มที่ 3 เป็น แผน ตามแผน B2; งานมอบหมายยังอยู่ใน sidebar และเมนูทั้งหมด" },
  { source: "mobile", label: "ปพ.5", href: "/dashboard/gradebook", decision: "keep", target: "gradebook", reason: "ป้ายมือถือเป็น คะแนน" },
  { source: "mobile", label: "เครื่องมือ", href: "/dashboard/tools", decision: "keep", target: "catalog-all", reason: "ป้ายมือถือเป็น เมนูทั้งหมด" },
  // ─── tools-data (hub เดิม 3 หน้า) ───
  { source: "tools-data", label: "Thunder Racing", href: "/dashboard/tools/racing", decision: "keep", target: "racing", reason: "สอนหน้าชั้น › เกมสด" },
  { source: "tools-data", label: "Tug-of-War", href: "/dashboard/tools/tug-of-war", decision: "keep", target: "tug-of-war", reason: "สอนหน้าชั้น › เกมสด" },
  { source: "tools-data", label: "Live Arena", href: "/dashboard/live-quiz", decision: "keep", target: "live-quiz", reason: "สอนหน้าชั้น › เกมสด" },
  { source: "tools-data", label: "หมุนวงล้อ v.2 (3D)", href: "/dashboard/tools/lucky-wheel", decision: "merge", target: "randomizer-suite", reason: "รวมเป็นวงล้อมหาสนุกเดียว (PHASE-G1)" },
  { source: "tools-data", label: "หมุนวงล้อ v.1 & ศูนย์เครื่องมือสุ่ม", href: "/dashboard/tools/wheel", decision: "merge", target: "randomizer-suite", reason: "หนึ่งรายการต่อ suite" },
  { source: "tools-data", label: "วงล้อสีเทียน", href: "/dashboard/tools/crayon-wheel", decision: "merge", target: "randomizer-suite", reason: "รวมเป็นวงล้อมหาสนุกเดียว (ชุดภารกิจสนุกย้ายไปเป็นชุดรายการ) PHASE-G1" },
  { source: "tools-data", label: "ตู้กาชาปอง", href: "/dashboard/tools/gachapon", decision: "merge", target: "randomizer-suite", reason: "รวมเป็นกล่องรางวัล (ตู้กาชาปองใหม่ใช้รายชื่อจริง) PHASE-G3" },
  { source: "tools-data", label: "จับเวลา & ระเบิดเวลา", href: "/dashboard/tools/timer", decision: "merge", target: "timer-suite", reason: "หนึ่งรายการต่อ suite" },
  { source: "tools-data", label: "สุ่มแบ่งกลุ่ม", href: "/dashboard/tools/group-maker", decision: "keep", target: "group-maker", reason: "สอนหน้าชั้น › เครื่องมือหน้าชั้น" },
  { source: "tools-data", label: "กระดานคะแนนทีม & โพเดียม", href: "/dashboard/tools/scoreboard", decision: "merge", target: "scoreboard-suite", reason: "หนึ่งรายการต่อ suite" },
  { source: "tools-data", label: "วัดระดับเสียง", href: "/dashboard/tools/noise-meter", decision: "keep", target: "noise-meter", reason: "สอนหน้าชั้น › เครื่องมือหน้าชั้น" },
  { source: "tools-data", label: "หนังสือลาและขออนุญาต", href: "/dashboard/tools/student-letter", decision: "move", target: "student-letter", reason: "เอกสารและรายงาน" },
  { source: "tools-data", label: "กระดาษคำตอบ A4", href: "/dashboard/tools/answer-sheet", decision: "move", target: "answer-sheet", reason: "แผนและสื่อ (สื่อที่พิมพ์ให้นักเรียน)" },
  { source: "tools-data", label: "จัดเลขหน้าเอกสาร Word", href: "/dashboard/tools/page-number", decision: "keep", target: "page-number", reason: "เอกสารและรายงาน" },
  { source: "tools-data", label: "ชุดวิเคราะห์เครื่องมือวิจัย", href: "/dashboard/tools/edurtap", decision: "keep", target: "edurtap", reason: "เอกสารและรายงาน; ตัดคำโฆษณา MSU 100% Clone ออกจากชื่อเมนู" },
  { source: "tools-data", label: "IOC", href: "/dashboard/tools/ioc-calculator", decision: "keep", target: "ioc-calculator", reason: "เอกสารและรายงาน (แคตตาล็อก)" },
  { source: "tools-data", label: "วิเคราะห์ข้อสอบ (p, r)", href: "/dashboard/tools/item-analysis", decision: "move", target: "item-analysis", reason: "งานและคะแนน" },
  { source: "tools-data", label: "สแกนตรวจคะแนนข้อสอบ", href: "/dashboard/tools/exam-grading", decision: "move", target: "exam-grading", reason: "งานและคะแนน; ป้ายอยู่ระหว่างตรวจสอบ (OMR ยังค้าง)" },
  { source: "tools-data", label: "รวมลิงก์ห้องเรียน", href: "/dashboard/tools/teacher-links", decision: "move", target: "teacher-links", reason: "ห้องเรียน (ลิงก์ที่แชร์ให้นักเรียน/ผู้ปกครอง)" },
  { source: "tools-data", label: "BMI & ภาวะโภชนาการ", href: "/dashboard/tools/bmi-calculator", decision: "keep", target: "bmi-calculator", reason: "เอกสารและรายงาน; ชื่อเป็นการบันทึก ไม่แปลผลสุขภาพ (BMI ยังค้าง)" },
  // ─── ToolDirectory.tsx (ลบแล้วใน CLEAN-0: ไม่ถูก mount) ───
  { source: "tool-directory", label: "งานมอบหมาย/ส่งงาน/ตรวจงาน (3 การ์ด)", href: "/dashboard/assignments", decision: "merge", target: "assignments", reason: "3 การ์ดชี้ URL เดียวกัน รวมเป็นรายการเดียว" },
  { source: "tool-directory", label: "สมุดคะแนน/ปพ.5 (2 การ์ด)", href: "/dashboard/gradebook", decision: "merge", target: "gradebook", reason: "2 การ์ดชี้ URL เดียวกัน" },
  { source: "tool-directory", label: "AI แผนการสอน", href: "/dashboard/ai-lesson-plan", decision: "move", target: "lesson-plan", reason: "แผนและสื่อ" },
  { source: "tool-directory", label: "AI ใบงาน", href: "/dashboard/ai-worksheet", decision: "move", target: "worksheet", reason: "แผนและสื่อ" },
  { source: "tool-directory", label: "Prompt แผนการสอน", href: "/dashboard/tools/lesson-plan-prompt", decision: "hide", target: "lesson-plan-prompt", reason: "ไม่ใช่งานหลักของครู — เปิดได้จากหน้าแผนการสอน" },
  { source: "tool-directory", label: "ห้องเรียน", href: "/dashboard/classroom", decision: "keep", target: "classroom", reason: "คงเดิม" },
  { source: "tool-directory", label: "ผู้บริหารโรงเรียน", href: "/dashboard/school-admin", decision: "hide", target: "school-admin", reason: "สิทธิ์ยังไม่ถูกตรวจยืนยันโดยระบบ — เปิดได้จากหน้าโปรไฟล์" },
  { source: "tool-directory", label: "รายงาน", href: "/dashboard/reports", decision: "move", target: "reports", reason: "เอกสารและรายงาน (เดิมไม่มีใน sidebar)" },
  // ─── route ที่ไม่มีทางเข้าเมนูเดิม ───
  { source: "route-only", label: "สุ่มการ์ดสี", href: "/dashboard/tools/color-cards", decision: "merge", target: "randomizer-suite", reason: "legacy URL ของ RandomizerSuite (initialMode=color) ยังเปิดได้" },
  { source: "route-only", label: "สุ่มกล่องของขวัญ", href: "/dashboard/tools/gift-cards", decision: "merge", target: "randomizer-suite", reason: "legacy URL ของ RandomizerSuite (initialMode=gift)" },
  { source: "route-only", label: "สุ่มคำศัพท์", href: "/dashboard/tools/keyword-spinner", decision: "merge", target: "randomizer-suite", reason: "legacy URL ของ RandomizerSuite (initialMode=keyword)" },
  { source: "route-only", label: "สุ่มตัวอักษร", href: "/dashboard/tools/letter-randomizer", decision: "merge", target: "randomizer-suite", reason: "legacy URL ของ RandomizerSuite (initialMode=letter)" },
  { source: "route-only", label: "ระเบิดเวลา", href: "/dashboard/tools/time-bomb", decision: "merge", target: "timer-suite", reason: "legacy URL ของ TimerSuite (initialSuiteMode=bomb)" },
  { source: "route-only", label: "จัดอันดับคนเก่ง", href: "/dashboard/tools/ranking", decision: "merge", target: "scoreboard-suite", reason: "legacy URL ของ ScoreboardSuite (initialTab=podium)" },
  { source: "route-only", label: "รางวัล (redirect)", href: "/dashboard/rewards", decision: "merge", target: "classroom", reason: "redirect เดิมไป /dashboard/classroom" },
  { source: "route-only", label: "live-quiz ใต้ tools (redirect)", href: "/dashboard/tools/live-quiz", decision: "merge", target: "live-quiz", reason: "redirect เดิมไป /dashboard/live-quiz" },
  { source: "route-only", label: "แอดมิน (redirect)", href: "/dashboard/admin", decision: "merge", target: "admin-payments", reason: "redirect เดิมไป /dashboard/admin/payments; เมนูเฉพาะผู้ดูแลที่ server ยืนยัน" },
  { source: "route-only", label: "แอดมิน: ชำระเงิน", href: "/dashboard/admin/payments", decision: "keep", target: "admin-payments", reason: "เมนูเฉพาะผู้ดูแลที่ server ยืนยัน" },
  { source: "route-only", label: "แอดมิน: รหัสสิทธิ์", href: "/dashboard/admin/codes", decision: "keep", target: "admin-codes", reason: "เมนูเฉพาะผู้ดูแลที่ server ยืนยัน" },
  { source: "route-only", label: "แอดมิน: สถิติวิจัย", href: "/dashboard/admin/research", decision: "keep", target: "admin-research", reason: "สถิติวิจัยโครงงาน (2026-11-22) เมนูเฉพาะผู้ดูแลที่ server ยืนยัน" },
];

/** route นอก /dashboard ที่ไม่อยู่ใน registry โดยตั้งใจ (ไม่ใช่เมนูของครูใน DashboardShell) */
export const NON_DASHBOARD_ROUTES: Array<{ href: string; reason: string }> = [
  { href: "/leave", reason: "ฟอร์มสาธารณะของผู้ปกครอง ต้องเปิดจากลิงก์ที่มี ?classId= ของห้อง (ไม่มีจะตกไป demo-room-1) — ไม่ลิงก์เปล่าจากเมนู; ครูอนุมัติในห้องเรียน" },
  { href: "/showcase", reason: "หน้าสาธิตสาธารณะ ไม่ใช่งานครู" },
  { href: "/play", reason: "หน้านักเรียน (Mode B)" },
  { href: "/student", reason: "หน้านักเรียน" },
  { href: "/join", reason: "หน้านักเรียนเข้าห้อง" },
  { href: "/quiz/[id]", reason: "หน้านักเรียนทำข้อสอบ" },
  { href: "/link/[slug]", reason: "หน้าลิงก์สาธารณะของครู" },
];
