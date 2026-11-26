// 📌 หน้าที่: ตัวละครนักเรียน/ครูของ Class+ วาดด้วย SVG เอง (แทนสไปรต์ที่เลียนแบบการ์ตูนลิขสิทธิ์)
// - ใช้ร่วมกัน: MascotSprite (ผังห้อง/การ์ด/เวที — ตา 9 ทิศ + ท่าทาง 9 แบบ) และรูปนักเรียนนิ่ง (data URL / PNG)
// - 2026-11-22 v2 "ปั้นละเอียด": แสงเงาแบบโมเดลปั้น (ไล่สีผิว/ผม/เสื้อ, เงาใต้ผมหน้าม้า, ไฮไลต์ผม, ตามีม่านตา+ประกาย,
//   จมูก, ใบหูมีร่อง, เสื้อมีรอยพับ/กระดุม/ปักชื่อ, คอปกกะลาสีมีขลิบ, ชุดข้าราชการมีอินทรธนู) ขอบหมึก #2B2A33 ตามธีม
// - ลักษณะต่อตัว (ทรงผม สีผม สีตา แว่น โบว์ ผิว) มาจาก id แบบคงที่ → คนเดิมหน้าเดิมทุกครั้ง
// - id ของ gradient มี prefix ต่อรูป → ฝัง SVG หลายตัวในหน้าเดียวได้ไม่ชนกัน

export type KidRole = "boy" | "girl" | "teacher-f" | "teacher-m";
export type KidReaction =
  | "blink"
  | "heart"
  | "sparkles"
  | "surprised"
  | "starstruck"
  | "bashful"
  | "sleepy"
  | "dizzy"
  | "delighted";

interface Traits {
  role: KidRole;
  skin: string;
  hair: string;
  iris: string;
  style: number;
  glasses: boolean;
  bow: string | null;
}

const INK = "#2B2A33";
const SKINS = ["#FFE0BD", "#F6CFA6", "#EDBB8E", "#FFD9B8"];
const HAIRS = ["#2B2A33", "#3B2A22", "#4A3226", "#1F1F2B"];
const IRISES = ["#5A3A2A", "#3E2A20", "#6B4A2E", "#2F3550"];
const BOWS = ["#D93348", "#1B6FE0", "#F2A516", "#168A4A", "#D0468F"];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** ผสมสี hex (t=0 → a, t=1 → b) */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const light = (c: string, t: number) => mix(c, "#FFFFFF", t);
const dark = (c: string, t: number) => mix(c, "#000000", t);

export function kidTraits(id: string): Traits {
  const h = hash(id);
  const role: KidRole = id.startsWith("T01")
    ? "teacher-f"
    : id.startsWith("T02") || id.startsWith("T")
      ? "teacher-m"
      : id.startsWith("G")
        ? "girl"
        : id.startsWith("B")
          ? "boy"
          : h % 2
            ? "girl"
            : "boy";
  const style = (h >>> 3) % 4;
  return {
    role,
    skin: SKINS[(h >>> 5) % SKINS.length],
    hair: HAIRS[(h >>> 7) % HAIRS.length],
    iris: IRISES[(h >>> 13) % IRISES.length],
    style,
    glasses: role === "teacher-m" || role === "teacher-f" ? true : (h >>> 9) % 5 === 0,
    bow: role === "girl" ? BOWS[(h >>> 11) % BOWS.length] : null,
  };
}

/** ทิศ 0..8 (แถว 3x3 แบบสไปรต์เดิม: 0 = บนซ้าย, 4 = ตรงหน้า, 8 = ล่างขวา) → (dx, dy) ∈ {-1,0,1} */
function dirVec(direction: number) {
  const d = Math.max(0, Math.min(8, Math.round(direction)));
  return { dx: (d % 3) - 1, dy: Math.floor(d / 3) - 1 };
}

