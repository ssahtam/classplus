// TEST ONLY — local Postgres (PGlite) with Supabase's auth shim, the repo schema.sql and the routine-check migration.
// Not Live: no network, no real data, no keys. Callers act through `as(user, fn)` = authenticated (or anon / expired session).
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const ROOT = process.cwd();
export const readSql = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
export const MIGRATION_FILE = "supabase/migrations/20261107120000_routine_check_cloud.sql";
export const ROLLBACK_FILE = "supabase/rollback/20261107120000_routine_check_cloud_rollback.sql";

export const A = "aaaaaaaa-1111-4000-8000-00000000000a";
export const B = "bbbbbbbb-2222-4000-8000-00000000000b";
export type Who = typeof A | typeof B | "anon" | "expired";

export type SaveItem = { date: string; version?: number; result?: string; expectedVersion?: number; serverVersion?: number; serverDoc?: unknown };
export type RpcOut = {
  status: string;
  items: SaveItem[];
  days: Array<{ date: string; version: number; doc: unknown }>;
  activities: { version: number; activities: unknown } | null;
  version: number;
  serverVersion: number;
};

/** shim + schema.sql + seed (users, rooms, students) [+ hook] + migration */
export async function setupDb(seed: string, beforeMigration?: (db: PGlite) => Promise<void>) {
  const db = await PGlite.create();
  await db.exec(readSql("supabase/tests/supabase-auth-shim.sql"));
  await db.exec(readSql("schema.sql"));
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@test.local'), ('${B}', 'b@test.local');`);
  await db.exec(seed);
  if (beforeMigration) await beforeMigration(db);
  await db.exec(readSql(MIGRATION_FILE));
  return harness(db);
}

export function harness(db: PGlite) {
  async function as<T>(who: Who, fn: () => Promise<T>): Promise<T> {
    const claims = who === "anon" || who === "expired" ? "" : JSON.stringify({ sub: who, role: "authenticated" });
    await db.query("select set_config('request.jwt.claims', $1, false)", [claims]);
    await db.exec(who === "anon" ? "set role anon" : "set role authenticated");
    try {
      return await fn();
    } finally {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claims', '', false)");
    }
  }
  async function rpc(name: string, args: unknown[]): Promise<RpcOut> {
    const ph = args.map((_, i) => `$${i + 1}`).join(", ");
    const r = await db.query<{ r: unknown }>(`select public.${name}(${ph}) as r`, args);
    return r.rows[0].r as RpcOut;
  }
  async function count(table: string, where = "true", args: unknown[] = []) {
    const r = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where ${where}`, args);
    return r.rows[0].n;
  }
  const item = (doc: { date: string }, expectedVersion: number, mutationId: string = randomUUID()) => ({ date: doc.date, expectedVersion, doc, mutationId });
  const save = (room: string, items: unknown[]) => rpc("routine_save_days", [room, JSON.stringify(items)]);
  /** rows + versions + ledger size, read as the database owner (to prove a refused write left nothing) */
  const fingerprint = async () =>
    JSON.stringify({
      days: (await db.query("select owner_id, classroom_id, check_date, version, md5(doc::text) h from public.routine_check_days order by 1, 2, 3")).rows,
      acts: (await db.query("select owner_id, classroom_id, version, md5(activities::text) h from public.routine_activity_sets order by 1, 2")).rows,
      ledger: await count("public.routine_sync_ledger"),
    });
  return { db, as, rpc, count, item, save, fingerprint };
}

export async function rejectsWith(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  if (!err) throw new Error(`expected rejection matching ${re}, but the call succeeded`);
  const msg = String((err as Error).message);
  if (!re.test(msg)) throw new Error(`rejection "${msg}" does not match ${re}`);
}
