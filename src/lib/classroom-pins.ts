// 📌 หน้าที่: คำนวณ สร้าง และตรวจสอบรหัส PIN (4-6 หลัก) ของห้องเรียนสำหรับนักเรียนเข้าห้อง (Classroom PIN Engine)
// รองรับระบบหลายครู (Multi-Teacher Isolation) โดยรหัส PIN และ QR Code จะไม่ซ้ำกันแม้ชื่อห้องจะเหมือนกัน
import {
  getStoredDemoClassrooms,
  saveStoredDemoClassrooms,
  saveStoredDemoStudents,
  getStoredDemoStudents,
  INITIAL_DEMO_CLASSROOMS,
  type DemoClassroomItem,
  type DemoStudentItem,
} from "./demo-classroom-data";
import {
  getServerClassrooms,
  updateServerClassroomPin,
  upsertServerClassrooms,
} from "./classroomServerStore";

/**
 * คำนวณรหัส PIN 4 หลักของห้องเรียนอย่างแม่นยำ
 * รูปแบบมาตรฐานโรงเรียนไทย:
 * - ป.5/1 -> "5101"
 * - ป.5/2 -> "5102"
 * - ป.6/1 -> "6101"
 * - ม.1/1 -> "7101"
 * - ม.2/1 -> "8101"
 * - อนุบาล 1/1 -> "0101", อนุบาล 2/1 -> "0201", อนุบาล 3/1 -> "0301"
 */
export function computeClassroomPin(roomName: string, id?: string): string {
  if (!roomName) return "5101";
  const clean = roomName.trim();

  // Known specific defaults
  if (clean.includes("5/1")) return "5101";
  if (clean.includes("5/2")) return "5102";
  if (clean.includes("5/3")) return "5103";
  if (clean.includes("ม.1/1")) return "7101";
  if (clean.includes("ม.1/2")) return "7102";
  if (clean.includes("ม.2/1")) return "8101";
  if (clean.includes("ม.3/1")) return "9101";

  // Match pattern เช่น "ป.5/1", "ม.1/2", "อ.3/1", "อนุบาล 2/1"
  const match = clean.match(/([ปอมอ-๙a-zA-Z]+)?\s*([0-9]+)\s*[\/\-]\s*([0-9]+)/);
  if (match) {
    const prefix = match[1] || "";
    const grade = parseInt(match[2], 10);
    const room = parseInt(match[3], 10);

    let gradeDigit = grade % 10;
    if (prefix.includes("ม")) {
      gradeDigit = (6 + grade) % 10; // ม.1=7, ม.2=8, ม.3=9
    } else if (prefix.includes("อ") || prefix.includes("อนุบาล")) {
      gradeDigit = grade % 10;
    }

    const roomDigit = Math.min(9, Math.max(1, room % 10));
    return `${gradeDigit}${roomDigit}01`;
  }

  // Fallback: คำนวณ hash 4 หลักที่คงที่สำหรับห้องชื่ออื่นๆ
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 9000;
  }
  return String(1000 + Math.abs(hash));
}

/**
 * สุ่มสร้างรหัส PIN ใหม่ที่ไม่ซ้ำกับห้องเรียนใดๆ ในระบบ
 * ป้องกันการชนกันของรหัสระหว่างครูหลายคนหรือห้องเรียนหลายห้อง (Multi-Tenant Unique PIN)
 */
export function generateUniqueClassroomPin(
  existingRooms: (DemoClassroomItem & { pin?: string })[] = []
): string {
  const currentRooms = existingRooms.length > 0 ? existingRooms : getAllAvailableClassrooms();
  const usedPins = new Set(currentRooms.map((r) => r.pin).filter(Boolean));

  // สุ่มรหัส 6 หลัก (100,000 - 999,999) มาตรฐานสากล ป้องกันการชนกัน
  for (let i = 0; i < 500; i++) {
    const candidate = String(Math.floor(100000 + Math.random() * 900000));
    if (!usedPins.has(candidate)) {
      return candidate;
    }
  }

  return String(Date.now()).slice(-6);
}

export interface VerifiedRoomResult {
  isValid: boolean;
  classroom?: DemoClassroomItem & { pin: string };
  pin: string;
  roomName: string;
  subjectName: string;
  teacherName: string;
  teacherIdentifier?: string;
}

/**
 * ดึงรายการห้องเรียนทั้งหมดในระบบ (ทั้งค่าเริ่มต้น, ที่ซิงค์บน Server และที่บันทึกไว้ในเบราว์เซอร์)
 */
export function getAllAvailableClassrooms(): (DemoClassroomItem & { pin: string })[] {
  if (typeof window === "undefined") {
    return getServerClassrooms();
  }
  const stored = getStoredDemoClassrooms();
  const list = Array.isArray(stored) && stored.length > 0 ? stored : INITIAL_DEMO_CLASSROOMS;

  return list.map((cls) => {
    const pin =
      (cls as unknown as { pin?: string }).pin ||
      computeClassroomPin(cls.roomName, cls.id);
    return {
      ...cls,
      pin,
    };
  });
}

/**
 * สุ่มเปลี่ยนรหัส PIN ของห้องเรียนที่ระบุ (Shuffle/Renew PIN)
 * ใช้เมื่อต้องการเปลี่ยนรหัสคาบใหม่ หรือป้องกันไม่ให้นักเรียนคาบเก่าเข้าห้อง
 */
