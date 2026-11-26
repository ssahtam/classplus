"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Sparkles,
  Check,
  CheckCircle2,
  XCircle,
  Copy,
  Layers,
  Crown,
  School,
  Zap,
  TrendingUp,
  FileSpreadsheet,
  Award,
  DollarSign,
  Printer,
  ShieldCheck,
} from "lucide-react";

interface WorksheetCommercialPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function WorksheetCommercialPlanModal({
  isOpen,
  onClose,
}: WorksheetCommercialPlanModalProps) {
  const [activeTab, setActiveTab] = useState<"pricing" | "matrix" | "sales">("pricing");
  const [copiedProposal, setCopiedProposal] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  const proposalTemplate = `เรียน ผู้อำนวยการโรงเรียน / ฝ่ายวิชาการ

ขอแนะนำ "Class+ & Worksheet Studio" ระบบบริหารจัดการชั้นเรียนและคลังใบงาน A4 มาตรฐานหลักสูตรแกนกลาง
- คลังใบงานอนุบาล-มัธยม สุ่มชุดโจทย์ใหม่ได้ไม่จำกัด (Smart Variation) พิมพ์พร้อมแผ่นเฉลยละเอียด
- พิมพ์ชื่อ-เลขที่นักเรียนครบทั้งห้องใน 1 คลิก (Batch Class Print) ไม่ต้องเสียเวลาเขียนทีละใบ
- ระบบตัดเกรด & ส่งออก ปพ.5 อัตโนมัติ ครบ 5 ชีต Excel ตามมาตรฐานวิชาการ
- ประหยัดเวลาคุณครูในโรงเรียนกว่า 80% ลดต้นทุนซื้อแบบฝึกหัดสำเร็จรูป

แพ็กเกจแนะนำระดับโรงเรียน: 19,000 - 35,000 บาท/ปี (ครอบคลุมครูทั้งโรงเรียน พร้อมอบรม On-site)
ติดต่อรับชมระบบสาธิตได้ทันที`;

  const handleCopyProposal = () => {
    navigator.clipboard.writeText(proposalTemplate);
    setCopiedProposal(true);
    setTimeout(() => setCopiedProposal(false), 2500);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden relative z-10">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-5 sm:p-6 text-white flex items-center justify-between shrink-0">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-black tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              COMMERCIAL PLAN & FEATURE COMPARISON
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              แผนเปรียบเทียบฟีเจอร์ & แพ็กเกจราคา: ระบบทั่วไป vs Class+
            </h2>
            <p className="text-xs sm:text-sm text-white/90">
              วิเคราะห์ความคุ้มค่าเชิงพาณิชย์ • แพ็กเกจราคาสำหรับครูและโรงเรียน • ข้อมูลสำหรับเปิดขายบน Fastwork
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-all shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3 gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("pricing")}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5 border-t border-x ${
              activeTab === "pricing"
                ? "bg-white text-amber-600 border-slate-200 shadow-xs"
                : "text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100"
            }`}
          >
            <DollarSign className="w-4 h-4" /> แผนราคาเชิงพาณิชย์ (4 ระดับ)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("matrix")}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5 border-t border-x ${
              activeTab === "matrix"
                ? "bg-white text-indigo-600 border-slate-200 shadow-xs"
                : "text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100"
            }`}
          >
            <Layers className="w-4 h-4" /> ตารางเทียบฟีเจอร์เชิงลึก
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sales")}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5 border-t border-x ${
              activeTab === "sales"
                ? "bg-white text-emerald-600 border-slate-200 shadow-xs"
                : "text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100"
            }`}
          >
            <TrendingUp className="w-4 h-4" /> แผนขาย Fastwork & เสนอราคา รร.
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {/* TAB 1: PRICING TIERS */}
          {activeTab === "pricing" && (
            <div className="space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-1">
                <span className="text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                  โครงสร้างราคาแนะนำสำหรับเปิดขายจริง (Go-To-Market)
                </span>
                <h3 className="text-lg sm:text-xl font-black text-slate-900">
                  เลือกแพ็กเกจที่ตรงกับกลุ่มลูกค้าของคุณ
                </h3>
                <p className="text-xs text-slate-500">
                  ตั้งแต่ครูเริ่มต้นทดลองใช้, ครูประจำชั้นรายบุคคล ไปจนถึงแพ็กเกจองค์กรระดับโรงเรียน
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Starter */}
                <div className="rounded-3xl border-2 border-slate-200 p-5 bg-white flex flex-col justify-between hover:shadow-md transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-500 uppercase tracking-wider">
                        Starter
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                        ทดลองใช้
                      </span>
                    </div>
                    <div>
                      <div className="text-3xl font-black text-slate-900">ฟรี</div>
                      <div className="text-[11px] text-slate-500">ตลอดไป ไม่มีหมดอายุ</div>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-600 pt-3 border-t border-slate-100">
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>คลังใบงาน 10 แผ่นแรกฟรี</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>สุ่มโจทย์ 3 ครั้ง/วัน</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ห้องเรียน 1 ห้อง (15 คน)</span>
                      </li>
                      <li className="flex items-center gap-1.5 text-slate-400">
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span>ไม่มีแผ่นเฉลยละเอียด</span>
                      </li>
                      <li className="flex items-center gap-1.5 text-slate-400">
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span>มีลายน้ำระบบ</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4">
                    <span className="block text-center py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                      สถานะปัจจุบัน
                    </span>
                  </div>
                </div>

                {/* 2. Pro Teacher */}
                <div className="rounded-3xl border-2 border-amber-300 p-5 bg-gradient-to-b from-amber-50/50 to-white flex flex-col justify-between shadow-xs hover:shadow-md transition-all relative">
                  <div className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black shadow-xs">
                    ยอดนิยมสำหรับครู
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-amber-700 uppercase tracking-wider">
                        Pro Teacher
                      </span>
                    </div>
                    <div>
                      <div className="text-3xl font-black text-slate-900">
                        99฿ <span className="text-xs font-normal text-slate-500">/เดือน</span>
                      </div>
                      <div className="text-[11px] text-amber-600 font-semibold">หรือ 990 บาท/ปี (ประหยัด 2 เดือน)</div>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-amber-200/60">
                      <li className="flex items-center gap-1.5 font-bold">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ดาวน์โหลด & พิมพ์ A4 ไม่จำกัด</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>สุ่มโจทย์ไม่ซ้ำ (Variation) ไม่จำกัด</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>มีแผ่นเฉลย A4 ทุกใบงาน</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>พิมพ์ระบุชื่อนักเรียนทั้งห้อง (Batch)</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ส่งออก ปพ.5 5 ชีต Excel</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => alert("ระบบรองรับการเชื่อมต่อชำระเงิน พร้อมเปิดรับสิทธิ์ Pro")}
                      className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-xs transition-all"
                    >
                      สมัครแพ็กเกจ Pro
                    </button>
                  </div>
                </div>

                {/* 3. Lifetime Pro */}
                <div className="rounded-3xl border-2 border-indigo-400 p-5 bg-gradient-to-b from-indigo-50/50 to-white flex flex-col justify-between shadow-md hover:shadow-lg transition-all relative">
                  <div className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black shadow-xs flex items-center gap-1">
                    <Crown className="w-3 h-3" /> คุ้มค่าที่สุด
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-indigo-700 uppercase tracking-wider">
                        Lifetime Pro
                      </span>
                    </div>
                    <div>
                      <div className="text-3xl font-black text-slate-900">
                        1,990฿
                      </div>
                      <div className="text-[11px] text-indigo-600 font-semibold">จ่ายครั้งเดียว ใช้ตลอดชีพ</div>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-indigo-200/60">
                      <li className="flex items-center gap-1.5 font-bold">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>สิทธิ์ใช้งานถาวร ตลอดชีพ</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ปลดล็อกทุกเทมเพลต และอัปเดตฟรี</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ใส่ชื่อโรงเรียน & ชื่อครู ไม่มีลายน้ำ</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ระบบสอบออนไลน์นักเรียน (/student)</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ระบบสุ่มชื่อวงล้อ, จับกลุ่ม, นับเวลา</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => alert("ระบบรองรับแพ็กเกจ Lifetime")}
                      className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition-all"
                    >
                      ซื้อสิทธิ์ตลอดชีพ
                    </button>
                  </div>
                </div>

                {/* 4. School License */}
                <div className="rounded-3xl border-2 border-emerald-400 p-5 bg-gradient-to-b from-emerald-50/50 to-white flex flex-col justify-between shadow-xs hover:shadow-md transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-800 uppercase tracking-wider">
                        School License
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <School className="w-3 h-3" /> ระดับโรงเรียน
                      </span>
                    </div>
                    <div>
                      <div className="text-2xl sm:text-3xl font-black text-slate-900">
                        19,000฿ <span className="text-xs font-normal text-slate-500">/ปี</span>
                      </div>
                      <div className="text-[11px] text-emerald-600 font-semibold">รร.ขนาดใหญ่ 35,000 บ./ปี</div>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-emerald-200/60">
                      <li className="flex items-center gap-1.5 font-bold">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ครอบคลุมครูทั้งโรงเรียน (10-50 คน)</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ติดตั้งโลโก้และตราสัญลักษณ์ รร.</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>รวมศูนย์ข้อมูล ปพ.5 ส่งฝ่ายวิชาการ</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>บริการอบรมเทรนนิ่งคุณครู On-site</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>ใบเสร็จ / ใบเสนอราคา หักภาษี ณ ที่จ่าย</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab("sales")}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition-all"
                    >
                      ดูใบเสนอราคาโรงเรียน
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: DETAILED FEATURE MATRIX */}
          {activeTab === "matrix" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b">
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    ตารางเปรียบเทียบฟีเจอร์เชิงลึก: ระบบใบงานทั่วไป vs Class+
                  </h3>
                  <p className="text-xs text-slate-500">
                    จุดเด่นที่ Class+ เหนือกว่าอย่างชัดเจน
                  </p>
                </div>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                  ชนะ 10/10 หมวดหมู่
                </span>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 font-bold text-slate-800 border-b">
                    <tr>
                      <th className="p-3 w-1/3">หมวดหมู่ฟีเจอร์</th>
                      <th className="p-3 text-center w-1/4">เว็บใบงานทั่วไป</th>
                      <th className="p-3 text-center w-1/4 bg-amber-50 text-amber-900 border-x border-amber-200">
                        Class+ (ของเรา)
                      </th>
                      <th className="p-3">จุดได้เปรียบของเรา</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">1. คลังใบงานอนุบาล-มัธยม</td>
                      <td className="p-3 text-center text-slate-600">อนุบาล – ป.6</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        อ.1 – ม.6 (ครบทุกระดับ)
                      </td>
                      <td className="p-3 text-slate-600">ครอบคลุมถึงมัธยม พร้อมรหัสตัวชี้วัดหลักสูตรแกนกลาง</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">2. รูปแบบกิจกรรมภาพ</td>
                      <td className="p-3 text-center text-slate-600">คัดเส้นประ, คณิต, จับคู่</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        6 กิจกรรมหลัก + นาฬิกา + เหรียญเงิน
                      </td>
                      <td className="p-3 text-slate-600">มี Ten-Frame, นาฬิกา, ซูโดกุ 4x4, เงินบาทไทย</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">3. สุ่มชุดโจทย์ใหม่ (Smart Variation)</td>
                      <td className="p-3 text-center text-emerald-600 font-bold">✓ มี</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ สุ่มชุด A/B/C/D ในคลิกเดียว
                      </td>
                      <td className="p-3 text-slate-600">สุ่มตัวเลข ภาพ และโจทย์ใหม่ทันทีโดยไม่โหลดหน้าใหม่</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">4. แผ่นเฉลยละเอียดสำหรับครู (Key)</td>
                      <td className="p-3 text-center text-emerald-600 font-bold">✓ มี</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ มีสลับแท็บ Live บนจอ + พิมพ์ A4
                      </td>
                      <td className="p-3 text-slate-600">กดสลับดูแผ่นงานและแผ่นเฉลยได้ทันทีบนหน้าเว็บ</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">5. โหมดขาวดำประหยัดหมึก (Eco Mono)</td>
                      <td className="p-3 text-center text-slate-600">ทั่วไป</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ ปรับคอนทราสต์คมชัดพิเศษ
                      </td>
                      <td className="p-3 text-slate-600">เหมาะสำหรับเครื่องพิมพ์ถ่ายเอกสารโรงเรียน</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">6. พิมพ์ชื่อนักเรียนทั้งห้อง (Batch Print)</td>
                      <td className="p-3 text-center text-rose-500 font-bold">✗ ไม่มี (พิมพ์ทีละใบ)</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ มี (ดึงรายชื่อจากห้องเรียน)
                      </td>
                      <td className="p-3 text-slate-600">พิมพ์หัวกระดาษระบุชื่อ-เลขที่ทุกคนในคลิกเดียว</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">7. ตัดเกรด & ส่งออก ปพ.5 Excel 5 ชีต</td>
                      <td className="p-3 text-center text-rose-500 font-bold">✗ ไม่มี</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ ส่งออก ปพ.5 สมบูรณ์ 100%
                      </td>
                      <td className="p-3 text-slate-600">รวมคะแนน ปพ.5, คุณลักษณะ 8 ข้อ, สมรรถนะ 5 ด้าน</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">8. เสียงอ่าน Phonics & วาดบน iPad</td>
                      <td className="p-3 text-center text-rose-500 font-bold">✗ ไม่มี</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ มี Web Speech TTS + กระดานวาด
                      </td>
                      <td className="p-3 text-slate-600">เด็กกดฟังเสียงอ่านสะกดคำ และเปิดเขียนบนแท็บเล็ตได้</td>
                    </tr>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">9. AI สร้างข้อสอบตามตัวชี้วัดหลักสูตร</td>
                      <td className="p-3 text-center text-slate-500">จำกัด</td>
                      <td className="p-3 text-center font-bold text-emerald-700 bg-amber-50/50 border-x border-amber-200">
                        ✓ Gemini AI + แนบไฟล์ Grounding
                      </td>
                      <td className="p-3 text-slate-600">ใส่หัวข้อหรือไฟล์เอกสาร ให้ AI เจนข้อสอบได้ทันที</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: SALES & FASTWORK GUIDE */}
          {activeTab === "sales" && (
            <div className="space-y-5">
              <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 p-5 rounded-2xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-slate-900 text-sm sm:text-base flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-emerald-600" />
                    กลยุทธ์การนำโปรเจกต์ไปสร้างรายได้ (Monetization Strategy)
                  </h3>
                  <span className="text-xs font-bold px-3 py-1 bg-emerald-600 text-white rounded-full">
                    ประเมินมูลค่างาน: 29,000 - 49,000 บาท
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  เนื่องจาก Class+ ไม่ใช่แค่เว็บแจกใบงานทั่วไป แต่เป็น **Classroom Operating System + AI Worksheet Studio** ที่มีทั้งระบบเช็คชื่อ, ตัดเกรด ปพ.5 5 ชีต Excel และระบบสอบออนไลน์นักเรียน จึงมีมูลค่าสูงมากเมื่อนำไปเสนองาน
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl border bg-white space-y-2">
                  <div className="text-xs font-black text-amber-600">ช่องทางที่ 1</div>
                  <h4 className="font-bold text-sm text-slate-900">รับจ้างทำระบบบน Fastwork</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    เปิดรับบริการ "พัฒนาเว็บแอปพลิเคชันบริหารจัดการโรงเรียนและสตูดิโอใบงาน AI สำหรับสถาบันกวดวิชา / โรงเรียนเอกชน" ราคาเริ่มต้น <strong>29,000 – 49,000 บาท</strong> ต่อสถาบัน
                  </p>
                </div>

                <div className="p-4 rounded-2xl border bg-white space-y-2">
                  <div className="text-xs font-black text-indigo-600">ช่องทางที่ 2</div>
                  <h4 className="font-bold text-sm text-slate-900">ขาย SaaS รายเดือน / ตลอดชีพ</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    เปิดขายตรงให้กลุ่มคุณครูในกลุ่ม Facebook ครูประถม/มัธยม แพ็กเกจ Lifetime <strong>1,990 บาท</strong> หาครูเพียง 50 คน ทำยอดได้เกือบ 100,000 บาท
                  </p>
                </div>

                <div className="p-4 rounded-2xl border bg-white space-y-2">
                  <div className="text-xs font-black text-emerald-600">ช่องทางที่ 3</div>
                  <h4 className="font-bold text-sm text-slate-900">ยื่นเสนอราคาโรงเรียน (B2G/B2B)</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    เสนอขายแพ็กเกจโรงเรียน <strong>19,000 – 35,000 บาท/ปี</strong> โดยใช้จุดขายการส่งออก ปพ.5 ถูกต้อง 100% ที่ฝ่ายวิชาการต้องส่งทุกเทอม
                  </p>
                </div>
              </div>

              {/* Proposal Copy Box */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    ข้อความต้นแบบสำหรับนำไปเสนอราคา (Proposal Text):
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyProposal}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      copiedProposal
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedProposal ? "คัดลอกเรียบร้อย!" : "คัดลอกข้อความนำเสนอ"}
                  </button>
                </div>
                <pre className="text-xs font-sans text-slate-700 bg-white p-3.5 rounded-xl border border-slate-200 whitespace-pre-wrap leading-relaxed">
                  {proposalTemplate}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            เอกสารเปรียบเทียบเชิงวิศวกรรมซอฟต์แวร์ Class+ © 2026
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}