// 📌 หน้าที่: สวิตช์ฟีเจอร์ระดับทั้งเว็บ
// STARS_ENABLED — ระบบดาวสะสม (ให้ดาว/มอบดาวทั้งห้อง/ยอดดาว/อันดับดาว)
//   2026-11-21 ผู้ใช้สั่ง "เอาดาวออกทั้งเว็บ": ปิดไว้ — ซ่อน UI ทุกจุดและไม่เขียนดาวใหม่
//   ข้อมูลเดิมใน DB (students.points, classroom_point_awards) และ API /api/classroom/points ยังอยู่ เปิดกลับได้ด้วยค่า true
export const STARS_ENABLED = false;

// FREE_ACCESS — ช่วงเปิดให้ใช้ฟรี (2026-11-22 ผู้ใช้สั่ง "ใช้ฟรีแต่ต้องสมัคร" เพื่อเก็บสถิติทำโปรเจคจบ)
//   true: ทุกบัญชีที่ล็อกอินใช้ได้ทุกฟีเจอร์ · ซ่อนราคา/ปุ่มอัปเกรด/หน้าชำระเงิน · ยังต้องสมัครก่อน (middleware เดิม)
//   โค้ดชำระเงิน (Stripe/PromptPay/License) ยังอยู่ครบ เปิดขายกลับได้ด้วยค่า false
export const FREE_ACCESS = true;
export const FREE_ACCESS_PLAN_NAME = "ใช้ฟรีทุกฟีเจอร์ (ช่วงเปิดทดลอง)";

// DONATE_ENABLED — ปุ่ม/การ์ด QR พร้อมเพย์ให้คนอยากสนับสนุน (ไม่บังคับ ไม่ปลดล็อกอะไรเพิ่ม)
export const DONATE_ENABLED = true;

// HEAVY_TEACHER_MODELS — โหมด "ท่ากอดอก (3D)" / "เต็มตัว (3D)" ของครูหน้าแดชบอร์ด (SimsTeacher3D)
//   ใช้ public/models/thai-teacher-bust.glb (73 MB) และ thai-teacher.glb (115 MB) — ใหญ่เกินเว็บจริง (Vercel จำกัด 100 MB/ไฟล์,
//   มือถือต้องโหลดร้อยเมก) → 2026-11-22 ปิดไว้ และไม่อัปโหลด public/models (.vercelignore)
//   เปิดกลับเมื่อบีบอัดโมเดลแล้ว (เช่น gltf-transform optimize ให้เหลือไม่กี่ MB) และเอา public/models ออกจาก .vercelignore
export const HEAVY_TEACHER_MODELS = false;
