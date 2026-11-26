"use client";

// 📌 หน้าที่: Master Controller ของระบบ AI สร้างและแก้ไขแผนการจัดการเรียนรู้ 10 องค์ประกอบมาตรฐาน
// รองรับ:
// 1. เลือกวิธีกรอกก่อนทำ: "กรอกข้อมูลทีละส่วน" (Wizard) หรือ "กรอกข้อมูลทั้งหมด / ให้ AI เจนแล้วแก้ทีหลัง" (All-In-One Form)
// 2. การ์ดแสดงผล 10 องค์ประกอบ (ตรงตามรูปต้นแบบ 1-4)
// 3. แก้ไขได้ทุกส่วนของแผน (Edit Mode พร้อมปุ่ม Save ลงที่เก็บของบัญชี)
// 4. ส่งออก Word (.doc 10 หน้า) และพิมพ์ A4 สมบูรณ์แบบ
// 5. AI Co-Pilot สั่งปรับปรุงแผนเฉพาะจุดแบบ Real AI
// SYSTEM-7 / B5B: แผน ข้อสอบ ใบงาน แยกตามบัญชี (userId จาก AuthIdentityProvider เท่านั้น)
// SYSTEM-7A: ถอดระบบแสตมป์แล้ว (ไม่นับ/หัก/เติม ไม่อ่าน/เขียนคีย์แสตมป์ ไม่มีโควตาอื่นแทน) — คงสิทธิ์แพ็กเกจ
//   การยืนยันบัญชี การกันกดซ้ำ และ owner/workspace guards · ผลบันทึกข้อสอบ/ใบงานส่งกลับถึงแท็บ (ไม่แจ้งสำเร็จปลอม)
// - บัญชีใหม่เริ่มว่าง · แผนตัวอย่างเปิดดูได้ชัดเจนแต่ไม่บันทึก · คีย์เดิม `ai_lesson_plans_v1` = legacy-unowned (นำเข้าผ่านแผงยืนยัน)
// - เปลี่ยนบัญชี/แผน → ล้าง workspace และเพิ่ม workspace token; คำขอ AI จับ owner + แผน + token ตอนส่ง
//   ผลที่กลับมาหลังเปลี่ยนแล้วถูกทิ้ง: ไม่เขียน state/storage ของบัญชีใด
// - ทุกการบันทึกอ่าน-แก้-เขียนรายการล่าสุดของบัญชีเจ้าของคำขอ; บันทึกไม่ได้ = แจ้ง ไม่แสดงสำเร็จ

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  EMPTY_INPUT,
  buildPlanDocumentHtml,
  type LessonPlanContent,
  type LessonPlanInput,
  type SavedLessonPlan,
} from "@/lib/lesson-plan";
import {
  normalizeCompleteLessonPlan,
  isValidRefinementResponse,
  type ActivityWorksheetContent,
  type ExamContent,
} from "@/lib/thai-curriculum-brain";
import {
  buildGeneratedPlanRecord,
  buildImportedPlanRecord,
  interpretGenerateResponse,
  interpretImportedPlanText,
  isRequestStillActive,
  prependSavedPlan,
  type GenerateOutcome,
} from "@/lib/lesson-plan-generation-flow";
import { INITIAL_SAVED_PLANS, SAMPLE_INPUT, SAMPLE_PLAN } from "./sample-plan";
import { PlanSidebar } from "./components/PlanSidebar";
import { ModeSelector, SquirrelMascot } from "./components/ModeSelector";
import { StepWizard } from "./components/StepWizard";
import { AllInOneForm } from "./components/AllInOneForm";
import { PlanCardView } from "./components/PlanCardView";
import { ExamTab } from "./components/ExamTab";
import { WorksheetTab } from "./components/WorksheetTab";
import { CurriculumHub } from "./components/CurriculumHub";
import { LegacyLessonPlanPanel } from "./components/LegacyLessonPlanPanel";
import { AiEngineModal, type AiModelProvider } from "./components/AiEngineModal";
import { AI_PROVIDER_INFO } from "@/lib/ai-provider-info";
import { type CurriculumUnit, type CurriculumCourse } from "@/lib/curriculum-data";
import { Sparkles, BookOpen, Cpu } from "lucide-react";
import { getUserEnteredOfficialField, getUserEnteredTeacherFullName, getUserEnteredSchoolName } from "@/lib/teacher-profile";
import { sound } from "@/lib/sound";
import { LockedFeatureScreen } from "@/components/auth/LockedFeatureScreen";
import { useSubscription } from "@/lib/subscription";
import { useAuthUserId } from "@/lib/auth-identity";
import { trackResearch } from "@/lib/research/client";
import {
  loadAccountLessonPlans,
  patchAccountLessonPlan,
  updateAccountLessonPlans,
} from "@/lib/account-storage/lesson-plan-store";
import type { StoreResult } from "@/lib/account-storage/account-storage";
import {
  decideAttachmentSave,
  isPendingStillValid,
  type AttachmentKind,
  type AttachmentSaveOutcome,
  type PendingAttachmentSave,
} from "@/lib/lesson-plan-attachment-save";

type ViewMode = "choose-mode" | "wizard" | "full-form" | "loading" | "result";
type ResultTab = "plan" | "exam" | "worksheet";

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const healRecord = (rec: SavedLessonPlan): SavedLessonPlan => ({
  ...rec,
  plan: rec.plan ? normalizeCompleteLessonPlan(rec.plan, rec.input, rec.plan) : undefined,
});
const NO_ACCOUNT_MESSAGE = "ยังยืนยันบัญชีไม่ได้ จึงไม่อ่านหรือบันทึกแผนของบัญชี";
const SWITCHED_MESSAGE = "มีการเปลี่ยนบัญชีหรือแผนระหว่างรอ AI ระบบจึงไม่นำผลมาใช้";

