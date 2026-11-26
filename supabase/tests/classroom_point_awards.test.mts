import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { A, B, setupDb, readSql } from "./pglite-harness";

test("classroom award commits the balance and private receipt together and replays a request once", async () => {
  const room = randomUUID(), student = randomUUID(), request = randomUUID();
  const { db, as } = await setupDb(`
    insert into public.classrooms(id,user_id,room_name,subject_name) values('${room}','${A}','SYN','SYN');
    insert into public.students(id,classroom_id,name,number,points) values('${student}','${room}','SYN',1,19);
  `);
  try {
    await db.exec(readSql("supabase/migrations/20261119040000_classroom_point_awards.sql"));
    const award = async (amount: number, mutation = request) => (await db.query<{id:string;total:number}>(
      "select id,total from public.classroom_award_points($1,$2,$3,$4)",
      [student, amount, "SYN", mutation])).rows[0];
    const log = () => db.query("select id from public.classroom_point_awards");
    const first = await as(A, () => award(2));
    assert.equal(first.total, 21);
    assert.deepEqual(await as(A, () => award(2)), first);
    await assert.rejects(as(A, () => award(5)), {code:"PT409"});
    await assert.rejects(as(B, () => award(2)), {code:"42501"});
    assert.equal((await as(B, log)).rows.length, 0);
    await assert.rejects(as("anon", () => award(2)), {code:"42501"});
    await assert.rejects(as(A, () => award(51, randomUUID())), {code:"22023"});
    assert.equal((await as(A, log)).rows.length, 1);
    const deduction = await as(A, () => award(-50, randomUUID()));
    assert.equal(deduction.total, 0);
    await db.exec("alter table public.classroom_point_awards add constraint simulate_receipt_failure check (amount <> 3)");
    await assert.rejects(as(A, () => award(3, randomUUID())), {code:"23514"});
    assert.equal((await db.query<{points:number}>("select points from public.students where id=$1",[student])).rows[0].points, 0);
    assert.equal((await as(A, log)).rows.length, 2);
  } finally { await db.close(); }
});

test("classroom room award commits all students atomically, replays once even after roster changes, and rolls back on partial failure", async () => {
  const room = randomUUID(), emptyRoom = randomUUID();
  const [s1, s2, s3] = [randomUUID(), randomUUID(), randomUUID()].sort();
  const req = randomUUID(), singleReq = randomUUID();
  const { db, as } = await setupDb(`
    insert into public.classrooms(id,user_id,room_name,subject_name) values
      ('${room}','${A}','SYN room','SYN'),
      ('${emptyRoom}','${A}','SYN empty','SYN');
    insert into public.students(id,classroom_id,name,number,points) values
      ('${s1}','${room}','SYN 1',1,19),
      ('${s2}','${room}','SYN 2',2,7);
  `);
  try {
    await db.exec(readSql("supabase/migrations/20261119040000_classroom_point_awards.sql"));
    await db.exec(readSql("supabase/migrations/20261119190000_classroom_room_point_awards.sql"));
    const awardRoom = async (targetRoom: string, amount: number, reason: string, mutation = req) => (
      await db.query<{ id: string; student_id: string; amount: number; total: number; reason: string }>(
        "select id,student_id,amount,total,reason from public.classroom_award_room_points($1,$2,$3,$4)",
        [targetRoom, amount, reason, mutation]
      )
    ).rows;
    const log = () => db.query("select id from public.classroom_point_awards");
    const batchLog = () => db.query("select mutation_id from public.classroom_room_point_awards");
    const balances = async () => (await db.query<{ id: string; points: number }>(
      "select id,points from public.students where classroom_id=$1 order by id",
      [room]
    )).rows;

    const first = await as(A, () => awardRoom(room, 1, "SYN room"));
    assert.deepEqual(first.map((r) => ({ student_id: r.student_id, amount: r.amount, total: r.total })), [
      { student_id: s1, amount: 1, total: 20 },
      { student_id: s2, amount: 1, total: 8 },
    ]);
    assert.equal((await as(A, log)).rows.length, 2);
    assert.equal((await as(A, batchLog)).rows.length, 1);

    await db.query("insert into public.students(id,classroom_id,name,number,points) values($1,$2,'SYN 3',3,3)", [s3, room]);
    const replayed = await as(A, () => awardRoom(room, 1, "SYN room"));
    assert.deepEqual(replayed, first);
    assert.deepEqual(await balances(), [
      { id: s1, points: 20 },
      { id: s2, points: 8 },
      { id: s3, points: 3 },
    ]);
    assert.equal((await as(A, log)).rows.length, 2);
    assert.equal((await as(A, batchLog)).rows.length, 1);

    await assert.rejects(as(A, () => awardRoom(room, 2, "SYN room")), { code: "PT409" });
    await assert.rejects(as(A, () => awardRoom(room, 1, "SYN changed")), { code: "PT409" });

    await as(A, () => db.query("select * from public.classroom_award_points($1,$2,$3,$4)", [s1, 2, "SYN single", singleReq]));
    await assert.rejects(as(A, () => awardRoom(room, 1, "SYN room", singleReq)), { code: "PT409" });
    assert.deepEqual(await balances(), [
      { id: s1, points: 22 },
      { id: s2, points: 8 },
      { id: s3, points: 3 },
    ]);

    await assert.rejects(as(B, () => awardRoom(room, 1, "SYN room", randomUUID())), { code: "42501" });
    assert.equal((await as(B, log)).rows.length, 0);
    assert.equal((await as(B, batchLog)).rows.length, 0);
    await assert.rejects(as("anon", () => awardRoom(room, 1, "SYN room", randomUUID())), { code: "42501" });

    await assert.rejects(as(A, () => awardRoom(room, 51, "SYN room", randomUUID())), { code: "22023" });
    await assert.rejects(as(A, () => awardRoom(emptyRoom, 1, "SYN empty", randomUUID())), { code: "22023" });

    const clamped = await as(A, () => awardRoom(room, -50, "SYN clamp", randomUUID()));
    assert.deepEqual(clamped.map((r) => ({ student_id: r.student_id, total: r.total })), [
      { student_id: s1, total: 0 },
      { student_id: s2, total: 0 },
      { student_id: s3, total: 0 },
    ]);

    await db.exec(`alter table public.classroom_point_awards add constraint simulate_room_receipt_failure check (not (amount = 4 and student_id = '${s2}'))`);
    await assert.rejects(as(A, () => awardRoom(room, 4, "SYN fail", randomUUID())), { code: "23514" });
    assert.deepEqual(await balances(), [
      { id: s1, points: 0 },
      { id: s2, points: 0 },
      { id: s3, points: 0 },
    ]);
    assert.equal((await as(A, log)).rows.length, 6);
    assert.equal((await as(A, batchLog)).rows.length, 2);
  } finally { await db.close(); }
});
