-- Student access module. Apply once after the classroom schema.
begin;

create schema if not exists private;
create table private.student_portal_rooms (
  classroom_id uuid primary key references public.classrooms on delete cascade,
  room_pin text not null check (room_pin ~ '^([0-9]{4}|[0-9]{6})$')
);
create table private.student_access_codes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students on delete cascade,
  classroom_id uuid not null references private.student_portal_rooms on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  code_hash bytea not null unique
);
create table private.student_access_sessions (
  token_hash bytea primary key,
  code_id uuid not null references private.student_access_codes on delete cascade,
  expires_at timestamptz not null
);
create index student_access_sessions_code on private.student_access_sessions(code_id);
revoke all on private.student_portal_rooms, private.student_access_codes, private.student_access_sessions from public, anon, authenticated, service_role;

create function private.revoke_transferred_student_codes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'students' then
    delete from private.student_access_codes where student_id = old.id;
  else
    delete from private.student_portal_rooms where classroom_id = old.id;
  end if;
  return new;
end $$;
revoke all on function private.revoke_transferred_student_codes() from public, anon, authenticated, service_role;
create trigger revoke_student_code_on_move after update of classroom_id on public.students
  for each row when (old.classroom_id is distinct from new.classroom_id)
  execute function private.revoke_transferred_student_codes();
create trigger revoke_student_codes_on_transfer after update of user_id on public.classrooms
  for each row when (old.user_id is distinct from new.user_id)
  execute function private.revoke_transferred_student_codes();

