'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Smartphone,
  Monitor,
  Columns,
  Volume2,
  VolumeX,
  Play,
  Eye,
  ArrowRight,
  RotateCcw,
  Users,
  Trophy,
  Flame,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Home,
  UserPlus,
  BarChart3,
} from 'lucide-react';
import { QuizSet } from '@/lib/puffyquiz/quizSets';
import {
  COLOR_CONFIGS,
  GeometricShapeIcon,
  ChubbyCartoonAvatar,
  AVATAR_PRESETS,
  HAT_OPTIONS,
  GLASSES_OPTIONS,
  ACCESSORY_OPTIONS,
  CustomAvatarConfig,
  createRandomAvatarConfig,
  HatStyle,
  GlassesStyle,
  AccessoryStyle,
} from './ChubbyMascot';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';

export interface PlayerRecord {
  id: string;
  name: string;
  avatarId: number;
  avatarConfig?: CustomAvatarConfig;
  score: number;
  streak: number;
  lastAnswer: number | null;
  lastPoints: number;
  lastReactionMs: number | null;
  isBot?: boolean;
}

export interface RoomSyncState {
  pin: string;
  quizTitle: string;
  phase: 'LOBBY' | 'QUESTION' | 'REVEAL' | 'PODIUM';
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
  players: Record<string, PlayerRecord>;
}

interface DualScreenModeProps {
  quizSet: QuizSet;
  initialRole?: 'SPLIT' | 'TEACHER_ONLY' | 'STUDENT_ONLY';
  initialPin?: string;
  onExit: () => void;
}

