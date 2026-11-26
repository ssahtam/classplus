// 📌 หน้าที่: คลังและตัวแปลงโมเดลนักเรียน 3D สไตล์ Pixar (Student 3D Character Engine)
// รองรับโมเดลนักเรียนไทย 4 กลุ่ม รวม 44 แอคชั่น (ประถมชาย 12, ประถมหญิง 12, มัธยมชาย 10, มัธยมหญิง 10)
// สำหรับใช้ในกิจกรรม Classroom (เวทีสรุปคนเก่ง, Arena ควิซสด, วงล้อสุ่มชื่อ, และการจัดการชั้นเรียน)

export type StudentPoseType =
  | "default"
  | "celebrate"
  | "score100"
  | "reading"
  | "sports"
  | "music"
  | "studious"
  | "cute"
  | "cool";

export interface Student3DModelInfo {
  src: string;
  group: "primary-boy" | "primary-girl" | "secondary-boy" | "secondary-girl";
  poseNumber: number;
  label: string;
  gender: "male" | "female";
  gradeTier: "primary" | "secondary";
}

// แผนที่ท่าทางตามไฟล์ภาพที่ slice ออกมา
export const STUDENT_POSES = {
  "primary-boy": {
    default: 1, // ชูสองนิ้วยิ้มร่าเริง
    reading: 2, // นั่งขัดสมาธิอ่านหนังสือ Science
    celebrate: 3, // กระโดดดีใจชูสองนิ้ว ยิงปืนมินิฮาร์ท
    cute: 4, // ถือกระเป๋านักเรียนเอียงคอน่ารัก
    cool: 5, // กอดอกยิ้มมั่นใจ
    music: 6, // ใส่หูฟังครอบหัวฟังเพลงหัวเราะ
    gadget: 7, // นั่งเล่นเครื่องเล่นเกม Nintendo Switch
    active: 8, // สะพายกระเป๋าเอียงตัวเท่ๆ
    studious: 9, // นั่งโต๊ะเรียนถือปากกาคิดเลข
    sports: 10, // เหยียบลูกฟุตบอลเท้าข้างหนึ่งยิ้มกว้าง
    pouting: 11, // นั่งม้านั่งเท้าคางหน้างอนิดๆ
    funny: 12, // ใส่หมวกเหลืองสะพายเป้แลบลิ้นขี้เล่น
  },
  "primary-girl": {
    default: 1, // ชูสองนิ้วเอียงตัวยิ้มหวาน
    studious: 2, // กอดสมุดโน้ตชมพูยิ้มสดใส
    celebrate: 3, // ขยิบตายิ้มกว้างชี้สองนิ้ว
    reading: 4, // ใส่แว่นถือสมุดจดบันทึก
    pouting: 5, // มัดผมแกละสองข้างกอดอกแก้มป่อง
    drinking: 6, // ถือกระบอกน้ำกระต่ายสีชมพูยิ้มหวาน
    relaxing: 7, // นั่งขัดสมาธิเท้าคางสองข้าง
    score100: 8, // ถือใบสอบคะแนน 100 เต็มยิ้มแก้มปริ! (Perfect for Awards)
    cute: 9, // ถือกระเป๋าข้าวกล่องหมีน้อยน่ารัก
    yellowHat: 10, // สวมหมวกเหลืองสะพายเป้เหลืองหันหลังยิ้ม
    deskSmile: 11, // นั่งโต๊ะเรียนวางกล่องดินสอชมพูเท้าคางหวาน
    holdingBook: 12, // กอดหนังสือเรียนสีฟ้าอมเขียวยิ้มตาหยี
  },
  "secondary-girl": {
    default: 1, // มัดหางม้าโบว์น้ำเงินชูสองนิ้วขยิบตา
    studious: 2, // ใส่แว่นกอดสมุดโน้ตสีฟ้าถือปากกา
    bored: 3, // เท้าคางโต๊ะเบื่อๆ น่ารัก
    boba: 4, // ดื่มชานมไข่มุกยิ้มสดใส
    music: 5, // ใส่หูฟังขาวฟังเพลงหลับตาพริ้ม
    phone: 6, // เปียสองข้างใส่แว่นถือมือถือทำปากจู๋
    celebrate: 7, // ชูกำปั้นดีใจสะพายเป้
    plushie: 8, // กอดตุ๊กตากระต่ายขาวนุ่มนิ่ม
    writing: 9, // ใส่แว่นมวยผมจดสมุดโน้ตหมี
    fingerGuns: 10, // ยิงปืนมินิฮาร์ททำปากจู๋น่ารัก
  },
  "secondary-boy": {
    default: 1, // สะพายเป้ดำยิ้มกว้างตาสดใส
    reading: 2, // ใส่แว่นอ่านหนังสือเล่มดำ
    peace: 3, // ชูสองนิ้วยิ้มตาหยี
    cool: 4, // กอดอกหน้านิ่งเท่ๆ
    music: 5, // ใส่หูฟังครอบเพลงยิ้มกว้างชี้มาข้างหน้า
    worried: 6, // ใส่แว่นสะพายเป้หน้ากังวลนิดๆ
    sports: 7, // หนีบลูกฟุตบอลข้างเอวยิ้มมั่นใจ
    studious: 8, // นั่งโต๊ะเรียนถือปากกาคิดงาน
    jacket: 9, // ใส่เสื้อฮู้ดแจ็กเก็ตดำซุกมือในกระเป๋า
    boba: 10, // ถือชานมไข่มุกชูนิ้วร็อคแลบลิ้นขี้เล่น
  },
} as const;

