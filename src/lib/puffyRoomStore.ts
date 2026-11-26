// 📌 PuffyQuiz Arena Room Store & Cross-Device SSE Synchronization Service
// เชื่อมต่อระหว่างหน้าจอครู (Projector/SmartBoard) และมือถือ/แท็บเล็ตนักเรียนข้ามเครื่องแบบ Real-Time
import { KahootRoomState, KahootPlayer } from './puffyquiz/kahootRoomClient';
import { sanitizeStudentName, sanitizePin, sanitizeText, sanitizeChoiceIndex } from './omegaSecurity';
import { publicRoomPayload } from "@/lib/room-public-view";

type ClientCallback = (data: string) => void;

interface GlobalPuffyStore {
  rooms: Map<string, KahootRoomState>;
  subscribers: Map<string, Set<ClientCallback>>;
  closedPins: Map<string, number>;
  lastCleanupTime: number;
}

const ROOM_TTL_MS = 3 * 60 * 60 * 1000; // 3 ชั่วโมง (ล้างห้องที่หมดคาบเรียน คืน Memory)
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // ตรวจเช็คทุก 15 นาที

const g = globalThis as unknown as { __puffyRoomStore?: GlobalPuffyStore };
if (!g.__puffyRoomStore) {
  g.__puffyRoomStore = {
    rooms: new Map(),
    subscribers: new Map(),
    closedPins: new Map(),
    lastCleanupTime: Date.now()
  };
}
if (!g.__puffyRoomStore.closedPins) {
  g.__puffyRoomStore.closedPins = new Map();
}

export const puffyStore = g.__puffyRoomStore;

export function cleanupStalePuffyRooms() {
  const now = Date.now();
  for (const [pin, room] of puffyStore.rooms.entries()) {
    if (now - (room.questionStartedAt || 0) > ROOM_TTL_MS) {
      puffyStore.rooms.delete(pin);
      puffyStore.subscribers.delete(pin);
    }
  }
  for (const [pin, closedAt] of puffyStore.closedPins.entries()) {
    if (now - closedAt > 60 * 60 * 1000) {
      puffyStore.closedPins.delete(pin);
    }
  }
  puffyStore.lastCleanupTime = now;
}

function maybeTriggerCleanup() {
  if (Date.now() - (puffyStore.lastCleanupTime || 0) > CLEANUP_INTERVAL_MS) {
    cleanupStalePuffyRooms();
  }
}

export function isPuffyRoomClosed(pin: string): boolean {
  const clean = sanitizePin(pin);
  if (!clean) return false;
  const closedAt = puffyStore.closedPins.get(clean);
  if (!closedAt) return false;
  if (Date.now() - closedAt < 60 * 60 * 1000) {
    return true;
  }
  puffyStore.closedPins.delete(clean);
  return false;
}

export function closePuffyRoom(pin: string) {
  maybeTriggerCleanup();
  const clean = sanitizePin(pin);
  if (!clean) return;

  puffyStore.closedPins.set(clean, Date.now());
  broadcastToPuffyRoom(clean, { type: 'room:closed', pin: clean });
  puffyStore.rooms.delete(clean);
  puffyStore.subscribers.delete(clean);
}

export function getPuffyRoom(pin: string): KahootRoomState | null {
  maybeTriggerCleanup();
  const clean = sanitizePin(pin);
  if (!clean || isPuffyRoomClosed(clean)) {
    return null;
  }
  const room = puffyStore.rooms.get(clean) ?? null;
  if (!room) return null;

  // 🛡️ หากคุณครูไม่มีกิจกรรมนานเกิน 30 นาที ให้เคลียร์ห้องอัตโนมัติ (ป้องกันห้องค้างข้ามวัน)
  if (room.hostLastSeen && Date.now() - room.hostLastSeen > 30 * 60 * 1000) {
    closePuffyRoom(clean);
    return null;
  }

  return room;
}

export function touchPuffyHostHeartbeat(pin: string) {
  const clean = sanitizePin(pin);
  if (!clean) return;
  const room = puffyStore.rooms.get(clean);
  if (room) {
    room.hostLastSeen = Date.now();
  }
}

