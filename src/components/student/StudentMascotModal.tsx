"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Dices, Check, X, Shield, Smile, Wand2 } from "lucide-react";
import { studentSound } from "./student-sound";

export interface MascotOption {
  id: string;
  name: string;
  species: string;
  imgSrc: string;
  tag: string;
  colorScheme: string;
}

export const CLASSROOM_MASCOTS: MascotOption[] = [
  {
    id: "clay-dino",
    name: "พี่ไดโน่ ผ้าพันคอแดง",
    species: "Dinosaur",
    imgSrc: "/mascots/clay-dino.jpg",
    tag: "🦖 สายลุย",
    colorScheme: "from-emerald-400 to-teal-500",
  },
  {
    id: "clay-robot",
    name: "น้องโรบ็อต ดิจิทัล",
    species: "Robot",
    imgSrc: "/mascots/clay-robot.jpg",
    tag: "🤖 สายคำนวณ",
    colorScheme: "from-sky-400 to-indigo-500",
  },
  {
    id: "clay-monster",
    name: "มอนสเตอร์ ยิ้มแฉ่ง",
    species: "Friendly Monster",
    imgSrc: "/mascots/clay-monster.jpg",
    tag: "👾 สายเฮฮา",
    colorScheme: "from-purple-400 to-pink-500",
  },
  {
    id: "clay-astro-bear",
    name: "หมีอวกาศ สเปซแบร์",
    species: "Astronaut Bear",
    imgSrc: "/mascots/clay-astro-bear.jpg",
    tag: "🚀 สายนอกโลก",
    colorScheme: "from-blue-400 to-cyan-500",
  },
  {
    id: "clay-fox",
    name: "จิ้งจอก ฮีโร่หน้ากาก",
    species: "Fox Hero",
    imgSrc: "/mascots/clay-fox.jpg",
    tag: "🦊 สายว่องไว",
    colorScheme: "from-amber-400 to-orange-500",
  },
  {
    id: "clay-star",
    name: "ดาวน้อย ผู้ครองถ้วย",
    species: "Star Champion",
    imgSrc: "/mascots/clay-star.jpg",
    tag: "⭐ สายคว้าแชมป์",
    colorScheme: "from-yellow-400 to-amber-500",
  },
  {
    id: "clay-lion",
    name: "สิงโต เจ้าปัญญา",
    species: "Clay Lion",
    imgSrc: "/icons/3d-clay/lion-trans.png",
    tag: "🦁 สายพลังบวก",
    colorScheme: "from-orange-400 to-rose-500",
  },
  {
    id: "primary-boy-1",
    name: "หนุ่มน้อย อัจฉริยะ",
    species: "Student Boy",
    imgSrc: "/students/primary-boy-1.png",
    tag: "👦 สายวิชาการ",
    colorScheme: "from-blue-400 to-indigo-500",
  },
  {
    id: "primary-girl-1",
    name: "สาวน้อย คนเก่ง",
    species: "Student Girl",
    imgSrc: "/students/primary-girl-1.png",
    tag: "👧 สายน่ารัก",
    colorScheme: "from-pink-400 to-rose-500",
  },
];

export const ACCESSORY_TAGS = [
  "🎩 หมวกวิเศษ",
  "🕶️ แว่นเท่สปีด",
  "👑 มงกุฎแชมป์",
  "🎧 หูฟังเกมเมอร์",
  "🚀 ไอพ่นความเร็ว",
  "✨ ดาวนำโชค",
];

interface StudentMascotModalProps {
  isOpen: boolean;
  currentAvatar: string;
  onSelectMascot: (avatarUrl: string, mascotTag?: string) => void;
  onClose: () => void;
}

