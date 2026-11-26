// 📌 หน้าที่: อ่านผล PostgREST ให้ครบทุกหน้าและพิสูจน์ว่าครบ (SYSTEM-2A)
// พฤติกรรมที่ตรวจจาก @supabase/postgrest-js: .range(from,to) ส่ง offset/limit; count มาจาก Content-Range เมื่อขอ count:"exact"
// Server (db-max-rows, Supabase ค่าเริ่มต้น 1000) ตัดผลแต่ละคำขอได้โดยไม่แจ้ง error → ห้ามเชื่อ "หน้าสั้นกว่า pageSize = จบ"
// จึงขอ count:"exact" ทุกหน้า แล้ววนจนจำนวนแถวที่ได้ == count; เดิน offset ตามจำนวนแถวที่ได้จริง
// ผู้เรียกต้องใส่ตัวกรองเจ้าของ + ORDER BY ที่ไม่ซ้ำ (มี id/คีย์ unique ท้ายสุด) ใน build ทุกหน้า

export const DEFAULT_PAGE_SIZE = 1000;
const MAX_PAGES = 10_000;

export interface PageResponse<T> {
  data: T[] | null;
  error: unknown;
  count: number | null;
}

export type FetchAllPagesResult<T> =
  | { ok: true; rows: T[] }
  | { ok: false; reason: "query" | "malformed" | "incomplete"; message: string };

export async function fetchAllPages<T>(
  build: (from: number, to: number) => PromiseLike<PageResponse<T>>,
  options: { pageSize?: number; keyOf: (row: T) => string }
): Promise<FetchAllPagesResult<T>> {
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const rows: T[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await build(offset, offset + pageSize - 1);
    if (res.error) return { ok: false, reason: "query", message: "query failed" };
    if (!Array.isArray(res.data)) return { ok: false, reason: "malformed", message: "data is not an array" };
    if (typeof res.count !== "number" || !Number.isFinite(res.count)) {
      return { ok: false, reason: "incomplete", message: "server did not return an exact count" };
    }
    if (total === null) total = res.count;
    else if (res.count !== total) {
      return { ok: false, reason: "incomplete", message: "row count changed while loading" };
    }
    for (const row of res.data) {
      const key = options.keyOf(row);
      if (seen.has(key)) return { ok: false, reason: "incomplete", message: "duplicate row across pages" };
      seen.add(key);
      rows.push(row);
    }
    offset += res.data.length;
    if (rows.length === total) return { ok: true, rows };
    if (rows.length > total) return { ok: false, reason: "incomplete", message: "more rows than counted" };
    if (res.data.length === 0) {
      return { ok: false, reason: "incomplete", message: "empty page before reaching the counted rows" };
    }
  }
  return { ok: false, reason: "incomplete", message: "too many pages" };
}
