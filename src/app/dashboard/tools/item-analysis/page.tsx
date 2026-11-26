// 📌 หน้าที่: เครื่องมือวิเคราะห์ข้อสอบหาค่าความยากง่าย (p) และค่าอำนาจจำแนก (r)
// ตามเกณฑ์วัดผลและประเมินผลทางการศึกษามาตรฐาน สำหรับจัดทำคลังข้อสอบและแนบรายงาน วPA สไตล์ Warm Gamified
"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  Printer,
  Sparkles,
  Award,
  HelpCircle,
  FileSpreadsheet,
  RefreshCw,
  Camera,
  X,
  Lightbulb,
} from "lucide-react";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { exportItemAnalysisExcel, analyzeExamResults } from "@/lib/item-analysis-engine";
import { sound } from "@/lib/sound";
import { BarChart3 } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

interface ItemAnalysisRow {
  id: number;
  itemNo: number;
  questionText: string;
  highGroupCorrect: number; // RH: จำนวนคนตอบถูกในกลุ่มสูง
  lowGroupCorrect: number;  // RL: จำนวนคนตอบถูกในกลุ่มต่ำ
}

interface StoredExamBatch {
  examTitle: string;
  questionCount: number;
  choiceCount: number;
  passingScore: number;
  answerKey: number[];
  students: Array<{
    id: string;
    number: number;
    name: string;
    answers: number[];
    totalScore: number;
  }>;
  timestamp: number;
}

