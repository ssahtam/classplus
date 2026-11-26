"use client";

// 📌 หน้าที่: AI Worksheet Generator — สร้างข้อสอบปรนัย AI อัตโนมัติ + ระบบสอบออนไลน์ + ตรวจอัตโนมัติ
// ครบจบในหน้าเดียว: สร้าง → ดูข้อสอบ → แชร์ลิงก์สอบ → ดูผลสอบ

import { useState, useEffect, useCallback } from "react";
import {
  type WorksheetData,
  type WorksheetQuestion,
  type GeneratorFormInput,
  type QuizResult,
  type DifficultyLevel,
  CURRICULUM_SUBJECTS,
  LEVEL_OPTIONS,
  GRADE_OPTIONS,
  DIFFICULTY_OPTIONS,
  getGradesForLevel,
  formatGradeDisplay,
  getDifficultyLabel,
  generateWorksheetId,
  saveWorksheet,
  getAllWorksheets,
  getWorksheet,
  deleteWorksheet,
  gradeQuiz,
  getAttemptsForWorksheet,
  getSubjectName,
  getLevelLabel,
  cleanChoiceText,
} from "@/lib/worksheet-engine";
import { BOXMERZ_PROMPTS, PROMPT_SUBJECTS, PROMPT_LEVELS, type PromptTemplate } from "@/lib/boxmerz-prompts-data";
import {
  Sparkles,
  FileText,
  Send,
  Eye,
  EyeOff,
  Trash2,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  Search,
  X,
  Printer,
  RefreshCw,
  BrainCircuit,
  UploadCloud,
  FileUp,
  Paperclip,
  Sliders,
  Check,
  Layers,
  HelpCircle,
  Image as ImageIcon,
  Pencil,
  Plus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Wand2,
  Save,
  PlusCircle,
  RotateCcw,
} from "lucide-react";
import { LockedFeatureScreen } from "@/components/auth/LockedFeatureScreen";
import { useSubscription } from "@/lib/subscription";
import { getStoredDemoStudents, getStoredDemoClassrooms } from "@/lib/demo-classroom-data";
import {
  type StudioWorksheetTemplate,
  type StudioCustomizationConfig,
  DEFAULT_STUDIO_CONFIG,
  STUDIO_WORKSHEET_TEMPLATES,
  buildSmartRandomWorksheet,
  speakWorksheetText,
} from "@/lib/worksheet-studio-data";
import { openStudioPrintWindow, type BatchPrintStudent } from "@/lib/worksheet-studio-print";
import {
  WorksheetStudioLibrary,
  WorksheetStudioCustomizerAndVisualPreview,
} from "@/components/worksheet/WorksheetStudioPanel";
import { WorksheetCommercialPlanModal } from "@/components/worksheet/WorksheetCommercialPlanModal";
import { trackResearch } from "@/lib/research/client";
import { PromptPayCheckoutModal } from "@/components/payment/PromptPayCheckoutModal";
import { ClassPlusBrandLockup } from "@/components/brand/ClassPlusLogo";
import { Volume2, DollarSign, QrCode } from "lucide-react";

type PageView = "generator" | "result" | "history";

