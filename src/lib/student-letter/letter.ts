// 📌 หน้าที่: เนื้อหาใบลา/ขออนุญาตของนักเรียน (ผู้ปกครองยื่น) — ชุดเดียวใช้ทั้งพรีวิว A4 พิมพ์ และ Word (.docx)
// PHASE-1 แบบ Documents: ใบลาป่วย · ใบลากิจ · ขออนุญาตออกนอกบริเวณโรงเรียน

export type LetterKind = "sick" | "personal" | "permission";

export interface LetterInput {
  kind: LetterKind;
  studentName: string;
  className: string;
  studentNo: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (ลา) — ขออนุญาตใช้วันเดียว
  timeFrom: string; // HH:MM (ขออนุญาต)
  timeTo: string;
  reason: string;
  recipient: string;
  guardianName: string;
  guardianRelation: string;
  writtenAt: string;
  writtenDate: string; // YYYY-MM-DD
  thaiDigits: boolean;
}

export interface LetterContent {
  title: string;
  writtenAt: string;
  dateLine: string;
  subject: string;
  recipient: string;
  body: string;
  closing: string;
  signer: string;
  signerRole: string;
  teacherNote: string;
  teacherSign: string;
}

export const KIND_LABEL: Record<LetterKind, string> = {
  sick: "ใบลาป่วย",
  personal: "ใบลากิจ",
  permission: "ขออนุญาตออกนอกบริเวณโรงเรียน",
};

const THAI_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const BLANK = "..............................";

export function toThaiDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => "๐๑๒๓๔๕๖๗๘๙"[Number(d)]);
}

function parts(iso: string): { d: number; m: number; y: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { d, m: mo, y };
}

/** "20 พฤศจิกายน พ.ศ. 2569" — ว่าง/ผิดรูปแบบ = เส้นประให้เขียนเอง */
export function thaiLongDate(iso: string): string {
  const p = parts(iso);
  return p ? `${p.d} ${THAI_MONTHS[p.m - 1]} พ.ศ. ${p.y + 543}` : BLANK;
}

/** จำนวนวันลา (นับรวมวันแรกและวันสุดท้าย) — ช่วงไม่ถูกต้อง = null */
export function leaveDays(start: string, end: string): number | null {
  const a = parts(start);
  const b = parts(end);
  if (!a || !b) return null;
  const ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
  const days = Math.round(ms / 864e5) + 1;
  return days >= 1 ? days : null;
}

const or = (v: string, fallback = BLANK) => (v.trim() ? v.trim() : fallback);

export function buildLetter(i: LetterInput): LetterContent {
  const student = or(i.studentName);
  const cls = or(i.className, "........");
  const no = or(i.studentNo, "....");
  const guardian = or(i.guardianName);
  const relation = or(i.guardianRelation, "ผู้ปกครอง");
  const who = `ข้าพเจ้า ${guardian} ${relation === "ผู้ปกครอง" ? "ผู้ปกครองของ" : `${relation}และผู้ปกครองของ`} ${student} นักเรียนชั้น ${cls} เลขที่ ${no}`;
  const reason = or(i.reason, "..............................................................");
  const d = parts(i.writtenDate);
  const dateLine = d ? `วันที่ ${d.d} เดือน ${THAI_MONTHS[d.m - 1]} พ.ศ. ${d.y + 543}` : "วันที่ ...... เดือน .................. พ.ศ. ........";

  let subject: string;
  let body: string;
  if (i.kind === "permission") {
    subject = "ขออนุญาตให้นักเรียนออกนอกบริเวณโรงเรียน";
    const time = i.timeFrom || i.timeTo ? ` ระหว่างเวลา ${or(i.timeFrom, "......")} น. ถึง ${or(i.timeTo, "......")} น.` : "";
    body = `${who} ขออนุญาตให้นักเรียนออกนอกบริเวณโรงเรียน เพื่อ${reason} ในวันที่ ${thaiLongDate(i.startDate)}${time} โดยข้าพเจ้าจะรับผิดชอบดูแลนักเรียนตลอดช่วงเวลาดังกล่าว`;
  } else {
    const word = i.kind === "sick" ? "ป่วย" : "กิจ";
    subject = `ขอลา${word}`;
    const days = leaveDays(i.startDate, i.endDate);
    const range =
      i.startDate === i.endDate || !i.endDate
        ? `ในวันที่ ${thaiLongDate(i.startDate)}`
        : `ตั้งแต่วันที่ ${thaiLongDate(i.startDate)} ถึงวันที่ ${thaiLongDate(i.endDate)}`;
    body = `${who} ขออนุญาตให้นักเรียนลา${word} เนื่องจาก${reason} ${range}${days ? ` รวม ${days} วัน` : ""}`;
  }

  const content: LetterContent = {
    title: KIND_LABEL[i.kind],
    writtenAt: `เขียนที่ ${or(i.writtenAt)}`,
    dateLine,
    subject,
    recipient: or(i.recipient, i.className.trim() ? `ครูประจำชั้น ${i.className.trim()}` : "ครูประจำชั้น"),
    body,
    closing: "จึงเรียนมาเพื่อโปรดพิจารณา",
    signer: `( ${i.guardianName.trim() || "..........................................."} )`,
    signerRole: relation,
    teacherNote: "ความเห็นครูประจำชั้น ☐ อนุญาต ☐ ไม่อนุญาต",
    teacherSign: "ลงชื่อ ........................................... ครูประจำชั้น",
  };
  if (!i.thaiDigits) return content;
  return Object.fromEntries(Object.entries(content).map(([k, v]) => [k, toThaiDigits(v)])) as unknown as LetterContent;
}
