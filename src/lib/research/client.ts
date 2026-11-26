"use client";
// 📌 หน้าที่: สถานะความยินยอม + คิวเหตุการณ์ของระบบสถิติวิจัย (ฝั่งเบราว์เซอร์)
// - ไม่ยินยอม/ยังไม่ตัดสินใจ/ตารางยังไม่มี (migration ยังไม่ apply) → ไม่ส่งอะไรเลย
// - เหตุการณ์รวมเป็นชุด ส่งทุก 30 วินาที หรือเมื่อซ่อนแท็บ · เวลาใช้งานนับเฉพาะตอนแท็บแสดงอยู่
import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { CONSENT_VERSION, cleanBackground, cleanResearchProps, type ResearchBackground, type ResearchEvent, type ResearchProps } from "./config";

export type ConsentRow = {
  research_id: string;
  consented: boolean;
  decided_at: string;
  withdrawn_at: string | null;
  background: ResearchBackground;
};
/** unknown = ยังไม่ได้อ่าน · unavailable = ระบบยังไม่เปิด (ไม่มีตาราง/อ่านไม่ได้) · undecided = ยังไม่ตอบ · active = ยินยอม · off = ไม่ยินยอม/ถอนแล้ว */
export type ResearchStatus = "unknown" | "unavailable" | "undecided" | "active" | "off";
export type ResearchState = { status: ResearchStatus; row: ConsentRow | null; userId: string | null };

const SERVER_STATE: ResearchState = { status: "unknown", row: null, userId: null };
let state: ResearchState = SERVER_STATE;
const listeners = new Set<() => void>();
function setState(next: ResearchState) {
  state = next;
  for (const l of listeners) l();
}
export function useResearch(): ResearchState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => SERVER_STATE
  );
}

let client: SupabaseClient | null = null;
const db = () => (client ??= createClient() as unknown as SupabaseClient);

const statusOf = (row: ConsentRow | null): ResearchStatus =>
  !row ? "undecided" : row.consented && !row.withdrawn_at ? "active" : "off";

/** อ่านความยินยอมของบัญชีนี้ (เรียกครั้งเดียวต่อบัญชี) */
export async function initResearch(userId: string | null) {
  if (!userId) return setState({ status: "unavailable", row: null, userId: null });
  if (state.userId === userId && state.status !== "unknown") return;
  stopTracker();
  try {
    const { data, error } = await db()
      .from("research_consent")
      .select("research_id, consented, decided_at, withdrawn_at, background")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return setState({ status: "unavailable", row: null, userId });
    const row = (data as ConsentRow | null) ?? null;
    setState({ status: statusOf(row), row, userId });
    if (statusOf(row) === "active") startTracker();
  } catch {
    setState({ status: "unavailable", row: null, userId });
  }
}

/** บันทึกการตัดสินใจ (ยินยอม/ไม่ยินยอม) และข้อมูลพื้นฐาน (ไม่บังคับ) */
export async function decideConsent(consented: boolean, background: ResearchBackground = {}): Promise<boolean> {
  const userId = state.userId;
  if (!userId) return false;
  const bg = consented ? cleanBackground(background) : {};
  const now = new Date().toISOString();
  const q = state.row
    ? db().from("research_consent").update({ consented, consent_version: CONSENT_VERSION, decided_at: now, withdrawn_at: null, background: bg }).eq("user_id", userId)
    : db().from("research_consent").insert({ user_id: userId, consented, consent_version: CONSENT_VERSION, background: bg });
  const { error } = await q;
  if (error) return false;
  state = { ...state, userId: null, status: "unknown" }; // อ่านใหม่ให้ได้ research_id จาก DB
  await initResearch(userId);
  return true;
}

export async function saveBackground(background: ResearchBackground): Promise<boolean> {
  if (!state.userId || state.status !== "active") return false;
  const bg = cleanBackground(background);
  const { error } = await db().from("research_consent").update({ background: bg }).eq("user_id", state.userId);
  if (error) return false;
  setState({ ...state, row: state.row ? { ...state.row, background: bg } : state.row });
  return true;
}

/** ถอนความยินยอม — deleteData = ลบเหตุการณ์/แบบสอบถามที่เก็บไปแล้วด้วย */
export async function withdrawConsent(deleteData: boolean): Promise<boolean> {
  const userId = state.userId;
  if (!userId) return false;
  await flush();
  const { error } = await db().rpc("research_withdraw", { p_delete_data: deleteData });
  if (error) return false;
  stopTracker(true);
  state = { ...state, userId: null, status: "unknown" };
  await initResearch(userId);
  return true;
}

