import React, { Suspense } from 'react';
import ThunderRacingGame from '@/components/racing/ThunderRacingGame';

export const metadata = {
  title: 'ฮีโร่สายฟ้า ซิ่งทะลุคลาส (Kahoot-Style Dual Screen) | Class+',
  description: 'เกมแข่งรถตอบคำถาม 2D สไตล์การ์ตูนคอมมิก ระบบแยก 2 จอ (จอครูโปรเจกเตอร์ + จอมือถือนักเรียน) แบบเรียลไทม์'
};

export default function RacingPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-dvh bg-[#0F172A] flex flex-col items-center justify-center text-white space-y-4">
          <div className="w-12 h-12 border-4 border-[#FACC15] border-t-transparent rounded-full animate-spin" />
          <p className="font-bold text-lg text-slate-300">กำลังโหลดสนามแข่งฮีโร่สายฟ้า...</p>
        </div>
      }
    >
      <ThunderRacingGame />
    </Suspense>
  );
}
