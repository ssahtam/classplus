// Standalone Kahoot-Style Room Synchronization Service
// Connects Teacher Host Screen (/host) and Student Player Screen (/play?pin=XXXX)
// Uses WebSocket (/ws) + REST API (/api/room/:pin) + BroadcastChannel/localStorage fallback

import { CustomAvatarConfig } from '@/components/puffyquiz/ChubbyMascot';

export interface KahootPlayer {
  id: string;
  name: string;
  avatarId: number;
  avatarConfig?: CustomAvatarConfig;
  score: number;
  streak: number;
  correctCount: number;
  lastAnswer: number | null;
  lastPoints: number;
  lastReactionMs: number | null;
  isBot?: boolean;
}

export interface KahootRoomState {
  pin: string;
  quizTitle: string;
  phase: 'LOBBY' | 'QUESTION' | 'REVEAL' | 'PODIUM' | 'CLOSED';
  questionIndex: number;
  totalQuestions: number;
  questionText: string;
  questionImage?: string;
  options: string[];
  optionImages?: (string | undefined)[];
  correctIndex: number;
  explanation?: string;
  timeLimitSec: number;
  questionStartedAt: number;
  hostLastSeen?: number;
  players: Record<string, KahootPlayer>;
}

const ROOM_STORAGE_PREFIX = 'puffyquiz_room_state_';
const CHANNEL_NAME = 'puffyquiz_kahoot_channel_v1';

export function buildStudentJoinUrl(pin?: string): string {
  if (typeof window === 'undefined') return '';
  const base = `${window.location.origin}/play/live-quiz`;
  return pin ? `${base}?pin=${encodeURIComponent(pin)}` : base;
}

export function buildTeacherHostUrl(quizId?: string): string {
  if (typeof window === 'undefined') return '';
  const base = `${window.location.origin}/dashboard/live-quiz`;
  return quizId
    ? `${base}?quiz=${encodeURIComponent(quizId)}`
    : base;
}

export function buildSmartBoardUrl(quizId?: string): string {
  if (typeof window === 'undefined') return '';
  const base = `${window.location.origin}${window.location.pathname}`;
  return quizId
    ? `${base}?view=smartboard&quiz=${encodeURIComponent(quizId)}`
    : `${base}?view=smartboard`;
}

export function calculateKahootSpeedScore(
  isCorrect: boolean,
  elapsedMs: number,
  timeLimitSec: number,
  previousStreak: number
): { points: number; nextStreak: number; speedPoints: number; comboBonus: number } {
  if (!isCorrect) {
    return { points: 0, nextStreak: 0, speedPoints: 0, comboBonus: 0 };
  }
  const safeTimeLimit = Number.isFinite(timeLimitSec) && timeLimitSec > 0 ? timeLimitSec : 30;
  const maxMs = Math.max(1000, safeTimeLimit * 1000);
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 1000;
  const clampedElapsed = Math.max(100, Math.min(maxMs, safeElapsed));
  // Kahoot formula: 500 to 1,000 points based on reaction speed
  const ratio = 1 - clampedElapsed / (maxMs * 1.15);
  const speedPoints = Math.round(500 + 500 * Math.max(0, Math.min(1, ratio)));
  const safePrevStreak = Number.isFinite(previousStreak) && previousStreak >= 0 ? Math.floor(previousStreak) : 0;
  const nextStreak = safePrevStreak + 1;
  const comboBonus = Math.min(500, (nextStreak - 1) * 100);
  return {
    points: Math.max(0, speedPoints + comboBonus),
    nextStreak,
    speedPoints,
    comboBonus,
  };
}

export class KahootRoomConnection {
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private eventSource: EventSource | null = null;
  private pin: string;
  private role: 'HOST' | 'STUDENT';
  private onStateUpdate: (room: KahootRoomState) => void;
  private onNotFound?: () => void;
  private onRoomClosed?: () => void;
  private onPlayerJoinAction?: (player: KahootPlayer) => void;
  private onPlayerAnswerAction?: (playerId: string, choiceIndex: number) => void;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private destroyed: boolean = false;

