// 📌 หน้าที่: ชนิดข้อมูลกลางของรายชื่อห้อง/นักเรียน (B1 Roster contract)
// ทุกผลลัพธ์บอก "สถานะ" และ "ที่มา" เสมอ — ห้ามผู้เรียกเดาว่าข้อมูลว่างแปลว่าอะไร

/** ที่มาของข้อมูล: supabase = ข้อมูลจริงของบัญชีที่ยืนยันแล้ว, demo = ข้อมูลตัวอย่างที่เปิดแบบ explicit เท่านั้น */
export type RosterSource = "supabase" | "demo";

/**
 * - ready: สำเร็จและมีข้อมูล
 * - empty: สำเร็จแต่ไม่มีข้อมูล (ห้องจริงว่าง — ห้ามเติมตัวอย่าง)
 * - unauthenticated: ไม่มี session ที่ยืนยันได้ หรือ session ไม่ตรงกับบัญชีที่หน้าคาดไว้
 * - forbidden: ขอห้องที่ไม่ใช่ของบัญชีนี้ (ไม่คืนรายชื่อนักเรียน)
 * - error: โหลดไม่สำเร็จ (ไม่เท่ากับว่าง)
 */
export type RosterStatus = "ready" | "empty" | "unauthenticated" | "forbidden" | "error";

export interface RosterRoom {
  id: string;
  roomName: string;
  subjectName: string;
  /** มีเฉพาะข้อมูลตัวอย่าง (schema จริงไม่มีคอลัมน์นี้) */
  isHomeroom?: boolean;
}

export interface RosterStudent {
  id: string;
  roomId: string;
  number: number;
  name: string;
  points: number;
}

export interface RosterRoomSummary extends RosterRoom {
  studentCount: number;
}

export interface RosterResult<T> {
  status: RosterStatus;
  source: RosterSource;
  /** บัญชีที่ใช้ตรวจขอบเขต (null เมื่อไม่ได้ล็อกอิน หรือเป็นเดโม) */
  userId: string | null;
  /** ว่างเสมอเมื่อ status ไม่ใช่ ready */
  data: T[];
  /** ข้อความสำหรับ error/forbidden/unauthenticated */
  message?: string;
  /** ห้องที่ขอแต่ไม่มีสิทธิ์ (เฉพาะ forbidden) */
  deniedRoomIds?: string[];
  /**
   * SYSTEM-8A: ห้องที่ listStudents ตรวจความเป็นเจ้าของและดึงรายชื่อครบแล้ว (เฉพาะ ready/empty) — ใช้แสดงผล
   * หลักฐานที่ใช้ตัดสินสิทธิ์อยู่ใน `verifiedStudentScope(result)` (แก้ค่าในผลภายหลังไม่มีผล)
   */
  verifiedRoomIds?: string[];
}

export interface RosterOptions {
  /** รหัสบัญชีที่หน้าคาดไว้ (จาก AuthIdentityProvider) — ไม่ตรงกับ session จริง = unauthenticated */
  expectedUserId?: string | null;
}
