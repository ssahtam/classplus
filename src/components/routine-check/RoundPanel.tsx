"use client";

// 📌 หน้าที่: ตารางเช็คของ "หนึ่งรอบ" (SYSTEM-9 / R3) — สถานะรายคน รายละเอียดเมื่อจำเป็น แป้นลัด ประวัติการแก้
// - ไม่มีค่า = ยังไม่เช็ค · เวลาเข้า/กลับกรอกเมื่อครูเลือกเหตุการณ์นั้นเท่านั้น (ไม่เติมเวลาเอง)
// - การบันทึกทำโดยหน้าหลัก (props) — คอมโพเนนต์นี้ไม่แตะ storage
import { useEffect, useRef, useState } from "react";
import {
  summarizePresence,
  summarizeRoutine,
  PERCENT_BASIS_TEXT,
  type CheckDay,
  type CheckMark,
  type CheckRound,
  type MarkInput,
  type RoutineActivity,
} from "@/lib/routine-check/domain";
import { formatTime, markText, originLabel, sourceLabel, statusOptions, type StatusOption } from "@/lib/routine-check/workspace";

export interface RosterRow {
  id: string;
  number: number;
  name: string;
}

interface RoundPanelProps {
  day: CheckDay;
  round: CheckRound;
  activity: RoutineActivity;
  students: RosterRow[];
  /** ค่าที่ยังบันทึกไม่ได้ของรอบนี้ (undefined key = ไม่มีค่าค้าง) */
  pending: Record<string, MarkInput | null> | null;
  userId: string;
  busy: boolean;
  onSetMarks: (changes: Array<{ studentId: string; mark: MarkInput | null }>) => void;
  onBulk: (mark: MarkInput) => void;
  onConfirm: () => void;
  onDiscard: () => void;
  onOpenPaste: () => void;
}

const TONE: Record<StatusOption["tone"], string> = {
  success: "border-emerald-600 bg-emerald-600 text-white",
  danger: "border-rose-600 bg-rose-600 text-white",
  warning: "border-amber-500 bg-amber-500 text-white",
  muted: "border-slate-500 bg-slate-500 text-white",
};

const stripSource = (m: CheckMark | MarkInput | null | undefined): MarkInput | null => {
  if (!m) return null;
  const { source: _s, ...rest } = m as CheckMark;
  void _s;
  return rest;
};

