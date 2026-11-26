"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Volume2,
  VolumeX,
  User,
  ArrowRight,
  School,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { studentSound } from "./student-sound";
import { StudentMascotModal } from "./StudentMascotModal";
import {
  StudentDressUpModal,
  getStudentAvatarDataUri,
} from "./StudentDressUpModal";
import type { StudentSession } from "./student.types";
import {
  getStoredDemoStudents,
  type DemoStudentItem,
} from "@/lib/demo-classroom-data";
import { launchConfetti } from "@/lib/confetti";
import { broadcastStudentAttendance } from "@/lib/classroom-broadcast";
import {
  verifyClassroomPin,
  verifyClassroomPinAsync,
  type VerifiedRoomResult,
} from "@/lib/classroom-pins";

interface StudentJoinScreenProps {
  initialPin?: string;
  initialName?: string;
  initialNumber?: number;
  onJoinSuccess: (session: StudentSession) => void;
}

export const StudentJoinScreen: React.FC<StudentJoinScreenProps> = ({
  initialPin = "",
  initialName = "",
  initialNumber,
  onJoinSuccess,
}) => {
  // 6-digit PIN state (supports 4 to 6 digits) - default to empty unless explicitly supplied via URL
  const cleanInitial = (initialPin || "").replace(/\D/g, "").slice(0, 6);
  const [pinDigits, setPinDigits] = useState<string[]>([
    cleanInitial[0] || "",
    cleanInitial[1] || "",
    cleanInitial[2] || "",
    cleanInitial[3] || "",
    cleanInitial[4] || "",
    cleanInitial[5] || "",
  ]);

  const pinRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // Active verified room state
  const [verifiedRoom, setVerifiedRoom] = useState<VerifiedRoomResult | null>(null);
  const [pinValidationError, setPinValidationError] = useState<string | null>(null);

  // Student info state
  const [studentName, setStudentName] = useState<string>(initialName || "");
  const [studentNumber, setStudentNumber] = useState<number | string>(
    initialNumber !== undefined ? initialNumber : ""
  );
  const [selectedAvatar, setSelectedAvatar] = useState<string>(
    "/mascots/clay-dino.jpg"
  );
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [isDressUpModalOpen, setIsDressUpModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [soundMuted, setSoundMuted] = useState(studentSound.isMuted());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Evaluate PIN validation dynamically whenever digits change
  const evaluatePin = useCallback((digits: string[]) => {
    const fullPin = digits.join("").trim();
    if (fullPin.length === 4 || fullPin.length === 6) {
      const localResult = verifyClassroomPin(fullPin);
      if (localResult.isValid) {
        setVerifiedRoom(localResult);
        setPinValidationError(null);
        setErrorMsg(null);
        studentSound.playTap();
      }

      // Cross-device server lookup for custom classrooms or shuffled 6-digit PINs
      verifyClassroomPinAsync(fullPin)
        .then((remoteResult) => {
          if (remoteResult.isValid) {
            setVerifiedRoom(remoteResult);
            setPinValidationError(null);
            setErrorMsg(null);
            if (!localResult.isValid) {
              studentSound.playTap();
            }
          } else if (!localResult.isValid) {
            setVerifiedRoom(null);
            setPinValidationError(
              `❌ รหัส PIN "${fullPin}" ไม่ถูกต้อง ไม่พบห้องเรียนนี้ (กรุณาดูรหัส PIN จากหน้าจอของคุณครู)`
            );
            studentSound.playWrong();
          }
        })
        .catch(() => {
          if (!localResult.isValid) {
            setVerifiedRoom(null);
            setPinValidationError(
              `❌ รหัส PIN "${fullPin}" ไม่ถูกต้อง ไม่พบห้องเรียนนี้ (กรุณาดูรหัส PIN จากหน้าจอของคุณครู)`
            );
            studentSound.playWrong();
          }
        });
    } else {
      setVerifiedRoom(null);
      setPinValidationError(null);
    }
  }, []);

  // Sync initial parameters on mount or when props change
  useEffect(() => {
    if (initialPin && initialPin.length >= 4) {
      const clean = initialPin.replace(/\D/g, "").slice(0, 6);
      const nextDigits = [
        clean[0] || "",
        clean[1] || "",
        clean[2] || "",
        clean[3] || "",
        clean[4] || "",
        clean[5] || "",
      ];
      setPinDigits(nextDigits);
      evaluatePin(nextDigits);
    }
    if (initialName) setStudentName(initialName);
    if (initialNumber !== undefined) setStudentNumber(initialNumber);
  }, [initialPin, initialName, initialNumber, evaluatePin]);

  // Students belonging to the verified room
  const availableRoomStudents = useMemo(() => {
    if (!verifiedRoom?.isValid || !verifiedRoom.classroom) return [];
    const allStudents = getStoredDemoStudents();
    const roomId = verifiedRoom.classroom.id;
    const roomName = verifiedRoom.classroom.roomName;

    const matched = allStudents.filter(
      (s) => s.classId === roomId || s.classId === roomName
    );

    return matched.length > 0 ? matched : allStudents.slice(0, 8);
  }, [verifiedRoom]);

  const handlePinChange = (index: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const newDigits = [...pinDigits];
    newDigits[index] = digit;
    setPinDigits(newDigits);
    setErrorMsg(null);

    if (digit && index < 5) {
      pinRefs[index + 1].current?.focus();
    }

    // Trigger evaluation on digits entered
    evaluatePin(newDigits);
  };

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !pinDigits[index] && index > 0) {
      pinRefs[index - 1].current?.focus();
    }
  };

  const handlePinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length > 0) {
      const newDigits = [...pinDigits];
      for (let i = 0; i < pasted.length; i++) {
        newDigits[i] = pasted[i];
      }
      setPinDigits(newDigits);
      setErrorMsg(null);
      const nextFocus = Math.min(pasted.length, 5);
      pinRefs[nextFocus].current?.focus();
      evaluatePin(newDigits);
    }
  };

  const toggleSound = () => {
    const newState = studentSound.toggleMuted();
    setSoundMuted(newState);
  };

  const handleQuickSelectStudent = (st: DemoStudentItem) => {
    studentSound.playTap();
    setStudentName(st.name);
    setStudentNumber(st.number);
    setErrorMsg(null);

    // Pick cute matching 3D avatar based on gender and number
    const isGirl = st.name.includes("ด.ญ.");
    if (isGirl) {
      const girlIndex = ((st.number - 1) % 12) + 1;
      setSelectedAvatar(`/students/primary-girl-${girlIndex}.png`);
    } else {
      const boyIndex = ((st.number - 1) % 12) + 1;
      setSelectedAvatar(`/students/primary-boy-${boyIndex}.png`);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const fullPin = pinDigits.join("").trim();
    if (fullPin.length !== 4 && fullPin.length !== 6) {
      setErrorMsg("กรุณากรอกรหัส PIN ให้ครบถ้วน");
      studentSound.playWrong();
      return;
    }

    // 🔒 STRICT PIN VALIDATION: Verify against real active rooms
    const verification = verifyClassroomPin(fullPin);
    if (!verification.isValid || !verification.classroom) {
      setVerifiedRoom(null);
      setPinValidationError(
        `❌ รหัส PIN "${fullPin}" ไม่ถูกต้อง ไม่พบห้องเรียนนี้ (กรุณาดูรหัส PIN จากหน้าจอของคุณครู)`
      );
      setErrorMsg(
        `❌ รหัสห้องเรียน "${fullPin}" ไม่ถูกต้อง กรุณากรอกรหัส PIN ที่ครูแสดงบนหน้าจอ`
      );
      studentSound.playWrong();
      return; // ⛔ STOP! STRICTLY DO NOT PERMIT ACCESS WITH WRONG PIN
    }

    const cleanName = studentName.trim().slice(0, 60);
    if (!cleanName) {
      setErrorMsg("กรุณากรอกชื่อหรือเลือกเลขที่นักเรียนเพื่อเข้าห้อง");
      studentSound.playWrong();
      return;
    }

    const safeNumber = Math.max(1, Math.min(999, Math.floor(Number(studentNumber)) || 1));

    setIsSubmitting(true);
    studentSound.playJoin();
    launchConfetti();

    // Broadcast real-time attendance check-in to teacher's live screen
    broadcastStudentAttendance({
      studentId: `student-${safeNumber}`,
      studentName: cleanName,
      studentNumber: safeNumber,
      status: "present",
      checkInTime: new Date().toLocaleTimeString("th-TH", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      timestamp: Date.now(),
    });

    // Create session bound to the verified room
    const session: StudentSession = {
      roomId: verification.classroom.id,
      roomPin: verification.pin,
      roomName: verification.roomName,
      subjectName: verification.subjectName,
      teacherName: verification.teacherName || "คุณครูผู้สอน",
      studentId: `student-${safeNumber}-${Date.now()}`,
      studentNumber: safeNumber,
      studentName: cleanName,
      studentAvatar: selectedAvatar,
      stars: 15,
      stampsCollected: 12,
      streakCount: 3,
      joinedAt: new Date().toISOString(),
    };

    setTimeout(() => {
      onJoinSuccess(session);
    }, 600);
  };

  const isPinComplete =
    pinDigits.slice(0, 4).every((d) => d !== "") &&
    (pinDigits[4] === "" || pinDigits[5] !== "");

  return (
    <div className="min-h-screen w-full bg-[#FAF6EE] flex flex-col justify-between relative overflow-x-hidden selection:bg-amber-200 selection:text-amber-900">
      {/* Warm Ambient Clay Gradient Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-24 -left-20 w-80 h-80 rounded-full bg-amber-200/40 blur-3xl" />
        <div className="absolute top-1/3 -right-20 w-72 h-72 rounded-full bg-rose-200/30 blur-3xl" />
        <div className="absolute -bottom-20 left-1/3 w-96 h-96 rounded-full bg-emerald-200/25 blur-3xl" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-md mx-auto px-4 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-2xl bg-white border-2 border-amber-300 shadow-sm flex items-center justify-center overflow-hidden">
            <Image
              src="/icons/3d-clay/lion-trans.png"
              alt="Class+ Student"
              width={34}
              height={34}
              className="object-contain"
              unoptimized
            />
          </div>
          <div>
            <h1 className="text-base font-black text-amber-950 flex items-center gap-1.5 leading-tight">
              <span>Class+</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black">
                STUDENT
              </span>
            </h1>
            <p className="text-[11px] font-semibold text-amber-800/80">
              พอร์ทัลนักเรียนออนไลน์
            </p>
          </div>
        </div>

        {/* Sound Toggle Button */}
        <button
          type="button"
          onClick={toggleSound}
          className="touch-hit w-12 h-12 rounded-2xl bg-white/90 hover:bg-white active:scale-95 border-2 border-amber-200 shadow-sm flex items-center justify-center text-amber-800 transition-all cursor-pointer"
          aria-label={soundMuted ? "เปิดเสียง" : "ปิดเสียง"}
          title={soundMuted ? "เปิดเสียง" : "ปิดเสียง"}
        >
          {soundMuted ? (
            <VolumeX className="w-5 h-5 text-slate-400" />
          ) : (
            <Volume2 className="w-5 h-5 text-amber-600" />
          )}
        </button>
      </header>

      {/* Main Join Container */}
      <main className="relative z-10 w-full max-w-md mx-auto px-4 py-2 flex-1 flex flex-col justify-center">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="bg-white/95 rounded-3xl border-2 border-amber-300/80 shadow-[0_12px_32px_-8px_rgba(251,191,36,0.2),0_4px_12px_rgba(0,0,0,0.04)] p-5 sm:p-6 backdrop-blur-xs"
        >
          {/* Welcome Badge */}
          <div className="text-center mb-4">
            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100/90 border border-amber-300/70 text-amber-900 text-xs font-black mb-1.5 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin" />
              <span>เข้าร่วมชั้นเรียนแบบโต้ตอบ</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-amber-950">
              เข้าห้องเรียนด้วยรหัส PIN
            </h2>
            <p className="text-xs text-amber-800/80 mt-0.5">
              กรอกรหัส 4 หลักที่แสดงบนหน้าจอของคุณครู
            </p>
          </div>

          <form onSubmit={handleJoinSubmit} className="space-y-4">
            {/* Room PIN (4 to 6 Digits) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-black text-amber-950 flex items-center gap-1">
                  <span>🔑 รหัสห้องเรียน (PIN)</span>
                </label>
                {verifiedRoom?.isValid && (
                  <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>รหัสถูกต้อง</span>
                  </span>
                )}
              </div>

              {/* PIN Inputs with State Highlights */}
              <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                {pinDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={pinRefs[idx]}
                    data-pin-idx={idx}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handlePinChange(idx, e.target.value)}
                    onKeyDown={(e) => handlePinKeyDown(idx, e)}
                    onPaste={handlePinPaste}
                    aria-label={`PIN หลักที่ ${idx + 1}`}
                    placeholder="•"
                    className={`w-full aspect-square text-center text-2xl sm:text-3xl font-black rounded-2xl shadow-inner outline-none transition-all duration-150 ${
                      verifiedRoom?.isValid
                        ? "bg-emerald-50 border-2 border-emerald-400 text-emerald-950 ring-2 ring-emerald-200"
                        : pinValidationError
                        ? "bg-rose-50 border-2 border-rose-400 text-rose-950 ring-2 ring-rose-200 animate-shake"
                        : "bg-amber-50/80 border-2 border-amber-300 focus:border-amber-500 focus:bg-amber-100/70 text-amber-950"
                    }`}
                  />
                ))}
              </div>

              {/* Dynamic PIN Validation Alert Banner */}
              <AnimatePresence mode="wait">
                {verifiedRoom?.isValid ? (
                  <motion.div
                    key="verified-room-banner"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-2.5 p-2.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between shadow-2xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-xl bg-emerald-200 text-emerald-800 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-black text-emerald-950">
                          ห้อง {verifiedRoom.roomName} · {verifiedRoom.subjectName}
                        </p>
                        <p className="text-[10px] text-emerald-700">
                          {verifiedRoom.teacherName}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-black bg-emerald-200/80 text-emerald-950 px-2.5 py-1 rounded-xl shrink-0">
                      PIN: {verifiedRoom.pin}
                    </span>
                  </motion.div>
                ) : pinValidationError ? (
                  <motion.div
                    key="invalid-pin-banner"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-2.5 p-2.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center gap-2 shadow-2xs"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{pinValidationError}</span>
                  </motion.div>
                ) : (
                  <p className="text-[11px] text-amber-800/70 mt-1.5 flex items-center gap-1 font-medium">
                    <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>กรอกรหัส 4 หลักที่แสดงบนหน้าจอกระดานของคุณครูเพื่อเข้าห้อง</span>
                  </p>
                )}
              </AnimatePresence>
            </div>

            {/* Student Avatar & Identification Card */}
            <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex items-center gap-3">
              {/* Selected 3D Mascot Preview & Dress Up Button */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    studentSound.playTap();
                    setIsAvatarPickerOpen(true);
                  }}
                  className="group relative w-18 h-18 rounded-2xl bg-white border-2 border-amber-300 shadow-sm flex flex-col items-center justify-center p-1 hover:border-amber-500 hover:scale-102 transition-all cursor-pointer"
                  title="แตะเพื่อเปลี่ยนตัวละคร 3D"
                >
                  <div className="relative w-14 h-14 flex items-center justify-center overflow-hidden rounded-xl">
                    <img
                      src={selectedAvatar}
                      alt="Selected student avatar"
                      className="w-full h-full object-contain drop-shadow-md group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <span className="absolute -bottom-1 text-[8px] font-black bg-amber-500 text-white px-1.5 py-0.2 rounded-full shadow-xs">
                    มาสคอต ✏️
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    studentSound.playTap();
                    setIsDressUpModalOpen(true);
                  }}
                  className="touch-hit inline-flex min-h-[36px] items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-[10px] font-black shadow-xs transition active:scale-95 cursor-pointer"
                  title="เปิดห้องแต่งตัว 3D ลายเส้นสีเทียน"
                >
                  <span>🎨 แต่งตัว 3D</span>
                </button>
              </div>

              {/* Student Name / Number Input */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900 mb-1">
                  <User className="w-3.5 h-3.5" />
                  <span>ชื่อหรือเลขที่นักเรียน</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={studentNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStudentNumber(val === "" ? "" : Number(val));
                    }}
                    placeholder="เลขที่"
                    aria-label="เลขที่นักเรียน"
                    className="w-16 px-2 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-black text-center outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="ชื่อ-นามสกุล หรือชื่อเล่น"
                    aria-label="ชื่อนักเรียน"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold outline-none focus:border-amber-500"
                  />
                </div>
                <p className="text-[10px] text-amber-800/80 mt-1">
                  แตะที่ตัวการ์ตูนเพื่อเลือกมาสคอต 3D สไตล์ที่คุณชอบ
                </p>
              </div>
            </div>

            {/* Quick Select Student Chips (Only shown when a valid room is resolved) */}
            {verifiedRoom?.isValid && availableRoomStudents.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <p className="text-[11px] font-bold text-amber-900 mb-1.5 flex items-center gap-1">
                  <span>⚡ เลือกด่วนจากรายชื่อห้อง {verifiedRoom.roomName}:</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availableRoomStudents.slice(0, 6).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleQuickSelectStudent(st)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1 ${
                        studentNumber === st.number
                          ? "bg-amber-400 border-amber-500 text-amber-950 ring-2 ring-amber-300/50 scale-102"
                          : "bg-white hover:bg-amber-100/90 active:scale-95 border-amber-200 text-amber-950"
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-amber-400 text-amber-950 text-[9px] flex items-center justify-center font-black">
                        {st.number}
                      </span>
                      <span>{st.name.split(" ")[1] || st.name}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Error Message */}
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold text-center"
              >
                ⚠️ {errorMsg}
              </motion.div>
            )}

            {/* Tactile 3D Join Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3.5 px-4 rounded-2xl text-white font-black text-base shadow-[0_6px_0_0_#b45309,0_10px_20px_rgba(245,158,11,0.35)] border-b-4 border-amber-700 transition-all duration-100 cursor-pointer flex items-center justify-center gap-2 group ${
                isPinComplete && !verifiedRoom?.isValid
                  ? "bg-gradient-to-b from-amber-400 to-amber-500 opacity-90 cursor-pointer"
                  : "bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 active:translate-y-1"
              }`}
            >
              {isSubmitting ? (
                <span>กำลังเชื่อมต่อห้องเรียน... ⏳</span>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-amber-100 group-hover:rotate-12 transition-transform" />
                  <span>เข้าสู่ห้องเรียน (Join Class)</span>
                  <ArrowRight className="w-5 h-5 ml-1 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          {/* Quick Info Footer */}
          <div className="mt-4 pt-3 border-t border-amber-200/60 flex items-center justify-between text-[11px] text-amber-800/80 font-medium">
            <span className="flex items-center gap-1">
              <School className="w-3.5 h-3.5 text-amber-600" />
              <span>ห้องเรียนแบบเรียลไทม์</span>
            </span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>รองรับมือถือและแท็บเล็ต 100%</span>
            </span>
          </div>
        </motion.div>
      </main>

      {/* Bottom Mascot Cheering Line */}
      <footer className="relative z-10 w-full max-w-md mx-auto px-4 py-3 text-center">
        <p className="text-[11px] font-bold text-amber-900/70">
          Class+ • Smart Classroom for Every Student
        </p>
      </footer>

      {/* 3D Clay Mascot & Avatar Picker Modal */}
      <StudentMascotModal
        isOpen={isAvatarPickerOpen}
        onClose={() => setIsAvatarPickerOpen(false)}
        currentAvatar={selectedAvatar}
        onSelectMascot={(src) => setSelectedAvatar(src)}
      />

      {/* 3D Crayon Student Avatar & Dress-Up Studio Modal */}
      <StudentDressUpModal
        isOpen={isDressUpModalOpen}
        onClose={() => setIsDressUpModalOpen(false)}
        studentName={studentName || "นักเรียน"}
        onSave={(customization, newName) => {
          const dataUri = getStudentAvatarDataUri(customization);
          setSelectedAvatar(dataUri);
          if (newName && !studentName) {
            setStudentName(newName);
          }
        }}
      />
    </div>
  );
};
