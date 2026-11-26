// 📌 หน้าที่: วาดรูปตัวละครนักเรียน/ครู Class+ ทับไฟล์เดิมใน public (ขนาด/ชื่อไฟล์เดิม) จาก src/lib/class-kid-avatar.ts
// เหตุผล: รูปชุดเดิม (students/, avatars/, mascots/) เลียนแบบตัวละครการ์ตูนลิขสิทธิ์ — 2026-11-22 ผู้ใช้สั่งเอาออก
// วิธีใช้: npx tsx scripts/render_class_kids.mts  (รันซ้ำได้ ผลเหมือนเดิมทุกครั้ง)
import fs from "node:fs";
import { chromium } from "playwright";
import { classKidSvg, type KidReaction } from "../src/lib/class-kid-avatar";

type Job = { file: string; id: string; w: number; h: number; reaction?: KidReaction | null };
const jobs: Job[] = [];
for (const level of ["primary", "secondary"]) {
  for (const g of ["boy", "girl"]) {
    const n = level === "primary" ? 12 : 10;
    for (let i = 1; i <= n; i++) jobs.push({ file: `public/students/${level}-${g}-${i}.png`, id: `${g === "boy" ? "B" : "G"}-${level}-${i}`, w: 600, h: 800 });
  }
}
for (let i = 1; i <= 8; i++) {
  jobs.push({ file: `public/avatars/avatar-${i}.png`, id: `${i <= 4 ? "B" : "G"}-avatar-${i}`, w: 512, h: 512 });
  jobs.push({ file: `public/avatars/student-${i}.png`, id: `${i <= 4 ? "B" : "G"}-student-${i}`, w: 512, h: 512 });
}
const EXPR: Record<string, KidReaction | null> = {
  avatar: null, laugh: "delighted", shock: "surprised", smug: "bashful", clapping: "delighted", shy: "bashful",
  studious: "blink", cheer: "starstruck", panic: "dizzy", facepalm: "sleepy", teaching: null,
};
for (const f of fs.readdirSync("public/mascots")) {
  const m = f.match(/^([bgt])(\d\d)_([a-z]+)\.png$/);
  if (!m) continue;
  const id = m[1] === "t" ? `T${m[2]}` : `${m[1].toUpperCase()}${m[2]}`;
  // ใช้สัดส่วนของตัวละครเอง (เดิมไฟล์สูงมาก ตัวละครจะเล็กติดขอบล่าง)
  jobs.push({ file: `public/mascots/${f}`, id, w: 420, h: 490, reaction: EXPR[m[3]] ?? null });
}

const b = await chromium.launch();
const page = await b.newPage();
for (const j of jobs) {
  if (!fs.existsSync(j.file)) continue;
  let { w, h } = j;
  if (!w || !h) {
    // ขนาดเดิมของไฟล์ (PNG: อ่านจาก IHDR)
    const buf = fs.readFileSync(j.file);
    w = buf.readUInt32BE(16);
    h = buf.readUInt32BE(20);
  }
  const svg = classKidSvg(j.id, { reaction: j.reaction ?? null }).replace("<svg ", `<svg preserveAspectRatio="xMidYMax meet" width="${w}" height="${h}" `);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.locator("svg").screenshot({ path: j.file, omitBackground: true });
  process.stdout.write(".");
}
await b.close();
console.log(`\nrendered ${jobs.filter((j) => fs.existsSync(j.file)).length} files`);
