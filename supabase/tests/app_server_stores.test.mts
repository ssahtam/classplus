// TEST ONLY (PGlite): RLS ของ 20261120130000_app_server_stores.sql + rollback
// ใช้: npx tsx --test supabase/tests/app_server_stores.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { A, B, setupDb, readSql } from "./pglite-harness";

const MIGRATION = "supabase/migrations/20261120130000_app_server_stores.sql";
const ROLLBACK = "supabase/rollback/20261120130000_app_server_stores_rollback.sql";

async function fresh() {
  let db!: PGlite;
  await setupDb(`insert into public.classrooms (id, room_name, subject_name, user_id) values
    ('11111111-0000-4000-8000-000000000001', 'A-room', 'math', '${A}'),
    ('22222222-0000-4000-8000-000000000002', 'B-room', 'math', '${B}');`, async (raw) => { db = raw; });
  await db.exec(readSql(MIGRATION));
  await db.exec(`insert into public.app_admins(email) values ('b@test.local')`); // B = admin
  const as = async <T,>(who: string, fn: () => Promise<T>) => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [who === "anon" ? "" : JSON.stringify({ sub: who, role: "authenticated" })]);
    await db.exec(who === "anon" ? "set role anon" : "set role authenticated");
    try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claims', '', false)"); }
  };
  const fails = async (p: Promise<unknown>) => { await assert.rejects(p); };
  return { db, as, fails };
}

const slip = (id: string, ref: string) => `insert into public.payment_slip_orders(order_id, customer_name, tier, amount, plan_name, trans_ref, slip_data_url)
  values ('${id}', 'ครู', 'LIFE', 590, 'LIFE', '${ref}', 'data:image/png;base64,AA')`;

test("payment slip orders: owner inserts pending only, sees own; admin lists and approves", async () => {
  const { db, as, fails } = await fresh();
  await as(A, () => db.exec(slip("CP-PEND-AAA111", "ref-a-1")));
  await fails(as(A, () => db.exec(`insert into public.payment_slip_orders(order_id, customer_name, tier, amount, plan_name, trans_ref, slip_data_url, status, license_key)
    values ('CP-PEND-AAA112', 'x', 'LIFE', 590, 'x', 'r', 'data:image/png;base64,AA', 'approved', 'KEY')`)));
  await fails(as("anon", () => db.exec(slip("CP-PEND-ANON01", "ref-anon"))));
  assert.equal((await as(A, () => db.query("select 1 from public.payment_slip_orders"))).rows.length, 1);
  // owner cannot approve own order (RLS update = admin only → 0 rows)
  const self = await as(A, () => db.query("update public.payment_slip_orders set status='approved', license_key='K' where order_id='CP-PEND-AAA111' returning 1"));
  assert.equal(self.rows.length, 0);
  // admin B sees and approves
  assert.equal((await as(B, () => db.query("select 1 from public.payment_slip_orders"))).rows.length, 1);
  const ok = await as(B, () => db.query("update public.payment_slip_orders set status='approved', license_key='KEY-1', reviewed_at=now() where order_id='CP-PEND-AAA111' returning license_key"));
  assert.equal(ok.rows.length, 1);
  // admin cannot change other columns (column grant)
  await fails(as(B, () => db.exec("update public.payment_slip_orders set amount=1 where order_id='CP-PEND-AAA111'")));
});

test("used slip refs: unique across users, invisible to clients", async () => {
  const { db, as, fails } = await fresh();
  await as(A, () => db.exec("insert into public.payment_used_slip_refs(ref) values ('THQR-ref-0001')"));
  await fails(as(B, () => db.exec("insert into public.payment_used_slip_refs(ref) values ('THQR-ref-0001')")));
  await fails(as(A, () => db.query("select * from public.payment_used_slip_refs")));
  await fails(as("anon", () => db.exec("insert into public.payment_used_slip_refs(ref) values ('THQR-ref-0002')")));
});

test("leave requests: parent submits pending; owner teacher reads/approves; others cannot; status rpc is minimal", async () => {
  const { db, as, fails } = await fresh();
  const ins = (id: string, cls: string, status = "pending") =>
    db.exec(`insert into public.leave_requests(id, class_id, payload, status) values ('${id}', '${cls}', '{"studentName":"x","parentPhone":"080"}', '${status}')`);
  await as("anon", () => ins("leave-111-aaaa", "11111111-0000-4000-8000-000000000001"));
  await fails(as("anon", () => ins("leave-112-aaaa", "11111111-0000-4000-8000-000000000001", "approved")));
  await fails(as("anon", () => db.query("select * from public.leave_requests")));
  assert.equal((await as(B, () => db.query("select 1 from public.leave_requests"))).rows.length, 0);
  assert.equal((await as(A, () => db.query("select payload from public.leave_requests"))).rows.length, 1);
  const upB = await as(B, () => db.query("update public.leave_requests set status='approved' returning 1"));
  assert.equal(upB.rows.length, 0);
  const upA = await as(A, () => db.query("update public.leave_requests set status='approved', reviewed_at=now() returning 1"));
  assert.equal(upA.rows.length, 1);
  const st = await as("anon", () => db.query<Record<string, unknown>>("select * from public.leave_request_status('leave-111-aaaa')"));
  assert.equal(st.rows[0].status, "approved");
  assert.equal("payload" in st.rows[0], false);
});

test("school hub per owner; registered teachers admin only", async () => {
  const { db, as, fails } = await fresh();
  await as(A, () => db.exec(`insert into public.app_school_hub(school_teachers) values ('[{"id":"t1"}]')`));
  assert.equal((await as(B, () => db.query("select 1 from public.app_school_hub"))).rows.length, 0);
  await fails(as(A, () => db.exec(`insert into public.app_school_hub(owner_id) values ('${B}')`)));
  await fails(as(A, () => db.exec(`insert into public.app_registered_teachers(teachers) values ('[]')`)));
  await as(B, () => db.exec(`insert into public.app_registered_teachers(teachers) values ('[{"id":"x"}]')`));
  assert.equal((await as(A, () => db.query("select 1 from public.app_registered_teachers"))).rows.length, 0);
  assert.equal((await as(B, () => db.query("select 1 from public.app_registered_teachers"))).rows.length, 1);
  assert.equal((await as(A, () => db.query<{ is_app_admin: boolean }>("select public.is_app_admin()"))).rows[0].is_app_admin, false);
  assert.equal((await as(B, () => db.query<{ is_app_admin: boolean }>("select public.is_app_admin()"))).rows[0].is_app_admin, true);
  await fails(as("anon", () => db.query("select public.is_app_admin()")));
});

test("rollback removes everything", async () => {
  const { db } = await fresh();
  await db.exec(readSql(ROLLBACK));
  const left = await db.query("select table_name from information_schema.tables where table_schema='public' and table_name in ('app_admins','payment_slip_orders','payment_used_slip_refs','leave_requests','app_school_hub','app_registered_teachers')");
  assert.equal(left.rows.length, 0);
});