/**
 * ดึง Path รูปภาพ 3D เต็มตัวของนักเรียน พร้อมความฉลาดในการแมปตามเพศและระดับชั้น
 */
export function getStudent3DModel(
  student: {
    id?: string;
    name?: string;
    number?: number;
    avatar?: string;
    gender?: "male" | "female";
  },
  preferredPose: StudentPoseType = "default",
  gradeLevel: "primary" | "secondary" = "primary"
): Student3DModelInfo {
  const name = student?.name || "";
  const num = student?.number || 1;
  const avatar = student?.avatar?.trim() || "";

  let detectedTier: "primary" | "secondary" | undefined;
  let detectedGender: "male" | "female" | undefined;
  let detectedPose: number | undefined;

  // 1. ตรวจสอบจากชื่อไฟล์ตรง ๆ เช่น "/students/primary-boy-2.png" หรือ "primary-girl-5"
  const directMatch = avatar.match(/(primary|secondary)-(boy|girl)-(\d+)/i);
  if (directMatch) {
    detectedTier = directMatch[1].toLowerCase() as "primary" | "secondary";
    detectedGender = directMatch[2].toLowerCase() === "girl" ? "female" : "male";
    detectedPose = parseInt(directMatch[3], 10);
  } else if (/^B0[1-3]$/i.test(avatar)) {
    // 1.1 ตรวจสอบ Mascot ID ชาย เช่น B01, B02, B03
    detectedTier = "primary";
    detectedGender = "male";
    detectedPose = avatar.toUpperCase() === "B01" ? 1 : avatar.toUpperCase() === "B02" ? 3 : 5;
  } else if (/^G0[1-3]$/i.test(avatar)) {
    // 1.2 ตรวจสอบ Mascot ID หญิง เช่น G01, G02, G03
    detectedTier = "primary";
    detectedGender = "female";
    detectedPose = avatar.toUpperCase() === "G01" ? 1 : avatar.toUpperCase() === "G02" ? 2 : 3;
  } else if (/^T0[1-2]$/i.test(avatar)) {
    // 1.3 คุณครู T01 (ครูเมย์), T02 (ครูบอส)
    detectedTier = "primary";
    detectedGender = avatar.toUpperCase() === "T01" ? "female" : "male";
    detectedPose = 1;
  } else {
    // 2. ตรวจสอบจาก Preset ID เช่น "avatar-1" ถึง "avatar-8"
    const presetMatch = avatar.match(/(?:avatar|student)-?(\d+)/i);
    if (presetMatch) {
      const idx = parseInt(presetMatch[1], 10);
      if (idx >= 1 && idx <= 4) {
        detectedGender = "male";
        detectedPose = idx; // 1, 2, 3, 4
      } else if (idx >= 5 && idx <= 8) {
        detectedGender = "female";
        detectedPose = idx - 4; // 1, 2, 3, 4 สำหรับเด็กหญิง
      } else if (idx >= 9 && idx <= 12) {
        detectedGender = "male";
        detectedPose = idx;
      }
    } else if (avatar === "boy_classic") {
      detectedGender = "male";
      detectedPose = 1;
    } else if (avatar === "boy_scout") {
      detectedGender = "male";
      detectedPose = 2;
    } else if (avatar === "boy_sport") {
      detectedGender = "male";
      detectedPose = 4;
    } else if (avatar === "girl_classic") {
      detectedGender = "female";
      detectedPose = 1;
    } else if (avatar === "girl_sweet") {
      detectedGender = "female";
      detectedPose = 2;
    } else if (avatar === "girl_mint") {
      detectedGender = "female";
      detectedPose = 3;
    } else if (avatar.includes("girl") || avatar.includes("👧")) {
      detectedGender = "female";
    } else if (avatar.includes("boy") || avatar.includes("👦")) {
      detectedGender = "male";
    }
  }

  // 3. หากยังไม่รู้เพศ ตรวจสอบจาก student.gender หรือคำนำหน้า/ชื่อนักเรียน
  if (!detectedGender) {
    if (student?.gender === "female") {
      detectedGender = "female";
    } else if (student?.gender === "male") {
      detectedGender = "male";
    } else {
      const isFemaleByName =
        name.includes("ด.ญ.") ||
        name.includes("เด็กหญิง") ||
        name.includes("น.ส.") ||
        name.includes("นางสาว") ||
        name.includes("กัญญารัตน์") ||
        name.includes("ฐิติมา") ||
        name.includes("ปรียาภรณ์") ||
        name.includes("วรรณิสา") ||
        name.includes("สุพรรณษา") ||
        name.includes("นลินี") ||
        name.includes("พิมพ์ชนก") ||
        name.includes("ศศิธร") ||
        name.includes("ณัฐธิดา") ||
        name.includes("ปวีณา") ||
        name.includes("ธิดารัตน์") ||
        name.includes("วรัญญา") ||
        name.includes("จิราภรณ์") ||
        name.includes("อรกัญญา");

      const isMaleByName =
        name.includes("ด.ช.") ||
        name.includes("เด็กชาย") ||
        name.includes("นาย") ||
        name.includes("บาส") ||
        name.includes("กิตติพงศ์") ||
        name.includes("ธนภัทร") ||
        name.includes("ปกรณ์") ||
        name.includes("ศุภกร") ||
        name.includes("วรพล") ||
        name.includes("นพดล") ||
        name.includes("จิรายุ") ||
        name.includes("ชานนท์") ||
        name.includes("ธีรภัทร") ||
        name.includes("พงศกร") ||
        name.includes("ภานุวัฒน์") ||
        name.includes("สิรภพ") ||
        name.includes("ณัฐวุฒิ");

      if (isFemaleByName) {
        detectedGender = "female";
      } else if (isMaleByName) {
        detectedGender = "male";
      } else {
        // Fallback สุดท้ายเฉพาะกรณีที่ไม่ระบุข้อมูลใดๆ เลย
        detectedGender = num % 2 === 0 ? "female" : "male";
      }
    }
  }

  const isFemale = detectedGender === "female";
  const tier: "primary" | "secondary" =
    detectedTier ?? (gradeLevel === "secondary" || name.includes("ม.") ? "secondary" : "primary");
  const isSecondary = tier === "secondary";

  const group: "primary-boy" | "primary-girl" | "secondary-boy" | "secondary-girl" = isSecondary
    ? isFemale
      ? "secondary-girl"
      : "secondary-boy"
    : isFemale
    ? "primary-girl"
    : "primary-boy";

  const maxPoses = isSecondary ? 10 : 12;
  let poseNum = 1;

  if (preferredPose === "celebrate") {
    poseNum = isFemale ? (isSecondary ? 7 : 3) : (isSecondary ? 3 : 3);
  } else if (preferredPose === "score100") {
    poseNum = isFemale ? (isSecondary ? 7 : 8) : (isSecondary ? 7 : 10);
  } else if (preferredPose === "reading") {
    poseNum = isFemale ? (isSecondary ? 2 : 4) : (isSecondary ? 2 : 2);
  } else if (preferredPose === "sports") {
    poseNum = isFemale ? 6 : (isSecondary ? 7 : 10);
  } else if (preferredPose === "music") {
    poseNum = isFemale ? (isSecondary ? 5 : 6) : (isSecondary ? 5 : 6);
  } else if (preferredPose === "studious") {
    poseNum = isFemale ? (isSecondary ? 9 : 2) : (isSecondary ? 8 : 9);
  } else if (preferredPose === "cute") {
    poseNum = isFemale ? (isSecondary ? 8 : 9) : (isSecondary ? 10 : 4);
  } else if (preferredPose === "cool") {
    poseNum = isFemale ? (isSecondary ? 10 : 1) : (isSecondary ? 4 : 5);
  } else {
    // Default pose: หากมี preset ที่เลือกไว้ ให้ใช้ท่านั้นเสมอ หากไม่มีจึงสลับตามเลขที่
    if (detectedPose !== undefined && detectedPose >= 1 && detectedPose <= maxPoses) {
      poseNum = detectedPose;
    } else {
      poseNum = ((Math.max(1, num) - 1) % maxPoses) + 1;
    }
  }

  // ป้องกันค่าตกขอบ
  poseNum = Math.min(Math.max(1, poseNum), maxPoses);

  const filename = `${group}-${poseNum}.png`;
  const src = `/students/${filename}`;

  return {
    src,
    group,
    poseNumber: poseNum,
    label: name || `นักเรียนเลขที่ ${num}`,
    gender: isFemale ? "female" : "male",
    gradeTier: isSecondary ? "secondary" : "primary",
  };
}

