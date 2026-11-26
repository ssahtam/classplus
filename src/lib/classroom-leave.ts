// ============================================================================
// Classroom Online Leave System (ระบบใบลาเรียนออนไลน์สำหรับผู้ปกครอง & นักเรียน)
// Real-time Cross-Device Parent Submission & Teacher Approval Sync
// ============================================================================

import { isExplicitDemoMode } from "@/lib/attendanceReportEngine";

export type LeaveKind = "sick" | "business"; // sick = ลาป่วย, business = ลากิจ
export type LeaveStatus = "pending" | "approved" | "rejected";

export interface ClassroomLeaveRequest {
  id: string;
  classId: string;
  className: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  studentNumber?: number;
  gender?: "boy" | "girl" | "other";
  kind: LeaveKind;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  schoolDays: number; // นับเฉพาะวันเรียน (จันทร์-ศุกร์)
  schoolDates: string[]; // รายการวันเรียน [YYYY-MM-DD]
  reason: string;
  evidencePhotos: string[]; // Data URLs / Image URLs
  parentName?: string;
  parentPhone?: string;
  status: LeaveStatus;
  createdAt: string; // ISO
  reviewedAt?: string;
  reviewerNote?: string;
}

const STORAGE_KEY = "classroom_online_leaves_v1";
const BROADCAST_CHANNEL = "classroom_leave_sync";

// ─── บีบอัดรูปภาพหลักฐานการลาฝั่ง Client ป้องกัน QuotaExceededError ใน localStorage ───
export function compressLeaveEvidenceImage(file: File, maxDim = 1100, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl || typeof window === "undefined") {
        resolve(dataUrl || "");
        return;
      }
      const img = new window.Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// ─── วันและเวลาภาษาไทย ───
