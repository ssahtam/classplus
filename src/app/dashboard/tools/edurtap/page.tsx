// 📌 2026-11-22: ลิงก์เดิมของ "วิเคราะห์เครื่องมือวิจัย" (ชื่อ edurtap ซ้ำชื่อเว็บของมหาวิทยาลัย) → ย้ายไป /dashboard/tools/research-analysis
// ลิงก์ที่ครูบันทึกไว้ยังใช้ได้: พาไปหน้าใหม่ทันที (คง query เดิม)
import { redirect } from "next/navigation";

export default async function LegacyResearchToolsRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) {
    if (typeof v === "string") q.set(k, v);
    else if (Array.isArray(v)) for (const item of v) q.append(k, item);
  }
  const qs = q.toString();
  redirect(`/dashboard/tools/research-analysis${qs ? `?${qs}` : ""}`);
}
