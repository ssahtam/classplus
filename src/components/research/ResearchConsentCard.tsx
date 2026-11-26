"use client";
// 📌 หน้าที่: การ์ดขอความยินยอมเก็บสถิติวิจัย (หน้าวันนี้) — แสดงเฉพาะบัญชีที่ยังไม่ตัดสินใจ และเมื่อระบบเปิดแล้ว
// ไม่ยินยอมก็ใช้ได้ทุกฟีเจอร์ · เปลี่ยนใจได้ที่หน้าโปรไฟล์
import Link from "next/link";
import { useState } from "react";
import { ChartColumn } from "lucide-react";
import { decideConsent, useResearch } from "@/lib/research/client";

export function ResearchConsentCard() {
  const research = useResearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);

  if (thanks)
    return (
      <section className="rounded-[20px] border border-[var(--wc-border)] bg-white p-5" data-testid="research-consent-thanks" aria-live="polite">
        <p className="text-sm font-semibold text-[var(--wc-text-primary)]">ขอบคุณที่ช่วยงานวิจัย</p>
        <p className="mt-1 text-sm text-[var(--wc-text-secondary)]">
          ตอบข้อมูลพื้นฐาน 5 ข้อ (ไม่บังคับ) หรือถอนความยินยอมได้ที่{" "}
          <Link href="/dashboard/profile#research" className="font-semibold text-[var(--wc-primary)] underline">
            หน้าโปรไฟล์
          </Link>
        </p>
      </section>
    );
  if (research.status !== "undecided") return null;

  const decide = async (yes: boolean) => {
    setBusy(true);
    setError(null);
    const ok = await decideConsent(yes);
    setBusy(false);
    if (!ok) setError("บันทึกไม่สำเร็จ ลองอีกครั้ง");
    else if (yes) setThanks(true);
  };

  return (
    <section
      className="flex flex-col gap-4 rounded-[20px] border border-[var(--wc-border)] bg-white p-5 sm:flex-row sm:items-center"
      data-testid="research-consent-card"
      aria-labelledby="research-consent-title"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--wc-wash-sky,#E4E9FB)] text-[var(--wc-primary)]">
        <ChartColumn className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="research-consent-title" className="text-base font-semibold text-[var(--wc-text-primary)]">
          ช่วยงานวิจัยของ Class+ ได้ไหม
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--wc-text-secondary)]">
          ขอเก็บสถิติการใช้งานแบบไม่ระบุตัวตน (เช่น ใช้เมนูไหนบ่อย ใช้นานเท่าไร) เพื่อใช้ในโครงงานและพัฒนาเว็บ
          ไม่เก็บข้อมูลนักเรียนหรือเนื้อหาเอกสาร · ไม่ยินยอมก็ใช้ได้ทุกฟีเจอร์ ·{" "}
          <Link href="/research" className="font-semibold text-[var(--wc-primary)] underline" target="_blank">
            อ่านรายละเอียด
          </Link>
        </p>
        {error && (
          <p className="mt-1 text-sm text-[var(--wc-danger,#B42318)]" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide(true)}
          className="min-h-11 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:opacity-60"
        >
          ยินยอม
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide(false)}
          className="min-h-11 rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] disabled:opacity-60"
        >
          ไม่ยินยอม
        </button>
      </div>
    </section>
  );
}
