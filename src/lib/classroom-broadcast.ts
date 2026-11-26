// 📌 หน้าที่: ตัวกลางส่งสัญญาณเรียลไทม์ระหว่างหน้าจอครูและหน้าจอมือถือนักเรียน (Real-time Classroom Broadcast Engine)
// รองรับ Cross-Device Server Sync (/api/classroom/broadcast) + BroadcastChannel API + localStorage Event fallback
// พร้อมระบบ Multi-Teacher Room Scoping แยกสัญญาณตามรหัส PIN ป้องกันข้อมูลตีกันระหว่างครูหลายคนหรือห้องเรียนหลายห้อง

export interface BroadcastQuizPayload {
  questionId: string;
  questionText: string;
  category?: string;
  options: { key: "A" | "B" | "C" | "D"; text: string }[];
  correctKey: "A" | "B" | "C" | "D";
  timeLimitSeconds: number;
  points: number;
  timestamp: number;
  roomPin?: string;
  _eventId?: string;
}

export interface BroadcastStudentAnswer {
  studentId: string;
  studentName: string;
  studentNumber: number;
  answerKey: "A" | "B" | "C" | "D";
  isCorrect: boolean;
  responseTimeMs: number;
  timestamp: number;
  roomPin?: string;
  _eventId?: string;
}

export interface BroadcastClassroomState {
  mode: "idle" | "teaching" | "quiz" | "wheel" | "battle" | "homework";
  title: string;
  subtitle: string;
  activeFighterNames?: string[];
  timestamp: number;
  roomPin?: string;
  _eventId?: string;
}

export interface BroadcastStudentAttendance {
  studentId: string;
  studentName: string;
  studentNumber: number;
  status: "present" | "late";
  checkInTime: string;
  timestamp: number;
  roomPin?: string;
  _eventId?: string;
}

export interface BroadcastLobbyPlayer {
  studentId: string;
  studentName: string;
  studentNumber: number;
  avatar?: string;
  timestamp: number;
  roomPin?: string;
  _eventId?: string;
}

export interface BroadcastQuizLeaderboardItem {
  studentId: string;
  studentName: string;
  studentNumber: number;
  score: number;
  rank: number;
  streak: number;
  rankChange: number;
}

export interface BroadcastQuizPhase {
  phase: "lobby" | "countdown" | "question" | "reveal" | "leaderboard" | "podium";
  questionId?: string;
  questionIndex?: number;
  totalQuestions?: number;
  timeLimit?: number;
  correctKey?: "A" | "B" | "C" | "D";
  explanation?: string;
  roomPin?: string;
  timestamp: number;
  podiumStep?: number;
  leaderboard?: BroadcastQuizLeaderboardItem[];
  studentViewMode?: "classic_colors" | "full_text";
  _eventId?: string;
}

type BroadcastRemoteType =
  | "quiz"
  | "answer"
  | "state"
  | "attendance"
  | "lobby"
  | "quiz_phase";

const BASE_QUIZ_CHANNEL = "teacherhub_broadcast_quiz";
const BASE_ANSWER_CHANNEL = "teacherhub_broadcast_answer";
const BASE_STATE_CHANNEL = "teacherhub_broadcast_state";
const BASE_ATTENDANCE_CHANNEL = "teacherhub_broadcast_attendance";
const BASE_LOBBY_CHANNEL = "teacherhub_broadcast_lobby";
const BASE_PHASE_CHANNEL = "teacherhub_broadcast_quiz_phase";

export function getScopedChannelName(baseName: string, roomPin?: string): string {
  const clean = (roomPin || "").trim().replace(/\D/g, "");
  return clean ? `${baseName}_${clean}` : baseName;
}

function normalizePin(roomPin?: string): string {
  const clean = (roomPin || "").trim().replace(/\D/g, "");
  return clean || "global";
}

function makeEventId(type: BroadcastRemoteType, payload: { timestamp?: number }): string {
  const ts = payload.timestamp || Date.now();
  return `${type}_${ts}_${Math.random().toString(36).slice(2, 9)}`;
}

// Persistent sender channels cache (prevents premature channel closure dropping messages)
const senderChannels = new Map<string, BroadcastChannel>();

// Deduplication set so cross-device server polling never triggers duplicate callbacks
// when the same browser already received the event via BroadcastChannel or localStorage
const deliveredEventIds = new Set<string>();

function markEventDelivered(eventId?: string): boolean {
  if (!eventId) return true;
  if (deliveredEventIds.has(eventId)) return false;
  deliveredEventIds.add(eventId);
  if (deliveredEventIds.size > 1000) {
    const first = deliveredEventIds.values().next().value;
    if (first) deliveredEventIds.delete(first);
  }
  return true;
}