export function RoundPanel(props: RoundPanelProps) {
  const { day, round, activity, students, pending, userId, busy } = props;
  const kind = round.activityKind;
  const options = statusOptions(kind);
  const isRoutine = kind === "routine";

  // แถว: รายชื่อที่ตรวจแล้วตอนนี้ + รายชื่อของรอบ (ย้ายออก) + ผลที่มีอยู่
  const known = new Map(students.map((s) => [s.id, s]));
  const snapshotIds = round.roster.kind === "verified" ? round.roster.studentIds : [];
  const extraIds = [...new Set([...snapshotIds, ...Object.keys(round.marks)])].filter((id) => !known.has(id));
  const rows: Array<RosterRow & { left: boolean }> = [
    ...students.map((s) => ({ ...s, left: false })),
    ...extraIds.map((id, i) => ({ id, number: 0, name: `นักเรียนที่ไม่อยู่ในรายชื่อห้องตอนนี้ (${i + 1})`, left: true })),
  ];

  const effective = (id: string): CheckMark | MarkInput | null =>
    pending && Object.prototype.hasOwnProperty.call(pending, id) ? pending[id] : round.marks[id] ?? null;

  const single: CheckDay = { ...day, rounds: [round] };
  const summary = isRoutine
    ? summarizeRoutine(single, activity, { includeDrafts: true })
    : summarizePresence(single, kind as "attendance" | "assembly", { includeDrafts: true });
  const counts = summary.counts as Record<string, number>;

  const [bulkStatus, setBulkStatus] = useState(options[0].status);
  const listRef = useRef<HTMLDivElement>(null);

  const setStatus = (id: string, status: StatusOption["status"]) => {
    const cur = stripSource(effective(id));
    const next: MarkInput = { status };
    // คงรายละเอียดที่ยังมีความหมายกับสถานะใหม่ (สาย/กลับก่อนใช้กับ "มา" เท่านั้น)
    if (status === "present" && cur?.status === "present") Object.assign(next, { late: cur.late, arrivedAt: cur.arrivedAt, leftEarly: cur.leftEarly, leftAt: cur.leftAt });
    if (cur?.note) next.note = cur.note;
    props.onSetMarks([{ studentId: id, mark: cleanMark(next) }]);
  };

  const onRowKey = (e: React.KeyboardEvent<HTMLDivElement>, id: string, left: boolean) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const focusSibling = (delta: number) => {
      const all = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-student-row]") ?? [])];
      const idx = all.findIndex((el) => el.dataset.studentRow === id);
      all[idx + delta]?.focus();
    };
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusSibling(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusSibling(-1);
    } else if (!left && !busy) {
      const opt = options.find((o) => o.key === e.key);
      if (opt) {
        e.preventDefault();
        setStatus(id, opt.status);
        focusSibling(1);
      }
    }
  };

  const pendingCount = pending ? Object.keys(pending).length : 0;
  const confirmed = round.state === "confirmed";

  return (
    <section data-round={round.id} data-round-state={round.state} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            {round.activityName}
            {round.roundNo > 1 || day.rounds.filter((r) => r.activityId === round.activityId).length > 1 ? ` · รอบ ${round.roundNo}` : ""}
          </h3>
          <p data-round-badge className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${confirmed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {confirmed ? `ครูยืนยันผลแล้ว · ${formatTime(round.confirmedAt)}` : "ร่าง — บันทึกในเครื่องแล้ว ยังไม่ยืนยัน"}
          </p>
          {originLabel(round) && <p data-round-origin className="text-xs text-slate-600">{originLabel(round)}</p>}
          {round.roster.kind === "unknown" && <p className="text-xs text-amber-800">{round.roster.note}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!confirmed && (
            <>
              <label className="flex items-center gap-1 text-xs text-slate-600">
                <span>ใส่ให้ทุกคนที่ยังไม่เช็ค:</span>
                <select
                  data-bulk-status
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as StatusOption["status"])}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
                >
                  {options.map((o) => (
                    <option key={o.status} value={o.status}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                data-bulk-fill
                disabled={busy || pendingCount > 0}
                title={pendingCount > 0 ? "บันทึกหรือทิ้งค่าที่ค้างของรอบนี้ก่อน" : undefined}
                onClick={() => props.onBulk({ status: bulkStatus })} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                เช็คทั้งห้อง
              </button>
            </>
          )}
          <button type="button" data-open-paste disabled={busy} onClick={props.onOpenPaste} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
            วางจาก Excel
          </button>
          {!confirmed && (
            <button
              type="button"
              data-confirm-round
              disabled={busy || pendingCount > 0}
              title={pendingCount > 0 ? "บันทึกหรือทิ้งค่าที่ค้างของรอบนี้ก่อนจึงยืนยัน" : undefined}
              onClick={props.onConfirm}
              className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              ยืนยันผลรอบนี้
            </button>
          )}
        </div>
      </header>

      <div data-round-counts className="flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-2 text-sm text-slate-700 tabular-nums">
        {options.map((o) => (
          <span key={o.status} data-count={o.status}>
            {o.label} <b>{counts[o.status] ?? 0}</b>
          </span>
        ))}
        {!isRoutine && (
          <span data-count="late">
            สาย <b>{counts.late ?? 0}</b>
          </span>
        )}
        <span data-count="unchecked" className="text-slate-500">
          ยังไม่เช็ค <b>{counts.unchecked ?? 0}</b>
        </span>
        <span className="text-xs text-slate-500">ยอดของรอบนี้ (รวมร่าง) · {PERCENT_BASIS_TEXT}</span>
      </div>
      {confirmed && <p className="px-4 pt-2 text-xs text-slate-600">แก้ไขหลังยืนยันได้ — ทุกการแก้จะเก็บประวัติผู้แก้ เวลา และค่าเดิม</p>}
      <p className="hidden px-4 pt-2 text-xs text-slate-500 md:block">
        แป้นลัด: {options.map((o) => `${o.key} = ${o.label}`).join(" · ")} · ↑↓ เลื่อนแถว
      </p>

      <div ref={listRef} role="table" aria-label={`ผลเช็ค ${round.activityName}`} className="divide-y divide-slate-100">
        <div role="row" className="hidden grid-cols-[3rem_minmax(9rem,1fr)_auto_minmax(12rem,1.2fr)] gap-3 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600 md:grid">
          <span role="columnheader">เลขที่</span>
          <span role="columnheader">ชื่อ</span>
          <span role="columnheader">สถานะ</span>
          <span role="columnheader">รายละเอียด</span>
        </div>
        {rows.map((row) => {
          const m = effective(row.id);
          const isPending = !!pending && Object.prototype.hasOwnProperty.call(pending, row.id);
          return (
            <div
              key={row.id}
              role="row"
              tabIndex={0}
              data-student-row={row.id}
              data-mark={m?.status ?? "unchecked"}
              data-pending={isPending ? "1" : undefined}
              onKeyDown={(e) => onRowKey(e, row.id, row.left)}
              className={`grid grid-cols-[2.5rem_1fr] gap-x-3 gap-y-2 px-4 py-3 outline-none focus:bg-indigo-50/60 md:grid-cols-[3rem_minmax(9rem,1fr)_auto_minmax(12rem,1.2fr)] md:items-center ${isPending ? "bg-rose-50/60" : "even:bg-slate-50/40"}`}
            >
              <span role="cell" className="text-sm text-slate-500 tabular-nums">{row.left ? "-" : row.number}</span>
              <span role="cell" className="min-w-0 text-sm font-medium text-slate-900">
                <span className="break-words">{row.name}</span>
                {row.left && <span className="ml-1 text-xs text-slate-500">(บันทึกใหม่ไม่ได้ · ล้างได้)</span>}
                {sourceLabel(m as CheckMark) && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{sourceLabel(m as CheckMark)}</span>}
                {isPending && <span data-pending-tag className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800">ยังไม่ได้บันทึก</span>}
              </span>
              <div role="cell" className="col-span-2 flex flex-wrap gap-1.5 md:col-span-1">
                {options.map((o) => {
                  const active = m?.status === o.status;
                  return (
                    <button
                      key={o.status}
                      type="button"
                      data-status-btn={o.status}
                      aria-pressed={active}
                      disabled={busy || row.left}
                      onClick={() => setStatus(row.id, o.status)}
                      className={`min-h-[44px] min-w-[3.25rem] rounded-xl border px-3 text-sm font-semibold transition-colors disabled:opacity-40 ${active ? TONE[o.tone] : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}
                    >
                      {o.label}
                    </button>
                  );
                })}
                {m && (
                  <button type="button" data-clear-mark disabled={busy} onClick={() => props.onSetMarks([{ studentId: row.id, mark: null }])} className="min-h-[44px] rounded-xl px-2 text-xs text-slate-500 hover:text-rose-700 disabled:opacity-40">
                    ล้าง
                  </button>
                )}
              </div>
              <div role="cell" className="col-span-2 md:col-span-1">
                {m && !row.left && <MarkDetails kind={kind} mark={stripSource(m)!} disabled={busy} onChange={(next) => props.onSetMarks([{ studentId: row.id, mark: cleanMark(next) }])} />}
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <p className="px-4 py-6 text-sm text-slate-600">ห้องนี้ยังไม่มีนักเรียนในรายชื่อ</p>}
      </div>

      <footer className="space-y-2 px-4 py-3">
        {!confirmed && round.history.length === 0 && (
          <button type="button" data-discard-round disabled={busy || pendingCount > 0} onClick={props.onDiscard} className="text-xs text-slate-500 underline hover:text-rose-700 disabled:opacity-50">
            ลบร่างรอบนี้ (ยังไม่เคยยืนยัน)
          </button>
        )}
        <RoundHistory round={round} names={new Map(rows.map((r) => [r.id, r.left ? r.name : `${r.number}. ${r.name}`]))} userId={userId} />
      </footer>
    </section>
  );
}

/** ลบค่ารายละเอียดว่าง/ไม่เกี่ยว (ตรงกติกา validateMark) */
function cleanMark(m: MarkInput): MarkInput {
  const out: MarkInput = { status: m.status };
  if (m.status === "present") {
    if (m.late) {
      out.late = true;
      if (m.arrivedAt) out.arrivedAt = m.arrivedAt;
    }
    if (m.leftEarly) {
      out.leftEarly = true;
      if (m.leftAt) out.leftAt = m.leftAt;
    }
  }
  if (m.status === "leave" && m.leaveType) out.leaveType = m.leaveType;
  if (m.status === "exempt" && m.exemptReason?.trim()) out.exemptReason = m.exemptReason.trim();
  if (m.note?.trim()) out.note = m.note.trim();
  return out;
}

function MarkDetails({ kind, mark, disabled, onChange }: { kind: CheckRound["activityKind"]; mark: MarkInput; disabled: boolean; onChange: (m: MarkInput) => void }) {
  const [note, setNote] = useState(mark.note ?? "");
  const [reason, setReason] = useState(mark.exemptReason ?? "");
  const [showNote, setShowNote] = useState(!!mark.note);
  useEffect(() => setNote(mark.note ?? ""), [mark.note]);
  useEffect(() => setReason(mark.exemptReason ?? ""), [mark.exemptReason]);
  const input = "rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {kind !== "routine" && mark.status === "present" && (
        <>
          <label className="inline-flex items-center gap-1">
            <input type="checkbox" data-late disabled={disabled} checked={!!mark.late} onChange={(e) => onChange({ ...mark, late: e.target.checked, arrivedAt: e.target.checked ? mark.arrivedAt : undefined })} />
            <span>สาย</span>
          </label>
          {mark.late && <TimeField label="เวลามาถึง" data="arrived" value={mark.arrivedAt} disabled={disabled} onCommit={(t) => onChange({ ...mark, arrivedAt: t })} className={input} />}
          {kind === "attendance" && (
            <label className="inline-flex items-center gap-1">
              <input type="checkbox" data-left-early disabled={disabled} checked={!!mark.leftEarly} onChange={(e) => onChange({ ...mark, leftEarly: e.target.checked, leftAt: e.target.checked ? mark.leftAt : undefined })} />
              <span>กลับก่อน</span>
            </label>
          )}
          {mark.leftEarly && <TimeField label="เวลากลับ" data="left" value={mark.leftAt} disabled={disabled} onCommit={(t) => onChange({ ...mark, leftAt: t })} className={input} />}
        </>
      )}
      {mark.status === "leave" && (
        <select data-leave-type disabled={disabled} value={mark.leaveType ?? ""} onChange={(e) => onChange({ ...mark, leaveType: (e.target.value || undefined) as MarkInput["leaveType"] })} className={input}>
          <option value="">ลา (ไม่ระบุ)</option>
          <option value="sick">ลาป่วย</option>
          <option value="personal">ลากิจ</option>
          <option value="other">ลาอื่น ๆ</option>
        </select>
      )}
      {mark.status === "exempt" && (
        <input data-exempt-reason disabled={disabled} value={reason} placeholder="เหตุผลที่ยกเว้น (ไม่บังคับ)" onChange={(e) => setReason(e.target.value)} onBlur={() => reason !== (mark.exemptReason ?? "") && onChange({ ...mark, exemptReason: reason })} className={`${input} w-44`} />
      )}
      {showNote ? (
        <input data-note disabled={disabled} value={note} placeholder="หมายเหตุ" onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (mark.note ?? "") && onChange({ ...mark, note })} className={`${input} w-40`} />
      ) : (
        <button type="button" onClick={() => setShowNote(true)} className="text-xs text-slate-500 hover:text-indigo-700">
          + หมายเหตุ
        </button>
      )}
    </div>
  );
}

function TimeField({ label, data, value, disabled, onCommit, className }: { label: string; data: string; value?: string; disabled: boolean; onCommit: (t: string | undefined) => void; className: string }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  return (
    <label className="inline-flex items-center gap-1 text-xs text-slate-600">
      <span>{label}</span>
      <input type="time" data-time={data} disabled={disabled} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value ?? "") && onCommit(v || undefined)} className={className} />
    </label>
  );
}

function RoundHistory({ round, names, userId }: { round: CheckRound; names: Map<string, string>; userId: string }) {
  const edits = round.history.filter((e) => e.action !== "confirm");
  const changes = round.roster.kind === "verified" ? round.roster.changes ?? [] : [];
  if (!round.history.length && !changes.length) return null;
  const who = (by: string) => (by === userId ? "บัญชีนี้" : "บัญชีอื่น");
  const kind = round.activityKind;
  return (
    <details data-round-history className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700">
      <summary className="cursor-pointer font-semibold">ประวัติของรอบนี้ (ยืนยัน {round.history.length - edits.length} · แก้ไข {edits.length} · รายชื่อเปลี่ยน {changes.length})</summary>
      <ul className="mt-2 space-y-1 tabular-nums">
        {round.history.map((e, i) => (
          <li key={i} data-history-event={e.action}>
            {formatTime(e.at)} · {who(e.by)} ·{" "}
            {e.action === "confirm" ? "ยืนยันผล" : `${names.get(e.studentId ?? "") ?? "นักเรียน"}: ${markText(kind, e.before)} → ${markText(kind, e.after)}`}
          </li>
        ))}
        {changes.map((c, i) => (
          <li key={`c${i}`} data-roster-change>
            {formatTime(c.at)} · {who(c.by)} · {c.reason === "confirm-roster-check" ? "ตรวจรายชื่อตอนยืนยัน" : "เพิ่มนักเรียนที่เข้ามาภายหลัง"}: เพิ่ม {c.added.length} คน
            {c.removed?.length ? ` · นำออก ${c.removed.length} คน` : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}
