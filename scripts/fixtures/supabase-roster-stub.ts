// 📌 หน้าที่: Supabase จำลองเฉพาะส่วนที่ Roster contract ใช้ (Auth /user + PostgREST GET) ด้วยข้อมูลสังเคราะห์
// ใช้ทั้งใน unit tests (เป็น fetch ของ supabase-js จริง) และ Browser E2E (เป็น HTTP server ภายในเครื่อง)
// - RLS จำลองตาม schema.sql (classrooms.user_id = auth.uid(), students ผ่าน classrooms, attendance.user_id)
//   ปิดได้ด้วย emulateRls=false เพื่อพิสูจน์ว่า contract กรองบัญชีเองโดยไม่พึ่ง RLS
// - ไม่ใช่การพิสูจน์ Live RLS ของฐานข้อมูลจริง
// - คำขอเขียน (POST/PATCH/PUT/DELETE) ถูกปฏิเสธและบันทึกไว้ให้ test ตรวจว่าไม่มี
//   ยกเว้น writable=true (SYSTEM-6A): PATCH (UPDATE) ของ assignments มีผลจริงในหน่วยความจำ (จำกัดห้องของบัญชีเมื่อจำลอง RLS)
import http from "node:http";
import { randomUUID } from "node:crypto";

export interface StubUser {
  id: string;
  email: string;
  token: string;
  displayName?: string;
}

export interface StubData {
  classrooms: Array<{ id: string; room_name: string; subject_name: string; user_id: string; created_at?: string }>;
  students: Array<{ id: string; classroom_id: string; name: string; number: number; points: number; avatar?: string }>;
  attendance: Array<{ id?: string; student_id: string; classroom_id: string; user_id: string; date: string; status: string }>;
  /** B5A: ตาราง gradebook (schema_gradebook.sql) — ไม่ระบุ = ว่าง */
  assignments?: Array<{ id: string; classroom_id: string; title: string; category?: string; max_score?: number; weight?: number }>;
  student_scores?: Array<{ id?: string; assignment_id: string; student_id: string; score: number | null }>;
  /** สถิติวิจัย (20261122120000_research_stats.sql) — ไม่ระบุ = ว่าง (เหมือนติดตั้งแล้วแต่ยังไม่มีใครตอบ) */
  research_consent?: Array<{ user_id: string; research_id: string; consented: boolean; consent_version: string; decided_at: string; withdrawn_at: string | null; background: Record<string, string> }>;
  usage_events?: Array<{ research_id: string; event: string; props: Record<string, unknown>; occurred_at: string }>;
  survey_responses?: Array<{ research_id: string; survey: string; answers: number[]; comment: string | null; created_at: string }>;
  /** ตารางสอน (20261126120000_teacher_timetable.sql) — ไม่ระบุ = ว่าง */
  teacher_timetables?: Array<{ owner_id: string; doc: Record<string, unknown>; version: number; updated_at: string }>;
}

export interface StubOptions {
  awardRpc?: (userId: string, input: Record<string, unknown>) => Promise<Response>;
  awardRoomRpc?: (userId: string, input: Record<string, unknown>) => Promise<Response>;
  emulateRls?: boolean;
  failTables?: Set<string>;
  failAuth?: boolean;
  delayMs?: Partial<Record<string, number>>;
  /** หน่วงเวลาตามคำขอ (ใช้ทดสอบผลเก่ากลับมาทีหลัง) */
  delayFor?: (table: string, query: string) => number;
  /**
   * จำลอง PostgREST db-max-rows: ตัดผลแต่ละคำขอไม่เกินจำนวนนี้ (ไม่ว่าจะขอ limit เท่าไร)
   * Supabase ค่าเริ่มต้นคือ 1000; ไม่กำหนด = ไม่จำกัด
   */
  maxRows?: number;
  /** ให้คำขอที่ตรงเงื่อนไขล้มเหลว (เช่น หน้าที่ 2 ด้วย offset>0) */
  failWhen?: (table: string, query: string) => boolean;
  /** Auth server ล้มเหลวตั้งแต่คำขอ /auth/v1/user ครั้งที่ n (นับจาก 1) */
  failAuthFromCall?: number;
  /** SYSTEM-6A: อนุญาต UPDATE (PATCH) ตาราง assignments — การเขียนอื่นยังถูกปฏิเสธ */
  writable?: boolean;
  /** AUDIT-1: ตาราง/rpc ที่ "ยังไม่ได้ apply migration" → ตอบ PGRST205/PGRST202 (ชื่อ path หลัง /rest/v1/) */
  missingTables?: Set<string>;
  /** สถิติวิจัย: เขียน research_consent/usage_events/survey_responses + rpc research_* ได้จริง (จำลอง RLS ของ migration) · admins = อีเมลผู้ดูแลใน DB */
  research?: { admins: string[] };
  /** ตารางสอน: insert/update (เช็ก version) ของ teacher_timetables ได้จริง เฉพาะแถวของตัวเอง */
  timetable?: boolean;
}

