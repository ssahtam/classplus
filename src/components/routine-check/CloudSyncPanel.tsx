"use client";

// 📌 หน้าที่: แสดงสถานะซิงค์ + ทบทวนข้อขัดกัน + นำข้อมูลเดิมขึ้นคลาวด์ (SYSTEM-13) — Mode A
// - "บันทึกในเครื่องแล้ว" แยกจาก "ซิงค์แล้ว" (ซิงค์แล้ว = server ยืนยันเนื้อหานี้)
// - ข้อขัดกัน: แสดงทั้งสองฉบับ ไม่มีปุ่มที่เลือกไว้ก่อน · ใช้ของคลาวด์แล้วย้อนกลับได้ · ประวัติรวมไม่ได้ = แจ้งและเก็บทั้งสองฉบับ
// - ข้อมูลเดิมในเครื่อง: ดูแผนก่อน (ส่งได้ / เหมือนกัน / ต่างกันต้องทบทวน) เลือกเองทีละรายการ ไม่มีรายการที่ติ๊กไว้ก่อน
import { useState } from "react";
import { formatThaiDate, type CheckDay, type RoutineActivity } from "@/lib/routine-check/domain";
import type { KeptCopy, SyncTarget, TargetState } from "@/lib/routine-check/cloud/engine";
import type { useRoutineCloud } from "./use-routine-cloud";

type Cloud = ReturnType<typeof useRoutineCloud>;

const FAIL_TEXT: Record<string, string> = {
  network: "ส่งขึ้นคลาวด์ไม่สำเร็จ (เครือข่าย) — งานยังอยู่ในเครื่อง จะลองใหม่อัตโนมัติ",
  session: "รอเข้าสู่ระบบบัญชีเดิมก่อนส่ง — งานยังอยู่ในเครื่อง",
  forbidden: "คลาวด์ไม่ยอมรับ: บัญชีนี้ไม่มีสิทธิ์ห้องนี้",
  invalid: "คลาวด์ไม่ยอมรับข้อมูลนี้ (รูปแบบไม่ผ่านการตรวจ) — งานยังอยู่ในเครื่อง",
  history: "ประวัติของสองฉบับรวมกันไม่ได้ — เก็บไว้ทั้งสองฉบับ เลือกใหม่ได้",
  "invalid-cloud": "ข้อมูลจากคลาวด์ผิดรูป จึงไม่นำเข้าเครื่อง",
  storage: "บันทึกสถานะซิงค์ลงเครื่องไม่ได้ — ยังไม่ส่ง งานยังอยู่ในเครื่อง",
};

function label(s: TargetState | { error: string } | null, stopped: string | null) {
  if (!s) return { text: "กำลังตรวจสถานะซิงค์…", tone: "text-slate-500" };
  if ("error" in s) return { text: `อ่านสถานะซิงค์ไม่ได้: ${s.error}`, tone: "text-rose-700" };
  if (s.choice) return { text: "มีรายการเลือกฉบับค้างอยู่", tone: "text-amber-800" };
  if (stopped === "session" && s.status !== "synced" && s.status !== "none") return { text: FAIL_TEXT.session, tone: "text-amber-800" };
  switch (s.status) {
    case "none":
      return { text: "ยังไม่มีบันทึก", tone: "text-slate-500" };
    case "local":
      return { text: "บันทึกในเครื่องแล้ว · ข้อมูลเดิม ยังไม่ส่งขึ้นคลาวด์", tone: "text-slate-700" };
    case "pending":
      return { text: s.resolving ? "บันทึกในเครื่องแล้ว · กำลังส่งฉบับเครื่องที่เลือก" : "บันทึกในเครื่องแล้ว · รอซิงค์", tone: "text-amber-800" };
    case "synced":
      return { text: "ซิงค์แล้ว", tone: "text-emerald-700" };
    case "failed":
      return { text: FAIL_TEXT[s.failure?.reason ?? "network"] ?? "ซิงค์ไม่สำเร็จ", tone: "text-rose-700" };
    case "conflict":
      return { text: "ข้อมูลในเครื่องกับคลาวด์ต่างกัน — รอครูทบทวน", tone: "text-rose-700" };
  }
}

