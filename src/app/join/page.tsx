"use client";

import React, { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";

function JoinRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = searchParams?.toString();
    const destination = params ? `/student?${params}` : "/student";
    router.replace(destination);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen w-full bg-[#FAF6EE] flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-3xl bg-white border-2 border-amber-300 shadow-md flex items-center justify-center p-1 animate-bounce">
          <Image
            src="/icons/3d-clay/lion-trans.png"
            alt="Class+"
            width={44}
            height={44}
            className="object-contain"
            unoptimized
          />
        </div>
        <div className="text-center">
          <p className="text-sm font-black text-amber-950">
            กำลังพานักเรียนเข้าสู่ห้องเรียน...
          </p>
          <p className="text-xs text-amber-800/80">Class+ Student Portal</p>
        </div>
      </div>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#FAF6EE] flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400 border-2 border-amber-500 shadow-md flex items-center justify-center animate-bounce">
              <span className="text-xl">🎒</span>
            </div>
            <p className="text-xs font-black text-amber-950">
              กำลังเข้าสู่ Class+...
            </p>
          </div>
        </div>
      }
    >
      <JoinRedirectContent />
    </Suspense>
  );
}