export interface StubLogEntry {
  method: string;
  path: string;
  query: string;
  bearer: string | null;
  apikey: string | null;
}

export const STUB_ANON_KEY = "stub-anon-key-not-a-secret";

type Row = Record<string, unknown>;
const RESEARCH_TABLES = new Set(["research_consent", "usage_events", "survey_responses", "teacher_timetables"]);

function b64url(input: string) {
  return Buffer.from(input, "utf8").toString("base64url");
}

/** JWT รูปแบบถูกต้องแต่ไม่ได้ลงนามจริง (stub ตรวจด้วยการเทียบ token ตรงตัว) */
export function makeStubJwt(user: { id: string; email: string }, expSeconds = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + expSeconds })
  );
  return `${header}.${payload}.stub-signature`;
}

export function stubUserJson(user: StubUser) {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    app_metadata: { provider: "email" },
    user_metadata: { display_name: user.displayName ?? "ครูทดสอบ" },
    created_at: "2026-01-01T00:00:00Z",
  };
}

/** ค่า cookie ที่ @supabase/ssr อ่านได้ (base64- + base64url(JSON session)) */
export function stubSessionCookieValue(user: StubUser, browserTime = Date.now()) {
  // The Next server uses wall time even when Playwright fixes the page clock.
  const now = Math.floor(Math.max(Date.now(), browserTime) / 1000);
  const session = {
    access_token: user.token,
    refresh_token: `refresh-${user.id}`,
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: "bearer",
    user: stubUserJson(user),
  };
  return `base64-${b64url(JSON.stringify(session))}`;
}

function parseValue(raw: string): string {
  const v = raw.trim();
  return v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v;
}

function applyFilter(rows: Row[], column: string, expr: string): Row[] {
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const arg = expr.slice(dot + 1);
  switch (op) {
    case "eq":
      return rows.filter((r) => String(r[column]) === parseValue(arg));
    case "neq":
      return rows.filter((r) => String(r[column]) !== parseValue(arg));
    case "gte":
      return rows.filter((r) => String(r[column]) >= parseValue(arg));
    case "lte":
      return rows.filter((r) => String(r[column]) <= parseValue(arg));
    case "in": {
      const inner = arg.replace(/^\(/, "").replace(/\)$/, "");
      const values = new Set(inner ? inner.split(",").map(parseValue) : []);
      return rows.filter((r) => values.has(String(r[column])));
    }
    default:
      throw new Error(`stub: unsupported filter ${op}`);
  }
}

