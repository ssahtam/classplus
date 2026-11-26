"use client";

import React, { memo } from "react";
import { classKidDataUrl, type KidReaction } from "@/lib/class-kid-avatar";
import {
  MASCOTS_DATA,
  MASCOT_REACTIONS,
  type MascotId,
  type MascotReaction,
} from "@/lib/classroom-mascots";

/**
 * เดิมโหลดสไปรต์ชีตล่วงหน้า — ตอนนี้ตัวละครวาดด้วย SVG ในโค้ด (ไม่มีไฟล์ให้โหลด) คงไว้ให้ผู้เรียกเดิมไม่พัง
 */
export function preloadMascotSprites(_ids: (MascotId | string)[], _includeReactions = true) {
  void _ids;
  void _includeReactions;
}

export interface MascotSpriteProps {
  id?: MascotId | string;
  size?: number;
  direction?: number; // 0..8 (default: 4 = facing center/front)
  reaction?: MascotReaction | null;
  className?: string;
  style?: React.CSSProperties;
}

export const MascotSprite = memo(function MascotSprite({
  id = "G01",
  size = 112,
  direction = 4,
  reaction = null,
  className = "",
  style = {},
}: MascotSpriteProps) {
  // 2026-11-22: ตัวละคร Class+ วาดด้วย SVG (src/lib/class-kid-avatar.ts) แทนสไปรต์ที่เลียนแบบการ์ตูนลิขสิทธิ์
  const key = MASCOTS_DATA[id] ? id : "G01";
  const isReaction = reaction !== null && MASCOT_REACTIONS.includes(reaction);
  const src = classKidDataUrl(String(key), {
    direction: Math.max(0, Math.min(8, direction ?? 4)),
    reaction: isReaction ? (reaction as KidReaction) : null,
  });
  return (
    <div
      className={`relative select-none pointer-events-none ${className}`}
      style={{ width: Math.round(size), height: Math.round((size * 140) / 120), ...style }}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} className="block h-full w-full" />
    </div>
  );
});

export default MascotSprite;