/**
 * ดึงรายการรูปภาพทั้งหมดสำหรับพรีวิวหรือเลือกตัวละคร
 */
export function getAllStudent3DModels(gradeTier: "primary" | "secondary" = "primary") {
  if (gradeTier === "primary") {
    const boys = Array.from({ length: 12 }, (_, i) => `/students/primary-boy-${i + 1}.png`);
    const girls = Array.from({ length: 12 }, (_, i) => `/students/primary-girl-${i + 1}.png`);
    return { boys, girls };
  } else {
    const boys = Array.from({ length: 10 }, (_, i) => `/students/secondary-boy-${i + 1}.png`);
    const girls = Array.from({ length: 10 }, (_, i) => `/students/secondary-girl-${i + 1}.png`);
    return { boys, girls };
  }
}

/**
 * ดึง URL รูปภาพประจำตัวของนักเรียนที่ถูกต้อง ปลอดภัย และไม่มีวัน 404
 * รองรับทั้งรูปถ่ายจริง (photo), ลิงก์ avatar, โมเดล 3D สไตล์ Pixar, และ fallback อัตโนมัติ
 */
export function getStudentAvatarUrl(
  st?: { number?: number; avatar?: string; photo?: string; name?: string; gender?: string } | null,
  fallback = "/icons/3d-clay/lion-trans.png"
): string {
  if (!st) return fallback;

  // 1. ถ้ามีรูปถ่ายจริง และเป็น URL หรือ Path ที่ถูกต้อง
  if (
    st.photo &&
    typeof st.photo === "string" &&
    (st.photo.startsWith("/") ||
      st.photo.startsWith("http://") ||
      st.photo.startsWith("https://") ||
      st.photo.startsWith("data:") ||
      st.photo.startsWith("blob:"))
  ) {
    return st.photo;
  }

  // 2. ถ้า avatar เป็น URL หรือ Path อยู่แล้ว
  if (
    st.avatar &&
    typeof st.avatar === "string" &&
    (st.avatar.startsWith("/") ||
      st.avatar.startsWith("http://") ||
      st.avatar.startsWith("https://") ||
      st.avatar.startsWith("data:") ||
      st.avatar.startsWith("blob:"))
  ) {
    return st.avatar;
  }

  // 3. ใช้ Pixar 3D Character Model เป็นค่าเริ่มต้นหลัก เพื่อความสวยงามมีมิติสอดคล้องกับธีมห้องเรียน
  try {
    const model = getStudent3DModel({
      number: st.number,
      avatar: st.avatar,
      name: st.name,
      gender: st.gender === "male" ? "male" : st.gender === "female" ? "female" : undefined,
    });
    if (model?.src) return model.src;
  } catch {
    // fallback ต่อไป
  }

  // 4. ถ้า avatar เป็นรหัส เช่น 'avatar-1'
  if (st.avatar && typeof st.avatar === "string" && st.avatar.startsWith("avatar-")) {
    return `/avatars/${st.avatar}.png`;
  }

  return fallback;
}
