-- Rollback ของ 20261122130000_lock_handle_new_user.sql (คืนสิทธิ์เดิม: PUBLIC เรียกได้)
do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'handle_new_user' and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    grant execute on function public.handle_new_user() to public;
  end if;
end $$;
