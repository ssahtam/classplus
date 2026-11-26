"use client";
// 📌 หน้าที่: หน้าแรก Class+ ธีม Watercolor (PHASE-1, แบบที่ผู้ใช้อนุมัติ: Claude Design "หน้าแรก · เดสก์ท็อป/มือถือ")
// - ราคาอ่านจาก LICENSE_TIER_META (แหล่งเดียวกับ /api/payment) — ไม่เขียนตัวเลขซ้ำในหน้า
// - ช่อง PIN นักเรียนพาไป /play?pin=… (หน้าเดิมตรวจรหัสต่อ)
// - สีน้ำเป็นพื้นหลังตกแต่งเท่านั้น (aria-hidden, pointer-events: none)
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LICENSE_TIER_META, type LicenseTierCode } from "@/lib/license-types";
import { ClassPlusMark } from "@/components/brand/ClassPlusMark";
import { signOutAction } from "@/app/actions/auth";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { DONATE_ENABLED, FREE_ACCESS } from "@/lib/features";
import dynamic from "next/dynamic";
// โหลดหน้าต่าง QR (มีตัวเข้ารหัส QR) เมื่อกดเท่านั้น — ไม่ถ่วงการโหลดหน้า
const DonateModal = dynamic(() => import("@/components/payment/DonateModal").then((m) => m.DonateModal), { ssr: false });

const C = {
  paper: "var(--wc-paper)",
  ink: "var(--wc-text-primary)",
  sub: "var(--wc-text-secondary)",
  muted: "var(--wc-text-muted)",
  border: "var(--wc-border)",
  primary: "var(--wc-primary)",
};

const heading = "font-[family-name:var(--font-prompt)]";
const btn =
  "wc-btn inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] px-6 text-base font-semibold no-underline " +
  heading;
const btnPrimary = `${btn} bg-[var(--wc-primary)] text-white hover:bg-[var(--wc-primary-hover)]`;
const btnSecondary = `${btn} border-[1.5px] border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)]`;
const card = "rounded-[20px] border border-[var(--wc-border)] bg-white shadow-[0_4px_16px_rgba(91,74,50,.07)]";

const PLANS: Array<{ tier: LicenseTierCode; name: string; per: string; note: string; cta: string; highlight?: boolean }> = [
  { tier: "M30", name: "PRO รายเดือน", per: "/ 30 วัน", note: "ลองใช้ครบทุกเครื่องมือ", cta: "เลือก" },
  { tier: "T180", name: "PRO รายเทอม", per: "/ 180 วัน", note: "คุ้มสำหรับครูประจำชั้น", cta: "เลือก" },
  { tier: "LIFE", name: "PRO ตลอดชีพ", per: "จ่ายครั้งเดียว", note: "อัปเดตฟรีตลอดอายุการใช้งาน", cta: "เลือกแพ็กเกจนี้", highlight: true },
  { tier: "SCH365", name: "โรงเรียน", per: "/ ปี", note: "ครูไม่จำกัด · ใบเสร็จสำหรับเบิกงบ", cta: "ขอใบเสนอราคา" },
];

