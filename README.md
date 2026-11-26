<p align="center">
  <img src="public/brand/classplus-192.png" alt="Class+" width="88" />
</p>

<h1 align="center">Class+ — ผู้ช่วยครูไทย ครบในที่เดียว</h1>

<p align="center">
  เช็กชื่อ เปิดเกมหน้าชั้น และทำเอกสาร ปพ.5 แผนการสอน ใบลา ตารางสอน จบในเว็บเดียว — สำหรับครู ป.1 – ม.6
</p>

<p align="center">
  <a href="https://classplus-nine.vercel.app"><b>🌐 classplus-nine.vercel.app</b></a>
  &nbsp;·&nbsp; ใช้ฟรีทุกฟีเจอร์ (สมัครสมาชิก)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=fff" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_+_RLS-3ECF8E?logo=supabase&logoColor=fff" alt="Supabase" />
  <img src="https://img.shields.io/badge/Tailwind-v4-38BDF8?logo=tailwindcss&logoColor=fff" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Three.js-3D-000?logo=threedotjs" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vercel-deployed-000?logo=vercel" alt="Vercel" />
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="หน้าแรก Class+" width="100%" />
</p>

---

## ทำอะไรได้บ้าง

| หมวด | ฟีเจอร์ |
| --- | --- |
| **ห้องเรียน** | ห้องเรียนของฉัน + ผังโต๊ะ · เช็กชื่อ 1 คลิก · บันทึกประจำวัน · **ตารางสอน** (การ์ด “คาบนี้/คาบถัดไป” ในหน้าวันนี้) · ลิงก์ห้องเรียน |
| **สอนหน้าชั้น** | เกมสองจอ ครูฉายจอใหญ่ + นักเรียนกดจากมือถือด้วย PIN: แข่งรถตอบคำถาม, ชักเย่อตอบคำถาม, ควิซสด 4 สี (▲ ◆ ● ■) · วงล้อสุ่ม · จับเวลา · คะแนนทีม · สุ่มแบ่งกลุ่ม · วัดระดับเสียง |
| **วางแผน** | แผนการสอนด้วย AI · ข้อสอบและใบงาน · กระดาษคำตอบ · คลังคำสั่งแผนการสอน |
| **ตรวจและให้คะแนน** | งานมอบหมาย · สมุดคะแนน ปพ.5 (คัดลอก/วางกับ Excel ได้) · ตรวจข้อสอบ · วิเคราะห์ข้อสอบ (ค่า p, r, KR-20) |
| **เอกสารและรายงาน** | รายงานการมาเรียน · หนังสือลาและขออนุญาต · เลขหน้าเอกสาร Word (ก ข ค / 1 2 3) · วิเคราะห์เครื่องมือวิจัย (IOC, KR-20, Likert) · **ภาระงานครู** (สรุป 4 ด้าน พิมพ์ A4) · บันทึกน้ำหนัก-ส่วนสูง |

เอกสารทุกฉบับพิมพ์ได้ตามขนาด A4 แบบราชการ (TH Sarabun)

<p align="center">
  <img src="docs/screenshots/showcase.png" alt="ตัวอย่างการใช้งาน: 1 วันของครูกับ Class+" width="100%" />
</p>

## สถาปัตยกรรมโดยย่อ

- **Next.js 16 App Router + React 19** — หน้าครูอยู่ใต้ `/dashboard/**`, หน้านักเรียนใต้ `/play/**`
- **Supabase** — Auth + Postgres ทุกตารางเปิด Row Level Security; migration และ rollback อยู่ใน [`supabase/migrations`](supabase/migrations) / [`supabase/rollback`](supabase/rollback) พร้อมเทสต์ RLS ด้วย PGlite ใน [`supabase/tests`](supabase/tests)
- **เกมสองจอ** — state machine ของแต่ละห้องใน `src/lib/*RoomStore.ts` ซิงก์จอครูกับมือถือนักเรียนแบบเรียลไทม์
- **Design system** — โหมดครู (สงบ อ่านง่าย ตัวเลข tabular) และโหมดนักเรียน (ปุ่มใหญ่ 4 สี 4 รูปทรง) ดู [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md)

## รันในเครื่อง

```bash
git clone https://github.com/ssahtam/classplus.git
cd classplus
npm install
cp .env.example .env.local   # ใส่ NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

ตั้งฐานข้อมูล: รันไฟล์ใน `supabase/migrations/` ตามลำดับชื่อไฟล์ (ทุกไฟล์มี rollback ใน `supabase/rollback/`)

เสียงประกอบทั้งหมดใน `public/sounds/` สร้างด้วยโค้ดของโปรเจกต์: `python scripts/synth_sounds.py` (ต้องมี numpy และ ffmpeg)

## ตรวจคุณภาพ

```bash
npm test                     # unit tests หลัก
npx tsc --noEmit             # type-check
python scripts/auto_check.py # line count + คำต้องห้าม + type-check
```

---

© 2026 Class+ · All rights reserved.
