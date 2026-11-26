"use client";

import React from "react";
import {
  Shuffle,
  RotateCcw,
  Sparkles,
  ArrowUpDown,
  Move,
  Check,
  Armchair,
} from "lucide-react";
import { STARS_ENABLED } from "@/lib/features";

export interface SeatingChartToolbarProps {
  layout: { rows: number; cols: number };
  onLayoutChange: (layout: { rows: number; cols: number }) => void;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onShuffle: () => void;
  onResetToNumber: () => void;
  onSortByPoints: () => void;
  isOperating: boolean;
}

/**
 * Clean & Compact Seating Chart Toolbar
 * Keeps the controls minimal, touch-friendly, and non-intrusive.
 */
export const SeatingChartToolbar: React.FC<SeatingChartToolbarProps> = ({
  layout,
  onLayoutChange,
  isEditMode,
  onToggleEditMode,
  onShuffle,
  onResetToNumber,
  onSortByPoints,
  isOperating,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white px-4 py-2.5 rounded-[1.6rem] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
      {/* ฝั่งซ้าย: ตัวเลือกขนาดแถว x คอลัมน์ */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wc-text-primary)]">
          <Armchair className="w-4 h-4 text-[var(--wc-text-primary)]" strokeWidth={2.5} />
          <span>ผังที่นั่ง:</span>
        </div>
        <select
          value={`${layout.rows}x${layout.cols}`}
          onChange={(e) => {
            const [r, c] = e.target.value.split("x").map(Number);
            onLayoutChange({ rows: r, cols: c });
          }}
          className="text-xs font-semibold bg-white border border-[var(--wc-border)] rounded-xl px-3 py-1.5 text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] focus:outline-hidden cursor-pointer"
        >
          <option value="3x4">3 แถว x 4 โต๊ะ (12 คน)</option>
          <option value="4x5">4 แถว x 5 โต๊ะ (20 คน)</option>
          <option value="4x6">4 แถว x 6 โต๊ะ (24 คน)</option>
          <option value="5x6">5 แถว x 6 โต๊ะ (30 คน)</option>
          <option value="5x7">5 แถว x 7 โต๊ะ (35 คน)</option>
          <option value="6x6">6 แถว x 6 โต๊ะ (36 คน)</option>
          <option value="6x7">6 แถว x 7 โต๊ะ (42 คน)</option>
        </select>
      </div>

      {/* ฝั่งขวา: ปุ่มสลับ/สุ่ม/จัดเรียง/สลับที่นั่ง */}
      <div className="flex flex-wrap items-center gap-2">
        {/* ปุ่มสุ่มที่นั่ง (Tactile Highlight) */}
        <button
          type="button"
          disabled={isOperating}
          onClick={onShuffle}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] text-xs font-semibold transition-all  active:shadow-[0_2px_8px_rgba(91,74,50,.08)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title="สุ่มที่นั่งใหม่ทุกคน"
        >
          <Shuffle className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>สุ่มที่นั่ง</span>
        </button>

        {/* ปุ่มจัดเรียงตามเลขที่ */}
        <button
          type="button"
          disabled={isOperating}
          onClick={onResetToNumber}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[var(--wc-paper-grain)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] text-xs font-semibold transition-all  disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title="เรียงตามเลขที่ 1, 2, 3..."
        >
          <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
          <span>ตามเลขที่</span>
        </button>

        {/* ปุ่มจัดเรียงตามคะแนนสะสม */}
        {STARS_ENABLED && (
        <button
          type="button"
          disabled={isOperating}
          onClick={onSortByPoints}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[var(--wc-paper-grain)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] text-xs font-semibold transition-all  disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title="เรียงตามดาวสะสมจากมากไปน้อย"
        >
          <ArrowUpDown className="w-3.5 h-3.5 stroke-[2.2]" />
          <span>ตามคะแนน</span>
        </button>
        )}

        {/* สลับโหมดแก้ไข/สลับตำแหน่ง */}
        <button
          type="button"
          onClick={onToggleEditMode}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-all  cursor-pointer ${
            isEditMode
              ? "bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] hover:bg-[#D3EBDC]"
              : "bg-[var(--wc-primary-wash)] hover:bg-[#D5DDF8] text-[var(--wc-primary)]"
          }`}
        >
          {isEditMode ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>เสร็จสิ้น</span>
            </>
          ) : (
            <>
              <Move className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>สลับตำแหน่ง</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
