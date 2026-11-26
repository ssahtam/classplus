"use client";

// 📌 หน้าที่: หน้า "บันทึกประจำวัน" (SYSTEM-9 / R3+R4) — เลือกห้อง+วัน → เช็คกิจกรรม → แก้ข้อยกเว้น → ยืนยัน → เปิดกลับมาแก้ได้
// - ห้องจาก room-context (`?room=`) · วันจาก `?date=` (pushState → Back/Forward ใช้ได้)
// - รายชื่อ: listStudents ของห้องนั้น แล้วส่ง "ผลตัวเดิม" ให้ verifyRoomAccess (ไม่ spread/JSON) · ไม่มีเดโม/ห้องอื่นแทน
// - เก็บผลผ่าน routine-check store ชุดเดียว (เครื่องนี้ ต่อบัญชี) — ไม่เขียนคีย์ global เดิม ไม่ dual-write attendance เดิม
// - ผลที่กลับมาช้าของบัญชี/ห้อง/วันก่อนหน้าถูกทิ้ง · ค่าที่บันทึกไม่ได้เก็บไว้ลองใหม่ ผูกกับบัญชี+ห้อง+วันเดิมเท่านั้น
// - SYSTEM-9A: ค่าค้างแยกตามรอบ (สลับกิจกรรม/รอบได้โดยค่าค้างไม่หาย) · รอบที่มีค่าค้าง: ยืนยัน/เช็คทั้งห้อง/ลบร่าง/คัดลอกไม่ได้
//   จนบันทึกหรือทิ้ง · วาง Excel แจ้งตามผลบันทึกจริง
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { useLocationSearch } from "@/lib/room-context/location-search";
import { describeRoomSelection, thaiToday, writeRoomToUrl } from "@/lib/room-context/active-room";
import {
  loadCheckDays,
  loadDayView,
  loadRoutineActivities,
  routineCheckActions,
  type RoomAccess,
} from "@/lib/account-storage/routine-check-store";
import type { StoreResult } from "@/lib/account-storage/account-storage";
import {
  PERCENT_BASIS_TEXT,
  activitiesForDay,
  findConflicts,
  formatThaiDate,
  type CheckDay,
  type Conflict,
  type MarkInput,
  type RoutineActivity,
} from "@/lib/routine-check/domain";
import { dayActivityResult } from "@/lib/routine-check/report";
import {
  contextKey,
  dailyUrl,
  keepContext,
  mergeRoundChanges,
  pendingCount as countPending,
  pendingFor,
  pendingInContext,
  pendingList,
  readDateParam,
  selectDailyActivity,
  shiftThaiDate,
  withPending,
  withoutPending,
  type PendingMap,
} from "@/lib/routine-check/workspace";
import { RoundPanel, type RosterRow } from "./RoundPanel";
import { PasteDialog } from "./PasteDialog";
import { ActivityManager } from "./ActivityManager";
import { LegacyDayReview } from "./LegacyDayReview";
import { CloudSyncPanel, CloudSyncStatus } from "./CloudSyncPanel";
import { useRoutineCloud } from "./use-routine-cloud";
import { useRefreshOnReturn, useRoomAccess } from "./use-room-access";

type AccessState =
  | { roomKey: string; status: "loading" }
  | { roomKey: string; status: "ready"; access: RoomAccess; students: RosterRow[] }
  | { roomKey: string; status: "unauthenticated" | "forbidden" | "error"; message: string };

type DayData = { day: CheckDay; activities: ReturnType<typeof activitiesForDay>; conflicts: Conflict[]; all: RoutineActivity[]; isDefault: boolean };
type ViewState = { key: string; ok: true; data: DayData } | { key: string; ok: false; message: string };

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";

