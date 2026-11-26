"use client";

// 📌 หน้าที่: จัดการกิจกรรมของห้อง (SYSTEM-9 / R4) — เพิ่ม · เปลี่ยนชื่อ · เรียง · ซ่อน · วันในสัปดาห์
// - ซ่อนแทนการลบ (ประวัติคงอยู่) · เปลี่ยนชื่อไม่เปลี่ยนชื่อในผลย้อนหลัง (รอบเก็บชื่อ ณ วันบันทึก) · เปลี่ยนชนิดไม่ได้
// - บันทึกไม่ได้ = แจ้งในแถวนั้น ค่าที่พิมพ์ไว้ไม่หาย
import { useState } from "react";
import { currentName, type ActivityKind, type RoutineActivity } from "@/lib/routine-check/domain";
import { routineActivityActions, type RoomAccess } from "@/lib/account-storage/routine-check-store";
import type { StoreResult } from "@/lib/account-storage/account-storage";
import { KIND_LABEL, WEEKDAY_LABELS } from "@/lib/routine-check/workspace";

interface ActivityManagerProps {
  access: RoomAccess;
  activities: RoutineActivity[];
  isDefault: boolean;
  onSaved: (list: RoutineActivity[], message: string) => void;
  onClose: () => void;
}

export function ActivityManager({ access, activities, isDefault, onSaved, onClose }: ActivityManagerProps) {
  const sorted = [...activities].sort((a, b) => a.order - b.order);
  const [names, setNames] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<ActivityKind>("routine");
  const [busy, setBusy] = useState(false);

  const run = (rowId: string, fn: () => StoreResult<RoutineActivity[]>, message: string) => {
    setBusy(true);
    const res = fn();
    setBusy(false);
    if (!res.ok) {
      setErrors((e) => ({ ...e, [rowId]: `บันทึกไม่สำเร็จ: ${res.message}` }));
      return false;
    }
    setErrors((e) => {
      const n = { ...e };
      delete n[rowId];
      return n;
    });
    onSaved(res.value, message);
    return true;
  };

  const move = (id: string, delta: number) => {
    const ids = sorted.map((a) => a.id);
    const i = ids.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(id, () => routineActivityActions.reorder(access, ids), "เปลี่ยนลำดับกิจกรรมแล้ว");
  };

  const field = "rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15";

  return (
    <div role="dialog" aria-modal="true" aria-label="จัดการกิจกรรม" data-activity-manager className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">จัดการกิจกรรมของห้องนี้</h2>
            <p className="mt-1 text-sm text-slate-600">ซ่อนแทนการลบ — ผลเดิมยังเปิดดูได้ · เปลี่ยนชื่อแล้วผลย้อนหลังยังใช้ชื่อเดิมของวันนั้น · ชนิดกิจกรรมเปลี่ยนไม่ได้</p>
            {isDefault && <p className="mt-1 text-xs text-slate-500">ตอนนี้ใช้ชุดเริ่มต้น จะบันทึกเป็นของห้องนี้เมื่อแก้ครั้งแรก</p>}
          </div>
          <button type="button" data-close-manager onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
            ปิด
          </button>
        </div>

        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {sorted.map((a, i) => (
            <li key={a.id} data-activity-row={a.id} data-hidden={a.hidden ? "1" : "0"} className={`space-y-2 px-3 py-3 ${a.hidden ? "bg-slate-50" : ""}`}>
              <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
                event.preventDefault();
                const name = names[a.id]?.trim();
                if (busy || !name || name === currentName(a)) return;
                if (run(a.id, () => routineActivityActions.rename(access, a.id, name), "เปลี่ยนชื่อกิจกรรมแล้ว")) {
                  setNames((previous) => {
                    const next = { ...previous };
                    delete next[a.id];
                    return next;
                  });
                }
              }}>
                <input
                  data-activity-name
                  aria-label="ชื่อกิจกรรม"
                  value={names[a.id] ?? currentName(a)}
                  onChange={(e) => setNames((n) => ({ ...n, [a.id]: e.target.value }))}
                  className={`${field} min-w-[10rem] flex-1`}
                />
                <button
                  type="submit"
                  data-rename
                  disabled={busy || !names[a.id]?.trim() || names[a.id].trim() === currentName(a)}
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                >
                  บันทึกชื่อ
                </button>
                <span className="text-xs text-slate-500">{KIND_LABEL[a.kind]}</span>
                {a.hidden && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700">ซ่อนอยู่</span>}
              </form>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1" role="group" aria-label="วันที่มีกิจกรรม">
                  {WEEKDAY_LABELS.map((label, d) => {
                    const on = a.weekdays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        data-weekday={d}
                        aria-pressed={on}
                        disabled={busy}
                        onClick={() =>
                          run(a.id, () => routineActivityActions.setWeekdays(access, a.id, on ? a.weekdays.filter((x) => x !== d) : [...a.weekdays, d]), "บันทึกวันที่มีกิจกรรมแล้ว")
                        }
                        className={`min-h-[36px] min-w-[2.5rem] rounded-lg border text-xs font-semibold ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <button type="button" aria-label="เลื่อนขึ้น" data-move-up disabled={busy || i === 0} onClick={() => move(a.id, -1)} className="min-h-[36px] rounded-lg border border-slate-200 px-2 text-sm disabled:opacity-30">
                  ↑
                </button>
                <button type="button" aria-label="เลื่อนลง" data-move-down disabled={busy || i === sorted.length - 1} onClick={() => move(a.id, 1)} className="min-h-[36px] rounded-lg border border-slate-200 px-2 text-sm disabled:opacity-30">
                  ↓
                </button>
                <button
                  type="button"
                  data-toggle-hidden
                  disabled={busy}
                  onClick={() => run(a.id, () => routineActivityActions.setHidden(access, a.id, !a.hidden), a.hidden ? "แสดงกิจกรรมแล้ว" : "ซ่อนกิจกรรมแล้ว (ประวัติยังอยู่)")}
                  className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {a.hidden ? "แสดงอีกครั้ง" : "ซ่อน"}
                </button>
              </div>
              {errors[a.id] && <p role="alert" className="text-xs font-semibold text-rose-700">{errors[a.id]}</p>}
            </li>
          ))}
        </ul>

        <form
          className="mt-4 flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-slate-300 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (run("new", () => routineActivityActions.add(access, { name: newName, kind: newKind }), `เพิ่มกิจกรรม "${newName.trim()}" แล้ว`)) setNewName("");
          }}
        >
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs text-slate-600">
            เพิ่มกิจกรรม เช่น ออมทรัพย์ เวรทำความสะอาด อ่านหนังสือ
            <input data-new-activity-name value={newName} onChange={(e) => setNewName(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            ชนิด
            <select data-new-activity-kind value={newKind} onChange={(e) => setNewKind(e.target.value as ActivityKind)} className={field}>
              <option value="routine">{KIND_LABEL.routine}</option>
              <option value="attendance">{KIND_LABEL.attendance}</option>
              <option value="assembly">{KIND_LABEL.assembly}</option>
            </select>
          </label>
          <button type="submit" data-add-activity disabled={busy || !newName.trim()} className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            เพิ่ม
          </button>
          {errors.new && <p role="alert" className="w-full text-xs font-semibold text-rose-700">{errors.new}</p>}
        </form>
      </div>
    </div>
  );
}
