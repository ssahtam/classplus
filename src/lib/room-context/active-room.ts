// 📌 หน้าที่: บริบท "ห้องที่เลือก" ร่วมกันระหว่างหน้าห้องเรียน คะแนน งานมอบหมาย และรายงาน (SYSTEM-5 / B4)
//
// - ค่าที่เลือกมาจาก URL `?room=` (ลำดับแรก) หรือค่าที่จำไว้ในเครื่อง `classroom_active_class_id`
// - ทั้งสองเป็นเพียง "ตัวเลือก" ไม่ใช่หลักฐานสิทธิ์: ต้องอยู่ในห้องของบัญชีปัจจุบันจาก Roster contract ก่อนใช้
// - ห้องที่ไม่มีสิทธิ์/ไม่มีอยู่ → forbidden ชัดเจน ไม่เลือกห้องอื่นหรือห้องตัวอย่างแทน
// - ค่าที่จำไว้ในเครื่องยังไม่แยกบัญชี (B5) — จึงต้องตรวจกับ roster ทุกครั้ง
import type { RosterResult } from "@/lib/roster";
import { readAccountActiveRoom, writeAccountActiveRoom } from "@/lib/account-storage/teacher-work-store";
import type { StorageLike } from "@/lib/account-storage/account-storage";

/** คีย์เดิมที่ไม่แยกบัญชี (legacy-unowned) — B5A ไม่อ่าน/ไม่เขียนแล้ว ค่าจำห้องอยู่ในส่วนของบัญชี (room.active.v1) */
export const ACTIVE_ROOM_STORAGE_KEY = "classroom_active_class_id";
export const ACTIVE_ROOM_NAME_STORAGE_KEY = "classroom_active_class_name";

export type RoomCandidateSource = "url" | "storage" | "user";

export interface RoomCandidate {
  id: string;
  source: RoomCandidateSource;
}

export type RoomSelection<R extends { id: string }> =
  | { status: "loading" }
  | { status: "unauthenticated"; message: string }
  | { status: "error"; message: string }
  | { status: "empty"; rooms: R[] }
  | { status: "forbidden"; rooms: R[]; candidate: RoomCandidate }
  | { status: "unselected"; rooms: R[] }
  | { status: "selected"; rooms: R[]; room: R; source: RoomCandidateSource };

/** URL ก่อน แล้วจึงค่าที่จำไว้ของบัญชีนี้ · urlKeys รองรับ query เดิมของบางหน้า (เช่น gradebook `?classId=`) */
export function readRoomCandidate(
  search: string,
  storage: Pick<StorageLike, "getItem"> | null,
  urlKeys: string[] = ["room"],
  userId: string | null = null
): RoomCandidate | null {
  const params = new URLSearchParams(search);
  for (const key of urlKeys) {
    const value = params.get(key)?.trim();
    if (value) return { id: value, source: "url" };
  }
  // B5A: ไม่มีตัวตน → ไม่อ่านค่าที่จำ; คีย์ global เดิมไม่ถูกอ่าน
  try {
    const stored = storage && userId ? readAccountActiveRoom(userId, storage as StorageLike)?.trim() : null;
    if (stored) return { id: stored, source: "storage" };
  } catch {
    /* storage ถูกบล็อก */
  }
  return null;
}

/** pure: ตัดสินห้องที่ใช้ได้จากผล roster ของบัญชีปัจจุบัน */
export function resolveRoomSelection<R extends { id: string }>(
  roster: RosterResult<R> | null,
  candidate: RoomCandidate | null
): RoomSelection<R> {
  if (!roster) return { status: "loading" };
  if (roster.status === "unauthenticated") {
    return { status: "unauthenticated", message: roster.message || "ต้องเข้าสู่ระบบก่อนเลือกห้องเรียน" };
  }
  if (roster.status === "error" || roster.status === "forbidden") {
    return { status: "error", message: roster.message || "โหลดห้องเรียนไม่สำเร็จ" };
  }
  const rooms = roster.status === "ready" ? roster.data : [];
  if (candidate) {
    const room = rooms.find((r) => r.id === candidate.id);
    if (room) return { status: "selected", rooms, room, source: candidate.source };
    return { status: "forbidden", rooms, candidate };
  }
  return rooms.length === 0 ? { status: "empty", rooms } : { status: "unselected", rooms };
}

/** จำห้องที่ตรวจแล้วไว้ในส่วนของบัญชีนี้ (ไม่มีตัวตน = ไม่จำ) */
export function rememberRoom(userId: string | null, roomId: string | null, roomName?: string) {
  if (typeof window === "undefined" || !userId) return;
  writeAccountActiveRoom(userId, roomId, roomName);
}

/** เขียน `?room=` ลง URL ปัจจุบันแบบ replace (ไม่เพิ่มประวัติ) และลบ key เดิมที่ระบุ */
export function writeRoomToUrl(roomId: string | null, dropKeys: string[] = []) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  for (const key of dropKeys) url.searchParams.delete(key);
  if (roomId) url.searchParams.set("room", roomId);
  else url.searchParams.delete("room");
  if (url.toString() !== window.location.href) window.history.replaceState(window.history.state, "", url.toString());
}

/** ลิงก์ไปหน้างานพร้อมห้องที่เลือก (ปลายทางต้องตรวจสิทธิ์ห้องเองเสมอ) */
export function roomScopedHref(href: string, roomId: string | null | undefined): string {
  if (!roomId || roomId.startsWith("demo-")) return href;
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("room", roomId);
  return `${path}?${params.toString()}`;
}

/** วันปฏิทินไทย (Asia/Bangkok) แบบ YYYY-MM-DD — ใช้ร่วมกับหน้า "วันนี้" และ server (`attendanceDateInThailand`) */
export function thaiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
}

/** ข้อความสถานะสำหรับแสดงผล (ไม่มีตัวเลขหรือห้องแทน) */
export function describeRoomSelection(selection: RoomSelection<{ id: string }>): string | null {
  switch (selection.status) {
    case "loading":
      return "กำลังตรวจสอบห้องเรียนของบัญชีนี้…";
    case "unauthenticated":
      return selection.message;
    case "error":
      return `โหลดห้องเรียนไม่สำเร็จ: ${selection.message}`;
    case "empty":
      return "ยังไม่มีห้องเรียนในบัญชีนี้";
    case "forbidden":
      return selection.candidate.source === "url"
        ? "ห้องเรียนในลิงก์ไม่อยู่ในบัญชีนี้หรือไม่มีอยู่ จึงไม่ได้เปิดห้องใด — เลือกห้องของคุณจากรายการ"
        : "ห้องที่จำไว้ในเครื่องนี้ไม่อยู่ในบัญชีนี้ จึงไม่ได้เปิดห้องใด — เลือกห้องของคุณจากรายการ";
    default:
      return null;
  }
}
