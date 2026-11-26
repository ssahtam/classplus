-- Rollback ของ 20261120150000_exam_and_teacher_links.sql (ลบข้อมูลทั้งหมดในตาราง — สำรองก่อน)
-- API มี fallback เป็น memory เมื่อไม่พบตาราง
begin;
drop table if exists public.teacher_link_pages;
drop table if exists public.exam_links;
commit;
