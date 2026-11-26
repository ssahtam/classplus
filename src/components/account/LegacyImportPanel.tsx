// 📌 หน้าที่: ขั้นตอน "รับข้อมูลเก่าเข้าบัญชีนี้" (SYSTEM-6 / B5A)
// ดูตัวอย่าง → เลือกข้อมูลของห้องที่ตรวจสิทธิ์แล้ว → ยืนยัน → คัดลอกเข้าส่วนของบัญชีนี้ (ต้นฉบับในเครื่องไม่ถูกลบ/แก้)
// - ห้องที่ไม่ใช่ของบัญชี / ชนกับข้อมูลปัจจุบัน / เคยนำเข้าแล้ว → เลือกไม่ได้ (ไม่ทับเงียบ ไม่ซ้ำ)
// - คะแนนเก่าอาจเคยถูกระบบสร้างเอง: แจ้งว่าที่มายังไม่ยืนยัน และการยืนยันไม่ใช่หลักฐานว่าบัญชีนี้เป็นผู้กรอก
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { listStudents } from "@/lib/roster";
import { browserStorage } from "@/lib/account-storage/account-storage";
import {
  LEGACY_SCORE_NOTE,
  applyLegacyImport,
  planLegacyImport,
  scanLegacyTeacherWork,
  type LegacyEntry,
  type LegacyStatus,
  type OwnedRoomRosters,
} from "@/lib/account-storage/legacy-teacher-work";

const STATUS_LABEL: Record<LegacyStatus, string> = {
  importable: "รับเข้าได้",
  "not-owned": "ไม่ใช่ห้องของบัญชีนี้ (รับเข้าไม่ได้)",
  "already-imported": "รับเข้าบัญชีนี้แล้ว",
  conflict: "ชนกับข้อมูลปัจจุบันของบัญชี — ข้าม ไม่เขียนทับ",
  "no-roster-match": "ไม่มีคะแนนของนักเรียนในรายชื่อห้องนี้",
};

interface Props {
  userId: string | null;
  rooms: Array<{ id: string; roomName: string }>;
  onImported?: () => void;
}

