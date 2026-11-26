"use client";

// 📌 หน้าที่: ส่งออก/พิมพ์รายงานบันทึกประจำวัน (SYSTEM-11 / R6)
// - กด "สร้างตัวอย่าง" → ตรวจบัญชี/ห้องใหม่ (listStudents ตัวเดิม → verifyRoomAccess) → อ่านรายงาน+วันจาก store ครั้งเดียว = snapshot
// - ตัวอย่าง / XLSX / DOCX / พิมพ์ ใช้ snapshot เดียวกัน · บริบท (บัญชี/ห้อง/ช่วงวัน) เปลี่ยน → ทิ้ง snapshot ไม่ให้ดาวน์โหลดผิดบริบท
// - ค่าเริ่มต้น = ผลยืนยันแล้ว · ร่างแสดงได้เฉพาะแบบรายวัน พร้อมป้ายและไม่นับรวม · ไม่เขียนผลเช็ค/โปรไฟล์/คีย์เดิม
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { listStudents } from "@/lib/roster";
import { loadCheckDays, loadRoutineActivities, verifyRoomAccess } from "@/lib/account-storage/routine-check-store";
import { loadRoutineReport } from "@/lib/account-storage/routine-report";
import { currentName, formatThaiDate, type RoutineActivity } from "@/lib/routine-check/domain";
import { getUserEnteredSchoolName, getUserEnteredTeacherFullName } from "@/lib/teacher-profile";
import { EXPORT_FORM_LABEL, buildDocModel, exportSnapshotKey, type DocModel, type ExportForm, type ExportSnapshot } from "@/lib/routine-check/export-model";
import { createExportSaver, type ExportFile, type ExportFileKind, type SaveState } from "@/lib/routine-check/export-save";
import { ExportDocument, DOC_CSS, PrintPortal } from "./ExportDocumentView";

interface ExportDialogProps {
  userId: string;
  room: { id: string; roomName: string; subjectName: string };
  range: { from: string; to: string };
  activities: RoutineActivity[];
  /** วันที่มีบันทึกในช่วงนี้ (ตัวเลือกของแบบรายวัน) */
  recordedDates: string[];
  initial: { form: ExportForm; activityId: string | null; date: string | null };
  onClose: () => void;
}

/** optionsKey = บริบท + ตัวเลือกตอนสร้าง — ไม่ตรงกับปัจจุบัน = ใช้ไม่ได้ทันทีในรอบ render เดียวกัน */
type Built = { snapshot: ExportSnapshot; model: DocModel; optionsKey: string };
type Phase = { kind: "idle" } | { kind: "building" } | { kind: "ready"; built: Built } | { kind: "error"; message: string };

