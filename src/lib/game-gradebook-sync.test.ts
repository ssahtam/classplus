// Usage: npx tsx --test src/lib/game-gradebook-sync.test.ts
// SYSTEM-6A: ปุ่มบันทึกคะแนนเกม → ปพ.5 — บัญชี + ห้องที่ตรวจแล้ว + รหัสนักเรียนจาก roster จริงเท่านั้น (Supabase stub ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "../../scripts/fixtures/supabase-roster-stub";
import { syncGameResultsToGradebook, type GamePlayerResult } from "./game-gradebook-sync";
import { writeAccountActiveRoom } from "./account-storage/teacher-work-store";
import { getGradebookScores } from "./gradebook-sync";
import type { StorageLike } from "./account-storage/account-storage";

const A: StubUser = { id: "aaaaaaaa-0000-4000-8000-0000000007a1", email: "a@test.local", token: "token-g-a" };
const B: StubUser = { id: "bbbbbbbb-0000-4000-8000-0000000007b2", email: "b@test.local", token: "token-g-b" };
const A1 = "a7100000-0000-4000-8000-0000000007a1";
const B1 = "b7100000-0000-4000-8000-0000000007b1";
const SA1 = "57a00000-0000-4000-8000-000000000001";
const SA2 = "57a00000-0000-4000-8000-000000000002";
const SB1 = "57b00000-0000-4000-8000-000000000001";

function setup(user: StubUser | null, opts: { failStudents?: boolean } = {}) {
  const stub = createSupabaseRosterStub(
    [A, B],
    {
      classrooms: [
        { id: A1, room_name: "SYN-A1", subject_name: "SYN", user_id: A.id },
        { id: B1, room_name: "SYN-B1", subject_name: "SYN", user_id: B.id },
      ],
      students: [
        { id: SA1, classroom_id: A1, name: "SYN หนึ่ง", number: 1, points: 0 },
        { id: SA2, classroom_id: A1, name: "SYN สอง", number: 2, points: 0 },
        { id: SB1, classroom_id: B1, name: "SYN หนึ่ง", number: 1, points: 0 },
      ],
      attendance: [],
    },
    opts.failStudents ? { failTables: new Set(["students"]) } : {}
  );
  const client = createServerClient("http://127.0.0.1:54397", STUB_ANON_KEY, {
    cookies: { getAll: () => (user ? [{ name: "sb-127-auth-token", value: stubSessionCookieValue(user) }] : []), setAll: () => {} },
    global: { fetch: stub.fetch },
  }) as unknown as SupabaseClient;
  const data = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return { stub, client, storage, data };
}

/** ผลผู้เล่นแบบที่ผู้เรียกจริงส่ง: Racing = รถครู 'player' + บอท/เครื่องนักเรียน, Live Quiz = id สุ่มบนเครื่อง/บอท */
const racingPlayers: GamePlayerResult[] = [
  { playerId: "player", name: "กัปตันสายฟ้า", score: 90 },
  { playerId: "rival_k3j2", name: "SYN หนึ่ง", score: 70 },
];
const quizPlayers: GamePlayerResult[] = [
  { playerId: "st_9f8e7d", name: "SYN หนึ่ง", score: 2400 },
  { playerId: "bot_ab12c", name: "บอท #2", score: 0 },
];

const accountWrites = (data: Map<string, string>, user: StubUser) =>
  [...data.keys()].filter((k) => k.startsWith(`classplus:acct:${user.id}:`) && !k.endsWith(":room.active.v1"));

test("ไม่มีบัญชี → แจ้งเหตุผล ไม่เขียน", async () => {
  const { client, storage, data } = setup(null);
  const r = await syncGameResultsToGradebook({ client, userId: null, gameTitle: "SYN", players: quizPlayers, storage });
  assert.equal(!r.ok && r.reason, "unauthenticated");
  assert.equal(data.size, 0);
});

test("บัญชีมีแต่ยังไม่ได้เลือกห้อง → no-room ไม่เขียน", async () => {
  const { client, storage, data } = setup(A);
  const r = await syncGameResultsToGradebook({ client, userId: A.id, gameTitle: "SYN", players: quizPlayers, storage });
  assert.equal(!r.ok && r.reason, "no-room");
  assert.equal(data.size, 0);
});

test("ผู้เรียกจริงส่งบัญชี + ห้องที่จำไว้ครบ: ไม่ตกเพราะลืมพารามิเตอร์ แต่ player.id ไม่ใช่ studentId → not-linked ไม่เขียน ไม่รายงานสำเร็จ", async () => {
  for (const players of [racingPlayers, quizPlayers]) {
    const { client, storage, data } = setup(A);
    assert.ok(writeAccountActiveRoom(A.id, A1, "SYN-A1", storage).ok);
    const r = await syncGameResultsToGradebook({ client, userId: A.id, gameTitle: "SYN", players, storage });
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.reason, "not-linked");
    assert.match(r.message, /ยังไม่ได้ผูก/);
    assert.deepEqual(accountWrites(data, A), [], "no assignment/score written");
  }
});

