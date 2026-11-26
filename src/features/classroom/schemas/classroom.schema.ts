import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Core Primitives & Enum Schemas
// ─────────────────────────────────────────────────────────────────────────────
export const AttendanceStatusSchema = z.enum(["present", "late", "leave", "absent"]).nullable();
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;

export const LeaveSubTypeSchema = z.enum(["ลากิจ", "ลาป่วย"]);
export type LeaveSubType = z.infer<typeof LeaveSubTypeSchema>;

export const ClassroomViewModeSchema = z.enum(["grid", "radial_stage", "seating", "table", "overview", "teams", "mascot_stage", "projector"]);
export type ClassroomViewMode = z.infer<typeof ClassroomViewModeSchema>;

export const StudentSortModeSchema = z.enum(["number", "points_desc", "name"]);
export type StudentSortMode = z.infer<typeof StudentSortModeSchema>;

export const AttendanceFilterSchema = z.enum(["all", "present", "absent", "leave", "late", "unchecked"]);
export type AttendanceFilter = z.infer<typeof AttendanceFilterSchema>;

export const RoutineTypeSchema = z.enum(["milk", "teeth", "lunch"]);
export type RoutineType = z.infer<typeof RoutineTypeSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// 2. Student Schemas
// ─────────────────────────────────────────────────────────────────────────────
export const StudentSchema = z.object({
  id: z.string().min(1, "Student ID is required"),
  classId: z.string().min(1, "Classroom ID is required"),
  name: z.string().trim().min(2, "ชื่อนักเรียนต้องมีความยาวอย่างน้อย 2 ตัวอักษร").max(100, "ชื่อยาวเกินไป"),
  number: z.coerce.number().int().positive("เลขที่ต้องเป็นจำนวนเต็มบวก"),
  studentCode: z.string().optional(),
  points: z.coerce.number().int().default(0),
  avatar: z.string().default("avatar-1"),
  photo: z.string().optional(),
  nickname: z.string().optional(),
  attendanceStatus: AttendanceStatusSchema.optional(),
  room: z.string().optional(),
});
export type Student = z.infer<typeof StudentSchema>;

export const CreateStudentSchema = z.object({
  classId: z.string().min(1, "กรุณาระบุห้องเรียน"),
  name: z.string().trim().min(2, "ชื่อ-นามสกุลต้องมีอย่างน้อย 2 ตัวอักษร").max(100),
  number: z.coerce.number().int().positive("เลขที่ต้องเป็นตัวเลขมากกว่า 0"),
  studentCode: z.string().optional(),
  avatar: z.string().optional().default("avatar-1"),
  photo: z.string().optional(),
  nickname: z.string().optional(),
  points: z.coerce.number().int().optional().default(0),
});
export type CreateStudentInput = z.input<typeof CreateStudentSchema>;

export const UpdateStudentSchema = CreateStudentSchema.partial().extend({
  id: z.string().min(1, "ID is required"),
});
export type UpdateStudentInput = z.input<typeof UpdateStudentSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// 3. Attendance & Event Schemas
// ─────────────────────────────────────────────────────────────────────────────
export const UpdateAttendanceSchema = z.object({
  studentId: z.string().min(1, "กรุณาระบุรหัสนักเรียน"),
  status: z.enum(["present", "late", "leave", "absent"]),
  leaveSubType: LeaveSubTypeSchema.optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "รูปแบบวันที่ต้องเป็น YYYY-MM-DD").optional(),
});
export type UpdateAttendanceInput = z.infer<typeof UpdateAttendanceSchema>;

