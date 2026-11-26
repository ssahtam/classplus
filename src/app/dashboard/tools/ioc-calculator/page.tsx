// 📌 หน้าที่: เครื่องมือหาค่าดัชนีความสอดคล้อง IOC (Index of Item-Objective Congruence)
// สำหรับวิจัยในชั้นเรียน, ตรวจสอบคุณภาพข้อสอบและแผนการสอนตามหลักสูตร เพื่อส่งผลงาน วPA สไตล์ Warm Gamified
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Printer,
  Sparkles,
  Award,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

const IOC_STORAGE_KEY = "classplus_ioc_calculator_v1";

interface ExpertRating {
  expert1: number;
  expert2: number;
  expert3: number;
  expert4?: number;
  expert5?: number;
}

interface ItemRow {
  id: number;
  title: string;
  objective: string;
  ratings: ExpertRating;
}

export default function IocCalculatorPage() {
  const { profile } = useTeacherProfile();
  const [expertCount, setExpertCount] = useState<3 | 4 | 5>(3);
  const [testTitle, setTestTitle] = useState("แบบทดสอบวัดผลการเรียนรู้ วิชาภาษาไทย ชั้น ป.4");
  const [subject, setSubject] = useState("ภาษาไทย");
  const [evaluatorNotes, setEvaluatorNotes] = useState("เกณฑ์: IOC >= 0.50 ถือว่าข้อสอบมีความสอดคล้องกับจุดประสงค์การเรียนรู้");

  const [items, setItems] = useState<ItemRow[]>([
    {
      id: 1,
      title: "ข้อที่ 1: มาตราตัวสะกดแม่กน",
      objective: "นักเรียนสามารถจำแนกคำที่สะกดด้วยมาตราแม่กนได้ถูกต้อง",
      ratings: { expert1: 1, expert2: 1, expert3: 1 },
    },
    {
      id: 2,
      title: "ข้อที่ 2: ความหมายของคำที่มีตัวสะกดตรงมาตรา",
      objective: "นักเรียนอธิบายความหมายของคำศัพท์ที่กำหนดให้ได้",
      ratings: { expert1: 1, expert2: 0, expert3: 1 },
    },
    {
      id: 3,
      title: "ข้อที่ 3: การแต่งประโยคตามบริบท",
      objective: "นักเรียนสามารถนำคำไปแต่งประโยคสื่อสารได้ถูกต้อง",
      ratings: { expert1: 1, expert2: 1, expert3: 1 },
    },
    {
      id: 4,
      title: "ข้อที่ 4: การวิเคราะห์คำที่สะกดไม่ตรงมาตรา",
      objective: "นักเรียนสามารถบอกรูปและเสียงของตัวสะกดได้",
      ratings: { expert1: 0, expert2: 0, expert3: -1 },
    },
    {
      id: 5,
      title: "ข้อที่ 5: การสรุปใจความสำคัญจากเรื่องที่อ่าน",
      objective: "นักเรียนจับใจความสำคัญและตอบคำถามได้",
      ratings: { expert1: 1, expert2: 1, expert3: 0 },
    },
  ]);

  // คำนวณ IOC รายข้อ
  const calculateItemIoc = (ratings: ExpertRating) => {
    let sum = ratings.expert1 + ratings.expert2 + ratings.expert3;
    if (expertCount >= 4 && ratings.expert4 !== undefined) sum += ratings.expert4;
    if (expertCount >= 5 && ratings.expert5 !== undefined) sum += ratings.expert5;
    return Number((sum / expertCount).toFixed(2));
  };

  // อัปเดตคะแนนผู้เชี่ยวชาญ
  const handleUpdateRating = (itemId: number, expertKey: keyof ExpertRating, value: number) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, ratings: { ...item.ratings, [expertKey]: value } }
          : item
      )
    );
  };

  // เพิ่มข้อสอบใหม่
  const handleAddItem = () => {
    const nextId = items.length > 0 ? Math.max(...items.map((i) => i.id)) + 1 : 1;
    setItems((prev) => [
      ...prev,
      {
        id: nextId,
        title: `ข้อที่ ${nextId}: ประเด็นข้อสอบ`,
        objective: "ระบุจุดประสงค์การเรียนรู้ที่ต้องการวัด",
        ratings: { expert1: 1, expert2: 1, expert3: 1, expert4: 1, expert5: 1 },
      },
    ]);
  };

  // ลบข้อสอบ
  const handleDeleteItem = (id: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  // สถิติภาพรวม
  const stats = items.map((item) => {
    const ioc = calculateItemIoc(item.ratings);
    return { ...item, ioc, passed: ioc >= 0.5 };
  });

  const passedCount = stats.filter((s) => s.passed).length;
  const passedPercent = ((passedCount / Math.max(1, stats.length)) * 100).toFixed(1);
  const averageIoc = (stats.reduce((acc, curr) => acc + curr.ioc, 0) / Math.max(1, stats.length)).toFixed(2);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(IOC_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.expertCount) setExpertCount(saved.expertCount);
        if (saved.testTitle) setTestTitle(saved.testTitle);
        if (saved.subject) setSubject(saved.subject);
        if (saved.evaluatorNotes) setEvaluatorNotes(saved.evaluatorNotes);
        if (Array.isArray(saved.items) && saved.items.length > 0) setItems(saved.items);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        IOC_STORAGE_KEY,
        JSON.stringify({
          expertCount,
          testTitle,
          subject,
          evaluatorNotes,
          items,
        })
      );
    } catch {
      /* ignore */
    }
  }, [expertCount, testTitle, subject, evaluatorNotes, items]);

  const handleExportWord = () => {
    const expertHeaders = Array.from({ length: expertCount }, (_, i) => `<th>คนที่ ${i + 1}</th>`).join("");
    const rowsHtml = stats
      .map((s, idx) => {
        const cells = [
          s.ratings.expert1,
          s.ratings.expert2,
          s.ratings.expert3,
          ...(expertCount >= 4 ? [s.ratings.expert4 ?? 0] : []),
          ...(expertCount >= 5 ? [s.ratings.expert5 ?? 0] : []),
        ]
          .map((v) => `<td style="text-align:center;">${v > 0 ? `+${v}` : v}</td>`)
          .join("");
        const sum =
          s.ratings.expert1 +
          s.ratings.expert2 +
          s.ratings.expert3 +
          (expertCount >= 4 ? s.ratings.expert4 ?? 0 : 0) +
          (expertCount >= 5 ? s.ratings.expert5 ?? 0 : 0);
        return `<tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${s.title}<br/><small>${s.objective}</small></td>
          ${cells}
          <td style="text-align:center;">${sum}</td>
          <td style="text-align:center;font-weight:bold;">${s.ioc.toFixed(2)}</td>
          <td style="text-align:center;">${s.passed ? "ใช้ได้" : "ควรปรับปรุง"}</td>
        </tr>`;
      })
      .join("");

    const docHtml = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'><title>${testTitle}</title>
    <style>
      body { font-family: 'TH Sarabun New', 'Sarabun', sans-serif; font-size: 16pt; }
      table { width: 100%; border-collapse: collapse; margin-top: 12pt; }
      th, td { border: 1px solid #000; padding: 6pt; font-size: 15pt; }
      th { background-color: #f1f5f9; }
    </style></head>
    <body>
      <h2 style="text-align:center;margin-bottom:4pt;">ตารางสรุปผลการหาค่าดัชนีความสอดคล้อง (IOC)</h2>
      <p style="text-align:center;margin-top:0;">${testTitle} | กลุ่มสาระ: ${subject} | ผู้เชี่ยวชาญ ${expertCount} ท่าน</p>
      <table>
        <thead>
          <tr>
            <th rowspan="2">ข้อที่</th>
            <th rowspan="2">ประเด็นข้อสอบ / จุดประสงค์การเรียนรู้</th>
            <th colspan="${expertCount}">ความคิดเห็นผู้เชี่ยวชาญ</th>
            <th rowspan="2">รวม (∑R)</th>
            <th rowspan="2">ค่า IOC</th>
            <th rowspan="2">การแปลผล</th>
          </tr>
          <tr>${expertHeaders}</tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="margin-top:12pt;"><b>สรุปผลภาพรวม:</b> ค่า IOC เฉลี่ยทั้งฉบับ = ${averageIoc} | ผ่านเกณฑ์ ${passedCount} จาก ${stats.length} ข้อ (${passedPercent}%)</p>
      <p><small>${evaluatorNotes}</small></p>
    </body></html>`;

    const blob = new Blob(["\ufeff", docHtml], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `IOC_Report_${subject}_${new Date().toISOString().slice(0, 10)}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const expertCols = Array.from({ length: expertCount }, (_, i) => `ผู้เชี่ยวชาญคนที่ ${i + 1}`);
    const header = ["ข้อที่", "ประเด็นข้อสอบ", "จุดประสงค์การเรียนรู้", ...expertCols, "ผลรวม (∑R)", "ค่า IOC", "การแปลผล"];
    const rows = stats.map((s, idx) => {
      const vals = [
        s.ratings.expert1,
        s.ratings.expert2,
        s.ratings.expert3,
        ...(expertCount >= 4 ? [s.ratings.expert4 ?? 0] : []),
        ...(expertCount >= 5 ? [s.ratings.expert5 ?? 0] : []),
      ];
      const sum = vals.reduce((a, b) => a + b, 0);
      return [
        idx + 1,
        `"${s.title.replace(/"/g, '""')}"`,
        `"${s.objective.replace(/"/g, '""')}"`,
        ...vals,
        sum,
        s.ioc.toFixed(2),
        s.passed ? "ใช้ได้ (>= 0.50)" : "ควรปรับปรุง (< 0.50)",
      ].join(",");
    });

    const csvContent = "\ufeff" + [header.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `IOC_Table_${subject}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-mesh-teacher p-4 pt-16 sm:p-6 lg:p-10 lg:pt-8 text-slate-800">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Navigation Breadcrumb & ลิงก์ชุดวิเคราะห์เครื่องมือวิจัย */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/tools"
              className="inline-flex items-center gap-2 rounded-2xl border border-amber-200/80 bg-white px-4 py-2 text-xs font-black text-amber-900 shadow-soft-sm transition hover:bg-amber-50 btn-3d"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>คลังเครื่องมือ</span>
            </Link>
            <Link
              href="/dashboard/tools/research-analysis"
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2 text-xs font-black text-white shadow-soft transition hover:bg-indigo-700 btn-3d"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>เปิดชุดวิเคราะห์เครื่องมือวิจัย 5 โมดูล</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-black text-blue-800 shadow-soft-sm hover:bg-blue-100 transition cursor-pointer"
            >
              <FileText className="h-4 w-4 text-blue-600" />
              <span>ส่งออก Word วPA (.doc)</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-black text-emerald-800 shadow-soft-sm hover:bg-emerald-100 transition cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>ส่งออก Excel (.csv)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 px-5 py-2.5 text-xs font-black text-white shadow-soft hover:bg-amber-600 transition btn-3d active:scale-95 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>พิมพ์รายงานสรุปผล วPA</span>
            </button>
          </div>
        </div>

        {/* Hero Header */}
        <header className="relative overflow-hidden rounded-[2.5rem] border border-amber-200/80 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-6 sm:p-8 text-white shadow-soft-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-black backdrop-blur-md">
                  <Calculator className="h-3.5 w-3.5" />
                  <span>เครื่องมือวิจัยในชั้นเรียน & วัดผล วPA</span>
                </span>
                <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-black text-white backdrop-blur-md">
                  ครู{profile.displayName}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-balance">
                โปรแกรมคำนวณค่าดัชนีความสอดคล้อง IOC
              </h1>
              <p className="text-xs sm:text-sm font-medium text-amber-50 leading-relaxed text-pretty">
                หาค่าความเที่ยงตรงตามเนื้อหา (Content Validity) โดยผู้เชี่ยวชาญ 3-5 ท่าน
                สูตรมาตรฐาน IOC = ∑R / N ตามเกณฑ์วิชาการมาตรฐาน
              </p>
            </div>

            <div className="relative flex flex-col items-center bg-white/20 px-5 pt-3 pb-2 rounded-3xl backdrop-blur-md border border-white/30 self-start md:self-auto shadow-inner">
              <ThemeIcon icon={Calculator} tone="blue" size="md" className="absolute -right-2 -top-2" />
              <GenderAwareTeacherImg
                pose={3}
                alt={`ครู${profile.displayName}`}
                className="h-24 w-auto object-contain drop-shadow-lg"
              />
              <span className="mt-1 text-[11px] font-black text-amber-100">
                เกณฑ์ผ่าน IOC ≥ 0.50
              </span>
            </div>
          </div>
        </header>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-3xl border border-amber-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-slate-400">ข้อสอบทั้งหมด</span>
            <div className="mt-1 text-2xl font-black text-slate-800 font-mono tabular-nums">{items.length} ข้อ</div>
            <span className="text-[11px] font-semibold text-slate-500">ในฉบับประเมิน</span>
          </div>

          <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-emerald-600">ข้อที่ผ่านเกณฑ์ (≥ 0.50)</span>
            <div className="mt-1 text-2xl font-black text-emerald-700 font-mono tabular-nums">{passedCount} ข้อ</div>
            <span className="text-[11px] font-semibold text-emerald-600 font-mono tabular-nums">คิดเป็น {passedPercent}%</span>
          </div>

          <div className="rounded-3xl border border-rose-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-rose-600">ข้อที่ต้องปรับปรุง</span>
            <div className="mt-1 text-2xl font-black text-rose-700 font-mono tabular-nums">{items.length - passedCount} ข้อ</div>
            <span className="text-[11px] font-semibold text-rose-500">ต้องทบทวนข้อความ</span>
          </div>

          <div className="rounded-3xl border border-teal-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-xs font-bold text-teal-800">ค่า IOC เฉลี่ยทั้งฉบับ</span>
            <div className="mt-1 text-2xl font-black text-teal-900 font-mono tabular-nums">{averageIoc}</div>
            <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
              {Number(averageIoc) >= 0.5 ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 inline" />
                  <span>คุณภาพอยู่ในเกณฑ์ดี</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 inline" />
                  <span>ควรปรับปรุง</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Setting Toolbar */}
        <div className="rounded-3xl border border-amber-200/80 bg-white p-6 shadow-soft-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1">
              <label className="block text-xs font-black text-slate-700 mb-1">
                ชื่อเครื่องมือ / ข้อสอบ / แผนการสอน:
              </label>
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="w-full sm:w-48">
              <label className="block text-xs font-black text-slate-700 mb-1">
                จำนวนผู้เชี่ยวชาญ (N):
              </label>
              <div className="flex gap-1.5 rounded-2xl border border-slate-200 p-1 bg-slate-50">
                {([3, 4, 5] as const).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setExpertCount(num)}
                    className={`btn-3d flex-1 rounded-xl py-1.5 text-xs font-black transition ${
                      expertCount === num
                        ? "bg-amber-500 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <span className="font-mono tabular-nums">{num}</span> ท่าน
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Rating Explanation */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500 bg-amber-50/60 p-3 rounded-2xl border border-amber-100">
            <span className="font-bold text-amber-900">เกณฑ์การให้คะแนน:</span>
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono font-black tabular-nums">+1</span> สอดคล้องแน่ใจ
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700">
              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-black tabular-nums">0</span> ไม่แน่ใจ
            </span>
            <span className="inline-flex items-center gap-1 text-rose-700">
              <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono font-black tabular-nums">-1</span> ไม่สอดคล้อง
            </span>
          </div>
        </div>

        {/* Evaluation Matrix Table */}
        <div className="overflow-hidden rounded-3xl border border-amber-200/80 bg-white shadow-soft-sm">
          <div className="p-4 sm:p-6 border-b border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-black text-slate-900">
                ตารางบันทึกการประเมินค่า IOC รายข้อ
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddItem}
              className="btn-3d inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 px-4 py-2.5 text-xs font-black text-white hover:bg-amber-600 transition active:scale-95 shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มข้อสอบ</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-50/50 text-slate-700 border-b border-amber-100">
                <tr>
                  <th className="p-3.5 font-black w-14 text-center">ข้อ</th>
                  <th className="p-3.5 font-black min-w-[200px]">ข้อสอบ / จุดประสงค์</th>
                  <th className="p-3.5 font-black text-center w-24">ผู้เชี่ยวชาญ 1</th>
                  <th className="p-3.5 font-black text-center w-24">ผู้เชี่ยวชาญ 2</th>
                  <th className="p-3.5 font-black text-center w-24">ผู้เชี่ยวชาญ 3</th>
                  {expertCount >= 4 && (
                    <th className="p-3.5 font-black text-center w-24">ผู้เชี่ยวชาญ 4</th>
                  )}
                  {expertCount >= 5 && (
                    <th className="p-3.5 font-black text-center w-24">ผู้เชี่ยวชาญ 5</th>
                  )}
                  <th className="p-3.5 font-black text-center w-24">ค่า IOC</th>
                  <th className="p-3.5 font-black text-center w-28">ผลการแปล</th>
                  <th className="p-3.5 font-black text-center w-14">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => {
                  const ioc = calculateItemIoc(item.ratings);
                  const passed = ioc >= 0.5;

                  return (
                    <tr key={item.id} className="hover:bg-amber-50/30 transition">
                      <td className="p-3.5 text-center font-mono font-black text-slate-600 tabular-nums">{idx + 1}</td>
                      <td className="p-3.5">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it) =>
                                it.id === item.id ? { ...it, title: e.target.value } : it
                              )
                            )
                          }
                          className="w-full rounded-lg border border-transparent hover:border-slate-300 focus:border-amber-400 px-2 py-1 font-bold text-slate-800"
                        />
                        <input
                          type="text"
                          value={item.objective}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it) =>
                                it.id === item.id ? { ...it, objective: e.target.value } : it
                              )
                            )
                          }
                          placeholder="จุดประสงค์การเรียนรู้"
                          className="w-full rounded-lg border border-transparent hover:border-slate-300 focus:border-amber-400 px-2 py-0.5 text-[11px] text-slate-400 italic"
                        />
                      </td>

                      {/* Expert Ratings */}
                      {(["expert1", "expert2", "expert3"] as const).map((expKey) => (
                        <td key={expKey} className="p-2 text-center">
                          <select
                            value={item.ratings[expKey]}
                            onChange={(e) =>
                              handleUpdateRating(item.id, expKey, Number(e.target.value))
                            }
                            className={`rounded-xl border px-2 py-1.5 font-mono font-black text-xs tabular-nums transition ${
                              item.ratings[expKey] === 1
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : item.ratings[expKey] === 0
                                ? "bg-amber-50 text-amber-800 border-amber-300"
                                : "bg-rose-50 text-rose-800 border-rose-300"
                            }`}
                          >
                            <option value={1}>+1</option>
                            <option value={0}>0</option>
                            <option value={-1}>-1</option>
                          </select>
                        </td>
                      ))}

                      {expertCount >= 4 && (
                        <td className="p-2 text-center">
                          <select
                            value={item.ratings.expert4 ?? 1}
                            onChange={(e) =>
                              handleUpdateRating(item.id, "expert4", Number(e.target.value))
                            }
                            className="rounded-xl border border-slate-200 px-2 py-1.5 font-mono font-black text-xs tabular-nums"
                          >
                            <option value={1}>+1</option>
                            <option value={0}>0</option>
                            <option value={-1}>-1</option>
                          </select>
                        </td>
                      )}

                      {expertCount >= 5 && (
                        <td className="p-2 text-center">
                          <select
                            value={item.ratings.expert5 ?? 1}
                            onChange={(e) =>
                              handleUpdateRating(item.id, "expert5", Number(e.target.value))
                            }
                            className="rounded-xl border border-slate-200 px-2 py-1.5 font-mono font-black text-xs tabular-nums"
                          >
                            <option value={1}>+1</option>
                            <option value={0}>0</option>
                            <option value={-1}>-1</option>
                          </select>
                        </td>
                      )}

                      {/* Computed IOC Score */}
                      <td className="p-3.5 text-center">
                        <span className="font-mono text-sm font-black text-slate-800 tabular-nums">
                          {ioc.toFixed(2)}
                        </span>
                      </td>

                      {/* Verdict Badge */}
                      <td className="p-3.5 text-center">
                        {passed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>ใช้ได้</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-black text-rose-800 border border-rose-200">
                            <AlertTriangle className="h-3 w-3" />
                            <span>ปรับปรุง</span>
                          </span>
                        )}
                      </td>

                      {/* Delete */}
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          className="text-slate-400 hover:text-rose-600 transition p-1"
                          aria-label="ลบข้อสอบ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