function postRemoteBroadcast(
  type: BroadcastRemoteType,
  roomPin: string | undefined,
  payload: { _eventId?: string; timestamp?: number }
) {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const eventId = payload._eventId || makeEventId(type, payload);
  deliveredEventIds.add(eventId);

  fetch("/api/classroom/broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type,
      roomPin: normalizePin(roomPin),
      eventId,
      payload: { ...payload, _eventId: eventId },
    }),
  }).catch(() => {});
}

function startRemoteSubscription<T extends { _eventId?: string; roomPin?: string }>(
  type: BroadcastRemoteType,
  roomPin: string | undefined,
  validator: (data: unknown) => data is T,
  callback: (data: T) => void,
  hydrateLatest = false
): () => void {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return () => {};
  }

  let active = true;
  let lastSeq = 0;
  let isFirstFetch = true;
  const pin = normalizePin(roomPin);

  const poll = async () => {
    if (!active) return;
    try {
      const snapshotParam = isFirstFetch && hydrateLatest ? "&snapshot=1" : "";
      const res = await fetch(
        `/api/classroom/broadcast?roomPin=${encodeURIComponent(pin)}&since=${lastSeq}${snapshotParam}`,
        { cache: "no-store" }
      );
      if (!res.ok || !active) return;
      const data = await res.json();
      isFirstFetch = false;

      if (typeof data?.currentSeq === "number" && data.currentSeq > lastSeq) {
        lastSeq = data.currentSeq;
      }

      if (data?.snapshot && data.snapshot[type]?.payload) {
        const snapPayload = data.snapshot[type].payload;
        if (validator(snapPayload) && markEventDelivered(snapPayload._eventId)) {
          callback(snapPayload);
        }
      }

      if (Array.isArray(data?.events)) {
        for (const ev of data.events) {
          if (!active) break;
          if (ev?.type === type && validator(ev.payload)) {
            const eventId = ev.eventId || ev.payload._eventId;
            if (markEventDelivered(eventId)) {
              callback(ev.payload);
            }
          }
        }
      }
    } catch {
      // Ignore transient network errors
    }
  };

  // Initial fetch + periodic poll for cross-device updates
  poll();
  const timer = window.setInterval(poll, 1500);

  return () => {
    active = false;
    window.clearInterval(timer);
  };
}

function getSenderChannel(name: string): BroadcastChannel | null {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return null;
  if (!senderChannels.has(name)) {
    try {
      senderChannels.set(name, new BroadcastChannel(name));
    } catch {
      return null;
    }
  }
  return senderChannels.get(name) || null;
}

// ──────────────────────────────────────────
// 🛡️ Data Validation & Sanitization Helpers
// ──────────────────────────────────────────
function isValidQuizPayload(data: unknown): data is BroadcastQuizPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.questionId === "string" &&
    typeof d.questionText === "string" &&
    Array.isArray(d.options) &&
    d.options.length >= 2 &&
    typeof d.correctKey === "string" &&
    ["A", "B", "C", "D"].includes(d.correctKey as string) &&
    typeof d.timeLimitSeconds === "number" &&
    d.timeLimitSeconds > 0
  );
}

function isValidStudentAnswer(data: unknown): data is BroadcastStudentAnswer {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.studentId === "string" &&
    typeof d.studentName === "string" &&
    typeof d.studentNumber === "number" &&
    typeof d.answerKey === "string" &&
    ["A", "B", "C", "D"].includes(d.answerKey as string) &&
    typeof d.isCorrect === "boolean" &&
    typeof d.responseTimeMs === "number"
  );
}

function isValidClassroomState(data: unknown): data is BroadcastClassroomState {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  const validModes = ["idle", "teaching", "quiz", "wheel", "battle", "homework"];
  return (
    typeof d.mode === "string" &&
    validModes.includes(d.mode as string) &&
    typeof d.title === "string" &&
    typeof d.subtitle === "string"
  );
}

function isValidStudentAttendance(data: unknown): data is BroadcastStudentAttendance {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.studentId === "string" &&
    typeof d.studentName === "string" &&
    typeof d.studentNumber === "number" &&
    (d.status === "present" || d.status === "late") &&
    typeof d.checkInTime === "string" &&
    typeof d.timestamp === "number"
  );
}

function isValidLobbyPlayer(data: unknown): data is BroadcastLobbyPlayer {
  return Boolean(data && typeof data === "object" && "studentName" in data);
}

function isValidQuizPhase(data: unknown): data is BroadcastQuizPhase {
  return Boolean(data && typeof data === "object" && "phase" in data);
}