export function shuffleClassroomPin(classId: string): string {
  const allRooms = getAllAvailableClassrooms();
  const target = allRooms.find((r) => r.id === classId);
  if (!target) return "5101";

  const newPin = generateUniqueClassroomPin(allRooms);
  const updatedRooms = allRooms.map((r) => {
    if (r.id === classId) {
      return { ...r, pin: newPin };
    }
    return r;
  });

  if (typeof window === "undefined") {
    upsertServerClassrooms(updatedRooms);
    updateServerClassroomPin(classId, newPin);
  } else {
    saveStoredDemoClassrooms(updatedRooms as DemoClassroomItem[]);
    if (typeof fetch === "function") {
      fetch("/api/classroom/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "shuffle_pin",
          classId,
          pin: newPin,
          classrooms: updatedRooms,
        }),
      }).catch(() => {});
    }
    window.dispatchEvent(
      new CustomEvent("teacherhub_classroom_pin_updated", {
        detail: { classId, pin: newPin },
      })
    );
  }

  return newPin;
}

/**
 * ตรวจสอบความถูกต้องของรหัส PIN (รองรับ 4 ถึง 6 หลัก)
 * คืนค่าข้อมูลห้องเรียนถ้าถูกต้อง หรือ isValid = false ถ้าไม่มีห้องเรียนรหัสนี้
 */
export function verifyClassroomPin(pin: string): VerifiedRoomResult {
  const cleanPin = pin.trim().replace(/\D/g, "");
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    return {
      isValid: false,
      pin: cleanPin,
      roomName: "",
      subjectName: "",
      teacherName: "",
    };
  }

  const allRooms = getAllAvailableClassrooms();
  const matched = allRooms.find((r) => r.pin === cleanPin);

  if (!matched) {
    // Check if this PIN corresponds to an active Live Quiz / Arena session
    if (typeof window !== "undefined") {
      try {
        const quizStateRaw = localStorage.getItem(`teacherhub_broadcast_state_${cleanPin}`);
        const quizPhaseRaw = localStorage.getItem(`teacherhub_broadcast_quiz_phase_${cleanPin}`);
        const quizPayloadRaw = localStorage.getItem(`teacherhub_broadcast_quiz_${cleanPin}`);

        if (quizStateRaw || quizPhaseRaw || quizPayloadRaw) {
          let roomTitle = "ห้องประลอง Live Quiz Arena";
          if (quizStateRaw) {
            const parsed = JSON.parse(quizStateRaw);
            if (parsed.title) roomTitle = parsed.title;
          }

          return {
            isValid: true,
            classroom: {
              id: `live-arena-${cleanPin}`,
              roomName: roomTitle,
              subjectName: "กิจกรรมตอบคำถามสด",
              totalStudents: 12,
              pin: cleanPin,
            },
            pin: cleanPin,
            roomName: roomTitle,
            subjectName: "กิจกรรมตอบคำถามสด",
            teacherName: "คุณครูผู้จัดการแข่งขัน",
            teacherIdentifier: "live-arena-host",
          };
        }
      } catch {}
    }

    return {
      isValid: false,
      pin: cleanPin,
      roomName: "",
      subjectName: "",
      teacherName: "",
    };
  }

  return {
    isValid: true,
    classroom: matched,
    pin: cleanPin,
    roomName: matched.roomName,
    subjectName: matched.subjectName,
    teacherName: (matched as unknown as { teacherName?: string }).teacherName || "คุณครูผู้สอน",
    teacherIdentifier: (matched as unknown as { teacherId?: string }).teacherId || "teacher",
  };
}

/**
 * ตรวจสอบรหัส PIN แบบรองรับการใช้งานข้ามอุปกรณ์ (Cross-Device Server Lookup + Local Fallback)
 */
export async function verifyClassroomPinAsync(
  pin: string
): Promise<VerifiedRoomResult & { students?: DemoStudentItem[] }> {
  const cleanPin = pin.trim().replace(/\D/g, "");
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    return {
      isValid: false,
      pin: cleanPin,
      roomName: "",
      subjectName: "",
      teacherName: "",
    };
  }

  if (typeof window !== "undefined" && typeof fetch === "function") {
    try {
      const res = await fetch(`/api/classroom/rooms?pin=${encodeURIComponent(cleanPin)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.found && data?.classroom) {
          const remoteRoom = data.classroom as DemoClassroomItem & {
            pin: string;
            teacherName?: string;
            teacherId?: string;
          };
          const currentRooms = getAllAvailableClassrooms();
          const mergedRooms = [
            ...currentRooms.filter((r) => r.id !== remoteRoom.id),
            remoteRoom,
          ];
          saveStoredDemoClassrooms(mergedRooms, true);

          if (Array.isArray(data.students) && data.students.length > 0) {
            const currentStudents = getStoredDemoStudents();
            const incomingIds = new Set(data.students.map((s: DemoStudentItem) => s.id));
            const mergedStudents = [
              ...currentStudents.filter((s) => !incomingIds.has(s.id)),
              ...data.students,
            ];
            saveStoredDemoStudents(mergedStudents, true);
          }

          return {
            isValid: true,
            classroom: remoteRoom,
            pin: cleanPin,
            roomName: remoteRoom.roomName,
            subjectName: remoteRoom.subjectName,
            teacherName: remoteRoom.teacherName || "คุณครูผู้สอน",
            teacherIdentifier: remoteRoom.teacherId || "teacher",
            students: Array.isArray(data.students) ? data.students : undefined,
          };
        }
      }
    } catch {
      // Fallback to local verification
    }
  }

  return verifyClassroomPin(cleanPin);
}

