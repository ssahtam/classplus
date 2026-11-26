// 📌 หน้าที่: คลังข้อมูลตัวละครครูไทย 3D Pixar (ชุดกากีข้าราชการครู) ครบ 16 ท่าทาง (ครูหญิง 8 ท่า, ครูชาย 8 ท่า)
// สำหรับนำไปใช้จัดเลย์เอาต์, Hero Banner, Avatar ประจำตัวครู, และแสดงสถานะต่างๆ ในระบบ Teacher Hub

export interface TeacherAvatarMeta {
  id: string;
  gender: "female" | "male";
  number: number;
  title: string;
  pose: string;
  mood: string;
  recommendedUsage: string;
  src: string;
}

export const TEACHER_AVATARS: TeacherAvatarMeta[] = [
  // ─── ครูผู้หญิง (Female Teacher) ───
  {
    id: "female-1",
    gender: "female",
    number: 1,
    title: "ครูหญิงถือหนังสือภาษาไทย ป.3 ยิ้มสดใส",
    pose: "reading_book",
    mood: "happy",
    recommendedUsage: "หน้ายินดีต้อนรับแดชบอร์ด, แผนการจัดการเรียนรู้, สรุปบทเรียน",
    src: "/teachers/teacher-female-1-trans.png",
  },
  {
    id: "female-2",
    gender: "female",
    number: 2,
    title: "ครูหญิงชี้มือถือชอล์ก อธิบายหน้าชั้น",
    pose: "teaching_chalk",
    mood: "instruction",
    recommendedUsage: "หน้าห้องเรียน (Classroom), กิจกรรมการสอน Active Learning",
    src: "/teachers/teacher-female-2-trans.png",
  },
  {
    id: "female-3",
    gender: "female",
    number: 3,
    title: "ครูหญิงครุ่นคิด มือจับคาง",
    pose: "thinking",
    mood: "curious",
    recommendedUsage: "หน้าข้อสอบ, วิเคราะห์ วPA, เครื่องมือ IOC & Item Analysis",
    src: "/teachers/teacher-female-3-trans.png",
  },
  {
    id: "female-4",
    gender: "female",
    number: 4,
    title: "ครูหญิงกอดอกมาดมั่น ยิ้มภูมิใจ",
    pose: "crossed_arms",
    mood: "confident",
    recommendedUsage: "หน้าโปรไฟล์ครู, สรุปผลสัมฤทธิ์, รายงาน ปพ.5",
    src: "/teachers/teacher-female-4-trans.png",
  },
  {
    id: "female-5",
    gender: "female",
    number: 5,
    title: "ครูหญิงเปิดหนังสืออ่านตั้งใจ",
    pose: "focused_reading",
    mood: "studious",
    recommendedUsage: "คลังตัวชี้วัดและมาตรฐานหลักสูตรแกนกลาง, แผนระยะยาว",
    src: "/teachers/teacher-female-5-trans.png",
  },
  {
    id: "female-6",
    gender: "female",
    number: 6,
    title: "ครูหญิงถือแท็บเล็ต/สมาร์ตโฟน พร้อมสอนยุคดิจิทัล",
    pose: "holding_device",
    mood: "tech_ready",
    recommendedUsage: "หน้าเครื่องมือครูดิจิทัล (Timer, Wheel, Scoreboard, Group Maker)",
    src: "/teachers/teacher-female-6-trans.png",
  },
  {
    id: "female-7",
    gender: "female",
    number: 7,
    title: "ครูหญิงเกาหัวสงสัย / สับสนเล็กน้อย",
    pose: "scratching_head",
    mood: "puzzled",
    recommendedUsage: "Empty States (เมื่อยังไม่มีข้อมูล), แจ้งเตือนข้อผิดพลาด, หน้าช่วยเหลือ",
    src: "/teachers/teacher-female-7-trans.png",
  },
  {
    id: "female-8",
    gender: "female",
    number: 8,
    title: "ครูหญิงชู 2 นิ้วสู้ตาย ขยิบตาน่ารัก",
    pose: "peace_sign_wink",
    mood: "celebration",
    recommendedUsage: "ระบบสะสมดาวความดี, มอบรางวัลความสำเร็จ, เลเวลอัป",
    src: "/teachers/teacher-female-8-trans.png",
  },

  // ─── ครูผู้ชาย (Male Teacher) ───
  {
    id: "male-1",
    gender: "male",
    number: 1,
    title: "ครูชายถือหนังสือภาษาไทย ป.3 ยิ้มสดใส",
    pose: "reading_book",
    mood: "happy",
    recommendedUsage: "หน้ายินดีต้อนรับแดชบอร์ด, แผนการจัดการเรียนรู้, สรุปบทเรียน",
    src: "/teachers/teacher-male-1-trans.png",
  },
  {
    id: "male-2",
    gender: "male",
    number: 2,
    title: "ครูชายชี้มือถือชอล์ก อธิบายหน้าชั้น",
    pose: "teaching_chalk",
    mood: "instruction",
    recommendedUsage: "หน้าห้องเรียน (Classroom), กิจกรรมการสอน Active Learning",
    src: "/teachers/teacher-male-2-trans.png",
  },
  {
    id: "male-3",
    gender: "male",
    number: 3,
    title: "ครูชายครุ่นคิด มือจับคาง",
    pose: "thinking",
    mood: "curious",
    recommendedUsage: "หน้าข้อสอบ, วิเคราะห์ วPA, เครื่องมือ IOC & Item Analysis",
    src: "/teachers/teacher-male-3-trans.png",
  },
  {
    id: "male-4",
    gender: "male",
    number: 4,
    title: "ครูชายกอดอกมาดมั่น ยิ้มภูมิใจ",
    pose: "crossed_arms",
    mood: "confident",
    recommendedUsage: "หน้าโปรไฟล์ครู, สรุปผลสัมฤทธิ์, รายงาน ปพ.5",
    src: "/teachers/teacher-male-4-trans.png",
  },
  {
    id: "male-5",
    gender: "male",
    number: 5,
    title: "ครูชายเปิดหนังสืออ่านตั้งใจ",
    pose: "focused_reading",
    mood: "studious",
    recommendedUsage: "คลังตัวชี้วัดและมาตรฐานหลักสูตรแกนกลาง, แผนระยะยาว",
    src: "/teachers/teacher-male-5-trans.png",
  },
  {
    id: "male-6",
    gender: "male",
    number: 6,
    title: "ครูชายถือแท็บเล็ต/สมาร์ตโฟน พร้อมสอนยุคดิจิทัล",
    pose: "holding_device",
    mood: "tech_ready",
    recommendedUsage: "หน้าเครื่องมือครูดิจิทัล (Timer, Wheel, Scoreboard, Group Maker)",
    src: "/teachers/teacher-male-6-trans.png",
  },
  {
    id: "male-7",
    gender: "male",
    number: 7,
    title: "ครูชายเกาหัวสงสัย / สับสนเล็กน้อย",
    pose: "scratching_head",
    mood: "puzzled",
    recommendedUsage: "Empty States (เมื่อยังไม่มีข้อมูล), แจ้งเตือนข้อผิดพลาด, หน้าช่วยเหลือ",
    src: "/teachers/teacher-male-7-trans.png",
  },
  {
    id: "male-8",
    gender: "male",
    number: 8,
    title: "ครูชายชู 2 นิ้วสู้ตาย ขยิบตาน่ารัก",
    pose: "peace_sign_wink",
    mood: "celebration",
    recommendedUsage: "ระบบสะสมดาวความดี, มอบรางวัลความสำเร็จ, เลเวลอัป",
    src: "/teachers/teacher-male-8-trans.png",
  },
];

export function getTeacherAvatar(gender: "female" | "male", number: number): TeacherAvatarMeta {
  const safeNum = Math.min(16, Math.max(1, Math.round(number)));
  const baseNum = ((safeNum - 1) % 8) + 1;
  const found = TEACHER_AVATARS.find((a) => a.gender === gender && a.number === baseNum) || TEACHER_AVATARS[0];
  return {
    ...found,
    id: `${gender}-${safeNum}`,
    number: safeNum,
    src: `/teachers/teacher-${gender}-${safeNum}-trans.png?v=v9`,
  };
}
