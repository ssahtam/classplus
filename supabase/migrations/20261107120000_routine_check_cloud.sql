-- SYSTEM-12A / R7A — routine-check cloud schema + RLS (PROPOSAL — NOT APPLIED to any live project)
-- Owner approval required before running on a real database. See docs/architecture/ROUTINE_CHECK_CLOUD_R7A.md.
--
-- Scope: only NEW routine-check objects. Does not alter classrooms / students / attendance or their policies.
-- Model: one versioned document per (owner, room, Thai date) + one versioned activity set per (owner, room),
--        mirroring the local store (one key per day / per room), plus an append-only ledger of every accepted write
--        (idempotency by mutation id, full version history for recovery).
-- Writes: RPCs (security invoker → RLS applies) or direct table writes; both pass the same triggers
--        (owner/room/date immutable, version = old + 1, confirmed rounds and history never lost).
-- Requires Postgres 15+ (Supabase). Uses: auth.uid(), auth.users, public.classrooms (schema.sql).

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ─── tables ──────────────────────────────────────────────────────────────────────────────────────────────

create table public.routine_activity_sets (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- no FK to classrooms: deleting a room must not cascade-delete history; access still requires owning the room
  classroom_id uuid not null,
  activities jsonb not null,
  version integer not null check (version >= 1),
  last_mutation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, classroom_id),
  constraint routine_activity_sets_is_array check (jsonb_typeof(activities) = 'array'),
  constraint routine_activity_sets_size check (octet_length(activities::text) <= 200000)
);

create table public.routine_check_days (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id uuid not null,
  -- Thai school day (Asia/Bangkok) as chosen by the client; stored as date (no time zone shift)
  check_date date not null check (check_date >= date '2000-01-01'),
  doc jsonb not null,
  version integer not null check (version >= 1),
  last_mutation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, classroom_id, check_date),
  constraint routine_check_days_is_object check (jsonb_typeof(doc) = 'object'),
  constraint routine_check_days_size check (octet_length(doc::text) <= 2000000)
);

-- append-only: written only by the trigger below (security definer); clients may read their own rows
create table public.routine_sync_ledger (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  mutation_id uuid not null,
  entity text not null check (entity in ('activities', 'day')),
  classroom_id uuid not null,
  check_date date,
  version integer not null,
  body jsonb not null,
  body_hash text not null,
  created_at timestamptz not null default now(),
  constraint routine_sync_ledger_mutation_once unique (owner_id, mutation_id),
  constraint routine_sync_ledger_date_for_day check ((entity = 'day') = (check_date is not null))
);
create index routine_sync_ledger_entity_idx on public.routine_sync_ledger (owner_id, classroom_id, check_date, version);

-- ─── validation helpers (private, not exposed by the API) ─────────────────────────────────────────────────
-- Each *_problem function mirrors the app validator in src/lib/routine-check/domain.ts
-- (validateMark / isRosterSnapshot / isRound / isCheckDay / isActivity) and returns NULL when valid, else a reason.
-- A few extra invariants the app relies on for correct totals are also enforced (noted inline).

-- b keeps every element of a at the same position (append-only array)
create or replace function private.jsonb_is_prefix(a jsonb, b jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(a), 'array') = 'array'
     and coalesce(jsonb_typeof(b), 'array') = 'array'
     and jsonb_array_length(coalesce(b, '[]'::jsonb)) >= jsonb_array_length(coalesce(a, '[]'::jsonb))
     and not exists (
       select 1
       from jsonb_array_elements(coalesce(a, '[]'::jsonb)) with ordinality as o (e, i)
       where (coalesce(b, '[]'::jsonb) -> (o.i::int - 1)) is distinct from o.e
     );
$$;