export default function AiWorksheetPage() {
  const subscription = useSubscription();
  // ─── Form States ───
  const [form, setForm] = useState<GeneratorFormInput>({
    topic: "",
    mode: "teacher",
    subject: "",
    standardCode: "",
    level: "primary",
    grade: "4",
    questionCount: 10,
    pointPerQuestion: 1,
    timerMinutes: 0,
    customPrompt: "",
    engine: "gemini",
    difficulty: "medium",
    referenceMaterial: "",
  });
  const [view, setView] = useState<PageView>("result");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [error, setError] = useState("");

  // ─── Reference Sheet & Slides Grounding States ───
  const [referenceFile, setReferenceFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    isText: boolean;
    previewUrl?: string;
  } | null>(null);
  const [refInputTab, setRefInputTab] = useState<"paste" | "upload">("paste");

  // ─── Result States (Pre-loaded with Sample Worksheet so A4 Studio Preview is ready immediately) ───
  const [currentWorksheet, setCurrentWorksheet] = useState<WorksheetData | null>(() => {
    const initialTpl = STUDIO_WORKSHEET_TEMPLATES[0];
    if (!initialTpl) return null;
    return {
      id: "sample-preview-01",
      title: initialTpl.title,
      subject: initialTpl.subject,
      level: initialTpl.level,
      grade: initialTpl.grade,
      standardCode: initialTpl.standardCode,
      difficulty: "medium",
      questions: JSON.parse(JSON.stringify(initialTpl.questions)),
      totalQuestions: initialTpl.questions.length,
      pointPerQuestion: 1,
      totalPoints: initialTpl.questions.length,
      createdAt: new Date().toISOString(),
      timerMinutes: 0,
    };
  });
  const [showAnswers, setShowAnswers] = useState(false);
  const [history, setHistory] = useState<WorksheetData[]>([]);
  const [copied, setCopied] = useState(false);
  const [liveAttempts, setLiveAttempts] = useState<any[]>([]);
  const [isRefreshingAttempts, setIsRefreshingAttempts] = useState(false);

  // ─── Inline Question Editing States ───
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<WorksheetQuestion | null>(null);

  // ─── AI Image Generator Modal State (รายข้อ) ───
  const [imageModal, setImageModal] = useState<{
    isOpen: boolean;
    qIndex: number;
    prompt: string;
    isGenerating: boolean;
    error?: string;
  }>({
    isOpen: false,
    qIndex: -1,
    prompt: "",
    isGenerating: false,
  });

  // ─── Fetch Live Attempts ───
  const fetchLiveAttempts = useCallback(async (id: string) => {
    try {
      setIsRefreshingAttempts(true);
      const res = await fetch(`/api/ai-worksheet?action=attempts&id=${encodeURIComponent(id)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.attempts)) {
          setLiveAttempts(json.attempts);
          return;
        }
      }
    } catch {
      /* ignore */
    } finally {
      setIsRefreshingAttempts(false);
    }
    setLiveAttempts(getAttemptsForWorksheet(id));
  }, []);

  useEffect(() => {
    if (currentWorksheet) {
      fetchLiveAttempts(currentWorksheet.id);
    }
  }, [currentWorksheet, fetchLiveAttempts]);

  // ─── Prompt Catalog States ───
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogSubject, setCatalogSubject] = useState("");
  const [catalogLevel, setCatalogLevel] = useState("");

  // ─── Studio Visual Template & Customizer States ───
  const [activeStudioTemplate, setActiveStudioTemplate] = useState<StudioWorksheetTemplate | null>(
    () => STUDIO_WORKSHEET_TEMPLATES[0] ?? null
  );
  const [studioConfig, setStudioConfig] = useState<StudioCustomizationConfig>(DEFAULT_STUDIO_CONFIG);
  const [classroomStudents, setClassroomStudents] = useState<BatchPrintStudent[]>([]);
  const [classroomName, setClassroomName] = useState<string>("ป.5/1");
  const [showCommercialModal, setShowCommercialModal] = useState(false);

  // ─── Load history, studio config & classroom roster on mount ───
  useEffect(() => {
    setHistory(getAllWorksheets());
    try {
      const savedStudio = localStorage.getItem("th_worksheet_studio_config_v1");
      if (savedStudio) {
        const parsed = JSON.parse(savedStudio);
        setStudioConfig((prev) => ({
          ...prev,
          ...parsed,
        }));
      }
    } catch {
      /* ignore */
    }
    try {
      const classes = getStoredDemoClassrooms();
      const firstRoom = classes[0]?.roomName || "ป.5/1";
      setClassroomName(firstRoom);
      const students = getStoredDemoStudents().map((s, idx) => ({
        name: s.name,
        number: s.number || idx + 1,
        roomName: firstRoom,
      }));
      setClassroomStudents(students);
    } catch {
      /* ignore */
    }
  }, []);

  const handleUpdateStudioConfig = useCallback((nextConfig: StudioCustomizationConfig) => {
    setStudioConfig(nextConfig);
    try {
      localStorage.setItem("th_worksheet_studio_config_v1", JSON.stringify(nextConfig));
    } catch {
      /* ignore quota */
    }
  }, []);

  // ─── Standards for selected subject ───
  const standards = form.subject ? CURRICULUM_SUBJECTS[form.subject]?.standards ?? {} : {};

  // ─── Filter Prompt Catalog ───
  const filteredPrompts = BOXMERZ_PROMPTS.filter((p) => {
    if (catalogSubject && p.subject !== catalogSubject) return false;
    if (catalogLevel && p.level !== catalogLevel) return false;
    if (catalogSearch) {
      const s = catalogSearch.toLowerCase();
      return p.title.toLowerCase().includes(s) || p.prompt.toLowerCase().includes(s);
    }
    return true;
  });

  // ─── File Upload Handler (PDF, Image, Text, Markdown) ───
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isTextFile =
      file.type.startsWith("text/") ||
      file.name.endsWith(".txt") ||
      file.name.endsWith(".md") ||
      file.name.endsWith(".csv");

    if (isTextFile) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = String(event.target?.result || "");
        setForm((prev) => ({
          ...prev,
          referenceMaterial: text,
          referenceFileName: file.name,
          referenceFileBase64: undefined,
          referenceFileMime: undefined,
        }));
        setReferenceFile({
          name: file.name,
          size: file.size,
          mimeType: file.type || "text/plain",
          isText: true,
        });
      };
      reader.readAsText(file, "UTF-8");
    } else {
      // PDF or Image
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = String(event.target?.result || "");
        const base64Data = dataUrl.includes("base64,") ? dataUrl.split("base64,")[1] : dataUrl;
        const mimeType = file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "image/jpeg");
        setForm((prev) => ({
          ...prev,
          referenceFileName: file.name,
          referenceFileBase64: base64Data,
          referenceFileMime: mimeType,
        }));
        setReferenceFile({
          name: file.name,
          size: file.size,
          mimeType,
          isText: false,
          previewUrl: file.type.startsWith("image/") ? dataUrl : undefined,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClearReference = () => {
    setForm((prev) => ({
      ...prev,
      referenceMaterial: "",
      referenceFileName: undefined,
      referenceFileBase64: undefined,
      referenceFileMime: undefined,
    }));
    setReferenceFile(null);
  };

  const handleApplySampleSlide = () => {
    const sampleTopic = "การแยกสารเนื้อผสม (ป.6)";
    const sampleNotes = `สาระสำคัญจากสไลด์บทเรียน: การแยกสารเนื้อผสม (วิทยาศาสตร์ ป.6)
1. การระเหยแห้ง (Evaporation): ใช้แยกของแข็งที่ละลายอยู่ในของเหลวอย่างสมบูรณ์ เช่น การทำนาเกลือสมุทรเพื่อแยกเกลือแกงออกจากน้ำทะเล
2. การตกผลึก (Crystallization): ใช้แยกของแข็งที่ละลายในตัวทำละลายจนอิ่มตัวที่อุณหภูมิสูง แล้วทิ้งให้เย็นตัวลง เช่น การทำผลึกสารส้ม, ผลึกน้ำตาลทราย
3. การกรอง (Filtration): ใช้แยกของแข็งที่ไม่ละลายออกจากของเหลว โดยอนุภาคของแข็งจะติดค้างอยู่บนกระดาษกรอง เช่น การกรองกากกาแฟ, กรองทรายออกจากน้ำ
4. การรินออก / ตกตะกอน (Decantation / Sedimentation): ใช้แยกสารผสมที่มีของแข็งแขวนลอยในของเหลว โดยปล่อยให้ตกตะกอนนอนก้นแล้วรินของเหลวใสออก เช่น การรินน้ำซาวข้าว
5. การใช้แม่เหล็กดึงดูด (Magnetic Separation): ใช้แยกสารผสมที่มีสารแม่เหล็กปนอยู่ เช่น การดูดผงตะไบเหล็กออกจากผงกำมะถันหรือทราย`;

    setForm((prev) => ({
      ...prev,
      topic: sampleTopic,
      subject: "SC",
      level: "primary",
      grade: "6",
      difficulty: "medium",
      referenceMaterial: sampleNotes,
      referenceFileName: "สไลด์สรุป_การแยกสารเนื้อผสม_ป6.pptx",
    }));
  };

  // ─── Handle Form Submit ───
  const handleGenerate = useCallback(async () => {
    if (!form.topic.trim()) {
      setError("กรุณาระบุหัวข้อข้อสอบ");
      return;
    }

    setError("");
    setIsLoading(true);
    setLoadingStep("กำลังเตรียมโจทย์...");

    const steps = [
      "กำลังวิเคราะห์เนื้อหาตามหลักสูตร...",
      "AI กำลังสกัดโจทย์จากชีตสรุปและหลักสูตร...",
      "กำลังตรวจสอบคุณภาพและความยากง่าย...",
    ];
    let stepIdx = 0;
    const interval = setInterval(() => {
      stepIdx++;
      if (stepIdx < steps.length) setLoadingStep(steps[stepIdx]);
    }, 2500);

    try {
      const res = await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: form }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "สร้างข้อสอบไม่สำเร็จ");
      }

      const ws: WorksheetData = data.worksheet || {
        id: generateWorksheetId(),
        title: data.title || `ข้อสอบเรื่อง ${form.topic}`,
        subject: form.subject,
        level: form.level,
        grade: form.grade,
        standardCode: form.standardCode,
        difficulty: form.difficulty,
        hasReferenceMaterial: Boolean(form.referenceMaterial || form.referenceFileBase64),
        referenceFileName: form.referenceFileName,
        questions: data.questions,
        totalQuestions: data.questions?.length || form.questionCount,
        pointPerQuestion: form.pointPerQuestion,
        totalPoints: (data.questions?.length || form.questionCount) * form.pointPerQuestion,
        createdAt: new Date().toISOString(),
        timerMinutes: form.timerMinutes,
      };

      saveWorksheet(ws);
      setCurrentWorksheet(ws);
      setActiveStudioTemplate(null);
      setHistory(getAllWorksheets());
      setView("result");
      trackResearch("worksheet_generated", { count: ws.totalQuestions }); // สถิติวิจัย (เฉพาะครูที่ยินยอม, ไม่ส่งเนื้อหา)
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาด");
    } finally {
      clearInterval(interval);
      setIsLoading(false);
      setLoadingStep("");
    }
  }, [form]);

  // ─── Use Prompt from Catalog ───
  const applyPrompt = (p: PromptTemplate) => {
    // Map prompt level/subject to form values
    const levelMap: Record<string, string> = {
      "อนุบาล": "kindergarten",
      "ประถมศึกษา": "primary",
      "มัธยมศึกษา": "secondary",
    };
    const subjectMap: Record<string, string> = {};
    for (const [code, data] of Object.entries(CURRICULUM_SUBJECTS)) {
      subjectMap[data.name] = code;
    }
    // Find best subject match
    let bestSubject = form.subject;
    for (const [name, code] of Object.entries(subjectMap)) {
      if (p.subject.includes(name) || name.includes(p.subject)) {
        bestSubject = code;
        break;
      }
    }

    setForm((prev) => ({
      ...prev,
      topic: p.prompt,
      level: (levelMap[p.level] as any) || prev.level,
      subject: bestSubject,
      customPrompt: "",
    }));
    setShowCatalog(false);
  };

  // ─── Copy Quiz Link ───
  const copyQuizLink = () => {
    if (!currentWorksheet) return;
    const url = `${window.location.origin}/quiz/${currentWorksheet.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // ─── Delete Worksheet ───
  const handleDelete = (id: string) => {
    deleteWorksheet(id);
    setHistory(getAllWorksheets());
    if (currentWorksheet?.id === id) {
      setCurrentWorksheet(null);
      setView("generator");
    }
  };

  // ─── Load from History ───
  const loadFromHistory = (ws: WorksheetData) => {
    setCurrentWorksheet(ws);
    const matchedTpl = STUDIO_WORKSHEET_TEMPLATES.find((t) => t.title === ws.title) || null;
    setActiveStudioTemplate(matchedTpl);
    setView("result");
  };

  // ─── Inline Question Editing Handlers ───
  const handleStartEdit = (idx: number) => {
    if (!currentWorksheet) return;
    setEditingIndex(idx);
    setEditDraft(JSON.parse(JSON.stringify(currentWorksheet.questions[idx])));
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditDraft(null);
  };

  const handleSaveEdit = async () => {
    if (!currentWorksheet || editingIndex === null || !editDraft) return;

    const updatedQuestions = [...currentWorksheet.questions];
    updatedQuestions[editingIndex] = {
      ...editDraft,
      questionNumber: editingIndex + 1,
    };

    const updatedWs: WorksheetData = {
      ...currentWorksheet,
      questions: updatedQuestions,
      totalQuestions: updatedQuestions.length,
      totalPoints: updatedQuestions.length * currentWorksheet.pointPerQuestion,
    };

    saveWorksheet(updatedWs);
    setCurrentWorksheet(updatedWs);
    setHistory(getAllWorksheets());
    setEditingIndex(null);
    setEditDraft(null);

    // Sync to server
    try {
      await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", worksheet: updatedWs }),
      });
    } catch {
      /* ignore */
    }
  };

  const handleDeleteQuestion = async (idx: number) => {
    if (!currentWorksheet) return;
    if (currentWorksheet.questions.length <= 1) {
      alert("ข้อสอบต้องมีอย่างน้อย 1 ข้อครับ");
      return;
    }

    if (!confirm(`ต้องการลบข้อที่ ${idx + 1} ใช่หรือไม่?`)) return;

    const updatedQuestions = currentWorksheet.questions
      .filter((_, i) => i !== idx)
      .map((q, i) => ({ ...q, questionNumber: i + 1 }));

    const updatedWs: WorksheetData = {
      ...currentWorksheet,
      questions: updatedQuestions,
      totalQuestions: updatedQuestions.length,
      totalPoints: updatedQuestions.length * currentWorksheet.pointPerQuestion,
    };

    saveWorksheet(updatedWs);
    setCurrentWorksheet(updatedWs);
    setHistory(getAllWorksheets());
    if (editingIndex === idx) {
      setEditingIndex(null);
      setEditDraft(null);
    }

    try {
      await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", worksheet: updatedWs }),
      });
    } catch {
      /* ignore */
    }
  };

  const handleAddQuestion = () => {
    if (!currentWorksheet) return;
    const newIndex = currentWorksheet.questions.length;
    const newQ: WorksheetQuestion = {
      questionNumber: newIndex + 1,
      questionText: `คำถามข้อที่ ${newIndex + 1}...`,
      choices: ["ตัวเลือก ก", "ตัวเลือก ข", "ตัวเลือก ค", "ตัวเลือก ง"],
      correctAnswer: "ก",
      explanation: "คำอธิบายวิธีคิดหรือเฉลยข้อนี้...",
      imageAlign: "center",
    };

    const updatedQuestions = [...currentWorksheet.questions, newQ];
    const updatedWs: WorksheetData = {
      ...currentWorksheet,
      questions: updatedQuestions,
      totalQuestions: updatedQuestions.length,
      totalPoints: updatedQuestions.length * currentWorksheet.pointPerQuestion,
    };

    saveWorksheet(updatedWs);
    setCurrentWorksheet(updatedWs);
    setHistory(getAllWorksheets());
    setEditingIndex(newIndex);
    setEditDraft(JSON.parse(JSON.stringify(newQ)));
  };

  // ─── Image Upload for a Question ───
  const handleQuestionImageUpload = (e: React.ChangeEvent<HTMLInputElement>, isDraft: boolean, targetIdx?: number) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = String(event.target?.result || "");
      if (isDraft && editDraft) {
        setEditDraft({
          ...editDraft,
          imageUrl: dataUrl,
          svgContent: undefined,
        });
      } else if (targetIdx !== undefined && currentWorksheet) {
        const updatedQuestions = [...currentWorksheet.questions];
        updatedQuestions[targetIdx] = {
          ...updatedQuestions[targetIdx],
          imageUrl: dataUrl,
          svgContent: undefined,
        };
        const updatedWs = { ...currentWorksheet, questions: updatedQuestions };
        saveWorksheet(updatedWs);
        setCurrentWorksheet(updatedWs);
        setHistory(getAllWorksheets());
      }
    };
    reader.readAsDataURL(file);
  };

  // ─── Open AI Image Modal ───
  const handleOpenImageModal = (qIndex: number, defaultPrompt?: string) => {
    const q = currentWorksheet?.questions[qIndex];
    const prompt =
      defaultPrompt ||
      q?.imagePrompt ||
      `clean educational diagram of ${q?.questionText.slice(0, 50) || "scientific concept"}, simple, clear lines, white background`;

    setImageModal({
      isOpen: true,
      qIndex,
      prompt,
      isGenerating: false,
    });
  };

  // ─── Generate AI Image via Pollinations ───
  const handleGenerateImage = async () => {
    if (!currentWorksheet || imageModal.qIndex < 0 || !imageModal.prompt.trim()) return;

    setImageModal((p) => ({ ...p, isGenerating: true, error: undefined }));

    try {
      const res = await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-image",
          prompt: imageModal.prompt,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.message || "สร้างรูปไม่สำเร็จ");
      }

      const qIdx = imageModal.qIndex;
      if (editingIndex === qIdx && editDraft) {
        setEditDraft({
          ...editDraft,
          imageUrl: data.imageUrl,
          svgContent: undefined,
        });
      }

      const updatedQuestions = [...currentWorksheet.questions];
      updatedQuestions[qIdx] = {
        ...updatedQuestions[qIdx],
        imageUrl: data.imageUrl,
        svgContent: undefined,
      };

      const updatedWs = { ...currentWorksheet, questions: updatedQuestions };
      saveWorksheet(updatedWs);
      setCurrentWorksheet(updatedWs);
      setHistory(getAllWorksheets());
      setImageModal({ isOpen: false, qIndex: -1, prompt: "", isGenerating: false });
    } catch (err: any) {
      setImageModal((p) => ({ ...p, isGenerating: false, error: err.message || "เกิดข้อผิดพลาด" }));
    }
  };

  const CHOICE_LABELS = ["ก", "ข", "ค", "ง"];

  // ─── Select Studio Visual Template ───
  const handleSelectStudioTemplate = async (tpl: StudioWorksheetTemplate) => {
    const ws: WorksheetData = {
      id: generateWorksheetId(),
      title: tpl.title,
      subject: tpl.subject,
      level: tpl.level,
      grade: tpl.grade,
      standardCode: tpl.standardCode,
      difficulty: "medium",
      questions: JSON.parse(JSON.stringify(tpl.questions)),
      totalQuestions: tpl.questions.length,
      pointPerQuestion: 1,
      totalPoints: tpl.questions.length,
      createdAt: new Date().toISOString(),
      timerMinutes: 0,
    };
    saveWorksheet(ws);
    setCurrentWorksheet(ws);
    setActiveStudioTemplate(tpl);
    setHistory(getAllWorksheets());
    setView("result");
    try {
      await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", worksheet: ws }),
      });
    } catch {
      /* ignore */
    }
  };

  // ─── Smart Random Multi-Indicator Generator ───
  const handleSmartRandom = async (
    level: "kindergarten" | "primary" | "secondary",
    grade: string,
    subject?: string
  ) => {
    const { worksheet: ws, template: tpl } = buildSmartRandomWorksheet(level, grade, subject);
    saveWorksheet(ws);
    setCurrentWorksheet(ws);
    setActiveStudioTemplate(tpl);
    setHistory(getAllWorksheets());
    setView("result");
    try {
      await fetch("/api/ai-worksheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", worksheet: ws }),
      });
    } catch {
      /* ignore */
    }
  };

  // ─── Print Worksheet / Answer Key / Batch Class Print via Studio Engine ───
  const handlePrint = (mode: "student" | "teacher") => {
    if (!currentWorksheet) return;
    openStudioPrintWindow({
      worksheet: currentWorksheet,
      template: activeStudioTemplate,
      config: studioConfig,
      mode,
    });
  };

  const handleBatchPrintClass = () => {
    if (!currentWorksheet) return;
    openStudioPrintWindow({
      worksheet: currentWorksheet,
      template: activeStudioTemplate,
      config: studioConfig,
      mode: "batch-class",
      students: classroomStudents,
    });
  };

  // ═══════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════
  if (!subscription.isVip) {
    const isExpired = Boolean(subscription.expiresAt && subscription.daysRemaining <= 0);
    return (
      <LockedFeatureScreen
        featureName="สตูดิโอสร้างใบงานภาพสี A4 & ข้อสอบ AI 📝"
        description={
          isExpired
            ? "สิทธิ์ใช้งาน Class+ PRO ของคุณครูหมดอายุแล้ว (ขณะนี้อยู่ในแพ็กเกจฟรีเริ่มต้น) กรุณากรอกรหัสโค้ดหรือต่ออายุสิทธิ์เพื่อส่งออกและพิมพ์ใบงาน AI ต่อเนื่อง"
            : "คุณครูกำลังใช้งานแพ็กเกจเริ่มต้น (Free Starter) กรุณากรอกโค้ดสิทธิ์ (เช่น TEACHERVIP หรือ CLASSPLUS30) หรือสมัครแพ็กเกจ PRO เพื่อปลดล็อกใบงานภาพสีและเกม A4 ไม่จำกัด"
        }
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5">
      {/* ─── Minimal Studio Top Header ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ClassPlusBrandLockup
              size={28}
              subtitle=""
              showProBadge={false}
              allowPicker={false}
            />
            <span className="text-slate-300">•</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
              Worksheet Studio
            </span>
            <span className="text-xs text-slate-400">อนุบาล 1 – มัธยมศึกษาปีที่ 6</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
            Class+ สตูดิโอใบงานและข้อสอบมาตรฐาน
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 text-pretty">
            พรีวิวใบงาน A4 พร้อมตัวอย่างสำเร็จรูป • ปรับแต่งโลโก้โรงเรียน • สุ่มโจทย์ไม่ซ้ำ • พิมพ์รายชื่อทั้งห้อง
          </p>
        </div>

        {/* Clean Minimal Segmented Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                if (!currentWorksheet && STUDIO_WORKSHEET_TEMPLATES[0]) {
                  handleSelectStudioTemplate(STUDIO_WORKSHEET_TEMPLATES[0]);
                } else {
                  setView("result");
                }
              }}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                view === "result"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Eye className="size-4" />
              <span>พรีวิวใบงาน & ตัวอย่าง A4</span>
            </button>
            <button
              type="button"
              onClick={() => setView("generator")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                view === "generator"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="size-4" />
              <span>คลังแม่แบบ & สร้างด้วย AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHistory(getAllWorksheets());
                setView("history");
              }}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                view === "history"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Clock className="size-4" />
              <span>ประวัติ ({history.length})</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowCommercialModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-amber-300 px-3.5 py-2 text-xs font-black text-slate-950 shadow-[2px_2px_0_#18181b] hover:bg-amber-200 transition cursor-pointer"
          >
            <QrCode className="size-3.5" />
            <span>สมัคร PRO / PromptPay</span>
          </button>
        </div>
      </div>

      {/* ─── GENERATOR VIEW ─── */}
      {view === "generator" && (
        <div className="space-y-6">
          {/* 1. คลังใบงานพร้อมพิมพ์ 6 รูปแบบกิจกรรม + Smart Random (อนุบาล 1 – มัธยม) */}
          <WorksheetStudioLibrary
            onSelectTemplate={handleSelectStudioTemplate}
            onSmartRandom={handleSmartRandom}
            onOpenCommercialPlan={() => setShowCommercialModal(true)}
            activeTemplateId={activeStudioTemplate?.id}
          />

          {/* 2. ระบบ AI สร้างใบงาน/ข้อสอบสั่งได้ตามหัวข้อและสไลด์อ้างอิง */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-6">
          {/* Mode Selector (Minimal) */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BrainCircuit className="size-4 text-slate-700" />
                สร้างโจทย์ใหม่ด้วยระบบอัจฉริยะ
              </label>
              <span className="text-xs text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md font-medium">
                {form.engine === "gemini"
                  ? "โหมด AI สร้างโจทย์สด"
                  : "โหมดคลังข้อสอบมาตรฐาน"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, engine: "gemini" }))}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  form.engine === "gemini" || !form.engine
                    ? "border-slate-900 bg-white ring-1 ring-slate-900"
                    : "border-slate-200 bg-white/80 hover:bg-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                  <span>ระบบ AI อัจฉริยะ (Smart AI)</span>
                  <span className="text-xs bg-slate-900 text-white px-2 py-0.5 rounded-md font-medium">
                    แนะนำ
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                  สร้างโจทย์สดใหม่ตามหัวข้อที่พิมพ์ หรืออ้างอิงจากไฟล์สไลด์/ชีตสรุปของคุณครู
                </div>
              </button>

              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, engine: "curriculum-bank" }))}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  form.engine === "curriculum-bank"
                    ? "border-slate-900 bg-white ring-1 ring-slate-900"
                    : "border-slate-200 bg-white/80 hover:bg-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                  <span>คลังข้อสอบมาตรฐาน 100%</span>
                  <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium">
                    แม่นยำ
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                  ดึงโจทย์ตรงตามตัวชี้วัด 8 กลุ่มสาระ ตัวเลขและคำตอบผ่านการตรวจสอบ 100%
                </div>
              </button>
            </div>
          </div>

          {/* Topic */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-lg">💡 หัวข้อ / Concept ที่ต้องการ</label>
              <button
                onClick={() => setShowCatalog(!showCatalog)}
                className="text-sm px-3 py-1 bg-violet-50 text-violet-700 rounded-full hover:bg-violet-100 transition-all font-medium"
              >
                {showCatalog ? <X className="w-3 h-3 inline mr-1" /> : <BookOpen className="w-3 h-3 inline mr-1" />}
                {showCatalog ? "ปิดคลัง" : `คลัง Prompt (${BOXMERZ_PROMPTS.length})`}
              </button>
            </div>

            {/* Prompt Catalog Panel */}
            {showCatalog && (
              <div className="mb-4 p-4 bg-violet-50/50 rounded-2xl border border-violet-100 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
                        placeholder="ค้นหา Prompt..."
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <select
                    className="px-3 py-2 rounded-xl border text-sm"
                    value={catalogSubject}
                    onChange={(e) => setCatalogSubject(e.target.value)}
                  >
                    <option value="">ทุกวิชา</option>
                    {PROMPT_SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    className="px-3 py-2 rounded-xl border text-sm"
                    value={catalogLevel}
                    onChange={(e) => setCatalogLevel(e.target.value)}
                  >
                    <option value="">ทุกระดับ</option>
                    {PROMPT_LEVELS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {filteredPrompts.length === 0 && (
                    <p className="text-center text-sm opacity-50 py-4">ไม่พบ Prompt ที่ตรงกัน</p>
                  )}
                  {filteredPrompts.slice(0, 20).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => applyPrompt(p)}
                      className="w-full text-left p-3 bg-white rounded-xl border hover:border-violet-300 hover:shadow-sm transition-all group"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">{p.subject}</span>
                        <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">{p.level}</span>
                      </div>
                      <div className="font-medium text-sm">{p.title}</div>
                    </button>
                  ))}
                  {filteredPrompts.length > 20 && (
                    <p className="text-xs text-center opacity-50">แสดง 20 จาก {filteredPrompts.length} รายการ</p>
                  )}
                </div>
              </div>
            )}

            <textarea
              className="w-full px-4 py-3 rounded-2xl border-2 border-gray-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 transition-all resize-none text-base"
              rows={3}
              placeholder="เช่น: เรื่องระบบสุริยะ สำหรับนักเรียนชั้น ป.4 เน้นเรื่องดาวเคราะห์..."
              value={form.topic}
              onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
            />
          </div>

          {/* ─── Reference Material Grounding (ชีตสรุป / สไลด์ / บทเรียนที่สอน) ─── */}
          <div className="p-4 bg-gradient-to-br from-violet-50/70 to-indigo-50/50 rounded-2xl border border-violet-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="text-sm font-bold text-violet-950 flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-violet-600" />
                  อัปโหลดชีตสรุป / สไลด์ / ข้อมูลอ้างอิง (Ground-Truth 100%)
                </label>
                <p className="text-xs text-violet-700/80 mt-0.5">
                  AI จะออกข้อสอบโดยอ้างอิงเนื้อหาจากสไลด์/ชีตที่ให้มาเป็นเกณฑ์หลัก ห้ามมั่วข้อมูล (Zero Hallucination)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplySampleSlide}
                  className="text-xs px-2.5 py-1 bg-white hover:bg-violet-100 text-violet-700 font-medium rounded-lg border border-violet-200 shadow-2xs transition-all flex items-center gap-1"
                >
                  <span>🧪 ลองใส่ตัวอย่างสไลด์</span>
                </button>
                {(form.referenceMaterial || referenceFile) && (
                  <button
                    type="button"
                    onClick={handleClearReference}
                    className="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    title="ล้างข้อมูลอ้างอิง"
                  >
                    ล้างข้อมูล
                  </button>
                )}
              </div>
            </div>

            {/* Tabs: Paste Text vs Upload File */}
            <div className="flex gap-2 border-b border-violet-200/60 pb-2">
              <button
                type="button"
                onClick={() => setRefInputTab("paste")}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                  refInputTab === "paste"
                    ? "bg-violet-600 text-white shadow-xs"
                    : "bg-white/80 text-violet-900 hover:bg-white"
                }`}
              >
                ✍️ คัดลอกข้อความสไลด์/ชีตมาวาง
              </button>
              <button
                type="button"
                onClick={() => setRefInputTab("upload")}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                  refInputTab === "upload"
                    ? "bg-violet-600 text-white shadow-xs"
                    : "bg-white/80 text-violet-900 hover:bg-white"
                }`}
              >
                📎 อัปโหลดไฟล์ (PDF / สไลด์ / รูป / Text)
              </button>
            </div>

            {refInputTab === "paste" ? (
              <div className="space-y-1.5">
                <textarea
                  className="w-full px-3.5 py-2.5 rounded-xl border border-violet-200 bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100 transition-all text-sm resize-none font-sans text-slate-800"
                  rows={4}
                  placeholder="วางข้อความจากสไลด์ PowerPoint หรือชีตสรุปที่สอน เช่น:
1. การระเหยแห้ง ใช้แยกของแข็งที่ละลายในของเหลว เช่น การทำนาเกลือ
2. การตกผลึก ใช้แยกของแข็งที่ละลายในของเหลวอิ่มตัว เช่น สารส้ม น้ำตาล
3. การกรอง ใช้แยกของแข็งที่ไม่ละลายออกจากของเหลว..."
                  value={form.referenceMaterial || ""}
                  onChange={(e) => setForm((p) => ({ ...p, referenceMaterial: e.target.value }))}
                />
                <div className="flex items-center justify-between text-[11px] text-violet-700/70">
                  <span>💡 ข้อสอบจะอิงเนื้อหา คำศัพท์ และสูตรจากข้อความนี้ 100%</span>
                  <span>{(form.referenceMaterial || "").length} ตัวอักษร</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {referenceFile ? (
                  <div className="p-3 bg-white rounded-xl border border-violet-200 flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3 min-w-0">
                      {referenceFile.previewUrl ? (
                        <img
                          src={referenceFile.previewUrl}
                          alt="Preview"
                          className="w-12 h-12 rounded-lg object-cover border"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center font-bold text-xs shrink-0">
                          {referenceFile.name.endsWith(".pdf") ? "PDF" : "DOC"}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800 truncate">
                          {referenceFile.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {(referenceFile.size / 1024).toFixed(1)} KB • {referenceFile.isText ? "ข้อความถูกดึงเรียบร้อย" : "พร้อมประมวลผล Multimodal"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearReference}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-all shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-violet-300 rounded-xl bg-white/70 hover:bg-white cursor-pointer transition-all group">
                    <UploadCloud className="w-8 h-8 text-violet-400 group-hover:text-violet-600 transition-all mb-1" />
                    <span className="text-xs font-semibold text-violet-900">
                      คลิกเพื่อเลือกไฟล์ หรือลากไฟล์มาวางที่นี่
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5">
                      รองรับ PDF, รูปสไลด์ (PNG, JPG), สรุปบทเรียน (.txt, .md, .csv)
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv"
                      onChange={handleFileUpload}
                    />
                  </label>
                )}
                {form.referenceMaterial && (
                  <div className="text-[11px] text-slate-500 bg-white/80 p-2 rounded-lg border border-violet-100">
                    <span className="font-semibold text-violet-800">พรีวิวเนื้อหา:</span>{" "}
                    <span className="truncate inline-block max-w-[90%] align-bottom">
                      {form.referenceMaterial.slice(0, 120)}...
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mode Toggle */}
          <div>
            <label className="font-bold mb-2 block">🎯 เป้าหมายการวัดผล</label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: "teacher" as const, icon: "👩‍🏫", title: "สำหรับคุณครู", desc: "วัดผลตามตัวชี้วัดแกนกลาง" },
                { value: "parent" as const, icon: "🏠", title: "สำหรับผู้ปกครอง", desc: "วัดผลทักษะทั่วไป" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setForm((p) => ({ ...p, mode: opt.value }))}
                  className={`p-4 rounded-2xl border-2 text-left transition-all ${form.mode === opt.value
                    ? "border-amber-400 bg-amber-50 shadow-md"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                >
                  <div className="text-2xl mb-1">{opt.icon}</div>
                  <div className="font-bold">{opt.title}</div>
                  <div className="text-xs opacity-60">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Teacher Fields */}
          {form.mode === "teacher" && (
            <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-4">
              <h3 className="font-bold text-blue-800">🎓 ข้อมูลหลักสูตร (สำหรับครู)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">วิชา / กลุ่มสาระฯ</label>
                  <select
                    className="w-full px-3 py-2.5 rounded-xl border"
                    value={form.subject}
                    onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value, standardCode: "" }))}
                  >
                    <option value="">เลือกกลุ่มสาระ...</option>
                    {Object.entries(CURRICULUM_SUBJECTS).map(([code, data]) => (
                      <option key={code} value={code}>{data.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">มาตรฐาน / ตัวชี้วัด</label>
                  <select
                    className="w-full px-3 py-2.5 rounded-xl border"
                    value={form.standardCode}
                    onChange={(e) => setForm((p) => ({ ...p, standardCode: e.target.value }))}
                    disabled={!form.subject}
                  >
                    <option value="">{form.subject ? "เลือกมาตรฐาน..." : "เลือกกลุ่มสาระก่อน"}</option>
                    {Object.entries(standards).map(([code, name]) => (
                      <option key={code} value={code}>{code}: {name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ─── Difficulty Level Selector (ระดับความยากง่ายของข้อสอบ) ─── */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
              <label className="font-bold text-base flex items-center gap-1.5 text-slate-800">
                <Sliders className="w-4 h-4 text-amber-500" />
                ระดับความยากง่ายของข้อสอบ (Calibrated Depth)
              </label>
              <span className="text-xs text-slate-500">
                ปรับความลึกทางปัญญาตามหลักสูตรแกนกลาง และ Bloom's Taxonomy
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const isSelected = (form.difficulty || "medium") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, difficulty: opt.value }))}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                      isSelected
                        ? opt.value === "easy"
                          ? "border-emerald-500 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-200"
                          : opt.value === "hard"
                          ? "border-rose-500 bg-rose-50/70 shadow-xs ring-2 ring-rose-200"
                          : "border-amber-500 bg-amber-50/70 shadow-xs ring-2 ring-amber-200"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{opt.icon}</span>
                      {isSelected && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            opt.value === "easy"
                              ? "bg-emerald-200 text-emerald-800"
                              : opt.value === "hard"
                              ? "bg-rose-200 text-rose-800"
                              : "bg-amber-200 text-amber-800"
                          }`}
                        >
                          ✓ เลือกอยู่
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-slate-800 mt-1">{opt.label}</div>
                    <div className="text-xs text-slate-500 mt-1 leading-relaxed">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Level & Grade & Options */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-sm font-medium mb-1 block">ระดับการศึกษา</label>
              <select
                className="w-full px-3 py-2.5 rounded-xl border"
                value={form.level}
                onChange={(e) => {
                  const newLevel = e.target.value as "kindergarten" | "primary" | "secondary";
                  const validGrades = getGradesForLevel(newLevel);
                  const stillValid = validGrades.some((g) => g.value === form.grade);
                  setForm((p) => ({
                    ...p,
                    level: newLevel,
                    grade: stillValid ? p.grade : validGrades[0]?.value || "1",
                  }));
                }}
              >
                {LEVEL_OPTIONS.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">ชั้นปี</label>
              <select
                className="w-full px-3 py-2.5 rounded-xl border"
                value={form.grade}
                onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
              >
                {getGradesForLevel(form.level).map((g) => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">จำนวนข้อ</label>
              <input
                type="number"
                min={1}
                max={30}
                className="w-full px-3 py-2.5 rounded-xl border"
                value={form.questionCount}
                onChange={(e) => setForm((p) => ({ ...p, questionCount: Math.max(1, Math.min(30, Number(e.target.value))) }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">คะแนน/ข้อ</label>
              <input
                type="number"
                min={1}
                max={10}
                className="w-full px-3 py-2.5 rounded-xl border"
                value={form.pointPerQuestion}
                onChange={(e) => setForm((p) => ({ ...p, pointPerQuestion: Math.max(1, Number(e.target.value)) }))}
              />
            </div>
          </div>

          {/* Total & Timer */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 bg-gray-50 rounded-xl text-center">
              <div className="text-xs opacity-60">คะแนนรวม</div>
              <div className="text-xl font-bold text-amber-600">{form.questionCount * form.pointPerQuestion}</div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">⏱️ จำกัดเวลาสอบ (นาที, 0 = ไม่จำกัด)</label>
              <input
                type="number"
                min={0}
                max={180}
                className="w-full px-3 py-2.5 rounded-xl border"
                value={form.timerMinutes}
                onChange={(e) => setForm((p) => ({ ...p, timerMinutes: Math.max(0, Number(e.target.value)) }))}
              />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
              ⚠️ {error}
            </div>
          )}

          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={isLoading}
            className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-base rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-3">
                <span className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                {loadingStep}
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <Sparkles className="size-4" />
                สร้างใบงานและข้อสอบทันที
              </span>
            )}
          </button>
          </div>
        </div>
      )}

      {/* ─── RESULT VIEW (MINIMAL A4 STUDIO + SAMPLE PREVIEW) ─── */}
      {view === "result" && currentWorksheet && (
        <div className="space-y-5">
          {/* Minimal Result Status & Online Link Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {currentWorksheet.subject && (
                  <span className="text-xs px-2 py-0.5 bg-slate-900 text-white rounded-md font-medium">
                    {getSubjectName(currentWorksheet.subject)}
                  </span>
                )}
                <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-medium">
                  {getLevelLabel(currentWorksheet.level)} ({formatGradeDisplay(currentWorksheet.level, currentWorksheet.grade)})
                </span>
                <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md font-medium tabular-nums">
                  {currentWorksheet.totalQuestions} ข้อ • {currentWorksheet.totalPoints} คะแนน
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {studioConfig.customTitle?.trim() || currentWorksheet.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handlePrint("student")}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Printer className="size-3.5" />
                พิมพ์ใบงาน A4
              </button>
              <button
                type="button"
                onClick={() => handlePrint("teacher")}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                พิมพ์ใบเฉลย
              </button>
              <button
                type="button"
                onClick={() => handleBatchPrintClass()}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Users className="size-3.5" />
                พิมพ์ทั้งห้อง ({classroomStudents.length} คน)
              </button>
              <button
                type="button"
                onClick={copyQuizLink}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                {copied ? <CheckCircle2 className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "คัดลอกลิงก์แล้ว" : "คัดลอกลิงก์ส่งนักเรียน"}
              </button>
            </div>
          </div>

          {/* ─── STUDIO CUSTOMIZER & VISUAL ACTIVITY PREVIEW (SPLIT VIEW + SAMPLE SWITCHER) ─── */}
          <WorksheetStudioCustomizerAndVisualPreview
            template={activeStudioTemplate}
            config={studioConfig}
            onChangeConfig={handleUpdateStudioConfig}
            classroomStudents={classroomStudents}
            classroomName={classroomName}
            onPrintSingle={handlePrint}
            onPrintBatchClass={handleBatchPrintClass}
            onSelectSampleTemplate={handleSelectStudioTemplate}
            onVariationChange={(newTpl) => {
              setActiveStudioTemplate(newTpl);
              if (currentWorksheet) {
                const updatedWs: WorksheetData = {
                  ...currentWorksheet,
                  title: newTpl.title,
                  questions: JSON.parse(JSON.stringify(newTpl.questions)),
                };
                setCurrentWorksheet(updatedWs);
                saveWorksheet(updatedWs);
              }
            }}
            onOpenCommercialPlan={() => setShowCommercialModal(true)}
          />

          {/* Questions List (รองรับการแก้ไขทุกข้อ + รูปภาพ/แผนภาพ) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-500" />
                รายการข้อสอบ ({currentWorksheet.questions.length} ข้อ)
              </h3>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="text-xs px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มข้อสอบใหม่
              </button>
            </div>

            {currentWorksheet.questions.map((q, idx) => {
              const isEditing = editingIndex === idx && editDraft !== null;

              if (isEditing && editDraft) {
                // ─── INLINE EDIT MODE CARD ───
                return (
                  <div key={idx} className="bg-white rounded-3xl shadow-md border-2 border-amber-400 p-5 space-y-4 ring-4 ring-amber-100 transition-all">
                    <div className="flex items-center justify-between pb-3 border-b border-amber-200">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 bg-amber-500 text-white rounded-xl flex items-center justify-center font-bold text-sm">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-800 text-sm">กำลังแก้ไขข้อที่ {idx + 1}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-xs"
                        >
                          <Save className="w-3.5 h-3.5" /> บันทึกข้อนี้
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-medium transition-all"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </div>

                    {/* Question Text Input */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">ข้อความคำถาม / โจทย์</label>
                      <textarea
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 transition-all text-sm resize-none font-medium text-slate-900"
                        rows={2}
                        value={editDraft.questionText}
                        onChange={(e) => setEditDraft({ ...editDraft, questionText: e.target.value })}
                        placeholder="พิมพ์โจทย์คำถาม..."
                      />
                    </div>

                    {/* Diagram / Image Tooling */}
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-indigo-500" />
                          รูปภาพ / แผนภาพประกอบโจทย์
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenImageModal(idx, editDraft.imagePrompt)}
                            className="text-xs px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg border border-indigo-200 transition-all flex items-center gap-1"
                          >
                            <Wand2 className="w-3 h-3 text-indigo-600" /> สร้างรูปด้วย AI
                          </button>
                          <label className="text-xs px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded-lg border border-slate-300 cursor-pointer transition-all flex items-center gap-1">
                            <UploadCloud className="w-3 h-3 text-slate-500" /> อัปโหลดรูป
                            <input
                              type="file"
                              className="hidden"
                              accept="image/*"
                              onChange={(e) => handleQuestionImageUpload(e, true)}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Preview Image / SVG if exists in draft */}
                      {editDraft.svgContent && (
                        <div className="p-3 bg-white rounded-xl border flex flex-col items-center gap-2">
                          <div dangerouslySetInnerHTML={{ __html: editDraft.svgContent }} className="max-w-[280px] w-full" />
                          <div className="flex items-center justify-between w-full pt-2 border-t text-xs">
                            <span className="text-slate-500 text-[11px]">แผนภาพเวกเตอร์ SVG (คมชัด ไม่แตก)</span>
                            <button
                              type="button"
                              onClick={() => setEditDraft({ ...editDraft, svgContent: undefined })}
                              className="text-red-500 hover:text-red-700"
                            >
                              ลบแผนภาพ
                            </button>
                          </div>
                        </div>
                      )}

                      {editDraft.imageUrl && (
                        <div className="p-3 bg-white rounded-xl border space-y-2">
                          <div className={`flex ${editDraft.imageAlign === "left" ? "justify-start" : editDraft.imageAlign === "right" ? "justify-end" : "justify-center"}`}>
                            <img
                              src={editDraft.imageUrl}
                              alt="Draft Preview"
                              className="max-h-48 max-w-full rounded-xl border object-contain"
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs pt-1 border-t text-slate-500">
                            <div className="flex items-center gap-1">
                              <span className="text-[11px]">การจัดวาง:</span>
                              {(["left", "center", "right"] as const).map((align) => (
                                <button
                                  key={align}
                                  type="button"
                                  onClick={() => setEditDraft({ ...editDraft, imageAlign: align })}
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                    (editDraft.imageAlign || "center") === align ? "bg-indigo-600 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {align === "left" ? "ชิดซ้าย" : align === "right" ? "ชิดขวา" : "กึ่งกลาง"}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditDraft({ ...editDraft, imageUrl: undefined })}
                              className="text-red-500 hover:text-red-700 font-medium"
                            >
                              ลบรูปภาพ
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Choices & Correct Answer Selector */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-2 block">
                        ตัวเลือกคำตอบ 4 ข้อ (คลิกเลือกปุ่มสีเขียวเพื่อกำหนดข้อที่ถูกต้อง)
                      </label>
                      <div className="space-y-2">
                        {editDraft.choices.map((choice: string, ci: number) => {
                          const label = CHOICE_LABELS[ci];
                          const isCorrect = editDraft.correctAnswer === label;
                          return (
                            <div key={ci} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditDraft({ ...editDraft, correctAnswer: label as any })}
                                className={`w-8 h-8 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 transition-all ${
                                  isCorrect
                                    ? "bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300"
                                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                                }`}
                                title={isCorrect ? "คำตอบที่ถูกต้อง (เฉลย)" : "คลิกเพื่อให้เป็นคำตอบที่ถูก"}
                              >
                                {isCorrect ? "✓" : label}
                              </button>
                              <input
                                type="text"
                                className={`flex-1 px-3.5 py-2 rounded-xl border text-sm transition-all ${
                                  isCorrect
                                    ? "border-emerald-400 bg-emerald-50/40 font-medium text-emerald-950"
                                    : "border-gray-200 bg-white text-slate-800"
                                }`}
                                value={choice}
                                onChange={(e) => {
                                  const newChoices = [...editDraft.choices] as [string, string, string, string];
                                  newChoices[ci] = e.target.value;
                                  setEditDraft({ ...editDraft, choices: newChoices });
                                }}
                                placeholder={`พิมพ์ตัวเลือก ${label}...`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Explanation */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">💡 คำอธิบายเฉลยและวิธีคิด</label>
                      <textarea
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-amber-400 transition-all text-xs resize-none text-slate-800"
                        rows={2}
                        value={editDraft.explanation}
                        onChange={(e) => setEditDraft({ ...editDraft, explanation: e.target.value })}
                        placeholder="อธิบายวิธีคิดหรือเหตุผลทางวิชาการ..."
                      />
                    </div>

                    {/* Bottom controls */}
                    <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(idx)}
                        className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> ลบข้อนี้
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="px-3.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-medium transition-all"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-xs"
                        >
                          <Save className="w-3.5 h-3.5" /> บันทึกการแก้ไข
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              // ─── NORMAL DISPLAY CARD ───
              return (
                <div key={idx} className="bg-white/90 backdrop-blur rounded-2xl shadow border p-5 hover:shadow-md transition-all group">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="font-bold flex items-start gap-2 flex-1">
                      <span className="shrink-0 w-8 h-8 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center text-sm font-bold">
                        {q.questionNumber}
                      </span>
                      <span className="pt-1 text-slate-900 leading-relaxed">{q.questionText}</span>
                    </div>
                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() =>
                          speakWorksheetText(
                            `ข้อที่ ${q.questionNumber}. ${q.questionText}. ตัวเลือก. ก. ${cleanChoiceText(q.choices[0])}. ข. ${cleanChoiceText(q.choices[1])}. ค. ${cleanChoiceText(q.choices[2])}. ง. ${cleanChoiceText(q.choices[3])}`
                          )
                        }
                        className="px-2 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg transition-all flex items-center gap-1"
                        title="ฟังเสียงอ่านโจทย์และตัวเลือกข้อนี้"
                      >
                        <Volume2 className="w-3 h-3 text-indigo-600" /> ฟังเสียง
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartEdit(idx)}
                        className="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg transition-all flex items-center gap-1"
                        title="แก้ไขข้อความ โจทย์ ตัวเลือก หรือรูปภาพ"
                      >
                        <Pencil className="w-3 h-3 text-amber-600" /> แก้ไขข้อนี้
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(idx)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        title="ลบข้อนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Diagram / Image Rendering */}
                  {q.svgContent && (
                    <div className={`my-3 p-3 bg-slate-50 rounded-2xl border ${q.imageAlign === "left" ? "text-left" : q.imageAlign === "right" ? "text-right" : "text-center flex justify-center"}`}>
                      <div dangerouslySetInnerHTML={{ __html: q.svgContent }} className="max-w-[280px] w-full" />
                    </div>
                  )}

                  {q.imageUrl && (
                    <div className={`my-3 ${q.imageAlign === "left" ? "text-left" : q.imageAlign === "right" ? "text-right" : "text-center flex justify-center"}`}>
                      <img
                        src={q.imageUrl}
                        alt={`ภาพประกอบข้อที่ ${q.questionNumber}`}
                        className="max-h-56 max-w-full rounded-2xl border shadow-xs object-contain"
                      />
                    </div>
                  )}

                  {/* Suggest Image Badge if no image yet */}
                  {q.suggestsImage && !q.imageUrl && !q.svgContent && (
                    <div className="my-2.5 p-2.5 bg-amber-50/80 border border-amber-200/70 rounded-xl flex items-center justify-between gap-2 text-xs">
                      <span className="text-amber-800 flex items-center gap-1.5 font-medium">
                        💡 ข้อนี้แนะนำให้มีรูปภาพประกอบ {q.imagePrompt ? `(${q.imagePrompt.slice(0, 45)}...)` : ""}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenImageModal(idx, q.imagePrompt)}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold flex items-center gap-1 shadow-2xs transition-all"
                        >
                          <Wand2 className="w-3 h-3" /> สร้างรูป AI
                        </button>
                        <label className="px-2 py-1 bg-white hover:bg-amber-100 text-amber-800 rounded-lg font-medium border border-amber-300 cursor-pointer flex items-center gap-1 transition-all">
                          <UploadCloud className="w-3 h-3" /> อัปโหลดรูป
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*"
                            onChange={(e) => handleQuestionImageUpload(e, false, idx)}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Choices */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 ml-10 mt-3">
                    {q.choices.map((choice, ci) => {
                      const label = CHOICE_LABELS[ci];
                      const isCorrect = label === q.correctAnswer;
                      return (
                        <div
                          key={ci}
                          className={`px-4 py-2.5 rounded-xl border text-sm transition-all ${
                            showAnswers && isCorrect
                              ? "bg-emerald-50 border-emerald-400 font-medium"
                              : "bg-gray-50 border-gray-200"
                          }`}
                        >
                          <span className="font-bold mr-2">{label}.</span>
                          <span>{cleanChoiceText(choice)}</span>
                          {showAnswers && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 inline ml-2 text-emerald-600" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Explanation */}
                  {showAnswers && (
                    <div className="mt-3 ml-10 p-3 bg-blue-50 rounded-xl text-sm text-blue-800 border border-blue-100">
                      <strong>เฉลย: {q.correctAnswer}.</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Big Add Question Button */}
            <button
              type="button"
              onClick={handleAddQuestion}
              className="w-full py-4 border-2 border-dashed border-amber-300 hover:border-amber-500 rounded-2xl bg-amber-50/50 hover:bg-amber-50 text-amber-800 font-bold text-sm transition-all flex items-center justify-center gap-2 group shadow-2xs"
            >
              <PlusCircle className="w-5 h-5 text-amber-600 group-hover:scale-110 transition-transform" />
              เพิ่มข้อสอบข้อใหม่ (Add Question)
            </button>
          </div>

          {/* Student Attempts */}
          {(() => {
            const attempts = liveAttempts.length > 0 ? liveAttempts : getAttemptsForWorksheet(currentWorksheet.id);
            return (
              <div className="bg-white/90 backdrop-blur rounded-3xl shadow-lg border p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-lg flex items-center gap-2">
                    <Users className="w-5 h-5 text-violet-500" />
                    ผลสอบนักเรียน ({attempts.length} คน)
                  </h3>
                  <button
                    onClick={() => fetchLiveAttempts(currentWorksheet.id)}
                    disabled={isRefreshingAttempts}
                    className="text-xs px-3 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 rounded-full flex items-center gap-1.5 font-medium transition-all border border-violet-200"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAttempts ? "animate-spin" : ""}`} />
                    {isRefreshingAttempts ? "กำลังซิงก์..." : "รีเฟรชผลสอบล่าสุด"}
                  </button>
                </div>

                {attempts.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 text-sm">
                    <p className="font-medium text-gray-600">ยังไม่มีนักเรียนส่งคำตอบ</p>
                    <p className="text-xs opacity-70 mt-1">คัดลอกลิงก์สอบด้านบนส่งให้นักเรียนในไลน์หรือห้องเรียน เมื่อนักเรียนส่งคำตอบ ผลคะแนนจะขึ้นที่นี่ทันที</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-gray-600">
                          <th className="py-2.5 px-3">ชื่อ</th>
                          <th className="py-2.5 px-3">เลขที่</th>
                          <th className="py-2.5 px-3">ห้อง</th>
                          <th className="py-2.5 px-3">คะแนน</th>
                          <th className="py-2.5 px-3">%</th>
                          <th className="py-2.5 px-3">พฤติกรรม</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attempts.map((a, i) => {
                          const pct = a.totalQuestions > 0 ? Math.round((a.score / a.totalQuestions) * 100) : 0;
                          return (
                            <tr key={i} className="border-b hover:bg-gray-50/80 transition-all">
                              <td className="py-2.5 px-3 font-semibold text-gray-900">{a.studentName}</td>
                              <td className="py-2.5 px-3 text-gray-600">{a.studentId}</td>
                              <td className="py-2.5 px-3 text-gray-600">{a.roomNo}</td>
                              <td className="py-2.5 px-3 font-bold text-amber-700">{a.score}/{a.totalQuestions}</td>
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${pct >= 60 ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                                  {pct}%
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                {a.flaggedSuspicious ? (
                                  <span className="text-red-600 text-xs font-medium flex items-center gap-1">
                                    ⚠️ สลับหน้าจอ {a.tabSwitches} ครั้ง
                                  </span>
                                ) : (
                                  <span className="text-emerald-600 text-xs font-medium">✓ ปกติ</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ─── HISTORY VIEW ─── */}
      {view === "history" && (
        <div className="space-y-4">
          {history.length === 0 ? (
            <div className="bg-white/90 backdrop-blur rounded-3xl shadow-lg border p-12 text-center">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-lg font-medium opacity-60">ยังไม่มีข้อสอบที่สร้างไว้</p>
              <button
                onClick={() => setView("generator")}
                className="mt-4 px-6 py-2 bg-amber-500 text-white rounded-xl font-medium"
              >
                สร้างข้อสอบชุดแรก
              </button>
            </div>
          ) : (
            history.map((ws) => {
              const attempts = getAttemptsForWorksheet(ws.id);
              return (
                <div
                  key={ws.id}
                  className="bg-white/90 backdrop-blur rounded-2xl shadow border p-5 hover:shadow-lg transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => loadFromHistory(ws)} className="text-left flex-1">
                      <div className="font-bold">{ws.title}</div>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {ws.subject && (
                          <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">
                            {getSubjectName(ws.subject)}
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 bg-gray-100 rounded-full text-gray-700">
                          {formatGradeDisplay(ws.level, ws.grade)}
                        </span>
                        {ws.difficulty && (
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            ws.difficulty === "easy"
                              ? "bg-emerald-100 text-emerald-800"
                              : ws.difficulty === "hard"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}>
                            {ws.difficulty === "easy" ? "ง่าย" : ws.difficulty === "hard" ? "ท้าทาย" : "ปานกลาง"}
                          </span>
                        )}
                        {ws.hasReferenceMaterial && (
                          <span className="text-xs px-2 py-0.5 bg-violet-100 text-violet-800 rounded-full flex items-center gap-1">
                            <FileText className="w-2.5 h-2.5" /> ชีตอ้างอิง
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 bg-gray-100 rounded-full">
                          {ws.totalQuestions} ข้อ
                        </span>
                        {attempts.length > 0 && (
                          <span className="text-xs px-2 py-0.5 bg-violet-100 text-violet-700 rounded-full">
                            {attempts.length} คนทำแล้ว
                          </span>
                        )}
                        <span className="text-xs opacity-50">
                          {new Date(ws.createdAt).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}
                        </span>
                      </div>
                    </button>
                    <button
                      onClick={() => handleDelete(ws.id)}
                      className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ─── AI Image Generator Modal (สร้างรูปประกอบรายข้อ) ─── */}
      {imageModal.isOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
                  <Wand2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    สร้างรูปภาพประกอบข้อที่ {imageModal.qIndex + 1} ด้วย AI
                  </h3>
                  <p className="text-xs text-slate-500">
                    สร้างภาพเพื่อการศึกษาฟรี ไม่ติดโควตา (On-demand AI Generator)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImageModal({ ...imageModal, isOpen: false })}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                คำสั่งอธิบายรูปภาพ (Image Prompt)
              </label>
              <textarea
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 text-sm font-sans resize-none transition-all"
                rows={3}
                value={imageModal.prompt}
                onChange={(e) => setImageModal({ ...imageModal, prompt: e.target.value })}
                placeholder="ระบุสิ่งที่ต้องการให้ปรากฏในรูป เช่น diagram of human eye anatomy with cornea and retina labeled..."
              />
              <p className="text-[11px] text-slate-400 mt-1">
                💡 แนะนำใช้คำภาษาอังกฤษกระชับ จะได้แผนภาพที่คมชัดและถูกต้องทางวิชาการ
              </p>
            </div>

            {imageModal.error && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">
                ⚠️ {imageModal.error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImageModal({ ...imageModal, isOpen: false })}
                disabled={imageModal.isGenerating}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 transition-all"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleGenerateImage}
                disabled={imageModal.isGenerating || !imageModal.prompt.trim()}
                className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {imageModal.isGenerating ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    กำลังสร้างรูป...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3.5 h-3.5" />
                    🚀 สร้างรูปทันที
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── PROMPTPAY QR CHECKOUT & LICENSE KEY MODAL ─── */}
      <PromptPayCheckoutModal
        isOpen={showCommercialModal}
        onClose={() => setShowCommercialModal(false)}
      />
    </div>
  );
}
