"use client";

import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Wifi,
  Users,
  KeyRound,
  HelpCircle
} from 'lucide-react';
import { sound } from '@/lib/sound';

export interface RealGameQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameTitle: string;
  gameIcon?: string;
  roomPin: string;
  relativeJoinPath: string; // e.g. "/play/tug-of-war?room=4829" or "/play/racing?room=8899"
  connectedPlayerCount?: number;
}

export function RealGameQrModal({
  isOpen,
  onClose,
  gameTitle,
  gameIcon = '🎮',
  roomPin,
  relativeJoinPath,
  connectedPlayerCount = 0
}: RealGameQrModalProps) {
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [networkPort, setNetworkPort] = useState<number | string | null>(null);
  const [useLanIp, setUseLanIp] = useState<boolean>(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedPin, setCopiedPin] = useState<boolean>(false);

  // Fetch local machine's LAN Wi-Fi IP for scanning via smartphone
  useEffect(() => {
    fetch('/api/network-ip')
      .then((res) => res.json())
      .then((data) => {
        if (data.lanIp && data.lanIp !== '127.0.0.1') {
          setLanIp(data.lanIp);
        }
        if (data.port) {
          setNetworkPort(data.port);
        }
      })
      .catch(() => {});
  }, []);

  // Compute final student join URL
  const activeStudentUrl = useMemo(() => {
    if (typeof window === 'undefined') return relativeJoinPath;
    const origin = window.location.origin;

    // If host is localhost and LAN IP is known and toggled on:
    if (useLanIp && lanIp && (origin.includes('localhost') || origin.includes('127.0.0.1'))) {
      const activePort = window.location.port || networkPort || '3000';
      const port = `:${activePort}`;
      return `http://${lanIp}${port}${relativeJoinPath}`;
    }

    return `${origin}${relativeJoinPath}`;
  }, [relativeJoinPath, useLanIp, lanIp, networkPort]);

  // Compute short manual play URL
  const shortPlayUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/play';
    const origin = window.location.origin;
    if (useLanIp && lanIp && (origin.includes('localhost') || origin.includes('127.0.0.1'))) {
      const activePort = window.location.port || networkPort || '3000';
      const port = `:${activePort}`;
      return `http://${lanIp}${port}/play`;
    }
    return `${origin}/play`;
  }, [useLanIp, lanIp, networkPort]);

  // Generate REAL QR Code image data URL
  useEffect(() => {
    if (!activeStudentUrl) return;

    QRCode.toDataURL(activeStudentUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#1E1B4B',
        light: '#FFFFFF'
      }
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR code generation error:', err));
  }, [activeStudentUrl]);

  const handleCopyLink = () => {
    sound.playPop();
    navigator.clipboard.writeText(activeStudentUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyPin = () => {
    sound.playPop();
    navigator.clipboard.writeText(roomPin);
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 2000);
  };

  const handleOpenNewTab = () => {
    sound.playPop();
    window.open(activeStudentUrl, '_blank');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border-4 border-[#261A13] bg-[#FFFBEB] p-5 sm:p-6 shadow-2xl text-slate-900 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#261A13]/20 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{gameIcon}</span>
            <div>
              <h2 className="text-lg font-black text-[#261A13] leading-snug">{gameTitle}</h2>
              <p className="text-xs font-bold text-amber-900/80">
                สแกน QR Code หรือเข้าผ่านรหัส PIN
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่าง QR Code"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl border-2 border-[#261A13] bg-white text-slate-700 hover:bg-slate-100 transition active:scale-95 cursor-pointer shadow-xs"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Real QR Code Display */}
        <div className="mt-4 flex flex-col items-center">
          <div className="relative rounded-2xl border-4 border-[#261A13] bg-white p-3 shadow-md">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code สำหรับเข้าร่วมเกม"
                className="h-52 w-52 sm:h-56 sm:w-56 object-contain"
              />
            ) : (
              <div className="flex h-52 w-52 sm:h-56 sm:w-56 items-center justify-center text-sm font-bold text-slate-400">
                กำลังสร้าง QR Code...
              </div>
            )}
            <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#261A13] px-3 py-0.5 text-[10px] font-black tracking-wider text-amber-300 uppercase shadow-xs">
              ⚡ สแกนด้วยกล้องมือถือได้ทันที
            </div>
          </div>

          {/* Large PIN Display + Copy PIN Button */}
          <div className="mt-5 flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600">รหัสเข้าห้อง:</span>
            <span className="rounded-xl border-2 border-[#261A13] bg-[#FACC15] px-4 py-1 font-mono text-2xl font-black tracking-wider text-[#261A13] shadow-xs">
              PIN {roomPin}
            </span>
            <button
              type="button"
              onClick={handleCopyPin}
              title="คัดลอกเฉพาะรหัส PIN"
              className="rounded-lg border-2 border-[#261A13] bg-white p-1.5 text-xs font-bold text-[#261A13] hover:bg-amber-100 transition active:scale-95 cursor-pointer"
            >
              {copiedPin ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          {/* Connected players counter */}
          <div className="mt-2 flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-300">
            <Users className="h-3.5 w-3.5" />
            <span>นักเรียนเชื่อมต่อห้องนี้แล้ว: {connectedPlayerCount} คน</span>
          </div>
        </div>

        {/* Fallback Box for students who can't scan */}
        <div className="mt-3.5 rounded-xl border-2 border-amber-300/80 bg-amber-100/60 p-2.5 text-xs">
          <div className="flex items-start gap-2">
            <HelpCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[11px] text-amber-900 leading-relaxed">
              <span className="font-extrabold">สแกนไม่ติด หรือไม่มีกล้อง?</span> ให้นักเรียนเปิดเว็บ{' '}
              <span className="font-mono font-bold underline bg-white/70 px-1 py-0.5 rounded">{shortPlayUrl}</span> แล้วกรอก PIN{' '}
              <span className="font-mono font-black text-amber-950 bg-amber-300 px-1 rounded">{roomPin}</span> เพื่อเข้าเล่นได้ทันที!
            </div>
          </div>
        </div>

        {/* Network Mode Switcher (Wi-Fi vs Localhost) */}
        {lanIp && (
          <div className="mt-2.5 rounded-xl border-2 border-amber-300 bg-amber-50/80 p-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-950 text-[11px]">
                <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                <span>เครือข่าย Wi-Fi:</span>
              </div>
              <button
                type="button"
                onClick={() => setUseLanIp((v) => !v)}
                className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-extrabold text-amber-900 border border-amber-300 shadow-2xs hover:bg-amber-100 transition cursor-pointer"
              >
                {useLanIp ? '✅ โหมด Wi-Fi IP (สำหรับมือถือ)' : 'โหมด Localhost'}
              </button>
            </div>
            <p className="mt-1 text-[10px] text-amber-800/90 font-mono truncate">
              {activeStudentUrl}
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className={`w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-[#261A13] py-3 text-sm font-black shadow-xs transition active:scale-95 cursor-pointer ${
              copiedLink
                ? 'bg-emerald-600 text-white border-emerald-800'
                : 'bg-[#FACC15] hover:bg-[#EAB308] text-[#261A13]'
            }`}
          >
            {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedLink ? 'คัดลอกลิงก์เข้าห้องเรียบร้อย!' : 'คัดลอกลิงก์ส่งให้นักเรียน (LINE / แชท)'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewTab}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#261A13]/30 bg-white/80 py-1.5 text-xs font-bold text-slate-700 hover:bg-white transition cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>เปิดทดลองในแท็บใหม่</span>
          </button>
        </div>
      </div>
    </div>
  );
}
