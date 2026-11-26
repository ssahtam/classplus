import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { POST, GET, DELETE } from "../../src/app/api/student/session/route";
import { GET as codeAvailability, POST as requestCode } from "../../src/app/api/student/access-code/route";
import { GET as homeworkRead, POST as homeworkWrite } from "../../src/app/api/student/homework/route";
import { A, B, harness, readSql } from "./pglite-harness";

const room = randomUUID(), otherRoom = randomUUID();
let db: PGlite;
before(async () => {
  db = await PGlite.create();
  await db.exec(readSql("supabase/tests/supabase-auth-shim.sql"));
  await db.exec(readSql("schema.sql"));
  await db.exec(readSql("supabase/schema_student_portal.sql"));
  await db.query("insert into auth.users(id) values ($1),($2)", [A, B]);
  await db.query("insert into public.classrooms(id,user_id,room_name,subject_name) values ($1,$2,'ห้องหนึ่ง','ไทย'),($3,$4,'ห้องสอง','ไทย')", [room, A, otherRoom, B]);
});
after(() => db?.close());

async function student() {
  const id = randomUUID();
  await db.query("insert into public.students(id,classroom_id,number,name) values ($1,$2,1,'นักเรียนทดสอบ')", [id, room]);
  return id;
}
async function issue(id: string, owner: typeof A | typeof B = A) {
  return harness(db).as(owner, async () => (await db.query<{ code: string }>(
    "select public.issue_student_code($1,$2,'1234') code", [room, id])).rows[0].code);
}
async function service<T>(sql: string, args: unknown[]) {
  await db.exec("set role service_role");
  try { return (await db.query<T>(sql, args)).rows; } finally { await db.exec("reset role"); }
}
async function login(code: string, pin = "1234") {
  return (await service<{ token: string | null }>("select public.open_student_session($1,$2) token", [pin, code]))[0].token;
}
const identify = (token: string) => service<{ student_id: string }>("select * from public.read_student_session($1)", [token]);

test("หน้าบัตรใน build ปกติปิดการออกรหัส และตอบแบบไม่เก็บแคช", async (t) => {
  const before = process.env.STUDENT_PORTAL_REF;
  delete process.env.STUDENT_PORTAL_REF;
  t.after(() => { if (before !== undefined) process.env.STUDENT_PORTAL_REF = before; });
  const url = "http://localhost/api/student/access-code";
  const availability = await codeAvailability(new NextRequest(url));
  assert.deepEqual(await availability.json(), { enabled: false });
  assert.match(availability.headers.get("cache-control") ?? "", /no-store/);
  assert.equal((await requestCode(new NextRequest(url, { method: "POST" }))).status, 503);
});

test("ครูออกรหัสให้รายชื่อห้องตน นักเรียนเข้าได้เฉพาะคู่ PIN และรหัสตรงกัน", async () => {
  const id = await student();
  const code = await issue(id);
  assert.match(code, /^[A-F0-9]{4}(?:-[A-F0-9]{4}){2}$/);
  await assert.rejects(issue(id, B), /student_access_denied/);
  assert.equal(await login(code, "1235"), null);
  const token = await login(code.toLowerCase().replaceAll("-", ""));
  assert.ok(token);
  assert.equal((await identify(token))[0].student_id, id);
  await service("select public.close_student_session($1)", [token]);
  assert.deepEqual(await identify(token), []);
});
test("เปลี่ยนรหัสยกเลิกของเดิมทุกเครื่อง ส่วนรหัสใหม่ใช้กับรายชื่อเดิม", async () => {
  const id = await student();
  const old = await issue(id);
  const one = await login(old), two = await login(old);
  assert.ok(one && two && one !== two);
  const fresh = await issue(id);
  assert.deepEqual(await identify(one), []);
  assert.deepEqual(await identify(two), []);
  assert.equal(await login(old), null);
  const token = await login(fresh);
  assert.ok(token);
  assert.equal((await identify(token))[0].student_id, id);
});
test("หมดอายุหรือย้ายห้องแล้วย้ายกลับ ต้องยืนยันตัวใหม่", async () => {
  const id = await student();
  const code = await issue(id);
  const token = await login(code);
  assert.ok(token);
  await db.query("update private.student_access_sessions set expires_at = now() where token_hash=sha256(convert_to($1,'UTF8'))", [token]);
  assert.deepEqual(await identify(token), []);
  const active = await login(code);
  assert.ok(active);
  for (const target of [otherRoom, room]) await db.query("update public.students set classroom_id=$1 where id=$2", [target, id]);
  assert.deepEqual(await identify(active), []);
  assert.equal(await login(code), null);
});

