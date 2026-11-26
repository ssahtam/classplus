// PHASE-1 Documents: ใบลานักเรียน — วันที่ไทย, จำนวนวันลา, เลขไทย, ช่องว่าง = เส้นประ (ไม่มีข้อมูลสมมุติ)
// Usage: npx tsx --test src/lib/student-letter/letter.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildLetter, leaveDays, thaiLongDate, toThaiDigits, type LetterInput } from "./letter";

const base: LetterInput = {
  kind: "sick", studentName: "เด็กหญิงกมล ใจดี", className: "ม.2/1", studentNo: "5",
  startDate: "2026-11-20", endDate: "2026-11-21", timeFrom: "", timeTo: "",
  reason: "มีไข้ ปวดศีรษะ", recipient: "", guardianName: "นางสมใจ ใจดี", guardianRelation: "มารดา",
  writtenAt: "บ้านเลขที่ 12", writtenDate: "2026-11-20", thaiDigits: false,
};

describe("student letter", () => {
  it("thai dates and inclusive leave days", () => {
    assert.equal(thaiLongDate("2026-11-20"), "20 พฤศจิกายน พ.ศ. 2569");
    assert.equal(thaiLongDate(""), "..............................");
    assert.equal(leaveDays("2026-11-20", "2026-11-21"), 2);
    assert.equal(leaveDays("2026-02-28", "2026-03-01"), 2);
    assert.equal(leaveDays("2026-11-21", "2026-11-20"), null);
  });

  it("sick leave body names student, class, number, range and day count", () => {
    const c = buildLetter(base);
    assert.equal(c.title, "ใบลาป่วย");
    assert.equal(c.subject, "ขอลาป่วย");
    assert.equal(c.recipient, "ครูประจำชั้น ม.2/1");
    assert.match(c.body, /นางสมใจ ใจดี มารดาและผู้ปกครองของ เด็กหญิงกมล ใจดี นักเรียนชั้น ม\.2\/1 เลขที่ 5/);
    assert.match(c.body, /ตั้งแต่วันที่ 20 พฤศจิกายน พ\.ศ\. 2569 ถึงวันที่ 21 พฤศจิกายน พ\.ศ\. 2569 รวม 2 วัน/);
    assert.equal(c.dateLine, "วันที่ 20 เดือน พฤศจิกายน พ.ศ. 2569");
  });

  it("empty fields become blanks to fill by hand, never sample data", () => {
    const c = buildLetter({ ...base, studentName: "", guardianName: "", className: "", studentNo: "", reason: "" });
    assert.match(c.body, /ข้าพเจ้า \.{10,}/);
    assert.equal(c.recipient, "ครูประจำชั้น");
    assert.equal(c.signer, "( ........................................... )");
  });

  it("permission letter uses one date and time window", () => {
    const c = buildLetter({ ...base, kind: "permission", reason: "ไปพบทันตแพทย์", timeFrom: "13:00", timeTo: "15:30" });
    assert.equal(c.subject, "ขออนุญาตให้นักเรียนออกนอกบริเวณโรงเรียน");
    assert.match(c.body, /เพื่อไปพบทันตแพทย์ ในวันที่ 20 พฤศจิกายน พ\.ศ\. 2569 ระหว่างเวลา 13:00 น\. ถึง 15:30 น\./);
  });

  it("thai digits applied to every line", () => {
    assert.equal(toThaiDigits("2569 ม.2/1"), "๒๕๖๙ ม.๒/๑");
    const c = buildLetter({ ...base, thaiDigits: true });
    assert.ok(!/[0-9]/.test(Object.values(c).join(" ")));
  });
});
