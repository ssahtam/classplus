'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  INITIAL_QUESTION_PACKS,
  DEFAULT_RED_TEAM_NAME,
  DEFAULT_BLUE_TEAM_NAME,
  PlayMode,
  StudentPlayer,
  QuestionPack,
  QuizQuestion,
  TeamId,
  TugGameState,
  createInitialGameState,
  resolveTeamAnswer,
  assignStudentToTeam,
  shuffleTeamsEvenly
} from './game/rules';
import { soundEngine } from './game/sound';
import { TugArenaCanvas } from './TugArenaCanvas';
import { TitleScreen } from './TitleScreen';
import { QuickAIQuizModal } from '@/components/tools/QuickAIQuizModal';
import { getUnifiedCustomQuizSets, convertQuizSetToTugPack } from '@/lib/shared-game-quizzes';
import { PlayingHud } from './PlayingHud';
import { QuestionBankModal } from './QuestionBankModal';
import { StatusModal } from './StatusModal';
import { HowToPlayModal } from './HowToPlayModal';
import { TeamLobbyModal } from './TeamLobbyModal';
import { StudentDeviceView } from './StudentDeviceView';
import { ArrowLeft, ExternalLink, Columns2, Monitor, Smartphone, QrCode, Copy, Check } from 'lucide-react';
import { useBackNav } from '@/hooks/useBackNav';
import { RealGameQrModal } from '@/components/common/RealGameQrModal';
import { getOrGenerateClientRoomPin } from '@/lib/roomPinHelper';
import { trackResearch } from '@/lib/research/client';

const STORAGE_KEY = 'futaba_tug_of_war_packs_v1';
const DEFAULT_ROOM_PIN = '4829';

const INITIAL_STUDENTS: StudentPlayer[] = [];

function loadInitialPacks(): QuestionPack[] {
  if (typeof window === 'undefined') return INITIAL_QUESTION_PACKS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_QUESTION_PACKS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 1) {
      return parsed;
    }
  } catch {
    // Fallback to preloaded packs
  }
  return INITIAL_QUESTION_PACKS;
}

export interface TugGameProps {
  initialMode?: 'projector' | 'device' | 'split' | 'student';
  fixedPin?: string;
}

