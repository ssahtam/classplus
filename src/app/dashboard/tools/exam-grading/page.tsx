"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Camera,
  Upload,
  Download,
  RotateCcw,
  Plus,
  Trash2,
  FileSpreadsheet,
  Award,
  Sparkles,
  Edit3,
  Check,
  AlertTriangle,
  X,
  FileText,
  Search,
  Sliders,
  Save,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import { sound } from "@/lib/sound";
import {
  scanAnswerSheetCanvas,
  createSimulatedAnswerSheetDataUrl,
  type OMRScanResult,
  type OMRQuestionResult,
  type OMRTemplateId,
} from "@/lib/omr-scanner-engine";
import {
  analyzeExamResults,
  exportItemAnalysisExcel,
  type StudentExamRecord,
} from "@/lib/item-analysis-engine";
import {
  SHARED_DEMO_CLASSROOM,
  getStoredDemoStudents,
  getStoredDemoClassrooms,
  type DemoClassroomItem,
} from "@/lib/demo-classroom-data";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { useAuthUserId } from "@/lib/auth-identity";
import {
  getLinkedExam,
  getActiveLinkedExam,
  fetchLinkedExamFromServer,
  saveLinkedExam,
  parseExamQrText,
  detectExamQrFromCanvas,
  type LinkedExamConfig,
} from "@/lib/exam-link";
import {
  validateGradebookSync,
  syncExamToGradebookStorage,
  commitScoredStudent,
  type ExamRecordSource,
  type ScoredStudent,
} from "@/lib/omr-gradebook-guard";

export type { ScoredStudent };

