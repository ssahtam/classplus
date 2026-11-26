// 📌 PHASE-G3: ตู้กาชาปองย้ายเข้า "กล่องรางวัล" ในเครื่องมือสุ่ม (รายชื่อจริง + ดาวใบรับ) — URL เดิมพาไปหน้าใหม่ (คง query เช่น ?room=)
import { redirect } from "next/navigation";

export default async function LegacyGachaponRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string" && k !== "mode") q.set(k, v);
  q.set("mode", "gacha");
  redirect(`/dashboard/tools/wheel?${q.toString()}`);
}
