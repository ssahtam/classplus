import React, { Suspense } from 'react';
import PuffyQuizArenaGame from '@/components/puffyquiz/PuffyQuizArenaGame';

export const metadata = {
  title: 'PuffyQuiz Arena (เกมตอบคำถาม 4 สีเรขาคณิต) | Class+',
  description: 'เกมตอบคำถามสด 4 สีเรขาคณิต ฉายโปรเจกเตอร์ Smart Board และแยก 2 จอครู-นักเรียน สไตล์ Kahoot',
};

export default function LiveQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-dvh bg-[#FFFDF7] flex flex-col items-center justify-center text-[#18181B] space-y-4">
          <div className="w-12 h-12 border-4 border-[#FFD43B] border-t-transparent rounded-full animate-spin" />
          <p className="font-bold text-lg">กำลังโหลด PuffyQuiz Arena...</p>
        </div>
      }
    >
      <PuffyQuizArenaGame />
    </Suspense>
  );
}
