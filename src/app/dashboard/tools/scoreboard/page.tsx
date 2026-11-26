// 📌 หน้าที่: กระดานคะแนนทีม & จัดอันดับคนเก่ง (Scoreboard & Ranking Suite)
"use client";

import React, { Suspense } from "react";
import { ScoreboardSuite } from "@/components/tools/ScoreboardSuite";

export default function ScoreboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" />}>
      <ScoreboardSuite initialTab="teams" />
    </Suspense>
  );
}
