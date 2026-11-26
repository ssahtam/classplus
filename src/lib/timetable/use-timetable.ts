"use client";
// 📌 หน้าที่: โหลด/บันทึกตารางสอน+ภาระงานของบัญชี (Supabase teacher_timetables) — บันทึกอัตโนมัติหลังแก้ ~0.8 วินาที
// - version กันสองเครื่องเขียนทับกัน: ถ้าอีกเครื่องบันทึกก่อน → สถานะ "conflict" ให้ครูเลือกใช้ฉบับไหน
// - ตารางยังไม่ติดตั้งในฐานข้อมูล (migration ยังไม่ลง) → บันทึกในเครื่องนี้แทน (source = "local") หน้าใช้งานได้ทันที
import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { normalizeTimetable, type TimetableDoc } from "./model";

export type TimetableSource = "cloud" | "local";
export type SaveState = "idle" | "saving" | "saved" | "error" | "conflict";
export interface TimetableState {
  status: "loading" | "ready" | "signed-out" | "error";
  source: TimetableSource;
  doc: TimetableDoc | null;
  save: SaveState;
  message: string | null;
}

let client: SupabaseClient | null = null;
const db = () => (client ??= createClient() as unknown as SupabaseClient);
const localKey = (uid: string) => `classplus:timetable:${uid}`;
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "PGRST205" || e.code === "42P01" || /schema cache|does not exist|unknown table/i.test(e.message ?? ""));

function readLocal(uid: string): TimetableDoc | null {
  try {
    const raw = localStorage.getItem(localKey(uid));
    return raw ? normalizeTimetable(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function writeLocal(uid: string, doc: TimetableDoc) {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

/** อ่านอย่างเดียว (หน้าวันนี้): คืน null ถ้ายังไม่มีตาราง/อ่านไม่ได้ */
export async function fetchTimetable(uid: string): Promise<TimetableDoc | null> {
  const { data, error } = await db().from("teacher_timetables").select("doc").eq("owner_id", uid).maybeSingle();
  if (error) return isMissingTable(error) ? readLocal(uid) : null;
  return data ? normalizeTimetable((data as { doc: unknown }).doc) : readLocal(uid);
}

export function useTimetable(userId: string | null) {
  const [state, setState] = useState<TimetableState>({ status: "loading", source: "cloud", doc: null, save: "idle", message: null });
  const version = useRef<number | null>(null); // null = ยังไม่มีแถวในฐานข้อมูล
  const pending = useRef<TimetableDoc | null>(null);
  const timer = useRef<number | null>(null);
  const sourceRef = useRef<TimetableSource>("cloud");

  useEffect(() => {
    if (!userId) {
      const t = window.setTimeout(() => setState({ status: "signed-out", source: "cloud", doc: null, save: "idle", message: null }), 0);
      return () => window.clearTimeout(t);
    }
    let alive = true;
    void (async () => {
      const { data, error } = await db().from("teacher_timetables").select("doc, version").eq("owner_id", userId).maybeSingle();
      if (!alive) return;
      if (error) {
        if (isMissingTable(error)) {
          sourceRef.current = "local";
          setState({ status: "ready", source: "local", doc: readLocal(userId) ?? normalizeTimetable(null), save: "idle", message: null });
        } else {
          setState({ status: "error", source: "cloud", doc: null, save: "idle", message: error.message });
        }
        return;
      }
      sourceRef.current = "cloud";
      const row = data as { doc: unknown; version: number } | null;
      version.current = row?.version ?? null;
      setState({ status: "ready", source: "cloud", doc: normalizeTimetable(row?.doc ?? readLocal(userId)), save: "idle", message: null });
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  const persist = useCallback(
    async (doc: TimetableDoc, force = false) => {
      if (!userId) return;
      if (sourceRef.current === "local") {
        setState((s) => ({ ...s, save: writeLocal(userId, doc) ? "saved" : "error" }));
        return;
      }
      setState((s) => ({ ...s, save: "saving" }));
      if (force) {
        const { data } = await db().from("teacher_timetables").select("version").eq("owner_id", userId).maybeSingle();
        version.current = (data as { version: number } | null)?.version ?? null;
      }
      if (version.current === null) {
        const { data, error } = await db().from("teacher_timetables").insert({ owner_id: userId, doc }).select("version").single();
        if (error) {
          // อีกเครื่องสร้างแถวไปก่อน → ถือเป็นการชนกัน
          setState((s) => ({ ...s, save: error.code === "23505" ? "conflict" : "error", message: error.message }));
          return;
        }
        version.current = (data as { version: number }).version;
      } else {
        const next = version.current + 1;
        const { data, error } = await db()
          .from("teacher_timetables")
          .update({ doc, version: next, updated_at: new Date().toISOString() })
          .eq("owner_id", userId)
          .eq("version", version.current)
          .select("version");
        if (error) {
          setState((s) => ({ ...s, save: "error", message: error.message }));
          return;
        }
        if (!data || data.length === 0) {
          setState((s) => ({ ...s, save: "conflict", message: null }));
          return;
        }
        version.current = next;
      }
      writeLocal(userId, doc); // สำรองในเครื่อง
      setState((s) => ({ ...s, save: "saved", message: null }));
    },
    [userId]
  );

  /** แก้เอกสาร แล้วบันทึกอัตโนมัติ */
  const update = useCallback(
    (fn: (d: TimetableDoc) => TimetableDoc) => {
      setState((s) => {
        if (!s.doc) return s;
        const doc = fn(s.doc);
        pending.current = doc;
        return { ...s, doc, save: s.save === "conflict" ? "conflict" : "idle" };
      });
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        // ล้างทั้งตัวจับเวลาและงานค้าง: ตอนออกจากหน้าจะได้ไม่บันทึกฉบับเก่าซ้ำทับของใหม่
        timer.current = null;
        const doc = pending.current;
        pending.current = null;
        if (doc) void persist(doc);
      }, 800);
    },
    [persist]
  );

  /** ชนกับอีกเครื่อง: ใช้ฉบับในเครื่องนี้ทับ */
  const keepMine = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    const doc = pending.current ?? state.doc;
    pending.current = null;
    if (doc) void persist(doc, true);
  }, [persist, state.doc]);

  /** ชนกับอีกเครื่อง: โหลดฉบับล่าสุดจากบัญชี (ทิ้งที่แก้ในเครื่องนี้) */
  const reloadLatest = useCallback(async () => {
    if (!userId) return;
    const { data } = await db().from("teacher_timetables").select("doc, version").eq("owner_id", userId).maybeSingle();
    const row = data as { doc: unknown; version: number } | null;
    version.current = row?.version ?? null;
    pending.current = null;
    setState((s) => ({ ...s, doc: normalizeTimetable(row?.doc), save: "idle", message: null }));
  }, [userId]);

  // ออกจากหน้าก่อนครบเวลาหน่วง → บันทึกที่ค้างทันที (ไม่ให้งานที่เพิ่งแก้หาย)
  const persistRef = useRef(persist);
  useEffect(() => {
    persistRef.current = persist;
  }, [persist]);
  useEffect(
    () => () => {
      // timer ยังไม่ทำงาน = มีงานแก้ที่ยังไม่ได้บันทึกจริง ๆ
      if (timer.current) {
        window.clearTimeout(timer.current);
        timer.current = null;
        const doc = pending.current;
        pending.current = null;
        if (doc) void persistRef.current(doc);
      }
    },
    []
  );

  return { ...state, update, keepMine, reloadLatest };
}
