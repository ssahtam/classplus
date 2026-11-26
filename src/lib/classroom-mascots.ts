// Auto-generated Mascot Sprite & Direction Definitions
// Classroom gaze tracking

export type MascotReaction =
  | "blink"
  | "heart"
  | "sparkles"
  | "surprised"
  | "starstruck"
  | "bashful"
  | "sleepy"
  | "dizzy"
  | "delighted";

export const MASCOT_REACTIONS: MascotReaction[] = [
  "blink",
  "heart",
  "sparkles",
  "surprised",
  "starstruck",
  "bashful",
  "sleepy",
  "dizzy",
  "delighted",
];

export interface MascotFrame {
  // [u, f, E, M, k, y, c]
  // u: atlasX, f: atlasY, E: frameW, M: frameH, k: anchorX, y: anchorY, c: scale
  0: number; // atlas x
  1: number; // atlas y
  2: number; // frame width
  3: number; // frame height
  4: number; // anchor pivot x
  5: number; // anchor pivot y
  6: number; // scale
}

export interface MascotDefinition {
  group: "student-girl" | "student-boy" | "female-teacher" | "male-teacher";
  label: string;
  w: number;
  h: number;
  base: number;
  dirAtlas: [number, number];
  reaAtlas: [number, number];
  dir: number[][]; // 9 directions: 0: TL, 1: T, 2: TR, 3: ML, 4: Center, 5: MR, 6: BL, 7: B, 8: BR
  rea: number[][]; // 9 reactions corresponding to MASCOT_REACTIONS
}

export const GIRL_MASCOT_IDS = [
  "G01", "G02", "G03", "G04", "G05", "G06", "G07", "G08", "G09", "G10"
] as const;

export const BOY_MASCOT_IDS = [
  "B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B09", "B10"
] as const;

export const TEACHER_MASCOT_IDS = ["T01", "T02"] as const;

export type MascotId =
  | (typeof GIRL_MASCOT_IDS)[number]
  | (typeof BOY_MASCOT_IDS)[number]
  | (typeof TEACHER_MASCOT_IDS)[number];

export const MASCOT_CATALOG_OPTIONS: Array<{
  id: MascotId;
  name: string;
  personality: string;
  group: "boy" | "girl" | "teacher";
  badgeBg: string;
}> = [
  { id: "B01", name: "น้องแทน", personality: "สายทะเล้น ขี้เล่น", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "B02", name: "น้องวิน", personality: "เด็กเนิร์ดแว่นโต", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "B03", name: "น้องปอม", personality: "เด็กอวบอารมณ์ดี", group: "boy", badgeBg: "bg-blue-100 text-blue-700" },
  { id: "G01", name: "น้องพิม", personality: "สายเรียบร้อย มารยาทงาม", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "G02", name: "น้องฟ้า", personality: "สาวสปอร์ตี้ขาลุย", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "G03", name: "น้องแอน", personality: "คุณหนูดราม่าทวินเทล", group: "girl", badgeBg: "bg-pink-100 text-pink-700" },
  { id: "T01", name: "คุณครูเมย์", personality: "คุณครูผู้หญิงใจดี", group: "teacher", badgeBg: "bg-amber-100 text-amber-800" },
  { id: "T02", name: "คุณครูบอส", personality: "คุณครูผู้ชายพลังบวก", group: "teacher", badgeBg: "bg-amber-100 text-amber-800" },
];

