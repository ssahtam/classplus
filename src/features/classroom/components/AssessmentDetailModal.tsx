"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Star, Sparkles, Award, Target } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";
import {
  CHARACTER_ITEMS,
  COMPETENCY_ITEMS,
  type AssessmentRating,
  type Student,
} from "../types";

interface AssessmentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  mode: "character" | "competency";
  initialSubScores?: Record<number, AssessmentRating>;
  initialOverallScore?: AssessmentRating;
  onSave: (
    studentId: string,
    overall: AssessmentRating,
    subScores: Record<number, AssessmentRating>
  ) => void;
}

export function AssessmentDetailModal({
  isOpen,
  onClose,
  student,
  mode,
  initialSubScores = {},
  initialOverallScore,
  onSave,
}: AssessmentDetailModalProps) {
  const [scores, setScores] = useState<Record<number, AssessmentRating>>({});

  useEffect(() => {
    if (isOpen) {
      setScores(initialSubScores || {});
    }
  }, [isOpen, initialSubScores]);

  if (!isOpen || !student) return null;

  const items = mode === "character" ? CHARACTER_ITEMS : COMPETENCY_ITEMS;
  const isCharacter = mode === "character";

  const handleSetScore = (id: number, val: AssessmentRating) => {
    sound.playPop();
    setScores((prev) => ({ ...prev, [id]: val }));
  };

  const handleSetAll = (val: AssessmentRating) => {
    sound.playWin();
    const next: Record<number, AssessmentRating> = {};
    items.forEach((it) => {
      next[it.id] = val;
    });
    setScores(next);
  };

  // Compute overall score automatically from sub-scores
  const computedOverall: AssessmentRating = (() => {
    const scoredValues = Object.values(scores).map(Number).filter((n) => !isNaN(n));
    if (scoredValues.length === 0) return initialOverallScore || "3";
    const sum = scoredValues.reduce((a, b) => a + b, 0);
    const avg = sum / items.length;
    if (avg >= 2.5) return "3";
    if (avg >= 1.5) return "2";
    if (avg >= 1.0) return "1";
    return "0";
  })();

  const handleSave = () => {
    sound.playStarChime();
    launchConfetti();
    onSave(student.id, computedOverall, scores);
    onClose();
  };

  const avatarModel = getStudent3DModel({
    id: student.id,
    name: student.name,
    number: student.number,
    avatar: student.avatar,
  });

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 15 }}
          transition={{ type: "spring", stiffness: 350, damping: 24 }}
          className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-amber-50/80 via-white to-indigo-50/60 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="relative">
                <img
                  src={avatarModel.src}
                  alt={student.name}
                  className="h-12 w-12 object-contain drop-shadow-sm"
                  onError={(e) => {
                    e.currentTarget.src = "/students/primary-boy-1.png";
                  }}
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-black text-white">
                    #{student.number}
                  </span>
                  <h3 className="text-base font-black text-slate-900">
                    {student.name}
                  </h3>
                </div>
                <p className="text-xs font-bold text-slate-500 mt-0.5 flex items-center gap-1">
                  {isCharacter ? (
                    <>
                      <Award className="h-3.5 w-3.5 text-purple-500" />
                      <span>ประเมินคุณลักษณะอันพึงประสงค์ 8 ประการตามหลักสูตร</span>
                    </>
                  ) : (
                    <>
                      <Target className="h-3.5 w-3.5 text-emerald-600" />
                      <span>ประเมินสมรรถนะสำคัญของผู้เรียน 5 ด้าน</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Quick Buttons Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-600">ประเมินด่วนทุกข้อ:</span>
              <button
                type="button"
                onClick={() => handleSetAll("3")}
                className="rounded-lg bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1 font-black text-emerald-800 transition active:scale-95"
              >
                ★ 3 ดีเยี่ยมทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => handleSetAll("2")}
                className="rounded-lg bg-sky-100 hover:bg-sky-200 px-2.5 py-1 font-black text-sky-800 transition active:scale-95"
              >
                ◆ 2 ดีทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => handleSetAll("1")}
                className="rounded-lg bg-amber-100 hover:bg-amber-200 px-2.5 py-1 font-black text-amber-800 transition active:scale-95"
              >
                ● 1 ผ่านทั้งหมด
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-600">สรุปผลระดับ:</span>
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-black shadow-2xs ${
                  computedOverall === "3"
                    ? "bg-emerald-600 text-white"
                    : computedOverall === "2"
                    ? "bg-sky-600 text-white"
                    : computedOverall === "1"
                    ? "bg-amber-500 text-amber-950"
                    : "bg-rose-500 text-white"
                }`}
              >
                {computedOverall === "3"
                  ? "★ 3 (ดีเยี่ยม)"
                  : computedOverall === "2"
                  ? "◆ 2 (ดี)"
                  : computedOverall === "1"
                  ? "● 1 (ผ่าน)"
                  : "✕ 0 (ปรับปรุง)"}
              </span>
            </div>
          </div>

          {/* Items List (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
            {items.map((it) => {
              const currentScore = scores[it.id];
              return (
                <div
                  key={it.id}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    currentScore
                      ? "border-amber-200/80 bg-amber-50/20"
                      : "border-slate-200/90 bg-white"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-800 text-[10px] font-black text-white shrink-0">
                          {it.id}
                        </span>
                        <h4 className="text-xs sm:text-sm font-black text-slate-900">
                          {it.title}
                        </h4>
                      </div>
                      <p className="mt-1 text-[11px] sm:text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {it.desc}
                      </p>
                    </div>

                    {/* Score Buttons (3, 2, 1, 0) */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {(
                        [
                          { val: "3", label: "3 ดีเยี่ยม", bg: "bg-emerald-600 text-white", active: "ring-2 ring-emerald-500", inactive: "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200" },
                          { val: "2", label: "2 ดี", bg: "bg-sky-600 text-white", active: "ring-2 ring-sky-500", inactive: "bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200" },
                          { val: "1", label: "1 ผ่าน", bg: "bg-amber-500 text-amber-950 font-black", active: "ring-2 ring-amber-400", inactive: "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200" },
                          { val: "0", label: "0 ปรับปรุง", bg: "bg-rose-600 text-white", active: "ring-2 ring-rose-500", inactive: "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200" },
                        ] as const
                      ).map((b) => {
                        const isSelected = currentScore === b.val;
                        return (
                          <button
                            key={b.val}
                            type="button"
                            onClick={() => handleSetScore(it.id, b.val)}
                            className={`rounded-xl px-2.5 py-1 text-xs font-black transition active:scale-95 shadow-2xs ${
                              isSelected ? b.bg + " " + b.active : b.inactive
                            }`}
                          >
                            {b.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-5 py-3">
            <span className="text-xs text-slate-500 font-medium">
              ประเมินแล้ว {Object.keys(scores).length} จาก {items.length} ข้อ
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 transition"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 px-5 py-2 text-xs font-black text-white shadow-md transition active:scale-95"
              >
                <Check className="h-4 w-4" />
                <span>บันทึกผลการประเมิน</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