export function TugGame({ initialMode, fixedPin }: TugGameProps = {}) {
  const backNav = useBackNav();
  const initialUrlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  
  const [roomPin, setRoomPin] = useState<string>(() =>
    getOrGenerateClientRoomPin(initialUrlParams.get('room'), fixedPin)
  );

  const [playMode, setPlayMode] = useState<PlayMode>(() => {
    const m = initialUrlParams.get('mode');
    if (m === 'student' || m === 'student_pad' || initialMode === 'student') return 'device';
    return 'projector';
  });

  const [isStudentViewOpen, setIsStudentViewOpen] = useState<boolean>(() => {
    const m = initialUrlParams.get('mode');
    return m === 'student' || initialMode === 'student' || initialUrlParams.get('student') === '1';
  });

  const isStudentPortal =
    initialMode === 'student' ||
    (typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/play') || initialUrlParams.get('mode') === 'student'));

  const [redTeamName, setRedTeamName] = useState<string>(DEFAULT_RED_TEAM_NAME);
  const [blueTeamName, setBlueTeamName] = useState<string>(DEFAULT_BLUE_TEAM_NAME);
  const [maxPerTeam, setMaxPerTeam] = useState<number>(3);
  const displayRedName = redTeamName.trim() || DEFAULT_RED_TEAM_NAME;
  const displayBlueName = blueTeamName.trim() || DEFAULT_BLUE_TEAM_NAME;

  // Automatically clean up previous room when teacher hosts a new room
  useEffect(() => {
    if (typeof window === 'undefined' || isStudentViewOpen) return;
    try {
      const prevHostPin = localStorage.getItem('classplus_host_tug_pin');
      if (prevHostPin && prevHostPin !== roomPin) {
        fetch(`/api/rooms/tug/${encodeURIComponent(prevHostPin)}/state`, { method: 'DELETE' }).catch(() => {});
      }
      localStorage.setItem('classplus_host_tug_pin', roomPin);

      // Initialize room on server immediately so student lookup finds it right away
      fetch(`/api/rooms/tug/${encodeURIComponent(roomPin)}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomPin,
          phase: 'title',
          redTeam: { name: displayRedName, score: 0, count: 0 },
          blueTeam: { name: displayBlueName, score: 0, count: 0 },
          players: [],
          maxPerTeam
        })
      }).catch(() => {});
    } catch {}
  }, [roomPin, isStudentViewOpen, displayRedName, displayBlueName, maxPerTeam]);

  // Sync PIN to browser URL bar so refreshing or copying page URL keeps same room
  useEffect(() => {
    if (typeof window !== 'undefined' && !isStudentViewOpen) {
      const url = new URL(window.location.href);
      if (!url.searchParams.get('room')) {
        url.searchParams.set('room', roomPin);
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [roomPin, isStudentViewOpen]);

  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [remoteQuestion, setRemoteQuestion] = useState<QuizQuestion | null>(null);

  const [packs, setPacks] = useState<QuestionPack[]>(loadInitialPacks);
  const [selectedPackId, setSelectedPackId] = useState<string>(INITIAL_QUESTION_PACKS[0].id);
  const [players, setPlayers] = useState<StudentPlayer[]>(INITIAL_STUDENTS);
  const playersRef = useRef<StudentPlayer[]>(players);
  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  const [gameState, setGameState] = useState<TugGameState>(() => {
    const initial = createInitialGameState(
      INITIAL_QUESTION_PACKS[0].id,
      DEFAULT_RED_TEAM_NAME,
      DEFAULT_BLUE_TEAM_NAME
    );
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        initial.phase = 'playing';
      }
    }
    return initial;
  });

  const [isQuestionBankOpen, setIsQuestionBankOpen] = useState<boolean>(false);
  const [isOpenQuickQuizModal, setIsOpenQuickQuizModal] = useState<boolean>(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState<boolean>(false);
  const [isTeamLobbyOpen, setIsTeamLobbyOpen] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [isRoomClosed, setIsRoomClosed] = useState<boolean>(false);

  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  // Sync document.body.dataset.state with game phase
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = gameState.phase;
    }
  }, [gameState.phase]);

  const currentPack =
    packs.find((p) => p.id === selectedPackId) || packs[0];
  const currentQuestion =
    remoteQuestion ||
    currentPack.questions[gameState.questionIndex % currentPack.questions.length] ||
    currentPack.questions[0];

  // Persist question bank updates
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
    } catch {
      // ignore
    }
  }, [packs]);

  const handleStartGame = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    soundEngine.playWhistle();
    trackResearch("live_game_opened", { game: "tug" }); // สถิติวิจัย (เฉพาะครูที่ยินยอม)
    const nextState = createInitialGameState(selectedPackId, redTeamName, blueTeamName);
    nextState.phase = 'playing';
    setGameState(nextState);
  }, [selectedPackId, redTeamName, blueTeamName]);

  const handleSelectPack = useCallback((packId: string) => {
    soundEngine.playButtonPop();
    setSelectedPackId(packId);
    setGameState((prev) => ({
      ...prev,
      packId,
      questionIndex: 0
    }));
  }, []);

  const handleSelectPlayMode = useCallback((mode: PlayMode) => {
    soundEngine.playButtonPop();
    setPlayMode(mode);
    if (mode === 'device') {
      setIsTeamLobbyOpen(true);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.muted = next;
      if (!next) soundEngine.playButtonPop();
      return next;
    });
  }, []);

  const handleAnswer = useCallback(
    (team: TeamId, choiceIndex: number) => {
      setGameState((prev) => {
        const activeState = prev.phase === 'title' ? { ...prev, phase: 'playing' as const } : prev;
        if (activeState.phase !== 'playing' || activeState.winner !== null) return prev;

        const pack = packs.find((p) => p.id === activeState.packId) || packs[0];
        const q = pack.questions[activeState.questionIndex % pack.questions.length] || pack.questions[0];

        const next = resolveTeamAnswer(
          activeState,
          team,
          choiceIndex,
          q,
          pack.questions.length,
          Date.now()
        );

        if (next.winner !== null) {
          soundEngine.playVictoryTrumpet();
        } else if (next.lastFeedback?.correct) {
          soundEngine.playCorrectChime();
        } else {
          soundEngine.playWrongBuzz();
        }

        return next;
      });
    },
    [packs]
  );

  const handleSetActiveTeam = useCallback((team: TeamId) => {
    soundEngine.playButtonPop();
    setGameState((prev) => ({
      ...prev,
      activeTeamTurn: team
    }));
  }, []);

  const handlePauseToggle = useCallback(() => {
    soundEngine.playButtonPop();
    setGameState((prev) => {
      if (prev.phase === 'playing') return { ...prev, phase: 'paused' };
      if (prev.phase === 'paused') return { ...prev, phase: 'playing' };
      return prev;
    });
  }, []);

  const handleBackToTitle = useCallback(() => {
    soundEngine.playButtonPop();
    const reset = createInitialGameState(selectedPackId, redTeamName, blueTeamName);
    reset.phase = 'title';
    setGameState(reset);
  }, [selectedPackId, redTeamName, blueTeamName]);

  const handleJoinTeam = useCallback(
    (studentName: string, team: TeamId, studentId?: string) => {
      const currentList = playersRef.current;
      const res = assignStudentToTeam(currentList, studentName, team, maxPerTeam, studentId);
      if (res.ok) {
        soundEngine.playButtonPop();
        playersRef.current = res.players;
        setPlayers(res.players);
      } else {
        soundEngine.playWrongBuzz();
      }
      return res;
    },
    [maxPerTeam]
  );

  const handleShuffleTeams = useCallback(() => {
    soundEngine.playWhistle();
    const updated = shuffleTeamsEvenly(playersRef.current, maxPerTeam);
    playersRef.current = updated;
    setPlayers(updated);
  }, [maxPerTeam]);

  const handleSwapStudentTeam = useCallback((studentId: string) => {
    soundEngine.playButtonPop();
    const updated = playersRef.current.map((stu) =>
      stu.id === studentId ? { ...stu, team: (stu.team === 'red' ? 'blue' : 'red') as TeamId } : stu
    );
    playersRef.current = updated;
    setPlayers(updated);
  }, []);

  const handleRemoveStudent = useCallback((studentId: string) => {
    soundEngine.playButtonPop();
    const updated = playersRef.current.filter((stu) => stu.id !== studentId);
    playersRef.current = updated;
    setPlayers(updated);
  }, []);

  const handleSaveQuestion = useCallback((packId: string, savedQuestion: QuizQuestion) => {
    soundEngine.playCorrectChime();
    setPacks((prevPacks) =>
      prevPacks.map((pack) => {
        if (pack.id !== packId) return pack;
        const exists = pack.questions.some((q) => q.id === savedQuestion.id);
        const updatedQuestions = exists
          ? pack.questions.map((q) => (q.id === savedQuestion.id ? savedQuestion : q))
          : [...pack.questions, savedQuestion];
        return { ...pack, questions: updatedQuestions };
      })
    );
  }, []);

  const handleDeleteQuestion = useCallback((packId: string, questionId: string) => {
    soundEngine.playButtonPop();
    setPacks((prevPacks) =>
      prevPacks.map((pack) => {
        if (pack.id !== packId || pack.questions.length <= 1) return pack;
        return { ...pack, questions: pack.questions.filter((q) => q.id !== questionId) };
      })
    );
  }, []);

  const handleCreatePack = useCallback((title: string) => {
    soundEngine.playWhistle();
    const newPack: QuestionPack = {
      id: `pack-${Date.now()}`,
      title,
      subtitle: 'ชุดคำถามที่คุณครูสร้างขึ้นเอง',
      accentColor: '#10B981',
      questions: [
        {
          id: `q-${Date.now()}`,
          question: 'พิมพ์โจทย์คำถามข้อที่ 1 ที่นี่...',
          choices: ['ตัวเลือก A (เฉลย)', 'ตัวเลือก B', 'ตัวเลือก C', 'ตัวเลือก D'],
          correctIndex: 0
        }
      ]
    };
    setPacks((prev) => [newPack, ...prev]);
    setSelectedPackId(newPack.id);
  }, []);

  const handleDeletePack = useCallback((packId: string) => {
    soundEngine.playButtonPop();
    setPacks((prev) => {
      const next = prev.filter((p) => p.id !== packId);
      if (selectedPackId === packId && next.length > 0) {
        setSelectedPackId(next[0].id);
      }
      return next;
    });
  }, [selectedPackId]);

  const handleResetDefaults = useCallback(() => {
    soundEngine.playWhistle();
    setPacks(INITIAL_QUESTION_PACKS);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // --------------------------------------------------------------------------
  // REAL-TIME SYNCHRONIZATION: BroadcastChannel + SSE (Server-Sent Events)
  // --------------------------------------------------------------------------
  const callbacksRef = useRef({ handleAnswer, handleJoinTeam, handleRemoveStudent });
  useEffect(() => {
    callbacksRef.current = { handleAnswer, handleJoinTeam, handleRemoveStudent };
  }, [handleAnswer, handleJoinTeam, handleRemoveStudent]);

  // ป้องกันการประมวลผล Action ซ้ำซ้อนระหว่าง BroadcastChannel และ SSE (Deduplication)
  const recentActionKeysRef = useRef<Map<string, number>>(new Map());
  const isDuplicateAction = useCallback((act: any): boolean => {
    if (!act || typeof act !== 'object') return false;
    const key = `${act.type}:${act.studentName ?? ''}:${act.team ?? ''}:${act.choiceIndex ?? ''}`;
    const now = Date.now();
    const last = recentActionKeysRef.current.get(key);
    // 300ms ป้องกันการประมวลผลซ้ำระหว่าง BroadcastChannel และ SSE แต่ไม่บล็อกการกดของผู้ใช้
    if (last && now - last < 300) {
      return true;
    }
    recentActionKeysRef.current.set(key, now);
    for (const [k, t] of recentActionKeysRef.current.entries()) {
      if (now - t > 5000) recentActionKeysRef.current.delete(k);
    }
    return false;
  }, []);

  // ซิงค์เรียลไทม์ที่เสถียรสูง (SSE Reconnection + BroadcastChannel + VisibilityChange)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let isMounted = true;
    let eventSource: EventSource | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;
    let bc: BroadcastChannel | null = null;

    try {
      bc = new BroadcastChannel(`classplus_tug_room_${roomPin}`);
      broadcastChannelRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data;
        if (!data || typeof data !== 'object' || !isMounted) return;
        if (data.type === 'TUG_STUDENT_ACTION' && !isStudentViewOpen) {
          const act = data.action;
          if (act && !isDuplicateAction(act)) {
            if (act.type === 'ANSWER') {
              callbacksRef.current.handleAnswer(act.team, act.choiceIndex);
            } else if (act.type === 'JOIN_TEAM') {
              callbacksRef.current.handleJoinTeam(act.studentName, act.team, act.studentId);
            } else if (act.type === 'REMOVE_STUDENT') {
              callbacksRef.current.handleRemoveStudent(act.studentId);
            }
          }
        } else if (data.type === 'TUG_ROOM_CLOSED' || data.type === 'room:closed') {
          if (isStudentPortal || isStudentViewOpen) {
            setIsRoomClosed(true);
          }
        } else if (data.type === 'TUG_ROOM_STATE') {
          const st = data.state;
          if (st) {
            if (isStudentViewOpen) {
              setGameState((prev) => ({
                ...prev,
                phase: st.phase ?? prev.phase,
                roundNumber: st.roundNumber ?? prev.roundNumber,
                flagPosition: st.flagPosition ?? prev.flagPosition,
                winner: st.winner ?? prev.winner,
                redTeam: st.redTeam ? { ...prev.redTeam, score: st.redTeam.score } : prev.redTeam,
                blueTeam: st.blueTeam ? { ...prev.blueTeam, score: st.blueTeam.score } : prev.blueTeam,
              }));
              if (st.phase === 'playing' && st.currentQuestion) {
                setRemoteQuestion(st.currentQuestion);
              } else if (st.phase !== 'playing') {
                setRemoteQuestion(null);
              }
            }
            if (st.players && JSON.stringify(playersRef.current) !== JSON.stringify(st.players)) {
              playersRef.current = st.players;
              setPlayers(st.players);
            }
            if (st.maxPerTeam) {
              setMaxPerTeam(st.maxPerTeam);
            }
          }
        }
      };
    } catch {
      // ignore BroadcastChannel errors in restricted browsers
    }

    const connectSSE = () => {
      if (!isMounted) return;
      try {
        if (eventSource) {
          eventSource.close();
        }
        eventSource = new EventSource(`/api/rooms/tug/${roomPin}/stream`);
        eventSource.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const parsed = JSON.parse(event.data);
            if (parsed.type === 'TUG_STUDENT_ACTION' && !isStudentViewOpen) {
              const act = parsed.action;
              if (act && !isDuplicateAction(act)) {
                if (act.type === 'ANSWER') {
                  callbacksRef.current.handleAnswer(act.team, act.choiceIndex);
                } else if (act.type === 'JOIN_TEAM') {
                  callbacksRef.current.handleJoinTeam(act.studentName, act.team, act.studentId);
                } else if (act.type === 'REMOVE_STUDENT') {
                  callbacksRef.current.handleRemoveStudent(act.studentId);
                }
              }
            } else if (parsed.type === 'TUG_ROOM_CLOSED' || parsed.type === 'room:closed') {
              if (isStudentPortal || isStudentViewOpen) {
                setIsRoomClosed(true);
              }
            } else if (parsed.type === 'TUG_ROOM_STATE') {
              const st = parsed.state;
              if (st) {
                if (isStudentViewOpen) {
                  setGameState((prev) => ({
                    ...prev,
                    phase: st.phase ?? prev.phase,
                    roundNumber: st.roundNumber ?? prev.roundNumber,
                    flagPosition: st.flagPosition ?? prev.flagPosition,
                    winner: st.winner ?? prev.winner,
                    redTeam: st.redTeam ? { ...prev.redTeam, score: st.redTeam.score } : prev.redTeam,
                    blueTeam: st.blueTeam ? { ...prev.blueTeam, score: st.blueTeam.score } : prev.blueTeam,
                  }));
                  if (st.phase === 'playing' && st.currentQuestion) {
                    setRemoteQuestion(st.currentQuestion);
                  } else if (st.phase !== 'playing') {
                    setRemoteQuestion(null);
                  }
                }
                if (st.players && JSON.stringify(playersRef.current) !== JSON.stringify(st.players)) {
                  playersRef.current = st.players;
                  setPlayers(st.players);
                }
                if (st.maxPerTeam) {
                  setMaxPerTeam(st.maxPerTeam);
                }
              }
            }
          } catch {
            // ignore JSON parse error
          }
        };

        eventSource.onerror = () => {
          if (!isMounted) return;
          eventSource?.close();
          if (!reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              if (isMounted) connectSSE();
            }, 2500);
          }
        };
      } catch {
        // Fallback
      }
    };

    connectSSE();

    // Fallback polling ทุก 1 วินาที สำหรับจอนักเรียน ป้องกัน SSE ขัดข้อง
    const pollTimer = setInterval(async () => {
      if (!isMounted) return;
      try {
        const res = await fetch(`/api/rooms/tug/${roomPin}/state`, { cache: 'no-store' });
        if (res.status === 404) {
          if (isStudentPortal || isStudentViewOpen) {
            setIsRoomClosed(true);
          }
          return;
        }
        if (res.ok) {
          const remote = await res.json();
          if (remote?.phase === 'CLOSED' || remote?.error === 'ROOM_CLOSED') {
            if (isStudentPortal || isStudentViewOpen) {
              setIsRoomClosed(true);
            }
            return;
          }
          if (remote) {
            if (isStudentViewOpen) {
              setGameState((prev) => ({
                ...prev,
                phase: remote.phase ?? prev.phase,
                roundNumber: remote.roundNumber ?? prev.roundNumber,
                flagPosition: remote.flagPosition ?? prev.flagPosition,
                winner: remote.winner ?? prev.winner,
                redTeam: remote.redTeam ? { ...prev.redTeam, score: remote.redTeam.score } : prev.redTeam,
                blueTeam: remote.blueTeam ? { ...prev.blueTeam, score: remote.blueTeam.score } : prev.blueTeam,
              }));
              if (remote.phase === 'playing' && remote.currentQuestion) {
                setRemoteQuestion(remote.currentQuestion);
              } else if (remote.phase !== 'playing') {
                setRemoteQuestion(null);
              }
            }
            if (remote.players && JSON.stringify(playersRef.current) !== JSON.stringify(remote.players)) {
              playersRef.current = remote.players;
              setPlayers(remote.players);
            }
            if (remote.maxPerTeam) setMaxPerTeam(remote.maxPerTeam);
          }
        }
      } catch {}
    }, 1000);

    // ซิงค์ใหม่อัตโนมัติเมื่อนักเรียนปลดล็อกหน้าจอมือถือ หรือเปิดแท็บกลับมา
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isMounted) {
        if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
          connectSSE();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      clearInterval(pollTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      bc?.close();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      eventSource?.close();
    };
  }, [roomPin, isStudentViewOpen]);

  // Broadcast state updates from teacher projector
  useEffect(() => {
    if (isStudentViewOpen) return;

    const payload = {
      roomPin,
      phase: gameState.phase,
      roundNumber: gameState.roundNumber,
      flagPosition: gameState.flagPosition,
      currentQuestion: gameState.phase === 'playing' ? currentQuestion : null,
      redTeam: { name: displayRedName, score: gameState.redTeam.score, count: players.filter(p => p.team === 'red').length },
      blueTeam: { name: displayBlueName, score: gameState.blueTeam.score, count: players.filter(p => p.team === 'blue').length },
      players,
      maxPerTeam,
      winner: gameState.winner
    };

    broadcastChannelRef.current?.postMessage({
      type: 'TUG_ROOM_STATE',
      state: payload
    });

    fetch(`/api/rooms/tug/${roomPin}/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  }, [
    gameState,
    currentQuestion,
    displayRedName,
    displayBlueName,
    players,
    maxPerTeam,
    roomPin,
    isStudentViewOpen
  ]);

  // Dispatch student action across network
  const sendStudentAction = useCallback(
    (action: { type: 'ANSWER'; team: TeamId; choiceIndex: number } | { type: 'JOIN_TEAM'; studentId?: string; studentName: string; team: TeamId }) => {
      broadcastChannelRef.current?.postMessage({
        type: 'TUG_STUDENT_ACTION',
        action
      });

      fetch(`/api/rooms/tug/${roomPin}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action)
      }).catch(() => {});
    },
    [roomPin]
  );

  const studentJoinUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/play/tug-of-war?room=${roomPin}`;
  }, [roomPin]);

  // ==========================================================================
  // TOP CONTROLLER NAVIGATION BAR
  // ==========================================================================
  const renderTopControls = () => (
    <header className="relative z-40 bg-[#FAF7F2]/90 backdrop-blur-md border-b-2 border-[#2B2A33]/20 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2">
        <Link
          href={backNav.href}
          className="comic-button px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 font-[family-name:var(--font-prompt)] font-bold text-xs text-[#2B2A33] flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backNav.label}</span>
        </Link>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-[family-name:var(--font-prompt)] font-bold text-[#2B2A33] bg-[#FFE7A3] px-2.5 py-1 rounded-lg border border-[#2B2A33]">
          🎒 ชักเย่อ 2 ทีม (จอโปรเจกเตอร์)
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsQrModalOpen(true)}
          className="comic-button px-3 py-1.5 rounded-xl bg-[#38BDF8] hover:bg-[#0284C7] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
          title="แสดง QR Code และรหัสห้องสำหรับให้นักเรียนสแกน"
        >
          <QrCode className="w-4 h-4" />
          <span>PIN: {roomPin} (QR Code)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonPop();
            navigator.clipboard.writeText(studentJoinUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2000);
          }}
          className="comic-button px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
          title="คัดลอกลิงก์สำหรับส่งให้นักเรียนเข้าเล่น"
        >
          {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          <span>{copiedLink ? 'คัดลอกแล้ว!' : 'คัดลอกลิงก์'}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsHowToPlayOpen(true)}
          className="comic-button px-3 py-1.5 rounded-xl bg-[#FFE7A3] hover:bg-[#F2A516] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <span>วิธีเล่น</span>
        </button>
      </div>
    </header>
  );

  // ==========================================================================
  // VIEW: FULL STUDENT CONTROLLER VIEW (When opened as student pad)
  // ==========================================================================
  if (isStudentViewOpen) {
    if (isRoomClosed) {
      return (
        <div className="fixed inset-0 z-50 bg-[#FAF7F2] flex flex-col items-center justify-center p-4 select-none">
          <div className="comic-border bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto bg-rose-100 rounded-full flex items-center justify-center text-3xl border-2 border-rose-400">
              🚪
            </div>
            <div className="space-y-1">
              <h2 className="font-[family-name:var(--font-prompt)] font-black text-2xl text-[#2B2A33]">
                คุณครูได้ยกเลิกห้องเรียนนี้แล้ว
              </h2>
              <p className="text-xs font-bold text-slate-600">
                ห้องชักเย่อ Game PIN <span className="text-rose-600 font-mono text-sm font-black">{roomPin}</span> ถูกปิดโดยคุณครูแล้ว
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/play';
              }}
              className="w-full comic-button bg-[#168A4A] hover:bg-emerald-600 text-white py-3 rounded-xl font-black text-sm cursor-pointer"
            >
              กลับสู่หน้าแรก / เข้าห้องใหม่
            </button>
          </div>
        </div>
      );
    }

    return (
      <main className="relative w-screen h-screen overflow-hidden select-none bg-[#FAF7F2]">
        <StudentDeviceView
          roomPin={roomPin}
          redTeamName={displayRedName}
          blueTeamName={displayBlueName}
          players={players}
          maxPerTeam={maxPerTeam}
          gamePhase={gameState.phase}
          currentQuestion={gameState.phase === 'playing' ? currentQuestion : null}
          roundNumber={gameState.roundNumber}
          isStudentPortal={isStudentPortal}
          onJoinTeam={(name, team, studentId) => {
            const res = handleJoinTeam(name, team, studentId);
            if (res.ok) sendStudentAction({ type: 'JOIN_TEAM', studentId, studentName: name, team });
            return res;
          }}
          onAnswer={(team, choiceIndex) => {
            handleAnswer(team, choiceIndex);
            sendStudentAction({ type: 'ANSWER', team, choiceIndex });
          }}
          onExitStudentView={() => {
            soundEngine.playButtonPop();
            setIsStudentViewOpen(false);
          }}
          isEmbeddedInSplit={false}
        />
      </main>
    );
  }

  // ==========================================================================
  // VIEW: FULL PROJECTOR ARENA MODE (Standard Teacher Classroom View)
  // ==========================================================================
  return (
    <main className="relative w-screen h-screen overflow-hidden select-none bg-[#FAF7F2] flex flex-col">
      {renderTopControls()}

      <div className="relative flex-1 h-full overflow-hidden">
        {/* Isolated 60fps Tug-of-War Canvas Arena */}
        <TugArenaCanvas gameState={gameState} />

        {/* Title Screen Overlay */}
        {gameState.phase === 'title' && (
          <TitleScreen
            packs={packs}
            selectedPackId={selectedPackId}
            onSelectPack={handleSelectPack}
            playMode={playMode}
            onSelectPlayMode={handleSelectPlayMode}
            roomPin={roomPin}
            playerCount={players.length}
            redTeamName={redTeamName}
            blueTeamName={blueTeamName}
            onChangeRedTeamName={setRedTeamName}
            onChangeBlueTeamName={setBlueTeamName}
            onStartGame={handleStartGame}
            onOpenQuestionBank={() => setIsQuestionBankOpen(true)}
            onOpenQuickQuiz={() => setIsOpenQuickQuizModal(true)}
            onOpenTeamLobby={() => setIsTeamLobbyOpen(true)}
            onOpenHowToPlay={() => setIsHowToPlayOpen(true)}
            muted={muted}
            onToggleMute={handleToggleMute}
          />
        )}

        {/* Playing HUD & Question Canvas */}
        {(gameState.phase === 'playing' ||
          gameState.phase === 'paused' ||
          gameState.phase === 'gameover') && (
          <PlayingHud
            gameState={gameState}
            currentPack={currentPack}
            currentQuestion={currentQuestion}
            playMode={playMode}
            onSelectPlayMode={handleSelectPlayMode}
            roomPin={roomPin}
            playerCount={players.length}
            onAnswer={handleAnswer}
            onSetActiveTeam={handleSetActiveTeam}
            onOpenTeamLobby={() => setIsTeamLobbyOpen(true)}
            onOpenHowToPlay={() => setIsHowToPlayOpen(true)}
            onPause={handlePauseToggle}
            onRestart={handleStartGame}
            muted={muted}
            onToggleMute={handleToggleMute}
          />
        )}

        {/* Pause & Victory Dance Modal */}
        <StatusModal
          gameState={gameState}
          onResume={handlePauseToggle}
          onRestart={handleStartGame}
          onBackToTitle={handleBackToTitle}
          onOpenQuestionBank={() => setIsQuestionBankOpen(true)}
        />
      </div>

      {/* Modals */}
      <HowToPlayModal isOpen={isHowToPlayOpen} onClose={() => setIsHowToPlayOpen(false)} />
      <TeamLobbyModal
        isOpen={isTeamLobbyOpen}
        playMode={playMode}
        roomPin={roomPin}
        redTeamName={displayRedName}
        blueTeamName={displayBlueName}
        players={players}
        maxPerTeam={maxPerTeam}
        onChangeMaxPerTeam={setMaxPerTeam}
        pullStepPercent={gameState.pullStepPercent}
        onChangePullStepPercent={(pct) => setGameState((prev) => ({ ...prev, pullStepPercent: pct }))}
        onJoinTeam={handleJoinTeam}
        onShuffleTeams={handleShuffleTeams}
        onSwapStudentTeam={handleSwapStudentTeam}
        onRemoveStudent={handleRemoveStudent}
        onOpenStudentView={() => {
          setIsTeamLobbyOpen(false);
          setIsStudentViewOpen(true);
        }}
        onClose={() => setIsTeamLobbyOpen(false)}
      />
      <QuestionBankModal
        isOpen={isQuestionBankOpen}
        packs={packs}
        activePackId={selectedPackId}
        onSelectPack={handleSelectPack}
        onCreatePack={handleCreatePack}
        onDeletePack={handleDeletePack}
        onSaveQuestion={handleSaveQuestion}
        onDeleteQuestion={handleDeleteQuestion}
        onResetDefaults={handleResetDefaults}
        onClose={() => setIsQuestionBankOpen(false)}
      />

      <RealGameQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        gameTitle="ชักเย่อ 2 ทีม"
        gameIcon="🪢"
        roomPin={roomPin}
        relativeJoinPath={`/play/tug-of-war?room=${roomPin}`}
        connectedPlayerCount={players.length}
      />
    </main>
  );
}
export default TugGame;
