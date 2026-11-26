"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Sparkles,
  Gamepad2,
  ArrowRight,
  Flame,
  Zap,
  Users,
  Trophy,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { sound } from '@/lib/sound';

function PlayPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [pin, setPin] = useState(searchParams?.get('pin') || searchParams?.get('room') || '');
  const [nickname, setNickname] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Auto-redirect if game and room are specified in URL
  useEffect(() => {
    const game = searchParams?.get('game');
    const room = searchParams?.get('room') || searchParams?.get('pin');
    if (game && room) {
      if (game === 'racing') {
        router.push(`/play/racing?room=${room}`);
      } else if (game === 'tug' || game === 'tug-of-war') {
        router.push(`/play/tug-of-war?room=${room}`);
      } else if (game === 'live-quiz') {
        router.push(`/play/live-quiz?pin=${room}`);
      } else if (game === 'classroom') {
        router.push(`/student?pin=${room}`);
      }
    }
  }, [searchParams, router]);

  const handleJoinByPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.trim();
    if (!cleanPin) {
      setErrorMessage('กรุณาใส่รหัสห้อง (PIN)');
      return;
    }

    sound.playPop();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/rooms/lookup?pin=${encodeURIComponent(cleanPin)}`);
      const data = await res.json();

      if (data.found && data.joinUrl) {
        const query = nickname.trim() ? `&name=${encodeURIComponent(nickname.trim())}` : '';
        router.push(`${data.joinUrl}${query}`);
      } else {
        setErrorMessage(data.message || 'ไม่พบห้องที่เปิดใช้งานอยู่ กรุณาตรวจสอบรหัส PIN กับคุณครู');
      }
    } catch {
      setErrorMessage('เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#1E1B4B] text-white font-sans flex flex-col justify-between p-4 sm:p-6 select-none touch-manipulation">
      {/* Top Brand Bar */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between py-2 border-b border-indigo-800/80">
        <div className="flex items-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#FACC15] border-2 border-[#18181B] shadow-xs">
            <span className="text-xl">🎒</span>
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-white">
              Class<span className="text-[#FACC15]">+</span> Play Portal
            </h1>
            <p className="text-[11px] font-bold text-indigo-200">
              ด่านเล่นเกมและตอบคำถามสำหรับนักเรียน (Mode B Arcade)
            </p>
          </div>
        </div>
      </header>

      {/* Main Join Box */}
      <main className="w-full max-w-md mx-auto my-auto py-6">
        <div className="rounded-3xl border-4 border-[#261A13] bg-white p-6 sm:p-8 shadow-xl text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-100 border-3 border-[#261A13] shadow-xs mb-4">
            <Gamepad2 className="h-8 w-8 text-amber-700" />
          </div>

          <h2 className="text-2xl font-black text-[#261A13]">
            ใส่รหัสห้องเพื่อเริ่มเล่น!
          </h2>
          <p className="mt-1 text-xs font-bold text-slate-500">
            ดูรหัส PIN หรือสแกน QR Code จากหน้าจอโปรเจกเตอร์ของคุณครู
          </p>

          {errorMessage && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-xs font-bold text-rose-800 text-left">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleJoinByPin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="pin-input" className="block text-xs font-black text-slate-700 mb-1.5 text-left">
                รหัสห้อง (Game PIN) *
              </label>
              <input
                id="pin-input"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\s+/g, ''))}
                placeholder="ระบุรหัส Game PIN เช่น 1234"
                className="w-full rounded-2xl border-3 border-[#261A13] bg-[#FFFBEB] px-4 py-3 text-center font-mono text-2xl font-black tracking-widest text-[#261A13] placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="name-input" className="block text-xs font-black text-slate-700 mb-1.5 text-left">
                ชื่อเล่นของคุณ (Nickname)
              </label>
              <input
                id="name-input"
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="พิมพ์ชื่อเล่นในเกม..."
                className="w-full rounded-2xl border-3 border-[#261A13] bg-white px-4 py-2.5 text-center font-bold text-sm text-[#261A13] placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || !pin.trim()}
              className="w-full flex items-center justify-center gap-2 rounded-2xl border-3 border-[#261A13] bg-[#FACC15] py-3.5 font-black text-base text-[#261A13] shadow-md hover:bg-[#EAB308] active:translate-y-0.5 disabled:opacity-50 transition cursor-pointer"
            >
              <span>{isLoading ? 'กำลังเชื่อมต่อห้อง...' : 'เข้าสู่เกม 🚀'}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>

          {/* Student Guidance Info */}
          <div className="mt-8 border-t-2 border-slate-100 pt-5 text-left">
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-200/80 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                <Sparkles className="h-4 w-4 text-amber-600" />
                <span>วิธีเข้าร่วมกิจกรรมในห้องเรียน</span>
              </div>
              <ul className="text-xs font-bold text-slate-600 space-y-1">
                <li>• มองหารหัส <b>Game PIN</b> บนจอโปรเจกเตอร์หรือ Smart Board ของคุณครู</li>
                <li>• พิมพ์รหัสลงในช่องด้านบน หรือใช้มือถือ<b>สแกน QR Code</b> จากจอครูได้ทันที</li>
                <li>• ใส่ชื่อเล่นของคุณ แล้วกดยืนยันเพื่อเริ่มเล่นเกมพร้อมเพื่อนๆ ได้เลย!</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-xl mx-auto text-center text-xs font-bold text-slate-400 py-2">
        Class+ Classroom Gaming Platform · สนุกสนาน มีส่วนร่วม เรียนรู้ได้เร็วขึ้น
      </footer>
    </div>
  );
}

export default function PlayPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center font-bold text-slate-600">
          กำลังโหลดด่านเล่นเกม...
        </div>
      }
    >
      <PlayPortalContent />
    </Suspense>
  );
}