test("ครูเปลี่ยน PIN หนึ่งครั้งทั้งห้อง นักเรียนใช้รหัสรายคนเดิมกับ PIN ใหม่", async () => {
  const id = await student();
  const code = await issue(id);
  const token = await login(code);
  assert.ok(token);
  const change = (previous: string, next: string) => harness(db).as(A,
    () => db.query("select public.change_student_room_pin($1,$2,$3)", [room, previous, next]));
  await change("1234", "003456");
  const readPin = () => db.query<{ pin: string }>("select public.student_room_pin($1) pin", [room]);
  assert.equal((await harness(db).as(A, readPin)).rows[0].pin, "003456");
  await assert.rejects(harness(db).as(B, readPin), /student_access_denied/);
  assert.deepEqual(await identify(token), []);
  assert.equal(await login(code), null);
  await assert.rejects(change("1234", "3456"), /room_pin_changed/);
  const fresh = await login(code, "003456");
  assert.ok(fresh);
  assert.equal((await identify(fresh))[0].student_id, id);
  await change("003456", "1234");
});

test("เข้า อ่าน และออก ผ่าน route จริงและคุกกี้ HttpOnly โดยจำลองเฉพาะ HTTP ของฐานข้อมูล", async (t) => {
  const ref = "txiessghglusnvjsgnpo";
  const url = "https://" + ref + ".supabase.co";
  const env = { STUDENT_PORTAL_REF: ref, STUDENT_PORTAL_SERVER_KEY: "synthetic-test-key", NEXT_PUBLIC_SUPABASE_URL: url };
  for (const [k, v] of Object.entries(env)) {
    const original = process.env[k];
    process.env[k] = v;
    t.after(() => { if (original === undefined) delete process.env[k]; else process.env[k] = original; });
  }
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    assert.equal(new URL(req.url).origin, url);
    const args = await req.json();
    let body: unknown;
    switch (new URL(req.url).pathname) {
      case "/rest/v1/rpc/open_student_session": body = await login(args.p_code, args.p_pin); break;
      case "/rest/v1/rpc/read_student_session": body = (await identify(args.p_token))[0] ?? null; break;
      case "/rest/v1/rpc/close_student_session": await service("select public.close_student_session($1)", [args.p_token]); body = null; break;
      case "/rest/v1/rpc/student_homework_view": body = (await service<{ v: unknown }>("select public.student_homework_view($1) v", [args.p_token]))[0].v; break;
      case "/rest/v1/rpc/submit_student_homework":
        body = (await service<{ v: string }>("select public.submit_student_homework($1,$2,$3,$4,$5,$6,$7)::text v",
          [args.p_token,args.p_id,args.p_version,args.p_answer,args.p_prior,args.p_seen_student,args.p_seen_room]))[0].v;
        break;
      default: throw new Error("Unexpected test path");
    }
    return Response.json(body);
  });
  const id = await student(), code = await issue(id);
  const origin = "http://localhost:3104";
  const request = (method: string, cookie = "", body?: object) => new NextRequest(origin + "/api/student/session", {
    method, headers: { origin, cookie, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  const accepted = await POST(request("POST", "", { pin: "1234", code }));
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), { ok: true });
  const header = accepted.headers.get("set-cookie") ?? "";
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=strict/i);
  const cookie = header.split(";")[0];
  const authenticated = await GET(request("GET", cookie));
  assert.equal((await authenticated.json()).student.student_id, id);
  const task = randomUUID();
  await harness(db).as(A, () => db.query("select public.publish_student_homework($1,$2,'งานจากครู','อ่านโจทย์','2027-02-01','16:00',10,0)",[room,task]));
  const submitted = await homeworkWrite(request("POST",cookie,{id:task,version:1,answer:"คำตอบจากมือถือ",prior:null,student:id,room}));
  assert.equal(submitted.status,200);
  assert.ok((await submitted.json()).receivedAt);
  const loaded = await homeworkRead(request("GET",cookie));
  assert.equal((await loaded.json()).assignments.find((a:{id:string})=>a.id===task).answer,"คำตอบจากมือถือ");
  assert.equal((await homeworkRead(request("GET"))).status,401);
  assert.equal((await DELETE(request("DELETE", cookie))).status, 200);
  assert.equal((await GET(request("GET", cookie))).status, 401);
});

