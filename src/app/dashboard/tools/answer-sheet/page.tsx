"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Printer,
  Download,
  ArrowLeft,
  FileText,
  Sliders,
  CheckCircle2,
  Copy,
  Sparkles,
  ScanLine,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import {
  generateExamId,
  getActiveLinkedExam,
  saveLinkedExam,
  buildExamQrText,
} from "@/lib/exam-link";

export default function AnswerSheetStudioPage() {
  const [questionCount, setQuestionCount] = useState<number>(30);
  const [choiceCount, setChoiceCount] = useState<number>(4);
  const [choiceStyle, setChoiceStyle] = useState<"thai" | "english">("thai");
  const [markStyle, setMarkStyle] = useState<"bubble" | "cross">("bubble");
  const [showInstructions, setShowInstructions] = useState(true);

  // Header Details
  const [schoolName, setSchoolName] = useState("โรงเรียนอนุบาลและประถมศึกษาตัวอย่าง");
  const [subjectName, setSubjectName] = useState("วิทยาศาสตร์และเทคโนโลยี");
  const [classroomName, setClassroomName] = useState("ประถมศึกษาปีที่ 5");

  // 🔗 เชื่อมกับระบบสแกนตรวจข้อสอบ (OMR)
  const [examId, setExamId] = useState<string>("");
  const [answerKey, setAnswerKey] = useState<number[]>([]);
  const [showQrOnSheet, setShowQrOnSheet] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  // โหลดชุดข้อสอบล่าสุดที่เชื่อมไว้
  useEffect(() => {
    const active = getActiveLinkedExam();
    if (active) {
      setExamId(active.examId);
      setQuestionCount(active.questionCount);
      setChoiceCount(active.choiceCount);
      setChoiceStyle(active.choiceStyle);
      setSchoolName(active.schoolName);
      setSubjectName(active.subjectName);
      setClassroomName(active.classroomName);
      setAnswerKey(active.answerKey);
    } else {
      setExamId(generateExamId());
    }
    setHydrated(true);
  }, []);

  // ปรับความยาวเฉลยให้ตรงกับจำนวนข้อ
  useEffect(() => {
    setAnswerKey((prev) => {
      if (prev.length === questionCount) return prev;
      return Array.from({ length: questionCount }, (_, i) =>
        prev[i] !== undefined && prev[i] < choiceCount ? prev[i] : -1
      );
    });
  }, [questionCount, choiceCount]);

  // บันทึกอัตโนมัติทุกครั้งที่แก้ไข
  useEffect(() => {
    if (!hydrated || !examId) return;
    saveLinkedExam({
      examId,
      title: `แบบทดสอบ${subjectName}`,
      subjectName,
      classroomName,
      schoolName,
      questionCount,
      choiceCount,
      choiceStyle,
      answerKey,
      updatedAt: new Date().toISOString(),
    });
  }, [hydrated, examId, subjectName, classroomName, schoolName, questionCount, choiceCount, choiceStyle, answerKey]);

  // สร้าง QR สำหรับฝังบนกระดาษ
  useEffect(() => {
    if (!examId) return;
    QRCode.toDataURL(buildExamQrText({ examId, questionCount, choiceCount, answerKey }), {
      margin: 0,
      width: 180,
      errorCorrectionLevel: "M",
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [examId, questionCount, choiceCount, answerKey]);

  const answeredKeyCount = answerKey.filter((a) => a >= 0).length;

  const [isExporting, setIsExporting] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const choices =
    choiceStyle === "thai"
      ? ["ก", "ข", "ค", "ง", "จ"].slice(0, choiceCount)
      : ["A", "B", "C", "D", "E"].slice(0, choiceCount);

  // Column calculations
  const columnsCount = questionCount <= 20 ? 1 : questionCount <= 40 ? 2 : 3;
  const questionsPerCol = Math.ceil(questionCount / columnsCount);

  // SVG dimensions: 700 x 1000
  const colWidth = 636 / columnsCount;
  const cellHeight = Math.min(28, 650 / questionsPerCol);

  const getSvgString = () => {
    if (!svgRef.current) return "";
    return new XMLSerializer().serializeToString(svgRef.current);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async (twoUp: boolean = false) => {
    if (!svgRef.current) return;
    setIsExporting(true);
    try {
      const svgElement = svgRef.current;
      const svgString = new XMLSerializer().serializeToString(svgElement);
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const URLObj = window.URL || window.webkitURL || window;
      const blobURL = URLObj.createObjectURL(svgBlob);

      const image = new Image();
      image.src = blobURL;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
      });

      const canvas = document.createElement("canvas");
      canvas.width = 1400;
      canvas.height = 2000;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

      const imgData = canvas.toDataURL("image/png");

      if (twoUp) {
        // Landscape A4 (297 x 210 mm)
        const pdf = new jsPDF({
          orientation: "landscape",
          unit: "mm",
          format: "a4",
        });

        // 2 sheets side by side with cut line
        const sheetWidth = 140;
        const sheetHeight = 200;
        pdf.addImage(imgData, "PNG", 5, 5, sheetWidth, sheetHeight);
        pdf.addImage(imgData, "PNG", 152, 5, sheetWidth, sheetHeight);

        // Center dashed cut line
        pdf.setDrawColor(180, 180, 180);
        pdf.setLineDashPattern([2, 2], 0);
        pdf.line(148.5, 5, 148.5, 205);

        pdf.save(`กระดาษคำตอบ_${questionCount}ข้อ_A4พิมพ์ประหยัด2ชุด.pdf`);
      } else {
        // Portrait A4 (210 x 297 mm)
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "a4",
        });
        pdf.addImage(imgData, "PNG", 5, 5, 200, 287);
        pdf.save(`กระดาษคำตอบ_${questionCount}ข้อ_1หน้า.pdf`);
      }
    } catch (err) {
      console.error(err);
      alert("สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-thai text-slate-800 pb-16">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 py-3 shadow-sm print:hidden">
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
                  <FileText className="w-4 h-4" />
                </span>
                <h1 className="text-base sm:text-lg font-black text-slate-900 leading-none">
                  Answer Sheet Studio
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  พิมพ์ประหยัด 2 ชุด/A4
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                สร้างกระดาษคำตอบมาตรฐาน พร้อมพิมพ์ 2 ชุดต่อใบประหยัดกระดาษ 50%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard/tools/exam-grading?exam=${examId}`}
              className="h-10 px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            >
              <ScanLine className="w-4 h-4" /> ไปสแกนตรวจชุดนี้
            </Link>
            <button
              type="button"
              onClick={handlePrint}
              className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            >
              <Printer className="w-4 h-4 text-slate-500" /> พิมพ์ทันที
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => handleDownloadPdf(true)}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-rose-200 active:scale-95 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {isExporting ? "กำลังส่งออก..." : "ดาวน์โหลด 2 ชุด/A4 (ประหยัด)"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Config Panel */}
        <div className="lg:col-span-5 space-y-5 print:hidden">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-rose-600" /> ตั้งค่าแบบทดสอบ
            </h2>

            {/* Question count */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                จำนวนข้อสอบ ({questionCount} ข้อ)
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {[10, 20, 30, 40, 50, 60].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setQuestionCount(num)}
                    className={`h-9 rounded-xl text-xs font-bold transition-all border ${
                      questionCount === num
                        ? "bg-rose-600 border-rose-600 text-white shadow-sm"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            {/* Choice count */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                จำนวนตัวเลือกต่อข้อ ({choiceCount} ตัวเลือก)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[3, 4, 5].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setChoiceCount(cnt)}
                    className={`h-9 rounded-xl text-xs font-bold transition-all border ${
                      choiceCount === cnt
                        ? "bg-rose-600 border-rose-600 text-white shadow-sm"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    {cnt} ตัวเลือก
                  </button>
                ))}
              </div>
            </div>

            {/* Choice style & Mark style */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ตัวอักษรช้อยส์</label>
                <div className="flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setChoiceStyle("thai")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      choiceStyle === "thai" ? "bg-white shadow text-rose-600" : "text-slate-600"
                    }`}
                  >
                    ก ข ค ง
                  </button>
                  <button
                    type="button"
                    onClick={() => setChoiceStyle("english")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      choiceStyle === "english" ? "bg-white shadow text-rose-600" : "text-slate-600"
                    }`}
                  >
                    A B C D
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">รูปแบบการตอบ</label>
                <div className="flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setMarkStyle("bubble")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      markStyle === "bubble" ? "bg-white shadow text-rose-600" : "text-slate-600"
                    }`}
                  >
                    ฝนวงกลม
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkStyle("cross")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      markStyle === "cross" ? "bg-white shadow text-rose-600" : "text-slate-600"
                    }`}
                  >
                    กากบาท ×
                  </button>
                </div>
              </div>
            </div>

            {/* Instructions switch */}
            <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={showInstructions}
                onChange={(e) => setShowInstructions(e.target.checked)}
                className="w-4 h-4 rounded text-rose-600 border-slate-300"
              />
              แสดงข้อความคำชี้แจงวิธีการฝน / กากบาท
            </label>
          </section>

          {/* Header Details */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-black text-slate-900">หัวกระดาษคำตอบ</h2>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">ชื่อโรงเรียน</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">วิชา</label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">ระดับชั้น</label>
                <input
                  type="text"
                  value={classroomName}
                  onChange={(e) => setClassroomName(e.target.value)}
                  className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>
          </section>

          {/* 🔗 Answer Key + Link to OMR Grading */}
          <section className="bg-white rounded-2xl border border-amber-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-600" /> เฉลย &amp; เชื่อมระบบสแกนตรวจ
              </h2>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                {examId || "..."}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              กำหนดเฉลยไว้ที่นี่ ระบบจะฝัง QR รหัสชุดข้อสอบบนกระดาษ (ไม่มีเฉลยใน QR) เมื่อสแกนตรวจ ระบบจะโหลดเฉลยชุดนี้ให้อัตโนมัติ
            </p>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={showQrOnSheet}
                onChange={(e) => setShowQrOnSheet(e.target.checked)}
                className="w-4 h-4 rounded text-amber-600 border-slate-300"
              />
              แสดง QR รหัสชุดข้อสอบบนกระดาษคำตอบ
            </label>

            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>
                กำหนดเฉลยแล้ว {answeredKeyCount}/{questionCount} ข้อ
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAnswerKey(Array.from({ length: questionCount }, () => Math.floor(Math.random() * choiceCount)))
                  }
                  className="text-amber-700 hover:underline"
                >
                  สุ่มเฉลยตัวอย่าง
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerKey(Array.from({ length: questionCount }, () => -1))}
                  className="text-slate-500 hover:underline"
                >
                  ล้าง
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto pr-1">
              {Array.from({ length: questionCount }, (_, qIdx) => (
                <div
                  key={qIdx}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2 py-1"
                >
                  <span className="w-6 text-[11px] font-black text-slate-700 text-right">{qIdx + 1}</span>
                  <div className="flex gap-1">
                    {choices.map((ch, chIdx) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() =>
                          setAnswerKey((prev) => {
                            const next = [...prev];
                            next[qIdx] = next[qIdx] === chIdx ? -1 : chIdx;
                            return next;
                          })
                        }
                        className={`h-6 w-6 rounded-full text-[10px] font-black border transition ${
                          answerKey[qIdx] === chIdx
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white border-slate-300 text-slate-500 hover:border-emerald-400"
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <Link
                href={`/dashboard/tools/exam-grading?exam=${examId}`}
                className="flex-1 h-10 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md hover:from-amber-600 hover:to-orange-600"
              >
                <ScanLine className="w-4 h-4" /> เปิดหน้าสแกนตรวจพร้อมเฉลยนี้
              </Link>
              <button
                type="button"
                title="สร้างชุดข้อสอบใหม่"
                onClick={() => {
                  if (!confirm("สร้างรหัสชุดข้อสอบใหม่? (ชุดเดิมยังถูกเก็บไว้)")) return;
                  setExamId(generateExamId());
                  setAnswerKey(Array.from({ length: questionCount }, () => -1));
                }}
                className="h-10 px-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </section>
        </div>

        {/* Right Live SVG Preview */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[560px] bg-white rounded-2xl shadow-xl border border-slate-200 p-4 sm:p-6 overflow-hidden">
            <svg
              ref={svgRef}
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 700 1000"
              width="700"
              height="1000"
              className="w-full h-auto bg-white select-none"
            >
              {/* 4 Optical Corner Alignment Markers */}
              <rect x="24" y="24" width="20" height="20" fill="#000000" />
              <rect x="656" y="24" width="20" height="20" fill="#000000" />
              <rect x="24" y="956" width="20" height="20" fill="#000000" />
              <rect x="656" y="956" width="20" height="20" fill="#000000" />

              {/* Title & Metadata */}
              <text x="54" y="60" fontSize="24" fontWeight="bold" fill="#0f172a">
                กระดาษคำตอบ (Answer Sheet)
              </text>
              <text x="54" y="84" fontSize="13" fill="#64748b">
                {questionCount} ข้อ · {choiceCount} ตัวเลือก ({choiceStyle === "thai" ? "ก ข ค ง" : "A B C D"})
              </text>

              {/* Score Box */}
              {showQrOnSheet && qrDataUrl && (
                <g>
                  <image href={qrDataUrl} x="452" y="28" width="76" height="76" />
                  <text x="490" y="114" fontSize="8" textAnchor="middle" fill="#64748b">
                    {examId}
                  </text>
                </g>
              )}
              <rect
                x="538"
                y="26"
                width="106"
                height="90"
                rx="8"
                fill="none"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <text x="591" y="52" fontSize="13" fontWeight="bold" textAnchor="middle" fill="#0f172a">
                คะแนนที่ได้
              </text>
              <line x1="550" x2="632" y1="88" y2="88" stroke="#cbd5e1" strokeDasharray="3 3" />
              <text x="591" y="104" fontSize="12" textAnchor="middle" fill="#64748b">
                เต็ม {questionCount}
              </text>

              {/* Header Info Lines */}
              <text x="54" y="132" fontSize="13" fill="#334155">
                โรงเรียน :
              </text>
              <text x="110" y="132" fontSize="13" fontWeight="bold" fill="#0f172a">
                {schoolName}
              </text>
              <line x1="110" x2="350" y1="136" y2="136" stroke="#cbd5e1" strokeDasharray="2 2" />

              <text x="370" y="132" fontSize="13" fill="#334155">
                วิชา :
              </text>
              <text x="405" y="132" fontSize="13" fontWeight="bold" fill="#0f172a">
                {subjectName}
              </text>
              <line x1="405" x2="520" y1="136" y2="136" stroke="#cbd5e1" strokeDasharray="2 2" />

              <text x="54" y="162" fontSize="13" fill="#334155">
                ชื่อ-สกุล : ............................................................................
              </text>
              <text x="370" y="162" fontSize="13" fill="#334155">
                ชั้น : {classroomName}
              </text>
              <text x="540" y="162" fontSize="13" fill="#334155">
                เลขที่ : .............
              </text>

              {/* Instructions */}
              {showInstructions && (
                <text x="54" y="196" fontSize="12.5" fill="#475569">
                  <tspan fontWeight="bold" fill="#0f172a">
                    คำชี้แจง :{" "}
                  </tspan>
                  {markStyle === "bubble"
                    ? "ใช้ดินสอ 2B หรือปากกาฝนวงกลมให้เต็มเพียง 1 ตัวเลือกในแต่ละข้อ"
                    : "ทำเครื่องหมายกากบาท (×) ลงในช่องตัวเลือกที่ถูกต้องเพียงข้อเดียว"}
                </text>
              )}

              {/* Divider Line */}
              <line x1="50" x2="650" y1="212" y2="212" stroke="#94a3b8" strokeWidth="1" />

              {/* Questions Columns Grid */}
              {Array.from({ length: columnsCount }).map((_, cIdx) => {
                const startQ = cIdx * questionsPerCol + 1;
                const endQ = Math.min(questionCount, (cIdx + 1) * questionsPerCol);
                const colX = 54 + cIdx * (colWidth + 12);
                const colY = 240;

                return (
                  <g key={cIdx}>
                    {/* Column Header */}
                    <rect
                      x={colX}
                      y={colY - 24}
                      width={colWidth - 10}
                      height="24"
                      fill="#f1f5f9"
                      stroke="#cbd5e1"
                      strokeWidth="0.8"
                    />
                    <text
                      x={colX + 16}
                      y={colY - 8}
                      fontSize="12"
                      fontWeight="bold"
                      textAnchor="middle"
                      fill="#334155"
                    >
                      ข้อ
                    </text>
                    {choices.map((ch, chIdx) => (
                      <text
                        key={ch}
                        x={colX + 46 + chIdx * 28}
                        y={colY - 8}
                        fontSize="12"
                        fontWeight="bold"
                        textAnchor="middle"
                        fill="#334155"
                      >
                        {ch}
                      </text>
                    ))}

                    {/* Question Rows */}
                    {Array.from({ length: endQ - startQ + 1 }).map((__, rIdx) => {
                      const qNum = startQ + rIdx;
                      const rowY = colY + rIdx * cellHeight;

                      return (
                        <g key={qNum}>
                          {/* Row background striping */}
                          {rIdx % 2 === 1 && (
                            <rect
                              x={colX}
                              y={rowY}
                              width={colWidth - 10}
                              height={cellHeight}
                              fill="#f8fafc"
                            />
                          )}

                          {/* Question Number */}
                          <text
                            x={colX + 16}
                            y={rowY + cellHeight / 2 + 4}
                            fontSize="12"
                            fontWeight="bold"
                            textAnchor="middle"
                            fill="#0f172a"
                          >
                            {qNum}
                          </text>

                          {/* Choices */}
                          {choices.map((_, chIdx) => {
                            const bubbleX = colX + 46 + chIdx * 28;
                            const bubbleY = rowY + cellHeight / 2;

                            return markStyle === "bubble" ? (
                              <circle
                                key={chIdx}
                                cx={bubbleX}
                                cy={bubbleY}
                                r="8"
                                fill="#ffffff"
                                stroke="#475569"
                                strokeWidth="1"
                              />
                            ) : (
                              <rect
                                key={chIdx}
                                x={bubbleX - 9}
                                y={bubbleY - 9}
                                width="18"
                                height="18"
                                fill="#ffffff"
                                stroke="#cbd5e1"
                                strokeWidth="0.8"
                              />
                            );
                          })}
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* Bottom footer text */}
              <text x="350" y="976" fontSize="10" textAnchor="middle" fill="#64748b">
                Class+ · ออกแบบและสร้างด้วยระบบ Answer Sheet Studio (พิมพ์ด้วยกระดาษ A4)
              </text>
            </svg>
          </div>
        </div>
      </main>
    </div>
  );
}
