// Usage: npx tsx --test src/lib/routine-check/export-save.test.ts
// SYSTEM-11A: ผลสร้างไฟล์ที่ค้างอยู่ต้องไม่ดาวน์โหลด/แจ้งสำเร็จเมื่อบริบทเปลี่ยนหรือ dialog ปิด
// ใช้ createExportSaver + encoder จริง (buildXlsx/buildDocx) จำลองเฉพาะ "ความหน่วง" ก่อนคืนผล
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { buildDocModel, type DocModel } from "./export-model";
import { buildXlsx } from "./export-xlsx";
import { buildDocx } from "./export-docx";
import { createExportSaver, defaultEncoders, type ExportEncoders, type ExportFile, type ExportFileKind, type SaveLive, type SaveState } from "./export-save";
import { normalFixture, snapshotOf } from "../../../scripts/fixtures/routine-export-fixtures";

function modelFor(roomName: string): DocModel {
  const m = buildDocModel(snapshotOf({ form: "summary", ...normalFixture(), room: { roomName, subjectName: "ประจำชั้น" } }));
  if (!m.ok) throw new Error(m.message);
  return m.value;
}
const MODEL_A = modelFor("ห้อง-A");
const MODEL_B = modelFor("ห้อง-B");

/** gate = ความหน่วงที่ควบคุมได้ · encoder จริงทำงานหลัง gate */
function gatedEncoders() {
  const gates: Array<() => void> = [];
  const wait = () => new Promise<void>((r) => gates.push(r));
  const enc: ExportEncoders = {
    xlsx: async (m) => {
      await wait();
      return buildXlsx(m);
    },
    docx: async (m) => {
      await wait();
      return buildDocx(m) as Promise<BlobPart>;
    },
  };
  return { enc, release: (i: number) => gates[i](), pending: () => gates.length };
}