export function formatThaiDate(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00+07:00`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Bangkok",
    });
  } catch {
    return dateStr;
  }
}

export function formatLeaveKind(kind: LeaveKind): string {
  return kind === "sick" ? "ลาป่วย" : "ลากิจ";
}

// ─── คำนวณวันเรียน (ตัดเสาร์-อาทิตย์) ───
export function calculateSchoolDays(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate) return [];
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return [startDate];
  }

  const days: string[] = [];
  const cur = new Date(start);
  while (cur <= end) {
    const dayOfWeek = cur.getUTCDay();
    // 0 = อาทิตย์, 6 = เสาร์
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      days.push(cur.toISOString().slice(0, 10));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  return days.length > 0 ? days : [startDate];
}

// ─── สร้างข้อความทางการสำหรับแชร์เข้ากลุ่ม LINE ───
export function formatLeaveTextForLine(
  req: ClassroomLeaveRequest,
  shareUrl?: string
): string {
  const prefix =
    req.gender === "girl" || /^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.)/.test(req.studentName)
      ? "เด็กหญิง"
      : req.gender === "boy" || /^(เด็กชาย|ด\.ช\.|นาย)/.test(req.studentName)
      ? "เด็กชาย"
      : "";

  const cleanName = req.studentName.replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นาย|นางสาว|น\.ส\.)\s*/, "");
  const studentFull = prefix ? `${prefix} ${cleanName}` : req.studentName;

  const dateDesc =
    req.startDate === req.endDate
      ? `วันที่ ${formatThaiDate(req.startDate)} (1 วัน)`
      : `ตั้งแต่วันที่ ${formatThaiDate(req.startDate)} ถึงวันที่ ${formatThaiDate(req.endDate)} (${req.schoolDays} วันเรียน)`;

  const teacherTitle = req.teacherName.startsWith("ครู")
    ? req.teacherName
    : `คุณครู ${req.teacherName}`;

  const lines = [
    `เรียน ${teacherTitle}`,
    "",
    `ขออนุญาตแจ้ง${formatLeaveKind(req.kind)}`,
    `นักเรียน: ${studentFull} (เลขที่ ${req.studentNumber ?? "–"})`,
    `ระดับชั้น: ${req.className}`,
    `ระยะเวลา: ${dateDesc}`,
    `เหตุผลการลา: ${req.reason.trim()}`,
  ];

  if (req.parentName) {
    lines.push(`ผู้แจ้ง: ${req.parentName}${req.parentPhone ? ` (โทร. ${req.parentPhone})` : ""}`);
  }

  if (shareUrl) {
    lines.push("");
    lines.push(`📄 ดูใบลาและหลักฐานแนบ: ${shareUrl}`);
  }

  return lines.join("\n");
}

// ─── Initial Demo Leaves ───
function createInitialDemoLeaves(): ClassroomLeaveRequest[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: "leave-demo-1",
      classId: "demo-room-1",
      className: "ชั้น ป.5/1",
      teacherName: "คุณครูสายฝน",
      studentId: "demo-13",
      studentName: "ด.ญ. กานต์พิชชา วงศ์สวัสดิ์",
      studentNumber: 13,
      gender: "girl",
      kind: "sick",
      startDate: today,
      endDate: today,
      schoolDays: 1,
      schoolDates: [today],
      reason: "มีไข้สูง 38.6 องศา ปวดศีรษะและไอ แพทย์สั่งให้พักผ่อนที่บ้าน 1 วัน",
      evidencePhotos: [],
      parentName: "คุณแม่พรพิมล",
      parentPhone: "089-123-4567",
      status: "pending",
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    },
    {
      id: "leave-demo-2",
      classId: "demo-room-1",
      className: "ชั้น ป.5/1",
      teacherName: "คุณครูสายฝน",
      studentId: "demo-2",
      studentName: "ด.ช. ชัยวัฒน์ สุขสวัสดิ์",
      studentNumber: 2,
      gender: "boy",
      kind: "business",
      startDate: today,
      endDate: today,
      schoolDays: 1,
      schoolDates: [today],
      reason: "เดินทางไปร่วมพิธีมงคลสมรสของญาติสนิทที่ต่างจังหวัด",
      evidencePhotos: [],
      parentName: "คุณพ่อนริศ",
      parentPhone: "081-987-6543",
      status: "pending",
      createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
    },
  ];
}

function writeLeavesToLocalStorageSafely(list: ClassroomLeaveRequest[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Fallback if QuotaExceededError: strip heavy base64 photos from older items in local cache
    try {
      const compact = list.map((item, idx) =>
        idx === 0 ? item : { ...item, evidencePhotos: [] }
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      /* ignore */
    }
  }
}

// ─── Storage Access Methods ───
export function getLeaveRequests(classId?: string): ClassroomLeaveRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    let list: ClassroomLeaveRequest[] = raw ? JSON.parse(raw) : [];
    // CLEAN-0: ใบลาตัวอย่างเฉพาะโหมดทดลอง (?demo=true / classplus_demo_mode) — ครูจริงไม่เห็นข้อมูลปลอม
    const demo = isExplicitDemoMode();
    if (!raw) {
      list = demo ? createInitialDemoLeaves() : [];
      writeLeavesToLocalStorageSafely(list);
    } else if (!demo && list.some((l) => String(l.id).startsWith("leave-demo-"))) {
      list = list.filter((l) => !String(l.id).startsWith("leave-demo-"));
      writeLeavesToLocalStorageSafely(list);
    }
    if (classId) {
      const isDemo1 = classId === "demo-room-1" || classId === "class-demo-1";
      return list.filter((item) => {
        if (item.classId === classId) return true;
        if (isDemo1 && (item.classId === "demo-room-1" || item.classId === "class-demo-1")) return true;
        return false;
      });
    }
    return list;
  } catch {
    return [];
  }
}

export function getLeaveRequestById(id: string): ClassroomLeaveRequest | null {
  const all = getLeaveRequests();
  return all.find((item) => item.id === id) || null;
}

export async function fetchLeaveRequestsFromServer(
  classId?: string
): Promise<ClassroomLeaveRequest[]> {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return getLeaveRequests(classId);
  }
  try {
    const res = await fetch("/api/leave", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.leaves)) {
        const local = getLeaveRequests();
        const byId = new Map<string, ClassroomLeaveRequest>();
        for (const item of local) byId.set(item.id, item);
        for (const remoteItem of data.leaves as ClassroomLeaveRequest[]) {
          byId.set(remoteItem.id, remoteItem);
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        writeLeavesToLocalStorageSafely(merged);
      }
    }
  } catch {
    // Fallback to local storage
  }
  return getLeaveRequests(classId);
}

export async function fetchLeaveRequestByIdFromServer(
  id: string
): Promise<ClassroomLeaveRequest | null> {
  if (!id) return null;
  if (typeof window !== "undefined" && typeof fetch === "function") {
    try {
      const res = await fetch(`/api/leave?leaveId=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.found && data?.leave) {
          // ผู้ปกครองที่ไม่ได้ล็อกอินได้เฉพาะสถานะ → รวมกับสำเนาในเครื่อง ไม่เขียนทับข้อมูลเต็ม
          const remote = data.leave as Partial<ClassroomLeaveRequest> & { id: string };
          const all = getLeaveRequests();
          const idx = all.findIndex((item) => item.id === remote.id);
          const isFull = typeof remote.studentName === "string";
          if (idx < 0 && !isFull) return null;
          const merged = (idx >= 0 ? { ...all[idx], ...remote } : remote) as ClassroomLeaveRequest;
          const nextList =
            idx >= 0
              ? all.map((item, i) => (i === idx ? merged : item))
              : [merged, ...all];
          writeLeavesToLocalStorageSafely(nextList);
          return merged;
        }
      }
    } catch {
      // Fallback to local
    }
  }
  return getLeaveRequestById(id);
}

