"use client";

import React from "react";
import { sound } from "@/lib/sound";
import {
  Sparkles,
  Zap,
  CheckCircle2,
  X,
  BrainCircuit,
  ShieldCheck,
  Check,
} from "lucide-react";

import { AI_PROVIDER_INFO, type AiModelProvider } from "@/lib/ai-provider-info";

export type { AiModelProvider };

interface AiEngineModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedProvider: AiModelProvider;
  onSelectProvider: (provider: AiModelProvider) => void;
  onToast: (type: "success" | "error" | "info", msg: string) => void;
}

export function AiEngineModal({
  isOpen,
  onClose,
  selectedProvider,
  onSelectProvider,
  onToast,
}: AiEngineModalProps) {
  if (!isOpen) return null;

  const handleSelect = (provider: AiModelProvider, name: string) => {
    onSelectProvider(provider);
    sound.playPop();
    onToast("success", `เลือกโหมด AI: ${name} — ${AI_PROVIDER_INFO[provider].access}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl sm:p-7 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white shadow-soft-sm">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 sm:text-lg">
                เลือกรูปแบบ AI อัจฉริยะ (AI Engine)
              </h3>
              <p className="text-xs text-slate-500">
                ครูไม่ต้องใส่ API Key · ชื่อโมเดลที่ตอบจริงจะแจ้งหลังสร้างเสร็จ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Engine Cards Selection */}
        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              โหมด AI ที่แนะนำ (เลือกแล้วใช้งานได้เลย)
            </h4>
            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              <CheckCircle2 className="h-3 w-3" />
              <span>ไม่ต้องใช้คีย์</span>
            </span>
          </div>

          {/* 1. Google Gemini (คีย์ส่วนกลาง) */}
          <div
            onClick={() => handleSelect("gemini", AI_PROVIDER_INFO.gemini.label)}
            className={`group relative cursor-pointer rounded-2xl border-2 p-4 transition-all ${
              selectedProvider === "gemini"
                ? "border-blue-500 bg-blue-50/40 shadow-soft-sm ring-2 ring-blue-100"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="text-sm font-black text-slate-900">
                      {AI_PROVIDER_INFO.gemini.label} (แนะนำ)
                    </h5>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-800">
                      เร็วและแม่นยำสุด
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {AI_PROVIDER_INFO.gemini.route}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-emerald-600">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{AI_PROVIDER_INFO.gemini.access}</span>
                  </div>
                </div>
              </div>
              <div
                className={`grid h-5 w-5 place-items-center rounded-full border shrink-0 ${
                  selectedProvider === "gemini"
                    ? "border-blue-500 bg-blue-500 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedProvider === "gemini" && <Check className="h-3 w-3 stroke-[3]" />}
              </div>
            </div>
          </div>

          {/* 2. DeepSeek Reasoning */}
          <div
            onClick={() => handleSelect("deepseek", AI_PROVIDER_INFO.deepseek.label)}
            className={`group relative cursor-pointer rounded-2xl border-2 p-4 transition-all ${
              selectedProvider === "deepseek"
                ? "border-purple-500 bg-purple-50/40 shadow-soft-sm ring-2 ring-purple-100"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-purple-100 text-purple-700">
                  <BrainCircuit className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="text-sm font-black text-slate-900">
                      {AI_PROVIDER_INFO.deepseek.label}
                    </h5>
                    <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-black text-purple-800">
                      Active Learning
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {AI_PROVIDER_INFO.deepseek.route}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-emerald-600">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{AI_PROVIDER_INFO.deepseek.access}</span>
                  </div>
                </div>
              </div>
              <div
                className={`grid h-5 w-5 place-items-center rounded-full border shrink-0 ${
                  selectedProvider === "deepseek"
                    ? "border-purple-500 bg-purple-500 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedProvider === "deepseek" && <Check className="h-3 w-3 stroke-[3]" />}
              </div>
            </div>
          </div>

          {/* 3. Zero-Config Cloud Engine */}
          <div
            onClick={() => handleSelect("pollinations", AI_PROVIDER_INFO.pollinations.label)}
            className={`group relative cursor-pointer rounded-2xl border-2 p-4 transition-all ${
              selectedProvider === "pollinations"
                ? "border-emerald-500 bg-emerald-50/40 shadow-soft-sm ring-2 ring-emerald-100"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Zap className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="text-sm font-black text-slate-900">
                      {AI_PROVIDER_INFO.pollinations.label}
                    </h5>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                      บริการสาธารณะ
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {AI_PROVIDER_INFO.pollinations.route}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-emerald-600">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{AI_PROVIDER_INFO.pollinations.access}</span>
                  </div>
                </div>
              </div>
              <div
                className={`grid h-5 w-5 place-items-center rounded-full border shrink-0 ${
                  selectedProvider === "pollinations"
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedProvider === "pollinations" && <Check className="h-3 w-3 stroke-[3]" />}
              </div>
            </div>
          </div>
        </div>

        {/* Reassurance Banner (No API key needed!) */}
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h5 className="text-xs font-black text-emerald-900">
              คุณครูไม่ต้องหาหรือใส่ API Key
            </h5>
            <p className="text-[11px] text-emerald-700">
              Gemini ใช้คีย์ส่วนกลางที่ผู้ดูแลตั้งค่า ส่วน DeepSeek/Pollinations เป็นบริการสาธารณะภายนอกที่ไม่รับประกันความพร้อม หากโหมดที่เลือกไม่ตอบ ระบบจะสลับไป Pollinations (openai) และแจ้งชื่อที่ใช้จริงหลังสร้าง
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex items-center justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto rounded-2xl bg-slate-900 px-6 py-2.5 text-xs font-black text-white hover:bg-slate-800 transition active:scale-95 cursor-pointer shadow-soft-sm"
          >
            ตกลง / พร้อมใช้งานทันที ✨
          </button>
        </div>
      </div>
    </div>
  );
}
