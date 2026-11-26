// 📌 หน้าที่: ปุ่ม "บันทึกคะแนนลง ปพ.5" ของเกมห้องเรียน (SYSTEM-6A) — ตัวตน + ห้อง + รายชื่อที่ตรวจแล้วก่อนเขียน
// - บัญชี: userId จาก AuthIdentityProvider (ไม่มี = ไม่เขียน)
// - ห้อง: ค่าห้องที่จำไว้ของบัญชีเป็นเพียงตัวเลือก → ตรวจเจ้าของ + โหลดรายชื่อครบทุกหน้าผ่าน listStudents ทุกครั้ง
// - ผู้เล่น: player.id ของเกม (สุ่มบนเครื่องนักเรียน/บอท/รถของครู) ไม่ใช่รหัสนักเรียน และไม่เดาจากชื่อ
//   เขียนได้เฉพาะผู้เล่นที่ครูผูกกับรหัสนักเรียนไว้ (links) และรหัสนั้นอยู่ในรายชื่อห้องจริง
//   ยังไม่มีผู้เล่นที่ผูกได้ → แจ้งเหตุผล ไม่เขียนอะไร และไม่รายงานว่าซิงค์สำเร็จ
// - สูตรคะแนนเดิมอยู่ใน syncGameScoresToPP5 (ส่งผู้เล่นทุกคนเพื่อคงฐานคะแนนสูงสุดเดิม แต่ใส่ studentId เฉพาะคนที่ผูกแล้ว)
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeAuthUserId } from "@/lib/auth-identity";
import { browserStorage, type StorageLike } from "@/lib/account-storage/account-storage";
import { readAccountActiveRoom } from "@/lib/account-storage/teacher-work-store";
import { listStudents } from "@/lib/roster";
import { syncGameScoresToPP5 } from "@/lib/gradebook-sync";

export interface GamePlayerResult {
  /** รหัสผู้เล่นในเกม — ไม่ใช่รหัสนักเรียน */
  playerId: string;
  name: string;
  score: number;
}

export type GameSyncFailure = "no-players" | "unauthenticated" | "no-room" | "room-error" | "not-linked" | "write-failed";

export type GameSyncOutcome =
  | { ok: true; syncedCount: number; unlinkedCount: number; message: string }
  | { ok: false; reason: GameSyncFailure; message: string };

export async function syncGameResultsToGradebook({
  client,
  userId: rawUserId,
  gameTitle,
  players,
  links = new Map(),
  storage = browserStorage(),
}: {
  client: SupabaseClient;
  userId: string | null | undefined;
  gameTitle: string;
  players: GamePlayerResult[];
  /** ครูผูก playerId → studentId ไว้เอง (ยังไม่มีหน้าผูกในชุดนี้ = ว่าง) */
  links?: ReadonlyMap<string, string>;
  storage?: StorageLike | null;
}): Promise<GameSyncOutcome> {
  if (!players.length) return { ok: false, reason: "no-players", message: "ยังไม่มีผู้เล่นในรอบนี้ จึงไม่มีคะแนนให้บันทึก" };
  const userId = normalizeAuthUserId(rawUserId);
  if (!userId) return { ok: false, reason: "unauthenticated", message: "ต้องเข้าสู่ระบบบัญชีครูก่อนบันทึกคะแนนเกมลง ปพ.5" };

  const roomId = readAccountActiveRoom(userId, storage);
  if (!roomId) {
    return { ok: false, reason: "no-room", message: "ยังไม่ได้เลือกห้องเรียนของบัญชีนี้ — เลือกห้องที่หน้าห้องเรียนหรือสมุดคะแนนก่อน จึงยังไม่บันทึก" };
  }
  const roster = await listStudents(client, [roomId], { expectedUserId: userId });
  if (roster.status === "unauthenticated") return { ok: false, reason: "unauthenticated", message: "ต้องเข้าสู่ระบบบัญชีครูก่อนบันทึกคะแนนเกมลง ปพ.5" };
  if (roster.status === "forbidden") return { ok: false, reason: "no-room", message: "ห้องที่จำไว้ไม่อยู่ในบัญชีนี้ — เลือกห้องใหม่ก่อน จึงยังไม่บันทึก" };
  if (roster.status === "error") return { ok: false, reason: "room-error", message: `ตรวจรายชื่อนักเรียนไม่สำเร็จ จึงยังไม่บันทึก (${roster.message || "ลองใหม่"})` };

  const rosterIds = new Set(roster.data.filter((s) => s.roomId === roomId).map((s) => s.id));
  const verified = new Map<string, string>();
  for (const p of players) {
    const studentId = links.get(p.playerId);
    if (studentId && rosterIds.has(studentId)) verified.set(p.playerId, studentId);
  }
  const unlinkedCount = players.length - verified.size;
  if (verified.size === 0) {
    return {
      ok: false,
      reason: "not-linked",
      message: `ผู้เล่น ${players.length} คนยังไม่ได้ผูกกับรายชื่อนักเรียนของห้อง (เข้าร่วมด้วยชื่อในเกม ไม่ใช่รหัสนักเรียน) จึงยังไม่บันทึกคะแนนลง ปพ.5`,
    };
  }

  try {
    const res = syncGameScoresToPP5({
      userId,
      classroomId: roomId,
      gameTitle,
      players: players.map((p) => ({ name: p.name, score: p.score, studentId: verified.get(p.playerId) })),
      storage,
    });
    if (!res.success) return { ok: false, reason: "write-failed", message: "บันทึกคะแนนเกมไม่สำเร็จ" };
    const skipped = unlinkedCount ? ` · ไม่บันทึก ${unlinkedCount} คนที่ยังไม่ผูกรายชื่อ` : "";
    return { ok: true, syncedCount: res.syncedCount, unlinkedCount, message: `บันทึกเข้า ปพ.5 แล้ว ${res.syncedCount} คน${skipped}` };
  } catch (err) {
    return { ok: false, reason: "write-failed", message: `บันทึกคะแนนเกมไม่สำเร็จ: ${(err as Error).message}` };
  }
}
