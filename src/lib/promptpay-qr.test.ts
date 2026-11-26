// ใช้: npx tsx --test src/lib/promptpay-qr.test.ts
// QR พร้อมเพย์ต้องอ่านได้จริง: วาดเมทริกซ์เป็นภาพแล้วถอดด้วย jsQR (ตัวอ่าน QR อิสระ) ต้องได้ข้อความเดิม
// (2026-11-22 ตัวเข้ารหัสเดิมที่เขียนเองสแกนไม่ได้ทุกยอด — ผู้ใช้แจ้ง "QR สแกนไม่ได้ในหน้าโดเนท")
import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { crc16CcittFalse, generatePromptPayPayload, generateQrMatrix } from "./promptpay-qr";

function decode(matrix: boolean[][]) {
  const quiet = 4;
  const scale = 6;
  const size = (matrix.length + quiet * 2) * scale;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  matrix.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark) return;
      for (let y = 0; y < scale; y++)
        for (let x = 0; x < scale; x++) {
          const i = (((r + quiet) * scale + y) * size + (c + quiet) * scale + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
    })
  );
  return jsQR(px, size, size)?.data ?? null;
}

test("donate/checkout QR decodes back to the exact PromptPay payload for every amount", () => {
  for (const amount of [undefined, 29, 59, 99, 199, 590, 1234.5]) {
    const payload = generatePromptPayPayload("0960658431", amount);
    assert.equal(decode(generateQrMatrix(payload)), payload, `amount ${amount}`);
  }
  // เลขประจำตัวผู้เสียภาษี 13 หลัก
  const taxId = generatePromptPayPayload("0105556000000", 100);
  assert.equal(decode(generateQrMatrix(taxId)), taxId);
});

test("PromptPay payload: EMVCo fields and a valid CRC", () => {
  const p = generatePromptPayPayload("096-065-8431", 59);
  assert.match(p, /^000201010212/); // dynamic QR (มียอด)
  assert.ok(p.includes("0016A000000677010111"), "PromptPay AID");
  assert.ok(p.includes("01130066960658431"), "phone as 0066 + 9 digits");
  assert.ok(p.includes("5303764") && p.includes("5802TH") && p.includes("540559.00"));
  assert.equal(p.slice(-4), crc16CcittFalse(p.slice(0, -4)));
  assert.match(generatePromptPayPayload("0960658431"), /^000201010211/); // static QR (ใส่ยอดเอง)
});
