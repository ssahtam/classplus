"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, Sparkles, User, Heart } from "lucide-react";
import { studentSound } from "./student-sound";

interface StudentAvatarPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedAvatar: string;
  onSelectAvatar: (avatarSrc: string) => void;
}

const BOY_AVATARS = [
  { id: 1, src: "/students/primary-boy-1.png", tag: "ชูสองนิ้วยิ้มร่าเริง" },
  { id: 2, src: "/students/primary-boy-2.png", tag: "อ่านหนังสือวิทยาศาสตร์" },
  { id: 3, src: "/students/primary-boy-3.png", tag: "กระโดดดีใจมินิฮาร์ท" },
  { id: 4, src: "/students/primary-boy-4.png", tag: "ถือกระเป๋าสุดเท่" },
  { id: 5, src: "/students/primary-boy-5.png", tag: "กอดอกยิ้มมั่นใจ" },
  { id: 6, src: "/students/primary-boy-6.png", tag: "ใส่หูฟังดนตรีร่าเริง" },
  { id: 7, src: "/students/primary-boy-7.png", tag: "เล่นเกม Switch สุดฉลาด" },
  { id: 8, src: "/students/primary-boy-8.png", tag: "สะพายกระเป๋าเป้" },
  { id: 9, src: "/students/primary-boy-9.png", tag: "นั่งโต๊ะเรียนขยันขันแข็ง" },
  { id: 10, src: "/students/primary-boy-10.png", tag: "เหยียบลูกบอลสปอร์ตแมน" },
  { id: 11, src: "/students/primary-boy-11.png", tag: "นั่งเท้าคางน่ารัก" },
  { id: 12, src: "/students/primary-boy-12.png", tag: "หมวกเหลืองแลบลิ้นขี้เล่น" },
];

const GIRL_AVATARS = [
  { id: 1, src: "/students/primary-girl-1.png", tag: "ชูสองนิ้วยิ้มหวาน" },
  { id: 2, src: "/students/primary-girl-2.png", tag: "กอดสมุดโน้ตสดใส" },
  { id: 3, src: "/students/primary-girl-3.png", tag: "ขยิบตาสองนิ้วชนะเลิศ" },
  { id: 4, src: "/students/primary-girl-4.png", tag: "ใส่แว่นนักคิดตัวน้อย" },
  { id: 5, src: "/students/primary-girl-5.png", tag: "ผมแกละสองข้างแก้มป่อง" },
  { id: 6, src: "/students/primary-girl-6.png", tag: "กระบอกน้ำกระต่ายชมพู" },
  { id: 7, src: "/students/primary-girl-7.png", tag: "นั่งสมาธิเท้าคางหวาน" },
  { id: 8, src: "/students/primary-girl-8.png", tag: "คะแนน 100 เต็มเปี่ยม!" },
  { id: 9, src: "/students/primary-girl-9.png", tag: "ถือกระเป๋าหมีน้อย" },
  { id: 10, src: "/students/primary-girl-10.png", tag: "หมวกเหลืองสะพายเป้" },
  { id: 11, src: "/students/primary-girl-11.png", tag: "นั่งโต๊ะกล่องดินสอน่ารัก" },
  { id: 12, src: "/students/primary-girl-12.png", tag: "กอดหนังสือเรียนตาหยี" },
];

