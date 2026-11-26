// 📌 หน้าที่: จัดอันดับคนเก่ง (เชื่อมต่อกับ Scoreboard & Ranking Suite)
"use client";

import React, { Suspense } from "react";
import { ScoreboardSuite } from "@/components/tools/ScoreboardSuite";

export default function RankingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" />}>
      <ScoreboardSuite initialTab="podium" />
    </Suspense>
  );
}
