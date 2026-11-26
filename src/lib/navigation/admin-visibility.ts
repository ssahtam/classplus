// 📌 หน้าที่: ตัดสินว่าจะ "แสดง" เมนูผู้ดูแลหรือไม่ — เรียกจาก server layout เท่านั้น
// ไม่ใช่การอนุญาตเข้าถึง: middleware (`src/utils/supabase/middleware.ts`) และ API ยังตรวจสิทธิ์เองเหมือนเดิม
// กฎรายชื่อเหมือน middleware (ADMIN_EMAILS) แต่เข้มกว่า: ต้องมีอีเมลจริงของผู้ใช้ Supabase เท่านั้น
// ไม่มีรายชื่อสำรองในโค้ด: ถ้าไม่ได้ตั้ง ADMIN_EMAILS จะไม่มีใครเป็นผู้ดูแล

export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** email ต้องมาจาก `supabase.auth.getUser()` ฝั่ง server (ไม่ใช่ dev session / client) */
export function shouldShowAdminNav(verifiedEmail: string | null | undefined, adminEmailsEnv: string | undefined): boolean {
  const email = (verifiedEmail || "").trim().toLowerCase();
  if (!email) return false;
  return parseAdminEmails(adminEmailsEnv).includes(email);
}
