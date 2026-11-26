"use client";

import React from "react";
import { Sparkles, Users } from "lucide-react";
import { motion } from "framer-motion";

interface EmptyClassroomStateProps {
  onLoadDemoData?: () => void;
}

/**
 * Single Responsibility: Empty State UI when no students exist in the classroom.
 */
export const EmptyClassroomState: React.FC<EmptyClassroomStateProps> = ({
  onLoadDemoData,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center bg-white/70 backdrop-blur-md rounded-3xl border border-dashed border-amber-200/90 shadow-sm max-w-lg mx-auto my-8">
      <div className="w-16 h-16 rounded-3xl bg-amber-100 flex items-center justify-center text-amber-600 mb-4 shadow-xs">
        <Users className="w-8 h-8" strokeWidth={1.75} />
      </div>
      <h3 className="text-lg font-bold text-amber-950 mb-1">ยังไม่มีข้อมูลนักเรียนในห้องเรียนนี้</h3>
      <p className="text-xs text-amber-800/70 mb-5 max-w-xs">
        คุณครูสามารถเพิ่มรายชื่อนักเรียน หรือนำเข้าข้อมูลตัวอย่างเพื่อเริ่มทดลองใช้งานผังที่นั่ง 3D
      </p>
      {onLoadDemoData && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={onLoadDemoData}
          className="inline-flex items-center gap-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs px-5 py-2.5 shadow-sm transition"
        >
          <Sparkles className="w-4 h-4" strokeWidth={1.75} />
          <span>โหลดข้อมูลนักเรียนตัวอย่าง</span>
        </motion.button>
      )}
    </div>
  );
};