function harness(encoders: ExportEncoders) {
  const live: SaveLive = { alive: true, key: "A|1", req: 1 };
  const delivered: ExportFile[] = [];
  const states: Array<SaveState | null> = [];
  const saver = createExportSaver({ live: () => ({ ...live }), deliver: (f) => delivered.push(f), onChange: (s) => states.push(s), encoders });
  return { live, delivered, states, saver };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

for (const kind of ["xlsx", "docx"] as ExportFileKind[]) {
  test(`${kind}: บริบทเดิม → ดาวน์โหลดไฟล์จริงของ snapshot นั้น + แจ้งสำเร็จ`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const p = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    assert.equal(h.saver.isBusy(), true);
    assert.equal(h.states.at(-1)?.busy, kind);
    g.release(0);
    assert.equal(await p, "saved");
    assert.equal(h.delivered.length, 1);
    assert.equal(h.delivered[0].name, `${MODEL_A.fileBase}.${kind}`);
    const zip = await JSZip.loadAsync(Buffer.from(await h.delivered[0].blob.arrayBuffer()));
    assert.ok(zip.file(kind === "xlsx" ? "xl/workbook.xml" : "word/document.xml"), "real OOXML file");
    assert.match(h.states.at(-1)?.done ?? "", new RegExp(`${MODEL_A.fileBase}\\.${kind}`));
    assert.equal(h.states.at(-1)?.busy, null);
    assert.equal(h.saver.isBusy(), false);
  });

  test(`${kind}: เปลี่ยนบริบทระหว่างรอ (key+req) → ไม่ดาวน์โหลด ไม่แจ้งสำเร็จ/ผิดพลาดจากผลเก่า`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const p = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    const before = h.states.length;
    h.live.key = "B|1";
    h.live.req = 2;
    g.release(0);
    assert.equal(await p, "stale");
    assert.equal(h.delivered.length, 0);
    assert.equal(h.states.length, before, "no state callback from the stale result");
    assert.ok(!h.states.some((s) => s?.done || s?.error));
  });

  test(`${kind}: เปลี่ยน key ใน render แต่ effect ยังไม่ทำงาน (req ไม่ขยับ) → ยังทิ้งผลเก่า`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const p = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    h.live.key = "A|2"; // เปลี่ยนตัวเลือก/ห้อง/ช่วง/วัน/หัวเอกสาร — req เดิม
    g.release(0);
    assert.equal(await p, "stale");
    assert.equal(h.delivered.length, 0);
    assert.ok(!h.states.some((s) => s?.done));
  });

  test(`${kind}: ปิด dialog/unmount ระหว่างรอ → ไม่ดาวน์โหลด ไม่เรียก state`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const p = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    const before = h.states.length;
    h.live.alive = false;
    g.release(0);
    assert.equal(await p, "stale");
    assert.equal(h.delivered.length, 0);
    assert.equal(h.states.length, before);
  });

  test(`${kind}: ผลเก่าที่ล้มเหลวหลังเปลี่ยนบริบท ไม่แสดง error ของคำขอใหม่`, async () => {
    const old: ExportEncoders = { ...defaultEncoders, [kind]: async () => { await tick(); throw new Error("encoder boom"); } };
    const h = harness(old);
    const p = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    h.live.key = "B|1";
    h.live.req = 2;
    assert.equal(await p, "stale");
    assert.ok(!h.states.some((s) => s?.error));
  });

  test(`${kind}: คำขอใหม่หลังเปลี่ยนบริบทดาวน์โหลดถูกไฟล์ · ผลเก่ามาทีหลังไม่ล้าง busy/ไม่ดาวน์โหลดซ้ำ`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const oldP = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    h.live.key = "B|1";
    h.live.req = 2;
    assert.equal(h.saver.isBusy(), false, "an old request of another context does not block a new one");
    const newP = h.saver.save(kind, { model: MODEL_B, key: "B|1" });
    await tick();
    assert.equal(g.pending(), 2);
    assert.equal(h.states.at(-1)?.busy, kind);
    const busySeq = h.states.at(-1)!.seq;
    g.release(0); // ผลเก่าเสร็จก่อน
    assert.equal(await oldP, "stale");
    assert.equal(h.delivered.length, 0);
    assert.equal(h.states.at(-1)?.seq, busySeq, "old result did not touch the new request state");
    assert.equal(h.states.at(-1)?.busy, kind, "new request still busy");
    assert.equal(h.saver.isBusy(), true);
    g.release(1);
    assert.equal(await newP, "saved");
    assert.deepEqual(h.delivered.map((f) => f.name), [`${MODEL_B.fileBase}.${kind}`]);
    assert.match(h.states.at(-1)?.done ?? "", /ห้อง-B/);
    assert.equal(h.saver.isBusy(), false);
  });

  test(`${kind}: ผลเก่าเสร็จหลังคำขอใหม่เสร็จแล้ว ก็ไม่ดาวน์โหลด/ไม่ทับข้อความสำเร็จ`, async () => {
    const g = gatedEncoders();
    const h = harness(g.enc);
    const oldP = h.saver.save(kind, { model: MODEL_A, key: "A|1" });
    await tick();
    h.live.key = "B|1";
    h.live.req = 2;
    const newP = h.saver.save(kind, { model: MODEL_B, key: "B|1" });
    await tick();
    g.release(1);
    assert.equal(await newP, "saved");
    const states = h.states.length;
    g.release(0);
    assert.equal(await oldP, "stale");
    assert.equal(h.delivered.length, 1);
    assert.equal(h.states.length, states);
  });
}

test("กดซ้ำระหว่างรอในบริบทเดียวกัน = ไม่เริ่มคำขอซ้อน", async () => {
  const g = gatedEncoders();
  const h = harness(g.enc);
  const p = h.saver.save("xlsx", { model: MODEL_A, key: "A|1" });
  await tick();
  assert.equal(await h.saver.save("docx", { model: MODEL_A, key: "A|1" }), "ignored");
  g.release(0);
  assert.equal(await p, "saved");
  assert.equal(g.pending(), 1);
});

test("target ที่ key ไม่ตรงปัจจุบันตั้งแต่เริ่ม (snapshot เก่า) = ไม่เริ่ม", async () => {
  const g = gatedEncoders();
  const h = harness(g.enc);
  assert.equal(await h.saver.save("xlsx", { model: MODEL_A, key: "OLD" }), "ignored");
  assert.equal(g.pending(), 0);
  assert.equal(h.states.length, 0);
});
