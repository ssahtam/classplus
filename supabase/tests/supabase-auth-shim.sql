-- TEST ONLY (PGlite / plain Postgres): the minimum of Supabase's auth + role setup that the migration relies on.
-- Never run against a real Supabase project (it already has these objects).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table auth.users (id uuid primary key, email text);
-- same semantics as Supabase: subject of the request JWT, null when there is no session
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase grants every new public table/function to the API roles by default; the migration must revoke what it does not need
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
