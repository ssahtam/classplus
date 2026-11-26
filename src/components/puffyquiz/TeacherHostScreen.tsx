'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Volume2,
  VolumeX,
  Play,
  Eye,
  ArrowRight,
  RotateCcw,
  Users,
  Trophy,
  CheckCircle2,
  Copy,
  Check,
  Home,
  UserPlus,
  BarChart3,
  ExternalLink,
  QrCode,
  ZoomIn,
  X,
  XCircle,
  BookOpenCheck,
} from 'lucide-react';
import { useGameGradebookSync } from '@/lib/use-game-gradebook-sync';
import { QuizSet } from '@/lib/puffyquiz/quizSets';
import { QRCodeSVG } from 'qrcode.react';
import {
  COLOR_CONFIGS,
  GeometricShapeIcon,
  ChubbyCartoonAvatar,
  AVATAR_PRESETS,
  createRandomAvatarConfig,
} from './ChubbyMascot';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';
import { trackResearch } from '@/lib/research/client';
import {
  KahootPlayer,
  KahootRoomState,
  KahootRoomConnection,
  buildStudentJoinUrl,
  calculateKahootSpeedScore,
} from '@/lib/puffyquiz/kahootRoomClient';

interface TeacherHostScreenProps {
  quizSet: QuizSet;
  initialPin?: string;
  onExit: () => void;
}