export const BatchAttendanceSchema = z.object({
  classId: z.string().min(1, "กรุณาระบุห้องเรียน"),
  status: z.enum(["present", "late", "leave", "absent"]),
  studentIds: z.array(z.string().min(1)).min(1, "ต้องระบุรหัสนักเรียนอย่างน้อย 1 คน"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type BatchAttendanceInput = z.infer<typeof BatchAttendanceSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// 4. Points & Gamification Schemas
// ─────────────────────────────────────────────────────────────────────────────
export const AwardPointsSchema = z.object({
  mutationId: z.string().uuid().optional(),
  studentId: z.string().min(1, "กรุณาระบุรหัสนักเรียน"),
  amount: z.coerce.number().int().min(-50, "หักคะแนนสูงสุดได้ครั้งละ 50 คะแนน").max(50, "ให้คะแนนสูงสุดได้ครั้งละ 50 คะแนน"),
  reason: z.string().trim().min(1, "กรุณาระบุเหตุผลในการให้คะแนน").max(200, "เหตุผลยาวเกินไป"),
});
export type AwardPointsInput = z.infer<typeof AwardPointsSchema>;

export const AwardRoomPointsSchema = z.object({
  mutationId: z.string().uuid().optional(),
  classroomId: z.string().min(1, "กรุณาระบุรหัสห้องเรียน"),
  amount: z.coerce.number().int().min(-50, "หักคะแนนสูงสุดได้ครั้งละ 50 คะแนน").max(50, "ให้คะแนนสูงสุดได้ครั้งละ 50 คะแนน"),
  reason: z.string().trim().min(1, "กรุณาระบุเหตุผลในการให้คะแนน").max(200, "เหตุผลยาวเกินไป"),
});
export type AwardRoomPointsInput = z.infer<typeof AwardRoomPointsSchema>;

export const ToggleRoutineSchema = z.object({
  studentId: z.string().min(1, "กรุณาระบุรหัสนักเรียน"),
  routine: RoutineTypeSchema,
  completed: z.boolean().optional(),
});
export type ToggleRoutineInput = z.infer<typeof ToggleRoutineSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// 5. Assessment Schemas (Curriculum Standard)
// ─────────────────────────────────────────────────────────────────────────────
export const AssessmentRatingSchema = z.enum(["3", "2", "1", "0"]); // 3: ดีเยี่ยม, 2: ดี, 1: ผ่าน, 0: ปรับปรุง
export type AssessmentRating = z.infer<typeof AssessmentRatingSchema>;

export const BinaryStatusSchema = z.enum(["pass", "fail"]);
export type BinaryStatus = z.infer<typeof BinaryStatusSchema>;

export const ActivityAttendanceSchema = z.enum(["present", "absent", "leave", "late"]);
export type ActivityAttendance = z.infer<typeof ActivityAttendanceSchema>;

export const ActivityRecordSchema = z.object({
  attendance: ActivityAttendanceSchema.optional(),
  status: BinaryStatusSchema.optional(),
  rating: AssessmentRatingSchema.optional(),
  topic: z.string().optional(),
  note: z.string().optional(),
});
export type ActivityRecord = z.infer<typeof ActivityRecordSchema>;

export const PublicServiceRecordSchema = z.object({
  attendance: ActivityAttendanceSchema.optional(),
  hours: z.number().nonnegative().optional(),
  status: BinaryStatusSchema.optional(),
  activityName: z.string().optional(),
});
export type PublicServiceRecord = z.infer<typeof PublicServiceRecordSchema>;

export const HomeworkEvaluationSchema = z.object({
  status: z.enum(["submitted", "late", "missing", "excused"]).optional(),
  assignmentId: z.string().optional(),
  assignmentTitle: z.string().optional(),
  score: z.number().optional(),
});
export type HomeworkEvaluation = z.infer<typeof HomeworkEvaluationSchema>;

export const StudentAssessmentRecordSchema = z.object({
  reading: AssessmentRatingSchema.optional(),
  character: AssessmentRatingSchema.optional(),
  characterItems: z.record(z.coerce.number(), AssessmentRatingSchema).optional(),
  competency: AssessmentRatingSchema.optional(),
  competencyItems: z.record(z.coerce.number(), AssessmentRatingSchema).optional(),
  homework: z.union([
    z.enum(["submitted", "late", "missing", "excused"]),
    HomeworkEvaluationSchema,
  ]).optional(),
  health: z.enum(["good", "warning", "sick"]).optional(),
  guidance: z.union([BinaryStatusSchema, ActivityRecordSchema]).optional(),
  scout: z.union([BinaryStatusSchema, ActivityRecordSchema]).optional(),
  club: z.union([BinaryStatusSchema, ActivityRecordSchema]).optional(),
  public_service: PublicServiceRecordSchema.optional(),
  saving: z.number().nonnegative().optional(),
  assembly: ActivityAttendanceSchema.optional(),
});
export type StudentAssessmentRecord = z.infer<typeof StudentAssessmentRecordSchema>;