// ──────────────────────────────────────────
// 1. ฝั่งครู: ส่งโจทย์คำถามสด (Teacher Broadcasts Quiz)
// ──────────────────────────────────────────
export function broadcastLiveQuiz(payload: BroadcastQuizPayload, roomPin?: string) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || payload.roomPin;
  const eventId = payload._eventId || makeEventId("quiz", payload);
  const finalPayload: BroadcastQuizPayload = {
    ...payload,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_QUIZ_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalPayload);
    } catch (e) {
      console.warn("Failed to post message to quiz channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalPayload));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_quiz", { detail: finalPayload })
    );
  } catch (e) {
    console.warn("Failed to store broadcast quiz in localStorage:", e);
  }

  postRemoteBroadcast("quiz", targetPin, finalPayload);
}

// ──────────────────────────────────────────
// 2. ฝั่งนักเรียน: สมัครรับโจทย์คำถามสด (Student Listens to Quiz)
// ──────────────────────────────────────────
export function subscribeToLiveQuiz(
  callback: (payload: BroadcastQuizPayload) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_QUIZ_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastQuizPayload) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidQuizPayload(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidQuizPayload(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<unknown>;
    if (isValidQuizPayload(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_quiz", handleCustom);

  const stopRemote = startRemoteSubscription(
    "quiz",
    roomPin,
    isValidQuizPayload,
    callback,
    true
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_quiz", handleCustom);
  };
}

// ──────────────────────────────────────────
// 3. ฝั่งนักเรียน: ส่งคำตอบกลับหาครู (Student Sends Answer)
// ──────────────────────────────────────────
export function broadcastStudentAnswer(
  answer: BroadcastStudentAnswer,
  roomPin?: string
) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || answer.roomPin;
  const eventId = answer._eventId || makeEventId("answer", answer);
  const finalAnswer: BroadcastStudentAnswer = {
    ...answer,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_ANSWER_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalAnswer);
    } catch (e) {
      console.warn("Failed to post message to answer channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalAnswer));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_answer", { detail: finalAnswer })
    );
  } catch (e) {
    console.warn("Failed to store student answer in localStorage:", e);
  }

  postRemoteBroadcast("answer", targetPin, finalAnswer);
}

// ──────────────────────────────────────────
// 4. ฝั่งครู: รอรับคำตอบของนักเรียนทุกคนในห้อง (Teacher Listens to Answers)
// ──────────────────────────────────────────
export function subscribeToStudentAnswers(
  callback: (answer: BroadcastStudentAnswer) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_ANSWER_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastStudentAnswer) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidStudentAnswer(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidStudentAnswer(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<unknown>;
    if (isValidStudentAnswer(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_answer", handleCustom);

  const stopRemote = startRemoteSubscription(
    "answer",
    roomPin,
    isValidStudentAnswer,
    callback,
    false
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_answer", handleCustom);
  };
}

// ──────────────────────────────────────────
// 5. ซิงก์สถานะหน้าจอห้องเรียน (Sync Classroom Mode & Activity Title)
// ──────────────────────────────────────────
export function broadcastClassroomState(
  state: BroadcastClassroomState,
  roomPin?: string
) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || state.roomPin;
  const eventId = state._eventId || makeEventId("state", state);
  const finalState: BroadcastClassroomState = {
    ...state,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_STATE_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalState);
    } catch (e) {
      console.warn("Failed to post message to state channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalState));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_state", { detail: finalState })
    );
  } catch (e) {
    console.warn("Failed to store classroom state in localStorage:", e);
  }

  postRemoteBroadcast("state", targetPin, finalState);
}

export function subscribeToClassroomState(
  callback: (state: BroadcastClassroomState) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_STATE_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastClassroomState) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidClassroomState(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidClassroomState(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<unknown>;
    if (isValidClassroomState(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_state", handleCustom);

  const stopRemote = startRemoteSubscription(
    "state",
    roomPin,
    isValidClassroomState,
    callback,
    true
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_state", handleCustom);
  };
}

// ──────────────────────────────────────────
// 6. ซิงก์การเช็คชื่อนักเรียนผ่านมือถือ (Student Self Check-In Attendance)
// ──────────────────────────────────────────
export function broadcastStudentAttendance(
  payload: BroadcastStudentAttendance,
  roomPin?: string
) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || payload.roomPin;
  const eventId = payload._eventId || makeEventId("attendance", payload);
  const finalPayload: BroadcastStudentAttendance = {
    ...payload,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_ATTENDANCE_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalPayload);
    } catch (e) {
      console.warn("Failed to post message to attendance channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalPayload));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_attendance", { detail: finalPayload })
    );
  } catch (e) {
    console.warn("Failed to store student attendance in localStorage:", e);
  }

  postRemoteBroadcast("attendance", targetPin, finalPayload);
}