test("โอนห้องแล้วโอนกลับ รหัสและเซสชันเดิมหมดสิทธิ์ถาวร", async () => {
  const id = await student(), code = await issue(id), token = await login(code);
  assert.ok(token);
  for (const owner of [B, A]) await db.query("update public.classrooms set user_id=$1 where id=$2", [owner, room]);
  assert.deepEqual(await identify(token), []);
  assert.equal(await login(code), null);
});

test("สิทธิ์แลกรหัสและอ่านเซสชันสงวนไว้ให้ server ส่วนบัญชีครูออกได้เฉพาะรหัส", async () => {
  const result = await db.query<{ role: string; issue: boolean; exchange: boolean; read: boolean; rows: boolean }>(
    `select role, has_function_privilege(role,'public.issue_student_code(uuid,uuid,text)','execute') as issue,
       has_function_privilege(role,'public.open_student_session(text,text)','execute') as exchange,
       has_function_privilege(role,'public.read_student_session(text)','execute') as read,
       has_table_privilege(role,'private.student_access_codes','select') as rows
       from unnest(array['anon','authenticated','service_role']) role`);
  assert.deepEqual(result.rows, [
    { role: "anon", issue: false, exchange: false, read: false, rows: false },
    { role: "authenticated", issue: true, exchange: false, read: false, rows: false },
    { role: "service_role", issue: false, exchange: true, read: true, rows: false },
  ]);
});

