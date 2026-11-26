// 📌 หน้าที่: "ดูตัวอย่างการใช้งาน" สำหรับครูที่ยังไม่สมัคร — ภาพจากหน้าจอจริงของ Class+ ทีละงาน แล้วชวนสมัคร
// ธีมสีน้ำ Mode A เดียวกับหน้าแรก (WatercolorLanding) · ไม่มีลิงก์ตรงเข้าฟีเจอร์ (ต้องล็อกอินก่อน)
// ภาพอยู่ public/showcase/*.jpg — ถ่ายจากหน้าจริงด้วยข้อมูลห้องตัวอย่าง (ไม่ใช่ข้อมูลนักเรียนจริง)
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ClassPlusMark } from "@/components/brand/ClassPlusMark";

export const metadata: Metadata = {
  title: "ดูตัวอย่างการใช้งาน | Class+",
  description: "ภาพหน้าจอจริงของ Class+ ตั้งแต่เช็คชื่อ เปิดเกมหน้าชั้น จนถึงทำเอกสารและคะแนน",
};

const heading = "font-[family-name:var(--font-prompt)]";
const btn =
  "wc-btn inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] px-6 text-base font-semibold no-underline";
const btnPrimary = `${btn} bg-[var(--wc-primary)] text-white hover:bg-[var(--wc-primary-hover)]`;
const btnSecondary = `${btn} border-[1.5px] border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)]`;

type Shot = { src: string; alt: string; w: number; h: number };
type Section = {
  id: string;
  kicker: string;
  title: string;
  lead: string;
  steps: Array<{ title: string; body: string }>;
  main: Shot;
  phone?: Shot;
  extra: Array<Shot & { caption: string }>;
  wash: string;
};

const SECTIONS: Section[] = [
  {
    id: "classroom",
    kicker: "ห้องเรียน",
    title: "เข้าคาบ เช็คชื่อ จบใน 1 นาที",
    lead: "เปิดหน้า \"วันนี้\" เห็นทุกห้องที่สอนและนักเรียนที่ต้องดูแล กดเริ่มคาบแล้วเช็คชื่อบนผังห้องได้ทันที",
    steps: [
      { title: "เลือกห้องแล้วเริ่มคาบ", body: "หน้าวันนี้รวมห้องที่สอน งานที่ต้องทำ และนักเรียนที่ขาดหรือสายบ่อย" },
      { title: "เช็คชื่อบนผังห้อง", body: "แตะโต๊ะเพื่อเปลี่ยน มา / สาย / ลา / ขาด ตัวเลขสรุปด้านบนขยับตาม" },
      { title: "ขึ้นจอหน้าห้อง", body: "โหมดฉายตัวอักษรใหญ่ มีปุ่มสุ่มชื่อ จับเวลา และเปิดเกม" },
    ],
    main: { src: "/showcase/today.jpg", alt: "หน้าวันนี้ของครู แสดงห้องที่สอนและปุ่มเริ่มคาบเรียน", w: 1280, h: 800 },
    extra: [
      { src: "/showcase/seat.jpg", alt: "ผังห้องเรียน 3 แถว 4 โต๊ะ พร้อมสถานะการมาเรียนของแต่ละคน", w: 1280, h: 800, caption: "ผังห้อง · แตะโต๊ะเพื่อเช็คชื่อ" },
      { src: "/showcase/projector.jpg", alt: "โหมดฉายหน้าห้อง รายชื่อนักเรียนตัวใหญ่และปุ่มสุ่มชื่อ จับเวลา เปิดเกม", w: 1280, h: 720, caption: "โหมดฉายหน้าห้อง" },
    ],
    wash: "var(--wc-wash-blue)",
  },
  {
    id: "games",
    kicker: "สอนหน้าชั้น",
    title: "เกมหน้าชั้น ครูฉาย นักเรียนตอบด้วยมือถือ",
    lead: "ครูเปิดห้องได้รหัส PIN นักเรียนเข้าเล่นจากมือถือโดยไม่ต้องสมัคร ตอบด้วยปุ่ม 4 สี ▲ ◆ ● ■",
    steps: [
      { title: "เปิดเกมได้รหัส PIN", body: "แข่งรถ ชักเย่อ หรือควิซสด 4 สี เลือกชุดคำถามหรือสร้างเองได้" },
      { title: "นักเรียนใส่ PIN เข้าห้อง", body: "สแกน QR หรือพิมพ์รหัสที่หน้าเข้าเกม ใช้ได้ทั้งมือถือและแท็บเล็ต" },
      { title: "เล่นพร้อมกันทั้งห้อง", body: "ตอบถูกรถพุ่ง เชือกขยับ คะแนนขึ้นบนจอครูทันที" },
    ],
    main: { src: "/showcase/racing.jpg", alt: "จอครูเกมแข่งรถตอบคำถาม มีโจทย์และตัวเลือก 4 สีด้านล่าง", w: 1280, h: 800 },
    phone: { src: "/showcase/racing-phone.jpg", alt: "มือถือนักเรียนขณะแข่งรถ ปุ่มคำตอบ 4 สีขนาดใหญ่", w: 390, h: 844 },
    extra: [
      { src: "/showcase/tug.jpg", alt: "เกมชักเย่อสองทีมบนจอครู พร้อมโจทย์คำถาม", w: 1280, h: 800, caption: "ชักเย่อ 2 ทีม" },
      { src: "/showcase/wheel.jpg", alt: "วงล้อสุ่มชื่อนักเรียนจากห้องเรียน", w: 1280, h: 800, caption: "วงล้อสุ่มชื่อจากรายชื่อห้อง" },
      { src: "/showcase/scoreboard.jpg", alt: "กระดานคะแนนทีม 4 ทีมพร้อมปุ่มเพิ่มคะแนน", w: 1280, h: 800, caption: "คะแนนทีม" },
    ],
    wash: "var(--wc-wash-butter)",
  },
  {
    id: "documents",
    kicker: "เอกสารและคะแนน",
    title: "เอกสารราชการ พิมพ์ A4 ได้ทันที",
    lead: "กรอกด้านซ้าย เห็นหน้ากระดาษ A4 ด้านขวา พิมพ์หรือดาวน์โหลด Word ได้เลย ส่วนคะแนนส่งออก ปพ.5 เป็น Excel",
    steps: [
      { title: "เลือกแบบฟอร์ม", body: "ใบลา หนังสือขออนุญาต แผนการสอน ข้อสอบ และรายงานการมาเรียน" },
      { title: "ดึงชื่อจากห้องเรียน", body: "เลือกนักเรียนแล้วชื่อ ชั้น เลขที่ เติมให้อัตโนมัติ" },
      { title: "พิมพ์ / Word / Excel", body: "ขนาด A4 ตามแบบราชการ ฟอนต์สารบรรณ ไม่ล้นหน้า" },
    ],
    main: { src: "/showcase/letter.jpg", alt: "หน้าหนังสือลาของนักเรียน ฟอร์มด้านซ้ายและพรีวิว A4 ด้านขวา", w: 1280, h: 800 },
    extra: [
      { src: "/showcase/catalog.jpg", alt: "หน้าเมนูทั้งหมด จัดกลุ่มตามงานครูพร้อมช่องค้นหา", w: 1280, h: 800, caption: "เมนูทั้งหมด · ค้นหาได้ทุกงาน" },
    ],
    wash: "var(--wc-wash-sage)",
  },
];

