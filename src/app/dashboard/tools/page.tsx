// 📌 หน้าที่: URL เดิม /dashboard/tools — เปิดแคตตาล็อกกลางของ Class+ ในมุมมอง "all"
// รายการทั้งหมดมาจาก registry (`@/lib/navigation/registry`) ผ่าน NavCatalog ตัวเดียว
"use client";

import React, { Suspense } from "react";
import { NavCatalog } from "@/components/navigation/NavCatalog";

export default function CatalogPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFBF7]" />}>
      <NavCatalog baseView="all" />
    </Suspense>
  );
}