-- isIsoTime: "YYYY-MM-DDTHH:MM…" and parseable
create or replace function private.routine_is_iso(v jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if jsonb_typeof(v) is distinct from 'string' or (v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}' then
    return false;
  end if;
  perform (v #>> '{}')::timestamptz;
  return true;
exception when others then
  return false;
end;
$$;

-- isThaiDate: an existing calendar day written YYYY-MM-DD
create or replace function private.routine_is_date(t text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return t ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and to_char(t::date, 'YYYY-MM-DD') = t;
exception when others then
  return false;
end;
$$;

create or replace function private.routine_is_str_array(v jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(v) = 'array' and not exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string');
$$;

-- validateMark(kind, m)
create or replace function private.routine_mark_problem(kind text, m jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  st text;
  late_on boolean;
  left_on boolean;
  k text;
begin
  if jsonb_typeof(m) is distinct from 'object' then return 'is not an object'; end if;
  st := case when jsonb_typeof(m -> 'status') = 'string' then m ->> 'status' end;
  if st is null or not (st = any (case when kind = 'routine' then array['done', 'not_done', 'exempt'] else array['present', 'absent', 'leave', 'exempt'] end)) then
    return 'status does not match the activity kind';
  end if;
  if jsonb_typeof(m -> 'source') is distinct from 'string'
     or not ((m ->> 'source') = any (array['teacher', 'bulk', 'copied', 'leave-suggestion', 'previous-round', 'legacy-unverified'])) then
    return 'unknown source';
  end if;
  foreach k in array array['arrivedAt', 'leftAt', 'exemptReason', 'note'] loop
    if m ? k and jsonb_typeof(m -> k) <> 'string' then return k || ' must be text'; end if;
  end loop;
  foreach k in array array['late', 'leftEarly'] loop
    if m ? k and jsonb_typeof(m -> k) <> 'boolean' then return k || ' must be true/false'; end if;
  end loop;
  late_on := coalesce((m ->> 'late')::boolean, false);
  left_on := coalesce((m ->> 'leftEarly')::boolean, false);
  if (late_on or m ? 'arrivedAt') and (kind = 'routine' or st <> 'present') then return 'late only for present'; end if;
  if (left_on or m ? 'leftAt') and (kind <> 'attendance' or st <> 'present') then return 'left early only for present in class'; end if;
  if m ? 'arrivedAt' and (not late_on or (m ->> 'arrivedAt') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return 'arrival time invalid'; end if;
  if m ? 'leftAt' and (not left_on or (m ->> 'leftAt') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return 'leave time invalid'; end if;
  if m ? 'leaveType' and (st <> 'leave' or jsonb_typeof(m -> 'leaveType') <> 'string' or not ((m ->> 'leaveType') = any (array['sick', 'personal', 'other']))) then
    return 'leaveType only for leave';
  end if;
  if m ? 'exemptReason' and st <> 'exempt' then return 'exemptReason only for exempt'; end if;
  return null;
end;
$$;

-- isRosterSnapshot (+ extra: no duplicate student ids — totals count the roster)
create or replace function private.routine_roster_problem(r jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  c jsonb;
begin
  if jsonb_typeof(r) is distinct from 'object' then return 'is not an object'; end if;
  if r -> 'kind' = '"unknown"'::jsonb then
    return case when jsonb_typeof(r -> 'note') = 'string' then null else 'unknown roster needs a note' end;
  end if;
  if r -> 'kind' is distinct from '"verified"'::jsonb then return 'kind invalid'; end if;
  if not coalesce(private.routine_is_str_array(r -> 'studentIds'), false) then return 'studentIds invalid'; end if;
  if (select count(*) from jsonb_array_elements_text(r -> 'studentIds')) <> (select count(distinct x) from jsonb_array_elements_text(r -> 'studentIds') x) then
    return 'has duplicate student ids';
  end if;
  if not private.routine_is_iso(r -> 'capturedAt') then return 'capturedAt invalid'; end if;
  if not r ? 'changes' then return null; end if;
  if jsonb_typeof(r -> 'changes') is distinct from 'array' then return 'changes invalid'; end if;
  for c in select value from jsonb_array_elements(r -> 'changes') loop
    if jsonb_typeof(c) is distinct from 'object' or not private.routine_is_iso(c -> 'at') or jsonb_typeof(c -> 'by') is distinct from 'string'
       or not coalesce(private.routine_is_str_array(c -> 'added'), false)
       or (c ? 'removed' and not coalesce(private.routine_is_str_array(c -> 'removed'), false))
       or not (coalesce(c ->> 'reason', '') = any (array['marked-after-roster-change', 'confirm-roster-check'])) then
      return 'change entry invalid';
    end if;
  end loop;
  return null;
end;
$$;

-- isRound (+ extra, true for every round the domain produces: a draft has no history; a confirmed round's history
-- starts with its one confirm event (= confirmedAt/confirmedBy), later entries are teacher set/clear edits that chain
-- per student and end at the stored marks)
create or replace function private.routine_round_problem(r jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  kind text;
  rid text;
  p text;
  k text;
  v jsonb;
  e jsonb;
  i bigint;
  last jsonb := '{}'::jsonb;
  sid text;
begin
  if jsonb_typeof(r) is distinct from 'object' then return 'round is not an object'; end if;
  rid := coalesce(r ->> 'id', '?');
  if jsonb_typeof(r -> 'id') is distinct from 'string' or jsonb_typeof(r -> 'activityId') is distinct from 'string' or jsonb_typeof(r -> 'activityName') is distinct from 'string' then
    return 'round ' || rid || ' ids/name invalid';
  end if;
  kind := case when jsonb_typeof(r -> 'activityKind') = 'string' then r ->> 'activityKind' end;
  if kind is null or not (kind = any (array['attendance', 'assembly', 'routine'])) then return 'round ' || rid || ' activityKind invalid'; end if;
  if jsonb_typeof(r -> 'roundNo') is distinct from 'number' then return 'round ' || rid || ' roundNo invalid'; end if;
  if (r ->> 'roundNo')::numeric < 1 or (r ->> 'roundNo')::numeric <> trunc((r ->> 'roundNo')::numeric) then return 'round ' || rid || ' roundNo invalid'; end if;
  if rid <> (r ->> 'activityId') || '#' || trim_scale((r ->> 'roundNo')::numeric)::text then
    return 'round ' || rid || ' id must be activityId#roundNo';
  end if;
  if not (coalesce(r ->> 'state', '') = any (array['draft', 'confirmed'])) or jsonb_typeof(r -> 'state') <> 'string' then return 'round ' || rid || ' state invalid'; end if;
  if jsonb_typeof(r -> 'marks') is distinct from 'object' then return 'round ' || rid || ' marks invalid'; end if;
  for k, v in select key, value from jsonb_each(r -> 'marks') loop
    p := private.routine_mark_problem(kind, v);
    if p is not null then return 'round ' || rid || ' mark ' || k || ': ' || p; end if;
  end loop;
  if jsonb_typeof(r -> 'origin') is distinct from 'object' or not (coalesce(r -> 'origin' ->> 'kind', '') = any (array['teacher', 'copied', 'legacy-unverified'])) then
    return 'round ' || rid || ' origin invalid';
  end if;
  if not private.routine_is_iso(r -> 'createdAt') or not private.routine_is_iso(r -> 'updatedAt') then return 'round ' || rid || ' timestamps invalid'; end if;
  if r ->> 'state' = 'confirmed' then
    if not private.routine_is_iso(r -> 'confirmedAt') or jsonb_typeof(r -> 'confirmedBy') is distinct from 'string' or (r ->> 'confirmedBy') = '' then
      return 'round ' || rid || ' confirmed without confirmedAt/confirmedBy';
    end if;
  elsif r -> 'confirmedAt' is distinct from 'null'::jsonb or r -> 'confirmedBy' is distinct from 'null'::jsonb then
    return 'round ' || rid || ' draft must have confirmedAt/confirmedBy null';
  end if;
  p := private.routine_roster_problem(r -> 'roster');
  if p is not null then return 'round ' || rid || ' roster ' || p; end if;
  if jsonb_typeof(r -> 'history') is distinct from 'array' then return 'round ' || rid || ' history invalid'; end if;
  for e in select value from jsonb_array_elements(r -> 'history') loop
    if jsonb_typeof(e) is distinct from 'object' or not private.routine_is_iso(e -> 'at') or jsonb_typeof(e -> 'by') is distinct from 'string'
       or not (coalesce(e ->> 'action', '') = any (array['set', 'clear', 'confirm']))
       -- keys must exist (a missing key is SQL NULL → coalesce to "invalid")
       or not coalesce(e -> 'studentId' = 'null'::jsonb or jsonb_typeof(e -> 'studentId') = 'string', false)
       or not coalesce(e -> 'before' = 'null'::jsonb or private.routine_mark_problem(kind, e -> 'before') is null, false)
       or not coalesce(e -> 'after' = 'null'::jsonb or private.routine_mark_problem(kind, e -> 'after') is null, false) then
      return 'round ' || rid || ' history entry invalid';
    end if;
  end loop;
  -- extra invariants
  if r ->> 'state' = 'draft' then
    if jsonb_array_length(r -> 'history') > 0 then return 'round ' || rid || ' draft has history'; end if;
    return null;
  end if;
  e := r -> 'history' -> 0;
  if e is null or e ->> 'action' <> 'confirm' or e -> 'at' <> r -> 'confirmedAt' or e -> 'by' <> r -> 'confirmedBy' then
    return 'round ' || rid || ' history must start with its confirm event';
  end if;
  for e, i in select value, ordinality from jsonb_array_elements(r -> 'history') with ordinality where ordinality > 1 loop
    if e ->> 'action' = 'confirm' then return 'round ' || rid || ' history has more than one confirm'; end if;
    if jsonb_typeof(e -> 'studentId') <> 'string' then return 'round ' || rid || ' history edit without student'; end if;
    sid := e ->> 'studentId';
    if (e ->> 'action' = 'set') <> (e -> 'after' <> 'null'::jsonb) then return 'round ' || rid || ' history action does not match its value'; end if;
    if e -> 'before' = e -> 'after' then return 'round ' || rid || ' history entry changes nothing'; end if;
    if e -> 'after' <> 'null'::jsonb and e -> 'after' ->> 'source' <> 'teacher' then return 'round ' || rid || ' history edit after confirm must be a teacher edit'; end if;
    if last ? sid and last -> sid <> e -> 'before' then return 'round ' || rid || ' history does not chain for student ' || sid; end if;
    last := last || jsonb_build_object(sid, e -> 'after');
  end loop;
  for sid, v in select key, value from jsonb_each(last) loop
    if (r -> 'marks' -> sid) is distinct from (case when v = 'null'::jsonb then null else v end) then
      return 'round ' || rid || ' marks do not match its history (student ' || sid || ')';
    end if;
  end loop;
  return null;
end;
$$;

-- isActivity
create or replace function private.routine_activity_problem(a jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  n jsonb;
  aid text;
begin
  if jsonb_typeof(a) is distinct from 'object' then return 'activity is not an object'; end if;
  aid := coalesce(a ->> 'id', '?');
  if jsonb_typeof(a -> 'id') is distinct from 'string' or length(a ->> 'id') not between 1 and 120 then return 'activity id invalid'; end if;
  if jsonb_typeof(a -> 'kind') is distinct from 'string' or not ((a ->> 'kind') = any (array['attendance', 'assembly', 'routine'])) then return 'activity ' || aid || ' kind invalid'; end if;
  if jsonb_typeof(a -> 'names') is distinct from 'array' or jsonb_array_length(a -> 'names') < 1 then return 'activity ' || aid || ' names invalid'; end if;
  for n in select value from jsonb_array_elements(a -> 'names') loop
    if jsonb_typeof(n) is distinct from 'object' or jsonb_typeof(n -> 'name') is distinct from 'string' or not private.routine_is_iso(n -> 'from') then
      return 'activity ' || aid || ' name entry invalid';
    end if;
  end loop;
  if jsonb_typeof(a -> 'order') is distinct from 'number' then return 'activity ' || aid || ' order invalid'; end if;
  if jsonb_typeof(a -> 'hidden') is distinct from 'boolean' then return 'activity ' || aid || ' hidden invalid'; end if;
  if jsonb_typeof(a -> 'weekdays') is distinct from 'array'
     or exists (select 1 from jsonb_array_elements(a -> 'weekdays') w where jsonb_typeof(w) <> 'number' or w::text !~ '^[0-6]$')
     or (select count(*) from jsonb_array_elements(a -> 'weekdays')) <> (select count(distinct w) from jsonb_array_elements(a -> 'weekdays') w) then
    return 'activity ' || aid || ' weekdays invalid';
  end if;
  if not private.routine_is_iso(a -> 'createdAt') then return 'activity ' || aid || ' createdAt invalid'; end if;
  return null;
end;
$$;

create or replace function private.routine_validate_activities(acts jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  a jsonb;
  p text;
begin
  if jsonb_typeof(acts) is distinct from 'array' then raise exception 'routine_invalid: activities must be a list' using errcode = '22023'; end if;
  for a in select value from jsonb_array_elements(acts) loop
    p := private.routine_activity_problem(a);
    if p is not null then raise exception 'routine_invalid: %', p using errcode = '22023'; end if;
  end loop;
  if (select count(*) from jsonb_array_elements(acts)) <> (select count(distinct value ->> 'id') from jsonb_array_elements(acts)) then
    raise exception 'routine_invalid: duplicate activity id' using errcode = '22023';
  end if;
end;
$$;

-- isCheckDay + the row it is stored in
create or replace function private.routine_validate_day(d jsonb, room uuid, day date)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  r jsonb;
  p text;
  x jsonb;
begin
  if jsonb_typeof(d) is distinct from 'object' or d -> 'v' is distinct from '1'::jsonb then
    raise exception 'routine_invalid: day version' using errcode = '22023';
  end if;
  if jsonb_typeof(d -> 'roomId') is distinct from 'string' or (d ->> 'roomId') <> room::text then
    raise exception 'routine_invalid: day roomId does not match row' using errcode = '22023';
  end if;
  if jsonb_typeof(d -> 'date') is distinct from 'string' or not private.routine_is_date(d ->> 'date') or (d ->> 'date') <> to_char(day, 'YYYY-MM-DD') then
    raise exception 'routine_invalid: day date does not match row' using errcode = '22023';
  end if;
  if jsonb_typeof(d -> 'rounds') is distinct from 'array' or jsonb_typeof(d -> 'dayOff') is distinct from 'object' or jsonb_typeof(d -> 'reviewed') is distinct from 'object' then
    raise exception 'routine_invalid: day shape' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(d -> 'rounds') loop
    p := private.routine_round_problem(r);
    if p is not null then raise exception 'routine_invalid: %', p using errcode = '22023'; end if;
  end loop;
  if (select count(*) from jsonb_array_elements(d -> 'rounds')) <> (select count(distinct value ->> 'id') from jsonb_array_elements(d -> 'rounds')) then
    raise exception 'routine_invalid: duplicate round id' using errcode = '22023';
  end if;
  for x in select value from jsonb_each(d -> 'dayOff') loop
    if jsonb_typeof(x) is distinct from 'object' or not private.routine_is_iso(x -> 'at') or jsonb_typeof(x -> 'by') is distinct from 'string' then
      raise exception 'routine_invalid: dayOff entry' using errcode = '22023';
    end if;
  end loop;
  for x in select value from jsonb_each(d -> 'reviewed') loop
    if jsonb_typeof(x) is distinct from 'object' or not private.routine_is_iso(x -> 'at') or jsonb_typeof(x -> 'by') is distinct from 'string' or jsonb_typeof(x -> 'signature') is distinct from 'string' then
      raise exception 'routine_invalid: reviewed entry' using errcode = '22023';
    end if;
  end loop;
end;
$$;

-- A round that was confirmed in the stored version: only setMarks-style edits are allowed, and every change must be
-- explained by new history entries (replayed from the stored marks), the roster only grows by matching changes.
create or replace function private.routine_confirmed_edit_problem(o jsonb, n jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  rid text := o ->> 'id';
  k text;
  e jsonb;
  c jsonb;
  m jsonb := o -> 'marks';
  set_ids text[] := '{}';
  ids jsonb;
  added text;
  base_len int;
begin
  if n is null or n ->> 'state' <> 'confirmed' then return 'cannot be removed or reverted'; end if;
  foreach k in array array['activityId', 'activityName', 'activityKind', 'roundNo', 'origin', 'createdAt', 'confirmedAt', 'confirmedBy'] loop
    if (n -> k) is distinct from (o -> k) then return case when k like 'activity%' or k = 'roundNo' then 'activity cannot change' else k || ' cannot change' end; end if;
  end loop;
  if not private.jsonb_is_prefix(o -> 'history', n -> 'history') then return 'history cannot be rewritten'; end if;
  base_len := jsonb_array_length(o -> 'history');
  for e in select value from jsonb_array_elements(n -> 'history') with ordinality where ordinality > base_len loop
    k := e ->> 'studentId';
    if (m -> k) is distinct from (case when e -> 'before' = 'null'::jsonb then null else e -> 'before' end) then
      return 'history does not match the change for student ' || k;
    end if;
    if e -> 'after' = 'null'::jsonb then
      m := m - k;
    else
      m := m || jsonb_build_object(k, e -> 'after');
      set_ids := set_ids || k;
    end if;
  end loop;
  if m <> n -> 'marks' then return 'marks do not match its history'; end if;

  -- roster snapshot
  if (n -> 'roster' -> 'kind') is distinct from (o -> 'roster' -> 'kind') then return 'roster snapshot cannot be rewritten'; end if;
  if o -> 'roster' ->> 'kind' = 'unknown' then
    return case when n -> 'roster' = o -> 'roster' then null else 'roster snapshot cannot be rewritten' end;
  end if;
  if (n -> 'roster' -> 'capturedAt') is distinct from (o -> 'roster' -> 'capturedAt') or not private.jsonb_is_prefix(o -> 'roster' -> 'changes', n -> 'roster' -> 'changes') then
    return 'roster snapshot cannot be rewritten';
  end if;
  ids := o -> 'roster' -> 'studentIds';
  for c in select value from jsonb_array_elements(coalesce(n -> 'roster' -> 'changes', '[]'::jsonb)) with ordinality
           where ordinality > jsonb_array_length(coalesce(o -> 'roster' -> 'changes', '[]'::jsonb)) loop
    if c ->> 'reason' <> 'marked-after-roster-change' or c ? 'removed' or jsonb_array_length(c -> 'added') = 0 then
      return 'roster change after confirm may only add students that were marked';
    end if;
    for added in select jsonb_array_elements_text(c -> 'added') loop
      if ids ? added or not (added = any (set_ids)) then return 'roster change adds a student without a new mark: ' || added; end if;
      ids := ids || to_jsonb(added);
    end loop;
  end loop;
  if ids <> n -> 'roster' -> 'studentIds' then return 'roster studentIds do not match its changes'; end if;
  foreach k in array set_ids loop
    if not (ids ? k) then return 'roster: marked student is not in the round roster: ' || k; end if;
  end loop;
  return null;
end;
$$;

-- ─── row guards ───────────────────────────────────────────────────────────────────────────────────────────

create or replace function private.routine_guard_row()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  o jsonb;
  n jsonb;
  oa jsonb;
  na jsonb;
  p text;
begin
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from (select auth.uid()) then
      raise exception 'routine_forbidden: owner must be the signed-in user' using errcode = '42501';
    end if;
    if new.version <> 1 then
      raise exception 'routine_version: a new row starts at version 1' using errcode = 'PT409'; -- HTTP 409; never 40001 (PostgREST retries serialization failures)
    end if;
    new.created_at := now();
  else
    if new.owner_id is distinct from old.owner_id or new.classroom_id is distinct from old.classroom_id then
      raise exception 'routine_immutable: owner and room cannot change' using errcode = '42501';
    end if;
    if (to_jsonb(new) -> 'check_date') is distinct from (to_jsonb(old) -> 'check_date') then
      raise exception 'routine_immutable: date cannot change' using errcode = '42501';
    end if;
    if new.version <> old.version + 1 then
      raise exception 'routine_version: expected version % but row is at %', new.version - 1, old.version using errcode = 'PT409'; -- HTTP 409; never 40001 (PostgREST retries serialization failures)
    end if;
    if new.last_mutation_id = old.last_mutation_id then
      raise exception 'routine_version: every change needs a new mutation id' using errcode = 'PT409'; -- HTTP 409; never 40001 (PostgREST retries serialization failures)
    end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();

  if tg_table_name = 'routine_activity_sets' then
    perform private.routine_validate_activities(new.activities);
    if tg_op = 'UPDATE' then
      -- activities are hidden, never deleted or re-kinded; names only grow
      for oa in select value from jsonb_array_elements(old.activities) loop
        select value into na from jsonb_array_elements(new.activities) where value ->> 'id' = oa ->> 'id';
        if na is null then
          raise exception 'routine_history: activity % cannot be removed', oa ->> 'id' using errcode = '23514';
        end if;
        if (na ->> 'kind') is distinct from (oa ->> 'kind') or (na -> 'createdAt') is distinct from (oa -> 'createdAt') then
          raise exception 'routine_history: activity % kind/createdAt cannot change', oa ->> 'id' using errcode = '23514';
        end if;
        if not private.jsonb_is_prefix(oa -> 'names', na -> 'names') then
          raise exception 'routine_history: activity % name history cannot be rewritten', oa ->> 'id' using errcode = '23514';
        end if;
      end loop;
    end if;
  else
    perform private.routine_validate_day(new.doc, new.classroom_id, new.check_date);
    if tg_op = 'UPDATE' then
      for o in select value from jsonb_array_elements(old.doc -> 'rounds') where value ->> 'state' = 'confirmed' loop
        select value into n from jsonb_array_elements(new.doc -> 'rounds') where value ->> 'id' = o ->> 'id';
        p := private.routine_confirmed_edit_problem(o, n);
        if p is not null then
          raise exception 'routine_history: confirmed round % %', o ->> 'id', p using errcode = '23514';
        end if;
      end loop;
    end if;
  end if;
  return new;
end;
$$;

-- ledger: one row per accepted write; unique (owner, mutation) makes a resent mutation fail the whole statement
create or replace function private.routine_write_ledger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_day boolean := tg_table_name = 'routine_check_days';
  rec jsonb := to_jsonb(new); -- the two tables have different columns; read them by name
  body jsonb;
begin
  body := rec -> (case when is_day then 'doc' else 'activities' end);
  insert into public.routine_sync_ledger (owner_id, mutation_id, entity, classroom_id, check_date, version, body, body_hash)
  values (
    new.owner_id,
    new.last_mutation_id,
    case when is_day then 'day' else 'activities' end,
    new.classroom_id,
    case when is_day then (rec ->> 'check_date')::date else null end,
    new.version,
    body,
    md5(body::text)
  );
  return null;
end;
$$;
revoke all on function private.routine_write_ledger() from public;
revoke all on function private.routine_guard_row() from public;

create trigger routine_activity_sets_guard before insert or update on public.routine_activity_sets
  for each row execute function private.routine_guard_row();
create trigger routine_activity_sets_ledger after insert or update on public.routine_activity_sets
  for each row execute function private.routine_write_ledger();
create trigger routine_check_days_guard before insert or update on public.routine_check_days
  for each row execute function private.routine_guard_row();
create trigger routine_check_days_ledger after insert or update on public.routine_check_days
  for each row execute function private.routine_write_ledger();

-- ─── RLS: owner AND current owner of the room, for every command ───────────────────────────────────────────

alter table public.routine_activity_sets enable row level security;
alter table public.routine_check_days enable row level security;
alter table public.routine_sync_ledger enable row level security;

create policy routine_activity_sets_select on public.routine_activity_sets for select to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));
create policy routine_activity_sets_insert on public.routine_activity_sets for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));
create policy routine_activity_sets_update on public.routine_activity_sets for update to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));
-- no delete policy and no delete grant: history is never deleted from the client

create policy routine_check_days_select on public.routine_check_days for select to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));
create policy routine_check_days_insert on public.routine_check_days for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));
create policy routine_check_days_update on public.routine_check_days for update to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));