const daySummary = (d: CheckDay | null) =>
  d
    ? `${d.rounds.length} รอบ (ยืนยัน ${d.rounds.filter((r) => r.state === "confirmed").length}) · ผลรายคน ${d.rounds.reduce((n, r) => n + Object.keys(r.marks).length, 0)} · ไม่มีกิจกรรม ${Object.keys(d.dayOff).length}`
    : "ไม่มีฉบับนี้";
const actSummary = (a: RoutineActivity[] | null) => (a ? `${a.length} กิจกรรม: ${a.map((x) => x.names.at(-1)?.name + (x.hidden ? " (ซ่อน)" : "")).join(", ")}` : "ไม่มีฉบับนี้");

/** ความต่างระหว่างสองฉบับ (นับเท่านั้น ไม่แสดงชื่อนักเรียน) */
function dayDiff(a: CheckDay | null, b: CheckDay | null) {
  if (!a || !b) return "";
  const ids = new Set([...a.rounds.map((r) => r.id), ...b.rounds.map((r) => r.id)]);
  let marks = 0;
  for (const id of ids) {
    const ra = a.rounds.find((r) => r.id === id);
    const rb = b.rounds.find((r) => r.id === id);
    const ss = new Set([...Object.keys(ra?.marks ?? {}), ...Object.keys(rb?.marks ?? {})]);
    for (const s of ss) if (JSON.stringify(ra?.marks[s] ?? null) !== JSON.stringify(rb?.marks[s] ?? null)) marks++;
  }
  const offs = new Set([...Object.keys(a.dayOff), ...Object.keys(b.dayOff)]);
  const off = [...offs].filter((k) => JSON.stringify(a.dayOff[k] ?? null) !== JSON.stringify(b.dayOff[k] ?? null)).length;
  const states = [...ids].filter((id) => a.rounds.find((r) => r.id === id)?.state !== b.rounds.find((r) => r.id === id)?.state).length;
  return `ผลรายคนต่าง ${marks} · สถานะรอบต่าง ${states} · ไม่มีกิจกรรมต่าง ${off}`;
}
function actDiff(a: RoutineActivity[] | null, b: RoutineActivity[] | null) {
  if (!a || !b) return "";
  const ids = new Set([...a.map((x) => x.id), ...b.map((x) => x.id)]);
  return `กิจกรรมต่าง ${[...ids].filter((id) => JSON.stringify(a.find((x) => x.id === id) ?? null) !== JSON.stringify(b.find((x) => x.id === id) ?? null)).length}`;
}
const KEPT_LABEL: Record<KeptCopy["label"], string> = { latest: "ฉบับในเครื่องก่อนเปลี่ยน", original: "สำเนาก่อนใช้ฉบับคลาวด์", cloud: "ฉบับคลาวด์" };
const CHOICE_LABEL = { latest: "ฉบับล่าสุดในเครื่อง", original: "สำเนาก่อนใช้ฉบับคลาวด์", cloud: "ฉบับคลาวด์", kept: "สำเนาที่เก็บไว้" } as const;

export function CloudSyncStatus({ cloud }: { cloud: Cloud }) {
  if (!cloud.enabled) return <p className="text-[11px] text-slate-500">เก็บในเบราว์เซอร์เครื่องนี้ของบัญชีนี้ · ยังไม่ซิงค์ขึ้นคลาวด์</p>;
  const v = cloud.view;
  const d = label(v?.day ?? null, v?.stopped ?? null);
  const dayStatus = v?.day && !("error" in v.day) ? v.day.status : "unknown";
  const actStatus = v?.activities && !("error" in v.activities) ? v.activities.status : "unknown";
  return (
    <p className="text-[11px]" data-sync-status-day={dayStatus} data-sync-status-activities={actStatus} data-sync-stopped={v?.stopped ?? ""}>
      <span className={`font-semibold ${d.tone}`}>{d.text}</span>
      {v?.busy && <span className="text-slate-500"> · กำลังซิงค์…</span>}
      {v?.pullError && <span className="text-rose-700"> · โหลดจากคลาวด์ไม่สำเร็จ: {v.pullError}</span>}
      {actStatus === "pending" || actStatus === "failed" ? <span className="text-slate-500"> · กิจกรรม: {label(v?.activities ?? null, v?.stopped ?? null).text}</span> : null}
    </p>
  );
}

