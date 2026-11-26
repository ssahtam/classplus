"use client";

// 📌 หน้าที่: รายงานบันทึกประจำวัน (SYSTEM-10 / R5) — อ่าน routine-check store ในเครื่อง ผ่าน RoomAccess จาก listStudents ตัวเดิม
// - URL: ?view=daily-check&room=&month=YYYY-MM | from=&to= | date= (เปิดเดือนของวันนั้นและไฮไลต์) &act=<กิจกรรม>&all=1
// - ยอดจาก buildRoutineReport (summarizePresence/summarizeRoutine เดิม) · ยืนยันเป็นหลัก ร่างแยก · หน่วยรวม = คน-วัน
// - วันใดอ่านไม่ได้ = error ทั้งรายงาน · ไม่ใช้ข้อมูลระบบเดิม
// - SYSTEM-11: ปุ่ม "ส่งออก / พิมพ์" → ExportDialog (snapshot ใหม่ตอนสร้าง) · ?export=daily|range|summary เปิดหน้าต่างให้ทันที
import Link from "next/link";
import { useMemo, useState } from "react";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { useLocationSearch } from "@/lib/room-context/location-search";
import { describeRoomSelection, thaiToday } from "@/lib/room-context/active-room";
import { loadRoutineActivities } from "@/lib/account-storage/routine-check-store";
import { loadRoutineReport } from "@/lib/account-storage/routine-report";
import { PERCENT_BASIS_TEXT, currentName, formatThaiDate, isThaiDate } from "@/lib/routine-check/domain";
import { DAY_STATUS_LABEL, reportRangeFromSearch, type ActivityTotals, type DayActivityResult } from "@/lib/routine-check/report";
import { DAILY_PATH } from "@/lib/routine-check/workspace";
import { useRefreshOnReturn, useRoomAccess } from "./use-room-access";
import { useRoutineCloudPull } from "./use-routine-cloud";
import { ExportDialog } from "./ExportDialog";
import type { ExportForm } from "@/lib/routine-check/export-model";

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const CELL: Record<string, string> = {
  present: "ม",
  absent: "ข",
  leave: "ล",
  exempt: "ย",
  unchecked: "–",
  done: "✓",
  not_done: "✗",
  "not-in-roster": "·",
  "unknown-roster": "?",
};
const PRESENCE_LABELS: Array<[string, string]> = [
  ["present", "มา"],
  ["absent", "ขาด"],
  ["leave", "ลา"],
  ["exempt", "ยกเว้น"],
  ["unchecked", "ยังไม่เช็ค"],
];
const ROUTINE_LABELS: Array<[string, string]> = [
  ["done", "ทำ"],
  ["not_done", "ไม่ได้ทำ"],
  ["exempt", "ยกเว้น"],
  ["unchecked", "ยังไม่เช็ค"],
];
const labelsOf = (kind: string) => (kind === "routine" ? ROUTINE_LABELS : PRESENCE_LABELS);

