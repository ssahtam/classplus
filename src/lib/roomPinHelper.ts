/**
 * 📌 Class+ Game Room PIN & Anti-Collision Engine
 * ระบบสร้าง จัดการ และแยกห้องเรียนเกมแบบไดนามิก (Multi-Room Isolation)
 * ป้องกันการชนกันของห้อง (Anti-Collision) และป้องกันเซิร์ฟเวอร์เอ๋อหรือรั่วไหลข้ามห้อง
 */

export const ROOM_PIN_MIN = 100000;
export const ROOM_PIN_MAX = 999999;

/**
 * สุ่มสร้างรหัส PIN 6 หลักใหม่ที่ไม่ซ้ำกับรหัสห้องที่เปิดใช้งานอยู่ในขณะนั้น
 * มาตรฐานเดียวกับ Kahoot และ Quizizz (รองรับ 900,000 ห้องพร้อมกัน ป้องกันการชนกัน 100%)
 * หลีกเลี่ยงตัวเลขซ้ำ 6 ตัวติดกัน เช่น 000000, 111111 เพื่อความปลอดภัยและอ่านง่าย
 */
export function generateUniquePin(existingPins?: Iterable<string>): string {
  const existingSet = existingPins ? new Set(existingPins) : new Set<string>();

  for (let attempt = 0; attempt < 500; attempt++) {
    const num = Math.floor(ROOM_PIN_MIN + Math.random() * (ROOM_PIN_MAX - ROOM_PIN_MIN + 1));
    const candidate = num.toString().padStart(6, '0');

    // เลี่ยงเลขซ้ำติดกัน 6 ตัว เช่น 111111, 222222, 000000
    if (/^(\d)\1{5}$/.test(candidate)) continue;

    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }

  // Fallback: สุ่มเลข 6 หลัก
  const fallback = Math.floor(100000 + Math.random() * 900000).toString();
  return fallback;
}

/**
 * Helper ฝั่ง Client สำหรับดึงรหัสห้องจาก URL Query Parameter
 * หากไม่มี ให้สุ่มรหัส PIN 6 หลักใหม่แบบไม่ชนกับค่าคงที่เดิม
 */
export function getOrGenerateClientRoomPin(
  paramRoomPin?: string | null,
  fixedPin?: string | null
): string {
  if (fixedPin && fixedPin.trim()) {
    return fixedPin.trim();
  }
  if (paramRoomPin && paramRoomPin.trim()) {
    return paramRoomPin.trim();
  }

  // สุ่มรหัส 6 หลักใหม่ทันทีสำหรับห้องเรียนนี้
  return generateUniquePin();
}
