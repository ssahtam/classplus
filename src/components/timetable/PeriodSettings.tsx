"use client";
// 📌 หน้าที่: ตั้งค่าคาบเรียน (เวลาเริ่ม/จบ, เพิ่ม/ลบคาบ, วันเรียน, ปีการศึกษา/ภาคเรียน)
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { addMinutes, DAY_LABEL, defaultPeriods, periodProblems, type Period, type TimetableDoc, type Weekday } from "@/lib/timetable/model";

export function PeriodSettings({ doc, onSave, onClose }: { doc: TimetableDoc; onSave: (d: TimetableDoc) => void; onClose: () => void }) {
  const [periods, setPeriods] = useState<Period[]>(doc.periods);
  const [days, setDays] = useState<Weekday[]>(doc.days);
  const [year, setYear] = useState(doc.term.year);
  const [semester, setSemester] = useState(doc.term.semester);
  const problems = periodProblems(periods);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const setTime = (i: number, field: "start" | "end", v: string) => setPeriods((ps) => ps.map((p, j) => (j === i ? { ...p, [field]: v } : p)));
  const addPeriod = () =>
    setPeriods((ps) => {
      const last = ps[ps.length - 1];
      const start = last ? last.end : "08:30";
      const used = new Set(ps.map((p) => p.id));
      let n = ps.length + 1;
      while (used.has(`p${n}`)) n += 1;
      return [...ps, { id: `p${n}`, start, end: addMinutes(start, 50) }];
    });
  const toggleDay = (d: Weekday) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort() as Weekday[]));

  const save = () => {
    if (problems.length || !days.length || !periods.length) return;
    // คาบที่ถูกลบ: ช่องของคาบนั้นถูกตัดออกด้วย (ไม่ทิ้งข้อมูลค้าง)
    const keep = new Set(periods.map((p) => p.id));
    const slots = Object.fromEntries(Object.entries(doc.slots).filter(([k]) => keep.has(k.split("-").slice(1).join("-"))));
    onSave({ ...doc, periods, days, slots, term: { year: year.trim() || doc.term.year, semester } });
  };

  const input = "min-h-10 rounded-lg border border-[var(--wc-border)] bg-white px-2 text-sm tabular-nums";
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgba(43,42,51,0.45)] p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="period-title" onClick={onClose}>
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-[22px] border border-[var(--wc-border)] bg-white shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="period-settings">
        <div className="flex items-start justify-between border-b border-[var(--wc-border)] p-5">
          <h2 id="period-title" className="text-lg font-bold text-[var(--wc-text-primary)]">
            ตั้งค่าคาบเรียน
          </h2>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-9 w-9 place-items-center rounded-full text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)]">
              ปีการศึกษา
              <input value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className={input} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)]">
              ภาคเรียน
              <select value={semester} onChange={(e) => setSemester(e.target.value)} className={input}>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="ฤดูร้อน">ฤดูร้อน</option>
              </select>
            </label>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-[var(--wc-text-secondary)]">วันที่มีเรียน</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days.includes(d)}
                  onClick={() => toggleDay(d)}
                  className={`min-h-10 rounded-full border px-3 text-sm font-semibold ${days.includes(d) ? "border-[var(--wc-primary)] bg-[var(--wc-primary)] text-white" : "border-[var(--wc-border)] text-[var(--wc-text-secondary)]"}`}
                >
                  {DAY_LABEL[d]}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--wc-text-secondary)]">คาบเรียน ({periods.length} คาบ)</p>
              <button type="button" onClick={() => setPeriods(defaultPeriods())} className="text-xs font-semibold text-[var(--wc-primary)]">
                ใช้ค่าเริ่มต้น 8 คาบ
              </button>
            </div>
            <ol className="mt-2 space-y-1.5">
              {periods.map((p, i) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="w-14 text-sm font-semibold text-[var(--wc-text-primary)]">คาบ {i + 1}</span>
                  <input type="time" value={p.start} onChange={(e) => setTime(i, "start", e.target.value)} className={input} aria-label={`คาบ ${i + 1} เริ่ม`} />
                  <span className="text-[var(--wc-text-muted)]">–</span>
                  <input type="time" value={p.end} onChange={(e) => setTime(i, "end", e.target.value)} className={input} aria-label={`คาบ ${i + 1} จบ`} />
                  <button
                    type="button"
                    onClick={() => setPeriods((ps) => ps.filter((_, j) => j !== i))}
                    disabled={periods.length <= 1}
                    className="ml-auto min-h-10 rounded-lg px-2 text-xs font-semibold text-[#B42318] disabled:opacity-40"
                    aria-label={`ลบคาบ ${i + 1}`}
                  >
                    ลบ
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={addPeriod} disabled={periods.length >= 16} className="mt-2 min-h-10 rounded-xl border border-dashed border-[var(--wc-border)] px-3 text-sm font-semibold text-[var(--wc-text-secondary)] disabled:opacity-40">
              + เพิ่มคาบ
            </button>
            <p className="mt-2 text-xs text-[var(--wc-text-muted)]">ช่วงว่างระหว่างคาบตั้งแต่ 30 นาที จะแสดงเป็นช่อง &ldquo;พักกลางวัน&rdquo; ในตาราง</p>
          </div>
          {problems.length > 0 && (
            <ul className="rounded-xl bg-[#FDF1EF] p-3 text-sm text-[#8A2D1F]" role="alert">
              {problems.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--wc-border)] p-4">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--wc-border)] px-4 text-sm font-semibold text-[var(--wc-text-secondary)]">
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={save}
            disabled={problems.length > 0 || !days.length || !periods.length}
            className="min-h-11 rounded-xl bg-[var(--wc-primary)] px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            บันทึก
          </button>
        </div>
      </div>
    </div>
  );
}
