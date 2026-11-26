// 📌 หน้าที่: ระบบจับเวลาในชั้นเรียน (Timer Suite: นาฬิกามาตรฐาน + เกมระเบิดเวลา)
"use client";

import React, { Suspense } from "react";
import { TimerSuite } from "@/components/tools/TimerSuite";

export default function TimerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" />}>
      <TimerSuite initialSuiteMode="standard" />
    </Suspense>
  );
}