export function CloudSyncPanel({ cloud, date, localDay, localActivities }: { cloud: Cloud; date: string; localDay: CheckDay | null; localActivities: RoutineActivity[] | null }) {
  const [plan, setPlan] = useState<null | { items: Array<{ target: SyncTarget; action: "upload" | "same" | "review"; cloudVersion: number }> } | { error: string }>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  if (!cloud.enabled) return null;
  const v = cloud.view;
  const items: Array<{ t: SyncTarget; s: TargetState; title: string; local: string; server: string }> = [];
  if (v?.day && !("error" in v.day) && v.day.conflict) {
    items.push({ t: { kind: "day", date }, s: v.day, title: `ผลเช็ควันที่ ${formatThaiDate(date)}`, local: daySummary(localDay), server: daySummary(v.day.conflict.server as CheckDay | null) });
  }
  if (v?.activities && !("error" in v.activities) && v.activities.conflict) {
    items.push({ t: { kind: "activities" }, s: v.activities, title: "รายการกิจกรรมของห้อง", local: actSummary(localActivities), server: actSummary(v.activities.conflict.server as RoutineActivity[] | null) });
  }
  const undoable = (["day", "activities"] as const).filter((k) => {
    const s = k === "day" ? v?.day : v?.activities;
    return s && !("error" in s) && s.hasBackup && s.status !== "conflict";
  });
  const keyOf = (t: SyncTarget) => (t.kind === "day" ? t.date : "activities");
  const after = (r: { ok: true } | { ok: false; message: string }, ok: string) => setMsg(r.ok ? ok : `ทำไม่สำเร็จ: ${r.message}`);
  const summary = (t: SyncTarget, d: unknown) => (t.kind === "day" ? daySummary(d as CheckDay | null) : actSummary(d as RoutineActivity[] | null));
  const diff = (t: SyncTarget, x: unknown, y: unknown) => (t.kind === "day" ? dayDiff(x as CheckDay | null, y as CheckDay | null) : actDiff(x as RoutineActivity[] | null, y as RoutineActivity[] | null));
  const localOf = (t: SyncTarget) => (t.kind === "day" ? localDay : localActivities);
  /** รายการเลือก/คืนที่ค้าง → ปุ่มทำต่อ (ใช้ข้อมูลที่จดไว้) */
  const resume = (t: SyncTarget, s: TargetState) =>
    s.choice && (
      <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
        {s.recovery === "edited" || s.recovery === "changed" ? (
          <>
            <p role="alert" data-recovery-pending-edited={s.recovery === "edited" ? "" : undefined}>
              {s.recovery === "edited" ? "ฉบับในเครื่องถูกแก้ระหว่างทำรายการ" : "คลาวด์มีฉบับใหม่ระหว่างทำรายการ"} กรุณาทบทวนฉบับล่าสุด
            </p>
            <button
              type="button"
              data-recovery-cancel
              onClick={async () => {
                if (!window.confirm("ยกเลิกรายการที่ค้างและกลับไปทบทวน? ระบบจะเก็บฉบับในเครื่องและสำเนาของรายการเดิมไว้")) return;
                after(await cloud.cancelChoice(t, s.choice!.at, s.seen), "ยกเลิกรายการแล้ว เปิดดูฉบับล่าสุดได้");
              }}
              className="mt-1 min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 font-semibold"
            >
              ยกเลิกรายการและทบทวนใหม่
            </button>
          </>
        ) : (
          <>
            <p>รายการ “ใช้{CHOICE_LABEL[s.choice.which]}” ทำไม่ครบ — กดเพื่อทำต่อ (ใช้ข้อมูลที่จดไว้ ไม่มีอะไรหาย)</p>
            <button
              type="button"
              data-recovery-resume
              onClick={async () => {
                const c = s.choice!;
                const r = c.which === "kept" ? await cloud.restoreKept(t, c.keptId!, s.seen) : await cloud.chooseCopy(t, c.which, s.seen);
                after(r, "ทำรายการต่อจนครบแล้ว");
              }}
              className="mt-1 min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 font-semibold"
            >
              ทำต่อ
            </button>
          </>
        )}
      </div>
    );
  /** หยุดการกู้คืนเพราะแก้ระหว่างทาง → การ์ดสามฉบับ ไม่มีใบที่เลือกไว้ก่อน */
  const threeCards = (t: SyncTarget, s: TargetState) => {
    const docs = { latest: localOf(t), original: s.copies.original, cloud: s.copies.cloud } as const;
    const others = (w: keyof typeof docs) => (Object.keys(docs) as Array<keyof typeof docs>).filter((x) => x !== w);
    return (
      <div className="mt-3 space-y-2" data-recovery-cards>
        <p className="text-xs font-semibold text-slate-700">เลือกฉบับที่ต้องการใช้ — อีกสองฉบับจะถูกเก็บไว้ใน “สำเนาที่เก็บไว้” (ไม่มีฉบับใดถูกลบ)</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(docs) as Array<keyof typeof docs>).map((w) => (
            <div key={w} className="rounded-xl border border-slate-200 p-2 text-xs">
              <p className="font-semibold text-slate-800">
                {CHOICE_LABEL[w]}
                {w === "cloud" && s.copies.cloudVersion ? ` (รุ่น ${s.copies.cloudVersion})` : ""}
              </p>
              <p data-recovery-summary={w} className="tabular-nums text-slate-700">{summary(t, docs[w])}</p>
              {others(w).map((o) => (
                <p key={o} className="tabular-nums text-slate-500">
                  เทียบ{CHOICE_LABEL[o]}: {diff(t, docs[w], docs[o])}
                </p>
              ))}
              <button
                type="button"
                data-recovery-choice={w}
                onClick={async () => {
                  const note = w === "cloud" ? "ไม่ต้องส่งขึ้นคลาวด์" : "จะส่งขึ้นคลาวด์เมื่อคลาวด์ตรวจประวัติผ่าน";
                  if (!window.confirm(`ใช้${CHOICE_LABEL[w]}ในเครื่องนี้ · อีกสองฉบับเก็บไว้ใน “สำเนาที่เก็บไว้” · ${note}`)) return;
                  after(await cloud.chooseCopy(t, w, s.seen), `ใช้${CHOICE_LABEL[w]}แล้ว — อีกสองฉบับเก็บไว้`);
                }}
                className="mt-2 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                ใช้ฉบับนี้
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };
  const keptTargets: Array<{ t: SyncTarget; s: TargetState; title: string }> = [];
  if (v?.day && !("error" in v.day) && (v.day.kept.length || (v.day.choice && !v.day.conflict))) keptTargets.push({ t: { kind: "day", date }, s: v.day, title: "ผลเช็ควันนี้" });
  if (v?.activities && !("error" in v.activities) && (v.activities.kept.length || (v.activities.choice && !v.activities.conflict)))
    keptTargets.push({ t: { kind: "activities" }, s: v.activities, title: "รายการกิจกรรม" });
  return (
    <section data-cloud-panel className="space-y-3">
      {items.map((it) => (
        <div key={keyOf(it.t)} data-sync-conflict={keyOf(it.t)} className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-rose-800">ข้อมูลต่างกัน: {it.title}</h3>
          <p className="mt-1 text-xs text-slate-600">ระบบไม่เลือกให้ — ทั้งสองฉบับยังเก็บไว้จนกว่าครูจะเลือก</p>
          <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-2">
              <dt className="font-semibold text-slate-700">ฉบับในเครื่องนี้</dt>
              <dd data-sync-local-summary className="tabular-nums text-slate-800">{it.local}</dd>
            </div>
            <div className="rounded-xl border border-slate-200 p-2">
              <dt className="font-semibold text-slate-700">ฉบับบนคลาวด์ {it.s.conflict?.serverVersion ? `(รุ่น ${it.s.conflict.serverVersion})` : ""}</dt>
              <dd data-sync-server-summary className="tabular-nums text-slate-800">{it.s.conflict?.server ? it.server : "ยังโหลดฉบับคลาวด์ไม่ได้ — กด “ซิงค์ตอนนี้” เพื่อโหลดใหม่"}</dd>
            </div>
          </dl>
          {it.s.recovery === "edited" && !it.s.choice && (
            <p role="alert" data-sync-recovery-edited className="mt-2 text-xs font-semibold text-amber-900">
              มีการแก้ในเครื่องระหว่างการกู้คืนที่ค้างอยู่ — ระบบหยุดไว้เพื่อไม่ทับงานใหม่ · ฉบับล่าสุดในเครื่อง (ด้านซ้าย) สำเนาก่อนใช้ฉบับคลาวด์ และฉบับคลาวด์ยังเก็บครบ ยังไม่มีอะไรถูกส่ง
            </p>
          )}
          {it.s.recovery === "interrupted" && !it.s.choice && <p className="mt-2 text-xs text-slate-600">ขั้นก่อนหน้าทำไม่ครบ — เลือกอีกครั้งเพื่อทำต่อ (ใช้สำเนาเดิม ไม่มีอะไรหาย)</p>}
          {it.s.failure?.reason === "history" && (
            <p role="alert" data-sync-history-failed className="mt-2 text-xs font-semibold text-rose-800">
              {FAIL_TEXT.history}
            </p>
          )}
          {resume(it.t, it.s)}
          {it.s.recovery === "edited" && !it.s.choice && threeCards(it.t, it.s)}
          {it.s.recovery === "edited" || it.s.choice ? null : it.s.resolving ? (
            <p className="mt-2 text-xs text-slate-600">กำลังส่งฉบับในเครื่อง… (คลาวด์ยังตรวจประวัติการแก้ก่อนรับ)</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" data-sync-keep-local onClick={() => after(cloud.resolve(it.t, "keep-local"), "ส่งฉบับในเครื่องแล้ว — รอคลาวด์ยืนยัน")} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                ใช้ฉบับในเครื่องนี้
              </button>
              <button
                type="button"
                data-sync-use-cloud
                disabled={!it.s.conflict?.server}
                onClick={() => after(cloud.resolve(it.t, "use-server"), "ใช้ฉบับคลาวด์แล้ว — ฉบับเครื่องเดิมสำรองไว้ ย้อนกลับได้")}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                ใช้ฉบับคลาวด์
              </button>
            </div>
          )}
        </div>
      ))}
      {keptTargets.map(({ t, s, title }) => (
        <div key={`kept-${keyOf(t)}`} data-kept-list={keyOf(t)} className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">สำเนาที่เก็บไว้ · {title}</h3>
          <p className="text-slate-500">เก็บไว้จนกว่าครูจะทิ้งเอง (สูงสุด 5 ฉบับ) · คืนสำเนาแล้วฉบับปัจจุบันจะถูกเก็บไว้ก่อน</p>
          {!s.conflict && resume(t, s)}
          <ul className="mt-2 space-y-2">
            {s.kept.map((k) => (
              <li key={k.id} data-kept-item={k.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2">
                <span className="font-semibold text-slate-800">{KEPT_LABEL[k.label]}</span>
                <span className="tabular-nums text-slate-500">{new Date(k.at).toLocaleString("th-TH")}</span>
                <span className="tabular-nums text-slate-700">{summary(t, k.doc)}</span>
                <span className="ml-auto flex gap-2">
                  <button
                    type="button"
                    data-kept-restore={k.id}
                    disabled={!!s.choice || s.recovery === "edited"}
                    onClick={async () => {
                      if (!window.confirm(`คืน “${KEPT_LABEL[k.label]}” มาเป็นฉบับในเครื่อง · ฉบับปัจจุบันจะถูกเก็บไว้ก่อน · จะส่งขึ้นคลาวด์เมื่อคลาวด์ตรวจประวัติผ่าน`)) return;
                      after(await cloud.restoreKept(t, k.id, s.seen), "คืนสำเนาแล้ว — ฉบับก่อนหน้าเก็บไว้ · รอซิงค์");
                    }}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    ใช้สำเนานี้
                  </button>
                  <button
                    type="button"
                    data-kept-discard={k.id}
                    disabled={s.choice?.keptId === k.id}
                    onClick={async () => {
                      if (!window.confirm(`ทิ้ง “${KEPT_LABEL[k.label]}”? ทิ้งแล้วกู้คืนไม่ได้`)) return;
                      if (!window.confirm("ยืนยันอีกครั้ง: ทิ้งสำเนานี้ถาวร")) return;
                      after(await cloud.discardKept(t, k.id), "ทิ้งสำเนาแล้ว");
                    }}
                    className="min-h-[36px] rounded-lg px-3 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    ทิ้งสำเนานี้
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {undoable.map((k) => (
        <p key={k} className="text-xs text-slate-600">
          ใช้ฉบับคลาวด์แทนฉบับเครื่องแล้ว ({k === "day" ? "ผลเช็ควันนี้" : "รายการกิจกรรม"}) ·{" "}
          <button type="button" data-sync-undo={k} onClick={() => after(cloud.undo(k === "day" ? { kind: "day", date } : { kind: "activities" }), "คืนฉบับในเครื่องแล้ว — กลับไปทบทวนอีกครั้ง")} className="font-semibold text-indigo-700 underline">
            ย้อนกลับเป็นฉบับเครื่อง
          </button>
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" data-sync-now onClick={() => cloud.syncNow()} className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50">
          ซิงค์ตอนนี้
        </button>
        <button
          type="button"
          data-sync-upload-open
          onClick={async () => {
            setMsg(null);
            const p = await cloud.uploadPlan();
            setPicked({});
            setPlan(!p ? { error: "ไม่ได้เปิดซิงค์" } : p.ok ? { items: p.items } : { error: p.message });
          }}
          className="min-h-[36px] rounded-lg px-3 font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          นำข้อมูลเดิมในเครื่องขึ้นคลาวด์…
        </button>
        {msg && (
          <span role="status" data-sync-message className="text-slate-700">
            {msg}
          </span>
        )}
      </div>
      {plan && (
        <div data-sync-upload-plan className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          {"error" in plan ? (
            <p role="alert" className="text-rose-700">ดูแผนไม่ได้: {plan.error}</p>
          ) : plan.items.length === 0 ? (
            <p>ไม่มีข้อมูลเดิมที่ยังไม่ได้ส่ง</p>
          ) : (
            <>
              <p className="text-xs text-slate-600">เลือกรายการที่จะส่ง (ไม่มีรายการที่เลือกไว้ก่อน) · ฉบับในเครื่องไม่ถูกลบ</p>
              <ul className="mt-2 space-y-1">
                {plan.items.map((it) => {
                  const k = keyOf(it.target);
                  return (
                    <li key={k}>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" data-sync-upload-item={k} checked={!!picked[k]} onChange={(e) => setPicked((p) => ({ ...p, [k]: e.target.checked }))} />
                        <span className="tabular-nums">{it.target.kind === "day" ? formatThaiDate(it.target.date) : "รายการกิจกรรม"}</span>
                        <span className="text-xs text-slate-500">{it.action === "upload" ? "ยังไม่มีบนคลาวด์ — ส่งได้" : it.action === "same" ? "เหมือนบนคลาวด์ — จะทำเครื่องหมายซิงค์แล้ว" : "ต่างจากคลาวด์ — จะเก็บทั้งสองฉบับให้ทบทวน"}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  data-sync-upload-confirm
                  disabled={!Object.values(picked).some(Boolean)}
                  onClick={async () => {
                    const chosen = plan.items.filter((it) => picked[keyOf(it.target)]).map((it) => it.target);
                    const r = await cloud.applyUpload(chosen);
                    setPlan(null);
                    setMsg(!r ? "ไม่ได้เปิดซิงค์" : r.ok ? `ยืนยันแล้ว — ส่ง ${r.queued} รายการ (ซิงค์แล้วเมื่อคลาวด์ยืนยัน)` : `ทำไม่สำเร็จ: ${r.message}`);
                  }}
                  className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  ยืนยันส่งรายการที่เลือก
                </button>
                <button type="button" onClick={() => setPlan(null)} className="min-h-[40px] rounded-xl px-3 text-sm text-slate-600 hover:bg-slate-100">
                  ปิด
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
