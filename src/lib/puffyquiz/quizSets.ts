export interface QuizQuestion {
  id: string;
  question: string;
  questionImage?: string;
  options: [string, string, string, string]; // ▲ แดง, ◆ น้ำเงิน, ● เหลือง, ■ เขียว
  optionImages?: [string | undefined, string | undefined, string | undefined, string | undefined];
  correctIndex: number; // 0..3
  timeLimitSec: number;
  explanation: string;
}

export interface QuizSet {
  id: string;
  title: string;
  category: string;
  description: string;
  avatarId: number;
  questions: QuizQuestion[];
}

// Helper to convert inline SVG string into a crisp data:image/svg+xml URL
function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export interface CartoonImagePreset {
  id: string;
  label: string;
  url: string;
}

// Built-in Japanese Gag-Cartoon style SVG illustrations for questions & choices
export const PRESET_CARTOON_IMAGES: CartoonImagePreset[] = [
  {
    id: 'elephant',
    label: 'ช้างแก้มป่อง',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#E0F2FE"/>
        <ellipse cx="42" cy="62" rx="24" ry="30" fill="#94A3B8" stroke="#18181B" stroke-width="5"/>
        <ellipse cx="118" cy="62" rx="24" ry="30" fill="#94A3B8" stroke="#18181B" stroke-width="5"/>
        <circle cx="80" cy="62" r="34" fill="#CBD5E1" stroke="#18181B" stroke-width="5"/>
        <circle cx="66" cy="52" r="5" fill="#18181B"/>
        <circle cx="94" cy="52" r="5" fill="#18181B"/>
        <ellipse cx="56" cy="66" rx="8" ry="5" fill="#FF6B81"/>
        <ellipse cx="104" cy="66" rx="8" ry="5" fill="#FF6B81"/>
        <path d="M74 62 C74 88, 96 92, 96 76" fill="none" stroke="#18181B" stroke-width="8" stroke-linecap="round"/>
        <path d="M74 62 C74 88, 96 92, 96 76" fill="none" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'kangaroo',
    label: 'จิงโจ้เด้งดึ๋ง',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#FEF3C7"/>
        <path d="M58 40 L48 12 L68 28 Z" fill="#F59E0B" stroke="#18181B" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M102 40 L112 12 L92 28 Z" fill="#F59E0B" stroke="#18181B" stroke-width="4.5" stroke-linejoin="round"/>
        <circle cx="80" cy="66" r="32" fill="#FBBF24" stroke="#18181B" stroke-width="5"/>
        <circle cx="67" cy="58" r="5" fill="#18181B"/>
        <circle cx="93" cy="58" r="5" fill="#18181B"/>
        <ellipse cx="56" cy="70" rx="7" ry="4.5" fill="#FF6B81"/>
        <ellipse cx="104" cy="70" rx="7" ry="4.5" fill="#FF6B81"/>
        <ellipse cx="80" cy="68" rx="6" ry="4" fill="#18181B"/>
        <path d="M70 78 Q80 86 90 78" fill="none" stroke="#18181B" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'mars',
    label: 'ดาวอังคารสีแดง',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#1E1B4B"/>
        <circle cx="30" cy="26" r="3" fill="#FFD43B"/>
        <circle cx="132" cy="34" r="4" fill="#FFD43B"/>
        <circle cx="125" cy="92" r="2.5" fill="#FFFFFF"/>
        <circle cx="80" cy="60" r="38" fill="#FF4757" stroke="#18181B" stroke-width="5"/>
        <circle cx="62" cy="42" r="7" fill="#D63031" opacity="0.6"/>
        <circle cx="100" cy="48" r="5" fill="#D63031" opacity="0.6"/>
        <circle cx="68" cy="58" r="5" fill="#18181B"/>
        <circle cx="92" cy="58" r="5" fill="#18181B"/>
        <ellipse cx="56" cy="68" rx="7" ry="4" fill="#FFD43B"/>
        <ellipse cx="104" cy="68" rx="7" ry="4" fill="#FFD43B"/>
        <path d="M72 72 Q80 80 88 72" fill="none" stroke="#18181B" stroke-width="4.5" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'saturn',
    label: 'ดาวเสาร์มีวงแหวน',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#1E1B4B"/>
        <circle cx="80" cy="60" r="28" fill="#FFD43B" stroke="#18181B" stroke-width="5"/>
        <ellipse cx="80" cy="62" rx="56" ry="14" fill="none" stroke="#FF9F43" stroke-width="7" transform="rotate(-15 80 62)"/>
        <ellipse cx="80" cy="62" rx="56" ry="14" fill="none" stroke="#18181B" stroke-width="3" transform="rotate(-15 80 62)"/>
        <circle cx="71" cy="54" r="4" fill="#18181B"/>
        <circle cx="89" cy="54" r="4" fill="#18181B"/>
      </svg>
    `),
  },
  {
    id: 'shrimp',
    label: 'กุ้งแก้มป่อง',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#E0F7FA"/>
        <path d="M45 78 C45 36, 115 36, 115 72 C115 92, 85 95, 75 78" fill="#FF7675" stroke="#18181B" stroke-width="5" stroke-linecap="round"/>
        <path d="M62 42 C62 32, 72 32, 72 42 C72 32, 82 32, 82 42 C82 52, 72 58, 72 58 C72 58, 62 52, 62 42 Z" fill="#FF4757" stroke="#18181B" stroke-width="3"/>
        <circle cx="58" cy="62" r="4.5" fill="#18181B"/>
        <path d="M44 58 Q25 45 18 52" fill="none" stroke="#18181B" stroke-width="3.5" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'tree_o2',
    label: 'ต้นไม้คายออกซิเจน',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#ECFDF5"/>
        <rect x="70" y="70" width="20" height="36" fill="#B46900" stroke="#18181B" stroke-width="4.5"/>
        <circle cx="80" cy="48" r="32" fill="#2ED573" stroke="#18181B" stroke-width="5"/>
        <circle cx="56" cy="58" r="22" fill="#2ED573" stroke="#18181B" stroke-width="4.5"/>
        <circle cx="104" cy="58" r="22" fill="#2ED573" stroke="#18181B" stroke-width="4.5"/>
        <circle cx="70" cy="50" r="4.5" fill="#18181B"/>
        <circle cx="90" cy="50" r="4.5" fill="#18181B"/>
        <ellipse cx="60" cy="58" rx="6" ry="4" fill="#FF6B81"/>
        <ellipse cx="100" cy="58" rx="6" ry="4" fill="#FF6B81"/>
        <path d="M73 60 Q80 68 87 60" fill="none" stroke="#18181B" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'triangle_180',
    label: 'สามเหลี่ยม 180°',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#FFF5F5"/>
        <polygon points="80,16 134,100 26,100" fill="#FF4757" stroke="#18181B" stroke-width="5" stroke-linejoin="round"/>
        <circle cx="70" cy="68" r="4.5" fill="#FFFFFF"/>
        <circle cx="90" cy="68" r="4.5" fill="#FFFFFF"/>
        <path d="M72 82 Q80 90 88 82" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'square_box',
    label: 'สี่เหลี่ยมจัตุรัส 8 ซม.',
    url: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120">
        <rect width="160" height="120" rx="20" fill="#F0FDF4"/>
        <rect x="44" y="24" width="72" height="72" rx="10" fill="#2ED573" stroke="#18181B" stroke-width="5"/>
        <circle cx="68" cy="56" r="4.5" fill="#18181B"/>
        <circle cx="92" cy="56" r="4.5" fill="#18181B"/>
        <path d="M70 70 Q80 78 90 70" fill="none" stroke="#18181B" stroke-width="4" stroke-linecap="round"/>
        <text x="80" y="18" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="13" fill="#18181B">8 cm</text>
      </svg>
    `),
  },
];