export function createSupabaseRosterStub(users: StubUser[], data: StubData, options: StubOptions = {}) {
  const log: StubLogEntry[] = [];
  let authCalls = 0;
  const writes: StubLogEntry[] = [];
  const state = { data, options: { emulateRls: true, ...options } };

  const corsHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,HEAD,POST,PATCH,PUT,DELETE,OPTIONS",
    "Access-Control-Expose-Headers": "Content-Range",
  };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

  function visibleRows(table: string, uid: string | null): Row[] {
    const d = state.data;
    const optional = table === "assignments" || table === "student_scores" || RESEARCH_TABLES.has(table);
    const all = (d as unknown as Record<string, Row[] | undefined>)[table] ?? (optional ? [] : undefined);
    if (!all) throw new Error(`stub: unknown table ${table}`);
    if (!state.options.emulateRls) return all;
    if (!uid) return []; // anon: RLS ใน schema.sql ไม่มี policy สำหรับ anon
    if (table === "research_consent") return all.filter((r) => r.user_id === uid);
    if (table === "teacher_timetables") return all.filter((r) => r.owner_id === uid);
    if (table === "usage_events") return []; // ครูอ่านเหตุการณ์ไม่ได้ (ไม่มีสิทธิ์ select)
    if (table === "survey_responses") {
      const rid = activeResearchId(uid);
      return all.filter((r) => rid && r.research_id === rid);
    }
    if (table === "classrooms") return all.filter((r) => r.user_id === uid);
    const ownRooms = new Set(d.classrooms.filter((c) => c.user_id === uid).map((c) => c.id));
    if (table === "students") return all.filter((r) => ownRooms.has(String(r.classroom_id)));
    if (table === "attendance") return all.filter((r) => r.user_id === uid && ownRooms.has(String(r.classroom_id)));
    if (table === "assignments") return all.filter((r) => ownRooms.has(String(r.classroom_id)));
    if (table === "student_scores") {
      const ownAssignments = new Set((d.assignments ?? []).filter((a) => ownRooms.has(a.classroom_id)).map((a) => a.id));
      return all.filter((r) => ownAssignments.has(String(r.assignment_id)));
    }
    return [];
  }

  function activeResearchId(uid: string | null): string | null {
    const row = (state.data.research_consent ?? []).find((r) => r.user_id === uid);
    return row && row.consented && !row.withdrawn_at ? row.research_id : null;
  }

  /** จำลอง RLS/RPC ของ 20261122120000_research_stats.sql (เปิดด้วย options.research) */
  function handleResearch(method: string, name: string, body: string, user: StubUser | null): Response | null {
    const uid = user?.id ?? null;
    const d = state.data;
    const rls = () => json(403, { code: "42501", message: "new row violates row-level security policy" });
    const parsed = body ? JSON.parse(body) : null;
    const isAdmin = !!user && (state.options.research?.admins ?? []).includes(user.email.toLowerCase());
    if (name === "research_consent") {
      d.research_consent ??= [];
      if (!uid) return rls();
      if (method === "POST") {
        if (parsed.user_id !== uid || d.research_consent.some((r) => r.user_id === uid)) return rls();
        d.research_consent.push({
          user_id: uid,
          research_id: randomUUID(),
          consented: !!parsed.consented,
          consent_version: parsed.consent_version,
          decided_at: new Date().toISOString(),
          withdrawn_at: null,
          background: parsed.background ?? {},
        });
        return new Response(null, { status: 201, headers: corsHeaders });
      }
      if (method === "PATCH") {
        const row = d.research_consent.find((r) => r.user_id === uid);
        if (row) Object.assign(row, parsed);
        return new Response(null, { status: 204, headers: corsHeaders });
      }
    }
    if (name === "usage_events" && method === "POST") {
      const rid = activeResearchId(uid);
      const rows = (Array.isArray(parsed) ? parsed : [parsed]) as Array<{ research_id: string; event: string; props?: Record<string, unknown>; occurred_at: string }>;
      if (!rid || rows.some((r) => r.research_id !== rid || !/^[a-z][a-z0-9_]{1,39}$/.test(r.event))) return rls();
      (d.usage_events ??= []).push(...rows.map((r) => ({ research_id: r.research_id, event: r.event, props: r.props ?? {}, occurred_at: r.occurred_at })));
      return new Response(null, { status: 201, headers: corsHeaders });
    }
    if (name === "survey_responses" && method === "POST") {
      const rid = activeResearchId(uid);
      if (!rid || parsed.research_id !== rid || !Array.isArray(parsed.answers) || parsed.answers.length !== 10) return rls();
      d.survey_responses ??= [];
      if (d.survey_responses.some((r) => r.research_id === rid && r.survey === parsed.survey)) return json(409, { code: "23505", message: "duplicate key" });
      d.survey_responses.push({ research_id: rid, survey: parsed.survey, answers: parsed.answers, comment: parsed.comment ?? null, created_at: new Date().toISOString() });
      return new Response(null, { status: 201, headers: corsHeaders });
    }
    if (name === "rpc/research_withdraw") {
      const row = (d.research_consent ?? []).find((r) => r.user_id === uid);
      if (row) {
        row.consented = false;
        row.withdrawn_at = new Date().toISOString();
        if (parsed?.p_delete_data) {
          d.usage_events = (d.usage_events ?? []).filter((e) => e.research_id !== row.research_id);
          d.survey_responses = (d.survey_responses ?? []).filter((e) => e.research_id !== row.research_id);
          row.background = {};
        }
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (name.startsWith("rpc/research_")) {
      if (!isAdmin) return json(403, { code: "42501", message: `${name.slice(4)}: admin only` });
      const active = (d.research_consent ?? []).filter((r) => r.consented && !r.withdrawn_at);
      const ids = new Set(active.map((r) => r.research_id));
      const ev = (d.usage_events ?? []).filter((e) => ids.has(e.research_id));
      const sus = (d.survey_responses ?? []).filter((r) => ids.has(r.research_id));
      const score = (a: number[]) => a.reduce((t, v, i) => t + (i % 2 === 0 ? v - 1 : 5 - v), 0) * 2.5;
      if (name === "rpc/research_export") return json(200, ev);
      if (name === "rpc/research_export_sus") return json(200, sus.map((r) => ({ ...r, score: score(r.answers) })));
      if (name === "rpc/research_summary") {
        const feat = new Map<string, { event: string; section: string; count: number; teachers: Set<string> }>();
        for (const e of ev.filter((x) => x.event !== "active_time")) {
          const k = `${e.event}|${String(e.props?.section ?? "")}`;
          const f = feat.get(k) ?? { event: e.event, section: String(e.props?.section ?? ""), count: 0, teachers: new Set<string>() };
          f.count += 1;
          f.teachers.add(e.research_id);
          feat.set(k, f);
        }
        const days = new Map<string, { t: Set<string>; n: number }>();
        for (const e of ev) {
          const day = e.occurred_at.slice(0, 10);
          const x = days.get(day) ?? { t: new Set<string>(), n: 0 };
          x.t.add(e.research_id);
          x.n += 1;
          days.set(day, x);
        }
        const secs = ev.filter((e) => e.event === "active_time").reduce((t, e) => t + Number(e.props?.sec ?? 0), 0);
        const all = d.research_consent ?? [];
        return json(200, {
          from: parsed?.p_from,
          to: parsed?.p_to,
          registered_teachers: users.length,
          consent: {
            decided: all.length,
            active: active.length,
            declined: all.filter((r) => !r.consented && !r.withdrawn_at).length,
            withdrawn: all.filter((r) => r.withdrawn_at).length,
          },
          active_teachers: new Set(ev.map((e) => e.research_id)).size,
          daily: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, x]) => ({ day, teachers: x.t.size, events: x.n })),
          features: [...feat.values()].sort((a, b) => b.count - a.count).map((f) => ({ event: f.event, section: f.section, count: f.count, teachers: f.teachers.size })),
          active_minutes: { total: Math.round((secs / 60) * 10) / 10, per_teacher_day: Math.round((secs / 60) * 10) / 10 },
          retention_week2: { eligible: 0, returned: 0 },
          sus: { responses: sus.length, mean: sus.length ? sus.reduce((t, r) => t + score(r.answers), 0) / sus.length : null, min: null, max: null },
          background: {},
        });
      }
    }
    return null;
  }

  /** จำลอง RLS ของ teacher_timetables: เจ้าของเท่านั้น + update เฉพาะเมื่อ version ตรง (PostgREST: 0 แถว = ไม่ตรง) */
  function handleTimetable(method: string, url: URL, body: string, user: StubUser | null, headers: Headers): Response {
    const uid = user?.id ?? null;
    if (!uid) return json(401, { message: "no session" });
    const rows = (state.data.teacher_timetables ??= []);
    const parsed = body ? JSON.parse(body) : {};
    const wantsObject = /vnd\.pgrst\.object/.test(headers.get("accept") ?? "");
    const out = (r: Record<string, unknown>[]) => json(method === "POST" ? 201 : 200, wantsObject ? r[0] ?? null : r);
    if (method === "POST") {
      if ((parsed.owner_id ?? uid) !== uid) return json(403, { code: "42501", message: "new row violates row-level security policy" });
      if (rows.some((r) => r.owner_id === uid)) return json(409, { code: "23505", message: "duplicate key value violates unique constraint" });
      const row = { owner_id: uid, doc: parsed.doc ?? {}, version: 1, updated_at: new Date().toISOString() };
      rows.push(row);
      return out([{ version: row.version }]);
    }
    if (method === "PATCH") {
      const wantVersion = url.searchParams.get("version")?.replace(/^eq\./, "");
      const row = rows.find((r) => r.owner_id === uid && (wantVersion === undefined || String(r.version) === wantVersion));
      if (!row) return out([]);
      Object.assign(row, parsed);
      return out([{ version: row.version }]);
    }
    return json(405, { message: "stub: method not supported" });
  }

  function handleWrite(method: string, table: string, url: URL, body: string, uid: string | null): Response {
    if (table !== "assignments") return json(405, { message: "stub: only assignments is writable" });
    const d = state.data as unknown as Record<string, Row[] | undefined>;
    const all = (d.assignments ??= []);
    const ownRooms = new Set(state.data.classrooms.filter((c) => c.user_id === uid).map((c) => c.id));
    const canWriteRoom = (roomId: unknown) => !state.options.emulateRls || (!!uid && ownRooms.has(String(roomId)));
    let parsed: unknown;
    try {
      parsed = body ? JSON.parse(body) : null;
    } catch {
      return json(400, { message: "stub: bad json" });
    }
    if (method === "PATCH") {
      let targets = all.filter((r) => canWriteRoom(r.classroom_id));
      for (const [key, value] of url.searchParams) if (key !== "select") targets = applyFilter(targets, key, value);
      for (const r of targets) Object.assign(r, parsed as Row);
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    return json(405, { message: "stub: method not supported" });
  }

  async function handle(method: string, rawUrl: string, headers: Headers, body = ""): Promise<Response> {
    const url = new URL(rawUrl);
    const auth = headers.get("authorization");
    const bearer = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7) : null;
    const entry: StubLogEntry = { method, path: url.pathname, query: url.search, bearer, apikey: headers.get("apikey") };
    log.push(entry);
    if (method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });

    const user = users.find((u) => u.token === bearer) ?? null;

    if (url.pathname === "/auth/v1/user") {
      authCalls += 1;
      if (state.options.failAuth) return json(500, { message: "stub auth failure" });
      if (state.options.failAuthFromCall && authCalls >= state.options.failAuthFromCall) {
        return json(500, { message: "stub auth failure (later call)" });
      }
      if (!user) return json(401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
      return json(200, stubUserJson(user));
    }

    if (url.pathname.startsWith("/rest/v1/")) {
      // จำลอง "ยังไม่ apply migration": PostgREST ตอบ PGRST205 (ตาราง) / PGRST202 (ฟังก์ชัน) ทุก method
      const restName = url.pathname.slice("/rest/v1/".length);
      if (state.options.missingTables?.has(restName)) {
        return json(404, restName.startsWith("rpc/")
          ? { code: "PGRST202", message: `Could not find the function public.${restName.slice(4)} in the schema cache` }
          : { code: "PGRST205", message: `Could not find the table 'public.${restName}' in the schema cache` });
      }
      if (method !== "GET" && method !== "HEAD") {
        writes.push(entry);
        if (method === "POST" && url.pathname === "/rest/v1/rpc/classroom_award_points" && user && state.options.awardRpc) {
          return state.options.awardRpc(user.id, JSON.parse(body));
        }
        if (method === "POST" && url.pathname === "/rest/v1/rpc/classroom_award_room_points" && user && state.options.awardRoomRpc) {
          return state.options.awardRoomRpc(user.id, JSON.parse(body));
        }
        if (state.options.timetable && restName === "teacher_timetables") return handleTimetable(method, url, body, user, headers);
        if (state.options.research && (RESEARCH_TABLES.has(restName) || restName.startsWith("rpc/research_"))) {
          const out = handleResearch(method, restName, body, user);
          if (out) return out;
        }
        if (state.options.writable) return handleWrite(method, url.pathname.slice("/rest/v1/".length), url, body, user?.id ?? null);
        return json(405, { message: "stub is read-only" });
      }
      const table = url.pathname.slice("/rest/v1/".length);
      const delay = (state.options.delayMs?.[table] ?? 0) + (state.options.delayFor?.(table, decodeURIComponent(url.search)) ?? 0);
      if (delay) await new Promise((r) => setTimeout(r, delay));
      if (state.options.failTables?.has(table)) return json(500, { message: `stub failure on ${table}`, code: "XX000" });
      if (state.options.failWhen?.(table, decodeURIComponent(url.search))) {
        return json(500, { message: `stub page failure on ${table}`, code: "XX000" });
      }
      let rows: Row[];
      try {
        rows = visibleRows(table, user?.id ?? null);
      } catch (err) {
        return json(404, { message: String((err as Error).message) });
      }
      let select: string[] | null = null;
      let order: Array<{ col: string; asc: boolean }> = [];
      let limit: number | null = null;
      let offset = 0;
      for (const [key, value] of url.searchParams) {
        if (key === "select") select = value === "*" ? null : value.split(",").map((s) => s.trim());
        else if (key === "order") {
          // PostgREST: order=a.asc,b.desc (หลายคอลัมน์คั่นด้วย comma)
          order = value.split(",").map((part) => {
            const [col, dir] = part.split(".");
            return { col, asc: dir !== "desc" };
          });
        } else if (key === "limit") limit = Number(value);
        else if (key === "offset") offset = Number(value);
        else rows = applyFilter(rows, key, value);
      }
      if (order.length) {
        rows = [...rows].sort((a, b) => {
          for (const { col, asc } of order) {
            const av = a[col] as string | number;
            const bv = b[col] as string | number;
            if (av < bv) return asc ? -1 : 1;
            if (av > bv) return asc ? 1 : -1;
          }
          return 0;
        });
      }
      const total = rows.length;
      // PostgREST: offset เกินจำนวนแถว (และไม่ใช่ 0) → 416 PGRST103
      if (offset > 0 && offset >= total) {
        return new Response(JSON.stringify({ code: "PGRST103", message: "Requested range not satisfiable" }), {
          status: 416,
          headers: { "Content-Type": "application/json", "Content-Range": `*/${total}`, ...corsHeaders },
        });
      }
      let take = limit ?? Infinity;
      if (state.options.maxRows !== undefined) take = Math.min(take, state.options.maxRows);
      const page = rows.slice(offset, offset + take);
      const projected = select ? page.map((r) => Object.fromEntries(select!.map((c) => [c, r[c]]))) : page;
      const wantsCount = /count=exact/.test(headers.get("prefer") ?? "");
      const range = page.length ? `${offset}-${offset + page.length - 1}` : "*";
      return new Response(JSON.stringify(projected), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Range": `${range}/${wantsCount ? total : "*"}`,
          ...corsHeaders,
        },
      });
    }

    return json(404, { message: `stub: no route ${url.pathname}` });
  }

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const body = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
    return handle(req.method, req.url, req.headers, body);
  }) as typeof fetch;

  function startServer(port: number): Promise<http.Server> {
    const server = http.createServer(async (req, res) => {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const response = await handle(req.method || "GET", `http://127.0.0.1:${port}${req.url}`, headers, Buffer.concat(chunks).toString("utf8"));
      const body = Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      res.end(body);
    });
    return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
  }

  return { fetch: fetchImpl, log, writes, state, startServer, authCallCount: () => authCalls };
}
