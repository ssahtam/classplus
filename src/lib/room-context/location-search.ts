// 📌 หน้าที่: ติดตาม `location.search` ของหน้าเดิม (SYSTEM-5A) — ใช้ตัดสินห้องจาก `?room=` ให้ตรงกับ URL เสมอ
// - Next `useSearchParams` ไม่รับรู้ pushState/replaceState ที่ส่ง history.state ของ Next เอง (ถือเป็นคำสั่งภายใน)
//   จึงฟัง popstate (Back/Forward) และห่อ pushState/replaceState แบบส่งต่อทุก argument เดิม (history.state ของ Next คงเดิม)
// - แจ้งผู้ฟังแบบ microtask เพื่อไม่ schedule update ระหว่าง commit ของ Next router
"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let installed = false;
let pending = false;

function notify() {
  if (pending) return;
  pending = true;
  queueMicrotask(() => {
    pending = false;
    for (const listener of [...listeners]) listener();
  });
}

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function patched(this: History, ...args: Parameters<History["pushState"]>) {
      const result = original.apply(this, args);
      notify();
      return result;
    };
  }
  window.addEventListener("popstate", notify);
}

/** ผู้ฟังการเปลี่ยน URL ของหน้าเดิม (export เพื่อทดสอบ) */
export function subscribeLocationSearch(listener: () => void) {
  return subscribe(listener);
}

function subscribe(listener: () => void) {
  install();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => window.location.search;
const getServerSnapshot = () => "";

/** `location.search` ปัจจุบัน (รวม `?`) — เปลี่ยนตาม pushState/replaceState/Back/Forward ของหน้าเดิม */
export function useLocationSearch(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
