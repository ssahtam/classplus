// npx tsx --test src/lib/server-store.test.ts
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  MISSING,
  ServerStoreError,
  insertLeave,
  isMissingRelation,
  listLeaves,
  markSlipRefsUsed,
  setServerStoreClientForTests,
} from "./server-store";

type Res = { data: unknown; error: { code?: string; message?: string } | null; status?: number };

/** fake PostgREST builder: ทุก method คืนตัวเอง, await ได้ผล `res` */
function fakeClient(res: Res, seen: string[] = []) {
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "insert", "upsert", "update", "delete", "eq", "order", "limit", "maybeSingle"]) {
    builder[m] = (...args: unknown[]) => {
      seen.push(`${m}:${JSON.stringify(args[0] ?? "")}`);
      return builder;
    };
  }
  builder.then = (ok: (v: Res) => unknown) => Promise.resolve(res).then(ok);
  return { from: (t: string) => (seen.push(`from:${t}`), builder), rpc: async () => res };
}

afterEach(() => setServerStoreClientForTests(null));

describe("server-store", () => {
  it("detects missing tables/functions", () => {
    assert.equal(isMissingRelation({ code: "PGRST205" }), true);
    assert.equal(isMissingRelation({ code: "42P01" }), true);
    assert.equal(isMissingRelation({ code: "PGRST202" }), true);
    assert.equal(isMissingRelation({ code: "23505" }), false);
    assert.equal(isMissingRelation({ code: "42501", message: "new row violates row-level security policy" }), false);
    assert.equal(isMissingRelation(null), false);
  });

  it("missing migration → MISSING (route falls back to memory)", async () => {
    setServerStoreClientForTests(async () => fakeClient({ data: null, error: { code: "PGRST205", message: "Could not find the table" }, status: 404 }));
    assert.equal(await markSlipRefsUsed(["THQR-abcdef12"]), MISSING);
    assert.equal(await listLeaves(), MISSING);
  });

  it("unique violation → used / exists", async () => {
    setServerStoreClientForTests(async () => fakeClient({ data: null, error: { code: "23505", message: "duplicate key" } }));
    assert.equal(await markSlipRefsUsed(["THQR-abcdef12", "fp-12345678"]), "used");
    assert.equal(await insertLeave({ id: "leave-1-aaaa", class_id: "c", payload: {} }), "exists");
  });

  it("ok path inserts deduped refs (≥ 8 chars)", async () => {
    const seen: string[] = [];
    setServerStoreClientForTests(async () => fakeClient({ data: null, error: null }, seen));
    assert.equal(await markSlipRefsUsed(["THQR-abcdef12", "THQR-abcdef12", "short"]), "ok");
    assert.ok(seen.includes(`insert:${JSON.stringify([{ ref: "THQR-abcdef12" }])}`), seen.join(" | "));
  });

  it("other errors (e.g. RLS) throw instead of silently using memory", async () => {
    setServerStoreClientForTests(async () => fakeClient({ data: null, error: { code: "42501", message: "permission denied" } }));
    await assert.rejects(listLeaves(), ServerStoreError);
  });
});
