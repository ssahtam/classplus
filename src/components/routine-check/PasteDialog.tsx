"use client";

// 📌 หน้าที่: วางข้อมูลจาก Excel ลงรอบ (SYSTEM-9 / R3) — ดูตัวอย่างก่อนใช้ · มีบรรทัดผิดแม้หนึ่งบรรทัด = ใช้ไม่ได้ (ไม่เขียนบางส่วน)
// - SYSTEM-9A: แจ้งตามผลบันทึกจริง — ล้ม = หน้าต่างยังเปิด บอกว่าค่าอยู่ในร่างค้าง และลองบันทึกใหม่ได้โดยไม่ต้องวางซ้ำ
import { useMemo, useState } from "react";
import type { ActivityKind, CheckMark } from "@/lib/routine-check/domain";
import { acceptedStatusWords, parsePastedMarks, type PasteStudent } from "@/lib/routine-check/paste";
import { markText } from "@/lib/routine-check/workspace";

interface PasteDialogProps {
  kind: ActivityKind;
  activityName: string;
  students: PasteStudent[];
  existing: Record<string, CheckMark>;
  busy: boolean;
  /** คืนผลบันทึกจริง (ok = ผู้เรียกปิดหน้าต่างและแจ้งสำเร็จเอง) */
  onApply: (changes: Array<{ studentId: string; mark: import("@/lib/routine-check/domain").MarkInput }>) => SaveResult;
  /** บันทึกค่าค้างของรอบนี้อีกครั้ง (ไม่ต้องวางซ้ำ) */
  onRetry: (count: number) => SaveResult;
  onClose: () => void;
}

type SaveResult = { ok: true } | { ok: false; message: string };

export function PasteDialog({ kind, activityName, students, existing, busy, onApply, onRetry, onClose }: PasteDialogProps) {
  const [text, setText] = useState("");
  const [previewed, setPreviewed] = useState(false);
  const [failed, setFailed] = useState<{ message: string; count: number } | null>(null);
  const result = useMemo(() => (previewed ? parsePastedMarks(text, kind, students, existing) : null), [previewed, text, kind, students, existing]);
  const words = acceptedStatusWords(kind);
  const example = kind === "routine" ? "เลขที่\tสถานะ\n1\tทำ\n2\tไม่ได้ทำ\n3\tยกเว้น" : `เลขที่\tสถานะ\tเวลา\n1\tมา\n2\tสาย\t08:40\n3\tขาด${kind === "attendance" ? "\n4\tกลับก่อน\t13:30" : ""}`;

  return (
    <div role="dialog" aria-modal="true" aria-label="วางข้อมูลจาก Excel" data-paste-dialog className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">วางข้อมูลจาก Excel · {activityName}</h2>
            <p className="mt-1 text-sm text-slate-600">
              คัดลอกคอลัมน์จาก Excel แล้ววางด้านล่าง: <b>คอลัมน์ 1</b> เลขที่หรือรหัสนักเรียน · <b>คอลัมน์ 2</b> สถานะ
              {kind !== "routine" && <> · <b>คอลัมน์ 3</b> เวลา (เฉพาะสาย{kind === "attendance" ? "/กลับก่อน" : ""}, ไม่บังคับ)</>}
            </p>
            <p className="mt-1 text-xs text-slate-600">สถานะที่รับ: {words.join(" / ")} · ไม่จับคู่จากชื่อ · หัวตารางบรรทัดแรกข้ามให้อัตโนมัติ</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
            ปิด
          </button>
        </div>
        <pre className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">ตัวอย่าง:{"\n"}{example.replace(/\t/g, "    ")}</pre>
        <textarea
          data-paste-input
          value={text}
          disabled={!!failed}
          onChange={(e) => {
            setText(e.target.value);
            setPreviewed(false);
          }}
          rows={6}
          placeholder="วางข้อมูลที่นี่"
          className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" data-paste-preview disabled={!text.trim()} onClick={() => setPreviewed(true)} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
            ดูตัวอย่างก่อนใช้
          </button>
        </div>
        {result && (
          <div className="mt-4 space-y-3">
            <p data-paste-summary className={`rounded-xl px-3 py-2 text-sm font-semibold ${result.errors ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
              {result.errors
                ? `พบ ${result.errors} บรรทัดที่ใช้ไม่ได้ — แก้ข้อมูลแล้วดูตัวอย่างใหม่ (ยังไม่มีการบันทึกใดๆ)`
                : `ใช้ได้ ${result.rows.length} บรรทัด${result.headerSkipped ? " (ข้ามหัวตาราง)" : ""}`}
            </p>
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-2 py-1 text-left">บรรทัด</th>
                  <th className="px-2 py-1 text-left">นักเรียน</th>
                  <th className="px-2 py-1 text-left">ผล</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.line} data-paste-row={r.ok ? "ok" : "error"} className="border-t border-slate-100">
                    <td className="px-2 py-1 text-slate-500">{r.line}</td>
                    <td className="px-2 py-1">{r.studentLabel ?? r.raw.split(/\t|,/)[0]}</td>
                    <td className={`px-2 py-1 ${r.ok ? "text-slate-800" : "text-rose-700"}`}>
                      {r.ok ? (r.replaces ? `${markText(kind, r.replaces)} → ${markText(kind, r.mark)}` : markText(kind, r.mark)) : r.error}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {failed ? (
              <div role="alert" data-paste-save-failed className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-sm text-rose-900">
                <p>
                  <b>ยังไม่ได้บันทึก</b> — {failed.message}
                </p>
                <p>ข้อมูลที่วาง {failed.count} คนอยู่ในร่างค้างของรอบนี้ (แถวสีชมพู) ไม่ต้องวางซ้ำ · กดลองใหม่เมื่อพื้นที่เก็บข้อมูลพร้อม</p>
                <button
                  type="button"
                  data-paste-retry
                  disabled={busy}
                  onClick={() => {
                    const res = onRetry(failed.count);
                    if (!res.ok) setFailed({ ...failed, message: res.message });
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  ลองบันทึกอีกครั้ง
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-paste-apply
                disabled={busy || result.errors > 0 || result.rows.length === 0}
                onClick={() => {
                  const res = onApply(result.changes);
                  if (!res.ok) setFailed({ message: res.message, count: result.changes.length });
                }}
                className="min-h-[44px] w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
              >
                ใช้ข้อมูลนี้ ({result.changes.length} คน)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
