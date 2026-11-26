"use client";

import React, { useState, useMemo } from "react";
import {
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Upload,
  FileText,
  Copy,
  Download,
  Plus,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import type { LiveQuizQuestion, LiveQuizChoice } from "@/lib/live-quiz-store";
import { ARENA_CHOICE_PRESETS, ARENA_TRUE_FALSE_PRESETS } from "@/lib/live-quiz-store";
import { sound } from "@/lib/sound";

interface QuickQuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (questions: LiveQuizQuestion[], mode: "append" | "replace") => void;
  currentQuestionCount: number;
}

// Normalize answer string to A, B, C, or D
function normalizeAnswerKey(ans: string): "A" | "B" | "C" | "D" {
  const trimmed = ans.trim().toUpperCase();
  if (trimmed === "A" || trimmed === "1" || trimmed === "ก" || trimmed.includes("ถูก") || trimmed.includes("TRUE")) {
    return "A";
  }
  if (trimmed === "B" || trimmed === "2" || trimmed === "ข" || trimmed.includes("ผิด") || trimmed.includes("FALSE")) {
    return "B";
  }
  if (trimmed === "C" || trimmed === "3" || trimmed === "ค") {
    return "C";
  }
  if (trimmed === "D" || trimmed === "4" || trimmed === "ง") {
    return "D";
  }
  return "A";
}