/** ผมด้านหลังศีรษะ (หางม้า จุก ผมยาว บ็อบ มวย) */
function hairBack(t: Traits, P: string) {
  const f = `fill="url(#${P}hair)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`;
  const strand = (d: string) => `<path d="${d}" fill="none" stroke="${dark(t.hair, 0.35)}" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>`;
  if (t.role === "girl") {
    if (t.style === 1)
      return `<path d="M82 44 q24 4 20 36 q-2 10 -10 14 q2 -10 -4 -16 q-6 -4 -10 0 z" ${f}/>${strand("M88 52 q10 10 6 30")}${strand("M85 58 q6 8 4 22")}`; // หางม้า
    if (t.style === 2)
      return `<circle cx="27" cy="54" r="10" ${f}/><circle cx="93" cy="54" r="10" ${f}/>${strand("M22 50 q4 -4 9 0")}${strand("M88 50 q4 -4 9 0")}<path d="M24 47 q3 -3 7 -2" stroke="#FFFFFF" stroke-width="1.6" opacity=".35" fill="none" stroke-linecap="round"/><path d="M90 47 q3 -3 7 -2" stroke="#FFFFFF" stroke-width="1.6" opacity=".35" fill="none" stroke-linecap="round"/>`; // จุกสองข้าง
    if (t.style === 3)
      return `<path d="M30 50 q-6 36 8 48 q6 3 12 0 l20 0 q6 3 12 0 q14 -12 8 -48 z" ${f}/>${strand("M34 66 q-2 16 6 28")}${strand("M86 66 q2 16 -6 28")}`; // ผมยาว
    return `<path d="M30 50 q-4 24 6 33 q4 2 8 0 l32 0 q4 2 8 0 q10 -9 6 -33 z" ${f}/>${strand("M34 64 q0 10 4 16")}${strand("M86 64 q0 10 -4 16")}`; // บ็อบ
  }
  if (t.role === "teacher-f")
    return `<circle cx="60" cy="21" r="11.5" ${f}/>${strand("M53 18 q7 -6 14 0")}${strand("M52 24 q8 4 16 0")}<path d="M55 15 q5 -3 9 -1" stroke="#FFFFFF" stroke-width="1.8" opacity=".35" fill="none" stroke-linecap="round"/>`; // มวยผม
  return "";
}

/** รูปทรงผมด้านหน้า (d ของ path) — ใช้วาดผม + เงาที่ทอดบนหน้าผาก */
function hairFrontD(t: Traits) {
  if (t.role === "boy") {
    if (t.style === 0) return "M33 50 q2 -27 27 -27 q25 0 27 27 q-7 -9 -14 -6 q-6 -8 -13 -4 q-7 -6 -14 2 q-8 -4 -13 8 z";
    if (t.style === 1) return "M33 52 q0 -29 28 -29 q26 0 26 27 q-18 -2 -30 -12 q-8 10 -24 14 z"; // แสกข้าง
    if (t.style === 2) return "M33 50 q1 -28 27 -28 q26 0 27 28 q-27 -8 -54 0 z"; // ทรงกะลา
    return "M34 49 l4 -14 l6 8 l5 -13 l6 10 l6 -12 l5 11 l7 -9 l3 13 l4 7 q-26 -6 -52 -1 z"; // ตั้งชี้
  }
  if (t.role === "teacher-m") return "M33 50 q0 -28 27 -28 q27 0 27 26 q-12 -9 -30 -9 q-14 0 -24 11 z";
  return "M32 52 q0 -30 28 -30 q28 0 28 30 q-6 -10 -16 -12 q-10 6 -24 4 q-10 0 -16 8 z"; // หน้าม้า
}

