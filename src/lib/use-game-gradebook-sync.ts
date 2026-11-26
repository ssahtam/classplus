// 📌 หน้าที่: hook ของปุ่มบันทึกคะแนนเกมลง ปพ.5 (SYSTEM-6A) — ส่งตัวตนที่ยืนยันแล้ว + Supabase client ให้ syncGameResultsToGradebook
// ผู้เรียก (ThunderRacingGame, TeacherHostScreen) ส่งเฉพาะชื่อเกมและผลผู้เล่น — ไม่ต้อง/ไม่สามารถส่ง userId หรือ studentId เอง
"use client";

import { useCallback, useState } from "react";
import { useAuthUserId } from "@/lib/auth-identity";
import { createClient } from "@/lib/supabase/client";
import { syncGameResultsToGradebook, type GamePlayerResult, type GameSyncOutcome } from "@/lib/game-gradebook-sync";

export function useGameGradebookSync() {
  const userId = useAuthUserId();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<GameSyncOutcome | null>(null);

  const sync = useCallback(
    async (gameTitle: string, players: GamePlayerResult[]): Promise<GameSyncOutcome | null> => {
      if (busy) return null;
      setBusy(true);
      try {
        const res = await syncGameResultsToGradebook({ client: createClient(), userId, gameTitle, players });
        setOutcome(res);
        return res;
      } catch {
        const res: GameSyncOutcome = { ok: false, reason: "room-error", message: "ตรวจห้องเรียนไม่สำเร็จ จึงยังไม่บันทึก" };
        setOutcome(res);
        return res;
      } finally {
        setBusy(false);
      }
    },
    [busy, userId]
  );

  return { sync, busy, outcome };
}
