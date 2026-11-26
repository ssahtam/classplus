"use client";

import React, { useState } from "react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import {
  useSubscription,
  VALID_PROMO_CODES,
  redeemPromoCode,
  resetSubscription,
} from "@/lib/subscription";
import {
  Gift,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Crown,
  Calendar,
  Zap,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

interface RedeemPromoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export default function RedeemPromoModal({
  isOpen,
  onClose,
  onSuccess,
}: RedeemPromoModalProps) {
  const subscription = useSubscription();
  const [inputCode, setInputCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleRedeem = async (codeToRedeem?: string) => {
    const targetCode = (codeToRedeem || inputCode).trim().toUpperCase();
    if (!targetCode) {
      setErrorMsg("กรุณาระบุโค้ดสิทธิ์ใช้งาน");
      sound.playPop();
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const result = await redeemPromoCode(targetCode);
    setIsSubmitting(false);

    if (result.success) {
      sound.playWin();
      launchConfetti();
      setSuccessMsg(result.message);
      setInputCode("");
      subscription.refresh();
      if (onSuccess) onSuccess(result.message);
    } else {
      sound.playPop();
      setErrorMsg(result.message);
    }
  };

  const formatThaiDate = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("th-TH", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl overflow-hidden rounded-[2.5rem] bg-white shadow-2xl border-2 border-amber-300/80 animate-in zoom-in-95 duration-200">
        {/* Header with 3D gradient */}
        <div className="relative overflow-hidden bg-gradient-to-r from-purple-700 via-indigo-700 to-amber-600 p-6 sm:p-8 text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30 transition active:scale-95"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-3.5">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20 p-2.5 shadow-inner backdrop-blur-md border border-white/30">
              <Gift className="h-8 w-8 text-amber-300" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/25 px-3 py-0.5 text-xs font-black text-amber-200 border border-amber-300/30">
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>TEACHER PRO ACCESS</span>
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
                กรอกโค้ดรับสิทธิ์ใช้งานฟรี 🎁
              </h2>
            </div>
          </div>
          <p className="mt-2.5 text-xs sm:text-sm font-medium text-purple-100">
            ใส่โค้ดเพื่อปลดล็อกครบ ๓๐ ฟีเจอร์พรีเมียมระดับโปร และทุกธีมห้องเรียน 3D ใช้งานได้เต็มรูปแบบทันที
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-8 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Active Subscription Status Card */}
          <div
            className={`rounded-3xl p-5 border transition ${
              subscription.isVip
                ? "bg-gradient-to-br from-emerald-50 via-teal-50 to-amber-50 border-emerald-300/80 shadow-soft-sm"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                      subscription.isVip
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {subscription.isVip ? (
                      <>
                        <Sparkles className="h-3 w-3 text-amber-300" />
                        <span>VIP PRO ACTIVE</span>
                      </>
                    ) : (
                      <span>FREE PLAN</span>
                    )}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    สถานะบัญชีปัจจุบัน
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-slate-900">
                  {subscription.planName}
                </h3>
              </div>

              {subscription.isVip && (
                <div className="rounded-2xl bg-white px-3.5 py-2 text-right shadow-xs border border-emerald-200">
                  <p className="text-[10px] font-bold text-slate-400">สิทธิ์เหลืออีก</p>
                  <p className="text-lg font-black text-emerald-700">
                    {subscription.daysRemaining} วัน
                  </p>
                </div>
              )}
            </div>

            {subscription.isVip && subscription.expiresAt && (
              <div className="mt-3 flex items-center gap-2 pt-2 border-t border-emerald-200/60 text-xs font-semibold text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>หมดอายุวันที่: {formatThaiDate(subscription.expiresAt)}</span>
              </div>
            )}
          </div>

          {/* Code Input Form */}
          <div className="space-y-3">
            <label
              htmlFor="promo-code-input"
              className="block text-xs sm:text-sm font-black text-slate-800"
            >
              ระบุรหัสโค้ดโปรโมชั่น / คูปอง
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  id="promo-code-input"
                  type="text"
                  placeholder="กรอกรหัสโค้ดโปรโมชั่น หรือ License Key..."
                  value={inputCode}
                  onChange={(e) => {
                    setInputCode(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRedeem();
                  }}
                  className="w-full uppercase font-mono font-black tracking-wider rounded-2xl border-2 border-slate-200 bg-white px-4 py-3.5 text-sm text-slate-900 outline-none transition focus:border-purple-600 focus:ring-4 focus:ring-purple-600/10 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRedeem()}
                disabled={isSubmitting || !inputCode.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-700 to-indigo-700 px-6 py-3.5 text-xs sm:text-sm font-black text-white shadow-md shadow-purple-600/25 transition hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>กดเคลมโค้ด</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Error or Success Alert */}
            {errorMsg && (
              <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-700 animate-in fade-in">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 animate-in fade-in">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>

          {/* Feature Highlights Included in Trial */}
          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2">
            <p className="text-xs font-black text-slate-700 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>สิทธิ์การใช้งานที่ได้รับทันทีเมื่อเปิดใช้งาน:</span>
            </p>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-bold text-slate-600">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> ปลดล็อกครบทุกฟีเจอร์พรีเมียม
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> ออก ปพ.5 มาตรฐาน 5 ชีต
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> AI สร้างแผนการสอนไม่จำกัด
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> ทุกธีมห้องเรียน 3D
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end pt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-100 hover:bg-slate-200 px-5 py-2 font-black text-slate-700 transition cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