function download({ blob, name }: ExportFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportDialog({ userId, room, range, activities, recordedDates, initial, onClose }: ExportDialogProps) {
  const contextKey = `${userId}|${room.id}|${range.from}|${range.to}`;
  const inRange = (d: string | null): d is string => !!d && d >= range.from && d <= range.to;
  const dateOptions = Array.from(new Set([...recordedDates, ...(inRange(initial.date) ? [initial.date] : [])])).sort();
  const [form, setForm] = useState<ExportForm>(initial.form);
  const [activityId, setActivityId] = useState<string>(initial.activityId ?? "");
  const [date, setDate] = useState<string>(inRange(initial.date) ? initial.date : recordedDates.at(-1) ?? "");
  const [includeDrafts, setIncludeDrafts] = useState(false);
  // ค่าหัวเอกสาร: เติมเฉพาะที่ครูกรอก/ยืนยันในโปรไฟล์ · แก้ที่นี่ใช้เฉพาะเอกสารนี้ ไม่บันทึกกลับโปรไฟล์
  const [schoolName, setSchoolName] = useState(() => getUserEnteredSchoolName());
  const [preparer, setPreparer] = useState(() => getUserEnteredTeacherFullName());
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [save, setSave] = useState<SaveState | null>(null);
  const reqRef = useRef(0);

  // บริบทเปลี่ยน (บัญชี/ห้อง/ช่วงวัน) หรือเปลี่ยนตัวเลือก → snapshot เดิมใช้ไม่ได้
  const optionsKey = `${contextKey}|${form}|${activityId}|${date}|${includeDrafts}|${schoolName}|${preparer}`;
  // SYSTEM-11A: ผลสร้างไฟล์ที่ค้างตรวจกับค่า "ปัจจุบัน" ที่ตั้งตอน render (ไม่รอ effect) · unmount = alive false
  const liveRef = useRef({ alive: true, key: optionsKey });
  // ตั้งตอน render โดยตั้งใจ: guard ต้องเห็น key ใหม่ทันที ไม่รอ effect (ผลเก่าที่เสร็จคั่นระหว่าง render กับ effect ต้องถูกทิ้ง)
  // eslint-disable-next-line react-hooks/refs
  liveRef.current.key = optionsKey;
  useEffect(() => {
    const live = liveRef.current;
    live.alive = true;
    return () => {
      live.alive = false;
    };
  }, []);
  // live() อ่านเฉพาะตอนมี await เสร็จ (ใน callback) ไม่ใช่ระหว่าง render
  // eslint-disable-next-line react-hooks/refs -- ref อ่านใน callback หลัง await เท่านั้น
  const [saver] = useState(() =>
    createExportSaver({
      live: () => ({ alive: liveRef.current.alive, key: liveRef.current.key, req: reqRef.current }),
      deliver: download,
      onChange: setSave,
    })
  );
  useEffect(() => {
    reqRef.current++;
    setPhase({ kind: "idle" });
    setSave(null);
  }, [optionsKey]);
  // สถานะไฟล์ของ key อื่น (ผลเก่า) ไม่แสดงแม้ effect ยังไม่ล้าง
  const liveSave = save && save.key === optionsKey ? save : null;
  const fileBusy: ExportFileKind | null = liveSave?.busy ?? null;
  const done = liveSave?.done ?? null;
  const fileError = liveSave?.error ?? null;

  const needsActivity = form === "range";
  const canBuild = phase.kind !== "building" && (form !== "daily" || !!date) && (!needsActivity || !!activityId);

  const build = async () => {
    const req = ++reqRef.current;
    const builtFor = optionsKey;
    setPhase({ kind: "building" });
    setSave(null);
    try {
      const roster = await listStudents(createClient(), [room.id], { expectedUserId: userId });
      if (req !== reqRef.current) return; // บริบท/ตัวเลือกเปลี่ยนระหว่างรอ = ทิ้ง
      if (roster.status !== "ready" && roster.status !== "empty") return setPhase({ kind: "error", message: roster.message || "ตรวจรายชื่อห้องไม่สำเร็จ จึงยังไม่สร้างเอกสาร" });
      const acc = verifyRoomAccess({ userId, roomId: room.id, roster });
      if (!acc.ok) return setPhase({ kind: "error", message: acc.message });
      const report = loadRoutineReport(acc.value, range);
      if (!report.ok) return setPhase({ kind: "error", message: `อ่านรายงานไม่ได้ทั้งชุด: ${report.message}` });
      const days = loadCheckDays(acc.value, range.from, range.to);
      if (!days.ok) return setPhase({ kind: "error", message: `อ่านบันทึกไม่ได้: ${days.message}` });
      const acts = loadRoutineActivities(acc.value);
      if (!acts.ok) return setPhase({ kind: "error", message: acts.message });
      const allowed = new Set(acc.value.studentIds);
      const snapshot: ExportSnapshot = {
        key: exportSnapshotKey({ userId, roomId: room.id, ...range, form, activityId: activityId || null, date: form === "daily" ? date : null, includeDrafts: form === "daily" && includeDrafts }),
        createdAt: new Date().toISOString(),
        form,
        room,
        range,
        date: form === "daily" ? date : null,
        activityId: activityId || null,
        includeDrafts: form === "daily" && includeDrafts,
        header: { schoolName, preparer },
        report: report.value,
        days: days.value,
        activities: acts.value.activities,
        students: roster.data.filter((s) => allowed.has(s.id)).map((s) => ({ id: s.id, number: s.number, name: s.name })),
      };
      const model = buildDocModel(snapshot);
      if (!model.ok) return setPhase({ kind: "error", message: model.message });
      setPhase({ kind: "ready", built: { snapshot, model: model.value, optionsKey: builtFor } });
    } catch {
      if (req === reqRef.current) setPhase({ kind: "error", message: "สร้างเอกสารไม่สำเร็จ — ลองใหม่อีกครั้ง" });
    }
  };

  const built = phase.kind === "ready" && phase.built.optionsKey === optionsKey ? phase.built : null;

  const saveFile = (kind: ExportFileKind) => {
    if (!built) return;
    void saver.save(kind, { model: built.model, key: built.optionsKey });
  };

  const field = "min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900";
  return (
    <div role="dialog" aria-modal="true" aria-label="ส่งออกและพิมพ์" data-export-dialog className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/40 sm:p-4">
      <div className="flex max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden rounded-none border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">ส่งออก / พิมพ์ รายงานบันทึกประจำวัน</h2>
            <p data-export-context className="text-sm text-slate-600">
              ห้อง {room.roomName} · ช่วง {formatThaiDate(range.from)} – {formatThaiDate(range.to)} · ข้อมูลในเครื่องนี้ ยังไม่ซิงค์คลาวด์
            </p>
          </div>
          <button type="button" data-close-export onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">
            ปิด
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 text-xs font-semibold text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1">
              แบบเอกสาร
              <select data-export-form value={form} onChange={(e) => setForm(e.target.value as ExportForm)} className={field}>
                {(Object.keys(EXPORT_FORM_LABEL) as ExportForm[]).map((k) => (
                  <option key={k} value={k}>
                    {EXPORT_FORM_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            {form !== "summary" && (
              <label className="flex flex-col gap-1">
                กิจกรรม
                <select data-export-activity value={activityId} onChange={(e) => setActivityId(e.target.value)} className={field}>
                  {form === "daily" && <option value="">ทุกกิจกรรมของวัน</option>}
                  {form === "range" && <option value="">เลือกกิจกรรม</option>}
                  {activities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {currentName(a)}
                      {a.hidden ? " (ซ่อนอยู่)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {form === "daily" && (
              <label className="flex flex-col gap-1">
                วันที่
                <select data-export-date value={date} onChange={(e) => setDate(e.target.value)} className={field}>
                  {dateOptions.length === 0 && <option value="">ไม่มีวันที่มีบันทึกในช่วงนี้</option>}
                  {dateOptions.map((d) => (
                    <option key={d} value={d}>
                      {formatThaiDate(d)}
                      {!recordedDates.includes(d) ? " (ยังไม่มีผลเช็ค)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {form === "daily" && (
              <label className="flex items-center gap-2 pt-5">
                <input type="checkbox" data-export-drafts checked={includeDrafts} onChange={(e) => setIncludeDrafts(e.target.checked)} />
                แสดงร่างที่ยังไม่ยืนยันด้วย (ติดป้าย ไม่นับรวม)
              </label>
            )}
            <label className="flex flex-col gap-1">
              โรงเรียน (เฉพาะเอกสารนี้)
              <input data-export-school value={schoolName} onChange={(e) => setSchoolName(e.target.value)} placeholder="เว้นว่างได้" className={field} />
            </label>
            <label className="flex flex-col gap-1">
              ผู้จัดทำ (เฉพาะเอกสารนี้)
              <input data-export-preparer value={preparer} onChange={(e) => setPreparer(e.target.value)} placeholder="เว้นว่างได้" className={field} />
            </label>
          </div>
          <p className="text-xs text-slate-500">แบบทั่วไปสำหรับสถานศึกษา ปรับใช้ได้ (ไม่ใช่แบบราชการที่กำหนด) · ค่าที่กรอกที่นี่ไม่ถูกบันทึกลงโปรไฟล์ · ช่องลงชื่อเว้นว่างให้ลงนามเอง</p>
          <button
            type="button"
            data-export-build
            disabled={!canBuild}
            onClick={() => void build()}
            className="min-h-[44px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {phase.kind === "building" ? "กำลังสร้างตัวอย่าง…" : "สร้างตัวอย่าง"}
          </button>

          {phase.kind === "error" && (
            <p role="alert" data-export-error className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
              {phase.message}
            </p>
          )}
          {built && (
            <div className="space-y-3" data-export-ready={built.model.form}>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" data-download-xlsx disabled={!!fileBusy} onClick={() => saveFile("xlsx")} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                  {fileBusy === "xlsx" ? "กำลังสร้าง Excel…" : "ดาวน์โหลด Excel (.xlsx)"}
                </button>
                <button type="button" data-download-docx disabled={!!fileBusy} onClick={() => saveFile("docx")} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                  {fileBusy === "docx" ? "กำลังสร้าง Word…" : "ดาวน์โหลด Word (.docx)"}
                </button>
                <button type="button" data-print-export disabled={!!fileBusy} onClick={() => window.print()} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                  พิมพ์ / บันทึก PDF
                </button>
                <span className="text-xs text-slate-500">ทุกไฟล์ใช้ข้อมูลชุดเดียวกับตัวอย่างนี้ (สร้างเมื่อ {new Date(built.snapshot.createdAt).toLocaleTimeString("th-TH")})</span>
              </div>
              {done && (
                <p role="status" data-export-done className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                  {done}
                </p>
              )}
              {fileError && (
                <p role="alert" data-export-file-error className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
                  {fileError}
                </p>
              )}
              <div data-export-preview className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
                <style>{DOC_CSS}</style>
                <div className={`mx-auto bg-white p-6 shadow-sm ${built.model.orientation === "landscape" ? "max-w-[297mm]" : "max-w-[210mm]"}`}>
                  <ExportDocument model={built.model} />
                </div>
              </div>
              <PrintPortal model={built.model} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