function BrowserFrame({ shot, priority = false }: { shot: Shot; priority?: boolean }) {
  return (
    <figure className="m-0 overflow-hidden rounded-[18px] border border-[var(--wc-border)] bg-white shadow-[0_12px_32px_rgba(91,74,50,.12)]">
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-[var(--wc-border)] bg-[var(--wc-paper-grain)] px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#E8A0A0]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#EFD28A]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#A9D3B2]" />
      </div>
      <Image src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} priority={priority} sizes="(min-width: 1024px) 760px, 100vw" className="block h-auto w-full" />
    </figure>
  );
}

function PhoneFrame({ shot }: { shot: Shot }) {
  return (
    <figure className="m-0 w-[150px] shrink-0 overflow-hidden rounded-[26px] border-[6px] border-[var(--wc-ink)] bg-[var(--wc-ink)] shadow-[0_12px_28px_rgba(43,42,51,.25)] sm:w-[180px]">
      <Image src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} sizes="180px" className="block h-auto w-full rounded-[18px]" />
    </figure>
  );
}

export default function ShowcasePage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--wc-paper)] text-[var(--wc-text-primary)]">
      <div aria-hidden="true" className="wc-wash pointer-events-none -right-40 -top-32 h-[380px] w-[560px]" style={{ background: "var(--wc-wash-butter)", opacity: 0.6, filter: "blur(22px)" }} />
      <div aria-hidden="true" className="wc-wash pointer-events-none -left-48 top-[420px] h-[360px] w-[520px]" style={{ background: "var(--wc-wash-peach)", opacity: 0.45, filter: "blur(26px)" }} />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 no-underline text-[var(--wc-text-primary)]">
          <ClassPlusMark size={36} />
          <span className={`text-xl font-bold ${heading}`}>Class+</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Link href="/login" className={`${btnSecondary} hidden sm:inline-flex`}>เข้าสู่ระบบ</Link>
          <Link href="/register" className={btnPrimary}>เริ่มใช้ฟรี</Link>
        </nav>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-16 px-4 pb-20 pt-6 sm:space-y-24 sm:px-8 sm:pt-10">
        <section className="max-w-3xl space-y-4">
          <p className="m-0 text-sm font-semibold text-[var(--wc-primary)]">ดูตัวอย่างการใช้งาน</p>
          <h1 className={`m-0 text-[32px] font-bold leading-tight sm:text-[44px] ${heading}`}>1 วันของครูกับ Class+</h1>
          <p className="m-0 text-base leading-relaxed text-[var(--wc-text-secondary)] sm:text-lg">
            ภาพจากหน้าจอจริงของเว็บ ตั้งแต่เข้าคาบเช็คชื่อ เปิดเกมให้นักเรียนตอบด้วยมือถือ จนถึงทำใบลาและส่งออกคะแนน ปพ.5
          </p>
          <nav aria-label="ไปยังหัวข้อ" className="flex flex-wrap gap-2 pt-1">
            {SECTIONS.map((s, i) => (
              <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold text-[var(--wc-text-secondary)] no-underline hover:border-[var(--wc-border-hover)]">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--wc-primary-wash)] text-xs font-bold text-[var(--wc-primary)] tabular-nums">{i + 1}</span>
                {s.kicker}
              </a>
            ))}
          </nav>
        </section>

        {SECTIONS.map((s, idx) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="relative scroll-mt-6 space-y-8">
            <div aria-hidden="true" className="wc-wash pointer-events-none -z-0 h-[320px] w-[520px]" style={{ background: s.wash, opacity: 0.5, filter: "blur(28px)", top: 40, [idx % 2 ? "left" : "right"]: -120 }} />
            <div className={`relative grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${idx % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
              <div className="space-y-5 lg:pt-6">
                <p className="m-0 text-sm font-semibold text-[var(--wc-primary)]">
                  {idx + 1} · {s.kicker}
                </p>
                <h2 id={`${s.id}-title`} className={`m-0 text-[26px] font-bold leading-snug sm:text-[32px] ${heading}`}>{s.title}</h2>
                <p className="m-0 leading-relaxed text-[var(--wc-text-secondary)]">{s.lead}</p>
                <ol className="m-0 list-none space-y-3 p-0">
                  {s.steps.map((st, i) => (
                    <li key={st.title} className="flex gap-3 rounded-2xl border border-[var(--wc-border)] bg-white p-3.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--wc-ink)] text-sm font-bold text-white tabular-nums">{i + 1}</span>
                      <span>
                        <b className="block font-semibold">{st.title}</b>
                        <span className="text-sm text-[var(--wc-text-secondary)]">{st.body}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="relative">
                <BrowserFrame shot={s.main} priority={idx === 0} />
                {s.phone && (
                  <div className="absolute -bottom-8 -right-2 hidden sm:block lg:-right-6">
                    <PhoneFrame shot={s.phone} />
                  </div>
                )}
              </div>
            </div>
            {s.phone && (
              <div className="flex justify-center sm:hidden">
                <PhoneFrame shot={s.phone} />
              </div>
            )}
            <div className={`relative grid gap-5 ${s.extra.length > 2 ? "sm:grid-cols-3" : s.extra.length === 2 ? "sm:grid-cols-2" : "sm:max-w-xl"} ${s.phone ? "sm:pt-6" : ""}`}>
              {s.extra.map((x) => (
                <div key={x.src} className="space-y-2">
                  <BrowserFrame shot={x} />
                  <p className="m-0 text-center text-sm font-semibold text-[var(--wc-text-secondary)]">{x.caption}</p>
                </div>
              ))}
            </div>
          </section>
        ))}

        <section aria-labelledby="cta-title" className="relative overflow-hidden rounded-[28px] border border-[var(--wc-border)] bg-white px-6 py-10 text-center shadow-[0_8px_24px_rgba(91,74,50,.08)] sm:px-12">
          <h2 id="cta-title" className={`m-0 text-[26px] font-bold sm:text-[32px] ${heading}`}>ลองกับห้องของคุณเอง</h2>
          <p className="mx-auto mb-6 mt-2 max-w-xl text-[var(--wc-text-secondary)]">สมัครฟรี ไม่ต้องใช้บัตร เพิ่มห้องและวางรายชื่อจาก Excel ได้ในไม่กี่นาที</p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/register" className={`${btnPrimary} min-h-14 w-full text-[17px] sm:w-auto`}>เริ่มใช้ฟรี ไม่ต้องใช้บัตร</Link>
            <Link href="/login" className={`${btnSecondary} min-h-14 w-full text-[17px] sm:w-auto`}>มีบัญชีแล้ว เข้าสู่ระบบ</Link>
          </div>
          <p className="m-0 mt-5 text-sm text-[var(--wc-text-secondary)]">
            นักเรียน? <Link href="/play" className="font-semibold text-[var(--wc-primary)]">เข้าเกมด้วยรหัส PIN</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
