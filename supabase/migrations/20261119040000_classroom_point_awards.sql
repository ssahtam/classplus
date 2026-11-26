begin;

create table public.classroom_point_awards (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  mutation_id uuid not null,
  amount integer not null check (amount between -50 and 50),
  reason text not null,
  total integer not null check (total >= 0),
  recorded_at timestamptz not null default clock_timestamp(),
  unique (student_id, mutation_id)
);
create index classroom_point_awards_teacher_time on public.classroom_point_awards(teacher_id, recorded_at desc);
alter table public.classroom_point_awards enable row level security;
revoke all on public.classroom_point_awards from public, anon, authenticated;
grant select on public.classroom_point_awards to authenticated;
create policy read_own_point_awards on public.classroom_point_awards for select to authenticated
  using (teacher_id = (select auth.uid()) and exists (
    select 1 from public.students s join public.classrooms c on c.id = s.classroom_id
    where s.id = student_id and c.user_id = (select auth.uid())
  ));

create function public.classroom_award_points(p_student uuid, p_amount integer, p_reason text, p_mutation uuid)
returns public.classroom_point_awards
language plpgsql security definer set search_path = '' as $$
declare
  teacher uuid := auth.uid();
  current_points integer;
  receipt public.classroom_point_awards;
begin
  if teacher is null then raise exception using errcode = '42501', message = 'teacher required'; end if;
  if p_mutation is null or p_amount is null or p_amount not between -50 and 50
     or p_reason is null or length(trim(p_reason)) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'invalid award';
  end if;
  select s.points into current_points
    from public.students s join public.classrooms c on c.id = s.classroom_id
    where s.id = p_student and c.user_id = teacher for update of s for share of c;
  if not found then raise exception using errcode = '42501', message = 'student unavailable'; end if;
  select * into receipt from public.classroom_point_awards
    where student_id = p_student and mutation_id = p_mutation;
  if found then
    if receipt.teacher_id <> teacher or receipt.amount <> p_amount or receipt.reason <> trim(p_reason) then
      raise exception using errcode = 'PT409', message = 'award request changed';
    end if;
    return receipt;
  end if;
  update public.students set points = greatest(0, current_points + p_amount)
    where id = p_student returning points into current_points;
  insert into public.classroom_point_awards(teacher_id, student_id, mutation_id, amount, reason, total)
    values (teacher, p_student, p_mutation, p_amount, trim(p_reason), current_points) returning * into receipt;
  return receipt;
end;
$$;
revoke all on function public.classroom_award_points(uuid, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.classroom_award_points(uuid, integer, text, uuid) to authenticated;
commit;
