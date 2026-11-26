"use client";

// 📌 หน้าที่: ต่อ DailyCheckWorkspace/รายงาน/วันนี้ กับคลาวด์ (SYSTEM-13) — ปิดอยู่เว้นแต่ build ตั้งให้ชี้ staging
// - engine หนึ่งตัวต่อบัญชี (สลับบัญชี = dispose ตัวเดิม: คำตอบที่ค้างไม่บันทึกความล้มเหลวลงบริบทใหม่)
// - ส่งหลังบันทึกในเครื่องสำเร็จ (หน่วง 0.8 วิ) / กลับมาออนไลน์ / กลับมาที่แท็บ / session บัญชีเดิมกลับมา
// - ล้มเหลวแบบลองใหม่ได้ → รอแบบ backoff (5 วิ → 5 นาที) ไม่วนเร็ว · ไม่มีคีย์ลับ: public key + session ผู้ใช้เท่านั้น
// - สถานะที่แสดงผูก key บัญชี|ห้อง|วัน — ผลของบริบทเก่าไม่ถูกแสดง
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { browserStorage } from "@/lib/account-storage/account-storage";
import type { RoomAccess } from "@/lib/account-storage/routine-check-store";
import { routineCloudConfig } from "@/lib/routine-check/cloud/config";
import { createRoutineCloudAdapter } from "@/lib/routine-check/cloud/adapter";
import { createRoutineSyncEngine, type RoutineSyncEngine, type SeenCopies, type SyncTarget, type TargetState } from "@/lib/routine-check/cloud/engine";
import { browserLock } from "@/lib/routine-check/cloud/lock";

let current: RoutineSyncEngine | null = null;
/** engine ของบัญชีที่ใช้งานอยู่ — บัญชีอื่น = dispose ตัวเดิมแล้วสร้างใหม่ */
export function routineSyncEngineFor(userId: string): RoutineSyncEngine | null {
  if (!routineCloudConfig().enabled) return null;
  if (current && current.accountId === userId && !current.disposed) return current;
  current?.dispose();
  const client = createClient();
  current = createRoutineSyncEngine(userId, {
    storage: browserStorage(),
    adapter: createRoutineCloudAdapter(client),
    verifySession: async () => {
      try {
        const { data } = await client.auth.getUser(); // ตรวจกับ server ทุกครั้ง (ไม่เชื่อ session ที่จำไว้)
        return data.user?.id ?? null;
      } catch {
        return null;
      }
    },
    withLock: browserLock(),
    newId: () => crypto.randomUUID(),
  });
  return current;
}

export type CloudView = {
  key: string;
  day: TargetState | { error: string } | null;
  activities: TargetState | { error: string } | null;
  stopped: null | "session" | "busy" | "disposed" | "storage";
  pullError: string | null;
  busy: boolean;
};

