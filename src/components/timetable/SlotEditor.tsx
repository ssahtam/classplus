"use client";
// 📌 หน้าที่: หน้าต่างแก้ช่องในตารางสอน (วิชา/รหัส/ห้อง/สถานที่/ประเภท) + ใช้ซ้ำวิชาที่เคยใส่
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { DAY_LABEL, SLOT_KIND_LABEL, type Slot, type SlotKind, type TimetableDoc, type Weekday } from "@/lib/timetable/model";

export interface RoomOption {
  id: string;
  label: string;
}

export function SlotEditor({
  doc,
  day,
  periodIndex,
  initial,
  rooms,
  onSave,
  onClear,
  onClose,
}: {
  doc: TimetableDoc;
  day: Weekday;
  periodIndex: number;
  initial: Slot | undefined;
  rooms: RoomOption[];
  onSave: (slot: Slot) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<SlotKind>(initial?.kind ?? "teach");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [roomId, setRoomId] = useState(initial?.roomId ?? "");
  const [roomLabel, setRoomLabel] = useState(initial?.roomLabel ?? "");
  const [place, setPlace] = useState(initial?.place ?? "");
  const p = doc.periods[periodIndex];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // วิชาที่เคยใส่แล้ว (กดใช้ซ้ำได้ทันที)
  const recent = useMemo(() => {
    const seen = new Map<string, Slot>();
    for (const s of Object.values(doc.slots)) {
      const k = `${s.code ?? ""}|${s.subject}|${s.roomLabel ?? ""}|${s.kind}`;
      if (!seen.has(k)) seen.set(k, s);
    }
    return [...seen.values()].slice(0, 12);
  }, [doc.slots]);

  const pickRoom = (id: string) => {
    setRoomId(id);
    const r = rooms.find((x) => x.id === id);
    if (r) setRoomLabel(r.label);
  };

  const save = () => {
    if (!subject.trim()) return;
    onSave({
      kind,
      subject: subject.trim().slice(0, 80),
      code: code.trim().slice(0, 20) || undefined,
      roomId: roomId || undefined,
      roomLabel: roomLabel.trim().slice(0, 40) || undefined,
      place: place.trim().slice(0, 40) || undefined,
    });
  };

  const input = "min-h-11 w-full rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm text-[var(--wc-text-primary)]";
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgba(43,42,51,0.45)] p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="slot-title" onClick={onClose}>
      <div className="w-full max-w-lg rounded-[22px] border border-[var(--wc-border)] bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="slot-editor">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="slot-title" className="text-lg font-bold text-[var(--wc-text-primary)]">
              {DAY_LABEL[day]} · คาบ {periodIndex + 1}
            </h2>
            <p className="text-xs tabular-nums text-[var(--wc-text-muted)]">
              {p.start}–{p.end}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-9 w-9 place-items-center rounded-full text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {recent.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-semibold text-[var(--wc-text-muted)]">ใช้ซ้ำ</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {recent.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setKind(s.kind);
                    setSubject(s.subject);
                    setCode(s.code ?? "");
                    setRoomId(s.roomId ?? "");
                    setRoomLabel(s.roomLabel ?? "");
                    setPlace(s.place ?? "");
                  }}
                  className="min-h-9 rounded-full border border-[var(--wc-border)] px-3 text-xs font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
                >
                  {[s.code, s.subject, s.roomLabel].filter(Boolean).join(" · ")}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)] sm:col-span-2">
            ประเภท
            <select value={kind} onChange={(e) => setKind(e.target.value as SlotKind)} className={input}>
              {(Object.keys(SLOT_KIND_LABEL) as SlotKind[]).map((k) => (
                <option key={k} value={k}>
                  {SLOT_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)] sm:col-span-2">
            {kind === "other" ? "งาน" : kind === "activity" ? "กิจกรรม" : "วิชา"} *
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={kind === "activity" ? "เช่น ลูกเสือ, แนะแนว, ชุมนุม" : kind === "other" ? "เช่น PLC, เวรประจำวัน" : "เช่น คณิตศาสตร์ 2"}
              className={input}
              autoFocus
              maxLength={80}
            />
          </label>
          {kind === "teach" && (
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)]">
              รหัสวิชา
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="เช่น ค22102" className={input} maxLength={20} />
            </label>
          )}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)]">
            ห้อง/ชั้น
            {rooms.length > 0 ? (
              <select value={roomId} onChange={(e) => (e.target.value ? pickRoom(e.target.value) : (setRoomId(""), setRoomLabel("")))} className={input}>
                <option value="">— ไม่ระบุ / พิมพ์เอง —</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            ) : null}
            {!roomId && <input value={roomLabel} onChange={(e) => setRoomLabel(e.target.value)} placeholder="เช่น ม.2/1" className={input} maxLength={40} />}
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--wc-text-secondary)]">
            สถานที่
            <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="เช่น ห้อง 214" className={input} maxLength={40} />
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {initial ? (
            <button type="button" onClick={onClear} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[#B42318] hover:bg-[#FDF1EF]">
              ล้างช่องนี้
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--wc-border)] px-4 text-sm font-semibold text-[var(--wc-text-secondary)]">
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!subject.trim()}
              className="min-h-11 rounded-xl bg-[var(--wc-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:opacity-50"
            >
              บันทึก
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
