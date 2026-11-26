"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Link2,
  Copy,
  Check,
  Plus,
  Trash2,
  Share2,
  Smartphone,
  Tablet,
  Sparkles,
  ExternalLink,
  Layers,
  Palette,
  QrCode,
  Download,
  Printer,
  ChevronUp,
  ChevronDown,
  Star,
  Zap,
  Globe,
  Upload,
  Eye,
  X,
  School,
  Smile,
  CheckCircle2,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import {
  TeacherProfileConfig,
  TeacherThemeId,
  TeacherLinkSection,
  TeacherLinkItem,
  TEACHER_THEMES,
  TEACHER_PRESETS,
  CLASS_TOOLS_CATALOG,
  AVATAR_OPTIONS,
  QUICK_EMOJIS,
  getStoredTeacherLinks,
  saveStoredTeacherLinks,
  syncTeacherLinksRemote,
  getDefaultTeacherConfig,
} from "@/lib/teacher-links";

export default function TeacherLinksWorkspacePage() {
  const [config, setConfig] = useState<TeacherProfileConfig>(getDefaultTeacherConfig);
  const [deviceView, setDeviceView] = useState<"phone" | "tablet">("phone");
  const [copied, setCopied] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showToolPicker, setShowToolPicker] = useState<string | null>(null); // sectionId or null
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [publishIssue, setPublishIssue] = useState<string | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    setIsMounted(true);
    const loaded = getStoredTeacherLinks();
    setConfig(loaded);
  }, []);

  // Save to localStorage whenever config changes; เผยแพร่ขึ้น server แบบหน่วง 800ms (ไม่จองชื่อลิงก์ระหว่างพิมพ์)
  useEffect(() => {
    if (!isMounted) return;
    saveStoredTeacherLinks(config, true);
    setIsSaved(true);
    const t = setTimeout(() => setIsSaved(false), 1500);
    const remote = setTimeout(() => {
      void syncTeacherLinksRemote(config).then((r) =>
        setPublishIssue(r.conflict || r.signedOut ? r.message || "เผยแพร่หน้าลิงก์ไม่สำเร็จ" : null)
      );
    }, 800);
    return () => {
      clearTimeout(t);
      clearTimeout(remote);
    };
  }, [config, isMounted]);

  // Generate QR Code data URL whenever customSlug changes
  useEffect(() => {
    if (!isMounted) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://teacher-hub.dev";
    const shareUrl = `${origin}/link/${config.customSlug.trim() || "my-class"}`;
    QRCode.toDataURL(shareUrl, {
      width: 400,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error("Error generating QR code:", err));
  }, [config.customSlug, isMounted]);

  const originUrl = typeof window !== "undefined" ? window.location.origin : "https://teacher-hub.dev";
  const publicShareUrl = `${originUrl}/link/${config.customSlug.trim() || "my-class"}`;

  // Copy share URL
  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicShareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    launchConfetti();
  };

  // Preset Selector
  const handleApplyPreset = (presetId: string) => {
    const p = TEACHER_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setConfig((prev) => ({
      ...prev,
      name: `${p.name}`,
      bio: p.desc,
      theme: p.theme,
      avatarValue: p.avatarValue,
      sections: JSON.parse(JSON.stringify(p.sections)),
    }));
    launchConfetti();
  };

  // Section Management
  const handleAddSection = () => {
    const newSec: TeacherLinkSection = {
      id: "sec-" + Date.now(),
      title: "หมวดหมู่ใหม่",
      layout: "list",
      links: [],
    };
    setConfig((prev) => ({ ...prev, sections: [...prev.sections, newSec] }));
  };

  const handleRemoveSection = (sectionId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
    }));
  };

  const handleUpdateSectionTitle = (sectionId: string, title: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, title } : s)),
    }));
  };

  const handleToggleSectionLayout = (sectionId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, layout: s.layout === "list" ? "cards" : "list" } : s
      ),
    }));
  };

  // Link Management
  const handleAddLink = (sectionId: string) => {
    const newL: TeacherLinkItem = {
      id: "link-" + Date.now(),
      title: "ลิงก์ใหม่",
      description: "คำอธิบายหรือรายละเอียดกิจกรรม",
      url: "https://",
      icon: "🔗",
    };
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, links: [...s.links, newL] } : s
      ),
    }));
  };

  const handleAddClassTool = (sectionId: string, toolId: string) => {
    const tool = CLASS_TOOLS_CATALOG.find((t) => t.id === toolId);
    if (!tool) return;
    const newL: TeacherLinkItem = {
      id: "link-" + Date.now(),
      title: tool.title,
      description: tool.description,
      url: tool.url,
      icon: tool.icon,
      badge: tool.badge,
    };
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, links: [...s.links, newL] } : s
      ),
    }));
    setShowToolPicker(null);
  };

  const handleRemoveLink = (sectionId: string, linkId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, links: s.links.filter((l) => l.id !== linkId) } : s
      ),
    }));
  };

  const handleUpdateLink = (
    sectionId: string,
    linkId: string,
    field: keyof TeacherLinkItem,
    value: any
  ) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          links: s.links.map((l) => (l.id === linkId ? { ...l, [field]: value } : l)),
        };
      }),
    }));
  };

  const handleMoveLink = (sectionId: string, linkIndex: number, direction: "up" | "down") => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => {
        if (s.id !== sectionId) return s;
        const newLinks = [...s.links];
        const targetIndex = direction === "up" ? linkIndex - 1 : linkIndex + 1;
        if (targetIndex < 0 || targetIndex >= newLinks.length) return s;
        const temp = newLinks[linkIndex];
        newLinks[linkIndex] = newLinks[targetIndex];
        newLinks[targetIndex] = temp;
        return { ...s, links: newLinks };
      }),
    }));
  };

  // Avatar Upload Handler
  const handleUploadAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setConfig((prev) => ({
          ...prev,
          avatarType: "image",
          avatarValue: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  // Download QR Code PNG
  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.download = `teacher-links-qr-${config.customSlug}.png`;
    link.href = qrDataUrl;
    link.click();
  };

  const currentTheme = TEACHER_THEMES[config.theme] || TEACHER_THEMES.midnight;

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-thai">
        <div className="animate-pulse text-slate-500 font-bold text-sm">กำลังโหลดระบบ Teacher Links...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-thai text-slate-800 pb-20">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/tools"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1 rounded bg-teal-100 text-teal-700">
                  <Link2 className="w-4 h-4" />
                </span>
                <h1 className="text-base sm:text-lg font-black text-slate-900 leading-none">
                  Teacher Links (Class+ Bio & Hub)
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200/60 hidden sm:inline-block">
                  Linktree ห้องเรียน
                </span>
                {isSaved && (
                  <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 animate-fade-in">
                    <CheckCircle2 className="w-3 h-3" /> บันทึกแล้ว
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 hidden sm:block mt-0.5">
                รวมลิงก์ห้องเรียน ข้อสอบ เกมสด และเอกสาร แชร์ให้นักเรียนและผู้ปกครองใช้งานในหน้าเดียว
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 border border-slate-200"
            >
              <QrCode className="w-4 h-4 text-slate-600" />
              <span className="hidden md:inline">ฉาย QR หน้าห้อง / บอร์ด</span>
              <span className="md:hidden">QR</span>
            </button>

            <Link
              href={`/link/${config.customSlug}`}
              target="_blank"
              className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 border border-slate-200"
            >
              <Eye className="w-4 h-4 text-slate-600" />
              <span className="hidden md:inline">เปิดดูหน้าจริง</span>
            </Link>

            <button
              type="button"
              onClick={handleCopyLink}
              className="h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-teal-200 active:scale-95"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? "คัดลอกลิงก์แล้ว!" : "คัดลอกลิงก์แชร์"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Config Panel */}
        <div className="lg:col-span-7 space-y-6">
          {/* Preset Buttons */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" /> เทมเพลตห้องเรียนสำเร็จรูป
              </h2>
              <span className="text-[11px] text-slate-400">คลิกเพื่อใช้งานทันที</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TEACHER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id)}
                  className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{p.avatarValue}</span>
                      <p className="text-xs font-black text-slate-800 group-hover:text-teal-700 transition-colors">
                        {p.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {p.desc}
                    </p>
                  </div>
                  <div className="mt-2 text-[10px] text-teal-600 font-bold flex items-center gap-1">
                    <span>ใช้เทมเพลตนี้</span> →
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Theme Palette Selector */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Palette className="w-4 h-4 text-teal-600" /> ธีมและบรรยากาศห้องเรียน (6 สไตล์)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(Object.keys(TEACHER_THEMES) as TeacherThemeId[]).map((themeKey) => {
                const th = TEACHER_THEMES[themeKey];
                const isSelected = config.theme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, theme: themeKey }))}
                    className={`relative p-3 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "border-teal-500 bg-teal-50/50 ring-2 ring-teal-500/20 shadow-sm"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div
                      className={`h-7 w-full rounded-lg bg-gradient-to-r ${th.previewBg} mb-2 shadow-inner border border-white/20`}
                    />
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-black text-slate-800">{th.name}</p>
                      {isSelected && <Check className="w-3.5 h-3.5 text-teal-600 font-black" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{th.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Profile Details & Avatar Selector */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Smile className="w-4 h-4 text-teal-600" /> หัวโปรไฟล์และรูปแทนตัว
            </h2>

            {/* Avatar Selector */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-2">
                เลือกไอคอนครู / มาสคอต หรืออัปโหลดรูปภาพจริง
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {AVATAR_OPTIONS.map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        avatarType: "emoji",
                        avatarValue: item.emoji,
                      }))
                    }
                    title={item.label}
                    className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center border transition-all ${
                      config.avatarType === "emoji" && config.avatarValue === item.emoji
                        ? "border-teal-500 bg-teal-50 ring-2 ring-teal-500/20 scale-105"
                        : "border-slate-200 hover:border-slate-300 bg-slate-50"
                    }`}
                  >
                    {item.emoji}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-3 rounded-xl border border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/50 text-[11px] font-bold text-slate-600 flex items-center gap-1.5 transition-all"
                >
                  <Upload className="w-3.5 h-3.5" /> อัปโหลดรูปครู
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadAvatar}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ชื่อห้องเรียน / ครูผู้สอน
                </label>
                <input
                  type="text"
                  value={config.name}
                  onChange={(e) => setConfig((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="เช่น ห้องเรียนครูมะลิ ป.5/1"
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold focus:outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  กลุ่มสาระ / โรงเรียน (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={config.school || ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, school: e.target.value }))}
                  placeholder="เช่น กลุ่มสาระการเรียนรู้ภาษาไทย"
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                คำโปรยต้อนรับ / ช่องทางติดต่อ
              </label>
              <textarea
                value={config.bio}
                onChange={(e) => setConfig((prev) => ({ ...prev, bio: e.target.value }))}
                rows={2}
                placeholder="ข้อความสั้น ๆ ทักทายนักเรียนและผู้ปกครอง..."
                className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-semibold resize-none focus:outline-none focus:border-teal-500 leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                รหัสลิงก์สั้น (Custom Slug)
              </label>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 bg-slate-50 text-xs">
                <span className="text-slate-400 font-mono">.../link/</span>
                <input
                  type="text"
                  value={config.customSlug}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      customSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ""),
                    }))
                  }
                  className="flex-1 bg-transparent font-bold text-teal-800 font-mono focus:outline-none"
                  placeholder="my-class-hub"
                />
              </div>
              {publishIssue && (
                <p className="mt-1 text-[11px] font-bold text-rose-700" role="alert">
                  {publishIssue}
                </p>
              )}
            </div>
          </section>

          {/* Sections & Links Editor */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-600" /> หมวดหมู่และรายการลิงก์ ({config.sections.length} หมวด)
                </h2>
                <p className="text-[11px] text-slate-500">จัดระเบียบลิงก์ตามวิชา หรือตามกิจกรรมของห้องเรียน</p>
              </div>
              <button
                type="button"
                onClick={handleAddSection}
                className="h-8 px-3 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-bold flex items-center gap-1 border border-teal-200/60 transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มหมวดใหม่
              </button>
            </div>

            <div className="space-y-5">
              {config.sections.map((sec, sIdx) => (
                <div
                  key={sec.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
                >
                  {/* Section Header Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <span className="text-xs font-black text-slate-400">#{sIdx + 1}</span>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => handleUpdateSectionTitle(sec.id, e.target.value)}
                        placeholder="ชื่อหมวดหมู่ เช่น 📌 เอกสารสอบ"
                        className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-800 bg-white flex-1 focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleSectionLayout(sec.id)}
                        className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-[10px] font-bold hover:bg-slate-100"
                        title="สลับการแสดงผลแบบรายการแถวเดียว หรือการ์ด 2 คอลัมน์"
                      >
                        {sec.layout === "list" ? "แถวเดียว (List)" : "การ์ดคู่ (Cards)"}
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowToolPicker(showToolPicker === sec.id ? null : sec.id)}
                          className="h-7 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Zap className="w-3 h-3 text-amber-600" /> เครื่องมือ Class+
                        </button>

                        {/* Tool Picker Popover */}
                        {showToolPicker === sec.id && (
                          <div className="absolute right-0 top-8 z-30 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 space-y-2 animate-fade-in">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                              <p className="text-xs font-black text-slate-800 flex items-center gap-1">
                                <Zap className="w-3.5 h-3.5 text-amber-500" /> เลือกเครื่องมือ Class+
                              </p>
                              <button
                                type="button"
                                onClick={() => setShowToolPicker(null)}
                                className="text-slate-400 hover:text-slate-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                              {CLASS_TOOLS_CATALOG.map((tool) => (
                                <button
                                  key={tool.id}
                                  type="button"
                                  onClick={() => handleAddClassTool(sec.id, tool.id)}
                                  className="w-full text-left p-2 rounded-xl hover:bg-teal-50 transition-colors flex items-start gap-2 group"
                                >
                                  <span className="text-lg shrink-0">{tool.icon}</span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-slate-800 group-hover:text-teal-700 truncate">
                                      {tool.title}
                                    </p>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {tool.description}
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddLink(sec.id)}
                        className="h-7 px-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
                      >
                        <Plus className="w-3 h-3" /> ลิงก์กำหนดเอง
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveSection(sec.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                        title="ลบหมวดหมู่นี้"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Links under this section */}
                  {sec.links.length === 0 ? (
                    <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-xl bg-white/50">
                      <p className="text-xs text-slate-400">ยังไม่มีลิงก์ในหมวดหมู่นี้</p>
                      <button
                        type="button"
                        onClick={() => setShowToolPicker(sec.id)}
                        className="mt-2 text-xs font-bold text-teal-600 hover:underline"
                      >
                        + เพิ่มเครื่องมือ Class+ หรือ ลิงก์เว็บภายนอก
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {sec.links.map((link, lIdx) => (
                        <div
                          key={link.id}
                          className="bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              {/* Icon Input / Picker */}
                              <input
                                type="text"
                                value={link.icon}
                                onChange={(e) =>
                                  handleUpdateLink(sec.id, link.id, "icon", e.target.value)
                                }
                                className="w-8 h-8 rounded-lg bg-slate-100 text-center text-sm font-bold border border-slate-200 shrink-0"
                              />

                              {/* Title & Description */}
                              <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={link.title}
                                  onChange={(e) =>
                                    handleUpdateLink(sec.id, link.id, "title", e.target.value)
                                  }
                                  placeholder="ชื่อปุ่ม / กิจกรรม"
                                  className="w-full text-xs font-bold text-slate-800 border-b border-transparent hover:border-slate-300 focus:outline-none focus:border-teal-500"
                                />
                                <input
                                  type="text"
                                  value={link.description}
                                  onChange={(e) =>
                                    handleUpdateLink(sec.id, link.id, "description", e.target.value)
                                  }
                                  placeholder="คำอธิบายสั้น ๆ"
                                  className="w-full text-[11px] text-slate-500 border-b border-transparent hover:border-slate-300 focus:outline-none focus:border-teal-500"
                                />
                              </div>
                            </div>

                            {/* Actions: Reorder, Star, Delete */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={lIdx === 0}
                                onClick={() => handleMoveLink(sec.id, lIdx, "up")}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"
                                title="เลื่อนขึ้น"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={lIdx === sec.links.length - 1}
                                onClick={() => handleMoveLink(sec.id, lIdx, "down")}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"
                                title="เลื่อนลง"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateLink(
                                    sec.id,
                                    link.id,
                                    "isHighlighted",
                                    !link.isHighlighted
                                  )
                                }
                                className={`p-1 transition-colors ${
                                  link.isHighlighted
                                    ? "text-amber-500 fill-amber-500"
                                    : "text-slate-300 hover:text-amber-400"
                                }`}
                                title="ปักหมุดเด่น"
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveLink(sec.id, link.id)}
                                className="p-1 text-slate-300 hover:text-red-500 transition-colors"
                                title="ลบลิงก์"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* URL input */}
                          <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                            <span className="text-[10px] font-bold text-slate-400">URL:</span>
                            <input
                              type="text"
                              value={link.url}
                              onChange={(e) =>
                                handleUpdateLink(sec.id, link.id, "url", e.target.value)
                              }
                              placeholder="https:// หรือ /dashboard/..."
                              className="flex-1 text-[11px] text-slate-700 font-mono focus:outline-none"
                            />
                            {link.badge && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                                {link.badge}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Live Device Mockup Preview */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="sticky top-20 flex flex-col items-center w-full">
            {/* View Switcher */}
            <div className="flex items-center gap-2 mb-4 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
              <button
                type="button"
                onClick={() => setDeviceView("phone")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  deviceView === "phone"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Smartphone className="w-4 h-4" /> สมาร์ตโฟน
              </button>
              <button
                type="button"
                onClick={() => setDeviceView("tablet")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  deviceView === "tablet"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Tablet className="w-4 h-4" /> แท็บเล็ต / จอใหญ่
              </button>
            </div>

            {/* Device Mockup Shell */}
            <div
              className={`transition-all duration-300 rounded-[44px] border-[10px] border-slate-900 bg-slate-950 p-2 shadow-2xl overflow-hidden ${
                deviceView === "phone" ? "w-[340px] h-[670px]" : "w-[440px] h-[670px]"
              }`}
            >
              {/* Dynamic Theme Container */}
              <div
                className={`w-full h-full rounded-[32px] ${currentTheme.containerBg} p-5 overflow-y-auto text-white flex flex-col items-center text-center scrollbar-thin scrollbar-thumb-white/10`}
              >
                {/* School or Grade pill */}
                {config.school && (
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-white/80 mb-2">
                    {config.school}
                  </span>
                )}

                {/* Profile Avatar */}
                <div
                  className={`w-20 h-20 rounded-full bg-gradient-to-tr ${currentTheme.avatarRing} p-1 shadow-lg mb-3 shrink-0`}
                >
                  <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center overflow-hidden">
                    {config.avatarType === "image" && config.avatarValue.startsWith("data:") ? (
                      <img
                        src={config.avatarValue}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-3xl">{config.avatarValue || "👩‍🏫"}</span>
                    )}
                  </div>
                </div>

                <h3 className="text-lg font-black tracking-tight text-white">{config.name}</h3>
                <p className="text-[11px] text-white/70 mt-1 max-w-[280px] leading-relaxed">
                  {config.bio}
                </p>

                {/* Sections in Mockup */}
                <div className="w-full mt-5 space-y-4">
                  {config.sections.map((sec) => (
                    <div key={sec.id} className="text-left w-full">
                      <p
                        className={`text-[11px] font-black tracking-wider uppercase mb-2 ${currentTheme.accentText}`}
                      >
                        {sec.title}
                      </p>

                      <div
                        className={
                          sec.layout === "cards"
                            ? "grid grid-cols-2 gap-2"
                            : "space-y-2"
                        }
                      >
                        {sec.links.map((link) => (
                          <a
                            key={link.id}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className={`p-3 rounded-2xl ${currentTheme.cardBg} backdrop-blur-md transition-all active:scale-95 group block ${
                              link.isHighlighted ? "ring-2 ring-amber-400/60" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-xl shrink-0">{link.icon}</span>
                                <div className="min-w-0 text-left">
                                  <div className="flex items-center gap-1">
                                    <p className="text-xs font-bold truncate group-hover:underline">
                                      {link.title}
                                    </p>
                                    {link.isHighlighted && (
                                      <span className="text-[8px] bg-amber-400 text-slate-900 font-black px-1 rounded">
                                        HOT
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-white/60 truncate">
                                    {link.description}
                                  </p>
                                </div>
                              </div>
                              <ExternalLink className="w-3 h-3 text-white/40 shrink-0" />
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-auto pt-6 pb-2 text-[10px] text-white/30 flex items-center gap-1 justify-center">
                  <span>Powered by Class+ Hub</span>
                </div>
              </div>
            </div>

            {/* Live QR mini widget under device */}
            <div className="w-full max-w-[340px] mt-4 p-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code" className="w-14 h-14 rounded-lg border border-slate-100" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-100 animate-pulse" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-800 truncate">
                  สแกนทดสอบบนมือถือ
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {publicShareUrl}
                </p>
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="mt-1 text-[10px] font-bold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                >
                  <QrCode className="w-3 h-3" /> ขยายเต็มจอโปรเจกเตอร์
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Classroom Projector & Print QR Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in font-thai">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative text-center space-y-5">
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="absolute right-4 top-4 p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-bold">
              <School className="w-3.5 h-3.5" /> ฉายขึ้นจอโปรเจกเตอร์ / บอร์ดหน้าห้อง
            </div>

            <div>
              <h2 className="text-2xl font-black text-slate-900">{config.name}</h2>
              {config.school && <p className="text-xs text-slate-500 mt-0.5">{config.school}</p>}
              <p className="text-xs text-slate-600 mt-2 max-w-sm mx-auto leading-relaxed">
                ให้นักเรียนเปิดกล้องสมาร์ตโฟนหรือแท็บเล็ต แล้วสแกนเพื่อเข้าถึงลิงก์ห้องเรียน ข้อสอบ และกิจกรรมทั้งหมด
              </p>
            </div>

            {/* Giant QR Code */}
            <div className="flex justify-center my-2">
              <div className="p-4 bg-white rounded-2xl border-4 border-slate-900 shadow-xl inline-block">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Classroom QR" className="w-64 h-64 sm:w-72 sm:h-72 object-contain" />
                ) : (
                  <div className="w-64 h-64 bg-slate-100 flex items-center justify-center">
                    <span className="text-xs text-slate-400 font-bold">กำลังสร้าง QR...</span>
                  </div>
                )}
              </div>
            </div>

            {/* Link Text and Copy */}
            <div className="flex items-center justify-center gap-2 bg-slate-100 p-2.5 rounded-xl text-xs font-mono text-slate-700">
              <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">{publicShareUrl}</span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2 py-1 bg-white hover:bg-teal-50 text-teal-700 font-sans font-bold text-[11px] rounded-lg border border-slate-200 shrink-0 transition-colors"
              >
                {copied ? "คัดลอกแล้ว!" : "คัดลอก"}
              </button>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={handleDownloadQr}
                className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
              >
                <Download className="w-4 h-4" /> บันทึกรูปภาพ QR (PNG)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-11 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
              >
                <Printer className="w-4 h-4" /> พิมพ์แผ่นป้าย A4
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
