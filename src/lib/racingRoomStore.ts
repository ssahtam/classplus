import { generateUniquePin } from './roomPinHelper';
import { publicRoomPayload } from "@/lib/room-public-view";

export interface RoomPlayerSummary {
  id: string;
  name: string;
  vehicle: 'tricycle' | 'gokart';
  lane: number;
  speedKmh: number;
  rank: number;
  combo: number;
  accuracyPct: number;
  distanceMeters: number;
  progressPct: number;
  isNitro: boolean;
  lastAnswerStatus: 'idle' | 'correct' | 'wrong';
  lastCallout: string;
  finishTime?: number | null;
}

export interface RoomState {
  roomPin: string;
  phase: 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';
  currentQuestion: {
    id: string;
    subject: 'math' | 'thai' | 'science';
    subjectLabel: string;
    prompt: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation?: string;
  } | null;
  playerStats: {
    name: string;
    vehicle: 'tricycle' | 'gokart';
    lane: number;
    speedKmh: number;
    rank: number;
    combo: number;
    accuracyPct: number;
    distanceMeters: number;
    progressPct: number;
    isNitro: boolean;
    lastAnswerStatus: 'idle' | 'correct' | 'wrong';
    lastCallout: string;
  };
  players?: RoomPlayerSummary[];
  joinedCount?: number;
  updatedAt: number;
}

type ClientCallback = (data: string) => void;

interface GlobalRacingStore {
  rooms: Map<string, RoomState>;
  subscribers: Map<string, Set<ClientCallback>>;
  closedPins: Map<string, number>;
  /** นักเรียนที่ถูกนำออก/ออกเองต่อห้อง — กันสแนปช็อตเก่าของจอครูส่งกลับมาแล้ว "ฟื้นคืนชีพ" */
  removedStudents?: Map<string, Set<string>>;
  /** ข้อที่ตรวจแล้วต่อห้อง: `${questionId}:${studentId}` (ตอบซ้ำไม่บอกผล กันไล่เดาเฉลย) */
  gradedAnswers?: Map<string, Set<string>>;
  lastCleanupTime: number;
}

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 ชั่วโมง (หมดอายุเพื่อคืน Memory ไม่ให้เซิร์ฟเวอร์เต็ม)
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // เช็คทุก 10 นาที

const g = globalThis as unknown as { __racingRoomStore?: GlobalRacingStore };
if (!g.__racingRoomStore) {
  g.__racingRoomStore = {
    rooms: new Map(),
    subscribers: new Map(),
    closedPins: new Map(),
    lastCleanupTime: Date.now()
  };
}
if (!g.__racingRoomStore.closedPins) {
  g.__racingRoomStore.closedPins = new Map();
}
if (!g.__racingRoomStore.removedStudents) {
  g.__racingRoomStore.removedStudents = new Map();
}
if (!g.__racingRoomStore.gradedAnswers) {
  g.__racingRoomStore.gradedAnswers = new Map();
}

export const racingStore = g.__racingRoomStore;

/**
 * ฟังก์ชันเก็บขยะและคืน Memory อัตโนมัติ (Garbage Collection)
 * ป้องกัน Memory Leak ในระยะยาวเมื่อมีครูเปิดห้องเรียนหลายร้อยห้อง
 */
export function cleanupStaleRacingRooms() {
  const now = Date.now();
  for (const [pin, room] of racingStore.rooms.entries()) {
    if (now - (room.updatedAt || 0) > ROOM_TTL_MS) {
      racingStore.rooms.delete(pin);
      racingStore.subscribers.delete(pin);
      racingStore.removedStudents?.delete(pin);
      racingStore.gradedAnswers?.delete(pin);
    }
  }
  for (const [pin, closedAt] of racingStore.closedPins.entries()) {
    if (now - closedAt > 60 * 60 * 1000) {
      racingStore.closedPins.delete(pin);
    }
  }
  racingStore.lastCleanupTime = now;
}

