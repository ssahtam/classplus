// 📌 หน้าที่: เปิด/ปิดการซิงค์บันทึกประจำวันขึ้นคลาวด์ (SYSTEM-13)
// - ค่าเริ่มต้น = ปิด (local-only เหมือนเดิม)
// - เปิดได้เฉพาะเมื่อ build ตั้ง NEXT_PUBLIC_ROUTINE_CLOUD_REF เป็นโปรเจกต์ทดลองที่อนุญาต และ NEXT_PUBLIC_SUPABASE_URL
//   ชี้ https://<ref>.supabase.co ตรงกัน · production / โปรเจกต์อื่น = ปิดเสมอ (ต้องอนุมัติแยกก่อนเพิ่มในรายการ)
// - ไม่มีคีย์ลับฝั่ง frontend: ใช้ public key + session ของผู้ใช้ผ่าน Supabase client ตัวเดิมเท่านั้น

/** โปรเจกต์ที่อนุญาตให้ซิงค์ (classplus-staging) — production fqqnmkklhfmosefqzszi ห้ามอยู่ในรายการนี้ */
export const ROUTINE_CLOUD_ALLOWED_REFS: readonly string[] = ["txiessghglusnvjsgnpo"];
const BLOCKED_REFS: readonly string[] = ["fqqnmkklhfmosefqzszi"];

export type RoutineCloudConfig = { enabled: true; ref: string } | { enabled: false; reason: string };

export function routineCloudConfigFrom(env: { ref?: string; supabaseUrl?: string }): RoutineCloudConfig {
  const ref = (env.ref ?? "").trim();
  if (!ref) return { enabled: false, reason: "local-only (ไม่ได้เปิดซิงค์)" };
  if (BLOCKED_REFS.includes(ref) || !ROUTINE_CLOUD_ALLOWED_REFS.includes(ref)) return { enabled: false, reason: "โปรเจกต์นี้ไม่ได้รับอนุญาตให้ซิงค์" };
  let host = "";
  try {
    host = new URL(env.supabaseUrl ?? "").hostname;
  } catch {
    return { enabled: false, reason: "ที่อยู่ Supabase ไม่ถูกต้อง" };
  }
  if (host !== `${ref}.supabase.co`) return { enabled: false, reason: "ที่อยู่ Supabase ไม่ตรงกับโปรเจกต์ที่ตั้งให้ซิงค์" };
  return { enabled: true, ref };
}

/** อ่านจาก env ของ build (Next.js แทนค่าตอน build — ต้องอ้างชื่อเต็ม) */
export function routineCloudConfig(): RoutineCloudConfig {
  return routineCloudConfigFrom({ ref: process.env.NEXT_PUBLIC_ROUTINE_CLOUD_REF, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL });
}
