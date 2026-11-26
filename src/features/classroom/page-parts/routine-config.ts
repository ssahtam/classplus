// 📌 หน้าที่: ค่ากิจวัตรประจำวัน ปุ่มวงล้อ และห้องตัวอย่างของหน้าห้องเรียน (ย้ายจาก page.tsx — ไม่เปลี่ยนพฤติกรรม)
import type { Classroom, RoutineKey } from "./types";

export interface RoutineItemConfig {
  key: RoutineKey;
  iconType: "milk" | "teeth" | "lunch" | "saving" | "cleaning";
  label: string;
  shortLabel: string;
  popText: string;
  circleBg: string;
  activePill: string;
}

export const ROUTINE_ITEMS: RoutineItemConfig[] = [
  {
    key: "milk",
    iconType: "milk",
    label: "ดื่มนมโรงเรียน",
    shortLabel: "ดื่มนม",
    popText: "ดื่มนมแข็งแรง!",
    circleBg: "bg-[#1d9bf0] hover:bg-[#0c85d8]",
    activePill: "bg-[#1d9bf0] text-white",
  },
  {
    key: "teeth",
    iconType: "teeth",
    label: "แปรงฟันหลังอาหาร",
    shortLabel: "แปรงฟัน",
    popText: "แปรงฟันสะอาดวิบวับ!",
    circleBg: "bg-[#14b8a6] hover:bg-[#0d9488]",
    activePill: "bg-[#14b8a6] text-white",
  },
  {
    key: "lunch",
    iconType: "lunch",
    label: "อาหารกลางวัน",
    shortLabel: "อาหารกลางวัน",
    popText: "ทานอาหารกลางวันอิ่มอร่อย!",
    circleBg: "bg-[#f97316] hover:bg-[#ea580c]",
    activePill: "bg-[#f97316] text-white",
  },
  {
    key: "saving",
    iconType: "saving",
    label: "ออมเงินประจำวัน",
    shortLabel: "ออมเงิน",
    popText: "เด็กดีรักการออม!",
    circleBg: "bg-amber-500 hover:bg-amber-600",
    activePill: "bg-amber-500 text-white",
  },
  {
    key: "cleaning",
    iconType: "cleaning",
    label: "เวรทำความสะอาด",
    shortLabel: "ทำเวร",
    popText: "ห้องเรียนสะอาดเอี่ยม!",
    circleBg: "bg-violet-500 hover:bg-violet-600",
    activePill: "bg-violet-500 text-white",
  },
];

// ตำแหน่งปุ่มวงล้อรัศมี 7 ปุ่มรอบตัวนักเรียน (Soft Neo-Brutalism UX)
export const RADIAL_WHEEL_NODES = [
  {
    id: "attendance",
    label: "เช็คชื่อ",
    iconType: "attendance" as const,
    angleDeg: 200, // ซ้ายล่าง (ประมาณ 7-8 นาฬิกา)
    colorClass: "bg-[#68CE9E] hover:bg-[#56BA8C] text-[#18181B]",
  },
  {
    id: "milk",
    label: "ดื่มนม",
    iconType: "milk" as const,
    angleDeg: 162, // ซ้ายกลาง (ประมาณ 9-10 นาฬิกา)
    colorClass: "bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#18181B]",
  },
  {
    id: "teeth",
    label: "แปรงฟัน",
    iconType: "teeth" as const,
    angleDeg: 125, // ซ้ายบน (ประมาณ 11 นาฬิกา)
    colorClass: "bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#18181B]",
  },
  {
    id: "lunch",
    label: "อาหารกลางวัน",
    iconType: "lunch" as const,
    angleDeg: 90, // บนสุด (12 นาฬิกา)
    colorClass: "bg-[#FB923C] hover:bg-[#F97316] text-[#18181B]",
  },
  {
    id: "star",
    label: "ดาว",
    iconType: "star" as const,
    angleDeg: 55, // ขวาบน (ประมาณ 1-2 นาฬิกา)
    colorClass: "bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B]",
  },
  {
    id: "show",
    label: "โชว์!",
    iconType: "show" as const,
    angleDeg: 18, // ขวากลาง (ประมาณ 3 นาฬิกา)
    colorClass: "bg-[#C084FC] hover:bg-[#A855F7] text-[#18181B]",
  },
  {
    id: "costume",
    label: "เปลี่ยนตัวละคร",
    iconType: "costume" as const,
    angleDeg: -20, // ขวาล่าง (ประมาณ 4-5 นาฬิกา)
    colorClass: "bg-[#A78BFA] hover:bg-[#8B5CF6] text-[#18181B]",
  },
];

export const DEFAULT_DEMO_CLASS: Classroom = {
  id: "demo-room-1",
  roomName: "ป.5/1",
  subjectName: "เทคโนโลยีและการคำนวณ",
  isHomeroom: true,
  buildingRoom: "ห้อง 214 อาคาร 2",
  gradeLevel: "ป.5",
  colorTag: "amber",
  pin: "5101",
};

