// 📌 หน้าที่: ทางเข้าเดียวของ Roster contract (ห้อง/นักเรียน) — ผู้เรียกห้าม query classrooms/students เอง
export type {
  RosterOptions,
  RosterResult,
  RosterRoom,
  RosterRoomSummary,
  RosterSource,
  RosterStatus,
  RosterStudent,
} from "./types";
export { listRooms, listStudents, listRoomSummaries, resolveRosterUser, verifiedStudentScope, ROSTER_UUID_REGEX } from "./roster";
export type { VerifiedStudentScope } from "./roster";
export { getExplicitDemoRoomSummaries } from "./demo";