export function saveLeaveRequest(req: ClassroomLeaveRequest): ClassroomLeaveRequest {
  if (typeof window === "undefined") return req;
  try {
    const all = getLeaveRequests();
    const existingIndex = all.findIndex((item) => item.id === req.id);
    let nextList: ClassroomLeaveRequest[];
    if (existingIndex >= 0) {
      nextList = [...all];
      nextList[existingIndex] = req;
    } else {
      nextList = [req, ...all];
    }
    writeLeavesToLocalStorageSafely(nextList);
    notifyLeaveSync({ type: "UPDATE", leave: req });

    if (typeof fetch === "function") {
      fetch("/api/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", leave: req }),
      }).catch(() => {});
    }

    return req;
  } catch (err) {
    console.error("Failed to save leave request", err);
    return req;
  }
}

export function updateLeaveRequestStatus(
  id: string,
  status: LeaveStatus,
  reviewerNote?: string
): ClassroomLeaveRequest | null {
  const target = getLeaveRequestById(id);
  if (!target) return null;
  const updated: ClassroomLeaveRequest = {
    ...target,
    status,
    reviewerNote: reviewerNote ?? target.reviewerNote,
    reviewedAt: new Date().toISOString(),
  };
  saveLeaveRequest(updated);

  if (typeof window !== "undefined" && typeof fetch === "function") {
    fetch("/api/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status", id, status, reviewerNote }),
    }).catch(() => {});
  }

  return updated;
}

export function deleteLeaveRequest(id: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const all = getLeaveRequests();
    const nextList = all.filter((item) => item.id !== id);
    writeLeavesToLocalStorageSafely(nextList);
    notifyLeaveSync({ type: "DELETE", id });

    if (typeof fetch === "function") {
      fetch("/api/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      }).catch(() => {});
    }

    return true;
  } catch {
    return false;
  }
}

// ─── Real-time Cross-tab & Cross-Device Sync ───
function notifyLeaveSync(payload: { type: string; leave?: ClassroomLeaveRequest; id?: string }) {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  try {
    const bc = new BroadcastChannel(BROADCAST_CHANNEL);
    bc.postMessage(payload);
    bc.close();
  } catch {}
}

export function subscribeToLeaveSync(
  callback: (payload: { type: string; leave?: ClassroomLeaveRequest; id?: string }) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let bc: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      bc = new BroadcastChannel(BROADCAST_CHANNEL);
      bc.onmessage = (ev) => {
        if (ev.data) callback(ev.data);
      };
    } catch {}
  }

  let active = true;
  let lastUpdatedAt = 0;

  const pollRemote = async () => {
    if (!active || typeof fetch !== "function") return;
    try {
      const res = await fetch("/api/leave", { cache: "no-store" });
      if (!res.ok || !active) return;
      const data = await res.json();
      if (typeof data?.updatedAt === "number" && data.updatedAt !== lastUpdatedAt) {
        lastUpdatedAt = data.updatedAt;
        if (Array.isArray(data.leaves)) {
          writeLeavesToLocalStorageSafely(data.leaves);
          callback({ type: "REMOTE_SYNC" });
        }
      }
    } catch {
      /* ignore */
    }
  };

  pollRemote();
  const timer = window.setInterval(pollRemote, 2500);

  return () => {
    active = false;
    window.clearInterval(timer);
    if (bc) bc.close();
  };
}