const PILLARS = [
  {
    title: "ห้องเรียนของฉัน",
    tint: "var(--wc-primary-wash)",
    stroke: "var(--wc-primary)",
    icon: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M16 3.5a4 4 0 0 1 0 9M22 21a6 6 0 0 0-4-5.6" /></>,
    items: ["เช็คชื่อ มา ขาด ลา สาย 1 คลิก", "บันทึกนม แปรงฟัน อาหาร ออมเงิน", "สุ่มชื่อ จัดกลุ่ม จับเวลา"],
    href: "/dashboard/classroom",
  },
  {
    title: "เกมและกิจกรรม",
    tint: "var(--wc-secondary-wash)",
    stroke: "var(--wc-secondary)",
    icon: <><rect x="2" y="6" width="20" height="12" rx="4" /><path d="M6 12h4M8 10v4" /><circle cx="16" cy="11" r="1" /><circle cx="18" cy="13" r="1" /></>,
    items: ["สองจอ ครูฉาย นักเรียนตอบด้วยมือถือ", "จอสัมผัส / Smartboard แตะเล่นหน้าห้อง", "จอฉายหน้าห้อง ครูคุมจากคอมพิวเตอร์"],
    href: "/dashboard/games",
  },
  {
    title: "เอกสารและประเมินผล",
    tint: "var(--wc-success-soft)",
    stroke: "var(--wc-success)",
    icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
    items: ["ปพ.5 ตัดเกรดอัตโนมัติ ส่งออก Excel", "แผนการสอน วPA ครบ 10 องค์ประกอบ", "ตรวจข้อสอบ OMR และวิเคราะห์ข้อสอบ"],
    href: "/dashboard/documents",
  },
];

const STEPS = [
  { n: 1, title: "เริ่มคาบ", body: "เปิดห้องที่สอนตอนนี้ เช็คชื่อทั้งห้องได้ในคลิกเดียว", bg: "rgba(169,196,235,.35)" },
  { n: 2, title: "สอนสนุก", body: "เปิดเกมทบทวน นักเรียนตอบด้วยมือถือ เห็นผลสดบนจอหน้าห้อง", bg: "rgba(246,201,168,.35)" },
  { n: 3, title: "ปิดคาบ", body: "เก็บคะแนนลง ปพ.5 และพิมพ์เอกสาร A4 ตามแบบราชการ", bg: "rgba(191,216,194,.4)" },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 no-underline" style={{ color: C.ink }}>
      <ClassPlusMark size={40} />
      <span className={`text-2xl font-bold ${heading}`}>Class+</span>
    </Link>
  );
}

function StudentPin({ compactId }: { compactId: string }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = pin.replace(/\D/g, "");
    if (clean.length < 4) {
      setError("กรุณาใส่รหัส PIN จากจอหน้าห้อง");
      return;
    }
    router.push(`/play?pin=${encodeURIComponent(clean)}`);
  };
  return (
    <form
      onSubmit={submit}
      aria-label="นักเรียนเข้าเกม"
      className="relative z-[1] flex flex-wrap items-center gap-4 rounded-[20px] border px-6 py-5 sm:px-8"
      style={{ background: "rgba(245,226,161,.35)", borderColor: C.border }}
    >
      <div className="min-w-[240px] flex-1">
        <h2 className={`m-0 text-xl font-bold sm:text-[22px] ${heading}`}>นักเรียน? เข้าเกมด้วยรหัส PIN</h2>
        <p className="m-0 mt-0.5 text-[15px]" style={{ color: C.sub }}>
          ไม่ต้องสมัครสมาชิก ใช้มือถือหรือแท็บเล็ตได้เลย
        </p>
        {error && (
          <p role="alert" className="m-0 mt-1 text-sm font-semibold" style={{ color: "var(--wc-danger)" }}>
            {error}
          </p>
        )}
      </div>
      <label htmlFor={compactId} className="sr-only">
        รหัส PIN
      </label>
      <input
        id={compactId}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={8}
        value={pin}
        onChange={(e) => {
          setPin(e.target.value);
          setError(null);
        }}
        placeholder="ใส่รหัส 6 หลัก"
        className={`h-[60px] w-full rounded-[14px] border-[3px] bg-white text-center text-xl font-bold tracking-[.15em] sm:w-60 ${heading}`}
        style={{ borderColor: "var(--wc-ink)", color: C.ink }}
      />
      <button
        type="submit"
        className={`${btn} min-h-[60px] w-full border-[3px] text-lg text-white sm:w-auto`}
        style={{ background: "#168A4A", borderColor: "var(--wc-ink)", boxShadow: "0 5px 0 #0B5E31" }}
      >
        เข้าเกม
      </button>
    </form>
  );
}

