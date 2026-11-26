"use client";

import React, { useState, useMemo } from "react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import {
  Users,
  X,
  Plus,
  Trash2,
  Edit2,
  Check,
  FileSpreadsheet,
  RotateCcw,
  Sparkles,
  ArrowDownToLine,
  UserCheck,
  Search,
} from "lucide-react";
import { INITIAL_DEMO_STUDENTS, type DemoStudentItem } from "@/lib/demo-classroom-data";
import { STARS_ENABLED } from "@/lib/features";

export interface GradebookStudent {
  id: string;
  classroomId: string;
  number: number;
  name: string;
  avatar: string;
  points: number;
}

interface RosterManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: GradebookStudent[];
  classroomId: string;
  classroomName: string;
  onSaveStudents: (newStudents: GradebookStudent[]) => void;
}

export function StudentAvatarBadge({
  avatar,
  number,
  name,
  size = "md",
}: {
  avatar?: string;
  number?: number;
  name?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClasses = {
    sm: "h-7 w-7 text-xs",
    md: "h-9 w-9 text-sm",
    lg: "h-11 w-11 text-base",
  }[size];

  const raw = (avatar || "").trim();
  const isGirl =
    name?.includes("ด.ญ.") ||
    name?.includes("น.ส.") ||
    raw.startsWith("G") ||
    raw.includes("girl") ||
    raw === "avatar-5" ||
    raw === "avatar-6" ||
    raw === "avatar-7" ||
    raw === "avatar-8";

  // Check if avatar is an avatar-1..8 id or student-1..8 id
  const avatarMatch = raw.match(/(?:avatar|student)-?(\d+)/i);
  if (avatarMatch) {
    const num = parseInt(avatarMatch[1], 10);
    const validNum = num >= 1 && num <= 8 ? num : ((number || 1) % 8) + 1;
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-full border border-[#EED9A8] bg-gradient-to-b from-amber-50 to-orange-50 shadow-xs flex items-center justify-center ${sizeClasses}`}
      >
        <img
          src={`/avatars/avatar-${validNum}.png`}
          alt=""
          className="h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      </div>
    );
  }

  // Mascot code like B01..B10, G01..G10
  if (/^[BG]\d{2}$/i.test(raw)) {
    const isBoyMascot = raw.toUpperCase().startsWith("B");
    const num = ((number || 1) % 4) + (isBoyMascot ? 1 : 5);
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-full border border-[#EED9A8] bg-gradient-to-b from-amber-50 to-orange-50 shadow-xs flex items-center justify-center ${sizeClasses}`}
      >
        <img
          src={`/avatars/avatar-${num}.png`}
          alt=""
          className="h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      </div>
    );
  }

  // Emoji avatar
  if (raw && !raw.startsWith("avatar") && raw.length <= 4) {
    return (
      <div
        className={`shrink-0 rounded-full border border-[var(--wc-border)] bg-[var(--wc-warning-soft)] flex items-center justify-center ${sizeClasses}`}
      >
        <span>{raw}</span>
      </div>
    );
  }

  // Fallback: Number / gender-colored initials circle
  return (
    <div
      className={`shrink-0 rounded-full border flex items-center justify-center font-semibold ${
        isGirl
          ? "border-pink-300 bg-pink-50 text-pink-700"
          : "border-[var(--wc-border)] bg-[var(--wc-primary-wash)] text-[var(--wc-primary)]"
      } ${sizeClasses}`}
    >
      <span>{number || "👦"}</span>
    </div>
  );
}

export default function RosterManagementModal({
  isOpen,
  onClose,
  students,
  classroomId,
  classroomName,
  onSaveStudents,
}: RosterManagementModalProps) {
  const [activeTab, setActiveTab] = useState<"roster" | "import" | "add">("roster");
  const [searchQuery, setSearchQuery] = useState("");

  // Edit Single Student State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editNumber, setEditNumber] = useState(1);
  const [editAvatar, setEditAvatar] = useState("avatar-1");

  // Add Single Student State
  const [addPrefix, setAddPrefix] = useState<"ด.ช." | "ด.ญ." | "นาย" | "น.ส.">("ด.ช.");
  const [addFirstName, setAddFirstName] = useState("");
  const [addLastName, setAddLastName] = useState("");
  const [addAvatar, setAddAvatar] = useState("avatar-1");

  // Bulk Import State
  const [rawPastedText, setRawPastedText] = useState("");
  const [importMode, setImportMode] = useState<"replace" | "append">("replace");

  // Parsed Bulk Preview
  const parsedBulkList = useMemo(() => {
    if (!rawPastedText.trim()) return [];
    const lines = rawPastedText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let currentNum = importMode === "append" ? students.length + 1 : 1;

    return lines.map((line, idx) => {
      // Strip leading number, dots, tabs (e.g. "1. ", "1\t", "01. ")
      let clean = line.replace(/^\d+[\.\s\t\-]+/, "").trim();

      // Check honorific
      let prefix = "";
      if (clean.startsWith("ด.ช.") || clean.startsWith("เด็กชาย")) {
        prefix = "ด.ช. ";
        clean = clean.replace(/^(ด\.ช\.|เด็กชาย)\s*/, "").trim();
      } else if (clean.startsWith("ด.ญ.") || clean.startsWith("เด็กหญิง")) {
        prefix = "ด.ญ. ";
        clean = clean.replace(/^(ด\.ญ\.|เด็กหญิง)\s*/, "").trim();
      } else if (clean.startsWith("นาย")) {
        prefix = "นาย ";
        clean = clean.replace(/^นาย\s*/, "").trim();
      } else if (clean.startsWith("น.ส.") || clean.startsWith("นางสาว")) {
        prefix = "น.ส. ";
        clean = clean.replace(/^(น\.ส\.|นางสาว)\s*/, "").trim();
      }

      const isGirl = prefix.includes("ญ") || prefix.includes("น.ส.");
      const avatarIndex = isGirl
        ? 5 + (idx % 4) // avatar-5..8
        : 1 + (idx % 4); // avatar-1..4

      const fullName = prefix ? `${prefix}${clean}` : clean;
      const num = currentNum++;

      return {
        id: `st-import-${Date.now()}-${idx}`,
        classroomId,
        number: num,
        name: fullName,
        avatar: `avatar-${avatarIndex}`,
        points: 0,
      };
    });
  }, [rawPastedText, importMode, students.length, classroomId]);

  if (!isOpen) return null;

  // Filtered Students
  const filteredStudents = students
    .filter((s) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return s.name.toLowerCase().includes(q) || String(s.number).includes(q);
    })
    .sort((a, b) => a.number - b.number);

  // Handle Edit Start
  const handleStartEdit = (s: GradebookStudent) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditNumber(s.number);
    setEditAvatar(s.avatar || "avatar-1");
  };

  // Handle Save Edit
  const handleSaveEdit = () => {
    if (!editingId || !editName.trim()) return;
    const updated = students.map((s) => {
      if (s.id === editingId) {
        return {
          ...s,
          name: editName.trim(),
          number: Number(editNumber) || s.number,
          avatar: editAvatar,
        };
      }
      return s;
    });
    onSaveStudents(updated);
    setEditingId(null);
    sound?.playTick?.();
  };

  // Handle Delete
  const handleDeleteStudent = (studentId: string, studentName: string) => {
    if (!confirm(`คุณต้องการลบรายชื่อ "${studentName}" ใช่หรือไม่?`)) return;
    const updated = students.filter((s) => s.id !== studentId);
    // Renumber remaining students cleanly
    const renumbered = updated.map((s, idx) => ({ ...s, number: idx + 1 }));
    onSaveStudents(renumbered);
    sound?.playPop?.();
  };

  // Handle Add Single Student
  const handleAddSingleStudent = () => {
    if (!addFirstName.trim()) return;
    const fullName = `${addPrefix} ${addFirstName.trim()}${
      addLastName.trim() ? " " + addLastName.trim() : ""
    }`;
    const nextNumber = students.length > 0 ? Math.max(...students.map((s) => s.number)) + 1 : 1;

    const newStudent: GradebookStudent = {
      id: `st-${Date.now()}`,
      classroomId,
      number: nextNumber,
      name: fullName,
      avatar: addAvatar,
      points: 10,
    };

    onSaveStudents([...students, newStudent]);
    setAddFirstName("");
    setAddLastName("");
    setActiveTab("roster");
    sound?.playStarChime?.();
  };

  // Handle Commit Bulk Import
  const handleCommitBulkImport = () => {
    if (parsedBulkList.length === 0) return;
    let nextList: GradebookStudent[] = [];
    if (importMode === "replace") {
      nextList = parsedBulkList;
    } else {
      nextList = [...students, ...parsedBulkList];
    }
    // Re-index numbers
    const finalRenumbered = nextList.map((s, idx) => ({ ...s, number: idx + 1 }));
    onSaveStudents(finalRenumbered);
    setRawPastedText("");
    setActiveTab("roster");
    sound?.playWin?.();
    launchConfetti();
  };

  // Handle Reset to Official Standard Roster (23 students)
  const handleResetToStandardRoster = () => {
    if (
      !confirm(
        "คุณต้องการรีเซ็ตเป็นรายชื่อนักเรียนทางการมาตรฐาน (23 คน พร้อมคำนำหน้า ด.ช./ด.ญ. และนามสกุลสมบูรณ์) ใช่หรือไม่?"
      )
    ) {
      return;
    }

    const officialRoster: GradebookStudent[] = INITIAL_DEMO_STUDENTS.filter(
      (s) => s.classId === "demo-room-1"
    ).map((s, idx) => ({
      id: s.id,
      classroomId,
      number: s.number,
      name: s.name,
      avatar: s.avatar || (idx % 2 === 0 ? "avatar-1" : "avatar-5"),
      points: s.points,
    }));

    onSaveStudents(officialRoster);
    sound?.playWin?.();
    launchConfetti();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="relative flex flex-col max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-[20px] border border-[#EED9A8] bg-white shadow-2xl">
        {/* ─── Modal Header ─── */}
        <div className="flex items-center justify-between border-b border-[#EED9A8] bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-amber-50/80 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-soft">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--wc-text-primary)]">
                จัดการรายชื่อนักเรียน ปพ.5
              </h2>
              <p className="text-xs font-semibold text-[var(--wc-text-muted)]">
                ห้อง {classroomName || "ห้องเรียน"} · นักเรียนทั้งหมด {students.length} คน
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--wc-border)] p-2 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-secondary)] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ─── Navigation Tabs & Quick Actions ─── */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wc-border)] bg-[var(--wc-paper)] px-6 py-2.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("roster")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "roster"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)]"
              }`}
            >
              รายชื่อนักเรียน ({students.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("add")}
              className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "add"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)]"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>เพิ่มคนเดียว</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("import")}
              className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "import"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)]"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--wc-success)]" />
              <span>วางจาก Excel / ข้อความ</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetToStandardRoster}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EED9A8] bg-[var(--wc-warning-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--wc-warning)] shadow-2xs transition hover:bg-[var(--wc-warning-soft)]"
            title="รีเซ็ตกลับเป็นรายชื่อนักเรียนทางการมาตรฐาน 23 คน"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[var(--wc-warning)]" />
            <span>รีเซ็ตรายชื่อทางการ (23 คน)</span>
          </button>
        </div>

        {/* ─── Modal Body ─── */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: ROSTER LIST */}
          {activeTab === "roster" && (
            <div className="space-y-4">
              {/* Search Bar */}
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--wc-text-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ค้นหาชื่อ หรือเลขที่..."
                    className="w-full rounded-xl border border-[var(--wc-border)] bg-white pl-9 pr-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] placeholder-slate-400 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <span className="text-xs font-bold text-[var(--wc-text-muted)]">
                  แสดง {filteredStudents.length} จาก {students.length} คน
                </span>
              </div>

              {/* Students Table */}
              <div className="overflow-hidden rounded-2xl border border-[var(--wc-border)] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--wc-border)] bg-[var(--wc-paper)] text-[var(--wc-text-secondary)]">
                      <th className="w-16 px-3 py-2.5 text-center font-semibold">เลขที่</th>
                      <th className="w-16 px-3 py-2.5 text-center font-semibold">อวตาร</th>
                      <th className="px-4 py-2.5 font-semibold">ชื่อ - นามสกุล</th>
                      {STARS_ENABLED && <th className="w-24 px-3 py-2.5 text-center font-semibold">คะแนนสะสม</th>}
                      <th className="w-24 px-3 py-2.5 text-center font-semibold">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--wc-paper-grain)]">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={STARS_ENABLED ? 5 : 4} className="py-8 text-center text-[var(--wc-text-muted)] font-bold">
                          ไม่พบรายชื่อนักเรียน
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((st) => {
                        const isEditingThis = editingId === st.id;

                        if (isEditingThis) {
                          return (
                            <tr key={st.id} className="bg-[var(--wc-warning-soft)]">
                              <td className="px-3 py-2 text-center">
                                <input
                                  type="number"
                                  value={editNumber}
                                  onChange={(e) => setEditNumber(Number(e.target.value))}
                                  className="w-12 rounded-lg border border-[#EED9A8] bg-white px-1.5 py-1 text-center font-semibold text-[var(--wc-text-primary)] outline-none"
                                />
                              </td>
                              <td className="px-3 py-2 text-center">
                                <select
                                  value={editAvatar}
                                  onChange={(e) => setEditAvatar(e.target.value)}
                                  className="rounded-lg border border-[#EED9A8] bg-white p-1 text-xs"
                                >
                                  <option value="avatar-1">ช 1</option>
                                  <option value="avatar-2">ช 2</option>
                                  <option value="avatar-3">ช 3</option>
                                  <option value="avatar-4">ช 4</option>
                                  <option value="avatar-5">ญ 1</option>
                                  <option value="avatar-6">ญ 2</option>
                                  <option value="avatar-7">ญ 3</option>
                                  <option value="avatar-8">ญ 4</option>
                                </select>
                              </td>
                              <td className="px-4 py-2">
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="w-full rounded-lg border border-[#EED9A8] bg-white px-2.5 py-1 text-xs font-bold text-[var(--wc-text-primary)] outline-none focus:ring-2 focus:ring-amber-500/20"
                                  placeholder="ด.ช. ชื่อ นามสกุล"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleSaveEdit();
                                    if (e.key === "Escape") setEditingId(null);
                                  }}
                                />
                              </td>
                              {STARS_ENABLED && (
                              <td className="px-3 py-2 text-center font-bold text-[var(--wc-text-muted)]">
                                {st.points} ⭐
                              </td>
                              )}
                              <td className="px-3 py-2 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    className="rounded-lg bg-[var(--wc-success)] p-1.5 text-white hover:bg-[var(--wc-success)] transition"
                                    title="บันทึก"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="rounded-lg bg-[var(--wc-border)] p-1.5 text-[var(--wc-text-secondary)] hover:bg-slate-300 transition"
                                    title="ยกเลิก"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={st.id} className="hover:bg-[var(--wc-warning-soft)] transition">
                            <td className="px-3 py-2.5 text-center font-semibold text-[var(--wc-text-secondary)]">
                              {st.number}
                            </td>
                            <td className="px-3 py-2.5 flex justify-center">
                              <StudentAvatarBadge
                                avatar={st.avatar}
                                number={st.number}
                                name={st.name}
                                size="sm"
                              />
                            </td>
                            <td className="px-4 py-2.5 font-bold text-[var(--wc-text-primary)]">
                              {st.name}
                            </td>
                            {STARS_ENABLED && (
                            <td className="px-3 py-2.5 text-center font-bold text-[var(--wc-warning)]">
                              {st.points} ⭐
                            </td>
                            )}
                            <td className="px-3 py-2.5 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(st)}
                                  className="rounded-lg border border-[var(--wc-border)] p-1 text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)] transition"
                                  title="แก้ไขชื่อนักเรียน"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStudent(st.id, st.name)}
                                  className="rounded-lg border border-[#F3C9D0] p-1 text-[var(--wc-danger)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)] transition"
                                  title="ลบนักเรียน"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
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
          )}

          {/* TAB 2: ADD SINGLE STUDENT */}
          {activeTab === "add" && (
            <div className="max-w-md mx-auto space-y-4 py-2">
              <div className="rounded-2xl border border-[#EED9A8] bg-[var(--wc-warning-soft)] p-4 text-center">
                <UserCheck className="mx-auto h-8 w-8 text-[var(--wc-warning)] mb-2" />
                <h3 className="text-sm font-semibold text-[var(--wc-text-primary)]">เพิ่มนักเรียนเดี่ยวเข้าชั้นเรียน</h3>
                <p className="text-xs text-[var(--wc-text-muted)] font-medium">
                  จะได้รับเลขที่ลำดับถัดไป ({students.length + 1}) อัตโนมัติ
                </p>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[var(--wc-text-secondary)] mb-1">คำนำหน้า</label>
                    <select
                      value={addPrefix}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setAddPrefix(val);
                        if (val === "ด.ญ." || val === "น.ส.") {
                          setAddAvatar("avatar-5");
                        } else {
                          setAddAvatar("avatar-1");
                        }
                      }}
                      className="w-full rounded-xl border border-[var(--wc-border-hover)] bg-white px-3 py-2 text-xs font-bold text-[var(--wc-text-primary)]"
                    >
                      <option value="ด.ช.">ด.ช.</option>
                      <option value="ด.ญ.">ด.ญ.</option>
                      <option value="นาย">นาย</option>
                      <option value="น.ส.">น.ส.</option>
                    </select>
                  </div>

                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-[var(--wc-text-secondary)] mb-1">ชื่อจริง *</label>
                    <input
                      type="text"
                      value={addFirstName}
                      onChange={(e) => setAddFirstName(e.target.value)}
                      placeholder="เช่น กิตติศักดิ์"
                      className="w-full rounded-xl border border-[var(--wc-border-hover)] bg-white px-3 py-2 text-xs font-semibold text-[var(--wc-text-primary)] outline-none focus:border-amber-500"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--wc-text-secondary)] mb-1">นามสกุล</label>
                  <input
                    type="text"
                    value={addLastName}
                    onChange={(e) => setAddLastName(e.target.value)}
                    placeholder="เช่น เจริญดี"
                    className="w-full rounded-xl border border-[var(--wc-border-hover)] bg-white px-3 py-2 text-xs font-semibold text-[var(--wc-text-primary)] outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--wc-text-secondary)] mb-1">เลือกตัวละครอวตาร 3D</label>
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {[
                      { id: "avatar-1", label: "ช 1" },
                      { id: "avatar-2", label: "ช 2" },
                      { id: "avatar-3", label: "ช 3" },
                      { id: "avatar-4", label: "ช 4" },
                      { id: "avatar-5", label: "ญ 1" },
                      { id: "avatar-6", label: "ญ 2" },
                      { id: "avatar-7", label: "ญ 3" },
                      { id: "avatar-8", label: "ญ 4" },
                    ].map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setAddAvatar(av.id)}
                        className={`flex flex-col items-center gap-1 rounded-xl p-2 border transition ${
                          addAvatar === av.id
                            ? "border-amber-500 bg-[var(--wc-warning-soft)] ring-2 ring-amber-400/30"
                            : "border-[var(--wc-border)] bg-white hover:bg-[var(--wc-paper)]"
                        }`}
                      >
                        <StudentAvatarBadge avatar={av.id} size="md" />
                        <span className="text-[10px] font-bold text-[var(--wc-text-secondary)]">{av.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleAddSingleStudent}
                    disabled={!addFirstName.trim()}
                    className="w-full rounded-xl bg-amber-600 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:bg-amber-700 disabled:opacity-40"
                  >
                    + บันทึกเพิ่มนักเรียน
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BULK IMPORT */}
          {activeTab === "import" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#C9E3D3] bg-[var(--wc-success-soft)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--wc-success)] mb-1">
                  <Sparkles className="h-4 w-4 text-[var(--wc-success)]" />
                  <span>วางรายชื่อนักเรียนจาก Excel หรือข้อความได้ทันที</span>
                </div>
                <p className="text-xs text-[var(--wc-success)] leading-relaxed">
                  คัดลอกคอลัมน์ชื่อจาก Excel หรือพิมพ์รายชื่อ 1 บรรทัดต่อ 1 คน ระบบจะแยกเลขที่,
                  ตรวจจับคำนำหน้า (ด.ช. / ด.ญ.), และกำหนดอวตารให้อัตโนมัติ!
                </p>
              </div>

              {/* Textarea */}
              <div>
                <label className="block text-xs font-semibold text-[var(--wc-text-secondary)] mb-1.5">
                  กล่องข้อความรายชื่อนักเรียน (1 คนต่อบรรทัด):
                </label>
                <textarea
                  rows={7}
                  value={rawPastedText}
                  onChange={(e) => setRawPastedText(e.target.value)}
                  placeholder={`ตัวอย่าง:\n1. ด.ช. กิตติศักดิ์ เจริญดี\n2. ด.ช. ชัยวัฒน์ สุขสวัสดิ์\n3. ด.ญ. กัญญารัตน์ ศรีสมุทร\n4. ด.ญ. ฐิติมา พงษ์ไพศาล`}
                  className="w-full rounded-2xl border border-[var(--wc-border-hover)] p-3 text-xs font-mono text-[var(--wc-text-primary)] placeholder-slate-400 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </div>

              {/* Import Options */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--wc-paper)] p-3 rounded-xl border border-[var(--wc-border)]">
                <div className="flex items-center gap-4 text-xs font-bold text-[var(--wc-text-secondary)]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === "replace"}
                      onChange={() => setImportMode("replace")}
                      className="text-[var(--wc-success)] focus:ring-emerald-500"
                    />
                    <span>แทนที่รายชื่อเดิมทั้งหมด ({parsedBulkList.length} คน)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === "append"}
                      onChange={() => setImportMode("append")}
                      className="text-[var(--wc-success)] focus:ring-emerald-500"
                    />
                    <span>เพิ่มต่อท้าย ({students.length} + {parsedBulkList.length})</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleCommitBulkImport}
                  disabled={parsedBulkList.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--wc-success)] px-5 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-[var(--wc-success)] active:scale-95 disabled:opacity-40"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  <span>บันทึกนำเข้า {parsedBulkList.length} คน</span>
                </button>
              </div>

              {/* Parsed Preview Table */}
              {parsedBulkList.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--wc-text-secondary)]">
                    ตัวอย่างข้อมูลที่ตรวจพบ ({parsedBulkList.length} รายการ):
                  </p>
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--wc-border)] bg-white">
                    <table className="w-full text-xs">
                      <thead className="bg-[var(--wc-paper)] border-b text-[var(--wc-text-muted)] font-bold">
                        <tr>
                          <th className="px-3 py-1.5 text-center w-14">เลขที่</th>
                          <th className="px-3 py-1.5 text-center w-14">อวตาร</th>
                          <th className="px-4 py-1.5 text-left">ชื่อ - นามสกุลที่แยกได้</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--wc-paper-grain)]">
                        {parsedBulkList.slice(0, 10).map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-1.5 text-center font-bold text-[var(--wc-text-muted)]">
                              {p.number}
                            </td>
                            <td className="px-3 py-1.5 flex justify-center">
                              <StudentAvatarBadge
                                avatar={p.avatar}
                                number={p.number}
                                name={p.name}
                                size="sm"
                              />
                            </td>
                            <td className="px-4 py-1.5 font-bold text-[var(--wc-text-primary)]">{p.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parsedBulkList.length > 10 && (
                      <p className="py-2 text-center text-[11px] font-bold text-[var(--wc-text-muted)] bg-[var(--wc-paper)]">
                        และอีก {parsedBulkList.length - 10} รายการ...
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ─── Modal Footer ─── */}
        <div className="flex items-center justify-between border-t border-[var(--wc-border)] bg-[var(--wc-paper)] px-6 py-3 shrink-0">
          <p className="text-xs font-semibold text-[var(--wc-text-muted)]">
            การแก้ไขรายชื่อจะบันทึกและซิงก์ไปยังห้องเรียนและการตัดเกรด ปพ.5 ทันที
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--wc-border)] bg-white px-4 py-2 text-xs font-bold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