export default function AiLessonPlanPage() {
  const subscription = useSubscription();
  const authUserId = useAuthUserId();

  // ─── Primary States ───
  const [mainSection, setMainSection] = useState<"curriculum-hub" | "ai-studio">("curriculum-hub");
  const [view, setView] = useState<ViewMode>("choose-mode");
  const [activeTab, setActiveTab] = useState<ResultTab>("plan");
  const [input, setInput] = useState<LessonPlanInput>(EMPTY_INPUT);
  // plan เป็นค่าตั้งต้นสำหรับ type เท่านั้น — hasPlan=false แปลว่ายังไม่มีเนื้อหาแผนจริงเปิดอยู่ (บันทึกร่างจะไม่แนบเนื้อหานี้)
  const [plan, setPlan] = useState<LessonPlanContent>(SAMPLE_PLAN);
  const [hasPlan, setHasPlan] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [activityWorksheet, setActivityWorksheet] = useState<ActivityWorksheetContent | undefined>(undefined);
  const [exam, setExam] = useState<ExamContent | undefined>(undefined);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedLessonPlan[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState(0);
  const [legacyRefresh, setLegacyRefresh] = useState(0);
  // SYSTEM-7A: ผล AI ข้อสอบ/ใบงานที่สร้างแล้วแต่บันทึกไม่ได้ — เก็บไว้ลองบันทึกซ้ำ (ไม่เรียก AI ใหม่) ล้างเมื่อเปลี่ยน workspace
  const [pendingSaves, setPendingSaves] = useState<Partial<Record<AttachmentKind, PendingAttachmentSave>>>({});

  // 📌 DOC-4B2a: ติดตาม active plan id เสมอ เพื่อป้องกัน async callback กลับมาเขียนทับผิดแผน
  const currentIdRef = useRef<string | null>(currentId);
  useEffect(() => {
    currentIdRef.current = currentId;
  }, [currentId]);
  // SYSTEM-7: บัญชีปัจจุบัน + token ของ workspace (เพิ่มทุกครั้งที่เปลี่ยนบัญชี/เปิดแผน/แผนใหม่/ตัวอย่าง)
  const authUserIdRef = useRef<string | null>(authUserId);
  const workspaceTokenRef = useRef(0);
  // กันกดซ้ำคำขอ AI ระดับแผน (สร้าง/แผนถัดไป/ปรับปรุง) ภายใน workspace เดียวกัน
  const planAiBusyRef = useRef<number | null>(null);

  // DOC-6B/6C/6D: ข้อมูลผู้จัดทำ (ชื่อ โรงเรียน เขตพื้นที่ สังกัด) เป็นค่าของแผน — เติมจากโปรไฟล์ที่ครูบันทึกจริง
  // เฉพาะตอนเริ่มแผนใหม่ (handleNewPlan) โปรไฟล์เปลี่ยนภายหลังจึงไม่ทับแผนเดิม และค่าที่ล้างไว้คงว่าง

  // ─── UI & Utility States ───
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [isGeneratingNext, setIsGeneratingNext] = useState(false);
  const [isAiEngineModalOpen, setIsAiEngineModalOpen] = useState(false);
  const [aiProvider, setAiProvider] = useState<AiModelProvider>("gemini");

  const showToast = (type: "success" | "error" | "info", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3500);
  };

  /** เริ่ม workspace ใหม่ (คำขอที่ค้างของ workspace เดิมจะถูกทิ้งเมื่อกลับมา) */
  const bumpWorkspace = () => {
    workspaceTokenRef.current += 1;
    setWorkspaceToken(workspaceTokenRef.current);
    setPendingSaves({});
  };

  const openRecord = (rec: SavedLessonPlan) => {
    bumpWorkspace();
    setSampleOpen(false);
    setInput(rec.input);
    setActivityWorksheet(rec.activityWorksheet || undefined);
    // DOC-6A: ใช้เฉพาะข้อสอบที่บันทึกใน record ห้ามใช้ plan.exam ที่ normalize เติม
    setExam(rec.exam ?? undefined);
    setCurrentId(rec.id);
    currentIdRef.current = rec.id;
    if (rec.plan) {
      setPlan(normalizeCompleteLessonPlan(rec.plan, rec.input, rec.plan));
      setHasPlan(true);
      setView("result");
      setActiveTab("plan");
    } else {
      setHasPlan(false);
      setView("choose-mode");
    }
  };

  // ─── โหลดแผนของบัญชีนี้ — เปลี่ยนบัญชี = ล้าง workspace ของบัญชีก่อนหน้าก่อนเสมอ ───
  useEffect(() => {
    authUserIdRef.current = authUserId;
    bumpWorkspace();
    setSaved([]);
    setCurrentId(null);
    currentIdRef.current = null;
    setInput(EMPTY_INPUT);
    setHasPlan(false);
    setSampleOpen(false);
    setActivityWorksheet(undefined);
    setExam(undefined);
    setView("choose-mode");
    setIsRefining(false);
    setIsGeneratingNext(false);
    setStorageError(null);
    if (!authUserId) {
      setStorageError(NO_ACCOUNT_MESSAGE);
      return;
    }
    const list = loadAccountLessonPlans(authUserId);
    if (!list.ok) {
      setStorageError(`อ่านแผนของบัญชีนี้ไม่สำเร็จ: ${list.message}`);
    } else {
      const healed = list.value.map(healRecord);
      setSaved(healed);
      const first = healed.find((p) => p.status === "done" && p.plan) || healed[0];
      if (first?.plan) openRecord(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUserId]);

  /** ผลของคำขอยังเป็นของบัญชี + workspace ตอนส่งหรือไม่ */
  const isSameContext = (owner: string | null, token: number) =>
    !!owner && owner === authUserIdRef.current && token === workspaceTokenRef.current;

  /** อ่าน-แก้-เขียนรายการแผนของบัญชีเจ้าของคำขอ — ไม่สำเร็จ = แจ้งและคืน false */
  const writePlans = (owner: string | null, mutate: (list: SavedLessonPlan[]) => SavedLessonPlan[]): boolean => {
    if (!owner) {
      showToast("error", NO_ACCOUNT_MESSAGE);
      return false;
    }
    return commitPlans(owner, updateAccountLessonPlans(owner, mutate)).ok;
  };

  /** ใช้ผลการเขียนกับหน้าจอของบัญชีปัจจุบัน — ไม่สำเร็จ = แจ้ง error คืนข้อความจริง */
  const commitPlans = (owner: string, res: StoreResult<SavedLessonPlan[]>): { ok: true } | { ok: false; message: string } => {
    if (!res.ok) {
      if (owner === authUserIdRef.current) {
        setStorageError(`บันทึกแผนไม่สำเร็จ: ${res.message}`);
        showToast("error", `บันทึกแผนไม่สำเร็จ: ${res.message}`);
      }
      return { ok: false, message: res.message };
    }
    if (owner === authUserIdRef.current) {
      setSaved(res.value.map(healRecord));
      setStorageError(null);
    }
    return { ok: true };
  };

  // ─── Upsert Plan to account storage ───
  const upsertCurrentPlan = (status: "draft" | "done" = "done", customPlan?: LessonPlanContent) => {
    if (sampleOpen) {
      showToast("info", "นี่คือแผนตัวอย่าง จึงไม่ถูกบันทึกเป็นแผนของคุณ — กด 'สร้างแผนใหม่' เพื่อเริ่มแผนของคุณเอง");
      return;
    }
    const owner = authUserIdRef.current;
    const activePlan = customPlan || (hasPlan ? plan : undefined);
    const recId = currentId || `plan-${newId()}`;
    const ok = writePlans(owner, (list) => {
      // DOC-6: คงที่มาของแผน (provider/model ที่สร้างจริง) และป้ายนำเข้าเดิมเมื่อครูบันทึกการแก้ไข
      const existing = list.find((s) => s.id === recId);
      const record: SavedLessonPlan = {
        id: recId,
        status,
        input,
        plan: activePlan,
        activityWorksheet,
        exam,
        source: existing?.source,
        generatedBy: existing?.generatedBy,
        legacyImport: existing?.legacyImport,
        updatedAt: new Date().toISOString(),
      };
      return [record, ...list.filter((s) => s.id !== recId)];
    });
    if (!ok) return;
    if (!currentId) {
      setCurrentId(recId);
      currentIdRef.current = recId;
    }
    // ข้อสอบ/ใบงานที่ค้างบันทึกถูกบันทึกไปพร้อมแผนแล้ว
    setPendingSaves({});
    showToast("success", status === "draft" ? "บันทึกแบบร่างเรียบร้อยแล้ว" : "บันทึกการแก้ไขแผนเรียบร้อยแล้ว ✅");
  };

  /** เขียนข้อสอบ/ใบงานลงแผนเดียวของบัญชีเจ้าของ (อ่านรายการล่าสุดใน storage; ไม่พบแผน = ไม่สำเร็จ) */
  const persistAttachment = (owner: string, kind: AttachmentKind, planId: string, value: unknown) =>
    commitPlans(
      owner,
      patchAccountLessonPlan(owner, planId, (s) =>
        kind === "exam"
          ? { ...s, exam: value as ExamContent, updatedAt: new Date().toISOString() }
          : { ...s, activityWorksheet: value as ActivityWorksheetContent, updatedAt: new Date().toISOString() }
      )
    );

  const applyAttachment = (kind: AttachmentKind, value: unknown) => {
    if (kind === "exam") setExam(value as ExamContent);
    else setActivityWorksheet(value as ActivityWorksheetContent);
  };

  const setPending = (kind: AttachmentKind, pending: PendingAttachmentSave | null) =>
    setPendingSaves((prev) => {
      const next = { ...prev };
      if (pending) next[kind] = pending;
      else delete next[kind];
      return next;
    });

  // 📌 DOC-6A + SYSTEM-7 + SYSTEM-7A: ผลข้อสอบ/ใบงานตกที่บัญชี + แผนต้นทางของคำขอเท่านั้น และคืนผลบันทึกจริงให้แท็บ
  // origin "ai": บันทึกไม่ได้ → แสดงผลไว้พร้อมสถานะ "ยังไม่ได้บันทึก" และเก็บไว้ลองบันทึกซ้ำ
  // origin "teacher": บันทึกไม่ได้ → ไม่เปลี่ยนหน้าจอ (แท็บคงร่างและโหมดแก้ไขไว้)
  const saveAttachment = (
    kind: AttachmentKind,
    value: unknown,
    targetPlanId: string | null | undefined,
    owner: string | null,
    token: number,
    origin: "ai" | "teacher"
  ): AttachmentSaveOutcome => {
    const decision = decideAttachmentSave({
      sameContext: isSameContext(owner, token),
      targetPlanId,
      activeId: currentIdRef.current,
      isSample: sampleOpen,
    });
    if (decision.action === "stale" || !owner) return { status: "stale" };
    if (decision.action === "local-only") {
      applyAttachment(kind, value);
      return { status: "not-saved", message: decision.message };
    }
    const res = persistAttachment(owner, kind, decision.planId, value);
    if (!res.ok) {
      if (origin === "ai") {
        applyAttachment(kind, value);
        setPending(kind, { kind, owner, token, planId: decision.planId, value, message: res.message });
      }
      return { status: "failed", message: res.message };
    }
    applyAttachment(kind, value);
    setPending(kind, null);
    return { status: "saved" };
  };

  /** ลองบันทึกผล AI ที่ค้างอีกครั้ง — ใช้ผลเดิม ไม่เรียก AI ใหม่ */
  const retryPendingSave = (kind: AttachmentKind) => {
    const pending = pendingSaves[kind];
    const owner = authUserIdRef.current;
    if (!pending || !owner || !isPendingStillValid(pending, owner, workspaceTokenRef.current) || pending.planId !== currentIdRef.current) {
      setPending(kind, null);
      return;
    }
    const res = persistAttachment(owner, kind, pending.planId, pending.value);
    if (!res.ok) {
      setPending(kind, { ...pending, message: res.message });
      return;
    }
    setPending(kind, null);
    showToast("success", kind === "exam" ? "บันทึกข้อสอบลงแผนนี้แล้ว ✅" : "บันทึกใบงานลงแผนนี้แล้ว ✅");
  };

  /** ผลจากฟอร์ม (รวม analyze-doc ที่ตอบกลับช้า) เขียนได้เฉพาะ workspace เดิม */
  const bindInputSetter = (owner: string | null, token: number) => (next: LessonPlanInput) => {
    if (owner !== authUserIdRef.current || token !== workspaceTokenRef.current) return;
    setInput(next);
  };

  // ─── Actions ───
  const handleNewPlan = () => {
    bumpWorkspace();
    setSampleOpen(false);
    setInput({
      ...EMPTY_INPUT,
      title: "",
      topic: "",
      subject: "วิทยาศาสตร์และเทคโนโลยี",
      gradeLevel: "ป.1",
      unit: "หน่วยการเรียนรู้ที่ 1",
      hours: 1,
      timeLabel: "1 ชั่วโมง (50 นาที)",
      teacherName: getUserEnteredTeacherFullName(),
      schoolName: getUserEnteredSchoolName(),
      educationalServiceArea: getUserEnteredOfficialField("educationalServiceArea"),
      affiliation: getUserEnteredOfficialField("affiliation"),
    });
    // DOC-6: แผนใหม่ต้องไม่ติดเนื้อหาแผน/ใบงาน/ข้อสอบของแผนก่อน (รวมกรณีกดบันทึกแบบร่าง)
    setHasPlan(false);
    setActivityWorksheet(undefined);
    setExam(undefined);
    setCurrentId(null);
    currentIdRef.current = null;
    setView("choose-mode");
  };

  /** แผนตัวอย่าง: เปิดดูได้ชัดเจน ไม่อยู่ในรายการแผนของบัญชี และไม่ถูกบันทึกอัตโนมัติ */
  const handleOpenSample = () => {
    const sample = INITIAL_SAVED_PLANS[0];
    bumpWorkspace();
    setSampleOpen(true);
    setInput(SAMPLE_INPUT);
    setPlan(SAMPLE_PLAN);
    setHasPlan(true);
    setActivityWorksheet(sample?.activityWorksheet);
    setExam(sample?.exam);
    setCurrentId(null);
    currentIdRef.current = null;
    setView("result");
    setActiveTab("plan");
    setMainSection("ai-studio");
  };

  const handleSelectPlan = (rec: SavedLessonPlan) => openRecord(rec);

  const handleDeletePlan = (id: string) => {
    if (!confirm("ต้องการลบแผนนี้ใช่หรือไม่?")) return;
    const owner = authUserIdRef.current;
    let next: SavedLessonPlan[] = [];
    const ok = writePlans(owner, (list) => {
      next = list.filter((s) => s.id !== id);
      return next;
    });
    if (!ok) return;
    showToast("info", "ลบแผนเรียบร้อยแล้ว");
    if (currentId === id) {
      if (next.length > 0 && next[0].plan) openRecord(healRecord(next[0]));
      else handleNewPlan();
    }
  };

  // ─── AI Generation ───
  // 📌 DOC-6: ใช้ผลสำเร็จจาก AI กับ state ทั้งชุด — ใบงาน/ข้อสอบที่ AI ไม่ได้สร้างต้องล้าง ไม่ติดจากแผนก่อน
  // SYSTEM-7: บันทึกลงบัญชีเจ้าของคำขอก่อน — บันทึกไม่ได้ = ไม่แสดงสำเร็จ
  const applyGeneratedPlan = (
    owner: string,
    planInput: LessonPlanInput,
    outcome: Extract<GenerateOutcome, { ok: true }>
  ): boolean => {
    const newPlanId = `plan-${newId()}`;
    if (!writePlans(owner, (list) => prependSavedPlan(list, buildGeneratedPlanRecord(newPlanId, planInput, outcome)))) {
      return false;
    }
    bumpWorkspace();
    setSampleOpen(false);
    setInput(planInput);
    setPlan(outcome.plan);
    setHasPlan(true);
    setActivityWorksheet(outcome.activityWorksheet);
    setExam(outcome.exam);
    setCurrentId(newPlanId);
    currentIdRef.current = newPlanId;
    setView("result");
    setActiveTab("plan");
    trackResearch("lesson_plan_generated"); // สถิติวิจัย (เฉพาะครูที่ยินยอม, ไม่ส่งเนื้อหาแผน)
    return true;
  };

  const handleGenerateAI = async () => {
    if (!input.topic.trim()) {
      showToast("error", "กรุณาระบุเรื่องที่ต้องการสอนก่อน");
      return;
    }
    const owner = authUserIdRef.current;
    if (!owner) {
      showToast("error", NO_ACCOUNT_MESSAGE);
      return;
    }
    const token = workspaceTokenRef.current;
    if (planAiBusyRef.current === token) return;
    planAiBusyRef.current = token;

    const prevView = view;
    const startPlanId = currentIdRef.current;
    const requestInput = input;
    setView("loading");
    try {
      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          input: requestInput,
          provider: aiProvider,
        }),
      });

      const data = await res.json().catch(() => null);
      const outcome = interpretGenerateResponse(res.ok, data, requestInput);
      if (!isSameContext(owner, token) || !isRequestStillActive(startPlanId, currentIdRef.current)) {
        if (owner === authUserIdRef.current) showToast("info", SWITCHED_MESSAGE);
        return;
      }
      if (!outcome.ok) {
        throw new Error(outcome.message);
      }

      if (!applyGeneratedPlan(owner, requestInput, outcome)) {
        setView(prevView === "loading" ? "choose-mode" : prevView);
        return;
      }
      showToast(
        outcome.fallbackNotice ? "info" : "success",
        outcome.fallbackNotice
          ? `สร้างแผนสำเร็จ — ${outcome.fallbackNotice}`
          : `สร้างแผนการจัดการเรียนรู้สำเร็จด้วย ${outcome.engineLabel} 🎉`
      );
    } catch (err: any) {
      if (!isSameContext(owner, token)) return;
      setView(prevView === "loading" ? "choose-mode" : prevView);
      showToast("error", err?.message || "เกิดข้อผิดพลาดในการสร้างแผน กรุณาลองใหม่อีกครั้ง");
    } finally {
      if (planAiBusyRef.current === token) planAiBusyRef.current = null;
    }
  };

  // ─── Sequential Next-Plan Generation (แผนที่ N → แผนที่ N+1) ───
  const handleGenerateNextSequentialPlan = async (
    nextTopic: string,
    nextPlanNumber: number,
    nextPedagogy: string
  ) => {
    const cleanNextTopic = nextTopic.trim();
    if (!cleanNextTopic) {
      showToast("error", "กรุณาระบุหัวข้อสำหรับแผนลำดับต่อไป");
      return;
    }
    const owner = authUserIdRef.current;
    if (!owner) {
      showToast("error", NO_ACCOUNT_MESSAGE);
      return;
    }

    const prevPlanNum = input.planNumber || 1;
    const prevTopic = input.topic || "เนื้อหาก่อนหน้า";

    const nextInput: LessonPlanInput = {
      ...input,
      planNumber: nextPlanNumber,
      title: cleanNextTopic,
      topic: cleanNextTopic,
      pedagogy: nextPedagogy || input.pedagogy,
      unit: input.unit || `หน่วยการเรียนรู้เรื่อง ${prevTopic}`,
      customRequest: `ต่อเนื่องจากแผนการจัดการเรียนรู้ที่ ${prevPlanNum} เรื่อง "${prevTopic}" โดยเชื่อมโยงความรู้เดิมในขั้นนำเข้าสู่บทเรียน และยกระดับทักษะในแผนที่ ${nextPlanNumber}`,
    };

    const startPlanId = currentIdRef.current;
    const token = workspaceTokenRef.current;
    if (planAiBusyRef.current === token) return;
    planAiBusyRef.current = token;
    setIsGeneratingNext(true);
    try {
      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          input: nextInput,
          provider: aiProvider,
        }),
      });

      const data = await res.json().catch(() => null);
      const outcome = interpretGenerateResponse(res.ok, data, nextInput);
      if (!isSameContext(owner, token) || !isRequestStillActive(startPlanId, currentIdRef.current)) {
        if (owner === authUserIdRef.current) showToast("info", SWITCHED_MESSAGE);
        return;
      }
      if (!outcome.ok) {
        throw new Error(outcome.message || "สร้างแผนลำดับต่อไปด้วย AI ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }

      if (!applyGeneratedPlan(owner, nextInput, outcome)) return;
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      showToast(
        outcome.fallbackNotice ? "info" : "success",
        `สร้างแผนการจัดการเรียนรู้ที่ ${nextPlanNumber} เรื่อง "${cleanNextTopic}" สำเร็จ (${outcome.engineLabel})${outcome.fallbackNotice ? ` — ${outcome.fallbackNotice}` : ""}`
      );
    } catch (err: any) {
      if (!isSameContext(owner, token)) return;
      showToast("error", err?.message || "สร้างแผนลำดับต่อไปไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      if (planAiBusyRef.current === token) planAiBusyRef.current = null;
      if (owner === authUserIdRef.current) setIsGeneratingNext(false);
    }
  };

  // ─── Import Plan from ChatGPT / Claude Text ───
  // 📌 DOC-6: ต้องพบโครงสร้างแผนจริงก่อนนำเข้า และล้างใบงาน/ข้อสอบของแผนก่อน (ข้อความนำเข้าไม่มีส่วนนี้)
  // SYSTEM-7: บันทึกลงบัญชีนี้เท่านั้น
  const handleImportPlan = (rawText: string): boolean => {
    try {
      const outcome = interpretImportedPlanText(rawText, input);
      if (!outcome.ok) {
        showToast("error", outcome.message);
        return false;
      }
      const owner = authUserIdRef.current;
      const newPlanId = `plan-${newId()}`;
      if (!writePlans(owner, (list) => prependSavedPlan(list, buildImportedPlanRecord(newPlanId, input, outcome.plan)))) {
        return false;
      }
      bumpWorkspace();
      setSampleOpen(false);
      setPlan(outcome.plan);
      setHasPlan(true);
      setActivityWorksheet(undefined);
      setExam(undefined);
      setCurrentId(newPlanId);
      currentIdRef.current = newPlanId;
      setView("result");
      setActiveTab("plan");
      showToast("success", `นำเข้าแผนการจัดการเรียนรู้สำเร็จ (พบ ${outcome.recognizedSections} หัวข้อ) พร้อมแก้ไขและดาวน์โหลด Word ได้ทันที`);
      return true;
    } catch {
      showToast("error", "ไม่สามารถแปลงข้อความได้ กรุณาลองใหม่อีกครั้ง");
      return false;
    }
  };

  // ─── AI Refine (AI Co-Pilot) ───
  const handleRefineWithAI = async (instruction: string) => {
    if (!instruction.trim()) return;
    const owner = authUserIdRef.current;
    if (!owner) {
      showToast("error", NO_ACCOUNT_MESSAGE);
      return;
    }
    const startPlanId = currentIdRef.current;
    const token = workspaceTokenRef.current;
    if (planAiBusyRef.current === token) return;
    planAiBusyRef.current = token;
    const isSample = sampleOpen;
    setIsRefining(true);
    try {
      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "refine",
          section: "plan",
          currentData: plan,
          instruction,
          input,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!isSameContext(owner, token) || !isRequestStillActive(startPlanId, currentIdRef.current)) {
        if (owner === authUserIdRef.current) showToast("info", SWITCHED_MESSAGE);
        return;
      }
      // DOC-6A: refine ยอมรับการปรับเฉพาะส่วน แต่ปฏิเสธ plan:{} / error payload
      if (!res.ok || !isValidRefinementResponse(data)) {
        throw new Error(data?.message || data?.error || "การปรับปรุงแผนด้วย AI ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }

      const refinedPlan = normalizeCompleteLessonPlan(data.plan, input, plan);
      // SYSTEM-7A: แจ้ง "บันทึกแล้ว" เฉพาะเมื่อเขียนลงแผนของบัญชีได้จริง (ไม่พบแผน/บันทึกไม่ได้ = error ไม่แทนที่แผนบนจอ)
      const persisted = !!startPlanId && !isSample;
      if (persisted) {
        const res = commitPlans(
          owner,
          patchAccountLessonPlan(owner, startPlanId, (s) => ({ ...s, plan: refinedPlan, updatedAt: new Date().toISOString() }))
        );
        if (!res.ok) return;
      }
      setPlan(refinedPlan);
      setHasPlan(true);
      showToast(
        persisted ? "success" : "info",
        persisted
          ? "ปรับปรุงแผนด้วย AI และบันทึกลงแผนนี้แล้ว ✨"
          : isSample
          ? "ปรับปรุงแผนตัวอย่างแล้ว (แผนตัวอย่างไม่ถูกบันทึกเข้าบัญชี)"
          : "ปรับปรุงแผนแล้ว แต่ยังไม่ได้บันทึก — กด 'บันทึกแผน' เพื่อบันทึกเข้าบัญชี"
      );
    } catch (err: any) {
      if (!isSameContext(owner, token)) return;
      showToast("error", err?.message || "ปรับปรุงแผนไม่สำเร็จ");
    } finally {
      if (planAiBusyRef.current === token) planAiBusyRef.current = null;
      if (owner === authUserIdRef.current) setIsRefining(false);
    }
  };

  // ─── Export Handlers ───
  const handleDownloadWord = () => {
    try {
      const html = buildPlanDocumentHtml(input, plan);
      const blob = new Blob(["﻿", html], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `แผนการจัดการเรียนรู้_${input.subject}_${input.topic || "บทเรียน"}_${input.gradeLevel}.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("success", "ดาวน์โหลดแผนการสอน Word (.doc) เรียบร้อยแล้ว 📥");
    } catch (err: any) {
      showToast("error", "ไม่สามารถส่งออก Word ได้: " + (err?.message || ""));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSendUnitToAi = (unit: CurriculumUnit, course: CurriculumCourse) => {
    const normalizedGrade = course.grade.includes("2") ? "ป.2"
      : course.grade.includes("4") ? "ป.4"
      : course.grade.includes("5") ? "ป.5"
      : course.grade.includes("1") ? "ป.1"
      : course.grade.includes("3") ? "ป.3"
      : course.grade.includes("6") ? "ป.6"
      : course.grade;

    setInput((prev) => ({
      ...prev,
      title: `${unit.title}: ${unit.subtitle}`,
      topic: unit.subtitle,
      unit: unit.title,
      subject: course.subject,
      gradeLevel: normalizedGrade,
      hours: unit.hours || 1,
      subjectCode: course.code,
      standards: unit.indicators,
      indicators: unit.indicators,
      manualObjectives: true,
      objectiveK: unit.learningObjectives[0] || "",
      objectiveP: unit.learningObjectives[1] || "",
      objectiveA: unit.learningObjectives[2] || "",
      classroomVision: unit.keyConcept,
      extraDetails: `สาระสำคัญ: ${unit.keyConcept}\nกิจกรรมตัวอย่าง: ${unit.sampleActivities.join(", ")}\nการวัดผล: ${unit.assessmentMethods.join(", ")}`,
      customRequest: `สร้างแผนการจัดการเรียนรู้ตามโครงสร้างหน่วยการเรียนรู้มาตรฐาน "${unit.title} (${unit.subtitle})" โดยเน้นกิจกรรม Active Learning และใบงานสอดคล้องกับตัวชี้วัด`,
    }));

    showToast("success", `ดึงข้อมูลจาก "${unit.title}" สำเร็จ! พร้อมให้ AI สร้างแผนฉบับสมบูรณ์`);
    setMainSection("ai-studio");
    setView("full-form");
  };

  /** หลังนำเข้าแผนเก่า: อ่านรายการของบัญชีนี้ใหม่ (ไม่เปลี่ยนแผนที่เปิดอยู่) */
  const reloadAccountPlans = useCallback(() => {
    const owner = authUserIdRef.current;
    if (!owner) return;
    const list = loadAccountLessonPlans(owner);
    if (!list.ok) {
      setStorageError(`อ่านแผนของบัญชีนี้ไม่สำเร็จ: ${list.message}`);
      return;
    }
    setSaved(list.value.map(healRecord));
    setLegacyRefresh((n) => n + 1);
  }, []);

  const currentRecord = saved.find((s) => s.id === currentId);
  const updatedAt = currentRecord?.updatedAt || new Date().toISOString();

  if (!subscription.isVip) {
    const isExpired = Boolean(subscription.expiresAt && subscription.daysRemaining <= 0);
    return (
      <LockedFeatureScreen
        featureName="AI แผนการสอน 10 องค์ประกอบมาตรฐาน 🌸"
        description={
          isExpired
            ? "สิทธิ์ใช้งาน Class+ PRO ของคุณครูหมดอายุแล้ว (ขณะนี้อยู่ในแพ็กเกจฟรีเริ่มต้น) กรุณากรอกรหัสโค้ดหรือต่ออายุสิทธิ์เพื่อสร้างแผนการสอนด้วย AI ต่อเนื่อง"
            : "คุณครูกำลังใช้งานแพ็กเกจเริ่มต้น (Free Starter) กรุณากรอกโค้ดสิทธิ์ (เช่น TEACHERVIP หรือ CLASSPLUS30) หรือสมัครแพ็กเกจ PRO เพื่อปลดล็อก AI แผนการสอนไม่จำกัด"
        }
      />
    );
  }

  return (
    <div className="ai-lesson-plan-page min-h-screen bg-[#FFFDF9] text-slate-800">
      {/* ─── Top Global Navigation Bar ─── */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-rose-100/80 bg-white/90 px-4 py-2.5 backdrop-blur-md sm:px-6 print:hidden">
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 text-xs font-black text-rose-700 hover:text-rose-800"
          >
            <span>✨ ระบบแผนการจัดการเรียนรู้ 10 องค์ประกอบมาตรฐาน</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setIsAiEngineModalOpen(true);
              sound.playPop();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-black text-rose-700 hover:bg-rose-100 transition active:scale-95 shadow-2xs"
            title={AI_PROVIDER_INFO[aiProvider].route}
          >
            <Cpu className="h-3.5 w-3.5 text-rose-500" />
            <span className="hidden sm:inline">AI Engine:</span>
            <span>
              {AI_PROVIDER_INFO[aiProvider].label}
            </span>
          </button>
        </div>
      </header>

      {/* ─── Top Main Navigation Switcher (คลังหลักสูตรมาตรฐาน vs AI สตูดิโอ) ─── */}
      <div className="border-b border-rose-100/80 bg-white/95 px-4 py-2.5 sm:px-8 backdrop-blur-md print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMainSection("curriculum-hub");
                sound.playPop();
              }}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-black transition-all ${
                mainSection === "curriculum-hub"
                  ? "bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-soft ring-2 ring-rose-300"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>📚 คลังหลักสูตร & หน่วยการเรียนรู้มาตรฐาน (อจท. 10 หน่วย)</span>
              <span className="rounded-full bg-white/25 px-2 py-0.2 text-[10px] font-black text-white">
                ใหม่
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMainSection("ai-studio");
                sound.playPop();
              }}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-black transition-all ${
                mainSection === "ai-studio"
                  ? "bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-soft ring-2 ring-rose-300"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>🤖 AI สตูดิโอสร้างแผนการสอน (10 องค์ประกอบ)</span>
            </button>
          </div>

          <span className="text-xs font-bold text-slate-400 hidden md:inline">
            {mainSection === "curriculum-hub"
              ? "⚡ คลิกดูแผน หรือส่งต่อให้ AI เจนแผนฉบับสมบูรณ์"
              : "✏️ สร้างและแก้ไขแผนการสอนด้วย AI Co-Pilot"}
          </span>
        </div>
      </div>

      {mainSection === "curriculum-hub" ? (
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          <CurriculumHub onSendToAi={handleSendUnitToAi} />
        </div>
      ) : (
        /* ─── 2-Column Responsive Layout ─── */
        <div className="flex flex-col lg:flex-row">
          {/* Left Sidebar */}
          <div className="print:hidden">
            <PlanSidebar
              plans={saved}
              currentId={currentId}
              search={search}
              onSearchChange={setSearch}
              onSelectPlan={handleSelectPlan}
              onNewPlan={handleNewPlan}
              onDeletePlan={handleDeletePlan}
              onOpenSample={handleOpenSample}
            />
          </div>

        {/* Main Content Workspace */}
        <main className="ai-lesson-plan-main relative min-w-0 flex-1 px-4 py-6 sm:px-8">
          {storageError && (
            <div role="alert" data-plan-storage-error className="mx-auto mb-4 max-w-4xl rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 print:hidden">
              {storageError}
            </div>
          )}
          <LegacyLessonPlanPanel
            key={authUserId ?? "anon"}
            userId={authUserId}
            samples={INITIAL_SAVED_PLANS}
            refreshToken={legacyRefresh}
            onImported={reloadAccountPlans}
            onToast={showToast}
          />
          {sampleOpen && view === "result" && (
            <div data-sample-plan-banner className="mx-auto mb-4 max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 print:hidden">
              📘 แผนตัวอย่าง — เปิดดูได้ แต่ไม่อยู่ในรายการและไม่ถูกบันทึกเป็นแผนของคุณ
            </div>
          )}
          {/* ══════════════════════════════════════════════════
               VIEW 1: CHOOSE MODE (ตรงตามรูป 5)
          ══════════════════════════════════════════════════ */}
          {view === "choose-mode" && (
            <ModeSelector
              topic={input.topic}
              subject={input.subject}
              gradeLevel={input.gradeLevel}
              onTopicChange={(t) => setInput((p) => ({ ...p, topic: t, title: t }))}
              onSubjectChange={(s) => setInput((p) => ({ ...p, subject: s }))}
              onGradeChange={(g) => setInput((p) => ({ ...p, gradeLevel: g }))}
              onSelectMode={(mode) => setView(mode)}
              aiProvider={aiProvider}
              onSelectAiProvider={setAiProvider}
            />
          )}

          {/* ══════════════════════════════════════════════════
               VIEW 2: STEP-BY-STEP WIZARD (กรอกข้อมูลทีละส่วน)
          ══════════════════════════════════════════════════ */}
          {view === "wizard" && (
            <StepWizard
              input={input}
              onChangeInput={setInput}
              isLoading={false}
              onCancel={() => setView("choose-mode")}
              onFinish={(triggerAi) => {
                if (triggerAi) {
                  handleGenerateAI();
                } else {
                  upsertCurrentPlan("draft");
                  setView("result");
                }
              }}
            />
          )}

          {/* ══════════════════════════════════════════════════
               VIEW 3: ALL-IN-ONE FORM (กรอกข้อมูลทั้งหมด / AI เจนทันที)
          ══════════════════════════════════════════════════ */}
          {view === "full-form" && (
            <AllInOneForm
              input={input}
              onChangeInput={bindInputSetter(authUserId, workspaceToken)}
              onGenerateAI={handleGenerateAI}
              onSaveDraft={() => upsertCurrentPlan("draft")}
              onCancel={() => setView("choose-mode")}
              onImportPlan={handleImportPlan}
              isLoading={false}
              aiProvider={aiProvider}
              onSelectAiProvider={setAiProvider}
              onOpenAiEngineModal={() => setIsAiEngineModalOpen(true)}
            />
          )}

          {/* ══════════════════════════════════════════════════
               VIEW 4: LOADING VIEW (แอนิเมชันกระรอก Teacher Hub AI)
          ══════════════════════════════════════════════════ */}
          {view === "loading" && (
            <div className="mx-auto flex max-w-lg flex-col items-center py-20 text-center">
              <div className="animate-bounce">
                <SquirrelMascot className="h-32 w-32 drop-shadow-md" />
              </div>
              <div className="mt-4 flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-black text-rose-600">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Zero-Config Real AI</span>
              </div>
              <h2 className="mt-3 text-xl font-black text-slate-900">
                กำลังร่างแผนการจัดการเรียนรู้ 10 หน้าให้คุณครู...
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                กำลังวิเคราะห์มาตรฐานตัวชี้วัด, กำหนดจุดประสงค์ K-P-A, วางโครงสร้างกิจกรรม Active Learning,
                และสร้างตารางวัดและประเมินผลอย่างละเอียด กรุณารอสักครู่ครับ
              </p>
              <div className="mt-6 flex gap-1">
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500 [animation-delay:200ms]" />
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500 [animation-delay:400ms]" />
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════
               VIEW 5: RESULT VIEW (ตรงตามรูป 1, 2, 3, 4)
          ══════════════════════════════════════════════════ */}
          {view === "result" && (
            <div>
              {/* Result Tab Switcher */}
              <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between border-b border-rose-100 pb-2 print:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("plan")}
                    className={`rounded-2xl px-4 py-2 text-xs font-black transition ${
                      activeTab === "plan"
                        ? "bg-rose-600 text-white shadow-sm shadow-rose-600/30"
                        : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    📘 แผนการจัดการเรียนรู้ (10 องค์ประกอบ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("exam")}
                    className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-black transition ${
                      activeTab === "exam"
                        ? "bg-rose-600 text-white shadow-sm shadow-rose-600/30"
                        : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    <span>📝 แบบทดสอบปรนัย</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      activeTab === "exam" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"
                    }`}>
                      ตรงตามระดับชั้น
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("worksheet")}
                    className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-black transition ${
                      activeTab === "worksheet"
                        ? "bg-rose-600 text-white shadow-sm shadow-rose-600/30"
                        : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    <span>📄 ใบงานกิจกรรม</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      activeTab === "worksheet" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"
                    }`}>
                      Active Learning
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setView("choose-mode")}
                  className="text-xs font-bold text-slate-400 hover:text-rose-600"
                >
                  + สร้างแผนเรื่องใหม่
                </button>
              </div>

              {/* Tab 1: 10 Numbered Cards (ตรงตามรูป 1, 2, 3, 4) */}
              {activeTab === "plan" && (
                <PlanCardView
                  plan={plan}
                  input={input}
                  planId={currentId ?? undefined}
                  updatedAt={updatedAt}
                  onUpdatePlan={(p) => setPlan(p)}
                  onSaveToStorage={() => upsertCurrentPlan("done")}
                  onDeletePlan={() => currentId && handleDeletePlan(currentId)}
                  onDownloadWord={handleDownloadWord}
                  onPrintA4={handlePrint}
                  onRefineWithAI={handleRefineWithAI}
                  isRefining={isRefining}
                  onGenerateNextSequentialPlan={handleGenerateNextSequentialPlan}
                  isGeneratingNext={isGeneratingNext}
                />
              )}

              {/* Tab 2: 4-Choice Exam */}
              {activeTab === "exam" && (
                <ExamTab
                  key={`${authUserId ?? "anon"}:${workspaceToken}:${currentId || "new"}`}
                  planId={currentId}
                  input={input}
                  exam={exam}
                  onUpdateExam={(e, pid) => saveAttachment("exam", e, pid, authUserId, workspaceToken, "ai")}
                  pendingSaveMessage={pendingSaves.exam?.message ?? null}
                  onRetrySave={() => retryPendingSave("exam")}
                  onPrint={handlePrint}
                />
              )}

              {/* Tab 3: Active Learning Worksheet */}
              {activeTab === "worksheet" && (
                <WorksheetTab
                  key={`${authUserId ?? "anon"}:${workspaceToken}:${currentId || "new"}`}
                  planId={currentId}
                  plan={plan}
                  input={input}
                  worksheet={activityWorksheet}
                  onUpdateWorksheet={(ws, pid, origin) => saveAttachment("worksheet", ws, pid, authUserId, workspaceToken, origin)}
                  pendingSaveMessage={pendingSaves.worksheet?.message ?? null}
                  onRetrySave={() => retryPendingSave("worksheet")}
                  onPrint={handlePrint}
                />
              )}
            </div>
          )}
        </main>
      </div>
      )}

      {/* ─── AI Engine Configuration Modal ─── */}
      <AiEngineModal
        isOpen={isAiEngineModalOpen}
        onClose={() => setIsAiEngineModalOpen(false)}
        selectedProvider={aiProvider}
        onSelectProvider={(p) => setAiProvider(p)}
        onToast={showToast}
      />

      {/* ─── Global Floating Toast Notice ─── */}
      {notice && (
        <div
          role="status"
          className={`fixed left-1/2 top-5 z-[80] -translate-x-1/2 rounded-2xl px-5 py-3 text-center text-xs font-black text-white shadow-2xl backdrop-blur-md transition print:hidden ${
            notice.type === "success"
              ? "bg-emerald-600"
              : notice.type === "error"
              ? "bg-rose-600"
              : "bg-slate-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ─── Dedicated A4 Print Style Block ─── */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: A4 portrait;
                margin: 20mm 15mm 20mm 20mm;
              }

              html, body {
                background: #ffffff !important;
                color: #000000 !important;
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 16pt !important;
                line-height: 1.4 !important;
                margin: 0 !important;
                padding: 0 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }

              /* Hide all external application UI elements */
              aside,
              nav,
              header,
              .print\\:hidden,
              [role="status"],
              button,
              input,
              textarea,
              select {
                display: none !important;
              }

              /* Unclip full height / scroll containers */
              .app-theme-canvas,
              main,
              .ai-lesson-plan-page,
              .ai-lesson-plan-main {
                padding: 0 !important;
                margin: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                overflow: visible !important;
                height: auto !important;
                min-height: 0 !important;
                background: transparent !important;
                box-shadow: none !important;
                border: none !important;
              }

              .ai-plan-card-container {
                padding: 0 !important;
                margin: 0 !important;
                max-width: 100% !important;
                width: 100% !important;
              }

              /* Section cards in print */
              .ai-plan-card,
              .ai-plan-card-container section,
              .ai-exam-sheet {
                border: none !important;
                box-shadow: none !important;
                background: transparent !important;
                border-radius: 0 !important;
                padding: 6pt 0 !important;
                margin: 0 !important;
                page-break-inside: auto !important;
                break-inside: auto !important;
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
              }

              /* Section header & number stay strictly together with content start */
              .ai-section-header {
                display: flex !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
                margin-bottom: 4pt !important;
              }

              .ai-section-header * {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              /* Section content begins right after header without page break between */
              .ai-section-content {
                page-break-before: avoid !important;
                break-before: avoid !important;
              }

              .ai-section-content > *:first-child,
              .ai-section-content > ul > li:first-child,
              .ai-section-content > ol > li:first-child {
                page-break-before: avoid !important;
                break-before: avoid !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              /* K/P/A Objective blocks */
              .ai-kpa-block {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin-bottom: 6pt !important;
              }

              .ai-kpa-block > span {
                display: block !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
                font-weight: bold !important;
                margin-bottom: 2pt !important;
              }

              .ai-kpa-block > p {
                page-break-before: avoid !important;
                break-before: avoid !important;
                margin-top: 0 !important;
              }

              /* Activity pedagogy step blocks (7.1, 7.2, 7.3) */
              .ai-step-block {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin-bottom: 6pt !important;
              }

              .ai-step-block h3 {
                page-break-after: avoid !important;
                break-after: avoid !important;
                margin-bottom: 3pt !important;
              }

              /* Items and list items */
              .ai-item-block,
              .ai-plan-card li,
              .ai-exam-sheet li {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              /* Sub-blocks in Card 10 */
              .ai-sub-block,
              .ai-post-notes-block {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin-bottom: 6pt !important;
              }

              /* Exam questions */
              .ai-exam-question {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin-bottom: 8pt !important;
              }

              .ai-exam-question p {
                page-break-after: avoid !important;
                break-after: avoid !important;
              }

              p, div, li {
                orphans: 3 !important;
                widows: 3 !important;
              }

              .ai-plan-card h1,
              .ai-plan-card-container section h1,
              .ai-exam-sheet h1 {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 20pt !important;
                font-weight: bold !important;
                text-align: center !important;
                color: #000000 !important;
                margin: 0 0 10pt 0 !important;
              }

              .ai-plan-card h2,
              .ai-plan-card-container section h2,
              .ai-exam-sheet h2 {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 16pt !important;
                font-weight: bold !important;
                color: #000000 !important;
                margin: 8pt 0 4pt 0 !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
              }

              .ai-plan-card h3,
              .ai-plan-card-container section h3,
              .ai-exam-sheet h3 {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 15pt !important;
                font-weight: bold !important;
                color: #000000 !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
              }

              .ai-plan-card p,
              .ai-plan-card span,
              .ai-plan-card div,
              .ai-plan-card li,
              .ai-plan-card-container section p,
              .ai-plan-card-container section span,
              .ai-plan-card-container section div,
              .ai-plan-card-container section li,
              .ai-exam-sheet p,
              .ai-exam-sheet span,
              .ai-exam-sheet div,
              .ai-exam-sheet li {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 16pt !important;
                color: #000000 !important;
                line-height: 1.4 !important;
              }

              /* Table styling in print */
              .ai-plan-card table,
              .ai-plan-card-container section table,
              .ai-exam-sheet table {
                width: 100% !important;
                border-collapse: collapse !important;
                margin-top: 6pt !important;
                margin-bottom: 8pt !important;
                page-break-inside: auto !important;
                break-inside: auto !important;
              }

              .ai-plan-card th,
              .ai-plan-card td,
              .ai-plan-card-container section th,
              .ai-plan-card-container section td,
              .ai-exam-sheet th,
              .ai-exam-sheet td {
                border: 1px solid #000000 !important;
                padding: 4pt 6pt !important;
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 14pt !important;
                color: #000000 !important;
                background: transparent !important;
                vertical-align: top !important;
              }

              .ai-plan-card th,
              .ai-plan-card-container section th,
              .ai-exam-sheet th {
                font-weight: bold !important;
                background: #f2f2f2 !important;
              }

              .ai-plan-card tr,
              .ai-plan-card-container section tr,
              .ai-exam-sheet tr {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              /* Print boxes */
              .ai-print-box {
                border: 1px solid #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                padding: 6pt !important;
                margin-bottom: 6pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              /* ─── DOC-4B3: Dedicated A4 Worksheet Print Styles ─── */
              .ai-worksheet-sheet {
                border: none !important;
                box-shadow: none !important;
                background: transparent !important;
                border-radius: 0 !important;
                padding: 0 !important;
                margin: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                page-break-inside: auto !important;
                break-inside: auto !important;
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
              }

              .ai-worksheet-header {
                margin-bottom: 8pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
              }

              .ai-worksheet-title {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 20pt !important;
                font-weight: bold !important;
                text-align: center !important;
                margin-top: 4pt !important;
                margin-bottom: 2pt !important;
                color: #000000 !important;
              }

              .ai-worksheet-student-info,
              .ai-worksheet-instructions {
                border: 1px solid #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                padding: 4pt 8pt !important;
                margin-top: 6pt !important;
                margin-bottom: 8pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              .ai-worksheet-score-box {
                border: 1px solid #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                padding: 2pt 4pt !important;
              }

              .ai-worksheet-task {
                border: 1px solid #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                padding: 8pt !important;
                margin-top: 8pt !important;
                margin-bottom: 10pt !important;
                page-break-inside: auto !important;
                break-inside: auto !important;
              }

              .ai-worksheet-task-header {
                display: flex !important;
                align-items: center !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
                margin-bottom: 4pt !important;
              }

              .ai-worksheet-task-header h3 {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 16pt !important;
                font-weight: bold !important;
                color: #000000 !important;
                margin: 0 !important;
              }

              .ai-worksheet-task-header + p,
              .ai-worksheet-task-header + div {
                page-break-before: avoid !important;
                break-before: avoid !important;
              }

              .ai-worksheet-answer-box {
                border: 1px dashed #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                min-height: 60pt !important;
                padding: 6pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              .ai-worksheet-drawing-box {
                border: 1.5pt dashed #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                min-height: 180pt !important;
                padding: 8pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              .ai-worksheet-reflection-item {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin-bottom: 6pt !important;
              }

              .ai-worksheet-rubric {
                border: 1px solid #000000 !important;
                border-radius: 0 !important;
                background: transparent !important;
                padding: 6pt !important;
                margin-top: 10pt !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }

              .ai-worksheet-sheet p,
              .ai-worksheet-sheet span,
              .ai-worksheet-sheet div,
              .ai-worksheet-sheet li {
                font-family: 'Sarabun', 'TH Sarabun New', 'TH Sarabun PSK', 'IBM Plex Sans Thai', sans-serif !important;
                font-size: 16pt !important;
                color: #000000 !important;
                line-height: 1.4 !important;
              }

              .ai-worksheet-sheet table {
                width: 100% !important;
                border-collapse: collapse !important;
                margin-top: 4pt !important;
              }

              .ai-worksheet-sheet th,
              .ai-worksheet-sheet td {
                border: 1px solid #000000 !important;
                padding: 4pt 6pt !important;
                font-size: 13pt !important;
                color: #000000 !important;
              }

              .ai-worksheet-sheet th {
                font-weight: bold !important;
                background: #f2f2f2 !important;
              }
            }
          `,
        }}
      />
    </div>
  );
}