export function DailyCheckWorkspace() {
  const roomCtx = useActiveRoom();
  const { selection, userId } = roomCtx;
  const search = useLocationSearch();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(thaiToday()), []);
  const dateParam = readDateParam(search);
  const date = dateParam.date ?? today;
  const roomId = selection.status === "selected" ? selection.room.id : null;
  const roomKey = userId && roomId ? `${userId}|${roomId}` : null;
  const key = date ? contextKey(userId, roomId, date) : null;

  // ─── รายชื่อ + สิทธิ์ห้อง (hook กลาง: listStudents ตัวเดิม → verifyRoomAccess, ผลเก่าถูกทิ้ง) ───
  const [rosterReload, setRosterReload] = useState(0);
  const load = useRoomAccess(userId, roomId ? [roomId] : [], rosterReload);
  const accessState = useMemo<AccessState | null>(() => {
    if (!roomKey || !roomId) return null;
    if (!load || load.status === "loading") return { roomKey, status: "loading" };
    const entry = load.rooms[roomId];
    if (!entry) return { roomKey, status: "error", message: "โหลดรายชื่อห้องไม่สำเร็จ" };
    return entry.status === "ready" ? { roomKey, status: "ready", access: entry.access, students: entry.students } : { roomKey, status: entry.status, message: entry.message };
  }, [roomKey, roomId, load]);
  const ready = accessState && accessState.roomKey === roomKey && accessState.status === "ready" ? accessState : null;

  // ห้องที่ตรวจแล้วอยู่ใน URL เสมอ (refresh/แชร์ลิงก์ได้)
  useEffect(() => {
    if (roomId && new URLSearchParams(search).get("room") !== roomId) writeRoomToUrl(roomId);
  }, [roomId, search]);

  // ─── ข้อมูลของวัน ───
  const [view, setView] = useState<ViewState | null>(null);
  const loadView = useCallback(() => {
    if (!ready || !date || !key) return;
    const v = loadDayView(ready.access, date);
    const acts = loadRoutineActivities(ready.access);
    if (!v.ok) return setView({ key, ok: false, message: v.message });
    if (!acts.ok) return setView({ key, ok: false, message: acts.message });
    setView({ key, ok: true, data: { day: v.value.day, activities: v.value.activities, conflicts: v.value.conflicts, all: acts.value.activities, isDefault: acts.value.isDefault } });
  }, [ready, date, key]);
  useEffect(() => loadView(), [loadView]);
  useRefreshOnReturn(loadView);
  // SYSTEM-13: ซิงค์คลาวด์ (ปิดอยู่เว้นแต่ build ชี้ staging) — ข้อมูลจริงยังอยู่ใน store เดิม
  const cloud = useRoutineCloud(ready?.access ?? null, date, loadView);
  const current = view && view.key === key ? view : null;
  const data = current?.ok ? current.data : null;

  // ─── สถานะงาน ───
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingMap, setPendingMap] = useState<PendingMap>({});
  const pendingHere = pendingInContext(pendingMap, key);
  const hasPendingRound = (roundId: string) => !!key && !!pendingFor(pendingMap, key, roundId);
  const [roundSel, setRoundSel] = useState<Record<string, string>>({});
  const [pasteOpen, setPasteOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [offNote, setOffNote] = useState("");

  // เปลี่ยนบัญชี/ห้อง/วัน → ค่าค้างของบริบทเดิมไม่ถูกพาไปบันทึกที่อื่น
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setError(null);
    setPasteOpen(false);
    setPendingMap((m) => {
      const kept = keepContext(m, key);
      if (kept.dropped) setNotice("ผลที่ยังบันทึกไม่ได้ของห้อง/วันก่อนหน้าถูกทิ้ง — ไม่ได้บันทึกไปที่ห้องหรือวันอื่น");
      return kept.map;
    });
  }, [key]);

  // มีค่าที่ยังบันทึกไม่ได้ → เตือนก่อนออกจากหน้า
  const anyPending = Object.keys(pendingMap).length > 0;
  useEffect(() => {
    if (!anyPending) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [anyPending]);

  const guardLeave = () =>
    pendingHere.length === 0 ||
    window.confirm(`มีผลที่ยังบันทึกไม่ได้ ${countPending(pendingHere)} รายการ (${pendingHere.length} รอบ) — ออกจากห้อง/วันนี้แล้วผลนั้นจะถูกทิ้ง ต้องการไปต่อหรือไม่?`);

  const go = (nextRoom: string | null, nextDate: string | null) => {
    if (!guardLeave()) return false;
    window.history.pushState(window.history.state, "", dailyUrl(window.location.href, nextRoom, nextDate));
    return true;
  };

  // ─── กิจกรรมที่เลือก ───
  const visible = data?.activities ?? [];
  const activeEntry = selectDailyActivity(search, visible);
  const requestedActivity = new URLSearchParams(search).get("act");
  const rounds = activeEntry?.rounds ?? [];
  const activeRound = rounds.find((r) => r.id === roundSel[activeEntry?.activity.id ?? ""]) ?? rounds[0] ?? null;

  const run = <T,>(fn: (a: RoomAccess, d: string) => StoreResult<T>, success?: string): T | null => {
    if (!ready || !date) return null;
    setBusy(true);
    const res = fn(ready.access, date);
    setBusy(false);
    if (!res.ok) {
      setError(`บันทึกไม่สำเร็จ: ${res.message}`);
      setNotice(null);
      return null;
    }
    setError(null);
    if (success) setNotice(success);
    loadView();
    cloud.nudge();
    return res.value;
  };

  /** บันทึกผลของรอบเดียว (รวมค่าค้างของรอบนั้น) — คืนผลจริงให้ผู้เรียกตัดสินข้อความ · ค่าค้างของรอบอื่นไม่ถูกแตะ */
  const saveMarks = (roundId: string, changes: Array<{ studentId: string; mark: MarkInput | null }>): { ok: true } | { ok: false; message: string } => {
    if (!ready || !date || !key) return { ok: false, message: "ยังไม่พร้อมบันทึก" };
    const merged = mergeRoundChanges(pendingMap, key, roundId, changes);
    setBusy(true);
    const res = routineCheckActions.setMarks(ready.access, date, roundId, pendingList(merged));
    setBusy(false);
    if (!res.ok) {
      setPendingMap((m) => withPending(m, { key, roundId, changes: merged, message: res.message }));
      setNotice(null);
      return { ok: false, message: res.message };
    }
    setPendingMap((m) => withoutPending(m, key, roundId));
    setError(null);
    loadView();
    cloud.nudge();
    return { ok: true };
  };

  /** การกระทำทั้งรอบ (ยืนยัน/เช็คทั้งห้อง/ลบร่าง/คัดลอก) ต้องไม่ข้ามค่าค้างของรอบนั้น */
  const blockedByPending = (roundId: string) => {
    if (!hasPendingRound(roundId)) return false;
    setError("รอบนี้มีผลที่ยังบันทึกไม่ได้ — กด “ลองบันทึกอีกครั้ง” หรือ “ทิ้งค่าที่ค้าง” ก่อน");
    return true;
  };

  const copyFromPreviousDay = (a: RoutineActivity) => {
    if (!ready || !date) return;
    const range = loadCheckDays(ready.access, shiftThaiDate(date, -14), shiftThaiDate(date, -1));
    if (!range.ok) return setError(`อ่านผลวันก่อนไม่สำเร็จ: ${range.message}`);
    const src = [...range.value].reverse().find((d) => d.rounds.some((r) => r.activityId === a.id && r.state === "confirmed"));
    const round = src?.rounds.filter((r) => r.activityId === a.id && r.state === "confirmed").at(-1);
    if (!src || !round) return setNotice("ไม่พบผลที่ยืนยันแล้วของกิจกรรมนี้ใน 14 วันก่อน");
    run(
      (acc, d) => routineCheckActions.copyAsDraft(acc, { date: src.date, roundId: round.id }, d, a),
      `คัดลอกผลจาก ${formatThaiDate(src.date)} เป็นร่างแล้ว — ตรวจและกดยืนยันใหม่`
    );
  };

  /** เปิดรอบใหม่/คัดลอกรอบแล้ว ให้แสดงรอบที่เพิ่งสร้าง */
  const selectLatestRound = (activityKey: string, result: { day: CheckDay } | null) => {
    const latest = result?.day.rounds.filter((r) => r.activityId === activityKey).at(-1);
    if (latest) setRoundSel((s) => ({ ...s, [activityKey]: latest.id }));
  };

  const rosterNames = useMemo(() => new Map((ready?.students ?? []).map((s) => [s.id, `${s.number}. ${s.name}`])), [ready]);

  // ─── แสดงผล ───
  const roomsForPicker = "rooms" in selection ? selection.rooms : [];
  const state = (() => {
    if (!date || selection.status === "loading") return "loading-rooms";
    if (selection.status !== "selected") return selection.status;
    if (!accessState || accessState.roomKey !== roomKey || accessState.status === "loading") return "loading-roster";
    if (accessState.status !== "ready") return accessState.status === "forbidden" ? "forbidden" : accessState.status;
    if (current && !current.ok) return "day-error";
    if (!data) return "loading-day";
    return accessState.students.length ? "ready" : "empty-roster";
  })();

  const pendingTotal = countPending(pendingHere);
  const roundLabel = (roundId: string) => {
    const r = data?.day.rounds.find((x) => x.id === roundId);
    if (!r) return "รอบที่ไม่พบแล้ว";
    const multi = (data?.day.rounds.filter((x) => x.activityId === r.activityId).length ?? 0) > 1;
    return `${r.activityName}${multi ? ` รอบ ${r.roundNo}` : ""}`;
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 pb-5 pt-16 text-slate-900 sm:px-6 lg:px-8 lg:pt-5" data-daily-check data-daily-state={state}>
      <div className="mx-auto max-w-6xl space-y-4">
        {/* ─── แถวบน: ห้อง + วันที่ไทย + สถานะบันทึก ─── */}
        <header className={`${card} space-y-3 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                <Link href={roomId ? `/dashboard/classroom?room=${roomId}` : "/dashboard/classroom"} className="hover:text-indigo-700">
                  ห้องเรียน
                </Link>{" "}
                / บันทึกประจำวัน
              </p>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">บันทึกประจำวัน</h1>
            </div>
            {data && (
              <div className="flex flex-wrap items-center gap-2">
                {roomId && date && (
                  <Link href={`/dashboard/reports?view=daily-check&room=${roomId}&date=${date}`} data-open-report className="min-h-[40px] rounded-xl px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                    ดูรายงานเดือนนี้
                  </Link>
                )}
                {roomId && date && (
                  <Link href={`/dashboard/reports?view=daily-check&room=${roomId}&date=${date}&export=daily`} data-open-export-day className="min-h-[40px] rounded-xl px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                    ส่งออก / พิมพ์วันนี้
                  </Link>
                )}
                <button type="button" data-open-manager onClick={() => setManagerOpen(true)} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                  จัดการกิจกรรม
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[12rem] flex-col gap-1 text-xs font-semibold text-slate-600">
              ห้อง
              <select
                data-room-select
                value={roomId ?? ""}
                disabled={roomsForPicker.length === 0}
                onChange={(e) => e.target.value && go(e.target.value, dateParam.date)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">เลือกห้อง</option>
                {roomsForPicker.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.roomName}
                    {r.subjectName ? ` · ${r.subjectName}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              <span>วันที่ {date ? `· ${formatThaiDate(date)}` : ""}</span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="วันก่อนหน้า" data-prev-day disabled={!date} onClick={() => date && go(roomId, shiftThaiDate(date, -1))} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm">
                  ‹
                </button>
                <input
                  type="date"
                  data-date-input
                  value={date ?? ""}
                  onChange={(e) => e.target.value && go(roomId, e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums"
                />
                <button type="button" aria-label="วันถัดไป" data-next-day disabled={!date} onClick={() => date && go(roomId, shiftThaiDate(date, 1))} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm">
                  ›
                </button>
                {today && date !== today && (
                  <button type="button" data-today onClick={() => go(roomId, null)} className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                    วันนี้
                  </button>
                )}
              </div>
            </div>
            <div data-save-status className="ml-auto text-right text-xs text-slate-600">
              {pendingTotal > 0 ? (
                <span className="font-semibold text-rose-700">ยังบันทึกไม่ได้ {pendingTotal} รายการ</span>
              ) : activeRound ? (
                <span className="font-semibold">{activeRound.state === "confirmed" ? "ครูยืนยันผลแล้ว" : "ร่างบันทึกในเครื่องแล้ว · ยังไม่ยืนยัน"}</span>
              ) : (
                <span>ยังไม่มีผลของกิจกรรมนี้</span>
              )}
              <CloudSyncStatus cloud={cloud} />
            </div>
          </div>
          {dateParam.invalid && <p role="alert" className="text-xs font-semibold text-amber-800">วันที่ในลิงก์ไม่ถูกต้อง จึงแสดงวันนี้แทน</p>}
        </header>

        {notice && (
          <p role="status" data-notice className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-800">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" data-error className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-800">
            {error}
          </p>
        )}
        {data && date && <CloudSyncPanel cloud={cloud} date={date} localDay={data.day.rounds.length || Object.keys(data.day.dayOff).length ? data.day : null} localActivities={data.isDefault ? null : data.all} />}
        {pendingHere.length > 0 && (
          <div role="alert" data-pending-banner className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            <p>
              <b>ยังบันทึกไม่ได้ {pendingTotal} รายการ</b> — ค่าที่กรอกยังอยู่บนหน้าจอ (แถวสีชมพู) แยกตามรอบด้านล่าง
            </p>
            <ul className="space-y-1">
              {pendingHere.map((p) => (
                <li key={p.roundId} data-pending-round={p.roundId} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {roundLabel(p.roundId)}: {Object.keys(p.changes).length} รายการ · {p.message}
                  </span>
                  <span className="flex gap-2">
                    <button
                      type="button"
                      data-retry-save
                      disabled={busy}
                      onClick={() => saveMarks(p.roundId, []).ok && setNotice(`บันทึกค่าที่ค้างของ ${roundLabel(p.roundId)} แล้ว`)}
                      className="min-h-[40px] rounded-xl bg-rose-700 px-3 text-sm font-semibold text-white hover:bg-rose-800"
                    >
                      ลองบันทึกอีกครั้ง
                    </button>
                    <button
                      type="button"
                      data-discard-pending
                      onClick={() => window.confirm(`ทิ้งค่าที่ยังบันทึกไม่ได้ของ ${roundLabel(p.roundId)}?`) && setPendingMap((m) => withoutPending(m, p.key, p.roundId))}
                      className="min-h-[40px] rounded-xl border border-rose-300 px-3 text-sm text-rose-900"
                    >
                      ทิ้งค่าที่ค้าง
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <StateMessage state={state} selectionMessage={describeRoomSelection(selection)} accessState={accessState} viewError={current && !current.ok ? current.message : null} onRetry={() => (selection.status === "error" ? roomCtx.reload() : setRosterReload((n) => n + 1))} />

        {data && ready && date && (
          <>
            {/* ─── สรุปของวัน (เฉพาะผลที่ยืนยันแล้ว · แยกตามกิจกรรมตรงกับหน้าวันนี้/รายงาน/ส่งออก) ─── */}
            <section data-day-summary className={`${card} space-y-2 p-4`}>
              <h2 className="text-sm font-bold text-slate-900">สรุปวันนี้ · นับเฉพาะผลที่ครูยืนยันแล้ว (คนเดียวกันหลายรอบนับครั้งเดียว)</h2>
              <div className="grid gap-2 text-sm tabular-nums sm:grid-cols-2 lg:grid-cols-3">
                {data.activities.map((e) => {
                  const s = dayActivityResult(data.day, e.activity);
                  return (
                    <div key={s.activityId} data-summary={s.activityId} data-summary-status={s.status} className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="font-semibold">{s.name}</p>
                      {s.status === "day-off" && <p className="text-slate-600">ไม่มีกิจกรรมนี้วันนี้</p>}
                      {s.status === "no-record" && (
                        <p className="text-slate-600">
                          ยังไม่เช็ค (<b data-sum="unchecked">{ready.students.length}</b> คน)
                        </p>
                      )}
                      {s.status === "draft-only" && <p className="text-amber-800">มีแต่ร่าง {s.draftRounds} รอบ — ยังไม่ยืนยัน (ไม่นับ)</p>}
                      {s.status === "confirmed" && s.counts && (
                        <>
                          {s.kind === "routine" ? (
                            <p>
                              ทำ <b data-sum="done">{s.counts.done}</b> · ไม่ได้ทำ <b data-sum="not_done">{s.counts.not_done}</b> · ยกเว้น <b data-sum="exempt">{s.counts.exempt}</b> · ยังไม่เช็ค{" "}
                              <b data-sum="unchecked">{s.counts.unchecked}</b>
                              {s.total !== null && (
                                <>
                                  {" "}
                                  · ทั้งห้อง <b data-sum="total">{s.total}</b>
                                </>
                              )}
                            </p>
                          ) : (
                            <p>
                              มา <b data-sum="present">{s.counts.present}</b> · ขาด <b data-sum="absent">{s.counts.absent}</b> · ลา <b data-sum="leave">{s.counts.leave}</b> · ยกเว้น <b data-sum="exempt">{s.counts.exempt}</b> · ยังไม่เช็ค{" "}
                              <b data-sum="unchecked">{s.counts.unchecked}</b>
                              {s.total !== null && (
                                <>
                                  {" "}
                                  · ทั้งห้อง <b data-sum="total">{s.total}</b>
                                </>
                              )}
                            </p>
                          )}
                          <p className="text-xs text-slate-600">
                            {!s.percent || s.percent.value === null
                              ? "ยังไม่มีผลที่ใช้คิดร้อยละ"
                              : `${s.kind === "routine" ? "ทำ" : "มา"} ${s.percent.value}% (${s.percent.numerator}/${s.percent.denominator})`}
                            {s.draftRounds ? ` · ร่างยังไม่นับ ${s.draftRounds} รอบ` : ""}
                          </p>
                          {s.roster?.note && <p className="text-xs text-amber-800">{s.roster.note}</p>}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">{PERCENT_BASIS_TEXT} · หน้า “วันนี้” และ “รายงาน → บันทึกประจำวัน” อ่านข้อมูลชุดนี้ (ในเครื่องนี้) · ส่งออก Excel/Word/PDF ได้ที่ “ส่งออก / พิมพ์วันนี้”</p>
            </section>

            {/* ─── ข้อขัดกัน (ทบทวน ไม่แก้ผลให้) ─── */}
            {data.conflicts.length > 0 && (
              <section data-conflicts className={`${card} space-y-2 border-amber-200 p-4`}>
                <h2 className="text-sm font-bold text-amber-900">ผลที่ควรทบทวน ({data.conflicts.filter((c) => !c.acknowledged).length} รายการยังไม่ทบทวน)</h2>
                <ul className="space-y-1 text-sm">
                  {data.conflicts.map((c) => (
                    <li key={c.id} data-conflict={c.type} data-acknowledged={c.acknowledged ? "1" : "0"} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 ${c.acknowledged ? "text-slate-500" : "bg-amber-50 text-amber-900"}`}>
                      <span>
                        {rosterNames.get(c.studentId) ?? "นักเรียน"}: {c.message}
                        {c.involvesDraft ? " (มีร่าง)" : ""}
                      </span>
                      {c.acknowledged ? (
                        <span className="text-xs">ทบทวนแล้ว</span>
                      ) : (
                        <button type="button" data-ack-conflict disabled={busy} onClick={() => run((a, d) => routineCheckActions.acknowledge(a, d, c), "บันทึกว่าทบทวนแล้ว (ผลไม่ถูกแก้)")} className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold">
                          ทบทวนแล้ว ผลถูกต้อง
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-slate-500">ระบบไม่แก้ผลให้ — ถ้าผลผิด ให้แก้ในตารางของกิจกรรมนั้น</p>
              </section>
            )}

            {/* ─── แท็บกิจกรรม ─── */}
            <nav aria-label="กิจกรรมของวันนี้" className="flex gap-2 overflow-x-auto pb-1">
              {visible.map((e) => {
                const on = e.activity.id === activeEntry?.activity.id;
                const st =
                  e.status === "day-off" ? "ไม่มีวันนี้" : e.rounds.length === 0 ? "ยังไม่เริ่ม" : e.rounds.every((r) => r.state === "confirmed") ? "ยืนยันแล้ว" : "ร่าง";
                return (
                  <button
                    key={e.activity.id}
                    type="button"
                    data-activity-tab={e.activity.id}
                    aria-current={on ? "true" : undefined}
                    onClick={() => {
                      if (requestedActivity === e.activity.id) return;
                      const href = dailyUrl(window.location.href, roomId, date, e.activity.id);
                      if (requestedActivity === null) window.history.replaceState(window.history.state, "", href);
                      else window.history.pushState(window.history.state, "", href);
                    }}
                    className={`min-h-[44px] shrink-0 rounded-xl border px-3 text-left text-sm ${on ? "border-indigo-600 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700"}`}
                  >
                    <span className="font-semibold">{e.name}</span>
                    <span data-activity-status className="ml-2 text-xs text-slate-500">
                      {st}
                    </span>
                  </button>
                );
              })}
            </nav>
            {visible.length === 0 && <p className={`${card} p-4 text-sm text-slate-600`}>ไม่มีกิจกรรมตามตารางของวันนี้ — เปิดได้ที่ “จัดการกิจกรรม”</p>}
            {requestedActivity && !activeEntry && <p data-activity-unavailable role="status" className={`${card} p-4 text-sm text-slate-700`}>กิจกรรมที่เลือกไม่เปิดให้บันทึกในวันนี้ — เลือกกิจกรรมอื่นหรือดูที่ “จัดการกิจกรรม” ไม่มีการเปลี่ยนกิจกรรมหรือบันทึกผลแทนให้</p>}

            {activeEntry && state === "ready" && (
              <div className="space-y-3">
                {activeEntry.status === "day-off" ? (
                  <div data-day-off className={`${card} flex flex-wrap items-center justify-between gap-2 p-4 text-sm`}>
                    <span>
                      ไม่มีกิจกรรม “{activeEntry.name}” วันนี้{data.day.dayOff[activeEntry.activity.id]?.note ? ` · ${data.day.dayOff[activeEntry.activity.id].note}` : ""} — ไม่มีการบันทึกว่านักเรียนไม่ได้ทำ
                    </span>
                    <button type="button" data-clear-day-off disabled={busy} onClick={() => run((a, d) => routineCheckActions.clearDayOff(a, d, activeEntry.activity.id), "ยกเลิกแล้ว — เช็คกิจกรรมนี้ได้")} className="min-h-[40px] rounded-xl border border-slate-300 px-3 font-semibold">
                      มีกิจกรรมนี้วันนี้
                    </button>
                  </div>
                ) : rounds.length === 0 ? (
                  <div data-no-round className={`${card} space-y-3 p-4`}>
                    <p className="text-sm text-slate-700">
                      ยังไม่ได้เช็ค “{activeEntry.name}” ของวันนี้ — นักเรียน <b data-roster-count>{ready.students.length}</b> คนยังเป็น “ยังไม่เช็ค”
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" data-start-round disabled={busy} onClick={() => run((a, d) => routineCheckActions.startRound(a, d, activeEntry.activity))} className="min-h-[44px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">
                        เริ่มเช็ค
                      </button>
                      <button type="button" data-copy-previous disabled={busy} onClick={() => copyFromPreviousDay(activeEntry.activity)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">
                        คัดลอกผลวันก่อนเป็นร่าง
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
                      <input value={offNote} onChange={(e) => setOffNote(e.target.value)} placeholder="เหตุผล (ไม่บังคับ) เช่น นมไม่มาส่ง" className="min-h-[40px] rounded-xl border border-slate-200 px-3" />
                      <button
                        type="button"
                        data-set-day-off
                        disabled={busy}
                        onClick={() => run((a, d) => routineCheckActions.setDayOff(a, d, activeEntry.activity.id, offNote), "ตั้งเป็นไม่มีกิจกรรมนี้วันนี้แล้ว") && setOffNote("")}
                        className="min-h-[40px] rounded-xl border border-slate-300 px-3 font-semibold text-slate-700"
                      >
                        ไม่มีกิจกรรมนี้วันนี้
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {(rounds.length > 1 || activeRound) && (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        {rounds.length > 1 &&
                          rounds.map((r) => (
                            <button key={r.id} type="button" data-round-tab={r.id} aria-current={r.id === activeRound?.id ? "true" : undefined} onClick={() => setRoundSel((s) => ({ ...s, [activeEntry.activity.id]: r.id }))} className={`min-h-[40px] rounded-lg border px-3 ${r.id === activeRound?.id ? "border-indigo-600 bg-indigo-50" : "border-slate-200 bg-white"}`}>
                              รอบ {r.roundNo}
                            </button>
                          ))}
                        <details className="ml-auto text-sm">
                          <summary data-add-round-menu className="cursor-pointer text-slate-600 hover:text-indigo-700">
                            + เพิ่มรอบ (ไม่บังคับ)
                          </summary>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button type="button" data-add-round disabled={busy} onClick={() => selectLatestRound(activeEntry.activity.id, run((a, d) => routineCheckActions.startRound(a, d, activeEntry.activity), "เพิ่มรอบใหม่แล้ว (ร่าง)"))} className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3">
                              รอบว่าง
                            </button>
                            {activeRound && (
                              <button
                                type="button"
                                data-copy-round
                                disabled={busy || hasPendingRound(activeRound.id)}
                                title={hasPendingRound(activeRound.id) ? "รอบนี้มีผลที่ยังบันทึกไม่ได้" : undefined}
                                onClick={() =>
                                  !blockedByPending(activeRound.id) &&
                                  selectLatestRound(
                                    activeEntry.activity.id,
                                    run((a, d) => routineCheckActions.copyAsDraft(a, { date: d, roundId: activeRound.id }, d, activeEntry.activity), `คัดลอกรอบ ${activeRound.roundNo} เป็นร่างรอบใหม่แล้ว — ต้องยืนยันใหม่`)
                                  )
                                }
                                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3"
                              >
                                คัดลอกจากรอบ {activeRound.roundNo}
                              </button>
                            )}
                          </div>
                        </details>
                      </div>
                    )}
                    {activeRound && (
                      <RoundPanel
                        key={`${key}:${activeRound.id}`}
                        day={data.day}
                        round={activeRound}
                        activity={activeEntry.activity}
                        students={ready.students}
                        pending={key ? pendingFor(pendingMap, key, activeRound.id) : null}
                        userId={ready.access.userId}
                        busy={busy}
                        onSetMarks={(changes) => saveMarks(activeRound.id, changes)}
                        onBulk={(mark) => {
                          if (blockedByPending(activeRound.id)) return;
                          const r = run((a, d) => routineCheckActions.bulkFill(a, d, activeRound.id, mark));
                          if (r) setNotice("ใส่ให้ทุกคนที่ยังไม่เช็คแล้ว (ร่าง) — แก้เฉพาะคนที่ไม่ตรง แล้วกดยืนยัน");
                        }}
                        onConfirm={() => !blockedByPending(activeRound.id) && run((a, d) => routineCheckActions.confirm(a, d, activeRound.id), "ยืนยันผลแล้ว — ยังแก้ไขได้และจะเก็บประวัติ")}
                        onDiscard={() => !blockedByPending(activeRound.id) && window.confirm("ลบร่างรอบนี้?") && run((a, d) => routineCheckActions.discardDraft(a, d, activeRound.id), "ลบร่างแล้ว")}
                        onOpenPaste={() => setPasteOpen(true)}
                      />
                    )}
                  </>
                )}
              </div>
            )}
            {!pendingHere.length && <LegacyDayReview key={key} access={ready.access} date={date} day={data.day} names={rosterNames} onImported={loadView} />}
          </>
        )}
      </div>

      {pasteOpen && activeRound && ready && activeEntry && (
        <PasteDialog
          kind={activeRound.activityKind}
          activityName={activeRound.activityName}
          students={ready.students}
          existing={activeRound.marks}
          busy={busy}
          onClose={() => setPasteOpen(false)}
          onApply={(changes) => {
            const res = saveMarks(activeRound.id, changes);
            if (res.ok) {
              setPasteOpen(false);
              setNotice(`บันทึกข้อมูลที่วาง ${changes.length} คนแล้ว`);
            }
            return res;
          }}
          onRetry={(count) => {
            const res = saveMarks(activeRound.id, []);
            if (res.ok) {
              setPasteOpen(false);
              setNotice(`บันทึกข้อมูลที่วาง ${count} คนแล้ว`);
            }
            return res;
          }}
        />
      )}
      {managerOpen && ready && data && (
        <ActivityManager
          access={ready.access}
          activities={data.all}
          isDefault={data.isDefault}
          onClose={() => setManagerOpen(false)}
          onSaved={(_, message) => {
            setNotice(message);
            loadView();
            cloud.nudge();
          }}
        />
      )}
    </div>
  );
}

function StateMessage({
  state,
  selectionMessage,
  accessState,
  viewError,
  onRetry,
}: {
  state: string;
  selectionMessage: string | null;
  accessState: AccessState | null;
  viewError: string | null;
  onRetry: () => void;
}) {
  const messages: Record<string, string> = {
    "loading-rooms": "กำลังตรวจสอบห้องเรียนของบัญชีนี้…",
    "loading-roster": "กำลังโหลดรายชื่อนักเรียนของห้องนี้…",
    "loading-day": "กำลังเปิดผลของวันนี้…",
    unselected: "เลือกห้องที่ต้องการบันทึก",
    empty: "บัญชีนี้ยังไม่มีห้องเรียน — เพิ่มห้องที่หน้าห้องเรียนก่อน",
    "empty-roster": "ห้องนี้ยังไม่มีนักเรียนในรายชื่อ — เพิ่มนักเรียนที่หน้าห้องเรียนก่อนจึงเช็คได้",
  };
  if (state === "ready") return null;
  const access = accessState && accessState.status !== "ready" && accessState.status !== "loading" ? accessState.message : null;
  const text = viewError ? `เปิดผลของวันนี้ไม่ได้: ${viewError}` : messages[state] ?? access ?? selectionMessage ?? "";
  if (!text) return null;
  const bad = ["error", "forbidden", "unauthenticated", "day-error"].includes(state);
  return (
    <div role={bad ? "alert" : "status"} data-state-message={state} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm ${bad ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-white text-slate-700"}`}>
      <span>{text}</span>
      {state === "unauthenticated" && (
        <Link href="/login?redirectTo=/dashboard/classroom/daily" className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
          เข้าสู่ระบบ
        </Link>
      )}
      {(state === "error" || state === "day-error") && (
        <button type="button" data-retry-load onClick={onRetry} className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white">
          ลองใหม่อีกครั้ง
        </button>
      )}
    </div>
  );
}
