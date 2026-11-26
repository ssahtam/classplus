-- AUDIT-1 M4: ย้ายข้อมูลที่เคยอยู่ใน memory ของ server (globalThis) มาเก็บถาวรใน Postgres + RLS
-- ตาราง: app_admins, payment_slip_orders, payment_used_slip_refs, leave_requests, app_school_hub, app_registered_teachers
-- สิทธิ์: ทุกการเข้าถึงผ่าน session ของผู้ใช้ (anon key + JWT) — ไม่ต้องใช้ service role
-- Apply: staging ก่อน (ผู้ใช้อนุมัติ) → production โดยเจ้าของระบบเท่านั้น | Rollback: supabase/rollback/20261120130000_app_server_stores_rollback.sql
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ── ผู้ดูแลระบบ: รายชื่ออีเมล (เจ้าของระบบเพิ่มเองด้วย SQL) ──
create table public.app_admins (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1)
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from public, anon, authenticated;

-- อีเมลมาจาก auth.users ของ session จริง (ไม่เชื่อ claim ที่ client ส่ง)
create function private.is_app_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_admins a
    join auth.users u on lower(u.email) = a.email
    where u.id = auth.uid()
  );
$$;
revoke all on function private.is_app_admin() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_app_admin() to authenticated;

create function public.is_app_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_app_admin(); $$;
revoke all on function public.is_app_admin() from public, anon, authenticated;
grant execute on function public.is_app_admin() to authenticated;

-- ── สลิปโอนเงินที่รอแอดมินตรวจ (ไม่มี SlipOK) ──
create table public.payment_slip_orders (
  order_id text primary key check (order_id ~ '^CP-PEND-[A-Z0-9]{6,16}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email text,
  customer_name text not null check (length(customer_name) <= 200),
  tier text not null check (tier in ('M30', 'T180', 'LIFE', 'SCH365')),
  amount integer not null check (amount > 0),
  plan_name text not null check (length(plan_name) <= 200),
  trans_ref text not null check (length(trans_ref) <= 300),
  slip_data_url text not null check (slip_data_url like 'data:image/%' and length(slip_data_url) <= 4000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  license_key text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status = 'approved') = (license_key is not null))
);
create index payment_slip_orders_status_time on public.payment_slip_orders(status, created_at desc);
alter table public.payment_slip_orders enable row level security;
revoke all on public.payment_slip_orders from public, anon, authenticated;
grant select, insert on public.payment_slip_orders to authenticated;
grant update (status, license_key, reviewed_at) on public.payment_slip_orders to authenticated;
create policy slip_orders_read on public.payment_slip_orders for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_app_admin()));
create policy slip_orders_insert on public.payment_slip_orders for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and license_key is null and reviewed_at is null);
create policy slip_orders_review on public.payment_slip_orders for update to authenticated
  using ((select private.is_app_admin())) with check ((select private.is_app_admin()));

-- ── กันใช้สลิปซ้ำข้ามเครื่อง/รีสตาร์ท: insert-only, unique ทั้งระบบ ──
create table public.payment_used_slip_refs (
  ref text primary key check (length(ref) between 8 and 300),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  used_at timestamptz not null default now()
);
alter table public.payment_used_slip_refs enable row level security;
revoke all on public.payment_used_slip_refs from public, anon, authenticated;
grant insert on public.payment_used_slip_refs to authenticated;
create policy used_slip_refs_insert on public.payment_used_slip_refs for insert to authenticated
  with check (user_id = (select auth.uid()));

-- ── ใบลานักเรียน: ผู้ปกครองส่งได้โดยไม่ล็อกอิน (pending เท่านั้น), ครูเจ้าของห้องอ่าน/อนุมัติ/ลบ ──
create table public.leave_requests (
  id text primary key check (id ~ '^leave-[A-Za-z0-9-]{4,80}$'),
  class_id text not null check (length(class_id) <= 120),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 3000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer_note text check (length(reviewer_note) <= 2000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index leave_requests_class_time on public.leave_requests(class_id, created_at desc);
alter table public.leave_requests enable row level security;
revoke all on public.leave_requests from public, anon, authenticated;
grant insert on public.leave_requests to anon, authenticated;
grant select, update, delete on public.leave_requests to authenticated;
create policy leave_submit on public.leave_requests for insert to anon, authenticated
  with check (status = 'pending' and reviewer_note is null and reviewed_at is null);
create policy leave_teacher_read on public.leave_requests for select to authenticated
  using (exists (select 1 from public.classrooms c where c.id::text = class_id and c.user_id = (select auth.uid())));
create policy leave_teacher_update on public.leave_requests for update to authenticated
  using (exists (select 1 from public.classrooms c where c.id::text = class_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.classrooms c where c.id::text = class_id and c.user_id = (select auth.uid())));
create policy leave_teacher_delete on public.leave_requests for delete to authenticated
  using (exists (select 1 from public.classrooms c where c.id::text = class_id and c.user_id = (select auth.uid())));

-- ผู้ปกครองดูสถานะใบลาที่ตนส่งได้จากรหัสใบลา (ไม่มีชื่อ/เหตุผล/เบอร์)
create function public.leave_request_status(p_id text)
returns table (id text, status text, reviewer_note text, reviewed_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.status, l.reviewer_note, l.reviewed_at, l.created_at from public.leave_requests l where l.id = p_id;
$$;
revoke all on function public.leave_request_status(text) from public, anon, authenticated;
grant execute on function public.leave_request_status(text) to anon, authenticated;

-- ── ข้อมูลศูนย์โรงเรียน (school-admin) แยกตามบัญชี ──
create table public.app_school_hub (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  school_classrooms jsonb not null default '[]'::jsonb check (jsonb_typeof(school_classrooms) = 'array'),
  school_teachers jsonb not null default '[]'::jsonb check (jsonb_typeof(school_teachers) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.app_school_hub enable row level security;
revoke all on public.app_school_hub from public, anon, authenticated;
grant select, insert, update on public.app_school_hub to authenticated;
create policy school_hub_owner on public.app_school_hub for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- ── รายชื่อครูทั้งระบบ (หน้า admin) — แอดมินเท่านั้น ──
create table public.app_registered_teachers (
  id smallint primary key default 1 check (id = 1),
  teachers jsonb not null default '[]'::jsonb check (jsonb_typeof(teachers) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.app_registered_teachers enable row level security;
revoke all on public.app_registered_teachers from public, anon, authenticated;
grant select, insert, update on public.app_registered_teachers to authenticated;
create policy registered_teachers_admin on public.app_registered_teachers for all to authenticated
  using ((select private.is_app_admin())) with check ((select private.is_app_admin()));

commit;
