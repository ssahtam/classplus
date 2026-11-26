// SYSTEM-2A: fetchAllPages ต้องคืนผลสำเร็จเฉพาะเมื่อพิสูจน์ได้ว่าครบตาม count
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fetchAllPages, type PageResponse } from "./fetch-all-pages";

type Row = { id: string };
const rows = (n: number, start = 0): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${start + i}` }));
const keyOf = (r: Row) => r.id;

/** server จำลองที่ตัดผลที่ cap แถว (เหมือน db-max-rows) */
function server(all: Row[], cap: number, tweak?: (page: number, res: PageResponse<Row>) => PageResponse<Row>) {
  let page = 0;
  const calls: Array<[number, number]> = [];
  const build = async (from: number, to: number) => {
    calls.push([from, to]);
    const res: PageResponse<Row> = { data: all.slice(from, Math.min(to + 1, from + cap)), error: null, count: all.length };
    return tweak ? tweak(page++, res) : (page++, res);
  };
  return { build, calls };
}

describe("fetchAllPages", () => {
  it("server ตัดที่ 2 แถวแม้ขอ 1000 → วนจนครบ 5 และเดิน offset ตามแถวที่ได้จริง", async () => {
    const s = server(rows(5), 2);
    const r = await fetchAllPages(s.build, { keyOf });
    assert.ok(r.ok);
    assert.deepEqual(r.ok && r.rows.map((x) => x.id), ["r0", "r1", "r2", "r3", "r4"]);
    assert.deepEqual(s.calls.map((c) => c[0]), [0, 2, 4]);
  });

  it("ไม่มีแถว (count 0) → สำเร็จว่าง ด้วยคำขอเดียว", async () => {
    const s = server([], 2);
    const r = await fetchAllPages(s.build, { keyOf });
    assert.deepEqual(r, { ok: true, rows: [] });
    assert.equal(s.calls.length, 1);
  });

  it("หน้าถัดไป error → ไม่คืนผลบางส่วน", async () => {
    const s = server(rows(5), 2, (p, res) => (p === 1 ? { data: null, error: { message: "x" }, count: null } : res));
    const r = await fetchAllPages(s.build, { keyOf });
    assert.equal(r.ok, false);
    assert.ok(!("rows" in r));
  });

  it("ไม่มี count (พิสูจน์ความครบไม่ได้) → incomplete", async () => {
    const s = server(rows(3), 5, (_p, res) => ({ ...res, count: null }));
    const r = await fetchAllPages(s.build, { keyOf });
    assert.equal(r.ok === false && r.reason, "incomplete");
  });

  it("count เปลี่ยนระหว่างโหลด / แถวซ้ำข้ามหน้า / หน้าว่างก่อนครบ → incomplete", async () => {
    const drift = server(rows(4), 2, (p, res) => (p === 1 ? { ...res, count: 5 } : res));
    assert.equal((await fetchAllPages(drift.build, { keyOf })).ok, false);
    const dup = server(rows(4), 2, (p, res) => (p === 1 ? { ...res, data: rows(2, 1) } : res));
    assert.equal((await fetchAllPages(dup.build, { keyOf })).ok, false);
    const short = server(rows(4), 2, (p, res) => (p === 1 ? { ...res, data: [] } : res));
    assert.equal((await fetchAllPages(short.build, { keyOf })).ok, false);
  });
});
