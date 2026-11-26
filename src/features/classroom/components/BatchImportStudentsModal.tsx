"use client";

import React, { useState } from "react";
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertCircle, Sparkles, ArrowRight } from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import type { Student } from "../types";

interface BatchImportStudentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (newStudents: Array<{ name: string; number: number; code?: string; avatar: string; gender?: "male" | "female" }>) => void;
  existingCount: number;
  roomName: string;
}

export interface ParsedImportStudent {
  number: number;
  code: string;
  fullName: string;
  gender: "male" | "female";
  avatar: string;
}

const MALE_AVATARS = ["kid", "hero", "ninja", "astro", "dino"];
const FEMALE_AVATARS = ["himawari", "cat", "fairy", "star", "bunny"];

export function parseThaiRosterText(rawText: string, startNumber = 1): ParsedImportStudent[] {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: ParsedImportStudent[] = [];
  let currentNum = startNumber;

  for (const line of lines) {
    // Skip headers
    if (line.includes("เลขที่") && line.includes("ชื่อ")) continue;
    if (line.includes("รหัสประจำตัว") && line.includes("นามสกุล")) continue;

    // Split by tab, comma, or multiple spaces
    const parts = line.split(/[\t,;]+|\s{2,}/).map((p) => p.trim()).filter(Boolean);

    let parsedNumber = currentNum;
    let parsedCode = "";
    let parsedName = "";

    if (parts.length >= 3) {
      // Form: Number, Code, Name
      const maybeNum = parseInt(parts[0], 10);
      if (!isNaN(maybeNum) && maybeNum > 0 && maybeNum < 200) {
        parsedNumber = maybeNum;
        parsedCode = parts[1];
        parsedName = parts.slice(2).join(" ");
      } else {
        parsedCode = parts[0];
        parsedName = parts.slice(1).join(" ");
      }
    } else if (parts.length === 2) {
      const maybeNum = parseInt(parts[0], 10);
      if (!isNaN(maybeNum) && maybeNum > 0 && maybeNum < 200) {
        parsedNumber = maybeNum;
        parsedName = parts[1];
      } else {
        parsedCode = parts[0];
        parsedName = parts[1];
      }
    } else {
      // Just full line name
      parsedName = line;
    }

    if (!parsedName) continue;

    // Detect gender and honorific
    let gender: "male" | "female" = "male";
    if (parsedName.startsWith("ด.ญ.") || parsedName.startsWith("เด็กหญิง") || parsedName.startsWith("น.ส.") || parsedName.startsWith("นางสาว")) {
      gender = "female";
    } else if (parsedName.startsWith("ด.ช.") || parsedName.startsWith("เด็กชาย") || parsedName.startsWith("นาย")) {
      gender = "male";
    } else {
      // Fallback: alternate for fun
      gender = parsedNumber % 2 === 0 ? "female" : "male";
    }

    const avatarPool = gender === "female" ? FEMALE_AVATARS : MALE_AVATARS;
    const avatar = avatarPool[(parsedNumber - 1) % avatarPool.length];

    results.push({
      number: parsedNumber,
      code: parsedCode || `STU-${String(parsedNumber).padStart(2, "0")}`,
      fullName: parsedName,
      gender,
      avatar,
    });

    currentNum = parsedNumber + 1;
  }

  return results;
}

export function BatchImportStudentsModal({
  isOpen,
  onClose,
  onImport,
  existingCount,
  roomName,
}: BatchImportStudentsModalProps) {
  const [rawText, setRawText] = useState("");
  const [parsedList, setParsedList] = useState<ParsedImportStudent[]>([]);
  const [hasPreviewed, setHasPreviewed] = useState(false);

  if (!isOpen) return null;

  const handleParse = () => {
    sound.playPop();
    const students = parseThaiRosterText(rawText, existingCount + 1);
    setParsedList(students);
    setHasPreviewed(true);
  };

  const handleApplyImport = () => {
    if (parsedList.length === 0) return;
    sound.playWin();
    launchConfetti();
    onImport(
      parsedList.map((s) => ({
        name: s.fullName,
        number: s.number,
        code: s.code,
        avatar: s.avatar,
        gender: s.gender,
      }))
    );
    onClose();
  };

  const handleSamplePasted = () => {
    const sample = [
      "1\t10241\tด.ช. ภัทรดนัย บุญมี",
      "2\t10242\tด.ช. กฤษณะ รัตนพาณิชย์",
      "3\t10243\tด.ญ. ชัญญา ชูศักดิ์",
      "4\t10244\tด.ญ. ณัชชา สว่างวงศ์",
      "5\t10245\tด.ช. ธนกร พงษ์สถิตย์",
    ].join("\n");
    setRawText(sample);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 sm:p-8 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                นำเข้ารายชื่อนักเรียน สพฐ. (SGS / DMC / Excel)
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                ห้อง {roomName} · คัดลอกและวางจากตาราง Excel หรือไฟล์ส่งออกของกระทรวงฯ ได้ทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black text-slate-800">
                วางข้อมูลนักเรียน (Copy & Paste จาก Excel)
              </label>
              <button
                type="button"
                onClick={handleSamplePasted}
                className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                ลองใส่ตัวอย่างข้อมูล
              </button>
            </div>

            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setHasPreviewed(false);
              }}
              placeholder={`ตัวอย่าง (วางจาก Excel ได้เลย):\n1\t10241\tด.ช. ภัทรดนัย บุญมี\n2\t10242\tด.ญ. ชัญญา ชูศักดิ์\nหรือใส่แค่ชื่อทีละบรรทัด`}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs font-mono font-medium text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              💡 ระบบตัดคำนำหน้า (ด.ช. / ด.ญ. / นาย / น.ส.) และแยกเพศเพื่อกำหนดอวาตาร์ให้อัตโนมัติ
            </p>
          </div>

          {!hasPreviewed && rawText.trim() && (
            <button
              type="button"
              onClick={handleParse}
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>ตรวจสอบข้อมูลและจัดทำพรีวิว</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {/* Preview Table */}
          {hasPreviewed && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>ตรวจพบข้อมูลนักเรียน {parsedList.length} คน พร้อมนำเข้า</span>
                </span>
                <button
                  type="button"
                  onClick={() => setHasPreviewed(false)}
                  className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
                >
                  แก้ไขข้อความ
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/50">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-black border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-center">เลขที่</th>
                      <th className="py-2 px-3">รหัส</th>
                      <th className="py-2 px-3">ชื่อ - นามสกุล</th>
                      <th className="py-2 px-3 text-center">เพศ</th>
                      <th className="py-2 px-3 text-center">อวาตาร์</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold text-slate-800">
                    {parsedList.map((st) => (
                      <tr key={st.number} className="hover:bg-white transition">
                        <td className="py-2 px-3 text-center font-bold text-slate-600">{st.number}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{st.code}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{st.fullName}</td>
                        <td className="py-2 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${st.gender === "female" ? "bg-pink-100 text-pink-800" : "bg-blue-100 text-blue-800"}`}>
                            {st.gender === "female" ? "หญิง" : "ชาย"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-[10px] text-slate-500">{st.avatar}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-600"
                >
                  ยกเลิก
                </button>

                <button
                  type="button"
                  onClick={handleApplyImport}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>นำเข้า {parsedList.length} คนเข้าห้องทันที</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