function maybeTriggerCleanup() {
  if (Date.now() - (racingStore.lastCleanupTime || 0) > CLEANUP_INTERVAL_MS) {
    cleanupStaleRacingRooms();
  }
}

export function isRacingRoomClosed(pin: string): boolean {
  const clean = pin.trim();
  if (!clean) return false;
  const closedAt = racingStore.closedPins.get(clean);
  if (!closedAt) return false;
  if (Date.now() - closedAt < 60 * 60 * 1000) {
    return true;
  }
  racingStore.closedPins.delete(clean);
  return false;
}

export function closeRacingRoom(pin: string) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean) return;

  racingStore.closedPins.set(clean, Date.now());
  broadcastAction(clean, { type: 'ROOM_CLOSED', pin: clean });
  racingStore.rooms.delete(clean);
  racingStore.subscribers.delete(clean);
  racingStore.removedStudents?.delete(clean);
  racingStore.gradedAnswers?.delete(clean);
}

export function getActiveRacingRoomPins(): string[] {
  maybeTriggerCleanup();
  return Array.from(racingStore.rooms.keys());
}

/**
 * สร้างห้องเกมใหม่พร้อมรหัส PIN ที่ไม่ชนกับห้องอื่น
 */
export function createRacingRoom(customPin?: string): string {
  maybeTriggerCleanup();
  const pin = customPin && customPin.trim()
    ? customPin.trim()
    : generateUniquePin(racingStore.rooms.keys());

  const initial: RoomState = {
    roomPin: pin,
    phase: 'TITLE_MENU',
    currentQuestion: null,
    playerStats: {
      name: 'นักเรียนสายฟ้า',
      vehicle: 'tricycle',
      lane: 1,
      speedKmh: 45,
      rank: 1,
      combo: 0,
      accuracyPct: 100,
      distanceMeters: 0,
      progressPct: 0,
      isNitro: false,
      lastAnswerStatus: 'idle',
      lastCallout: 'พร้อมสตาร์ท!'
    },
    updatedAt: Date.now()
  };

  racingStore.rooms.set(pin, initial);
  return pin;
}

export function getRoom(pin: string): RoomState | null {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean || isRacingRoomClosed(clean)) {
    return null;
  }
  const room = racingStore.rooms.get(clean) ?? null;
  if (!room) return null;

  // 🛡️ ปิดห้องอัตโนมัติเฉพาะเมื่อไม่มีความเคลื่อนไหวนานเกิน 30 นาที (ป้องกันห้องค้างข้ามคาบ)
  const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
  if (room.updatedAt && Date.now() - room.updatedAt > INACTIVITY_TIMEOUT_MS) {
    closeRacingRoom(clean);
    return null;
  }
  return room;
}

/**
 * ตรวจคำตอบนักเรียนฝั่งเซิร์ฟเวอร์ (audit O1: มือถือไม่ได้รับเฉลยแล้ว) → true/false ให้มือถือแสดงผลทันที
 * ตอบข้อเดิมซ้ำ / ไม่มีโจทย์ → null (ไม่บอกผล) · คะแนนจริงยังคิดที่จอครูเหมือนเดิม
 */
export function gradeRacingAnswer(pin: string, studentId: string, choiceIndex: number): boolean | null {
  const room = getRoom(pin);
  const q = room?.currentQuestion;
  if (!q || typeof q.correctIndex !== "number" || !studentId || !Number.isInteger(choiceIndex)) return null;
  const map = racingStore.gradedAnswers!;
  let set = map.get(pin.trim());
  if (!set) {
    set = new Set();
    map.set(pin.trim(), set);
  }
  const key = `${q.id}:${studentId}`;
  if (set.has(key)) return null;
  if (set.size > 5000) set.clear();
  set.add(key);
  return choiceIndex === q.correctIndex;
}

