// 📌 หน้าที่: คลังชุดข้อสอบและระบบจัดเก็บสำหรับ Class+ Live Quiz Arena
// จัดการชุดคำถาม 4 สีเรขาคณิต (แดง ▲, น้ำเงิน ◆, เหลือง ●, เขียว ■)
// พร้อมชุดข้อสอบคุณภาพสูงสำเร็จรูป และระบบบันทึกแบบ Realtime

export type ArenaColor = "red" | "blue" | "yellow" | "green";
export type ArenaShape = "triangle" | "diamond" | "circle" | "square";

export interface LiveQuizChoice {
  key: "A" | "B" | "C" | "D";
  text: string;
  color: ArenaColor;
  shape: ArenaShape;
  symbol: string;
}

export const ARENA_CHOICE_PRESETS: LiveQuizChoice[] = [
  { key: "A", text: "", color: "red", shape: "triangle", symbol: "▲" },
  { key: "B", text: "", color: "blue", shape: "diamond", symbol: "◆" },
  { key: "C", text: "", color: "yellow", shape: "circle", symbol: "●" },
  { key: "D", text: "", color: "green", shape: "square", symbol: "■" },
];

export const ARENA_TRUE_FALSE_PRESETS: LiveQuizChoice[] = [
  { key: "A", text: "จริง (True)", color: "blue", shape: "diamond", symbol: "◆" },
  { key: "B", text: "เท็จ (False)", color: "red", shape: "triangle", symbol: "▲" },
];

/**
 * ⚡ ระบบคำนวณคะแนนตามสปีดความเร็วแบบ Official Dynamic Speed Algorithm:
 * - ตอบทันที (0s) = ได้เต็ม 1,000 แต้ม
 * - ตอบผ่านไปครึ่งหนึ่งของเวลา = ได้ 750 แต้ม
 * - ตอบที่วินาทีสุดท้ายก่อนหมดเวลา = ได้ 500 แต้ม (ขั้นต่ำถ้าตอบถูก)
 * - ตอบผิด = 0 แต้ม
 * สูตร: round( ( 1 - ( (responseTime / questionTime) / 2 ) ) * maxPoints )
 */
export function computeArenaSpeedScore(
  responseTimeMs: number,
  timeLimitSeconds: number,
  maxPoints = 1000
): number {
  const timeLimitMs = Math.max(1, timeLimitSeconds) * 1000;
  const ratio = Math.min(1, Math.max(0, responseTimeMs / timeLimitMs));
  return Math.round((1 - ratio / 2) * maxPoints);
}

/**
 * 🔥 ระบบคอมโบโบนัส (Answer Streak Bonus):
 * เมื่อนักเรียนตอบถูกติดต่อกันหลายข้อ:
 * - 2 ข้อติด: +100 แต้ม
 * - 3 ข้อติด: +200 แต้ม
 * - 4 ข้อติด: +300 แต้ม
 * - 5 ข้อติดขึ้นไป: +500 แต้ม
 */
export function computeArenaStreakBonus(streak: number): number {
  if (streak <= 1) return 0;
  if (streak === 2) return 100;
  if (streak === 3) return 200;
  if (streak === 4) return 300;
  return 500;
}

export const ARENA_COLOR_STYLES: Record<
  ArenaColor,
  {
    bg: string;
    border: string;
    hover: string;
    badgeBg: string;
    text: string;
    shadow: string;
    symbol: string;
  }
> = {
  red: {
    bg: "bg-red-600",
    border: "border-red-700",
    hover: "hover:bg-red-500 active:bg-red-700",
    badgeBg: "bg-red-800",
    text: "text-white",
    shadow: "shadow-red-900/30",
    symbol: "▲",
  },
  blue: {
    bg: "bg-blue-600",
    border: "border-blue-700",
    hover: "hover:bg-blue-500 active:bg-blue-700",
    badgeBg: "bg-blue-800",
    text: "text-white",
    shadow: "shadow-blue-900/30",
    symbol: "◆",
  },
  yellow: {
    bg: "bg-amber-500",
    border: "border-amber-600",
    hover: "hover:bg-amber-400 active:bg-amber-600",
    badgeBg: "bg-amber-700",
    text: "text-amber-950 font-black",
    shadow: "shadow-amber-900/30",
    symbol: "●",
  },
  green: {
    bg: "bg-emerald-600",
    border: "border-emerald-700",
    hover: "hover:bg-emerald-500 active:bg-emerald-700",
    badgeBg: "bg-emerald-800",
    text: "text-white",
    shadow: "shadow-emerald-900/30",
    symbol: "■",
  },
};

export interface LiveQuizQuestion {
  id: string;
  title: string;
  category: string;
  timeLimit: number; // วินาที
  options: LiveQuizChoice[];
  correctKey: "A" | "B" | "C" | "D";
  points: number; // ค่าพื้นฐาน 1000 แต้ม
  explanation?: string;
  mascot?: string;
  imageUrl?: string; // 📷 รูปภาพประกอบโจทย์ (กราฟ, สูตร, แผนภาพ, ภาพถ่าย)
  imageCaption?: string;
}

export interface EducationalDiagramPreset {
  id: string;
  name: string;
  category: string;
  icon: string;
  caption: string;
  svgDataUri: string;
}

