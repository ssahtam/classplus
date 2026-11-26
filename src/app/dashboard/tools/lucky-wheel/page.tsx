// 📌 PHASE-G1: วงล้อเดิมรวมเป็น "วงล้อมหาสนุก" เดียว — URL เดิมพาไปหน้าใหม่ (คง query เช่น ?room=)
import { redirect } from "next/navigation";

export default async function LegacyWheelRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string" && k !== "mode") q.set(k, v);
  q.set("mode", "wheel");
  redirect(`/dashboard/tools/wheel?${q.toString()}`);
}
