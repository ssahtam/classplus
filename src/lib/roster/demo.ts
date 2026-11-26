// 📌 หน้าที่: รายชื่อห้อง/นักเรียนตัวอย่าง สำหรับโหมดเดโมที่ผู้ใช้เปิดเองแบบ explicit เท่านั้น
// ห้ามเรียกเพราะโหลดข้อมูลจริงไม่ได้ ไม่มี session หรือข้อมูลว่าง (SYSTEM-2 / PM ข้อ 1)
import { INITIAL_DEMO_CLASSROOMS, INITIAL_DEMO_STUDENTS } from "@/lib/demo-classroom-data";
import type { RosterResult, RosterRoomSummary } from "./types";

export function getExplicitDemoRoomSummaries(): RosterResult<RosterRoomSummary> {
  const data = INITIAL_DEMO_CLASSROOMS.map((room) => ({
    id: room.id,
    roomName: room.roomName,
    subjectName: room.subjectName,
    isHomeroom: room.isHomeroom === true,
    studentCount: INITIAL_DEMO_STUDENTS.filter((student) => student.classId === room.id).length,
  }));
  return { status: data.length ? "ready" : "empty", source: "demo", userId: null, data };
}
