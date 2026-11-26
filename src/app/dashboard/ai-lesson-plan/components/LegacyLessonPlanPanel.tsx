// 📌 หน้าที่: "รับแผนการสอนเก่าในเครื่องเข้าบัญชีนี้" (SYSTEM-7 / B5B)
// ดูตัวอย่าง → เลือก → ยืนยัน → คัดลอก (ต้นฉบับ `ai_lesson_plans_v1` ไม่ถูกลบ/แก้)
// - ก่อนยืนยัน แผนเก่าไม่แสดงเป็นของบัญชีใด · ยกเลิก = ไม่เปลี่ยนอะไร
// - รหัสชนกับแผนปัจจุบัน → ข้าม เว้นแต่เลือก "ทำสำเนา" · เคยนำเข้าแล้ว/แผนตัวอย่างเดิม → เลือกไม่ได้
// - เนื้อหาและที่มาเดิมคงไว้ (ไม่ใช่การสร้างใหม่ของ AI) · ไม่รับร่างบันทึกหลังสอนของบัญชีอื่น (คีย์แสตมป์เก่าไม่ถูกอ่าน)
"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { browserStorage } from "@/lib/account-storage/account-storage";
import type { SavedLessonPlan } from "@/lib/lesson-plan";
import {
  LEGACY_PLAN_NOTE,
  applyLegacyLessonImport,
  planLegacyLessonImport,
  type LegacyPlanEntry,
  type LegacyPlanStatus,
} from "@/lib/account-storage/legacy-lesson-plans";

const STATUS_LABEL: Record<LegacyPlanStatus, string> = {
  importable: "รับเข้าได้",
  conflict: "รหัสชนกับแผนที่มีอยู่ — ข้าม หรือเลือกทำสำเนา",
  "already-imported": "รับเข้าบัญชีนี้แล้ว",
  sample: "แผนตัวอย่างที่ระบบเคยใส่ไว้ (ไม่ใช่งานของครู)",
};

interface Props {
  userId: string | null;
  samples: SavedLessonPlan[];
  refreshToken: number;
  onImported: () => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

const noopSubscribe = () => () => {};

/** ผู้เรียกใส่ key = บัญชี เพื่อให้เปลี่ยนบัญชีแล้วปิดแผงและล้างการเลือกทั้งหมด */
export function LegacyLessonPlanPanel({ userId, samples, refreshToken, onImported, onToast }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Record<string, "import" | "copy">>({});
  const [applyError, setApplyError] = useState<string | null>(null);
  // อ่าน storage เฉพาะฝั่ง client (server render ไม่มี storage → ไม่แสดงแผง ไม่เกิด hydration mismatch)
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);

  // อ่านอย่างเดียว · refreshToken เปลี่ยนหลังนำเข้า = อ่านสถานะใหม่
  const scan = useMemo(
    () => (isClient && userId ? { token: refreshToken, result: planLegacyLessonImport(browserStorage(), userId, samples) } : null),
    [isClient, userId, samples, refreshToken]
  );
  const entries: LegacyPlanEntry[] = scan?.result.ok ? scan.result.value.entries : [];
  const error = applyError ?? (scan && !scan.result.ok ? scan.result.message : null);

  const actionable = entries.filter((e) => e.status === "importable" || e.status === "conflict");
  if (!userId || (actionable.length === 0 && !error)) return null;

  const toggle = (e: LegacyPlanEntry, mode: "import" | "copy") =>
    setSelected((prev) => {
      const next = { ...prev };
      if (next[e.key] === mode) delete next[e.key];
      else next[e.key] = mode;
      return next;
    });

  const confirmImport = () => {
    const selections = Object.entries(selected).map(([key, mode]) => ({ key, asCopy: mode === "copy" }));
    if (selections.length === 0) return;
    const res = applyLegacyLessonImport(browserStorage(), userId, samples, selections);
    if (!res.ok) {
      setApplyError(res.message);
      onToast("error", res.message);
      return;
    }
    setSelected({});
    setOpen(false);
    setApplyError(null);
    onImported();
    const skipped = res.value.skipped.length ? ` · ข้าม ${res.value.skipped.length} แผน` : "";
    onToast("success", `รับแผนเก่าเข้าบัญชีนี้ ${res.value.imported.length} แผน${skipped}`);
  };

  return (
    <section data-legacy-plans className="mx-auto mb-4 max-w-4xl rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">
          พบแผนการสอนเก่าในเครื่องนี้ {actionable.length} แผน ที่ยังไม่เป็นของบัญชีใด (ไม่ทราบเจ้าของ)
        </p>
        <button
          type="button"
          data-legacy-plans-toggle
          onClick={() => {
            setOpen((v) => !v);
            setSelected({});
          }}
          className="rounded-xl border border-slate-200 px-3 py-1.5 font-black text-slate-700 hover:bg-slate-50"
        >
          {open ? "ยกเลิก" : "ดูและเลือกนำเข้า"}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 font-bold text-rose-700">{error}</p>}
      {open && (
        <div className="mt-3 space-y-2">
          <p className="text-[11px] text-slate-500">{LEGACY_PLAN_NOTE}</p>
          <ul className="space-y-1.5">
            {entries.map((e) => (
              <li key={e.key} data-legacy-plan={e.record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2">
                <span>
                  <span className="font-bold">{e.title}</span>
                  <span className="ml-2 text-slate-500">
                    {[e.hasExam ? "มีข้อสอบ" : null, e.hasWorksheet ? "มีใบงาน" : null, e.looksLikeSample ? "อาจเป็นแผนตัวอย่างที่ถูกแก้ไข" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="ml-2 text-slate-400">({STATUS_LABEL[e.status]})</span>
                </span>
                {e.status === "importable" && (
                  <label className="inline-flex items-center gap-1.5 font-bold">
                    <input type="checkbox" checked={selected[e.key] === "import"} onChange={() => toggle(e, "import")} />
                    เลือกนำเข้า
                  </label>
                )}
                {e.status === "conflict" && (
                  <label className="inline-flex items-center gap-1.5 font-bold">
                    <input type="checkbox" checked={selected[e.key] === "copy"} onChange={() => toggle(e, "copy")} />
                    ทำสำเนาเป็นแผนใหม่
                  </label>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            data-legacy-plans-confirm
            disabled={Object.keys(selected).length === 0}
            onClick={confirmImport}
            className="rounded-xl bg-slate-900 px-4 py-2 font-black text-white disabled:opacity-40"
          >
            ยืนยันคัดลอก {Object.keys(selected).length} แผนเข้าบัญชีนี้
          </button>
        </div>
      )}
    </section>
  );
}