/** เส้นช่อผม + ไฮไลต์ บนผมด้านหน้า */
function hairFrontDetail(t: Traits) {
  const s = dark(t.hair, 0.4);
  const strands =
    t.role === "boy" && t.style === 3
      ? "M44 43 l2 -8 M55 40 l2 -9 M66 40 l2 -9 M77 42 l1 -7"
      : t.role === "boy" && t.style === 1
        ? "M40 44 q10 -4 18 -12 M50 30 q12 -4 26 2 M70 30 q8 4 12 12"
        : "M42 46 q4 -10 12 -14 M58 30 q6 2 8 10 M72 32 q6 4 8 12";
  // ไฮไลต์วงแหวนบนผม (แบบผมของโมเดลปั้น)
  const shine =
    t.role === "boy" && t.style === 3
      ? `<path d="M46 36 l3 -6 M58 34 l3 -7 M70 35 l3 -6" stroke="#FFFFFF" stroke-width="2" opacity=".35" stroke-linecap="round"/>`
      : `<path d="M40 38 q8 -9 20 -10" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".32" stroke-linecap="round"/><path d="M66 29 q5 1 8 4" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".25" stroke-linecap="round"/>`;
  return `<path d="${strands}" fill="none" stroke="${s}" stroke-width="1.2" stroke-linecap="round" opacity=".85"/>${shine}`;
}

function body(t: Traits, P: string) {
  if (t.role === "teacher-f" || t.role === "teacher-m") {
    // ชุดข้าราชการสีกากี: อินทรธนู กระดุมทอง ป้ายชื่อ รอยพับ
    return `<path d="M22 140 q0 -35 38 -39 q38 4 38 39 z" fill="url(#${P}cloth)" stroke="${INK}" stroke-width="2.2"/>
      <path d="M49 102 l11 13 l11 -13 l-3 -2 l-8 9 l-8 -9 z" fill="${dark("#C9B48A", 0.15)}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M60 115 v25" stroke="${dark("#C9B48A", 0.25)}" stroke-width="1.4"/>
      <circle cx="60" cy="122" r="1.9" fill="#E8B83A" stroke="${INK}" stroke-width="1"/><circle cx="60" cy="133" r="1.9" fill="#E8B83A" stroke="${INK}" stroke-width="1"/>
      <rect x="26" y="110" width="15" height="6" rx="2" fill="url(#${P}gold)" stroke="${INK}" stroke-width="1.4"/><path d="M29 113 h9" stroke="${dark("#F2A516", 0.3)}" stroke-width="1"/>
      <rect x="79" y="110" width="15" height="6" rx="2" fill="url(#${P}gold)" stroke="${INK}" stroke-width="1.4"/><path d="M82 113 h9" stroke="${dark("#F2A516", 0.3)}" stroke-width="1"/>
      <rect x="69" y="121" width="14" height="4.5" rx="1" fill="${INK}"/><path d="M71 123.2 h10" stroke="#FFFFFF" stroke-width=".9" opacity=".8"/>
      <path d="M34 132 q4 -8 3 -15 M86 132 q-4 -8 -3 -15" fill="none" stroke="${dark("#C9B48A", 0.22)}" stroke-width="1.3" stroke-linecap="round"/>`;
  }
  const shirt = `<path d="M24 140 q0 -35 36 -39 q36 4 36 39 z" fill="url(#${P}cloth)" stroke="${INK}" stroke-width="2.2"/>
    <path d="M33 134 q4 -9 2 -17 M87 134 q-4 -9 -2 -17 M48 138 q2 -5 1 -10" fill="none" stroke="#C3CAD9" stroke-width="1.4" stroke-linecap="round"/>`;
  if (t.role === "girl") {
    // คอปกกะลาสีสีกรม มีขลิบขาว + โบว์ผูกคอสีประจำตัว
    const tie = t.bow ?? "#1B6FE0";
    return `${shirt}
      <path d="M44 102 l16 12 l16 -12 l4 14 q-10 8 -20 8 q-10 0 -20 -8 z" fill="url(#${P}navy)" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M47 107 l13 10 l13 -10 M78 113 q-9 6 -18 6 q-9 0 -18 -6" fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity=".85"/>
      <path d="M60 119 l-7 -4 v8 z M60 119 l7 -4 v8 z" fill="${tie}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M58 121 l-3 9 l3 -2 M62 121 l3 9 l-3 -2" fill="${tie}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="60" cy="119" r="2.2" fill="${light(tie, 0.15)}" stroke="${INK}" stroke-width="1.1"/>`;
  }
  // นักเรียนชาย: คอปกเชิ้ต กระดุม กระเป๋าเสื้อ ปักชื่อสีน้ำเงิน
  return `${shirt}
    <path d="M47 102 l13 12 l13 -12 l-2 8 l-11 6 l-11 -6 z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M60 114 v26" stroke="#D5DAE6" stroke-width="1.3"/>
    <circle cx="60" cy="121" r="1.6" fill="#EEF1F7" stroke="#8D95A8" stroke-width=".9"/><circle cx="60" cy="131" r="1.6" fill="#EEF1F7" stroke="#8D95A8" stroke-width=".9"/>
    <path d="M70 120 h12 v10 q0 2 -2 2 h-8 q-2 0 -2 -2 z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.4"/>
    <path d="M70 123.5 h12" stroke="#C3CAD9" stroke-width="1"/>
    <path d="M71 117 q2 -1.5 3 0 t3 0 t3 0" fill="none" stroke="#1B6FE0" stroke-width="1.1" stroke-linecap="round"/>`;
}

