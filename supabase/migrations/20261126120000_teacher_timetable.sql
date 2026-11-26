-- 📌 ตารางสอน + ภาระงานครู (2026-11-26 ผู้ใช้สั่ง "เพิ่มระบบจัดตารางสอน กับระบบคำนวณภาระงาน")
-- 1 แถวต่อครู: doc = { term, days, periods, slots, duties, settings } (โครงสร้างใน src/lib/timetable/model.ts)
-- สิทธิ์: เจ้าของอ่าน/เขียนได้เฉพาะของตัวเอง · version ใช้กันสองเครื่องเขียนทับกันโดยไม่รู้ตัว
-- Apply: staging ก่อน → production เมื่อเจ้าของอนุมัติ | Rollback: supabase/rollback/20261126120000_teacher_timetable_rollback.sql
begin;

create table public.teacher_timetables (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 200000),
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);
alter table public.teacher_timetables enable row level security;
revoke all on public.teacher_timetables from public, anon, authenticated;
grant select, insert, update, delete on public.teacher_timetables to authenticated;
create policy teacher_timetables_owner on public.teacher_timetables for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

commit;
