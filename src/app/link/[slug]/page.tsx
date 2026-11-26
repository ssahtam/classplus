"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ExternalLink,
  Share2,
  Copy,
  Check,
  Sparkles,
  School,
  ArrowRight,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import {
  TeacherProfileConfig,
  TEACHER_THEMES,
  getStoredTeacherLinks,
  fetchTeacherLinksPage,
} from "@/lib/teacher-links";

export default function PublicTeacherLinkPage() {
  const params = useParams();
  const slug = (params?.slug as string) || "";
  const [config, setConfig] = useState<TeacherProfileConfig | null>(null);
  const [copied, setCopied] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    // ครูเปิดดูหน้าของตัวเอง → ใช้ฉบับในเครื่องทันที; คนอื่นเปิด → ดึงจาก server เท่านั้น
    const loaded = getStoredTeacherLinks();
    if (loaded && slug && loaded.customSlug === slug) setConfig(loaded);
    fetchTeacherLinksPage(slug)
      .then((r) => {
        if (r.found && r.config) setConfig(r.config);
        else if (!(loaded && slug && loaded.customSlug === slug)) setNotFound(true);
      })
      .catch(() => setNotFound(true));
  }, [slug]);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      try {
        await navigator.share({
          title: config?.name || "Class+ Teacher Links",
          text: config?.bio || "รวมลิงก์ห้องเรียนและกิจกรรม",
          url,
        });
        return;
      } catch (err) {
        // Fallback to clipboard
      }
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      launchConfetti();
    }
  };

  if (notFound && !config) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center gap-3 p-6 text-center font-thai text-[#2B2A33]">
        <p className="text-lg font-black">ไม่พบหน้าลิงก์นี้</p>
        <p className="text-sm font-semibold text-[#57525F]">ลิงก์อาจพิมพ์ผิด หรือคุณครูเปลี่ยนชื่อลิงก์แล้ว ลองขอลิงก์ใหม่จากคุณครู</p>
        <Link href="/" className="mt-2 rounded-xl bg-[#3D5AD6] px-4 py-2 text-sm font-bold text-white">กลับหน้าแรก</Link>
      </div>
    );
  }

  if (!isMounted || !config) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center font-thai text-white">
        <div className="animate-pulse text-sm text-slate-400 font-bold">กำลังโหลดหน้าห้องเรียน...</div>
      </div>
    );
  }

  const currentTheme = TEACHER_THEMES[config.theme] || TEACHER_THEMES.midnight;

  return (
    <div
      className={`min-h-screen ${currentTheme.containerBg} font-thai text-white flex flex-col items-center px-4 py-8 sm:py-12`}
    >
      {/* Top Share Bar */}
      <div className="w-full max-w-md flex items-center justify-between mb-6">
        <Link
          href="/"
          className="text-xs font-black tracking-wider text-white/50 hover:text-white transition-colors flex items-center gap-1"
        >
          <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
          <span>CLASS+</span>
        </Link>
        <button
          type="button"
          onClick={handleShare}
          className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 backdrop-blur-md transition-all active:scale-95"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
          <span>{copied ? "คัดลอกลิงก์แล้ว" : "แชร์"}</span>
        </button>
      </div>

      {/* Main Profile Card Container */}
      <div className="w-full max-w-md flex flex-col items-center text-center">
        {/* School Tag */}
        {config.school && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white/80 text-[11px] font-bold mb-3 backdrop-blur-sm">
            <School className="w-3 h-3 text-white/60" />
            <span>{config.school}</span>
          </div>
        )}

        {/* Profile Avatar */}
        <div
          className={`w-24 h-24 rounded-full bg-gradient-to-tr ${currentTheme.avatarRing} p-1 shadow-2xl mb-4 shrink-0`}
        >
          <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center overflow-hidden">
            {config.avatarType === "image" && config.avatarValue.startsWith("data:") ? (
              <img src={config.avatarValue} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl">{config.avatarValue || "👩‍🏫"}</span>
            )}
          </div>
        </div>

        {/* Name & Bio */}
        <h1 className="text-2xl font-black tracking-tight text-white">{config.name}</h1>
        <p className="text-xs text-white/70 mt-2 max-w-xs leading-relaxed font-medium">
          {config.bio}
        </p>

        {/* Sections & Links */}
        <div className="w-full mt-8 space-y-6">
          {config.sections.map((sec) => (
            <div key={sec.id} className="text-left w-full space-y-2.5">
              <h2
                className={`text-xs font-black tracking-wider uppercase pl-1 ${currentTheme.accentText}`}
              >
                {sec.title}
              </h2>

              <div
                className={
                  sec.layout === "cards"
                    ? "grid grid-cols-2 gap-2.5"
                    : "space-y-2.5"
                }
              >
                {sec.links.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target={link.url.startsWith("http") ? "_blank" : undefined}
                    rel={link.url.startsWith("http") ? "noreferrer" : undefined}
                    className={`p-3.5 rounded-2xl ${currentTheme.cardBg} backdrop-blur-md transition-all active:scale-[0.98] group block ${
                      link.isHighlighted ? "ring-2 ring-amber-400/80 shadow-amber-950/50" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform">
                          {link.icon}
                        </span>
                        <div className="min-w-0 text-left">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-bold text-white group-hover:underline">
                              {link.title}
                            </p>
                            {link.isHighlighted && (
                              <span className="text-[9px] bg-amber-400 text-slate-900 font-black px-1.5 py-0.5 rounded-full">
                                เด่น
                              </span>
                            )}
                            {link.badge && !link.isHighlighted && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${currentTheme.badgeClass}`}
                              >
                                {link.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-white/60 line-clamp-1 mt-0.5">
                            {link.description}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-white/40 shrink-0 group-hover:text-white transition-colors" />
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Brand */}
        <div className="mt-12 pt-6 border-t border-white/10 w-full text-center space-y-2">
          <Link
            href="/dashboard/tools/teacher-links"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-xs font-bold transition-all border border-white/10"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>สร้างหน้าลิงก์ห้องเรียนของคุณฟรีด้วย Class+</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
          <p className="text-[10px] text-white/30">
            ระบบบริหารจัดการห้องเรียนยุคใหม่ · Class+ Platform
          </p>
        </div>
      </div>
    </div>
  );
}
