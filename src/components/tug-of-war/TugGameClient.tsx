"use client";
// 📌 หน้าที่: โหลด TugGame ฝั่ง client เท่านั้น (ssr: false)
// เหตุผล: PIN ห้องสุ่ม/อ่าน localStorage และเช็ค window.location ตอน render → SSR ไม่ตรงกับ client (hydration error)
// ไม่แตะ state machine ของเกม — แค่ข้าม SSR
import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore } from "react";
import type { TugGameProps } from "./TugGame";

const TugGame = dynamic(() => import("./TugGame").then((m) => m.TugGame), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[#FAF7F2] text-[#2B2A33]" role="status">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#D93348] border-t-transparent" />
      <p className="text-lg font-bold">กำลังโหลดชักเย่อ 2 ทีม...</p>
    </div>
  ),
});

const subscribeNoop = () => () => {};

export function TugGameClient(props: TugGameProps) {
  // นักเรียนเปิดโดยไม่มี PIN → ไปหน้าใส่ Game PIN กลาง (/play)
  // เดิมสุ่ม PIN ใหม่ให้นักเรียนแล้วขึ้น "คุณครูได้ยกเลิกห้องเรียนนี้แล้ว" (บัคตรวจ 2026-11-21)
  const needPin = useSyncExternalStore(
    subscribeNoop,
    () => {
      const q = new URLSearchParams(window.location.search);
      const student = props.initialMode === "student" || q.get("mode") === "student";
      return student && !q.get("room") && !q.get("pin");
    },
    () => false
  );
  useEffect(() => {
    if (needPin) window.location.replace("/play");
  }, [needPin]);
  if (needPin) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#FAF7F2] text-lg font-bold text-[#2B2A33]" role="status">
        ไปหน้าใส่ Game PIN…
      </div>
    );
  }
  return <TugGame {...props} />;
}