test("ครูเผยแพร่ นักเรียนสองคนเห็นเฉพาะฉบับตน ส่งซ้ำไม่เพิ่มแถว ฉบับค้างขัดกัน และเปิดฐานข้อมูลใหม่ได้", async () => {
  const one = await student(), two = await student(), task = randomUUID();
  const token = await login(await issue(one)), second = await login(await issue(two));
  assert.ok(token && second);
  const publish = (who: typeof A | typeof B, version: number) => harness(db).as(who, () => db.query(
    "select public.publish_student_homework($1,$2,'อ่านแล้วตอบ','ตอบหนึ่งข้อ','2027-01-05','16:30',10,$3)", [room,task,version]));
  const view = async (session: string) => (await service<{ v: { assignments: { id: string; answer: string|null; grade: { score:number;maxScore:number;feedback:string;receipt:string;version:number } | null }[] } }>(
    "select public.student_homework_view($1) v", [session]))[0].v;
  const answer = async (session: string, studentId: string, text: string, version = 1, prior: string|null = null) =>
    (await service<{ stamp: string }>("select public.submit_student_homework($1,$2,$3,$4,$5,$6,$7)::text stamp",
      [session, task, version, text, prior, studentId, room]))[0].stamp;
  await assert.rejects(publish(B,0), /room_access_denied/);
  await publish(A,0);
  const first = await answer(token,one,"คำตอบหนึ่ง");
  assert.equal(await answer(token,one,"คำตอบหนึ่ง"), first);
  await assert.rejects(answer(token,one,"แก้จากหน้าเก่า"), /answer_changed/);
  await assert.rejects(answer(second,one,"อีกบัญชี"), /session_changed/);
  assert.equal((await view(second)).assignments.find(a=>a.id===task)?.answer, null);
  await publish(A,1);
  await assert.rejects(answer(token,one,"แก้โจทย์เก่า",1,first), /homework_changed/);
  const revised = await answer(token,one,"ฉบับแก้ไข",2,first);
  const snapshot = await db.dumpDataDir();
  await db.close();
  db = await PGlite.create({ loadDataDir: snapshot });
  assert.equal((await view(token)).assignments.find(a=>a.id===task)?.answer, "ฉบับแก้ไข");
  const read = () => db.query<{ v: { withdrawn: boolean; answers: {answer:string}[] } }>("select public.teacher_student_homework($1,$2) v",[room,task]);
  const published = await harness(db).as(A,read);
  assert.deepEqual(published.rows[0].v.answers.map(a=>a.answer),["ฉบับแก้ไข"]);
  await assert.rejects(harness(db).as(B,read),/room_access_denied/);
  const withdraw = (teacher: typeof A | typeof B, expected: number) => harness(db).as(teacher, () =>
    db.query("select public.withdraw_student_homework($1,$2,$3)", [room,task,expected]));
  await assert.rejects(withdraw(B,2), /room_access_denied/);
  await assert.rejects(withdraw(A,1), /homework_changed/);
  await withdraw(A,2);
  assert.equal((await view(token)).assignments.some(a=>a.id===task), false);
  await assert.rejects(answer(token,one,"withdrawn",3), /homework_changed/);
  await assert.rejects(publish(A,2), /homework_changed/);
  const archived = (await harness(db).as(A,read)).rows[0].v;
  assert.equal(archived.withdrawn,true);
  assert.deepEqual(archived.answers,published.rows[0].v.answers);
  await publish(A,3);
  assert.equal((await view(token)).assignments.find(a=>a.id===task)?.answer,"ฉบับแก้ไข");
  assert.equal((await view(second)).assignments.find(a=>a.id===task)?.answer,null);
  const grade = (who: typeof A | typeof B, score: number, version = 0, receipt = revised) =>
    harness(db).as(who, () => db.query("select public.return_student_homework_grade($1,$2,$3,4,$4,$5,$6,'ลองทบทวนข้อสอง')",[room,task,one,receipt,version,score]));
  await assert.rejects(grade(B,8), /room_access_denied/);
  await assert.rejects(grade(A,11), /invalid_grade/);
  await assert.rejects(grade(A,7,0,first), /grade_changed/);
  await grade(A,0);
  const returned = async (session:string) => (await view(session)).assignments.find(a=>a.id===task)?.grade;
  assert.equal((await returned(token))?.score,0);
  assert.equal((await returned(token))?.feedback,"ลองทบทวนข้อสอง");
  await answer(second,two,"คำตอบอีกคน",4);
  assert.equal(await returned(second),null);
  await assert.rejects(grade(A,7),/grade_changed/);
  await grade(A,7.5,1);
  const updated = await answer(token,one,"แก้อีกครั้ง",4,revised);
  await assert.rejects(grade(A,9,2),/grade_changed/);
  assert.equal((await returned(token))?.score,7.5);
  await grade(A,9,2,updated);
  assert.equal((await returned(token))?.version,3);
  assert.equal(await returned(second),null);
  const grants=await db.query<{role:string;allowed:boolean}>(`select role,has_function_privilege(role,
    'public.return_student_homework_grade(uuid,text,uuid,integer,timestamptz,integer,numeric,text)','execute') allowed
    from unnest(array['anon','authenticated','service_role']) role`);
  assert.deepEqual(grants.rows.map(row=>[row.role,row.allowed]),[["anon",false],["authenticated",true],["service_role",false]]);
  await publish(A,4);
  await assert.rejects(grade(A,8,3,updated),/homework_changed/);
  const gradedSnapshot=await db.dumpDataDir();
  await db.close();
  db=await PGlite.create({loadDataDir:gradedSnapshot});
  const persisted=await returned(token);
  assert.equal(persisted?.score,9);
  assert.equal(persisted?.maxScore,10);
  assert.equal(persisted?.feedback,"ลองทบทวนข้อสอง");
  assert.equal(await returned(second),null);
});
