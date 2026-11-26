begin;

create table public.classroom_room_point_awards (
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  mutation_id uuid not null,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount between -50 and 50),
  reason text not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (classroom_id, mutation_id)
);
alter table public.classroom_room_point_awards enable row level security;
revoke all on public.classroom_room_point_awards from public, anon, authenticated;
grant select on public.classroom_room_point_awards to authenticated;
create policy read_own_room_point_awards on public.classroom_room_point_awards for select to authenticated
  using (teacher_id = (select auth.uid()) and exists (
    select 1 from public.classrooms c
    where c.id = classroom_id and c.user_id = (select auth.uid())
  ));

create function public.classroom_award_room_points(p_classroom uuid, p_amount integer, p_reason text, p_mutation uuid)
returns setof public.classroom_point_awards
language plpgsql security definer set search_path = '' as $$
declare
  teacher uuid := auth.uid();
  trimmed_reason text;
  student_ids uuid[];
  batch public.classroom_room_point_awards;
begin
  if teacher is null then raise exception using errcode = '42501', message = 'teacher required'; end if;
  if p_classroom is null or p_mutation is null or p_amount is null or p_amount not between -50 and 50
     or p_reason is null or length(trim(p_reason)) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'invalid award';
  end if;
  trimmed_reason := trim(p_reason);
  perform 1 from public.classrooms c where c.id = p_classroom and c.user_id = teacher for share;
  if not found then raise exception using errcode = '42501', message = 'classroom unavailable'; end if;
  select array_agg(locked.id order by locked.id) into student_ids
    from (
      select s.id from public.students s
      where s.classroom_id = p_classroom
      order by s.id
      for update
    ) locked;
  select * into batch from public.classroom_room_point_awards
    where classroom_id = p_classroom and mutation_id = p_mutation;
  if found then
    if batch.teacher_id <> teacher or batch.amount <> p_amount or batch.reason <> trimmed_reason then
      raise exception using errcode = 'PT409', message = 'award request changed';
    end if;
    return query
      select a.* from public.classroom_point_awards a
      join public.students s on s.id = a.student_id
      where a.teacher_id = teacher and a.mutation_id = p_mutation and s.classroom_id = p_classroom
      order by a.student_id;
    return;
  end if;
  if student_ids is null or cardinality(student_ids) = 0 then
    raise exception using errcode = '22023', message = 'classroom has no students';
  end if;
  if exists (
    select 1 from public.classroom_point_awards a
    where a.mutation_id = p_mutation and a.student_id = any(student_ids)
  ) then
    raise exception using errcode = 'PT409', message = 'award request changed';
  end if;
  insert into public.classroom_room_point_awards(classroom_id, mutation_id, teacher_id, amount, reason)
    values (p_classroom, p_mutation, teacher, p_amount, trimmed_reason);
  return query
  with updated as (
    update public.students s
      set points = greatest(0, s.points + p_amount)
      where s.classroom_id = p_classroom and s.id = any(student_ids)
      returning s.id, s.points
  ),
  inserted as (
    insert into public.classroom_point_awards(teacher_id, student_id, mutation_id, amount, reason, total)
    select teacher, u.id, p_mutation, p_amount, trimmed_reason, u.points
      from updated u
      order by u.id
    returning *
  )
  select * from inserted order by student_id;
end;
$$;
revoke all on function public.classroom_award_room_points(uuid, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.classroom_award_room_points(uuid, integer, text, uuid) to authenticated;

commit;
