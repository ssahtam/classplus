"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  Download,
  RotateCcw,
  Sliders,
  CheckCircle2,
  BookOpen,
  Sparkles,
  Layers,
} from "lucide-react";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  PageBreak,
  Header,
  PageNumber,
  NumberFormat,
  SectionType,
} from "docx";

type PageMode = "blank" | "thai" | "arabic" | "continue";

interface PageMarker {
  page: number;
  mode: PageMode;
}

const THAI_LETTERS = [
  "ก","ข","ค","ง","จ","ฉ","ช","ซ","ฌ","ญ","ฎ","ฏ","ฐ","ฑ","ฒ","ณ","ด","ต","ถ","ท",
  "ธ","น","บ","ป","ผ","ฝ","พ","ฟ","ภ","ม","ย","ร","ล","ว","ศ","ษ","ส","ห","ฬ","อ","ฮ"
];

export default function PageNumberWorkspacePage() {
  const [totalPages, setTotalPages] = useState<number>(8);
  const [activeMode, setActiveMode] = useState<PageMode>("blank");
  const [markers, setMarkers] = useState<PageMarker[]>([
    { page: 1, mode: "blank" },
    { page: 3, mode: "thai" },
    { page: 5, mode: "arabic" },
  ]);

  // Compute effective page symbol for each page
  const getPageInfo = (pageNum: number) => {
    // Find the latest active marker for page <= pageNum
    const applicable = markers
      .filter((m) => m.page <= pageNum)
      .sort((a, b) => b.page - a.page)[0] ?? { page: 1, mode: "blank" };

    const offset = pageNum - applicable.page;

    if (applicable.mode === "blank") {
      return { symbol: "—", mode: "blank", label: "เว้นว่าง" };
    }
    if (applicable.mode === "thai") {
      return {
        symbol: THAI_LETTERS[offset % THAI_LETTERS.length] || "ก",
        mode: "thai",
        label: "ก ข ค",
      };
    }
    return {
      symbol: String(offset + 1),
      mode: "arabic",
      label: "1 2 3",
    };
  };

  // Click on a page card to assign active mode
  const handlePageClick = (pageNum: number) => {
    setMarkers((prev) => {
      const filtered = prev.filter((m) => m.page !== pageNum);
      if (activeMode === "continue") {
        return pageNum === 1 ? [{ page: 1, mode: "blank" }, ...filtered] : filtered;
      }
      return [...filtered, { page: pageNum, mode: activeMode }].sort((a, b) => a.page - b.page);
    });
  };

  // Compute sections summary
  const sectionsSummary = useMemo(() => {
    const sorted = [...markers].filter((m) => m.page <= totalPages).sort((a, b) => a.page - b.page);
    if (!sorted.some((m) => m.page === 1)) {
      sorted.unshift({ page: 1, mode: "blank" });
    }

    return sorted.map((marker, idx) => {
      const nextMarker = sorted[idx + 1];
      const startP = marker.page;
      const endP = nextMarker ? nextMarker.page - 1 : totalPages;
      const pCount = Math.max(1, endP - startP + 1);
      const startSym = getPageInfo(startP).symbol;
      const endSym = getPageInfo(endP).symbol;

      return {
        sectionNum: idx + 1,
        mode: marker.mode,
        startPage: startP,
        endPage: endP,
        count: pCount,
        startSym,
        endSym,
      };
    });
  }, [markers, totalPages]);

  const handleReset = () => {
    setMarkers([
      { page: 1, mode: "blank" },
      { page: 3, mode: "thai" },
      { page: 5, mode: "arabic" },
    ]);
    setActiveMode("blank");
  };

  // Download Genuine Word (.docx) Template
  const handleDownloadDocx = async () => {
    try {
      const docSections: any[] = [];

      sectionsSummary.forEach((sec) => {
        if (sec.mode === "thai") {
          // สำหรับส่วนภาษาไทย (สารบัญ / บทคัดย่อ ก ข ค):
          // แยก Section สำหรับแต่ละหน้า เพื่อรับประกันว่าหัวกระดาษใน Word ทุกเวอร์ชันและทุกภาษาจะแสดง ก, ข, ค ตรง 100% แน่นอน
          for (let p = 0; p < sec.count; p++) {
            const currentAbsolutePage = sec.startPage + p;
            const pageInfo = getPageInfo(currentAbsolutePage);
            const isFirst = p === 0;

            const children = [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 2400, after: 400 },
                children: [
                  new TextRun({
                    text: isFirst
                      ? `Section ${sec.sectionNum}: สารบัญ (หน้าที่ ${pageInfo.symbol})`
                      : `สารบัญ (หน้าที่ ${pageInfo.symbol})`,
                    font: "TH Sarabun New",
                    size: isFirst ? 40 : 36,
                    bold: true,
                    color: "1e293b",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 300 },
                children: [
                  new TextRun({
                    text: isFirst
                      ? `ช่วงหน้าเอกสารที่ ${sec.startPage} ถึง ${sec.endPage} (เลขหน้า: ${sec.startSym} ถึง ${sec.endSym})`
                      : `หน้าเอกสารรวมที่ ${currentAbsolutePage} · เลขหน้า: ${pageInfo.symbol}`,
                    font: "TH Sarabun New",
                    size: 28,
                    color: "64748b",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 600 },
                children: [
                  new TextRun({
                    text: "พิมพ์หัวข้อสารบัญ สารบัญตาราง หรือสารบัญภาพในหน้านี้ (เลขหน้ามุมขวาบนรัน ก ข ค อัตโนมัติ)",
                    font: "TH Sarabun New",
                    size: 24,
                    color: "94a3b8",
                    italics: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 800 },
                children: [
                  new TextRun({
                    text: "สร้างด้วยระบบจัดเลขหน้าเอกสารราชการและวิชาการ · Class+",
                    font: "TH Sarabun New",
                    size: 24,
                    color: "94a3b8",
                    italics: true,
                  }),
                ],
              }),
            ];

            docSections.push({
              properties: {
                type: SectionType.NEXT_PAGE,
                page: {
                  margin: { top: 1440, bottom: 1440, left: 1980, right: 1440 },
                  pageNumbers: { start: p + 1, formatType: NumberFormat.THAI_LETTERS },
                },
              },
              headers: {
                default: new Header({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: pageInfo.symbol,
                          font: "TH Sarabun New",
                          size: 28,
                          bold: true,
                        }),
                      ],
                    }),
                  ],
                }),
              },
              children,
            });
          }
        } else if (sec.mode === "blank") {
          // ส่วนเว้นว่าง (หน้าปก / คำนำ): ไม่แสดงเลขหน้าตามระเบียบงานสารบรรณ
          const children: Paragraph[] = [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 2400, after: 400 },
              children: [
                new TextRun({
                  text: `Section ${sec.sectionNum}: หน้าปก / คำนำ (เว้นว่างเลขหน้า)`,
                  font: "TH Sarabun New",
                  size: 40,
                  bold: true,
                  color: "1e293b",
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 300 },
              children: [
                new TextRun({
                  text: `หน้าเอกสารที่ ${sec.startPage} · (ไม่แสดงเลขหน้าตามระเบียบงานสารบรรณ)`,
                  font: "TH Sarabun New",
                  size: 28,
                  color: "64748b",
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 800 },
              children: [
                new TextRun({
                  text: "สร้างด้วยระบบจัดเลขหน้าเอกสารราชการและวิชาการ · Class+",
                  font: "TH Sarabun New",
                  size: 24,
                  color: "94a3b8",
                  italics: true,
                }),
              ],
            }),
          ];

          for (let p = 1; p < sec.count; p++) {
            const currentAbsolutePage = sec.startPage + p;
            children.push(
              new Paragraph({ children: [new PageBreak()] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 2000, after: 300 },
                children: [
                  new TextRun({
                    text: `หน้าปก / คำนำ (หน้าที่ ${p + 1})`,
                    font: "TH Sarabun New",
                    size: 36,
                    bold: true,
                    color: "334155",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 400 },
                children: [
                  new TextRun({
                    text: `หน้าเอกสารรวมที่ ${currentAbsolutePage} · (เว้นว่างเลขหน้า)`,
                    font: "TH Sarabun New",
                    size: 26,
                    color: "64748b",
                  }),
                ],
              })
            );
          }

          docSections.push({
            properties: {
              type: SectionType.NEXT_PAGE,
              page: {
                margin: { top: 1440, bottom: 1440, left: 1980, right: 1440 },
              },
            },
            headers: {
              default: new Header({ children: [] }),
            },
            children,
          });
        } else {
          // ส่วนเนื้อหาหลัก (ตัวเลขอารบิก 1 2 3):
          // ใช้ Dynamic PageNumber.CURRENT พร้อม NumberFormat.DECIMAL เพื่อให้พิมพ์เนื้อหาเพิ่มแล้วเลขรันต่ออัตโนมัติ
          const startNum = parseInt(sec.startSym, 10) || 1;
          const children: Paragraph[] = [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 2400, after: 400 },
              children: [
                new TextRun({
                  text: `Section ${sec.sectionNum}: เนื้อหาหลัก (หน้าที่ ${sec.startSym})`,
                  font: "TH Sarabun New",
                  size: 40,
                  bold: true,
                  color: "1e293b",
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 300 },
              children: [
                new TextRun({
                  text: `ช่วงหน้าเอกสารที่ ${sec.startPage} ถึง ${sec.endPage} (เลขหน้า: ${sec.startSym} ถึง ${sec.endSym})`,
                  font: "TH Sarabun New",
                  size: 28,
                  color: "64748b",
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 800 },
              children: [
                new TextRun({
                  text: "สร้างด้วยระบบจัดเลขหน้าเอกสารราชการและวิชาการ · Class+",
                  font: "TH Sarabun New",
                  size: 24,
                  color: "94a3b8",
                  italics: true,
                }),
              ],
            }),
          ];

          for (let p = 1; p < sec.count; p++) {
            const currentAbsolutePage = sec.startPage + p;
            const pageInfo = getPageInfo(currentAbsolutePage);
            children.push(
              new Paragraph({ children: [new PageBreak()] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 2000, after: 300 },
                children: [
                  new TextRun({
                    text: `เนื้อหาหลัก (หน้าที่ ${pageInfo.symbol})`,
                    font: "TH Sarabun New",
                    size: 36,
                    bold: true,
                    color: "334155",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 400 },
                children: [
                  new TextRun({
                    text: `หน้าเอกสารรวมที่ ${currentAbsolutePage} · เลขหน้า: ${pageInfo.symbol}`,
                    font: "TH Sarabun New",
                    size: 26,
                    color: "64748b",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 400 },
                children: [
                  new TextRun({
                    text: "พิมพ์เนื้อหารายงานหรือบทความวิชาการในหน้านี้ (เลขหน้ามุมขวาบนรัน 1 2 3 อัตโนมัติ)",
                    font: "TH Sarabun New",
                    size: 24,
                    color: "94a3b8",
                    italics: true,
                  }),
                ],
              })
            );
          }

          docSections.push({
            properties: {
              type: SectionType.NEXT_PAGE,
              page: {
                margin: { top: 1440, bottom: 1440, left: 1980, right: 1440 },
                pageNumbers: { start: startNum, formatType: NumberFormat.DECIMAL },
              },
            },
            headers: {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        font: "TH Sarabun New",
                        size: 28,
                        bold: true,
                      }),
                    ],
                  }),
                ],
              }),
            },
            children,
          });
        }
      });

      const doc = new Document({
        creator: "Class+",
        title: `เทมเพลตจัดเลขหน้า_${totalPages}หน้า`,
        description: "เทมเพลตจัดเลขหน้าเอกสารวิชาการและรายงาน",
        sections: docSections,
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `เทมเพลตจัดเลขหน้า_${totalPages}หน้า.docx`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (err) {
      console.error(err);
      alert("ไม่สามารถสร้างไฟล์ Word ได้ กรุณาลองใหม่อีกครั้ง");
    }
  };

  const modeButtons = [
    {
      id: "blank",
      label: "เว้นว่าง",
      desc: "สำหรับ ปก / คำนำ",
      color: "bg-slate-900 border-slate-900 text-white",
    },
    {
      id: "thai",
      label: "เริ่ม ก ข ค",
      desc: "สำหรับ สารบัญ / ตาราง",
      color: "bg-emerald-600 border-emerald-600 text-white",
    },
    {
      id: "arabic",
      label: "เริ่ม 1 2 3",
      desc: "สำหรับ เนื้อหาหลัก",
      color: "bg-rose-600 border-rose-600 text-white",
    },
    {
      id: "continue",
      label: "ให้ต่อเนื่อง",
      desc: "นับต่อจากหน้าที่แล้ว",
      color: "bg-amber-500 border-amber-500 text-white",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 font-thai text-slate-800 pb-16">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 py-3 shadow-sm">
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
                <span className="p-1 rounded bg-rose-100 text-rose-600">
                  <Layers className="w-4 h-4" />
                </span>
                <h1 className="text-base sm:text-lg font-black text-slate-900 leading-none">
                  จัดเลขหน้าเอกสาร Word
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Sectioned Page Numbers
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                กำหนดการแบ่ง Section เลขหน้า ก ข ค และ 1 2 3 อัตโนมัติสำหรับรายงานและวิทยานิพนธ์
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            >
              <RotateCcw className="w-4 h-4 text-slate-400" /> เริ่มใหม่
            </button>
            <button
              type="button"
              onClick={handleDownloadDocx}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-rose-200 active:scale-95"
            >
              <Download className="w-4 h-4" /> ดาวน์โหลดเทมเพลต Word (.docx)
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Banner */}
        <section className="rounded-2xl border border-rose-400/30 bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 p-5 md:p-6 text-white shadow-lg shadow-rose-200/50 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-white/20 backdrop-blur-md border border-white/30 text-white shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              สร้างเทมเพลตจัดเลขหน้าเอกสาร Word
            </h2>
            <p className="text-xs sm:text-sm text-rose-100 mt-1">
              เลือกรูปแบบเลขหน้าด้านล่าง แล้วคลิกที่หน้าเอกสารที่ต้องการเปลี่ยน Section
            </p>
          </div>
        </section>

        {/* Mode Selector Cards */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {modeButtons.map((btn) => {
              const isActive = activeMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setActiveMode(btn.id as PageMode)}
                  className={`text-left p-4 rounded-xl border-2 transition-all flex flex-col justify-between cursor-pointer ${
                    isActive
                      ? `${btn.color} shadow-md scale-[1.02]`
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <h3 className="text-base font-black">{btn.label}</h3>
                    <p className={`text-xs mt-0.5 ${isActive ? "text-white/80" : "text-slate-500"}`}>
                      {btn.desc}
                    </p>
                  </div>
                  <span className="text-[10px] uppercase font-black tracking-widest mt-2">
                    {isActive ? "✓ กำลังเลือก" : "คลิกเพื่อใช้"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Total pages slider / selector */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-700">
              จำนวนหน้าตัวอย่าง ({totalPages} หน้า)
            </span>
            <div className="flex gap-1.5">
              {[4, 6, 8, 10, 12].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setTotalPages(cnt)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold transition-all border ${
                    totalPages === cnt
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {cnt} หน้า
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Pages Grid & Section Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pages Grid */}
          <div className="lg:col-span-8">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => {
                const info = getPageInfo(pNum);
                const hasMarker = markers.some((m) => m.page === pNum);

                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => handlePageClick(pNum)}
                    className={`relative aspect-[210/297] rounded-2xl border-2 bg-white p-4 flex flex-col justify-between items-center text-center shadow-sm hover:shadow-md hover:-translate-y-1 transition-all cursor-pointer ${
                      info.mode === "blank"
                        ? "border-slate-200"
                        : info.mode === "thai"
                        ? "border-emerald-500 bg-emerald-50/20"
                        : "border-rose-500 bg-rose-50/20"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-xs font-bold text-slate-400">
                      <span>หน้า {pNum}</span>
                      {hasMarker && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px]">
                          จุดตัด
                        </span>
                      )}
                    </div>

                    <div className="my-auto">
                      <span className="text-4xl font-black text-slate-800">{info.symbol}</span>
                      <p className="text-[10px] font-bold text-slate-400 mt-1">{info.label}</p>
                    </div>

                    <div className="w-16 h-1 rounded-full bg-slate-200" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section Summary Panel */}
          <div className="lg:col-span-4">
            <aside className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-rose-600" /> สรุปการแบ่ง Section
                </h3>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                  {sectionsSummary.length} ช่วง
                </span>
              </div>

              <div className="space-y-3">
                {sectionsSummary.map((sec) => (
                  <div
                    key={sec.sectionNum}
                    className="p-3.5 rounded-xl border border-slate-100 bg-slate-50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-900 font-black">
                        Section {sec.sectionNum}: หน้า {sec.startPage}
                        {sec.endPage > sec.startPage ? `–${sec.endPage}` : ""}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          sec.mode === "thai"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : sec.mode === "arabic"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-200 text-slate-700 border-slate-300"
                        }`}
                      >
                        {sec.mode === "blank" ? "เว้นว่าง" : sec.mode === "thai" ? "ก ข ค" : "1 2 3"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-slate-500 text-[11px]">
                      <span>รวม {sec.count} หน้า</span>
                      {sec.mode !== "blank" && (
                        <span className="font-semibold text-slate-700">
                          เลขหน้า: {sec.startSym}
                          {sec.endPage > sec.startPage ? ` ถึง ${sec.endSym}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