  constructor(options: {
    pin: string;
    role: 'HOST' | 'STUDENT';
    onStateUpdate: (room: KahootRoomState) => void;
    onNotFound?: () => void;
    onRoomClosed?: () => void;
    onPlayerJoinAction?: (player: KahootPlayer) => void;
    onPlayerAnswerAction?: (playerId: string, choiceIndex: number) => void;
  }) {
    this.pin = options.pin;
    this.role = options.role;
    this.onStateUpdate = options.onStateUpdate;
    this.onNotFound = options.onNotFound;
    this.onRoomClosed = options.onRoomClosed;
    this.onPlayerJoinAction = options.onPlayerJoinAction;
    this.onPlayerAnswerAction = options.onPlayerAnswerAction;

    this.initBroadcastChannel();
    this.initEventSource();
    this.initStorageListener();
    this.initPolling();
    this.fetchInitialServerState();
  }

  private handleRoomClosed() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.pollTimer) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    try {
      localStorage.removeItem(ROOM_STORAGE_PREFIX + this.pin);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('puffy_active_pin');
        sessionStorage.removeItem(`puffy_session_${this.pin}`);
      }
    } catch {}
    this.onRoomClosed?.();
  }

  private initPolling() {
    if (typeof window === 'undefined') return;
    this.pollTimer = window.setInterval(async () => {
      if (this.destroyed) return;
      try {
        const res = await fetch(`/api/rooms/quiz/${encodeURIComponent(this.pin)}/state`, {
          cache: 'no-store',
        });
        if (res.status === 404) {
          if (this.role === 'STUDENT') {
            this.handleRoomClosed();
          }
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data?.phase === 'CLOSED' || data?.error === 'ROOM_CLOSED' || data?.error === 'ROOM_NOT_FOUND') {
            if (this.role === 'STUDENT') {
              this.handleRoomClosed();
            }
            return;
          }
          if (data && String(data.pin) === this.pin) {
            this.saveLocalBackup(data);
            this.onStateUpdate(data);
          }
        }
      } catch {
        // ignore network blips
      }
    }, 1200);
  }

  private fetchInitialServerState() {
    if (typeof window === 'undefined') return;
    fetch(`/api/rooms/quiz/${this.pin}/state`)
      .then((res) => {
        if (res.status === 404 && this.role === 'STUDENT') {
          this.handleRoomClosed();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (data && data.pin === this.pin) {
          if (data.phase === 'CLOSED' && this.role === 'STUDENT') {
            this.handleRoomClosed();
            return;
          }
          this.saveLocalBackup(data);
          this.onStateUpdate(data);
        } else if (this.role === 'STUDENT' && (!data || !data.pin)) {
          // Check local backup before declaring not found
          const cached = localStorage.getItem(ROOM_STORAGE_PREFIX + this.pin);
          if (!cached) {
            this.onNotFound?.();
          }
        }
      })
      .catch(() => {});
  }

  private initBroadcastChannel() {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    this.bc = new BroadcastChannel(CHANNEL_NAME);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.pin !== this.pin) return;

      if (msg.type === 'room:closed') {
        if (this.role === 'STUDENT') {
          this.handleRoomClosed();
        }
        return;
      }

      if (msg.type === 'room:state' && msg.room) {
        if (msg.room.phase === 'CLOSED' && this.role === 'STUDENT') {
          this.handleRoomClosed();
          return;
        }
        this.onStateUpdate(msg.room);
      } else if (this.role === 'HOST' && msg.type === 'player:join' && msg.player) {
        this.onPlayerJoinAction?.(msg.player);
      } else if (
        this.role === 'HOST' &&
        msg.type === 'player:answer' &&
        msg.playerId !== undefined
      ) {
        this.onPlayerAnswerAction?.(msg.playerId, msg.choiceIndex);
      }
    };
  }

  private initEventSource() {
    if (typeof window === 'undefined' || this.destroyed) return;
    try {
      const es = new EventSource(`/api/rooms/quiz/${this.pin}/stream`);
      this.eventSource = es;

      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'room:closed' && msg.pin === this.pin) {
            if (this.role === 'STUDENT') {
              this.handleRoomClosed();
            }
            return;
          }
          if (msg.type === 'room:state' && msg.room && String(msg.room.pin) === this.pin) {
            if (msg.room.phase === 'CLOSED' && this.role === 'STUDENT') {
              this.handleRoomClosed();
              return;
            }
            this.saveLocalBackup(msg.room);
            this.onStateUpdate(msg.room);
          } else if (this.role === 'HOST' && msg.type === 'player:join' && msg.player) {
            this.onPlayerJoinAction?.(msg.player);
          } else if (
            this.role === 'HOST' &&
            msg.type === 'player:answer' &&
            msg.playerId !== undefined
          ) {
            this.onPlayerAnswerAction?.(msg.playerId, msg.choiceIndex);
          }
        } catch {
          // ignore
        }
      };

      es.onerror = () => {
        // EventSource will automatically attempt reconnection
      };
    } catch {
      // ignore
    }
  }

  private initStorageListener() {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === ROOM_STORAGE_PREFIX + this.pin) {
        if (!e.newValue || e.newValue === 'null') {
          if (this.role === 'STUDENT') {
            this.handleRoomClosed();
          }
          return;
        }
        try {
          const parsed = JSON.parse(e.newValue) as KahootRoomState;
          if (parsed.phase === 'CLOSED' && this.role === 'STUDENT') {
            this.handleRoomClosed();
            return;
          }
          this.onStateUpdate(parsed);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    // If student, check if room already cached in localStorage
    if (this.role === 'STUDENT') {
      try {
        const cached = localStorage.getItem(ROOM_STORAGE_PREFIX + this.pin);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.phase === 'CLOSED') {
            this.handleRoomClosed();
            return;
          }
          this.onStateUpdate(parsed);
        }
      } catch {
        // ignore
      }
    }
  }

  private saveLocalBackup(room: KahootRoomState) {
    try {
      localStorage.setItem(ROOM_STORAGE_PREFIX + room.pin, JSON.stringify(room));
    } catch {
      // ignore quota error
    }
  }

  // Host pushes authoritative state
  public publishHostState(room: KahootRoomState, resetAnswers: boolean = false) {
    this.saveLocalBackup(room);
    this.bc?.postMessage({ type: 'room:state', pin: this.pin, room });
    if (typeof window !== 'undefined') {
      fetch(`/api/rooms/quiz/${this.pin}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(room),
      }).catch(() => {});
    }
  }

  // Student joins room
  public async sendStudentJoin(player: KahootPlayer): Promise<KahootRoomState | null> {
    this.bc?.postMessage({
      type: 'player:join',
      pin: this.pin,
      player,
    });
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/rooms/quiz/${encodeURIComponent(this.pin)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'player:join',
            player,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.room) {
            this.saveLocalBackup(data.room);
            this.onStateUpdate(data.room);
            return data.room;
          }
        }
      } catch {}
    }
    return null;
  }

  // Student submits answer choice (0..3)
  public sendStudentAnswer(playerId: string, choiceIndex: number) {
    this.bc?.postMessage({
      type: 'player:answer',
      pin: this.pin,
      playerId,
      choiceIndex,
    });
    if (typeof window !== 'undefined') {
      fetch(`/api/rooms/quiz/${encodeURIComponent(this.pin)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'player:answer',
          playerId,
          choiceIndex,
        }),
      }).catch(() => {});
    }
  }

  // Host explicitly cancels or closes the room
  public async closeRoom() {
    this.destroyed = true;
    try {
      localStorage.removeItem(ROOM_STORAGE_PREFIX + this.pin);
      this.bc?.postMessage({ type: 'room:closed', pin: this.pin });
      if (typeof window !== 'undefined') {
        await Promise.allSettled([
          fetch(`/api/rooms/quiz/${encodeURIComponent(this.pin)}/state`, { method: 'DELETE' }),
          fetch(`/api/rooms/quiz/${encodeURIComponent(this.pin)}/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'room:close' }),
          }),
        ]).catch(() => {});
      }
    } catch {}
    this.destroy();
  }

  public destroy() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollTimer) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.eventSource?.close();
    this.ws?.close();
    this.bc?.close();
  }
}
