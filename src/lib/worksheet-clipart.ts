// 📌 หน้าที่: คลังภาพการ์ตูนสำหรับใบงานสร้างสรรค์ (Kids Worksheet Clipart Library)
// แนวคิดเดียวกับ Canva / Eduora: วาดภาพการ์ตูนเตรียมไว้ล่วงหน้า แล้วให้ระบบหยิบมาวางลงช่องเทมเพลตอัตโนมัติ
// - CLIPART: ภาพการ์ตูนสี (ใช้ในโจทย์ I Spy, วาดอีกครึ่ง, ภาพเริ่มต้นเรื่องเล่า)
// - COLORING_PAGES: ภาพลายเส้นขาวดำขนาดใหญ่สำหรับระบายสี
// ถ้าไฟล์ภาพยังไม่มี ระบบจะ fallback ไปใช้ภาพเวกเตอร์ SVG (WorksheetVectorIcon) ด้วย token ภาษาไทย

export const CLIPART_BASE_PATH = "/worksheet-clipart";

export const CLIPART_LIBRARY: Record<string, { name: string; token: string; img?: string }> = {
  dog: { name: "สุนัข", token: "🐶 สุนัข", img: "dog.png" },
  cat: { name: "แมว", token: "🐱 แมว", img: "cat.png" },
  elephant: { name: "ช้าง", token: "🐘 ช้าง", img: "elephant.png" },
  lion: { name: "สิงโต", token: "🦁 สิงโต", img: "lion.png" },
  rabbit: { name: "กระต่าย", token: "🐰 กระต่าย", img: "rabbit.png" },
  bear: { name: "หมี", token: "🐻 หมี", img: "bear.png" },
  fish: { name: "ปลา", token: "🐟 ปลา" },
  butterfly: { name: "ผีเสื้อ", token: "🌸 ผีเสื้อ" },
  apple: { name: "แอปเปิล", token: "🍎 แอปเปิล" },
  banana: { name: "กล้วย", token: "🍌 กล้วย" },
  car: { name: "รถยนต์", token: "🚗 รถ" },
  rocket: { name: "จรวด", token: "🚀 จรวด" },
  house: { name: "บ้าน", token: "🏫 บ้าน" },
  tree: { name: "ต้นไม้", token: "🌳 ต้นไม้" },
};

export type ClipartKey = string;

export const COLORING_PAGES = {
  butterfly: { name: "ผีเสื้อแสนสวย", file: "color-butterfly.png", token: "🌸 ผีเสื้อ" },
  house: { name: "บ้านแสนสุข", file: "color-house.png", token: "🏫 บ้าน" },
  ocean: { name: "โลกใต้ทะเล", file: "color-ocean.png", token: "🐟 ปลา" },
  space: { name: "ผจญภัยอวกาศ", file: "color-space.png", token: "🚀 จรวด" },
  garden: { name: "สวนดอกไม้", file: "color-garden.png", token: "🌸 ดอกไม้" },
  elephant: { name: "ช้างน้อยเล่นน้ำ", file: "color-elephant.png", token: "🐘 ช้าง" },
} as const;

export type ColoringPageKey = keyof typeof COLORING_PAGES;

export function isClipartKey(key: string): key is ClipartKey {
  return key in CLIPART_LIBRARY;
}

export function isColoringKey(key: string): key is ColoringPageKey {
  return key in COLORING_PAGES;
}

export function getClipartUrl(key: string): string | null {
  const item = CLIPART_LIBRARY[key];
  return item?.img ? `${CLIPART_BASE_PATH}/${item.img}` : null;
}

/** รายชื่อภาพการ์ตูนที่มีไฟล์ภาพจริงพร้อมใช้ (ใช้สุ่มในระบบ Variation) */
export const CLIPART_WITH_IMAGES: string[] = Object.keys(CLIPART_LIBRARY).filter(
  (k) => !!CLIPART_LIBRARY[k].img
);

export function getColoringUrl(key: string): string {
  const page = isColoringKey(key) ? COLORING_PAGES[key] : null;
  return `${CLIPART_BASE_PATH}/${page ? page.file : `color-${key}.png`}`;
}

export function getClipartName(key: string): string {
  if (key in CLIPART_LIBRARY) return CLIPART_LIBRARY[key].name;
  if (isColoringKey(key)) return COLORING_PAGES[key].name;
  return key;
}

export function getClipartToken(key: string): string {
  if (key in CLIPART_LIBRARY) return CLIPART_LIBRARY[key].token;
  if (isColoringKey(key)) return COLORING_PAGES[key].token;
  return key;
}

/**
 * สร้างตำแหน่งกระจายภาพแบบสุ่มคงที่ (deterministic) สำหรับกิจกรรม I Spy
 * ให้ผลเหมือนกันทั้งบนหน้าจอและหน้าพิมพ์ A4
 */
export function buildISpyLayout(
  clipartList: string[],
  counts: number[],
  seed: number = 7
): { key: string; token: string; x: number; y: number; rotate: number; scale: number }[] {
  const items: string[] = [];
  clipartList.forEach((k, i) => {
    for (let n = 0; n < (counts[i] || 0); n++) items.push(k);
  });

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Shuffle items
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  const cols = 6;
  const rows = Math.max(3, Math.ceil(items.length / cols));
  const cells = Array.from({ length: cols * rows }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  return items.map((key, i) => {
    const cell = cells[i];
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    const x = 12 + ((c + 0.2 + rand() * 0.6) / cols) * 76;
    const y = 16 + ((r + 0.2 + rand() * 0.6) / rows) * 68;
    return {
      key,
      token: getClipartToken(key),
      x: Math.max(12, Math.min(x, 88)),
      y: Math.max(16, Math.min(y, 84)),
      rotate: Math.round((rand() - 0.5) * 26),
      scale: 0.9 + rand() * 0.25,
    };
  });
}