export const DualScreenMode: React.FC<DualScreenModeProps> = ({
  quizSet,
  initialRole = 'SPLIT',
  initialPin,
  onExit,
}) => {
  const [viewLayout, setViewLayout] = useState<'SPLIT' | 'TEACHER_ONLY' | 'STUDENT_ONLY'>(initialRole);
  const [isMuted, setIsMuted] = useState<boolean>(soundEngine.getMuted());
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Generate a 4-digit PIN for the Teacher's room
  const [roomPin, setRoomPin] = useState<string>(() => {
    if (initialPin && /^\d{4}$/.test(initialPin)) return initialPin;
    return String(Math.floor(1000 + Math.random() * 9000));
  });

  // Teacher / Room authoritative state
  const [roomState, setRoomState] = useState<RoomSyncState>(() => {
    const firstQ = quizSet.questions[0];
    const defaultStudentId = 'student_mobile_1';
    return {
      pin: roomPin,
      quizTitle: quizSet.title,
      phase: 'LOBBY',
      questionIndex: 0,
      totalQuestions: quizSet.questions.length,
      questionText: firstQ.question,
      questionImage: firstQ.questionImage,
      options: [...firstQ.options],
      optionImages: firstQ.optionImages ? [...firstQ.optionImages] : undefined,
      correctIndex: firstQ.correctIndex,
      explanation: firstQ.explanation,
      timeLimitSec: firstQ.timeLimitSec,
      questionStartedAt: Date.now(),
      players: {
        [defaultStudentId]: {
          id: defaultStudentId,
          name: 'น้องทาโร่ (มือถือ)',
          avatarId: 0,
          score: 0,
          streak: 0,
          lastAnswer: null,
          lastPoints: 0,
          lastReactionMs: null,
        },
        bot_mochi: {
          id: 'bot_mochi',
          name: 'ด.ญ. โมจิแก้มป่อง',
          avatarId: 1,
          score: 0,
          streak: 0,
          lastAnswer: null,
          lastPoints: 0,
          lastReactionMs: null,
          isBot: true,
        },
        bot_shiba: {
          id: 'bot_shiba',
          name: 'ด.ช. ชิบะซ่า',
          avatarId: 5,
          score: 0,
          streak: 0,
          lastAnswer: null,
          lastPoints: 0,
          lastReactionMs: null,
          isBot: true,
        },
      },
    };
  });

  // Student Mobile Controller local profile
  const [studentId] = useState<string>(() => {
    if (initialRole === 'STUDENT_ONLY') {
      return 'student_' + Math.random().toString(36).slice(2, 8);
    }
    return 'student_mobile_1';
  });
  const [studentName, setStudentName] = useState<string>(
    initialRole === 'STUDENT_ONLY' ? 'นักเรียนคนเก่ง' : 'น้องทาโร่ (มือถือ)'
  );
  const [studentAvatar, setStudentAvatar] = useState<number>(0);
  const [studentAvatarConfig, setStudentAvatarConfig] = useState<CustomAvatarConfig>(() => ({
    baseId: 0,
    hat: 'CROWN',
    glasses: 'STAR_GLASSES',
    accessory: 'BOWTIE',
  }));
  const [dressUpTab, setDressUpTab] = useState<'base' | 'hat' | 'glasses' | 'accessory'>('hat');
  const [studentJoined, setStudentJoined] = useState<boolean>(initialRole !== 'STUDENT_ONLY');
  const [joinPinInput, setJoinPinInput] = useState<string>(roomPin);

  // Countdown timer on Teacher Screen
  const [timeLeft, setTimeLeft] = useState<number>(quizSet.questions[0].timeLimitSec);
  const timeLeftRef = useRef<number>(quizSet.questions[0].timeLimitSec);

  // WebSocket + BroadcastChannel refs
  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const isHost = initialRole !== 'STUDENT_ONLY';

  const triggerConfetti = useCallback(() => {
    confetti({
      particleCount: 75,
      spread: 80,
      origin: { y: 0.6 },
    });
  }, []);

  // Broadcast state to WebSocket and BroadcastChannel
  const syncRoomToNetwork = useCallback(
    (nextState: RoomSyncState, resetAnswers: boolean = false) => {
      if (bcRef.current) {
        bcRef.current.postMessage({ type: 'room:state', room: nextState });
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:host_sync',
            room: nextState,
            resetAnswers,
          })
        );
      }
    },
    []
  );

  // Connect WebSocket & BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel('puffyquiz_arena_sync');
      bc.onmessage = (ev) => {
        const data = ev.data;
        if (data?.type === 'room:state' && data.room?.pin === roomPin) {
          setRoomState(data.room);
        } else if (data?.type === 'player:join' && data.pin === roomPin && isHost) {
          setRoomState((prev) => {
            const next = {
              ...prev,
              players: {
                ...prev.players,
                [data.player.id]: data.player,
              },
            };
            syncRoomToNetwork(next);
            return next;
          });
        } else if (data?.type === 'player:answer' && data.pin === roomPin && isHost) {
          handleRecordPlayerAnswer(data.playerId, data.choiceIndex);
        }
      };
      bcRef.current = bc;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (isHost) {
        ws.send(JSON.stringify({ type: 'room:host_sync', room: roomState }));
      } else {
        ws.send(JSON.stringify({ type: 'room:subscribe', pin: roomPin }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'room:state' && msg.room) {
          setRoomState(msg.room);
        }
      } catch {
        // ignore parse error
      }
    };

    return () => {
      ws.close();
      bcRef.current?.close();
      if (isHost && typeof window !== 'undefined') {
        fetch(`/api/rooms/quiz/${encodeURIComponent(roomPin)}/state`, { method: 'DELETE' }).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomPin]);

  // Start chill Lobby BGM on mount if in LOBBY
  useEffect(() => {
    if (roomState.phase === 'LOBBY') {
      soundEngine.startLobbyMusic();
    }
    return () => {
      soundEngine.stopBgm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Calculate Kahoot-style speed points (max 1,000 pts) + streak combo
  const handleRecordPlayerAnswer = useCallback(
    (pid: string, choiceIndex: number) => {
      setRoomState((prev) => {
        if (prev.phase !== 'QUESTION') return prev;
        const p = prev.players[pid];
        if (!p || p.lastAnswer !== null) return prev;

        const elapsedMs = Math.max(120, Date.now() - prev.questionStartedAt);
        const maxMs = prev.timeLimitSec * 1000;
        const isCorrect = choiceIndex === prev.correctIndex;

        let points = 0;
        let nextStreak = 0;
        if (isCorrect) {
          // Up to 1,000 speed points + combo bonus
          const speedRatio = Math.max(0, Math.min(1, 1 - elapsedMs / (maxMs * 1.1)));
          const speedScore = Math.round(500 + 500 * speedRatio);
          nextStreak = p.streak + 1;
          const comboBonus = Math.min(500, (nextStreak - 1) * 100);
          points = speedScore + comboBonus;
        }

        const updatedPlayers: Record<string, PlayerRecord> = {
          ...prev.players,
          [pid]: {
            ...p,
            lastAnswer: choiceIndex,
            lastPoints: points,
            lastReactionMs: elapsedMs,
            score: p.score + points,
            streak: nextStreak,
          },
        };

        const nextState: RoomSyncState = {
          ...prev,
          players: updatedPlayers,
        };

        syncRoomToNetwork(nextState);
        return nextState;
      });
    },
    [syncRoomToNetwork]
  );

  // Student submits answer from mobile pad
  const handleStudentPadPress = (choiceIndex: number) => {
    soundEngine.playPop(choiceIndex);

    if (isHost) {
      handleRecordPlayerAnswer(studentId, choiceIndex);
    } else {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'player:answer',
            pin: roomPin,
            playerId: studentId,
            choiceIndex,
          })
        );
      }
      bcRef.current?.postMessage({
        type: 'player:answer',
        pin: roomPin,
        playerId: studentId,
        choiceIndex,
      });
    }
  };

  // Teacher reveals the answer & shows bar chart + leaderboard
  const handleTeacherReveal = useCallback(() => {
    soundEngine.stopBgm();
    setRoomState((prev) => {
      if (prev.phase === 'REVEAL') return prev;
      const next: RoomSyncState = {
        ...prev,
        phase: 'REVEAL',
      };
      syncRoomToNetwork(next);

      const studentRec = next.players[studentId];
      if (studentRec && studentRec.lastAnswer === next.correctIndex) {
        soundEngine.playCorrect();
        triggerConfetti();
      } else if (studentRec && studentRec.lastAnswer !== null) {
        soundEngine.playWrong();
      } else {
        soundEngine.playCorrect();
        triggerConfetti();
      }

      return next;
    });
  }, [studentId, syncRoomToNetwork, triggerConfetti]);

  // Teacher starts a specific question index
  const handleTeacherStartQuestion = useCallback(
    (index: number) => {
      const q = quizSet.questions[index];
      if (!q) return;

      setTimeLeft(q.timeLimitSec);
      timeLeftRef.current = q.timeLimitSec;
      soundEngine.startCountdownMusic(() => timeLeftRef.current / Math.max(1, q.timeLimitSec));

      setRoomState((prev) => {
        const resetPlayers: Record<string, PlayerRecord> = {};
        for (const pid of Object.keys(prev.players)) {
          resetPlayers[pid] = {
            ...prev.players[pid],
            lastAnswer: null,
            lastPoints: 0,
            lastReactionMs: null,
          };
        }

        const next: RoomSyncState = {
          ...prev,
          phase: 'QUESTION',
          questionIndex: index,
          totalQuestions: quizSet.questions.length,
          questionText: q.question,
          questionImage: q.questionImage,
          options: [...q.options],
          optionImages: q.optionImages ? [...q.optionImages] : undefined,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          timeLimitSec: q.timeLimitSec,
          questionStartedAt: Date.now(),
          players: resetPlayers,
        };
        syncRoomToNetwork(next, true);
        return next;
      });
    },
    [quizSet.questions, syncRoomToNetwork]
  );

  // Classroom AI/Bot classmates answer during QUESTION phase so the graph & podium feel lively
  useEffect(() => {
    if (!isHost || roomState.phase !== 'QUESTION') return;

    const botIds = Object.keys(roomState.players).filter((id) => roomState.players[id]?.isBot);
    const timers: number[] = [];

    botIds.forEach((botId) => {
      const delay = 1600 + Math.random() * Math.min(6000, roomState.timeLimitSec * 550);
      const t = window.setTimeout(() => {
        // 70% chance bot picks the correct answer
        const pickCorrect = Math.random() < 0.72;
        const choice = pickCorrect
          ? roomState.correctIndex
          : Math.floor(Math.random() * 4);
        handleRecordPlayerAnswer(botId, choice);
      }, delay);
      timers.push(t);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [
    isHost,
    roomState.phase,
    roomState.questionIndex,
    roomState.correctIndex,
    roomState.timeLimitSec,
    roomState.players,
    handleRecordPlayerAnswer,
  ]);

  // Countdown timer tick on Host
  useEffect(() => {
    if (!isHost || roomState.phase !== 'QUESTION') return;

    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          timeLeftRef.current = 0;
          window.clearInterval(interval);
          handleTeacherReveal();
          return 0;
        }
        const next = prev - 1;
        timeLeftRef.current = next;
        soundEngine.playTick(next <= 5);
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isHost, roomState.phase, handleTeacherReveal]);

  // Auto-reveal if ALL connected players have answered!
  useEffect(() => {
    if (!isHost || roomState.phase !== 'QUESTION') return;
    const playerList = Object.values(roomState.players) as PlayerRecord[];
    if (playerList.length > 0 && playerList.every((p) => p.lastAnswer !== null)) {
      const t = window.setTimeout(() => {
        handleTeacherReveal();
      }, 500);
      return () => window.clearTimeout(t);
    }
  }, [isHost, roomState.phase, roomState.players, handleTeacherReveal]);

  // Add a fun classroom bot player in Lobby
  const handleAddBotStudent = () => {
    soundEngine.playPop(2);
    const botNames = [
      'น้องปังคุง',
      'ด.ช. กบเขียวซ่า',
      'ด.ญ. ต่ายน้อย',
      'กัปตันดารุมะ',
      'เหมียวอ้วนพุงย้อย',
      'หมีน้อยจอมเขมือบ',
    ];
    const id = 'bot_' + Math.random().toString(36).slice(2, 7);
    const count = Object.keys(roomState.players).length;
    const newBot: PlayerRecord = {
      id,
      name: botNames[count % botNames.length] + ` #${count + 1}`,
      avatarId: count % AVATAR_PRESETS.length,
      score: 0,
      streak: 0,
      lastAnswer: null,
      lastPoints: 0,
      lastReactionMs: null,
      isBot: true,
    };

    setRoomState((prev) => {
      const next = {
        ...prev,
        players: {
          ...prev.players,
          [id]: newBot,
        },
      };
      syncRoomToNetwork(next);
      return next;
    });
  };

  // Student Join Form Submit
  const handleStudentJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playPop(0);
    const trimmedPin = joinPinInput.trim() || roomPin;
    setRoomPin(trimmedPin);

    const newPlayer: PlayerRecord = {
      id: studentId,
      name: studentName.trim() || 'นักเรียนแก้มป่อง',
      avatarId: studentAvatarConfig.baseId,
      avatarConfig: studentAvatarConfig,
      score: roomState.players[studentId]?.score || 0,
      streak: roomState.players[studentId]?.streak || 0,
      lastAnswer: roomState.players[studentId]?.lastAnswer ?? null,
      lastPoints: roomState.players[studentId]?.lastPoints || 0,
      lastReactionMs: roomState.players[studentId]?.lastReactionMs ?? null,
    };

    setStudentJoined(true);

    if (isHost) {
      setRoomState((prev) => {
        const next = {
          ...prev,
          players: {
            ...prev.players,
            [studentId]: newPlayer,
          },
        };
        syncRoomToNetwork(next);
        return next;
      });
    } else {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'player:join',
            pin: trimmedPin,
            player: newPlayer,
          })
        );
      }
      bcRef.current?.postMessage({
        type: 'player:join',
        pin: trimmedPin,
        player: newPlayer,
      });
    }
  };

  const handleCopyStudentJoinUrl = () => {
    const url = `${window.location.origin}${window.location.pathname}?mode=student&pin=${roomState.pin}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const playerList: PlayerRecord[] = (Object.values(roomState.players) as PlayerRecord[]).sort(
    (a, b) => b.score - a.score
  );
  const answeredCount = playerList.filter((p) => p.lastAnswer !== null).length;
  const myPlayerRecord = roomState.players[studentId];

  // Calculate answer distribution [Red, Blue, Yellow, Green]
  const answerCounts = [0, 0, 0, 0];
  playerList.forEach((p) => {
    if (p.lastAnswer !== null && p.lastAnswer >= 0 && p.lastAnswer <= 3) {
      answerCounts[p.lastAnswer]++;
    }
  });
  const totalAnswered = Math.max(1, answeredCount);

  return (
    <div className="min-h-screen bg-gag-halftone flex flex-col p-3 md:p-5">
      {/* Top Mode & View Switcher Bar */}
      <div className="max-w-[1440px] w-full mx-auto gag-card bg-white px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              soundEngine.stopBgm();
              onExit();
            }}
            className="gag-btn-neutral bg-zinc-100 hover:bg-zinc-200 text-[#2B2A33] px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" />
            หน้าแรก
          </button>
          <div>
            <div className="text-xs font-extrabold text-zinc-500">
              โหมดแยก 2 จอ (จอครู + มือถือเด็ก) · PIN ห้อง:{' '}
              <span className="font-mono text-[#D93348] font-black">{roomState.pin}</span>
            </div>
            <div className="text-base font-black font-gag text-[#2B2A33] truncate max-w-[260px] md:max-w-[360px]">
              {roomState.quizTitle}
            </div>
          </div>
        </div>

        {/* View Switcher: Split-Screen (Both) vs Teacher Only vs Student Mobile Only */}
        <div className="flex items-center gap-1.5 p-1 bg-zinc-100 rounded-xl border-2 border-[#2B2A33]">
          <button
            onClick={() => setViewLayout('SPLIT')}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewLayout === 'SPLIT'
                ? 'bg-[#FFD45A] text-[#2B2A33] border-2 border-[#2B2A33]'
                : 'text-zinc-600 hover:text-black'
            }`}
          >
            <Columns className="w-4 h-4" />
            จอคู่ขนาน
          </button>
          <button
            onClick={() => setViewLayout('TEACHER_ONLY')}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewLayout === 'TEACHER_ONLY'
                ? 'bg-[#1B6FE0] text-white border-2 border-[#2B2A33]'
                : 'text-zinc-600 hover:text-black'
            }`}
          >
            <Monitor className="w-4 h-4" />
            จอครู
          </button>
          <button
            onClick={() => setViewLayout('STUDENT_ONLY')}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewLayout === 'STUDENT_ONLY'
                ? 'bg-[#168A4A] text-white border-2 border-[#2B2A33]'
                : 'text-zinc-600 hover:text-black'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            จอมือถือเด็ก
          </button>
        </div>

        {/* Copy Join Link & Sound Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyStudentJoinUrl}
            className="gag-btn-neutral bg-amber-100 text-[#2B2A33] px-3 py-2 rounded-xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copiedLink ? 'คัดลอกแล้ว!' : 'คัดลอกลิงก์'}
          </button>
          <button
            onClick={toggleMute}
            className="gag-btn-neutral bg-white text-[#2B2A33] p-2 rounded-xl"
            aria-label="เปิด/ปิดเสียง"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-600" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Workspace: Split-Screen OR Fullscreen Teacher OR Fullscreen Student */}
      <div
        className={`max-w-[1440px] w-full mx-auto flex-1 grid gap-5 items-stretch ${
          viewLayout === 'SPLIT' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {/* ============================================================
            LEFT / MAIN PANE: TEACHER HOST SCREEN (PROJECTOR)
            ============================================================ */}
        {(viewLayout === 'SPLIT' || viewLayout === 'TEACHER_ONLY') && (
          <div
            className={`${
              viewLayout === 'SPLIT' ? 'lg:col-span-8' : ''
            } gag-card bg-white p-5 md:p-7 flex flex-col justify-between`}
          >
            {/* TEACHER PHASE 1: LOBBY */}
            {roomState.phase === 'LOBBY' && (
              <div className="flex flex-col justify-between h-full gap-6">
                {/* PIN Banner */}
                <div className="bg-[#FFD45A] border-4 border-[#2B2A33] rounded-2xl p-5 shadow-[0_6px_0_#2B2A33] flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-black text-[#2B2A33] opacity-80">
                      📺 จอครู (Teacher Host)
                    </div>
                    <h2 className="text-2xl md:text-3xl font-black font-gag text-[#2B2A33] mt-0.5">
                      รหัสเข้าห้องเรียน (PIN)
                    </h2>
                  </div>
                  <div className="bg-white border-4 border-[#2B2A33] px-6 py-2.5 rounded-2xl shadow-[0_4px_0_#2B2A33] text-center shrink-0">
                    <div className="text-4xl md:text-5xl font-black font-mono tabular-nums tracking-wider text-[#D93348]">
                      {roomState.pin}
                    </div>
                  </div>
                </div>

                {/* Connected Chubby Cartoon Players in Lobby */}
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2 font-black text-lg text-[#2B2A33]">
                      <Users className="w-5 h-5 text-[#1B6FE0]" />
                      <span>ผู้เล่นในห้อง ({playerList.length} คน)</span>
                    </div>
                    <button
                      onClick={handleAddBotStudent}
                      className="gag-btn-neutral bg-zinc-100 hover:bg-zinc-200 text-[#2B2A33] px-3.5 py-2 rounded-xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-4 h-4 text-[#1B6FE0]" />
                      + เพิ่มเพื่อนแก้มป่องจำลอง
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                    {playerList.map((player) => (
                      <div
                        key={player.id}
                        className="gag-card-sm p-3 bg-[#FAF7F2] flex items-center gap-3"
                      >
                        <ChubbyCartoonAvatar
                          avatarId={player.avatarId}
                          customConfig={player.avatarConfig}
                          size={48}
                          className="animate-mascot-bop"
                        />
                        <div className="min-w-0">
                          <div className="font-black text-sm text-[#2B2A33] truncate">
                            {player.name}
                          </div>
                          <div className="text-[11px] font-bold text-zinc-500">
                            {player.id === studentId ? '📱 จอมือถือของคุณ' : 'พร้อมลุย!'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Start Game CTA */}
                <div className="flex items-center justify-between flex-wrap gap-4 pt-4 border-t-3 border-zinc-200">
                  <div className="text-xs md:text-sm font-bold text-zinc-600">
                    มีคำถามทั้งหมด {quizSet.questions.length} ข้อ · คิดคะแนนตามความไวสูงสุด 1,000 แต้ม + คอมโบ!
                  </div>
                  <button
                    onClick={() => handleTeacherStartQuestion(0)}
                    className="gag-btn-neutral bg-[#168A4A] text-white px-8 py-4 rounded-2xl font-black text-xl flex items-center gap-2.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-6 h-6 fill-current" />
                    เริ่มเกมคำถามข้อที่ 1 เลย!
                  </button>
                </div>
              </div>
            )}

            {/* TEACHER PHASE 2 & 3: QUESTION & REVEAL */}
            {(roomState.phase === 'QUESTION' || roomState.phase === 'REVEAL') && (
              <div className="flex flex-col justify-between h-full gap-5">
                {/* Top Status Header on Teacher Screen */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-3 border-zinc-200">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl border-4 border-[#2B2A33] flex flex-col items-center justify-center font-mono tabular-nums shadow-[0_4px_0_#2B2A33] ${
                        timeLeft <= 5 && roomState.phase === 'QUESTION'
                          ? 'bg-[#D93348] text-white animate-bounce'
                          : 'bg-[#FFD45A] text-[#2B2A33]'
                      }`}
                    >
                      <span className="text-xl md:text-2xl font-black leading-none">{timeLeft}</span>
                      <span className="text-[10px] font-bold">วินาที</span>
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-zinc-500">
                        📺 จอครูโชว์โจทย์ · ข้อที่ {roomState.questionIndex + 1} /{' '}
                        {roomState.totalQuestions}
                      </div>
                      <div className="text-sm font-black text-[#1B6FE0]">
                        ส่งคำตอบแล้ว {answeredCount} / {playerList.length} คน
                      </div>
                    </div>
                  </div>

                  {roomState.phase === 'QUESTION' ? (
                    <button
                      onClick={handleTeacherReveal}
                      className="gag-btn-neutral bg-[#168A4A] text-white px-5 py-2.5 rounded-xl font-black text-sm md:text-base flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-4 h-4" />
                      คลิกเฉลย & ดูกราฟสรุป
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (roomState.questionIndex + 1 < roomState.totalQuestions) {
                          handleTeacherStartQuestion(roomState.questionIndex + 1);
                        } else {
                          soundEngine.startPodiumMusic();
                          triggerConfetti();
                          setRoomState((prev) => {
                            const next: RoomSyncState = { ...prev, phase: 'PODIUM' };
                            syncRoomToNetwork(next);
                            return next;
                          });
                        }
                      }}
                      className="gag-btn-neutral bg-[#1B6FE0] text-white px-5 py-2.5 rounded-xl font-black text-sm md:text-base flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <span>
                        {roomState.questionIndex + 1 < roomState.totalQuestions
                          ? 'ไปข้อถัดไป'
                          : 'ฉลองโพเดียม 1-3!'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Question Prompt + Optional Question Image on Teacher Screen */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 py-2">
                  {roomState.questionImage && (
                    <img
                      src={roomState.questionImage}
                      alt={roomState.questionText}
                      referrerPolicy="no-referrer"
                      className="h-24 md:h-32 w-auto max-w-[220px] object-contain rounded-2xl border-4 border-[#2B2A33] bg-[#FAF7F2] p-1.5 shadow-[0_4px_0_#2B2A33] shrink-0"
                    />
                  )}
                  <h2 className="text-2xl md:text-4xl font-black font-gag text-[#2B2A33] leading-snug text-center sm:text-left text-balance">
                    {roomState.questionText}
                  </h2>
                </div>

                {/* If REVEAL: Show Bar Chart + Leaderboard + Explanation */}
                {roomState.phase === 'REVEAL' && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                    {/* Bar Graph */}
                    <div className="md:col-span-6 bg-zinc-50 border-3 border-[#2B2A33] rounded-2xl p-4">
                      <div className="text-xs font-extrabold text-zinc-600 mb-2 flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4" />
                        กราฟสรุปการกดปุ่ม 4 สีจากมือถือเด็ก
                      </div>
                      <div className="grid grid-cols-4 gap-3 items-end h-28 pt-4 px-2">
                        {COLOR_CONFIGS.map((cfg, idx) => {
                          const cnt = answerCounts[idx];
                          const pct = Math.round((cnt / totalAnswered) * 100);
                          const barH = Math.max(14, Math.round((cnt / totalAnswered) * 68));
                          const isCorrect = idx === roomState.correctIndex;
                          return (
                            <div key={cfg.index} className="flex flex-col items-center">
                              <span className="text-xs font-black font-mono tabular-nums mb-1">
                                {cnt} คน
                              </span>
                              <div
                                style={{ height: `${barH}px`, backgroundColor: cfg.bgHex }}
                                className={`w-full rounded-t-xl border-3 border-[#2B2A33] ${
                                  isCorrect ? 'ring-4 ring-[#FFD45A]' : 'opacity-65'
                                }`}
                              />
                              <span className="text-xs font-black mt-1">
                                {cfg.symbol} {isCorrect ? '✔' : ''} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {roomState.explanation && (
                        <div className="mt-3 pt-2 border-t-2 border-zinc-200 text-xs font-bold text-emerald-800">
                          💡 {roomState.explanation}
                        </div>
                      )}
                    </div>

                    {/* Top Score Leaderboard */}
                    <div className="md:col-span-6 bg-amber-50 border-3 border-[#2B2A33] rounded-2xl p-4">
                      <div className="text-xs font-extrabold text-zinc-700 mb-2 flex items-center gap-1.5">
                        <Trophy className="w-4 h-4 text-amber-600" />
                        อันดับคะแนนความไว (Top Speed Leaderboard)
                      </div>
                      <div className="space-y-2">
                        {playerList.slice(0, 4).map((p, idx) => (
                          <div
                            key={p.id}
                            className="bg-white border-2 border-[#2B2A33] rounded-xl px-3 py-1.5 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-black text-xs w-5 text-center">
                                #{idx + 1}
                              </span>
                              <ChubbyCartoonAvatar
                                avatarId={p.avatarId}
                                customConfig={p.avatarConfig}
                                size={32}
                              />
                              <span className="font-extrabold text-xs md:text-sm truncate">
                                {p.name}
                              </span>
                              {p.streak >= 2 && (
                                <span className="text-[11px] font-black text-orange-600">
                                  🔥x{p.streak}
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0 font-mono tabular-nums">
                              <span className="font-black text-sm text-[#2B2A33]">
                                {p.score.toLocaleString()}
                              </span>
                              {p.lastPoints > 0 && (
                                <span className="ml-1.5 text-[11px] font-extrabold text-emerald-600">
                                  +{p.lastPoints}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4 Geometric Choices + Optional Images Displayed on Teacher Projector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {COLOR_CONFIGS.map((cfg, idx) => {
                    const isCorrect = idx === roomState.correctIndex;
                    const dimmed = roomState.phase === 'REVEAL' && !isCorrect;
                    const optImg = roomState.optionImages?.[idx];
                    return (
                      <div
                        key={cfg.index}
                        className={`${cfg.btnClass} p-4 md:p-5 flex items-center gap-3.5 ${
                          dimmed ? 'opacity-40' : ''
                        } ${
                          roomState.phase === 'REVEAL' && isCorrect
                            ? 'ring-6 ring-[#FFD45A]'
                            : ''
                        }`}
                      >
                        <div className="w-12 h-12 rounded-xl bg-black/15 border-3 border-[#2B2A33] flex items-center justify-center shrink-0">
                          <GeometricShapeIcon index={idx} size={34} />
                        </div>
                        {optImg && (
                          <img
                            src={optImg}
                            alt={roomState.options[idx]}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 object-contain rounded-xl bg-white border-2 border-[#2B2A33] p-1 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold opacity-90">
                            {cfg.nameTh} ({cfg.symbol})
                          </div>
                          <div className="text-lg md:text-2xl font-black font-gag leading-snug break-words">
                            {roomState.options[idx]}
                          </div>
                        </div>
                        {roomState.phase === 'REVEAL' && isCorrect && (
                          <CheckCircle2 className="w-7 h-7 shrink-0 text-white" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TEACHER PHASE 4: PODIUM 1-3 */}
            {roomState.phase === 'PODIUM' && (
              <div className="flex flex-col justify-between h-full gap-6 text-center">
                <div>
                  <div className="inline-flex items-center gap-2 bg-[#FFD45A] border-3 border-[#2B2A33] px-4 py-1 rounded-xl font-black text-sm mb-2">
                    <Trophy className="w-4 h-4" />
                    โพเดียมฉลองแชมป์ 3 อันดับแรก!
                  </div>
                  <h2 className="text-3xl md:text-4xl font-black font-gag text-[#2B2A33]">
                    สรุปผลผู้พิชิต {roomState.quizTitle}
                  </h2>
                </div>

                {/* 1st, 2nd, 3rd Podium Pillars */}
                <div className="grid grid-cols-3 gap-3 md:gap-5 items-end max-w-2xl mx-auto w-full pt-4">
                  {/* 2nd Place */}
                  {playerList[1] ? (
                    <div className="flex flex-col items-center">
                      <ChubbyCartoonAvatar
                        avatarId={playerList[1].avatarId}
                        customConfig={playerList[1].avatarConfig}
                        size={74}
                      />
                      <div className="font-black text-sm md:text-base mt-1 truncate max-w-full">
                        {playerList[1].name}
                      </div>
                      <div className="font-mono tabular-nums font-black text-xs text-zinc-600 mb-2">
                        {playerList[1].score.toLocaleString()} แต้ม
                      </div>
                      <div className="w-full h-28 bg-[#1B6FE0] text-white border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                        <span className="text-3xl font-black font-gag">2</span>
                        <span className="text-xs font-bold">รองแชมป์</span>
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  {/* 1st Place Champion */}
                  {playerList[0] ? (
                    <div className="flex flex-col items-center">
                      <ChubbyCartoonAvatar
                        avatarId={playerList[0].avatarId}
                        customConfig={playerList[0].avatarConfig}
                        size={96}
                        mood="WINNER"
                        className="animate-mascot-bop"
                      />
                      <div className="font-black text-base md:text-lg mt-1 truncate max-w-full text-[#A3202F]">
                        👑 {playerList[0].name}
                      </div>
                      <div className="font-mono tabular-nums font-black text-sm text-[#2B2A33] mb-2">
                        {playerList[0].score.toLocaleString()} แต้ม
                      </div>
                      <div className="w-full h-40 bg-[#FFD45A] text-[#2B2A33] border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                        <span className="text-5xl font-black font-gag">1</span>
                        <span className="text-xs font-black">แชมป์อันดับ 1</span>
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  {/* 3rd Place */}
                  {playerList[2] ? (
                    <div className="flex flex-col items-center">
                      <ChubbyCartoonAvatar
                        avatarId={playerList[2].avatarId}
                        customConfig={playerList[2].avatarConfig}
                        size={68}
                      />
                      <div className="font-black text-sm md:text-base mt-1 truncate max-w-full">
                        {playerList[2].name}
                      </div>
                      <div className="font-mono tabular-nums font-black text-xs text-zinc-600 mb-2">
                        {playerList[2].score.toLocaleString()} แต้ม
                      </div>
                      <div className="w-full h-20 bg-[#168A4A] text-white border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                        <span className="text-2xl font-black font-gag">3</span>
                        <span className="text-xs font-bold">อันดับ 3</span>
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}
                </div>

                <div className="flex justify-center gap-3 pt-4">
                  <button
                    onClick={() => handleTeacherStartQuestion(0)}
                    className="gag-btn-neutral bg-[#168A4A] text-white px-6 py-3 rounded-2xl font-black text-base flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-5 h-5" />
                    เริ่มรอบใหม่
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            RIGHT / MOBILE PANE: STUDENT GIANT 4-COLOR MOBILE CONTROLLER
            ============================================================ */}
        {(viewLayout === 'SPLIT' || viewLayout === 'STUDENT_ONLY') && (
          <div
            className={`${
              viewLayout === 'SPLIT' ? 'lg:col-span-4' : 'max-w-lg mx-auto w-full'
            } gag-card bg-[#2B2A33] p-3.5 flex flex-col`}
          >
            {/* Inner Smartphone Screen Frame */}
            <div className="bg-[#FAF7F2] rounded-2xl border-3 border-[#2B2A33] flex-1 flex flex-col justify-between p-4 overflow-hidden">
              {/* Top Mobile Status Bar */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b-3 border-[#2B2A33]">
                <div className="flex items-center gap-2 min-w-0">
                  <ChubbyCartoonAvatar
                    avatarId={myPlayerRecord?.avatarId ?? studentAvatar}
                    customConfig={myPlayerRecord?.avatarConfig ?? studentAvatarConfig}
                    size={42}
                    mood={
                      roomState.phase === 'REVEAL' &&
                      myPlayerRecord?.lastAnswer === roomState.correctIndex
                        ? 'WINNER'
                        : 'NORMAL'
                    }
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-zinc-500 flex items-center gap-1">
                      <Smartphone className="w-3 h-3" />
                      จอมือถือเด็ก · PIN {roomState.pin}
                    </div>
                    <div className="font-black text-sm text-[#2B2A33] truncate">
                      {myPlayerRecord?.name || studentName}
                    </div>
                  </div>
                </div>

                {/* Student Score & Streak */}
                <div className="flex items-center gap-2 shrink-0">
                  {(myPlayerRecord?.streak || 0) >= 1 && (
                    <div className="bg-orange-100 border-2 border-[#2B2A33] px-2.5 py-1 rounded-xl font-black text-xs text-orange-700 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 fill-orange-500" />
                      x{myPlayerRecord?.streak}
                    </div>
                  )}
                  <div className="bg-[#FFD45A] border-2 border-[#2B2A33] px-3 py-1 rounded-xl font-mono tabular-nums font-black text-sm text-[#2B2A33]">
                    {(myPlayerRecord?.score || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* STUDENT SCREEN CONTENT BY PHASE */}
              {!studentJoined || roomState.phase === 'LOBBY' ? (
                <form
                  onSubmit={handleStudentJoinRoom}
                  className="my-auto py-2 flex flex-col gap-3"
                >
                  <div className="text-center">
                    <div className="relative inline-block mb-1">
                      <div className="w-24 h-24 rounded-full bg-amber-100 border-3 border-[#2B2A33] flex items-center justify-center shadow-[0_4px_0_#2B2A33]">
                        <ChubbyCartoonAvatar
                          customConfig={studentAvatarConfig}
                          size={82}
                          className="animate-mascot-bop"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playPop(2);
                          const rand = createRandomAvatarConfig();
                          setStudentAvatarConfig(rand);
                          setStudentAvatar(rand.baseId);
                          if (isHost) {
                            setRoomState((prev) => {
                              const next = {
                                ...prev,
                                players: {
                                  ...prev.players,
                                  [studentId]: {
                                    ...prev.players[studentId],
                                    avatarId: rand.baseId,
                                    avatarConfig: rand,
                                  },
                                },
                              };
                              syncRoomToNetwork(next);
                              return next;
                            });
                          }
                        }}
                        className="absolute -bottom-1 -right-3 bg-[#FFD45A] hover:bg-amber-300 text-[#2B2A33] font-black text-[11px] px-2.5 py-1 rounded-full border-2 border-[#2B2A33] shadow-[0_2px_0_#2B2A33] cursor-pointer"
                      >
                        🎲 สุ่มชุด
                      </button>
                    </div>
                    <h3 className="text-base font-black font-gag text-[#2B2A33]">
                      แต่งตัวละครระหว่างรอครูกดเริ่ม!
                    </h3>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => {
                        setStudentName(e.target.value);
                        if (isHost) {
                          setRoomState((prev) => ({
                            ...prev,
                            players: {
                              ...prev.players,
                              [studentId]: {
                                ...prev.players[studentId],
                                name: e.target.value || 'นักเรียนแก้มป่อง',
                              },
                            },
                          }));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border-2 border-[#2B2A33] font-extrabold text-xs bg-white text-center"
                      placeholder="พิมพ์ชื่อเล่น..."
                    />
                  </div>

                  {/* Kahoot-style Dress-Up Tabs */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'base', label: '🧑 ตัว' },
                          { id: 'hat', label: '👑 หมวก' },
                          { id: 'glasses', label: '🕶️ แว่น' },
                          { id: 'accessory', label: '🎈 พร็อพ' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDressUpTab(t.id)}
                          className={`py-1.5 rounded-lg font-black text-[11px] border-2 border-[#2B2A33] cursor-pointer ${
                            dressUpTab === t.id
                              ? 'bg-[#FFD45A] text-[#2B2A33]'
                              : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {dressUpTab === 'base' && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {AVATAR_PRESETS.map((preset) => (
                          <button
                            type="button"
                            key={preset.id}
                            onClick={() => {
                              soundEngine.playPop(preset.id);
                              const nextCfg = { ...studentAvatarConfig, baseId: preset.id };
                              setStudentAvatar(preset.id);
                              setStudentAvatarConfig(nextCfg);
                              if (isHost) {
                                setRoomState((prev) => {
                                  const next = {
                                    ...prev,
                                    players: {
                                      ...prev.players,
                                      [studentId]: {
                                        ...prev.players[studentId],
                                        avatarId: preset.id,
                                        avatarConfig: nextCfg,
                                      },
                                    },
                                  };
                                  syncRoomToNetwork(next);
                                  return next;
                                });
                              }
                            }}
                            className={`p-1 rounded-xl border-2 flex flex-col items-center cursor-pointer ${
                              studentAvatarConfig.baseId === preset.id
                                ? 'bg-[#FFD45A] border-[#2B2A33]'
                                : 'bg-white border-zinc-300'
                            }`}
                          >
                            <ChubbyCartoonAvatar
                              customConfig={{ ...studentAvatarConfig, baseId: preset.id }}
                              size={36}
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {dressUpTab === 'hat' && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {HAT_OPTIONS.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => {
                              soundEngine.playPop(0);
                              const nextCfg: CustomAvatarConfig = {
                                ...studentAvatarConfig,
                                hat: item.id as HatStyle,
                              };
                              setStudentAvatarConfig(nextCfg);
                              if (isHost) {
                                setRoomState((prev) => {
                                  const next = {
                                    ...prev,
                                    players: {
                                      ...prev.players,
                                      [studentId]: {
                                        ...prev.players[studentId],
                                        avatarConfig: nextCfg,
                                      },
                                    },
                                  };
                                  syncRoomToNetwork(next);
                                  return next;
                                });
                              }
                            }}
                            className={`p-1.5 rounded-xl border-2 flex flex-col items-center cursor-pointer ${
                              studentAvatarConfig.hat === item.id
                                ? 'bg-rose-200 border-[#2B2A33]'
                                : 'bg-white border-zinc-300'
                            }`}
                          >
                            <span className="text-lg">{item.emoji}</span>
                            <span className="text-[10px] font-black truncate w-full text-center">
                              {item.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {dressUpTab === 'glasses' && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {GLASSES_OPTIONS.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => {
                              soundEngine.playPop(1);
                              const nextCfg: CustomAvatarConfig = {
                                ...studentAvatarConfig,
                                glasses: item.id as GlassesStyle,
                              };
                              setStudentAvatarConfig(nextCfg);
                              if (isHost) {
                                setRoomState((prev) => {
                                  const next = {
                                    ...prev,
                                    players: {
                                      ...prev.players,
                                      [studentId]: {
                                        ...prev.players[studentId],
                                        avatarConfig: nextCfg,
                                      },
                                    },
                                  };
                                  syncRoomToNetwork(next);
                                  return next;
                                });
                              }
                            }}
                            className={`p-1.5 rounded-xl border-2 flex flex-col items-center cursor-pointer ${
                              studentAvatarConfig.glasses === item.id
                                ? 'bg-sky-200 border-[#2B2A33]'
                                : 'bg-white border-zinc-300'
                            }`}
                          >
                            <span className="text-lg">{item.emoji}</span>
                            <span className="text-[10px] font-black truncate w-full text-center">
                              {item.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {dressUpTab === 'accessory' && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {ACCESSORY_OPTIONS.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => {
                              soundEngine.playPop(3);
                              const nextCfg: CustomAvatarConfig = {
                                ...studentAvatarConfig,
                                accessory: item.id as AccessoryStyle,
                              };
                              setStudentAvatarConfig(nextCfg);
                              if (isHost) {
                                setRoomState((prev) => {
                                  const next = {
                                    ...prev,
                                    players: {
                                      ...prev.players,
                                      [studentId]: {
                                        ...prev.players[studentId],
                                        avatarConfig: nextCfg,
                                      },
                                    },
                                  };
                                  syncRoomToNetwork(next);
                                  return next;
                                });
                              }
                            }}
                            className={`p-1.5 rounded-xl border-2 flex flex-col items-center cursor-pointer ${
                              studentAvatarConfig.accessory === item.id
                                ? 'bg-emerald-200 border-[#2B2A33]'
                                : 'bg-white border-zinc-300'
                            }`}
                          >
                            <span className="text-lg">{item.emoji}</span>
                            <span className="text-[10px] font-black truncate w-full text-center">
                              {item.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {!studentJoined && (
                    <button
                      type="submit"
                      className="gag-btn-neutral bg-[#168A4A] text-white py-2.5 rounded-xl font-black text-sm"
                    >
                      เข้าร่วมห้องเรียน!
                    </button>
                  )}
                </form>
              ) : roomState.phase === 'QUESTION' ? (
                <div className="flex-1 flex flex-col justify-between py-3 gap-3">
                  {/* If student already tapped a color button, show speed lock state */}
                  {myPlayerRecord && myPlayerRecord.lastAnswer !== null ? (
                    <div className="my-auto text-center p-6 gag-card-sm bg-[#FFD45A]">
                      <div className="flex justify-center mb-3">
                        <GeometricShapeIcon index={myPlayerRecord.lastAnswer} size={64} />
                      </div>
                      <h3 className="text-2xl font-black font-gag text-[#2B2A33]">
                        ส่งคำตอบไวปานสายฟ้า!
                      </h3>
                      <p className="text-sm font-extrabold text-zinc-800 mt-1">
                        คุณเลือก {COLOR_CONFIGS[myPlayerRecord.lastAnswer].nameTh} (
                        {COLOR_CONFIGS[myPlayerRecord.lastAnswer].symbol})
                      </p>
                      <div className="mt-3 inline-block bg-white border-2 border-[#2B2A33] px-3 py-1 rounded-xl font-mono tabular-nums text-xs font-black">
                        ความเร็ว: {((myPlayerRecord.lastReactionMs || 500) / 1000).toFixed(2)}{' '}
                        วินาที · รอดูเฉลยบนจอครู!
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-center">
                        <span className="text-xs font-extrabold text-zinc-500">
                          ดูโจทย์ที่จอครู แล้วกดปุ่มสีเรขาคณิตให้ไวที่สุด!
                        </span>
                      </div>
                      {/* 4 GIANT FULL-SCREEN 3D PUFFY BUTTONS ON STUDENT PHONE */}
                      <div className="grid grid-cols-2 gap-3.5 flex-1 min-h-[340px]">
                        {COLOR_CONFIGS.map((cfg, idx) => {
                          const optImg = roomState.optionImages?.[idx];
                          return (
                            <button
                              key={cfg.index}
                              onClick={() => handleStudentPadPress(idx)}
                              className={`${cfg.btnClass} flex flex-col items-center justify-center gap-2 p-3.5 h-full min-h-[155px]`}
                            >
                              {optImg ? (
                                <div className="flex items-center gap-2">
                                  <GeometricShapeIcon index={idx} size={42} />
                                  <img
                                    src={optImg}
                                    alt={cfg.nameTh}
                                    referrerPolicy="no-referrer"
                                    className="w-14 h-14 object-contain rounded-xl bg-white border-2 border-[#2B2A33] p-0.5"
                                  />
                                </div>
                              ) : (
                                <GeometricShapeIcon index={idx} size={64} />
                              )}
                              <span className="text-lg font-black font-gag">{cfg.nameTh}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              ) : roomState.phase === 'REVEAL' ? (
                <div className="my-auto py-6 text-center">
                  {myPlayerRecord?.lastAnswer === roomState.correctIndex ? (
                    <div className="gag-card-sm bg-[#168A4A] text-white p-6">
                      <CheckCircle2 className="w-14 h-14 mx-auto mb-2" />
                      <h3 className="text-2xl font-black font-gag">ถูกต้องนะคร้าบ!</h3>
                      <div className="text-3xl font-black font-mono tabular-nums mt-2">
                        +{myPlayerRecord.lastPoints.toLocaleString()} แต้ม
                      </div>
                      <div className="mt-2 text-xs font-extrabold bg-black/20 inline-block px-3 py-1 rounded-xl">
                        🔥 คอมโบตอบถูกติดกัน {myPlayerRecord.streak} ข้อ!
                      </div>
                    </div>
                  ) : (
                    <div className="gag-card-sm bg-[#D93348] text-white p-6">
                      <XCircle className="w-14 h-14 mx-auto mb-2" />
                      <h3 className="text-2xl font-black font-gag">
                        {myPlayerRecord?.lastAnswer === null ? 'หมดเวลาซะก่อน!' : 'พลาดไปนิดเดียว!'}
                      </h3>
                      <p className="text-sm font-bold mt-2">
                        คำตอบที่ถูกคือ {COLOR_CONFIGS[roomState.correctIndex].symbol}{' '}
                        {COLOR_CONFIGS[roomState.correctIndex].nameTh}
                      </p>
                      <div className="mt-3 text-xs font-extrabold bg-black/20 inline-block px-3 py-1 rounded-xl">
                        ข้อหน้าเอาใหม่ สู้ๆ!
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* PODIUM ON STUDENT MOBILE */
                <div className="my-auto py-6 text-center">
                  <ChubbyCartoonAvatar
                    avatarId={myPlayerRecord?.avatarId ?? studentAvatar}
                    size={96}
                    mood="WINNER"
                    className="mx-auto mb-3 animate-mascot-bop"
                  />
                  <h3 className="text-2xl font-black font-gag text-[#2B2A33]">
                    จบการแข่งขันแล้ว!
                  </h3>
                  <div className="text-3xl font-black font-mono tabular-nums text-[#D93348] my-2">
                    {(myPlayerRecord?.score || 0).toLocaleString()} แต้ม
                  </div>
                  <p className="text-xs font-bold text-zinc-600">
                    คุณได้อันดับที่ #{playerList.findIndex((p) => p.id === studentId) + 1} ของห้อง!
                  </p>
                </div>
              )}

              {/* Bottom Mobile Footer */}
              <div className="pt-2 border-t-2 border-zinc-200 flex items-center justify-between text-[11px] font-bold text-zinc-500">
                <span>ความเร็วสูงสุด 1,000 แต้ม/ข้อ</span>
                <span>PuffyQuiz Pad</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