export function LegacyImportPanel({ userId, rooms, onImported }: Props) {
  const [legacyCount, setLegacyCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<LegacyEntry[]>([]);
  const [owned, setOwned] = useState<OwnedRoomRosters>(new Map());
  const [rosterErrors, setRosterErrors] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const requestRef = useRef(0);
  const roomIds = useMemo(() => rooms.map((r) => r.id).join(","), [rooms]);
  const roomName = useCallback((id: string) => rooms.find((r) => r.id === id)?.roomName ?? id, [rooms]);

  // มีข้อมูลเก่าหรือไม่ (อ่านอย่างเดียว) · เปลี่ยนบัญชี → ปิดและล้างทุกอย่าง
  useEffect(() => {
    requestRef.current++;
    setOpen(false);
    setEntries([]);
    setSelected(new Set());
    setResult(null);
    setError(null);
    if (!userId) {
      setLegacyCount(0);
      return;
    }
    const scan = scanLegacyTeacherWork(browserStorage());
    setLegacyCount(scan.ok ? scan.value.assignments.length + scan.value.gradebooks.length : 0);
  }, [userId]);

  const openPreview = async () => {
    if (!userId) return;
    const requestId = ++requestRef.current;
    setOpen(true);
    setLoading(true);
    setError(null);
    setResult(null);
    setSelected(new Set());
    const scan = scanLegacyTeacherWork(browserStorage());
    if (!scan.ok) {
      setLoading(false);
      setError(scan.message);
      return;
    }
    // ตรวจรายชื่อห้องของบัญชีนี้ที่มีข้อมูลเก่า (Roster contract ครบทุกหน้า)
    const ownedIds = new Set(roomIds.split(",").filter(Boolean));
    const legacyRooms = new Set([...scan.value.assignments.map((a) => a.classroomId), ...scan.value.gradebooks.map((g) => g.classId)]);
    const targets = [...legacyRooms].filter((id) => ownedIds.has(id));
    const map: OwnedRoomRosters = new Map();
    const failed: string[] = [];
    const client = createClient();
    for (const id of targets) {
      const res = await listStudents(client, [id], { expectedUserId: userId });
      if (requestId !== requestRef.current) return;
      if (res.status === "ready" || res.status === "empty") map.set(id, new Set(res.data.map((s) => s.id)));
      else failed.push(id);
    }
    const plan = planLegacyImport(browserStorage(), userId, map);
    if (requestId !== requestRef.current) return;
    setLoading(false);
    setOwned(map);
    setRosterErrors(failed);
    if (!plan.ok) {
      setError(plan.message);
      return;
    }
    setEntries(plan.value);
  };

  const cancel = () => {
    requestRef.current++;
    setOpen(false);
    setSelected(new Set());
    setEntries([]);
  };

  const confirm = () => {
    if (!userId || selected.size === 0) return;
    const res = applyLegacyImport(browserStorage(), userId, owned, [...selected]);
    if (!res.ok) {
      setError(`รับข้อมูลไม่สำเร็จ: ${res.message}`);
      return;
    }
    const { importedAssignments, importedGradebooks, skipped } = res.value;
    setResult(
      `คัดลอกเข้าบัญชีนี้แล้ว: งานมอบหมาย ${importedAssignments} ชิ้น, สมุดคะแนน ${importedGradebooks.length} ห้อง` +
        (skipped.length ? ` · ข้าม ${skipped.length} รายการ (ชน/ซ้ำ/ไม่ใช่ห้องของบัญชี)` : "") +
        " · ข้อมูลเดิมในเครื่องยังอยู่ครบ"
    );
    setSelected(new Set());
    const replan = planLegacyImport(browserStorage(), userId, owned);
    if (replan.ok) setEntries(replan.value);
    onImported?.();
  };

  if (!userId || legacyCount === 0) return null;

  return (
    <section data-legacy-banner className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          พบข้อมูลงาน/คะแนนเก่าในเครื่องนี้ที่ไม่ทราบว่าเป็นของบัญชีใด ({legacyCount} รายการ) — ยังไม่แสดงในบัญชีนี้
        </p>
        {!open && (
          <button
            type="button"
            data-legacy-open
            onClick={() => void openPreview()}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-100"
          >
            ดูและรับข้อมูลเก่าเข้าบัญชีนี้
          </button>
        )}
      </div>

      {open && (
        <div data-legacy-preview className="mt-3 space-y-3 border-t border-slate-100 pt-3">
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-900">{LEGACY_SCORE_NOTE}</p>
          {loading && <p role="status">กำลังตรวจห้องและรายชื่อของบัญชีนี้…</p>}
          {error && (
            <p role="alert" data-legacy-error className="font-bold text-rose-700">
              {error}
            </p>
          )}
          {rosterErrors.length > 0 && (
            <p role="alert" className="font-semibold text-rose-700">
              ตรวจรายชื่อไม่สำเร็จ {rosterErrors.length} ห้อง — ข้อมูลของห้องเหล่านั้นยังรับเข้าไม่ได้
            </p>
          )}
          {!loading && entries.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {entries.map((e) => {
                const can = e.status === "importable";
                return (
                  <li key={e.key} data-legacy-entry={e.kind} data-legacy-room={e.classId} data-status={e.status} className="flex items-start gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`เลือก ${e.kind === "assignment" ? e.title : "สมุดคะแนน"}`}
                      disabled={!can}
                      checked={selected.has(e.key)}
                      onChange={(ev) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (ev.target.checked) next.add(e.key);
                          else next.delete(e.key);
                          return next;
                        })
                      }
                      className="mt-0.5 h-4 w-4"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-800">
                        {e.kind === "assignment" ? `งานมอบหมาย: ${e.title || "(ไม่มีชื่อ)"}` : "สมุดคะแนน ปพ.5"}
                        <span className="ml-2 font-semibold text-slate-500">ห้อง {can || e.status !== "not-owned" ? roomName(e.classId) : "อื่น"}</span>
                      </p>
                      <p className="tabular-nums text-slate-500">
                        {e.kind === "assignment"
                          ? `การส่งงาน ${e.submissionCount} รายการ`
                          : `คะแนนที่ตรงกับรายชื่อห้อง ${e.matchedScoreCount} ค่า (${e.matchedStudentCount} คน) · ชิ้นงาน ${e.assignments?.length ?? 0} ชิ้น`}
                        {" · "}
                        <span className={can ? "font-bold text-emerald-700" : "text-slate-500"}>{STATUS_LABEL[e.status]}</span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {result && (
            <p role="status" data-legacy-result className="font-bold text-emerald-700">
              {result}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" data-legacy-cancel onClick={cancel} className="rounded-xl px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-100">
              {result ? "ปิด" : "ยกเลิก"}
            </button>
            <button
              type="button"
              data-legacy-confirm
              disabled={selected.size === 0 || loading}
              onClick={confirm}
              className="rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ยืนยันคัดลอก {selected.size} รายการเข้าบัญชีนี้
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
