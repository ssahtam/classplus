"use client";

import { useEffect, useState } from "react";
import { browserStorage } from "@/lib/account-storage/account-storage";
import { importLegacyRoutineDays, scanLegacyRoutineData, type LegacyRoutineDay } from "@/lib/account-storage/legacy-routine-checks";
import type { RoomAccess } from "@/lib/account-storage/routine-check-store";
import { DEFAULT_ACTIVITY_SPECS, type CheckDay } from "@/lib/routine-check/domain";
import { markText } from "@/lib/routine-check/workspace";

const presence: Record<string, string> = { present: "มา", absent: "ขาด", leave: "ลา", late: "สาย" };

function ClassroomAttendanceComparison({ access, date, names, day, preview }: {
  access: RoomAccess; date: string; names: ReadonlyMap<string, string>; day: CheckDay; preview: LegacyRoutineDay | null;
}) {
  const [records, setRecords] = useState<Array<{ studentId: string; status: string }> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams({ classId: access.roomId, date });
        const response = await fetch(`/api/classroom/attendance?${query}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (body.success !== true || !Array.isArray(body.data) || !body.data.every((r: Record<string, unknown> | null) =>
          r && r.classId === access.roomId && r.date === date && typeof r.studentId === "string" &&
          typeof r.status === "string" && Object.hasOwn(presence, r.status))) throw new Error();
        if (!controller.signal.aborted) setRecords(body.data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [access.roomId, access.userId, date]);
  if (error) return <p role="alert">อ่านผลเช็คชื่อเดิมไม่ได้ ปิดแล้วเปิดการเปรียบเทียบเพื่อลองอีกครั้ง</p>;
  if (!records) return <p role="status">กำลังอ่านผลเช็คชื่อเดิม…</p>;
  if (!records.length) return <p>ไม่พบผลเช็คชื่อออนไลน์ของห้องนี้ในวันที่เลือก</p>;
  const outside = records.filter(r => !names.has(r.studentId)).length;
  return <div className="space-y-1" data-online-comparison>
    <p className="font-semibold">ผลเช็คชื่อออนไลน์เดิม · สำหรับเปรียบเทียบ</p>
    <ul>{records.filter(r => names.has(r.studentId)).map(r => {
      const lunch = preview?.rows.find(row => row.id === r.studentId)?.lunch;
      const current = day.rounds.filter(round => round.activityId === "default:class" && round.marks[r.studentId]);
      return <li key={r.studentId} className="border-b py-2"><strong>{names.get(r.studentId)}</strong> · เดิม: {presence[r.status]}
        <p>บันทึกประจำวัน: {current.map(round => `รอบ ${round.roundNo} ${markText("attendance", round.marks[r.studentId])} (${round.state === "draft" ? "ร่าง" : "ยืนยันแล้ว"})`).join(" · ") || "ยังไม่มีผลเข้าเรียน"}</p>
        {r.status === "absent" && lunch && <p className="text-amber-800">เดิมเช็คว่าขาด แต่ในเครื่องติ๊กอาหารกลางวันไว้</p>}
      </li>;
    })}</ul>
    {outside > 0 && <p>อีก {outside} รายการอยู่นอกรายชื่อห้องปัจจุบัน</p>}
  </div>;
}

export function LegacyDayReview({ access, date, day, names, onImported }: {
  access: RoomAccess;
  date: string;
  day: CheckDay;
  names: ReadonlyMap<string, string>;
  onImported: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<LegacyRoutineDay | null>(null);
  const [message, setMessage] = useState("");
  const [compareOnline, setCompareOnline] = useState(false);

  function review() {
    const storage = browserStorage();
    const result = storage && scanLegacyRoutineData(storage, access, [date]);
    const day = result?.ok ? result.value[0] : undefined;
    setPreview(day ?? null);
    setMessage(!result ? "เปิดพื้นที่เก็บข้อมูลในเครื่องไม่ได้" : !result.ok ? result.message :
      !day ? "ไม่พบข้อมูลเก่าของห้องนี้สำหรับวันที่เลือกในเบราว์เซอร์นี้" :
      day.status === "already-imported" ? "นำเข้าข้อมูลชุดนี้แล้ว" : day.message ?? "");
  }

  function createDraft() {
    if (!preview || preview.status !== "importable") return;
    const storage = browserStorage();
    const result = storage && importLegacyRoutineDays(storage, access, [date], new Date(), preview);
    if (!result?.ok || !result.value.imported.includes(date)) {
      setPreview(null);
      setMessage(result && !result.ok ? result.message : "สร้างร่างไม่ได้ กรุณาตรวจข้อมูลอีกครั้ง");
      return;
    }
    setPreview(null);
    setMessage("สร้างร่างแล้ว เปิดกิจกรรมเพื่อตรวจรายคนก่อนยืนยัน");
    onImported();
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm" data-legacy-review>
    <button type="button" aria-expanded={open} className="min-h-[44px] font-semibold text-indigo-700" onClick={() => {
      if (!open) review();
      setCompareOnline(false);
      setOpen(!open);
    }}>ตรวจข้อมูลเก่าในเครื่อง</button>
    {open && <div className="space-y-3">
      <p>วันที่ {date} · ข้อมูลเดิมไม่ได้ระบุบัญชีครู และบางช่องระบบเดิมอาจติ๊กไว้เอง</p>
      {preview && preview.rows.length > 0 && <>
        <ul className="divide-y divide-slate-200" aria-label="ข้อมูลเดิมรายคน">{preview.rows.map((r) => {
          const details = [
            r.attendance && `เข้าเรียน: ${r.attendance.late ? "สาย" : presence[r.attendance.status]}`,
            r.attendance?.note && `หมายเหตุ: ${r.attendance.note}`,
            r.milk && `ดื่มนม: ${r.milk.status === "done" ? "ติ๊กไว้" : "ไม่ได้ติ๊ก"}`,
            r.teeth && `แปรงฟัน: ${r.teeth.status === "done" ? "ติ๊กไว้" : "ไม่ได้ติ๊ก"}`,
            r.lunch !== undefined && `กินข้าว: ${r.lunch ? "ติ๊กไว้" : "ไม่ได้ติ๊ก"}`,
            r.assembly && `เข้าแถว: ${presence[r.assembly] ?? "ตรวจในห้องเรียนเดิม"}`,
          ].filter(Boolean);
          const current = day.rounds.filter(round => DEFAULT_ACTIVITY_SPECS.some(a => a.id === round.activityId) && round.marks[r.id]).map(round =>
            `${round.activityName} รอบ ${round.roundNo}: ${markText(round.activityKind, round.marks[r.id])} (${round.state === "draft" ? "ร่าง" : "ยืนยันแล้ว"})`);
          return <li key={r.id} className="space-y-1 py-2"><strong>{names.get(r.id) ?? r.id}</strong>
            <p>ข้อมูลเดิม · {details.join(" · ")}</p>
            <p>บันทึกประจำวัน · {current.join(" · ") || "ยังไม่มีผลรายคนในกิจกรรมเหล่านี้"}</p>
            {r.attendance?.status === "absent" && r.lunch && <p className="font-medium text-amber-800">ควรตรวจอีกครั้ง · เดิมระบุว่าขาด แต่ติ๊กอาหารกลางวันไว้</p>}
          </li>;
        })}</ul>
        <p>อาหารกลางวัน เข้าแถว และเวลาเก่าดูได้ในห้องเรียนเดิม หากต้องการบันทึกกิจกรรมเหล่านี้ ให้ครูระบุผลเอง</p>
      </>}
      {!!preview?.outsideRoster && <p>มีข้อมูลเก่าของนักเรียนอีก {preview.outsideRoster} คนที่อยู่นอกรายชื่อปัจจุบัน ต้นฉบับยังอยู่ในเครื่อง</p>}
      {!!preview?.skippedActivities.length && <p>ข้ามกิจกรรมที่มีบันทึกแล้วหรืองดในวันนี้ · {preview.skippedActivities.join(" · ")}</p>}
      {preview?.status === "importable" && <>
        <p>ร่างที่จะเพิ่ม · เข้าเรียน {preview.counts.attendance} คน · ดื่มนม {preview.counts.milk} คน · แปรงฟัน {preview.counts.teeth} คน</p>
        <button type="button" onClick={createDraft} className="min-h-[44px] rounded-xl bg-indigo-700 px-4 font-semibold text-white">สร้างร่างจากข้อมูลที่ตรวจแล้ว</button>
      </>}
      {message && <p role="status">{message}</p>}
      <button type="button" onClick={review} className="min-h-[44px] px-3 text-indigo-700">ตรวจอีกครั้ง</button>
      <button type="button" aria-expanded={compareOnline} onClick={() => setCompareOnline(!compareOnline)} className="min-h-[44px] px-3 text-indigo-700">
        {compareOnline ? "ปิดการเปรียบเทียบ" : "เทียบกับเช็คชื่อออนไลน์เดิม"}
      </button>
      {compareOnline && <ClassroomAttendanceComparison access={access} date={date} names={names} day={day} preview={preview} />}
    </div>}
  </section>;
}
