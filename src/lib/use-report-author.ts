"use client";

import { useEffect, useState } from "react";
import { resolveTeacherFieldsFromAuthMetadata } from "./lesson-plan-authorship";
import { createClient } from "./supabase/client";

export function useReportAuthor(userId: string | null | undefined) {
  const [author, setAuthor] = useState<{id: string; teacherName: string; schoolName: string} | null>(null);
  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setAuthor(user ? {id: user.id, ...resolveTeacherFieldsFromAuthMetadata(user.user_metadata)} : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return author?.id === userId ? author : null;
}
