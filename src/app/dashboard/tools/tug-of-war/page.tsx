"use client";

import React, { Suspense } from "react";
import { TugGameClient as TugGame } from "@/components/tug-of-war/TugGameClient";

export default function TugOfWarPage() {
  return (
    <div className="relative w-full h-screen bg-[#FFFDF5] overflow-hidden">
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FFFDF5] flex items-center justify-center text-[#261A13] font-bold">
            กำลังโหลดชักเย่อ 2 ทีม...
          </div>
        }
      >
        <TugGame />
      </Suspense>
    </div>
  );
}
