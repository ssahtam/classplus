"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { useTeacherProfile, getUserEnteredTeacherFullName } from "@/lib/teacher-profile";
import { useAuthUserId } from "@/lib/auth-identity";
import { resolvePlanAuthor, withTeacherPrefix } from "@/lib/lesson-plan-authorship";
import {
  buildDossierDraftKey,
  countLegacyUnownedDossierDrafts,
  EMPTY_DOSSIER_DRAFT,
  getDossierStorageKey,
  isDossierDraftEmpty,
  loadDossierDraft,
  saveDossierDraft,
  type DossierReflectionDraft,
} from "@/lib/dossier-draft-scope";
import { LessonPlanContent, LessonPlanInput } from "@/lib/lesson-plan";
import {
  buildOfficialDossierHtml,
  computePostLessonStatsFromGradebook,
  DossierSectionOptions,
  DEFAULT_DOSSIER_SECTIONS,
  PostLessonComputedData,
} from "@/lib/official-dossier-builder";
import {
  getGradebookAssignments,
  getGradebookScores,
} from "@/lib/gradebook-sync";
import { SHARED_DEMO_CLASSROOM, getStoredDemoStudents, getStoredDemoClassrooms } from "@/lib/demo-classroom-data";
import {
  X,
  Download,
  Printer,
  Sparkles,
  CheckCircle2,
  FileText,
  Sliders,
  Check,
  Award,
  Layers,
  School,
  RefreshCw,
  Eye,
  FileSpreadsheet,
} from "lucide-react";
import { BookOpen } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

/** 🛡️ DOC-6: sessionStorage เมื่ออยู่ฝั่ง browser เท่านั้น */
function getDraftStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

interface OfficialDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan?: LessonPlanContent | null;
  input?: LessonPlanInput | null;
  classroomId?: string;
  planId?: string;
}

