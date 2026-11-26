"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, ArrowRight, X, Lock, CheckCircle2, Gift } from "lucide-react";
import { sound } from "@/lib/sound";
import { redeemPromoCode, useSubscription } from "@/lib/subscription";

interface GuestLimitPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
}

export function GuestLimitPromptModal({
  isOpen,
  onClose,
  title = "ปลดล็อกการใช้งานห้องเรียนเต็มรูปแบบ ✨",
  description = "บัญชีของคุณใช้งานแพ็กเกจเริ่มต้น (Free Starter) ซึ่งจำกัด 1 ห้องเรียนและนักเรียน 12 คน เพื่อใช้งานไม่จำกัดและปลดล็อกฟังก์ชันพรีเมียมครบ 30 รายการ กรุณากรอกโค้ดสิทธิ์ หรืออัปเกรดเป็น Class+ PRO",
}: GuestLimitPromptModalProps) {
  const [unlockCode, setUnlockCode] = useState("");
  const [promoMessage, setPromoMessage] = useState<{ text: string; success: boolean } | null>(null);
  const subscription = useSubscription();

  if (!isOpen) return null;

  const handleRedeem = async (codeToUse?: string) => {
    const code = (codeToUse || unlockCode).trim().toUpperCase();
    if (!code) return;

    sound.playPop();
    const res = await redeemPromoCode(code);
    setPromoMessage({ text: res.message, success: res.success });

    if (res.success) {
      sound.playWin();
      setTimeout(() => {
        onClose();
        if (typeof window !== "undefined") {
          window.location.reload();
        }
      }, 900);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 15 }}
          transition={{ type: "spring", stiffness: 350, damping: 25 }}
          className="relative w-full max-w-md overflow-hidden rounded-[2.5rem] bg-white p-6 sm:p-7 shadow-2xl border-2 border-amber-200"
        >
          {/* Glow backdrop */}
          <div className="pointer-events-none absolute -top-20 -right-20 h-40 w-40 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-20 h-40 w-40 rounded-full bg-orange-400/20 blur-2xl" />

          {/* ปุ่มปิด */}
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onClose();
            }}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition z-10"
          >
            <X className="h-5 w-5" />
          </button>

          {/* หัวเรื่องและไอคอน */}
          <div className="text-center pt-1">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white shadow-lg ring-4 ring-amber-100">
              <Lock className="h-7 w-7" />
            </div>

            <h3 className="text-lg font-black text-amber-950">{title}</h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed px-1">
              {description}
            </p>
          </div>

          {/* กล่องกรอกโค้ดด่วน */}
          <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/70 p-3">
            <div className="flex items-center justify-between text-xs font-black text-purple-950 mb-2">
              <span className="flex items-center gap-1.5">
                <Gift className="h-3.5 w-3.5 text-purple-600" />
                <span>กรอกโค้ดทดลองใช้ PRO ฟรี</span>
              </span>
              <span className="text-[10px] text-purple-600 font-bold">7 - 30 วัน</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRedeem();
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={unlockCode}
                onChange={(e) => setUnlockCode(e.target.value.toUpperCase())}
                placeholder="ระบุรหัสโค้ด เช่น TEACHERVIP"
                className="flex-1 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-mono font-bold uppercase text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600 shadow-2xs"
              />
              <button
                type="submit"
                disabled={!unlockCode.trim()}
                className="rounded-xl bg-purple-700 hover:bg-purple-800 px-3.5 py-1.5 text-xs font-black text-white transition active:scale-95 disabled:opacity-50 cursor-pointer shadow-2xs"
              >
                ใช้โค้ด
              </button>
            </form>

            {/* โค้ดแนะนำ */}
            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-purple-800">แนะนำ:</span>
              <button
                type="button"
                onClick={() => handleRedeem("TEACHERVIP")}
                className="rounded-md bg-purple-200/90 hover:bg-purple-300 px-1.5 py-0.5 text-[10px] font-black text-purple-900 transition active:scale-95 cursor-pointer"
              >
                TEACHERVIP (15 วัน)
              </button>
              <button
                type="button"
                onClick={() => handleRedeem("CLASSPLUS30")}
                className="rounded-md bg-amber-200/90 hover:bg-amber-300 px-1.5 py-0.5 text-[10px] font-black text-amber-900 transition active:scale-95 cursor-pointer"
              >
                CLASSPLUS30 (30 วัน)
              </button>
            </div>

            {promoMessage && (
              <p
                className={`mt-2 text-xs font-black ${
                  promoMessage.success ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {promoMessage.text}
              </p>
            )}
          </div>

          {/* จุดเด่นเมื่อเป็นสมาชิก Class+ PRO */}
          <div className="mt-3 rounded-2xl bg-amber-50/80 p-3 border border-amber-200/60 space-y-1.5 text-xs font-bold text-amber-950">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>สร้างห้องเรียนและนักเรียนได้ไม่จำกัด</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>พิมพ์และส่งออกสมุด ปพ.5 เป็น Excel ทางการ (.xlsx)</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>ปลดล็อก 30 ฟีเจอร์พรีเมียม AI, วงล้อ 3D, เกมในชั้นเรียน</span>
            </div>
          </div>

          {/* ปุ่มดำเนินการ */}
          <div className="mt-4 flex flex-col gap-2">
            <Link
              href="/dashboard/features"
              onClick={onClose}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 py-2.5 text-xs font-black text-white shadow-md transition hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>ดูคลังฟีเจอร์พรีเมียม & สแกนจ่าย PromptPay 👑</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                onClose();
              }}
              className="w-full rounded-2xl py-1.5 text-xs font-bold text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
            >
              ไว้ภายหลัง (ใช้งานต่อในแพ็กเกจฟรี)
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
