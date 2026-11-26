"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  QrCode,
  Camera,
  Printer,
  CheckCircle2,
  X,
  Volume2,
  Sparkles,
  UserCheck,
  Clock,
  FileText,
  XCircle,
  Smartphone,
  ExternalLink,
  SwitchCamera,
  Check,
  Maximize2,
  Minimize2,
  Copy,
  Radio,
  Users,
  Shuffle,
} from "lucide-react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import type { Student, AttendanceStatus } from "../types";
import { useTeacherProfile, getTeacherStickerByGender } from "@/lib/teacher-profile";
import { sound } from "@/lib/sound";
import { getStudentAvatarUrl } from "@/lib/student-3d-models";
import {
  broadcastClassroomState,
  subscribeToStudentAttendance,
} from "@/lib/classroom-broadcast";
import { ClassPlusLogoMark } from "@/components/brand/ClassPlusLogo";

export interface QrAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  roomName: string;
  subjectName: string;
  onScanStudent: (
    studentId: string,
    status: Exclude<AttendanceStatus, null>
  ) => void;
  initialTab?: "scanner" | "join_qr" | "print_cards";
  roomPin?: string;
  classId?: string;
  onShufflePin?: () => void;
}

// 📌 คอมโพเนนต์แสดง QR Code เวกเตอร์ SVG มาตรฐานสากล (Scannable 100%)
function RealStudentQrSvg({
  code,
  size = 76,
  margin = 1,
}: {
  code: string;
  size?: number;
  margin?: number;
}) {
  const [svgStr, setSvgStr] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    QRCode.toString(
      code,
      { type: "svg", margin, width: size, errorCorrectionLevel: "H" },
      (err, str) => {
        if (!err && str && isMounted) {
          setSvgStr(str);
        }
      }
    );
    return () => {
      isMounted = false;
    };
  }, [code, size, margin]);

  if (!svgStr) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-slate-100 border border-slate-200 animate-pulse shrink-0"
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-2xl bg-white p-2 border-2 border-slate-900 shrink-0 shadow-sm flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
      dangerouslySetInnerHTML={{ __html: svgStr }}
    />
  );
}