export const MASCOT_DIR_COORDS: Record<string, number[][]> = {
  B01: [
    [87, 55, 245, 345, 209, 400, 1],   // 0: TL (เงยซ้าย)
    [505, 55, 245, 345, 627, 400, 1],  // 1: T  (เงยตรง)
    [923, 55, 245, 345, 1045, 400, 1], // 2: TR (เงยขวา)
    [81, 473, 256, 345, 209, 818, 1],  // 3: ML (หันซ้าย)
    [504, 473, 247, 345, 627, 818, 1], // 4: C  (มองตรง)
    [917, 473, 256, 345, 1045, 818, 1], // 5: MR (หันขวา)
    [81, 891, 256, 345, 209, 1236, 1], // 6: BL (ก้มซ้าย)
    [499, 891, 256, 345, 627, 1236, 1], // 7: B  (ก้มตรง)
    [917, 891, 257, 345, 1045, 1236, 1], // 8: BR (ก้มขวา)
  ],
  G01: [
    [96, 55, 227, 345, 209, 400, 1],
    [516, 55, 223, 345, 627, 400, 1],
    [933, 55, 225, 345, 1045, 400, 1],
    [100, 473, 219, 345, 209, 818, 1],
    [513, 473, 229, 345, 627, 818, 1],
    [936, 473, 219, 345, 1045, 818, 1],
    [95, 891, 228, 345, 209, 1236, 1],
    [515, 891, 225, 345, 627, 1236, 1],
    [931, 891, 229, 345, 1045, 1236, 1],
  ],
  T01: [
    [74, 55, 270, 345, 209, 400, 1],
    [497, 55, 260, 345, 627, 400, 1],
    [910, 55, 270, 345, 1045, 400, 1],
    [63, 473, 292, 345, 209, 818, 1],
    [482, 473, 290, 345, 627, 818, 1],
    [902, 473, 287, 345, 1045, 818, 1],
    [51, 891, 317, 345, 209, 1236, 1],
    [468, 891, 318, 345, 627, 1236, 1],
    [886, 891, 319, 345, 1045, 1236, 1],
  ],
  T02: [
    [49, 55, 320, 345, 209, 400, 1],
    [467, 55, 321, 345, 627, 400, 1],
    [885, 55, 320, 345, 1045, 400, 1],
    [51, 473, 316, 345, 209, 818, 1],
    [469, 473, 317, 345, 627, 818, 1],
    [887, 473, 316, 345, 1045, 818, 1],
    [46, 891, 326, 345, 209, 1236, 1],
    [458, 891, 339, 345, 627, 1236, 1],
    [882, 891, 327, 345, 1045, 1236, 1],
  ],
  B02: [
    [70, 55, 279, 345, 209, 400, 1],
    [489, 55, 276, 345, 627, 400, 1],
    [905, 55, 280, 345, 1045, 400, 1],
    [79, 473, 261, 345, 209, 818, 1],
    [485, 473, 284, 345, 627, 818, 1],
    [915, 473, 260, 345, 1045, 818, 1],
    [71, 891, 277, 345, 209, 1236, 1],
    [487, 891, 280, 345, 627, 1236, 1],
    [907, 891, 277, 345, 1045, 1236, 1],
  ],
  G02: [
    [53, 55, 312, 345, 209, 400, 1],
    [487, 55, 280, 345, 627, 400, 1],
    [900, 55, 291, 345, 1045, 400, 1],
    [64, 473, 290, 345, 209, 818, 1],
    [501, 473, 253, 345, 627, 818, 1],
    [900, 473, 290, 345, 1045, 818, 1],
    [72, 891, 275, 345, 209, 1236, 1],
    [495, 891, 265, 345, 627, 1236, 1],
    [910, 891, 270, 345, 1045, 1236, 1],
  ],
};

const UNIFIED_KID_REA = [
  [69, 40, 280, 340, 209, 380, 1.0], // 0: blink
  [487, 40, 280, 340, 627, 380, 1.0], // 1: heart
  [905, 40, 280, 340, 1045, 380, 1.0], // 2: sparkles
  [69, 458, 280, 340, 209, 798, 1.0], // 3: surprised
  [487, 458, 280, 340, 627, 798, 1.0], // 4: starstruck
  [905, 458, 280, 340, 1045, 798, 1.0], // 5: bashful
  [69, 876, 280, 340, 209, 1216, 1.0], // 6: sleepy
  [487, 876, 280, 340, 627, 1216, 1.0], // 7: dizzy
  [905, 876, 280, 340, 1045, 1216, 1.0], // 8: delighted
];

