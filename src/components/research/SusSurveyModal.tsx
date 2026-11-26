"use client";
// 📌 หน้าที่: แบบสอบถาม SUS 10 ข้อ + ความเห็น 1 ข้อ (ตอบครั้งเดียว) — คะแนนคำนวณที่ DB (public.sus_score)
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { SUS_ITEMS, SUS_SCALE } from "@/lib/research/config";
import { submitSus } from "@/lib/research/client";

export function SusSurveyModal({ onClose }: { onClose: (done: boolean) => void }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => SUS_ITEMS.map(() => null));
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(done);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, done]);

  const missing = answers.filter((a) => a === null).length;
  const submit = async () => {
    if (missing > 0) {
      setError(`ยังไม่ได้ตอบอีก ${missing} ข้อ`);
      return;
    }
    setSaving(true);
    setError(null);
    const ok = await submitSus(answers as number[], comment);
    setSaving(false);
    if (ok) setDone(true);
    else setError("ส่งไม่สำเร็จ ลองอีกครั้ง");
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(43,42,51,0.45)] p-3" role="dialog" aria-modal="true" aria-labelledby="sus-title">
      <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-[22px] border border-[var(--wc-border)] bg-white shadow-xl" data-testid="sus-modal">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--wc-border)] p-5">
          <div>
            <h2 id="sus-title" className="text-lg font-bold text-[var(--wc-text-primary)]">ความคิดเห็นต่อการใช้งาน Class+</h2>
            <p className="text-xs text-[var(--wc-text-muted)]">แบบสอบถาม SUS มาตรฐาน 10 ข้อ · ไม่ระบุตัวตน · ใช้ในงานวิจัยโครงงาน</p>
          </div>
          <button type="button" onClick={() => onClose(done)} aria-label="ปิด" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="p-8 text-center">
            <p className="text-lg font-bold text-[var(--wc-text-primary)]">ขอบคุณมากครับ/ค่ะ</p>
            <p className="mt-1 text-sm text-[var(--wc-text-secondary)]">ได้รับคำตอบแล้ว</p>
            <button type="button" onClick={() => onClose(true)} className="mt-5 min-h-11 rounded-xl bg-[var(--wc-primary)] px-5 text-sm font-semibold text-white">
              ปิด
            </button>
          </div>
        ) : (
          <>
            <ol className="flex-1 space-y-4 overflow-y-auto p-5">
              {SUS_ITEMS.map((q, i) => (
                <li key={q}>
                  <fieldset>
                    <legend className="text-sm font-semibold text-[var(--wc-text-primary)]">
                      {i + 1}. {q}
                    </legend>
                    <div className="mt-2 grid grid-cols-5 gap-1.5">
                      {SUS_SCALE.map((label, v) => {
                        const on = answers[i] === v + 1;
                        return (
                          <button
                            key={label}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${i + 1}: ${label}`}
                            onClick={() => setAnswers((a) => a.map((x, j) => (j === i ? v + 1 : x)))}
                            className={`min-h-11 rounded-lg border px-1 text-[11px] leading-tight sm:text-xs ${
                              on
                                ? "border-[var(--wc-primary)] bg-[var(--wc-primary)] font-semibold text-white"
                                : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
                            }`}
                          >
                            <span className="block text-sm font-bold tabular-nums">{v + 1}</span>
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                </li>
              ))}
              <li className="list-none">
                <label className="block text-sm font-semibold text-[var(--wc-text-primary)]" htmlFor="sus-comment">
                  อยากให้ Class+ ปรับหรือเพิ่มอะไร (ไม่บังคับ)
                </label>
                <textarea
                  id="sus-comment"
                  value={comment}
                  maxLength={1000}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-[var(--wc-border)] p-3 text-sm"
                  placeholder="ไม่ต้องใส่ชื่อหรือข้อมูลนักเรียน"
                />
              </li>
            </ol>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--wc-border)] p-4">
              <p className="text-xs text-[var(--wc-text-muted)]" role="status">
                {error ?? `ตอบแล้ว ${10 - missing}/10 ข้อ`}
              </p>
              <button
                type="button"
                onClick={submit}
                disabled={saving}
                className="min-h-11 rounded-xl bg-[var(--wc-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:opacity-60"
              >
                {saving ? "กำลังส่ง…" : "ส่งคำตอบ"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
