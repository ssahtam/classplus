"use client";
// 📌 หน้าที่: สรุปสถิติการใช้งานเพื่อการวิจัย (ผู้ดูแลเท่านั้น) — ตัวเลขสำหรับอ้างอิงตอนนำเสนอโครงงาน + ส่งออก CSV
// ข้อมูลจาก RPC research_summary / research_export / research_export_sus (ตรวจสิทธิ์ผู้ดูแลที่ DB: public.app_admins)
// เส้นทางนี้ middleware อนุญาตเฉพาะ ADMIN_EMAILS อยู่แล้ว
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NAV_ITEMS } from "@/lib/navigation/registry";
import { BACKGROUND_FIELDS, RESEARCH_EVENTS, susBand } from "@/lib/research/config";

type Summary = {
  from: string;
  to: string;
  registered_teachers: number;
  consent: { decided: number; active: number; declined: number; withdrawn: number };
  active_teachers: number;
  daily: { day: string; teachers: number; events: number }[];
  features: { event: string; section: string; count: number; teachers: number }[];
  active_minutes: { total: number | null; per_teacher_day: number | null };
  retention_week2: { eligible: number; returned: number };
  sus: { responses: number; mean: number | null; min: number | null; max: number | null };
  background: Record<string, Record<string, number>>;
};

const supabase = createClient();
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const navLabel = (id: string) => NAV_ITEMS.find((n) => n.id === id)?.label ?? (id || "-");
const eventLabel = (e: string) => (RESEARCH_EVENTS as Record<string, string>)[e] ?? e;
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");