test("player.id ที่บังเอิญ/ปลอมเป็นรหัสนักเรียนใน roster ไม่ถูกนับเป็นการผูก และชื่อตรงกันก็ไม่เดา", async () => {
  const { client, storage, data } = setup(A);
  writeAccountActiveRoom(A.id, A1, "SYN-A1", storage);
  const r = await syncGameResultsToGradebook({
    client,
    userId: A.id,
    gameTitle: "SYN",
    players: [{ playerId: SA1, name: "SYN หนึ่ง", score: 10 }],
    storage,
  });
  assert.equal(!r.ok && r.reason, "not-linked");
  assert.deepEqual(accountWrites(data, A), []);
});

test("ห้องที่จำไว้เป็นของบัญชีอื่น / ตรวจรายชื่อไม่สำเร็จ → ไม่เขียน", async () => {
  const other = setup(A);
  writeAccountActiveRoom(A.id, B1, "SYN-B1", other.storage);
  const r1 = await syncGameResultsToGradebook({ client: other.client, userId: A.id, gameTitle: "SYN", players: quizPlayers, links: new Map([["st_9f8e7d", SB1]]), storage: other.storage });
  assert.equal(!r1.ok && r1.reason, "no-room");
  assert.deepEqual(accountWrites(other.data, A), []);

  const broken = setup(A, { failStudents: true });
  writeAccountActiveRoom(A.id, A1, "SYN-A1", broken.storage);
  const r2 = await syncGameResultsToGradebook({ client: broken.client, userId: A.id, gameTitle: "SYN", players: quizPlayers, links: new Map([["st_9f8e7d", SA1]]), storage: broken.storage });
  assert.equal(!r2.ok && r2.reason, "room-error");
  assert.deepEqual(accountWrites(broken.data, A), []);
});

test("ครูผูกผู้เล่นกับรหัสใน roster แล้ว → เขียนเฉพาะคนที่ผูก; ผูกกับรหัสนอกห้องถูกข้าม; สูตรคะแนนเดิม (ฐาน = คะแนนสูงสุดของทุกคน)", async () => {
  const { client, storage } = setup(A);
  writeAccountActiveRoom(A.id, A1, "SYN-A1", storage);
  const players: GamePlayerResult[] = [
    { playerId: "p-top", name: "ไม่ผูก", score: 100 },
    { playerId: "p-1", name: "SYN หนึ่ง", score: 50 },
    { playerId: "p-b", name: "ห้องอื่น", score: 80 },
  ];
  const links = new Map([
    ["p-1", SA1],
    ["p-b", SB1],
  ]);
  const r = await syncGameResultsToGradebook({ client, userId: A.id, gameTitle: "SYN", players, links, storage });
  assert.ok(r.ok, !r.ok ? r.message : "");
  assert.equal(r.ok && r.syncedCount, 1);
  assert.equal(r.ok && r.unlinkedCount, 2);
  const scores = getGradebookScores(A.id, A1, storage);
  assert.ok(scores.ok);
  const rows = scores.ok ? scores.value : {};
  assert.deepEqual(Object.keys(rows), [SA1]);
  assert.equal(Object.values(rows[SA1])[0], 5, "round(50/100*10) = 5 (formula unchanged)");
});

test("ผู้เรียกจริง: Racing + Live Quiz ใช้ hook ที่ส่งบัญชีที่ยืนยันแล้ว ไม่เรียก syncGameScoresToPP5 ตรง ไม่ใช้ player.id เป็น studentId", () => {
  const files = ["src/components/racing/ThunderRacingGame.tsx", "src/components/puffyquiz/TeacherHostScreen.tsx"];
  for (const f of files) {
    const src = fs.readFileSync(path.join(process.cwd(), f), "utf8");
    assert.match(src, /from '@\/lib\/use-game-gradebook-sync'/, `${f}: uses hook`);
    assert.doesNotMatch(src, /syncGameScoresToPP5/, `${f}: no direct helper call`);
    assert.doesNotMatch(src, /studentId:\s*p\.id/, `${f}: player id not used as studentId`);
    assert.ok(/[gG]ameSync\.sync\(/.test(src), `${f}: handler calls hook sync`);
    assert.ok(/playerId:\s*p\.id/.test(src), `${f}: game id passed only as playerId`);
    assert.ok(src.includes('data-testid="game-sync-status"'), `${f}: reason shown next to button`);
  }
  const hook = fs.readFileSync(path.join(process.cwd(), "src/lib/use-game-gradebook-sync.ts"), "utf8");
  assert.match(hook, /useAuthUserId\(\)/);
  assert.match(hook, /syncGameResultsToGradebook\(\{ client: createClient\(\), userId,/);
});
