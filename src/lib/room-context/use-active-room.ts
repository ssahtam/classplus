// 📌 หน้าที่: hook บริบทห้องที่เลือก (SYSTEM-5 / B4) — โหลดห้องของบัญชีปัจจุบันผ่าน Roster contract แล้วตรวจค่าที่เลือก
// - ติดตาม `?room=` ของหน้าเดิม (pushState/replaceState/Back/Forward) ผ่าน useLocationSearch
// - ค่าที่เลือกใหม่จากภายนอก (URL/ค่าที่จำ/เปลี่ยนบัญชี) → โหลด roster ใหม่เพื่อตรวจเจ้าของทุกครั้งก่อนใช้
// - เปลี่ยนบัญชี/ห้อง → ล้างผลเดิมทันที, ผลที่กลับมาช้าของคำขอก่อนหน้าถูกทิ้ง
// - demo ใช้ได้เฉพาะเมื่อผู้เรียกส่ง demoRooms (เปิด explicit) — ไม่ใช่ fallback ของ error/empty
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocationSearch } from "./location-search";
import { createClient } from "@/lib/supabase/client";
import { useAuthUserId } from "@/lib/auth-identity";
import { listRooms, type RosterResult, type RosterRoom } from "@/lib/roster";
import {
  readRoomCandidate,
  rememberRoom,
  resolveRoomSelection,
  writeRoomToUrl,
  type RoomCandidate,
  type RoomSelection,
} from "./active-room";

export interface UseActiveRoomOptions<R extends RosterRoom> {
  /** ห้องตัวอย่าง — ส่งเฉพาะเมื่อเปิดโหมดตัวอย่าง explicit; null = ใช้ห้องจริงเท่านั้น */
  demoRooms?: R[] | null;
  /** query key เดิมที่รองรับเพิ่ม (เช่น gradebook `classId`) — `room` อยู่ก่อนเสมอ */
  legacyUrlKeys?: string[];
  /** อ่านค่าที่จำไว้ในเครื่องหรือไม่ (ค่าเริ่มต้น true) */
  useStoredRoom?: boolean;
}

export interface ActiveRoomContext<R extends RosterRoom> {
  selection: RoomSelection<R>;
  roster: RosterResult<R> | null;
  userId: string | null;
  /** ครูเลือกห้องเอง: ต้องเป็นห้องในรายการที่ตรวจแล้ว (ไม่ใช่ = ไม่ทำอะไร) */
  select: (roomId: string) => void;
  clear: () => void;
  reload: () => void;
}

const UNREAD = Symbol("unread");

export function useActiveRoom<R extends RosterRoom = RosterRoom>(options: UseActiveRoomOptions<R> = {}): ActiveRoomContext<R> {
  const userId = useAuthUserId();
  const search = useLocationSearch();
  const demoRooms = options.demoRooms ?? null;
  const legacyKey = (options.legacyUrlKeys ?? []).join(",");
  const legacyKeys = useMemo(() => (legacyKey ? legacyKey.split(",") : []), [legacyKey]);
  const useStored = options.useStoredRoom !== false;
  const [roster, setRoster] = useState<RosterResult<R> | null>(null);
  const [candidate, setCandidate] = useState<RoomCandidate | null>(null);
  const candidateRef = useRef<RoomCandidate | null | typeof UNREAD>(UNREAD);
  const [reloadToken, setReloadToken] = useState(0);
  const requestRef = useRef(0);

  // อ่านค่าที่เลือกใหม่เมื่อ URL ของหน้าเดิมหรือบัญชีเปลี่ยน
  // URL ที่เขียนตามการเลือกของครู/การทำให้เป็นมาตรฐาน (id เดิม) ไม่ถือเป็นค่าใหม่ → ไม่วนโหลดซ้ำ
  useEffect(() => {
    if (typeof window === "undefined") return;
    const next = readRoomCandidate(search, useStored ? window.localStorage : null, ["room", ...legacyKeys], userId);
    const prev = candidateRef.current;
    if (prev !== UNREAD && (prev?.id ?? null) === (next?.id ?? null)) return;
    const firstRead = prev === UNREAD;
    candidateRef.current = next;
    setCandidate(next);
    // ค่าใหม่จากภายนอก → ตรวจเจ้าของกับ roster ใหม่ (ครั้งแรกโหลดอยู่แล้วใน effect ด้านล่าง)
    if (!firstRead) setReloadToken((t) => t + 1);
  }, [search, legacyKeys, useStored]);

  // เปลี่ยนบัญชี: ค่าที่จำ/URL ของบัญชีก่อนหน้าไม่ใช่หลักฐานสิทธิ์ → อ่านใหม่ (roster โหลดใหม่ตาม userId)
  const userRef = useRef(userId);
  useEffect(() => {
    if (userRef.current === userId) return;
    userRef.current = userId;
    if (typeof window === "undefined" || candidateRef.current === UNREAD) return;
    const next = readRoomCandidate(window.location.search, useStored ? window.localStorage : null, ["room", ...legacyKeys], userId);
    candidateRef.current = next;
    setCandidate(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    setRoster(null);
    if (demoRooms) {
      setRoster({ status: demoRooms.length ? "ready" : "empty", source: "demo", userId: null, data: demoRooms });
      return;
    }
    void listRooms(createClient(), { expectedUserId: userId }).then((result) => {
      if (requestId !== requestRef.current) return; // คำขอเก่า/บัญชีเก่า/ค่าที่เลือกเก่า
      if (result.userId && result.userId !== userId) return;
      setRoster(result as RosterResult<R>);
    });
    return () => {
      // unmount/เปลี่ยน dependency: ผลที่ค้างอยู่ใช้ไม่ได้อีก
      if (requestRef.current === requestId) requestRef.current++;
    };
  }, [userId, demoRooms, reloadToken]);

  const selection = useMemo(() => resolveRoomSelection(roster, candidate), [roster, candidate]);

  const select = useCallback(
    (roomId: string) => {
      const rooms = roster && roster.status === "ready" ? roster.data : [];
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      const next: RoomCandidate = { id: roomId, source: "user" };
      candidateRef.current = next;
      setCandidate(next);
      if (roster?.source !== "demo") rememberRoom(userId, roomId, room.roomName);
      writeRoomToUrl(roomId, legacyKeys);
    },
    [roster, legacyKeys, userId]
  );

  const clear = useCallback(() => {
    candidateRef.current = null;
    setCandidate(null);
    writeRoomToUrl(null, legacyKeys);
  }, [legacyKeys]);

  // ห้องที่ตรวจแล้วจาก URL/ค่าที่จำ → จำไว้ใช้ข้ามหน้า และทำให้ URL ใช้ `?room=` มาตรฐาน
  useEffect(() => {
    if (selection.status !== "selected" || roster?.source === "demo") return;
    rememberRoom(userId, selection.room.id, selection.room.roomName);
    if (selection.source === "url") writeRoomToUrl(selection.room.id, legacyKeys);
  }, [selection, roster?.source, legacyKeys, userId]);

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);

  return { selection, roster, userId, select, clear, reload };
}
