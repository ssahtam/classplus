-- Destructive reset for the classroom dashboard.
-- This drops all existing data in these tables and dependent objects.

begin;

drop table if exists public.attendance cascade;
drop table if exists public.students cascade;
drop table if exists public.classrooms cascade;

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  room_name text not null,
  subject_name text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  name text not null,
  number integer not null check (number > 0),
  points integer not null default 0 check (points >= 0),
  avatar text not null default '👦🏻',
  attendance_status text check (
    attendance_status is null
    or attendance_status in ('present', 'absent', 'leave', 'late')
  ),
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  status text not null check (status in ('present', 'absent', 'leave', 'late')),
  created_at timestamptz not null default now()
);

alter table public.attendance
  add constraint unique_student_date unique (student_id, date);

create index students_classroom_number_idx
  on public.students (classroom_id, number);

create index attendance_date_idx
  on public.attendance (date);

create index attendance_classroom_date_idx
  on public.attendance (classroom_id, date);

alter table public.classrooms enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;

create policy "Users can manage their classrooms"
  on public.classrooms
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can manage students in their classrooms"
  on public.students
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.classrooms c
      where c.id = classroom_id
        and c.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.classrooms c
      where c.id = classroom_id
        and c.user_id = (select auth.uid())
    )
  );

create policy "Users can manage attendance in their classrooms"
  on public.attendance
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.students s
      join public.classrooms c on c.id = s.classroom_id
      where s.id = attendance.student_id
        and s.classroom_id = attendance.classroom_id
        and c.user_id = attendance.user_id
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.students s
      join public.classrooms c on c.id = s.classroom_id
      where s.id = attendance.student_id
        and s.classroom_id = attendance.classroom_id
        and c.user_id = attendance.user_id
    )
  );

grant select, insert, update, delete on public.classrooms to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;

commit;