export function QrAttendanceModal({
  isOpen,
  onClose,
  students,
  roomName,
  subjectName,
  onScanStudent,
  initialTab = "scanner",
  roomPin = "5101",
  classId,
  onShufflePin,
}: QrAttendanceModalProps) {
  const { profile } = useTeacherProfile();
  const [activeTab, setActiveTab] = useState<"scanner" | "join_qr" | "print_cards">(
    initialTab
  );
  const [isFullscreenProjector, setIsFullscreenProjector] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [networkPort, setNetworkPort] = useState<number | string | null>(null);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      fetch("/api/network-ip")
        .then((res) => res.json())
        .then((data) => {
          if (data?.hasLanIp && data?.lanIp) {
            setLanIp(data.lanIp);
          }
          if (data?.port) {
            setNetworkPort(data.port);
          }
        })
        .catch(() => {});
    }
  }, []);

  const [scanModeStatus, setScanModeStatus] =
    useState<Exclude<AttendanceStatus, null>>("present");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<
    Array<{
      id: string;
      name: string;
      number: number;
      avatar: string;
      status: Exclude<AttendanceStatus, null>;
      time: string;
      source?: "camera" | "student_portal";
    }>
  >([]);
  const [lastScannedStudent, setLastScannedStudent] = useState<Student | null>(null);
  const [scannedFlashName, setScannedFlashName] = useState<string | null>(null);
  const [scanWarningNotice, setScanWarningNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const lastScanTimeRef = useRef<Record<string, number>>({});

  const stopCamera = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    setCameraError(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraFacing(facing);
    } catch {
      setCameraError(
        "ไม่สามารถเปิดกล้องได้ (หรือยังไม่ได้อนุญาตการเข้าถึงกล้องในเบราว์เซอร์) คุณครูสามารถคลิกที่ชื่อนักเรียนด้านขวาเพื่อเช็กชื่อได้ทันทีครับ"
      );
      setCameraActive(false);
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacing === "environment" ? "user" : "environment";
    startCamera(nextFacing);
  };

  // Broadcast classroom mode when QR Attendance opens
  useEffect(() => {
    if (isOpen) {
      broadcastClassroomState({
        mode: "teaching",
        title: `📋 เช็กชื่อเข้าห้อง ${roomName}`,
        subtitle: `สแกน QR Code เพื่อลงเวลาเรียน (PIN: ${roomPin})`,
        timestamp: Date.now(),
      });
    }
  }, [isOpen, roomName, roomPin]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setIsFullscreenProjector(false);
    }
    return () => stopCamera();
  }, [isOpen, stopCamera]);

  const triggerStudentScan = useCallback(
    (
      student: Student,
      overrideStatus?: Exclude<AttendanceStatus, null>,
      source: "camera" | "student_portal" = "camera"
    ) => {
      const finalStatus = overrideStatus || scanModeStatus;
      onScanStudent(student.id, finalStatus);
      sound.playStar();
      setLastScannedStudent(student);

      const nowStr = new Date().toLocaleTimeString("th-TH", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setRecentScans((prev) => [
        {
          id: student.id,
          name: student.name,
          number: student.number,
          avatar: student.avatar,
          status: finalStatus,
          time: nowStr,
          source,
        },
        ...prev.filter((item) => item.id !== student.id).slice(0, 24),
      ]);
    },
    [scanModeStatus, onScanStudent]
  );

  // ─── REAL-TIME QR SCANNER LOOP (jsQR & BarcodeDetector) ───
  const handleQrDecoded = useCallback(
    (rawData: string) => {
      if (!rawData) return;
      const clean = rawData.trim();

      // 🛡️ MULTI-USER ISOLATION: Check for foreign room/teacher signature
      if (clean.startsWith("CLASSPLUS:") || clean.startsWith("TEACHERHUB:")) {
        const parts = clean.split(":");
        const cardRoomIdentifier = parts[1];
        const cardStudentId = parts[2];
        const cardStudentNum = parts[3];

        // If card belongs to another room/PIN, alert and reject!
        if (
          cardRoomIdentifier &&
          cardRoomIdentifier !== roomPin &&
          cardRoomIdentifier !== roomName &&
          (!classId || cardRoomIdentifier !== classId)
        ) {
          const now = Date.now();
          const lastWarn = lastScanTimeRef.current["__warn_foreign__"] || 0;
          if (now - lastWarn > 3000) {
            lastScanTimeRef.current["__warn_foreign__"] = now;
            sound.playWarning();
            setScanWarningNotice(
              `⚠️ บัตร QR นี้เป็นของห้องอื่น (รหัส ${cardRoomIdentifier}) ไม่ใช่ห้อง ${roomName}!`
            );
            setTimeout(() => setScanWarningNotice(null), 3500);
          }
          return;
        }

        const matchedInHub = students.find(
          (s) =>
            s.id === cardStudentId ||
            String(s.number) === cardStudentNum ||
            s.studentCode === cardStudentNum
        );

        if (matchedInHub) {
          const now = Date.now();
          const lastScan = lastScanTimeRef.current[matchedInHub.id] || 0;
          if (now - lastScan > 2500) {
            lastScanTimeRef.current[matchedInHub.id] = now;
            triggerStudentScan(matchedInHub, undefined, "camera");
            setScannedFlashName(matchedInHub.name);
            setScanWarningNotice(null);
            setTimeout(() => setScannedFlashName(null), 1500);

            if (typeof window !== "undefined" && "speechSynthesis" in window) {
              try {
                window.speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(
                  `เลขที่ ${matchedInHub.number} ${matchedInHub.name} มาเรียนแล้วค่ะ`
                );
                utter.lang = "th-TH";
                utter.rate = 1.05;
                window.speechSynthesis.speak(utter);
              } catch {}
            }
          }
          return;
        }
      }

      // Fallback matching for student direct ID / code
      const matched = students.find((s) => {
        if (clean === s.id) return true;
        if (clean.includes(`:${s.id}:`) || clean.endsWith(`:${s.id}`)) return true;
        if (s.studentCode && clean.includes(s.studentCode)) return true;
        if (clean === String(s.number) || clean === `STU-${s.number}`) return true;
        return false;
      });

      if (matched) {
        const now = Date.now();
        const lastScan = lastScanTimeRef.current[matched.id] || 0;
        // 2.5s cooldown per student to prevent spamming
        if (now - lastScan > 2500) {
          lastScanTimeRef.current[matched.id] = now;
          triggerStudentScan(matched, undefined, "camera");
          setScannedFlashName(matched.name);
          setScanWarningNotice(null);
          setTimeout(() => setScannedFlashName(null), 1500);

          // Audio speech feedback (Thai TTS)
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            try {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(
                `เลขที่ ${matched.number} ${matched.name} มาเรียนแล้วค่ะ`
              );
              utter.lang = "th-TH";
              utter.rate = 1.05;
              window.speechSynthesis.speak(utter);
            } catch {
              /* ignore */
            }
          }
        }
      }
    },
    [students, roomPin, roomName, classId, triggerStudentScan]
  );

  useEffect(() => {
    if (!cameraActive) {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      return;
    }

    let isRunning = true;

    const processFrame = () => {
      if (!isRunning) return;

      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        if (!scanCanvasRef.current) {
          scanCanvasRef.current = document.createElement("canvas");
        }
        const canvas = scanCanvasRef.current;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          if (imageData) {
            try {
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
              });
              if (code && code.data) {
                handleQrDecoded(code.data);
              }
            } catch {
              /* ignore */
            }
          }
        }
      }

      animFrameRef.current = requestAnimationFrame(processFrame);
    };

    animFrameRef.current = requestAnimationFrame(processFrame);

    return () => {
      isRunning = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [cameraActive, handleQrDecoded]);

  // Listen for real-time mobile check-ins from Student Portal
  useEffect(() => {
    if (!isOpen) return;

    const unsubscribe = subscribeToStudentAttendance((checkIn) => {
      // 🛡️ MULTI-USER ISOLATION: verify checkIn belongs to this classroom PIN
      if (checkIn.roomPin && roomPin && checkIn.roomPin !== roomPin) return;

      const student = students.find(
        (s) =>
          s.number === checkIn.studentNumber ||
          s.name === checkIn.studentName ||
          s.id === checkIn.studentId
      );
      if (student) {
        triggerStudentScan(student, checkIn.status, "student_portal");
      }
    }, roomPin);

    return () => unsubscribe();
  }, [isOpen, students, roomPin, triggerStudentScan]);

  // hooks ทั้งหมดต้องอยู่ก่อน early return (modal mount ตลอด; isOpen false→true ห้ามเปลี่ยนจำนวน hooks)
  const originUrl = React.useMemo(() => {
    if (typeof window === "undefined") return "https://classplus.app";
    if (
      lanIp &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      const activePort = window.location.port || networkPort || "3000";
      return `${window.location.protocol}//${lanIp}:${activePort}`;
    }
    return window.location.origin;
  }, [lanIp, networkPort]);

  if (!isOpen) return null;

  const studentJoinUrl = `${originUrl}/join?pin=${roomPin}&room=${encodeURIComponent(
    roomName
  )}`;

  const handleCopyLink = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(studentJoinUrl);
      setCopiedLink(true);
      sound.playPop();
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleScanAllPresent = () => {
    students.forEach((st) => {
      onScanStudent(st.id, "present");
    });
    sound.playWin();
    const nowStr = new Date().toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setRecentScans(
      students.map((st) => ({
        id: st.id,
        name: st.name,
        number: st.number,
        avatar: st.avatar,
        status: "present" as const,
        time: nowStr,
      }))
    );
  };

  // ─── PRINT REAL A4 POSTER FOR CLASSROOM DOOR / BOARD ───
  const handlePrintJoinRoomPoster = async () => {
    let qrPosterDataUrl = "";
    try {
      qrPosterDataUrl = await QRCode.toDataURL(studentJoinUrl, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "H",
      });
    } catch {
      qrPosterDataUrl = "";
    }

    const printWin = window.open("", "_blank", "width=850,height=950");
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>ป้าย QR Code เข้าห้องเรียน - ห้อง ${roomName}</title>
        <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: 'Sarabun', sans-serif; margin: 0; padding: 24px; color: #0f172a; text-align: center; }
          .border-box { border: 4px solid #0f172a; border-radius: 28px; padding: 36px 28px; }
          .badge { display: inline-block; background: #0f172a; color: #fff; padding: 6px 18px; border-radius: 99px; font-size: 13px; font-weight: 800; letter-spacing: 1px; }
          h1 { margin: 16px 0 6px; font-size: 32px; font-weight: 800; color: #0f172a; }
          .sub { font-size: 16px; color: #475569; font-weight: 600; }
          .qr-wrapper { margin: 28px auto; width: 280px; height: 280px; padding: 14px; border: 3px solid #0f172a; border-radius: 24px; box-shadow: 6px 6px 0 #0f172a; background: #fff; }
          .qr-wrapper img { width: 100%; height: 100%; display: block; }
          .pin-box { background: #fef08a; border: 3px solid #0f172a; display: inline-block; padding: 10px 28px; border-radius: 18px; font-size: 24px; font-weight: 800; box-shadow: 4px 4px 0 #0f172a; margin-bottom: 24px; }
          .steps { text-align: left; max-width: 440px; margin: 0 auto; background: #f8fafc; border: 2px solid #e2e8f0; border-radius: 18px; padding: 18px 24px; font-size: 14px; font-weight: 700; color: #334155; }
          .steps ol { margin: 0; padding-left: 20px; line-height: 1.8; }
          .footer { margin-top: 28px; font-size: 12px; font-weight: 600; color: #64748b; }
          @media print { .no-print { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="border-box">
          <span class="badge">CLASS+ EDTECH STUDIO • CLASSROOM PORTAL</span>
          <h1>สแกน QR Code เข้าสู่ห้องเรียน</h1>
          <div class="sub">ห้อง ${roomName} • ${subjectName || "วิชาประจำชั้น"}</div>
          <div style="font-size:13px;color:#64748b;margin-top:4px;">ครูผู้สอน: ${profile.displayName || profile.fullName || "คุณครู"}</div>

          <div class="qr-wrapper">
            <img src="${qrPosterDataUrl}" alt="Join Classroom QR" />
          </div>

          <div class="pin-box">
            รหัสห้อง (PIN): ${roomPin}
          </div>

          <div class="steps">
            <ol>
              <li>เปิดกล้องมือถือหรือแท็บเล็ต แล้วส่องมาที่ QR Code นี้</li>
              <li>หรือเข้าเว็บ <strong>${originUrl}/join</strong> แล้วกรอก PIN: <strong>${roomPin}</strong></li>
              <li>เลือกเลขที่และชื่อของตัวเอง แล้วกด <strong>"เช็กชื่อเข้าเรียน"</strong> ทันที</li>
            </ol>
          </div>

          <div class="footer">
            Class+ ระบบบริหารจัดการชั้นเรียนยุคใหม่ • ป้ายสแกนหน้าห้องเรียนอัตโนมัติ
          </div>
        </div>
        <div class="no-print" style="margin-top:20px;">
          <button onclick="window.print()" style="background:#0f172a;color:#fff;border:none;padding:12px 28px;border-radius:12px;font-weight:800;font-size:14px;cursor:pointer;">
            พิมพ์ป้าย A4 (Print Poster)
          </button>
        </div>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  // ─── PRINT REAL SCANNABLE STUDENT QR CARDS ON A4 ───
  const handlePrintQrCards = async () => {
    const qrDataUrls: Record<string, string> = {};
    for (const s of students) {
      // 🔒 MULTI-USER UNIQUE PAYLOAD: Scoped by roomPin (or classId) so cards are unique per classroom
      const payload = `CLASSPLUS:${roomPin || roomName}:${s.id}:${s.studentCode || s.number}`;
      try {
        qrDataUrls[s.id] = await QRCode.toDataURL(payload, {
          width: 180,
          margin: 1,
          errorCorrectionLevel: "M",
        });
      } catch {
        qrDataUrls[s.id] = "";
      }
    }

    const printWin = window.open("", "_blank", "width=950,height=800");
    if (!printWin) return;
    const cardsHtml = students
      .map(
        (s) => `
      <div class="card">
        <div class="card-top">
          <span class="school">บัตรประจำตัวนักเรียน QR PRO • ห้อง ${roomName}</span>
          <span class="num">เลขที่ ${s.number}</span>
        </div>
        <div class="card-body">
          <img src="${getStudentAvatarUrl(s)}" class="avatar" alt="" onerror="this.src='/icons/3d-clay/lion-trans.png'" />
          <div class="info">
            <div class="name">${s.name}</div>
            <div class="sub">${subjectName || "วิชาประจำชั้น"}</div>
            <div class="code">เลขที่ ${s.number} | รหัส ${s.studentCode || `CP-${String(s.number).padStart(3, "0")}`}</div>
          </div>
          <div class="qr-box">
            <img src="${qrDataUrls[s.id]}" class="qr-img" alt="QR" />
            <div class="qr-label">สแกนเช็กชื่ออัตโนมัติ</div>
          </div>
        </div>
      </div>
    `
      )
      .join("");

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>พิมพ์บัตรประจำตัวนักเรียน QR Code - ห้อง ${roomName}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          body { font-family: 'Sarabun', -apple-system, sans-serif; margin: 0; padding: 0; color: #0f172a; }
          h2 { text-align: center; margin: 0 0 12px; font-size: 18px; font-weight: 800; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
          .card { border: 2px solid #cbd5e1; border-radius: 14px; overflow: hidden; page-break-inside: avoid; background: #fff; }
          .card-top { background: linear-gradient(90deg, #9333ea, #ec4899); color: #fff; padding: 6px 12px; display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; }
          .card-body { display: flex; align-items: center; justify-content: space-between; padding: 12px; gap: 12px; }
          .avatar { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; border: 2px solid #f59e0b; background: #fef3c7; }
          .info { flex: 1; min-width: 0; }
          .name { font-size: 15px; font-weight: 800; color: #0f172a; }
          .sub { font-size: 11px; color: #64748b; margin-top: 2px; }
          .code { font-size: 10.5px; color: #0f172a; font-weight: bold; margin-top: 4px; background: #f1f5f9; display: inline-block; padding: 2px 8px; border-radius: 6px; }
          .qr-box { border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 6px; text-align: center; background: #fafafa; shrink: 0; }
          .qr-img { width: 72px; height: 72px; display: block; border-radius: 6px; }
          .qr-label { font-size: 8.5px; font-weight: bold; color: #7c3aed; margin-top: 3px; }
        </style>
      </head>
      <body>
        <h2>บัตรประจำตัวนักเรียนสำหรับสแกนเช็กชื่อ (QR Attendance Pro) — ห้อง ${roomName}</h2>
        <div class="grid">${cardsHtml}</div>
        <script>window.onload = () => setTimeout(() => window.print(), 400);</script>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  const checkedCount = students.filter((s) => s.attendanceStatus != null).length;

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 backdrop-blur-md transition-all ${
        isFullscreenProjector ? "p-0" : "p-3 sm:p-4"
      }`}
    >
      <div
        className={`relative flex flex-col overflow-hidden border-2 border-slate-900 bg-white shadow-[8px_8px_0_#18181b] transition-all ${
          isFullscreenProjector
            ? "h-screen w-screen rounded-none"
            : "max-h-[94vh] w-full max-w-5xl rounded-[2.2rem]"
        }`}
      >
        {/* Top Gradient Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-fuchsia-600 via-pink-500 to-amber-500 px-5 sm:px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 shadow-inner">
              <QrCode className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[10px] font-black text-slate-950 uppercase shadow-2xs">
                  QR ATTENDANCE PRO
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-black text-white">
                  ห้อง {roomName}
                </span>
                <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                  PIN: {roomPin}
                </span>
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-black tracking-tight">
                ระบบ QR สแกนเข้าห้องเรียน & เช็กชื่อเรียลไทม์
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* TAB 1: Live Camera Scanner */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("scanner");
                setIsFullscreenProjector(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black transition cursor-pointer ${
                activeTab === "scanner"
                  ? "bg-white text-fuchsia-800 shadow-sm"
                  : "bg-white/20 text-white hover:bg-white/30"
              }`}
            >
              <Camera className="h-4 w-4" />
              <span>1. กล้องสแกนบัตร</span>
            </button>

            {/* TAB 2: Join Room QR (FEATURED) */}
            <button
              type="button"
              onClick={() => setActiveTab("join_qr")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black transition cursor-pointer ${
                activeTab === "join_qr"
                  ? "bg-amber-300 text-slate-950 shadow-sm border border-slate-900"
                  : "bg-amber-400/80 text-slate-950 hover:bg-amber-300"
              }`}
            >
              <Smartphone className="h-4 w-4" />
              <span>2. QR Code เข้าห้องเรียน (ฉายจอ)</span>
            </button>

            {/* TAB 3: Print A4 Cards */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("print_cards");
                setIsFullscreenProjector(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black transition cursor-pointer ${
                activeTab === "print_cards"
                  ? "bg-white text-fuchsia-800 shadow-sm"
                  : "bg-white/20 text-white hover:bg-white/30"
              }`}
            >
              <Printer className="h-4 w-4" />
              <span>3. พิมพ์บัตร QR ({students.length})</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="ml-1 grid h-8 w-8 place-items-center rounded-xl bg-black/20 text-white hover:bg-black/35 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ─── COMPACT TOOLBAR (Attendance & Direct Student Portal Link) ─── */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-900 bg-amber-50/60 px-5 py-2.5">
          <p className="text-xs font-medium text-slate-700">เช็คชื่อเข้าเรียนเท่านั้น — บันทึกกิจกรรมอื่นแยกตามผลจริง</p>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">Student Portal:</span>
            <span className="font-mono text-xs font-black bg-amber-300 text-slate-950 px-2 py-0.5 rounded-md border border-slate-900">
              PIN: {roomPin}
            </span>
            {onShufflePin && (
              <button
                type="button"
                onClick={onShufflePin}
                title="สุ่มรหัส PIN ห้องเรียนใหม่ (แยกเฉพาะห้อง ไม่ซ้ำกับใคร)"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-900 bg-white px-2 py-0.5 text-[11px] font-black text-slate-900 shadow-2xs hover:bg-amber-100 transition cursor-pointer"
              >
                <Shuffle className="h-3 w-3 text-fuchsia-600" />
                <span>สุ่มใหม่</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("join_qr")}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1 text-xs font-black text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5 text-amber-400" />
              <span>เปิด QR เข้าห้อง</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* ══════════════════════════════════════════════════════════════════
              TAB 2: JOIN CLASSROOM LIVE QR (ฉายจอโปรเจกเตอร์ / SMART TV)
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "join_qr" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                {/* Left 6 cols: Huge QR Code + PIN for Projector */}
                <div className="lg:col-span-6 rounded-3xl border-2 border-slate-900 bg-gradient-to-b from-amber-50 to-white p-6 shadow-[6px_6px_0_#18181b] flex flex-col items-center text-center space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full border-b border-amber-200 pb-3">
                    <div className="flex items-center gap-2 text-left">
                      <ClassPlusLogoMark size={32} />
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          สแกนเข้าห้องเรียน: {roomName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {subjectName || "วิชาประจำชั้น"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setIsFullscreenProjector(!isFullscreenProjector)
                      }
                      className="inline-flex items-center gap-1 rounded-xl border-2 border-slate-900 bg-white px-2.5 py-1 text-xs font-black text-slate-900 hover:bg-amber-100 transition cursor-pointer shadow-xs"
                    >
                      {isFullscreenProjector ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          <span>ย่อจอ</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>ฉายเต็มจอ</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Huge Projector-Ready QR Code */}
                  <div className="relative p-3 rounded-3xl border-4 border-slate-900 bg-white shadow-[6px_6px_0_#18181b]">
                    <RealStudentQrSvg
                      code={studentJoinUrl}
                      size={isFullscreenProjector ? 320 : 240}
                      margin={2}
                    />
                    <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full border-2 border-slate-900 bg-amber-300 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow-xs whitespace-nowrap">
                      สแกนด้วยกล้องมือถือ / LINE ได้เลย
                    </div>
                  </div>

                  {/* Big PIN Display */}
                  <div className="pt-2 w-full space-y-2">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <span className="text-xs font-bold text-slate-500">
                        หรือพิมพ์เข้าเว็บ{" "}
                        <code className="font-bold text-slate-900 bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-300">
                          {originUrl.replace(/https?:\/\//, "")}/join
                        </code>
                      </span>
                      {lanIp && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          📶 Wi-Fi LAN IP (มือถือนักเรียนสแกนหรือพิมพ์ได้ทันที)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-3">
                      <span className="text-xs font-black text-slate-600">
                        รหัสห้อง:
                      </span>
                      <span className="rounded-2xl border-2 border-slate-900 bg-amber-300 px-5 py-2 font-mono text-2xl font-black text-slate-950 tracking-widest shadow-[3px_3px_0_#18181b]">
                        {roomPin}
                      </span>
                      {onShufflePin && (
                        <button
                          type="button"
                          onClick={onShufflePin}
                          title="สุ่มรหัส PIN ห้องเรียนใหม่ (ไม่ซ้ำกับห้องอื่น)"
                          className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-slate-900 bg-white px-3.5 py-2 text-xs font-black text-slate-900 shadow-[2px_2px_0_#18181b] hover:bg-amber-100 transition cursor-pointer"
                        >
                          <Shuffle className="h-4 w-4 text-fuchsia-600" />
                          <span>สุ่มใหม่</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 w-full pt-1">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-900 bg-white py-2.5 text-xs font-black text-slate-900 shadow-xs hover:bg-slate-100 transition cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          <span>คัดลอกลิงก์แล้ว!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>คัดลอกลิงก์</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintJoinRoomPoster}
                      className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-900 bg-emerald-400 py-2.5 text-xs font-black text-slate-950 shadow-xs hover:bg-emerald-300 transition cursor-pointer"
                    >
                      <Printer className="h-4 w-4" />
                      <span>พิมพ์ป้าย A4 แปะห้อง</span>
                    </button>
                  </div>
                </div>

                {/* Right 6 cols: Live Check-in Stream & Student Roster */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="rounded-3xl border-2 border-slate-900 bg-white p-5 shadow-[6px_6px_0_#18181b] space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
                          <Radio className="h-4 w-4 animate-pulse" />
                        </span>
                        <div>
                          <h3 className="text-sm font-black text-slate-900">
                            สถานะการสแกนเข้าห้องเรียนแบบสด (Live Stream)
                          </h3>
                          <p className="text-[11px] font-semibold text-slate-500">
                            นักเรียนสแกน QR แล้วระบบจะเด้งชื่อและส่งเสียงทันที
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-xs font-black text-emerald-800">
                        เช็กชื่อแล้ว {checkedCount} / {students.length} คน
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div>
                      <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                        <span>ความคืบหน้าการเข้าห้อง</span>
                        <span>
                          {Math.round((checkedCount / (students.length || 1)) * 100)}%
                        </span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full border border-slate-300 bg-slate-100 p-0.5">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
                          style={{
                            width: `${Math.round(
                              (checkedCount / (students.length || 1)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Live Scanned Roster */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-black text-slate-700 flex items-center justify-between">
                        <span>รายชื่อนักเรียนในห้อง ({students.length} คน):</span>
                        <span className="text-[11px] text-slate-500 font-normal">
                          (คลิกที่การ์ดเพื่อติ๊กเช็กชื่อทันที)
                        </span>
                      </h4>

                      <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                        {students.map((st) => {
                          const isChecked = st.attendanceStatus != null;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => triggerStudentScan(st, "present", "camera")}
                              className={`flex items-center gap-2 rounded-2xl border-2 p-2.5 text-left transition cursor-pointer ${
                                isChecked
                                  ? "border-emerald-500 bg-emerald-50/80 shadow-2xs"
                                  : "border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-400"
                              }`}
                            >
                              <img
                                src={getStudentAvatarUrl(st)}
                                alt=""
                                className="h-9 w-9 rounded-xl bg-white object-contain border border-slate-200 shrink-0"
                                onError={(e) => {
                                  e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-black text-slate-400">
                                    เลขที่ {st.number}
                                  </span>
                                  {isChecked ? (
                                    <span className="rounded bg-emerald-600 px-1.5 py-0.2 text-[9px] font-black text-white">
                                      เข้าห้องแล้ว
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-bold text-slate-400">
                                      ยังไม่เข้า
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-xs font-black text-slate-900">
                                  {st.name}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB 1: LIVE WEBCAM SCANNER
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "scanner" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left 5 cols: Live Camera Viewfinder & Status Mode */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-3xl border-2 border-slate-900 bg-slate-950 p-4 text-white shadow-[6px_6px_0_#18181b] relative overflow-hidden">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-fuchsia-300">
                      <Camera className="h-4 w-4" />
                      <span>
                        {cameraActive
                          ? "กล้องสแกน (กำลังตรวจจับ QR)"
                          : "กล้องสแกนบัตร QR นักเรียน"}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {cameraActive && (
                        <button
                          type="button"
                          onClick={toggleCameraFacing}
                          title="สลับกล้องหน้า/หลัง"
                          className="rounded-xl bg-white/20 p-1.5 text-white hover:bg-white/30 transition cursor-pointer"
                        >
                          <SwitchCamera className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={cameraActive ? stopCamera : () => startCamera()}
                        className={`rounded-xl px-3 py-1 text-xs font-black transition cursor-pointer ${
                          cameraActive
                            ? "bg-rose-500 text-white hover:bg-rose-600"
                            : "bg-emerald-400 text-slate-950 hover:bg-emerald-300"
                        }`}
                      >
                        {cameraActive ? "ปิดกล้อง" : "🎥 เปิดกล้องสแกนจริง"}
                      </button>
                    </div>
                  </div>

                  {/* Camera Viewfinder */}
                  <div className="relative flex h-64 w-full items-center justify-center overflow-hidden rounded-2xl bg-slate-900 border border-white/15">
                    {/* Foreign Room QR Warning Banner */}
                    {scanWarningNotice && (
                      <div className="absolute inset-x-4 top-4 z-30 rounded-2xl border-2 border-rose-500 bg-rose-600/95 p-3 text-center text-xs font-black text-white shadow-xl backdrop-blur-md animate-bounce">
                        {scanWarningNotice}
                      </div>
                    )}

                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${
                        cameraActive ? "block" : "hidden"
                      }`}
                    />
                    {!cameraActive && (
                      <div className="flex flex-col items-center p-6 text-center">
                        <img
                          src={getTeacherStickerByGender(6, profile.gender)}
                          alt=""
                          className="h-28 w-28 object-contain drop-shadow-lg"
                        />
                        <p className="mt-2 text-xs font-bold text-slate-300">
                          คลิกปุ่ม &ldquo;เปิดกล้องสแกนจริง&rdquo; เพื่อสแกนบัตร QR นักเรียนอัตโนมัติ
                        </p>
                      </div>
                    )}

                    {/* Viewfinder Reticle & Scanline */}
                    {cameraActive && (
                      <div
                        className={`pointer-events-none absolute inset-6 rounded-2xl border-2 transition-colors duration-300 ${
                          scannedFlashName
                            ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_#34d399]"
                            : "border-dashed border-fuchsia-400/70"
                        }`}
                      >
                        {scannedFlashName ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <div className="grid h-12 w-12 place-items-center rounded-full bg-emerald-500 text-white shadow-lg animate-bounce">
                              <Check className="h-7 w-7 stroke-[3]" />
                            </div>
                            <span className="mt-2 rounded-lg bg-emerald-950/80 px-3 py-1 text-xs font-black text-emerald-300">
                              ✓ เช็กชื่อ {scannedFlashName} แล้ว!
                            </span>
                          </div>
                        ) : (
                          <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent shadow-[0_0_12px_#e879f9] animate-bounce" />
                        )}
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <p className="mt-2 rounded-xl bg-amber-500/20 p-2.5 text-[11px] font-semibold text-amber-200 border border-amber-400/30">
                      {cameraError}
                    </p>
                  )}

                  {/* Last Scanned Student Badge */}
                  {lastScannedStudent && (
                    <div className="mt-3 flex items-center justify-between rounded-2xl bg-emerald-500/20 border border-emerald-400/40 p-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={getStudentAvatarUrl(lastScannedStudent)}
                          alt=""
                          className="h-10 w-10 rounded-full bg-white object-contain ring-2 ring-emerald-400"
                          onError={(e) => {
                            e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                          }}
                        />
                        <div>
                          <p className="text-xs font-black text-white">
                            สแกนสำเร็จ: เลขที่ {lastScannedStudent.number}{" "}
                            {lastScannedStudent.name}
                          </p>
                          <p className="text-[11px] font-bold text-emerald-300">
                            สถานะ:{" "}
                            {scanModeStatus === "present"
                              ? "✓ มาเรียน"
                              : scanModeStatus === "late"
                              ? "⏰ มาสาย"
                              : scanModeStatus === "leave"
                              ? "📝 ลา"
                              : "✕ ขาดเรียน"}
                          </p>
                        </div>
                      </div>
                      <Volume2 className="h-5 w-5 text-emerald-300 animate-pulse" />
                    </div>
                  )}
                </div>

                {/* Status Mode Selector */}
                <div className="rounded-2xl border-2 border-slate-900 bg-slate-50 p-4">
                  <p className="mb-2 text-xs font-black text-slate-700">
                    เลือกสถานะที่จะบันทึกเมื่อสแกนบัตร:
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      {
                        id: "present" as const,
                        label: "มาเรียน",
                        icon: UserCheck,
                        activeCls: "bg-emerald-600 text-white",
                      },
                      {
                        id: "late" as const,
                        label: "มาสาย",
                        icon: Clock,
                        activeCls: "bg-amber-500 text-white",
                      },
                      {
                        id: "leave" as const,
                        label: "ลา",
                        icon: FileText,
                        activeCls: "bg-sky-600 text-white",
                      },
                      {
                        id: "absent" as const,
                        label: "ขาดเรียน",
                        icon: XCircle,
                        activeCls: "bg-rose-600 text-white",
                      },
                    ].map((st) => {
                      const Icon = st.icon;
                      const active = scanModeStatus === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setScanModeStatus(st.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black transition cursor-pointer ${
                            active
                              ? `${st.activeCls} shadow-sm`
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 7 cols: Real Student Attendance Grid & Live Log */}
              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-fuchsia-50 border-2 border-slate-900 px-4 py-3 shadow-[3px_3px_0_#18181b]">
                  <div>
                    <h3 className="text-sm font-black text-fuchsia-950">
                      📋 รายชื่อนักเรียน & เช็กชื่อด่วน
                    </h3>
                    <p className="text-[11px] font-medium text-fuchsia-700">
                      เช็กชื่อแล้ว {checkedCount} / {students.length} คน
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleScanAllPresent}
                    className="rounded-xl bg-fuchsia-600 px-3.5 py-2 text-xs font-black text-white shadow-xs hover:bg-fuchsia-500 transition cursor-pointer"
                  >
                    ✓ มาเรียนครบทั้งห้อง
                  </button>
                </div>

                {/* Student Attendance Cards */}
                <div className="grid max-h-64 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
                  {students.map((student) => {
                    const status = student.attendanceStatus;
                    const badgeCls =
                      status === "present"
                        ? "border-emerald-500 bg-emerald-50/70"
                        : status === "late"
                        ? "border-amber-400 bg-amber-50/70"
                        : status === "leave"
                        ? "border-sky-400 bg-sky-50/70"
                        : status === "absent"
                        ? "border-rose-400 bg-rose-50/70"
                        : "border-slate-200 bg-white hover:border-fuchsia-400";

                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => triggerStudentScan(student)}
                        className={`flex items-center gap-2.5 rounded-2xl border-2 p-2.5 text-left transition active:scale-95 cursor-pointer ${badgeCls}`}
                      >
                        <img
                          src={getStudentAvatarUrl(student)}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-xl bg-amber-50 object-contain"
                          onError={(e) => {
                            e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-slate-400">
                              เลขที่ {student.number}
                            </span>
                            {status ? (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9px] font-black text-white ${
                                  status === "present"
                                    ? "bg-emerald-600"
                                    : status === "late"
                                    ? "bg-amber-500"
                                    : status === "leave"
                                    ? "bg-sky-600"
                                    : "bg-rose-600"
                                }`}
                              >
                                {status === "present"
                                  ? "มาเรียน"
                                  : status === "late"
                                  ? "มาสาย"
                                  : status === "leave"
                                  ? "ลา"
                                  : "ขาด"}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 text-slate-400 border border-slate-200 px-1.5 py-0.2 text-[9px] font-bold">
                                ยังไม่เช็ก
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs font-black text-slate-800 mt-0.5">
                            {student.name}
                          </p>
                          <p className="text-[10px] font-bold text-slate-400">
                            แตะเพื่อเช็กชื่อ
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Scan History */}
                <div className="rounded-2xl border-2 border-slate-900 bg-slate-50 p-4">
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-black text-slate-700">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span>
                      ประวัติการเช็กชื่อเรียลไทม์ ({recentScans.length})
                    </span>
                  </h4>
                  {recentScans.length === 0 ? (
                    <p className="py-4 text-center text-xs font-medium text-slate-400">
                      ยังไม่มีรายการเช็กชื่อในรอบนี้ ส่องบัตร QR
                      หรือคลิกที่ชื่อนักเรียนเพื่อเช็กชื่อได้ทันที
                    </p>
                  ) : (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                      {recentScans.map((log, i) => (
                        <div
                          key={`${log.id}-${i}`}
                          className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs shadow-2xs border border-slate-200"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-black text-slate-400">
                              #{log.number}
                            </span>
                            <span className="font-extrabold text-slate-800">
                              {log.name}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.2 text-[9px] font-black text-white ${
                                log.status === "present"
                                  ? "bg-emerald-600"
                                  : log.status === "late"
                                  ? "bg-amber-500"
                                  : log.status === "leave"
                                  ? "bg-sky-600"
                                  : "bg-rose-600"
                              }`}
                            >
                              {log.status === "present"
                                ? "มาเรียน"
                                : log.status === "late"
                                ? "มาสาย"
                                : log.status === "leave"
                                ? "ลา"
                                : "ขาด"}
                            </span>
                            {log.source === "student_portal" && (
                              <span className="rounded-md bg-amber-100 border border-amber-300 px-1.5 py-0.2 text-[9px] font-black text-amber-900">
                                📱 ผ่านมือถือนักเรียน
                              </span>
                            )}

                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-400">
                            {log.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB 3: PRINTABLE REAL STUDENT QR ID CARDS
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "print_cards" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 border-2 border-slate-900 p-4 shadow-[4px_4px_0_#18181b]">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-amber-950">
                    <UserCheck className="h-4 w-4 text-amber-700" />
                    <span>
                      บัตรประจำตัวนักเรียนพร้อม QR Code สแกนได้จริง ({students.length} คน)
                    </span>
                  </h3>
                  <p className="text-xs font-medium text-amber-800">
                    พิมพ์ลงกระดาษ A4 แจกให้นักเรียนคล้องคอหรือติดกระเป๋า
                    ส่องหน้ากล้องเพื่อเช็กชื่ออัตโนมัติ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePrintQrCards}
                  className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-900 bg-slate-900 px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-slate-800 transition cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-amber-400" />
                  <span>สั่งพิมพ์บัตร QR ทั้งห้อง (A4)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {students.map((student) => (
                  <div
                    key={student.id}
                    className="flex flex-col overflow-hidden rounded-2xl border-2 border-slate-900 bg-white shadow-xs"
                  >
                    <div className="flex items-center justify-between bg-gradient-to-r from-slate-900 via-sky-950 to-blue-900 px-4 py-2 text-white">
                      <span className="text-xs font-black">
                        บัตรนักเรียน QR PRO • {roomName}
                      </span>
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-black">
                        เลขที่ {student.number}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getStudentAvatarUrl(student)}
                          alt={student.name}
                          className="h-14 w-14 shrink-0 rounded-2xl bg-amber-50 object-contain border border-amber-200"
                          onError={(e) => {
                            e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                          }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-slate-900">
                            {student.name}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-slate-500">
                            {subjectName || "วิชาประจำชั้น"}
                          </p>
                          <span className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-black text-slate-700">
                            ID: CP-{String(student.number).padStart(3, "0")}
                          </span>
                        </div>
                      </div>
                      <RealStudentQrSvg
                        code={`CLASSPLUS:${roomPin || roomName}:${student.id}:${student.studentCode || student.number}`}
                        size={76}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
