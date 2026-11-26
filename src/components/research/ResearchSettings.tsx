"use client";
// 📌 หน้าที่: ส่วน "งานวิจัย" ในหน้าโปรไฟล์ — สถานะความยินยอม, ข้อมูลพื้นฐาน (ไม่บังคับ), ถอนความยินยอม/ลบข้อมูล
import Link from "next/link";
import { useState } from "react";
import { decideConsent, saveBackground, useResearch, withdrawConsent } from "@/lib/research/client";
import { BACKGROUND_FIELDS, type ResearchBackground } from "@/lib/research/config";

export function ResearchSettings() {
  const research = useResearch();
  const [draft, setDraft] = useState<ResearchBackground | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [deleteData, setDeleteData] = useState(false);

  if (research.status === "unknown" || research.status === "unavailable") return null;
  const bg = draft ?? research.row?.background ?? {};

  const run = async (fn: () => Promise<boolean>, ok: string) => {
    setBusy(true);
    setMsg(null);
    const done = await fn();
    setBusy(false);
    setMsg(done ? ok : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
    return done;
  };

  return (
    <section id="research" className="rounded-[20px] border border-[var(--wc-border)] bg-white p-5 sm:p-6" data-testid="research-settings" aria-labelledby="research-settings-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="research-settings-title" className="text-lg font-semibold text-[var(--wc-text-primary)]">
          การมีส่วนร่วมในงานวิจัย
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            research.status === "active" ? "bg-[var(--wc-success-soft)] text-[var(--wc-success)]" : "bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)]"
          }`}
          data-testid="research-status"
        >
          {research.status === "active" ? "ยินยอมแล้ว" : research.status === "off" ? "ไม่ได้เก็บข้อมูล" : "ยังไม่ได้ตัดสินใจ"}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--wc-text-secondary)]">
        เก็บสถิติการใช้งานแบบไม่ระบุตัวตนเพื่อโครงงานและพัฒนา Class+ ·{" "}
        <Link href="/research" target="_blank" className="font-semibold text-[var(--wc-primary)] underline">
          อ่านว่าเก็บอะไรบ้าง
        </Link>
      </p>

      {research.status !== "active" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => decideConsent(true), "ยินยอมแล้ว ขอบคุณครับ/ค่ะ")}
          className="mt-4 min-h-11 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          ยินยอมให้เก็บสถิติ
        </button>
      ) : (
        <>
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-[var(--wc-text-primary)]">ข้อมูลพื้นฐาน (ไม่บังคับ)</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BACKGROUND_FIELDS.map((f) => (
                <label key={f.key} className="flex flex-col gap-1 text-sm text-[var(--wc-text-secondary)]">
                  {f.label}
                  <select
                    value={bg[f.key] ?? ""}
                    onChange={(e) => setDraft({ ...bg, [f.key]: e.target.value || undefined })}
                    className="min-h-11 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-[var(--wc-text-primary)]"
                  >
                    <option value="">ไม่ระบุ</option>
                    {Object.entries(f.options).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button
              type="button"
              disabled={busy || !draft}
              onClick={() => void run(() => saveBackground(bg), "บันทึกข้อมูลพื้นฐานแล้ว").then((ok) => ok && setDraft(null))}
              className="mt-3 min-h-11 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              บันทึกข้อมูลพื้นฐาน
            </button>
          </div>

          <div className="mt-6 border-t border-[var(--wc-border)] pt-4">
            {!confirmWithdraw ? (
              <button
                type="button"
                onClick={() => setConfirmWithdraw(true)}
                className="min-h-11 rounded-xl border border-[var(--wc-border)] px-4 text-sm font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
              >
                ถอนความยินยอม
              </button>
            ) : (
              <div className="rounded-xl bg-[var(--wc-paper-grain)] p-4">
                <p className="text-sm font-semibold text-[var(--wc-text-primary)]">หยุดเก็บสถิติของบัญชีนี้</p>
                <label className="mt-2 flex items-center gap-2 text-sm text-[var(--wc-text-secondary)]">
                  <input type="checkbox" checked={deleteData} onChange={(e) => setDeleteData(e.target.checked)} className="h-5 w-5" />
                  ลบข้อมูลที่เก็บไปแล้วด้วย (ลบแล้วกู้คืนไม่ได้)
                </label>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(() => withdrawConsent(deleteData), deleteData ? "ถอนความยินยอมและลบข้อมูลแล้ว" : "ถอนความยินยอมแล้ว").then(() => setConfirmWithdraw(false))
                    }
                    className="min-h-11 rounded-xl bg-[var(--wc-ink,#2B2A33)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    ยืนยันถอน
                  </button>
                  <button type="button" onClick={() => setConfirmWithdraw(false)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-[var(--wc-text-secondary)]">
                    ยกเลิก
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {msg && (
        <p className="mt-3 text-sm text-[var(--wc-text-secondary)]" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}
