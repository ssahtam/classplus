import React, { Suspense } from 'react';
import ThunderRacingGame from '@/components/racing/ThunderRacingGame';

export const metadata = {
  title: 'จอยควบคุมนักเรียน - ฮีโร่สายฟ้า ซิ่งทะลุคลาส | Class+',
  description: 'จอยควบคุมตอบคำถามสำหรับนักเรียน สไตล์ Kahoot รองรับมือถือและแท็บเล็ต'
};

export default function PlayRacingPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-dvh bg-[#0F172A] flex flex-col items-center justify-center text-white space-y-4">
          <div className="w-12 h-12 border-4 border-[#38BDF8] border-t-transparent rounded-full animate-spin" />
          <p className="font-bold text-lg text-slate-300">กำลังเชื่อมต่อจอยควบคุม...</p>
        </div>
      }
    >
      <ThunderRacingGame initialMode="student_pad" />
    </Suspense>
  );
}
