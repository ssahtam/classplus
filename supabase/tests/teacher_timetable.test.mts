// TEST ONLY (PGlite): RLS ของ 20261126120000_teacher_timetable.sql + rollback
// ใช้: npx tsx --test supabase/tests/teacher_timetable.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { A, B, setupDb, readSql } from "./pglite-harness";

const MIGRATION = "supabase/migrations/20261126120000_teacher_timetable.sql";
const ROLLBACK = "supabase/rollback/20261126120000_teacher_timetable_rollback.sql";

async function fresh() {
  let db!: PGlite;
  await setupDb("", async (raw) => { db = raw; });
  await db.exec(readSql(MIGRATION));
  const as = async <T,>(who: string, fn: () => Promise<T>) => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [who === "anon" ? "" : JSON.stringify({ sub: who, role: "authenticated" })]);
    await db.exec(who === "anon" ? "set role anon" : "set role authenticated");
    try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claims', '', false)"); }
  };
  return { db, as };
}

test("owner-only: each teacher reads and writes only their own timetable; anon has nothing", async () => {
  const { db, as } = await fresh();
  await as(A, () => db.exec(`insert into public.teacher_timetables(doc) values ('{"v":1,"slots":{}}')`));
  await as(B, () => db.exec(`insert into public.teacher_timetables(doc) values ('{"v":1,"slots":{"1-p1":{"subject":"B"}}}')`));
  assert.equal((await as(A, () => db.query("select owner_id from public.teacher_timetables"))).rows.length, 1);
  const bTriesA = await as(B, () => db.query(`update public.teacher_timetables set doc = '{"hacked":true}' where owner_id = '${A}' returning 1`));
  assert.equal(bTriesA.rows.length, 0, "cannot update someone else's row");
  await assert.rejects(as(B, () => db.exec(`insert into public.teacher_timetables(owner_id, doc) values ('${A}', '{}')`)), "cannot insert for someone else");
  await assert.rejects(as("anon", () => db.query("select * from public.teacher_timetables")));
  const anonGrants = await db.query("select 1 from information_schema.role_table_grants where grantee = 'anon' and table_name = 'teacher_timetables'");
  assert.equal(anonGrants.rows.length, 0);
  // version check pattern used by the app: update only when version matches
  const ok = await as(A, () => db.query(`update public.teacher_timetables set doc = '{"v":1,"slots":{"x":1}}', version = version + 1 where owner_id = '${A}' and version = 1 returning version`));
  assert.equal(ok.rows.length, 1);
  const stale = await as(A, () => db.query(`update public.teacher_timetables set doc = '{}', version = version + 1 where owner_id = '${A}' and version = 1 returning version`));
  assert.equal(stale.rows.length, 0, "stale version does not overwrite");
});

test("doc must be an object of reasonable size; rollback removes the table", async () => {
  const { db, as } = await fresh();
  await assert.rejects(as(A, () => db.exec(`insert into public.teacher_timetables(doc) values ('[]')`)));
  await db.exec(readSql(ROLLBACK));
  const left = await db.query("select 1 from pg_tables where tablename = 'teacher_timetables'");
  assert.equal(left.rows.length, 0);
});
