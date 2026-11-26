"use client";

import React from "react";

export interface EmptyDeskCardProps {
  gridColumn: number;
  seatNumber?: number;
  isEditMode?: boolean;
  onDrop?: () => void;
  onClick?: () => void;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EmptyDeskCard: Cute Soft Neo-Brutalist Empty Classroom Desk Unit
 * ─────────────────────────────────────────────────────────────────────────────
 * Renders an empty desk slot when room capacity exceeds student count or
 * when a seat is unoccupied. Supports drop and click targets in edit mode.
 */
export const EmptyDeskCard: React.FC<EmptyDeskCardProps> = ({
  gridColumn,
  seatNumber,
  isEditMode,
  onDrop,
  onClick,
}) => {
  return (
    <div
      onDragOver={(e) => {
        if (isEditMode) e.preventDefault();
      }}
      onDrop={(e) => {
        if (isEditMode && onDrop) {
          e.preventDefault();
          onDrop();
        }
      }}
      onClick={onClick}
      className={`group relative flex flex-col items-center select-none w-full transition-all duration-200 ${
        isEditMode
          ? "cursor-pointer hover:scale-102 hover:opacity-100"
          : "opacity-60 hover:opacity-85"
      }`}
      style={{ gridColumn }}
    >
      <div className="relative flex w-full flex-col items-center">
        {/* Chair backrest outline */}
        <div className="w-16 sm:w-20 h-8 rounded-t-2xl bg-white border-[2px] border-dashed border-[var(--wc-border)] mx-auto -mb-5 relative z-0 flex items-start justify-center pt-1">
          <div className="w-6 h-1 rounded-full bg-[#18181B]/10" />
        </div>

        {/* Empty seat space */}
        <div className="relative z-10 flex h-24 sm:h-28 w-full flex-col items-center justify-center -mb-2">
          <span className="text-2xl sm:text-3xl opacity-35 filter grayscale">🪑</span>
          <span className="text-[10px] font-bold text-[var(--wc-text-primary)]/40 mt-1">โต๊ะว่าง</span>
        </div>

        {/* Desk Surface (โต๊ะนักเรียน) */}
        <div className="relative z-20 w-full rounded-[1.6rem] border-[2px] border-dashed border-[var(--wc-border)] bg-white px-2 py-2 text-center shadow-[0_2px_8px_rgba(91,74,50,.08)]/15 min-h-[58px] flex flex-col items-center justify-center">
          <span className="text-[10px] font-semibold text-[var(--wc-text-primary)]/60">
            {seatNumber ? `ที่นั่งว่าง #${seatNumber}` : "ที่นั่งว่าง"}
          </span>
          {isEditMode && (
            <span className="text-[9px] font-bold text-[var(--wc-text-primary)]/70 mt-0.5">
              คลิกเพื่อย้ายมาที่นี่
            </span>
          )}
        </div>

        {/* Desk Legs */}
        <div className="w-[84%] flex justify-between px-3 -mt-1 z-10">
          <div className="w-1.5 h-3 bg-[#18181B]/30 rounded-b-sm" />
          <div className="w-1.5 h-3 bg-[#18181B]/30 rounded-b-sm" />
        </div>
      </div>
    </div>
  );
};
