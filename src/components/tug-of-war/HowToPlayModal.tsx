import React from 'react';
import { X } from 'lucide-react';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pointer-events-auto"
    >
      <div className="comic-border w-full max-w-md bg-[#FFFBEB] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F2A516] border-b-[3px] border-[#2B2A33] flex items-center justify-between">
          <h2 id="how-to-play-title" className="font-[family-name:var(--font-prompt)] font-bold text-xl text-[#2B2A33]">
            ❓ วิธีเล่นใน 3 วินาที
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างวิธีเล่น"
            className="comic-button w-9 h-9 rounded-xl bg-[#D93348] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 font-[family-name:var(--font-prompt)] text-[#2B2A33]">
          <div className="comic-border-sm bg-white px-4 py-3 rounded-xl flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#D93348] text-white font-bold text-base flex items-center justify-center border-2 border-[#2B2A33] shrink-0">
              1
            </span>
            <p className="font-bold text-sm sm:text-base">
              เลือกอยู่ <span className="text-[#D93348]">ทีมแดง</span> หรือ{' '}
              <span className="text-[#1B6FE0]">ทีมฟ้า</span> (หรือให้ครูสุ่มให้)
            </p>
          </div>

          <div className="comic-border-sm bg-white px-4 py-3 rounded-xl flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#1B6FE0] text-white font-bold text-base flex items-center justify-center border-2 border-[#2B2A33] shrink-0">
              2
            </span>
            <p className="font-bold text-sm sm:text-base">
              กดปุ่มคำตอบ <span className="text-[#D97706]">A, B, C, D</span> ที่ถูกต้องให้ไวที่สุด
            </p>
          </div>

          <div className="comic-border-sm bg-white px-4 py-3 rounded-xl flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#168A4A] text-white font-bold text-base flex items-center justify-center border-2 border-[#2B2A33] shrink-0">
              3
            </span>
            <p className="font-bold text-sm sm:text-base">
              ตอบถูกดึงธงมา <span className="text-[#059669]">15%</span> ทีมไหนเข้าเส้นชัยก่อนชนะเลย!
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="comic-button w-full py-2.5 rounded-xl bg-[#168A4A] hover:bg-[#059669] text-white font-[family-name:var(--font-prompt)] font-bold text-base cursor-pointer mt-2"
          >
            เข้าใจแล้ว ลุยเลย!
          </button>
        </div>
      </div>
    </div>
  );
};