export default function OfficialDossierModal({
  isOpen,
  onClose,
  plan,
  input,
  classroomId,
  planId,
}: OfficialDossierModalProps) {
  const { profile } = useTeacherProfile();

  // 1. Section Checklist State
  const [sections, setSections] = useState<DossierSectionOptions>(DEFAULT_DOSSIER_SECTIONS);

  // 2. Available classrooms
  const availableClassrooms = useMemo(() => {
    const rooms = getStoredDemoClassrooms();
    return Array.isArray(rooms) && rooms.length > 0 ? rooms : [SHARED_DEMO_CLASSROOM];
  }, [isOpen]);

  // 3. Classroom selector for Post-Lesson Report
  const [selectedClassId, setSelectedClassId] = useState<string>(classroomId || SHARED_DEMO_CLASSROOM.id);

  // 4. 🛡️ DOC-6: Isolated Reflection Drafts keyed by บัญชีที่ยืนยันแล้ว + ห้อง + แผน
  // บัญชีมาจาก supabase.auth (ผ่าน AuthIdentityProvider) เท่านั้น — ไม่ใช้ชื่อ/อีเมลใน local profile
  const authUserId = useAuthUserId();
  const [reflectionDrafts, setReflectionDrafts] = useState<Record<string, DossierReflectionDraft>>({});

  const activeKey = useMemo(
    () => buildDossierDraftKey(authUserId, selectedClassId, planId),
    [authUserId, selectedClassId, planId]
  );
  const activeStorageKey = useMemo(
    () => getDossierStorageKey(authUserId, selectedClassId, planId),
    [authUserId, selectedClassId, planId]
  );

  const activeDraft: DossierReflectionDraft = useMemo(() => {
    if (activeKey in reflectionDrafts) {
      return reflectionDrafts[activeKey];
    }
    // ไม่มีตัวตน/แผนที่ยืนยันได้ → activeStorageKey เป็น null จึงไม่อ่าน draft ของใครเลย
    return loadDossierDraft(getDraftStorage(), activeStorageKey) ?? EMPTY_DOSSIER_DRAFT;
  }, [activeKey, activeStorageKey, reflectionDrafts]);

  const legacyDraftCount = useMemo(
    () => (isOpen ? countLegacyUnownedDossierDrafts(getDraftStorage()) : 0),
    [isOpen]
  );

  const commitDraft = (updated: DossierReflectionDraft) => {
    setReflectionDrafts((prev) => ({
      ...prev,
      [activeKey]: updated,
    }));
    saveDossierDraft(getDraftStorage(), activeStorageKey, updated);
  };

  const handleUpdateDraft = (field: keyof DossierReflectionDraft, value: string) => {
    commitDraft({
      ...activeDraft,
      [field]: value,
    });
  };

  // plan.postNotes ไม่ได้ผูกกับห้องใด จึงนำมาใช้ได้เมื่อครูกดยืนยันว่าเป็นของห้องนี้เท่านั้น
  const planReflection: DossierReflectionDraft = {
    observations: plan?.postNotes?.observationsAndProblems || "",
    solutions: plan?.postNotes?.suggestionsAndSolutions || "",
    outcomes: plan?.postNotes?.improvementsAfterFix || "",
  };
  const hasPlanReflection = !isDossierDraftEmpty(planReflection);

  const handleApplyPlanReflection = () => {
    if (!hasPlanReflection) return;
    if (
      !isDossierDraftEmpty(activeDraft) &&
      !confirm("ห้องนี้มีบันทึกสะท้อนผลอยู่แล้ว ต้องการแทนที่ด้วยบันทึกจากแผนการสอนหรือไม่?")
    ) {
      return;
    }
    commitDraft({ ...planReflection });
  };

  // 5. Compute classroom gradebook stats
  const stats = useMemo(() => {
    const allStudents = getStoredDemoStudents();
    const students = allStudents.filter((s) => s.classId === selectedClassId);
    // B5A: สมุดคะแนนของบัญชีนี้เท่านั้น — อ่านไม่ได้/ไม่มีตัวตน = ไม่มีคะแนน (ไม่อ่านคีย์ global เดิม)
    const assignmentsRes = getGradebookAssignments(authUserId, selectedClassId);
    const scoresRes = getGradebookScores(authUserId, selectedClassId);
    const assignments = assignmentsRes.ok ? assignmentsRes.value : [];
    const scores = scoresRes.ok ? scoresRes.value : {};
    return computePostLessonStatsFromGradebook(students, assignments, scores);
  }, [selectedClassId, authUserId]);

  // 6. Merge computed stats with isolated reflection draft for the active context
  const postData: PostLessonComputedData = useMemo(() => {
    return {
      ...stats,
      observations: activeDraft.observations,
      solutions: activeDraft.solutions,
      outcomes: activeDraft.outcomes,
    };
  }, [stats, activeDraft]);

  const [previewTab, setPreviewTab] = useState<"preview" | "config">("preview");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fallback default input and plan if opened from Gradebook without active AI plan
  const resolvedInput: LessonPlanInput = useMemo(() => {
    if (input) return input;
    return {
      title: "การจัดการเรียนรู้เชิงรุก Active Learning",
      gradeLevel: "ป.2",
      subject: "วิทยาศาสตร์และเทคโนโลยี",
      unit: "หน่วยการเรียนรู้ที่ 2: วงจรชีวิตและสิ่งแวดล้อม",
      topic: "การถ่ายทอดพลังงานและระบบนิเวศรอบตัว",
      hours: 1,
      timeLabel: "1 คาบ (50 นาที)",
      planNumber: 1,
      subjectCode: "ว12101",
      standards: ["ว 1.2 ป.2/1", "ว 1.2 ป.2/2"],
      indicators: ["ระบุและเปรียบเทียบวงจรชีวิตของพืชและสัตว์", "ตระหนักถึงคุณค่าของชีวิตพืชและสัตว์"],
      manualObjectives: true,
      objectiveK: "อธิบายขั้นตอนการถ่ายทอดพลังงานในระบบนิเวศและห่วงโซ่อาหารได้ถูกต้อง",
      objectiveP: "เขียนแผนภาพผังงานจำลองสายใยอาหารร่วมกับกลุ่มได้สมบูรณ์",
      objectiveA: "มีความรับผิดชอบ กระตือรือร้น และเห็นคุณค่าของการอนุรักษ์สิ่งแวดล้อม",
      classroomVision: "พัฒนาทักษะการคิดวิเคราะห์ผ่านการทดลองและการทำงานเป็นทีม",
      pedagogy: "Active Learning 5 ขั้นตอน",
      competencies: ["การสื่อสาร", "การคิดแก้ปัญหา", "ทักษะชีวิต"],
      characteristics: ["มีวินัย", "ใฝ่เรียนรู้", "มุ่งมั่นในการทำงาน"],
      classroomContext: "ห้องเรียนปกติ อุปกรณ์ครบครัน",
      integrationSubject: "ศิลปะและภาษาไทย",
      skills21: ["Critical Thinking", "Collaboration", "Communication"],
      directionTags: ["Active Learning", "Hands-on"],
      extraDetails: "เน้นการลงมือปฏิบัติจริง",
      pedagogies: ["Active Learning"],
      focus: "กระบวนการกลุ่ม",
    };
  }, [input]);

  const resolvedPlan: LessonPlanContent = useMemo(() => {
    if (plan) return plan;
    return {
      planNumber: 1,
      subjectCode: resolvedInput.subjectCode || "ว12101",
      teachingDate: new Date().toLocaleDateString("th-TH"),
      teachingDuration: resolvedInput.timeLabel || "1 คาบ (50 นาที)",
      semester: "1",
      academicYear: "2569",
      // DOC-6B: ไม่แต่งชื่อ/รหัสครู
      teacherName: getUserEnteredTeacherFullName(),
      teacherCode: "",
      // DOC-6C: ไม่แต่งชื่อโรงเรียน — ใช้ค่าที่ครูกรอกในแผนเท่านั้น
      schoolName: "",
      standards: resolvedInput.standards?.join(", ") || "ว 1.2 ป.2/1",
      keyConcept: "สิ่งมีชีวิตทุกชนิดมีความสัมพันธ์ซึ่งกันและกันผ่านการถ่ายทอดพลังงานในรูปแบบห่วงโซ่อาหาร",
      objectives: {
        k: resolvedInput.objectiveK,
        p: resolvedInput.objectiveP,
        a: resolvedInput.objectiveA,
      },
      learningContent: "ความหมายของห่วงโซ่อาหาร ผู้ผลิต ผู้บริโภค และบทบาทในระบบนิเวศ",
      competencies: resolvedInput.competencies,
      characteristics: resolvedInput.characteristics,
      pedagogyTitle: resolvedInput.pedagogy,
      introSteps: [
        { stepNumber: 1, description: "ครูนำภาพสิ่งมีชีวิตหลากหลายชนิดมาแสดง แล้วตั้งคำถามกระตุ้นความอยากรู้ว่า สิ่งมีชีวิตเหล่านี้กินอะไรเป็นอาหาร" },
        { stepNumber: 2, description: "นักเรียนร่วมกันวิเคราะห์และแลกเปลี่ยนความคิดเห็นเกี่ยวกับความสัมพันธ์ระหว่างสัตว์และพืช" },
      ],
      instructionSteps: [
        { stepNumber: 1, description: "แบ่งนักเรียนเป็นกลุ่มละ 4-5 คน แจกการ์ดภาพสิ่งมีชีวิตและใบงานกิจกรรม" },
        { stepNumber: 2, description: "ให้นักเรียนลงมือปฏิบัติกิจกรรม เรียงลำดับสายใยอาหารและวาดผังความคิดร่วมกัน" },
        { stepNumber: 3, description: "ตัวแทนแต่ละกลุ่มออกมานำเสนอผลงาน พร้อมอภิปรายข้อค้นพบหน้าชั้นเรียน" },
      ],
      conclusionSteps: [
        { stepNumber: 1, description: "ครูและนักเรียนร่วมกันสรุปองค์ความรู้เรื่องห่วงโซ่อาหารและบทบาทของผู้ผลิต-ผู้บริโภค" },
        { stepNumber: 2, description: "นักเรียนตอบคำถามทบทวนท้ายบทเรียนและส่งใบงานประเมินผล" },
      ],
      media: ["บัตรภาพสิ่งมีชีวิต", "ใบงานกิจกรรมการเรียนรู้", "สไลด์มัลติมีเดียสรุปบทเรียน"],
      studentTasks: ["ใบงานกิจกรรมเขียนผังห่วงโซ่อาหาร", "การนำเสนอผลงานกลุ่ม"],
      activities: [],
      assessment: [],
      worksheetScoreBoxes: [],
      rubric: [],
      masterRubricTable: [],
      scoreBreakdowns: [],
      worksheet: {
        title: "ใบงานกิจกรรม: ห่วงโซ่อาหารในระบบนิเวศ",
        description: "ให้นักเรียนศึกษาแผนภาพและตอบคำถามให้ถูกต้องครบถ้วน",
        questions: [
          {
            id: 1,
            question: "จงอธิบายบทบาทของ 'ผู้ผลิต' ในระบบนิเวศ พร้อมยกตัวอย่างมา 2 ชนิด",
            type: "written",
            correctAnswer: "ผู้ผลิตคือสิ่งมีชีวิตที่สร้างอาหารเองได้โดยการสังเคราะห์ด้วยแสง เช่น พืชสีเขียว หญ้า ข้าว",
            explanation: "พืชสร้างอาหารเองได้ผ่านกระบวนการสังเคราะห์ด้วยแสง",
          },
          {
            id: 2,
            question: "หากในระบบนิเวศไม่มีผู้ล่าลำดับสุดท้าย จะส่งผลกระทบต่อประชากรสัตว์อื่นอย่างไร",
            type: "written",
            correctAnswer: "จะทำให้ประชากรสัตว์กินพืชเพิ่มขึ้นอย่างรวดเร็ว และพืชอาหารอาจลดลงจนเสียสมดุล",
            explanation: "การขาดผู้ล่าส่งผลให้ห่วงโซ่อาหารเสียสมดุล",
          },
          {
            id: 3,
            question: "นักเรียนสามารถช่วยรักษาความสมดุลของระบบนิเวศในท้องถิ่นได้อย่างไรบ้าง",
            type: "written",
            correctAnswer: "ไม่ทำลายธรรมชาติ ไม่ทิ้งขยะลงแหล่งน้ำ และช่วยกันปลูกต้นไม้",
            explanation: "การอนุรักษ์สิ่งแวดล้อมช่วยรักษาสมดุลธรรมชาติ",
          },
        ],
      },
      assessmentTable: [
        {
          aspect: "ด้านความรู้ (K)",
          task: "ตรวจใบงานกิจกรรม",
          method: "ตรวจความถูกต้องของคำตอบ",
          tool: "แบบประเมินใบงาน",
          criteria: "ผ่านเกณฑ์ร้อยละ 60 ขึ้นไป",
        },
        {
          aspect: "ด้านทักษะ (P)",
          task: "การปฏิบัติกิจกรรมกลุ่มและนำเสนอ",
          method: "สังเกตพฤติกรรมการทำงานกลุ่ม",
          tool: "แบบสังเกตพฤติกรรม",
          criteria: "ระดับคุณภาพ 2 (พอใช้) ขึ้นไป",
        },
        {
          aspect: "ด้านเจตคติ (A)",
          task: "สังเกตวินัยและความรับผิดชอบ",
          method: "สังเกตความตั้งใจและการมีส่วนร่วม",
          tool: "แบบประเมินคุณลักษณะ",
          criteria: "ระดับคุณภาพ 2 (พอใช้) ขึ้นไป",
        },
      ],
      passingCriteria: {
        individual: "ผ่านเกณฑ์ร้อยละ 60 ขึ้นไป",
        group: "ระดับคุณภาพพอใช้ขึ้นไปทุกรายการ",
      },
      postNotes: {
        // DOC-6B: ไม่มีความเห็นพี่เลี้ยง/สถิติหลังสอนที่แต่งขึ้น
        mentorFeedback: "",
        totalStudents: "",
        passedCount: "",
        passedPercent: "",
        failedCount: "",
        failedPercent: "",
        issues: [],
        kpaSummary: {
          kPassed: "", kPassedPercent: "", kFailed: "", kFailedPercent: "",
          pPassed: "", pPassedPercent: "", pFailed: "", pFailedPercent: "",
          aPassed: "", aPassedPercent: "", aFailed: "", aFailedPercent: "",
          compPassed: "", compPassedPercent: "", compFailed: "", compFailedPercent: "",
          charPassed: "", charPassedPercent: "", charFailed: "", charFailedPercent: "",
        },
        observationsAndProblems: "",
        suggestionsAndSolutions: "",
        improvementsAfterFix: "",
      },
    };
  }, [plan, resolvedInput, profile]);



  // สร้าง HTML เอกสารฉบับสมบูรณ์
  const fullHtml = useMemo(() => {
    return buildOfficialDossierHtml({
      input: resolvedInput,
      plan: resolvedPlan,
      sections,
      postData,
    });
  }, [resolvedInput, resolvedPlan, sections, postData]);
  // DOC-6D: ส่วนท้ายใช้ข้อมูลผู้จัดทำชุดเดียวกับไฟล์ (ไม่ใช้ชื่อเล่น/ระดับเกมในโปรไฟล์)
  const author = resolvePlanAuthor(resolvedInput, resolvedPlan);

  if (!isOpen) return null;

  // Handler: ดาวน์โหลด Word (.doc)
  const handleDownloadWord = () => {
    try {
      const blob = new Blob(["\ufeff", fullHtml], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `แฟ้มเอกสาร_วPA_${resolvedInput.subject}_${resolvedInput.topic || "แผนการสอน"}.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      sound.playWin();
      launchConfetti();
    } catch (err: any) {
      alert("ไม่สามารถดาวน์โหลดไฟล์ได้: " + err?.message);
    }
  };

  // Handler: พิมพ์ / บันทึก PDF
  const handlePrintPdf = () => {
    const printWin = window.open("", "_blank", "width=1000,height=800");
    if (!printWin) return;
    printWin.document.write(fullHtml);
    printWin.document.close();
    setTimeout(() => {
      printWin.print();
    }, 500);
    sound.playWin();
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2.2rem] bg-white shadow-2xl border border-rose-200">
        
        {/* ─── Top Header Bar ─── */}
        <div className="flex flex-wrap items-center justify-between border-b border-rose-100 bg-gradient-to-r from-rose-600 via-pink-600 to-amber-600 px-6 py-4 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/20 p-1 backdrop-blur-md border border-white/25 shadow-soft-sm">
              <ThemeIcon icon={BookOpen} tone="lilac" size="md" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-amber-950">
                  ALL-IN-ONE DOSSIER
                </span>
                <span className="text-xs font-bold text-rose-100">
                  มาตรฐาน วPA / หลักสูตรแกนกลาง
                </span>
              </div>
              <h3 className="text-base font-black tracking-tight text-white sm:text-lg">
                ระบบแฟ้มเอกสารราชการ วPA & แผนการสอน 5 ขั้นตอน
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadWord}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-black text-rose-700 shadow-soft transition hover:bg-rose-50 active:scale-95 btn-3d"
            >
              <Download className="h-4 w-4 text-rose-600" />
              <span>📥 ดาวน์โหลด Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-4 py-2 text-xs font-black text-amber-950 shadow-soft transition hover:bg-amber-300 active:scale-95 btn-3d"
            >
              <Printer className="h-4 w-4" />
              <span>🖨️ พิมพ์ / บันทึก PDF</span>
            </button>
            <button
              type="button"
              aria-label="ปิดแฟ้มเอกสาร"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35 transition ml-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ─── Main Split Workspace ─── */}
        <div className="flex flex-1 overflow-hidden flex-col lg:flex-row">
          
          {/* LEFT: Controls & Post-Lesson Settings (4 cols on lg) */}
          <div className="w-full lg:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/80 p-5 overflow-y-auto space-y-5 shrink-0">
            
            {/* View Mode Switcher on mobile */}
            <div className="flex rounded-xl bg-white p-1 border border-slate-200 shadow-2xs lg:hidden">
              <button
                type="button"
                onClick={() => setPreviewTab("preview")}
                className={`flex-1 py-1.5 text-xs font-black rounded-lg transition ${
                  previewTab === "preview" ? "bg-rose-600 text-white" : "text-slate-600"
                }`}
              >
                👁️ ดูตัวอย่างเอกสาร
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("config")}
                className={`flex-1 py-1.5 text-xs font-black rounded-lg transition ${
                  previewTab === "config" ? "bg-rose-600 text-white" : "text-slate-600"
                }`}
              >
                ⚙️ ตั้งค่าส่วนประกอบ
              </button>
            </div>

            {/* 1. Customizable Checklist */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 text-rose-600" />
                  <span>ส่วนประกอบในเล่ม (Checklist)</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSections({
                      includeCover: true,
                      includePlan: true,
                      includeWorksheets: true,
                      includeRubrics: true,
                      includePostNotes: true,
                    })
                  }
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  เลือกทั้งหมด
                </button>
              </div>

              <div className="space-y-2 text-xs font-bold text-slate-700">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sections.includeCover}
                    onChange={(e) => setSections({ ...sections, includeCover: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                  />
                  <span>1. หน้าปกราชการ วPA (Official Cover)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sections.includePlan}
                    onChange={(e) => setSections({ ...sections, includePlan: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                  />
                  <span>2. แผนการจัดการเรียนรู้ 5 ขั้นตอน (10 องค์ประกอบ)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sections.includeWorksheets}
                    onChange={(e) => setSections({ ...sections, includeWorksheets: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                  />
                  <span>3. ใบงานกิจกรรม & เฉลยแนวคำตอบ</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sections.includeRubrics}
                    onChange={(e) => setSections({ ...sections, includeRubrics: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                  />
                  <span>4. เกณฑ์การประเมินรูบริกส์ วPA (4 ระดับ)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sections.includePostNotes}
                    onChange={(e) => setSections({ ...sections, includePostNotes: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4"
                  />
                  <span>5. บันทึกหลังสอน (ดึงคะแนนจริง ปพ.5)</span>
                </label>
              </div>
            </div>

            {/* 2. Post-Lesson Report Gradebook Linkage */}
            {sections.includePostNotes && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <span>ดึงผลสัมฤทธิ์จาก ปพ.5</span>
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                    LIVE SYNC
                  </span>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    ห้องเรียนเป้าหมาย:
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
                  >
                    {availableClassrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.roomName} ({c.subjectName})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Stat pills */}
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-white p-2 border border-emerald-200">
                    <p className="text-[10px] font-bold text-slate-500">ผ่านเกณฑ์</p>
                    <p className="font-black text-emerald-700 text-sm">
                      {postData.passedCount !== null && postData.passedPercent !== null
                        ? `${postData.passedCount}/${postData.totalStudents} (${postData.passedPercent}%)`
                        : "— (ยังไม่มีข้อมูลประเมิน)"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-rose-200">
                    <p className="text-[10px] font-bold text-slate-500">กลุ่มสอนซ่อมเสริม</p>
                    <p className="font-black text-rose-700 text-sm">
                      {postData.failedCount !== null
                        ? `${postData.failedCount} คน`
                        : "—"}
                    </p>
                  </div>
                </div>

                {/* AI Reflection Assistant Notice (Disabled in this phase) */}
                <div className="pt-1">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 font-bold text-slate-700">
                      <Sparkles className="h-3.5 w-3.5 text-slate-400" />
                      <span>ระบบ AI ช่วยร่างสะท้อนผลหลังสอน (ปิดปรับปรุงชั่วคราว)</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      ระบบช่วยเขียน AI ยังไม่พร้อมใช้งานในรอบนี้ กรุณากรอกและบันทึกผลการจัดการเรียนรู้ตามความเป็นจริงด้วยตนเองในช่องด้านล่าง
                    </p>
                  </div>
                </div>

                {/* 🛡️ DOC-6: สถานะการจัดเก็บร่างตามบัญชี/ห้อง/แผน */}
                {!activeStorageKey && (
                  <p
                    data-testid="dossier-draft-unverified"
                    className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-[11px] font-bold text-amber-800"
                  >
                    {authUserId
                      ? "แผนนี้ยังไม่ถูกบันทึก ข้อความที่พิมพ์จะไม่ถูกจัดเก็บจนกว่าจะบันทึกแผน"
                      : "ยังยืนยันบัญชีผู้ใช้ไม่ได้ ข้อความที่พิมพ์จะไม่ถูกจัดเก็บ และไม่แสดงร่างของบัญชีอื่น"}
                  </p>
                )}
                {legacyDraftCount > 0 && (
                  <p data-testid="dossier-legacy-notice" className="text-[10px] text-slate-500">
                    พบร่างรุ่นเก่า {legacyDraftCount} รายการที่ไม่ทราบบัญชีเจ้าของ ระบบไม่นำมาแสดงและไม่ลบทิ้ง
                  </p>
                )}
                {hasPlanReflection && (
                  <button
                    type="button"
                    data-testid="dossier-apply-plan-reflection"
                    onClick={handleApplyPlanReflection}
                    className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    นำบันทึกหลังสอนในแผนนี้มาใช้กับห้องที่เลือก
                  </button>
                )}

                {/* Editable Reflection fields */}
                <div className="space-y-2 pt-2 text-[11px]">
                  <div>
                    <label className="font-bold text-slate-700">สภาพปัญหา / อุปสรรค:</label>
                    <textarea
                      rows={2}
                      placeholder="ระบุสภาพปัญหา / อุปสรรคที่พบในการจัดการเรียนรู้..."
                      value={activeDraft.observations}
                      onChange={(e) => handleUpdateDraft("observations", e.target.value)}
                      className="w-full mt-1 rounded-xl border border-slate-200 p-2 text-xs text-slate-800 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700">แนวทางแก้ไข (นวัตกรรม/ซ่อมเสริม):</label>
                    <textarea
                      rows={2}
                      placeholder="ระบุแนวทางแก้ไขหรือนวัตกรรมที่ใช้..."
                      value={activeDraft.solutions}
                      onChange={(e) => handleUpdateDraft("solutions", e.target.value)}
                      className="w-full mt-1 rounded-xl border border-slate-200 p-2 text-xs text-slate-800 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700">ผลการแก้ปัญหาและการพัฒนา:</label>
                    <textarea
                      rows={2}
                      placeholder="ระบุผลการแก้ปัญหาและการพัฒนาของผู้เรียน..."
                      value={activeDraft.outcomes}
                      onChange={(e) => handleUpdateDraft("outcomes", e.target.value)}
                      className="w-full mt-1 rounded-xl border border-slate-200 p-2 text-xs text-slate-800 bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Live Interactive A4 Document Preview */}
          <div
            className={`flex-1 bg-slate-200/70 p-4 sm:p-6 overflow-y-auto flex justify-center ${
              previewTab === "config" ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="w-full max-w-3xl bg-white rounded-xl shadow-xl border border-slate-300 overflow-hidden min-h-[800px]">
              <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between text-xs text-slate-500 font-bold">
                <span className="flex items-center gap-1.5">
                  <Eye className="h-4 w-4 text-slate-400" />
                  <span>ตัวอย่างเอกสาร A4 (TH Sarabun New)</span>
                </span>
                <span>มาตรฐาน วPA ตามหลักสูตรแกนกลาง</span>
              </div>
              <iframe
                title="A4 Preview"
                srcDoc={fullHtml}
                className="w-full h-[760px] border-none bg-white"
              />
            </div>
          </div>
        </div>

        {/* ─── Bottom Footer Bar ─── */}
        <div className="border-t border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>ครูผู้สอน: <strong>{author.teacherName ? withTeacherPrefix(author.teacherName) : "ยังไม่ได้ระบุ"}</strong></span>
            <span>•</span>
            <span>โรงเรียน: <strong>{author.schoolName || "ยังไม่ได้ระบุ"}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
            >
              ปิดหน้าต่าง
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-5 py-2 text-xs font-black text-white shadow-soft transition hover:from-rose-500 hover:to-pink-500 btn-3d"
            >
              <Download className="h-4 w-4" />
              <span>ดาวน์โหลด Word (.doc)</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
