// TEST ONLY (PGlite): RLS + RPC ของ 20261122120000_research_stats.sql + rollback
// ใช้: npx tsx --test supabase/tests/research_stats.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { A, B, setupDb, readSql } from "./pglite-harness";

const STORES = "supabase/migrations/20261120130000_app_server_stores.sql";
const MIGRATION = "supabase/migrations/20261122120000_research_stats.sql";
const ROLLBACK = "supabase/rollback/20261122120000_research_stats_rollback.sql";
const C = "cccccccc-3333-4000-8000-00000000000c";

async function fresh() {
  let db!: PGlite;
  await setupDb("", async (raw) => { db = raw; });
  await db.exec(readSql(STORES));
  await db.exec(readSql(MIGRATION));
  await db.exec(`insert into auth.users(id, email) values ('${C}', 'c@test.local') on conflict do nothing`);
  await db.exec(`insert into public.app_admins(email) values ('b@test.local')`); // B = ผู้ดูแล
  const as = async <T,>(who: string, fn: () => Promise<T>) => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [who === "anon" ? "" : JSON.stringify({ sub: who, role: "authenticated" })]);
    await db.exec(who === "anon" ? "set role anon" : "set role authenticated");
    try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claims', '', false)"); }
  };
  const rid = async (who: string) =>
    (await as(who, () => db.query<{ research_id: string }>("select research_id from public.research_consent"))).rows[0]?.research_id;
  const consent = (who: string, yes = true, bg = "{}") =>
    as(who, () => db.exec(`insert into public.research_consent(user_id, consented, consent_version, background) values ('${who}', ${yes}, 'v1', '${bg}')`));
  const ev = (who: string, r: string, event = "page_view", props = '{"section":"today"}', at = "now()") =>
    as(who, () => db.exec(`insert into public.usage_events(research_id, event, props, occurred_at) values ('${r}', '${event}', '${props}', ${at})`));
  return { db, as, rid, consent, ev };
}

test("grants: anon has nothing; RLS on; no open policies", async () => {
  const { db } = await fresh();
  const anon = await db.query("select table_name from information_schema.role_table_grants where grantee = 'anon' and table_name in ('research_consent','usage_events','survey_responses')");
  assert.deepEqual(anon.rows, []);
  const rls = await db.query<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relname in ('research_consent','usage_events','survey_responses')");
  assert.equal(rls.rows.length, 3);
  assert.ok(rls.rows.every((r) => r.relrowsecurity));
  const open = await db.query("select policyname from pg_policies where tablename in ('research_consent','usage_events','survey_responses') and (qual = 'true' or with_check = 'true')");
  assert.deepEqual(open.rows, []);
});

test("events: only after consent, only own research id, never readable by teachers; anon blocked", async () => {
  const { db, as, rid, consent, ev } = await fresh();
  await assert.rejects(ev(A, "00000000-0000-4000-8000-000000000000"), "no consent → no insert");
  await consent(A);
  await consent(C, false); // ปฏิเสธ
  const ra = await rid(A);
  const rc = await rid(C);
  assert.ok(ra && rc && ra !== rc);
  await ev(A, ra);
  await assert.rejects(ev(C, rc), "declined → no insert");
  await assert.rejects(ev(C, ra), "someone else's research id");
  await assert.rejects(ev(A, ra, "page_view", "{}", "now() - interval '3 days'"), "old timestamps rejected");
  await assert.rejects(ev(A, ra, "Bad Name!"), "event name pattern");
  await assert.rejects(as(A, () => db.query("select * from public.usage_events")), "teachers cannot read events");
  await assert.rejects(as("anon", () => db.exec(`insert into public.usage_events(research_id, event) values ('${ra}', 'page_view')`)));
  // ความยินยอมของคนอื่นมองไม่เห็น
  assert.equal((await as(C, () => db.query("select 1 from public.research_consent"))).rows.length, 1);
  // ห้ามเปลี่ยน research_id เอง (ไม่มีสิทธิ์คอลัมน์)
  await assert.rejects(as(A, () => db.exec(`update public.research_consent set research_id = gen_random_uuid() where user_id = '${A}'`)));
});

