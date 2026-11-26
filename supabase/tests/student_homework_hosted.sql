-- Hosted SQL acceptance for Class+ student homework. Run against classplus-staging.
-- Synthetic identities, session values and answers exist only in the rolled-back transaction.
begin;
do $check$
declare
  teacher uuid := gen_random_uuid();
  room uuid := gen_random_uuid();
  first_student uuid := gen_random_uuid();
  second_student uuid := gen_random_uuid();
  task text := gen_random_uuid()::text;
  first_code text;
  second_code text;
  first_session text;
  second_session text;
  receipt timestamptz;
  second_receipt timestamptz;
  result jsonb;
begin
  insert into auth.users(id,email) values (teacher, teacher::text || '@example.invalid');
  insert into public.classrooms(id,user_id,room_name,subject_name) values (room,teacher,'SYN Homework','SYN Science');
  insert into public.students(id,classroom_id,number,name) values
    (first_student,room,1,'SYN First'),(second_student,room,2,'SYN Second');

  perform set_config('request.jwt.claim.sub',teacher::text,true);
  set local role authenticated;
  first_code := public.issue_student_code(room,first_student,'004321');
  second_code := public.issue_student_code(room,second_student,'004321');
  perform public.publish_student_homework(room,task,'SYN Observe','Record one detail','2027-01-10','16:00',10,0);

  reset role;
  set local role service_role;
  first_session := public.open_student_session('004321',first_code);
  second_session := public.open_student_session('004321',second_code);
  if first_session is null or second_session is null then raise exception 'login failed'; end if;
  receipt := public.submit_student_homework(first_session,task,1,'First response',null,first_student,room);
  second_receipt := public.submit_student_homework(second_session,task,1,'Second response',null,second_student,room);
  if public.submit_student_homework(first_session,task,1,'First response',null,first_student,room) is distinct from receipt then
    raise exception 'receipt changed on retry';
  end if;

  reset role;
  set local role authenticated;
  result := public.teacher_student_homework(room,task);
  if jsonb_array_length(result->'answers') is distinct from 2 then raise exception 'teacher missing answers'; end if;
  perform public.return_student_homework_grade(room,task,first_student,1,receipt,0,0,'One detail missing');
  begin
    perform public.return_student_homework_grade(room,task,first_student,1,receipt,0,10,'stale');
    raise exception 'stale grade accepted';
  exception when sqlstate 'PT409' then null; end;

  reset role;
  set local role service_role;
  result := public.student_homework_view(first_session)->'assignments'->0;
  if result->>'answer' is distinct from 'First response' or result#>>'{grade,score}' is distinct from '0'
    or result#>>'{grade,feedback}' is distinct from 'One detail missing' then raise exception 'first pupil result incorrect'; end if;
  result := public.student_homework_view(second_session)->'assignments'->0;
  if result->>'answer' is distinct from 'Second response' or result->'grade' is distinct from 'null'::jsonb then
    raise exception 'second pupil result incorrect';
  end if;

  reset role;
  set local role authenticated;
  perform public.withdraw_student_homework(room,task,1);
  reset role;
  set local role service_role;
  if public.student_homework_view(first_session)->'assignments' is distinct from '[]'::jsonb then raise exception 'withdrawn task visible'; end if;
  begin
    perform public.submit_student_homework(second_session,task,1,'stale',second_receipt,second_student,room);
    raise exception 'withdrawn task accepted an answer';
  exception when sqlstate 'PT409' then null; end;

  reset role;
  set local role authenticated;
  perform public.publish_student_homework(room,task,'SYN Observe','Record one detail','2027-01-10','16:00',10,2);
  reset role;
  set local role service_role;
  result := public.student_homework_view(first_session)->'assignments'->0;
  if result#>>'{grade,score}' is distinct from '0' then raise exception 'grade missing after reopening'; end if;
  perform public.close_student_session(first_session);
  if exists(select 1 from public.read_student_session(first_session)) then raise exception 'signout failed'; end if;
  reset role;
end;
$check$;
rollback;
