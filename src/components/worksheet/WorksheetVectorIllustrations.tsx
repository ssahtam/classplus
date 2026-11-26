// 📌 หน้าที่: คลังภาพวาดเวกเตอร์การศึกษา (Educational SVG Vector Illustrations & Line-Art Engine)
// ใช้แทนอิโมจิทั้งหมดในใบงาน เพื่อให้ใบงานดูเป็นใบงานโรงเรียนจริง 100%
// - โหมดสี (Color): ภาพเวกเตอร์สีพาสเทลตัดเส้นคมชัด
// - โหมดขาวดำ/ระบายสี (Eco / Coloring Line-Art): ภาพลายเส้นขาวดำคมชัดสำหรับถ่ายเอกสารและให้นักเรียนระบายสีได้จริง

import React from "react";

export type VectorCategory =
  | "apple"
  | "orange"
  | "banana"
  | "grape"
  | "watermelon"
  | "strawberry"
  | "star"
  | "heart"
  | "flower"
  | "tree"
  | "fish"
  | "bird"
  | "chicken"
  | "egg"
  | "buffalo"
  | "snake"
  | "plate"
  | "elephant"
  | "turtle"
  | "dog"
  | "cat"
  | "rabbit"
  | "panda"
  | "tiger"
  | "sun"
  | "moon"
  | "planet"
  | "school"
  | "book"
  | "pencil"
  | "teacher"
  | "doctor"
  | "triangle"
  | "circle"
  | "square"
  | "cupcake"
  | "candy"
  | "car"
  | "butterfly"
  | "rocket"
  | "house";

/**
 * แปลงรหัสคำศัพท์หรือสัญลักษณ์เดิมให้เป็นชื่อภาพเวกเตอร์มาตรฐาน
 */
