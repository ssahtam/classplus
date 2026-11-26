"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePortalMode } from "@/components/student/PortalMode";
import StudentHomeworkPage from "./homework/page";
import { StudentJoinScreen } from "@/components/student/StudentJoinScreen";
import { StudentArenaScreen } from "@/components/student/StudentArenaScreen";
import type { StudentSession } from "@/components/student/student.types";

const SESSION_STORAGE_KEY = "teacher_hub_student_session_v1";

function StudentPageContent() {
  const verifiedPortal = usePortalMode();
  const searchParams = useSearchParams();
  const urlPin = searchParams?.get("pin") || "";
  const urlName = searchParams?.get("name") || "";
  const urlNo = searchParams?.get("no") ? Number(searchParams.get("no")) : undefined;
  const urlTab = (searchParams?.get("tab") as "quiz" | "homework" | "idcard" | null) || undefined;
  const urlAssignId = searchParams?.get("assignId") || searchParams?.get("assign") || undefined;

  const [session, setSession] = useState<StudentSession | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load existing session from localStorage if present
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SESSION_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.roomPin && parsed.studentName) {
          // If URL provides a DIFFERENT pin, let URL pin take precedence for joining new room
          if (!urlPin || urlPin === parsed.roomPin) {
            setSession(parsed);
          }
        }
      }
    } catch {
      /* ignore */
    } finally {
      setIsLoaded(true);
    }
  }, [urlPin]);

  const handleJoinSuccess = (newSession: StudentSession) => {
    setSession(newSession);
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    } catch {
      /* ignore */
    }
  };

  const handleUpdateSession = (updated: StudentSession) => {
    setSession(updated);
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      /* ignore */
    }
  };

  const handleLeaveClassroom = () => {
    setSession(null);
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  if (verifiedPortal && urlTab === "homework") return <StudentHomeworkPage />;
  if (!isLoaded) {
    return (
      <div className="min-h-screen w-full bg-[#FAF6EE] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-400 border-2 border-amber-500 shadow-md flex items-center justify-center animate-bounce">
            <span className="text-xl">🎒</span>
          </div>
          <p className="text-xs font-black text-amber-950">กำลังโหลดห้องเรียนสด...</p>
        </div>
      </div>
    );
  }

  if (session) {
    return (
      <StudentArenaScreen
        session={session}
        onUpdateSession={handleUpdateSession}
        onLeaveClassroom={handleLeaveClassroom}
        initialTab={urlTab}
        targetAssignId={urlAssignId}
      />
    );
  }

  return (
    <StudentJoinScreen
      initialPin={urlPin}
      initialName={urlName}
      initialNumber={urlNo}
      onJoinSuccess={handleJoinSuccess}
    />
  );
}

export default function StudentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#FAF6EE] flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400 border-2 border-amber-500 shadow-md flex items-center justify-center animate-bounce">
              <span className="text-xl">🎒</span>
            </div>
            <p className="text-xs font-black text-amber-950">กำลังเชื่อมต่อ Class+...</p>
          </div>
        </div>
      }
    >
      <StudentPageContent />
    </Suspense>
  );
}