export default function ItemAnalysisPage() {
  const { profile } = useTeacherProfile();
  const [examTitle, setExamTitle] = useState("แบบทดสอบวัดผลสัมฤทธิ์ปลายภาคเรียนที่ 1");
  const [groupSize, setGroupSize] = useState<number>(10); // N: จำนวนคนในกลุ่มสูง/ต่ำ
  const [totalStudents, setTotalStudents] = useState<number>(36);
  const [storedExamBatch, setStoredExamBatch] = useState<StoredExamBatch | null>(null);
  const [activeStudentsBatch, setActiveStudentsBatch] = useState<StoredExamBatch["students"] | null>(null);
  const [selectedItemForAiHelp, setSelectedItemForAiHelp] = useState<any | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const [items, setItems] = useState<ItemAnalysisRow[]>([
    { id: 1, itemNo: 1, questionText: "มาตราตัวสะกดที่ตรงรูปและไม่ตรงรูป", highGroupCorrect: 9, lowGroupCorrect: 3 },
    { id: 2, itemNo: 2, questionText: "การสังเกตคำเป็นคำตายในประโยค", highGroupCorrect: 8, lowGroupCorrect: 4 },
    { id: 3, itemNo: 3, questionText: "การใช้สระลดรูปและเปลี่ยนรูป", highGroupCorrect: 10, lowGroupCorrect: 8 },
    { id: 4, itemNo: 4, questionText: "การวิเคราะห์โครงสร้างคำควบกล้ำ", highGroupCorrect: 7, lowGroupCorrect: 1 },
    { id: 5, itemNo: 5, questionText: "การแต่งประโยคความซ้อนเพื่อการสื่อสาร", highGroupCorrect: 4, lowGroupCorrect: 3 },
    { id: 6, itemNo: 6, questionText: "การจำแนกสำนวน สุภาษิต คำพังเพย", highGroupCorrect: 9, lowGroupCorrect: 2 },
  ]);

  const handleApplyStoredBatch = (batch: StoredExamBatch) => {
    sound.playWin();
    setExamTitle(batch.examTitle);
    setTotalStudents(batch.students.length);

    const calculatedN = Math.max(1, Math.round(batch.students.length * (batch.students.length >= 20 ? 0.27 : 0.5)));
    setGroupSize(calculatedN);
    setActiveStudentsBatch(batch.students);

    // คำนวณผลจริงจาก Item Analysis Engine
    const analysis = analyzeExamResults(batch.students, batch.answerKey);
    const newItems: ItemAnalysisRow[] = analysis.items.map((it) => {
      const choiceLabel = ["ก", "ข", "ค", "ง", "จ"][batch.answerKey[it.itemNo - 1]] || "-";
      return {
        id: it.itemNo,
        itemNo: it.itemNo,
        questionText: `ข้อสอบข้อที่ ${it.itemNo} (เฉลยข้อ ${choiceLabel})`,
        highGroupCorrect: it.highCorrect,
        lowGroupCorrect: it.lowCorrect,
      };
    });

    setItems(newItems);
    setImportNotice(`🎉 นำเข้าผลสอบ ${batch.students.length} คน (${batch.questionCount} ข้อ) จากระบบตรวจ OMR เรียบร้อยแล้ว`);
    setTimeout(() => setImportNotice(null), 4000);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const manualRaw = localStorage.getItem("classplus_item_analysis_manual_v1");
      if (manualRaw) {
        const saved = JSON.parse(manualRaw);
        if (saved.examTitle) setExamTitle(saved.examTitle);
        if (saved.totalStudents) setTotalStudents(saved.totalStudents);
        if (saved.groupSize) setGroupSize(saved.groupSize);
        if (Array.isArray(saved.items) && saved.items.length > 0) setItems(saved.items);
      }

      const raw = localStorage.getItem("teacher_hub_active_item_analysis_v1");
      if (raw) {
        const batch: StoredExamBatch = JSON.parse(raw);
        setStoredExamBatch(batch);

        const params = new URLSearchParams(window.location.search);
        if (params.get("source") === "exam-grading") {
          handleApplyStoredBatch(batch);
        }
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        "classplus_item_analysis_manual_v1",
        JSON.stringify({
          examTitle,
          totalStudents,
          groupSize,
          items,
        })
      );
    } catch {
      /* ignore */
    }
  }, [examTitle, totalStudents, groupSize, items]);

  // คำนวณค่าความยากง่าย (p) = (RH + RL) / (2 * N)
  const calculateDifficulty = (rh: number, rl: number, n: number) => {
    if (n <= 0) return 0;
    return Number(((rh + rl) / (2 * n)).toFixed(2));
  };

  // คำนวณค่าอำนาจจำแนก (r) = (RH - RL) / N
  const calculateDiscrimination = (rh: number, rl: number, n: number) => {
    if (n <= 0) return 0;
    return Number(((rh - rl) / n).toFixed(2));
  };

  // แปลผลคุณภาพข้อสอบ
  const interpretItemQuality = (p: number, r: number) => {
    // แปลความยากง่าย
    let pLabel = "พอเหมาะ";
    let pColor = "text-emerald-700 bg-emerald-50";
    if (p < 0.20) {
      pLabel = "ยากมาก";
      pColor = "text-rose-700 bg-rose-50";
    } else if (p > 0.80) {
      pLabel = "ง่ายเกินไป";
      pColor = "text-amber-700 bg-amber-50";
    }

    // แปลอำนาจจำแนก
    let rLabel = "จำแนกดีมาก";
    let rColor = "text-emerald-700 bg-emerald-50";
    if (r < 0.20) {
      rLabel = "จำแนกไม่ได้";
      rColor = "text-rose-700 bg-rose-50";
    } else if (r < 0.30) {
      rLabel = "พอใช้ได้";
      rColor = "text-blue-700 bg-blue-50";
    } else if (r < 0.40) {
      rLabel = "จำแนกได้ดี";
      rColor = "text-teal-700 bg-teal-50";
    }

    // สรุปการคัดเลือก
    let verdict = "คัดเลือกเก็บไว้";
    let verdictType: "accepted" | "revise" | "discard" = "accepted";
    let verdictColor = "text-emerald-800 bg-emerald-100 border-emerald-300";
    let aiRecommendation = "ข้อสอบข้อนี้มีคุณภาพดีเยี่ยม (p และ r อยู่ในเกณฑ์มาตรฐานสากล) สามารถนำเข้าคลังข้อสอบมาตรฐานเพื่อใช้วัดผลได้อย่างมั่นใจ";

    if (r < 0.20) {
      verdict = "ควรตัดทิ้ง";
      verdictType = "discard";
      verdictColor = "text-rose-800 bg-rose-100 border-rose-300";
      aiRecommendation = "ค่าอำนาจจำแนกต่ำมากหรือติดลบ (r < 0.20) แปลว่าเด็กกลุ่มสูงตอบผิดพอๆ กับหรือมากกว่าเด็กกลุ่มต่ำ เป็นไปได้สูงว่าเฉลยผิด หรือข้อสอบมีจุดกำกวมจนเด็กเก่งคิดซับซ้อนเกินไป ควรตรวจทานเฉลยก่อน หากเฉลยถูกแล้วควรตัดข้อนี้ทิ้ง";
    } else if (p < 0.20) {
      verdict = "ควรปรับปรุง";
      verdictType = "revise";
      verdictColor = "text-amber-800 bg-amber-100 border-amber-300";
      aiRecommendation = "ข้อสอบยากเกินไป (p < 0.20) มีเด็กตอบถูกน้อยมาก โจทย์อาจซับซ้อนเกินระดับชั้น หรือตัวลวงยากเกินไป ควรลดความซับซ้อนของตัวเลือกให้สอดคล้องกับตัวชี้วัด";
    } else if (p > 0.80) {
      verdict = "ควรปรับปรุง";
      verdictType = "revise";
      verdictColor = "text-amber-800 bg-amber-100 border-amber-300";
      aiRecommendation = "ข้อสอบง่ายเกินไป (p > 0.80) เด็กเกือบทั้งห้องตอบถูก ตัวลวง (Distractors) อาจไม่น่าเชื่อถือ หรือไม่สมเหตุสมผลจนเด็กตัดชอยส์ได้ทันที ควรปรับตัวลวงให้แนบเนียนขึ้น";
    } else if (r < 0.30) {
      verdict = "ควรปรับปรุง";
      verdictType = "revise";
      verdictColor = "text-amber-800 bg-amber-100 border-amber-300";
      aiRecommendation = "อำนาจจำแนกอยู่ในระดับพอใช้ได้ (0.20 ≤ r < 0.30) ควรปรับปรุงตัวลวงให้ดึงดูดเด็กกลุ่มต่ำมากขึ้นเพื่อยกระดับค่าอำนาจจำแนกให้เกิน 0.30";
    }

    return { pLabel, pColor, rLabel, rColor, verdict, verdictType, verdictColor, aiRecommendation };
  };

  const handleAddItem = () => {
    const nextNo = items.length > 0 ? Math.max(...items.map((i) => i.itemNo)) + 1 : 1;
    const nextId = items.length > 0 ? Math.max(...items.map((i) => i.id)) + 1 : 1;
    setItems((prev) => [
      ...prev,
      {
        id: nextId,
        itemNo: nextNo,
        questionText: `ประเด็นข้อสอบข้อที่ ${nextNo}`,
        highGroupCorrect: Math.min(8, groupSize),
        lowGroupCorrect: Math.min(3, groupSize),
      },
    ]);
  };

  const handleDeleteItem = (id: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleUpdateItem = (id: number, field: keyof ItemAnalysisRow, value: any) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  // สรุปสถิติ
  const analysedItems = items.map((it) => {
    const p = calculateDifficulty(it.highGroupCorrect, it.lowGroupCorrect, groupSize);
    const r = calculateDiscrimination(it.highGroupCorrect, it.lowGroupCorrect, groupSize);
    const interp = interpretItemQuality(p, r);
    return { ...it, p, r, interp };
  });

  const acceptedCount = analysedItems.filter((i) => i.interp.verdictType === "accepted").length;
  const reviseCount = analysedItems.filter((i) => i.interp.verdictType === "revise").length;
  const discardCount = analysedItems.filter((i) => i.interp.verdictType === "discard").length;

  // คำนวณ KR-20 และความเชื่อมั่นของแบบทดสอบ
  const kr20Metric = useMemo(() => {
    const totalItems = items.length;
    if (totalItems <= 1 || totalStudents <= 1 || groupSize <= 0) {
      return { score: 0, label: "ข้อมูลไม่เพียงพอ", badge: "พอใช้", color: "text-slate-600 bg-slate-50 border-slate-200" };
    }

    let sumPq = 0;
    items.forEach((it) => {
      const p = calculateDifficulty(it.highGroupCorrect, it.lowGroupCorrect, groupSize);
      sumPq += p * (1 - p);
    });

    let variance = 0;
    let meanScore = 0;
    if (activeStudentsBatch && activeStudentsBatch.length > 1) {
      const scores = activeStudentsBatch.map((s) => s.totalScore);
      meanScore = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2));
      const varianceNum = scores.reduce((acc, s) => acc + Math.pow(s - meanScore, 2), 0);
      variance = Number((varianceNum / (scores.length - 1)).toFixed(2));
    } else {
      variance = Number(Math.max(1, totalItems * 0.22).toFixed(2));
      meanScore = Number((totalItems * 0.65).toFixed(2));
    }

    const factor = totalItems / (totalItems - 1);
    const bracket = 1 - (sumPq / Math.max(0.1, variance));
    const rawKr20 = Math.max(0, Math.min(0.99, factor * bracket));
    const score = Number(rawKr20.toFixed(2));

    let label = "ความเชื่อมั่นต่ำ (ควรปรับปรุง)";
    let badge = "ควรปรับปรุง";
    let color = "text-rose-700 bg-rose-50 border-rose-200";

    if (score >= 0.8) {
      label = "ความเชื่อมั่นสูงมาก (มาตรฐาน วPA ยอดเยี่ยม)";
      badge = "ยอดเยี่ยม";
      color = "text-emerald-700 bg-emerald-50 border-emerald-200";
    } else if (score >= 0.7) {
      label = "ความเชื่อมั่นสูง (ใช้เป็นเกณฑ์วัดผลได้ดี)";
      badge = "ดี";
      color = "text-teal-700 bg-teal-50 border-teal-200";
    } else if (score >= 0.5) {
      label = "ความเชื่อมั่นปานกลาง (พอใช้ได้)";
      badge = "พอใช้";
      color = "text-amber-700 bg-amber-50 border-amber-200";
    }

    return { score, label, badge, color, variance, meanScore };
  }, [items, totalStudents, groupSize, activeStudentsBatch]);

  const handleExportExcel = async () => {
    try {
      sound.playPop();
      let exportStudents = activeStudentsBatch;
      const exportKey = storedExamBatch?.answerKey || items.map(() => 0);

      if (!exportStudents || exportStudents.length === 0) {
        exportStudents = Array.from({ length: totalStudents }, (_, idx) => {
          const isHigh = idx < groupSize;
          const isLow = idx >= totalStudents - groupSize;
          const lowOffset = idx - (totalStudents - groupSize);
          const answers = items.map((it) => {
            if (isHigh) return idx < it.highGroupCorrect ? 0 : 1;
            if (isLow) return lowOffset < it.lowGroupCorrect ? 0 : 1;
            const midThreshold = Math.round((it.highGroupCorrect + it.lowGroupCorrect) / 2);
            return (idx - groupSize) < midThreshold ? 0 : 1;
          });
          const totalScore = answers.filter((a) => a === 0).length;
          return {
            id: `stu-${idx + 1}`,
            number: idx + 1,
            name: `นักเรียนเลขที่ ${idx + 1}`,
            answers,
            totalScore,
          };
        });
      }

      const analysis = analyzeExamResults(exportStudents, exportKey.slice(0, items.length));
      // Override item statistics with exact on-screen values entered by the teacher
      analysis.items = analysis.items.map((itemStat, idx) => {
        const row = analysedItems[idx];
        if (!row) return itemStat;
        return {
          ...itemStat,
          highCorrect: row.highGroupCorrect,
          lowCorrect: row.lowGroupCorrect,
          difficultyP: row.p,
          discriminationR: row.r,
          difficultyLabel: row.interp.pLabel as any,
          discriminationLabel: row.interp.rLabel as any,
        };
      });

      await exportItemAnalysisExcel({
        schoolName: profile.schoolName || "โรงเรียนสังกัดสถานศึกษาขั้นพื้นฐาน",
        subjectName: "การวัดผลและประเมินผลทางการศึกษา",
        roomName: "ชั้นประถมศึกษา",
        examTitle,
        teacherName: profile.displayName || "คุณครูผู้สอน",
        analysis,
        students: exportStudents,
        answerKey: exportKey.slice(0, items.length),
      });
      sound.playWin();
    } catch (err) {
      console.error(err);
      alert("ไม่สามารถสร้างไฟล์ Excel ได้");
    }
  };

  return (
    <div className="min-h-screen bg-mesh-teacher p-4 pt-16 sm:p-6 lg:p-10 lg:pt-8 text-slate-800">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Navigation Breadcrumb */}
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-soft transition btn-3d cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>ส่งออก Excel ทางการ (วPA)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-500 px-4 py-2 text-xs font-black text-white shadow-soft transition hover:bg-amber-600 btn-3d cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>พิมพ์รายงาน</span>
            </button>
          </div>
        </div>

        {/* Hero Header */}
        <header className="relative overflow-hidden rounded-[2.5rem] border border-amber-200/80 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 p-6 sm:p-8 text-white shadow-soft-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-black backdrop-blur-md">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>งานวัดและประเมินผลทางการศึกษามาตรฐาน</span>
                </span>
                <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-black text-white backdrop-blur-md">
                  ครู{profile.displayName}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-balance">
                โปรแกรมวิเคราะห์ข้อสอบ (Item Analysis: p, r)
              </h1>
              <p className="text-xs sm:text-sm font-medium text-amber-50 leading-relaxed text-pretty">
                คำนวณค่าความยากง่าย (p) และค่าอำนาจจำแนก (r) ตามเทคนิคกลุ่มสูง-กลุ่มต่ำ 27%
                เพื่อคัดเลือกข้อสอบที่มีคุณภาพมาตรฐานเข้าสู่คลังข้อสอบและแนบรายงาน วPA
              </p>
            </div>

            <div className="relative flex flex-col items-center bg-white/20 px-5 pt-3 pb-2 rounded-3xl backdrop-blur-md border border-white/30 self-start md:self-auto shadow-inner">
              <ThemeIcon icon={BarChart3} tone="peach" size="md" className="absolute -right-2 -top-2" />
              <GenderAwareTeacherImg
                pose={4}
                alt={`ครู${profile.displayName}`}
                className="h-24 w-auto object-contain drop-shadow-lg"
              />
              <span className="mt-1 text-[11px] font-black text-amber-100">
                สถิติมาตรฐาน วPA
              </span>
            </div>
          </div>
        </header>

        {/* Banner แจ้งเตือนพบผลสอบจาก OMR Scanner */}
        {storedExamBatch && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-3xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-amber-500/10 border-2 border-indigo-300 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white grid place-items-center text-lg font-black shadow-sm">
                📷
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  พบผลสอบจริงจากระบบตรวจข้อสอบ (OMR): {storedExamBatch.examTitle}
                </h4>
                <p className="text-[11px] font-semibold text-slate-500">
                  นักเรียน {storedExamBatch.students.length} คน • ข้อสอบ {storedExamBatch.questionCount} ข้อ • ตรวจบันทึกล่าสุด
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleApplyStoredBatch(storedExamBatch)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm transition active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>นำเข้าและวิเคราะห์ผลจริงทันที</span>
              </button>
            </div>
          </div>
        )}

        {importNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-black text-center animate-fadeIn shadow-xs">
            {importNotice}
          </div>
        )}

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-3xl border border-amber-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-slate-400">ข้อสอบทั้งหมด</span>
            <div className="mt-1 text-2xl font-black text-slate-900 font-mono tabular-nums">{items.length} ข้อ</div>
            <span className="text-[11px] font-semibold text-slate-500">ในชุดทดสอบนี้</span>
          </div>

          <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-emerald-600">คัดเลือกเก็บไว้</span>
            <div className="mt-1 text-2xl font-black text-emerald-700 font-mono tabular-nums">{acceptedCount} ข้อ</div>
            <span className="text-[11px] font-semibold text-emerald-600 font-mono tabular-nums">
              {((acceptedCount / Math.max(1, items.length)) * 100).toFixed(0)}% คุณภาพดีเยี่ยม
            </span>
          </div>

          <div className="rounded-3xl border border-amber-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-amber-600">ควรปรับปรุง</span>
            <div className="mt-1 text-2xl font-black text-amber-700 font-mono tabular-nums">{reviseCount} ข้อ</div>
            <span className="text-[11px] font-semibold text-amber-600">ปรับตัวลวงหรือโจทย์</span>
          </div>

          <div className="rounded-3xl border border-rose-200/80 bg-white p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-rose-600">ควรตัดทิ้ง</span>
            <div className="mt-1 text-2xl font-black text-rose-700 font-mono tabular-nums">{discardCount} ข้อ</div>
            <span className="text-[11px] font-semibold text-rose-600">อำนาจจำแนกไม่ผ่าน</span>
          </div>

          <div className="col-span-2 lg:col-span-1 rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/90 to-purple-50/90 p-5 shadow-soft-sm">
            <span className="text-[11px] font-black text-indigo-700 flex items-center justify-between">
              <span>ความเชื่อมั่น KR-20</span>
              <span className="rounded-full bg-indigo-600 px-1.5 py-0.2 text-[9px] text-white font-bold">วPA</span>
            </span>
            <div className="mt-1 text-2xl font-black text-indigo-950 font-mono tabular-nums">
              {kr20Metric.score.toFixed(2)}
            </div>
            <span className={`inline-block mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-black border ${kr20Metric.color}`}>
              {kr20Metric.badge}
            </span>
          </div>
        </div>

        {/* Settings Box */}
        <div className="rounded-3xl border border-amber-200/80 bg-white p-6 shadow-soft-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-black text-slate-700 mb-1">
                ชื่อชุดข้อสอบ / รายวิชา:
              </label>
              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">
                จำนวนคนในแต่ละกลุ่ม (N สูง = ต่ำ):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={groupSize}
                  onChange={(e) => setGroupSize(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-black text-slate-800 font-mono tabular-nums focus:border-amber-400 focus:outline-none"
                />
                <span className="text-xs font-bold text-slate-500 shrink-0">คน</span>
              </div>
            </div>
          </div>

          {/* Quick Guide */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500 bg-amber-50/60 p-3.5 rounded-2xl border border-amber-100">
            <span className="font-bold text-amber-900">เกณฑ์การพิจารณา:</span>
            <span>• ความยากง่าย (p): <b className="font-mono tabular-nums text-slate-800">0.20 - 0.80</b></span>
            <span>• อำนาจจำแนก (r): <b className="font-mono tabular-nums text-slate-800">≥ 0.20</b></span>
            <span>• สูตรกลุ่ม 27%: กลุ่มสูง <b className="font-mono tabular-nums text-slate-800">{groupSize}</b> คน และกลุ่มต่ำ <b className="font-mono tabular-nums text-slate-800">{groupSize}</b> คน</span>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-3xl border border-amber-200/80 bg-white shadow-soft-sm">
          <div className="p-4 sm:p-6 border-b border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-black text-slate-900">
                ตารางบันทึกการวิเคราะห์ข้อสอบรายข้อ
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
                  <th className="p-3.5 font-black w-14 text-center">ข้อที่</th>
                  <th className="p-3.5 font-black min-w-[200px]">ประเด็นเนื้อหาข้อสอบ</th>
                  <th className="p-3.5 font-black text-center w-28">กลุ่มสูงถูก (RH)</th>
                  <th className="p-3.5 font-black text-center w-28">กลุ่มต่ำถูก (RL)</th>
                  <th className="p-3.5 font-black text-center w-24">ความยาก (p)</th>
                  <th className="p-3.5 font-black text-center w-24">จำแนก (r)</th>
                  <th className="p-3.5 font-black text-center w-36">ผลการแปลและการนำไปใช้</th>
                  <th className="p-3.5 font-black text-center w-14">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analysedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-amber-50/30 transition">
                    <td className="p-3.5 text-center font-black text-slate-600">
                      <input
                        type="number"
                        value={item.itemNo}
                        onChange={(e) => handleUpdateItem(item.id, "itemNo", Number(e.target.value))}
                        className="w-12 text-center font-mono font-black text-xs rounded border border-transparent hover:border-slate-300 focus:border-amber-400 tabular-nums"
                      />
                    </td>
                    <td className="p-3.5">
                      <input
                        type="text"
                        value={item.questionText}
                        onChange={(e) => handleUpdateItem(item.id, "questionText", e.target.value)}
                        className="w-full rounded border border-transparent hover:border-slate-300 focus:border-amber-400 px-2 py-1 font-bold text-slate-800"
                      />
                    </td>
                    <td className="p-3.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={groupSize}
                        value={item.highGroupCorrect}
                        onChange={(e) =>
                          handleUpdateItem(item.id, "highGroupCorrect", Math.min(groupSize, Math.max(0, Number(e.target.value))))
                        }
                        className="w-16 text-center rounded-xl border border-slate-200 px-2 py-1.5 font-mono font-black text-xs text-emerald-800 bg-emerald-50/50 tabular-nums"
                      />
                    </td>
                    <td className="p-3.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={groupSize}
                        value={item.lowGroupCorrect}
                        onChange={(e) =>
                          handleUpdateItem(item.id, "lowGroupCorrect", Math.min(groupSize, Math.max(0, Number(e.target.value))))
                        }
                        className="w-16 text-center rounded-xl border border-slate-200 px-2 py-1.5 font-mono font-black text-xs text-rose-800 bg-rose-50/50 tabular-nums"
                      />
                    </td>

                    {/* p value */}
                    <td className="p-3.5 text-center">
                      <div className="font-mono font-black text-sm text-slate-800 tabular-nums">{item.p.toFixed(2)}</div>
                      <span className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-black ${item.interp.pColor}`}>
                        {item.interp.pLabel}
                      </span>
                    </td>

                    {/* r value */}
                    <td className="p-3.5 text-center">
                      <div className="font-mono font-black text-sm text-slate-800 tabular-nums">{item.r.toFixed(2)}</div>
                      <span className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-black ${item.interp.rColor}`}>
                        {item.interp.rLabel}
                      </span>
                    </td>

                    {/* Final Verdict */}
                    <td className="p-3.5 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-black ${item.interp.verdictColor}`}>
                          {item.interp.verdictType === "accepted" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                          ) : item.interp.verdictType === "revise" ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-700" />
                          )}
                          <span>{item.interp.verdict}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            sound.playPop();
                            setSelectedItemForAiHelp(item);
                          }}
                          className="text-[10px] font-black text-indigo-600 hover:text-indigo-800 underline flex items-center gap-0.5 cursor-pointer mt-0.5"
                        >
                          <Lightbulb className="w-3 h-3 text-amber-500" />
                          <span>ดูวิธีแก้ด้วย AI</span>
                        </button>
                      </div>
                    </td>

                    <td className="p-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                        aria-label="ลบข้อสอบ"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ─── AI ITEM IMPROVEMENT RECOMMENDATION MODAL ─── */}
        {selectedItemForAiHelp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
            <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4 animate-scaleUp">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-200 grid place-items-center text-lg">
                    💡
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      แนวทางปรับปรุงข้อสอบข้อที่ {selectedItemForAiHelp.itemNo}
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      ตามทฤษฎีการวัดและประเมินผลทางการศึกษามาตรฐาน
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItemForAiHelp(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 grid place-items-center text-slate-500 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-around">
                  <div className="text-center">
                    <span className="text-slate-400 font-bold text-[10px]">ความยาก (p)</span>
                    <div className="text-base font-black font-mono text-slate-800">{selectedItemForAiHelp.p.toFixed(2)}</div>
                    <span className="text-[10px] font-bold text-slate-600">{selectedItemForAiHelp.interp.pLabel}</span>
                  </div>
                  <div className="h-8 w-px bg-slate-200" />
                  <div className="text-center">
                    <span className="text-slate-400 font-bold text-[10px]">อำนาจจำแนก (r)</span>
                    <div className="text-base font-black font-mono text-slate-800">{selectedItemForAiHelp.r.toFixed(2)}</div>
                    <span className="text-[10px] font-bold text-slate-600">{selectedItemForAiHelp.interp.rLabel}</span>
                  </div>
                  <div className="h-8 w-px bg-slate-200" />
                  <div className="text-center">
                    <span className="text-slate-400 font-bold text-[10px]">ผลการประเมิน</span>
                    <div className="text-base font-black text-slate-800">{selectedItemForAiHelp.interp.verdict}</div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                  <h5 className="font-black text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>คำแนะนำเฉพาะข้อจาก AI:</span>
                  </h5>
                  <p className="text-indigo-900 leading-relaxed font-medium">
                    {selectedItemForAiHelp.interp.aiRecommendation}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-1.5">
                  <h5 className="font-black text-amber-950">📋 เทคนิคการเขียนตัวเลือกให้มีคุณภาพ:</h5>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 text-[11px] font-medium">
                    <li>ความยาวของทุกตัวเลือกควรใกล้เคียงกัน ไม่ให้ตัวถูกยาวเด่นกว่าตัวอื่น</li>
                    <li>ตัวลวงควรมาจากข้อผิดพลาดหรือความเข้าใจผิดที่พบบ่อยของนักเรียน</li>
                    <li>หลีกเลี่ยงการใช้คำว่า &quot;ถูกทุกข้อ&quot; หรือ &quot;ผิดทุกข้อ&quot;</li>
                  </ul>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedItemForAiHelp(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black text-xs transition cursor-pointer shadow"
                >
                  เข้าใจแล้ว
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
