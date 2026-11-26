// 📌 หน้าที่: หน้าอธิบายการเก็บสถิติการใช้งานเพื่อการวิจัย (ประกาศความเป็นส่วนตัวตาม PDPA) — เปิดได้โดยไม่ต้องล็อกอิน
import type { Metadata } from "next";
import Link from "next/link";
import { BACKGROUND_FIELDS, CONSENT_VERSION, RESEARCH_EVENTS } from "@/lib/research/config";

export const metadata: Metadata = { title: "การเก็บสถิติเพื่อการวิจัย · Class+" };

const heading = "font-[family-name:var(--font-prompt)]";
const card = "rounded-[20px] border border-[var(--wc-border)] bg-white p-5 sm:p-6";

export default function ResearchNoticePage() {
  return (
    <main className="min-h-screen bg-[var(--wc-paper,#FAF7F2)] px-4 py-10 text-[var(--wc-text-primary,#2B2A33)]">
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        <Link href="/" className="text-sm font-semibold text-[var(--wc-primary)]">
          ← กลับหน้าแรก Class+
        </Link>
        <header>
          <p className="text-sm font-semibold text-[var(--wc-primary)]">ประกาศความเป็นส่วนตัว · ฉบับ {CONSENT_VERSION}</p>
          <h1 className={`mt-1 text-3xl font-bold sm:text-4xl ${heading}`}>การเก็บสถิติการใช้งานเพื่อการวิจัย</h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--wc-text-secondary)]">
            Class+ เปิดให้ครูใช้ฟรีทุกฟีเจอร์ในช่วงนี้ และขอเก็บสถิติการใช้งานแบบไม่ระบุตัวตนจากครูที่ยินยอม
            เพื่อใช้ในโครงงาน “ผู้ช่วยครู” และเพื่อพัฒนาเว็บ
          </p>
        </header>

        <section className={card}>
          <h2 className={`text-xl font-semibold ${heading}`}>สิ่งที่เก็บ</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[var(--wc-text-secondary)]">
            {Object.values(RESEARCH_EVENTS).map((label) => (
              <li key={label}>{label}</li>
            ))}
            <li>ข้อมูลพื้นฐาน (ไม่บังคับ ตอบเฉพาะที่อยากตอบ): {BACKGROUND_FIELDS.map((f) => f.label).join(" · ")}</li>
            <li>คำตอบแบบสอบถามความพึงพอใจ SUS 10 ข้อ และความเห็น (ถ้าตอบ)</li>
          </ul>
        </section>

        <section className={card}>
          <h2 className={`text-xl font-semibold ${heading}`}>สิ่งที่ไม่เก็บ</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[var(--wc-text-secondary)]">
            <li>ชื่อ คะแนน หรือข้อมูลใด ๆ ของนักเรียน</li>
            <li>เนื้อหาเอกสาร แผนการสอน ใบงาน หรือข้อความที่พิมพ์</li>
            <li>ที่อยู่เว็บแบบเต็ม รหัสห้องเรียน ตำแหน่งที่ตั้ง หรือ IP</li>
          </ul>
        </section>

        <section className={card}>
          <h2 className={`text-xl font-semibold ${heading}`}>การใช้และการเก็บรักษา</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[var(--wc-text-secondary)]">
            <li>ระบุตัวด้วยรหัสวิจัยแบบสุ่ม ไม่ใช่อีเมล — รายงานเป็นภาพรวมเท่านั้น ไม่ชี้ตัวครูรายบุคคล</li>
            <li>ครูแต่ละคนอ่านข้อมูลของครูคนอื่นไม่ได้ ผู้ดูแลระบบเห็นเฉพาะสรุป</li>
            <li>เก็บไว้จนจบโครงงาน แล้วลบทั้งหมด</li>
            <li>ไม่ยินยอมก็ใช้ Class+ ได้ทุกฟีเจอร์เหมือนกัน</li>
          </ul>
        </section>

        <section className={card}>
          <h2 className={`text-xl font-semibold ${heading}`}>เปลี่ยนใจได้ทุกเมื่อ</h2>
          <p className="mt-2 text-[var(--wc-text-secondary)]">
            ถอนความยินยอม และเลือกลบข้อมูลที่เก็บไปแล้วได้ที่{" "}
            <Link href="/dashboard/profile#research" className="font-semibold text-[var(--wc-primary)] underline">
              หน้าโปรไฟล์ → การมีส่วนร่วมในงานวิจัย
            </Link>{" "}
            · ติดต่อผู้วิจัย (ผู้พัฒนา Class+): LINE @classplus
          </p>
        </section>
      </div>
    </main>
  );
}
