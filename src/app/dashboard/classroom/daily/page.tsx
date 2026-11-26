// 📌 หน้าที่: route "บันทึกประจำวัน" ภายใต้ห้องเรียน (SYSTEM-9 / R3+R4) — เนื้อหาทั้งหมดอยู่ใน DailyCheckWorkspace (client)
import type { Metadata } from "next";
import { DailyCheckWorkspace } from "@/components/routine-check/DailyCheckWorkspace";

export const metadata: Metadata = { title: "บันทึกประจำวัน · ห้องเรียน" };

export default function DailyCheckPage() {
  return <DailyCheckWorkspace />;
}