function eyes(t: Traits, P: string, dx: number, dy: number, reaction: KidReaction | null) {
  const ex = dx * 1.6;
  const ey = dy * 1.4;
  const L = 47 + dx * 2;
  const R = 73 + dx * 2;
  const Y = 66 + dy * 2;
  const lashW = t.role === "girl" || t.role === "teacher-f" ? 2.6 : 2.2;
  const closed = (x: number) => `<path d="M${x - 5.5} ${Y} q5.5 4.5 11 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
  const happy = (x: number) => `<path d="M${x - 5.5} ${Y + 1} q5.5 -6.5 11 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
  const heart = (x: number) =>
    `<path d="M${x} ${Y + 4.5} l-5.4 -5.4 a3.2 3.2 0 0 1 5.4 -4.2 a3.2 3.2 0 0 1 5.4 4.2 z" fill="#E0405A" stroke="${INK}" stroke-width="1.3"/><circle cx="${x - 2.6}" cy="${Y - 2.4}" r="1.1" fill="#FFFFFF" opacity=".9"/>`;
  const star = (x: number) =>
    `<path d="M${x} ${Y - 6.5} l1.9 4.2 l4.5 .4 l-3.4 3 l1 4.4 l-4 -2.4 l-4 2.4 l1 -4.4 l-3.4 -3 l4.5 -.4 z" fill="#F7B92E" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${x - 1}" cy="${Y - 2}" r=".9" fill="#FFFFFF"/>`;
  const spiral = (x: number) => `<path d="M${x} ${Y} m-1 0 a1 1 0 1 1 2 0 a2.5 2.5 0 1 1 -5 0 a4 4 0 1 1 8 0" fill="none" stroke="${INK}" stroke-width="1.7"/>`;
  // ตาเปิด: ตาขาว → ม่านตาไล่สี → รูม่านตา → ประกาย 2 จุด → เส้นขอบตาบน (หนา) + ขนตาเล็ก
  const open = (x: number, big = false) => {
    const rx = big ? 5.8 : 5;
    const ry = big ? 6.6 : 5.8;
    const cx = x + ex;
    const cy = Y + ey;
    const flick = t.role === "girl" || t.role === "teacher-f" ? `<path d="M${x + (x < 60 ? -5.6 : 5.6)} ${Y - 3.6} l${x < 60 ? -2.6 : 2.6} -1.6" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>` : "";
    return `<ellipse cx="${x}" cy="${Y}" rx="${rx + 0.8}" ry="${ry + 0.6}" fill="#FFFFFF"/>
      <ellipse cx="${cx}" cy="${cy + 0.3}" rx="${rx}" ry="${ry}" fill="url(#${P}iris)"/>
      <ellipse cx="${cx}" cy="${cy + 0.6}" rx="${rx * 0.48}" ry="${ry * 0.5}" fill="${INK}"/>
      <circle cx="${cx + 1.8}" cy="${cy - 2.2}" r="1.8" fill="#FFFFFF"/><circle cx="${cx - 1.9}" cy="${cy + 2.4}" r=".9" fill="#FFFFFF" opacity=".85"/>
      <path d="M${x - rx - 0.8} ${Y - 0.6} q${rx + 0.8} -${ry + 2.6} ${(rx + 0.8) * 2} 0" fill="none" stroke="${INK}" stroke-width="${lashW}" stroke-linecap="round"/>
      <path d="M${x - rx * 0.6} ${Y + ry + 0.4} q${rx * 0.6} 1.4 ${rx * 1.2} 0" fill="none" stroke="${dark(t.skin, 0.25)}" stroke-width="1" stroke-linecap="round"/>${flick}`;
  };
  let out = "";
  switch (reaction) {
    case "blink":
    case "sleepy":
      out = closed(L) + closed(R);
      break;
    case "delighted":
    case "bashful":
      out = happy(L) + happy(R);
      break;
    case "heart":
      out = heart(L) + heart(R);
      break;
    case "starstruck":
      out = star(L) + star(R);
      break;
    case "dizzy":
      out = spiral(L) + spiral(R);
      break;
    case "surprised":
      out = open(L, true) + open(R, true);
      break;
    default:
      out = open(L) + open(R);
  }
  if (t.glasses) {
    // เลนส์มีแสงสะท้อนเฉียง + ขาแว่น
    const lens = (x: number) =>
      `<circle cx="${x}" cy="${Y}" r="9" fill="rgba(210,230,255,.18)" stroke="${INK}" stroke-width="1.9"/><path d="M${x - 5} ${Y - 3} l4 -4" stroke="#FFFFFF" stroke-width="1.6" opacity=".7" stroke-linecap="round"/>`;
    out += `${lens(L)}${lens(R)}<path d="M${L + 9} ${Y - 1} q${(R - L - 18) / 2} -3 ${R - L - 18} 0" fill="none" stroke="${INK}" stroke-width="1.9"/><path d="M${L - 9} ${Y - 1} l-6 -2 M${R + 9} ${Y - 1} l6 -2" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  // คิ้วบาง ปลายเรียว
  const browY = Y - (reaction === "surprised" ? 14 : 11);
  const bc = dark(t.hair, 0.1);
  out += `<path d="M${L - 5.5} ${browY + 0.6} q5.5 -3.4 11 -0.6" fill="none" stroke="${bc}" stroke-width="2" stroke-linecap="round"/><path d="M${R - 5.5} ${browY} q5.5 -2.8 11 0.6" fill="none" stroke="${bc}" stroke-width="2" stroke-linecap="round"/>`;
  return out;
}

function nose(t: Traits, dx: number, dy: number) {
  const x = 60 + dx * 2.6;
  const y = 75 + dy * 1.8;
  return `<path d="M${x - 1.6} ${y} q1.6 1.6 3.2 0" fill="none" stroke="${dark(t.skin, 0.28)}" stroke-width="1.5" stroke-linecap="round"/><circle cx="${x + 0.4}" cy="${y - 2.4}" r="1.1" fill="#FFFFFF" opacity=".55"/>`;
}

function mouth(dx: number, dy: number, reaction: KidReaction | null) {
  const x = 60 + dx * 2;
  const y = 82 + dy * 1.5;
  if (reaction === "surprised" || reaction === "dizzy")
    return `<ellipse cx="${x}" cy="${y + 1}" rx="3.6" ry="4.4" fill="#8E1F2C" stroke="${INK}" stroke-width="1.7"/><ellipse cx="${x}" cy="${y + 3}" rx="2.2" ry="1.4" fill="#E86A7A"/>`;
  if (reaction === "delighted" || reaction === "starstruck" || reaction === "heart")
    return `<path d="M${x - 7.5} ${y - 2} q7.5 11 15 0 z" fill="#8E1F2C" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/><path d="M${x - 6} ${y - 1.6} h12 l-1 1.8 h-10 z" fill="#FFFFFF"/><path d="M${x - 3.5} ${y + 4.6} q3.5 -3 7 0" fill="#E86A7A"/>`;
  if (reaction === "sleepy") return `<path d="M${x - 3} ${y} q3 1.2 6 0" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>`;
  if (reaction === "bashful") return `<path d="M${x - 4} ${y} q2 -2 4 0 q2 2 4 0" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>`;
  return `<path d="M${x - 5.5} ${y - 1.2} q5.5 5.6 11 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M${x - 2} ${y + 2.8} q2 .8 4 0" fill="none" stroke="#C97A6A" stroke-width="1" stroke-linecap="round" opacity=".7"/>`;
}

function extras(reaction: KidReaction | null) {
  switch (reaction) {
    case "heart":
      return `<path d="M98 30 l-6 -6 a4 4 0 0 1 6 -5 a4 4 0 0 1 6 5 z" fill="#E0405A" stroke="${INK}" stroke-width="1.5"/><circle cx="95" cy="23" r="1.2" fill="#FFFFFF" opacity=".9"/>`;
    case "sparkles":
    case "starstruck":
      return `<path d="M20 30 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 z" fill="#F7B92E" stroke="${INK}" stroke-width="1.3"/><path d="M100 22 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 l4 -1.5 z" fill="#F7B92E" stroke="${INK}" stroke-width="1.1"/>`;
    case "sleepy":
      return `<text x="92" y="34" font-family="Prompt, sans-serif" font-weight="700" font-size="14" fill="#1B6FE0">z</text><text x="101" y="24" font-family="Prompt, sans-serif" font-weight="700" font-size="10" fill="#1B6FE0">z</text>`;
    case "surprised":
      return `<path d="M96 30 v10 M96 45 v1" stroke="#D93348" stroke-width="3" stroke-linecap="round"/>`;
    case "bashful":
      return `<path d="M34 80 l3 -3 M38 82 l3 -3 M80 80 l3 -3 M84 82 l3 -3" stroke="#E0405A" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>`;
    default:
      return "";
  }
}

/** SVG ของตัวละคร (viewBox 120x140) */
export function classKidSvg(id: string, opts: { direction?: number; reaction?: KidReaction | null } = {}) {
  const t = kidTraits(id);
  const { dx, dy } = dirVec(opts.direction ?? 4);
  const reaction = opts.reaction ?? null;
  const P = `k${hash(`${id}|${opts.direction ?? 4}|${reaction ?? ""}`).toString(36)}`; // prefix id ของ defs
  const tilt = dx * 3; // เอียงหัวตามทิศที่มอง
  const blush = reaction === "bashful" || reaction === "heart" ? 0.95 : 0.6;
  const isTeacher = t.role === "teacher-f" || t.role === "teacher-m";
  const cloth = isTeacher ? "#C9B48A" : "#FFFFFF";
  const hairD = hairFrontD(t);
  const bowX = t.style === 1 ? 84 : 78;
  const bow = t.bow
    ? `<path d="M${bowX} 36 l-7.5 -5.5 q-1.5 5.5 0 11 z M${bowX} 36 l7.5 -5.5 q1.5 5.5 0 11 z" fill="url(#${P}bow)" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${bowX}" cy="36" r="2.6" fill="${t.bow}" stroke="${INK}" stroke-width="1.3"/><path d="M${bowX - 6} 33 l3 1.4" stroke="#FFFFFF" stroke-width="1.2" opacity=".6" stroke-linecap="round"/>`
    : "";
  const skinShade = dark(t.skin, 0.16);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
  <defs>
    <radialGradient id="${P}skin" cx="40%" cy="34%" r="78%"><stop offset="0" stop-color="${light(t.skin, 0.38)}"/><stop offset=".55" stop-color="${t.skin}"/><stop offset="1" stop-color="${skinShade}"/></radialGradient>
    <linearGradient id="${P}hair" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${light(t.hair, 0.22)}"/><stop offset=".5" stop-color="${t.hair}"/><stop offset="1" stop-color="${dark(t.hair, 0.3)}"/></linearGradient>
    <radialGradient id="${P}iris" cx="50%" cy="70%" r="70%"><stop offset="0" stop-color="${light(t.iris, 0.35)}"/><stop offset=".6" stop-color="${t.iris}"/><stop offset="1" stop-color="${INK}"/></radialGradient>
    <radialGradient id="${P}blush" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F0788A" stop-opacity=".9"/><stop offset="1" stop-color="#F0788A" stop-opacity="0"/></radialGradient>
    <linearGradient id="${P}cloth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(cloth, 0.2)}"/><stop offset=".55" stop-color="${cloth}"/><stop offset="1" stop-color="${dark(cloth, isTeacher ? 0.18 : 0.12)}"/></linearGradient>
    <linearGradient id="${P}navy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A4E94"/><stop offset="1" stop-color="#22306A"/></linearGradient>
    <linearGradient id="${P}gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD66B"/><stop offset="1" stop-color="#D99A12"/></linearGradient>
    <linearGradient id="${P}bow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light(t.bow ?? "#D93348", 0.25)}"/><stop offset="1" stop-color="${dark(t.bow ?? "#D93348", 0.18)}"/></linearGradient>
    <clipPath id="${P}face"><ellipse cx="60" cy="62" rx="28" ry="27"/></clipPath>
  </defs>
  ${body(t, P)}
  <g transform="rotate(${tilt} 60 64) translate(${dx * 1.5} ${dy * 1.2})">
    ${hairBack(t, P)}
    <path d="M53 86 h14 v12 q-7 5 -14 0 z" fill="${skinShade}" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="31" cy="66" rx="4.8" ry="6.2" fill="url(#${P}skin)" stroke="${INK}" stroke-width="2"/><path d="M31.5 63 q-2 3 0 6" fill="none" stroke="${skinShade}" stroke-width="1.3" stroke-linecap="round"/>
    <ellipse cx="89" cy="66" rx="4.8" ry="6.2" fill="url(#${P}skin)" stroke="${INK}" stroke-width="2"/><path d="M88.5 63 q2 3 0 6" fill="none" stroke="${skinShade}" stroke-width="1.3" stroke-linecap="round"/>
    <ellipse cx="60" cy="62" rx="28" ry="27" fill="url(#${P}skin)" stroke="${INK}" stroke-width="2.4"/>
    <g clip-path="url(#${P}face)">
      <path d="${hairD}" transform="translate(0 4)" fill="${dark(t.skin, 0.3)}" opacity=".32"/>
      <ellipse cx="60" cy="93" rx="22" ry="7" fill="${skinShade}" opacity=".45"/>
    </g>
    <path d="${hairD}" fill="url(#${P}hair)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    ${hairFrontDetail(t)}
    ${bow}
    <g clip-path="url(#${P}face)">
      <ellipse cx="${41 + dx * 2}" cy="${77 + dy * 1.5}" rx="7" ry="4.2" fill="url(#${P}blush)" opacity="${blush}"/>
      <ellipse cx="${79 + dx * 2}" cy="${77 + dy * 1.5}" rx="7" ry="4.2" fill="url(#${P}blush)" opacity="${blush}"/>
    </g>
    ${eyes(t, P, dx, dy, reaction)}
    ${nose(t, dx, dy)}
    ${mouth(dx, dy, reaction)}
  </g>
  ${extras(reaction)}
</svg>`;
}

const urlCache = new Map<string, string>();
/** data URL สำหรับ <img> (รูปนักเรียนนิ่ง / fallback) */
export function classKidDataUrl(id: string, opts: { direction?: number; reaction?: KidReaction | null } = {}) {
  const key = `${id}|${opts.direction ?? 4}|${opts.reaction ?? ""}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(classKidSvg(id, opts))}`;
  if (urlCache.size > 600) urlCache.clear();
  urlCache.set(key, url);
  return url;
}
