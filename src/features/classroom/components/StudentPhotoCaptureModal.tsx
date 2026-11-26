"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Camera,
  X,
  Upload,
  RefreshCw,
  Check,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Users,
  AlertCircle,
  FlipHorizontal,
  Timer,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import type { Student } from "../types";
import { getStudent3DModel } from "@/lib/student-3d-models";

interface StudentPhotoCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  initialStudentId?: string;
  onSavePhoto: (studentId: string, photoDataUrl: string | null) => void;
}

export function StudentPhotoCaptureModal({
  isOpen,
  onClose,
  students,
  initialStudentId,
  onSavePhoto,
}: StudentPhotoCaptureModalProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || students[0]?.id || ""
  );

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [useCountdown, setUseCountdown] = useState<boolean>(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync selected student when initialStudentId changes
  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
    } else if (students.length > 0 && !selectedStudentId) {
      setSelectedStudentId(students[0].id);
    }
  }, [initialStudentId, students]);

  // Current selected student
  const currentStudent = students.find((s) => s.id === selectedStudentId) || students[0];
  const currentStudentIndex = students.findIndex((s) => s.id === selectedStudentId);

  // Stop camera stream safely
  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  // Start camera stream
  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode,
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      mediaStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          void videoRef.current?.play();
        };
      }
      setIsCameraActive(true);
    } catch (err: unknown) {
      console.error("Camera access error:", err);
      setCameraError(
        "ไม่สามารถเข้าถึงกล้องได้ กรุณาตรวจสอบการอนุญาตใช้งานกล้องในเบราว์เซอร์ หรือเลือกอัปโหลดรูปภาพแทน"
      );
      setIsCameraActive(false);
    }
  }, [facingMode, stopCamera]);

  // Handle open/close lifecycle
  useEffect(() => {
    if (isOpen) {
      setCapturedPhoto(null);
      void startCamera();
    } else {
      stopCamera();
      setCapturedPhoto(null);
      setCountdown(null);
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  // Switch camera front/back
  const toggleFacingMode = () => {
    sound.playPop();
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  // Perform actual photo snapping from video feed
  const snapNow = () => {
    if (!videoRef.current) return;

    // Camera flash effect
    setIsFlashing(true);
    sound.playPop();
    setTimeout(() => setIsFlashing(false), 250);

    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
    canvas.width = 400;
    canvas.height = 400;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Crop center square
    const startX = ((video.videoWidth || size) - size) / 2;
    const startY = ((video.videoHeight || size) - size) / 2;

    // Flip horizontal if user facing camera for natural mirror view
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, startX, startY, size, size, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setCapturedPhoto(dataUrl);
    sound.playStarChime();
  };

  // Capture with optional 3-second countdown
  const handleCaptureTrigger = () => {
    if (useCountdown) {
      setCountdown(3);
      sound.playPop();
      const interval = setInterval(() => {
        setCountdown((prev) => {
          if (prev === null || prev <= 1) {
            clearInterval(interval);
            setCountdown(null);
            snapNow();
            return null;
          }
          sound.playPop();
          return prev - 1;
        });
      }, 1000);
    } else {
      snapNow();
    }
  };

  // Handle file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Crop square center
        const minDim = Math.min(img.width, img.height);
        const startX = (img.width - minDim) / 2;
        const startY = (img.height - minDim) / 2;

        ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, 400, 400);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        setCapturedPhoto(dataUrl);
        sound.playPop();
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Save photo and optionally advance to next student
  const handleSaveAndAdvance = (advance = true) => {
    if (!currentStudent || !capturedPhoto) return;

    onSavePhoto(currentStudent.id, capturedPhoto);
    sound.playWin();
    launchConfetti();

    setCapturedPhoto(null);

    // If batch mode and there is a next student, auto-advance
    if (advance && currentStudentIndex < students.length - 1) {
      setSelectedStudentId(students[currentStudentIndex + 1].id);
    }
  };

  // Remove photo (reset to 3D avatar)
  const handleRemovePhoto = () => {
    if (!currentStudent) return;
    if (window.confirm(`ต้องการลบรูปถ่ายของ ${currentStudent.name} และกลับไปใช้รูปตัวการ์ตูน 3D หรือไม่?`)) {
      onSavePhoto(currentStudent.id, null);
      setCapturedPhoto(null);
      sound.playPop();
    }
  };

  if (!isOpen) return null;

  const photoCount = students.filter((s) => Boolean(s.photo)).length;
  const currentModel = currentStudent
    ? getStudent3DModel({
        id: currentStudent.id,
        name: currentStudent.name,
        number: currentStudent.number,
        avatar: currentStudent.avatar,
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative flex flex-col w-full max-w-2xl max-h-[92vh] rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
      >
        {/* Flash animation layer */}
        {isFlashing && (
          <div className="pointer-events-none absolute inset-0 z-50 bg-white transition-opacity duration-200" />
        )}

        {/* ─── Modal Header ─── */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-amber-50/80 via-white to-amber-50/40 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-amber-500 text-white shadow-xs text-lg">
              📸
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                สตูดิโอถ่ายรูปนักเรียน (Student Photo Studio)
              </h2>
              <p className="text-[11px] font-bold text-slate-500">
                ถ่ายรูปใบหน้านักเรียนจริง ช่วยให้คุณครูจำหน้าได้แม่นยำ • บันทึกแล้ว {photoCount}/
                {students.length} คน
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ─── Student Selector Strip (Batch Navigation) ─── */}
        <div className="border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
          <div className="flex items-center justify-between text-xs font-black text-slate-600 mb-1.5">
            <span>เลือกลำดับนักเรียน:</span>
            <span className="text-[11px] font-bold text-slate-500">
              เลขที่ {currentStudent?.number} จาก {students.length} คน
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
            {students.map((st) => {
              const isSelected = st.id === selectedStudentId;
              const hasPhoto = Boolean(st.photo);

              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setSelectedStudentId(st.id);
                    setCapturedPhoto(null);
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-black transition active:scale-95 ${
                    isSelected
                      ? "bg-amber-500 text-white shadow-xs ring-2 ring-amber-300"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span className="text-[11px]">#{st.number}</span>
                  <span className="max-w-[80px] truncate">{st.name.split(" ")[0]}</span>
                  {hasPhoto ? (
                    <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500 text-white text-[8px]">
                      ✓
                    </span>
                  ) : (
                    <span className="text-[9px] text-slate-400">📷</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── Current Student Spotlight Bar ─── */}
        <div className="flex items-center justify-between px-5 py-2.5 bg-amber-50/40 border-b border-amber-100/60">
          <div className="flex items-center gap-2.5">
            <span className="rounded-xl bg-slate-900 px-2 py-0.5 text-xs font-black text-white shadow-2xs">
              เลขที่ {currentStudent?.number}
            </span>
            <span className="text-sm font-black text-slate-900">{currentStudent?.name}</span>
            {currentStudent?.photo && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800 border border-emerald-200">
                ✓ มีรูปถ่ายแล้ว
              </span>
            )}
          </div>

          {/* Prev / Next Shortcuts */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentStudentIndex <= 0}
              onClick={() => {
                sound.playPop();
                setSelectedStudentId(students[currentStudentIndex - 1].id);
                setCapturedPhoto(null);
              }}
              className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-30 hover:bg-slate-50 transition"
              title="คนก่อนหน้า"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={currentStudentIndex >= students.length - 1}
              onClick={() => {
                sound.playPop();
                setSelectedStudentId(students[currentStudentIndex + 1].id);
                setCapturedPhoto(null);
              }}
              className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-30 hover:bg-slate-50 transition"
              title="คนถัดไป"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ─── Modal Main Body (Camera / Snapshot Preview) ─── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col items-center justify-center">
          {capturedPhoto ? (
            /* ── Preview Mode after snap or upload ── */
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="relative h-64 w-64 sm:h-72 sm:w-72 rounded-3xl overflow-hidden border-4 border-amber-400 shadow-xl bg-slate-100">
                <img
                  src={capturedPhoto}
                  alt="Student preview"
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-2.5 left-2.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-black text-white backdrop-blur-xs">
                  #{currentStudent?.number} {currentStudent?.name.split(" ")[0]}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCapturedPhoto(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-black text-slate-700 hover:bg-slate-100 transition active:scale-95 shadow-2xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>ถ่ายใหม่</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveAndAdvance(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-black text-amber-800 hover:bg-amber-100 transition active:scale-95 shadow-2xs"
                >
                  <Check className="h-3.5 w-3.5 text-amber-700" />
                  <span>บันทึกรูปนี้</span>
                </button>

                {currentStudentIndex < students.length - 1 && (
                  <button
                    type="button"
                    onClick={() => handleSaveAndAdvance(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-black text-white hover:bg-emerald-700 transition active:scale-95 shadow-sm"
                  >
                    <span>✓ บันทึก & ไปคนถัดไป</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* ── Camera Viewfinder Mode ── */
            <div className="flex flex-col items-center gap-3 w-full">
              {cameraError ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 p-6 text-center max-w-md">
                  <AlertCircle className="h-10 w-10 text-rose-500 mb-2" />
                  <p className="text-xs font-bold text-rose-800 mb-3">{cameraError}</p>
                  <button
                    type="button"
                    onClick={startCamera}
                    className="rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-black text-white hover:bg-rose-700 transition"
                  >
                    ลองเชื่อมต่อกล้องใหม่
                  </button>
                </div>
              ) : (
                <div className="relative h-64 w-64 sm:h-72 sm:w-72 rounded-3xl overflow-hidden border-4 border-slate-800 bg-slate-950 shadow-xl">
                  {/* Camera Video Stream */}
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${
                      facingMode === "user" ? "scale-x-[-1]" : ""
                    }`}
                  />

                  {/* Oval Face Guide Overlay */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-44 w-36 sm:h-48 sm:w-40 rounded-[50%] border-2 border-dashed border-amber-300/80 shadow-[0_0_20px_rgba(245,158,11,0.2)] flex items-center justify-center">
                      <span className="text-[10px] font-black text-amber-200/90 bg-slate-900/60 px-2 py-0.5 rounded-full backdrop-blur-xs">
                        จัดใบหน้าให้อยู่ตรงนี้
                      </span>
                    </div>
                  </div>

                  {/* Countdown Big Display */}
                  {countdown !== null && (
                    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/40 backdrop-blur-2xs">
                      <motion.span
                        key={countdown}
                        initial={{ scale: 1.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.5, opacity: 0 }}
                        className="text-6xl font-black text-amber-400 drop-shadow-lg"
                      >
                        {countdown}
                      </motion.span>
                    </div>
                  )}

                  {/* Top Bar on Viewfinder: Student Info Badge */}
                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between z-20 pointer-events-none">
                    <span className="rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-black text-white backdrop-blur-xs">
                      #{currentStudent?.number} {currentStudent?.name}
                    </span>
                    <span className="grid h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>
                </div>
              )}

              {/* Viewfinder Toolbar Controls */}
              <div className="flex items-center gap-3 mt-1">
                {/* Flip camera */}
                <button
                  type="button"
                  onClick={toggleFacingMode}
                  className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition shadow-2xs active:scale-95"
                  title="สลับกล้องหน้า / กล้องหลัง"
                >
                  <FlipHorizontal className="h-4 w-4" />
                </button>

                {/* Main Shutter Button */}
                <button
                  type="button"
                  onClick={handleCaptureTrigger}
                  disabled={!isCameraActive}
                  className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-amber-500 to-amber-400 text-white shadow-lg transition active:scale-90 disabled:opacity-40"
                  title="กดเพื่อถ่ายรูป"
                >
                  <div className="h-11 w-11 rounded-full border-2 border-white group-hover:scale-95 transition flex items-center justify-center">
                    <Camera className="h-5 w-5" />
                  </div>
                </button>

                {/* 3s Countdown Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setUseCountdown(!useCountdown);
                  }}
                  className={`grid h-10 w-10 place-items-center rounded-2xl border transition shadow-2xs active:scale-95 ${
                    useCountdown
                      ? "border-amber-400 bg-amber-50 text-amber-800 font-black"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                  title={useCountdown ? "ปิดการนับถอยหลัง" : "เปิดนับถอยหลัง 3 วินาที"}
                >
                  <Timer className="h-4 w-4" />
                </button>
              </div>

              {/* Or Upload Image from Device */}
              <div className="flex items-center gap-2 mt-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition active:scale-95"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500" />
                  <span>เลือกรูปจากอุปกรณ์ (Upload)</span>
                </button>

                {currentStudent?.photo && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-black text-rose-700 hover:bg-rose-100 transition active:scale-95"
                    title="ลบรูปถ่าย คืนค่าเป็นตัวการ์ตูน 3D"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>ลบรูป</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ─── Modal Footer ─── */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2">
            {currentStudent?.photo ? (
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <img
                  src={currentStudent.photo}
                  alt={currentStudent.name}
                  className="h-7 w-7 rounded-full object-cover border border-emerald-300"
                />
                <span>รูปปัจจุบันของนักเรียน</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                {currentModel && (
                  <img
                    src={currentModel.src}
                    alt={currentStudent?.name}
                    className="h-7 w-7 object-contain"
                  />
                )}
                <span>ใช้ตัวการ์ตูน 3D เริ่มต้น</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 text-xs font-black text-white transition active:scale-95 shadow-2xs"
          >
            เสร็จสิ้น (ปิด)
          </button>
        </div>
      </motion.div>
    </div>
  );
}