export function resolveVectorType(token?: string): VectorCategory {
  if (!token) return "star";
  const t = token.trim().toLowerCase();

  if (t.includes("🦋") || t.includes("butterfly") || t.includes("ผีเสื้อ")) return "butterfly";
  if (t.includes("🚀") || t.includes("rocket") || t.includes("จรวด")) return "rocket";
  if (t.includes("🏠") || t.includes("🏡") || t.includes("house") || t.includes("บ้าน")) return "house";
  if (t.includes("🍎") || t.includes("apple") || t.includes("แอปเปิล")) return "apple";
  if (t.includes("🍊") || t.includes("orange") || t.includes("ส้ม")) return "orange";
  if (t.includes("🍌") || t.includes("banana") || t.includes("กล้วย")) return "banana";
  if (t.includes("🍇") || t.includes("grape") || t.includes("องุ่น")) return "grape";
  if (t.includes("🍉") || t.includes("watermelon") || t.includes("แตงโม")) return "watermelon";
  if (t.includes("🍓") || t.includes("strawberry") || t.includes("สตรอว์เบอร์รี")) return "strawberry";
  if (t.includes("⭐") || t.includes("🌟") || t.includes("star") || t.includes("ดาว")) return "star";
  if (t.includes("❤️") || t.includes("🩷") || t.includes("heart") || t.includes("หัวใจ")) return "heart";
  if (t.includes("🌸") || t.includes("🌷") || t.includes("🌻") || t.includes("flower") || t.includes("ดอกไม้")) return "flower";
  if (t.includes("🌳") || t.includes("🌲") || t.includes("🌱") || t.includes("tree") || t.includes("ต้นไม้")) return "tree";
  if (t.includes("🐟") || t.includes("🐠") || t.includes("fish") || t.includes("ปลา")) return "fish";
  if (t.includes("🐦") || t.includes("🦆") || t.includes("bird") || t.includes("นก")) return "bird";
  if (t.includes("🐔") || t.includes("🐓") || t.includes("chicken") || t.includes("ไก่")) return "chicken";
  if (t.includes("🥚") || t.includes("egg") || t.includes("ไข่")) return "egg";
  if (t.includes("🐃") || t.includes("🐮") || t.includes("buffalo") || t.includes("ควาย")) return "buffalo";
  if (t.includes("🐍") || t.includes("snake") || t.includes("งู")) return "snake";
  if (t.includes("🍽") || t.includes("🥣") || t.includes("plate") || t.includes("จาน")) return "plate";
  if (t.includes("🐘") || t.includes("elephant") || t.includes("ช้าง")) return "elephant";
  if (t.includes("🐢") || t.includes("turtle") || t.includes("เต่า")) return "turtle";
  if (t.includes("🐶") || t.includes("🐕") || t.includes("dog") || t.includes("สุนัข") || t.includes("หมา")) return "dog";
  if (t.includes("🐱") || t.includes("🐈") || t.includes("cat") || t.includes("แมว")) return "cat";
  if (t.includes("🐰") || t.includes("🐇") || t.includes("rabbit") || t.includes("กระต่าย")) return "rabbit";
  if (t.includes("🐼") || t.includes("🐻") || t.includes("panda") || t.includes("หมี")) return "panda";
  if (t.includes("🐯") || t.includes("🦁") || t.includes("tiger") || t.includes("เสือ") || t.includes("สิงโต")) return "tiger";
  if (t.includes("🌞") || t.includes("☀️") || t.includes("sun") || t.includes("อาทิตย์")) return "sun";
  if (t.includes("🌙") || t.includes("moon") || t.includes("จันทร์")) return "moon";
  if (t.includes("🪐") || t.includes("🌍") || t.includes("🚀") || t.includes("planet") || t.includes("ดาวเคราะห์")) return "planet";
  if (t.includes("🏫") || t.includes("school") || t.includes("โรงเรียน")) return "school";
  if (t.includes("📚") || t.includes("📖") || t.includes("book") || t.includes("หนังสือ")) return "book";
  if (t.includes("✏️") || t.includes("✍️") || t.includes("pencil") || t.includes("ดินสอ")) return "pencil";
  if (t.includes("👩‍🏫") || t.includes("👨‍🏫") || t.includes("teacher") || t.includes("ครู")) return "teacher";
  if (t.includes("🩺") || t.includes("👩‍⚕️") || t.includes("doctor") || t.includes("หมอ")) return "doctor";
  if (t.includes("🔺") || t.includes("triangle") || t.includes("สามเหลี่ยม")) return "triangle";
  if (t.includes("🔵") || t.includes("🟢") || t.includes("🟡") || t.includes("circle") || t.includes("วงกลม")) return "circle";
  if (t.includes("🟦") || t.includes("🟥") || t.includes("square") || t.includes("สี่เหลี่ยม")) return "square";
  if (t.includes("🧁") || t.includes("🍰") || t.includes("🎂") || t.includes("cupcake") || t.includes("เค้ก")) return "cupcake";
  if (t.includes("🍬") || t.includes("🍭") || t.includes("candy") || t.includes("ลูกอม")) return "candy";
  if (t.includes("🚗") || t.includes("🚌") || t.includes("car") || t.includes("รถ")) return "car";

  return "star";
}

const KAWAII_CLIPART_MAP: Partial<Record<VectorCategory, string>> = {
  dog: "/worksheet-clipart/dog.png",
  cat: "/worksheet-clipart/cat.png",
  elephant: "/worksheet-clipart/elephant.png",
  rabbit: "/worksheet-clipart/rabbit.png",
  panda: "/worksheet-clipart/bear.png",
  tiger: "/worksheet-clipart/lion.png",
};

/**
 * สร้างโค้ด SVG หรือภาพการ์ตูน Kawaii Clipart มาตรฐานสำหรับแสดงผลทั้งบนหน้าเว็บและในหน้าต่างสั่งพิมพ์ A4 (Print Window)
 */
