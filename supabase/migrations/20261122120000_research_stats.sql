-- 📌 สถิติการใช้งานเพื่อการวิจัยโครงงาน (2026-11-22, ผู้ใช้สั่ง "ใช้ฟรีแต่ต้องสมัคร เพราะจะเก็บสถิติไปใช้ทำโปรเจคจบ")
-- ตาราง: research_consent (ความยินยอม + รหัสวิจัยสุ่ม), usage_events (เหตุการณ์การใช้งาน), survey_responses (แบบสอบถาม SUS)
-- หลักการ: เก็บเฉพาะผู้ที่ยินยอม · ไม่มีข้อมูลนักเรียน/เนื้อหาเอกสาร · ระบุตัวด้วย research_id สุ่ม (ไม่ใช่อีเมล)
--          ครูเขียนได้แต่อ่านเหตุการณ์ของใครไม่ได้ · ผู้ดูแล (private.is_app_admin) อ่านผ่าน RPC สรุปเท่านั้น
-- ต้องมี: 20261120130000_app_server_stores.sql (private.is_app_admin)
-- Apply: staging ก่อน (ผู้ใช้อนุมัติ) → production โดยเจ้าของระบบเท่านั้น | Rollback: supabase/rollback/20261122120000_research_stats_rollback.sql
begin;

-- ── ความยินยอม (1 แถวต่อครู) ──
create table public.research_consent (
  user_id uuid primary key references auth.users(id) on delete cascade,
  research_id uuid not null unique default gen_random_uuid(),
  consented boolean not null,
  consent_version text not null check (char_length(consent_version) between 1 and 20),
  decided_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  background jsonb not null default '{}'::jsonb
    check (jsonb_typeof(background) = 'object' and pg_column_size(background) <= 2048)
);
alter table public.research_consent enable row level security;
revoke all on public.research_consent from public, anon, authenticated;
grant select on public.research_consent to authenticated;
grant insert (user_id, consented, consent_version, background) on public.research_consent to authenticated;
grant update (consented, consent_version, decided_at, withdrawn_at, background) on public.research_consent to authenticated;
create policy research_consent_select_own on public.research_consent for select to authenticated using (user_id = auth.uid());
create policy research_consent_insert_own on public.research_consent for insert to authenticated with check (user_id = auth.uid());
create policy research_consent_update_own on public.research_consent for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ยินยอมอยู่ตอนนี้หรือไม่ (ใช้ใน policy ของตารางลูก)
create function private.research_active_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select c.research_id from public.research_consent c
  where c.user_id = auth.uid() and c.consented and c.withdrawn_at is null
$$;
revoke all on function private.research_active_id() from public, anon, authenticated;
grant execute on function private.research_active_id() to authenticated;

-- ── เหตุการณ์การใช้งาน (เขียนได้อย่างเดียว) ──
create table public.usage_events (
  id bigint generated always as identity primary key,
  research_id uuid not null,
  event text not null check (event ~ '^[a-z][a-z0-9_]{1,39}$'),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 512),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index usage_events_event_time on public.usage_events (event, occurred_at);
create index usage_events_research_time on public.usage_events (research_id, occurred_at);
alter table public.usage_events enable row level security;
revoke all on public.usage_events from public, anon, authenticated;
grant insert (research_id, event, props, occurred_at) on public.usage_events to authenticated;
create policy usage_events_insert_consented on public.usage_events for insert to authenticated
  with check (
    research_id = private.research_active_id()
    and occurred_at between now() - interval '1 day' and now() + interval '5 minutes'
  );

-- ── แบบสอบถาม SUS (ตอบได้ครั้งเดียวต่อแบบ) ──
create table public.survey_responses (
  id bigint generated always as identity primary key,
  research_id uuid not null,
  survey text not null check (survey in ('sus_v1')),
  answers smallint[] not null check (
    array_length(answers, 1) = 10 and answers <@ array[1,2,3,4,5]::smallint[]
  ),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (research_id, survey)
);
alter table public.survey_responses enable row level security;
revoke all on public.survey_responses from public, anon, authenticated;
grant select (survey, created_at) on public.survey_responses to authenticated;
grant insert (research_id, survey, answers, comment) on public.survey_responses to authenticated;
create policy survey_responses_select_own on public.survey_responses for select to authenticated
  using (research_id = private.research_active_id());
create policy survey_responses_insert_consented on public.survey_responses for insert to authenticated
  with check (research_id = private.research_active_id());

-- คะแนน SUS มาตรฐาน (Brooke 1996): ข้อคี่ (คะแนน−1), ข้อคู่ (5−คะแนน), รวม × 2.5 → 0–100
create function public.sus_score(a smallint[]) returns numeric
language sql immutable set search_path = '' as $$
  select (sum(case when i % 2 = 1 then a[i] - 1 else 5 - a[i] end) * 2.5)::numeric
  from generate_series(1, 10) i
$$;
revoke all on function public.sus_score(smallint[]) from public, anon;
grant execute on function public.sus_score(smallint[]) to authenticated;

