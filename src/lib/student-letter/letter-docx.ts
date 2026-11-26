// 📌 หน้าที่: ส่งออกใบลานักเรียนเป็น Word (.docx) จากเนื้อหาชุดเดียวกับพรีวิว A4
// A4 · ขอบบน 2.5 ซม. ซ้าย 3 ซม. ขวา/ล่าง 2 ซม. · ตัวอักษร 16pt (ตามระเบียบงานสารบรรณ)
import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import type { LetterContent } from "./letter";

const CM = 567; // twips ต่อ 1 ซม.

export async function buildLetterDocx(c: LetterContent, font: string): Promise<Blob> {
  const run = (text: string, bold = false, size = 32) => new TextRun({ text, bold, size, font });
  const p = (children: TextRun[], opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; indent?: number } = {}) =>
    new Paragraph({
      children,
      alignment: opts.align,
      spacing: { before: opts.before ?? 0, after: opts.after ?? 0 },
      indent: opts.indent ? { firstLine: opts.indent } : undefined,
    });
  const signBlock = { left: Math.round(8 * CM) };
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: Math.round(2.5 * CM), left: 3 * CM, right: 2 * CM, bottom: 2 * CM },
          },
        },
        children: [
          p([run(c.title, true, 40)], { align: AlignmentType.CENTER, after: 240 }),
          p([run(c.writtenAt)], { align: AlignmentType.RIGHT }),
          p([run(c.dateLine)], { align: AlignmentType.RIGHT, after: 200 }),
          p([run("เรื่อง ", true), run(c.subject)]),
          p([run("เรียน ", true), run(c.recipient)], { after: 160 }),
          p([run(c.body)], { indent: Math.round(1.25 * CM), align: AlignmentType.THAI_DISTRIBUTE }),
          p([run(c.closing)], { indent: Math.round(1.25 * CM), before: 160 }),
          new Paragraph({ children: [run("ขอแสดงความนับถือ")], alignment: AlignmentType.CENTER, spacing: { before: 600 }, indent: signBlock }),
          new Paragraph({ children: [run("ลงชื่อ ...........................................")], alignment: AlignmentType.CENTER, spacing: { before: 480 }, indent: signBlock }),
          new Paragraph({ children: [run(c.signer)], alignment: AlignmentType.CENTER, indent: signBlock }),
          new Paragraph({ children: [run(c.signerRole)], alignment: AlignmentType.CENTER, indent: signBlock }),
          p([run(c.teacherNote, false, 30)], { before: 600 }),
          p([run(c.teacherSign, false, 30)], { before: 240 }),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}
