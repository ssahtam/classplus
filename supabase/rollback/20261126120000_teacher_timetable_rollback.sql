-- Rollback ของ 20261126120000_teacher_timetable.sql (ลบตารางสอน/ภาระงานของครูทุกคน)
begin;
drop table if exists public.teacher_timetables;
commit;
