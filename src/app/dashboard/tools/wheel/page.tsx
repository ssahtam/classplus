// 📌 หน้าที่: ศูนย์รวมเครื่องมือสุ่มในชั้นเรียน (Classroom Randomizer Suite)
// รองรับโหมด วงล้อ 3D, สุ่มคำศัพท์, สุ่มตัวอักษร, สุ่มการ์ดสี, สุ่มกล่องของขวัญ
"use client";

import React, { Suspense } from "react";
import { RandomizerSuite } from "@/components/tools/RandomizerSuite";

export default function WheelPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0E131F]" />}>
      <RandomizerSuite initialMode="wheel" />
    </Suspense>
  );
}
