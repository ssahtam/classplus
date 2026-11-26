"use client";

// 📌 หน้าที่: หน้าต่าง QR พร้อมเพย์สำหรับคนที่อยากสนับสนุน Class+ ช่วงเปิดใช้ฟรี (ไม่บังคับ ไม่ปลดล็อกอะไรเพิ่ม)
// ใช้บัญชีรับเงินเดียวกับหน้าชำระเงิน (getMerchantConfig) · QR สร้างในเครื่องตามมาตรฐาน EMVCo ไม่เรียก API ภายนอก
import { useEffect, useMemo, useState } from "react";
import { Heart, X } from "lucide-react";
import {
  formatPromptPayDisplay,
  generatePromptPayPayload,
  generateQrMatrix,
  getMerchantConfig,
  DEFAULT_MERCHANT_CONFIG,
} from "@/lib/promptpay-qr";

const AMOUNTS = [0, 29, 59, 99, 199] as const; // 0 = ให้ผู้สนับสนุนพิมพ์ยอดเองในแอปธนาคาร

export function DonateModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState<number>(0);
  const [merchant, setMerchant] = useState(DEFAULT_MERCHANT_CONFIG);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => setMerchant(getMerchantConfig()), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  const payload = useMemo(
    () => generatePromptPayPayload(merchant.promptPayId, amount > 0 ? amount : undefined),
    [merchant.promptPayId, amount]
  );
  const matrix = useMemo(() => generateQrMatrix(payload), [payload]);

  if (!isOpen) return null;
  const QUIET = 4; // ขอบขาวรอบ QR ตามมาตรฐาน (4 ช่อง) — กล้องมือถือจับได้ง่ายขึ้น
  const size = matrix.length + QUIET * 2;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(43,42,51,0.45)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-[22px] border border-[var(--wc-border)] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="donate-modal"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิด"
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--wc-secondary-wash)] text-[var(--wc-secondary)]">
            <Heart className="h-5 w-5" />
          </span>
          <div>
            <h2 id="donate-title" className="text-base font-bold text-[var(--wc-text-primary)]">
              สนับสนุน Class+
            </h2>
            <p className="text-xs text-[var(--wc-text-muted)]">ตอนนี้ใช้ฟรีทุกฟีเจอร์ — สนับสนุนหรือไม่ก็ได้</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="เลือกยอดสนับสนุน">
          {AMOUNTS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAmount(a)}
              aria-pressed={amount === a}
              className={`min-h-9 rounded-full border px-3 text-sm font-semibold tabular-nums ${
                amount === a
                  ? "border-[var(--wc-secondary)] bg-[var(--wc-secondary-wash)] text-[var(--wc-secondary)]"
                  : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
              }`}
            >
              {a === 0 ? "ใส่ยอดเอง" : `${a} บาท`}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col items-center rounded-2xl bg-[var(--wc-paper-grain)] p-4">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="h-52 w-52 rounded-lg"
            shapeRendering="crispEdges"
            role="img"
            aria-label={`QR พร้อมเพย์ ${amount > 0 ? `${amount} บาท` : "ไม่ระบุยอด"}`}
            data-testid="donate-qr"
          >
            <rect width={size} height={size} fill="#FFFFFF" />
            {matrix.map((row, r) =>
              row.map((cell, c) =>
                cell ? <rect key={`${r}-${c}`} x={c + QUIET} y={r + QUIET} width={1} height={1} fill="#000000" /> : null
              )
            )}
          </svg>
          <p className="mt-3 text-sm font-semibold text-[var(--wc-text-primary)]">{merchant.accountName}</p>
          <p className="text-xs text-[var(--wc-text-muted)] tabular-nums">
            พร้อมเพย์ {formatPromptPayDisplay(merchant.promptPayId)}
          </p>
          <p className="mt-1 text-sm font-bold text-[var(--wc-secondary)] tabular-nums">
            {amount > 0 ? `${amount} บาท` : "พิมพ์ยอดเองในแอปธนาคาร"}
          </p>
        </div>

        <p className="mt-3 text-center text-xs leading-relaxed text-[var(--wc-text-muted)]">
          สแกนด้วยแอปธนาคารใดก็ได้ · เงินสนับสนุนใช้เป็นค่าเซิร์ฟเวอร์และค่า AI
          <br />
          การสนับสนุนไม่เปลี่ยนสิทธิ์การใช้งาน ทุกคนใช้ได้เท่ากัน
        </p>
      </div>
    </div>
  );
}
