"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen, FileEdit, Plus, Search, Trash2 } from "lucide-react";
import { type SavedLessonPlan } from "@/lib/lesson-plan";

interface PlanSidebarProps {
  plans: SavedLessonPlan[];
  currentId: string | null;
  search: string;
  onSearchChange: (q: string) => void;
  onSelectPlan: (rec: SavedLessonPlan) => void;
  onNewPlan: () => void;
  onDeletePlan: (id: string) => void;
  /** SYSTEM-7: เปิดแผนตัวอย่าง (ดูอย่างเดียว ไม่บันทึกเป็นแผนของบัญชี) */
  onOpenSample?: () => void;
}

export function PlanSidebar({
  plans,
  currentId,
  search,
  onSearchChange,
  onSelectPlan,
  onNewPlan,
  onDeletePlan,
  onOpenSample,
}: PlanSidebarProps) {
  const filtered = plans.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const title = (p.input.title || p.input.topic || "").toLowerCase();
    const grade = (p.input.gradeLevel || "").toLowerCase();
    const subject = (p.input.subject || "").toLowerCase();
    return title.includes(q) || grade.includes(q) || subject.includes(q);
  });

  const drafts = filtered.filter((p) => p.status === "draft");
  const donePlans = filtered.filter((p) => p.status === "done");

  return (
    <aside className="flex w-full flex-col border-b border-rose-100/80 bg-white/95 backdrop-blur-md lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:w-72 lg:border-b-0 lg:border-r">
      {/* ─── Top Back Link ─── */}
      <div className="border-b border-rose-100/60 p-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-black text-rose-700 transition hover:bg-rose-50 hover:text-rose-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับคลังเครื่องมือ</span>
        </Link>
      </div>

      {/* ─── Search Input ─── */}
      <div className="p-4 pb-2">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาแผนของคุณ..."
            className="w-full rounded-2xl border border-slate-200/90 bg-slate-50/70 py-2.5 pl-9 pr-3 text-xs font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:ring-2 focus:ring-rose-100"
          />
        </div>
      </div>

      {/* ─── Plan Lists ─── */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-2">
        {/* ฉบับร่าง */}
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-700">ฉบับร่าง</h3>
            <span className="text-xs font-bold text-slate-400">{drafts.length}</span>
          </div>
          <p className="mt-0.5 text-[10px] text-slate-400">บันทึกข้อมูลไว้ แล้วกลับมาทำต่อได้</p>
          {drafts.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-dashed border-slate-200 p-3 text-center text-[11px] text-slate-400">
              ไม่มีแบบร่างที่ค้างไว้
            </div>
          ) : (
            <div className="mt-2 space-y-1.5">
              {drafts.map((rec) => {
                const isSelected = currentId === rec.id;
                return (
                  <div
                    key={rec.id}
                    className={`group relative flex items-center justify-between rounded-2xl border p-2.5 transition ${
                      isSelected
                        ? "border-rose-300 bg-rose-50/80 shadow-2xs"
                        : "border-slate-100 bg-white hover:border-rose-200 hover:bg-rose-50/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPlan(rec)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex items-center gap-1.5 truncate text-xs font-extrabold text-slate-800">
                        <FileEdit className="h-3 w-3 shrink-0 text-amber-500" />
                        <span className="truncate">{rec.input.title || rec.input.topic || "ไม่มีชื่อแผน"}</span>
                      </p>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                        {rec.input.gradeLevel || "ไม่ระบุชั้น"} · {rec.input.subject || "ทั่วไป"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePlan(rec.id);
                      }}
                      title="ลบแบบร่างนี้"
                      className="ml-1 rounded-lg p-1 text-slate-300 opacity-0 transition hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* แผนการจัดการเรียนรู้ของฉัน */}
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-700">แผนการจัดการเรียนรู้ของฉัน</h3>
            <span className="text-xs font-bold text-rose-600">{donePlans.length}</span>
          </div>
          {donePlans.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-dashed border-slate-200 p-3 text-center text-[11px] text-slate-400">
              ยังไม่มีแผนที่สร้างเสร็จ
            </div>
          ) : (
            <div className="mt-2 space-y-1.5">
              {donePlans.map((rec) => {
                const isSelected = currentId === rec.id;
                return (
                  <div
                    key={rec.id}
                    className={`group relative flex items-center justify-between rounded-2xl border p-2.5 transition ${
                      isSelected
                        ? "border-rose-300 bg-rose-50/80 shadow-2xs"
                        : "border-slate-100 bg-white hover:border-rose-200 hover:bg-rose-50/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPlan(rec)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex items-center gap-1.5 truncate text-xs font-extrabold text-slate-900">
                        <BookOpen className="h-3 w-3 shrink-0 text-rose-500" />
                        <span className="truncate">{rec.input.title || rec.input.topic || "แผนการสอน"}</span>
                      </p>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                        {rec.input.gradeLevel} · {rec.input.subject}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePlan(rec.id);
                      }}
                      title="ลบแผนนี้"
                      className="ml-1 rounded-lg p-1 text-slate-300 opacity-0 transition hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── Bottom Actions ─── */}
      <div className="space-y-2 border-t border-rose-100/60 p-4">
        <button
          type="button"
          onClick={onNewPlan}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 py-3 text-xs font-black text-white shadow-md shadow-rose-500/25 transition hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>สร้างแผนใหม่</span>
        </button>
        {onOpenSample && (
          <button
            type="button"
            data-open-sample-plan
            onClick={onOpenSample}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 py-2.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-50"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>ดูแผนตัวอย่าง (ไม่บันทึก)</span>
          </button>
        )}
      </div>
    </aside>
  );
}
