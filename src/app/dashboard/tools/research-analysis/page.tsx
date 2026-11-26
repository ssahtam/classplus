"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  ArrowLeft,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  BookOpen,
  Plus,
  Trash2,
  RefreshCw,
  Sparkles,
  Award,
  Layers,
  ChevronRight,
  ChevronLeft,
  Info,
  HelpCircle,
  TrendingUp,
  BarChart3,
  Users,
  Check,
  X,
  Upload,
  RotateCcw,
  ClipboardPaste,
} from "lucide-react";
import {
  calculateIOC,
  calculateMCAnalysis,
  calculateSubjectiveAnalysis,
  calculateSurveyAnalysis,
  THAI_CHOICE_LABELS,
  IocItemInput,
  MCStudentResponse,
  SubjectiveStudentScore,
  SurveyRespondent,
} from "@/lib/edurtap-engine";
import {
  exportIOCExcel,
  exportIOCWord,
  exportMCExcel,
  exportMCWord,
  exportSubjectiveExcel,
  exportSubjectiveWord,
  exportSurveyExcel,
  exportSurveyWord,
  exportResearchAppendixPDF,
} from "@/lib/edurtap-export";

// ─── SAMPLE DATASETS FOR 1-CLICK DEMO ───
const SAMPLE_IOC_ITEMS: IocItemInput[] = [
  { itemNo: 1, questionText: "ข้อใดเป็นคำที่มีมาตราตัวสะกดแม่กนทั้งหมด", objective: "จำแนกคำในมาตราแม่กน", ratings: [1, 1, 1] },
  { itemNo: 2, questionText: "คำในข้อใดไม่เข้าพวกตามหมวดหมู่คำนาม", objective: "ระบุประเภทของคำนาม", ratings: [1, 1, 0] },
  { itemNo: 3, questionText: "ประโยคใดแสดงเจตนาปฏิเสธชัดเจนที่สุด", objective: "วิเคราะห์เจตนาของประโยค", ratings: [1, 1, 1] },
  { itemNo: 4, questionText: "ข้อใดกล่าวถึงโครงสร้างประโยคความรวมไม่ถูกต้อง", objective: "อธิบายโครงสร้างประโยคความรวม", ratings: [0, -1, 0] },
  { itemNo: 5, questionText: "สำนวนใดมีความหมายสอดคล้องกับความพยายามอยู่ที่ไหนความสำเร็จอยู่ที่นั่น", objective: "เปรียบเทียบสำนวนไทย", ratings: [1, 1, 1] },
];

const SAMPLE_MC_KEY = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1]; // ก ข ค ง ก ข ค ง ก ข
const SAMPLE_MC_RESPONSES: MCStudentResponse[] = [
  // High Scorers
  { studentId: "S01", studentName: "ด.ช. กิตติพงศ์", answers: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1] },
  { studentId: "S02", studentName: "ด.ญ. ชลิตา", answers: [0, 1, 2, 3, 0, 1, 2, 3, 0, 0] },
  { studentId: "S03", studentName: "ด.ช. ณภัทร", answers: [0, 1, 2, 3, 0, 1, 2, 3, 1, 1] },
  { studentId: "S04", studentName: "ด.ญ. ธนพร", answers: [0, 1, 2, 3, 0, 1, 2, 2, 0, 1] },
  { studentId: "S05", studentName: "ด.ช. ธีรเดช", answers: [0, 1, 2, 3, 0, 1, 1, 3, 0, 1] },
  { studentId: "S06", studentName: "ด.ญ. นภัสสร", answers: [0, 1, 2, 3, 0, 0, 2, 3, 0, 1] },
  { studentId: "S07", studentName: "ด.ช. ปวริศ", answers: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1] },
  { studentId: "S08", studentName: "ด.ญ. พิมพ์มาดา", answers: [0, 1, 2, 1, 0, 1, 2, 3, 0, 1] },
  // Mid Scorers
  { studentId: "S09", studentName: "ด.ช. ภัทรพล", answers: [0, 1, 2, 0, 0, 1, 2, 1, 0, 1] },
  { studentId: "S10", studentName: "ด.ญ. รมิตา", answers: [0, 1, 3, 3, 0, 1, 0, 3, 0, 2] },
  { studentId: "S11", studentName: "ด.ช. วรเมธ", answers: [0, 0, 2, 3, 0, 2, 2, 3, 3, 1] },
  { studentId: "S12", studentName: "ด.ญ. ศศิธร", answers: [1, 1, 2, 3, 1, 1, 2, 0, 0, 1] },
  { studentId: "S13", studentName: "ด.ช. เศรษฐพงศ์", answers: [0, 1, 2, 2, 0, 1, 3, 3, 1, 0] },
  { studentId: "S14", studentName: "ด.ญ. อัจฉรา", answers: [0, 2, 2, 3, 0, 3, 2, 1, 0, 1] },
  { studentId: "S15", studentName: "ด.ช. กฤษณะ", answers: [2, 1, 2, 3, 0, 1, 1, 3, 0, 2] },
  // Low Scorers
  { studentId: "S16", studentName: "ด.ช. จิรายุ", answers: [0, 3, 1, 2, 0, 2, 3, 1, 0, 2] },
  { studentId: "S17", studentName: "ด.ญ. ชวัลลักษณ์", answers: [1, 2, 3, 0, 1, 2, 3, 0, 1, 2] },
  { studentId: "S18", studentName: "ด.ช. ณัฐวุฒิ", answers: [2, 0, 1, 3, 2, 0, 1, 2, 3, 0] },
  { studentId: "S19", studentName: "ด.ญ. ปรียาภรณ์", answers: [3, 1, 0, 2, 3, 1, 0, 1, 2, 3] },
  { studentId: "S20", studentName: "ด.ช. สหรัฐ", answers: [1, 0, 3, 1, 2, 3, 0, 2, 1, 0] },
];

const SAMPLE_ESSAY_MAX = [10, 10, 10, 10];
const SAMPLE_ESSAY_RESPONSES: SubjectiveStudentScore[] = [
  { studentId: "E01", studentName: "ด.ช. กิตติพงศ์", scores: [10, 9, 8, 9] },
  { studentId: "E02", studentName: "ด.ญ. ชลิตา", scores: [9, 9, 8, 8] },
  { studentId: "E03", studentName: "ด.ช. ณภัทร", scores: [9, 8, 8, 9] },
  { studentId: "E04", studentName: "ด.ญ. ธนพร", scores: [8, 8, 7, 8] },
  { studentId: "E05", studentName: "ด.ช. ธีรเดช", scores: [8, 7, 8, 7] },
  { studentId: "E06", studentName: "ด.ญ. นภัสสร", scores: [7, 8, 7, 7] },
  { studentId: "E07", studentName: "ด.ช. ปวริศ", scores: [7, 7, 6, 7] },
  { studentId: "E08", studentName: "ด.ญ. พิมพ์มาดา", scores: [6, 7, 7, 6] },
  { studentId: "E09", studentName: "ด.ช. ภัทรพล", scores: [6, 6, 5, 6] },
  { studentId: "E10", studentName: "ด.ญ. รมิตา", scores: [5, 6, 6, 5] },
  { studentId: "E11", studentName: "ด.ช. วรเมธ", scores: [5, 5, 5, 5] },
  { studentId: "E12", studentName: "ด.ญ. ศศิธร", scores: [4, 5, 5, 4] },
  { studentId: "E13", studentName: "ด.ช. เศรษฐพงศ์", scores: [4, 4, 4, 4] },
  { studentId: "E14", studentName: "ด.ญ. อัจฉรา", scores: [3, 4, 3, 4] },
  { studentId: "E15", studentName: "ด.ช. กฤษณะ", scores: [3, 3, 3, 3] },
  { studentId: "E16", studentName: "ด.ช. จิรายุ", scores: [2, 3, 2, 3] },
  { studentId: "E17", studentName: "ด.ญ. ชวัลลักษณ์", scores: [2, 2, 2, 2] },
  { studentId: "E18", studentName: "ด.ช. ณัฐวุฒิ", scores: [1, 2, 1, 2] },
];

const SAMPLE_SURVEY_QUESTIONS = [
  "ข้อที่ 1: บรรยากาศในการจัดการเรียนรู้มีความอบอุ่นและเป็นกันเอง",
  "ข้อที่ 2: ครูผู้สอนใช้สื่อและเกมส่งเสริมความเข้าใจในบทเรียน",
  "ข้อที่ 3: นักเรียนมีส่วนร่วมในการทำกิจกรรมกลุ่มอย่างกระตือรือร้น",
  "ข้อที่ 4: ครูอธิบายเนื้อหาและขั้นตอนการปฏิบัติงานได้ชัดเจน",
  "ข้อที่ 5: สื่อเทคโนโลยีและแอปพลิเคชันใช้งานง่ายและน่าสนใจ",
  "ข้อที่ 6: นักเรียนสามารถซักถามและแลกเปลี่ยนความคิดเห็นได้อย่างอิสระ",
  "ข้อที่ 7: การประเมินผลสะท้อนความรู้ความสามารถตามสภาพจริง",
  "ข้อที่ 8: กิจกรรมท้าทายความคิดและส่งเสริมการคิดวิเคราะห์",
];

const SAMPLE_SURVEY_RESPONSES: SurveyRespondent[] = [
  { respondentId: "R01", ratings: [5, 5, 4, 5, 5, 4, 5, 4] },
  { respondentId: "R02", ratings: [5, 4, 5, 5, 4, 5, 4, 5] },
  { respondentId: "R03", ratings: [4, 5, 4, 4, 5, 4, 5, 4] },
  { respondentId: "R04", ratings: [4, 4, 4, 5, 4, 4, 4, 5] },
  { respondentId: "R05", ratings: [5, 5, 5, 4, 5, 5, 4, 4] },
  { respondentId: "R06", ratings: [4, 3, 4, 4, 4, 3, 4, 4] },
  { respondentId: "R07", ratings: [3, 4, 3, 4, 3, 4, 3, 4] },
  { respondentId: "R08", ratings: [4, 4, 3, 3, 4, 4, 4, 3] },
  { respondentId: "R09", ratings: [3, 3, 4, 3, 3, 4, 3, 3] },
  { respondentId: "R10", ratings: [3, 3, 3, 3, 3, 3, 3, 3] },
  { respondentId: "R11", ratings: [2, 3, 3, 2, 3, 3, 2, 3] },
  { respondentId: "R12", ratings: [2, 2, 3, 3, 2, 2, 3, 2] },
  { respondentId: "R13", ratings: [1, 2, 2, 2, 2, 3, 2, 1] },
  { respondentId: "R14", ratings: [2, 1, 2, 2, 1, 2, 2, 2] },
  { respondentId: "R15", ratings: [1, 2, 1, 1, 2, 1, 1, 2] },
];