export default function WatercolorLanding({ signedIn = false, accountLabel = "" }: { signedIn?: boolean; accountLabel?: string }) {
  return (
    <div className="relative min-h-screen overflow-hidden font-[family-name:var(--font-ibm)]" style={{ background: C.paper, color: C.ink }}>
      <div aria-hidden="true" className="wc-wash" style={{ width: 560, height: 360, left: -160, top: 40, background: "var(--wc-wash-peach)", opacity: 0.55 }} />
      <div aria-hidden="true" className="wc-wash" style={{ width: 640, height: 420, right: -180, top: 80, background: "var(--wc-wash-blue)", opacity: 0.6 }} />
      <div aria-hidden="true" className="wc-wash" style={{ width: 520, height: 320, left: -140, top: 1500, background: "var(--wc-wash-sage)", opacity: 0.5 }} />
      <div aria-hidden="true" className="wc-wash" style={{ width: 560, height: 360, right: -160, top: 1700, background: "var(--wc-wash-lilac)", opacity: 0.5 }} />

      <div className="relative z-[1] mx-auto max-w-[1200px] px-4 sm:px-8">
        <header className="flex flex-wrap items-center gap-4 py-4 sm:gap-7 sm:py-5">
          <Logo />
          <nav aria-label="เมนูหลัก" className="hidden flex-1 flex-wrap gap-6 md:flex">
            {[
              ["#features", "ฟีเจอร์"],
              ["#games", "เกมและกิจกรรม"],
              ...(FREE_ACCESS
                ? [["#pricing", "ใช้ฟรี"]]
                : [
                    ["#pricing", "ราคา"],
                    ["#school", "สำหรับโรงเรียน"],
                  ]),
            ].map(([href, label]) => (
              <a key={href} href={href} className="font-medium no-underline" style={{ color: C.sub }}>
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex gap-2 md:ml-0">
            {signedIn ? (
              <>
                <form
                  action={signOutAction}
                  onSubmit={() => {
                    // ออกจาก session ฝั่งเบราว์เซอร์ด้วย (เหมือนปุ่มในแถบข้าง)
                    try {
                      void createBrowserClient().auth.signOut();
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="hidden items-center gap-2 sm:flex"
                  data-landing-account
                >
                  <span className="max-w-[220px] truncate text-sm" style={{ color: C.sub }} title={accountLabel}>
                    ล็อกอินเป็น <b style={{ color: C.ink }}>{accountLabel || "บัญชีของคุณ"}</b>
                  </span>
                  <button type="submit" className={`${btnSecondary} min-h-10 px-3 text-sm`}>
                    ออกจากระบบ
                  </button>
                </form>
                <Link href="/dashboard" className={btnPrimary}>
                  ไปที่หน้าวันนี้ →
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className={btnSecondary}>
                  เข้าสู่ระบบ
                </Link>
                <Link href="/register" className={`${btnPrimary} hidden sm:inline-flex`}>
                  เริ่มใช้ฟรี
                </Link>
              </>
            )}
          </div>
        </header>

        <section className="flex flex-wrap items-center gap-10 pb-10 pt-8 sm:gap-14 sm:pt-14">
          <div className="flex min-w-[280px] flex-[1_1_520px] flex-col gap-5">
            <span className="self-start rounded-full px-3.5 py-1.5 text-sm font-semibold" style={{ background: "var(--wc-secondary-wash)", color: "var(--wc-secondary)" }}>
              สำหรับครูไทย ป.1 – ม.6
            </span>
            <h1 className={`m-0 text-[38px] font-bold leading-[1.18] sm:text-[60px] ${heading}`}>
              ผู้ช่วยครูไทย
              <br />
              ครบในที่เดียว
            </h1>
            <p className="m-0 max-w-[540px] text-base leading-relaxed sm:text-[19px]" style={{ color: C.sub }}>
              เช็คชื่อ เปิดเกมหน้าชั้น และทำเอกสาร ปพ.5 แผนการสอน ใบลา จบในเว็บเดียว ใช้ง่ายตั้งแต่วันแรก
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={signedIn ? "/dashboard" : "/register"} className={`${btnPrimary} min-h-14 w-full text-[17px] sm:w-auto`}>
                {signedIn ? "ไปที่หน้าวันนี้ — คุณล็อกอินอยู่" : "เริ่มใช้ฟรี ไม่ต้องใช้บัตร"}
              </Link>
              <Link href="/showcase" className={`${btnSecondary} min-h-14 w-full text-[17px] sm:w-auto`}>
                ดูตัวอย่างการใช้งาน
              </Link>
            </div>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm font-medium" style={{ color: C.sub }}>
              <li>✓ เช็คชื่อ 1 คลิก</li>
              <li>✓ วางจาก Excel ได้</li>
              <li>✓ พิมพ์ A4 ตามแบบราชการ</li>
            </ul>
          </div>

          <div aria-hidden="true" className={`${card} hidden flex-[1_1_440px] flex-col gap-3.5 p-6 md:flex`} style={{ maxWidth: 520 }}>
            <div className={`text-lg font-semibold ${heading}`}>ตัวอย่างหน้า &ldquo;วันนี้&rdquo;</div>
            <div className="grid grid-cols-3 gap-3">
              {[
                ["มาเรียน", "32/35", "var(--wc-success)"],
                ["ส่งงานแล้ว", "28", "var(--wc-primary)"],
                ["ต้องดูแล", "3", "var(--wc-secondary)"],
              ].map(([l, v, c]) => (
                <div key={l} className="rounded-[14px] p-3.5" style={{ background: "var(--wc-paper-grain)" }}>
                  <div className="text-[13px]" style={{ color: C.sub }}>{l}</div>
                  <div className={`text-[26px] font-bold tabular-nums ${heading}`} style={{ color: c }}>{v}</div>
                </div>
              ))}
            </div>
            {[
              ["นักเรียนตัวอย่าง 1", "มา", "var(--wc-success-soft)", "var(--wc-success)"],
              ["นักเรียนตัวอย่าง 2", "สาย", "var(--wc-warning-soft)", "var(--wc-warning)"],
              ["นักเรียนตัวอย่าง 3", "ลา", "var(--wc-primary-wash)", "var(--wc-primary)"],
            ].map(([n, s, bg, fg]) => (
              <div key={n} className="flex items-center rounded-[10px] border px-3 py-2" style={{ borderColor: C.border }}>
                <span className="flex-1 text-sm font-medium">{n}</span>
                <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: bg, color: fg }}>{s}</span>
              </div>
            ))}
            <div className="grid grid-cols-4 gap-2">
              {[
                ["#D93348", <path key="t" d="M12 3 22 20H2z" />, "#fff"],
                ["#1B6FE0", <path key="d" d="M12 2 22 12 12 22 2 12z" />, "#fff"],
                ["#F2A516", <circle key="c" cx="12" cy="12" r="10" />, "#2B2A33"],
                ["#168A4A", <rect key="s" x="3" y="3" width="18" height="18" rx="2" />, "#fff"],
              ].map(([bg, shape, fill], i) => (
                <div key={i} className="grid h-11 place-items-center rounded-xl" style={{ background: bg as string, boxShadow: "0 4px 0 #2B2A33" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill={fill as string}>{shape}</svg>
                </div>
              ))}
            </div>
          </div>
        </section>

        <StudentPin compactId="landing-pin" />

        <section id="features" className="flex flex-col gap-7 pb-6 pt-16 sm:pt-[72px]">
          <div>
            <h2 className={`m-0 text-[26px] font-bold sm:text-4xl ${heading}`}>ครบ 3 งานหลักของครู ในเว็บเดียว</h2>
            <p className="m-0 mt-1.5 text-base sm:text-[17px]" style={{ color: C.sub }}>เลือกจากสิ่งที่ต้องทำวันนี้ ไม่ต้องจำว่าเมนูอยู่ตรงไหน</p>
          </div>
          <div className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
            {PILLARS.map((p) => (
              <article key={p.title} id={p.title === "เกมและกิจกรรม" ? "games" : undefined} className={`${card} flex flex-col gap-3 p-6 sm:p-7`}>
                <span aria-hidden="true" className="grid h-[52px] w-[52px] place-items-center rounded-[14px]" style={{ background: p.tint }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={p.stroke} strokeWidth="1.8" strokeLinecap="round">{p.icon}</svg>
                </span>
                <h3 className={`m-0 text-[22px] font-bold ${heading}`}>{p.title}</h3>
                <ul className="m-0 pl-[18px] text-[15px] leading-[1.8]" style={{ color: C.sub }}>
                  {p.items.map((i) => <li key={i}>{i}</li>)}
                </ul>
                <Link href={p.href} className="font-semibold" style={{ color: C.primary }}>ดูทั้งหมด →</Link>
              </article>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-7 pb-6 pt-14">
          <h2 className={`m-0 text-[26px] font-bold sm:text-4xl ${heading}`}>หนึ่งคาบเรียนกับ Class+</h2>
          <ol className="m-0 grid list-none gap-6 p-0 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
            {STEPS.map((s) => (
              <li key={s.n} className="flex flex-col gap-2.5 rounded-[20px] p-6" style={{ background: s.bg }}>
                <span className={`grid h-10 w-10 place-items-center rounded-full bg-white font-bold ${heading}`}>{s.n}</span>
                <h3 className={`m-0 text-[22px] font-bold ${heading}`}>{s.title}</h3>
                <p className="m-0 text-[15px] leading-relaxed" style={{ color: C.sub }}>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {FREE_ACCESS ? (
          <FreeAccessSection signedIn={signedIn} />
        ) : (
        <section id="pricing" className="flex flex-col gap-7 pb-[72px] pt-14">
          <div>
            <h2 className={`m-0 text-[26px] font-bold sm:text-4xl ${heading}`}>ราคาเรียบง่าย ใช้ฟรีได้ก่อน</h2>
            <p className="m-0 mt-1.5 text-base sm:text-[17px]" style={{ color: C.sub }}>ทุกแพ็กเกจปลดล็อกเครื่องมือครบ ต่างกันที่ระยะเวลา</p>
          </div>
          <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(230px,1fr))]">
            {PLANS.map((p) => (
              <article
                key={p.tier}
                id={p.tier === "SCH365" ? "school" : undefined}
                className={`${card} flex flex-col gap-2.5 p-6`}
                style={p.highlight ? { border: "2.5px solid var(--wc-primary)" } : undefined}
              >
                {p.highlight && (
                  <span className="self-start rounded-full px-2.5 py-0.5 text-xs font-semibold text-white" style={{ background: C.primary }}>แนะนำ</span>
                )}
                <h3 className={`m-0 text-lg font-semibold ${heading}`}>{p.name}</h3>
                <div>
                  <span className={`text-[38px] font-bold tabular-nums ${heading}`}>฿{LICENSE_TIER_META[p.tier].price.toLocaleString("th-TH")}</span>{" "}
                  <span className="text-sm" style={{ color: C.muted }}>{p.per}</span>
                </div>
                <p className="m-0 flex-1 text-sm" style={{ color: C.sub }}>{p.note}</p>
                <Link href={`/dashboard/features?tier=${p.tier}`} className={p.highlight ? btnPrimary : btnSecondary}>{p.cta}</Link>
              </article>
            ))}
          </div>
        </section>
        )}
      </div>

      <footer className="relative z-[1] border-t" style={{ borderColor: C.border }}>
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-6 px-4 py-7 text-sm sm:px-8" style={{ color: C.muted }}>
          <span className={`flex-1 text-xl font-bold ${heading}`} style={{ color: C.ink }}>Class+</span>
          <a href="https://line.me/R/ti/p/@classplus" target="_blank" rel="noreferrer" style={{ color: C.sub }}>ติดต่อเรา LINE @classplus</a>
          <Link href="/login" style={{ color: C.sub }}>เข้าสู่ระบบ</Link>
        </div>
      </footer>
    </div>
  );
}

/** ช่วงเปิดใช้ฟรี: แทนตารางราคา — ใช้ฟรีทุกฟีเจอร์ แต่ต้องสมัครบัญชี (เก็บสถิติการใช้งานเพื่อพัฒนา) + ปุ่มสนับสนุน */
function FreeAccessSection({ signedIn }: { signedIn: boolean }) {
  const [donateOpen, setDonateOpen] = useState(false);
  return (
    <section id="pricing" className="flex flex-col gap-7 pb-[72px] pt-14" data-testid="free-access-section">
      <div>
        <h2 className={`m-0 text-[26px] font-bold sm:text-4xl ${heading}`}>ตอนนี้ใช้ฟรีทุกฟีเจอร์</h2>
        <p className="m-0 mt-1.5 text-base sm:text-[17px]" style={{ color: "var(--wc-text-secondary)" }}>
          ช่วงเปิดทดลอง ไม่มีค่าใช้จ่าย ไม่ต้องใช้บัตร — แค่สมัครบัญชีครูก่อนเริ่มใช้งาน
        </p>
      </div>
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
        <article className={`${card} flex flex-col gap-2.5 p-6`} style={{ border: "2.5px solid var(--wc-primary)" }}>
          <h3 className={`m-0 text-lg font-semibold ${heading}`}>บัญชีครู Class+</h3>
          <div>
            <span className={`text-[38px] font-bold tabular-nums ${heading}`}>฿0</span>{" "}
            <span className="text-sm" style={{ color: "var(--wc-text-muted)" }}>ช่วงเปิดทดลอง</span>
          </div>
          <ul className="m-0 flex-1 list-disc pl-5 text-sm leading-relaxed" style={{ color: "var(--wc-text-secondary)" }}>
            <li>เช็คชื่อ คะแนน ปพ. แผนการสอน ใบงาน AI</li>
            <li>เกมสดในห้องเรียน แข่งรถ ชักเย่อ ควิซ</li>
            <li>ข้อมูลห้องเรียนเก็บในบัญชีของคุณ ใช้ได้หลายเครื่อง</li>
          </ul>
          <Link href={signedIn ? "/dashboard" : "/register"} className={btnPrimary}>
            {signedIn ? "ไปที่หน้าวันนี้" : "สมัครบัญชีฟรี"}
          </Link>
        </article>
        <article className={`${card} flex flex-col gap-2.5 p-6`}>
          <h3 className={`m-0 text-lg font-semibold ${heading}`}>ทำไมต้องสมัคร</h3>
          <p className="m-0 flex-1 text-sm leading-relaxed" style={{ color: "var(--wc-text-secondary)" }}>
            ระบบเก็บสถิติการใช้งานแบบรวม (เช่น ฟีเจอร์ไหนใช้บ่อย) เพื่อนำไปพัฒนา Class+ ต่อ
            ไม่เปิดเผยข้อมูลนักเรียนหรือข้อมูลส่วนตัวของครู
          </p>
          {DONATE_ENABLED && (
            <>
              <p className="m-0 text-sm" style={{ color: "var(--wc-text-secondary)" }}>
                อยากช่วยค่าเซิร์ฟเวอร์และค่า AI? สนับสนุนได้ตามสะดวก ไม่บังคับ
              </p>
              <button type="button" onClick={() => setDonateOpen(true)} className={btnSecondary} data-testid="landing-donate">
                สนับสนุนด้วย QR พร้อมเพย์
              </button>
            </>
          )}
        </article>
      </div>
      {donateOpen && <DonateModal isOpen onClose={() => setDonateOpen(false)} />}
    </section>
  );
}
