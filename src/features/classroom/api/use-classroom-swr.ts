import useSWR from "swr";
import { useCallback } from "react";
import type { Student, AttendanceStatus } from "../types";
import {
  fetchClassroomStudents,
  postUpdateAttendance,
  postAwardPoints,
  postCreateStudent,
} from "./classroom-client";

/**
 * Custom SWR hook managing Server State for Classroom Students.
 * Keeps server state synced, provides background revalidation, and executes optimistic updates.
 */
export function useClassroomStudents(classroomId: string = "demo-room-1") {
  const swrKey = classroomId ? `/api/classroom/students?classId=${classroomId}` : null;

  const {
    data: students = [],
    error,
    isLoading,
    isValidating,
    mutate,
  } = useSWR<Student[]>(
    swrKey,
    () => fetchClassroomStudents(classroomId),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 5000,
    }
  );

  // Optimistic Attendance Update
  const updateAttendance = useCallback(
    async (studentId: string, status: Exclude<AttendanceStatus, null>) => {
      // 1. Optimistic update in SWR cache
      await mutate(
        (current = []) =>
          current.map((s) =>
            String(s.id) === String(studentId)
              ? { ...s, attendanceStatus: status }
              : s
          ),
        { revalidate: false }
      );

      // 2. Perform async network request
      try {
        await postUpdateAttendance({ studentId: String(studentId), status });
      } catch (err) {
        // Rollback on failure
        await mutate();
        throw err;
      }
    },
    [mutate]
  );

  // Optimistic Points Award
  const awardPoints = useCallback(
    async (studentId: string, amount: number, reason: string = "คะแนนพฤติกรรม") => {
      // 1. Optimistic update in SWR cache
      await mutate(
        (current = []) =>
          current.map((s) =>
            String(s.id) === String(studentId)
              ? { ...s, points: Math.max(0, (s.points ?? 0) + amount) }
              : s
          ),
        { revalidate: false }
      );

      // 2. Perform async network request
      try {
        await postAwardPoints({ studentId: String(studentId), amount, reason });
      } catch (err) {
        await mutate();
        throw err;
      }
    },
    [mutate]
  );

  // Add Student
  const addStudent = useCallback(
    async (newStudent: { name: string; number: number; avatar?: string }) => {
      const created = await postCreateStudent({
        classId: classroomId,
        name: newStudent.name,
        number: newStudent.number,
        avatar: newStudent.avatar || "avatar-1",
        points: 0,
      });

      await mutate((current = []) => [...current, created], { revalidate: true });
      return created;
    },
    [classroomId, mutate]
  );

  return {
    students,
    isLoading,
    isValidating,
    isError: Boolean(error),
    error,
    mutate,
    updateAttendance,
    awardPoints,
    addStudent,
  };
}
