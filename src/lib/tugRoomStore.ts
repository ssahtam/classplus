import { QuizQuestion, StudentPlayer, TeamId, assignStudentToTeam } from '@/lib/tug-of-war/rules';
import { generateUniquePin } from './roomPinHelper';
import { publicRoomPayload } from "@/lib/room-public-view";

export interface TugRoomState {
  roomPin: string;
  phase: 'title' | 'playing' | 'paused' | 'gameover';
  roundNumber: number;
  flagPosition: number;
  currentQuestion: QuizQuestion | null;
  redTeam: { name: string; score: number; count: number };
  blueTeam: { name: string; score: number; count: number };
  players: StudentPlayer[];
  maxPerTeam: number;
  winner: TeamId | null;
  lastFeedback?: {
    team: TeamId;
    correct: boolean;
    choiceIndex: number;
    message: string;
  } | null;
  updatedAt: number;
}

type ClientCallback = (data: string) => void;

interface GlobalTugStore {
  rooms: Map<string, TugRoomState>;
  subscribers: Map<string, Set<ClientCallback>>;
  closedPins: Map<string, number>;
  lastCleanupTime: number;
}

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 ชั่วโมง (ล้างห้องที่ไม่ได้เคลื่อนไหว ป้องกัน Memory รั่ว)
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // เช็คทุก 10 นาที

const g = globalThis as unknown as { __tugRoomStore?: GlobalTugStore };
if (!g.__tugRoomStore) {
  g.__tugRoomStore = {
    rooms: new Map(),
    subscribers: new Map(),
    closedPins: new Map(),
    lastCleanupTime: Date.now()
  };
}
if (!g.__tugRoomStore.closedPins) {
  g.__tugRoomStore.closedPins = new Map();
}

export const tugStore = g.__tugRoomStore;

/**
 * ฟังก์ชันเก็บขยะและคืน Memory อัตโนมัติ (Garbage Collection)
 */
export function cleanupStaleTugRooms() {
  const now = Date.now();
  for (const [pin, room] of tugStore.rooms.entries()) {
    if (now - (room.updatedAt || 0) > ROOM_TTL_MS) {
      tugStore.rooms.delete(pin);
      tugStore.subscribers.delete(pin);
    }
  }
  for (const [pin, closedAt] of tugStore.closedPins.entries()) {
    if (now - closedAt > 60 * 60 * 1000) {
      tugStore.closedPins.delete(pin);
    }
  }
  tugStore.lastCleanupTime = now;
}

export function isTugRoomClosed(pin: string): boolean {
  const clean = pin.trim();
  if (!clean) return false;
  if (tugStore.rooms.has(clean)) {
    tugStore.closedPins.delete(clean);
    return false;
  }
  const closedAt = tugStore.closedPins.get(clean);
  if (!closedAt) return false;
  if (Date.now() - closedAt < 60 * 60 * 1000) {
    return true;
  }
  tugStore.closedPins.delete(clean);
  return false;
}

export function closeTugRoom(pin: string) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean) return;

  tugStore.closedPins.set(clean, Date.now());
  broadcastTug(clean, { type: 'TUG_ROOM_CLOSED', pin: clean });
  tugStore.rooms.delete(clean);
  tugStore.subscribers.delete(clean);
}

function maybeTriggerCleanup() {
  if (Date.now() - (tugStore.lastCleanupTime || 0) > CLEANUP_INTERVAL_MS) {
    cleanupStaleTugRooms();
  }
}

export function getActiveTugRoomPins(): string[] {
  maybeTriggerCleanup();
  return Array.from(tugStore.rooms.keys());
}

/**
 * สร้างห้องชักเย่อใหม่พร้อมรหัส PIN ที่ไม่ชนกับห้องอื่น
 */
export function createTugRoom(customPin?: string): string {
  maybeTriggerCleanup();
  const pin = customPin && customPin.trim()
    ? customPin.trim()
    : generateUniquePin(tugStore.rooms.keys());

  tugStore.closedPins.delete(pin);

  const initial: TugRoomState = {
    roomPin: pin,
    phase: 'title',
    roundNumber: 1,
    flagPosition: 50,
    currentQuestion: null,
    redTeam: { name: 'ทีมสีแดง', score: 0, count: 0 },
    blueTeam: { name: 'ทีมสีน้ำเงิน', score: 0, count: 0 },
    players: [],
    maxPerTeam: 3,
    winner: null,
    updatedAt: Date.now()
  };

  tugStore.rooms.set(pin, initial);
  return pin;
}