// ── คิวเหตุการณ์ ─────────────────────────────
type Pending = { research_id: string; event: ResearchEvent; props: ResearchProps; occurred_at: string };
let queue: Pending[] = [];
let timer: number | null = null;
let visibleSince: number | null = null;
let activeMs = 0;
const MAX_QUEUE = 200;
// คิวสำรองในแท็บนี้ (sessionStorage): โหลดหน้าใหม่/ปิดแท็บระหว่างรอส่ง → หน้าถัดไปส่งต่อ (ลบออกหลังเซิร์ฟเวอร์รับแล้วเท่านั้น)
const QUEUE_KEY = "classplus_research_queue_v1";
function persistQueue() {
  try {
    if (queue.length) sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else sessionStorage.removeItem(QUEUE_KEY);
  } catch {
    /* โหมดส่วนตัว/storage เต็ม — ยังส่งจากหน่วยความจำได้ */
  }
}
function restoreQueue(researchId: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(QUEUE_KEY) || "[]") as Pending[];
    const fresh = saved.filter((p) => p.research_id === researchId && Date.now() - new Date(p.occurred_at).getTime() < 20 * 3600_000);
    queue = [...fresh, ...queue].slice(-MAX_QUEUE);
    persistQueue();
  } catch {
    /* ข้อมูลเสีย = ทิ้ง */
  }
}

/** บันทึกเหตุการณ์ (ไม่ทำอะไรถ้ายังไม่ยินยอม) */
export function trackResearch(event: ResearchEvent, props?: ResearchProps) {
  if (state.status !== "active" || !state.row) return;
  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push({ research_id: state.row.research_id, event, props: cleanResearchProps(props), occurred_at: new Date().toISOString() });
  persistQueue();
}

const lastTracked = new Map<string, number>();
/** บันทึกไม่เกิน 1 ครั้งต่อ key ในช่วง windowMs (เช่น เช็คชื่อทีละคน = นับเป็น 1 รอบ) */
export function trackResearchThrottled(event: ResearchEvent, key: string, windowMs: number, props?: ResearchProps) {
  if (state.status !== "active") return;
  const now = Date.now();
  if (now - (lastTracked.get(key) ?? 0) < windowMs) return;
  lastTracked.set(key, now);
  trackResearch(event, props);
}

function takeActiveTime() {
  if (visibleSince !== null) {
    activeMs += Date.now() - visibleSince;
    visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  }
  const sec = Math.min(1800, Math.round(activeMs / 1000));
  activeMs = 0;
  if (sec >= 5) trackResearch("active_time", { sec });
}

let flushing = false;
export async function flush() {
  if (flushing || state.status !== "active") return;
  takeActiveTime();
  if (queue.length === 0) return;
  flushing = true;
  const batch = queue.slice(0, 100);
  try {
    const { error } = await db().from("usage_events").insert(batch);
    if (!error) {
      queue.splice(0, batch.length); // ลบเฉพาะที่เซิร์ฟเวอร์รับแล้ว (ระหว่างรออาจมีเหตุการณ์ใหม่ต่อท้าย)
      persistQueue();
    }
  } catch {
    /* เน็ตหลุด — คงคิวไว้ส่งรอบหน้า */
  } finally {
    flushing = false;
  }
}

function onVisibility() {
  if (document.visibilityState === "hidden") {
    takeActiveTime();
    persistQueue();
    void flush();
  } else if (visibleSince === null) {
    visibleSince = Date.now();
  }
}

function startTracker() {
  if (typeof window === "undefined" || timer !== null) return;
  if (state.row) restoreQueue(state.row.research_id);
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  timer = window.setInterval(() => void flush(), 30_000);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onVisibility);
}

/** clearSaved = ทิ้งคิวสำรองในแท็บด้วย (ใช้ตอนถอนความยินยอม) */
function stopTracker(clearSaved = false) {
  if (typeof window === "undefined") return;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  document.removeEventListener("visibilitychange", onVisibility);
  window.removeEventListener("pagehide", onVisibility);
  queue = [];
  if (clearSaved) persistQueue();
  visibleSince = null;
  activeMs = 0;
}

// ── แบบสอบถาม SUS ─────────────────────────────
export async function hasAnsweredSus(): Promise<boolean | null> {
  if (state.status !== "active") return null;
  const { data, error } = await db().from("survey_responses").select("survey").eq("survey", "sus_v1").limit(1);
  if (error) return null;
  return (data?.length ?? 0) > 0;
}

export async function submitSus(answers: number[], comment: string): Promise<boolean> {
  if (state.status !== "active" || !state.row) return false;
  const { error } = await db()
    .from("survey_responses")
    .insert({ research_id: state.row.research_id, survey: "sus_v1", answers, comment: comment.trim().slice(0, 1000) || null });
  if (error) return false;
  trackResearch("sus_submitted");
  return true;
}
