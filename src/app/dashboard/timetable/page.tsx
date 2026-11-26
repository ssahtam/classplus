"use client";
// 📌 หน้าที่: จัดตารางสอนของครู (วัน × คาบ) — บันทึกในบัญชี, พิมพ์ A4 แนวนอน, คัดลอก/วางกับ Excel
// ใช้ต่อ: หน้าภาระงาน (/dashboard/workload) คิดชั่วโมงสอนจากตารางนี้ · หน้าวันนี้แสดงคาบปัจจุบัน/ถัดไป
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ClipboardCopy, ClipboardPaste, Printer, Settings2, Scale } from "lucide-react";
import { useAuthUserId } from "@/lib/auth-identity";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import type { RosterRoom } from "@/lib/roster";
import { getEnteredTeacherProfile } from "@/lib/teacher-profile";
import { applyTsv, computeWorkload, formatHours, slotKey, timetableToTsv, type Weekday } from "@/lib/timetable/model";
import { useTimetable } from "@/lib/timetable/use-timetable";
import { TimetableGrid } from "@/components/timetable/TimetableGrid";
import { SlotEditor } from "@/components/timetable/SlotEditor";
import { PeriodSettings } from "@/components/timetable/PeriodSettings";
import { SaveBadge, SaveNotices } from "@/components/timetable/SaveStatus";

