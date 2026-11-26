'use client';

import React from 'react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  Check,
  BookOpen,
  RotateCcw,
  HelpCircle,
} from 'lucide-react';
import type { QuizSet } from '@/lib/puffyquiz/quizSets';

interface RacingQuestionBankModalProps {
  isOpen: boolean;
  onClose: () => void;
  quizSets: QuizSet[];
  selectedQuizId: string | null;
  onSelectQuizSet: (id: string | null) => void;
  onEditQuizSet: (quizSet: QuizSet) => void;
  onDeleteQuizSet: (id: string) => void;
  onCreateNewQuizSet: () => void;
  onOpenAIModal: () => void;
  onRestoreDefaults: () => void;
}

export const RacingQuestionBankModal: React.FC<RacingQuestionBankModalProps> = ({
  isOpen,
  onClose,
  quizSets,
  selectedQuizId,
  onSelectQuizSet,
  onEditQuizSet,
  onDeleteQuizSet,
  onCreateNewQuizSet,
  onOpenAIModal,
  onRestoreDefaults,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in">
      <div className="bg-[#FFFDF7] border-[3px] border-[#0F172A] shadow-[6px_6px_0px_#0F172A] max-w-4xl w-full max-h-[90vh] rounded-3xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-[#FFE600] px-5 py-4 border-b-[3px] border-[#0F172A] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white border-[2px] border-[#0F172A] shadow-[2px_2px_0px_#0F172A] flex items-center justify-center text-xl">
              📖
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-[#0F172A]">
                คลังคำถาม & จัดการโจทย์แข่งรถ (Thunder Racing)
              </h2>
              <p className="text-xs font-bold text-slate-700">
                เพิ่มโจทย์ล่วงหน้า, แก้ไขคำตอบ, ลบชุดคำถามที่ไม่ต้องการออกได้อิสระ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border-[2px] border-[#0F172A] bg-white hover:bg-rose-100 flex items-center justify-center text-[#0F172A] shadow-[2px_2px_0px_#0F172A] cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="p-4 bg-white border-b-2 border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCreateNewQuizSet}
              className="px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white font-black text-xs md:text-sm border-[2px] border-[#0F172A] shadow-[2px_2px_0px_#0F172A] flex items-center gap-1.5 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>+ สร้างชุดคำถามใหม่ล่วงหน้า</span>
            </button>

            <button
              type="button"
              onClick={onOpenAIModal}
              className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0F172A] font-black text-xs md:text-sm border-[2px] border-[#0F172A] shadow-[2px_2px_0px_#0F172A] flex items-center gap-1.5 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
            >
              <Sparkles className="w-4 h-4 text-amber-900" />
              <span>สร้างด้วย AI 5 วิ</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (confirm('ต้องการคืนค่าชุดคำถามเริ่มต้นทั้งหมดใช่หรือไม่?')) {
                onRestoreDefaults();
              }
            }}
            className="text-xs font-bold text-slate-500 hover:text-slate-900 underline flex items-center gap-1 cursor-pointer"
            title="คืนค่าชุดคำถามมาตรฐานตัวอย่าง"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่าชุดเริ่มต้น</span>
          </button>
        </div>

        {/* List of Quiz Sets */}
        <div className="p-4 md:p-6 overflow-y-auto flex-1 space-y-3.5 bg-[#FFFDF7]">
          {quizSets.length === 0 ? (
            <div className="py-12 text-center text-slate-500 font-bold space-y-3">
              <p className="text-base">ไม่มีชุดคำถามในคลังขณะนี้</p>
              <button
                type="button"
                onClick={onCreateNewQuizSet}
                className="px-4 py-2 rounded-xl bg-[#10B981] text-white font-black text-sm border-2 border-[#0F172A] shadow-[2px_2px_0px_#0F172A]"
              >
                + สร้างชุดคำถามแรกของคุณ
              </button>
            </div>
          ) : (
            quizSets.map((qs) => {
              const isSelected = selectedQuizId === qs.id;
              return (
                <div
                  key={qs.id}
                  className={`p-4 rounded-2xl border-[2.5px] border-[#0F172A] transition-all shadow-[3px_3px_0px_#0F172A] ${
                    isSelected
                      ? 'bg-amber-50 ring-2 ring-amber-400'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-200 border-2 border-[#0F172A] flex items-center justify-center text-lg shrink-0">
                        ⭐
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-sm md:text-base text-[#0F172A]">
                            {qs.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-[#0F172A] text-xs font-black border border-[#0F172A]">
                            {qs.questions.length} ข้อ
                          </span>
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-white text-xs font-black border border-[#0F172A]">
                              ✔ เลือกใช้แข่งอยู่
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 font-bold mt-1 line-clamp-1">
                          {qs.description || 'ชุดคำถามสำหรับใช้แข่งรถเก็บคะแนน'}
                        </p>
                      </div>
                    </div>

                    {/* Action buttons on card */}
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectQuizSet(isSelected ? null : qs.id);
                        }}
                        className={`px-3 py-1.5 rounded-xl border-[2px] border-[#0F172A] font-black text-xs cursor-pointer shadow-[1.5px_1.5px_0px_#0F172A] ${
                          isSelected
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-[#FFE600] text-[#0F172A] hover:bg-[#FFD700]'
                        }`}
                      >
                        {isSelected ? 'ยกเลิกการเลือก' : 'เลือกใช้แข่ง'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditQuizSet(qs)}
                        className="px-3 py-1.5 rounded-xl border-[2px] border-[#0F172A] bg-sky-100 hover:bg-sky-200 text-sky-900 font-black text-xs flex items-center gap-1 cursor-pointer shadow-[1.5px_1.5px_0px_#0F172A]"
                        title="แก้ไขโจทย์ / เพิ่มคำถาม / ลบข้อ"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>แก้ไข/เพิ่มข้อ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteQuizSet(qs.id)}
                        className="px-2.5 py-1.5 rounded-xl border-[2px] border-[#0F172A] bg-rose-100 hover:bg-rose-200 text-rose-800 font-black text-xs flex items-center gap-1 cursor-pointer shadow-[1.5px_1.5px_0px_#0F172A]"
                        title="ลบชุดคำถามนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบชุด</span>
                      </button>
                    </div>
                  </div>

                  {/* Question Samples Preview */}
                  {qs.questions.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-dashed border-slate-200 flex flex-wrap gap-2 text-xs text-slate-600">
                      <span className="font-bold text-slate-400">ตัวอย่างโจทย์:</span>
                      {qs.questions.slice(0, 3).map((q, idx) => (
                        <span key={q.id || idx} className="bg-slate-100 px-2 py-0.5 rounded-md font-medium text-slate-700">
                          {idx + 1}. {q.question.length > 30 ? q.question.slice(0, 30) + '...' : q.question}
                        </span>
                      ))}
                      {qs.questions.length > 3 && (
                        <span className="text-slate-400 font-bold">และอีก {qs.questions.length - 3} ข้อ</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-[#FFF8E7] border-t-[3px] border-[#0F172A] flex items-center justify-between">
          <span className="text-xs font-bold text-slate-600">
            💡 คุณครูสามารถสร้างโจทย์ล่วงหน้าไว้ได้หลายชุด แล้วกดเลือกใช้แข่งได้ทันที
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border-[2px] border-[#0F172A] bg-white hover:bg-slate-100 font-black text-xs text-[#0F172A] shadow-[2px_2px_0px_#0F172A] cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};
