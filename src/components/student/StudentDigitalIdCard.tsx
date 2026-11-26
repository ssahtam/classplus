"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import { QrCode, Sparkles, ShieldCheck, Copy, Check, Maximize2 } from "lucide-react";
import type { StudentSession } from "./student.types";
import { studentSound } from "./student-sound";

interface StudentDigitalIdCardProps {
  session: StudentSession;
}

export const StudentDigitalIdCard: React.FC<StudentDigitalIdCardProps> = ({ session }) => {
  const [svgStr, setSvgStr] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // Scoped QR Code payload: matches the TeacherHub webcam scanner format exactly
  const qrPayload = `TEACHERHUB:${session.roomPin || session.roomName}:${session.studentId}:${session.studentNumber}`;

  useEffect(() => {
    let isMounted = true;
    QRCode.toString(
      qrPayload,
      { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "H" },
      (err, str) => {
        if (!err && str && isMounted) {
          setSvgStr(str);
        }
      }
    );
    return () => {
      isMounted = false;
    };
  }, [qrPayload]);

  const handleCopyCode = () => {
    studentSound.playTap();
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="w-full space-y-3 pb-8">
      {/* ─── Digital Student ID Card Shell ─── */}
      <div className="relative overflow-hidden rounded-[2.5rem] border-3 border-slate-900 bg-gradient-to-b from-indigo-900 via-slate-900 to-indigo-950 p-6 text-white shadow-2xl">
        {/* Decorative Hologram Ambient Glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-full bg-fuchsia-500/20 blur-3xl" />

        {/* Card Header Strip */}
        <div className="relative z-10 flex items-center justify-between border-b border-white/15 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-400 text-slate-950 shadow-md">
              <span className="text-xl">🎒</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-amber-400 px-2 py-0.2 text-[9px] font-black text-slate-950 uppercase">
                  DIGITAL PASS
                </span>
                <span className="rounded-full bg-white/20 px-2 py-0.2 text-[9px] font-bold text-white">
                  ห้อง {session.roomName}
                </span>
              </div>
              <h3 className="text-sm font-black text-white mt-0.5">
                บัตรประจำตัวนักเรียนดิจิทัล
              </h3>
            </div>
          </div>

          <div className="text-right">
            <span className="block text-[10px] font-bold text-slate-400">รหัสห้อง PIN</span>
            <span className="font-mono text-xs font-black text-amber-300 bg-white/10 px-2 py-0.5 rounded-lg border border-white/20">
              {session.roomPin}
            </span>
          </div>
        </div>

        {/* Student Profile Info */}
        <div className="relative z-10 my-5 flex items-center gap-4">
          <div className="relative">
            <img
              src={session.studentAvatar || "/students/primary-boy-1.png"}
              alt={session.studentName}
              className="h-20 w-20 rounded-2xl border-2 border-amber-400 bg-white object-contain p-1 shadow-lg"
            />
            <span className="absolute -bottom-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-amber-400 border-2 border-slate-900 font-mono text-xs font-black text-slate-950 shadow-sm">
              #{session.studentNumber}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-lg font-black text-white truncate">
              {session.studentName}
            </h2>
            <p className="text-xs font-bold text-slate-300">
              เลขที่ {session.studentNumber} • {session.roomName}
            </p>
            <p className="text-[11px] text-cyan-300 font-semibold truncate">
              วิชา: {session.subjectName || "วิชาประจำชั้น"}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black text-emerald-300 border border-emerald-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>สถานะ: เชื่อมต่อห้องเรียนแล้ว</span>
              </span>
            </div>
          </div>
        </div>

        {/* ─── High-Contrast Scannable QR Code ─── */}
        <div className="relative z-10 flex flex-col items-center justify-center rounded-3xl bg-white p-5 text-center text-slate-900 shadow-xl border-2 border-slate-900">
          <p className="text-xs font-black text-slate-800 mb-2">
            ส่องหน้าจอนี้กับกล้องของคุณครูเพื่อเช็กชื่อ
          </p>

          <div className="p-2 rounded-2xl border-2 border-slate-900 bg-white shadow-inner flex items-center justify-center [&>svg]:w-full [&>svg]:h-full w-48 h-48">
            {svgStr ? (
              <div dangerouslySetInnerHTML={{ __html: svgStr }} className="w-full h-full" />
            ) : (
              <div className="w-full h-full bg-slate-100 rounded-xl animate-pulse" />
            )}
          </div>

          <div className="mt-3 flex items-center justify-center gap-2">
            <span className="font-mono text-[11px] font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
              ID: {session.studentId} • เลขที่ {session.studentNumber}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 transition cursor-pointer text-slate-700"
              title="คัดลอกรหัส QR"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Card Footer Security Seal */}
        <div className="relative z-10 mt-4 flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-white/10">
          <span className="flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>บัตรรับรองจากระบบ Class+</span>
          </span>
          <span className="font-mono">VERIFIED</span>
        </div>
      </div>
    </div>
  );
};
