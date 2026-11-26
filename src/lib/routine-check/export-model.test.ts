// Usage: npx tsx --test src/lib/routine-check/export-model.test.ts
// SYSTEM-11 / R6: แบบเอกสาร + ไฟล์ XLSX/DOCX จริง (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { buildDocModel, splitWideTable, type DocModel } from "./export-model";
import { buildXlsx } from "./export-xlsx";
import { buildDocx } from "./export-docx";
import { largeFixture, normalFixture, snapshotOf } from "../../../scripts/fixtures/routine-export-fixtures";

function model(m: ReturnType<typeof buildDocModel>): DocModel {
  if (!m.ok) throw new Error(m.message);
  return m.value;
}
const allText = (d: DocModel) => JSON.stringify(d);

test("แบบรายวัน: รอบที่ยืนยัน/รายชื่อ/ผล/รายละเอียด · ยังไม่เช็คแสดงตรง · หลายรอบสรุปไม่นับซ้ำ · ร่างไม่แสดงเว้นแต่เลือกพร้อมป้าย · งด/ไม่มีบันทึกแจ้งตรง", () => {
  const f = normalFixture();
  const s = snapshotOf({ form: "daily", ...f, date: "2026-11-30" });
  const d = model(buildDocModel(s));
  assert.equal(d.orientation, "portrait");
  const cls = d.sections.filter((x) => x.title.startsWith("เข้าเรียน"));
  assert.deepEqual(cls.map((x) => x.title), ["เข้าเรียน · รอบ 1", "เข้าเรียน · รอบ 2"]);
  const r2 = cls[1].table!.rows;
  assert.equal(r2.find((r) => r.number === 2)!.result, "ยังไม่เช็ค", "unchecked is not absent");
  const r1 = cls[0].table!.rows;
  assert.equal(r1.find((r) => r.number === 1)!.detail, "มาสาย 08:40 น. · หมายเหตุ: =1+2 ผู้ปกครองมาส่งช้า");
  assert.equal(r1.find((r) => r.number === 3)!.result, "ลาป่วย");
  assert.match(String(r1.find((r) => r.number === null)!.name), /ไม่อยู่ในรายชื่อห้องปัจจุบัน/, "no invented name for a moved-out student");
  // สรุปวัน = report snapshot (มา 2: sid1+sid5 คนไม่ซ้ำข้าม 2 รอบ)
  const sum = d.sections.find((x) => x.title.startsWith("สรุปเข้าเรียน"))!;
  const daily = s.report.daily["default:class"]["2026-11-30"];
  assert.equal(daily.counts!.present, 2);
  assert.match(sum.notes[0], new RegExp(`^มา ${daily.counts!.present} · ขาด ${daily.counts!.absent} · ลา ${daily.counts!.leave}`));
  assert.match(sum.notes[1], /ร้อยละมา: 50% \(2\/4\)/);
  const quiet = d.sections.find((x) => x.title === "กิจกรรมที่ไม่มีผลในวันนี้")!.notes.join("|");
  assert.match(quiet, /แปรงฟัน: ไม่มีกิจกรรมวันนี้ \(แปรงฟันงดเพราะน้ำไม่ไหล\)/);
  assert.match(quiet, /กินข้าว: มีแต่ร่าง 1 รอบ — ยังไม่ยืนยัน/);
  assert.ok(!allText(d).includes("ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด"), "drafts hidden by default");
  const withDrafts = model(buildDocModel(snapshotOf({ form: "daily", ...f, date: "2026-11-30", includeDrafts: true })));
  const lunch = withDrafts.sections.find((x) => x.title === "กินข้าว")!;
  assert.deepEqual(lunch.badges, ["ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด"]);
  assert.ok(!withDrafts.sections.some((x) => x.title.startsWith("สรุปกินข้าว")), "draft never enters a confirmed summary");
  // ไม่มีผลยืนยัน → ไม่สร้างเอกสาร
  assert.equal(buildDocModel(snapshotOf({ form: "daily", ...f, date: "2026-11-30", activityId: "default:lunch" })).ok, false);
});