export function useRoutineCloud(access: RoomAccess | null, date: string | null, onLocalChanged: () => void) {
  const enabled = routineCloudConfig().enabled;
  const key = access && date ? `${access.userId}|${access.roomId}|${date}` : null;
  const keyRef = useRef(key);
  const changedRef = useRef(onLocalChanged);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    keyRef.current = key;
    changedRef.current = onLocalChanged;
  });
  const [view, setView] = useState<CloudView | null>(null);
  const backoff = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const read = useCallback(
    (extra: Partial<CloudView> = {}) => {
      if (!access || !date || !key) return;
      const eng = routineSyncEngineFor(access.userId);
      if (!eng || keyRef.current !== key) return;
      setView((v) => ({
        key,
        day: eng.stateOf(access, { kind: "day", date }),
        activities: eng.stateOf(access, { kind: "activities" }),
        stopped: v?.key === key ? v.stopped : null,
        pullError: v?.key === key ? v.pullError : null,
        busy: false,
        ...extra,
      }));
    },
    [access, date, key]
  );

  const flush = useCallback(async () => {
    if (!access || !date || !key) return;
    const eng = routineSyncEngineFor(access.userId);
    if (!eng) return;
    if (timer.current) clearTimeout(timer.current);
    if (keyRef.current === key) setView((v) => (v && v.key === key ? { ...v, busy: true } : v));
    const r = await eng.flush(access);
    if (keyRef.current !== key) return;
    read({ stopped: r.stopped });
    // ล้มเหลวแบบลองใหม่ได้ → ตั้งเวลาครั้งเดียว (backoff) — session หมด = รอเหตุการณ์ auth ไม่ตั้งเวลา
    const day = eng.stateOf(access, { kind: "day", date });
    const acts = eng.stateOf(access, { kind: "activities" });
    const retry = [day, acts].some((s) => !("error" in s) && s.status === "failed" && s.failure?.retryable && s.failure.reason !== "session");
    if (retry && r.stopped !== "session") {
      backoff.current = Math.min(backoff.current ? backoff.current * 3 : 5_000, 300_000);
      timer.current = setTimeout(() => void flushRef.current(), backoff.current);
    } else backoff.current = 0;
  }, [access, date, key, read]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // เปิดวัน/ห้อง: ลงทะเบียน → ดึงฉบับคลาวด์ของวันนั้น (+กิจกรรม) → ส่งงานค้าง
  useEffect(() => {
    if (!enabled || !access || !date || !key) return;
    const eng = routineSyncEngineFor(access.userId);
    if (!eng) return;
    let alive = true;
    (async () => {
      const e = eng.enroll(access);
      if (!e.ok) return alive && keyRef.current === key && read({ stopped: "storage", pullError: e.message });
      read({ busy: true });
      const p = await eng.pull(access, date, date);
      if (!alive || keyRef.current !== key) return;
      if (p.ok && p.written.length) changedRef.current();
      read({ pullError: p.ok ? null : p.reason === "disposed" ? null : p.message, stopped: !p.ok && p.reason === "session" ? "session" : null });
      await flush();
    })();
    return () => {
      alive = false;
    };
  }, [enabled, access, date, key, read, flush]);

  // ออนไลน์/กลับมาที่แท็บ/แท็บอื่นแก้/บัญชีเดิมเข้าสู่ระบบใหม่ → ส่งอีกครั้ง
  useEffect(() => {
    if (!enabled || !access) return;
    const run = () => void flush();
    const onVisible = () => document.visibilityState === "visible" && run();
    const onStorage = () => read();
    window.addEventListener("online", run);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    const { data: sub } = createClient().auth.onAuthStateChange((_evt, session) => {
      if (session?.user?.id === access.userId) run();
    });
    return () => {
      window.removeEventListener("online", run);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      sub.subscription.unsubscribe();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, access, flush, read]);

  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** เรียกหลังบันทึกในเครื่องสำเร็จทุกครั้ง */
  const nudge = useCallback(() => {
    if (!enabled) return;
    read();
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), 800);
  }, [enabled, read, flush]);

  const act = useCallback(
    (fn: (eng: RoutineSyncEngine, a: RoomAccess) => { ok: true } | { ok: false; message: string }) => {
      if (!access) return { ok: false as const, message: "ยังไม่พร้อม" };
      const eng = routineSyncEngineFor(access.userId);
      if (!eng) return { ok: false as const, message: "ไม่ได้เปิดซิงค์" };
      const r = fn(eng, access);
      changedRef.current();
      read();
      if (r.ok) void flush();
      return r;
    },
    [access, read, flush]
  );

  const actAsync = useCallback(
    async (fn: (eng: RoutineSyncEngine, a: RoomAccess) => Promise<{ ok: true } | { ok: false; message: string; code?: string }>, flushAfter = true) => {
      if (!access || !key) return { ok: false as const, message: "ยังไม่พร้อม" };
      const startKey = key;
      if (keyRef.current !== startKey) return { ok: false as const, message: "บัญชี/ห้อง/วันเปลี่ยนแล้ว — ทบทวนใหม่" };
      const eng = routineSyncEngineFor(access.userId);
      if (!eng) return { ok: false as const, message: "ไม่ได้เปิดซิงค์" };
      const r = await fn(eng, access);
      if (keyRef.current !== startKey) return { ok: false as const, message: "บัญชี/ห้อง/วันเปลี่ยนแล้ว — ทบทวนใหม่" };
      changedRef.current();
      read();
      if (r.ok && flushAfter) void flush();
      return r;
    },
    [access, key, read, flush]
  );

  const shown = view && view.key === key ? view : null;
  return {
    enabled,
    view: shown,
    nudge,
    syncNow: () => void flush(),
    resolve: (t: SyncTarget, choice: "keep-local" | "use-server") => act((e, a) => e.resolve(a, t, choice)),
    undo: (t: SyncTarget) => act((e, a) => e.undoUseServer(a, t)),
    /** 13B: เลือกฉบับ / คืน / ทิ้งสำเนา — ส่ง hash ของฉบับที่ครูเห็น · บริบทหน้าเปลี่ยนระหว่างนั้น = ไม่ทำ */
    chooseCopy: (t: SyncTarget, which: "latest" | "original" | "cloud", seen: SeenCopies) => actAsync((e, a) => e.chooseCopy(a, t, which, seen)),
    restoreKept: (t: SyncTarget, id: string, seen: SeenCopies) => actAsync((e, a) => e.restoreKept(a, t, id, seen)),
    cancelChoice: (t: SyncTarget, at: string, seen: SeenCopies) => actAsync((e, a) => e.cancelChoice(a, t, at, seen), false),
    discardKept: (t: SyncTarget, id: string) => actAsync((e, a) => e.discardKept(a, t, id)),
    uploadPlan: async () => (access ? routineSyncEngineFor(access.userId)?.uploadPlan(access) ?? null : null),
    applyUpload: async (chosen: SyncTarget[]) => {
      if (!access) return null;
      const eng = routineSyncEngineFor(access.userId);
      const r = (await eng?.applyUploadChoice(access, chosen)) ?? null;
      changedRef.current();
      read();
      void flush();
      return r;
    },
  };
}

