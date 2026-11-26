import React, { Suspense } from 'react';
import { TugGameClient as TugGame } from '@/components/tug-of-war/TugGameClient';

export const metadata = {
  title: 'จอยควบคุมนักเรียน - ชักเย่อ 2 ทีม | Class+',
  description: 'จอยควบคุมตอบคำถามสำหรับนักเรียน สไตล์ 2 ทีม ชักเย่อ 2 ทีม รองรับมือถือและแท็บเล็ต'
};

export default function PlayTugOfWarPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-screen bg-[#FFFDF5] flex flex-col items-center justify-center text-[#261A13] space-y-4 font-comic">
          <div className="w-12 h-12 border-4 border-[#EF4444] border-t-transparent rounded-full animate-spin" />
          <p className="font-bold text-lg text-[#261A13]">กำลังเชื่อมต่อจอยชักเย่อ 2 ทีม...</p>
        </div>
      }
    >
      <TugGame initialMode="student" />
    </Suspense>
  );
}
