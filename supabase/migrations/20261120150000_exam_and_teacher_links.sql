-- AUDIT-3: เก็บลิงก์ข้อสอบ (มีเฉลย) และหน้าลิงก์ครู (สาธารณะตาม slug) ถาวร + RLS
-- Apply: staging ก่อน → production โดยเจ้าของระบบ | Rollback: supabase/rollback/20261120150000_exam_and_teacher_links_rollback.sql
begin;

-- ลิงก์ข้อสอบ/เฉลย OMR: เจ้าของเท่านั้น (เฉลยห้ามรั่ว)
create table public.exam_links (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exam_id text not null check (length(exam_id) between 1 and 120),
  config jsonb not null check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 2000000),
  updated_at timestamptz not null default now(),
  primary key (owner_id, exam_id)
);
create index exam_links_owner_time on public.exam_links(owner_id, updated_at desc);
alter table public.exam_links enable row level security;
revoke all on public.exam_links from public, anon, authenticated;
grant select, insert, update, delete on public.exam_links to authenticated;
create policy exam_links_owner on public.exam_links for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- หน้าลิงก์ครู /link/[slug]: ทุกคนอ่านได้ (หน้าโปรไฟล์สาธารณะ), แก้ได้เฉพาะเจ้าของ slug
create table public.teacher_link_pages (
  slug text primary key check (slug ~ '^[A-Za-z0-9ก-๙_-]{1,80}$'),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  config jsonb not null check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 1000000),
  updated_at timestamptz not null default now()
);
alter table public.teacher_link_pages enable row level security;
revoke all on public.teacher_link_pages from public, anon, authenticated;
grant select on public.teacher_link_pages to anon, authenticated;
grant insert, update, delete on public.teacher_link_pages to authenticated;
create policy teacher_links_public_read on public.teacher_link_pages for select to anon, authenticated using (true);
create policy teacher_links_owner_insert on public.teacher_link_pages for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy teacher_links_owner_update on public.teacher_link_pages for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy teacher_links_owner_delete on public.teacher_link_pages for delete to authenticated
  using (owner_id = (select auth.uid()));

commit;
