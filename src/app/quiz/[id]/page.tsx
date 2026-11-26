"use client";

// 📌 หน้าที่: หน้าสอบออนไลน์สำหรับนักเรียน (Student Quiz Portal)
// - ปลอดภัย: โหลดข้อสอบแบบซ่อนเฉลยจากเซิร์ฟเวอร์ (Cheat-Proof)
// - ตรวจจับสลับแท็บ (Tab Switch Guard) แจ้งเตือนเมื่อนักเรียนแอบเปิดหน้าอื่น
// - นับเวลาถอยหลัง พร้อมส่งคำตอบอัตโนมัติเมื่อหมดเวลา
// - ตรวจคำตอบอัตโนมัติ พร้อมแสดงคะแนนและเฉลยละเอียดหลังส่ง

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  type QuizResult,
  getWorksheet,
  gradeQuiz,
  saveAttempt,
  cleanChoiceText,
  type QuizAttempt,
} from "@/lib/worksheet-engine";
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Send,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Volume2,
  PenTool,
} from "lucide-react";
import { speakWorksheetText } from "@/lib/worksheet-studio-data";
import WorksheetDrawingCanvas from "@/components/worksheet/WorksheetDrawingCanvas";

type QuizState = "info" | "quiz" | "result";

export default function QuizPage() {
  const params = useParams();
  const rawId = params?.id;
  const worksheetId = Array.isArray(rawId) ? rawId[0] : (rawId as string) || "";

  const [ws, setWs] = useState<any | null>(null);
  const [state, setState] = useState<QuizState>("info");
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [roomNo, setRoomNo] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [tabSwitches, setTabSwitches] = useState(0);
  const [showCheatWarning, setShowCheatWarning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [showScratchpad, setShowScratchpad] = useState(false);

  const startTimeRef = useRef(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // ─── 1. โหลดข้อมูลข้อสอบ (ลองจาก Server ก่อน ถ้าไม่มีใช้ LocalStorage) ───
  useEffect(() => {
    if (!worksheetId) return;

    let isMounted = true;
    async function loadData() {
      try {
        const res = await fetch(`/api/ai-worksheet?id=${encodeURIComponent(worksheetId)}`);
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.worksheet && isMounted) {
            setWs(json.worksheet);
            if (json.worksheet.timerMinutes && json.worksheet.timerMinutes > 0) {
              setTimeLeft(json.worksheet.timerMinutes * 60);
            }
            setLoading(false);
            return;
          }
        }
      } catch {
        /* fallback to local storage */
      }

      // Fallback to client-side localStorage
      const localWs = getWorksheet(worksheetId);
      if (localWs && isMounted) {
        setWs(localWs);
        if (localWs.timerMinutes && localWs.timerMinutes > 0) {
          setTimeLeft(localWs.timerMinutes * 60);
        }
        setLoading(false);
      } else if (isMounted) {
        setNotFound(true);
        setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [worksheetId]);

  // ─── 2. ตรวจจับการสลับแท็บ / ย่อหน้าจอ (Tab-Switch Shield) ───
  useEffect(() => {
    if (state !== "quiz") return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitches((prev) => {
          const next = prev + 1;
          setShowCheatWarning(true);
          setTimeout(() => setShowCheatWarning(false), 4000);
          return next;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [state]);

  // ─── 3. ระบบจับเวลาถอยหลัง (Live Countdown Timer) ───
  useEffect(() => {
    if (state !== "quiz" || !ws?.timerMinutes || ws.timerMinutes <= 0) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, ws]);

  // ─── เริ่มทำข้อสอบ ───
  const startQuiz = () => {
    if (!studentName.trim()) return;
    startTimeRef.current = Date.now();
    setState("quiz");
  };

  // ─── ส่งคำตอบ (Submit Quiz) ───
  const handleSubmit = useCallback(async () => {
    if (!ws || submitted) return;
    setSubmitted(true);

    if (timerRef.current) clearInterval(timerRef.current);

    const timeTaken = Math.round((Date.now() - (startTimeRef.current || Date.now())) / 1000);

    // 1. ลองส่งให้ Server ตรวจและบันทึกคะแนน
    try {
      const res = await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit-quiz",
          worksheetId: ws.id,
          studentName: studentName.trim(),
          studentId: studentId.trim(),
          roomNo: roomNo.trim(),
          answers,
          tabSwitches,
          timeTakenSeconds: timeTaken,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.result) {
          setResult(json.result);
          setState("result");
          return;
        }
      }
    } catch {
      /* fallback to local grading */
    }

    // 2. Fallback ตรวจฝั่ง Client
    const graded = gradeQuiz(ws, answers);
    graded.tabSwitches = tabSwitches;
    graded.flaggedSuspicious = tabSwitches >= 3;

    const attempt: QuizAttempt = {
      worksheetId: ws.id,
      studentName: studentName.trim(),
      studentId: studentId.trim(),
      roomNo: roomNo.trim(),
      answers,
      tabSwitches,
      flaggedSuspicious: tabSwitches >= 3,
      score: graded.score,
      totalQuestions: graded.totalQuestions,
      submittedAt: new Date().toISOString(),
      timeTakenSeconds: timeTaken,
    };

    saveAttempt(attempt);
    setResult(graded);
    setState("result");
  }, [ws, answers, tabSwitches, studentName, studentId, roomNo, submitted]);

  const selectAnswer = (qIdx: number, choice: string) => {
    setAnswers((prev) => ({ ...prev, [qIdx]: choice }));
  };

  const CHOICE_LABELS = ["ก", "ข", "ค", "ง"];

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // ═══════════════════════════════════════
  // LOADING / NOT FOUND
  // ═══════════════════════════════════════
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-amber-900">กำลังโหลดข้อสอบ...</p>
        </div>
      </div>
    );
  }

  if (notFound || !ws) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl p-8 max-w-md w-full text-center space-y-4">
          <div className="text-6xl">📝</div>
          <h1 className="text-xl font-bold">ไม่พบข้อสอบชุดนี้</h1>
          <p className="text-sm opacity-60">
            ลิงก์ข้อสอบอาจไม่ถูกต้อง หรือครูผู้สอนอาจยังไม่ได้เผยแพร่
          </p>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════
  // 1. INFO SCREEN
  // ═══════════════════════════════════════
  if (state === "info") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 flex items-center justify-center p-4">
        <div className="bg-white/95 backdrop-blur rounded-3xl shadow-xl border p-8 max-w-md w-full space-y-6">
          <div className="text-center">
            <div className="text-5xl mb-3">📝</div>
            <h1 className="text-2xl font-bold text-gray-900">{ws.title}</h1>
            <div className="flex flex-wrap justify-center gap-2 mt-3">
              <span className="text-xs px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full font-medium">
                {ws.totalQuestions} ข้อ
              </span>
              <span className="text-xs px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full font-medium">
                {ws.totalPoints} คะแนน
              </span>
              {ws.timerMinutes && ws.timerMinutes > 0 && (
                <span className="text-xs px-2.5 py-1 bg-rose-100 text-rose-800 rounded-full font-medium flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {ws.timerMinutes} นาที
                </span>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1 block text-gray-700">
                ชื่อเล่น หรือชื่อที่ใช้แสดง <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="w-full px-4 py-3 rounded-2xl border-2 border-gray-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none text-lg transition-all"
                placeholder="เช่น น้องต้นกล้า"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                maxLength={40}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium mb-1 block text-gray-700">เลขที่</label>
                <input
                  type="text"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-gray-200 focus:border-amber-400 outline-none transition-all"
                  placeholder="เช่น 12"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  maxLength={10}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block text-gray-700">ห้อง</label>
                <input
                  type="text"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-gray-200 focus:border-amber-400 outline-none transition-all"
                  placeholder="เช่น 1"
                  value={roomNo}
                  onChange={(e) => setRoomNo(e.target.value)}
                  maxLength={10}
                />
              </div>
            </div>
          </div>

          <button
            onClick={startQuiz}
            disabled={!studentName.trim()}
            className="w-full py-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-lg rounded-2xl shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            เริ่มทำข้อสอบ ✏️
          </button>

          <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200/60 text-xs text-amber-800 space-y-1">
            <div className="font-semibold flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> คำแนะนำสำหรับนักเรียน:
            </div>
            <p>• อ่านโจทย์และเลือกคำตอบที่ถูกต้องที่สุด</p>
            <p>• ระบบมีระบบตรวจจับการสลับหน้าจอ (Tab-Switch Shield)</p>
            {ws.timerMinutes && ws.timerMinutes > 0 && (
              <p>• เมื่อหมดเวลา ระบบจะส่งคำตอบทันที</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════
  // 2. QUIZ SCREEN
  // ═══════════════════════════════════════
  if (state === "quiz") {
    const q = ws.questions[currentQ];
    const answeredCount = Object.keys(answers).length;

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 pb-16">
        {/* Anti-cheat banner warning */}
        {showCheatWarning && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-red-600 text-white px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-sm font-bold animate-bounce">
            <AlertTriangle className="w-4 h-4" />
            ตรวจพบการสลับหน้าจอ! ระบบได้บันทึกการกระทำนี้ไว้แล้ว ({tabSwitches} ครั้ง)
          </div>
        )}

        {/* Top Sticky Bar */}
        <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b shadow-sm px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-gray-800">
                ข้อที่ {currentQ + 1}
              </span>
              <span className="text-xs text-gray-500">
                จาก {ws.totalQuestions} ข้อ
              </span>
            </div>

            <div className="flex items-center gap-3">
              {tabSwitches > 0 && (
                <span className="text-xs px-2.5 py-1 bg-red-100 text-red-700 rounded-full flex items-center gap-1 font-medium">
                  <AlertTriangle className="w-3 h-3" /> สลับแท็บ {tabSwitches}
                </span>
              )}
              {ws.timerMinutes && ws.timerMinutes > 0 && (
                <span className={`font-mono font-bold text-base flex items-center gap-1 px-3 py-1 rounded-full ${timeLeft <= 30 ? "bg-red-100 text-red-600 animate-pulse" : "bg-gray-100 text-gray-700"}`}>
                  <Clock className="w-4 h-4" />
                  {formatTime(timeLeft)}
                </span>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="max-w-2xl mx-auto mt-2.5">
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all duration-300"
                style={{ width: `${(answeredCount / ws.totalQuestions) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Question Container */}
        <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
          <div className="bg-white rounded-3xl shadow-lg border p-6 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 flex-1">
                <span className="shrink-0 w-10 h-10 bg-amber-100 text-amber-800 rounded-2xl flex items-center justify-center text-lg font-bold">
                  {q.questionNumber}
                </span>
                <p className="text-lg font-semibold leading-relaxed pt-1 text-gray-900">
                  {q.questionText}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    speakWorksheetText(
                      `ข้อที่ ${q.questionNumber}. ${q.questionText}. ตัวเลือก. ก. ${cleanChoiceText(q.choices[0])}. ข. ${cleanChoiceText(q.choices[1])}. ค. ${cleanChoiceText(q.choices[2])}. ง. ${cleanChoiceText(q.choices[3])}`
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1 transition-all"
                  title="ฟังเสียงอ่านโจทย์"
                >
                  <Volume2 className="w-4 h-4" /> ฟังเสียง
                </button>
                <button
                  type="button"
                  onClick={() => setShowScratchpad(!showScratchpad)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all border ${
                    showScratchpad
                      ? "bg-pink-600 text-white border-pink-600"
                      : "bg-white text-pink-700 border-pink-200 hover:bg-pink-50"
                  }`}
                  title="เปิดกระดานทดเลข/วาดเขียนบน iPad"
                >
                  <PenTool className="w-4 h-4" /> {showScratchpad ? "ซ่อนกระดาน" : "🖍️ ทดเลข/วาด"}
                </button>
              </div>
            </div>

            {showScratchpad && (
              <WorksheetDrawingCanvas
                height={240}
                title={`กระดานทดเลข & วาดเขียนข้อที่ ${q.questionNumber} (รองรับปากกา iPad / นิ้วสัมผัส)`}
              />
            )}

            {/* Diagram / Image */}
            {q.svgContent && (
              <div
                className={`py-3 my-2 rounded-2xl bg-slate-50 border p-3 overflow-x-auto ${
                  q.imageAlign === "left"
                    ? "text-left"
                    : q.imageAlign === "right"
                    ? "text-right"
                    : "text-center flex justify-center"
                }`}
                dangerouslySetInnerHTML={{
                  __html: q.svgContent
                    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
                    .replace(/<(iframe|object|embed|foreignObject)[\s\S]*?>[\s\S]*?<\/\1>/gi, "")
                    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
                    .replace(/javascript\s*:/gi, ""),
                }}
              />
            )}
            {q.imageUrl && (
              <div
                className={`my-3 ${
                  q.imageAlign === "left"
                    ? "text-left"
                    : q.imageAlign === "right"
                    ? "text-right"
                    : "text-center flex justify-center"
                }`}
              >
                <img
                  src={q.imageUrl}
                  alt={`ภาพประกอบข้อที่ ${q.questionNumber}`}
                  className="max-h-64 max-w-full rounded-2xl border shadow-xs object-contain"
                />
              </div>
            )}

            <div className="space-y-3">
              {q.choices.map((choice: string, ci: number) => {
                const label = CHOICE_LABELS[ci];
                const isSelected = answers[currentQ] === label;
                return (
                  <button
                    key={ci}
                    onClick={() => selectAnswer(currentQ, label)}
                    className={`w-full text-left px-5 py-4 rounded-2xl border-2 transition-all flex items-center ${isSelected
                      ? "border-amber-500 bg-amber-50/80 shadow-md"
                      : "border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50/60"
                      }`}
                  >
                    <span className={`inline-flex items-center justify-center w-8 h-8 rounded-xl mr-3 text-sm font-bold shrink-0 transition-all ${isSelected
                      ? "bg-amber-500 text-white shadow-sm"
                      : "bg-gray-100 text-gray-700"
                      }`}>
                      {label}
                    </span>
                    <span className="text-base text-gray-800">{cleanChoiceText(choice)}</span>
                  </button>
                );
              })}
            </div>

            {/* Nav Buttons */}
            <div className="flex items-center justify-between pt-4 border-t">
              <button
                onClick={() => setCurrentQ((p) => Math.max(0, p - 1))}
                disabled={currentQ === 0}
                className="px-4 py-2.5 rounded-xl border text-sm font-medium disabled:opacity-30 hover:bg-gray-50 transition-all flex items-center gap-1 text-gray-700"
              >
                <ChevronLeft className="w-4 h-4" /> ก่อนหน้า
              </button>

              {currentQ < ws.totalQuestions - 1 ? (
                <button
                  onClick={() => setCurrentQ((p) => Math.min(ws.totalQuestions - 1, p + 1))}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold transition-all flex items-center gap-1 shadow-sm"
                >
                  ถัดไป <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={submitted}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-all flex items-center gap-2 shadow-md disabled:opacity-50"
                >
                  <Send className="w-4 h-4" /> ส่งคำตอบทั้งหมด
                </button>
              )}
            </div>

            {/* Question Quick Jump Dots */}
            <div className="flex flex-wrap gap-2 justify-center pt-3 border-t">
              {ws.questions.map((_: any, i: number) => (
                <button
                  key={i}
                  onClick={() => setCurrentQ(i)}
                  className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${i === currentQ
                    ? "bg-amber-500 text-white shadow-md scale-110"
                    : answers[i]
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════
  // 3. RESULT SCREEN
  // ═══════════════════════════════════════
  if (state === "result" && result) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 p-4 pb-16">
        <div className="max-w-2xl mx-auto space-y-6 py-6">
          {/* Card ผลคะแนน */}
          <div className="bg-white rounded-3xl shadow-xl border p-8 text-center space-y-4">
            <div className="text-6xl">{result.percentage >= 80 ? "🏆" : result.percentage >= 60 ? "🎉" : "📖"}</div>
            <h1 className="text-2xl font-bold text-gray-900">{result.grade}</h1>
            <div className="text-5xl font-black text-amber-600">
              {result.score}<span className="text-2xl opacity-40 font-normal">/{result.totalQuestions}</span>
            </div>
            <p className="text-gray-600">
              ได้ {result.earnedPoints} จากคะแนนเต็ม {result.totalPoints} คะแนน ({result.percentage}%)
            </p>

            {result.flaggedSuspicious && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm flex items-center gap-2 justify-center">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                มีรายงานการสลับหน้าจอระหว่างสอบ {result.tabSwitches} ครั้ง
              </div>
            )}
          </div>

          {/* รายละเอียดเฉลย */}
          <div className="space-y-4">
            <h2 className="font-bold text-xl text-gray-900 px-1">เฉลยและคำอธิบายละเอียด</h2>
            {result.details.map((d, idx) => (
              <div
                key={idx}
                className={`bg-white rounded-2xl shadow-sm border p-5 transition-all ${d.isCorrect ? "border-l-4 border-l-emerald-500" : "border-l-4 border-l-rose-500"}`}
              >
                <div className="flex items-start gap-2.5 mb-2.5">
                  {d.isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="font-semibold text-gray-900 leading-snug">
                    ข้อที่ {d.questionNumber}: {d.questionText}
                  </div>
                </div>

                <div className="ml-7 text-sm space-y-1.5">
                  <div className="text-gray-700">
                    คำตอบของคุณ: <span className={`font-bold ${d.isCorrect ? "text-emerald-600" : "text-rose-600"}`}>{d.studentAnswer || "-"}</span>
                  </div>
                  {!d.isCorrect && (
                    <div className="text-gray-700">
                      คำตอบที่ถูกต้อง: <span className="font-bold text-emerald-600">{d.correctAnswer}</span>
                    </div>
                  )}
                  <div className="p-3 bg-blue-50/80 rounded-xl text-blue-900 text-xs mt-2 border border-blue-100">
                    💡 <strong>คำอธิบาย:</strong> {d.explanation}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
