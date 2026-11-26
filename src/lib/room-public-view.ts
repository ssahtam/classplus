// 📌 หน้าที่: ซ่อนเฉลยออกจากสถานะเกมสดที่ส่งออกจากเซิร์ฟเวอร์ (audit O1, 2026-11-22)
// - เดิม GET /state และ SSE /stream ของแข่งรถ ชักเย่อ ควิซสด ส่ง correctIndex/explanation ไปทุกเครื่อง → นักเรียนเปิด DevTools เห็นเฉลย
// - ทุกจุดที่สถานะออกจากเซิร์ฟเวอร์ (broadcast ของ store + GET + ข้อความแรกของ stream) ผ่านฟังก์ชันในไฟล์นี้
// - จอครูไม่พึ่งเฉลยจากเซิร์ฟเวอร์: แข่งรถ/ชักเย่อ ครูรับแค่รายชื่อนักเรียน, ควิซสดครูคงเฉลยของตัวเองไว้ (TeacherHostScreen)
// - ควิซสด: หลังครูกดเฉลย (REVEAL/PODIUM) ส่ง correctIndex ได้ตามปกติ — มือถือใช้แสดงผลถูก/ผิด

/** ค่าที่ใช้แทน correctIndex ที่ถูกซ่อน */
export const HIDDEN_ANSWER_INDEX = -1;

/** ตัด correctIndex + explanation ออกจากโจทย์หนึ่งข้อ */
export function hideQuestionAnswer<T>(question: T): T {
  if (!question || typeof question !== "object") return question;
  const copy = { ...(question as Record<string, unknown>) };
  delete copy.correctIndex;
  delete copy.explanation;
  return copy as T;
}

/** สถานะเกมที่มี currentQuestion (แข่งรถ ชักเย่อ) */
export function publicQuestionState<T>(state: T): T {
  if (!state || typeof state !== "object") return state;
  const s = state as Record<string, unknown>;
  if (!s.currentQuestion) return state;
  return { ...s, currentQuestion: hideQuestionAnswer(s.currentQuestion) } as T;
}

/** ห้องควิซสด: ซ่อนเฉลยระหว่างรอเริ่ม/กำลังตอบ */
export function publicQuizRoom<T>(room: T): T {
  if (!room || typeof room !== "object") return room;
  const r = room as Record<string, unknown>;
  if (r.phase !== "LOBBY" && r.phase !== "QUESTION") return room;
  const copy: Record<string, unknown> = { ...r, correctIndex: HIDDEN_ANSWER_INDEX };
  delete copy.explanation;
  return copy as T;
}

/** ข้อความ SSE ที่ store กระจาย: ซ่อนเฉลยในข้อความสถานะทุกแบบของ 3 เกม */
export function publicRoomPayload<T>(payload: T): T {
  if (!payload || typeof payload !== "object") return payload;
  const p = payload as Record<string, unknown>;
  if ((p.type === "ROOM_STATE" || p.type === "TUG_ROOM_STATE") && p.state) return { ...p, state: publicQuestionState(p.state) } as T;
  if (p.type === "room:state" && p.room) return { ...p, room: publicQuizRoom(p.room) } as T;
  return payload;
}
