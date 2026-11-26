"use client";

// 📌 หน้าที่: สลับมุมมองหน้ารายงาน (SYSTEM-10 / R5) — บันทึกประจำวัน (ชุดใหม่) กับข้อมูลระบบเดิม แยกกันชัดเจน · คง ?room= ไว้
import Link from "next/link";
import { useLocationSearch } from "@/lib/room-context/location-search";

export function ReportViewTabs({ view }: { view: "daily-check" | "legacy" }) {
  const search = useLocationSearch();
  const room = new URLSearchParams(search).get("room");
  const roomQ = room ? `&room=${encodeURIComponent(room)}` : "";
  const tab = (on: boolean) =>
    `inline-flex min-h-[44px] items-center rounded-xl border px-4 text-sm font-semibold ${on ? "border-indigo-600 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`;
  return (
    <nav aria-label="มุมมองรายงาน" className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pt-16 sm:px-6 lg:px-8 lg:pt-4">
      <Link href={`/dashboard/reports?view=daily-check${roomQ}`} data-report-tab="daily-check" aria-current={view === "daily-check" ? "page" : undefined} className={tab(view === "daily-check")}>
        บันทึกประจำวัน (ระบบใหม่)
      </Link>
      <Link href={`/dashboard/reports${room ? `?room=${encodeURIComponent(room)}` : ""}`} data-report-tab="legacy" aria-current={view === "legacy" ? "page" : undefined} className={tab(view === "legacy")}>
        ข้อมูลระบบเดิม (เช็คชื่อหน้าห้องเรียน)
      </Link>
    </nav>
  );
}
