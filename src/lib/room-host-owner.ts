// 📌 หน้าที่: ผูกห้องเกม (PIN) กับครูผู้เปิดห้อง — เฉพาะเจ้าของห้องเขียนสถานะ/ปิดห้องได้
// - ใช้คู่กับ API ห้องเกม (racing / tug / quiz); ไม่แตะ state machine ใน *RoomStore.ts
// - ครูคนแรกที่ส่งสถานะของ PIN นั้นเป็นเจ้าของ; ปล่อยสิทธิ์เมื่อปิดห้อง
// - เก็บใน memory เหมือน room store (ห้องเกมเป็นข้อมูลชั่วคราวระหว่างคาบ)

export type RoomKind = "racing" | "tug" | "quiz" | "broadcast";

declare global {
  // eslint-disable-next-line no-var
  var __roomHostOwners_v1: Map<string, { userId: string; claimedAt: number }> | undefined;
}

const TTL_MS = 12 * 60 * 60 * 1000; // ห้องค้างเกิน 12 ชม. ถือว่าหมดอายุ ให้ครูคนใหม่ใช้ PIN ได้

function owners() {
  if (!globalThis.__roomHostOwners_v1) globalThis.__roomHostOwners_v1 = new Map();
  return globalThis.__roomHostOwners_v1;
}

const keyOf = (kind: RoomKind, pin: string) => `${kind}:${String(pin).trim()}`;

/** true = userId เป็นเจ้าของห้อง (หรือเพิ่งรับเป็นเจ้าของ) */
export function claimOrVerifyRoomHost(kind: RoomKind, pin: string, userId: string, now = Date.now()): boolean {
  const map = owners();
  const key = keyOf(kind, pin);
  const current = map.get(key);
  if (!current || now - current.claimedAt > TTL_MS) {
    map.set(key, { userId, claimedAt: now });
    return true;
  }
  if (current.userId !== userId) return false;
  current.claimedAt = now;
  return true;
}

/** ปิดห้องได้เมื่อไม่มีเจ้าของ หรือเป็นเจ้าของเอง; ปล่อยสิทธิ์หลังปิด */
export function releaseRoomHost(kind: RoomKind, pin: string, userId: string, now = Date.now()): boolean {
  const map = owners();
  const key = keyOf(kind, pin);
  const current = map.get(key);
  if (current && current.userId !== userId && now - current.claimedAt <= TTL_MS) return false;
  map.delete(key);
  return true;
}
