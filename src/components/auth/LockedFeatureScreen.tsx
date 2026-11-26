"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { redeemPromoCode } from "@/lib/subscription";
import { VALID_PROMO_CODES } from "@/lib/subscription-types";

interface LockedFeatureScreenProps {
  featureName?: string;
  description?: string;
  backHref?: string;
}

export function LockedFeatureScreen({
  featureName = "ฟีเจอร์สำหรับสมาชิก",
  description = "ใช้รหัสสมาชิกหรือดูแพ็กเกจเพื่อเปิดใช้งาน",
  backHref = "/dashboard",
}: LockedFeatureScreenProps) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const pending = useRef(false);

  async function redeem(value: string) {
    if (pending.current || !value.trim()) return;
    pending.current = true;
    setBusy(true);
    setResult(null);
    try {
      setResult(await redeemPromoCode(value.trim()));
    } catch {
      setResult({
        success: false,
        message: "ตรวจรหัสไม่สำเร็จ กรุณาลองอีกครั้ง",
      });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[65vh] w-full max-w-lg content-center p-4 sm:p-6">
      <section className="space-y-5 rounded-3xl border-2 border-amber-200 bg-[#fffdf7] p-5 text-slate-900 shadow-sm sm:p-8">
        <header className="flex items-start gap-3">
          <span className="rounded-2xl bg-amber-200 p-3">
            <LockKeyhole aria-hidden className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-black">{featureName}</h1>
            <p className="mt-1 text-sm text-slate-700">{description}</p>
          </div>
        </header>
        <form
          aria-label="ใช้รหัสสมาชิก"
          onSubmit={(e) => {
            e.preventDefault();
            void redeem(code);
          }}
        >
          <label htmlFor="feature-access-code" className="text-sm font-bold">
            รหัสสมาชิกหรือรหัสทดลองใช้
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="feature-access-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setResult(null);
              }}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              readOnly={busy}
              className="min-w-0 flex-1 rounded-xl border border-stone-400 bg-white px-3 py-2 font-mono"
            />
            <button
              type="submit"
              disabled={busy || !code.trim()}
              className="rounded-xl bg-indigo-800 px-4 py-2 font-bold text-white disabled:opacity-50"
            >
              {busy ? "กำลังตรวจ…" : "ใช้รหัส"}
            </button>
          </div>
          {result && (
            <p
              role={result.success ? "status" : "alert"}
              className={
                result.success
                  ? "mt-2 text-sm text-green-800"
                  : "mt-2 text-sm text-rose-800"
              }
            >
              {result.message}
            </p>
          )}
        </form>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">
            เลือกสิทธิ์ทดลองใช้
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {["TEACHERVIP", "CLASSPLUS30"].map((key) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                onClick={() => void redeem(key)}
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-bold"
              >
                ทดลองใช้ {VALID_PROMO_CODES[key].days} วัน
              </button>
            ))}
          </div>
        </details>
        <nav
          aria-label="ทางเลือกสมาชิก"
          className="flex flex-wrap gap-x-4 gap-y-2 border-t border-amber-200 pt-4 text-sm font-semibold text-indigo-800"
        >
          <Link className="underline" href="/dashboard/features">
            ดูแพ็กเกจ
          </Link>
          <Link className="underline" href="/dashboard/classroom">
            ห้องเรียนของฉัน
          </Link>
          <Link className="underline" href={backHref}>
            กลับหน้าหลัก
          </Link>
        </nav>
      </section>
    </main>
  );
}