export default function ExamGradingWorkspacePage() {
  const router = useRouter();
  const { profile } = useTeacherProfile();
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [choiceCount, setChoiceCount] = useState<number>(4);
  const [passingScore, setPassingScore] = useState<number>(10);
  const [examTitle, setExamTitle] = useState("แบบทดสอบวัดผลสัมฤทธิ์ปลายภาคเรียน");
  const [scanEngine, setScanEngine] = useState<"canvas" | "gemini">("gemini");
  const [selectedTemplateId, setSelectedTemplateId] = useState<OMRTemplateId>("simulated-v1");

  // Master Answer Key: array of correct choices (0-indexed)
  const [answerKey, setAnswerKey] = useState<number[]>(() =>
    Array.from({ length: 20 }, (_, i) => i % 4)
  );

  // OMR-2B: เริ่มต้นด้วยตารางว่าง ไม่ใส่คะแนนตัวอย่างล่วงหน้า
  const [students, setStudents] = useState<ScoredStudent[]>([]);

  // OMR-2C1: แหล่งข้อมูลห้องเรียนและบัญชีรายชื่อ (Roster)
  const availableClassrooms: DemoClassroomItem[] = useMemo(() => getStoredDemoClassrooms(), []);
  // B5A: ซิงค์ ปพ.5 เขียนเฉพาะส่วนของบัญชีที่ยืนยันแล้ว
  const authUserId = useAuthUserId();
  const [selectedClassId, setSelectedClassId] = useState<string>(SHARED_DEMO_CLASSROOM.id);

  const currentRoster = useMemo(() => {
    return getStoredDemoStudents().filter((s) => s.classId === selectedClassId);
  }, [selectedClassId]);

  // Scanner States
  const [isScanning, setIsScanning] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Review & Verification Modal State (OMR-2C1 / OMR-2C2)
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [pendingScanResult, setPendingScanResult] = useState<OMRScanResult | null>(null);
  const [editableAnswers, setEditableAnswers] = useState<number[]>([]);
  const [reviewClassId, setReviewClassId] = useState<string>(SHARED_DEMO_CLASSROOM.id);
  const [reviewStudentId, setReviewStudentId] = useState<string | null>(null);
  const [isStudentConfirmed, setIsStudentConfirmed] = useState<boolean>(false);
  const [suggestedStudentNumber, setSuggestedStudentNumber] = useState<number | null>(null);
  const [reviewStudentName, setReviewStudentName] = useState("");
  const [reviewStudentNumber, setReviewStudentNumber] = useState<number>(1);

  // Roster สำหรับห้องเรียนที่กำลังตรวจทานใน Modal
  const reviewClassRoster = useMemo(() => {
    return getStoredDemoStudents().filter((s) => s.classId === reviewClassId);
  }, [reviewClassId]);

  // นักเรียนที่ตรงกับเลขที่ข้อเสนอแนะจากการสแกน (ถ้ามี)
  const suggestedStudent = useMemo(() => {
    const targetNum = suggestedStudentNumber || reviewStudentNumber;
    return reviewClassRoster.find((s) => s.number === targetNum);
  }, [reviewClassRoster, suggestedStudentNumber, reviewStudentNumber]);

  // OMR-2C2: ตรวจจับว่านักเรียนคนนี้มีผลตรวจอยู่ในตารางแล้วหรือไม่
  const isExistingInTable = useMemo(() => {
    if (!reviewStudentId) return false;
    return students.some(
      (s) => s.classId === reviewClassId && s.studentId === reviewStudentId && s.id !== editingRecordId
    );
  }, [students, reviewClassId, reviewStudentId, editingRecordId]);

  // Sync to Gradebook notification & OMR-2B / OMR-2C1 Guard validation
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const syncValidation = useMemo(
    () =>
      validateGradebookSync(students, {
        targetClassId: selectedClassId,
        roster: currentRoster,
      }),
    [students, selectedClassId, currentRoster]
  );

  // 🔗 ชุดข้อสอบที่เชื่อมจาก Answer Sheet Studio
  const [linkedExam, setLinkedExam] = useState<LinkedExamConfig | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const applyLinkedExam = (cfg: LinkedExamConfig, notice?: string) => {
    setLinkedExam(cfg);
    setQuestionCount(cfg.questionCount);
    setChoiceCount(cfg.choiceCount);
    setExamTitle(cfg.title || examTitle);
    setAnswerKey(
      Array.from({ length: cfg.questionCount }, (_, i) =>
        cfg.answerKey[i] !== undefined && cfg.answerKey[i] >= 0 ? cfg.answerKey[i] : 0
      )
    );
    if (notice) setLinkNotice(notice);
  };

  // โหลดชุดข้อสอบจาก ?exam=EX-XXXXX หรือชุดล่าสุดที่สร้างไว้ (รองรับดึงข้ามอุปกรณ์จาก Server)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const examParam = params.get("exam");
    const fromUrl = getLinkedExam(examParam);
    const cfg = fromUrl || getActiveLinkedExam();
    if (cfg) {
      applyLinkedExam(cfg, `โหลดเฉลยชุด ${cfg.examId} (${cfg.subjectName}) จากหน้าสร้างกระดาษคำตอบแล้ว`);
    }
    fetchLinkedExamFromServer(examParam)
      .then((remoteCfg) => {
        if (remoteCfg) {
          applyLinkedExam(
            remoteCfg,
            `ซิงค์เฉลยชุด ${remoteCfg.examId} (${remoteCfg.subjectName}) จากระบบคลาวด์แล้ว`
          );
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // บันทึกเฉลยที่แก้ในหน้านี้กลับไปยังชุดข้อสอบที่เชื่อม (ให้ 2 หน้าตรงกันเสมอ)
  useEffect(() => {
    if (!linkedExam) return;
    if (
      linkedExam.questionCount === questionCount &&
      linkedExam.choiceCount === choiceCount &&
      linkedExam.answerKey.length === answerKey.length &&
      linkedExam.answerKey.every((v, i) => v === answerKey[i])
    ) {
      return;
    }
    const updated: LinkedExamConfig = { ...linkedExam, questionCount, choiceCount, answerKey };
    saveLinkedExam(updated);
    setLinkedExam(updated);
  }, [answerKey, questionCount, choiceCount, linkedExam]);

  const choices = ["ก", "ข", "ค", "ง", "จ"].slice(0, choiceCount);

  // Calculate score helper
  const calculateScore = (ans: number[]) => {
    let sc = 0;
    for (let i = 0; i < questionCount; i++) {
      if (ans[i] !== undefined && ans[i] >= 0 && ans[i] === answerKey[i]) {
        sc++;
      }
    }
    return sc;
  };

  // Current real-time score in review modal
  const reviewScore = useMemo(() => {
    return calculateScore(editableAnswers);
  }, [editableAnswers, answerKey, questionCount]);

  // Clean camera stream on unmount
  useEffect(() => {
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // ─── 1. สแกนด้วยกล้องมือถือ / เว็บแคม ───
  const handleStartCamera = async () => {
    try {
      sound.playPop();
      setIsCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch {
      alert("ไม่สามารถเข้าถึงกล้องได้ กรุณาอนุญาตการใช้งานกล้อง หรือใช้วิธีอัปโหลดภาพแทนครับ");
      setIsCameraActive(false);
    }
  };

  const handleCaptureFromCamera = async () => {
    if (!videoRef.current) return;
    sound.playPop();
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      await processCanvasImage(canvas);
    }
    // Stop camera
    if (video.srcObject) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
    }
    setIsCameraActive(false);
  };

  // ─── 2. สแกนจากไฟล์ภาพถ่าย ───
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sound.playPop();
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          await processCanvasImage(canvas);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // ─── 3. สแกนประมวลผลและเปิดหน้าจอ Review & Verification ───
  const processCanvasImage = async (canvas: HTMLCanvasElement) => {
    setIsScanning(true);
    try {
      // อ่าน QR รหัสชุดข้อสอบบนกระดาษ แล้วโหลดเฉลยที่ถูกต้องอัตโนมัติ
      let activeQuestionCount = questionCount;
      let activeChoiceCount = choiceCount;
      let activeKey = answerKey;
      const qrText = await detectExamQrFromCanvas(canvas);
      const parsed = qrText ? parseExamQrText(qrText) : null;
      if (parsed) {
        let cfg = getLinkedExam(parsed.examId);
        if (!cfg) {
          cfg = await fetchLinkedExamFromServer(parsed.examId);
        }
        if (cfg) {
          applyLinkedExam(cfg, `อ่าน QR บนกระดาษ: ชุด ${cfg.examId} — โหลดเฉลยอัตโนมัติ`);
          activeQuestionCount = cfg.questionCount;
          activeChoiceCount = cfg.choiceCount;
          activeKey = cfg.answerKey.map((v) => (v >= 0 ? v : 0));
        } else if (parsed.decodedAnswerKey && parsed.decodedAnswerKey.length >= parsed.questionCount) {
          const qrRecoveredCfg: LinkedExamConfig = {
            examId: parsed.examId,
            title: `ข้อสอบชุด ${parsed.examId}`,
            subjectName: "รายวิชาทั่วไป",
            classroomName: "ป.5/1",
            schoolName: "",
            questionCount: parsed.questionCount,
            choiceCount: parsed.choiceCount,
            choiceStyle: "thai",
            answerKey: parsed.decodedAnswerKey.slice(0, parsed.questionCount),
            updatedAt: new Date().toISOString(),
          };
          saveLinkedExam(qrRecoveredCfg);
          applyLinkedExam(qrRecoveredCfg, `อ่าน QR บนกระดาษ: ชุด ${parsed.examId} — ถอดรหัสเฉลยอัตโนมัติ`);
          activeQuestionCount = qrRecoveredCfg.questionCount;
          activeChoiceCount = qrRecoveredCfg.choiceCount;
          activeKey = qrRecoveredCfg.answerKey;
        } else {
          activeQuestionCount = parsed.questionCount;
          activeChoiceCount = parsed.choiceCount;
          setLinkNotice(`พบ QR ชุด ${parsed.examId} แต่ไม่พบเฉลยในเครื่องนี้ กรุณาตั้งเฉลยด้วยตนเอง`);
        }
      }

      let scanRes: OMRScanResult;

      if (scanEngine === "gemini") {
        try {
          const imgBase64 = canvas.toDataURL("image/jpeg", 0.85);
          const aiResp = await fetch("/api/ai/omr-scan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageBase64: imgBase64,
              questionCount: activeQuestionCount,
              choiceCount: activeChoiceCount,
              answerKey: activeKey,
            }),
          });
          const aiData = await aiResp.json();
          if (aiData.success && aiData.questions) {
            // กฎ OMR-2A: ป้องกันคะแนนอัตโนมัติ ข้อที่กาซ้ำต้องได้ -1 เสมอ
            const normalizedQuestions = aiData.questions.map((q: any) => {
              const isMultiple = Boolean(q.isMultipleMarked || q.isMultiple);
              const finalChoice = isMultiple ? -1 : (typeof q.detectedChoice === "number" ? q.detectedChoice : -1);
              return {
                ...q,
                detectedChoice: finalChoice,
                choiceLabel: finalChoice >= 0 ? q.choiceLabel : "-",
                isMultipleMarked: isMultiple,
                isCorrect: isMultiple ? false : q.isCorrect,
              };
            });
            const normalizedRaw = normalizedQuestions.map((q: any) => q.detectedChoice);
            scanRes = {
              success: true,
              source: "scanned",
              totalQuestions: activeQuestionCount,
              detectedStudentNumber: aiData.detectedStudentNumber || 1,
              detectedStudentCode: `STU-${String(aiData.detectedStudentNumber || 1).padStart(2, "0")}`,
              questions: normalizedQuestions,
              rawAnswers: normalizedRaw,
              flaggedCount: aiData.flaggedCount,
              annotatedImageDataUrl: canvas.toDataURL("image/jpeg", 0.85),
              processingTimeMs: aiData.processingTimeMs || 800,
            };
          } else {
            throw new Error(aiData.error || "Gemini AI fallback");
          }
        } catch (aiErr) {
          console.warn("AI OMR Scan error, falling back to local canvas engine:", aiErr);
          scanRes = await scanAnswerSheetCanvas(canvas, {
            questionCount: activeQuestionCount,
            choiceCount: activeChoiceCount,
            answerKey: activeKey,
            templateId: selectedTemplateId,
          });
        }
      } else {
        scanRes = await scanAnswerSheetCanvas(canvas, {
          questionCount: activeQuestionCount,
          choiceCount: activeChoiceCount,
          answerKey: activeKey,
          templateId: selectedTemplateId,
        });
      }

      setPendingScanResult(scanRes);
      setEditableAnswers([...scanRes.rawAnswers]);

      // OMR-2C1: เลขที่ที่อ่านได้ รวมถึงค่า default 1 เป็นเพียงคำแนะนำ ห้ามถือว่ายืนยันแล้วโดยอัตโนมัติ
      const detectedNum = scanRes.detectedStudentNumber || 1;
      setSuggestedStudentNumber(scanRes.detectedStudentNumber || null);
      const suggestedStudent = currentRoster.find((s) => s.number === detectedNum);

      // OMR-2C2: สแกนใหม่ต้องล้าง editingRecordId
      setEditingRecordId(null);
      setReviewClassId(selectedClassId);
      setReviewStudentId(null); // ยังไม่ยืนยันตัวตน
      setIsStudentConfirmed(false);
      setReviewStudentNumber(detectedNum);
      setReviewStudentName(suggestedStudent?.name || `นักเรียนเลขที่ ${detectedNum}`);
      setIsReviewModalOpen(true);
      sound.playWin();
    } catch (err) {
      console.error(err);
      alert("เกิดข้อผิดพลาดในการประมวลผลกระดาษคำตอบ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsScanning(false);
    }
  };

  // ─── 3.1 จำลองการสแกนกระดาษคำตอบตัวอย่าง (Demo Scan) ───
  const handleSimulateDemoScan = () => {
    sound.playPop();
    const demoAnswers = Array.from({ length: questionCount }, (_, i) => {
      // ตอบถูกประมาณ 85% มีผิดบ้างบางข้อให้เห็นสีส้ม
      return i % 6 === 0 ? (answerKey[i] + 1) % choiceCount : answerKey[i];
    });

    const matched = currentRoster.find((s) => s.number === 1);
    const studentName = matched?.name || "ด.ช. กิตติศักดิ์ เจริญดี";

    const simulatedDataUrl = createSimulatedAnswerSheetDataUrl(
      questionCount,
      choiceCount,
      demoAnswers,
      answerKey,
      studentName,
      1
    );

    const mockResult: OMRScanResult = {
      success: true,
      source: "simulation",
      detectedStudentNumber: 1,
      totalQuestions: questionCount,
      rawAnswers: demoAnswers,
      flaggedCount: 3,
      annotatedImageDataUrl: simulatedDataUrl,
      processingTimeMs: 120,
      questions: demoAnswers.map((ans, idx) => ({
        questionIndex: idx,
        questionNumber: idx + 1,
        detectedChoice: ans,
        choiceLabel: (["ก", "ข", "ค", "ง"][ans] || "-") as "ก" | "ข" | "ค" | "ง" | "-",
        confidence: 98,
        isFaint: idx === 0,
        isMultipleMarked: false,
        isCorrect: ans === answerKey[idx],
      })),
    };

    // OMR-2C2: สแกนจำลองใหม่ต้องล้าง editingRecordId
    setEditingRecordId(null);
    setPendingScanResult(mockResult);
    setEditableAnswers([...demoAnswers]);
    setReviewClassId(selectedClassId);
    setReviewStudentId(null);
    setIsStudentConfirmed(false);
    setSuggestedStudentNumber(1);
    setReviewStudentNumber(1);
    setReviewStudentName(studentName);
    setIsReviewModalOpen(true);
    sound.playWin();
  };

  // ─── 3.2 เปิดหน้าจอ Review ตรวจทานสำหรับนักเรียนในตาราง ───
  const handleOpenReviewForStudent = (st: ScoredStudent) => {
    sound.playPop();
    const simulatedDataUrl = createSimulatedAnswerSheetDataUrl(
      st.totalQuestions,
      choiceCount,
      st.answers,
      answerKey,
      st.name,
      st.number
    );

    const mockResult: OMRScanResult = {
      success: true,
      source: st.source === "scanned" ? "scanned" : "simulation",
      detectedStudentNumber: st.number,
      totalQuestions: st.totalQuestions,
      rawAnswers: [...st.answers],
      flaggedCount: 0,
      annotatedImageDataUrl: simulatedDataUrl,
      processingTimeMs: 50,
      questions: st.answers.map((ans, idx) => ({
        questionIndex: idx,
        questionNumber: idx + 1,
        detectedChoice: ans,
        choiceLabel: (["ก", "ข", "ค", "ง"][ans] || "-") as "ก" | "ข" | "ค" | "ง" | "-",
        confidence: 99,
        isFaint: false,
        isMultipleMarked: false,
        isCorrect: ans === answerKey[idx],
      })),
    };
    // OMR-2C2: จดจำ editingRecordId เพื่ออัปเดตแถวเดิม ไม่สร้าง ID ใหม่หรือเพิ่มแถว
    setEditingRecordId(st.id);
    setPendingScanResult(mockResult);
    setEditableAnswers([...st.answers]);
    // OMR-2C1: รักษาความสัมพันธ์ studentId กับ classId ใน confirmed row
    setReviewClassId(st.classId || selectedClassId);
    setReviewStudentId(st.studentId || null);
    setIsStudentConfirmed(Boolean(st.isConfirmed && st.studentId));
    setSuggestedStudentNumber(null);
    setReviewStudentNumber(st.number);
    setReviewStudentName(st.name);
    setIsReviewModalOpen(true);
  };

  // ─── 3.3 จัดการการเปลี่ยนห้องเรียนในหน้าต่าง Review ───
  const handleModalClassChange = (newClassId: string) => {
    if (newClassId !== reviewClassId) {
      setReviewClassId(newClassId);
      // OMR-2C1: หากเปลี่ยนห้องต้องยกเลิกการยืนยันนักเรียนเดิม
      setReviewStudentId(null);
      setIsStudentConfirmed(false);
      setReviewStudentName("");
      setReviewStudentNumber(1);
      setSuggestedStudentNumber(null);
    }
  };

  // ─── 3.4 ยืนยันตัวตนนักเรียนจากบัญชีรายชื่อห้อง ───
  const handleSelectStudentFromRoster = (studentId: string) => {
    const matched = reviewClassRoster.find((s) => s.id === studentId);
    if (matched) {
      setReviewStudentId(matched.id);
      setReviewStudentName(matched.name);
      setReviewStudentNumber(matched.number);
      setIsStudentConfirmed(true);
    } else {
      setReviewStudentId(null);
      setIsStudentConfirmed(false);
    }
  };

  const handleConfirmSuggested = () => {
    if (suggestedStudent) {
      setReviewStudentId(suggestedStudent.id);
      setReviewStudentName(suggestedStudent.name);
      setReviewStudentNumber(suggestedStudent.number);
      setIsStudentConfirmed(true);
    }
  };

  // ─── 4. แก้ไขคำตอบรายข้อสดๆ ณ หน้า Review ───
  const handleToggleAnswerInReview = (qIdx: number, chIdx: number) => {
    sound.playPop();
    setEditableAnswers((prev) => {
      const next = [...prev];
      next[qIdx] = next[qIdx] === chIdx ? -1 : chIdx;
      return next;
    });
  };

  // ─── 5. ยืนยันลงคะแนน (Confirm & Commit Score) ───
  const handleConfirmReviewScore = () => {
    // OMR-2C1: ต้องยืนยันตัวตนนักเรียนจากรายชื่อห้องจริงก่อนลงคะแนน
    if (!isStudentConfirmed || !reviewStudentId) {
      alert("กรุณาเลือกและยืนยันตัวตนนักเรียนจากบัญชีรายชื่อห้องเรียนก่อนลงคะแนนครับ\n(การพิมพ์ชื่อเองหรือเลขที่คาดเดาจากกระดาษยังไม่ถือเป็นการยืนยันตัวตน)");
      return;
    }

    const finalScore = calculateScore(editableAnswers);
    const pct = Math.round((finalScore / questionCount) * 100);

    // OMR-2B: รักษาแหล่งที่มาของผลตรวจตลอดวงจร (การแก้ชื่อ/คำตอบด้วยมือต้องไม่เปลี่ยนผลทดลองเป็นผลสแกน)
    const recordSource: ExamRecordSource =
      pendingScanResult?.source === "scanned" ? "scanned" : "simulation";

    const candidate: ScoredStudent = {
      id: editingRecordId || `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      studentId: reviewStudentId,
      classId: reviewClassId,
      isConfirmed: true,
      number: reviewStudentNumber,
      name: reviewStudentName.trim(),
      answers: [...editableAnswers],
      score: finalScore,
      totalQuestions: questionCount,
      percentage: pct,
      status: finalScore >= passingScore ? "pass" : "fail",
      source: recordSource,
    };

    // OMR-2C2: ใช้ commitScoredStudent เพื่อจัดการอัปเดตแถวเดิม / บล็อกการชน / ขอยืนยันแทนที่
    let result = commitScoredStudent(students, candidate, {
      editingRecordId,
      allowReplace: false,
    });

    if (!result.success) {
      if (result.error === "DUPLICATE_STUDENT_NEED_CONFIRM") {
        const existing = students.find(
          (s) => s.classId === reviewClassId && s.studentId === reviewStudentId
        );
        const shouldReplace = window.confirm(
          `พบข้อมูลผลสอบของ ${existing?.name || "นักเรียนคนนี้"} (รหัส: ${reviewStudentId}) ในตารางแล้ว\nต้องการบันทึกแทนที่คะแนนเดิม (${existing?.score} -> ${finalScore}) ใช่หรือไม่?\n(หากกดยกเลิก สามารถเปิดแก้ไขรายการเดิมจากตารางได้)`
        );
        if (!shouldReplace) return;

        result = commitScoredStudent(students, candidate, {
          editingRecordId,
          allowReplace: true,
        });

        if (!result.success) {
          alert(result.error || "ไม่สามารถบันทึกได้");
          return;
        }
      } else {
        alert(result.error || "ไม่สามารถบันทึกคะแนนได้");
        return;
      }
    }

    setStudents(result.students);
    setIsReviewModalOpen(false);
    setPendingScanResult(null);
    setEditingRecordId(null);
    sound.playWin();
    launchConfetti();
  };

  // ─── 6. ซิงก์คะแนนเข้าสู่สมุด ปพ.5 ───
  const handleSyncToGradebook = () => {
    // OMR-2B & OMR-2C1 Guard: ตรวจสอบความถูกต้องและแหล่งที่มาก่อนเขียน storage หรือสร้างคอลัมน์ใดๆ
    if (typeof window === "undefined") return;

    const syncResult = syncExamToGradebookStorage(students, {
      classId: selectedClassId,
      examTitle,
      questionCount,
      storage: window.localStorage,
      roster: currentRoster,
      userId: authUserId,
    });

    if (!syncResult.success) {
      alert(syncResult.error || "ไม่สามารถบันทึกคะแนนได้");
      return;
    }

    sound.playWin();
    launchConfetti();
    setSaveSuccessMsg("🎉 บันทึกคะแนนลงสมุด ปพ.5 และสร้างคอลัมน์ใหม่เรียบร้อยแล้ว!");
    setTimeout(() => setSaveSuccessMsg(null), 4500);
  };

  // ─── 7. ส่งออก Excel วิเคราะห์ข้อสอบ KR-20 ───
  const handleExportAnalysis = async () => {
    try {
      const examRecords: StudentExamRecord[] = students.map((s) => ({
        id: s.id,
        number: s.number,
        name: s.name,
        answers: s.answers,
        totalScore: s.score,
      }));

      const analysis = analyzeExamResults(examRecords, answerKey);
      await exportItemAnalysisExcel({
        schoolName: profile.schoolName || "โรงเรียนวัดดอนเมือง (ทหารอากาศอุทิศ)",
        subjectName: "วิทยาการคำนวณและเทคโนโลยี",
        roomName: "ชั้นประถมศึกษาปีที่ 5",
        examTitle,
        teacherName: profile.displayName || "คุณครูผู้สอน",
        analysis,
        students: examRecords,
        answerKey,
      });
      sound.playWin();
    } catch (err) {
      console.error(err);
      alert("ไม่สามารถสร้างไฟล์ Excel ได้ กรุณาลองใหม่อีกครั้ง");
    }
  };

  // ─── 7.1 เปิดหน้าจอวิเคราะห์ข้อสอบ (Item Analysis & KR-20) ───
  const handleNavigateToItemAnalysis = () => {
    sound.playPop();
    const payload = {
      examTitle,
      questionCount,
      choiceCount,
      passingScore,
      answerKey,
      students: students.map((s) => ({
        id: s.id,
        number: s.number,
        name: s.name,
        answers: s.answers,
        totalScore: s.score,
      })),
      timestamp: Date.now(),
    };
    try {
      localStorage.setItem("teacher_hub_active_item_analysis_v1", JSON.stringify(payload));
    } catch {
      /* ignore */
    }
    router.push("/dashboard/tools/item-analysis?source=exam-grading");
  };

  return (
    <div className="min-h-screen bg-mesh-teacher pb-24 pt-16 lg:pt-8 text-slate-800 font-sans antialiased">
      <div className="mx-auto max-w-[1400px] space-y-6 px-4 sm:px-6 lg:px-8">
        {/* ─── Breadcrumb & Top Bar ─── */}
        <header className="flex flex-col gap-4 rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-soft-sm backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/tools"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-600 transition hover:bg-amber-50 hover:text-amber-900"
              title="กลับคลังเครื่องมือ"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-900 border border-amber-300">
                  OMR SCANNER PRO
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  ระบบสแกนตรวจข้อสอบ & ตรวจทานสด (Review & Verify)
                </h1>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                สแกนกระดาษคำตอบด้วยกล้อง/ภาพถ่าย ตรวจทานและแก้ไขคะแนนได้สดๆ พร้อมวิเคราะห์ค่า KR-20
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* OMR-2C1: เลือกรหัสห้องเรียนปลายทางสำหรับส่งคะแนน */}
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/70 px-2.5 py-1.5 text-xs font-bold text-slate-800">
              <span className="text-[11px] font-black text-amber-900 shrink-0">ห้องปลายทาง:</span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="bg-transparent font-black text-slate-900 focus:outline-none cursor-pointer"
              >
                {availableClassrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.roomName} — {c.subjectName} ({c.id.startsWith("demo-") ? "ห้องเดโม" : "ห้องจริง"})
                  </option>
                ))}
              </select>
            </div>

            <Link
              href="/dashboard/tools/answer-sheet"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>พิมพ์กระดาษคำตอบ A4</span>
            </Link>
            <button
              type="button"
              onClick={handleNavigateToItemAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-2 text-xs font-black text-indigo-900 transition shadow-xs cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>ดูวิเคราะห์ข้อสอบ (Item Analysis) 📊</span>
            </button>
            <button
              type="button"
              onClick={handleExportAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-black text-emerald-800 transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>ส่งออก Excel วิเคราะห์ KR-20</span>
            </button>
            <button
              type="button"
              onClick={handleSyncToGradebook}
              disabled={!syncValidation.canSync}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition active:scale-95 ${
                syncValidation.canSync
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-md cursor-pointer"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300 shadow-none"
              }`}
              title={syncValidation.canSync ? "บันทึกคะแนนเข้าสู่สมุด ปพ.5" : syncValidation.reason}
            >
              <Save className="w-4 h-4" />
              <span>บันทึกลงสมุด ปพ.5 ✨</span>
            </button>
          </div>
        </header>

        {/* OMR Guard Warning: แจ้งเตือนเมื่อไม่ผ่านเงื่อนไขความปลอดภัยก่อนส่งเข้า ปพ.5 */}
        {!syncValidation.canSync && students.length > 0 && (
          <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-950 text-xs font-bold animate-fadeIn shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="space-y-0.5">
              <p className="font-black">ระงับการบันทึกคะแนนลงสมุด ปพ.5 (OMR Guard):</p>
              <p className="text-[11px] text-amber-800">{syncValidation.reason}</p>
            </div>
          </div>
        )}

        {saveSuccessMsg && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100 border-2 border-emerald-400 text-emerald-950 text-xs font-black shadow-md animate-fadeIn">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
            <Link
              href="/dashboard/gradebook"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-black hover:bg-emerald-700 transition shadow-sm"
            >
              <span>📊 เปิดดูคะแนนในสมุด ปพ.5</span>
              <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
            </Link>
          </div>
        )}

        {linkNotice && (
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold animate-fadeIn shadow-xs">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-lg bg-amber-200 text-amber-900">🔗</span>
              <span>{linkNotice}</span>
            </div>
            {linkedExam && (
              <Link
                href="/dashboard/tools/answer-sheet"
                className="text-[11px] font-black text-amber-800 underline hover:text-amber-950"
              >
                ดู/พิมพ์กระดาษคำตอบชุด {linkedExam.examId} ➔
              </Link>
            )}
          </div>
        )}

        {/* ─── Scanner & Camera Workspace ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Camera / Upload Box */}
          <div className="lg:col-span-1 rounded-3xl border border-amber-200/80 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-amber-600" />
              <span>สแกนตรวจกระดาษคำตอบ (OMR)</span>
            </h3>

            {/* Scan Engine Selector */}
            <div className="flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200 text-[11px] font-black">
              <button
                type="button"
                onClick={() => setScanEngine("gemini")}
                className={`flex-1 py-1.5 px-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  scanEngine === "gemini"
                    ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Google AI Studio (Gemini Multimodal Vision) ตรวจจับตัวเลือกและเลขที่อัตโนมัติ"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Google AI Studio</span>
              </button>
              <button
                type="button"
                onClick={() => setScanEngine("canvas")}
                className={`flex-1 py-1.5 px-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  scanEngine === "canvas"
                    ? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="ประมวลผลแสงเงาความเร็วสูงบนเครื่อง (Local Canvas)"
              >
                <span>⚡ Local Canvas</span>
              </button>
            </div>

            {/* Template Selector */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 px-0.5">
                <span>รูปแบบกระดาษคำตอบ:</span>
                <span className="text-[10px] text-amber-700 font-semibold">
                  {selectedTemplateId === "printable-a4-v1" ? "A4 พิมพ์จริง (Studio)" : "กระดาษจำลอง"}
                </span>
              </div>
              <div className="flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200 text-[11px] font-black">
                <button
                  type="button"
                  onClick={() => setSelectedTemplateId("simulated-v1")}
                  className={`flex-1 py-1.5 px-2 rounded-xl transition cursor-pointer text-center ${
                    selectedTemplateId === "simulated-v1"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="กระดาษคำตอบมาตรฐานแบบจำลอง (640x860)"
                >
                  กระดาษจำลอง
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTemplateId("printable-a4-v1")}
                  className={`flex-1 py-1.5 px-2 rounded-xl transition cursor-pointer text-center ${
                    selectedTemplateId === "printable-a4-v1"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="กระดาษคำตอบ A4 จาก Answer Sheet Studio (700x1000)"
                >
                  กระดาษพิมพ์จริง A4
                </button>
              </div>
            </div>

            {/* Video Viewfinder if Camera is active */}
            {isCameraActive ? (
              <div className="space-y-3">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-black border-2 border-amber-400 shadow-inner">
                  <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline />
                  <div className="absolute inset-x-4 inset-y-6 border-2 border-dashed border-emerald-400 rounded-xl pointer-events-none opacity-80" />
                </div>
                <button
                  type="button"
                  onClick={handleCaptureFromCamera}
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md transition cursor-pointer"
                >
                  ถ่ายภาพและตรวจทันที 📸
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-sm shadow-md transition hover:scale-[1.02] cursor-pointer"
                >
                  <Camera className="w-5 h-5" />
                  <span>เปิดกล้องมือถือสแกนสด 📷</span>
                </button>

                <div className="relative flex items-center justify-center">
                  <span className="bg-white px-2 text-xs font-bold text-slate-400">หรืออัปโหลดรูปถ่าย</span>
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-slate-300 hover:border-amber-400 bg-slate-50 hover:bg-amber-50/50 text-slate-700 font-bold text-xs transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>เลือกรูปภาพกระดาษคำตอบจากเครื่อง</span>
                </button>

                <button
                  type="button"
                  onClick={handleSimulateDemoScan}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-black text-xs transition shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-600 animate-spin" />
                  <span>ทดลองสแกนกระดาษคำตอบตัวอย่าง (Demo)</span>
                </button>
              </div>
            )}

            {/* Scan instructions note */}
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/60 p-3.5 space-y-1.5 text-xs text-amber-950">
              <p className="font-black flex items-center gap-1.5">
                <span>💡</span> เคล็ดลับการสแกนให้แม่นยำ:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 font-medium text-[11px]">
                <li>วางกระดาษบนโต๊ะที่มีแสงสว่างเพียงพอ</li>
                <li>ถือกล้องให้ขนานกับกระดาษคำตอบ ไม่เอียง</li>
                <li>ระบบจะเปิดหน้าจอให้คุณครูตรวจทานความถูกต้องก่อนบันทึกเสมอ</li>
              </ul>
            </div>
          </div>

          {/* Right Column: Master Answer Key Setup */}
          <div className="lg:col-span-2 rounded-3xl border border-amber-200/80 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>เฉลยข้อสอบมาตรฐาน (Master Answer Key)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  คลิกเลือกตัวเลือกที่ถูกต้องของแต่ละข้อเพื่อใช้เป็นเกณฑ์ตรวจอัตโนมัติ
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="text-slate-600">จำนวนข้อ:</span>
                <select
                  value={questionCount}
                  onChange={(e) => {
                    const count = Number(e.target.value);
                    setQuestionCount(count);
                    setAnswerKey(Array.from({ length: count }, (_, i) => i % choiceCount));
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800"
                >
                  <option value={20}>20 ข้อ</option>
                  <option value={30}>30 ข้อ</option>
                  <option value={40}>40 ข้อ</option>
                  <option value={60}>60 ข้อ</option>
                </select>
              </div>
            </div>

            {/* Answer Key Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {Array.from({ length: questionCount }, (_, qIdx) => (
                <div
                  key={qIdx}
                  className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-black text-slate-700 w-6">ข้อ {qIdx + 1}</span>
                  <div className="flex items-center gap-1">
                    {choices.map((ch, cIdx) => {
                      const isCorrect = answerKey[qIdx] === cIdx;
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          onClick={() => {
                            sound.playPop();
                            setAnswerKey((prev) => {
                              const next = [...prev];
                              next[qIdx] = cIdx;
                              return next;
                            });
                          }}
                          className={`w-6 h-6 rounded-lg text-[11px] font-black transition cursor-pointer ${
                            isCorrect
                              ? "bg-emerald-600 text-white shadow-xs scale-105"
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ─── Graded Students Table & Summary ─── */}
        <div className="rounded-3xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <span>รายชื่อนักเรียนที่ตรวจแล้ว ({students.length} คน)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                คะแนนเฉลี่ย:{" "}
                <strong className="text-slate-800">
                  {students.length > 0
                    ? (students.reduce((a, b) => a + b.score, 0) / students.length).toFixed(1)
                    : 0}{" "}
                  / {questionCount}
                </strong>{" "}
                (เกณฑ์ผ่าน {passingScore} คะแนน)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 text-slate-700 font-black border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">เลขที่</th>
                  <th className="py-3 px-4">ชื่อ - นามสกุล</th>
                  <th className="py-3 px-4 text-center">ห้องเรียน</th>
                  <th className="py-3 px-4 text-center">การยืนยันตัวตน</th>
                  <th className="py-3 px-4 text-center">คะแนนที่ได้</th>
                  <th className="py-3 px-4 text-center">ร้อยละ (%)</th>
                  <th className="py-3 px-4 text-center">ผลการประเมิน</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400 font-bold text-xs">
                      ยังไม่มีผลการตรวจข้อสอบ กรุณาเปิดกล้องสแกน อัปโหลดภาพ หรือคลิก &quot;ทดลองสแกนกระดาษคำตอบตัวอย่าง (Demo)&quot;
                    </td>
                  </tr>
                ) : (
                  students.map((st) => {
                    const roomInfo = availableClassrooms.find((c) => c.id === st.classId);
                    return (
                      <tr key={st.id} className="hover:bg-amber-50/40 transition">
                        <td className="py-2.5 px-4 font-bold text-slate-600">#{st.number}</td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{st.name}</span>
                            {st.source === "simulation" ? (
                              <span className="rounded bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 text-[9px] font-black">
                                ทดลอง (Demo)
                              </span>
                            ) : (
                              <span className="rounded bg-emerald-100 text-emerald-900 border border-emerald-300 px-1.5 py-0.5 text-[9px] font-black">
                                สแกนจริง
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-center font-bold text-slate-600">
                          {roomInfo ? roomInfo.roomName : st.classId || "-"}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          {st.isConfirmed && st.studentId ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>ยืนยันแล้ว ({st.studentId})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>ยังไม่ยืนยัน</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center font-black text-sm text-slate-900">
                          {st.score} / {st.totalQuestions}
                        </td>
                        <td className="py-2.5 px-4 text-center font-bold text-slate-700">
                          {st.percentage}%
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                              st.status === "pass"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : "bg-rose-100 text-rose-800 border border-rose-300"
                            }`}
                          >
                            {st.status === "pass" ? "ผ่านเกณฑ์" : "ไม่ผ่าน"}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenReviewForStudent(st)}
                              className="text-amber-600 hover:text-amber-800 p-1.5 rounded-lg hover:bg-amber-50 transition cursor-pointer"
                              title="ตรวจทานและแก้ไขคำตอบรายข้อ"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStudents((prev) => prev.filter((s) => s.id !== st.id));
                              }}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                              title="ลบรายการ"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ─── REVIEW & VERIFICATION MODAL (ตรวจทานผลสแกนและยืนยันตัวตน) ─── */}
        {isReviewModalOpen && pendingScanResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm select-none">
            <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl border-2 border-amber-300 space-y-4">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  {pendingScanResult.source === "simulation" ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-900 border border-amber-300">
                      🧪 ข้อมูลจำลองทดสอบ (Simulation / Demo) — ไม่สามารถบันทึกลง ปพ.5 ได้
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-900 border border-emerald-300">
                      🔍 ตรวจทานผลสแกนและยืนยันตัวตนนักเรียน (Live Verification)
                    </span>
                  )}
                  <h3 className="text-lg font-black text-slate-900 mt-1">
                    ตรวจสอบคำตอบและยืนยันตัวตนนักเรียนก่อนลงคะแนน
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewModalOpen(false);
                    setEditingRecordId(null);
                    setPendingScanResult(null);
                  }}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Classroom & Student Verification Bar */}
              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-amber-50/80 border border-amber-200">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/60 pb-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-black text-slate-700">ห้องเรียนเป้าหมาย:</label>
                    <select
                      value={reviewClassId}
                      onChange={(e) => handleModalClassChange(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-xs cursor-pointer"
                    >
                      {availableClassrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.roomName} — {c.subjectName} ({c.id.startsWith("demo-") ? "ห้องเดโม" : "ห้องจริง"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <span className="text-[10px] font-bold text-slate-500">คะแนนที่ได้ (คำนวณสด):</span>
                    <span className="text-xl font-black text-slate-900">
                      {reviewScore} <span className="text-xs font-normal text-slate-500">/ {questionCount}</span>
                    </span>
                  </div>
                </div>

                {/* Identity Selection from Roster */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-800">
                      เลือกนักเรียนจากบัญชีรายชื่อห้อง ({reviewClassRoster.length} คน):
                    </span>
                    {isStudentConfirmed && reviewStudentId ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-900 border border-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ยืนยันตัวตนแล้ว (รหัส: {reviewStudentId})</span>
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-900 border border-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>ยังไม่ยืนยันตัวตน — กรุณาเลือกจากรายชื่อ</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={reviewStudentId || ""}
                      onChange={(e) => handleSelectStudentFromRoster(e.target.value)}
                      className={`flex-1 min-w-[280px] rounded-xl border px-3 py-2 text-xs font-black transition cursor-pointer ${
                        isStudentConfirmed && reviewStudentId
                          ? "border-emerald-400 bg-emerald-50/50 text-emerald-950 ring-1 ring-emerald-300"
                          : "border-amber-400 bg-white text-slate-900 ring-2 ring-amber-300/40"
                      }`}
                    >
                      <option value="">-- คลิกเลือกนักเรียนจากรายชื่อห้องนี้เพื่อยืนยันตัวตน --</option>
                      {reviewClassRoster.map((s) => (
                        <option key={s.id} value={s.id}>
                          เลขที่ {s.number}: {s.name} (รหัส {s.id})
                        </option>
                      ))}
                    </select>

                    {suggestedStudent && !isStudentConfirmed && (
                      <button
                        type="button"
                        onClick={handleConfirmSuggested}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-200 hover:bg-amber-300 px-3 py-2 text-xs font-black text-amber-950 transition cursor-pointer shadow-xs"
                        title="คลิกเพื่อยืนยันนักเรียนตามเลขที่ที่ตรวจพบ"
                      >
                        <span>💡 ยืนยันตามผลสแกน: เลขที่ {suggestedStudent.number} ({suggestedStudent.name})</span>
                      </button>
                    )}
                  </div>

                  {/* OMR-2C2: แจ้งเตือนเมื่อนักเรียนที่เลือกมีผลตรวจอยู่ในตารางแล้ว */}
                  {isExistingInTable && (
                    <div className="flex items-center gap-1.5 p-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold animate-fadeIn">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        {editingRecordId
                          ? "⚠️ นักเรียนรหัสนี้มีผลตรวจอยู่ในตารางแถวอื่นแล้ว (ระบบจะบล็อกหากเปลี่ยนไปชนแถวอื่น)"
                          : "⚠️ นักเรียนคนนี้มีผลตรวจอยู่ในตารางแล้ว — หากกดยืนยัน ระบบจะขอการยืนยันเพื่อบันทึกแทนที่คะแนนเดิม"}
                      </span>
                    </div>
                  )}

                  {isStudentConfirmed && (
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-700 font-bold">
                      <span>เลขที่: <strong className="text-slate-900">{reviewStudentNumber}</strong></span>
                      <span>ชื่อ - นามสกุล: <strong className="text-slate-900">{reviewStudentName}</strong></span>
                      <span>รหัสส่ง ปพ.5: <code className="bg-slate-200 px-1.5 py-0.5 rounded text-[10px] text-slate-800">{reviewStudentId}</code></span>
                      <span className="text-emerald-700 text-[11px]">✓ ยืนยันกับห้อง {reviewClassId} สำเร็จ</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Split View: Left Image Overlay | Right Interactive Answers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Scanned Image with Visual Overlay */}
                <div className="space-y-2">
                  <span className="text-xs font-black text-slate-700 block">
                    ภาพสแกนกระดาษคำตอบ (ตรวจจับด้วย Canvas)
                  </span>
                  <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-100 max-h-[380px] flex items-center justify-center">
                    <img
                      src={pendingScanResult.annotatedImageDataUrl}
                      alt="Scanned Sheet"
                      className="max-h-[380px] w-auto object-contain"
                    />
                  </div>
                  {pendingScanResult.flaggedCount > 0 && (
                    <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>พบข้อที่ฝนจางหรือกาซ้ำ {pendingScanResult.flaggedCount} ข้อ กรุณาตรวจทานทางขวา</span>
                    </p>
                  )}
                </div>

                {/* Right: Interactive Answer Edit Grid */}
                <div className="space-y-2">
                  <span className="text-xs font-black text-slate-700 block">
                    ตัวเลือกที่ตรวจพบ (คลิกเพื่อแก้ไขตัวเลือกได้ทันที)
                  </span>
                  <div className="grid grid-cols-2 gap-2 max-h-[380px] overflow-y-auto pr-1">
                    {Array.from({ length: questionCount }, (_, qIdx) => {
                      const detected = editableAnswers[qIdx];
                      const isCorrect = detected >= 0 && detected === answerKey[qIdx];
                      const qMeta = pendingScanResult?.questions?.[qIdx];
                      const wasMultiple = Boolean(qMeta?.isMultipleMarked);
                      const isTeacherEdited = qMeta !== undefined && detected !== qMeta.detectedChoice;

                      return (
                        <div
                          key={qIdx}
                          className={`flex items-center justify-between p-2 rounded-xl border text-xs transition ${
                            detected === -1
                              ? wasMultiple
                                ? "bg-amber-50/70 border-amber-300"
                                : "bg-slate-50 border-slate-200"
                              : isCorrect
                              ? "bg-emerald-50/60 border-emerald-300"
                              : "bg-rose-50/60 border-rose-300"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-slate-700 w-8">ข้อ {qIdx + 1}</span>
                            {wasMultiple && detected === -1 && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-900 border border-amber-300">
                                กาซ้ำ (0 คะแนน)
                              </span>
                            )}
                            {isTeacherEdited && (
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-800 border border-sky-200">
                                ครูเลือกเอง
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {choices.map((ch, cIdx) => {
                              const isSelected = detected === cIdx;
                              return (
                                <button
                                  key={cIdx}
                                  type="button"
                                  onClick={() => handleToggleAnswerInReview(qIdx, cIdx)}
                                  className={`w-6 h-6 rounded-lg text-[11px] font-black transition cursor-pointer ${
                                    isSelected
                                      ? "bg-amber-500 text-slate-950 font-black shadow-xs scale-105"
                                      : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-100"
                                  }`}
                                >
                                  {ch}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewModalOpen(false);
                    setEditingRecordId(null);
                    setPendingScanResult(null);
                  }}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                >
                  ยกเลิก / ไม่บันทึก
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReviewScore}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 px-6 py-2.5 text-xs font-black text-white shadow-md transition active:scale-95 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>ยืนยันลงคะแนน (Confirm & Commit)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
