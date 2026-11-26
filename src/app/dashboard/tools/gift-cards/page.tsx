// 📌 หน้าที่: สุ่มการ์ดของขวัญ 3D (เชื่อมต่อกับ Classroom Randomizer Suite)
"use client";

import React, { Suspense } from "react";
import { RandomizerSuite } from "@/components/tools/RandomizerSuite";

export default function GiftCardsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0E131F]" />}>
      <RandomizerSuite initialMode="gift" />
    </Suspense>
  );
}
