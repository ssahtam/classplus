import React, { Suspense } from 'react';
import PuffyQuizArenaGame from '@/components/puffyquiz/PuffyQuizArenaGame';

export const metadata = {
  title: 'จอยตอบคำถามนักเรียน - PuffyQuiz Arena | Class+',
  description: 'จอยกดตอบคำถาม 4 สีเรขาคณิตสำหรับนักเรียน พร้อมแต่งตัวการ์ตูน Chubby Mascot',
};

export default function PlayLiveQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-dvh bg-[#FFFDF7] flex flex-col items-center justify-center text-[#18181B] space-y-4">
          <div className="w-12 h-12 border-4 border-[#1E90FF] border-t-transparent rounded-full animate-spin" />
          <p className="font-bold text-lg">กำลังเชื่อมต่อจอยกด 4 สี...</p>
        </div>
      }
    >
      <PuffyQuizArenaGame initialView="student" />
    </Suspense>
  );
}