test("แบบช่วงวัน: สัญลักษณ์ครบ · เพิ่มภายหลัง/ย้ายออก/ไม่ทราบรายชื่อ · ยอดคน-วันและร้อยละ = report · วันร่าง/งด/ไม่มีบันทึกอยู่ในหมายเหตุ · ชื่อกิจกรรมเดิม", () => {
  const f = normalFixture();
  const s = snapshotOf({ form: "range", ...f, activityId: "default:class" });
  const d = model(buildDocModel(s));
  assert.equal(d.orientation, "landscape");
  const t = d.sections[0].table!;
  const row = (n: number | null) => t.rows.find((r) => r.number === n)!;
  assert.deepEqual([row(1)["d:2026-11-30"], row(1)["d:2026-12-01"], row(1)["d:2026-12-02"]], ["ม", "ม", "ม"]);
  assert.equal(row(4)["d:2026-11-30"], "·", "joined later: not in that day's roster");
  assert.equal(row(2)["d:2026-12-02"], "?", "unknown roster day");
  assert.equal(row(3)["d:2026-11-30"], "ล");
  const totals = s.report.activities.find((a) => a.activityId === "default:class")!;
  const foot = t.footRows![1];
  assert.equal(foot["n:present"], totals.personDays.present);
  assert.equal(foot["n:absent"], totals.personDays.absent);
  assert.match(d.sections[0].notes[1], new RegExp(`${totals.percent.numerator}/${totals.percent.denominator}\\) คน-วัน`));
  assert.match(d.sections[0].notes.join("|"), /ไม่ทราบรายชื่อของวันนั้น/);
  for (const sym of ["–", "·", "?", "คน-วัน", "ไม่นับเป็นวันขาดหรือวันเรียน"]) assert.ok(d.legend.join("|").includes(sym), sym);
  const milk = model(buildDocModel(snapshotOf({ form: "range", ...f, activityId: "default:milk" })));
  assert.match(milk.headerLines.find(([k]) => k === "กิจกรรม")![1], /ดื่มนมโรงเรียน \(เดิม: ดื่มนม\)/);
  assert.match(milk.sections[0].notes.join("|"), /ชื่อกิจกรรมที่ใช้ในช่วงนี้/);
  assert.equal(buildDocModel(snapshotOf({ form: "range", ...f, activityId: "default:teeth" })).ok, false, "no confirmed results → no document");
});

test("แบบสรุปหลายกิจกรรม: ยอดรายกิจกรรม = report · หัวเอกสารใช้ข้อมูลจริง ว่าง = ว่าง ไม่เติมชื่อ/ลายเซ็น · ไม่อ้างแบบราชการ", () => {
  const f = normalFixture();
  const s = snapshotOf({ form: "summary", ...f });
  const d = model(buildDocModel(s));
  for (const t of s.report.activities) {
    const r = d.sections[0].table!.rows.find((x) => String(x.activity).startsWith(t.name))!;
    assert.equal(r.confirmed, t.days.confirmed, t.name);
    assert.equal(r.denominator, t.percent.denominator, t.name);
    assert.equal(r.off, t.days["day-off"], t.name);
  }
  assert.equal(d.headerLines.find(([k]) => k === "โรงเรียน")![1], "", "blank stays blank");
  assert.equal(d.headerLines.find(([k]) => k === "ผู้จัดทำ")![1], "");
  assert.deepEqual(d.signatures, ["ผู้จัดทำ", "ผู้ตรวจสอบ"]);
  assert.ok(!allText(d).includes("สพฐ"), "no official-standard claim");
  assert.ok(d.footnotes.some((x) => x.includes("ไม่ใช่แบบฟอร์มราชการ")));
  const typed = model(buildDocModel(snapshotOf({ form: "summary", ...f, header: { schoolName: "โรงเรียนสังเคราะห์", preparer: "ครูทดสอบ ระบบ" } })));
  assert.equal(typed.headerLines.find(([k]) => k === "โรงเรียน")![1], "โรงเรียนสังเคราะห์");
});

test("ตารางกว้างแบ่งเป็นชุด คอลัมน์เลขที่/ชื่อซ้ำทุกชุด ยอดอยู่ชุดสุดท้าย", () => {
  const f = largeFixture();
  const d = model(buildDocModel(snapshotOf({ form: "range", ...f, activityId: "default:class" })));
  const t = d.sections[0].table!;
  assert.equal(t.rows.length, 45);
  const parts = splitWideTable(t, 4);
  assert.ok(parts.length >= 2);
  for (const p of parts) assert.deepEqual(p.columns.slice(0, 2).map((c) => c.key), ["number", "name"]);
  assert.ok(parts.at(-1)!.columns.some((c) => c.key === "n:present"));
  assert.ok(!parts[0].columns.some((c) => c.key === "n:present"));
});

