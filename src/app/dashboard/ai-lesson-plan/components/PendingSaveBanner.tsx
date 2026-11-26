"use client";

// 📌 SYSTEM-7A: ผล AI ที่สร้างแล้วแต่ยังบันทึกเข้าบัญชีไม่ได้ — แสดงสถานะตามจริง และให้ลองบันทึกซ้ำโดยไม่เรียก AI ใหม่
interface PendingSaveBannerProps {
  kind: "exam" | "worksheet";
  what: string;
  message: string;
  onRetry: () => void;
}

export function PendingSaveBanner({ kind, what, message, onRetry }: PendingSaveBannerProps) {
  return (
    <div
      role="alert"
      data-pending-save={kind}
      className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 sm:flex-row sm:items-center sm:justify-between print:hidden"
    >
      <span>
        ⚠️ {what}ที่ AI สร้างแสดงอยู่ด้านล่าง แต่ยังไม่ได้บันทึกเข้าบัญชี: {message}
      </span>
      <button
        type="button"
        data-retry-save={kind}
        onClick={onRetry}
        className="shrink-0 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-black text-amber-900 transition hover:bg-amber-100 active:scale-95"
      >
        💾 ลองบันทึกอีกครั้ง (ไม่เรียก AI ใหม่)
      </button>
    </div>
  );
}
