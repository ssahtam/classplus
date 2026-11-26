-- Rollback ของ 20261120130000_app_server_stores.sql (ลบข้อมูลในตารางเหล่านี้ทั้งหมด — สำรองก่อนรัน)
-- API มี fallback เป็น memory เมื่อไม่พบตาราง จึงยังใช้งานได้หลัง rollback
begin;
drop table if exists public.app_registered_teachers;
drop table if exists public.app_school_hub;
drop function if exists public.leave_request_status(text);
drop table if exists public.leave_requests;
drop table if exists public.payment_used_slip_refs;
drop table if exists public.payment_slip_orders;
drop function if exists public.is_app_admin();
drop function if exists private.is_app_admin();
drop table if exists public.app_admins;
commit;