export function updatePuffyRoomState(pin: string, state: KahootRoomState) {
  maybeTriggerCleanup();
  const clean = sanitizePin(pin);
  if (!clean) return;

  // หากครูสร้างหรืออัปเดตห้องใหม่ด้วย PIN นี้ ให้ปลดสถานะ closed
  puffyStore.closedPins.delete(clean);

  const existing = puffyStore.rooms.get(clean);
  // 🛡️ ผสานรายชื่อนักเรียนที่จอยห้องแล้วเสมอ เพื่อป้องกันไม่ให้ State เปล่าจากครูมาลบนักเรียนที่จอยเข้ามาแล้ว
  const mergedPlayers = {
    ...(existing?.players || {}),
    ...(state.players || {}),
  };
  const now = Date.now();
  const mergedState: KahootRoomState = {
    ...state,
    pin: clean,
    hostLastSeen: state.hostLastSeen || existing?.hostLastSeen || now,
    players: mergedPlayers,
  };
  puffyStore.rooms.set(clean, mergedState);
  broadcastToPuffyRoom(clean, { type: 'room:state', pin: clean, room: mergedState });
}

export function broadcastPlayerJoin(rawPin: string, player: KahootPlayer): boolean {
  maybeTriggerCleanup();
  const pin = sanitizePin(rawPin);
  if (!pin || !player || !player.id) return false;
  if (isPuffyRoomClosed(pin)) return false;

  const room = puffyStore.rooms.get(pin);
  if (!room) {
    // 🚫 ไม่อนุญาตให้นักเรียนสร้างห้องจำลองหากห้องถูกปิดหรือครูยังไม่เปิดห้อง
    return false;
  }

  const sanitizedPlayer: KahootPlayer = {
    ...player,
    id: sanitizeText(player.id, 32),
    name: sanitizeStudentName(player.name, 24),
    avatarId: typeof player.avatarId === 'number' ? player.avatarId : 0,
    avatarConfig: player.avatarConfig || undefined,
    score: typeof player.score === 'number' ? player.score : 0,
    streak: typeof player.streak === 'number' ? player.streak : 0,
    correctCount: typeof player.correctCount === 'number' ? player.correctCount : 0,
    lastAnswer: player.lastAnswer ?? null,
    lastPoints: typeof player.lastPoints === 'number' ? player.lastPoints : 0,
    lastReactionMs: typeof player.lastReactionMs === 'number' ? player.lastReactionMs : null,
  };

  room.players = { ...room.players, [sanitizedPlayer.id]: sanitizedPlayer };
  broadcastToPuffyRoom(pin, { type: 'room:state', pin, room });
  broadcastToPuffyRoom(pin, { type: 'player:join', pin, player: sanitizedPlayer });
  return true;
}

export function broadcastPlayerAnswer(rawPin: string, rawPlayerId: string, rawChoiceIndex: number) {
  maybeTriggerCleanup();
  const pin = sanitizePin(rawPin);
  const playerId = sanitizeText(rawPlayerId, 32);
  const choiceIndex = sanitizeChoiceIndex(rawChoiceIndex, 4);

  if (!pin || !playerId || choiceIndex === null) return;

  const room = puffyStore.rooms.get(pin);
  if (room && room.phase === 'QUESTION' && room.players[playerId]) {
    // Omega Invariant #3: Guard against double-answers if already answered
    if (room.players[playerId].lastAnswer !== null) {
      return; // Ignore duplicate taps during the same question
    }
    room.players[playerId].lastAnswer = choiceIndex;
  }

  broadcastToPuffyRoom(pin, { type: 'player:answer', pin, playerId, choiceIndex });
}

export function broadcastToPuffyRoom(pin: string, payload: any) {
  const listeners = puffyStore.subscribers.get(pin);
  if (!listeners || listeners.size === 0) return;
  const data = `data: ${JSON.stringify(publicRoomPayload(payload))}\n\n`; // O1: ไม่ส่งเฉลยก่อนครูกดเฉลย
  for (const cb of listeners) {
    try {
      cb(data);
    } catch {
      // client disconnected
    }
  }
}

export function subscribeToPuffyRoom(pin: string, callback: ClientCallback): () => void {
  maybeTriggerCleanup();
  let set = puffyStore.subscribers.get(pin);
  if (!set) {
    set = new Set();
    puffyStore.subscribers.set(pin, set);
  }
  set.add(callback);

  return () => {
    const current = puffyStore.subscribers.get(pin);
    if (current) {
      current.delete(callback);
      if (current.size === 0) {
        puffyStore.subscribers.delete(pin);
      }
    }
  };
}