function makeMascotDef(
  key: string,
  group: MascotDefinition["group"],
  label: string
): MascotDefinition {
  const dirCoords = MASCOT_DIR_COORDS[key] || MASCOT_DIR_COORDS["B01"];
  return {
    group,
    label,
    w: 420,
    h: 440,
    base: 400,
    dirAtlas: [1254, 1254],
    reaAtlas: [1254, 1254],
    dir: dirCoords,
    rea: UNIFIED_KID_REA,
  };
}

export const MASCOTS_DATA: Record<string, MascotDefinition> = {
  // Boys
  B01: makeMascotDef("B01", "student-boy", "น้องแทน (สายทะเล้น ขี้เล่น)"),
  B02: makeMascotDef("B02", "student-boy", "น้องวิน (เด็กเนิร์ดแว่นโต)"),
  B03: makeMascotDef("B01", "student-boy", "น้องปอม (เด็กอวบอารมณ์ดี)"),
  B04: makeMascotDef("B02", "student-boy", "น้องแทน (กวนๆ ทะเล้น)"),
  B05: makeMascotDef("B01", "student-boy", "น้องวิน (เรียนเก่ง)"),
  B06: makeMascotDef("B02", "student-boy", "น้องปอม (กินเก่งยิ้มหวาน)"),
  B07: makeMascotDef("B01", "student-boy", "น้องแทน (มั่นใจเต็มร้อย)"),
  B08: makeMascotDef("B02", "student-boy", "น้องวิน (ช่างสังเกต)"),
  B09: makeMascotDef("B01", "student-boy", "น้องปอม (ร่าเริง)"),
  B10: makeMascotDef("B02", "student-boy", "น้องแทน (จอมซน)"),

  // Girls
  G01: makeMascotDef("G01", "student-girl", "น้องพิม (สายเรียบร้อย มารยาทงาม)"),
  G02: makeMascotDef("G02", "student-girl", "น้องฟ้า (สาวสปอร์ตี้ขาลุย)"),
  G03: makeMascotDef("G01", "student-girl", "น้องแอน (คุณหนูสายดราม่า)"),
  G04: makeMascotDef("G02", "student-girl", "น้องพิม (ไหว้สวย)"),
  G05: makeMascotDef("G01", "student-girl", "น้องฟ้า (ขี้เล่น)"),
  G06: makeMascotDef("G02", "student-girl", "น้องแอน (ช่างเจรจา)"),
  G07: makeMascotDef("G01", "student-girl", "น้องพิม (ตั้งใจเรียน)"),
  G08: makeMascotDef("G02", "student-girl", "น้องฟ้า (แข็งแรง)"),
  G09: makeMascotDef("G01", "student-girl", "น้องแอน (น่ารัก)"),
  G10: makeMascotDef("G02", "student-girl", "น้องพิม (สดใส)"),

  // Teachers
  T01: makeMascotDef("T01", "female-teacher", "คุณครูเมย์ (คุณครูผู้หญิง)"),
  T02: makeMascotDef("T02", "male-teacher", "คุณครูบอส (คุณครูผู้ชาย)"),
};

/**
 * Computes 9-direction index (0..8) from relative vector (dx, dy)
 * 0: Top-Left (เงยซ้าย), 1: Top (เงยตรง), 2: Top-Right (เงยขวา)
 * 3: Mid-Left (หันซ้าย), 4: Center (มองตรง), 5: Mid-Right (หันขวา)
 * 6: Bottom-Left (ก้มซ้าย), 7: Bottom (ก้มตรง), 8: Bottom-Right (ก้มขวา)
 */
export function calculateMascotDirection(dx: number, dy: number, threshold = 45): number {
  const col = dx < -threshold ? 0 : dx > threshold ? 2 : 1;
  const row = dy < -threshold ? 0 : dy > threshold ? 2 : 1;
  return row * 3 + col;
}

/**
 * Predicts student gender from Thai prefixes, name keywords, or avatar preset
 */