export function getWorksheetVectorSvgString(
  token?: string,
  size: number = 36,
  bwLineArt: boolean = false
): string {
  const type = resolveVectorType(token);
  const clipartImg = !bwLineArt ? KAWAII_CLIPART_MAP[type] : undefined;
  if (clipartImg) {
    return `<img src="${clipartImg}" alt="${type}" width="${size}" height="${size}" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;flex-shrink:0;mix-blend-mode:multiply;" />`;
  }
  const stroke = "#0f172a";
  const c = (hex: string) => (bwLineArt ? "#ffffff" : hex);
  const cSoft = (hex: string) => (bwLineArt ? "#f8fafc" : hex);

  let inner = "";

  switch (type) {
    case "apple":
      inner = `
        <path d="M32 14 C32 8, 38 6, 42 8 C40 13, 35 15, 32 14 Z" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M32 15 L32 8" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M32 16 C20 14, 12 24, 14 38 C16 50, 25 56, 32 53 C39 56, 48 50, 50 38 C52 24, 44 14, 32 16 Z" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M21 25 C18 30, 18 36, 20 41" stroke="${stroke}" stroke-width="2" stroke-linecap="round" fill="none"/>
      `;
      break;

    case "orange":
      inner = `
        <circle cx="32" cy="35" r="19" fill="${c("#fdba74")}" stroke="${stroke}" stroke-width="2.5"/>
        <path d="M32 16 C34 10, 42 9, 44 13 C40 16, 35 17, 32 16 Z" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="25" cy="30" r="1.5" fill="${stroke}"/>
        <circle cx="38" cy="28" r="1.5" fill="${stroke}"/>
        <circle cx="35" cy="42" r="1.5" fill="${stroke}"/>
      `;
      break;

    case "banana":
      inner = `
        <path d="M18 46 C30 52, 48 40, 50 18 C50 14, 46 13, 45 17 C41 33, 28 42, 16 40 C13 40, 14 44, 18 46 Z" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M22 43 C32 45, 43 36, 46 22" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      `;
      break;

    case "grape":
      inner = `
        <path d="M32 10 L32 18 M26 14 Q32 10 38 14" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <circle cx="24" cy="24" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="38" cy="24" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="31" cy="26" r="6.5" fill="${c("#c084fc")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="21" cy="35" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="31" cy="36" r="6.5" fill="${c("#c084fc")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="41" cy="35" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="26" cy="45" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="36" cy="45" r="6.5" fill="${c("#d8b4fe")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="31" cy="53" r="6.5" fill="${c("#c084fc")}" stroke="${stroke}" stroke-width="2.2"/>
      `;
      break;

    case "watermelon":
      inner = `
        <path d="M10 24 A22 22 0 0 0 54 24 Z" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M14 24 A18 18 0 0 0 50 24 Z" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="25" cy="31" r="1.8" fill="${stroke}"/>
        <circle cx="32" cy="35" r="1.8" fill="${stroke}"/>
        <circle cx="39" cy="31" r="1.8" fill="${stroke}"/>
      `;
      break;

    case "strawberry":
      inner = `
        <path d="M32 54 C20 48, 14 34, 18 22 C21 16, 43 16, 46 22 C50 34, 44 48, 32 54 Z" fill="${c("#fda4af")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M22 18 L32 12 L42 18 L36 22 L32 18 L28 22 Z" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="26" cy="30" r="1.5" fill="${stroke}"/>
        <circle cx="36" cy="29" r="1.5" fill="${stroke}"/>
        <circle cx="31" cy="38" r="1.5" fill="${stroke}"/>
        <circle cx="25" cy="42" r="1.5" fill="${stroke}"/>
        <circle cx="37" cy="41" r="1.5" fill="${stroke}"/>
      `;
      break;

    case "star":
      inner = `
        <polygon points="32,8 39,23 55,25 43,37 46,53 32,45 18,53 21,37 9,25 25,23" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      `;
      break;

    case "heart":
      inner = `
        <path d="M32 53 C32 53, 10 39, 10 23 C10 14, 18 10, 25 13 C29 15, 32 19, 32 19 C32 19, 35 15, 39 13 C46 10, 54 14, 54 23 C54 39, 32 53, 32 53 Z" fill="${c("#fda4af")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      `;
      break;

    case "flower":
      inner = `
        <circle cx="32" cy="16" r="8" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="46" cy="26" r="8" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="41" cy="43" r="8" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="23" cy="43" r="8" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="18" cy="26" r="8" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="32" cy="30" r="8" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "tree":
      inner = `
        <rect x="27" y="38" width="10" height="18" rx="2" fill="${c("#d6b48c")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="32" cy="24" r="15" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="21" cy="31" r="10" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="43" cy="31" r="10" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "fish":
      inner = `
        <path d="M46 32 L57 21 L55 32 L57 43 Z" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="29" cy="32" rx="19" ry="13" fill="${c("#bae6fd")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="19" cy="29" r="2.2" fill="${stroke}"/>
        <path d="M25 25 Q30 32 25 39" stroke="${stroke}" stroke-width="2" fill="none"/>
      `;
      break;

    case "bird":
    case "chicken":
      inner = `
        <path d="M24 16 C24 11, 28 11, 29 15 C31 11, 35 12, 34 17" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
        <ellipse cx="32" cy="36" rx="16" ry="14" fill="${c("#fef08a")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="25" cy="26" r="10" fill="${c("#fef08a")}" stroke="${stroke}" stroke-width="2.5"/>
        <polygon points="15,24 8,27 15,30" fill="${c("#fdba74")}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="22" cy="24" r="2" fill="${stroke}"/>
        <path d="M31 35 Q38 32 41 38 Q35 43 31 35 Z" fill="${cSoft("#fde047")}" stroke="${stroke}" stroke-width="2"/>
        <line x1="28" y1="50" x2="26" y2="57" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="36" y1="50" x2="38" y2="57" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/>
      `;
      break;

    case "egg":
      inner = `
        <path d="M32 10 C20 10, 14 26, 14 38 C14 50, 22 56, 32 56 C42 56, 50 50, 50 38 C50 26, 44 10, 32 10 Z" fill="${c("#fef3c7")}" stroke="${stroke}" stroke-width="2.5"/>
        <path d="M23 24 C20 30, 20 36, 22 42" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      `;
      break;

    case "buffalo":
      inner = `
        <path d="M16 22 C8 16, 8 8, 18 12 M48 22 C56 16, 56 8, 46 12" stroke="${stroke}" stroke-width="3" stroke-linecap="round" fill="none"/>
        <rect x="16" y="18" width="32" height="28" rx="12" fill="${c("#cbd5e1")}" stroke="${stroke}" stroke-width="2.5"/>
        <ellipse cx="32" cy="40" rx="13" ry="8" fill="${cSoft("#e2e8f0")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="24" cy="27" r="2.2" fill="${stroke}"/>
        <circle cx="40" cy="27" r="2.2" fill="${stroke}"/>
        <circle cx="27" cy="40" r="2" fill="${stroke}"/>
        <circle cx="37" cy="40" r="2" fill="${stroke}"/>
      `;
      break;

    case "snake":
      inner = `
        <path d="M14 48 C14 36, 28 36, 28 26 C28 16, 44 16, 44 28 C44 40, 34 46, 50 48" stroke="${stroke}" stroke-width="8" stroke-linecap="round" fill="none"/>
        <path d="M14 48 C14 36, 28 36, 28 26 C28 16, 44 16, 44 28 C44 40, 34 46, 50 48" stroke="${c("#86efac")}" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <circle cx="43" cy="21" r="6" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="45" cy="19" r="1.5" fill="${stroke}"/>
      `;
      break;

    case "plate":
      inner = `
        <ellipse cx="32" cy="34" rx="22" ry="15" fill="${c("#e0f2fe")}" stroke="${stroke}" stroke-width="2.5"/>
        <ellipse cx="32" cy="34" rx="14" ry="9" fill="${c("#ffffff")}" stroke="${stroke}" stroke-width="2"/>
      `;
      break;

    case "elephant":
      inner = `
        <circle cx="15" cy="28" r="10" fill="${c("#cbd5e1")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="49" cy="28" r="10" fill="${c("#cbd5e1")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="32" cy="28" r="14" fill="${c("#e2e8f0")}" stroke="${stroke}" stroke-width="2.5"/>
        <path d="M29 32 C29 44, 24 49, 20 46" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <circle cx="26" cy="25" r="2" fill="${stroke}"/>
        <circle cx="38" cy="25" r="2" fill="${stroke}"/>
      `;
      break;

    case "turtle":
      inner = `
        <circle cx="50" cy="32" r="6" fill="${c("#bbf7d0")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="52" cy="30" r="1.5" fill="${stroke}"/>
        <path d="M12 36 A18 16 0 0 1 46 36 Z" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="16" y="36" width="5" height="9" rx="2" fill="${c("#bbf7d0")}" stroke="${stroke}" stroke-width="2.2"/>
        <rect x="36" y="36" width="5" height="9" rx="2" fill="${c("#bbf7d0")}" stroke="${stroke}" stroke-width="2.2"/>
      `;
      break;

    case "dog":
      inner = `
        <ellipse cx="16" cy="26" rx="5" ry="10" fill="${c("#fed7aa")}" stroke="${stroke}" stroke-width="2.3"/>
        <ellipse cx="48" cy="26" rx="5" ry="10" fill="${c("#fed7aa")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="32" cy="30" r="14" fill="${c("#ffedd5")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="26" cy="27" r="2" fill="${stroke}"/>
        <circle cx="38" cy="27" r="2" fill="${stroke}"/>
        <ellipse cx="32" cy="33" rx="3.5" ry="2.5" fill="${stroke}"/>
        <path d="M28 38 Q32 41 36 38" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round"/>
      `;
      break;

    case "cat":
      inner = `
        <polygon points="16,24 18,10 28,18" fill="${c("#fde68a")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <polygon points="48,24 46,10 36,18" fill="${c("#fde68a")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <circle cx="32" cy="32" r="14" fill="${c("#fef3c7")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="26" cy="29" r="2" fill="${stroke}"/>
        <circle cx="38" cy="29" r="2" fill="${stroke}"/>
        <polygon points="30,33 34,33 32,36" fill="${stroke}"/>
        <line x1="12" y1="32" x2="21" y2="33" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="52" y1="32" x2="43" y2="33" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
      `;
      break;

    case "rabbit":
      inner = `
        <ellipse cx="25" cy="16" rx="4" ry="10" fill="${c("#fce7f3")}" stroke="${stroke}" stroke-width="2.3"/>
        <ellipse cx="39" cy="16" rx="4" ry="10" fill="${c("#fce7f3")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="32" cy="35" r="13" fill="${c("#ffffff")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="27" cy="32" r="2" fill="${stroke}"/>
        <circle cx="37" cy="32" r="2" fill="${stroke}"/>
        <circle cx="32" cy="36" r="2" fill="${c("#f472b6")}" stroke="${stroke}" stroke-width="1.5"/>
      `;
      break;

    case "panda":
      inner = `
        <circle cx="19" cy="17" r="5" fill="${stroke}"/>
        <circle cx="45" cy="17" r="5" fill="${stroke}"/>
        <circle cx="32" cy="32" r="15" fill="#ffffff" stroke="${stroke}" stroke-width="2.5"/>
        <ellipse cx="25" cy="29" rx="4" ry="3" fill="${stroke}"/>
        <ellipse cx="39" cy="29" rx="4" ry="3" fill="${stroke}"/>
        <circle cx="32" cy="35" r="2.5" fill="${stroke}"/>
      `;
      break;

    case "tiger":
      inner = `
        <circle cx="19" cy="17" r="5" fill="${c("#fdba74")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="45" cy="17" r="5" fill="${c("#fdba74")}" stroke="${stroke}" stroke-width="2.3"/>
        <circle cx="32" cy="32" r="15" fill="${c("#fed7aa")}" stroke="${stroke}" stroke-width="2.5"/>
        <line x1="32" y1="17" x2="32" y2="23" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="17" y1="30" x2="22" y2="30" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="47" y1="30" x2="42" y2="30" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/>
        <circle cx="26" cy="29" r="2" fill="${stroke}"/>
        <circle cx="38" cy="29" r="2" fill="${stroke}"/>
        <polygon points="30,34 34,34 32,37" fill="${stroke}"/>
      `;
      break;

    case "sun":
      inner = `
        <circle cx="32" cy="32" r="12" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.5"/>
        <line x1="32" y1="8" x2="32" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="32" y1="49" x2="32" y2="56" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="8" y1="32" x2="15" y2="32" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="49" y1="32" x2="56" y2="32" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="15" y1="15" x2="20" y2="20" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="44" y1="44" x2="49" y2="49" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="49" y1="15" x2="44" y2="20" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="20" y1="44" x2="15" y2="49" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
      `;
      break;

    case "moon":
      inner = `
        <path d="M38 12 A18 18 0 1 0 50 44 A14 14 0 1 1 38 12 Z" fill="${c("#fef08a")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      `;
      break;

    case "planet":
      inner = `
        <circle cx="32" cy="32" r="13" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.5"/>
        <ellipse cx="32" cy="32" rx="24" ry="7" transform="rotate(-20 32 32)" fill="none" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "school":
      inner = `
        <polygon points="32,10 10,24 54,24" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="14" y="24" width="36" height="28" fill="${c("#fef3c7")}" stroke="${stroke}" stroke-width="2.5"/>
        <rect x="27" y="38" width="10" height="14" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="32" cy="19" r="3" fill="#ffffff" stroke="${stroke}" stroke-width="2"/>
      `;
      break;

    case "book":
      inner = `
        <path d="M12 18 Q22 15 32 19 Q42 15 52 18 L52 46 Q42 43 32 47 Q22 43 12 46 Z" fill="${c("#dbeafe")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <line x1="32" y1="19" x2="32" y2="47" stroke="${stroke}" stroke-width="2.3"/>
      `;
      break;

    case "pencil":
      inner = `
        <polygon points="14,50 20,38 44,14 50,20 26,44" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="14,50 18,42 22,46" fill="${stroke}"/>
      `;
      break;

    case "teacher":
    case "doctor":
      inner = `
        <circle cx="32" cy="22" r="10" fill="${c("#fed7aa")}" stroke="${stroke}" stroke-width="2.5"/>
        <path d="M16 52 C16 40, 48 40, 48 52 Z" fill="${c(type === "doctor" ? "#e0f2fe" : "#e2e8f0")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="28" cy="21" r="1.5" fill="${stroke}"/>
        <circle cx="36" cy="21" r="1.5" fill="${stroke}"/>
        <path d="M29 26 Q32 28 35 26" stroke="${stroke}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      `;
      break;

    case "triangle":
      inner = `
        <polygon points="32,12 52,48 12,48" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      `;
      break;

    case "circle":
      inner = `
        <circle cx="32" cy="32" r="18" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "square":
      inner = `
        <rect x="14" y="14" width="36" height="36" rx="4" fill="${c("#86efac")}" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "cupcake":
      inner = `
        <polygon points="20,34 44,34 40,52 24,52" fill="${c("#fed7aa")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M16 34 C16 24, 24 20, 32 20 C40 20, 48 24, 48 34 Z" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="32" cy="16" r="4" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.2"/>
      `;
      break;

    case "candy":
      inner = `
        <polygon points="10,24 20,32 10,40" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <polygon points="54,24 44,32 54,40" fill="${c("#fbcfe8")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <circle cx="32" cy="32" r="12" fill="${c("#fda4af")}" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "car":
      inner = `
        <path d="M12 38 L18 24 L44 24 L52 38 L54 46 L10 46 Z" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="21" y="27" width="10" height="9" rx="2" fill="#ffffff" stroke="${stroke}" stroke-width="1.8"/>
        <rect x="34" y="27" width="10" height="9" rx="2" fill="#ffffff" stroke="${stroke}" stroke-width="1.8"/>
        <circle cx="21" cy="46" r="6" fill="#ffffff" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="43" cy="46" r="6" fill="#ffffff" stroke="${stroke}" stroke-width="2.5"/>
      `;
      break;

    case "butterfly":
      inner = `
        <path d="M30 28 C20 12, 8 10, 10 24 C11 32, 20 34, 30 33 Z" fill="${c("#f9a8d4")}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M34 28 C44 12, 56 10, 54 24 C53 32, 44 34, 34 33 Z" fill="${c("#f9a8d4")}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M30 35 C18 35, 12 43, 16 50 C20 56, 28 52, 30 42 Z" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M34 35 C46 35, 52 43, 48 50 C44 56, 36 52, 34 42 Z" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="19" cy="23" r="3.5" fill="${c("#fef08a")}" stroke="${stroke}" stroke-width="1.8"/>
        <circle cx="45" cy="23" r="3.5" fill="${c("#fef08a")}" stroke="${stroke}" stroke-width="1.8"/>
        <ellipse cx="32" cy="34" rx="3.5" ry="13" fill="${c("#fdba74")}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="32" cy="19" r="5" fill="${c("#fde68a")}" stroke="${stroke}" stroke-width="2.2"/>
        <path d="M30 14 Q26 8 22 10 M34 14 Q38 8 42 10" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round"/>
      `;
      break;

    case "rocket":
      inner = `
        <path d="M32 8 C42 18, 43 36, 40 46 L24 46 C21 36, 22 18, 32 8 Z" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="32" cy="27" r="6.5" fill="${c("#bae6fd")}" stroke="${stroke}" stroke-width="2.3"/>
        <path d="M24 36 L14 48 L24 45 Z" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M40 36 L50 48 L40 45 Z" fill="${c("#fde047")}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M27 46 Q32 58 37 46 Z" fill="${c("#fb923c")}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
      `;
      break;

    case "house":
      inner = `
        <polygon points="32,10 10,28 54,28" fill="${c("#fca5a5")}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="16" y="28" width="32" height="26" rx="2" fill="${c("#fef3c7")}" stroke="${stroke}" stroke-width="2.5"/>
        <rect x="28" y="38" width="9" height="16" rx="2" fill="${c("#93c5fd")}" stroke="${stroke}" stroke-width="2.2"/>
        <rect x="20" y="33" width="6" height="6" fill="#ffffff" stroke="${stroke}" stroke-width="1.8"/>
        <rect x="39" y="33" width="6" height="6" fill="#ffffff" stroke="${stroke}" stroke-width="1.8"/>
      `;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" style="display:inline-block;vertical-align:middle;flex-shrink:0;">${inner}</svg>`;
}

/**
 * สร้าง SVG เหรียญกษาปณ์ไทยเสมือนจริง (1, 2, 5, 10 บาท) สำหรับโจทย์คณิตศาสตร์เรื่องเงิน
 */
export function getThaiCoinSvgString(value: number, size: number = 38, bwLineArt: boolean = false): string {
  const stroke = "#0f172a";
  const outerFill = bwLineArt
    ? "#ffffff"
    : value === 10
    ? "#cbd5e1"
    : value === 2
    ? "#fde68a"
    : "#e2e8f0";
  const innerFill = bwLineArt
    ? "#ffffff"
    : value === 10
    ? "#f59e0b"
    : value === 5
    ? "#f8fafc"
    : "#f1f5f9";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" style="display:inline-block;vertical-align:middle;">
    <circle cx="24" cy="24" r="21" fill="${outerFill}" stroke="${stroke}" stroke-width="2.2"/>
    <circle cx="24" cy="24" r="15" fill="${innerFill}" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="${value === 5 ? "4 2" : "none"}"/>
    <text x="24" y="26" text-anchor="middle" font-size="13" font-weight="800" fill="${stroke}">${value}</text>
    <text x="24" y="35" text-anchor="middle" font-size="7.5" font-weight="700" fill="${stroke}">บาท</text>
  </svg>`;
}

/**
 * React Component สำหรับแสดงภาพเวกเตอร์การศึกษาแทนอิโมจิในหน้า Live A4 Preview
 */
export function WorksheetVectorIcon({
  token,
  size = 36,
  bwLineArt = false,
  className = "",
}: {
  token?: string;
  size?: number;
  bwLineArt?: boolean;
  className?: string;
}) {
  const svgHtml = getWorksheetVectorSvgString(token, size, bwLineArt);
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}

/**
 * React Component สำหรับแสดงเหรียญบาทไทยเสมือนจริง
 */
export function WorksheetThaiCoinIcon({
  value,
  size = 38,
  bwLineArt = false,
}: {
  value: number;
  size?: number;
  bwLineArt?: boolean;
}) {
  const svgHtml = getThaiCoinSvgString(value, size, bwLineArt);
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}