export default function EduRtapSuitePage() {
  const [activeTab, setActiveTab] = useState<"01" | "02" | "03" | "04" | "05">("02");
  const [evaluatorName, setEvaluatorName] = useState("คุณครู/ผู้วิจัย");
  const [isExporting, setIsExporting] = useState(false);

  // ─── MODULE 01: IOC STATE & STEPPER ───
  const [iocStep, setIocStep] = useState<number>(1);
  const [iocTitle, setIocTitle] = useState("แบบประเมินความสอดคล้องของข้อสอบกับจุดประสงค์การเรียนรู้ (IOC)");
  const [iocItemCount, setIocItemCount] = useState<number>(5);
  const [iocExpertCount, setIocExpertCount] = useState<number>(3);
  const [iocItems, setIocItems] = useState<IocItemInput[]>(SAMPLE_IOC_ITEMS);
  const [iocPasteText, setIocPasteText] = useState("");
  const [showIocPasteBox, setShowIocPasteBox] = useState(false);
  const iocFileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── MODULE 02: MC (PARANAI) STATE & 5-STEP WIZARD ───
  const [mcStep, setMcStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [mcTitle, setMcTitle] = useState("แบบทดสอบวัดผลสัมฤทธิ์ทางการเรียน กลุ่มสาระการเรียนรู้คณิตศาสตร์");
  const [mcQuestionCount, setMcQuestionCount] = useState<number>(10);
  const [mcChoiceCount, setMcChoiceCount] = useState<number>(4);
  const [mcStudentCount, setMcStudentCount] = useState<number>(20);
  const [mcGroupRatio, setMcGroupRatio] = useState<number>(0.27);
  const [mcCutOffScore, setMcCutOffScore] = useState<number>(6);
  const [mcScoringMode, setMcScoringMode] = useState<"choice" | "binary">("choice");
  const [mcAnalysisMode, setMcAnalysisMode] = useState<"norm" | "criterion">("norm");
  const [mcKey, setMcKey] = useState<number[]>(SAMPLE_MC_KEY);
  const [mcResponses, setMcResponses] = useState<MCStudentResponse[]>(SAMPLE_MC_RESPONSES);
  const [selectedExamItems, setSelectedExamItems] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [mcPasteText, setMcPasteText] = useState("");
  const [showMcPasteBox, setShowMcPasteBox] = useState(false);
  const excelFileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── MODULE 03: ESSAY STATE & STEPPER ───
  const [essayStep, setEssayStep] = useState<number>(1);
  const [essayTitle, setEssayTitle] = useState("แบบทดสอบอัตนัยวัดทักษะการคิดวิเคราะห์เชิงลึก");
  const [essayQuestionCount, setEssayQuestionCount] = useState<number>(4);
  const [essayStudentCount, setEssayStudentCount] = useState<number>(18);
  const [essayGroupRatio, setEssayGroupRatio] = useState<number>(0.27);
  const [essayMaxScores, setEssayMaxScores] = useState<number[]>(SAMPLE_ESSAY_MAX);
  const [essayResponses, setEssayResponses] = useState<SubjectiveStudentScore[]>(SAMPLE_ESSAY_RESPONSES);
  const [selectedEssayItems, setSelectedEssayItems] = useState<number[]>([1, 2, 3, 4]);
  const [essayPasteText, setEssayPasteText] = useState("");
  const [showEssayPasteBox, setShowEssayPasteBox] = useState(false);
  const essayFileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── MODULE 04: SURVEY STATE & STEPPER ───
  const [surveyStep, setSurveyStep] = useState<number>(1);
  const [surveyTitle, setSurveyTitle] = useState("แบบสอบถามความพึงพอใจและเจตคติต่อการจัดกิจกรรมการเรียนรู้");
  const [surveyQuestionCount, setSurveyQuestionCount] = useState<number>(8);
  const [surveyRespondentCount, setSurveyRespondentCount] = useState<number>(15);
  const [surveyScalePoints, setSurveyScalePoints] = useState<number>(5);
  const [surveyQuestions, setSurveyQuestions] = useState<string[]>(SAMPLE_SURVEY_QUESTIONS);
  const [surveyResponses, setSurveyResponses] = useState<SurveyRespondent[]>(SAMPLE_SURVEY_RESPONSES);
  const [selectedSurveyItems, setSelectedSurveyItems] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8]);
  const [surveyPasteText, setSurveyPasteText] = useState("");
  const [showSurveyPasteBox, setShowSurveyPasteBox] = useState(false);
  const surveyFileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── CALCULATED RESULTS ───
  const iocSummary = useMemo(() => {
    return calculateIOC(iocTitle, iocItems, iocExpertCount);
  }, [iocTitle, iocItems, iocExpertCount]);

  const mcSummary = useMemo(() => {
    return calculateMCAnalysis({
      title: mcTitle,
      answerKey: mcKey,
      responses: mcResponses,
      choiceCount: mcChoiceCount,
      groupRatio: mcGroupRatio,
      cutOffScore: mcCutOffScore,
      scoringMode: mcScoringMode,
      selectedQuestions: selectedExamItems,
    });
  }, [mcTitle, mcKey, mcResponses, mcChoiceCount, mcGroupRatio, mcCutOffScore, mcScoringMode, selectedExamItems]);

  const essaySummary = useMemo(() => {
    return calculateSubjectiveAnalysis({
      title: essayTitle,
      maxScores: essayMaxScores,
      responses: essayResponses,
      groupRatio: essayGroupRatio,
      selectedQuestions: selectedEssayItems,
    });
  }, [essayTitle, essayMaxScores, essayResponses, essayGroupRatio, selectedEssayItems]);

  const surveySummary = useMemo(() => {
    return calculateSurveyAnalysis({
      title: surveyTitle,
      questionTexts: surveyQuestions,
      responses: surveyResponses,
      scalePoints: surveyScalePoints,
      selectedQuestions: selectedSurveyItems,
    });
  }, [surveyTitle, surveyQuestions, surveyResponses, surveyScalePoints, selectedSurveyItems]);

  // ─── EXCEL COPY-PASTE & IMPORT/EXPORT HANDLERS FOR ALL 4 MODULES ───
  const handleApplyIocPaste = (rawText: string) => {
    const lines = rawText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(/\t|,/).map((c) => c.trim()))
      .filter((r) => r.length > 0 && r.some((c) => c !== ""));
    if (lines.length === 0) return;

    const maxCols = Math.max(...lines.map((r) => r.length));
    // Detect if first column is question text or rating
    const firstCellNum = Number(lines[0][0]);
    const hasTextCol = isNaN(firstCellNum) || Math.abs(firstCellNum) > 1;
    const expCount = Math.max(1, hasTextCol ? maxCols - 1 : maxCols);

    const parsedItems: IocItemInput[] = lines.map((row, idx) => {
      const qText = hasTextCol ? row[0] || `ข้อที่ ${idx + 1}` : `ข้อที่ ${idx + 1}`;
      const ratingCells = hasTextCol ? row.slice(1) : row;
      const ratings = Array.from({ length: expCount }, (_, eIdx) => {
        const v = Number(ratingCells[eIdx]);
        if (v >= 1) return 1;
        if (v <= -1) return -1;
        return 0;
      });
      return {
        itemNo: idx + 1,
        questionText: qText,
        objective: "วัดตามจุดประสงค์เชิงพฤติกรรม",
        ratings,
      };
    });

    setIocExpertCount(expCount);
    setIocItemCount(parsedItems.length);
    setIocItems(parsedItems);
    setShowIocPasteBox(false);
    setIocPasteText("");
  };

  const handleImportIocExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (!data || data.length < 2) return;
        const rows = data.slice(1).filter((r) => r && r.length > 0);
        const expCount = Math.max(1, (data[0]?.length || 4) - 2);
        const imported: IocItemInput[] = rows.map((r, idx) => ({
          itemNo: idx + 1,
          questionText: String(r[1] || `ข้อที่ ${idx + 1}`),
          objective: "วัดตามจุดประสงค์เชิงพฤติกรรม",
          ratings: Array.from({ length: expCount }, (_, eIdx) => {
            const v = Number(r[2 + eIdx]);
            if (v >= 1) return 1;
            if (v <= -1) return -1;
            return 0;
          }),
        }));
        if (imported.length > 0) {
          setIocExpertCount(expCount);
          setIocItemCount(imported.length);
          setIocItems(imported);
        }
      } catch (err) {
        console.error(err);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  const handleApplyMcPaste = (rawText: string) => {
    const lines = rawText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(/\t|,/).map((c) => c.trim()))
      .filter((r) => r.length > 0 && r.some((c) => c !== ""));
    if (lines.length === 0) return;

    // Detect if first column is student name or answer/score
    const firstCell = lines[0][0];
    const isFirstColName =
      isNaN(Number(firstCell)) && !THAI_CHOICE_LABELS.includes(firstCell);
    const qCount = Math.max(
      1,
      Math.max(...lines.map((r) => (isFirstColName ? r.length - 1 : r.length)))
    );

    // Auto-detect if pasted values are binary 0/1
    const allAnswerCells = lines.flatMap((r) => (isFirstColName ? r.slice(1) : r));
    const isBinaryData = allAnswerCells.every((c) => c === "0" || c === "1" || c === "");

    const newStudents: MCStudentResponse[] = lines.map((row, sIdx) => {
      const sName = isFirstColName ? row[0] || `คนที่ ${sIdx + 1}` : `คนที่ ${sIdx + 1}`;
      const cells = isFirstColName ? row.slice(1) : row;
      const answers = Array.from({ length: qCount }, (_, qIdx) => {
        const raw = (cells[qIdx] ?? "").trim().toUpperCase();
        if (isBinaryData || mcScoringMode === "binary") {
          return Number(raw) === 1 ? 1 : 0;
        }
        const thaiIdx = THAI_CHOICE_LABELS.indexOf(raw);
        if (thaiIdx !== -1) return thaiIdx;
        if (raw === "A") return 0;
        if (raw === "B") return 1;
        if (raw === "C") return 2;
        if (raw === "D") return 3;
        const nVal = parseInt(raw, 10);
        return !isNaN(nVal) && nVal >= 1 ? nVal - 1 : 0;
      });
      return {
        studentId: `S${String(sIdx + 1).padStart(2, "0")}`,
        studentName: sName,
        answers,
      };
    });

    if (isBinaryData) {
      setMcScoringMode("binary");
    }
    setMcQuestionCount(qCount);
    setMcStudentCount(newStudents.length);
    setMcKey((prev) => Array.from({ length: qCount }, (_, i) => prev[i] ?? 0));
    setMcResponses(newStudents);
    setSelectedExamItems(Array.from({ length: qCount }, (_, i) => i + 1));
    setShowMcPasteBox(false);
    setMcPasteText("");
  };

  const handleApplyEssayPaste = (rawText: string) => {
    const lines = rawText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(/\t|,/).map((c) => c.trim()))
      .filter((r) => r.length > 0 && r.some((c) => c !== ""));
    if (lines.length === 0) return;

    const isFirstColName = isNaN(Number(lines[0][0]));
    const qCount = Math.max(
      1,
      Math.max(...lines.map((r) => (isFirstColName ? r.length - 1 : r.length)))
    );

    const newStudents: SubjectiveStudentScore[] = lines.map((row, sIdx) => {
      const sName = isFirstColName ? row[0] || `คนที่ ${sIdx + 1}` : `คนที่ ${sIdx + 1}`;
      const cells = isFirstColName ? row.slice(1) : row;
      const scores = Array.from({ length: qCount }, (_, qIdx) => {
        const val = parseFloat(cells[qIdx] ?? "0");
        return isNaN(val) ? 0 : Math.max(0, val);
      });
      return {
        studentId: `E${String(sIdx + 1).padStart(2, "0")}`,
        studentName: sName,
        scores,
      };
    });

    setEssayQuestionCount(qCount);
    setEssayStudentCount(newStudents.length);
    setEssayMaxScores((prev) => Array.from({ length: qCount }, (_, i) => prev[i] ?? 10));
    setEssayResponses(newStudents);
    setSelectedEssayItems(Array.from({ length: qCount }, (_, i) => i + 1));
    setShowEssayPasteBox(false);
    setEssayPasteText("");
  };

  const handleImportEssayExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (!data || data.length < 2) return;
        // Check if row 1 is Max Score row
        const hasMaxRow = String(data[1]?.[1] || "").includes("เต็ม");
        const qCount = Math.max(1, (data[0]?.length || 3) - 2);
        if (hasMaxRow) {
          const maxRow = data[1].slice(2, 2 + qCount).map((c) => Number(c) || 10);
          setEssayMaxScores(maxRow);
        } else {
          setEssayMaxScores(Array.from({ length: qCount }, () => 10));
        }
        const startIdx = hasMaxRow ? 2 : 1;
        const students: SubjectiveStudentScore[] = data.slice(startIdx).filter((r) => r && r.length > 0).map((r, idx) => ({
          studentId: `E${String(idx + 1).padStart(2, "0")}`,
          studentName: String(r[1] || `คนที่ ${idx + 1}`),
          scores: Array.from({ length: qCount }, (_, qIdx) => Number(r[2 + qIdx]) || 0),
        }));
        if (students.length > 0) {
          setEssayQuestionCount(qCount);
          setEssayStudentCount(students.length);
          setEssayResponses(students);
          setSelectedEssayItems(Array.from({ length: qCount }, (_, i) => i + 1));
        }
      } catch (err) {
        console.error(err);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  const handleApplySurveyPaste = (rawText: string) => {
    const lines = rawText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(/\t|,/).map((c) => c.trim()))
      .filter((r) => r.length > 0 && r.some((c) => c !== ""));
    if (lines.length === 0) return;

    const isFirstColName = isNaN(Number(lines[0][0]));
    const qCount = Math.max(
      1,
      Math.max(...lines.map((r) => (isFirstColName ? r.length - 1 : r.length)))
    );

    const newRespondents: SurveyRespondent[] = lines.map((row, rIdx) => {
      const rName = isFirstColName ? row[0] || `ผู้ตอบที่ ${rIdx + 1}` : `ผู้ตอบที่ ${rIdx + 1}`;
      const cells = isFirstColName ? row.slice(1) : row;
      const ratings = Array.from({ length: qCount }, (_, qIdx) => {
        const val = parseInt(cells[qIdx] ?? "3", 10);
        return isNaN(val) ? 3 : Math.min(surveyScalePoints, Math.max(1, val));
      });
      return {
        respondentId: `R${String(rIdx + 1).padStart(2, "0")}`,
        respondentName: rName,
        ratings,
      };
    });

    setSurveyQuestionCount(qCount);
    setSurveyRespondentCount(newRespondents.length);
    setSurveyQuestions((prev) =>
      Array.from({ length: qCount }, (_, i) => prev[i] || `ข้อคำถามที่ ${i + 1}`)
    );
    setSurveyResponses(newRespondents);
    setSelectedSurveyItems(Array.from({ length: qCount }, (_, i) => i + 1));
    setShowSurveyPasteBox(false);
    setSurveyPasteText("");
  };

  const handleImportSurveyExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (!data || data.length < 2) return;
        const qCount = Math.max(1, (data[0]?.length || 3) - 2);
        const qTexts = Array.from({ length: qCount }, (_, i) => String(data[0]?.[2 + i] || `ข้อคำถามที่ ${i + 1}`));
        const respondents: SurveyRespondent[] = data.slice(1).filter((r) => r && r.length > 0).map((r, idx) => ({
          respondentId: `R${String(idx + 1).padStart(2, "0")}`,
          respondentName: String(r[1] || `ผู้ตอบที่ ${idx + 1}`),
          ratings: Array.from({ length: qCount }, (_, qIdx) => {
            const v = Number(r[2 + qIdx]);
            return isNaN(v) ? 3 : Math.min(surveyScalePoints, Math.max(1, v));
          }),
        }));
        if (respondents.length > 0) {
          setSurveyQuestionCount(qCount);
          setSurveyRespondentCount(respondents.length);
          setSurveyQuestions(qTexts);
          setSurveyResponses(respondents);
          setSelectedSurveyItems(Array.from({ length: qCount }, (_, i) => i + 1));
        }
      } catch (err) {
        console.error(err);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  // ─── HANDLERS FOR MODULE 02 (MC WIZARD) ───
  const handleCreateTable = () => {
    // Generate empty or preserved matrix for chosen dimensions
    const newKey = Array.from({ length: mcQuestionCount }, (_, i) => mcKey[i] ?? 0);
    setMcKey(newKey);

    const newResponses: MCStudentResponse[] = Array.from({ length: mcStudentCount }, (_, sIdx) => {
      const existing = mcResponses[sIdx];
      const answers = Array.from({ length: mcQuestionCount }, (_, qIdx) => {
        return existing?.answers?.[qIdx] ?? 0;
      });
      return {
        studentId: existing?.studentId || `S${String(sIdx + 1).padStart(2, "0")}`,
        studentName: existing?.studentName || `คนที่ ${sIdx + 1}`,
        answers,
      };
    });

    setMcResponses(newResponses);
    setMcStep(2);
  };

  const handleLoadMcDemo = () => {
    setMcTitle("แบบทดสอบวัดผลสัมฤทธิ์ทางการเรียน กลุ่มสาระการเรียนรู้คณิตศาสตร์");
    setMcQuestionCount(10);
    setMcChoiceCount(4);
    setMcStudentCount(20);
    setMcKey(SAMPLE_MC_KEY);
    setMcResponses(SAMPLE_MC_RESPONSES);
    setMcStep(2);
  };

  const handleDownloadExcelTemplate = () => {
    // Create Excel template matching RTAP import specifications
    const headers = ["ลำดับ", "ชื่อ-สกุล", ...Array.from({ length: mcQuestionCount }, (_, i) => `ข้อ ${i + 1}`)];
    const keyRow = ["-", "เฉลย (Key)", ...mcKey.map((k) => THAI_CHOICE_LABELS[k] || "ก")];
    const studentRows = mcResponses.map((r, idx) => [
      idx + 1,
      r.studentName,
      ...r.answers.map((a) => THAI_CHOICE_LABELS[a] || "ก"),
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, keyRow, ...studentRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "กระดาษคำตอบ");
    XLSX.writeFile(wb, `เทมเพลต_แบบทดสอบปรนัย_${mcQuestionCount}ข้อ.xlsx`);
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (!data || data.length < 2) {
          alert("รูปแบบไฟล์ Excel ไม่ถูกต้อง กรุณาใช้ไฟล์เทมเพลตมาตรฐาน");
          return;
        }

        // Row 1: Key
        const keyRow = data[1];
        const rawAnswers = keyRow.slice(2);
        const importedKey = rawAnswers.map((cell) => {
          const val = String(cell || "").trim().toUpperCase();
          const matchIdx = THAI_CHOICE_LABELS.findIndex((l) => l === val);
          if (matchIdx !== -1) return matchIdx;
          if (val === "A") return 0;
          if (val === "B") return 1;
          if (val === "C") return 2;
          if (val === "D") return 3;
          const num = parseInt(val, 10);
          return !isNaN(num) && num >= 1 ? num - 1 : 0;
        });

        // Rows 2..N: Students
        const importedStudents: MCStudentResponse[] = [];
        for (let i = 2; i < data.length; i++) {
          const row = data[i];
          if (!row || row.length === 0) continue;
          const sName = String(row[1] || `คนที่ ${i - 1}`);
          const sAnswers = importedKey.map((_, qIdx) => {
            const cellVal = String(row[2 + qIdx] || "").trim().toUpperCase();
            const matchIdx = THAI_CHOICE_LABELS.findIndex((l) => l === cellVal);
            if (matchIdx !== -1) return matchIdx;
            if (cellVal === "A") return 0;
            if (cellVal === "B") return 1;
            if (cellVal === "C") return 2;
            if (cellVal === "D") return 3;
            const num = parseInt(cellVal, 10);
            return !isNaN(num) && num >= 1 ? num - 1 : 0;
          });
          importedStudents.push({
            studentId: `S${String(i - 1).padStart(2, "0")}`,
            studentName: sName,
            answers: sAnswers,
          });
        }

        if (importedStudents.length > 0) {
          setMcQuestionCount(importedKey.length);
          setMcStudentCount(importedStudents.length);
          setMcKey(importedKey);
          setMcResponses(importedStudents);
          setMcStep(2);
          alert(`นำเข้าข้อมูลสำเร็จ: ข้อสอบ ${importedKey.length} ข้อ, นักเรียน ${importedStudents.length} คน`);
        }
      } catch (err) {
        console.error("Excel import failed:", err);
        alert("เกิดข้อผิดพลาดในการอ่านไฟล์ Excel กรุณาตรวจสอบรูปแบบไฟล์");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  // ─── EXPORT ACTIONS ───
  const runExport = async (action: () => Promise<void>) => {
    try {
      setIsExporting(true);
      await action();
    } catch (err) {
      console.error("Export error:", err);
      alert("เกิดข้อผิดพลาดในการส่งออกไฟล์ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 text-slate-800 font-sans">
      <input
        type="file"
        ref={excelFileInputRef}
        onChange={handleImportExcel}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />
      <input
        type="file"
        ref={iocFileInputRef}
        onChange={handleImportIocExcel}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />
      <input
        type="file"
        ref={essayFileInputRef}
        onChange={handleImportEssayExcel}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />
      <input
        type="file"
        ref={surveyFileInputRef}
        onChange={handleImportSurveyExcel}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />

      {/* ─── หัวหน้าเครื่องมือวิเคราะห์เครื่องมือวิจัย (Class+) ─── */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/tools"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>คลังเครื่องมือ</span>
            </Link>
            <div className="h-4 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--wc-primary,#3D5AD6)] font-black text-xs text-white" aria-hidden="true">
                C+
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900">
                  วิเคราะห์คุณภาพเครื่องมือวิจัย
                </h1>
                <p className="hidden text-[11px] text-slate-500 sm:block">
                  Class+ · IOC · ความยาก/อำนาจจำแนก · KR-20 · Cronbach&apos;s α — คำนวณตามสูตรการวัดและประเมินผลมาตรฐาน
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">พิมพ์รายงาน A4</span>
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              วPA & วิทยานิพนธ์
            </span>
          </div>
        </div>
      </header>

      {/* ─── เมนูหลัก 5 โมดูล ─── */}
      <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#1E293B] p-5 sm:p-6 text-white shadow-xl">
          <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 pb-4">
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/20 px-2.5 py-0.5 text-xs font-bold text-indigo-300">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                เครื่องมือของ Class+ · สูตรมาตรฐานการวัดและประเมินผล
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                ระบบวิเคราะห์เครื่องมือวัดและประเมินผลทางการศึกษา
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">ชื่อผู้วิจัย/คุณครู:</span>
              <input
                type="text"
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
                className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1 text-xs font-medium text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
                placeholder="ระบุชื่อสำหรับลงนาม..."
              />
            </div>
          </div>

          {/* 5 Distinct Menu Cards Matching The Real Site */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* 01 IOC */}
            <button
              onClick={() => setActiveTab("01")}
              className={`flex flex-col justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                activeTab === "01"
                  ? "bg-slate-800 ring-2 ring-[#a3e635] shadow-lg scale-[1.02]"
                  : "bg-slate-800/60 hover:bg-slate-800/90"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="font-heading text-3xl sm:text-4xl font-black text-[#a3e635]">01</span>
                <span className="rounded-full bg-[#a3e635]/20 px-2 py-0.5 text-[10px] font-bold text-[#a3e635]">Validity</span>
              </div>
              <div className="mt-2">
                <h3 className="font-bold text-white text-xs sm:text-sm">
                  <span className="text-[#a3e635]">IOC</span> ตรวจสอบคุณภาพ
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  ความเที่ยงตรงของข้อสอบโดยผู้เชี่ยวชาญ 3-5 ท่าน
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#a3e635]">
                <span>เข้าสู่โมดูล 01</span>
                <ChevronRight className="h-3 w-3" />
              </div>
            </button>

            {/* 02 MC (Paranai) */}
            <button
              onClick={() => setActiveTab("02")}
              className={`flex flex-col justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                activeTab === "02"
                  ? "bg-slate-800 ring-2 ring-[#f59e0b] shadow-lg scale-[1.02]"
                  : "bg-slate-800/60 hover:bg-slate-800/90"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="font-heading text-3xl sm:text-4xl font-black text-[#f59e0b]">02</span>
                <span className="rounded-full bg-[#f59e0b]/20 px-2 py-0.5 text-[10px] font-bold text-[#f59e0b]">p, r, KR-20</span>
              </div>
              <div className="mt-2">
                <h3 className="font-bold text-white text-xs sm:text-sm">
                  วิเคราะห์คุณภาพ<br />
                  <span className="text-[#f59e0b]">แบบทดสอบแบบเลือกตอบ</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  (MC) อิงกลุ่ม/อิงเกณฑ์ พร้อมวิเคราะห์ตัวลวง
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#f59e0b]">
                <span>เข้าสู่โมดูล 02</span>
                <ChevronRight className="h-3 w-3" />
              </div>
            </button>

            {/* 03 Essay */}
            <button
              onClick={() => setActiveTab("03")}
              className={`flex flex-col justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                activeTab === "03"
                  ? "bg-slate-800 ring-2 ring-[#f43f5e] shadow-lg scale-[1.02]"
                  : "bg-slate-800/60 hover:bg-slate-800/90"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="font-heading text-3xl sm:text-4xl font-black text-[#f43f5e]">03</span>
                <span className="rounded-full bg-[#f43f5e]/20 px-2 py-0.5 text-[10px] font-bold text-[#f43f5e]">Whitney-Sabers</span>
              </div>
              <div className="mt-2">
                <h3 className="font-bold text-white text-xs sm:text-sm">
                  วิเคราะห์คุณภาพ<br />
                  <span className="text-[#f43f5e]">แบบทดสอบแบบอัตนัย</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  (Essay) คำนวณ P, D และ Cronbach's Alpha
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#f43f5e]">
                <span>เข้าสู่โมดูล 03</span>
                <ChevronRight className="h-3 w-3" />
              </div>
            </button>

            {/* 04 Survey */}
            <button
              onClick={() => setActiveTab("04")}
              className={`flex flex-col justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                activeTab === "04"
                  ? "bg-slate-800 ring-2 ring-[#06b6d4] shadow-lg scale-[1.02]"
                  : "bg-slate-800/60 hover:bg-slate-800/90"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="font-heading text-3xl sm:text-4xl font-black text-[#06b6d4]">04</span>
                <span className="rounded-full bg-[#06b6d4]/20 px-2 py-0.5 text-[10px] font-bold text-[#06b6d4]">Item-Total & Alpha</span>
              </div>
              <div className="mt-2">
                <h3 className="font-bold text-white text-xs sm:text-sm">
                  วิเคราะห์คุณภาพ<br />
                  <span className="text-[#06b6d4]">แบบสอบถาม</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  (Likert) อำนาจจำแนก r_xy และ Cronbach's α
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#06b6d4]">
                <span>เข้าสู่โมดูล 04</span>
                <ChevronRight className="h-3 w-3" />
              </div>
            </button>

            {/* 05 Manual */}
            <button
              onClick={() => setActiveTab("05")}
              className={`flex flex-col justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                activeTab === "05"
                  ? "bg-slate-800 ring-2 ring-[#10b981] shadow-lg scale-[1.02]"
                  : "bg-slate-800/60 hover:bg-slate-800/90"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="font-heading text-3xl sm:text-4xl font-black text-[#10b981]">05</span>
                <span className="rounded-full bg-[#10b981]/20 px-2 py-0.5 text-[10px] font-bold text-[#10b981]">Guide & Rules</span>
              </div>
              <div className="mt-2">
                <h3 className="font-bold text-white text-xs sm:text-sm">
                  คู่มือการใช้งาน<br />
                  <span className="text-[#10b981]">(Manual)</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  สูตรคำนวณ เกณฑ์แปลผล และการเขียนบทที่ 3-4
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#10b981]">
                <span>อ่านคู่มือ</span>
                <ChevronRight className="h-3 w-3" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* ─── TAB NAVIGATION BAR ─── */}
      <div className="mx-auto mt-5 max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setActiveTab("01")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "01"
                ? "bg-slate-900 text-[#a3e635] shadow"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            01 IOC ความเที่ยงตรง (Validity)
          </button>
          <button
            onClick={() => setActiveTab("02")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "02"
                ? "bg-slate-900 text-[#f59e0b] shadow"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            02 ปรนัย (MC : p, r, B, KR)
          </button>
          <button
            onClick={() => setActiveTab("03")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "03"
                ? "bg-slate-900 text-[#f43f5e] shadow"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            03 อัตนัย (Essay : P, D, α)
          </button>
          <button
            onClick={() => setActiveTab("04")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "04"
                ? "bg-slate-900 text-[#06b6d4] shadow"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            04 แบบสอบถาม (Survey : r_xy, α)
          </button>
          <button
            onClick={() => setActiveTab("05")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "05"
                ? "bg-slate-900 text-[#10b981] shadow"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            05 คู่มือ & เกณฑ์สถิติ (Manual)
          </button>
        </div>
      </div>

      {/* ─── TAB CONTENT PANELS ─── */}
      <main className="mx-auto mt-6 max-w-7xl px-4 sm:px-6">
        {/* ================================================================= */}
        {/* 02 MULTIPLE CHOICE (MC) MODULE - 100% PARITY 5-STEP WIZARD       */}
        {/* ================================================================= */}
        {activeTab === "02" && (
          <div className="space-y-6">
            {/* Title & Breadcrumbs Exactly Matching Target Image */}
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
              <h2 className="text-xl font-black text-slate-900">
                สร้างรายการแบบปรนัย
              </h2>
              <div className="text-xs text-slate-400 font-medium">
                <span>หน้าหลัก</span> &gt; <span>เมนู</span> &gt; <span className="text-slate-600 font-bold">สร้างรายการแบบปรนัย</span>
              </div>
            </div>

            {/* Stepper (5 Steps) Matching Image 7 Exactly */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mx-auto max-w-4xl">
                <div className="relative flex items-center justify-between">
                  {/* Connecting Line */}
                  <div className="absolute left-6 right-6 top-6 -translate-y-1/2 h-1 bg-slate-200 z-0" />
                  <div
                    className="absolute left-6 top-6 -translate-y-1/2 h-1 bg-[#880000] transition-all duration-300 z-0"
                    style={{ width: `${((mcStep - 1) / 4) * 100}%` }}
                  />

                  {/* Step 1 */}
                  <div className="relative z-10 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setMcStep(1)}
                      className={`flex h-12 w-12 items-center justify-center rounded-full font-black text-base transition-all cursor-pointer shadow-md ${
                        mcStep === 1
                          ? "bg-[#880000] text-white ring-4 ring-rose-200 scale-110"
                          : mcStep > 1
                          ? "bg-[#880000] text-white"
                          : "bg-white border-2 border-slate-300 text-slate-600"
                      }`}
                    >
                      1
                    </button>
                    <span className={`mt-2 text-xs font-bold ${mcStep === 1 ? "text-[#880000]" : "text-slate-600"}`}>
                      ตั้งค่าข้อมูล
                    </span>
                  </div>

                  {/* Step 2 */}
                  <div className="relative z-10 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setMcStep(2)}
                      className={`flex h-12 w-12 items-center justify-center rounded-full font-black text-base transition-all cursor-pointer shadow-md ${
                        mcStep === 2
                          ? "bg-[#880000] text-white ring-4 ring-rose-200 scale-110"
                          : mcStep > 2
                          ? "bg-[#880000] text-white"
                          : "bg-white border-2 border-slate-300 text-slate-600"
                      }`}
                    >
                      2
                    </button>
                    <span className={`mt-2 text-xs font-bold ${mcStep === 2 ? "text-[#880000]" : "text-slate-600"}`}>
                      บันทึกข้อมูล
                    </span>
                  </div>

                  {/* Step 3 */}
                  <div className="relative z-10 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setMcStep(3)}
                      className={`flex h-12 w-12 items-center justify-center rounded-full font-black text-base transition-all cursor-pointer shadow-md ${
                        mcStep === 3
                          ? "bg-[#880000] text-white ring-4 ring-rose-200 scale-110"
                          : mcStep > 3
                          ? "bg-[#880000] text-white"
                          : "bg-white border-2 border-slate-300 text-slate-600"
                      }`}
                    >
                      3
                    </button>
                    <span className={`mt-2 text-xs font-bold ${mcStep === 3 ? "text-[#880000]" : "text-slate-600"}`}>
                      ค่าความยาก/ค่าอำนาจจำแนก
                    </span>
                  </div>

                  {/* Step 4 */}
                  <div className="relative z-10 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setMcStep(4)}
                      className={`flex h-12 w-12 items-center justify-center rounded-full font-black text-base transition-all cursor-pointer shadow-md ${
                        mcStep === 4
                          ? "bg-[#880000] text-white ring-4 ring-rose-200 scale-110"
                          : mcStep > 4
                          ? "bg-[#880000] text-white"
                          : "bg-white border-2 border-slate-300 text-slate-600"
                      }`}
                    >
                      4
                    </button>
                    <span className={`mt-2 text-xs font-bold ${mcStep === 4 ? "text-[#880000]" : "text-slate-600"}`}>
                      ผลการวิเคราะห์ข้อมูล
                    </span>
                  </div>

                  {/* Step 5 */}
                  <div className="relative z-10 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setMcStep(5)}
                      className={`flex h-12 w-12 items-center justify-center rounded-full font-black text-base transition-all cursor-pointer shadow-md ${
                        mcStep === 5
                          ? "bg-[#880000] text-white ring-4 ring-rose-200 scale-110"
                          : "bg-white border-2 border-slate-300 text-slate-600"
                      }`}
                    >
                      5
                    </button>
                    <span className={`mt-2 text-xs font-bold ${mcStep === 5 ? "text-[#880000]" : "text-slate-600"}`}>
                      ผลการวิเคราะห์ค่าความเชื่อมั่น
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ─── STEP 1: ตั้งค่าข้อมูล (EXACT REPLICA OF IMAGE 7) ─── */}
            {mcStep === 1 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-black text-slate-900">ตั้งค่าข้อมูล</h3>
                  <p className="text-xs text-slate-500">ใส่ข้อมูลพื้นฐานเพื่อจัดทำแบบทดสอบ</p>
                </div>

                {/* ชื่อแบบทดสอบ * */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    ชื่อแบบทดสอบ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={mcTitle}
                    onChange={(e) => setMcTitle(e.target.value)}
                    placeholder="ชื่อแบบทดสอบ"
                    className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                {/* 3 Steppers Row Matching Image 7 */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
                  {/* จำนวนข้อสอบ */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700">จำนวนข้อสอบ</label>
                    <span className="text-[11px] font-bold text-rose-500 block mb-1.5">* จำนวนสูงสุด 200 ข้อ</span>
                    <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white shadow-xs">
                      <button
                        type="button"
                        onClick={() => setMcQuestionCount((prev) => Math.max(1, prev - 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={mcQuestionCount}
                        onChange={(e) => setMcQuestionCount(Math.min(200, Math.max(1, parseInt(e.target.value) || 1)))}
                        className="w-full text-center font-bold text-sm text-slate-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setMcQuestionCount((prev) => Math.min(200, prev + 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* จำนวนตัวเลือก */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700">จำนวนตัวเลือก</label>
                    <span className="text-[11px] font-bold text-rose-500 block mb-1.5">* จำนวนสูงสุด 20 ตัวเลือก</span>
                    <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white shadow-xs">
                      <button
                        type="button"
                        onClick={() => setMcChoiceCount((prev) => Math.max(2, prev - 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={2}
                        max={20}
                        value={mcChoiceCount}
                        onChange={(e) => setMcChoiceCount(Math.min(20, Math.max(2, parseInt(e.target.value) || 2)))}
                        className="w-full text-center font-bold text-sm text-slate-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setMcChoiceCount((prev) => Math.min(20, prev + 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* จำนวนผู้ทดสอบ */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700">จำนวนผู้ทดสอบ</label>
                    <span className="text-[11px] font-bold text-rose-500 block mb-1.5">* จำนวนผู้ทดสอบ 1000 คน</span>
                    <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white shadow-xs">
                      <button
                        type="button"
                        onClick={() => setMcStudentCount((prev) => Math.max(1, prev - 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={mcStudentCount}
                        onChange={(e) => setMcStudentCount(Math.min(1000, Math.max(1, parseInt(e.target.value) || 1)))}
                        className="w-full text-center font-bold text-sm text-slate-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setMcStudentCount((prev) => Math.min(1000, prev + 1))}
                        className="w-10 h-10 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-lg flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Button: # สร้างตาราง */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 opacity-0">#</label>
                    <button
                      type="button"
                      onClick={handleCreateTable}
                      className="w-full h-10 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition"
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>สร้างตาราง</span>
                    </button>
                  </div>
                </div>

                {/* 1-Click Demo Shortcut */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">
                    หรือต้องการทดสอบการคำนวณและส่งออกเอกสารทันที:
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadMcDemo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>โหลดชุดข้อมูลตัวอย่างมาตรฐาน (10 ข้อ 4 ตัวเลือก 20 คน)</span>
                  </button>
                </div>
              </div>
            )}

            {/* ─── STEP 2: บันทึกข้อมูล (MATRIX INPUT & EXCEL IMPORT) ─── */}
            {mcStep === 2 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      บันทึกข้อมูลกระดาษคำตอบ ({mcTitle})
                    </h3>
                    <p className="text-xs text-slate-500">
                      รองรับทั้งโหมดกรอกคะแนน 0 กับ 1 รายข้อ และโหมดกรอกตัวเลือก (ก, ข, ค, ง) หรือคัดลอกจาก Excel มาวางได้ทันที
                    </p>
                  </div>

                  {/* Action Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Scoring Mode Toggle: Choice vs Binary 0/1 */}
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setMcScoringMode("choice")}
                        className={`rounded-md px-2.5 py-1 font-bold transition cursor-pointer ${
                          mcScoringMode === "choice"
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        กรอกตัวเลือก (ก, ข, ค, ง)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (mcScoringMode !== "binary") {
                            // Convert current choice answers to binary 0/1 based on current answer key
                            setMcResponses((prev) =>
                              prev.map((st) => ({
                                ...st,
                                answers: st.answers.map((ans, qIdx) =>
                                  ans === mcKey[qIdx] ? 1 : 0
                                ),
                              }))
                            );
                            setMcScoringMode("binary");
                          }
                        }}
                        className={`rounded-md px-2.5 py-1 font-bold transition cursor-pointer ${
                          mcScoringMode === "binary"
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        กรอกคะแนน 0 กับ 1 รายข้อ
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowMcPasteBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer shadow-xs"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                      <span>วางข้อมูลจาก Excel (Ctrl+V)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadExcelTemplate}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500" />
                      <span>ดาวน์โหลดเทมเพลต Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => excelFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer shadow-xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-emerald-600" />
                      <span>นำเข้าไฟล์ Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadMcDemo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>โหลดตัวอย่างคำตอบ</span>
                    </button>
                  </div>
                </div>

                {/* Quick Excel Copy-Paste Drawer */}
                {showMcPasteBox && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-indigo-900">
                        วางตารางคะแนน (0 หรือ 1) หรือคำตอบ (ก, ข, ค, ง / 1, 2, 3, 4) ที่คัดลอกจาก Excel (Ctrl+C แล้วกด Ctrl+V ด้านล่าง):
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowMcPasteBox(false)}
                        className="text-xs font-bold text-slate-500 hover:text-slate-800"
                      >
                        ปิดหน้าต่าง
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={mcPasteText}
                      onChange={(e) => setMcPasteText(e.target.value)}
                      placeholder={"ตัวอย่างการวางข้อมูล 0/1 จาก Excel:\nด.ช. กิตติพงศ์\t1\t1\t1\t0\t1\nด.ญ. ชลิตา\t1\t0\t1\t1\t0"}
                      className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyMcPaste(mcPasteText)}
                        className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        นำเข้าข้อมูลลงตารางทันที
                      </button>
                    </div>
                  </div>
                )}

                {/* Matrix Table */}
                <div
                  className="overflow-x-auto rounded-xl border border-slate-200"
                  onPaste={(e) => {
                    const text = e.clipboardData?.getData("text/plain");
                    if (text && (text.includes("\t") || text.includes("\n"))) {
                      e.preventDefault();
                      handleApplyMcPaste(text);
                    }
                  }}
                >
                  <table className="w-full text-center text-xs tabular-nums">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                        <th className="w-14 px-3 py-2.5">ลำดับ</th>
                        <th className="w-44 px-3 py-2.5 text-left">ชื่อ-สกุล / รหัส</th>
                        {Array.from({ length: mcQuestionCount }, (_, i) => (
                          <th key={i} className="w-12 px-1 py-2.5 text-center">
                            ข้อ {i + 1}
                          </th>
                        ))}
                        <th className="w-20 px-3 py-2.5 bg-amber-100 text-amber-900">คะแนนรวม</th>
                      </tr>
                      {/* Answer Key Row (Shown when in Choice Mode) */}
                      {mcScoringMode === "choice" && (
                        <tr className="bg-amber-50 font-black border-b-2 border-amber-300 text-amber-900">
                          <td className="px-3 py-2 text-center text-amber-700">เฉลย</td>
                          <td className="px-3 py-2 text-left font-bold text-amber-900">
                            เฉลยข้อถูก (Key)
                          </td>
                          {mcKey.map((keyVal, qIdx) => (
                            <td key={qIdx} className="px-1 py-1 text-center">
                              <select
                                value={keyVal}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setMcKey((prev) => {
                                    const next = [...prev];
                                    next[qIdx] = val;
                                    return next;
                                  });
                                }}
                                className="w-9 h-8 rounded border border-amber-400 bg-white text-center font-black text-amber-800 focus:outline-none cursor-pointer"
                              >
                                {Array.from({ length: mcChoiceCount }, (_, cIdx) => (
                                  <option key={cIdx} value={cIdx}>
                                    {THAI_CHOICE_LABELS[cIdx]}
                                  </option>
                                ))}
                              </select>
                            </td>
                          ))}
                          <td className="px-3 py-2 text-center font-black text-amber-900">
                            {mcQuestionCount} เต็ม
                          </td>
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mcResponses.map((student, sIdx) => {
                        // Calculate live student score
                        const studentScore = student.answers.reduce(
                          (acc, ans, qIdx) =>
                            acc +
                            (mcScoringMode === "binary"
                              ? Number(ans) === 1
                                ? 1
                                : 0
                              : ans === mcKey[qIdx]
                              ? 1
                              : 0),
                          0
                        );

                        return (
                          <tr key={sIdx} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono text-slate-500">{sIdx + 1}</td>
                            <td className="px-3 py-2 text-left">
                              <input
                                type="text"
                                value={student.studentName}
                                onChange={(e) => {
                                  const nameVal = e.target.value;
                                  setMcResponses((prev) => {
                                    const next = [...prev];
                                    next[sIdx] = { ...next[sIdx], studentName: nameVal };
                                    return next;
                                  });
                                }}
                                className="w-full rounded px-2 py-1 text-xs font-medium text-slate-800 hover:border-slate-300 focus:bg-white focus:outline-none"
                              />
                            </td>
                            {Array.from({ length: mcQuestionCount }, (_, qIdx) => {
                              const ansVal = student.answers[qIdx] ?? 0;
                              const isCorrect =
                                mcScoringMode === "binary"
                                  ? Number(ansVal) === 1
                                  : ansVal === mcKey[qIdx];

                              return (
                                <td key={qIdx} className="px-1 py-1 text-center">
                                  {mcScoringMode === "binary" ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextVal = Number(ansVal) === 1 ? 0 : 1;
                                        setMcResponses((prev) => {
                                          const next = [...prev];
                                          const updatedAnswers = [...next[sIdx].answers];
                                          updatedAnswers[qIdx] = nextVal;
                                          next[sIdx] = { ...next[sIdx], answers: updatedAnswers };
                                          return next;
                                        });
                                      }}
                                      className={`w-9 h-7 rounded text-center font-mono font-bold text-xs cursor-pointer transition ${
                                        isCorrect
                                          ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                                          : "bg-slate-50 text-slate-500 border border-slate-200"
                                      }`}
                                      title="คลิกเพื่อสลับคะแนน 1 (ถูก) / 0 (ผิด)"
                                    >
                                      {isCorrect ? 1 : 0}
                                    </button>
                                  ) : (
                                    <select
                                      value={ansVal}
                                      onChange={(e) => {
                                        const choiceVal = Number(e.target.value);
                                        setMcResponses((prev) => {
                                          const next = [...prev];
                                          const updatedAnswers = [...next[sIdx].answers];
                                          updatedAnswers[qIdx] = choiceVal;
                                          next[sIdx] = { ...next[sIdx], answers: updatedAnswers };
                                          return next;
                                        });
                                      }}
                                      className={`w-9 h-7 rounded text-center font-bold text-xs focus:outline-none cursor-pointer ${
                                        isCorrect
                                          ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                                          : "bg-white text-slate-700 border border-slate-200"
                                      }`}
                                    >
                                      {Array.from({ length: mcChoiceCount }, (_, cIdx) => (
                                        <option key={cIdx} value={cIdx}>
                                          {THAI_CHOICE_LABELS[cIdx]}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2 text-center font-bold font-mono text-slate-800 bg-amber-50/50">
                              {studentScore}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMcStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>ย้อนกลับไปตั้งค่าข้อมูล</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcStep(3)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#880000] hover:bg-[#991B1B] text-white px-5 py-2 text-xs font-bold shadow-md cursor-pointer"
                  >
                    <span>ถัดไป: คำนวณค่าความยาก/ค่าอำนาจจำแนก</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ─── STEP 3: ค่าความยาก/ค่าอำนาจจำแนก (ITEM ANALYSIS TABLE) ─── */}
            {mcStep === 3 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      ค่าความยากง่าย (p) และค่าอำนาจจำแนก (r / B-Index)
                    </h3>
                    <p className="text-xs text-slate-500">
                      วิเคราะห์คุณภาพข้อสอบรายข้อ ทั้งแบบอิงกลุ่ม (r, KR-20) และอิงเกณฑ์ (Brennan B-Index, Lovett r_cc)
                    </p>
                  </div>

                  {/* Group Ratio & Cut-Off Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setMcAnalysisMode("norm")}
                        className={`rounded-md px-2.5 py-1 font-bold transition cursor-pointer ${
                          mcAnalysisMode === "norm"
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600"
                        }`}
                      >
                        แบบอิงกลุ่ม (p, r, KR-20)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMcAnalysisMode("criterion")}
                        className={`rounded-md px-2.5 py-1 font-bold transition cursor-pointer ${
                          mcAnalysisMode === "criterion"
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "text-slate-600"
                        }`}
                      >
                        แบบอิงเกณฑ์ (B-Index, Lovett)
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
                      <span className="font-bold text-slate-600">กลุ่มสูง-ต่ำ:</span>
                      <select
                        value={mcGroupRatio}
                        onChange={(e) => setMcGroupRatio(Number(e.target.value))}
                        className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        <option value={0.27}>27% (Kelley - แนะนำ)</option>
                        <option value={0.33}>33% (1 ใน 3)</option>
                        <option value={0.50}>50% (มัธยฐาน)</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
                      <span className="font-bold text-slate-600">จุดตัดผ่านเกณฑ์ (C):</span>
                      <input
                        type="number"
                        min={1}
                        max={mcQuestionCount}
                        value={mcCutOffScore}
                        onChange={(e) =>
                          setMcCutOffScore(
                            Math.min(mcQuestionCount, Math.max(1, parseInt(e.target.value) || 1))
                          )
                        }
                        className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-center font-mono font-bold text-slate-800"
                      />
                      <span className="text-slate-500">/{mcQuestionCount}</span>
                    </div>
                  </div>
                </div>

                {/* Summary KPI Badges */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <p className="text-xs font-bold text-emerald-800">ข้อที่ผ่านเกณฑ์ (ใช้ได้)</p>
                    <p className="mt-1 font-heading text-2xl font-black text-emerald-600 tabular-nums">
                      {mcAnalysisMode === "criterion"
                        ? mcSummary.passedCriterionCount ?? mcSummary.passedCount
                        : mcSummary.passedCount}{" "}
                      <span className="text-sm font-normal text-slate-500">/ {mcSummary.totalQuestions} ข้อ</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
                    <p className="text-xs font-bold text-rose-800">ข้อที่เลือกคำนวณความเชื่อมั่น</p>
                    <p className="mt-1 font-heading text-2xl font-black text-indigo-600 tabular-nums">
                      {selectedExamItems.length} <span className="text-sm font-normal text-slate-500">ข้อ</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-bold text-slate-600">คะแนนเฉลี่ย (X̄)</p>
                    <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                      {mcSummary.meanScore.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-bold text-slate-600">ส่วนเบี่ยงเบนมาตรฐาน (S.D.)</p>
                    <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                      {mcSummary.sd.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Table of Items */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="w-12 px-3 py-3 text-center">เลือก</th>
                        <th className="w-14 px-3 py-3 text-center">ข้อที่</th>
                        <th className="w-20 px-3 py-3 text-center">ความยาก (p)</th>
                        <th className="w-28 px-3 py-3 text-center">แปลผล (p)</th>
                        <th className="w-24 px-3 py-3 text-center">อำนาจจำแนก (r)</th>
                        <th className="w-28 px-3 py-3 text-center">แปลผล (r)</th>
                        <th className="w-28 px-3 py-3 text-center">B-Index (อิงเกณฑ์)</th>
                        <th className="w-32 px-3 py-3 text-center">สรุปผลคุณภาพ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mcSummary.items.map((item) => {
                        const isSelected = selectedExamItems.includes(item.itemNo);
                        const itemPass =
                          mcAnalysisMode === "criterion"
                            ? item.isPassedCriterion ?? item.isPassed
                            : item.isPassed;

                        return (
                          <tr key={item.itemNo} className={isSelected ? "bg-white" : "bg-slate-50/60 opacity-60"}>
                            <td className="px-3 py-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedExamItems((prev) => [...prev, item.itemNo]);
                                  } else {
                                    setSelectedExamItems((prev) => prev.filter((no) => no !== item.itemNo));
                                  }
                                }}
                                className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                              ข้อ {item.itemNo}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900">
                              {item.p.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.p >= 0.2 && item.p <= 0.8
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {item.pInterpretation}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900">
                              {item.r.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.r >= 0.2
                                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                                }`}
                              >
                                {item.rInterpretation}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-indigo-700">
                              {item.bIndex !== undefined ? item.bIndex.toFixed(2) : "-"}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
                                  itemPass
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {itemPass ? "คัดเลือกไว้ใช้ (ใช้ได้)" : "ควรปรับปรุงหรือตัดทิ้ง"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMcStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>ย้อนกลับไปบันทึกข้อมูล</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedExamItems(
                          mcSummary.items
                            .filter((it) =>
                              mcAnalysisMode === "criterion"
                                ? it.isPassedCriterion ?? it.isPassed
                                : it.isPassed
                            )
                            .map((it) => it.itemNo)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>คัดเลือกเฉพาะข้อที่ผ่านเกณฑ์</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMcStep(4)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#880000] hover:bg-[#991B1B] text-white px-5 py-2 text-xs font-bold shadow-md cursor-pointer"
                    >
                      <span>ถัดไป: ผลการวิเคราะห์ข้อมูล (ตัวลวง)</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 4: ผลการวิเคราะห์ข้อมูล (DISTRACTOR ANALYSIS) ─── */}
            {mcStep === 4 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-black text-slate-900">
                    ผลการวิเคราะห์ข้อมูลและประสิทธิภาพของตัวลวง (Distractor Analysis)
                  </h3>
                  <p className="text-xs text-slate-500">
                    แสดงความถี่ในการเลือกตัวเลือกของนักเรียนกลุ่มสูง (RH) และกลุ่มต่ำ (RL) เพื่อตรวจสอบประสิทธิภาพของตัวลวง
                  </p>
                </div>

                <div className="space-y-4">
                  {mcSummary.items.map((item) => (
                    <div key={item.itemNo} className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-800">
                          ข้อที่ {item.itemNo} (เฉลย: {item.keyLabel})
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          p = {item.p.toFixed(2)} | r = {item.r.toFixed(2)} | B = {(item.bIndex ?? 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-center text-xs tabular-nums">
                          <thead className="bg-slate-100/60 text-slate-600 font-bold border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2 text-left">ตัวเลือก</th>
                              <th className="px-3 py-2">กลุ่มสูง (RH)</th>
                              <th className="px-3 py-2">กลุ่มต่ำ (RL)</th>
                              <th className="px-3 py-2">รวมทั้งหมด (RT)</th>
                              <th className="px-3 py-2">ความยากตัวเลือก (p_w)</th>
                              <th className="px-3 py-2">อำนาจจำแนก (r_w)</th>
                              <th className="px-3 py-2">ประสิทธิภาพ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.distractors.map((dis) => (
                              <tr key={dis.choiceIndex} className={dis.isKey ? "bg-amber-50/40" : ""}>
                                <td className="px-3 py-2 text-left font-bold text-slate-800">
                                  ตัวเลือก {dis.choiceLabel} {dis.isKey && <span className="ml-1 text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">เฉลย</span>}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {dis.highCount} คน ({dis.highPct.toFixed(1)}%)
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {dis.lowCount} คน ({dis.lowPct.toFixed(1)}%)
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {dis.totalCount} คน ({dis.totalPct.toFixed(1)}%)
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {(dis.pw ?? 0).toFixed(2)}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">
                                  {(dis.rw ?? 0).toFixed(2)}
                                </td>
                                <td className="px-3 py-2">
                                  {dis.isKey ? (
                                    <span className="text-emerald-700 font-bold text-[11px]">ข้อถูกที่จำแนกได้</span>
                                  ) : dis.efficiency === "ดี" ? (
                                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                                      ตัวลวงดี (กลุ่มต่ำเลือกมากกว่า)
                                    </span>
                                  ) : (
                                    <span className="inline-block px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[10px]">
                                      {dis.totalCount === 0 ? "ไม่มีคนเลือก (ปรับปรุง)" : "กลุ่มสูงเลือกมากกว่า (ปรับปรุง)"}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMcStep(3)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>ย้อนกลับไปดูค่าความยาก/อำนาจจำแนก</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcStep(5)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#880000] hover:bg-[#991B1B] text-white px-5 py-2 text-xs font-bold shadow-md cursor-pointer"
                  >
                    <span>ถัดไป: ผลการวิเคราะห์ค่าความเชื่อมั่น</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ─── STEP 5: ผลการวิเคราะห์ค่าความเชื่อมั่น (RELIABILITY & EXPORT) ─── */}
            {mcStep === 5 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-black text-slate-900">
                    ผลการวิเคราะห์ค่าความเชื่อมั่น (Reliability Analysis) & รายงานสรุป
                  </h3>
                  <p className="text-xs text-slate-500">
                    สรุปค่าความเชื่อมั่นทั้งฉบับด้วยวิธี KR-20 (อิงกลุ่ม), KR-21 และความเชื่อมั่นของ Lovett r_cc (อิงเกณฑ์) พร้อมส่งออกภาคผนวกวิจัย
                  </p>
                </div>

                {/* Statistical Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <p className="text-xs font-bold text-emerald-800">
                      ความเชื่อมั่น KR-20 ({mcSummary.selectedQuestionCount || mcSummary.totalQuestions} ข้อที่เลือก)
                    </p>
                    <p className="mt-1 font-heading text-3xl font-black text-emerald-600 tabular-nums">
                      {(mcSummary.selectedKr20 ?? mcSummary.kr20).toFixed(2)}
                    </p>
                    <p className="mt-1 text-[11px] font-bold text-emerald-700">
                      ทั้งฉบับ ({mcSummary.totalQuestions} ข้อ) = {mcSummary.kr20.toFixed(2)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                    <p className="text-xs font-bold text-indigo-800">ความเชื่อมั่นอิงเกณฑ์ Lovett (r_cc)</p>
                    <p className="mt-1 font-heading text-3xl font-black text-indigo-600 tabular-nums">
                      {(mcSummary.selectedLovettRcc ?? mcSummary.lovettRcc ?? 0).toFixed(2)}
                    </p>
                    <p className="mt-1 text-[11px] text-indigo-700 font-medium">
                      จุดตัดผ่านเกณฑ์ C = {mcCutOffScore} คะแนน (KR-21 = {mcSummary.kr21.toFixed(2)})
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold text-slate-600">คะแนนเฉลี่ยทั้งฉบับ (X̄)</p>
                    <p className="mt-1 font-heading text-3xl font-black text-slate-800 tabular-nums">
                      {mcSummary.meanScore.toFixed(2)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">จากคะแนนเต็ม {mcSummary.totalQuestions} คะแนน</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold text-slate-600">ส่วนเบี่ยงเบนมาตรฐาน (S.D.)</p>
                    <p className="mt-1 font-heading text-3xl font-black text-slate-800 tabular-nums">
                      {mcSummary.sd.toFixed(2)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">S² = {mcSummary.variance.toFixed(2)}</p>
                  </div>
                </div>

                {/* Scatter Plot 2D Chart (Difficulty vs Discrimination) */}
                <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                  <h4 className="text-xs font-bold text-slate-700 mb-2">
                    กราฟแสดงคุณภาพข้อสอบ (ความยาก p และ อำนาจจำแนก r) ส่วนที่แรเงาคือช่วงที่มีคุณภาพตามเกณฑ์
                  </h4>
                  <div className="relative w-full h-64 bg-white rounded-lg border border-slate-200 p-3 overflow-hidden">
                    <div
                      className="absolute bg-emerald-100/60 border border-emerald-400 border-dashed rounded pointer-events-none"
                      style={{
                        left: "60%",
                        right: "5%",
                        top: "20%",
                        bottom: "20%",
                      }}
                    >
                      <span className="text-[10px] font-bold text-emerald-800 p-1 block">
                        พื้นที่ข้อสอบคุณภาพ (0.20 ≤ p ≤ 0.80 & r ≥ 0.20)
                      </span>
                    </div>

                    <div className="absolute left-10 right-4 top-1/2 h-px bg-slate-300" />
                    <div className="absolute left-1/2 top-4 bottom-8 w-px bg-slate-300" />

                    {mcSummary.items.map((it) => {
                      const leftPct = 50 + (it.r / 1.0) * 45;
                      const bottomPct = 10 + it.p * 80;

                      return (
                        <div
                          key={it.itemNo}
                          className={`absolute w-5 h-5 -ml-2.5 -mb-2.5 rounded-full flex items-center justify-center font-bold text-[9px] shadow-xs cursor-pointer ${
                            it.isPassed ? "bg-emerald-600 text-white" : "bg-rose-500 text-white"
                          }`}
                          style={{ left: `${Math.max(5, Math.min(95, leftPct))}%`, bottom: `${bottomPct}%` }}
                          title={`ข้อที่ ${it.itemNo}: p = ${it.p.toFixed(2)}, r = ${it.r.toFixed(2)}`}
                        >
                          {it.itemNo}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 px-2">
                    <span>แกนนอน: อำนาจจำแนก (r) -1.00 ถึง +1.00</span>
                    <span>แกนตั้ง: ความยาก (p) 0.00 ถึง 1.00</span>
                  </div>
                </div>

                {/* Genuine Word, Excel & PDF Export Action Center */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-black text-slate-900">
                        ส่งออกเอกสารสรุปผลวิเคราะห์เครื่องมือวิจัยสำหรับภาคผนวก
                      </h4>
                      <p className="text-xs text-slate-500">
                        จัดหน้ากระดาษ A4 ฟอนต์ TH Sarabun New สำหรับเล่มวิจัยและ วPA
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => exportResearchAppendixPDF("mc", mcSummary, evaluatorName)}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        <span>พิมพ์ / บันทึก PDF ภาคผนวก</span>
                      </button>
                      <button
                        disabled={isExporting}
                        onClick={() => runExport(() => exportMCWord(mcSummary, evaluatorName))}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Export Word (*.docx)</span>
                      </button>
                      <button
                        disabled={isExporting}
                        onClick={() => runExport(() => exportMCExcel(mcSummary, evaluatorName))}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Export Excel (*.xlsx)</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Footer Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMcStep(4)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>ย้อนกลับไปดูผลวิเคราะห์ตัวลวง</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>สร้างแบบทดสอบใหม่</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* 01 IOC MODULE (Validity with Dynamic Experts & Items)             */}
        {/* ================================================================= */}
        {activeTab === "01" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-black text-slate-900">สร้างรายการแบบประเมิน IOC (ความเที่ยงตรงเชิงเนื้อหา)</h2>
                <p className="text-xs text-slate-500">
                  ตรวจสอบความสอดคล้องของข้อสอบกับจุดประสงค์การเรียนรู้โดยผู้เชี่ยวชาญ (+1, 0, -1) คำนวณสูตร IOC = ΣR / N อัตโนมัติ
                </p>
              </div>
              <div className="text-xs text-slate-400 font-medium">
                <span>หน้าหลัก</span> &gt; <span>เมนู</span> &gt; <span className="text-slate-600 font-bold">สร้างรายการแบบประเมิน IOC</span>
              </div>
            </div>

            {/* Settings & Toolbar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700">ชื่อแบบประเมินความสอดคล้อง IOC</label>
                  <input
                    type="text"
                    value={iocTitle}
                    onChange={(e) => setIocTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">จำนวนข้อคำถาม</label>
                  <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => {
                        setIocItems((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
                      }}
                      className="w-9 h-9 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-base flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-full text-center font-mono font-bold text-sm text-slate-800">
                      {iocItems.length} ข้อ
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIocItems((prev) => [
                          ...prev,
                          {
                            itemNo: prev.length + 1,
                            questionText: `ข้อที่ ${prev.length + 1}`,
                            objective: "วัดตามจุดประสงค์เชิงพฤติกรรม",
                            ratings: Array(iocExpertCount).fill(1),
                          },
                        ]);
                      }}
                      className="w-9 h-9 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-base flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">จำนวนผู้เชี่ยวชาญ (N)</label>
                  <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => setIocExpertCount((prev) => Math.max(1, prev - 1))}
                      className="w-9 h-9 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-base flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-full text-center font-mono font-bold text-sm text-slate-800">
                      {iocExpertCount} ท่าน
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextExp = Math.min(20, iocExpertCount + 1);
                        setIocExpertCount(nextExp);
                        setIocItems((prev) =>
                          prev.map((it) => ({
                            ...it,
                            ratings: Array.from({ length: nextExp }, (_, idx) => it.ratings[idx] ?? 1),
                          }))
                        );
                      }}
                      className="w-9 h-9 bg-[#06B6D4] hover:bg-[#0891B2] text-white font-black text-base flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowIocPasteBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                    <span>วางข้อมูลจาก Excel (Ctrl+V)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => iocFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>นำเข้า Excel / CSV</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportResearchAppendixPDF("ioc", iocSummary, evaluatorName)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ / PDF ภาคผนวก</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportIOCWord(iocSummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Word (.docx)</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportIOCExcel(iocSummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              {showIocPasteBox && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-indigo-900">
                      คัดลอกตารางคะแนนผู้เชี่ยวชาญ (+1, 0, -1) จาก Excel แล้วกด Ctrl+V ด้านล่าง:
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowIocPasteBox(false)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800"
                    >
                      ปิดหน้าต่าง
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={iocPasteText}
                    onChange={(e) => setIocPasteText(e.target.value)}
                    placeholder={"ตัวอย่าง:\nข้อคำถามที่ 1\t1\t1\t1\nข้อคำถามที่ 2\t1\t0\t1"}
                    className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplyIocPaste(iocPasteText)}
                      className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      นำเข้าตาราง IOC ทันที
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ค่า IOC เฉลี่ยรวม</p>
                <p className="mt-1 font-heading text-2xl font-black text-indigo-600 tabular-nums">
                  {iocSummary.meanIOC.toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400">เกณฑ์ยอมรับได้ ≥ 0.50</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ข้อที่ผ่านเกณฑ์ (ใช้ได้)</p>
                <p className="mt-1 font-heading text-2xl font-black text-emerald-600 tabular-nums">
                  {iocSummary.passedCount} / {iocSummary.totalItems} ข้อ
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ข้อที่ต้องปรับปรุง</p>
                <p className="mt-1 font-heading text-2xl font-black text-rose-600 tabular-nums">
                  {iocSummary.failedCount} ข้อ
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ร้อยละข้อที่ผ่านเกณฑ์</p>
                <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                  {iocSummary.passedPercentage.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* Table */}
            <div
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
              onPaste={(e) => {
                const text = e.clipboardData?.getData("text/plain");
                if (text && (text.includes("\t") || text.includes("\n"))) {
                  e.preventDefault();
                  handleApplyIocPaste(text);
                }
              }}
            >
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  ตารางความคิดเห็นของผู้เชี่ยวชาญ (+1, 0, -1) • สามารถกดวางข้อมูลจาก Excel (Ctrl+V) ลงตารางได้ทันที
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIocItems((prev) => [
                      ...prev,
                      {
                        itemNo: prev.length + 1,
                        questionText: `ข้อที่ ${prev.length + 1}`,
                        objective: "วัดตามจุดประสงค์การเรียนรู้",
                        ratings: Array(iocExpertCount).fill(1),
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>เพิ่มข้อคำถาม</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-slate-100/60 font-bold text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="w-12 px-3 py-2 text-center">ข้อ</th>
                      <th className="px-3 py-2">ข้อสอบ / จุดประสงค์</th>
                      {Array.from({ length: iocExpertCount }, (_, i) => (
                        <th key={i} className="w-24 px-2 py-2 text-center">ผู้เชี่ยวชาญ {i + 1}</th>
                      ))}
                      <th className="w-16 px-2 py-2 text-center">ΣR</th>
                      <th className="w-16 px-2 py-2 text-center">IOC</th>
                      <th className="w-16 px-2 py-2 text-center">S.D.</th>
                      <th className="w-28 px-2 py-2 text-center">ผลการประเมิน</th>
                      <th className="w-10 px-2 py-2 text-center">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {iocSummary.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="px-3 py-2 text-center font-bold text-slate-600">{item.itemNo}</td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={iocItems[idx]?.questionText || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setIocItems((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], questionText: val };
                                return next;
                              });
                            }}
                            className="w-full rounded border border-transparent px-1.5 py-0.5 text-xs font-medium hover:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        {Array.from({ length: iocExpertCount }, (_, expIdx) => {
                          const currentVal = item.ratings[expIdx] ?? 0;
                          return (
                            <td key={expIdx} className="px-2 py-2 text-center">
                              <select
                                value={currentVal}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setIocItems((prev) => {
                                    const next = [...prev];
                                    const ratings = [...next[idx].ratings];
                                    ratings[expIdx] = val;
                                    next[idx] = { ...next[idx], ratings };
                                    return next;
                                  });
                                }}
                                className="w-14 h-7 rounded border border-slate-200 bg-white text-center font-mono font-bold text-xs cursor-pointer"
                              >
                                <option value={1}>+1</option>
                                <option value={0}>0</option>
                                <option value={-1}>-1</option>
                              </select>
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 text-center font-bold font-mono">{item.sumScore}</td>
                        <td className="px-2 py-2 text-center font-bold font-mono text-indigo-700">{item.ioc.toFixed(2)}</td>
                        <td className="px-2 py-2 text-center font-mono text-slate-500">{item.sd.toFixed(2)}</td>
                        <td className="px-2 py-2 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.isPassed ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {item.isPassed ? "ใช้ได้ (≥ 0.50)" : "ต้องปรับปรุง"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setIocItems((prev) =>
                                prev.length > 1
                                  ? prev
                                      .filter((_, i) => i !== idx)
                                      .map((it, i) => ({ ...it, itemNo: i + 1 }))
                                  : prev
                              );
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="ลบข้อนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5 mx-auto" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* 03 ESSAY / SUBJECTIVE MODULE                                      */}
        {/* ================================================================= */}
        {activeTab === "03" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-black text-slate-900">วิเคราะห์แบบทดสอบอัตนัย (Essay Test)</h2>
                <p className="text-xs text-slate-500">
                  คำนวณค่าความยากง่าย (P), ค่าอำนาจจำแนก (r / D) ด้วยเทคนิคกลุ่มสูง-กลุ่มต่ำ และความเชื่อมั่น Cronbach&apos;s Alpha (α)
                </p>
              </div>
              <div className="text-xs text-slate-400 font-medium">
                <span>หน้าหลัก</span> &gt; <span>เมนู</span> &gt; <span className="text-slate-600 font-bold">วิเคราะห์ข้อสอบอัตนัย</span>
              </div>
            </div>

            {/* Settings & Toolbar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700">ชื่อแบบทดสอบอัตนัย</label>
                  <input
                    type="text"
                    value={essayTitle}
                    onChange={(e) => setEssayTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">เทคนิคแบ่งกลุ่มสูง-ต่ำ</label>
                  <select
                    value={essayGroupRatio}
                    onChange={(e) => setEssayGroupRatio(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value={0.27}>27% (Kelley - มาตรฐาน)</option>
                    <option value={0.30}>30%</option>
                    <option value={0.33}>33% (1 ใน 3)</option>
                    <option value={0.50}>50% (มัธยฐาน)</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextQ = essayMaxScores.length + 1;
                      setEssayMaxScores((prev) => [...prev, 10]);
                      setEssayResponses((prev) =>
                        prev.map((s) => ({ ...s, scores: [...s.scores, 5] }))
                      );
                      setSelectedEssayItems((prev) => [...prev, nextQ]);
                    }}
                    className="flex-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white py-2 text-xs font-bold cursor-pointer"
                  >
                    + เพิ่มข้อสอบ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEssayResponses((prev) => [
                        ...prev,
                        {
                          studentId: `E${String(prev.length + 1).padStart(2, "0")}`,
                          studentName: `คนที่ ${prev.length + 1}`,
                          scores: essayMaxScores.map((m) => Math.round(m * 0.6)),
                        },
                      ]);
                    }}
                    className="flex-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white py-2 text-xs font-bold cursor-pointer"
                  >
                    + เพิ่มผู้เรียน
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEssayPasteBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                    <span>วางคะแนนจาก Excel (Ctrl+V)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => essayFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>นำเข้า Excel / CSV</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportResearchAppendixPDF("essay", essaySummary, evaluatorName)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ / PDF ภาคผนวก</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportSubjectiveWord(essaySummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Word (.docx)</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportSubjectiveExcel(essaySummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              {showEssayPasteBox && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-indigo-900">
                      คัดลอกตารางคะแนนข้อสอบอัตนัยของนักเรียนจาก Excel แล้วกด Ctrl+V ด้านล่าง:
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowEssayPasteBox(false)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800"
                    >
                      ปิดหน้าต่าง
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={essayPasteText}
                    onChange={(e) => setEssayPasteText(e.target.value)}
                    placeholder={"ตัวอย่าง:\nคนที่ 1\t9\t7\t8\t9\nคนที่ 2\t6\t6\t8\t6"}
                    className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplyEssayPaste(essayPasteText)}
                      className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      นำเข้าคะแนนอัตนัยทันที
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ความเชื่อมั่น Cronbach&apos;s α</p>
                <p className="mt-1 font-heading text-2xl font-black text-rose-600 tabular-nums">
                  {(essaySummary.selectedCronbachAlpha ?? essaySummary.cronbachAlpha).toFixed(3)}
                </p>
                <p className="text-[11px] text-slate-400">
                  ทั้งฉบับ ({essaySummary.totalQuestions} ข้อ) = {essaySummary.cronbachAlpha.toFixed(3)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ข้อที่ผ่านเกณฑ์ (0.20 ≤ P ≤ 0.80, r ≥ 0.20)</p>
                <p className="mt-1 font-heading text-2xl font-black text-emerald-600 tabular-nums">
                  {essaySummary.passedCount} / {essaySummary.totalQuestions} ข้อ
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">คะแนนเฉลี่ยรวม (X̄)</p>
                <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                  {essaySummary.meanTotalScore.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ส่วนเบี่ยงเบน (S.D.)</p>
                <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                  {essaySummary.sdTotal.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Interactive Student Essay Score Input Grid */}
            <div
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
              onPaste={(e) => {
                const text = e.clipboardData?.getData("text/plain");
                if (text && (text.includes("\t") || text.includes("\n"))) {
                  e.preventDefault();
                  handleApplyEssayPaste(text);
                }
              }}
            >
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  ตารางกรอกคะแนนข้อสอบอัตนัยรายข้อ (กำหนดคะแนนเต็ม I ในแถวแรก หรือกด Ctrl+V วางจาก Excel)
                </span>
                <span className="text-[11px] text-slate-500">
                  ผู้เรียน {essayResponses.length} คน • กลุ่มสูง/ต่ำกลุ่มละ {essaySummary.groupSize} คน
                </span>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-center text-xs tabular-nums">
                  <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="w-12 px-2 py-2">ลำดับ</th>
                      <th className="w-44 px-3 py-2 text-left">ชื่อ-สกุลผู้เรียน</th>
                      {essayMaxScores.map((_, qIdx) => (
                        <th key={qIdx} className="w-20 px-2 py-2">ข้อที่ {qIdx + 1}</th>
                      ))}
                      <th className="w-20 px-3 py-2 bg-rose-50 text-rose-900">รวม</th>
                    </tr>
                    <tr className="bg-amber-50 border-b border-amber-200 text-amber-900">
                      <td className="px-2 py-1.5 font-bold">เต็ม (I)</td>
                      <td className="px-3 py-1.5 text-left font-bold">คะแนนเต็มรายข้อ</td>
                      {essayMaxScores.map((maxVal, qIdx) => (
                        <td key={qIdx} className="px-1 py-1">
                          <input
                            type="number"
                            min={1}
                            value={maxVal}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 10);
                              setEssayMaxScores((prev) => {
                                const next = [...prev];
                                next[qIdx] = v;
                                return next;
                              });
                            }}
                            className="w-14 rounded border border-amber-400 bg-white px-1 py-0.5 text-center font-mono font-bold text-amber-900"
                          />
                        </td>
                      ))}
                      <td className="px-3 py-1.5 font-mono font-bold">
                        {essayMaxScores.reduce((a, b) => a + b, 0)}
                      </td>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {essayResponses.map((st, sIdx) => {
                      const total = st.scores.reduce((a, b) => a + (b || 0), 0);
                      return (
                        <tr key={sIdx} className="hover:bg-slate-50/70">
                          <td className="px-2 py-1.5 font-mono text-slate-500">{sIdx + 1}</td>
                          <td className="px-3 py-1.5 text-left">
                            <input
                              type="text"
                              value={st.studentName}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEssayResponses((prev) => {
                                  const next = [...prev];
                                  next[sIdx] = { ...next[sIdx], studentName: val };
                                  return next;
                                });
                              }}
                              className="w-full rounded px-1.5 py-0.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:bg-white focus:outline-none"
                            />
                          </td>
                          {essayMaxScores.map((maxVal, qIdx) => (
                            <td key={qIdx} className="px-1 py-1">
                              <input
                                type="number"
                                min={0}
                                max={maxVal}
                                step="any"
                                value={st.scores[qIdx] ?? 0}
                                onChange={(e) => {
                                  const val = Math.min(
                                    maxVal,
                                    Math.max(0, parseFloat(e.target.value) || 0)
                                  );
                                  setEssayResponses((prev) => {
                                    const next = [...prev];
                                    const scores = [...next[sIdx].scores];
                                    scores[qIdx] = val;
                                    next[sIdx] = { ...next[sIdx], scores };
                                    return next;
                                  });
                                }}
                                className="w-14 rounded border border-slate-200 bg-white px-1 py-0.5 text-center font-mono text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                              />
                            </td>
                          ))}
                          <td className="px-3 py-1.5 font-mono font-bold text-rose-900 bg-rose-50/40">
                            {total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Summary Table */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700">
                ตารางสรุปคุณภาพข้อสอบอัตนัยรายข้อ: ความยากง่าย (P) และอำนาจจำแนก (r / D)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-center text-xs tabular-nums">
                  <thead className="bg-slate-100/60 font-bold text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="w-12 px-2 py-2">เลือก</th>
                      <th className="px-3 py-2">ข้อที่</th>
                      <th className="px-3 py-2">คะแนนเต็ม (I)</th>
                      <th className="px-3 py-2">ΣX_H (กลุ่มสูง)</th>
                      <th className="px-3 py-2">ΣX_L (กลุ่มต่ำ)</th>
                      <th className="px-3 py-2">ความยาก (P)</th>
                      <th className="px-3 py-2">อำนาจจำแนก (r)</th>
                      <th className="px-3 py-2">ผลการประเมิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {essaySummary.items.map((it) => {
                      const isSel = selectedEssayItems.includes(it.itemNo);
                      return (
                        <tr key={it.itemNo} className="hover:bg-slate-50/50">
                          <td className="px-2 py-2">
                            <input
                              type="checkbox"
                              checked={isSel}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedEssayItems((prev) => [...prev, it.itemNo]);
                                } else {
                                  setSelectedEssayItems((prev) =>
                                    prev.filter((no) => no !== it.itemNo)
                                  );
                                }
                              }}
                              className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-800">ข้อ {it.itemNo}</td>
                          <td className="px-3 py-2 font-mono">{it.maxScore}</td>
                          <td className="px-3 py-2 font-mono">{it.sumHigh}</td>
                          <td className="px-3 py-2 font-mono">{it.sumLow}</td>
                          <td className="px-3 py-2 font-mono font-bold">
                            {(it.p3 ?? it.p).toFixed(3)} ({it.pInterpretation})
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-indigo-700">
                            {(it.d3 ?? it.d).toFixed(3)} ({it.dInterpretation})
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                it.isPassed ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {it.conclusion}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* 04 SURVEY / QUESTIONNAIRE MODULE                                  */}
        {/* ================================================================= */}
        {activeTab === "04" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-black text-slate-900">วิเคราะห์คุณภาพแบบสอบถาม (Questionnaire / Rating Scale)</h2>
                <p className="text-xs text-slate-500">
                  คำนวณค่าเฉลี่ย (Mean), S.D., อำนาจจำแนกรายข้อ Corrected Item-Total Correlation (r) พร้อมทดสอบ t-test และ Cronbach&apos;s Alpha (α)
                </p>
              </div>
              <div className="text-xs text-slate-400 font-medium">
                <span>หน้าหลัก</span> &gt; <span>เมนู</span> &gt; <span className="text-slate-600 font-bold">วิเคราะห์แบบสอบถาม</span>
              </div>
            </div>

            {/* Settings & Toolbar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700">ชื่อแบบสอบถาม (Rating Scale)</label>
                  <input
                    type="text"
                    value={surveyTitle}
                    onChange={(e) => setSurveyTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">มาตรวัด (Rating Scale)</label>
                  <select
                    value={surveyScalePoints}
                    onChange={(e) => setSurveyScalePoints(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value={5}>5 ระดับ (Likert 5-Point มาตรฐาน)</option>
                    <option value={4}>4 ระดับ (4-Point Scale)</option>
                    <option value={7}>7 ระดับ (7-Point Scale)</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextQ = surveyQuestions.length + 1;
                      setSurveyQuestions((prev) => [...prev, `ข้อที่ ${nextQ}: รายการประเมินข้อที่ ${nextQ}`]);
                      setSurveyResponses((prev) =>
                        prev.map((r) => ({ ...r, ratings: [...r.ratings, 4] }))
                      );
                      setSelectedSurveyItems((prev) => [...prev, nextQ]);
                    }}
                    className="flex-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white py-2 text-xs font-bold cursor-pointer"
                  >
                    + เพิ่มข้อคำถาม
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSurveyResponses((prev) => [
                        ...prev,
                        {
                          respondentId: `R${String(prev.length + 1).padStart(2, "0")}`,
                          respondentName: `ผู้ตอบที่ ${prev.length + 1}`,
                          ratings: Array(surveyQuestions.length).fill(4),
                        },
                      ]);
                    }}
                    className="flex-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white py-2 text-xs font-bold cursor-pointer"
                  >
                    + เพิ่มผู้ตอบ
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSurveyPasteBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                    <span>วางข้อมูลจาก Excel (Ctrl+V)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => surveyFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>นำเข้า Excel / CSV</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportResearchAppendixPDF("survey", surveySummary, evaluatorName)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ / PDF ภาคผนวก</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportSurveyWord(surveySummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Word (.docx)</span>
                  </button>
                  <button
                    disabled={isExporting}
                    onClick={() => runExport(() => exportSurveyExcel(surveySummary, evaluatorName))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              {showSurveyPasteBox && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-indigo-900">
                      คัดลอกตารางระดับความพึงพอใจ (1-5) จาก Excel แล้วกด Ctrl+V ด้านล่าง:
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSurveyPasteBox(false)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800"
                    >
                      ปิดหน้าต่าง
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={surveyPasteText}
                    onChange={(e) => setSurveyPasteText(e.target.value)}
                    placeholder={"ตัวอย่าง:\nคนที่ 1\t4\t4\t2\t4\t2\nคนที่ 2\t3\t2\t3\t3\t2"}
                    className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplySurveyPaste(surveyPasteText)}
                      className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      นำเข้าข้อมูลแบบสอบถามทันที
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ความเชื่อมั่น Cronbach&apos;s α</p>
                <p className="mt-1 font-heading text-2xl font-black text-cyan-600 tabular-nums">
                  {(surveySummary.selectedCronbachAlpha ?? surveySummary.cronbachAlpha).toFixed(3)}
                </p>
                <p className="text-[11px] text-slate-400">{surveySummary.alphaInterpretation}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ข้อคำถามที่ผ่านเกณฑ์</p>
                <p className="mt-1 font-heading text-2xl font-black text-emerald-600 tabular-nums">
                  {surveySummary.passedCount} / {surveySummary.totalQuestions} ข้อ
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ค่าเฉลี่ยรวมทั้งฉบับ</p>
                <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                  {surveySummary.meanTotalScore.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">ส่วนเบี่ยงเบน (S.D.)</p>
                <p className="mt-1 font-heading text-2xl font-black text-slate-800 tabular-nums">
                  {surveySummary.sdTotal.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Interactive Respondent Rating Input Grid */}
            <div
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
              onPaste={(e) => {
                const text = e.clipboardData?.getData("text/plain");
                if (text && (text.includes("\t") || text.includes("\n"))) {
                  e.preventDefault();
                  handleApplySurveyPaste(text);
                }
              }}
            >
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  ตารางกรอกคะแนนแบบสอบถามรายคน (ระดับ 1 ถึง {surveyScalePoints} • รองรับการกดวาง Ctrl+V จาก Excel)
                </span>
                <span className="text-[11px] text-slate-500">
                  ผู้ตอบ {surveyResponses.length} คน • {surveyQuestions.length} ข้อคำถาม
                </span>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-center text-xs tabular-nums">
                  <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="w-12 px-2 py-2">คนที่</th>
                      <th className="w-36 px-3 py-2 text-left">รหัส / ผู้ตอบ</th>
                      {surveyQuestions.map((_, qIdx) => (
                        <th key={qIdx} className="w-16 px-1 py-2">ข้อ {qIdx + 1}</th>
                      ))}
                      <th className="w-20 px-2 py-2 bg-cyan-50 text-cyan-900">รวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {surveyResponses.map((resp, rIdx) => {
                      const total = resp.ratings.reduce((a, b) => a + (b || 0), 0);
                      return (
                        <tr key={rIdx} className="hover:bg-slate-50/70">
                          <td className="px-2 py-1.5 font-mono text-slate-500">{rIdx + 1}</td>
                          <td className="px-3 py-1.5 text-left font-medium text-slate-700">
                            {resp.respondentName || resp.respondentId}
                          </td>
                          {surveyQuestions.map((_, qIdx) => (
                            <td key={qIdx} className="px-1 py-1">
                              <input
                                type="number"
                                min={1}
                                max={surveyScalePoints}
                                value={resp.ratings[qIdx] ?? 3}
                                onChange={(e) => {
                                  const val = Math.min(
                                    surveyScalePoints,
                                    Math.max(1, parseInt(e.target.value, 10) || 1)
                                  );
                                  setSurveyResponses((prev) => {
                                    const next = [...prev];
                                    const ratings = [...next[rIdx].ratings];
                                    ratings[qIdx] = val;
                                    next[rIdx] = { ...next[rIdx], ratings };
                                    return next;
                                  });
                                }}
                                className="w-12 rounded border border-slate-200 bg-white px-1 py-0.5 text-center font-mono text-xs font-bold text-slate-800 focus:border-cyan-500 focus:outline-none"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1.5 font-mono font-bold text-cyan-900 bg-cyan-50/40">
                            {total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Results Table */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-xs text-slate-700">
                  ตารางผลการวิเคราะห์รายข้อ: ค่าเฉลี่ย (X̄), S.D., Corrected Item-Total Correlation (r) และ t-test
                </span>
                <span className="text-[11px] text-slate-500">
                  * มีนัยสำคัญทางสถิติที่ระดับ .05
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-slate-100/60 font-bold text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="w-12 px-2 py-2 text-center">เลือก</th>
                      <th className="w-12 px-3 py-2 text-center">ข้อ</th>
                      <th className="px-3 py-2">ข้อคำถามแบบสอบถาม</th>
                      <th className="w-20 px-3 py-2 text-center">X̄ (Mean)</th>
                      <th className="w-20 px-3 py-2 text-center">S.D.</th>
                      <th className="w-24 px-3 py-2 text-center">ระดับค่าเฉลี่ย</th>
                      <th className="w-24 px-3 py-2 text-center">อำนาจจำแนก (r)</th>
                      <th className="w-20 px-3 py-2 text-center">ค่า t</th>
                      <th className="w-28 px-3 py-2 text-center">ผลการประเมิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {surveySummary.items.map((it, qIdx) => {
                      const isSel = selectedSurveyItems.includes(it.itemNo);
                      return (
                        <tr key={it.itemNo} className="hover:bg-slate-50/50">
                          <td className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={isSel}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedSurveyItems((prev) => [...prev, it.itemNo]);
                                } else {
                                  setSelectedSurveyItems((prev) =>
                                    prev.filter((no) => no !== it.itemNo)
                                  );
                                }
                              }}
                              className="w-4 h-4 rounded text-cyan-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2 text-center font-bold text-slate-600">{it.itemNo}</td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={surveyQuestions[qIdx] || it.questionText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSurveyQuestions((prev) => {
                                  const next = [...prev];
                                  next[qIdx] = val;
                                  return next;
                                });
                              }}
                              className="w-full rounded border border-transparent px-1.5 py-0.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-center font-mono font-bold">{it.mean.toFixed(2)}</td>
                          <td className="px-3 py-2 text-center font-mono">{it.sd.toFixed(2)}</td>
                          <td className="px-3 py-2 text-center text-[11px] font-bold text-slate-600">
                            {it.levelInterpretation}
                          </td>
                          <td className="px-3 py-2 text-center font-mono font-bold text-cyan-700">
                            {it.itemTotalR.toFixed(3)}
                            {it.isSignificant05 ? "*" : ""}
                          </td>
                          <td className="px-3 py-2 text-center font-mono text-slate-600">
                            {it.tStat !== undefined ? it.tStat.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                it.isPassed ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {it.conclusion}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* 05 MANUAL & STATISTICAL GUIDELINES MODULE                         */}
        {/* ================================================================= */}
        {activeTab === "05" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-xl font-black text-slate-900">
                คู่มือการใช้งานและเกณฑ์สถิติการวิเคราะห์เครื่องมือวิจัย (Manual)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                สรุปสูตรคำนวณ เกณฑ์การแปลผล และแนวทางการเขียนรายงานบทที่ 3-4 ในงานวิจัยและ วPA
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white text-xs font-bold">1</span>
                  เกณฑ์การแปลผลค่าความยากง่าย (p)
                </h3>
                <ul className="text-xs space-y-1.5 text-slate-600">
                  <li>• <strong className="text-slate-800">0.81 - 1.00:</strong> ข้อสอบง่ายมาก (ควรตัดทิ้งหรือปรับปรุง)</li>
                  <li>• <strong className="text-slate-800">0.60 - 0.80:</strong> ค่อนข้างง่าย (ใช้ได้)</li>
                  <li>• <strong className="text-emerald-700">0.40 - 0.59:</strong> ความยากพอเหมาะ (ดีมาก แนะนำ)</li>
                  <li>• <strong className="text-slate-800">0.20 - 0.39:</strong> ค่อนข้างยาก (ใช้ได้)</li>
                  <li>• <strong className="text-slate-800">0.00 - 0.19:</strong> ยากมาก (ควรปรับปรุงหรือตัดทิ้ง)</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white text-xs font-bold">2</span>
                  เกณฑ์การแปลผลค่าอำนาจจำแนก (r)
                </h3>
                <ul className="text-xs space-y-1.5 text-slate-600">
                  <li>• <strong className="text-emerald-700">0.40 ขึ้นไป:</strong> จำแนกได้ดีมาก (คัดเลือกไว้ใช้)</li>
                  <li>• <strong className="text-slate-800">0.30 - 0.39:</strong> จำแนกได้ดี (คัดเลือกไว้ใช้)</li>
                  <li>• <strong className="text-slate-800">0.20 - 0.29:</strong> จำแนกได้พอใช้ (ต้องพิจารณาประกอบ)</li>
                  <li>• <strong className="text-rose-600">ต่ำกว่า 0.20:</strong> จำแนกไม่ได้ (ต้องตัดทิ้งหรือแก้ไข)</li>
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-2">
              <h3 className="text-sm font-bold text-indigo-900">
                ตัวอย่างการเขียนรายงานในบทที่ 3 (วิธีดำเนินการวิจัย)
              </h3>
              <p className="text-xs text-indigo-800 leading-relaxed font-serif bg-white p-4 rounded-lg border border-indigo-200">
                "ผู้วิจัยได้นำแบบทดสอบวัดผลสัมฤทธิ์ทางการเรียนไปทดลองใช้ (Try out) กับผู้เรียนที่มีลักษณะใกล้เคียงกับกลุ่มตัวอย่าง จำนวน 20 คน 
                แล้วนำผลการทดสอบมาวิเคราะห์หาค่าความยากง่าย (p) และค่าอำนาจจำแนก (r) เป็นรายข้อ โดยใช้เทคนิคการแบ่งกลุ่มสูง-กลุ่มต่ำ 27% (Kelly's Method) 
                พบว่ามีข้อสอบที่ผ่านเกณฑ์จำนวน {mcSummary.passedCount} ข้อ โดยมีค่าความยาก (p) อยู่ระหว่าง {Math.min(...mcSummary.items.map(it => it.p)).toFixed(2)} ถึง {Math.max(...mcSummary.items.map(it => it.p)).toFixed(2)} 
                และมีค่าอำนาจจำแนก (r) อยู่ระหว่าง {Math.min(...mcSummary.items.map(it => it.r)).toFixed(2)} ถึง {Math.max(...mcSummary.items.map(it => it.r)).toFixed(2)} 
                และเมื่อนำข้อสอบที่ผ่านเกณฑ์มาวิเคราะห์ค่าความเชื่อมั่นทั้งฉบับด้วยวิธีของคูเดอร์-ริชาร์ดสัน (KR-20) พบว่ามีค่าความเชื่อมั่นเท่ากับ {mcSummary.kr20.toFixed(2)} 
                ซึ่งถือว่าเครื่องมือมีความเชื่อมั่นอยู่ในระดับสูง สามารถนำไปใช้เก็บรวบรวมข้อมูลจริงได้"
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
