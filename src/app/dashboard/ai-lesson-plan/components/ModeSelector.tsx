"use client";

import { motion } from "framer-motion";
import { ArrowRight, Layers, ListOrdered, Sparkles, BookOpen } from "lucide-react";
import { GRADE_LEVELS, SUBJECTS } from "@/lib/lesson-plan";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import { useTeacherProfile } from "@/lib/teacher-profile";

import { type AiModelProvider } from "./AiEngineModal";
import { AI_PROVIDER_INFO } from "@/lib/ai-provider-info";
import { sound } from "@/lib/sound";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

interface ModeSelectorProps {
  topic: string;
  subject: string;
  gradeLevel: string;
  onTopicChange: (val: string) => void;
  onSubjectChange: (val: string) => void;
  onGradeChange: (val: string) => void;
  onSelectMode: (mode: "wizard" | "full-form") => void;
  aiProvider?: AiModelProvider;
  onSelectAiProvider?: (provider: AiModelProvider) => void;
}

export function SquirrelMascot({ className = "h-24 w-24" }: { className?: string }) {
  return (
    <div className={`relative inline-flex items-end justify-center overflow-hidden rounded-3xl border-2 border-amber-200/80 bg-gradient-to-b from-amber-50 via-rose-50/60 to-amber-100/80 pt-2 shadow-soft-sm ${className}`}>
      <GenderAwareTeacherImg
        pose={5}
        alt="AI Teacher"
        className="h-[92%] w-auto object-contain drop-shadow-md"
      />
      <ThemeIcon icon={BookOpen} tone="lilac" size="sm" className="absolute right-1.5 top-1.5" />
    </div>
  );
}

export function ModeSelector({
  topic,
  subject,
  gradeLevel,
  onTopicChange,
  onSubjectChange,
  onGradeChange,
  onSelectMode,
  aiProvider = "gemini",
  onSelectAiProvider,
}: ModeSelectorProps) {
  const { profile } = useTeacherProfile();

  const AI_MODELS: { id: AiModelProvider; name: string; badge: string; color: string }[] = [
    { id: "gemini", name: AI_PROVIDER_INFO.gemini.label, badge: "แนะนำ • คีย์ส่วนกลาง", color: "from-blue-500 to-indigo-600" },
    { id: "deepseek", name: AI_PROVIDER_INFO.deepseek.label, badge: "บริการสาธารณะ", color: "from-purple-500 to-pink-600" },
    { id: "pollinations", name: AI_PROVIDER_INFO.pollinations.label, badge: "บริการสาธารณะ", color: "from-emerald-500 to-teal-600" },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* ─── Topic Header & Quick Meta Bar ─── */}
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-2xl border border-rose-200/80 bg-white/90 px-4 py-2 shadow-2xs">
          <BookOpen className="h-4 w-4 text-rose-500" />
          <input
            type="text"
            value={topic}
            onChange={(e) => onTopicChange(e.target.value)}
            placeholder="พิมพ์ชื่อเรื่องที่ต้องการสอน (เช่น มาตราตัวสะกด, สัตว์โลก)..."
            className="w-64 text-center text-sm font-black text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400 sm:w-80"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <select
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 outline-none transition focus:border-rose-400"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={gradeLevel}
            onChange={(e) => onGradeChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 outline-none transition focus:border-rose-400"
          >
            {GRADE_LEVELS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        {/* ─── Interactive AI Model Selector Bar ─── */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-slate-50/80 p-1.5 border border-slate-200/60 max-w-xl mx-auto">
          <span className="text-[11px] font-black text-slate-500 mr-1 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-rose-500" />
            <span>โมเดล AI:</span>
          </span>
          {AI_MODELS.map((m) => {
            const active = aiProvider === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectAiProvider?.(m.id);
                }}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-black transition-all cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${m.color} text-white shadow-xs scale-102`
                    : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/60"
                }`}
              >
                <span>{m.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[9px] ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {m.badge}
                </span>
              </button>
            );
          })}
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-100/80 px-2 py-0.5 text-[10px] font-black text-emerald-800 ml-1">
            <span>✓ ครูไม่ต้องใส่ API Key</span>
          </span>
        </div>
      </div>

      {/* ─── Mascot & Question (ตรงตามรูป 5) ─── */}
      <div className="mt-8 flex flex-col items-center text-center">
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
        >
          <SquirrelMascot className="h-28 w-28 drop-shadow-sm" />
        </motion.div>

        <div className="mt-2 flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-black text-rose-600">
          <Sparkles className="h-3 w-3" />
          <span>ผู้ช่วยอัจฉริยะของครู{profile.displayName}</span>
        </div>

        <h2 className="mt-3 text-lg font-black text-slate-800 sm:text-xl">
          ได้เลย{profile.politeParticle} ครู{profile.displayName}อยากเตรียมข้อมูลแบบไหนดี?
        </h2>
      </div>

      {/* ─── 2 Selectable Cards (ตรงตามรูป 5) ─── */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {/* Card 1: กรอกข้อมูลทีละส่วน */}
        <motion.button
          type="button"
          whileHover={{ y: -3, scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onSelectMode("wizard")}
          className="group relative flex flex-col justify-between rounded-3xl border-2 border-slate-200/90 bg-white p-6 text-left shadow-soft transition hover:border-rose-300 hover:shadow-md"
        >
          <div>
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-50 text-rose-600 transition group-hover:bg-rose-500 group-hover:text-white">
              <ListOrdered className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-black text-slate-900 group-hover:text-rose-600">
              กรอกข้อมูลทีละส่วน
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              ค่อย ๆ เตรียมข้อมูลไปด้วยกัน แสดงทีละหนึ่งส่วน พร้อมบอกขั้นตอนถัดไป
            </p>
          </div>

          <div className="mt-6 flex items-center gap-1 text-xs font-black text-rose-600">
            <span>แนะนำสำหรับเริ่มต้น</span>
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
          </div>
        </motion.button>

        {/* Card 2: กรอกข้อมูลทั้งหมด / ให้ AI เจนให้ */}
        <motion.button
          type="button"
          whileHover={{ y: -3, scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onSelectMode("full-form")}
          className="group relative flex flex-col justify-between rounded-3xl border-2 border-slate-200/90 bg-white p-6 text-left shadow-soft transition hover:border-rose-300 hover:shadow-md"
        >
          <div>
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-pink-50 text-pink-600 transition group-hover:bg-pink-500 group-hover:text-white">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-black text-slate-900 group-hover:text-pink-600">
              กรอกข้อมูลทั้งหมด
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              เห็นฟอร์มครบทุกส่วนในหน้าเดียว เหมาะเมื่อคุณเตรียมรายละเอียดไว้แล้ว หรือให้ AI เจนให้ทั้งฉบับแล้วแก้ทีหลัง
            </p>
          </div>

          <div className="mt-6 flex items-center gap-1 text-xs font-black text-pink-600">
            <span>ทุกส่วนในหน้าเดียว / AI เจนทันที</span>
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
          </div>
        </motion.button>
      </div>
    </div>
  );
}