/** รายงาน/วันนี้: ดึงฉบับคลาวด์ของช่วงวันเข้าเครื่องก่อนอ่าน (ไม่ส่งข้อมูลขึ้น) */
export function useRoutineCloudPull(access: RoomAccess | null, from: string | null, to: string | null, onWritten: () => void) {
  const cb = useRef(onWritten);
  useEffect(() => {
    cb.current = onWritten;
  });
  const [state, setState] = useState<{ key: string; error: string | null } | null>(null);
  const key = access && from && to ? `${access.userId}|${access.roomId}|${from}|${to}` : null;
  useEffect(() => {
    if (!access || !from || !to || !key || !routineCloudConfig().enabled) return;
    const eng = routineSyncEngineFor(access.userId);
    if (!eng) return;
    let alive = true;
    void eng.pull(access, from, to).then((p) => {
      if (!alive) return;
      if (p.ok && p.written.length) cb.current();
      setState({ key, error: p.ok || p.reason === "disposed" ? null : p.message });
    });
    return () => {
      alive = false;
    };
  }, [access, from, to, key]);
  return { enabled: routineCloudConfig().enabled, error: state && state.key === key ? state.error : null };
}

/** วันนี้: ดึงฉบับคลาวด์ของวันนั้นของทุกห้องที่ตรวจสิทธิ์แล้ว (ทีละห้อง ไม่ส่งข้อมูลขึ้น) */
export function useRoutineCloudPullRooms(accesses: RoomAccess[], date: string | null, onWritten: () => void) {
  const cb = useRef(onWritten);
  useEffect(() => {
    cb.current = onWritten;
  });
  const key = date ? accesses.map((a) => `${a.userId}|${a.roomId}`).join(",") + `|${date}` : "";
  const list = useRef(accesses);
  useEffect(() => {
    list.current = accesses;
  });
  useEffect(() => {
    if (!key || !date || !routineCloudConfig().enabled) return;
    let alive = true;
    (async () => {
      let wrote = false;
      for (const a of list.current) {
        const eng = routineSyncEngineFor(a.userId);
        if (!eng || !alive) return;
        const p = await eng.pull(a, date, date);
        if (p.ok && p.written.length) wrote = true;
      }
      if (alive && wrote) cb.current();
    })();
    return () => {
      alive = false;
    };
  }, [key, date]);
}
