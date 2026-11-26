-- 📌 ปิดการเรียก public.handle_new_user() ผ่าน API (Security Advisor 0028/0029, 2026-11-22 เจ้าของสั่ง)
-- ฟังก์ชันนี้เป็น trigger ของ auth.users (on_auth_user_created) ที่สร้างโปรไฟล์ตอนสมัคร — มีมาก่อน migration ในโฟลเดอร์นี้
-- เดิม grant EXECUTE ให้ PUBLIC → anon/ผู้ล็อกอินเรียก /rest/v1/rpc/handle_new_user ได้
-- Postgres ไม่ตรวจสิทธิ์ EXECUTE ตอน trigger ทำงาน → การสมัครสมาชิกยังสร้างโปรไฟล์ได้เหมือนเดิม
-- ปลอดภัยกับฐานข้อมูลที่ไม่มีฟังก์ชันนี้ (ข้ามไป) | Rollback: supabase/rollback/20261122130000_lock_handle_new_user_rollback.sql
do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'handle_new_user' and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    revoke execute on function public.handle_new_user() from public, anon, authenticated;
  end if;
end $$;