// Robust Multi-format Parser for Excel TSV, CSV, or Text
export function parseRawQuestions(text: string): {
  valid: LiveQuizQuestion[];
  errors: string[];
} {
  const trimmed = text.trim();
  if (!trimmed) return { valid: [], errors: [] };

  const validQuestions: LiveQuizQuestion[] = [];
  const errors: string[] = [];

  // Check if format is structured paragraph text e.g. "1. คำถาม \n ก. ... \n ข. ..."
  const hasParagraphFormat = /(^|\n)\s*(?:\d+[\.\)]|ข้อ\s*\d+)/i.test(trimmed) && /(^|\n)\s*[ก-งA-Da-d][\.\)]/.test(trimmed);

  if (hasParagraphFormat) {
    // Split by question delimiter
    const blocks = trimmed.split(/(?=(?:^|\n)\s*(?:\d+[\.\)]|ข้อ\s*\d+))/).filter((b) => b.trim());

    blocks.forEach((block, bIdx) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length < 3) return;

      // First line is question title
      const titleLine = lines[0].replace(/^(?:\d+[\.\)]|ข้อ\s*\d+[\.\:\s]*)/i, "").trim();
      const choices: { key: "A" | "B" | "C" | "D"; text: string }[] = [];
      let answerKey: "A" | "B" | "C" | "D" = "A";
      let explanation = "";

      lines.slice(1).forEach((line) => {
        const choiceMatch = line.match(/^([ก-งA-Da-d1-4])[\.\)\:\s]+(.+)$/);
        if (choiceMatch) {
          const k = normalizeAnswerKey(choiceMatch[1]);
          choices.push({ key: k, text: choiceMatch[2].trim() });
          return;
        }

        const ansMatch = line.match(/^(?:เฉลย|คำตอบ|เฉลยคำตอบ|Ans|Answer)[\s\:\=\-]+(.+)$/i);
        if (ansMatch) {
          answerKey = normalizeAnswerKey(ansMatch[1]);
          return;
        }

        const expMatch = line.match(/^(?:คำอธิบาย|เหตุผล|Explanation|Note)[\s\:\=\-]+(.+)$/i);
        if (expMatch) {
          explanation = expMatch[1].trim();
        }
      });

      if (choices.length >= 2) {
        // Ensure keys A, B, C, D in order with presets
        const mappedChoices: LiveQuizChoice[] = choices.slice(0, 4).map((c, idx) => {
          const preset = ARENA_CHOICE_PRESETS[idx % ARENA_CHOICE_PRESETS.length];
          return {
            ...preset,
            key: preset.key,
            text: c.text,
          };
        });

        validQuestions.push({
          id: `imp-${Date.now()}-${bIdx + 1}`,
          title: titleLine || `คำถามข้อที่ ${bIdx + 1}`,
          category: "ทั่วไป",
          timeLimit: 20,
          points: 1000,
          options: mappedChoices,
          correctKey: answerKey,
          explanation: explanation || "คำตอบที่ถูกต้องตามหลักสูตร",
        });
      } else {
        errors.push(`ข้อที่ ${bIdx + 1}: ตรวจพบตัวเลือกน้อยกว่า 2 ข้อ`);
      }
    });

    return { valid: validQuestions, errors };
  }

  // Otherwise parse line by line (TSV or CSV)
  const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);

  lines.forEach((line, idx) => {
    // Skip header row if present
    if (idx === 0 && (line.includes("คำถาม") || line.includes("Question") || line.includes("ข้อสอบ"))) {
      return;
    }

    // Determine delimiter: tab or comma
    const delimiter = line.includes("\t") ? "\t" : ",";
    const cols = line.split(delimiter).map((c) => c.trim().replace(/^["']|["']$/g, ""));

    if (cols.length >= 3) {
      const qTitle = cols[0];
      const rawOptions = [cols[1] || "", cols[2] || ""];
      if (cols[3]) rawOptions.push(cols[3]);
      if (cols[4]) rawOptions.push(cols[4]);

      const choices: LiveQuizChoice[] = rawOptions.map((text, cIdx) => {
        const preset = ARENA_CHOICE_PRESETS[cIdx % ARENA_CHOICE_PRESETS.length];
        return {
          ...preset,
          key: preset.key,
          text,
        };
      });

      const ansCol = cols[5] || cols[cols.length - 1] || "A";
      const expCol = cols[6] || "";

      const answerKey = normalizeAnswerKey(ansCol);

      validQuestions.push({
        id: `imp-${Date.now()}-${idx + 1}`,
        title: qTitle || `คำถามข้อที่ ${idx + 1}`,
        category: "ทั่วไป",
        timeLimit: 20,
        points: 1000,
        options: choices,
        correctKey: answerKey,
        explanation: expCol || "คำตอบที่ถูกต้องตามหลักสูตร",
      });
    } else {
      errors.push(`บรรทัดที่ ${idx + 1}: ข้อมูลไม่ครบตามคอลัมน์มาตรฐาน (คำถาม, ตัวเลือก 1, 2, 3, 4, เฉลย)`);
    }
  });

  return { valid: validQuestions, errors };
}

// Sample templates for teachers
const SAMPLE_EXCEL_TSV = `คำถาม\tตัวเลือก 1\tตัวเลือก 2\tตัวเลือก 3\tตัวเลือก 4\tเฉลย\tคำอธิบาย
ไตทำหน้าที่หลักอะไรในร่างกายมนุษย์?\tผลิตฮอร์โมนอินซูลิน\tกรองของเสียออกจากกระแสเลือด\tแลกเปลี่ยนก๊าซออกซิเจน\tย่อยสารอาหารประเภทไขมัน\tB\tไตทำหน้าที่กรองของเสียและขับถ่ายออกมาเป็นปัสสาวะ
ดาวเคราะห์ดวงใดอยู่ใกล้ดวงอาทิตย์ที่สุด?\tดาวพุธ\tดาวศุกร์\tดาวอังคาร\tดาวพฤหัสบดี\tA\tดาวพุธเป็นดาวเคราะห์ลำดับแรกในระบบสุริยะ
กระบวนการสังเคราะห์ด้วยแสงของพืชเกิดขึ้นที่ใด?\tไมโทคอนเดรีย\tไรโบโซม\tคลอโรพลาสต์\tผนังเซลล์\tC\tคลอโรพลาสต์มีคลอโรฟิลล์ที่ใช้ดักจับพลังงานแสง
น้ำบริสุทธิ์มีค่า pH อยู่ที่ระดับใด?\t3\t7\t10\t14\tB\tน้ำบริสุทธิ์มีสมบัติเป็นกลาง มีค่า pH เท่ากับ 7`;

const SAMPLE_TEXT_FORMAT = `1. ข้อใดจัดเป็นสารอาหารที่ให้พลังงานหลักแก่ร่างกาย?
ก. วิตามินซี
ข. คาร์โบไฮเดรต
ค. แคลเซียม
ง. น้ำเปล่า
เฉลย: ข
คำอธิบาย: คาร์โบไฮเดรตและไขมันเป็นแหล่งพลังงานหลักของเซลล์

2. เสียงเดินทางได้เร็วที่สุดในตัวกลางสถานะใด?
ก. ของแข็ง
ข. ของเหลว
ค. แก๊ส
ง. สุญญากาศ
เฉลย: ก
คำอธิบาย: อนุภาคของแข็งเรียงชิดติดกันที่สุด ทำให้คลื่นเสียงส่งผ่านพลังงานได้เร็วที่สุด`;

export function QuickQuestionImportModal({
  isOpen,
  onClose,
  onImport,
  currentQuestionCount,
}: QuickQuestionImportModalProps) {
  const [inputText, setInputText] = useState("");
  const [importMode, setImportMode] = useState<"append" | "replace">("append");

  const parsed = useMemo(() => {
    return parseRawQuestions(inputText);
  }, [inputText]);

  if (!isOpen) return null;

  const handleApplySample = (sample: string) => {
    setInputText(sample);
    sound?.playPop();
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      "\uFEFF" +
      "คำถาม,ตัวเลือก 1,ตัวเลือก 2,ตัวเลือก 3,ตัวเลือก 4,เฉลย (A/B/C/D),คำอธิบาย\n" +
      "1 + 1 เท่ากับเท่าใด?,1,2,3,4,B,1 บวก 1 ได้ 2\n" +
      "ดาวเคราะห์สีน้ำเงินคือดาวดวงใด?,ดาวพุธ,ดาวอังคาร,โลก,ดาวเสาร์,C,โลกมองจากอวกาศเห็นเป็นสีน้ำเงินจากมหาสมุทร\n";

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "classplus-quiz-template.csv";
    a.click();
    URL.revokeObjectURL(url);
    sound?.playWin();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setInputText(content);
        sound?.playPop();
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (parsed.valid.length === 0) return;
    onImport(parsed.valid, importMode);
    sound?.playWin();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md select-none overflow-y-auto animate-fade-in">
      <div className="relative w-full max-w-3xl rounded-3xl bg-slate-900 border border-slate-700 p-5 sm:p-6 shadow-2xl text-white space-y-4 my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 grid place-items-center text-emerald-400 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                <span>นำเข้าข้อสอบด่วน (Excel / CSV / ข้อความ)</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300">
                  ไม่ต้องใช้ AI
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                คัดลอกจากตาราง Excel มาวาง หรือลากไฟล์ CSV เพื่อเพิ่มคำถามเข้าสู่ Arena ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800 text-slate-400 hover:text-white grid place-items-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Helper Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-800/60 border border-slate-700/80 text-xs shrink-0">
          <div className="flex items-center gap-1.5 text-slate-300 font-bold">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>ลองกดตัวอย่างข้อสอบ:</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleApplySample(SAMPLE_EXCEL_TSV)}
              className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 font-bold text-white transition active:scale-95"
            >
              📊 ตัวอย่างตาราง Excel (4 ข้อ)
            </button>
            <button
              type="button"
              onClick={() => handleApplySample(SAMPLE_TEXT_FORMAT)}
              className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 font-bold text-white transition active:scale-95"
            >
              📝 ตัวอย่างแบบ ก. ข. ค. ง. (2 ข้อ)
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 font-bold text-emerald-300 transition flex items-center gap-1 active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ดาวน์โหลดไฟล์ .CSV ตัวอย่าง</span>
            </button>
          </div>
        </div>

        {/* Text Input / Drag Drop Area */}
        <div className="space-y-1.5 flex-1 min-h-[160px] flex flex-col">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <label htmlFor="import-textarea">
              วางข้อความจาก Excel (คัดลอกทั้งแถวแล้วกด Ctrl+V ที่นี่) หรือพิมพ์ข้อสอบ:
            </label>
            <label className="text-xs font-bold text-emerald-400 hover:underline cursor-pointer flex items-center gap-1">
              <Upload className="w-3.5 h-3.5" />
              <span>เลือกไฟล์ CSV / TXT จากเครื่อง</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            id="import-textarea"
            rows={7}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="วางข้อมูลตารางจาก Excel หรือ Google Sheets ที่นี่..."
            className="w-full flex-1 p-3.5 rounded-2xl bg-black/50 border border-slate-700 text-white font-mono text-xs focus:outline-hidden focus:border-emerald-400 transition resize-none custom-scrollbar"
          />
        </div>

        {/* Live Parsed Preview */}
        <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar p-3 rounded-2xl bg-black/40 border border-slate-800">
          <div className="flex items-center justify-between text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="text-slate-300">ผลการแปลงข้อมูล:</span>
              {parsed.valid.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-black">
                  ✓ ตรวจพบ {parsed.valid.length} ข้อพร้อมนำเข้า
                </span>
              ) : (
                <span className="text-slate-500">ยังไม่มีข้อสอบที่ตรวจพบ</span>
              )}
            </div>
            {parsed.errors.length > 0 && (
              <span className="text-amber-400 text-[11px] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>ข้าม {parsed.errors.length} แถวที่รูปแบบไม่ครบ</span>
              </span>
            )}
          </div>

          {parsed.valid.length > 0 && (
            <div className="space-y-2">
              {parsed.valid.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 text-xs flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-300">
                      ข้อ {idx + 1}: {q.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 font-bold text-[10px]">
                      เฉลย: {q.correctKey}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[11px]">
                    {q.options.map((opt) => (
                      <div
                        key={opt.key}
                        className={`px-2 py-1 rounded-lg border truncate ${
                          opt.key === q.correctKey
                            ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300 font-bold"
                            : "bg-slate-900/60 border-slate-700 text-slate-300"
                        }`}
                      >
                        {opt.key}. {opt.text}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Import Mode & Actions Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
          {/* Mode Selector */}
          <div className="flex items-center gap-3 text-xs font-bold text-slate-300">
            <span>นำเข้าแบบ:</span>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="import-mode"
                checked={importMode === "append"}
                onChange={() => setImportMode("append")}
                className="accent-emerald-500 cursor-pointer"
              />
              <span>เพิ่มต่อท้ายเดิม (+{parsed.valid.length} ข้อ)</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-slate-400 hover:text-white">
              <input
                type="radio"
                name="import-mode"
                checked={importMode === "replace"}
                onChange={() => setImportMode("replace")}
                className="accent-rose-500 cursor-pointer"
              />
              <span>แทนที่ข้อเดิมทั้งหมด</span>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={parsed.valid.length === 0}
              onClick={handleConfirmImport}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed font-black text-xs text-white shadow-lg transition active:scale-95 cursor-pointer flex items-center gap-1.5"
            >
              <span>ยืนยันนำเข้า ({parsed.valid.length} ข้อ)</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