create function public.issue_student_code(p_room uuid, p_student uuid, p_pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  -- Twelve random hexadecimal digits, grouped for hand entry. UUID version/variant bits are outside this slice.
  code text := upper(left(replace(gen_random_uuid()::text, '-', ''), 12));
begin
  perform 1 from public.students s join public.classrooms c on c.id = s.classroom_id
    where s.id = p_student and c.id = p_room and c.user_id = auth.uid()
    for update of s for share of c;
  if not found then raise exception 'student_access_denied' using errcode = '42501'; end if;
  if p_pin is null or p_pin !~ '^([0-9]{4}|[0-9]{6})$' then
    raise exception 'invalid_room_pin' using errcode = '22023';
  end if;
  insert into private.student_portal_rooms values (p_room, p_pin) on conflict (classroom_id) do nothing;
  perform 1 from private.student_portal_rooms where classroom_id = p_room and room_pin = p_pin for share;
  if not found then raise exception 'room_pin_changed' using errcode = 'PT409'; end if;
  delete from private.student_access_codes where student_id = p_student;
  insert into private.student_access_codes(student_id, classroom_id, owner_id, code_hash)
    values(p_student, p_room, auth.uid(), sha256(convert_to(code, 'UTF8')));
  return substr(code,1,4) || '-' || substr(code,5,4) || '-' || substr(code,9,4);
end $$;

create function public.student_room_pin(p_room uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.classrooms where id = p_room and user_id = auth.uid()) then
    raise exception 'student_access_denied' using errcode = '42501';
  end if;
  return (select room_pin from private.student_portal_rooms where classroom_id = p_room);
end $$;

create function public.change_student_room_pin(p_room uuid, p_previous text, p_next text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.classrooms where id = p_room and user_id = auth.uid() for share;
  if not found then raise exception 'student_access_denied' using errcode = '42501'; end if;
  if p_previous is null or p_previous !~ '^([0-9]{4}|[0-9]{6})$' or
     p_next is null or p_next !~ '^([0-9]{4}|[0-9]{6})$' then
    raise exception 'invalid_room_pin' using errcode = '22023';
  end if;
  insert into private.student_portal_rooms values (p_room, p_previous) on conflict (classroom_id) do nothing;
  update private.student_portal_rooms set room_pin = p_next where classroom_id = p_room and room_pin = p_previous;
  if not found then raise exception 'room_pin_changed' using errcode = 'PT409'; end if;
  if p_previous <> p_next then
    delete from private.student_access_sessions t using private.student_access_codes a
      where t.code_id = a.id and a.classroom_id = p_room;
  end if;
end $$;

-- Only the server exchanges codes and holds the raw token in an HttpOnly cookie.
create function public.open_student_session(p_pin text, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  credential uuid;
  normalized text := upper(replace(trim(p_code), '-', ''));
  token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if normalized is null or normalized !~ '^[A-F0-9]{12}$' then return null; end if;
  select a.id into credential from private.student_access_codes a
    join private.student_portal_rooms r on r.classroom_id = a.classroom_id
    join public.students s on s.id = a.student_id and s.classroom_id = a.classroom_id
    join public.classrooms c on c.id = a.classroom_id and c.user_id = a.owner_id
    where r.room_pin = p_pin and a.code_hash = sha256(convert_to(normalized, 'UTF8'))
    for share of r, a;
  if not found then return null; end if;
  delete from private.student_access_sessions where code_id = credential and expires_at <= now();
  insert into private.student_access_sessions values (sha256(convert_to(token,'UTF8')), credential, now() + interval '8 hours');
  return token;
end $$;

create function public.read_student_session(p_token text)
returns table(student_id uuid, classroom_id uuid, student_name text, student_number integer, room_name text, subject_name text)
language sql stable security definer set search_path = '' as $$
  select s.id, c.id, s.name, s.number, c.room_name, c.subject_name
    from private.student_access_sessions t join private.student_access_codes a on a.id = t.code_id
    join public.students s on s.id = a.student_id and s.classroom_id = a.classroom_id
    join public.classrooms c on c.id = a.classroom_id and c.user_id = a.owner_id
    where t.token_hash = sha256(convert_to(p_token,'UTF8')) and t.expires_at > now();
$$;
create function public.close_student_session(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from private.student_access_sessions where token_hash = sha256(convert_to(p_token,'UTF8'));
$$;

revoke all on function public.issue_student_code(uuid,uuid,text), public.student_room_pin(uuid), public.change_student_room_pin(uuid,text,text), public.open_student_session(text,text),
  public.read_student_session(text), public.close_student_session(text) from public, anon, authenticated, service_role;
grant execute on function public.issue_student_code(uuid,uuid,text), public.student_room_pin(uuid), public.change_student_room_pin(uuid,text,text) to authenticated;
grant execute on function public.open_student_session(text,text), public.read_student_session(text), public.close_student_session(text) to service_role;

create table private.student_homework (
  owner_id uuid not null references auth.users on delete cascade,
  classroom_id uuid not null references public.classrooms on delete cascade,
  task_id text not null check (length(task_id) between 1 and 160),
  title text not null check (length(btrim(title)) between 1 and 500),
  instructions text not null,
  due_date date not null,
  due_time time not null,
  max_score integer not null check (max_score between 1 and 100),
  version integer not null default 1,
  withdrawn boolean not null default false,
  primary key (classroom_id, owner_id, task_id)
);
revoke all on private.student_homework from public, anon, authenticated, service_role;
create table private.student_homework_answers (
  classroom_id uuid not null,
  owner_id uuid not null,
  task_id text not null,
  student_id uuid not null references public.students on delete cascade,
  answer text not null check (length(btrim(answer)) between 1 and 20000),
  received_at timestamptz not null,
  returned_grade jsonb,
  primary key (classroom_id, owner_id, task_id, student_id),
  foreign key (classroom_id, owner_id, task_id) references private.student_homework on delete cascade
);
revoke all on private.student_homework_answers from public, anon, authenticated, service_role;

create function public.publish_student_homework(p_room uuid, p_id text, p_title text, p_instructions text,
  p_date date, p_time time, p_score integer, p_expected integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  result integer;
begin
  perform 1 from public.classrooms where id = p_room and user_id = auth.uid() for share;
  if not found then raise exception 'room_access_denied' using errcode = '42501'; end if;
  if p_expected = 0 then
    insert into private.student_homework(owner_id,classroom_id,task_id,title,instructions,due_date,due_time,max_score)
      values(auth.uid(),p_room,p_id,p_title,p_instructions,p_date,p_time,p_score)
      on conflict do nothing returning version into result;
  else
    update private.student_homework set title=p_title, instructions=p_instructions, due_date=p_date,
      due_time=p_time, max_score=p_score, withdrawn=false, version=version+1
      where classroom_id=p_room and owner_id=auth.uid() and task_id=p_id and version=p_expected
      returning version into result;
  end if;
  if result is null then raise exception 'homework_changed' using errcode = 'PT409'; end if;
  return result;
end $$;

create function public.withdraw_student_homework(p_room uuid, p_id text, p_expected integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  result integer;
begin
  perform 1 from public.classrooms where id=p_room and user_id=auth.uid() for share;
  if not found then raise exception 'room_access_denied' using errcode='42501'; end if;
  update private.student_homework set withdrawn=true, version=version+1
    where classroom_id=p_room and owner_id=auth.uid() and task_id=p_id and version=p_expected and not withdrawn
    returning version into result;
  if result is null then raise exception 'homework_changed' using errcode='PT409'; end if;
  return result;
end $$;
revoke all on function public.withdraw_student_homework(uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.withdraw_student_homework(uuid,text,integer) to authenticated;

create function public.student_homework_view(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  pupil record;
begin
  select * into pupil from public.read_student_session(p_token);
  if not found then raise exception 'student_session_expired' using errcode = '42501'; end if;
  return jsonb_build_object('student', to_jsonb(pupil), 'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', h.task_id, 'title', h.title,
    'instructions', h.instructions, 'date', h.due_date, 'time', to_char(h.due_time, 'HH24:MI'),
    'maxScore', h.max_score, 'version', h.version, 'answer', a.answer, 'receivedAt', a.received_at, 'grade', a.returned_grade) order by h.due_date, h.due_time, h.task_id), '[]'::jsonb)
    from private.student_homework h join public.classrooms c on c.id=h.classroom_id and c.user_id=h.owner_id
    left join private.student_homework_answers a on a.classroom_id=h.classroom_id and a.owner_id=h.owner_id and
      a.task_id=h.task_id and a.student_id=pupil.student_id
    where h.classroom_id=pupil.classroom_id and not h.withdrawn));
end $$;

create function public.submit_student_homework(p_token text, p_id text, p_version integer, p_answer text, p_prior timestamptz, p_seen_student uuid, p_seen_room uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  pupil record;
  owner uuid;
  received timestamptz;
begin
  select * into pupil from public.read_student_session(p_token);
  if not found then raise exception 'student_session_expired' using errcode='42501'; end if;
  if pupil.student_id is distinct from p_seen_student or pupil.classroom_id is distinct from p_seen_room then
    raise exception 'session_changed' using errcode='PT409';
  end if;
  select h.owner_id into owner from private.student_homework h join public.classrooms c on c.id=h.classroom_id and c.user_id=h.owner_id
    where h.classroom_id=pupil.classroom_id and h.task_id=p_id and h.version=p_version and not h.withdrawn for share of h,c;
  if not found then raise exception 'homework_changed' using errcode='PT409'; end if;
  if p_prior is null then
    insert into private.student_homework_answers values(pupil.classroom_id,owner,p_id,pupil.student_id,p_answer,clock_timestamp())
      on conflict do nothing returning received_at into received;
  else
    update private.student_homework_answers set answer=p_answer, received_at=clock_timestamp()
      where classroom_id=pupil.classroom_id and owner_id=owner and task_id=p_id and student_id=pupil.student_id and received_at=p_prior
      returning received_at into received;
  end if;
  if received is null then
    select received_at into received from private.student_homework_answers
      where classroom_id=pupil.classroom_id and owner_id=owner and task_id=p_id and student_id=pupil.student_id and answer=p_answer;
    if received is null then raise exception 'answer_changed' using errcode='PT409'; end if;
  end if;
  return received;
end $$;
create function public.return_student_homework_grade(p_room uuid, p_id text, p_student uuid,
  p_task_version integer, p_receipt timestamptz, p_grade_version integer, p_score numeric, p_feedback text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  score_limit integer;
  next_version integer;
begin
  perform 1 from public.classrooms where id=p_room and user_id=auth.uid() for share;
  if not found then raise exception 'room_access_denied' using errcode='42501'; end if;
  select max_score into score_limit from private.student_homework
    where owner_id=auth.uid() and classroom_id=p_room and task_id=p_id and version=p_task_version and not withdrawn for share;
  if not found then raise exception 'homework_changed' using errcode='PT409'; end if;
  if p_score is null or p_score < 0 or p_score > score_limit or p_feedback is null or length(p_feedback)>4000 then
    raise exception 'invalid_grade' using errcode='22023';
  end if;
  perform 1 from public.students where id=p_student and classroom_id=p_room for share;
  if not found then raise exception 'student_changed' using errcode='PT409'; end if;
  update private.student_homework_answers set returned_grade=jsonb_build_object(
    'score',p_score,'maxScore',score_limit,'feedback',p_feedback,'receipt',received_at,'version',p_grade_version+1)
    where owner_id=auth.uid() and classroom_id=p_room and task_id=p_id and student_id=p_student and received_at=p_receipt
      and coalesce((returned_grade->>'version')::integer,0)=p_grade_version
    returning (returned_grade->>'version')::integer into next_version;
  if not found then raise exception 'grade_changed' using errcode='PT409'; end if;
  return next_version;
end $$;
revoke all on function public.return_student_homework_grade(uuid,text,uuid,integer,timestamptz,integer,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.return_student_homework_grade(uuid,text,uuid,integer,timestamptz,integer,numeric,text) to authenticated;

create function public.teacher_student_homework(p_room uuid, p_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.classrooms where id=p_room and user_id=auth.uid()) then
    raise exception 'room_access_denied' using errcode='42501';
  end if;
  return (select jsonb_build_object('version',h.version,'withdrawn',h.withdrawn,'title',h.title,'instructions',h.instructions,
    'date',h.due_date,'time',to_char(h.due_time,'HH24:MI'),'maxScore',h.max_score,
    'answers',coalesce((select jsonb_agg(jsonb_build_object('studentId',s.id,'name',s.name,'number',s.number,'answer',a.answer,'receivedAt',a.received_at,'grade',a.returned_grade,
      'status',case when a.received_at >= ((h.due_date + h.due_time) at time zone 'Asia/Bangkok') + interval '1 minute' then 'late' else 'on_time' end) order by s.number,s.id)
      from private.student_homework_answers a join public.students s on s.id=a.student_id and s.classroom_id=a.classroom_id
      where a.classroom_id=h.classroom_id and a.owner_id=h.owner_id and a.task_id=h.task_id),'[]'::jsonb))
    from private.student_homework h where h.classroom_id=p_room and h.owner_id=auth.uid() and h.task_id=p_id);
end $$;
revoke all on function public.publish_student_homework(uuid,text,text,text,date,time,integer,integer),
  public.teacher_student_homework(uuid,text), public.student_homework_view(text), public.submit_student_homework(text,text,integer,text,timestamptz,uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.publish_student_homework(uuid,text,text,text,date,time,integer,integer), public.teacher_student_homework(uuid,text) to authenticated;
grant execute on function public.student_homework_view(text),public.submit_student_homework(text,text,integer,text,timestamptz,uuid,uuid) to service_role;
commit;
