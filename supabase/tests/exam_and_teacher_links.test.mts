// TEST ONLY (PGlite): RLS ของ 20261120150000_exam_and_teacher_links.sql + rollback
// ใช้: npx tsx --test supabase/tests/exam_and_teacher_links.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { A, B, setupDb, readSql } from "./pglite-harness";

async function fresh() {
  let db!: PGlite;
  await setupDb("select 1;", async (raw) => { db = raw; });
  await db.exec(readSql("supabase/migrations/20261120150000_exam_and_teacher_links.sql"));
  const as = async <T,>(who: string, fn: () => Promise<T>) => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [who === "anon" ? "" : JSON.stringify({ sub: who, role: "authenticated" })]);
    await db.exec(who === "anon" ? "set role anon" : "set role authenticated");
    try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claims', '', false)"); }
  };
  return { db, as };
}

test("exam links: owner only (answer keys never visible to others or anon)", async () => {
  const { db, as } = await fresh();
  await as(A, () => db.exec(`insert into public.exam_links(exam_id, config) values ('ex1', '{"answerKey":["A"]}')`));
  assert.equal((await as(B, () => db.query("select 1 from public.exam_links"))).rows.length, 0);
  assert.equal((await as(A, () => db.query("select 1 from public.exam_links"))).rows.length, 1);
  await assert.rejects(as("anon", () => db.query("select 1 from public.exam_links")));
  await assert.rejects(as(B, () => db.exec(`insert into public.exam_links(owner_id, exam_id, config) values ('${A}', 'ex2', '{}')`)));
});

test("teacher link pages: public read, only owner writes, slug unique", async () => {
  const { db, as } = await fresh();
  await as(A, () => db.exec(`insert into public.teacher_link_pages(slug, config) values ('kru-a', '{"name":"A"}')`));
  assert.equal((await as("anon", () => db.query("select config from public.teacher_link_pages where slug='kru-a'"))).rows.length, 1);
  await assert.rejects(as(B, () => db.exec(`insert into public.teacher_link_pages(slug, config) values ('kru-a', '{"name":"B"}')`)));
  const upd = await as(B, () => db.query(`update public.teacher_link_pages set config='{"name":"hijack"}' where slug='kru-a' returning 1`));
  assert.equal(upd.rows.length, 0);
  const del = await as(B, () => db.query(`delete from public.teacher_link_pages where slug='kru-a' returning 1`));
  assert.equal(del.rows.length, 0);
  await assert.rejects(as("anon", () => db.exec(`insert into public.teacher_link_pages(slug, owner_id, config) values ('x', '${A}', '{}')`)));
});

test("rollback removes both tables", async () => {
  const { db } = await fresh();
  await db.exec(readSql("supabase/rollback/20261120150000_exam_and_teacher_links_rollback.sql"));
  const left = await db.query("select 1 from information_schema.tables where table_schema='public' and table_name in ('exam_links','teacher_link_pages')");
  assert.equal(left.rows.length, 0);
});