export const TeacherHostScreen: React.FC<TeacherHostScreenProps> = ({
  quizSet,
  initialPin,
  onExit,
}) => {
  const [isMuted, setIsMuted] = useState<boolean>(soundEngine.getMuted());
  const [copiedStudentUrl, setCopiedStudentUrl] = useState<boolean>(false);
  const [copiedPin, setCopiedPin] = useState<boolean>(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const [roomPin] = useState<string>(() => {
    if (initialPin && /^\d{4}$/.test(initialPin)) return initialPin;
    return String(Math.floor(1000 + Math.random() * 9000));
  });

  // Automatically clean up previous room when teacher hosts a new quiz
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const prevHostPin = localStorage.getItem('classplus_host_puffy_pin');
      if (prevHostPin && prevHostPin !== roomPin) {
        fetch(`/api/rooms/quiz/${encodeURIComponent(prevHostPin)}/state`, { method: 'DELETE' }).catch(() => {});
      }
      localStorage.setItem('classplus_host_puffy_pin', roomPin);
    } catch {}
  }, [roomPin]);

  const [roomState, setRoomState] = useState<KahootRoomState>(() => {
    const firstQ = quizSet.questions[0];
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
      players: {},
    };
  });

  const roomStateRef = useRef(roomState);
  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  const [timeLeft, setTimeLeft] = useState<number>(quizSet.questions[0].timeLimitSec);
  const timeLeftRef = useRef<number>(quizSet.questions[0].timeLimitSec);
  const connRef = useRef<KahootRoomConnection | null>(null);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [networkPort, setNetworkPort] = useState<number | string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      fetch('/api/network-ip')
        .then((res) => res.json())
        .then((data) => {
          if (data?.hasLanIp && data?.lanIp) {
            setLanIp(data.lanIp);
          }
          if (data?.port) {
            setNetworkPort(data.port);
          }
        })
        .catch(() => {});
    }
  }, []);

  const studentJoinUrl = React.useMemo(() => {
    if (typeof window === 'undefined') return `/play/live-quiz?pin=${roomState.pin}`;
    let origin = window.location.origin;
    if (lanIp && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      const activePort = window.location.port || networkPort || '3000';
      origin = `${window.location.protocol}//${lanIp}:${activePort}`;
    }
    return `${origin}/play/live-quiz?pin=${encodeURIComponent(roomState.pin)}`;
  }, [roomState.pin, lanIp, networkPort]);

  const triggerConfetti = useCallback(() => {
    confetti({
      particleCount: 80,
      spread: 80,
      origin: { y: 0.6 },
    });
  }, []);

  // SYSTEM-6A: บันทึก ปพ.5 ผ่านบัญชี + ห้องที่ตรวจแล้ว; player.id ของเกมไม่ใช่รหัสนักเรียน (ไม่ผูก = ไม่เขียน และแจ้งเหตุผล)
  const gameSync = useGameGradebookSync();
  const syncStatus = gameSync.busy ? 'กำลังตรวจห้องและรายชื่อ…' : gameSync.outcome?.message ?? null;

  const handleSyncToGradebook = useCallback(async () => {
    const players = Object.values(roomState.players) as KahootPlayer[];
    const sorted = [...players].sort((a, b) => b.score - a.score);
    const res = await gameSync.sync(
      roomState.quizTitle || 'Live Quiz Arena',
      sorted.map((p) => ({ playerId: p.id, name: p.name, score: p.score }))
    );
    if (res?.ok) triggerConfetti();
  }, [roomState.quizTitle, roomState.players, triggerConfetti, gameSync]);

  // Record a player's answer (from WebSocket, BroadcastChannel, or Bot)
  const handleRecordPlayerAnswer = useCallback((playerId: string, choiceIndex: number) => {
    setRoomState((prev) => {
      if (prev.phase !== 'QUESTION') return prev;
      let p = prev.players[playerId];
      if (!p) {
        // Auto-register player if answer arrives before join packet sync
        p = {
          id: playerId,
          name: `นักเรียน #${playerId.slice(-3)}`,
          avatarId: 1,
          avatarConfig: { baseId: 1, hat: 'DEFAULT', glasses: 'NONE', accessory: 'NONE' },
          score: 0,
          streak: 0,
          correctCount: 0,
          lastAnswer: null,
          lastPoints: 0,
          lastReactionMs: null,
        };
      }
      if (p.lastAnswer !== null) return prev;

      const elapsedMs = Math.max(100, Date.now() - prev.questionStartedAt);
      const isCorrect = choiceIndex === prev.correctIndex;
      const { points, nextStreak } = calculateKahootSpeedScore(
        isCorrect,
        elapsedMs,
        prev.timeLimitSec,
        p.streak
      );

      const updated: KahootRoomState = {
        ...prev,
        players: {
          ...prev.players,
          [playerId]: {
            ...p,
            lastAnswer: choiceIndex,
            lastPoints: points,
            lastReactionMs: elapsedMs,
            score: p.score + points,
            streak: nextStreak,
            correctCount: (p.correctCount || 0) + (isCorrect ? 1 : 0),
          },
        },
      };

      connRef.current?.publishHostState(updated);
      return updated;
    });
  }, []);

  // Initialize KahootRoomConnection as HOST
  useEffect(() => {
    const conn = new KahootRoomConnection({
      pin: roomPin,
      role: 'HOST',
      onStateUpdate: (incoming) => {
        setRoomState((prev) => {
          // จอครูเป็นเจ้าของสถานะเกม → รับจากเซิร์ฟเวอร์แค่รายชื่อ/คำตอบนักเรียน (เหมือนแข่งรถ/ชักเย่อ)
          // เดิมรับทั้งก้อน: คำตอบ poll ที่ส่งก่อนกดเริ่มข้อ 1 แต่มาถึงทีหลัง ดึงเกมกลับห้องรอ
          // และเซิร์ฟเวอร์ซ่อนเฉลยระหว่างตอบ (correctIndex = -1, audit O1) จึงห้ามรับ correctIndex จากเซิร์ฟเวอร์
          return {
            ...prev,
            players: {
              ...prev.players,
              ...incoming.players,
            },
          };
        });
      },
      onPlayerJoinAction: (player) => {
        soundEngine.playPop(player.avatarId);
        setRoomState((prev) => {
          const next: KahootRoomState = {
            ...prev,
            players: {
              ...prev.players,
              [player.id]: player,
            },
          };
          return next;
        });
      },
      onPlayerAnswerAction: (playerId, choiceIndex) => {
        soundEngine.playPop(choiceIndex);
        handleRecordPlayerAnswer(playerId, choiceIndex);
      },
    });

    connRef.current = conn;
    conn.publishHostState({
      ...roomState,
      hostLastSeen: Date.now(),
    });

    soundEngine.startLobbyMusic();

    // 💓 Periodic Host Heartbeat (บอกเซิร์ฟเวอร์ว่าครูยังเปิดค้างห้องนี้อยู่)
    // ส่งสถานะล่าสุดจาก ref — เดิมส่ง roomState ตอน mount (LOBBY ไม่มีผู้เล่น) ทับเกมที่กำลังเล่นทุก 8 วินาที
    const heartbeatTimer = window.setInterval(() => {
      conn.publishHostState({
        ...roomStateRef.current,
        hostLastSeen: Date.now(),
      });
    }, 8000);

    const handleBeforeUnload = () => {
      conn.closeRoom().catch(() => {});
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      conn.closeRoom().catch(() => {});
      conn.destroy();
      soundEngine.stopBgm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomPin]);

  // Teacher reveals answer
  const handleRevealAnswer = useCallback(() => {
    soundEngine.stopBgm();
    setRoomState((prev) => {
      if (prev.phase === 'REVEAL') return prev;
      const next: KahootRoomState = {
        ...prev,
        phase: 'REVEAL',
      };
      connRef.current?.publishHostState(next);
      soundEngine.playCorrect();
      triggerConfetti();
      return next;
    });
  }, [triggerConfetti]);

  // Teacher starts question N
  const handleStartQuestion = useCallback(
    (index: number) => {
      const q = quizSet.questions[index];
      if (!q) return;
      // สถิติวิจัย: นับการเริ่มเกม 1 ครั้งต่อรอบ + จำนวนผู้เล่น (เฉพาะครูที่ยินยอม)
      if (index === 0) trackResearch("live_game_opened", { game: "quiz", count: Object.keys(roomStateRef.current.players || {}).length });

      setTimeLeft(q.timeLimitSec);
      timeLeftRef.current = q.timeLimitSec;
      setZoomedImage(null);
      soundEngine.startCountdownMusic(() => timeLeftRef.current / Math.max(1, q.timeLimitSec));

      setRoomState((prev) => {
        const resetPlayers: Record<string, KahootPlayer> = {};
        for (const pid of Object.keys(prev.players)) {
          resetPlayers[pid] = {
            ...prev.players[pid],
            lastAnswer: null,
            lastPoints: 0,
            lastReactionMs: null,
          };
        }

        const next: KahootRoomState = {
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
        connRef.current?.publishHostState(next, true);
        return next;
      });
    },
    [quizSet.questions]
  );

  // Countdown tick during QUESTION phase
  useEffect(() => {
    if (roomState.phase !== 'QUESTION') return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          timeLeftRef.current = 0;
          window.clearInterval(interval);
          handleRevealAnswer();
          return 0;
        }
        const next = prev - 1;
        timeLeftRef.current = next;
        soundEngine.playTick(next <= 5);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [roomState.phase, handleRevealAnswer]);

  // Auto-reveal when all players in room have answered
  useEffect(() => {
    if (roomState.phase !== 'QUESTION') return;
    const list = Object.values(roomState.players) as KahootPlayer[];
    if (list.length > 0 && list.every((p) => p.lastAnswer !== null)) {
      const t = window.setTimeout(() => {
        handleRevealAnswer();
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [roomState.phase, roomState.players, handleRevealAnswer]);

  // Simulated Bot answers if teacher added test bots
  useEffect(() => {
    if (roomState.phase !== 'QUESTION') return;
    const botIds = Object.keys(roomState.players).filter((id) => roomState.players[id]?.isBot);
    const timers: number[] = [];
    botIds.forEach((botId) => {
      const delay = 1400 + Math.random() * Math.min(5500, roomState.timeLimitSec * 500);
      const t = window.setTimeout(() => {
        const isCorrect = Math.random() < 0.72;
        const choice = isCorrect ? roomState.correctIndex : Math.floor(Math.random() * 4);
        handleRecordPlayerAnswer(botId, choice);
      }, delay);
      timers.push(t);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [
    roomState.phase,
    roomState.questionIndex,
    roomState.correctIndex,
    roomState.timeLimitSec,
    roomState.players,
    handleRecordPlayerAnswer,
  ]);

  const handleAddBotPlayer = () => {
    soundEngine.playPop(2);
    const botNames = [
      'ด.ช. ทาโร่แก้มป่อง',
      'ด.ญ. โมจิพุงกลม',
      'น้องชิบะซ่า',
      'กบเขียวตาโต',
      'เหมียวอ้วนจอมซน',
      'กัปตันดารุมะ',
    ];
    const id = 'bot_' + Math.random().toString(36).slice(2, 7);
    const count = Object.keys(roomState.players).length;
    const randConfig = createRandomAvatarConfig();
    const newBot: KahootPlayer = {
      id,
      name: botNames[count % botNames.length] + ` #${count + 1}`,
      avatarId: randConfig.baseId,
      avatarConfig: randConfig,
      score: 0,
      streak: 0,
      correctCount: 0,
      lastAnswer: null,
      lastPoints: 0,
      lastReactionMs: null,
      isBot: true,
    };

    setRoomState((prev) => {
      const next: KahootRoomState = {
        ...prev,
        players: {
          ...prev.players,
          [id]: newBot,
        },
      };
      connRef.current?.publishHostState(next);
      return next;
    });
  };

  const handleRemovePlayer = (id: string) => {
    setRoomState((prev) => {
      const nextPlayers = { ...prev.players };
      delete nextPlayers[id];
      const next: KahootRoomState = { ...prev, players: nextPlayers };
      connRef.current?.publishHostState(next);
      return next;
    });
  };

  const handleCopyStudentLink = () => {
    navigator.clipboard.writeText(studentJoinUrl).catch(() => {});
    setCopiedStudentUrl(true);
    setTimeout(() => setCopiedStudentUrl(false), 2000);
  };

  const handleCopyPin = () => {
    navigator.clipboard.writeText(roomState.pin).catch(() => {});
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 2000);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const playerList: KahootPlayer[] = (Object.values(roomState.players) as KahootPlayer[]).sort(
    (a, b) => b.score - a.score
  );
  const handleCancelAndExit = async () => {
    soundEngine.stopBgm();
    try {
      await connRef.current?.closeRoom();
    } catch {}
    onExit();
  };

  const answeredCount = playerList.filter((p) => p.lastAnswer !== null).length;

  const answerCounts = [0, 0, 0, 0];
  playerList.forEach((p) => {
    if (p.lastAnswer !== null && p.lastAnswer >= 0 && p.lastAnswer <= 3) {
      answerCounts[p.lastAnswer]++;
    }
  });
  const totalAnswered = Math.max(1, answeredCount);

  return (
    <div className="min-h-screen bg-gag-halftone flex flex-col justify-between p-3 md:p-5">
      {/* Top Bar: Dedicated Teacher Host Controls */}
      <div className="max-w-[1360px] w-full mx-auto gag-card bg-white px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={handleCancelAndExit}
            className="gag-btn-neutral bg-[#D93348] hover:bg-rose-600 text-white px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
            title="ยกเลิกห้องเรียนและตัดการเชื่อมต่อจอนักเรียนทันที"
          >
            <XCircle className="w-4 h-4" />
            ยกเลิกห้อง
          </button>
          <button
            onClick={handleCancelAndExit}
            className="gag-btn-neutral bg-zinc-100 hover:bg-zinc-200 text-[#2B2A33] px-3.5 py-2 rounded-xl font-extrabold text-xs md:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" />
            หน้าหลัก
          </button>
          <div>
            <div className="text-xs font-extrabold text-[#1B6FE0]">
              จอครู · ควิซสด 4 สี
            </div>
            <div className="text-base font-black font-gag text-[#2B2A33] truncate max-w-[240px] md:max-w-[360px]">
              {roomState.quizTitle}
            </div>
          </div>
        </div>

        {/* Quick Link Actions for Student Screen */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-[#FFD45A] border-2 border-[#2B2A33] px-3.5 py-1.5 rounded-xl font-black text-xs md:text-sm flex items-center gap-2">
            <span>PIN:</span>
            <span className="font-mono text-base text-[#A3202F]" suppressHydrationWarning>{roomState.pin}</span>
          </div>

          <button
            onClick={handleCopyStudentLink}
            className="gag-btn-neutral bg-[#168A4A] text-white px-3.5 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copiedStudentUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedStudentUrl ? 'คัดลอกลิงก์จอเด็กแล้ว!' : 'คัดลอกลิงก์ส่งให้เด็ก'}
          </button>

          <a
            href={studentJoinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="gag-btn-neutral bg-[#1B6FE0] text-white px-3.5 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-4 h-4" />
            เปิดลิงก์จอเด็กแยกแท็บ
          </a>

          <button
            onClick={toggleMute}
            className="gag-btn-neutral bg-white text-[#2B2A33] p-2 rounded-xl"
            aria-label="เปิด/ปิดเสียง"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-600" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Teacher Projector Stage */}
      <div className="max-w-[1360px] w-full mx-auto flex-1 flex flex-col">
        {/* ============================================================
            PHASE 1: KAHOOT-STYLE LOBBY ON TEACHER PROJECTOR
            ============================================================ */}
        {roomState.phase === 'LOBBY' && (
          <div className="gag-card bg-white p-6 md:p-8 flex-1 flex flex-col justify-between gap-6">
            {/* Top Kahoot-Style Join Banner with Scannable QR Code */}
            <div className="bg-[#FFD45A] border-4 border-[#2B2A33] rounded-3xl p-5 md:p-6 shadow-[0_7px_0_#2B2A33] grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Step 1: Real Scannable QR Code */}
              <div className="lg:col-span-3 flex flex-col items-center justify-center bg-white border-4 border-[#2B2A33] rounded-2xl p-3 shadow-[0_5px_0_#2B2A33] text-center">
                <div className="bg-white p-2 rounded-xl border-2 border-zinc-200">
                  <QRCodeSVG value={studentJoinUrl} size={135} level="M" />
                </div>
                <div className="text-xs font-black text-[#2B2A33] mt-2 flex items-center justify-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#1B6FE0]" />
                  สแกนกล้องเข้าเล่นได้เลย!
                </div>
                {lanIp && (
                  <div className="text-[10px] font-mono font-bold text-zinc-500 mt-0.5">
                    WiFi: {lanIp}:{window.location.port || networkPort || '3000'}
                  </div>
                )}
              </div>

              {/* Step 2: Student Link & Instructions */}
              <div className="lg:col-span-5 space-y-2">
                <div className="inline-flex items-center gap-1.5 bg-[#2B2A33] text-[#FFD45A] px-3 py-1 rounded-lg text-xs font-black">
                  <QrCode className="w-3.5 h-3.5" />
                  ขั้นตอนเข้าเล่นสำหรับนักเรียน 
                </div>
                <h2 className="text-xl md:text-2xl font-black font-gag text-[#2B2A33] leading-snug">
                  สแกน QR หรือพิมพ์รหัส PIN ➔ แต่งตัวพร้อมลุย!
                </h2>
                <div className="bg-white border-3 border-[#2B2A33] rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <code className="text-xs md:text-sm font-mono font-bold text-zinc-800 truncate">
                    {studentJoinUrl}
                  </code>
                  <button
                    onClick={handleCopyStudentLink}
                    className="px-3 py-1.5 rounded-lg bg-[#1B6FE0] text-white font-black text-xs whitespace-nowrap shrink-0"
                  >
                    {copiedStudentUrl ? 'คัดลอกแล้ว' : 'คัดลอก URL'}
                  </button>
                </div>
              </div>

              {/* Step 3: Giant Game PIN Box */}
              <div className="lg:col-span-4 bg-white border-4 border-[#2B2A33] rounded-2xl p-4 shadow-[0_5px_0_#2B2A33] flex flex-col justify-center items-center text-center">
                <div className="text-xs font-extrabold text-zinc-500">รหัสเข้าห้อง (GAME PIN)</div>
                <div className="text-5xl md:text-6xl font-black font-mono tabular-nums tracking-wider text-[#D93348] leading-none my-1" suppressHydrationWarning>
                  {roomState.pin}
                </div>
                <button
                  onClick={handleCopyPin}
                  className="gag-btn-neutral bg-zinc-100 hover:bg-zinc-200 text-[#2B2A33] px-3.5 py-2 rounded-xl font-black text-xs w-full mt-1"
                >
                  {copiedPin ? '✔ คัดลอก PIN' : 'คัดลอก PIN'}
                </button>
              </div>
            </div>

            {/* Connected Students Area */}
            <div className="flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#1B6FE0] text-white border-2 border-[#2B2A33] flex items-center justify-center font-black">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg md:text-xl font-black font-gag text-[#2B2A33]">
                      นักเรียนในห้อง ({playerList.length} คน) · แต่งตัวสดแบบเรียลไทม์!
                    </h3>
                  </div>
                </div>

                <button
                  onClick={handleAddBotPlayer}
                  className="gag-btn-neutral bg-amber-100 hover:bg-amber-200 text-[#2B2A33] px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4 text-[#A3202F]" />
                  + เพิ่มบอทนักเรียนแต่งตัว
                </button>
              </div>

              {playerList.length === 0 ? (
                <div className="flex-1 min-h-[200px] rounded-2xl border-3 border-dashed border-zinc-300 bg-zinc-50/70 flex flex-col items-center justify-center p-6 text-center">
                  <ChubbyCartoonAvatar
                    avatarId={0}
                    size={84}
                    className="animate-mascot-bop mb-2"
                  />
                  <div className="text-lg font-black font-gag text-zinc-700">
                    กำลังรอนักเรียนเข้าห้องผ่านรหัส PIN {roomState.pin}...
                  </div>
                  <p className="text-xs font-bold text-zinc-500 mt-1">
                    กดปุ่ม &ldquo;เปิดลิงก์จอเด็กแยกแท็บ&rdquo; ด้านบนเพื่อจำลองจอมือถือเด็กแต่งตัวเข้าห้อง!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                  {playerList.map((player) => (
                    <div
                      key={player.id}
                      className="gag-card-sm p-3 bg-[#FAF7F2] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ChubbyCartoonAvatar
                          avatarId={player.avatarId}
                          customConfig={player.avatarConfig}
                          size={54}
                          className="animate-mascot-bop"
                        />
                        <div className="min-w-0">
                          <div className="font-black text-sm text-[#2B2A33] truncate">
                            {player.name}
                          </div>
                          <div className="text-[11px] font-bold text-emerald-600">
                            {player.isBot ? '🤖 บอทจำลอง' : '✨ แต่งตัวพร้อมลุย!'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemovePlayer(player.id)}
                        className="text-zinc-400 hover:text-red-600 p-1"
                        title="นำออกจากห้อง"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Start Quiz Bar */}
            <div className="pt-4 border-t-3 border-zinc-200 flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm font-extrabold text-zinc-600">
                ชุดคำถาม: <span className="text-[#2B2A33]">{quizSet.title}</span> ({quizSet.questions.length} ข้อ)
              </div>
              <button
                onClick={() => handleStartQuestion(0)}
                className="gag-btn-neutral bg-[#168A4A] text-white px-8 py-4 rounded-2xl font-black text-xl flex items-center gap-2.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-6 h-6 fill-current" />
                เริ่มเกมคำถามข้อที่ 1
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            PHASE 2 & 3: QUESTION & REVEAL ON TEACHER PROJECTOR
            ============================================================ */}
        {(roomState.phase === 'QUESTION' || roomState.phase === 'REVEAL') && (
          <div className="gag-card bg-white p-5 md:p-7 flex-1 flex flex-col justify-between gap-5">
            {/* Top Question Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-3 border-zinc-200">
              <div className="flex items-center gap-3">
                <div
                  className={`w-16 h-16 rounded-2xl border-4 border-[#2B2A33] flex flex-col items-center justify-center font-mono tabular-nums shadow-[0_4px_0_#2B2A33] ${
                    timeLeft <= 5 && roomState.phase === 'QUESTION'
                      ? 'bg-[#D93348] text-white animate-bounce'
                      : 'bg-[#FFD45A] text-[#2B2A33]'
                  }`}
                >
                  <span className="text-2xl font-black leading-none">{timeLeft}</span>
                  <span className="text-[10px] font-bold">วินาที</span>
                </div>
                <div>
                  <div className="text-xs font-extrabold text-zinc-500">
                    ข้อที่ {roomState.questionIndex + 1} / {roomState.totalQuestions}
                  </div>
                  <div className="text-base font-black text-[#1B6FE0]">
                    ส่งคำตอบแล้ว {answeredCount} / {playerList.length} คน
                  </div>
                </div>
              </div>

              {roomState.phase === 'QUESTION' ? (
                <button
                  onClick={handleRevealAnswer}
                  className="gag-btn-neutral bg-[#168A4A] text-white px-6 py-3 rounded-2xl font-black text-base md:text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-5 h-5" />
                  เฉลยคำตอบ
                </button>
              ) : (
                <button
                  onClick={() => {
                    if (roomState.questionIndex + 1 < roomState.totalQuestions) {
                      handleStartQuestion(roomState.questionIndex + 1);
                    } else {
                      soundEngine.startPodiumMusic();
                      triggerConfetti();
                      setRoomState((prev) => {
                        const next: KahootRoomState = { ...prev, phase: 'PODIUM' };
                        connRef.current?.publishHostState(next);
                        return next;
                      });
                    }
                  }}
                  className="gag-btn-neutral bg-[#1B6FE0] text-white px-6 py-3 rounded-2xl font-black text-base md:text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>
                    {roomState.questionIndex + 1 < roomState.totalQuestions
                      ? 'ข้อถัดไป'
                      : 'ดูโพเดียมแชมป์ 1-3'}
                  </span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Question Prompt + Optional Question Image */}
            <div className="flex flex-col md:flex-row items-center justify-center gap-5 py-2">
              {roomState.questionImage && (
                <button
                  type="button"
                  onClick={() => setZoomedImage(roomState.questionImage || null)}
                  className="group relative rounded-2xl border-4 border-[#2B2A33] bg-[#FAF7F2] p-1.5 shadow-[0_4px_0_#2B2A33] shrink-0 hover:scale-105 transition-transform"
                >
                  <img
                    src={roomState.questionImage}
                    alt={roomState.questionText}
                    referrerPolicy="no-referrer"
                    className="h-28 md:h-36 w-auto max-w-[240px] object-contain rounded-xl"
                  />
                  <span className="absolute bottom-1 right-1 bg-black/75 text-white p-1 rounded-lg">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>
              )}
              <h2 className="text-2xl md:text-4xl font-black font-gag text-[#2B2A33] leading-snug text-center md:text-left text-balance">
                {roomState.questionText}
              </h2>
            </div>

            {/* REVEAL SUMMARY: Bar Chart + Top Speed Leaderboard */}
            {roomState.phase === 'REVEAL' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-6 bg-zinc-50 border-3 border-[#2B2A33] rounded-2xl p-4">
                  <div className="text-xs font-extrabold text-zinc-600 mb-2 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" />
                    กราฟสรุปคำตอบของนักเรียน ({answeredCount} คน)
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
                    <div className="mt-3 pt-2 border-t-2 border-zinc-200 text-xs md:text-sm font-bold text-emerald-800">
                      💡 {roomState.explanation}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 bg-amber-50 border-3 border-[#2B2A33] rounded-2xl p-4">
                  <div className="text-xs font-extrabold text-zinc-700 mb-2 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-600" />
                    อันดับคะแนนสูงสุด (Top Leaderboard)
                  </div>
                  <div className="space-y-2">
                    {playerList.slice(0, 5).map((p, idx) => (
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
                            size={34}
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

            {/* 4 Geometric Choices Displayed on Teacher Projector */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {COLOR_CONFIGS.map((cfg, idx) => {
                const isCorrect = idx === roomState.correctIndex;
                const dimmed = roomState.phase === 'REVEAL' && !isCorrect;
                const optImg = roomState.optionImages?.[idx];
                return (
                  <div
                    key={cfg.index}
                    className={`${cfg.btnClass} p-5 flex items-center gap-4 ${
                      dimmed ? 'opacity-40' : ''
                    } ${
                      roomState.phase === 'REVEAL' && isCorrect ? 'ring-6 ring-[#FFD45A]' : ''
                    }`}
                  >
                    <div className="w-14 h-14 rounded-2xl bg-black/15 border-3 border-[#2B2A33] flex items-center justify-center shrink-0">
                      <GeometricShapeIcon index={idx} size={38} />
                    </div>
                    {optImg && (
                      <img
                        src={optImg}
                        alt={roomState.options[idx]}
                        referrerPolicy="no-referrer"
                        onClick={() => setZoomedImage(optImg)}
                        className="w-20 h-20 object-contain rounded-xl bg-white border-2 border-[#2B2A33] p-1 shrink-0 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xl md:text-3xl font-black font-gag leading-snug break-words">
                        {roomState.options[idx]}
                      </div>
                    </div>
                    {roomState.phase === 'REVEAL' && isCorrect && (
                      <CheckCircle2 className="w-8 h-8 shrink-0 text-white" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================
            PHASE 4: PODIUM 1-3 ON TEACHER PROJECTOR
            ============================================================ */}
        {roomState.phase === 'PODIUM' && (
          <div className="gag-card bg-white p-6 md:p-8 flex-1 flex flex-col justify-between text-center gap-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-[#FFD45A] border-3 border-[#2B2A33] px-4 py-1 rounded-xl font-black text-sm mb-2">
                <Trophy className="w-4 h-4" />
                โพเดียมฉลองแชมป์ 3 อันดับแรก!
              </div>
              <h2 className="text-3xl md:text-4xl font-black font-gag text-[#2B2A33]">
                สรุปผลผู้พิชิต {roomState.quizTitle}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-4 md:gap-6 items-end max-w-3xl mx-auto w-full pt-4">
              {/* 2nd Place */}
              {playerList[1] ? (
                <div className="flex flex-col items-center">
                  <ChubbyCartoonAvatar
                    avatarId={playerList[1].avatarId}
                    customConfig={playerList[1].avatarConfig}
                    size={86}
                  />
                  <div className="font-black text-sm md:text-lg mt-1 truncate max-w-full">
                    {playerList[1].name}
                  </div>
                  <div className="font-mono tabular-nums font-black text-xs md:text-sm text-zinc-600 mb-2">
                    {playerList[1].score.toLocaleString()} แต้ม
                  </div>
                  <div className="w-full h-32 bg-[#1B6FE0] text-white border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                    <span className="text-4xl font-black font-gag">2</span>
                  </div>
                </div>
              ) : (
                <div />
              )}

              {/* 1st Place */}
              {playerList[0] ? (
                <div className="flex flex-col items-center">
                  <ChubbyCartoonAvatar
                    avatarId={playerList[0].avatarId}
                    customConfig={playerList[0].avatarConfig}
                    size={112}
                    mood="WINNER"
                    className="animate-mascot-bop"
                  />
                  <div className="font-black text-base md:text-xl mt-1 truncate max-w-full text-[#A3202F]">
                    👑 {playerList[0].name}
                  </div>
                  <div className="font-mono tabular-nums font-black text-sm md:text-base text-[#2B2A33] mb-2">
                    {playerList[0].score.toLocaleString()} แต้ม
                  </div>
                  <div className="w-full h-44 bg-[#FFD45A] text-[#2B2A33] border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                    <span className="text-5xl font-black font-gag">1</span>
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
                    size={78}
                  />
                  <div className="font-black text-sm md:text-lg mt-1 truncate max-w-full">
                    {playerList[2].name}
                  </div>
                  <div className="font-mono tabular-nums font-black text-xs md:text-sm text-zinc-600 mb-2">
                    {playerList[2].score.toLocaleString()} แต้ม
                  </div>
                  <div className="w-full h-24 bg-[#168A4A] text-white border-4 border-[#2B2A33] rounded-t-2xl flex flex-col items-center justify-center shadow-[0_6px_0_#2B2A33]">
                    <span className="text-3xl font-black font-gag">3</span>
                  </div>
                </div>
              ) : (
                <div />
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => void handleSyncToGradebook()}
                disabled={gameSync.busy}
                data-testid="game-sync-pp5"
                className="gag-btn-neutral bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-7 py-3.5 rounded-2xl font-black text-lg flex items-center gap-2 whitespace-nowrap shrink-0 shadow-lg cursor-pointer disabled:opacity-60"
              >
                <BookOpenCheck className="w-5 h-5" />
                <span>{gameSync.busy ? "กำลังตรวจ…" : "💾 บันทึกคะแนนลง ปพ.5"}</span>
              </button>

              <button
                onClick={() => handleStartQuestion(0)}
                className="gag-btn-neutral bg-[#168A4A] text-white px-7 py-3.5 rounded-2xl font-black text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-5 h-5" />
                เริ่มรอบใหม่
              </button>
            </div>
            {syncStatus && (
              <p
                role="status"
                data-testid="game-sync-status"
                className={`text-center text-sm font-bold max-w-xl mx-auto ${gameSync.outcome?.ok ? 'text-emerald-700' : 'text-amber-800'}`}
              >
                {syncStatus}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Image Zoom Lightbox */}
      {zoomedImage && (
        <div
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gag-card bg-white p-4 max-w-3xl w-full flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between">
              <span className="font-black font-gag text-lg">🔍 ขยายรูปภาพประกอบ</span>
              <button
                onClick={() => setZoomedImage(null)}
                className="gag-btn-neutral bg-[#D93348] text-white p-1.5 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={zoomedImage}
              alt="ขยายรูปภาพ"
              referrerPolicy="no-referrer"
              className="max-h-[70vh] w-auto object-contain rounded-2xl border-3 border-[#2B2A33]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

