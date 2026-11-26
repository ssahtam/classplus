-- Rollback ของ 20261122120000_research_stats.sql (ลบข้อมูลสถิติวิจัยทั้งหมด — ใช้เมื่อจบโครงงาน หรือยกเลิกการเก็บ)
begin;
drop function if exists public.research_export_sus();
drop function if exists public.research_export(date, date);
drop function if exists public.research_summary(date, date);
drop function if exists public.research_withdraw(boolean);
drop function if exists public.sus_score(smallint[]);
drop table if exists public.survey_responses;
drop table if exists public.usage_events;
drop function if exists private.research_active_id();
drop table if exists public.research_consent;
commit;
