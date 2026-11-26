"use client";
// 📌 หน้าที่: คำนวณภาระงานครูต่อสัปดาห์ 4 ด้านตามแนว ว9/2564 (PA)
// (1) ชั่วโมงสอนตามตารางสอน — คิดจากหน้าตารางสอนอัตโนมัติ (2)-(4) ครูใส่งานและชั่วโมง/สัปดาห์เอง
// เกณฑ์ขั้นต่ำปรับได้ (ค่าเริ่มต้นรวม 20 ชม./สัปดาห์) · พิมพ์สรุป A4 แนวตั้ง (TH Sarabun) · คัดลอกไป Excel
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardCopy, Plus, Printer, Scale, Trash2, XCircle } from "lucide-react";
import { useAuthUserId } from "@/lib/auth-identity";
import { getEnteredTeacherProfile } from "@/lib/teacher-profile";
import { computeWorkload, DUTY_CATEGORY_LABEL, DUTY_SUGGESTIONS, formatHours, type Duty, type DutyCategory } from "@/lib/timetable/model";
import { useTimetable } from "@/lib/timetable/use-timetable";
import { SaveBadge, SaveNotices } from "@/components/timetable/SaveStatus";

const CATS: DutyCategory[] = ["support", "quality", "policy"];
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export default function WorkloadPage() {
  const userId = useAuthUserId();
  const tt = useTimetable(userId);
  const doc = tt.doc;
  const w = useMemo(() => (doc ? computeWorkload(doc) : null), [doc]);
  const [profile, setProfile] = useState({ name: "", school: "", director: "", position: "" });
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const p = getEnteredTeacherProfile();
      setProfile({ name: p.fullName ?? "", school: p.schoolName ?? "", director: p.directorName ?? "", position: p.additionalPosition ?? "" });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const setDuties = (fn: (ds: Duty[]) => Duty[]) => tt.update((d) => ({ ...d, duties: fn(d.duties) }));
  const addDuty = (category: DutyCategory, title = "") => setDuties((ds) => [...ds, { id: newId(), category, title, hoursPerWeek: 1 }]);

  const copyExcel = async () => {
    if (!doc || !w) return;
    const rows: (string | number)[][] = [["ด้าน", "รายการ", "ชั่วโมง/สัปดาห์"]];
    for (const l of w.teachingLines) rows.push([DUTY_CATEGORY_LABEL.teaching, `${l.label} (${l.periods} คาบ)`, l.hours]);
    for (const c of CATS) for (const d of doc.duties.filter((x) => x.category === c)) rows.push([DUTY_CATEGORY_LABEL[c], d.title, d.hoursPerWeek]);
    rows.push(["รวม", "", w.totalHours]);
    try {
      await navigator.clipboard.writeText(rows.map((r) => r.map((v) => String(v).replace(/[\t\n]/g, " ")).join("\t")).join("\n"));
      setNote("คัดลอกแล้ว — วางใน Excel ได้เลย");
    } catch {
      setNote("คัดลอกไม่ได้ (เบราว์เซอร์ไม่อนุญาต)");
    }
    window.setTimeout(() => setNote(null), 2500);
  };

  const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm font-semibold text-[var(--wc-text-primary)] hover:bg-[var(--wc-paper-grain)]";
  const card = "rounded-2xl border border-[var(--wc-border)] bg-white p-4 sm:p-5";
  const official = { fontFamily: "'TH Sarabun New', 'Sarabun', sans-serif" };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0" data-testid="workload-page">
      <style>{`@media print { @page { size: A4 portrait; margin: 20mm 20mm 20mm 25mm; } }`}</style>

      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm font-semibold text-[var(--wc-primary)]">เอกสารและรายงาน</p>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--wc-text-primary)]">
            <Scale className="h-6 w-6 text-[var(--wc-primary)]" /> ภาระงานครู
          </h1>
          <p className="text-sm text-[var(--wc-text-secondary)]">ชั่วโมงการปฏิบัติงานต่อสัปดาห์ 4 ด้าน (แนว ว9/2564) · ชั่วโมงสอนคิดจากตารางสอนอัตโนมัติ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveBadge save={tt.save} source={tt.source} />
          {note && (
            <span className="text-xs font-semibold text-[var(--wc-success)]" role="status">
              {note}
            </span>
          )}
          <button type="button" className={btn} onClick={() => void copyExcel()} disabled={!doc}>
            <ClipboardCopy className="h-4 w-4" /> คัดลอกไป Excel
          </button>
          <button type="button" className={btn} onClick={() => window.print()} disabled={!doc}>
            <Printer className="h-4 w-4" /> พิมพ์ A4
          </button>
          <Link href="/dashboard/timetable" className={`${btn} border-[var(--wc-primary)] text-[var(--wc-primary)]`}>
            <CalendarDays className="h-4 w-4" /> ตารางสอน
          </Link>
        </div>
      </header>

      <SaveNotices save={tt.save} source={tt.source} onKeepMine={tt.keepMine} onReload={() => void tt.reloadLatest()} />
      {tt.status === "loading" && <p className="text-sm text-[var(--wc-text-muted)]">กำลังโหลด…</p>}
      {tt.status === "error" && (
        <p className="rounded-xl bg-[#FDF1EF] p-4 text-sm text-[#8A2D1F]" role="alert">
          โหลดข้อมูลไม่สำเร็จ: {tt.message}
        </p>
      )}

      {doc && w && (
        <>
          {/* ── สรุปบนจอ ── */}
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden" aria-label="สรุปชั่วโมง">
            <div className={card}>
              <p className="text-xs text-[var(--wc-text-muted)]">รวมทุกด้าน</p>
              <p className="text-3xl font-bold tabular-nums" data-testid="workload-total">
                {formatHours(w.totalHours)} <span className="text-base font-semibold">ชม./สัปดาห์</span>
              </p>
              <p className={`mt-1 flex items-center gap-1 text-sm font-semibold ${w.meetsTotal ? "text-[var(--wc-success)]" : "text-[#B42318]"}`}>
                {w.meetsTotal ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                {w.meetsTotal ? `ครบเกณฑ์ ${formatHours(doc.settings.minTotalHours)} ชม.` : `ขาดอีก ${formatHours(Math.max(0, doc.settings.minTotalHours - w.totalHours))} ชม.`}
              </p>
            </div>
            <div className={card}>
              <p className="text-xs text-[var(--wc-text-muted)]">ชั่วโมงสอนตามตารางสอน</p>
              <p className="text-3xl font-bold tabular-nums" data-testid="workload-teaching">
                {formatHours(w.teachingHours)} <span className="text-base font-semibold">ชม.</span>
              </p>
              <p className="text-sm text-[var(--wc-text-secondary)] tabular-nums">{w.teachingPeriods} คาบ/สัปดาห์</p>
              {w.meetsTeaching !== null && (
                <p className={`mt-1 flex items-center gap-1 text-sm font-semibold ${w.meetsTeaching ? "text-[var(--wc-success)]" : "text-[#B42318]"}`}>
                  {w.meetsTeaching ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {w.meetsTeaching ? `ครบ ${formatHours(doc.settings.minTeachingHours ?? 0)} ชม.` : `ขาดอีก ${formatHours(Math.max(0, (doc.settings.minTeachingHours ?? 0) - w.teachingHours))} ชม.`}
                </p>
              )}
            </div>
            <div className={`${card} lg:col-span-2`}>
              <p className="text-xs font-semibold text-[var(--wc-text-muted)]">เกณฑ์ขั้นต่ำ (ปรับตามที่โรงเรียน/ตำแหน่งกำหนด)</p>
              <div className="mt-2 flex flex-wrap gap-3">
                <label className="flex flex-col gap-1 text-xs text-[var(--wc-text-secondary)]">
                  รวมทุกด้าน (ชม./สัปดาห์)
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={doc.settings.minTotalHours}
                    onChange={(e) => tt.update((d) => ({ ...d, settings: { ...d.settings, minTotalHours: Math.max(0, Number(e.target.value) || 0) } }))}
                    className="min-h-10 w-28 rounded-lg border border-[var(--wc-border)] px-2 text-sm tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-[var(--wc-text-secondary)]">
                  ชั่วโมงสอน (เว้นว่าง = ไม่ตรวจ)
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={doc.settings.minTeachingHours ?? ""}
                    onChange={(e) =>
                      tt.update((d) => ({ ...d, settings: { ...d.settings, minTeachingHours: e.target.value === "" ? null : Math.max(0, Number(e.target.value) || 0) } }))
                    }
                    className="min-h-10 w-28 rounded-lg border border-[var(--wc-border)] px-2 text-sm tabular-nums"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* ── ด้านที่ 1: จากตารางสอน ── */}
          <section className={`${card} print:hidden`} aria-labelledby="cat-teaching">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="cat-teaching" className="text-base font-semibold text-[var(--wc-text-primary)]">
                1. {DUTY_CATEGORY_LABEL.teaching}
              </h2>
              <span className="text-sm font-semibold tabular-nums">{formatHours(w.teachingHours)} ชม.</span>
            </div>
            {w.teachingLines.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--wc-text-secondary)]">
                ยังไม่มีวิชาในตารางสอน —{" "}
                <Link href="/dashboard/timetable" className="font-semibold text-[var(--wc-primary)] underline">
                  ไปจัดตารางสอน
                </Link>
              </p>
            ) : (
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--wc-text-muted)]">
                    <th className="py-1.5 font-semibold">วิชา/กิจกรรม · ห้อง</th>
                    <th className="w-20 py-1.5 text-right font-semibold">คาบ</th>
                    <th className="w-24 py-1.5 text-right font-semibold">ชม.</th>
                  </tr>
                </thead>
                <tbody>
                  {w.teachingLines.map((l) => (
                    <tr key={l.label} className="border-t border-[var(--wc-border)]">
                      <td className="py-1.5">
                        {l.label}
                        {l.kind === "activity" && <span className="ml-1.5 rounded-full bg-[#E4F4EA] px-2 py-0.5 text-[11px] font-semibold text-[#14532D]">กิจกรรม</span>}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{l.periods}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatHours(l.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* ── ด้านที่ 2–4: ครูใส่เอง ── */}
          {CATS.map((c, i) => {
            const items = doc.duties.filter((d) => d.category === c);
            const used = new Set(items.map((d) => d.title));
            return (
              <section key={c} className={`${card} print:hidden`} aria-labelledby={`cat-${c}`} data-duty-category={c}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id={`cat-${c}`} className="text-base font-semibold text-[var(--wc-text-primary)]">
                    {i + 2}. {DUTY_CATEGORY_LABEL[c]}
                  </h2>
                  <span className="text-sm font-semibold tabular-nums">{formatHours(w.byCategory[c])} ชม.</span>
                </div>
                <ul className="mt-2 space-y-2">
                  {items.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-2">
                      <input
                        value={d.title}
                        onChange={(e) => setDuties((ds) => ds.map((x) => (x.id === d.id ? { ...x, title: e.target.value.slice(0, 120) } : x)))}
                        placeholder="ชื่องาน"
                        aria-label="ชื่องาน"
                        className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--wc-border)] px-3 text-sm"
                      />
                      <label className="flex items-center gap-1 text-xs text-[var(--wc-text-secondary)]">
                        <input
                          type="number"
                          min={0}
                          max={60}
                          step={0.5}
                          value={d.hoursPerWeek}
                          onChange={(e) => setDuties((ds) => ds.map((x) => (x.id === d.id ? { ...x, hoursPerWeek: Math.max(0, Math.min(60, Number(e.target.value) || 0)) } : x)))}
                          aria-label={`ชั่วโมงต่อสัปดาห์ ${d.title}`}
                          className="min-h-10 w-20 rounded-lg border border-[var(--wc-border)] px-2 text-right text-sm tabular-nums"
                        />
                        ชม./สัปดาห์
                      </label>
                      <button type="button" onClick={() => setDuties((ds) => ds.filter((x) => x.id !== d.id))} aria-label={`ลบ ${d.title || "งานนี้"}`} className="grid h-10 w-10 place-items-center rounded-lg text-[#B42318] hover:bg-[#FDF1EF]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => addDuty(c)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--wc-primary)] px-3 text-xs font-semibold text-white">
                    <Plus className="h-3.5 w-3.5" /> เพิ่มงาน
                  </button>
                  {DUTY_SUGGESTIONS[c]
                    .filter((s) => !used.has(s))
                    .map((s) => (
                      <button key={s} type="button" onClick={() => addDuty(c, s)} className="min-h-9 rounded-full border border-[var(--wc-border)] px-3 text-xs font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]">
                        + {s}
                      </button>
                    ))}
                </div>
              </section>
            );
          })}

          {/* ── เอกสารพิมพ์ A4 ── */}
          <div className="hidden text-[16pt] leading-snug text-black print:block" style={official} data-testid="workload-print">
            <p className="text-center text-[18pt] font-bold">แบบสรุปภาระงานครู</p>
            <p className="text-center">
              {profile.school ? `${profile.school} · ` : ""}ปีการศึกษา {doc.term.year} ภาคเรียนที่ {doc.term.semester}
            </p>
            <p className="mt-2">
              ชื่อ {profile.name || "........................................................"} {profile.position ? `ตำแหน่ง/หน้าที่ ${profile.position}` : ""}
            </p>
            <table className="mt-3 w-full border-collapse text-[14pt]">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-1 text-left">ภาระงาน</th>
                  <th className="w-36 border border-black px-2 py-1 text-right">ชั่วโมง/สัปดาห์</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black px-2 py-1 font-bold">1. {DUTY_CATEGORY_LABEL.teaching}</td>
                  <td className="border border-black px-2 py-1 text-right font-bold">{formatHours(w.teachingHours)}</td>
                </tr>
                {w.teachingLines.map((l) => (
                  <tr key={l.label}>
                    <td className="border border-black px-2 py-1 pl-6">
                      {l.label} ({l.periods} คาบ)
                    </td>
                    <td className="border border-black px-2 py-1 text-right">{formatHours(l.hours)}</td>
                  </tr>
                ))}
                {CATS.map((c, i) => (
                  <PrintCategory key={c} index={i + 2} label={DUTY_CATEGORY_LABEL[c]} hours={w.byCategory[c]} items={doc.duties.filter((d) => d.category === c)} />
                ))}
                <tr>
                  <td className="border border-black px-2 py-1 text-right font-bold">รวม</td>
                  <td className="border border-black px-2 py-1 text-right font-bold">{formatHours(w.totalHours)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-[14pt]">
              เกณฑ์ขั้นต่ำ {formatHours(doc.settings.minTotalHours)} ชั่วโมง/สัปดาห์ — {w.meetsTotal ? "ครบตามเกณฑ์" : `ขาดอีก ${formatHours(Math.max(0, doc.settings.minTotalHours - w.totalHours))} ชั่วโมง`}
            </p>
            <div className="mt-10 grid grid-cols-2 gap-8 text-center text-[14pt]">
              <div>
                <p>ลงชื่อ ........................................................</p>
                <p>({profile.name || "........................................................"})</p>
                <p>ผู้รายงาน</p>
              </div>
              <div>
                <p>ลงชื่อ ........................................................</p>
                <p>({profile.director || "........................................................"})</p>
                <p>ผู้อำนวยการสถานศึกษา</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function PrintCategory({ index, label, hours, items }: { index: number; label: string; hours: number; items: Duty[] }) {
  return (
    <>
      <tr>
        <td className="border border-black px-2 py-1 font-bold">
          {index}. {label}
        </td>
        <td className="border border-black px-2 py-1 text-right font-bold">{formatHours(hours)}</td>
      </tr>
      {items
        .filter((d) => d.title.trim())
        .map((d) => (
          <tr key={d.id}>
            <td className="border border-black px-2 py-1 pl-6">{d.title}</td>
            <td className="border border-black px-2 py-1 text-right">{formatHours(d.hoursPerWeek)}</td>
          </tr>
        ))}
    </>
  );
}