function csvDownload(name: string, rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n"); // BOM ให้ Excel อ่านภาษาไทยถูก
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function explain(message: string) {
  if (/admin only/i.test(message)) return "บัญชีนี้ยังไม่มีสิทธิ์ผู้ดูแลในฐานข้อมูล — เพิ่มอีเมลในตาราง public.app_admins ก่อน";
  if (/PGRST202|function .* does not exist|Could not find the function/i.test(message))
    return "ยังไม่ได้ติดตั้งระบบสถิติในฐานข้อมูล (migration 20261122120000_research_stats.sql)";
  return `โหลดไม่สำเร็จ: ${message}`;
}

export default function ResearchAdminPage() {
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(() => iso(new Date()));
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: out, error: err } = await supabase.rpc("research_summary", { p_from: from, p_to: to });
    setLoading(false);
    if (err) {
      setError(explain(`${err.code ?? ""} ${err.message}`));
      setData(null);
      return;
    }
    setData(out as Summary);
  }, [from, to]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const pageViews = useMemo(() => (data?.features ?? []).filter((f) => f.event === "page_view"), [data]);
  const actions = useMemo(() => (data?.features ?? []).filter((f) => f.event !== "page_view"), [data]);
  const maxDaily = Math.max(1, ...(data?.daily ?? []).map((d) => d.teachers));

  const exportEvents = async () => {
    setExporting("events");
    const { data: rows, error: err } = await supabase.rpc("research_export", { p_from: from, p_to: to });
    setExporting(null);
    if (err) return setError(explain(err.message));
    const list = (rows ?? []) as { research_id: string; event: string; props: Record<string, unknown>; occurred_at: string }[];
    csvDownload(`classplus-research-events_${from}_${to}.csv`, [
      ["research_id", "event", "event_th", "section", "section_th", "game", "kind", "count", "sec", "occurred_at"],
      ...list.map((r) => [
        r.research_id,
        r.event,
        eventLabel(r.event),
        String(r.props?.section ?? ""),
        r.props?.section ? navLabel(String(r.props.section)) : "",
        String(r.props?.game ?? ""),
        String(r.props?.kind ?? ""),
        (r.props?.count as number) ?? null,
        (r.props?.sec as number) ?? null,
        r.occurred_at,
      ]),
    ]);
  };

  const exportSus = async () => {
    setExporting("sus");
    const { data: rows, error: err } = await supabase.rpc("research_export_sus");
    setExporting(null);
    if (err) return setError(explain(err.message));
    const list = (rows ?? []) as { research_id: string; answers: number[]; score: number; comment: string | null; created_at: string }[];
    csvDownload("classplus-research-sus.csv", [
      ["research_id", ...Array.from({ length: 10 }, (_, i) => `q${i + 1}`), "sus_score", "comment", "created_at"],
      ...list.map((r) => [r.research_id, ...r.answers, r.score, r.comment, r.created_at]),
    ]);
  };

  const exportSummary = () => {
    if (!data) return;
    const rows: (string | number | null)[][] = [
      ["หัวข้อ", "ค่า"],
      ["ช่วงข้อมูล", `${data.from} ถึง ${data.to}`],
      ["ครูที่สมัครทั้งหมด", data.registered_teachers],
      ["ยินยอมเก็บสถิติ", data.consent.active],
      ["ไม่ยินยอม", data.consent.declined],
      ["ถอนความยินยอม", data.consent.withdrawn],
      ["ครูที่ใช้งานในช่วงนี้ (ยินยอม)", data.active_teachers],
      ["เวลาใช้งานรวม (นาที)", data.active_minutes.total],
      ["เวลาใช้งานเฉลี่ยต่อคนต่อวัน (นาที)", data.active_minutes.per_teacher_day],
      ["กลับมาใช้สัปดาห์ที่ 2 (คน / ผู้ที่ครบ 14 วัน)", `${data.retention_week2.returned} / ${data.retention_week2.eligible}`],
      ["SUS จำนวนผู้ตอบ", data.sus.responses],
      ["SUS เฉลี่ย", data.sus.mean],
      [],
      ["วันที่", "ครูที่ใช้งาน", "เหตุการณ์"],
      ...data.daily.map((d) => [d.day, d.teachers, d.events]),
      [],
      ["เหตุการณ์", "หมวด", "จำนวนครั้ง", "จำนวนครู"],
      ...data.features.map((f) => [eventLabel(f.event), f.section ? navLabel(f.section) : "", f.count, f.teachers]),
    ];
    csvDownload(`classplus-research-summary_${data.from}_${data.to}.csv`, rows);
  };

  const tile = "rounded-[18px] border border-[var(--wc-border)] bg-white p-4";
  const th = "px-3 py-2 text-left text-xs font-semibold text-[var(--wc-text-muted)]";
  const td = "px-3 py-2 text-sm tabular-nums";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6" data-testid="research-admin">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--wc-primary)]">ผู้ดูแลระบบ · งานวิจัย</p>
          <h1 className="text-2xl font-bold text-[var(--wc-text-primary)]">สถิติการใช้งาน Class+</h1>
          <p className="text-sm text-[var(--wc-text-secondary)]">นับเฉพาะครูที่ยินยอม · แสดงเป็นภาพรวม · เวลาไทย</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-xs text-[var(--wc-text-muted)]">
            ตั้งแต่
            <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="min-h-10 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm text-[var(--wc-text-primary)]" />
          </label>
          <label className="flex flex-col text-xs text-[var(--wc-text-muted)]">
            ถึง
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="min-h-10 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm text-[var(--wc-text-primary)]" />
          </label>
          <button type="button" onClick={() => void load()} className="flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3 text-sm font-semibold">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> โหลดใหม่
          </button>
        </div>
      </header>

      {error && (
        <p className="rounded-xl border border-[#F3C9C2] bg-[#FDF1EF] p-4 text-sm text-[#8A2D1F]" role="alert" data-testid="research-admin-error">
          {error}
        </p>
      )}

      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="ตัวเลขหลัก">
            <div className={tile}>
              <p className="text-xs text-[var(--wc-text-muted)]">ครูที่สมัครทั้งหมด</p>
              <p className="text-3xl font-bold tabular-nums">{data.registered_teachers}</p>
            </div>
            <div className={tile}>
              <p className="text-xs text-[var(--wc-text-muted)]">ยินยอมเก็บสถิติ</p>
              <p className="text-3xl font-bold tabular-nums">{data.consent.active}</p>
              <p className="text-xs text-[var(--wc-text-secondary)] tabular-nums">
                {pct(data.consent.active, data.consent.decided)} ของผู้ตอบ · ไม่ยินยอม {data.consent.declined} · ถอน {data.consent.withdrawn}
              </p>
            </div>
            <div className={tile}>
              <p className="text-xs text-[var(--wc-text-muted)]">ใช้งานในช่วงนี้</p>
              <p className="text-3xl font-bold tabular-nums">{data.active_teachers}</p>
              <p className="text-xs text-[var(--wc-text-secondary)] tabular-nums">เฉลี่ย {data.active_minutes.per_teacher_day ?? 0} นาที/คน/วัน</p>
            </div>
            <div className={tile}>
              <p className="text-xs text-[var(--wc-text-muted)]">SUS เฉลี่ย ({data.sus.responses} คน)</p>
              <p className="text-3xl font-bold tabular-nums">{data.sus.mean ?? "–"}</p>
              <p className="text-xs text-[var(--wc-text-secondary)]">{data.sus.mean !== null ? susBand(Number(data.sus.mean)) : "ยังไม่มีผู้ตอบ"}</p>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className={tile}>
              <h2 className="text-base font-semibold">ครูที่ใช้งานรายวัน</h2>
              {data.daily.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--wc-text-secondary)]">ยังไม่มีข้อมูลในช่วงนี้</p>
              ) : (
                <table className="mt-2 w-full">
                  <thead>
                    <tr>
                      <th className={th}>วันที่</th>
                      <th className={th}>ครู</th>
                      <th className={`${th} w-1/2`}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((d) => (
                      <tr key={d.day} className="border-t border-[var(--wc-border)]">
                        <td className={td}>{d.day}</td>
                        <td className={td}>{d.teachers}</td>
                        <td className="px-3 py-2">
                          <div className="h-2.5 rounded-full bg-[var(--wc-primary)]" style={{ width: `${(d.teachers / maxDaily) * 100}%` }} aria-hidden="true" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className={tile}>
              <h2 className="text-base font-semibold">การกลับมาใช้ซ้ำ</h2>
              <p className="mt-2 text-sm text-[var(--wc-text-secondary)]">ครูที่ยินยอมมาแล้ว ≥ 14 วัน และกลับมาใช้ในวันที่ 7–13 หลังยินยอม</p>
              <p className="mt-2 text-3xl font-bold tabular-nums">
                {data.retention_week2.returned} / {data.retention_week2.eligible}{" "}
                <span className="text-base font-semibold text-[var(--wc-text-secondary)]">({pct(data.retention_week2.returned, data.retention_week2.eligible)})</span>
              </p>
              <p className="mt-3 text-sm text-[var(--wc-text-secondary)] tabular-nums">เวลาใช้งานรวม {data.active_minutes.total ?? 0} นาที (นับเฉพาะตอนแท็บเปิดอยู่)</p>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className={tile}>
              <h2 className="text-base font-semibold">หมวดที่เปิดบ่อย</h2>
              {pageViews.length === 0 && <p className="mt-2 text-sm text-[var(--wc-text-secondary)]">ยังไม่มีข้อมูลในช่วงนี้</p>}
              <table className="mt-2 w-full">
                <thead>
                  <tr>
                    <th className={th}>หมวด</th>
                    <th className={th}>ครั้ง</th>
                    <th className={th}>ครู</th>
                  </tr>
                </thead>
                <tbody>
                  {pageViews.slice(0, 15).map((f) => (
                    <tr key={f.section} className="border-t border-[var(--wc-border)]">
                      <td className="px-3 py-2 text-sm">{navLabel(f.section)}</td>
                      <td className={td}>{f.count}</td>
                      <td className={td}>{f.teachers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={tile}>
              <h2 className="text-base font-semibold">การใช้งานหลัก</h2>
              {actions.length === 0 && (
                <p className="mt-2 text-sm text-[var(--wc-text-secondary)]">ยังไม่มีการใช้งานหลักในช่วงนี้ (เช่น บันทึกเช็คชื่อ สร้างแผนการสอน เปิดเกมสด)</p>
              )}
              <table className="mt-2 w-full">
                <thead>
                  <tr>
                    <th className={th}>การใช้งาน</th>
                    <th className={th}>ครั้ง</th>
                    <th className={th}>ครู</th>
                  </tr>
                </thead>
                <tbody>
                  {actions.map((f) => (
                    <tr key={`${f.event}-${f.section}`} className="border-t border-[var(--wc-border)]">
                      <td className="px-3 py-2 text-sm">{eventLabel(f.event)}</td>
                      <td className={td}>{f.count}</td>
                      <td className={td}>{f.teachers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={tile}>
            <h2 className="text-base font-semibold">ข้อมูลพื้นฐานของครูที่ยินยอม (ตอบหรือไม่ก็ได้)</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {BACKGROUND_FIELDS.map((f) => {
                const counts = data.background?.[f.key] ?? {};
                return (
                  <div key={f.key}>
                    <p className="text-xs font-semibold text-[var(--wc-text-muted)]">{f.label}</p>
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {Object.entries(f.options).map(([v, label]) => (
                        <li key={v} className="flex justify-between gap-2 tabular-nums">
                          <span>{label}</span>
                          <span>{counts[v] ?? 0}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="flex flex-wrap gap-2" aria-label="ส่งออก">
            <button type="button" onClick={exportSummary} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white">
              <Download className="h-4 w-4" /> สรุป (CSV)
            </button>
            <button type="button" disabled={exporting !== null} onClick={() => void exportEvents()} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold disabled:opacity-60">
              <Download className="h-4 w-4" /> {exporting === "events" ? "กำลังส่งออก…" : "เหตุการณ์ทั้งหมด (CSV)"}
            </button>
            <button type="button" disabled={exporting !== null} onClick={() => void exportSus()} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold disabled:opacity-60">
              <Download className="h-4 w-4" /> แบบสอบถาม SUS (CSV)
            </button>
          </section>
        </>
      )}
    </div>
  );
}