export function getTugRoom(pin: string): TugRoomState | null {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean || isTugRoomClosed(clean)) {
    return null;
  }
  const room = tugStore.rooms.get(clean) ?? null;
  if (!room) return null;

  // 🛡️ ปิดห้องอัตโนมัติเฉพาะเมื่อไม่มีความเคลื่อนไหวนานเกิน 30 นาที (ป้องกันห้องค้างข้ามคาบ)
  const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
  if (room.updatedAt && Date.now() - room.updatedAt > INACTIVITY_TIMEOUT_MS) {
    closeTugRoom(clean);
    return null;
  }
  return room;
}

export function updateTugRoomState(pin: string, state: Partial<TugRoomState>) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  tugStore.closedPins.delete(clean);

  const existing = tugStore.rooms.get(clean) || {
    roomPin: clean,
    phase: 'title',
    roundNumber: 1,
    flagPosition: 50,
    currentQuestion: null,
    redTeam: { name: 'ทีมสีแดง', score: 0, count: 0 },
    blueTeam: { name: 'ทีมสีน้ำเงิน', score: 0, count: 0 },
    players: [],
    maxPerTeam: 3,
    winner: null,
    updatedAt: Date.now()
  };

  const updated: TugRoomState = {
    ...existing,
    ...state,
    roomPin: clean,
    updatedAt: Date.now()
  };

  tugStore.rooms.set(clean, updated);
  broadcastTug(clean, { type: 'TUG_ROOM_STATE', state: updated });
}

export function broadcastTugAction(pin: string, action: unknown) {
  broadcastTug(pin, {
    type: 'TUG_STUDENT_ACTION',
    action,
    timestamp: Date.now()
  });
}

export function addStudentToTugRoom(
  pin: string,
  studentName: string,
  team: TeamId,
  studentId?: string
): { ok: boolean; room?: TugRoomState; error?: string } {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean || isTugRoomClosed(clean)) {
    return { ok: false, error: 'ROOM_NOT_FOUND' };
  }
  let room: TugRoomState | undefined = tugStore.rooms.get(clean);
  if (!room) {
    room = {
      roomPin: clean,
      phase: 'title',
      roundNumber: 1,
      flagPosition: 0,
      currentQuestion: null,
      redTeam: { name: 'ทีมแดง', score: 0, count: 0 },
      blueTeam: { name: 'ทีมฟ้า', score: 0, count: 0 },
      players: [],
      maxPerTeam: 3,
      winner: null,
      updatedAt: Date.now(),
    };
    tugStore.rooms.set(clean, room);
  }

  const currentRoom = room;
  const res = assignStudentToTeam(currentRoom.players || [], studentName, team, currentRoom.maxPerTeam || 3, studentId);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  currentRoom.players = res.players;
  currentRoom.redTeam.count = res.players.filter((p) => p.team === 'red').length;
  currentRoom.blueTeam.count = res.players.filter((p) => p.team === 'blue').length;
  currentRoom.updatedAt = Date.now();
  tugStore.rooms.set(clean, currentRoom);

  broadcastTug(clean, { type: 'TUG_ROOM_STATE', state: currentRoom });
  return { ok: true, room: currentRoom };
}

export function removeStudentFromTugRoom(pin: string, studentId: string) {
  maybeTriggerCleanup();
  const clean = pin.trim();
  if (!clean || isTugRoomClosed(clean)) return;
  const room = tugStore.rooms.get(clean);
  if (!room || !room.players) return;

  room.players = room.players.filter((p) => p.id !== studentId);
  room.redTeam.count = room.players.filter((p) => p.team === 'red').length;
  room.blueTeam.count = room.players.filter((p) => p.team === 'blue').length;
  room.updatedAt = Date.now();
  tugStore.rooms.set(clean, room);

  broadcastTug(clean, { type: 'TUG_ROOM_STATE', state: room });
}

export function subscribeToTugRoom(pin: string, callback: ClientCallback): () => void {
  if (!tugStore.subscribers.has(pin)) {
    tugStore.subscribers.set(pin, new Set());
  }
  const set = tugStore.subscribers.get(pin)!;
  set.add(callback);
  return () => {
    set.delete(callback);
    if (set.size === 0) {
      tugStore.subscribers.delete(pin);
    }
  };
}

export function broadcastTug(pin: string, payload: unknown) {
  const set = tugStore.subscribers.get(pin);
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
