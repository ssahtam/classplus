"use client";

import React, { useEffect } from "react";
import type { Student } from "../types";
import { CircusWheelModal } from "@/components/tools/activities/CircusWheelModal";
import { broadcastClassroomState } from "@/lib/classroom-broadcast";

export interface QuickLuckyWheelModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  /** PHASE-G3: วงล้อไม่ให้ดาวแล้ว (ครูให้ดาวเองในห้องเรียน) — คงไว้ให้ผู้เรียกเดิมไม่ต้องแก้ */
  onAwardPoints?: (studentId: string, amount: number, reason: string, mutationId?: string) => Promise<boolean>;
  roomName?: string;
  roomPin?: string;
}

export const QuickLuckyWheelModal: React.FC<QuickLuckyWheelModalProps> = ({
  isOpen,
  onClose,
  students,
  roomPin,
}) => {
  // Broadcast live state to student mobile screens when the wheel opens or closes (scoped to roomPin)
  useEffect(() => {
    if (isOpen) {
      broadcastClassroomState(
        {
          mode: "wheel",
          title: "🎡 วงล้อนำโชคกำลังหมุน!",
          subtitle: "ลุ้นว่าใครจะได้รับการสุ่มขึ้นมาทำกิจกรรมหน้าชั้น...",
          timestamp: Date.now(),
          roomPin,
        },
        roomPin
      );
    } else {
      broadcastClassroomState(
        {
          mode: "idle",
          title: "📖 คาบเรียนวิทยาการคำนวณ",
          subtitle: "ตั้งใจฟังคุณครูและร่วมกิจกรรมหน้าชั้น",
          timestamp: Date.now(),
          roomPin,
        },
        roomPin
      );
    }
  }, [isOpen, roomPin]);

  if (!isOpen) return null;

  return (
    <CircusWheelModal
      isOpen={isOpen}
      onClose={onClose}
      students={students.map((s, idx) => ({
        id: s.id,
        name: s.name,
        number: s.number ?? idx + 1,
      }))}
    />
  );
};

export default QuickLuckyWheelModal;