export const StudentAvatarPickerModal: React.FC<StudentAvatarPickerModalProps> = ({
  isOpen,
  onClose,
  selectedAvatar,
  onSelectAvatar,
}) => {
  const isGirlInit = selectedAvatar.includes("girl");
  const [tab, setTab] = useState<"boy" | "girl">(isGirlInit ? "girl" : "boy");
  const [tempSelected, setTempSelected] = useState<string>(selectedAvatar);

  if (!isOpen) return null;

  const currentList = tab === "boy" ? BOY_AVATARS : GIRL_AVATARS;

  const handleSelect = (src: string) => {
    studentSound.playTap();
    setTempSelected(src);
  };

  const handleConfirm = () => {
    studentSound.playCorrect();
    onSelectAvatar(tempSelected);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, y: 100, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 100, scale: 0.95 }}
          transition={{ type: "spring", stiffness: 350, damping: 28 }}
          className="w-full max-w-lg bg-[#FAF6EE] rounded-t-3xl sm:rounded-3xl border-2 border-amber-300/80 shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
        >
          {/* Header */}
          <div className="relative px-5 pt-4 pb-3 border-b border-amber-200/80 bg-white/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-400 text-amber-950 font-black text-sm shadow-xs">
                ✨
              </span>
              <div>
                <h3 className="text-base font-black text-amber-950">
                  เลือกมาสคอตนักเรียน 3D
                </h3>
                <p className="text-xs text-amber-800/80">
                  แตะเลือกตัวละคร 3D ประจำตัวคุณ
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                studentSound.playTap();
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-amber-100 hover:bg-amber-200 active:scale-95 text-amber-900 flex items-center justify-center transition-all cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Gender Tabs */}
          <div className="p-3 bg-amber-50/70 border-b border-amber-200/50 flex gap-2">
            <button
              onClick={() => {
                studentSound.playTap();
                setTab("boy");
              }}
              className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "boy"
                  ? "bg-sky-500 text-white shadow-md shadow-sky-500/30 border-b-2 border-sky-700"
                  : "bg-white/80 text-slate-700 hover:bg-white border border-amber-200"
              }`}
            >
              <span>👦</span>
              <span>เด็กชาย (12 แบบ)</span>
            </button>

            <button
              onClick={() => {
                studentSound.playTap();
                setTab("girl");
              }}
              className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "girl"
                  ? "bg-pink-500 text-white shadow-md shadow-pink-500/30 border-b-2 border-pink-700"
                  : "bg-white/80 text-slate-700 hover:bg-white border border-amber-200"
              }`}
            >
              <span>👧</span>
              <span>เด็กหญิง (12 แบบ)</span>
            </button>
          </div>

          {/* Avatars Grid */}
          <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-3 flex-1 overscroll-contain">
            {currentList.map((item) => {
              const isSelected = tempSelected === item.src;
              return (
                <button
                  key={item.src}
                  type="button"
                  onClick={() => handleSelect(item.src)}
                  className={`group relative flex flex-col items-center p-2 rounded-2xl border-2 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-amber-100/90 border-amber-500 shadow-md shadow-amber-500/20 scale-102"
                      : "bg-white/80 hover:bg-white border-amber-200/70 hover:border-amber-300"
                  }`}
                >
                  {/* Selected check badge */}
                  {isSelected && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md z-10"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </motion.div>
                  )}

                  {/* Character Image */}
                  <div className="relative w-20 h-24 flex items-center justify-center overflow-hidden">
                    <Image
                      src={item.src}
                      alt={item.tag}
                      width={80}
                      height={96}
                      className="object-contain drop-shadow-md group-hover:scale-105 transition-transform"
                      unoptimized
                    />
                  </div>

                  {/* Pose label */}
                  <span className="mt-1 text-[10px] font-bold text-amber-950 text-center leading-tight line-clamp-1">
                    {item.tag}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Footer Action */}
          <div className="p-3 bg-white/90 border-t border-amber-200/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-amber-100 border border-amber-300 flex items-center justify-center">
                <Image
                  src={tempSelected}
                  alt="Selected avatar"
                  width={36}
                  height={36}
                  className="object-contain"
                  unoptimized
                />
              </div>
              <div className="text-left">
                <p className="text-[11px] text-amber-800 font-medium">ตัวละครที่เลือก</p>
                <p className="text-xs font-black text-amber-950">พร้อมเข้าห้องเรียน!</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="px-6 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 active:translate-y-0.5 text-white font-black text-sm shadow-md shadow-amber-500/30 border-b-4 border-amber-700 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>ยืนยันตัวละครนี้</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