export const StudentMascotModal: React.FC<StudentMascotModalProps> = ({
  isOpen,
  currentAvatar,
  onSelectMascot,
  onClose,
}) => {
  const [selectedMascot, setSelectedMascot] = useState<MascotOption>(() => {
    return (
      CLASSROOM_MASCOTS.find((m) => m.imgSrc === currentAvatar) ||
      CLASSROOM_MASCOTS[0]
    );
  });
  const [selectedAccessory, setSelectedAccessory] = useState<string>("👑 มงกุฎแชมป์");

  if (!isOpen) return null;

  const handleRandomize = () => {
    studentSound.playTap();
    const randomIdx = Math.floor(Math.random() * CLASSROOM_MASCOTS.length);
    setSelectedMascot(CLASSROOM_MASCOTS[randomIdx]);
    const randomAccIdx = Math.floor(Math.random() * ACCESSORY_TAGS.length);
    setSelectedAccessory(ACCESSORY_TAGS[randomAccIdx]);
  };

  const handleConfirm = () => {
    studentSound.playStarEarn();
    onSelectMascot(selectedMascot.imgSrc, selectedAccessory);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in select-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="w-full max-w-lg rounded-3xl bg-gradient-to-b from-[#220c4a] via-[#1a083b] to-[#12052b] border-4 border-amber-400 p-5 sm:p-6 text-white shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Glow ambient background */}
        <div className="absolute -top-20 -right-20 w-48 h-48 rounded-full bg-amber-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-48 h-48 rounded-full bg-pink-500/20 blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 grid place-items-center text-xl font-black shadow-md">
              🎭
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">
                เลือกมาสคอตคู่หู (Quiz Mascot)
              </h3>
              <p className="text-[11px] text-amber-300 font-bold">
                มาสคอตของคุณจะปรากฏบนจอใหญ่โปรเจกเตอร์ครู!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white grid place-items-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Mascot Stage Preview */}
        <div className="py-4 flex flex-col items-center justify-center text-center relative shrink-0">
          <div className="relative">
            <motion.div
              key={selectedMascot.id}
              initial={{ scale: 0.8, rotate: -5 }}
              animate={{ scale: [1, 1.05, 1], rotate: [0, 2, -2, 0] }}
              transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-white/10 p-2.5 border-4 border-amber-300/80 shadow-[0_10px_30px_rgba(251,191,36,0.4)] backdrop-blur-md relative overflow-hidden grid place-items-center"
            >
              <img
                src={selectedMascot.imgSrc}
                alt={selectedMascot.name}
                className="w-full h-full object-contain drop-shadow-md rounded-2xl"
              />
            </motion.div>
            <span className="absolute -top-2 -right-2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-[10px] shadow-md border border-white/40">
              {selectedAccessory}
            </span>
          </div>

          <div className="mt-2.5 space-y-0.5">
            <h4 className="text-base sm:text-lg font-black text-amber-300">
              {selectedMascot.name}
            </h4>
            <p className="text-[11px] text-white/70 font-semibold">
              ประเภท: {selectedMascot.species} • {selectedMascot.tag}
            </p>
          </div>
        </div>

        {/* Mascot Grid Selector */}
        <div className="space-y-2 overflow-y-auto pr-1 flex-1 min-h-[140px] custom-scrollbar">
          <p className="text-xs font-black text-white/80">เลือกลายที่ชอบ:</p>
          <div className="grid grid-cols-3 sm:grid-cols-3 gap-2">
            {CLASSROOM_MASCOTS.map((mascot) => {
              const isSelected = selectedMascot.id === mascot.id;
              return (
                <button
                  key={mascot.id}
                  type="button"
                  onClick={() => {
                    studentSound.playTap();
                    setSelectedMascot(mascot);
                  }}
                  className={`p-2 rounded-2xl border-2 transition-all flex flex-col items-center text-center cursor-pointer relative ${
                    isSelected
                      ? "bg-amber-400/20 border-amber-300 shadow-md scale-102 ring-2 ring-amber-300/60"
                      : "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/30"
                  }`}
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/10 p-1 mb-1 grid place-items-center">
                    <img
                      src={mascot.imgSrc}
                      alt={mascot.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <span className="text-[11px] font-black text-white truncate w-full">
                    {mascot.name.split(" ")[0]}
                  </span>
                  <span className="text-[9px] text-amber-300/80 font-bold">
                    {mascot.tag}
                  </span>
                  {isSelected && (
                    <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white grid place-items-center text-[10px] font-black">
                      ✓
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Accessory Badges */}
          <div className="pt-2">
            <p className="text-xs font-black text-white/80 mb-1.5">ฉายา & พลังเสริม:</p>
            <div className="flex flex-wrap gap-1.5">
              {ACCESSORY_TAGS.map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => {
                    studentSound.playTap();
                    setSelectedAccessory(acc);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    selectedAccessory === acc
                      ? "bg-amber-400 text-slate-950 border-amber-300 font-black shadow-xs"
                      : "bg-white/10 text-white/80 border-white/15 hover:bg-white/20"
                  }`}
                >
                  {acc}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleRandomize}
            className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-white font-black text-xs transition cursor-pointer flex items-center gap-1.5 border border-white/20"
          >
            <Dices className="w-4 h-4 text-amber-300 animate-spin-slow" />
            <span>สุ่มนำโชค 🎲</span>
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 hover:brightness-110 active:scale-95 text-slate-950 font-black text-sm shadow-xl transition cursor-pointer flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>ใช้มาสคอตนี้เลย!</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
