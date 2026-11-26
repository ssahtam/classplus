"use client";

// 📌 หน้าที่: โหลดรายชื่อห้องผ่าน Roster contract แล้วตรวจสิทธิ์ใช้ routine-check store (SYSTEM-10 / R5)
// - เรียก listStudents ครั้งเดียวต่อชุดห้อง แล้วส่ง "ผลตัวเดิม" ให้ verifyRoomAccess ทีละห้อง (ไม่ spread/JSON)
// - ผลของคำขอเก่า (บัญชี/ห้อง/รอบโหลดก่อนหน้า) ถูกทิ้ง · ใช้ร่วมกันระหว่าง บันทึกประจำวัน / วันนี้ / รายงาน
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { listStudents } from "@/lib/roster";
import { verifyRoomAccess, type RoomAccess } from "@/lib/account-storage/routine-check-store";

export interface AccessStudent {
  id: string;
  number: number;
  name: string;
}

export type RoomAccessEntry =
  | { status: "ready"; access: RoomAccess; students: AccessStudent[] }
  | { status: "unauthenticated" | "forbidden" | "error"; message: string };

export type RoomAccessLoad = { key: string; status: "loading" } | { key: string; status: "done"; rooms: Record<string, RoomAccessEntry> };

export function useRoomAccess(userId: string | null, roomIds: readonly string[], reloadToken = 0): RoomAccessLoad | null {
  const ids = roomIds.join(",");
  const key = userId && ids ? `${userId}|${ids}|${reloadToken}` : null;
  const [state, setState] = useState<RoomAccessLoad | null>(null);
  const reqRef = useRef(0);

  useEffect(() => {
    if (!key || !userId) return;
    const req = ++reqRef.current;
    const rooms = ids.split(",");
    const done = (value: Record<string, RoomAccessEntry>) => {
      if (req === reqRef.current) setState({ key, status: "done", rooms: value });
    };
    const all = (entry: RoomAccessEntry) => done(Object.fromEntries(rooms.map((id) => [id, entry])));
    listStudents(createClient(), rooms, { expectedUserId: userId })
      .then((res) => {
        if (res.status === "unauthenticated" || res.status === "forbidden" || res.status === "error") {
          return all({ status: res.status, message: res.message || "โหลดรายชื่อห้องไม่สำเร็จ" });
        }
        const out: Record<string, RoomAccessEntry> = {};
        for (const roomId of rooms) {
          const acc = verifyRoomAccess({ userId, roomId, roster: res }); // ผลตัวเดิมจาก listStudents
          if (!acc.ok) {
            out[roomId] = { status: acc.code === "unauthenticated" ? "unauthenticated" : "error", message: acc.message };
            continue;
          }
          const allowed = new Set(acc.value.studentIds);
          out[roomId] = {
            status: "ready",
            access: acc.value,
            students: res.data.filter((s) => s.roomId === roomId && allowed.has(s.id)).map((s) => ({ id: s.id, number: s.number, name: s.name })),
          };
        }
        done(out);
      })
      .catch(() => all({ status: "error", message: "โหลดรายชื่อห้องไม่สำเร็จ" }));
    return () => {
      if (reqRef.current === req) reqRef.current++;
    };
  }, [key, userId, ids]);

  if (!key) return null;
  return state && state.key === key ? state : { key, status: "loading" };
}

/** อ่านข้อมูลในเครื่องใหม่เมื่อกลับมาที่หน้า (กลับจากหน้าบันทึก, Back/Forward, สลับแท็บ, แท็บอื่นแก้ข้อมูล) */
export function useRefreshOnReturn(refresh: () => void) {
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    const run = () => ref.current();
    const onVisible = () => document.visibilityState === "visible" && run();
    window.addEventListener("focus", run);
    window.addEventListener("pageshow", run);
    window.addEventListener("popstate", run);
    window.addEventListener("storage", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", run);
      window.removeEventListener("pageshow", run);
      window.removeEventListener("popstate", run);
      window.removeEventListener("storage", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
