// 📌 หน้าที่: สุ่มตัวอักษร ก-ฮ และ A-Z (เชื่อมต่อกับ Classroom Randomizer Suite)
"use client";

import React, { Suspense } from "react";
import { RandomizerSuite } from "@/components/tools/RandomizerSuite";

export default function LetterRandomizerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0E131F]" />}>
      <RandomizerSuite initialMode="letter" />
    </Suspense>
  );
}