-- ── ถอนความยินยอม (เลือกลบข้อมูลที่เก็บไปแล้วได้) ──
create function public.research_withdraw(p_delete_data boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  select research_id into rid from public.research_consent where user_id = auth.uid();
  if rid is null then return; end if;
  update public.research_consent set consented = false, withdrawn_at = now() where user_id = auth.uid();
  if p_delete_data then
    delete from public.usage_events where research_id = rid;
    delete from public.survey_responses where research_id = rid;
    update public.research_consent set background = '{}'::jsonb where user_id = auth.uid();
  end if;
end;
$$;
revoke all on function public.research_withdraw(boolean) from public, anon, authenticated;
grant execute on function public.research_withdraw(boolean) to authenticated;

-- ── สรุปสำหรับผู้ดูแล (ภาพรวมเท่านั้น) ──
create function public.research_summary(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t0 timestamptz := (p_from::timestamp at time zone 'Asia/Bangkok');
  t1 timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Bangkok');
  out jsonb;
begin
  if not private.is_app_admin() then
    raise exception 'research_summary: admin only' using errcode = '42501';
  end if;
  with ev as (
    select e.* from public.usage_events e
    join public.research_consent c on c.research_id = e.research_id and c.consented and c.withdrawn_at is null
    where e.occurred_at >= t0 and e.occurred_at < t1
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'registered_teachers', (select count(*) from auth.users),
    'consent', jsonb_build_object(
      'decided', (select count(*) from public.research_consent),
      'active', (select count(*) from public.research_consent where consented and withdrawn_at is null),
      'declined', (select count(*) from public.research_consent where not consented and withdrawn_at is null),
      'withdrawn', (select count(*) from public.research_consent where withdrawn_at is not null)
    ),
    'active_teachers', (select count(distinct research_id) from ev),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'teachers', n, 'events', m) order by d)
      from (select (occurred_at at time zone 'Asia/Bangkok')::date d, count(distinct research_id) n, count(*) m from ev group by 1) x
    ), '[]'::jsonb),
    'features', coalesce((
      select jsonb_agg(jsonb_build_object('event', event, 'section', section, 'count', n, 'teachers', u) order by n desc)
      from (
        select event, coalesce(props ->> 'section', '') section, count(*) n, count(distinct research_id) u
        from ev where event <> 'active_time' group by 1, 2
      ) x
    ), '[]'::jsonb),
    'active_minutes', jsonb_build_object(
      'total', (select round(coalesce(sum((props ->> 'sec')::numeric), 0) / 60, 1)
                from ev where event = 'active_time' and jsonb_typeof(props -> 'sec') = 'number'),
      'per_teacher_day', (select round(coalesce(avg(s), 0) / 60, 1) from (
        select research_id, (occurred_at at time zone 'Asia/Bangkok')::date d, sum((props ->> 'sec')::numeric) s
        from ev where event = 'active_time' and jsonb_typeof(props -> 'sec') = 'number' group by 1, 2
      ) x)
    ),
    'retention_week2', (
      select jsonb_build_object(
        'eligible', count(*),
        'returned', count(*) filter (where exists (
          select 1 from public.usage_events e where e.research_id = c.research_id
            and e.occurred_at >= c.decided_at + interval '7 days' and e.occurred_at < c.decided_at + interval '14 days'
        ))
      )
      from public.research_consent c
      where c.consented and c.withdrawn_at is null and c.decided_at <= now() - interval '14 days'
    ),
    'sus', (
      select jsonb_build_object(
        'responses', count(*),
        'mean', round(avg(public.sus_score(s.answers)), 1),
        'min', min(public.sus_score(s.answers)),
        'max', max(public.sus_score(s.answers))
      )
      from public.survey_responses s
      join public.research_consent c on c.research_id = s.research_id and c.consented and c.withdrawn_at is null
      where s.survey = 'sus_v1'
    ),
    'background', coalesce((
      select jsonb_object_agg(k, v) from (
        select k, jsonb_object_agg(val, n) v from (
          select kv.key k, kv.value #>> '{}' val, count(*) n
          from public.research_consent c, jsonb_each(c.background) kv
          where c.consented and c.withdrawn_at is null
          group by 1, 2
        ) a group by k
      ) b
    ), '{}'::jsonb)
  ) into out;
  return out;
end;
$$;
revoke all on function public.research_summary(date, date) from public, anon, authenticated;
grant execute on function public.research_summary(date, date) to authenticated;

-- ── ส่งออกข้อมูลดิบ (ผู้ดูแล) สำหรับวิเคราะห์ใน Excel/SPSS ──
create function public.research_export(p_from date, p_to date)
returns table (research_id uuid, event text, props jsonb, occurred_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_app_admin() then
    raise exception 'research_export: admin only' using errcode = '42501';
  end if;
  return query
    select e.research_id, e.event, e.props, e.occurred_at
    from public.usage_events e
    join public.research_consent c on c.research_id = e.research_id and c.consented and c.withdrawn_at is null
    where e.occurred_at >= (p_from::timestamp at time zone 'Asia/Bangkok')
      and e.occurred_at < ((p_to + 1)::timestamp at time zone 'Asia/Bangkok')
    order by e.occurred_at
    limit 100000;
end;
$$;
revoke all on function public.research_export(date, date) from public, anon, authenticated;
grant execute on function public.research_export(date, date) to authenticated;

create function public.research_export_sus() returns table (research_id uuid, answers smallint[], score numeric, comment text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_app_admin() then
    raise exception 'research_export_sus: admin only' using errcode = '42501';
  end if;
  return query
    select s.research_id, s.answers, public.sus_score(s.answers), s.comment, s.created_at
    from public.survey_responses s
    join public.research_consent c on c.research_id = s.research_id and c.consented and c.withdrawn_at is null
    order by s.created_at;
end;
$$;
revoke all on function public.research_export_sus() from public, anon, authenticated;
grant execute on function public.research_export_sus() to authenticated;

commit;