create policy routine_sync_ledger_select on public.routine_sync_ledger for select to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.classrooms c where c.id = classroom_id and c.user_id = (select auth.uid())));

-- Supabase grants new public tables to anon/authenticated by default — reset to the minimum
revoke all on public.routine_activity_sets, public.routine_check_days, public.routine_sync_ledger from public, anon, authenticated;
grant select, insert, update on public.routine_activity_sets, public.routine_check_days to authenticated;
grant select on public.routine_sync_ledger to authenticated;

-- ─── RPCs (security invoker: RLS + triggers apply) ────────────────────────────────────────────────────────

-- All-or-nothing save of several days. p_items = [{ "date": "YYYY-MM-DD", "expectedVersion": 0|n, "doc": {...}, "mutationId": uuid }]
-- Returns { status: "saved", items: [{date, version, result: "saved"|"duplicate"}] }
--      or { status: "conflict", items: [{date, expectedVersion, serverVersion, serverDoc}] } with NOTHING written.
-- Errors (forbidden / invalid / history / mutation reused) raise → the whole call is rolled back.
create or replace function public.routine_save_days(p_classroom_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  it jsonb;
  d date;
  expected integer;
  mid uuid;
  prior public.routine_sync_ledger%rowtype;
  cur public.routine_check_days%rowtype;
  conflicts jsonb := '[]'::jsonb;
  results jsonb := '[]'::jsonb;
  written integer;
begin
  if uid is null then
    raise exception 'routine_unauthenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 62 then
    raise exception 'routine_invalid: 1–62 items per call' using errcode = '22023';
  end if;
  if not exists (select 1 from public.classrooms c where c.id = p_classroom_id and c.user_id = uid) then
    raise exception 'routine_forbidden: room is not yours' using errcode = '42501';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct value ->> 'date') from jsonb_array_elements(p_items)) then
    raise exception 'routine_invalid: duplicate date in one call' using errcode = '22023';
  end if;

  -- pass 1: lock + compare (nothing is written if any item conflicts)
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) is distinct from 'object' or not private.routine_is_date(it ->> 'date')
       or jsonb_typeof(it -> 'expectedVersion') is distinct from 'number' or (it ->> 'mutationId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'routine_invalid: item needs date, expectedVersion, doc, mutationId' using errcode = '22023';
    end if;
    d := (it ->> 'date')::date;
    expected := (it ->> 'expectedVersion')::integer;
    mid := (it ->> 'mutationId')::uuid;
    if d is null or expected is null or expected < 0 or mid is null or jsonb_typeof(it -> 'doc') is distinct from 'object' then
      raise exception 'routine_invalid: item needs date, expectedVersion, doc, mutationId' using errcode = '22023';
    end if;
    select * into prior from public.routine_sync_ledger l where l.owner_id = uid and l.mutation_id = mid;
    if found then
      if prior.entity = 'day' and prior.classroom_id = p_classroom_id and prior.check_date = d and prior.body_hash = md5((it -> 'doc')::text) then
        continue; -- already applied (resend)
      end if;
      raise exception 'routine_mutation_reused: mutation id already used for different content' using errcode = '23505';
    end if;
    select * into cur from public.routine_check_days t where t.owner_id = uid and t.classroom_id = p_classroom_id and t.check_date = d for update;
    if (found and cur.version <> expected) or (not found and expected <> 0) then
      conflicts := conflicts || jsonb_build_array(jsonb_build_object(
        'date', to_char(d, 'YYYY-MM-DD'), 'expectedVersion', expected,
        'serverVersion', case when found then cur.version else 0 end,
        'serverDoc', case when found then cur.doc else null end));
    end if;
  end loop;
  if jsonb_array_length(conflicts) > 0 then
    return jsonb_build_object('status', 'conflict', 'items', conflicts);
  end if;

  -- pass 2: write (any trigger error rolls back every item)
  for it in select value from jsonb_array_elements(p_items) loop
    d := (it ->> 'date')::date;
    expected := (it ->> 'expectedVersion')::integer;
    mid := (it ->> 'mutationId')::uuid;
    select * into prior from public.routine_sync_ledger l where l.owner_id = uid and l.mutation_id = mid;
    if found then
      results := results || jsonb_build_array(jsonb_build_object('date', to_char(d, 'YYYY-MM-DD'), 'version', prior.version, 'result', 'duplicate'));
      continue;
    end if;
    if expected = 0 then
      insert into public.routine_check_days (owner_id, classroom_id, check_date, doc, version, last_mutation_id)
      values (uid, p_classroom_id, d, it -> 'doc', 1, mid)
      on conflict (owner_id, classroom_id, check_date) do nothing;
    else
      update public.routine_check_days t
      set doc = it -> 'doc', version = expected + 1, last_mutation_id = mid
      where t.owner_id = uid and t.classroom_id = p_classroom_id and t.check_date = d and t.version = expected;
    end if;
    get diagnostics written = row_count;
    if written <> 1 then
      -- a concurrent insert won the race after pass 1: roll everything back, client re-reads and reviews
      raise exception 'routine_conflict_race: % changed during save', to_char(d, 'YYYY-MM-DD') using errcode = 'PT409'; -- HTTP 409; never 40001 (PostgREST retries serialization failures)
    end if;
    results := results || jsonb_build_array(jsonb_build_object('date', to_char(d, 'YYYY-MM-DD'), 'version', expected + 1, 'result', 'saved'));
  end loop;
  return jsonb_build_object('status', 'saved', 'items', results);
end;
$$;

-- Activity set of one room, same contract (expectedVersion 0 = first save)
create or replace function public.routine_save_activities(p_classroom_id uuid, p_expected_version integer, p_activities jsonb, p_mutation_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  prior public.routine_sync_ledger%rowtype;
  cur public.routine_activity_sets%rowtype;
  written integer;
begin
  if uid is null then
    raise exception 'routine_unauthenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.classrooms c where c.id = p_classroom_id and c.user_id = uid) then
    raise exception 'routine_forbidden: room is not yours' using errcode = '42501';
  end if;
  if p_expected_version is null or p_expected_version < 0 or p_mutation_id is null then
    raise exception 'routine_invalid: expectedVersion and mutationId required' using errcode = '22023';
  end if;
  select * into prior from public.routine_sync_ledger l where l.owner_id = uid and l.mutation_id = p_mutation_id;
  if found then
    if prior.entity = 'activities' and prior.classroom_id = p_classroom_id and prior.body_hash = md5(p_activities::text) then
      return jsonb_build_object('status', 'saved', 'version', prior.version, 'result', 'duplicate');
    end if;
    raise exception 'routine_mutation_reused: mutation id already used for different content' using errcode = '23505';
  end if;
  select * into cur from public.routine_activity_sets t where t.owner_id = uid and t.classroom_id = p_classroom_id for update;
  if (found and cur.version <> p_expected_version) or (not found and p_expected_version <> 0) then
    return jsonb_build_object('status', 'conflict', 'expectedVersion', p_expected_version,
      'serverVersion', case when found then cur.version else 0 end, 'serverActivities', case when found then cur.activities else null end);
  end if;
  if p_expected_version = 0 then
    insert into public.routine_activity_sets (owner_id, classroom_id, activities, version, last_mutation_id)
    values (uid, p_classroom_id, p_activities, 1, p_mutation_id)
    on conflict (owner_id, classroom_id) do nothing;
  else
    update public.routine_activity_sets t set activities = p_activities, version = p_expected_version + 1, last_mutation_id = p_mutation_id
    where t.owner_id = uid and t.classroom_id = p_classroom_id and t.version = p_expected_version;
  end if;
  get diagnostics written = row_count;
  if written <> 1 then
    raise exception 'routine_conflict_race: activities changed during save' using errcode = 'PT409'; -- HTTP 409; never 40001 (PostgREST retries serialization failures)
  end if;
  return jsonb_build_object('status', 'saved', 'version', p_expected_version + 1, 'result', 'saved');
end;
$$;

-- One consistent snapshot (STABLE = every query sees the same snapshot) of a room's activities + days in a range
create or replace function public.routine_load_range(p_classroom_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'routine_unauthenticated' using errcode = '28000';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'routine_invalid: range must be 0–62 days' using errcode = '22023';
  end if;
  if not exists (select 1 from public.classrooms c where c.id = p_classroom_id and c.user_id = uid) then
    raise exception 'routine_forbidden: room is not yours' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'activities', (select jsonb_build_object('version', a.version, 'activities', a.activities)
                   from public.routine_activity_sets a where a.owner_id = uid and a.classroom_id = p_classroom_id),
    'days', coalesce((select jsonb_agg(jsonb_build_object('date', to_char(t.check_date, 'YYYY-MM-DD'), 'version', t.version, 'doc', t.doc) order by t.check_date)
                      from public.routine_check_days t
                      where t.owner_id = uid and t.classroom_id = p_classroom_id and t.check_date between p_from and p_to), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.routine_save_days(uuid, jsonb) from public, anon;
revoke all on function public.routine_save_activities(uuid, integer, jsonb, uuid) from public, anon;
revoke all on function public.routine_load_range(uuid, date, date) from public, anon;
grant execute on function public.routine_save_days(uuid, jsonb) to authenticated;
grant execute on function public.routine_save_activities(uuid, integer, jsonb, uuid) to authenticated;
grant execute on function public.routine_load_range(uuid, date, date) to authenticated;
-- validation helpers run inside the caller's statement (trigger + RPC), so authenticated keeps EXECUTE;
-- the private schema is not exposed by the API, so they cannot be called as RPCs
revoke all on function private.jsonb_is_prefix(jsonb, jsonb) from public;
revoke all on function private.routine_is_iso(jsonb) from public;
revoke all on function private.routine_is_date(text) from public;
revoke all on function private.routine_is_str_array(jsonb) from public;
revoke all on function private.routine_mark_problem(text, jsonb) from public;
revoke all on function private.routine_roster_problem(jsonb) from public;
revoke all on function private.routine_round_problem(jsonb) from public;
revoke all on function private.routine_activity_problem(jsonb) from public;
revoke all on function private.routine_validate_activities(jsonb) from public;
revoke all on function private.routine_validate_day(jsonb, uuid, date) from public;
revoke all on function private.routine_confirmed_edit_problem(jsonb, jsonb) from public;
grant execute on function private.jsonb_is_prefix(jsonb, jsonb) to authenticated;
grant execute on function private.routine_is_iso(jsonb) to authenticated;
grant execute on function private.routine_is_date(text) to authenticated;
grant execute on function private.routine_is_str_array(jsonb) to authenticated;
grant execute on function private.routine_mark_problem(text, jsonb) to authenticated;
grant execute on function private.routine_roster_problem(jsonb) to authenticated;
grant execute on function private.routine_round_problem(jsonb) to authenticated;
grant execute on function private.routine_activity_problem(jsonb) to authenticated;
grant execute on function private.routine_validate_activities(jsonb) to authenticated;
grant execute on function private.routine_validate_day(jsonb, uuid, date) to authenticated;
grant execute on function private.routine_confirmed_edit_problem(jsonb, jsonb) to authenticated;

commit;