test("XLSX จริง: เปิดด้วย ExcelJS ได้ · ตัวเลขเป็น number · หัวคอลัมน์วันที่เป็น Date · ข้อความคล้ายสูตรเป็นข้อความ · freeze/หัวพิมพ์ซ้ำ/A4 แนวนอน", async () => {
  const f = normalFixture();
  const buf = Buffer.from(await buildXlsx(model(buildDocModel(snapshotOf({ form: "range", ...f, activityId: "default:class" })))));
  assert.equal(buf.subarray(0, 2).toString(), "PK", "zip container");
  const zip = await JSZip.loadAsync(buf);
  assert.ok(zip.file("[Content_Types].xml") && zip.file("xl/workbook.xml") && zip.file("xl/worksheets/sheet1.xml"));
  assert.ok(!(await zip.file("xl/worksheets/sheet1.xml")!.async("string")).includes("<f>"), "no formulas at all");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  assert.equal(ws.pageSetup.orientation, "landscape");
  assert.equal(ws.pageSetup.paperSize, 9);
  assert.match(String(ws.pageSetup.printTitlesRow), /^\d+:\d+$/);
  const view = ws.views[0] as { state: string; ySplit: number; xSplit: number };
  assert.deepEqual([view.state, view.xSplit], ["frozen", 2]);
  let dateHeaders = 0;
  let numbers = 0;
  ws.eachRow((row) =>
    row.eachCell((cell) => {
      if (cell.value instanceof Date) dateHeaders++;
      if (typeof cell.value === "number") numbers++;
      assert.notEqual(cell.type, ExcelJS.ValueType.Formula);
    })
  );
  assert.equal(dateHeaders, 3, "three confirmed date columns typed as Date");
  assert.ok(numbers > 10, "counts and student numbers are numeric");
  // ข้อความคล้ายสูตรในแบบรายวัน
  const daily = Buffer.from(await buildXlsx(model(buildDocModel(snapshotOf({ form: "daily", ...f, date: "2026-11-30" })))));
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.load(daily as unknown as ExcelJS.Buffer);
  let found = false;
  wb2.worksheets[0].eachRow((row) =>
    row.eachCell((cell) => {
      if (typeof cell.value === "string" && cell.value.includes("=1+2")) {
        found = true;
        assert.equal(cell.type, ExcelJS.ValueType.String);
      }
    })
  );
  assert.ok(found, "formula-like note kept as text");
});

test("DOCX จริง: OOXML ไม่ใช่ HTML · ตารางมีหัวซ้ำ แถวไม่ตัด · แนวนอนสำหรับช่วงวัน · ข้อความไทย/อักขระพิเศษถูก escape · เลขหน้า", async () => {
  const f = normalFixture();
  const buf = (await buildDocx(model(buildDocModel(snapshotOf({ form: "daily", ...f, date: "2026-11-30" }))))) as Buffer;
  assert.equal(buf.subarray(0, 2).toString(), "PK");
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml")!.async("string");
  assert.ok(!/<html/i.test(xml));
  assert.ok(xml.includes("<w:tblHeader") && xml.includes("<w:cantSplit"));
  assert.ok(xml.includes("เด็กหญิงกมลชนก ใจดี"));
  assert.ok(xml.includes("&lt;ทดสอบ&gt; &amp;"), "special characters escaped as text");
  assert.ok(xml.includes('w:cs="TH Sarabun New"'), "Thai complex-script font set");
  const footer = Object.keys(zip.files).find((k) => k.startsWith("word/footer"));
  assert.ok(footer && (await zip.file(footer)!.async("string")).includes("PAGE"));
  const range = (await buildDocx(model(buildDocModel(snapshotOf({ form: "range", ...largeFixture(), activityId: "default:class" }))))) as Buffer;
  const rxml = await (await JSZip.loadAsync(range)).file("word/document.xml")!.async("string");
  assert.ok(rxml.includes('w:orient="landscape"'));
  assert.ok((rxml.match(/<w:tbl>/g) ?? []).length >= 1);
});