test("SUS: score formula, one answer per teacher, answers 1–5 × 10 only", async () => {
  const { db, as, rid, consent } = await fresh();
  await consent(A);
  const ra = await rid(A);
  const best = (await db.query<{ s: string }>("select public.sus_score(array[5,1,5,1,5,1,5,1,5,1]::smallint[]) s")).rows[0].s;
  const mid = (await db.query<{ s: string }>("select public.sus_score(array[3,3,3,3,3,3,3,3,3,3]::smallint[]) s")).rows[0].s;
  assert.equal(Number(best), 100);
  assert.equal(Number(mid), 50);
  const sus = (a: string) => as(A, () => db.exec(`insert into public.survey_responses(research_id, survey, answers, comment) values ('${ra}', 'sus_v1', '${a}', 'ok')`));
  await assert.rejects(sus("{1,2,3}"));
  await assert.rejects(sus("{1,2,3,4,5,6,1,2,3,4}"));
  await sus("{4,2,4,2,4,2,4,2,4,2}");
  await assert.rejects(sus("{4,2,4,2,4,2,4,2,4,2}"), "only once");
  assert.equal((await as(A, () => db.query("select survey from public.survey_responses"))).rows.length, 1);
});

test("summary/export: admin only; counts consenting teachers only", async () => {
  const { db, as, rid, consent, ev } = await fresh();
  await consent(A, true, '{"level":"primary"}');
  await consent(B, true);
  await consent(C, false);
  const ra = await rid(A);
  const rb = await rid(B);
  await ev(A, ra, "page_view", '{"section":"classroom"}');
  await ev(A, ra, "attendance_saved", '{}');
  await ev(A, ra, "active_time", '{"sec":120}');
  await ev(B, rb, "page_view", '{"section":"classroom"}');
  await as(A, () => db.exec(`insert into public.survey_responses(research_id, survey, answers) values ('${ra}', 'sus_v1', '{4,2,4,2,4,2,4,2,4,2}')`));
  await assert.rejects(as(A, () => db.query("select public.research_summary(current_date - 1, current_date + 1)")), "teacher cannot read summary");
  await assert.rejects(as(A, () => db.query("select * from public.research_export(current_date - 1, current_date + 1)")));
  const s = (await as(B, () => db.query<{ s: any }>("select public.research_summary(current_date - 1, current_date + 1) s"))).rows[0].s;
  assert.equal(s.consent.active, 2);
  assert.equal(s.consent.declined, 1);
  assert.equal(s.active_teachers, 2);
  const cls = s.features.find((f: any) => f.event === "page_view" && f.section === "classroom");
  assert.equal(cls.count, 2);
  assert.equal(cls.teachers, 2);
  assert.equal(s.active_minutes.total, 2);
  assert.equal(s.sus.responses, 1);
  assert.equal(Number(s.sus.mean), 75);
  assert.deepEqual(s.background.level, { primary: 1 });
  const rows = (await as(B, () => db.query("select * from public.research_export(current_date - 1, current_date + 1)"))).rows;
  assert.equal(rows.length, 4);
  const sus = (await as(B, () => db.query<{ score: string }>("select * from public.research_export_sus()"))).rows;
  assert.equal(Number(sus[0].score), 75);
});

test("withdraw: stops collection; with delete, removes events and survey", async () => {
  const { db, as, rid, consent, ev } = await fresh();
  await consent(A, true, '{"level":"primary"}');
  const ra = await rid(A);
  await ev(A, ra);
  await as(A, () => db.exec(`insert into public.survey_responses(research_id, survey, answers) values ('${ra}', 'sus_v1', '{3,3,3,3,3,3,3,3,3,3}')`));
  await as(A, () => db.query("select public.research_withdraw(true)"));
  await assert.rejects(ev(A, ra), "withdrawn → no insert");
  assert.equal(Number((await db.query<{ n: string }>(`select count(*) n from public.usage_events where research_id = '${ra}'`)).rows[0].n), 0);
  assert.equal(Number((await db.query<{ n: string }>(`select count(*) n from public.survey_responses where research_id = '${ra}'`)).rows[0].n), 0);
  const row = (await db.query<{ consented: boolean; background: object }>(`select consented, background from public.research_consent where user_id = '${A}'`)).rows[0];
  assert.equal(row.consented, false);
  assert.deepEqual(row.background, {});
});

test("rollback removes every research object", async () => {
  const { db } = await fresh();
  await db.exec(readSql(ROLLBACK));
  const left = await db.query("select tablename from pg_tables where tablename in ('research_consent','usage_events','survey_responses')");
  assert.deepEqual(left.rows, []);
  const fns = await db.query("select proname from pg_proc where proname like 'research_%' or proname = 'sus_score'");
  assert.deepEqual(fns.rows, []);
});