export function detectStudentGender(name: string, avatar?: string): "ชาย" | "หญิง" {
  if (avatar) {
    const match = avatar.match(/(?:avatar|student)-?(\d+)/i);
    if (match) {
      const idx = parseInt(match[1], 10);
      if (idx >= 5 && idx <= 8) return "หญิง";
      if (idx >= 1 && idx <= 4) return "ชาย";
    }
    if (avatar.includes("girl") || avatar.includes("female") || avatar.includes("👩") || avatar.includes("👧")) {
      return "หญิง";
    }
    if (avatar.includes("boy") || avatar.includes("male") || avatar.includes("👦")) {
      return "ชาย";
    }
  }

  const trimmed = name.trim();
  if (/^(ด\.ญ\.?|ด\.ญ\s|เด็กหญิง|นางสาว|น\.ส\.|นาง)/.test(trimmed)) return "หญิง";
  if (/^(ด\.ช\.?|ด\.ช\s|เด็กชาย|นาย)/.test(trimmed)) return "ชาย";

  const femaleNamePatterns = [
    "กัญญารัตน์", "ฐิติมา", "ปรียาภรณ์", "วรรณิสา", "สุพรรณษา", "นลินี",
    "พิมพ์ชนก", "ศศิธร", "ณัฐธิดา", "ปวีณา", "ธิดารัตน์", "วรัญญา",
    "จิราภรณ์", "อรกัญญา", "ฟ้า", "เบลล์", "แอน", "พิม", "เมย์", "มิ้น"
  ];
  if (femaleNamePatterns.some((fn) => trimmed.includes(fn))) {
    return "หญิง";
  }

  return "ชาย";
}

/**
 * Strips Thai honorifics to get student first name
 */
export function extractStudentNickname(fullName: string): string {
  const prefixRegex = /^(เด็กชาย|เด็กหญิง|ด\.ช\.?|ด\.ญ\.?|นางสาว|น\.ส\.|นาย|นาง)\s*/;
  const withoutPrefix = fullName.trim().replace(prefixRegex, "").trim();
  return withoutPrefix.split(/\s+/)[0] || fullName.trim();
}