// Compress uploaded image File to a lightweight Data URL (max 640px) so it syncs fast and saves in localStorage
export function compressImageFileToDataUrl(file: File, maxDim: number = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const DEFAULT_QUIZ_SETS: QuizSet[] = [
  {
    id: 'sci-gag-1',
    title: 'วิทยาศาสตร์สุดป่วน & ความรู้รอบตัวฮาเฮ',
    category: 'วิทยาศาสตร์ · ประถม-มัธยม',
    description: 'คำถามวิทย์ใกล้ตัวสุดกวน พร้อมรูปประกอบการ์ตูนแก๊กญี่ปุ่น ชวนเด็กๆ ลุ้นตัวโก่งหน้าห้องเรียน!',
    avatarId: 0,
    questions: [
      {
        id: 'q1',
        question: 'สัตว์ชนิดใดต่อไปนี้ "กระโดดไม่ได้" เลยแม้แต่นิดเดียว?',
        questionImage: PRESET_CARTOON_IMAGES[0].url,
        options: ['จิงโจ้แคระ', 'ช้าง', 'ฮิปโปโปเตมัส', 'หมีขั้วโลก'],
        optionImages: [
          PRESET_CARTOON_IMAGES[1].url,
          PRESET_CARTOON_IMAGES[0].url,
          undefined,
          undefined,
        ],
        correctIndex: 1,
        timeLimitSec: 15,
        explanation: 'ช้างเป็นสัตว์เลี้ยงลูกด้วยนมขนาดใหญ่ที่กระดูกข้อเท้าและน้ำหนักตัวทำให้ไม่สามารถกระโดดลอยทั้ง 4 ขาพร้อมกันได้!',
      },
      {
        id: 'q2',
        question: 'ดาวเคราะห์ดวงใดในระบบสุริยะที่ได้ฉายาว่า "ดาวเคราะห์สีแดง"?',
        questionImage: PRESET_CARTOON_IMAGES[2].url,
        options: ['ดาวอังคาร (Mars)', 'ดาวพฤหัสบดี (Jupiter)', 'ดาวศุกร์ (Venus)', 'ดาวเสาร์ (Saturn)'],
        optionImages: [
          PRESET_CARTOON_IMAGES[2].url,
          undefined,
          undefined,
          PRESET_CARTOON_IMAGES[3].url,
        ],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: 'พื้นผิวดาวอังคารเต็มไปด้วยฝุ่นสนิมเหล็ก (Iron Oxide) จึงมองเห็นเป็นสีแดงอมส้มชัดเจน!',
      },
      {
        id: 'q3',
        question: 'หัวใจของ "กุ้ง" อยู่ส่วนไหนของร่างกาย?',
        questionImage: PRESET_CARTOON_IMAGES[4].url,
        options: ['อยู่ที่ปลายหาง', 'อยู่ที่ก้ามข้างขวา', 'อยู่ที่หัว', 'อยู่ที่หนวด'],
        correctIndex: 2,
        timeLimitSec: 15,
        explanation: 'กุ้งมีอวัยวะสำคัญรวมถึงหัวใจและกระเพาะอาหารอยู่ในส่วนหัว (Cephalothorax) นั่นเอง!',
      },
      {
        id: 'q4',
        question: 'ก๊าซชนิดใดที่ต้นไม้ปล่อยออกมาตอนกลางวันจากกระบวนการสังเคราะห์ด้วยแสง?',
        questionImage: PRESET_CARTOON_IMAGES[5].url,
        options: ['คาร์บอนไดออกไซด์', 'ไนโตรเจน', 'ฮีเลียม', 'ออกซิเจน'],
        correctIndex: 3,
        timeLimitSec: 15,
        explanation: 'พืชดูดคาร์บอนไดออกไซด์และคายก๊าซออกซิเจนออกมาช่วยให้พวกเราหายใจสดชื่น!',
      },
      {
        id: 'q5',
        question: 'เสียงเดินทางผ่านตัวกลางชนิดใดได้ "เร็วที่สุด"?',
        options: ['สุญญากาศ (อวกาศ)', 'อากาศในห้องเรียน', 'น้ำทะเล', 'แท่งเหล็ก (ของแข็ง)'],
        correctIndex: 3,
        timeLimitSec: 15,
        explanation: 'เสียงเดินทางในของแข็ง (เช่น เหล็ก) ได้เร็วกว่าในของเหลวและก๊าซ เพราะอนุภาคอยู่ชิดกันมาก!',
      },
      {
        id: 'q6',
        question: 'อวัยวะใดในร่างกายมนุษย์ที่สามารถ "งอกฟื้นฟูตัวเอง" กลับมาขนาดเดิมได้เกือบสมบูรณ์?',
        options: ['ตับ', 'ม้าม', 'ปอด', 'ไต'],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: 'ตับเป็นอวัยวะภายในเพียงชนิดเดียวของมนุษย์ที่เซลล์สามารถแบ่งตัวฟื้นฟูกลับมาขนาดเดิมได้อย่างน่าทึ่ง!',
      },
    ],
  },
  {
    id: 'math-geo-2',
    title: 'คณิตคิดไว & มิติเรขาคณิตมหาสนุก',
    category: 'คณิตศาสตร์ · แข่งสปีดความเร็ว',
    description: 'ฝึกสมองประลองความไวกับโจทย์เรขาคณิตและตัวเลขเจ้าปัญญา!',
    avatarId: 2,
    questions: [
      {
        id: 'm1',
        question: 'ผลรวมมุมภายในของ "รูปสามเหลี่ยม (▲)" ทุกชนิดมีค่าเท่ากับกี่องศาเสมอ?',
        questionImage: PRESET_CARTOON_IMAGES[6].url,
        options: ['90 องศา', '180 องศา', '270 องศา', '360 องศา'],
        correctIndex: 1,
        timeLimitSec: 15,
        explanation: 'ไม่ว่าจะเป็นสามเหลี่ยมด้านเท่า หน้าจั่ว หรือมุมฉาก มุมภายในรวมกันได้ 180 องศาเสมอ!',
      },
      {
        id: 'm2',
        question: 'ถ้าซื้อขนมปังแก้มป่อง 3 ชิ้น ราคาชิ้นละ 15 บาท จ่ายด้วยแบงก์ 100 บาท จะได้เงินทอนกี่บาท?',
        options: ['45 บาท', '50 บาท', '55 บาท', '65 บาท'],
        correctIndex: 2,
        timeLimitSec: 15,
        explanation: 'ขนมปัง 3 x 15 = 45 บาท ดังนั้น 100 - 45 = ได้เงินทอน 55 บาท!',
      },
      {
        id: 'm3',
        question: 'รูปสี่เหลี่ยมจัตุรัสที่มีความยาวด้านละ 8 เซนติเมตร จะมี "ความยาวรอบรูป" เท่าใด?',
        questionImage: PRESET_CARTOON_IMAGES[7].url,
        options: ['16 เซนติเมตร', '24 เซนติเมตร', '64 เซนติเมตร', '32 เซนติเมตร'],
        correctIndex: 3,
        timeLimitSec: 15,
        explanation: 'ความยาวรอบรูปสี่เหลี่ยมจัตุรัส = 4 x ความยาวด้าน = 4 x 8 = 32 เซนติเมตร (ส่วน 64 คือพื้นที่นะจ๊ะ!)',
      },
      {
        id: 'm4',
        question: 'จำนวนใดเป็น "จำนวนเฉพาะ (Prime Number)" ที่มีค่าน้อยที่สุดและเป็นเลขคู่ตัวเดียว?',
        options: ['2', '1', '3', '4'],
        correctIndex: 0,
        timeLimitSec: 12,
        explanation: 'เลข 2 เป็นจำนวนเฉพาะที่น้อยที่สุด และเป็นเลขคู่เพียงตัวเดียวที่เป็นจำนวนเฉพาะ!',
      },
      {
        id: 'm5',
        question: 'นาฬิกาบอกเวลา 15:00 น. เข็มสั้นและเข็มยาวทำมุมกันกี่องศา?',
        options: ['45 องศา', '60 องศา', '90 องศา', '120 องศา'],
        correctIndex: 2,
        timeLimitSec: 12,
        explanation: 'เวลาบ่าย 3 โมงตรง เข็มสั้นชี้เลข 3 เข็มยาวชี้เลข 12 ตั้งฉากกันพอดีคือ 90 องศา!',
      },
    ],
  },
  {
    id: 'thai-idiom-3',
    title: 'ภาษาไทย & สำนวนชวนหัวเราะ',
    category: 'ภาษาไทย · ประถม-มัธยม',
    description: 'ทายสำนวนไทย คำควบกล้ำ และปริศนาคำทายสุดฮาในห้องเรียน',
    avatarId: 4,
    questions: [
      {
        id: 't1',
        question: 'สำนวน "เห็นช้างขี้ ขี้ตามช้าง" มีความหมายตรงกับข้อใด?',
        questionImage: PRESET_CARTOON_IMAGES[0].url,
        options: [
          'รักสัตว์และธรรมชาติ',
          'ทำเลียนแบบคนใหญ่คนโตทั้งที่เกินกำลังตน',
          'ทำงานหนักจนลืมพักผ่อน',
          'ช่วยเหลือเพื่อนยามลำบาก',
        ],
        correctIndex: 1,
        timeLimitSec: 15,
        explanation: 'เห็นช้างขี้ ขี้ตามช้าง หมายถึง ทำเลียนแบบคนมั่งมีหรือผู้มีอำนาจทั้งที่ตนเองไม่มีกำลังทรัพย์พอ!',
      },
      {
        id: 't2',
        question: 'คำในข้อใดมี "คำควบกล้ำไม่แท้" อยู่ด้วย?',
        options: ['กราบพระ', 'ปลาทอง', 'ทรายขาว', 'กล้วยหอม'],
        correctIndex: 2,
        timeLimitSec: 15,
        explanation: '"ทราย" เป็นคำควบกล้ำไม่แท้ เพราะพยัญชนะ ท ควบ ร ออกเสียงเป็น ซ (ซาย)!',
      },
      {
        id: 't3',
        question: 'สำนวนใดหมายถึง "พูดจาหว่านล้อมเพื่อให้ได้สิ่งที่ต้องการ"?',
        options: ['ชักแม่น้ำทั้งห้า', 'น้ำขึ้นให้รีบตัก', 'ปิดทองหลังพระ', 'แกว่งเท้าหาเสี้ยน'],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: 'ชักแม่น้ำทั้งห้า หมายถึง พูดจาหว่านล้อมยกเหตุผลสารพัดมาโน้มน้าวใจ!',
      },
      {
        id: 't4',
        question: 'ข้อใดสะกดคำได้ "ถูกต้อง" ทุกตัวอักษร?',
        options: ['กะเพราไก่ไข่ดาว', 'กระเพราไก่ไข่ดาว', 'กะเพาไก่ไข่ดาว', 'กระเพาไก่ไข่ดาว'],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: 'ใบกะเพรา สะกดว่า "กะ-เพรา" (ไม่มี ร เรือ ที่คำว่า กะ นะจ๊ะ!)',
      },
    ],
  },
  {
    id: 'eng-pop-4',
    title: 'English Speed Challenge! ศัพท์อังกฤษติดจรวด',
    category: 'ภาษาอังกฤษ · เกมคำศัพท์',
    description: 'ทายคำศัพท์และประโยคภาษาอังกฤษสุดมันส์ ใครกดไวรับ 1,000 แต้ม!',
    avatarId: 5,
    questions: [
      {
        id: 'e1',
        question: 'What is the opposite word of "ANCIENT" (โบราณ)?',
        options: ['Old', 'Modern', 'Heavy', 'Silent'],
        correctIndex: 1,
        timeLimitSec: 15,
        explanation: 'Ancient แปลว่า โบราณ คำตรงข้ามคือ Modern ที่แปลว่า ทันสมัย!',
      },
      {
        id: 'e2',
        question: 'สำนวนอังกฤษ "A piece of cake!" แปลว่าอะไร?',
        options: ['หิวเค้กมากๆ', 'แบ่งขนมให้เพื่อน', 'เรื่องกล้วยๆ ง่ายนิดเดียว!', 'ของแพงเกินไป'],
        correctIndex: 2,
        timeLimitSec: 15,
        explanation: 'A piece of cake! ตรงกับสำนวนไทยว่า "เรื่องกล้วยๆ / ปอกกล้วยเข้าปาก" แปลว่า ง่ายมากๆ!',
      },
      {
        id: 'e3',
        question: 'Which geometric shape has 4 equal sides and 4 right angles?',
        questionImage: PRESET_CARTOON_IMAGES[7].url,
        options: ['Triangle (▲)', 'Diamond', 'Circle (●)', 'Square (■)'],
        optionImages: [
          PRESET_CARTOON_IMAGES[6].url,
          undefined,
          undefined,
          PRESET_CARTOON_IMAGES[7].url,
        ],
        correctIndex: 3,
        timeLimitSec: 15,
        explanation: 'Square (■ รูปสี่เหลี่ยมจัตุรัส) มีด้านยาวเท่ากัน 4 ด้าน และมีมุมฉาก 4 มุม!',
      },
      {
        id: 'e4',
        question: 'Choose the correct sentence: "She _____ to school every day."',
        options: ['walk', 'walks', 'walking', 'walked'],
        correctIndex: 1,
        timeLimitSec: 15,
        explanation: 'ประธานเอกพจน์ (She) กับเหตุการณ์ประจำวัน (every day - Present Simple) กริยาต้องเติม -s คือ walks!',
      },
    ],
  },
];