export function subscribeToStudentAttendance(
  callback: (payload: BroadcastStudentAttendance) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_ATTENDANCE_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastStudentAttendance) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidStudentAttendance(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidStudentAttendance(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<unknown>;
    if (isValidStudentAttendance(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_attendance", handleCustom);

  const stopRemote = startRemoteSubscription(
    "attendance",
    roomPin,
    isValidStudentAttendance,
    callback,
    false
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_attendance", handleCustom);
  };
}

// ──────────────────────────────────────────
// 7. แจ้งเตือนเมื่อนักเรียนเข้า Lobby เกมสด (Student Joins Live Game Lobby)
// ──────────────────────────────────────────
export function broadcastStudentJoinedLobby(
  player: BroadcastLobbyPlayer,
  roomPin?: string
) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || player.roomPin;
  const eventId = player._eventId || makeEventId("lobby", player);
  const finalPlayer: BroadcastLobbyPlayer = {
    ...player,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_LOBBY_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalPlayer);
    } catch (e) {
      console.warn("Failed to post message to lobby channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalPlayer));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_lobby_join", { detail: finalPlayer })
    );
  } catch (e) {
    console.warn("Failed to store lobby join in localStorage:", e);
  }

  postRemoteBroadcast("lobby", targetPin, finalPlayer);
}

export function subscribeToStudentJoinedLobby(
  callback: (player: BroadcastLobbyPlayer) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_LOBBY_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastLobbyPlayer) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidLobbyPlayer(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidLobbyPlayer(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<BroadcastLobbyPlayer>;
    if (isValidLobbyPlayer(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_lobby_join", handleCustom);

  const stopRemote = startRemoteSubscription(
    "lobby",
    roomPin,
    isValidLobbyPlayer,
    callback,
    false
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_lobby_join", handleCustom);
  };
}

// ──────────────────────────────────────────
// 8. ถ่ายทอดสถานะรอบการเล่นควิซ (Live Quiz Phase Synchronization)
// ──────────────────────────────────────────
export function broadcastQuizPhase(
  phaseData: BroadcastQuizPhase,
  roomPin?: string
) {
  if (typeof window === "undefined") return;

  const targetPin = roomPin || phaseData.roomPin;
  const eventId = phaseData._eventId || makeEventId("quiz_phase", phaseData);
  const finalPhase: BroadcastQuizPhase = {
    ...phaseData,
    ...(targetPin ? { roomPin: targetPin } : {}),
    _eventId: eventId,
  };
  const channelName = getScopedChannelName(BASE_PHASE_CHANNEL, targetPin);

  const channel = getSenderChannel(channelName);
  if (channel) {
    try {
      channel.postMessage(finalPhase);
    } catch (e) {
      console.warn("Failed to post message to quiz phase channel:", e);
    }
  }

  try {
    localStorage.setItem(channelName, JSON.stringify(finalPhase));
    window.dispatchEvent(
      new CustomEvent("teacherhub_local_quiz_phase", { detail: finalPhase })
    );
  } catch (e) {
    console.warn("Failed to store quiz phase in localStorage:", e);
  }

  postRemoteBroadcast("quiz_phase", targetPin, finalPhase);
}

export function subscribeToQuizPhase(
  callback: (phaseData: BroadcastQuizPhase) => void,
  roomPin?: string
): () => void {
  if (typeof window === "undefined") return () => {};

  const channelName = getScopedChannelName(BASE_PHASE_CHANNEL, roomPin);
  let subscriberChannel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      subscriberChannel = new BroadcastChannel(channelName);
    } catch {}
  }

  const deliver = (data: BroadcastQuizPhase) => {
    if (!roomPin || !data.roomPin || data.roomPin === roomPin) {
      if (markEventDelivered(data._eventId)) {
        callback(data);
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (isValidQuizPhase(event.data)) {
      deliver(event.data);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === channelName && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidQuizPhase(parsed)) {
          deliver(parsed);
        }
      } catch {}
    }
  };

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<BroadcastQuizPhase>;
    if (isValidQuizPhase(custom.detail)) {
      deliver(custom.detail);
    }
  };

  if (subscriberChannel) {
    subscriberChannel.addEventListener("message", handleMessage);
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener("teacherhub_local_quiz_phase", handleCustom);

  const stopRemote = startRemoteSubscription(
    "quiz_phase",
    roomPin,
    isValidQuizPhase,
    callback,
    true
  );

  return () => {
    stopRemote();
    if (subscriberChannel) {
      subscriberChannel.removeEventListener("message", handleMessage);
      subscriberChannel.close();
    }
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("teacherhub_local_quiz_phase", handleCustom);
  };
}
