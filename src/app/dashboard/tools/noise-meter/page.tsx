"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { NoiseMeterModal } from "@/components/tools/activities/NoiseMeterModal";
import { createClient } from "@/lib/supabase/client";
import { getStoredDemoStudents, saveStoredDemoStudents } from "@/lib/demo-classroom-data";
import { useBackNav } from "@/hooks/useBackNav";

interface Student {
  id: string;
  name: string;
  number?: number;
}

export default function NoiseMeterStandalonePage() {
  const router = useRouter();
  const backNav = useBackNav();
  const [isOpen, setIsOpen] = useState(true);
  const [students, setStudents] = useState<Student[]>(() => {
    const demo = getStoredDemoStudents();
    return demo.map((s, idx) => ({
      id: s.id,
      name: s.name,
      number: s.number ?? idx + 1,
    }));
  });

  // Load real students from active classroom or server store if available
  useEffect(() => {
    async function loadStudents() {
      try {
        const supabase = createClient();
        const { data: classrooms } = await supabase.from("classrooms").select("id").limit(1);
        if (classrooms && classrooms.length > 0) {
          const { data: dbStudents } = await supabase
            .from("students")
            .select("id, name, number")
            .eq("classroom_id", classrooms[0].id)
            .order("number", { ascending: true });
          if (dbStudents && dbStudents.length > 0) {
            setStudents(dbStudents);
            return;
          }
        }
      } catch {
        // fallback to server store
      }

      try {
        const res = await fetch("/api/classroom/students", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data) && json.data.length > 0) {
            setStudents(
              json.data.map((s: any, idx: number) => ({
                id: String(s.id),
                name: String(s.name),
                number: Number(s.number ?? idx + 1),
              }))
            );
          }
        }
      } catch {
        // use fallback students
      }
    }
    loadStudents();
  }, []);

  const handleClose = () => {
    setIsOpen(false);
    router.push(backNav.href);
  };

  const handleAwardScore = async (studentName: string, delta: number, reason: string) => {
    try {
      const student = students.find((s) => s.name === studentName) ?? students[0];
      if (!student) return;

      const stored = getStoredDemoStudents();
      const updated = stored.map((s) =>
        s.id === student.id || s.name === studentName
          ? { ...s, points: Math.max(0, (s.points ?? 0) + delta) }
          : s
      );
      saveStoredDemoStudents(updated);

      await fetch("/api/classroom/points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: String(student.id),
          amount: delta,
          reason: reason || "รักษาระดับเสียงในห้องเรียน",
        }),
      });
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] bg-white">
      <NoiseMeterModal
        isOpen={isOpen}
        onClose={handleClose}
        students={students}
        onAwardScore={handleAwardScore}
      />
    </div>
  );
}
