// 📌 หน้าที่: เกมระเบิดเวลา (เชื่อมต่อกับ Timer Suite ในโหมด Time Bomb)
"use client";

import React, { Suspense } from "react";
import { TimerSuite } from "@/components/tools/TimerSuite";

export default function TimeBombPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#120206]" />}>
      <TimerSuite initialSuiteMode="bomb" />
    </Suspense>
  );
}