function pushParams(update: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(update)) {
    if (v === null || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  url.searchParams.set("view", "daily-check");
  window.history.pushState(window.history.state, "", url.toString());
}

function cellText(r: DayActivityResult): string {
  if (r.status !== "confirmed" || !r.counts) return DAY_STATUS_LABEL[r.status];
  const main = r.kind === "routine" ? `ทำ ${r.counts.done ?? 0}` : `มา ${r.counts.present ?? 0}`;
  return `${main}/${r.total ?? "?"}${r.draftRounds ? ` · ร่าง ${r.draftRounds}` : ""}`;
}

export function DailyCheckReport() {
  const roomCtx = useActiveRoom();
  const { selection, userId } = roomCtx;
  const search = useLocationSearch();
  const params = new URLSearchParams(search);
  const today = useMemo(() => thaiToday(), []);
  const roomId = selection.status === "selected" ? selection.room.id : null;
  const range = reportRangeFromSearch(search, today);
  const act = params.get("act");
  const showAll = params.get("all") === "1";
  const highlight = isThaiDate(params.get("date")) ? params.get("date") : null;

  const load = useRoomAccess(userId, roomId ? [roomId] : []);
  const [tick, setTick] = useState(0);
  useRefreshOnReturn(() => setTick((t) => t + 1));
  const entry = load?.status === "done" && roomId ? load.rooms[roomId] : null;
  // SYSTEM-13: เปิดซิงค์อยู่ → ดึงฉบับคลาวด์ของช่วงนี้เข้า store เดิมก่อนอ่าน (รายงาน/ส่งออกอ่านชุดเดียวกับหน้าบันทึก)
  const cloudPull = useRoutineCloudPull(entry?.status === "ready" ? entry.access : null, range.ok ? range.value.from : null, range.ok ? range.value.to : null, () => setTick((t) => t + 1));

  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const exportParam = params.get("export");
  const [exportOpen, setExportOpen] = useState<ExportForm | null>(exportParam === "daily" || exportParam === "range" || exportParam === "summary" ? exportParam : null);

  const data = useMemo(() => {
    if (!entry || entry.status !== "ready" || !range.ok) return null;
    void tick; // อ่าน storage ใหม่เมื่อกลับมาที่หน้า
    const acts = loadRoutineActivities(entry.access);
    const report = loadRoutineReport(entry.access, range.value, act ? { activityIds: [act] } : {});
    return { acts: acts.ok ? acts.value.activities : [], report };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, range.ok && range.value.from, range.ok && range.value.to, act, tick]);

  const names = useMemo(() => new Map((entry?.status === "ready" ? entry.students : []).map((s) => [s.id, s])), [entry]);
  const rooms = "rooms" in selection ? selection.rooms : [];

  const state = (() => {
    if (selection.status === "loading") return "loading-rooms";
    if (selection.status !== "selected") return selection.status;
    if (!range.ok) return "bad-range";
    if (!entry) return "loading-roster";
    if (entry.status !== "ready") return entry.status;
    if (!data) return "loading-report";
    return data.report.ok ? "ready" : "report-error";
  })();
  const report = data?.report.ok ? data.report.value : null;
  const dates = report ? (showAll ? report.dates : report.recordedDates) : [];
  const single = report && act ? report.activities.find((a) => a.activityId === act) ?? null : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-5 text-slate-900 sm:px-6 lg:px-8" data-daily-report data-report-state={state}>
      <div className="mx-auto max-w-6xl space-y-4">
        {cloudPull.error && (
          <p role="alert" data-report-cloud-error className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            โหลดฉบับคลาวด์ไม่สำเร็จ ({cloudPull.error}) — รายงานนี้แสดงข้อมูลในเครื่องนี้เท่านั้น
          </p>
        )}
        <header className={`${card} space-y-3 p-4`}>
          <div>
            <h1 className="text-xl font-bold tracking-tight">รายงานบันทึกประจำวัน</h1>
            <p className="text-xs text-slate-600">
              ข้อมูลในเครื่องนี้ · ยังไม่ซิงค์คลาวด์ · นับเฉพาะผลที่ครูยืนยันแล้ว · รวมหลายวันใช้หน่วย “คน-วัน” (ไม่ใช่จำนวนนักเรียนไม่ซ้ำ) · วันที่ไม่มีบันทึกไม่นับเป็นขาด และไม่ถือว่าทุกวันจันทร์–ศุกร์เป็นวันเรียน
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3 text-xs font-semibold text-slate-600">
            <label className="flex min-w-[11rem] flex-col gap-1">
              ห้อง
              <select data-report-room value={roomId ?? ""} disabled={!rooms.length} onChange={(e) => e.target.value && pushParams({ room: e.target.value })} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900">
                <option value="">เลือกห้อง</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.roomName}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              เดือน
              <input
                type="month"
                data-report-month
                value={range.ok && range.value.month ? range.value.month : ""}
                onChange={(e) => e.target.value && pushParams({ month: e.target.value, from: null, to: null, date: null })}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums"
              />
            </label>
            <details className="flex flex-col gap-1">
              <summary className="cursor-pointer py-3 text-indigo-700">ช่วงวันเอง</summary>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input type="date" data-report-from value={fromInput} onChange={(e) => setFromInput(e.target.value)} className="min-h-[40px] rounded-xl border border-slate-200 px-2 text-sm" />
                <span>ถึง</span>
                <input type="date" data-report-to value={toInput} onChange={(e) => setToInput(e.target.value)} className="min-h-[40px] rounded-xl border border-slate-200 px-2 text-sm" />
                <button type="button" data-report-apply-range disabled={!fromInput || !toInput} onClick={() => pushParams({ from: fromInput, to: toInput, month: null, date: null })} className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm disabled:opacity-50">
                  ใช้ช่วงนี้
                </button>
              </div>
            </details>
            <label className="flex min-w-[11rem] flex-col gap-1">
              กิจกรรม
              <select data-report-activity value={act ?? ""} onChange={(e) => pushParams({ act: e.target.value || null })} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900">
                <option value="">ทุกกิจกรรม</option>
                {(data?.acts ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {currentName(a)}
                    {a.hidden ? " (ซ่อนอยู่)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 py-3">
              <input type="checkbox" data-report-show-all checked={showAll} onChange={(e) => pushParams({ all: e.target.checked ? "1" : null })} />
              แสดงวันที่ไม่มีบันทึกด้วย
            </label>
          </div>
          {range.ok && (
            <p className="text-sm font-semibold text-slate-800" data-report-period>
              ช่วง {formatThaiDate(range.value.from)} – {formatThaiDate(range.value.to)}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-open-export
              disabled={state !== "ready"}
              onClick={() => setExportOpen(act ? "range" : "summary")}
              className="min-h-[44px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              ส่งออก / พิมพ์
            </button>
            <p className="text-xs text-slate-500">Excel (.xlsx) · Word (.docx) · พิมพ์ / บันทึก PDF จากข้อมูลชุดนี้ — ปุ่มส่งออกของข้อมูลระบบเดิมอยู่เฉพาะในแท็บระบบเดิม</p>
          </div>
        </header>

        {state !== "ready" && (
          <p
            role={["error", "forbidden", "unauthenticated", "report-error", "bad-range"].includes(state) ? "alert" : "status"}
            data-report-message={state}
            className={`rounded-2xl border px-4 py-3 text-sm ${["error", "forbidden", "unauthenticated", "report-error", "bad-range"].includes(state) ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-white text-slate-700"}`}
          >
            {state === "report-error" && data && !data.report.ok
              ? `อ่านรายงานไม่ได้ทั้งชุด (ไม่แสดงยอดบางส่วน): ${data.report.message}`
              : state === "bad-range" && !range.ok
                ? range.message
                : entry && entry.status !== "ready"
                  ? entry.message
                  : describeRoomSelection(selection) ?? "กำลังอ่านรายงานในเครื่องนี้…"}
          </p>
        )}

        {report && (
          <>
            <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" aria-label="สรุปช่วงนี้">
              {report.activities.map((t) => (
                <TotalsCard key={t.activityId} t={t} />
              ))}
            </section>

            <section className={`${card} overflow-hidden`} aria-label="รายวัน">
              <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold">
                รายวัน {showAll ? "(ทุกวันในช่วง)" : `(เฉพาะวันที่มีบันทึก ${report.recordedDates.length} วัน)`}
              </h2>
              <div className="overflow-x-auto">
                <table data-report-daily className="w-full min-w-[36rem] text-sm tabular-nums">
                  <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">วันที่</th>
                      {single ? (
                        <>
                          <th className="px-3 py-2 text-left">สถานะ</th>
                          {labelsOf(single.kind).map(([k, l]) => (
                            <th key={k} className="px-3 py-2 text-right">
                              {l}
                            </th>
                          ))}
                          <th className="px-3 py-2 text-right">ทั้งห้อง</th>
                          <th className="px-3 py-2 text-left">หมายเหตุ</th>
                        </>
                      ) : (
                        report.activities.map((t) => (
                          <th key={t.activityId} className="px-3 py-2 text-left">
                            {t.name}
                          </th>
                        ))
                      )}
                      <th className="px-3 py-2 text-left">แก้ไข</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dates.map((d) => (
                      <tr key={d} data-report-row={d} data-highlight={d === highlight ? "1" : undefined} className={`border-t border-slate-100 ${d === highlight ? "bg-indigo-50/70" : "even:bg-slate-50/40"}`}>
                        <td className="whitespace-nowrap px-3 py-2">{formatThaiDate(d)}</td>
                        {single ? (
                          (() => {
                            const r = report.daily[single.activityId][d];
                            return (
                              <>
                                <td className="px-3 py-2" data-cell-status={r.status}>
                                  {DAY_STATUS_LABEL[r.status]}
                                  {r.status === "confirmed" && r.draftRounds ? ` · ร่าง ${r.draftRounds} รอบ (ไม่นับ)` : ""}
                                </td>
                                {labelsOf(single.kind).map(([k]) => (
                                  <td key={k} className="px-3 py-2 text-right" data-cell={k}>
                                    {r.counts ? r.counts[k] ?? 0 : ""}
                                  </td>
                                ))}
                                <td className="px-3 py-2 text-right">{r.status === "confirmed" ? r.total ?? "ไม่ทราบ" : ""}</td>
                                <td className="px-3 py-2 text-xs text-amber-800">
                                  {r.name !== single.name ? `ชื่อในวันนั้น: ${r.name} · ` : ""}
                                  {r.roster?.note ?? ""}
                                </td>
                              </>
                            );
                          })()
                        ) : (
                          report.activities.map((t) => {
                            const r = report.daily[t.activityId][d];
                            return (
                              <td key={t.activityId} className="px-3 py-2" data-cell-activity={t.activityId} data-cell-status={r.status}>
                                {cellText(r)}
                              </td>
                            );
                          })
                        )}
                        <td className="px-3 py-2">
                          <Link href={`${DAILY_PATH}?room=${roomId}&date=${d}`} data-edit-day={d} className="text-xs font-semibold text-indigo-700 hover:underline">
                            เปิด/แก้วันนี้
                          </Link>
                        </td>
                      </tr>
                    ))}
                    {dates.length === 0 && (
                      <tr>
                        <td colSpan={20} className="px-3 py-6 text-center text-slate-600">
                          ยังไม่มีบันทึกในช่วงนี้
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {single && (
              <section className={`${card} overflow-hidden`} aria-label="รายนักเรียน">
                <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold">รายนักเรียน · {single.name} (หน่วย: วัน ที่ยืนยันแล้ว)</h2>
                <div className="overflow-x-auto">
                  <table data-report-students className="w-full min-w-[36rem] text-sm tabular-nums">
                    <thead className="bg-slate-50 text-xs text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">นักเรียน</th>
                        {labelsOf(single.kind).map(([k, l]) => (
                          <th key={k} className="px-3 py-2 text-right">
                            {l}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-right">ไม่อยู่ในรายชื่อวันนั้น</th>
                        {report.dates
                          .filter((d) => report.daily[single.activityId][d].status === "confirmed")
                          .map((d) => (
                            <th key={d} className="px-2 py-2 text-center">
                              {Number(d.slice(8))}
                            </th>
                          ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[...(report.students[single.activityId] ?? [])]
                        .sort((a, b) => (names.get(a.studentId)?.number ?? 9999) - (names.get(b.studentId)?.number ?? 9999))
                        .map((s) => {
                          const who = names.get(s.studentId);
                          return (
                            <tr key={s.studentId} data-report-student={s.studentId} className="border-t border-slate-100 even:bg-slate-50/40">
                              <td className="px-3 py-2">{who ? `${who.number}. ${who.name}` : "นักเรียนที่ไม่อยู่ในรายชื่อห้องตอนนี้"}</td>
                              {labelsOf(single.kind).map(([k]) => (
                                <td key={k} className="px-3 py-2 text-right" data-student-count={k}>
                                  {s.byStatus[k] ?? 0}
                                </td>
                              ))}
                              <td className="px-3 py-2 text-right">{s.notInRosterDays}</td>
                              {report.dates
                                .filter((d) => report.daily[single.activityId][d].status === "confirmed")
                                .map((d) => (
                                  <td key={d} className="px-2 py-2 text-center" data-student-cell={d}>
                                    {CELL[s.cells[d]] ?? ""}
                                  </td>
                                ))}
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
                <p className="px-4 py-2 text-xs text-slate-500">
                  {single.kind === "routine" ? "✓ ทำ · ✗ ไม่ได้ทำ" : "ม มา · ข ขาด · ล ลา"} · ย ยกเว้น · – ยังไม่เช็ค · · ไม่อยู่ในรายชื่อของวันนั้น · ? รายชื่อวันนั้นไม่ทราบ
                </p>
              </section>
            )}
          </>
        )}
      </div>
      {exportOpen && report && userId && roomId && selection.status === "selected" && range.ok && (
        <ExportDialog
          key={`${userId}|${roomId}|${range.value.from}|${range.value.to}`}
          userId={userId}
          room={{ id: roomId, roomName: selection.room.roomName, subjectName: selection.room.subjectName }}
          range={{ from: range.value.from, to: range.value.to }}
          activities={(data?.acts ?? []).filter((a) => report.activities.some((t) => t.activityId === a.id))}
          recordedDates={report.dates.filter((d) => report.activities.some((t) => (report.daily[t.activityId][d]?.confirmedRounds ?? 0) + (report.daily[t.activityId][d]?.draftRounds ?? 0) > 0))}
          initial={{ form: exportOpen, activityId: act ?? null, date: highlight }}
          onClose={() => setExportOpen(null)}
        />
      )}
    </div>
  );
}

function TotalsCard({ t }: { t: ActivityTotals }) {
  const labels = labelsOf(t.kind);
  const main = t.kind === "routine" ? "ทำ" : "มา";
  return (
    <div data-report-total={t.activityId} className={`${card} space-y-1 p-4 text-sm`}>
      <p className="font-bold text-slate-900">
        {t.name}
        {t.historicNames.length > 0 && <span className="ml-1 text-xs font-normal text-slate-500">(ชื่อเดิมในช่วงนี้: {t.historicNames.join(", ")})</span>}
      </p>
      <p className="text-xs text-slate-600 tabular-nums">
        ยืนยันแล้ว <b data-days="confirmed">{t.days.confirmed}</b> วัน · มีแต่ร่าง <b data-days="draft-only">{t.days["draft-only"]}</b> วัน · ไม่มีกิจกรรม <b data-days="day-off">{t.days["day-off"]}</b> วัน · ไม่มีบันทึก{" "}
        <b data-days="no-record">{t.days["no-record"]}</b> วัน
      </p>
      <p className="tabular-nums">
        {labels.map(([k, l], i) => (
          <span key={k}>
            {i > 0 ? " · " : ""}
            {l} <b data-person-days={k}>{t.personDays[k] ?? 0}</b>
          </span>
        ))}{" "}
        <span className="text-xs text-slate-500">คน-วัน</span>
      </p>
      <p className="text-xs text-slate-700" data-report-percent>
        {t.percent.value === null ? "ยังไม่มีผลที่ใช้คิดร้อยละ" : `${main} ${t.percent.value}% (${t.percent.numerator}/${t.percent.denominator} คน-วัน)`}
      </p>
      <p className="text-[11px] text-slate-500">{PERCENT_BASIS_TEXT}</p>
      {t.rosterUnknownDays > 0 && <p className="text-xs text-amber-800">มี {t.rosterUnknownDays} วันที่ไม่ทราบรายชื่อของวันนั้น — ไม่มียอดทั้งห้องของวันนั้น</p>}
      {t.rosterNoteDays > 0 && <p className="text-xs text-amber-800">มี {t.rosterNoteDays} วันที่รายชื่อมีหมายเหตุ (ตรวจคนละวัน/มีผลนอกรายชื่อ)</p>}
    </div>
  );
}
