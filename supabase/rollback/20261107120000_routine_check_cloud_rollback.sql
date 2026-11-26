-- SYSTEM-12A / R7A rollback for 20261107120000_routine_check_cloud.sql (PROPOSAL — NOT APPLIED)
-- Two stages. Run stage 1 first; run stage 2 only after the owner confirms the backup tables are complete.
-- Neither stage touches classrooms / students / attendance or their policies.

-- ── Stage 1: SOFT rollback — stop all client access, keep every row ─────────────────────────────────────
begin;
drop function if exists public.routine_save_days(uuid, jsonb);
drop function if exists public.routine_save_activities(uuid, integer, jsonb, uuid);
drop function if exists public.routine_load_range(uuid, date, date);
revoke all on public.routine_activity_sets, public.routine_check_days, public.routine_sync_ledger from anon, authenticated;
-- backup copies in the private schema (not exposed by the API)
create table if not exists private.routine_check_days_backup_r7a as table public.routine_check_days;
create table if not exists private.routine_activity_sets_backup_r7a as table public.routine_activity_sets;
create table if not exists private.routine_sync_ledger_backup_r7a as table public.routine_sync_ledger;
commit;

-- Verify before stage 2 (counts must match):
--   select (select count(*) from public.routine_check_days) = (select count(*) from private.routine_check_days_backup_r7a),
--          (select count(*) from public.routine_activity_sets) = (select count(*) from private.routine_activity_sets_backup_r7a),
--          (select count(*) from public.routine_sync_ledger) = (select count(*) from private.routine_sync_ledger_backup_r7a);

-- ── Stage 2: HARD rollback — remove the new objects (backups in private.* stay) ─────────────────────────
-- begin;
-- drop table if exists public.routine_check_days;
-- drop table if exists public.routine_activity_sets;
-- drop table if exists public.routine_sync_ledger;
-- drop function if exists private.routine_write_ledger();
-- drop function if exists private.routine_guard_row();
-- drop function if exists private.routine_confirmed_edit_problem(jsonb, jsonb);
-- drop function if exists private.routine_validate_day(jsonb, uuid, date);
-- drop function if exists private.routine_validate_activities(jsonb);
-- drop function if exists private.routine_activity_problem(jsonb);
-- drop function if exists private.routine_round_problem(jsonb);
-- drop function if exists private.routine_roster_problem(jsonb);
-- drop function if exists private.routine_mark_problem(text, jsonb);
-- drop function if exists private.routine_is_str_array(jsonb);
-- drop function if exists private.routine_is_date(text);
-- drop function if exists private.routine_is_iso(jsonb);
-- drop function if exists private.jsonb_is_prefix(jsonb, jsonb);
-- commit;
-- The private schema itself is left in place (it may hold other objects and the backups).
