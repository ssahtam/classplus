"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  Camera,
  Trash2,
  Send,
  FileText,
  Star,
  Award,
  FolderOpen,
  Calendar,
} from "lucide-react";
import { studentSound } from "./student-sound";
import { launchConfetti } from "@/lib/confetti";
import {
  type AssignmentItem,
} from "@/lib/assignments-data";

interface StudentHomeworkViewProps {
  onHomeworkSubmitted: (starsAwarded: number) => void;
  studentId: string;
  roomId: string;
  initialAssignId?: string;
}

export const StudentHomeworkView: React.FC<StudentHomeworkViewProps> = ({
  onHomeworkSubmitted,
  studentId,
  roomId,
  initialAssignId,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load real assignments for this classroom
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [selectedAssignId, setSelectedAssignId] = useState<string>(initialAssignId || "");
  const [filterTab, setFilterTab] = useState<"all" | "pending" | "submitted">("all");

  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [studentNote, setStudentNote] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccessNotice, setSubmitSuccessNotice] = useState<string | null>(null);

  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [submitError, setSubmitError] = useState("");
  const saving = useRef(false);
  const editedAssignment = useRef<string | null>(null);
  const revision = useRef(0);

  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const start = revision.current;
      try {
        if (!roomId || !studentId) throw new Error("Missing room");
        const query = new URLSearchParams({ classroomId: roomId, studentId });
        const res = await fetch("/api/assignments?" + query, { cache: "no-store", signal: abort.signal });
        if (!res.ok) throw new Error("Assignments unavailable");
        const data = await res.json();
        if (!Array.isArray(data.assignments) || !data.assignments.every((a: AssignmentItem) => a?.classroomId === roomId)) throw new Error("Invalid list");
        if (!abort.signal.aborted && start === revision.current && !saving.current) {
          setAssignments(data.assignments);
          setLoadState("ready");
        }
      } catch {
        if (!abort.signal.aborted) setLoadState("error");
      } finally {
        if (!abort.signal.aborted) timer = setTimeout(load, 2500);
      }
    }
    void load();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [roomId, studentId]);

  const filteredAssignments = assignments.filter(a => {
    const status = a.submissions?.[studentId]?.status;
    const done = status === "on_time" || status === "late";
    return filterTab === "all" || (filterTab === "submitted" ? done : !done);
  });
  const activeAssignment = selectedAssignId ? filteredAssignments.find(a => a.id === selectedAssignId) : filteredAssignments[0];
  const currentSubmission = activeAssignment?.submissions?.[studentId];

  const isSubmitted =
    currentSubmission?.status === "on_time" || currentSubmission?.status === "late";
  const isGraded = currentSubmission?.score !== null && currentSubmission?.score !== undefined;

  // Reset form when active assignment changes
  useEffect(() => {
    if (activeAssignment?.id && editedAssignment.current === activeAssignment.id) return;
    editedAssignment.current = null;
    if (currentSubmission?.image) {
      setUploadedPreview(currentSubmission.image);
    } else {
      setUploadedPreview(null);
    }
    setStudentNote(currentSubmission?.studentNote || "");
    setSubmitError("");
  }, [activeAssignment?.id, currentSubmission?.image, currentSubmission?.studentNote]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      studentSound.playWrong();
      alert("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP) เท่านั้นครับ");
      e.target.value = "";
      return;
    }

    const MAX_SIZE_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE_BYTES) {
      studentSound.playWrong();
      alert("ไฟล์รูปภาพมีขนาดใหญ่เกิน 10MB กรุณาย่อขนาดรูปภาพก่อนส่งครับ");
      e.target.value = "";
      return;
    }

    studentSound.playTap();
    const reader = new FileReader();
    const input = e.currentTarget;
    reader.onload = (event) => {
      if (!activeAssignment || fileInputRef.current !== input) return;
      editedAssignment.current = activeAssignment.id;
      setUploadedPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadedPreview && !studentNote.trim()) {
      studentSound.playWrong();
      alert("กรุณาถ่ายภาพ/แนบรูปใบงาน หรือพิมพ์ข้อความคำตอบก่อนส่งครับ");
      return;
    }

    if (!activeAssignment || saving.current) return;
    saving.current = true;
    revision.current++;
    setIsSubmitting(true);
    setSubmitError("");
    setSubmitSuccessNotice(null);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", assignmentId: activeAssignment.id, classroomId: roomId,
          studentId, image: uploadedPreview || undefined, studentNote: studentNote.trim() || undefined }),
      });
      if (!res.ok) throw new Error("Submission failed");
      const receipt = await res.json();
      if (receipt.ok !== true || receipt.assignmentId !== activeAssignment.id || receipt.classroomId !== roomId ||
          receipt.studentId !== studentId || !["on_time", "late"].includes(receipt.submission?.status) ||
          ![0, 3, 5].includes(receipt.stars)) throw new Error("Invalid receipt");
      setAssignments(list => list.map(a => a.id === activeAssignment.id
        ? { ...a, submissions: { ...a.submissions, [studentId]: receipt.submission } } : a));
      setFilterTab("all");
      setSelectedAssignId(activeAssignment.id);
      editedAssignment.current = null;
      setSubmitSuccessNotice("✓ ส่งงานให้คุณครูเรียบร้อยแล้ว!");
      if (receipt.stars) onHomeworkSubmitted(receipt.stars);
      studentSound.playSubmitChime();
      launchConfetti();
    } catch {
      setSubmitError("ยังยืนยันการส่งไม่ได้ คำตอบยังอยู่ในฟอร์ม ลองส่งอีกครั้งได้");
    } finally {
      saving.current = false;
      revision.current++;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-3 pb-8">
      {/* ─── Assignment Switcher Bar (Carousel / Tabs) ─── */}
      <div className="rounded-3xl bg-white border-2 border-amber-300/80 p-3 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-base">📚</span>
            <h3 className="text-xs font-black text-slate-900">
              การบ้าน & ชิ้นงาน ({assignments.length})
            </h3>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => { setFilterTab("all"); setSelectedAssignId(""); setSubmitSuccessNotice(null); }}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                filterTab === "all"
                  ? "bg-amber-400 text-slate-950 shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => { setFilterTab("pending"); setSelectedAssignId(""); setSubmitSuccessNotice(null); }}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                filterTab === "pending"
                  ? "bg-amber-500 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              ⏳ รอส่ง
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => { setFilterTab("submitted"); setSelectedAssignId(""); setSubmitSuccessNotice(null); }}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                filterTab === "submitted"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              ✓ ส่งแล้ว
            </button>
          </div>
        </div>

        {/* Horizontal Chips to Select Assignment */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {filteredAssignments.map((a) => {
            const sub = a.submissions?.[studentId];
            const isSelected = a.id === activeAssignment?.id;
            const isDone = sub?.status === "on_time" || sub?.status === "late";
            const isScored = sub?.score !== null && sub?.score !== undefined;

            return (
              <button
                key={a.id}
                disabled={isSubmitting}
                type="button"
                onClick={() => {
                  studentSound.playTap();
                  setSubmitSuccessNotice(null);
                  setSelectedAssignId(a.id);
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-2xl border-2 text-left whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? "border-amber-500 bg-amber-50 shadow-xs scale-102"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full ${
                    isScored
                      ? "bg-emerald-500"
                      : isDone
                      ? "bg-blue-500"
                      : "bg-amber-500 animate-pulse"
                  }`}
                />
                <div className="max-w-[160px] truncate">
                  <p className="text-xs font-black text-slate-900 truncate">{a.title}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {isScored
                      ? `คะแนน ${sub?.score}/${a.maxScore}`
                      : isDone
                      ? "ส่งแล้ว รอตรวจ"
                      : `กำหนด ${a.dueDate}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Active Assignment Main Card ─── */}
      {activeAssignment ? (
        <div className="rounded-3xl bg-white border-2 border-amber-300/80 p-4 sm:p-5 shadow-sm space-y-4">
          {/* Header Info */}
          <div className="space-y-1.5 border-b border-amber-100 pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-200">
                {activeAssignment.subjectName || "วิชาประจำชั้น"}
              </span>
              <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>กำหนดส่ง: {activeAssignment.dueDate} {activeAssignment.dueTime || "16:30"} น.</span>
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
              {activeAssignment.title}
            </h2>

            <p className="text-xs text-slate-600 leading-relaxed">
              {activeAssignment.description}
            </p>
          </div>

          {/* Graded Result & Teacher Feedback Box (If Already Graded) */}
          {isGraded && (
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="rounded-2xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-teal-50 to-amber-50 p-4 shadow-sm space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-950">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>ผลการตรวจการบ้านจากคุณครู</span>
                </span>
                <span className="rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-black text-white shadow-2xs">
                  {currentSubmission?.score} / {activeAssignment.maxScore} คะแนน
                </span>
              </div>

              {currentSubmission?.feedback && (
                <div className="rounded-xl bg-white/90 border border-emerald-200 p-3 space-y-1">
                  <p className="text-[11px] font-extrabold text-emerald-900">
                    💬 คำแนะนำและข้อเสนอแนะ:
                  </p>
                  <p className="text-xs text-slate-800 leading-relaxed font-medium">
                    &ldquo;{currentSubmission.feedback}&rdquo;
                  </p>
                </div>
              )}

            </motion.div>
          )}

          {/* Submitted Badge (Pending Grade) */}
          {isSubmitted && !isGraded && (
            <div className="rounded-2xl border-2 border-blue-200 bg-blue-50/80 p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-500 text-white flex items-center justify-center font-black">
                  ✓
                </div>
                <div>
                  <p className="text-xs font-black text-blue-950">
                    ส่งงานเรียบร้อยแล้ว
                  </p>
                  <p className="text-[10px] text-blue-700 font-medium">
                    {currentSubmission?.submittedAt && Number.isFinite(Date.parse(currentSubmission.submittedAt))
                      ? new Date(currentSubmission.submittedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" })
                      : currentSubmission?.submittedAt} • รอคุณครูตรวจให้คะแนน
                  </p>
                </div>
              </div>
              <span className="text-[10px] px-2.5 py-1 rounded-full bg-blue-600 text-white font-black">
                {currentSubmission?.status === "late" ? "ส่งหลังกำหนด" : "ส่งตรงเวลา"}
              </span>
            </div>
          )}

          {/* Success Notice Toast */}
          {submitError && <p role="alert">{submitError}</p>}
          {submitSuccessNotice && (
            <div className="p-3 rounded-2xl bg-emerald-500 text-white font-black text-xs text-center shadow-md animate-bounce">
              {submitSuccessNotice}
            </div>
          )}

          {/* ─── Submission Form ─── */}
          <form onSubmit={handleSubmit}><fieldset disabled={isSubmitting} className="space-y-3 pt-1">
            <input
              type="file"
              key={activeAssignment.id}
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
            />

            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                📷 แนบรูปภาพผลงาน / หน้าสมุดการบ้าน:
              </label>

              {uploadedPreview ? (
                <div className="relative rounded-2xl border-2 border-amber-400 bg-amber-50/50 p-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={uploadedPreview}
                      alt="Homework preview"
                      className="w-16 h-16 rounded-xl object-contain bg-white border border-amber-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate">
                        รูปภาพใบงานพร้อมส่ง
                      </p>
                      <p className="text-[10px] text-emerald-700 font-bold">
                        ✓ แนบไฟล์สำเร็จ
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => { editedAssignment.current = activeAssignment.id; setUploadedPreview(null); }}
                    className="p-2 rounded-xl bg-rose-100 text-rose-700 hover:bg-rose-200 transition cursor-pointer"
                    title="ลบรูปภาพ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="grid gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100/70 active:scale-98 transition cursor-pointer text-center"
                  >
                    <Camera className="w-6 h-6 text-amber-700 mb-1" />
                    <span className="text-xs font-black text-amber-950">ถ่ายภาพ / เลือกรูป</span>
                    <span className="text-[10px] text-amber-800">จากมือถือหรือแท็บเล็ต</span>
                  </button>


                </div>
              )}
            </div>

            {/* Note Input */}
            <div>
              <label htmlFor="homework-note" className="block text-xs font-black text-slate-800 mb-1">
                💬 ข้อความถึงคุณครู (ถ้ามี):
              </label>
              <textarea id="homework-note"
                value={studentNote}
                onChange={(e) => { editedAssignment.current = activeAssignment.id; setStudentNote(e.target.value); }}
                placeholder="เช่น ทำแบบฝึกหัดข้อ 1-5 เสร็จเรียบร้อยแล้วครับ..."
                rows={2}
                className="w-full rounded-2xl border-2 border-slate-200 focus:border-amber-400 p-2.5 text-xs text-slate-900 outline-none resize-none bg-slate-50 focus:bg-white transition"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3 rounded-2xl text-xs font-black text-white shadow-md flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer ${
                isSubmitting
                  ? "bg-amber-400 cursor-not-allowed opacity-80"
                  : isSubmitted
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-105"
                  : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105"
              }`}
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>กำลังส่งงานให้คุณครู...</span>
                </>
              ) : isSubmitted ? (
                <>
                  <Send className="w-4 h-4" />
                  <span>ส่งฉบับแก้ไข</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>ส่งงานให้คุณครู</span>
                </>
              )}
            </button>
          </fieldset></form>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border-2 border-dashed border-slate-300 p-8 text-center text-slate-500">
          <FolderOpen className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-xs font-black text-slate-700">{loadState === "loading" ? "กำลังโหลดการบ้าน…" : loadState === "error" ? "โหลดการบ้านไม่ได้ กำลังลองอีกครั้ง" : selectedAssignId ? "ไม่พบงานที่เลือกในห้องนี้" : assignments.length ? "ไม่มีการบ้านในหมวดนี้" : "ยังไม่มีการบ้านในห้องนี้"}</p>
        </div>
      )}
    </div>
  );
};