export default function TimetablePage() {
  const userId = useAuthUserId();
  const tt = useTimetable(userId);
  const roomCtx = useActiveRoom<RosterRoom>();
  const sel = roomCtx.selection;
  const rooms = useMemo(() => {
    const list = sel.status === "selected" || sel.status === "unselected" || sel.status === "forbidden" || sel.status === "empty" ? sel.rooms : [];
    return list.map((r) => ({ id: r.id, label: r.subjectName ? `${r.roomName} · ${r.subjectName}` : r.roomName }));
  }, [sel]);
  const [editing, setEditing] = useState<{ day: Weekday; periodId: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ name: string; school: string }>({ name: "", school: "" });

  useEffect(() => {
    const t = window.setTimeout(() => {
      const p = getEnteredTeacherProfile();
      setProfile({ name: p.fullName ?? "", school: p.schoolName ?? "" });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const doc = tt.doc;
  const summary = doc ? computeWorkload(doc) : null;
  const flash = (m: string) => {
    setNote(m);
    window.setTimeout(() => setNote(null), 2500);
  };

  const copyExcel = async () => {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(timetableToTsv(doc));
      flash("คัดลอกแล้ว — วางใน Excel ได้เลย");
    } catch {
      flash("คัดลอกไม่ได้ (เบราว์เซอร์ไม่อนุญาต)");
    }
  };
  const applyPaste = () => {
    if (!doc) return;
    const { doc: next, filled } = applyTsv(doc, pasteText);
    tt.update(() => next);
    setPasteOpen(false);
    setPasteText("");
    flash(`วางแล้ว ${filled} ช่อง`);
  };

  const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm font-semibold text-[var(--wc-text-primary)] hover:bg-[var(--wc-paper-grain)]";
  const editingIndex = editing && doc ? doc.periods.findIndex((p) => p.id === editing.periodId) : -1;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0" data-testid="timetable-page">
      <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } }`}</style>

      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm font-semibold text-[var(--wc-primary)]">ห้องเรียน</p>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--wc-text-primary)]">
            <CalendarDays className="h-6 w-6 text-[var(--wc-primary)]" /> ตารางสอน
          </h1>
          {doc && (
            <p className="text-sm text-[var(--wc-text-secondary)] tabular-nums">
              ปีการศึกษา {doc.term.year} ภาคเรียนที่ {doc.term.semester} · {summary?.teachingPeriods ?? 0} คาบ/สัปดาห์ · สอน {formatHours(summary?.teachingHours ?? 0)} ชม./สัปดาห์
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveBadge save={tt.save} source={tt.source} />
          {note && (
            <span className="text-xs font-semibold text-[var(--wc-success)]" role="status">
              {note}
            </span>
          )}
          <button type="button" className={btn} onClick={() => setSettingsOpen(true)} disabled={!doc}>
            <Settings2 className="h-4 w-4" /> ตั้งค่าคาบ
          </button>
          <button type="button" className={btn} onClick={() => void copyExcel()} disabled={!doc}>
            <ClipboardCopy className="h-4 w-4" /> คัดลอกไป Excel
          </button>
          <button type="button" className={btn} onClick={() => setPasteOpen((v) => !v)} disabled={!doc}>
            <ClipboardPaste className="h-4 w-4" /> วางจาก Excel
          </button>
          <button type="button" className={btn} onClick={() => window.print()} disabled={!doc}>
            <Printer className="h-4 w-4" /> พิมพ์ A4
          </button>
          <Link href="/dashboard/workload" className={`${btn} border-[var(--wc-primary)] text-[var(--wc-primary)]`}>
            <Scale className="h-4 w-4" /> ภาระงาน
          </Link>
        </div>
      </header>

      <SaveNotices save={tt.save} source={tt.source} onKeepMine={tt.keepMine} onReload={() => void tt.reloadLatest()} />

      {tt.status === "loading" && <p className="text-sm text-[var(--wc-text-muted)]">กำลังโหลดตารางสอน…</p>}
      {tt.status === "error" && (
        <p className="rounded-xl bg-[#FDF1EF] p-4 text-sm text-[#8A2D1F]" role="alert">
          โหลดตารางสอนไม่สำเร็จ: {tt.message}
        </p>
      )}

      {pasteOpen && doc && (
        <section className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 print:hidden" aria-label="วางตารางจาก Excel">
          <p className="text-sm text-[var(--wc-text-secondary)]">
            คัดลอกช่องจาก Excel (แถว = วัน {doc.days.length} แถว, คอลัมน์ = คาบ {doc.periods.length} คอลัมน์) แล้ววางที่นี่ · เขียนห้องในวงเล็บได้ เช่น <b>ค22102 คณิตศาสตร์ (ม.2/1)</b> · ช่องว่างจะล้างช่องนั้น
          </p>
          <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={5} className="mt-2 w-full rounded-xl border border-[var(--wc-border)] p-3 font-mono text-xs" aria-label="ข้อความจาก Excel" />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setPasteOpen(false)} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-[var(--wc-text-secondary)]">
              ยกเลิก
            </button>
            <button type="button" onClick={applyPaste} disabled={!pasteText.trim()} className="min-h-10 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white disabled:opacity-50">
              วางลงตาราง
            </button>
          </div>
        </section>
      )}

      {doc && (
        <>
          {/* หัวกระดาษตอนพิมพ์ */}
          <div className="hidden print:block print:text-black" style={{ fontFamily: "'TH Sarabun New', 'Sarabun', sans-serif" }} data-testid="timetable-print-header">
            <p className="text-center text-[18pt] font-bold">ตารางสอน{profile.name ? ` ${profile.name}` : ""}</p>
            <p className="text-center text-[14pt]">
              {profile.school ? `${profile.school} · ` : ""}ปีการศึกษา {doc.term.year} ภาคเรียนที่ {doc.term.semester}
            </p>
          </div>
          <TimetableGrid doc={doc} onCell={(day, periodId) => setEditing({ day, periodId })} highlight={editing} />
          <p className="hidden text-[11pt] print:block print:text-black" style={{ fontFamily: "'TH Sarabun New', 'Sarabun', sans-serif" }}>
            รวม {summary?.teachingPeriods ?? 0} คาบ/สัปดาห์ · ชั่วโมงสอน {formatHours(summary?.teachingHours ?? 0)} ชั่วโมง/สัปดาห์
          </p>
          <p className="text-xs text-[var(--wc-text-muted)] print:hidden">
            กดช่องในตารางเพื่อใส่วิชา · สีฟ้า = สอนรายวิชา · สีเขียว = กิจกรรมพัฒนาผู้เรียน (นับเป็นชั่วโมงสอน) · สีเทา = งานอื่น (ไม่นับชั่วโมงสอน ใส่ในหน้าภาระงานแทน)
          </p>
        </>
      )}

      {editing && doc && editingIndex >= 0 && (
        <SlotEditor
          doc={doc}
          day={editing.day}
          periodIndex={editingIndex}
          initial={doc.slots[slotKey(editing.day, editing.periodId)]}
          rooms={rooms}
          onClose={() => setEditing(null)}
          onSave={(slot) => {
            tt.update((d) => ({ ...d, slots: { ...d.slots, [slotKey(editing.day, editing.periodId)]: slot } }));
            setEditing(null);
          }}
          onClear={() => {
            tt.update((d) => {
              const slots = { ...d.slots };
              delete slots[slotKey(editing.day, editing.periodId)];
              return { ...d, slots };
            });
            setEditing(null);
          }}
        />
      )}
      {settingsOpen && doc && (
        <PeriodSettings
          doc={doc}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => {
            tt.update(() => next);
            setSettingsOpen(false);
          }}
        />
      )}
    </div>
  );
}
