export * from "../schemas/classroom.schema";
export {
  CHARACTER_ITEMS,
  COMPETENCY_ITEMS,
  type HomeworkStatus,
  type HealthStatus,
} from "@/app/dashboard/classroom/types/assessments";

export interface ClassroomInfo {
  id: string;
  roomName: string;
  subjectName: string;
  totalStudents?: number;
  academicYear?: string;
  term?: string;
}

export interface SeatingLayoutConfig {
  rows: number;
  cols: number;
}