function removedSetFor(pin: string): Set<string> {
  const map = racingStore.removedStudents!;
  let set = map.get(pin);
  if (!set) {
    set = new Set();
    map.set(pin, set);
  }
  return set;
}

export function updateRoomState(pin: string, state: RoomState & { replaceStudents?: boolean }) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean) return;

  racingStore.closedPins.delete(clean);
  const existing = racingStore.rooms.get(clean);
  type StudentMap = Record<string, unknown>;
  const withStudents = (x: unknown) => (x as { students?: StudentMap } | undefined)?.students;
  const existingStudents: StudentMap = withStudents(existing) || {};
  const incomingStudents: StudentMap | undefined = withStudents(state);
  const removed = removedSetFor(clean);

  let finalStudents: StudentMap;
  if (state.replaceStudents) {
    // มาจาก /join (เซิร์ฟเวอร์เป็นคนเขียน) — id ที่หายไปคือรายการชื่อซ้ำที่ถูกแทน
    finalStudents = { ...(incomingStudents || {}) };
    for (const id of Object.keys(existingStudents)) if (!(id in finalStudents)) removed.add(id);
    for (const id of Object.keys(finalStudents)) removed.delete(id);
  } else if (incomingStudents !== undefined) {
    // จอครูส่งสแนปช็อตทั้งห้อง: ใช้ค่าล่าสุดของครู + คงนักเรียนที่เพิ่งเข้าห้องบนเซิร์ฟเวอร์ (ครูยังไม่เห็น)
    // เดิมแทนทั้งก้อน → นักเรียนที่เข้าพร้อมกันหายจากห้อง (บัคตรวจ 2026-11-21)
    finalStudents = {};
    for (const [id, st] of Object.entries(existingStudents)) if (!removed.has(id)) finalStudents[id] = st;
    for (const [id, st] of Object.entries(incomingStudents || {})) if (!removed.has(id)) finalStudents[id] = st;
  } else {
    finalStudents = existingStudents;
  }

  const updated: RoomState = {
    ...state,
    roomPin: clean,
    updatedAt: Date.now(),
    students: finalStudents,
  } as any;
  racingStore.rooms.set(clean, updated);
  broadcast(clean, { type: 'ROOM_STATE', state: updated });
}

export function removeStudentFromRacingRoom(pin: string, studentId: string) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean) return;
  removedSetFor(clean).add(studentId);
  const room = racingStore.rooms.get(clean);
  if (room && (room as any).students) {
    delete (room as any).students[studentId];
    broadcast(clean, { type: 'ROOM_STATE', state: room });
  }
}

export function clearAllStudentsFromRacingRoom(pin: string) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean) return;
  const room = racingStore.rooms.get(clean);
  if (room) {
    for (const id of Object.keys((room as any).students || {})) removedSetFor(clean).add(id);
    (room as any).students = {};
    broadcast(clean, { type: 'ROOM_STATE', state: room });
  }
}

export function broadcastAction(pin: string, action: unknown) {
  broadcast(pin, {
    type: 'STUDENT_ACTION',
    action,
    timestamp: Date.now()
  });
}

export function subscribeToRoom(pin: string, callback: ClientCallback): () => void {
  if (!racingStore.subscribers.has(pin)) {
    racingStore.subscribers.set(pin, new Set());
  }
  const set = racingStore.subscribers.get(pin)!;
  set.add(callback);
  return () => {
    set.delete(callback);
    if (set.size === 0) {
      racingStore.subscribers.delete(pin);
    }
  };
}

export function broadcast(pin: string, payload: unknown) {
  const set = racingStore.subscribers.get(pin);
  if (!set || set.size === 0) return;
  const raw = `data: ${JSON.stringify(publicRoomPayload(payload))}\n\n`; // O1: ไม่ส่งเฉลยไปมือถือ
  for (const cb of set) {
    try {
      cb(raw);
    } catch {
      set.delete(cb);
    }
  }
}