/**
 * Stable hash string for deterministic mascot assignment
 */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithSeed<T>(array: readonly T[], seedStr: string): T[] {
  const arr = [...array];
  let s = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = Math.imul(s ^ (s >>> 15), 2246822507) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Preset mapping for avatar-1 through avatar-8 & 3D models to Class+ kid mascots (src/lib/class-kid-avatar.ts)
export const PRESET_AVATAR_TO_MASCOT: Record<string, MascotId> = {
  // Boys (1-4)
  "avatar-1": "B01",
  "avatar-2": "B02",
  "avatar-3": "B03",
  "avatar-4": "B01",
  student_1: "B01",
  student_2: "B02",
  student_3: "B03",
  student_4: "B01",
  boy_classic: "B01",
  boy_scout: "B02",
  boy_sport: "B03",

  // Girls (5-8)
  "avatar-5": "G01",
  "avatar-6": "G02",
  "avatar-7": "G03",
  "avatar-8": "G01",
  girl_classic: "G01",
  girl_sweet: "G02",
  girl_mint: "G03",

  // 3D Primary Boy Models
  "primary-boy-1": "B01",
  "primary-boy-2": "B02",
  "primary-boy-3": "B03",
  "primary-boy-4": "B01",
  "primary-boy-5": "B02",
  "primary-boy-6": "B03",
  "primary-boy-7": "B01",
  "primary-boy-8": "B02",
  "primary-boy-9": "B03",
  "primary-boy-10": "B01",

  // 3D Primary Girl Models
  "primary-girl-1": "G01",
  "primary-girl-2": "G02",
  "primary-girl-3": "G03",
  "primary-girl-4": "G01",
  "primary-girl-5": "G02",
  "primary-girl-6": "G03",
  "primary-girl-7": "G01",
  "primary-girl-8": "G02",
  "primary-girl-9": "G03",
  "primary-girl-10": "G01",
};

/**
 * Universal & deterministic mascot resolver for any student across all classroom views
 * (Grid Card, Seating Chart, Student Detail Modal, Mascot Stage)
 */
export function resolveMascotForStudent(
  student: {
    id?: string | number;
    name?: string;
    number?: number | string;
    avatar?: string;
    photo?: string;
    gender?: "male" | "female" | "ชาย" | "หญิง";
    room?: string;
    mascotId?: MascotId;
  },
  customOverride?: MascotId,
  classKey?: string
): MascotId {
  // 1. Explicit override passed directly
  if (customOverride && MASCOTS_DATA[customOverride]) return customOverride;

  // 2. Student's explicit mascotId
  if (student.mascotId && MASCOTS_DATA[student.mascotId]) return student.mascotId;

  // 3. LocalStorage override check (preserves custom character pick by teacher)
  if (typeof window !== "undefined" && student.id) {
    try {
      const roomKey = student.room || classKey || "default";
      const s1 = localStorage.getItem(`classroom_mascot_overrides_${roomKey}`);
      const s2 = localStorage.getItem(`teacher_hub_mascot_overrides_${roomKey}`);
      const o1 = s1 ? JSON.parse(s1) : {};
      const o2 = s2 ? JSON.parse(s2) : {};
      const found = o1[String(student.id)] || o2[String(student.id)];
      if (found && MASCOTS_DATA[found as MascotId]) return found as MascotId;
    } catch {}
  }

  // 4. If avatar itself is directly a valid MascotId ("B01", "G02", "T01", etc.)
  if (student.avatar && (student.avatar in MASCOTS_DATA)) {
    return student.avatar as MascotId;
  }

  // 5. Preset direct mappings
  if (student.avatar && PRESET_AVATAR_TO_MASCOT[student.avatar]) {
    return PRESET_AVATAR_TO_MASCOT[student.avatar];
  }

  // 6. Regex for primary/secondary boy/girl models
  if (student.avatar) {
    const boyMatch = student.avatar.match(/(?:primary|secondary)-boy-(\d+)/i);
    if (boyMatch) {
      const num = parseInt(boyMatch[1], 10);
      return BOY_MASCOT_IDS[(num - 1) % BOY_MASCOT_IDS.length];
    }
    const girlMatch = student.avatar.match(/(?:primary|secondary)-girl-(\d+)/i);
    if (girlMatch) {
      const num = parseInt(girlMatch[1], 10);
      return GIRL_MASCOT_IDS[(num - 1) % GIRL_MASCOT_IDS.length];
    }
    const presetMatch = student.avatar.match(/(?:avatar|student)-?(\d+)/i);
    if (presetMatch) {
      const num = parseInt(presetMatch[1], 10);
      if (num <= 4) {
        return BOY_MASCOT_IDS[(num - 1) % BOY_MASCOT_IDS.length];
      } else {
        return GIRL_MASCOT_IDS[(num - 5) % GIRL_MASCOT_IDS.length];
      }
    }
  }

  // 7. Deterministic gender-based fallback by student number or id (STABLE, independent of other students)
  const isFemale =
    student.gender === "female" ||
    student.gender === "หญิง" ||
    detectStudentGender(student.name || "", student.avatar) === "หญิง";

  const numVal = Number(student.number);
  const seedNum = !isNaN(numVal) && numVal > 0
    ? numVal - 1
    : Math.abs(hashString(`${classKey || "room"}:${student.id || student.name || "st"}`));

  return isFemale
    ? GIRL_MASCOT_IDS[seedNum % GIRL_MASCOT_IDS.length]
    : BOY_MASCOT_IDS[seedNum % BOY_MASCOT_IDS.length];
}

/**
 * Deterministically assigns unique mascots to a classroom roster
 * Honors custom overrides first, then student's explicitly saved avatar/mascot,
 * then maps avatar presets, and only then falls back to gender-based stable assignment.
 */
export function assignClassroomMascots(
  classKey: string,
  students: Array<{ id: string; name: string; avatar?: string; number?: number; gender?: "ชาย" | "หญิง" }>,
  customOverrides?: Record<string, MascotId>
): Record<string, MascotId> {
  const result: Record<string, MascotId> = {};
  students.forEach((s) => {
    result[s.id] = resolveMascotForStudent(
      { ...s, room: classKey },
      customOverrides?.[s.id],
      classKey
    );
  });
  return result;
}