export const SAMPLE_EDUCATIONAL_DIAGRAMS: EducationalDiagramPreset[] = [
  {
    id: "bar-chart",
    name: "แผนภูมิแท่งเปรียบเทียบข้อมูล (Bar Chart)",
    category: "คณิตศาสตร์ / สถิติ",
    icon: "📊",
    caption: "แผนภูมิแท่งแสดงปริมาณผลผลิตในแต่ละเดือน (ม.ค. - เม.ย.)",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%231e113a" rx="20"/>
      <text x="300" y="38" fill="%23facc15" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">แผนภูมิแท่งแสดงปริมาณผลผลิต (ตัน)</text>
      <line x1="70" y1="60" x2="70" y2="290" stroke="%23a78bfa" stroke-width="3"/>
      <line x1="70" y1="290" x2="560" y2="290" stroke="%23a78bfa" stroke-width="3"/>
      <line x1="70" y1="235" x2="560" y2="235" stroke="%234c1d95" stroke-dasharray="4"/>
      <line x1="70" y1="180" x2="560" y2="180" stroke="%234c1d95" stroke-dasharray="4"/>
      <line x1="70" y1="125" x2="560" y2="125" stroke="%234c1d95" stroke-dasharray="4"/>
      <text x="55" y="295" fill="%23cbd5e1" font-size="12" font-family="sans-serif" text-anchor="end">0</text>
      <text x="55" y="240" fill="%23cbd5e1" font-size="12" font-family="sans-serif" text-anchor="end">25</text>
      <text x="55" y="185" fill="%23cbd5e1" font-size="12" font-family="sans-serif" text-anchor="end">50</text>
      <text x="55" y="130" fill="%23cbd5e1" font-size="12" font-family="sans-serif" text-anchor="end">75</text>
      <text x="55" y="75" fill="%23cbd5e1" font-size="12" font-family="sans-serif" text-anchor="end">100</text>
      <rect x="110" y="170" width="65" height="120" fill="%23ef4444" rx="8"/>
      <text x="142" y="160" fill="%23ffffff" font-size="14" font-weight="bold" text-anchor="middle">55</text>
      <text x="142" y="315" fill="%23f1f5f9" font-size="14" font-family="sans-serif" text-anchor="middle">ม.ค.</text>
      <rect x="220" y="115" width="65" height="175" fill="%233b82f6" rx="8"/>
      <text x="252" y="105" fill="%23ffffff" font-size="14" font-weight="bold" text-anchor="middle">80</text>
      <text x="252" y="315" fill="%23f1f5f9" font-size="14" font-family="sans-serif" text-anchor="middle">ก.พ.</text>
      <rect x="330" y="200" width="65" height="90" fill="%23f59e0b" rx="8"/>
      <text x="362" y="190" fill="%23ffffff" font-size="14" font-weight="bold" text-anchor="middle">40</text>
      <text x="362" y="315" fill="%23f1f5f9" font-size="14" font-family="sans-serif" text-anchor="middle">มี.ค.</text>
      <rect x="440" y="80" width="65" height="210" fill="%2310b981" rx="8"/>
      <text x="472" y="70" fill="%23ffffff" font-size="14" font-weight="bold" text-anchor="middle">95</text>
      <text x="472" y="315" fill="%23f1f5f9" font-size="14" font-family="sans-serif" text-anchor="middle">เม.ย.</text>
    </svg>`,
  },
  {
    id: "xy-graph",
    name: "กราฟเส้นพิกัดแกน X-Y (Line Graph)",
    category: "คณิตศาสตร์ / ฟิสิกส์",
    icon: "📈",
    caption: "กราฟแสดงความสัมพันธ์ระหว่างความเร็ว (v) และเวลา (t)",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%230f172a" rx="20"/>
      <text x="300" y="38" fill="%2338bdf8" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">กราฟความเร็ว (v) ต่อเวลา (t)</text>
      <line x1="80" y1="60" x2="80" y2="290" stroke="%2364748b" stroke-width="3"/>
      <line x1="80" y1="290" x2="540" y2="290" stroke="%2364748b" stroke-width="3"/>
      <polygon points="80,50 75,65 85,65" fill="%2364748b"/>
      <polygon points="550,290 535,285 535,295" fill="%2364748b"/>
      <text x="70" y="60" fill="%2338bdf8" font-size="14" font-weight="bold" text-anchor="end">v (m/s)</text>
      <text x="545" y="320" fill="%2338bdf8" font-size="14" font-weight="bold">t (s)</text>
      <path d="M 80 290 Q 200 230 300 160 T 500 80" fill="none" stroke="%2306b6d4" stroke-width="5" stroke-linecap="round"/>
      <circle cx="80" cy="290" r="6" fill="%23facc15"/>
      <circle cx="200" cy="230" r="6" fill="%23facc15"/>
      <circle cx="300" cy="160" r="6" fill="%23facc15"/>
      <circle cx="500" cy="80" r="7" fill="%23ec4899"/>
      <text x="500" y="65" fill="%23f472b6" font-size="14" font-weight="bold" text-anchor="middle">(t=20, v=80)</text>
    </svg>`,
  },
  {
    id: "triangle-pythagoras",
    name: "เรขาคณิตสามเหลี่ยมมุมฉาก (Right Triangle)",
    category: "คณิตศาสตร์",
    icon: "📐",
    caption: "สามเหลี่ยมมุมฉาก ABC โดยมีด้าน a = 6, b = 8 จงหาด้าน c",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%231e1b4b" rx="20"/>
      <text x="300" y="40" fill="%23a5b4fc" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">ทฤษฎีบทพีทาโกรัส: a² + b² = c²</text>
      <polygon points="140,280 440,280 140,100" fill="%234338ca" stroke="%23818cf8" stroke-width="4"/>
      <rect x="140" y="255" width="25" height="25" fill="none" stroke="%23facc15" stroke-width="2"/>
      <text x="110" y="195" fill="%23fbbf24" font-size="20" font-family="sans-serif" font-weight="bold">a = 6</text>
      <text x="280" y="315" fill="%23fbbf24" font-size="20" font-family="sans-serif" font-weight="bold">b = 8</text>
      <text x="320" y="175" fill="%23f43f5e" font-size="24" font-family="sans-serif" font-weight="bold">c = ?</text>
      <circle cx="140" cy="100" r="5" fill="%23ffffff"/>
      <text x="135" y="85" fill="%23ffffff" font-size="16" font-weight="bold">A</text>
      <circle cx="140" cy="280" r="5" fill="%23ffffff"/>
      <text x="120" y="295" fill="%23ffffff" font-size="16" font-weight="bold">B</text>
      <circle cx="440" cy="280" r="5" fill="%23ffffff"/>
      <text x="455" y="295" fill="%23ffffff" font-size="16" font-weight="bold">C</text>
    </svg>`,
  },
  {
    id: "math-formula",
    name: "สูตรและสมการคณิตศาสตร์ (Math Formula)",
    category: "คณิตศาสตร์",
    icon: "➗",
    caption: "สูตรการหาคำตอบของสมการกำลังสอง (Quadratic Formula)",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%23022c22" rx="20"/>
      <text x="300" y="55" fill="%236ee7b7" font-size="22" font-family="sans-serif" font-weight="bold" text-anchor="middle">สมการกำลังสอง ax² + bx + c = 0</text>
      <text x="140" y="195" fill="%23ffffff" font-size="44" font-family="serif" font-weight="bold">x =</text>
      <text x="240" y="165" fill="%23fde047" font-size="36" font-family="serif" font-weight="bold">-b ± √(b² - 4ac)</text>
      <line x1="220" y1="185" x2="490" y2="185" stroke="%23ffffff" stroke-width="4"/>
      <text x="350" y="235" fill="%23fde047" font-size="36" font-family="serif" font-weight="bold">2a</text>
      <text x="300" y="310" fill="%23a7f3d0" font-size="16" font-family="sans-serif" text-anchor="middle">เมื่อ b² - 4ac คือค่า ดิสคริมิแนนต์ (Discriminant)</text>
    </svg>`,
  },
  {
    id: "electric-circuit",
    name: "แผนภาพวงจรไฟฟ้า (Electric Circuit)",
    category: "วิทยาศาสตร์ / ฟิสิกส์",
    icon: "⚡",
    caption: "วงจรไฟฟ้าอย่างง่ายประกอบด้วยแบตเตอรี่ สวิตช์ และหลอดไฟ",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%232e1065" rx="20"/>
      <text x="300" y="45" fill="%23facc15" font-size="22" font-family="sans-serif" font-weight="bold" text-anchor="middle">วงจรไฟฟ้าอย่างง่าย (Simple Circuit)</text>
      <rect x="120" y="100" width="360" height="180" fill="none" stroke="%2338bdf8" stroke-width="4" rx="15"/>
      <rect x="80" y="160" width="80" height="50" fill="%231e293b" stroke="%23f59e0b" stroke-width="3" rx="8"/>
      <text x="120" y="190" fill="%23facc15" font-size="14" font-family="sans-serif" font-weight="bold" text-anchor="middle">แบตเตอรี่ 9V</text>
      <circle cx="300" cy="100" r="22" fill="%23fef08a" stroke="%23eab308" stroke-width="3"/>
      <text x="300" y="106" fill="%23854d0e" font-size="18" text-anchor="middle">💡</text>
      <text x="300" y="70" fill="%23ffffff" font-size="13" font-weight="bold" text-anchor="middle">หลอดไฟ (Load)</text>
      <rect x="250" y="270" width="100" height="20" fill="%231e113a"/>
      <line x1="240" y1="280" x2="310" y2="260" stroke="%23ec4899" stroke-width="4"/>
      <text x="300" y="325" fill="%23f472b6" font-size="14" font-family="sans-serif" font-weight="bold" text-anchor="middle">สวิตช์ (เปิด/ปิด)</text>
    </svg>`,
  },
  {
    id: "flowchart-loop",
    name: "ผังงานโปรแกรม Flowchart (Loop & Decision)",
    category: "วิทยาการคำนวณ",
    icon: "💻",
    caption: "ผังงานแสดงการทำงานวนซ้ำ (While Loop)",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="100%" height="100%">
      <rect width="600" height="360" fill="%230b0f19" rx="20"/>
      <text x="300" y="38" fill="%2338bdf8" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">ผังงาน Flowchart (Loop Condition)</text>
      <rect x="240" y="60" width="120" height="40" fill="%233b82f6" rx="20"/>
      <text x="300" y="85" fill="%23ffffff" font-size="14" font-weight="bold" text-anchor="middle">เริ่มต้น (Start)</text>
      <line x1="300" y1="100" x2="300" y2="130" stroke="%2394a3b8" stroke-width="3"/>
      <polygon points="300,140 370,180 300,220 230,180" fill="%23f59e0b" stroke="%23d97706" stroke-width="3"/>
      <text x="300" y="185" fill="%23000000" font-size="14" font-weight="bold" text-anchor="middle">i &lt;= 10 ?</text>
      <line x1="370" y1="180" x2="470" y2="180" stroke="%2310b981" stroke-width="3"/>
      <text x="410" y="170" fill="%2310b981" font-size="12" font-weight="bold">ใช่ (True)</text>
      <rect x="470" y="155" width="100" height="50" fill="%238b5cf6" rx="8"/>
      <text x="520" y="185" fill="%23ffffff" font-size="13" font-weight="bold" text-anchor="middle">i = i + 1</text>
      <line x1="520" y1="205" x2="520" y2="260" stroke="%2394a3b8" stroke-width="3"/>
      <line x1="520" y1="260" x2="300" y2="260" stroke="%2394a3b8" stroke-width="3"/>
      <line x1="300" y1="260" x2="300" y2="225" stroke="%2394a3b8" stroke-width="3"/>
      <line x1="230" y1="180" x2="140" y2="180" stroke="%23ef4444" stroke-width="3"/>
      <text x="180" y="170" fill="%23ef4444" font-size="12" font-weight="bold">ไม่ใช่ (False)</text>
      <rect x="80" y="160" width="60" height="40" fill="%23ef4444" rx="20"/>
      <text x="110" y="185" fill="%23ffffff" font-size="13" font-weight="bold" text-anchor="middle">สิ้นสุด</text>
    </svg>`,
  },
  {
    id: "crayon-mars",
    name: "ภาพวาดสีเทียน: ดาวอังคาร & ภูเขาไฟยักษ์",
    category: "วิทยาศาสตร์ / ดาราศาสตร์",
    icon: "🪐",
    caption: "ดาวเคราะห์สีแดงและภูเขาไฟโอลิมปัส มอนส์ ในอวกาศ",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="100%" height="100%"><rect width="360" height="150" fill="%231E1B4B" rx="16"/><circle cx="45" cy="30" r="4" fill="%23FDE047"/><circle cx="310" cy="26" r="5" fill="%23FDE047"/><circle cx="80" cy="115" r="3.5" fill="%237DD3FC"/><circle cx="180" cy="86" r="52" fill="%23EF233C" stroke="%2314110F" stroke-width="4.5"/><polygon points="156,42 180,10 204,42" fill="%23B91C1C" stroke="%2314110F" stroke-width="4" stroke-linejoin="round"/><circle cx="180" cy="6" r="7" fill="%23FDE047" stroke="%2314110F" stroke-width="3"/><path d="M160,72 Q166,65 172,72" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><path d="M188,72 Q194,65 200,72" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><circle cx="166" cy="82" r="4.5" fill="%2314110F"/><circle cx="194" cy="82" r="4.5" fill="%2314110F"/><path d="M172,95 Q180,105 188,95" fill="%23FCA5A5" stroke="%2314110F" stroke-width="3.5"/><g transform="translate(278, 65) rotate(-25)"><ellipse cx="0" cy="0" rx="22" ry="12" fill="%23F8FAFC" stroke="%2314110F" stroke-width="3.5"/><polygon points="16,-9 30,0 16,9" fill="%23F59E0B" stroke="%2314110F" stroke-width="3.5"/><circle cx="2" cy="0" r="5" fill="%2338BDF8" stroke="%2314110F" stroke-width="2.5"/></g></svg>`,
  },
  {
    id: "crayon-sun-earth",
    name: "ภาพวาดสีเทียน: แสงอาทิตย์เดินทางมายังโลก",
    category: "วิทยาศาสตร์ / ฟิสิกส์",
    icon: "☀️",
    caption: "การแผ่รังสีแสงและความร้อนจากดวงอาทิตย์มายังโลก (ประมาณ 8 นาที)",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="100%" height="100%"><rect width="360" height="150" fill="%23172554" rx="16"/><circle cx="78" cy="75" r="44" fill="%23FACC15" stroke="%2314110F" stroke-width="4.5"/><path d="M62,62 Q68,55 74,62" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><path d="M84,62 Q90,55 96,62" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><circle cx="68" cy="71" r="4" fill="%2314110F"/><circle cx="88" cy="71" r="4" fill="%2314110F"/><path d="M70,84 Q78,94 88,84 Z" fill="%23EF233C" stroke="%2314110F" stroke-width="3"/><polygon points="132,65 205,52 195,72 252,68 182,92 192,75 132,84" fill="%23FDE047" stroke="%2314110F" stroke-width="3.5" stroke-linejoin="round"/><circle cx="292" cy="75" r="32" fill="%2338BDF8" stroke="%2314110F" stroke-width="4.5"/><path d="M276,58 Q290,65 285,85 Q272,88 276,58 Z" fill="%2322A618" stroke="%2314110F" stroke-width="3"/><path d="M302,64 Q316,72 306,92 Z" fill="%2322A618" stroke="%2314110F" stroke-width="3"/></svg>`,
  },
  {
    id: "crayon-shapes",
    name: "ภาพวาดสีเทียน: เรขาคณิต 4 สียอดนักสู้",
    category: "คณิตศาสตร์ / เรขาคณิต",
    icon: "🔺",
    caption: "รูปทรงเรขาคณิตสามเหลี่ยม หกเหลี่ยม สี่เหลี่ยม 4 สีสดใส",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="100%" height="100%"><rect width="360" height="150" fill="%23FEF3C7" rx="16"/><line x1="0" y1="40" x2="360" y2="40" stroke="%23FDE68A" stroke-width="2"/><line x1="0" y1="80" x2="360" y2="80" stroke="%23FDE68A" stroke-width="2"/><line x1="0" y1="120" x2="360" y2="120" stroke="%23FDE68A" stroke-width="2"/><g transform="translate(74, 82) rotate(-8)"><polygon points="0,-36 36,28 -36,28" fill="%23EF233C" stroke="%2314110F" stroke-width="4" stroke-linejoin="round"/><circle cx="-8" cy="6" r="3.5" fill="%23FFFFFF"/><circle cx="8" cy="6" r="3.5" fill="%23FFFFFF"/></g><g transform="translate(180, 75)"><polygon points="0,-46 40,-23 40,23 0,46 -40,23 -40,-23" fill="%23FACC15" stroke="%2314110F" stroke-width="4.5" stroke-linejoin="round"/><path d="M-16,-14 Q-10,-22 -4,-14" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><path d="M4,-14 Q10,-22 16,-14" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><circle cx="-10" cy="-4" r="4" fill="%2314110F"/><circle cx="10" cy="-4" r="4" fill="%2314110F"/><path d="M-12,10 Q0,22 12,10 Z" fill="%23EF233C" stroke="%2314110F" stroke-width="3"/></g><g transform="translate(286, 78) rotate(10)"><rect x="-28" y="-28" width="56" height="56" rx="8" fill="%231D70F2" stroke="%2314110F" stroke-width="4"/><circle cx="-9" cy="-4" r="3.5" fill="%23FFFFFF"/><circle cx="9" cy="-4" r="3.5" fill="%23FFFFFF"/><path d="M-9,10 Q0,18 9,10" fill="none" stroke="%23FFFFFF" stroke-width="3.5" stroke-linecap="round"/></g></svg>`,
  },
  {
    id: "crayon-blue-whale",
    name: "ภาพวาดสีเทียน: วาฬสีน้ำเงินยักษ์ใจดี",
    category: "วิทยาศาสตร์ / ชีววิทยา",
    icon: "🐋",
    caption: "วาฬสีน้ำเงิน สัตว์เลี้ยงลูกด้วยนมที่ใหญ่ที่สุดในโลก",
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="100%" height="100%"><rect width="360" height="150" fill="%23BAE6FD" rx="16"/><path d="M0,115 Q90,100 180,115 T360,115 L360,150 L0,150 Z" fill="%230284C7" stroke="%2314110F" stroke-width="3.5"/><path d="M75,95 C75,45 195,42 225,82 C248,84 275,68 288,52 C292,72 282,94 258,100 C215,112 95,112 75,95 Z" fill="%231D70F2" stroke="%2314110F" stroke-width="4.5" stroke-linejoin="round"/><path d="M135,52 Q125,22 105,26" fill="none" stroke="%230284C7" stroke-width="4" stroke-linecap="round"/><path d="M135,52 Q145,22 165,26" fill="none" stroke="%230284C7" stroke-width="4" stroke-linecap="round"/><path d="M104,68 Q112,60 120,68" fill="none" stroke="%2314110F" stroke-width="5" stroke-linecap="round"/><circle cx="112" cy="76" r="4.5" fill="%2314110F"/><path d="M92,90 Q120,98 142,88" fill="none" stroke="%23FFFFFF" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  },
];

export interface LiveQuizPackage {
  id: string;
  title: string;
  description: string;
  subject: string;
  gradeLevel: string;
  bannerGradient: string;
  icon: string;
  questions: LiveQuizQuestion[];
  createdAt: string;
  isCustom?: boolean;
}

export const PRESET_LIVE_QUIZZES: LiveQuizPackage[] = [
  {
    id: "preset-comp-sci-p5",
    title: "🎮 วิทยาการคำนวณ Active Learning",
    description: "อัลกอริทึม ลูป และการดีบัก ตรรกะโปรแกรมเมอร์รุ่นเยาว์",
    subject: "วิทยาการคำนวณ",
    gradeLevel: "ป.4 - ป.6",
    bannerGradient: "from-indigo-600 via-purple-600 to-pink-500",
    icon: "💻",
    createdAt: "2026-10-25T00:00:00.000Z",
    questions: [
      {
        id: "cs-q1",
        title: "หุ่นยนต์ต้องการเดินหน้า 4 ก้าว คำสั่งใดเขียนแบบ 'วนซ้ำ' (Loop) ได้ถูกต้องและกระชับที่สุด?",
        category: "การเขียนโปรแกรมวนซ้ำ",
        timeLimit: 20,
        correctKey: "A",
        points: 1000,
        explanation: "การใช้คำสั่ง 'ทำซ้ำ 4 รอบ' ช่วยลดความยาวของโค้ดแทนการพิมพ์เดินหน้า 4 ครั้ง!",
        mascot: "/icons/3d-clay/lion-trans.png",
        options: [
          { key: "A", text: "ทำซ้ำ 4 รอบ: เดินหน้า 1 ก้าว", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "เดินหน้า 1 ก้าว แล้วกดหยุด", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "หมุนขวา 4 ครั้ง", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "ทำซ้ำไม่สิ้นสุด: รอ 1 วินาที", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "cs-q2",
        title: "จากรูปผังงาน (Flowchart) หากค่าตัวแปร i = 5 โปรแกรมจะทำงานไปยังเส้นทางใด?",
        category: "สัญลักษณ์ผังงานและลูป",
        timeLimit: 20,
        correctKey: "A",
        points: 1000,
        explanation: "เนื่องจาก 5 <= 10 เป็นจริง (True) โปรแกรมจะทำงานในเส้นทาง 'ใช่' เพื่อเพิ่มค่า i!",
        mascot: "/mascots/clay-robot.jpg",
        imageUrl: SAMPLE_EDUCATIONAL_DIAGRAMS[5].svgDataUri,
        imageCaption: "ผังงาน Flowchart ตรวจสอบเงื่อนไข i <= 10",
        options: [
          { key: "A", text: "เส้นทาง 'ใช่' ทำคำสั่ง i = i + 1", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "เส้นทาง 'ไม่ใช่' ไปยังจุดสิ้นสุด", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "วนกลับไปที่จุดเริ่มต้นทันที", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "โปรแกรมหยุดทำงานและเกิดข้อผิดพลาด", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "cs-q3",
        title: "หากโปรแกรมทำงานแล้วผลลัพธ์ไม่ตรงตามต้องการ การหาจุดผิดพลาดและแก้ไขเรียกว่าอะไร?",
        category: "ทักษะแก้ปัญหาโค้ด",
        timeLimit: 20,
        correctKey: "C",
        points: 1000,
        explanation: "Debugging คือกระบวนการค้นหาและแก้ไข Bug หรือจุดผิดพลาดในโปรแกรม!",
        mascot: "/icons/3d-clay/bulb-trans.png",
        options: [
          { key: "A", text: "Formatting (จัดรูปแบบ)", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "Encoding (เข้ารหัสข้อมูล)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "Debugging (ดีบัก/แก้บั๊ก)", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "Deleting (ลบโปรแกรมทิ้ง)", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "cs-q4",
        title: "ข้อใดเป็นตัวอย่างการใช้เทคโนโลยีอย่างปลอดภัยและมีจริยธรรมมากที่สุด?",
        category: "ความปลอดภัยไซเบอร์",
        timeLimit: 20,
        correctKey: "D",
        points: 1000,
        explanation: "การตั้งรหัสผ่านที่คาดเดายากและไม่เปิดเผยให้ผู้อื่นรู้เป็นเกราะป้องกันข้อมูลส่วนตัวที่ดีที่สุด",
        mascot: "/icons/3d-clay/star-trans.png",
        options: [
          { key: "A", text: "บอกรหัสผ่านให้เพื่อนสนิททุกคน", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "โพสต์ตั๋วเครื่องบินและบัตรประชาชนลงเน็ต", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "ดาวน์โหลดเกมเถื่อนจากเว็บแปลกปลอม", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "ตั้งรหัสผ่านคาดเดายากและออกจากระบบทุกครั้ง", color: "green", shape: "square", symbol: "■" },
        ],
      },
    ],
  },
  {
    id: "preset-science-p5",
    title: "🔬 วิทยาศาสตร์แสนสนุกรอบตัวเรา",
    description: "แรง สสาร และการเปลี่ยนแปลงในชีวิตประจำวัน",
    subject: "วิทยาศาสตร์",
    gradeLevel: "ประถมศึกษา",
    bannerGradient: "from-emerald-600 via-teal-600 to-cyan-500",
    icon: "🧪",
    createdAt: "2026-10-25T00:00:00.000Z",
    questions: [
      {
        id: "sci-q1",
        title: "การระเหิด (Sublimation) คือการเปลี่ยนสถานะของสสารในรูปแบบใด?",
        category: "การเปลี่ยนแปลงของสาร",
        timeLimit: 20,
        correctKey: "A",
        points: 1000,
        explanation: "การระเหิดคือการเปลี่ยนสถานะจากของแข็งกลายเป็นแก๊สโดยไม่ผ่านการเป็นของเหลว เช่น ลูกเหม็น น้ำแข็งแห้ง",
        mascot: "/icons/3d-clay/lion-trans.png",
        options: [
          { key: "A", text: "ของแข็ง กลายเป็น แก๊ส โดยตรง", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "ของเหลว กลายเป็น ของแข็ง", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "แก๊ส ควบแน่นเป็น ของเหลว", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "ของแข็ง หลอมเหลวเป็น ของเหลว", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "sci-q2",
        title: "แรงเสียดทาน (Friction) มีประโยชน์ในกิจกรรมใดมากที่สุด?",
        category: "แรงในชีวิตประจำวัน",
        timeLimit: 20,
        correctKey: "B",
        points: 1000,
        explanation: "ดอกยางรถยนต์และพื้นรองเท้าอาศัยแรงเสียดทานเพื่อยึดเกาะถนน ไม่ให้ลื่นล้มหรือเกิดอุบัติเหตุ",
        mascot: "/icons/3d-clay/wheel-trans.png",
        options: [
          { key: "A", text: "ทำให้ลูกสูบเครื่องยนต์ร้อนขึ้น", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "การเหยียบเบรกรถและการเดินไม่ลื่นล้ม", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "ทำให้การเข็นของหนักทำได้ยากขึ้น", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "ทำให้พื้นรองเท้าสึกหรอเร็ว", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "sci-q3",
        title: "ดาวเคราะห์ดวงใดในระบบสุริยะที่มีขนาดใหญ่ที่สุด?",
        category: "ดาราศาสตร์และอวกาศ",
        timeLimit: 20,
        correctKey: "C",
        points: 1000,
        explanation: "ดาวพฤหัสบดี (Jupiter) คือดาวเคราะห์ที่มีมวลและขนาดใหญ่ที่สุดในระบบสุริยะจักรวาล!",
        mascot: "/icons/3d-clay/star-trans.png",
        options: [
          { key: "A", text: "ดาวเสาร์ (Saturn)", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "ดาวอังคาร (Mars)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "ดาวพฤหัสบดี (Jupiter)", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "ดาวยูเรนัส (Uranus)", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "sci-q-circuit",
        title: "จากแผนภาพวงจรไฟฟ้า หากทำการ 'สับสวิตช์ลง (ปิดวงจร)' จะเกิดสิ่งใดขึ้น?",
        category: "วงจรไฟฟ้าพื้นฐาน",
        timeLimit: 20,
        correctKey: "A",
        points: 1000,
        explanation: "เมื่อปิดวงจร (Closed Circuit) กระแสไฟฟ้าจะไหลครบวงจรทำให้หลอดไฟสว่างขึ้น!",
        mascot: "/mascots/clay-robot.jpg",
        imageUrl: SAMPLE_EDUCATIONAL_DIAGRAMS[4].svgDataUri,
        imageCaption: "แผนภาพวงจรไฟฟ้าอย่างง่าย (แบตเตอรี่ 9V, หลอดไฟ, สวิตช์)",
        options: [
          { key: "A", text: "กระแสไฟฟ้าไหลครบวงจร หลอดไฟสว่าง", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "กระแสไฟฟ้าไม่ไหล หลอดไฟดับ", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "แบตเตอรี่ระเบิดทันที", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "แรงดันไฟฟ้าลดลงเหลือ 0 โวลต์", color: "green", shape: "square", symbol: "■" },
        ],
      },
    ],
  },
  {
    id: "preset-math-speed",
    title: "⚡ คณิตคิดไว ประลองสปีดสมอง",
    description: "บวก ลบ คูณ คิดเลขเร็ว ตอบไวได้แต้มคูณสอง!",
    subject: "คณิตศาสตร์",
    gradeLevel: "ป.3 - ม.3",
    bannerGradient: "from-amber-500 via-orange-500 to-rose-500",
    icon: "🧮",
    createdAt: "2026-10-25T00:00:00.000Z",
    questions: [
      {
        id: "m-q1",
        title: "ผลลัพธ์ของ 12 × 12 - 44 มีค่าเท่ากับเท่าใด?",
        category: "การดำเนินการทางคณิตศาสตร์",
        timeLimit: 15,
        correctKey: "A",
        points: 1000,
        explanation: "12 × 12 = 144 และ 144 - 44 = 100 ถ้วน!",
        mascot: "/icons/3d-clay/timer-trans.png",
        options: [
          { key: "A", text: "100", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "90", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "110", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "120", color: "green", shape: "square", symbol: "■" },
        ],
      },
      {
        id: "m-q2",
        title: "จำนวนเฉพาะ (Prime Number) ในข้อใดต่อไปนี้ถูกต้องทั้งหมด?",
        category: "ทฤษฎีจำนวน",
        timeLimit: 20,
        correctKey: "D",
        points: 1000,
        explanation: "2, 3, 5, 7, 11 เป็นจำนวนเฉพาะที่มีเพียง 1 และตัวมันเองเท่านั้นที่หารลงตัว",
        mascot: "/icons/3d-clay/sparkle-trans.png",
        options: [
          { key: "A", text: "2, 4, 6, 8", color: "red", shape: "triangle", symbol: "▲" },
          { key: "B", text: "1, 3, 5, 7", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "C", text: "9, 15, 21, 27", color: "yellow", shape: "circle", symbol: "●" },
          { key: "D", text: "2, 3, 5, 7, 11", color: "green", shape: "square", symbol: "■" },
        ],
      },
    ],
  },
  {
    id: "preset-true-false-challenge",
    title: "⚡ ประลองความจริง: จริง หรือ เท็จ? (True or False)",
    description: "ทดสอบไหวพริบความรู้รอบตัว กฎเกณฑ์ และวิทยาศาสตร์ 2 ตัวเลือกสปีดเกมโชว์!",
    subject: "วิทยาศาสตร์ & ความรู้รอบตัว",
    gradeLevel: "ประถมศึกษา",
    bannerGradient: "from-sky-500 via-indigo-600 to-rose-500",
    icon: "⚖️",
    createdAt: "2026-10-25T00:00:00.000Z",
    questions: [
      {
        id: "tf-q1",
        title: "วาฬสีน้ำเงิน (Blue Whale) จัดเป็นสัตว์เลี้ยงลูกด้วยนมที่หายใจด้วยปอด ไม่ใช่ปลา ใช่หรือไม่?",
        category: "ชีววิทยาและสิ่งแวดล้อม",
        timeLimit: 15,
        correctKey: "A",
        points: 1000,
        explanation: "ถูกต้อง! วาฬเป็นสัตว์เลี้ยงลูกด้วยนมที่อาศัยอยู่ในน้ำ ออกลูกเป็นตัวและหายใจด้วยปอด",
        mascot: "/icons/3d-clay/lion-trans.png",
        options: [
          { key: "A", text: "จริง (True)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "B", text: "เท็จ (False)", color: "red", shape: "triangle", symbol: "▲" },
        ],
      },
      {
        id: "tf-q2",
        title: "ระบบสุริยะของเรามีดาวเคราะห์บริวารของดวงอาทิตย์ทั้งหมด 12 ดวง ใช่หรือไม่?",
        category: "ดาราศาสตร์",
        timeLimit: 15,
        correctKey: "B",
        points: 1000,
        explanation: "เป็นเท็จ! ปัจจุบันระบบสุริยะมีดาวเคราะห์บริวารหลักเพียง 8 ดวง (พลูโตถูกจัดเป็นดาวเคราะห์แคระ)",
        mascot: "/icons/3d-clay/star-trans.png",
        options: [
          { key: "A", text: "จริง (True)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "B", text: "เท็จ (False)", color: "red", shape: "triangle", symbol: "▲" },
        ],
      },
      {
        id: "tf-q3",
        title: "การตั้งรหัสผ่านด้วยเบอร์โทรศัพท์หรือวันเกิด เป็นวิธีที่ปลอดภัยต่อการถูกแฮ็กข้อมูล ใช่หรือไม่?",
        category: "ความปลอดภัยไซเบอร์",
        timeLimit: 15,
        correctKey: "B",
        points: 1000,
        explanation: "เป็นเท็จ! เบอร์โทรศัพท์และวันเกิดเป็นข้อมูลส่วนตัวที่คนใกล้ตัวและมิจฉาชีพคาดเดาได้ง่ายที่สุด",
        mascot: "/icons/3d-clay/clipboard-trans.png",
        options: [
          { key: "A", text: "จริง (True)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "B", text: "เท็จ (False)", color: "red", shape: "triangle", symbol: "▲" },
        ],
      },
      {
        id: "tf-q4",
        title: "แสงแดดจากดวงอาทิตย์ใช้เวลาเดินทางมาถึงโลกประมาณ 8 นาที 20 วินาที ใช่หรือไม่?",
        category: "วิทยาศาสตร์กายภาพ",
        timeLimit: 15,
        correctKey: "A",
        points: 1000,
        explanation: "ถูกต้อง! ด้วยระยะทางประมาณ 150 ล้านกิโลเมตร แสงใช้เวลาเดินทางราว 500 วินาทีหรือประมาณ 8.3 นาที",
        mascot: "/icons/3d-clay/bulb-trans.png",
        options: [
          { key: "A", text: "จริง (True)", color: "blue", shape: "diamond", symbol: "◆" },
          { key: "B", text: "เท็จ (False)", color: "red", shape: "triangle", symbol: "▲" },
        ],
      },
    ],
  },
];

export const STORAGE_CUSTOM_QUIZZES_KEY = "classplus_custom_live_quizzes_v1";

export function getStoredLiveQuizzes(): LiveQuizPackage[] {
  if (typeof window === "undefined") return PRESET_LIVE_QUIZZES;
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_QUIZZES_KEY);
    if (!raw) return PRESET_LIVE_QUIZZES;
    const custom: LiveQuizPackage[] = JSON.parse(raw);
    return [...PRESET_LIVE_QUIZZES, ...custom];
  } catch {
    return PRESET_LIVE_QUIZZES;
  }
}

export function saveCustomLiveQuiz(quiz: LiveQuizPackage): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_QUIZZES_KEY);
    const existing: LiveQuizPackage[] = raw ? JSON.parse(raw) : [];
    const filtered = existing.filter((q) => q.id !== quiz.id);
    filtered.unshift({ ...quiz, isCustom: true, createdAt: new Date().toISOString() });
    localStorage.setItem(STORAGE_CUSTOM_QUIZZES_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error("Failed to save custom quiz:", e);
  }
}

export function deleteCustomLiveQuiz(quizId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_QUIZZES_KEY);
    if (!raw) return;
    const existing: LiveQuizPackage[] = JSON.parse(raw);
    const filtered = existing.filter((q) => q.id !== quizId);
    localStorage.setItem(STORAGE_CUSTOM_QUIZZES_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error("Failed to delete custom quiz:", e);
  }
}

export function getLiveQuizById(quizId: string): LiveQuizPackage | null {
  const all = getStoredLiveQuizzes();
  return all.find((q) => q.id === quizId) || null;
}
