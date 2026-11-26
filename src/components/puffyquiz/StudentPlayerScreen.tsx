'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Trophy,
  CheckCircle2,
  XCircle,
  Volume2,
  VolumeX,
  Dices,
  Sparkles,
  LogOut,
  Users,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';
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
import {
  KahootRoomConnection,
  KahootRoomState,
  KahootPlayer,
} from '@/lib/puffyquiz/kahootRoomClient';

interface StudentPlayerScreenProps {
  initialPin?: string;
  onExit?: () => void;
}

type DressUpTab = 'base' | 'hat' | 'glasses' | 'accessory';

export const StudentPlayerScreen: React.FC<StudentPlayerScreenProps> = ({
  initialPin = '',
  onExit,
}) => {
  const [pinInput, setPinInput] = useState(initialPin);
  const [playerName, setPlayerName] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [avatarConfig, setAvatarConfig] = useState<CustomAvatarConfig>({
    baseId: 0,
    hat: 'DEFAULT',
    glasses: 'NONE',
    accessory: 'NONE',
  });
  const [dressUpTab, setDressUpTab] = useState<DressUpTab>('hat');
  const [playerId, setPlayerId] = useState<string>('stu_init');
  const [hasJoined, setHasJoined] = useState(false);
  const [isRoomClosed, setIsRoomClosed] = useState(false);
  const [room, setRoom] = useState<KahootRoomState | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(soundEngine.getMuted());
  const [justSyncedBadge, setJustSyncedBadge] = useState(false);
  const [localSelectedChoice, setLocalSelectedChoice] = useState<number | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const connRef = useRef<KahootRoomConnection | null>(null);

  const handleToggleSound = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const handleExitGame = () => {
    try {
      if (pinInput) {
        sessionStorage.removeItem(`puffy_session_${pinInput.trim()}`);
        localStorage.removeItem(`puffyquiz_room_state_${pinInput.trim()}`);
      }
      sessionStorage.removeItem('puffy_active_pin');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('pin');
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
        if (window.location.pathname.startsWith('/play')) {
          window.location.href = '/play';
          return;
        }
      }
    } catch {}
    setHasJoined(false);
    setRoom(null);
    setPinInput('');
    setJoinError(null);
    onExit?.();
  };

  // กู้คืนสถานะการเล่นเกมเดิมอัตโนมัติหาก Wi-Fi หลุดหรือหน้าเว็บรีโหลด (พร้อมตรวจสอบว่าห้องยังเปิดอยู่จริง)
  useEffect(() => {
    setIsMounted(true);
    let activeId = `stu_${Math.random().toString(36).slice(2, 9)}`;
    let activeCfg = createRandomAvatarConfig();

    try {
      const urlPin = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pin') || '' : '';
      const activePin = initialPin.trim() || urlPin.trim() || sessionStorage.getItem('puffy_active_pin') || '';
      if (activePin) {
        setPinInput(activePin);
        const raw = sessionStorage.getItem(`puffy_session_${activePin}`);
        if (raw) {
          const sess = JSON.parse(raw);
          if (sess.playerName) {
            setPlayerName(sess.playerName);
            if (sess.playerId) activeId = sess.playerId;
            if (sess.avatarConfig) activeCfg = sess.avatarConfig;

            // 🛡️ ตรวจสอบก่อนว่าครูยังเปิดค้างห้องนี้อยู่จริงหรือไม่
            fetch(`/api/rooms/quiz/${encodeURIComponent(activePin)}/state`, { cache: 'no-store' })
              .then(async (res) => {
                if (res.status === 404) {
                  // ห้องถูกปิดหรือครูเปลี่ยนห้องแล้ว
                  sessionStorage.removeItem('puffy_active_pin');
                  sessionStorage.removeItem(`puffy_session_${activePin}`);
                  setHasJoined(false);
                  setRoom(null);
                  setPinInput('');
                  setJoinError(`ห้อง Game PIN "${activePin}" ถูกปิดหรือคุณครูได้เปลี่ยนห้องใหม่แล้ว`);
                  return;
                }
                if (res.ok) {
                  const data = await res.json();
                  if (data?.phase === 'CLOSED' || data?.error === 'ROOM_CLOSED') {
                    sessionStorage.removeItem('puffy_active_pin');
                    sessionStorage.removeItem(`puffy_session_${activePin}`);
                    setHasJoined(false);
                    setRoom(null);
                    setPinInput('');
                    setJoinError(`ห้อง Game PIN "${activePin}" ถูกปิดหรือคุณครูได้เปลี่ยนห้องใหม่แล้ว`);
                    return;
                  }
                  // ห้องยังเปิดอยู่จริง
                  setRoom(data);
                  setHasJoined(true);
                }
              })
              .catch(() => {
                // หากเน็ตขัดข้องชั่วคราว ให้รอ polling
                setHasJoined(true);
              });
          }
        }
      }
    } catch {
      // ignore
    }

    setPlayerId(activeId);
    setAvatarConfig(activeCfg);
  }, [initialPin]);

  // Connect to room once student joins
  useEffect(() => {
    if (!hasJoined || !pinInput.trim()) return;
    const cleanPin = pinInput.trim();

    const conn = new KahootRoomConnection({
      pin: cleanPin,
      role: 'STUDENT',
      onStateUpdate: (updatedRoom) => {
        if (updatedRoom?.phase === 'CLOSED') {
          setIsRoomClosed(true);
          setHasJoined(false);
          setRoom(null);
          try {
            sessionStorage.removeItem('puffy_active_pin');
            sessionStorage.removeItem(`puffy_session_${cleanPin}`);
            localStorage.removeItem(`puffyquiz_room_state_${cleanPin}`);
          } catch {}
          return;
        }
        setRoom(updatedRoom);
      },
      onRoomClosed: () => {
        setIsRoomClosed(true);
        setHasJoined(false);
        setRoom(null);
        try {
          sessionStorage.removeItem('puffy_active_pin');
          sessionStorage.removeItem(`puffy_session_${cleanPin}`);
          localStorage.removeItem(`puffyquiz_room_state_${cleanPin}`);
        } catch {}
      },
    });
    connRef.current = conn;

    const initialPlayer: KahootPlayer = {
      id: playerId,
      name: playerName.trim() || 'แก้มป่องนิรนาม',
      avatarId: avatarConfig.baseId,
      avatarConfig,
      score: 0,
      streak: 0,
      correctCount: 0,
      lastAnswer: null,
      lastPoints: 0,
      lastReactionMs: null,
    };

    // Send immediately and once more after WS handshake
    conn.sendStudentJoin(initialPlayer);
    const timer = window.setTimeout(() => {
      conn.sendStudentJoin(initialPlayer);
    }, 550);

    return () => {
      window.clearTimeout(timer);
      conn.destroy();
      connRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasJoined, pinInput]);

  // Reset local choice when a new question starts
  const lastSeenQuestionIndex = useRef<number | undefined>(room?.questionIndex);
  useEffect(() => {
    if (room?.questionIndex !== undefined && room.questionIndex !== lastSeenQuestionIndex.current) {
      lastSeenQuestionIndex.current = room.questionIndex;
      setLocalSelectedChoice(null);
    }
    if (room?.phase === 'QUESTION') {
      const serverChoice = room.players?.[playerId]?.lastAnswer ?? null;
      if (serverChoice === null) {
        setLocalSelectedChoice(null);
      }
    }
  }, [room?.phase, room?.questionIndex, playerId, room?.players]);

  // Helper to update avatar config and broadcast live to Teacher screen
  const updateDressUp = (patch: Partial<CustomAvatarConfig>) => {
    soundEngine.playPop(0);
    setAvatarConfig((prev) => {
      const next: CustomAvatarConfig = { ...prev, ...patch };
      if (hasJoined && connRef.current) {
        const myCurrent = room?.players?.[playerId];
        connRef.current.sendStudentJoin({
          id: playerId,
          name: playerName.trim() || 'แก้มป่องนิรนาม',
          avatarId: next.baseId,
          avatarConfig: next,
          score: myCurrent?.score ?? 0,
          streak: myCurrent?.streak ?? 0,
          correctCount: myCurrent?.correctCount ?? 0,
          lastAnswer: myCurrent?.lastAnswer ?? null,
          lastPoints: myCurrent?.lastPoints ?? 0,
          lastReactionMs: myCurrent?.lastReactionMs ?? null,
        });
        setJustSyncedBadge(true);
        window.setTimeout(() => setJustSyncedBadge(false), 1200);
      }
      return next;
    });
  };

  const handleRandomizeOutfit = () => {
    soundEngine.playPop(2);
    const randomCfg = createRandomAvatarConfig();
    updateDressUp(randomCfg);
  };

  const [isVerifying, setIsVerifying] = useState(false);

  const handleJoinRoom = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    setJoinError(null);
    const cleanPin = pinInput.trim();
    const cleanName = playerName.trim();
    if (!cleanPin) {
      soundEngine.playWrong();
      setJoinError('กรุณากรอกรหัส Game PIN (ดูจากหน้าจอโปรเจกเตอร์ของคุณครู)');
      return;
    }
    if (!cleanName) {
      soundEngine.playWrong();
      setJoinError('กรุณากรอกชื่อเล่นของคุณ เพื่อแสดงบนจอแข่งขัน');
      return;
    }

    setIsVerifying(true);

    try {
      const currentPid =
        playerId && playerId.startsWith('stu_') && playerId !== 'stu_init'
          ? playerId
          : `stu_${Math.random().toString(36).slice(2, 9)}`;
      if (currentPid !== playerId) {
        setPlayerId(currentPid);
      }

      const playerPayload: KahootPlayer = {
        id: currentPid,
        name: cleanName,
        avatarId: avatarConfig.baseId,
        avatarConfig,
        score: 0,
        streak: 0,
        correctCount: 0,
        lastAnswer: null,
        lastPoints: 0,
        lastReactionMs: null,
      };

      // 1. ส่งคำขอจอยห้องเข้า Server API โดยตรงทันที
      try {
        const actionRes = await fetch(`/api/rooms/quiz/${encodeURIComponent(cleanPin)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'player:join',
            player: playerPayload,
          }),
        });

        if (actionRes.status === 404) {
          const actionData = await actionRes.json().catch(() => null);
          soundEngine.playWrong();
          setJoinError(actionData?.message || `ห้อง Game PIN "${cleanPin}" ถูกปิดหรือยกเลิกแล้ว`);
          return;
        }

        if (actionRes.ok) {
          const actionData = await actionRes.json();
          if (actionData.ok && actionData.room) {
            setRoom(actionData.room);
            setHasJoined(true);
            setIsRoomClosed(false);
            try {
              sessionStorage.setItem('puffy_active_pin', cleanPin);
              sessionStorage.setItem(
                `puffy_session_${cleanPin}`,
                JSON.stringify({
                  playerId: currentPid,
                  playerName: cleanName,
                  avatarConfig,
                })
              );
            } catch {}
            soundEngine.playPop(1);
            return;
          }
        }
      } catch {
        // network fallback to state checking
      }

      // 2. ตรวจสอบสถานะห้องจาก Server API สำรอง
      const res = await fetch(`/api/rooms/quiz/${encodeURIComponent(cleanPin)}/state`);
      if (res.status === 404) {
        const data = await res.json().catch(() => null);
        soundEngine.playWrong();
        setJoinError(data?.message || `ห้อง Game PIN "${cleanPin}" ถูกปิดหรือยกเลิกแล้ว`);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        if (data && String(data.pin) === cleanPin && data.phase !== 'CLOSED') {
          setRoom(data);
          setHasJoined(true);
          setIsRoomClosed(false);
          try {
            sessionStorage.setItem('puffy_active_pin', cleanPin);
            sessionStorage.setItem(
              `puffy_session_${cleanPin}`,
              JSON.stringify({
                playerId: currentPid,
                playerName: cleanName,
                avatarConfig,
              })
            );
          } catch {}
          soundEngine.playPop(1);
          return;
        }
      }

      // 3. ตรวจสอบผ่าน Central Room Lookup API
      const lookup = await fetch(`/api/rooms/lookup?pin=${encodeURIComponent(cleanPin)}`);
      const lookupData = await lookup.json().catch(() => null);
      if (lookupData?.found && lookupData.game === 'live-quiz' && lookupData.phase !== 'CLOSED') {
        setHasJoined(true);
        setIsRoomClosed(false);
        soundEngine.playPop(1);
        try {
          sessionStorage.setItem('puffy_active_pin', cleanPin);
          sessionStorage.setItem(
            `puffy_session_${cleanPin}`,
            JSON.stringify({
              playerId: currentPid,
              playerName: cleanName,
              avatarConfig,
            })
          );
        } catch {}
        return;
      }

      // หากไม่พบห้อง หรือห้องถูกยกเลิกแล้ว
      soundEngine.playWrong();
      setJoinError(`ไม่พบห้อง Game PIN "${cleanPin}" หรือครูได้ยกเลิกห้องแล้ว กรุณาตรวจสอบรหัสบนจอครู`);
    } catch {
      soundEngine.playWrong();
      setJoinError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ห้องเรียนได้ กรุณาตรวจสอบสัญญาณอินเทอร์เน็ต');
    } finally {
      setIsVerifying(false);
    }
  };

  const myPlayer: KahootPlayer = room?.players?.[playerId] || {
    id: playerId,
    name: playerName || 'นักเรียน',
    avatarId: avatarConfig.baseId,
    avatarConfig,
    score: 0,
    streak: 0,
    correctCount: 0,
    lastAnswer: localSelectedChoice,
    lastPoints: 0,
    lastReactionMs: null,
  };

  const effectiveAnswer =
    myPlayer.lastAnswer !== null ? myPlayer.lastAnswer : localSelectedChoice;

  const handleTapAnswer = (choiceIdx: number) => {
    if (!room || room.phase !== 'QUESTION' || effectiveAnswer !== null) return;
    soundEngine.playPop(choiceIdx);
    setLocalSelectedChoice(choiceIdx);
    connRef.current?.sendStudentAnswer(playerId, choiceIdx);
  };

  // Play reveal sound on student device when teacher reveals
  useEffect(() => {
    if (room?.phase === 'REVEAL' && effectiveAnswer !== null) {
      if (effectiveAnswer === room.correctIndex) {
        soundEngine.playCorrect();
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
      } else {
        soundEngine.playWrong();
      }
    }
  }, [room?.phase, effectiveAnswer, room?.correctIndex]);

  const sortedPlayers: KahootPlayer[] = room
    ? (Object.values(room.players) as KahootPlayer[]).sort(
        (a, b) => b.score - a.score
      )
    : [];
  const myRank = sortedPlayers.findIndex((p) => p.id === playerId) + 1;

  // ============================================================================
  // ROOM CLOSED SCREEN (คุณครูกดยกเลิกหรือปิดห้องเรียน)
  // ============================================================================
  if (isRoomClosed) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4">
        <div className="bg-white p-6 sm:p-8 max-w-md w-full text-center space-y-5 shadow-2xl border-4 border-[#2B2A33] rounded-3xl animate-in zoom-in-95">
          <div className="w-20 h-20 mx-auto bg-rose-100 rounded-full flex items-center justify-center text-4xl border-3 border-rose-400">
            🚪
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black font-gag text-slate-900">
              คุณครูได้ยกเลิกห้องเรียนนี้แล้ว
            </h2>
            <p className="text-sm font-bold text-slate-600 leading-relaxed">
              ห้อง Game PIN <span className="text-rose-600 font-mono text-base font-black">{pinInput}</span> ถูกปิดโดยคุณครูแล้ว ไม่สามารถตอบคำถามในห้องนี้ได้
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsRoomClosed(false);
              setHasJoined(false);
              setPinInput('');
              setPlayerName('');
              setRoom(null);
              try {
                sessionStorage.removeItem('puffy_active_pin');
                if (pinInput) sessionStorage.removeItem(`puffy_session_${pinInput.trim()}`);
              } catch {}
              if (typeof window !== 'undefined') {
                window.location.href = '/play';
              }
            }}
            className="w-full py-3.5 rounded-2xl bg-[#168A4A] hover:bg-emerald-500 text-white font-black text-base border-3 border-[#2B2A33] shadow-[0_4px_0_#2B2A33] active:translate-y-1 cursor-pointer transition flex items-center justify-center gap-2"
          >
            <LogOut className="w-5 h-5" />
            <span>กลับสู่หน้าแรก / เข้าห้องใหม่</span>
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // STEP 1: ENTER GAME PIN & NICKNAME + QUICK AVATAR PREVIEW
  // ============================================================================
  if (!hasJoined) {
    return (
      <div className="min-h-screen bg-[#2B2A33] flex flex-col justify-between p-4 select-none">
        {/* Top utility bar */}
        <div className="flex items-center justify-between max-w-md mx-auto w-full pt-1">
          {onExit ? (
            <button
              onClick={handleExitGame}
              className="gag-card-sm bg-white px-3 py-1.5 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> หน้าแรก
            </button>
          ) : (
            <div />
          )}
          <div className="bg-[#FFD45A] text-[#2B2A33] font-black text-xs px-3 py-1 rounded-full border-2 border-[#2B2A33]">
            📱 จอยตอบคำถาม
          </div>
          <button
            onClick={handleToggleSound}
            className="touch-hit gag-card-sm bg-white p-3 cursor-pointer"
            title="เปิด/ปิดเสียง"
          >
            {!isMuted ? (
              <Volume2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <VolumeX className="w-4 h-4 text-rose-500" />
            )}
          </button>
        </div>

        {/* Main Join Card */}
        <div className="max-w-md mx-auto w-full my-auto py-4">
          <div className="gag-card bg-[#FAF7F2] p-6 text-center relative overflow-hidden">
            {/* Avatar Preview with Randomize button */}
            <div className="relative inline-block mb-2">
              <div className="w-28 h-28 mx-auto rounded-full bg-amber-100 border-4 border-[#2B2A33] flex items-center justify-center shadow-[0_5px_0_#2B2A33]">
                <ChubbyCartoonAvatar
                  customConfig={avatarConfig}
                  size={96}
                />
              </div>
              <button
                type="button"
                onClick={handleRandomizeOutfit}
                className="touch-hit absolute -bottom-1 -right-2 bg-[#FFD45A] hover:bg-amber-300 text-[#2B2A33] font-black text-xs px-2.5 py-1.5 rounded-full border-3 border-[#2B2A33] shadow-[0_3px_0_#2B2A33] flex items-center gap-1 cursor-pointer active:translate-y-0.5"
                title="สุ่มตัวละคร"
              >
                <Dices className="w-4 h-4" /> สุ่มลุค
              </button>
            </div>

            <h1 className="text-2xl font-black font-gag text-[#2B2A33] mt-1">
              เข้าร่วมห้องแข่งขัน!
            </h1>
            <p className="text-xs font-bold text-zinc-500 mb-4">
              ใส่รหัส Game PIN จากจอครู และชื่อเล่น เพื่อเข้าร่วมแข่งขัน
            </p>

            {joinError && (
              <div className="mb-3 rounded-xl border-2 border-rose-500 bg-rose-50 p-2.5 text-left text-xs font-black text-rose-800 flex items-center gap-2">
                <span className="text-sm">⚠️</span>
                <span>{joinError}</span>
              </div>
            )}

            <form onSubmit={handleJoinRoom} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                  1. รหัสห้อง (GAME PIN บนจอครู)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Game PIN"
                  maxLength={8}
                  className="w-full px-4 py-3 rounded-2xl border-4 border-[#2B2A33] font-mono font-black text-2xl text-center tracking-widest bg-amber-50 focus:bg-white focus:outline-none text-[#2B2A33]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                  2. ชื่อเล่นของคุณ
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="พิมพ์ชื่อเล่นของคุณ..."
                  maxLength={16}
                  className="w-full px-4 py-3 rounded-2xl border-4 border-[#2B2A33] font-black text-lg text-center bg-white focus:outline-none text-[#2B2A33]"
                />
              </div>

              <button
                type="button"
                onClick={handleJoinRoom}
                disabled={isVerifying}
                className={`w-full py-4 mt-2 rounded-2xl bg-[#168A4A] hover:bg-emerald-400 text-white font-black text-xl border-4 border-[#2B2A33] shadow-[0_6px_0_#2B2A33] active:translate-y-1 cursor-pointer flex items-center justify-center gap-2 ${
                  isVerifying ? 'opacity-70 cursor-wait' : ''
                }`}
              >
                <Sparkles className="w-6 h-6" /> {isVerifying ? 'กำลังเชื่อมต่อห้อง...' : '✨ เข้าร่วมห้องแข่งขัน!'}
              </button>
            </form>
          </div>
        </div>

        <div className="text-center text-indigo-300 text-xs font-bold pb-2">
          Class+ ควิซสด 4 สี · จอนักเรียน
        </div>
      </div>
    );
  }

  // ============================================================================
  // STEP 2 & 3: CONNECTED ROOM (LOBBY DRESS-UP STUDIO -> QUESTION PAD -> REVEAL -> PODIUM)
  // ============================================================================
  const currentPhase = room?.phase || 'LOBBY';

  return (
    <div className="h-[100dvh] max-h-[100dvh] bg-[#2B2A33] text-white flex flex-col justify-between select-none overflow-hidden touch-manipulation">
      {/* Top Player Status Header */}
      <header className="bg-zinc-900 border-b-4 border-black px-3 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-11 h-11 rounded-full bg-amber-100 border-2 border-black flex items-center justify-center shrink-0">
            <ChubbyCartoonAvatar customConfig={avatarConfig} size={38} />
          </div>
          <div className="min-w-0">
            <div className="font-black text-sm truncate text-white">
              {myPlayer.name}
            </div>
            <div className="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
              <span>PIN: {pinInput}</span>
              {myPlayer.streak > 1 && (
                <span className="bg-orange-500 text-white px-1.5 py-0.5 rounded-full text-[10px] font-black flex items-center gap-0.5">
                  <Flame className="w-3 h-3 fill-amber-200" /> x{myPlayer.streak}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#FFD45A] text-[#2B2A33] font-mono font-black px-3 py-1 rounded-xl border-2 border-black text-sm shadow-[0_2px_0_#000]">
            {myPlayer.score.toLocaleString()} pts
          </div>
          <button
            onClick={handleExitGame}
            className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-xl border-2 border-black text-xs font-bold cursor-pointer transition active:scale-95"
            title="เปลี่ยนห้อง / ออกจากห้องนี้"
          >
            ออก
          </button>
        </div>
      </header>

      {/* Main Content Area by Phase */}
      <main className="flex-1 flex flex-col p-3 max-w-lg mx-auto w-full">
        {/* ==================== PHASE: LOBBY (KAHOOT DRESS-UP STUDIO) ==================== */}
        {currentPhase === 'LOBBY' && (
          <div className="flex-1 flex flex-col justify-between gap-3">
            {/* Top Live Avatar Preview Card */}
            <div className="gag-card bg-[#FAF7F2] text-[#2B2A33] p-4 text-center relative">
              <div className="flex items-center justify-between mb-1">
                <span className="bg-emerald-100 text-emerald-900 border-2 border-[#2B2A33] px-2.5 py-0.5 rounded-full text-xs font-black flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  รอครูกดเริ่มเกม...
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExitGame}
                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-black text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 cursor-pointer transition active:scale-95"
                    title="หากคุณครูเปลี่ยนห้อง กดที่นี่เพื่อกรอก PIN ใหม่"
                  >
                    <span>ครูเปลี่ยนห้อง?</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRandomizeOutfit}
                    className="bg-[#FFD45A] hover:bg-amber-300 text-[#2B2A33] font-black text-xs px-3 py-1 rounded-full border-2 border-[#2B2A33] shadow-[0_3px_0_#2B2A33] flex items-center gap-1 cursor-pointer active:translate-y-0.5"
                  >
                    <Dices className="w-4 h-4" /> สุ่มชุดสุดฮา!
                  </button>
                </div>
              </div>

              {/* Big Avatar Stage */}
              <div className="relative my-1 flex flex-col items-center">
                <div className="w-32 h-32 rounded-full bg-gradient-to-b from-amber-100 to-orange-100 border-4 border-[#2B2A33] flex items-center justify-center shadow-[0_6px_0_#2B2A33]">
                  <ChubbyCartoonAvatar
                    customConfig={avatarConfig}
                    size={112}
                    className="animate-mascot-bop"
                  />
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 bg-[#2B2A33] text-white font-black text-sm px-4 py-1 rounded-full border-2 border-[#2B2A33]">
                  <span>{myPlayer.name}</span>
                  {justSyncedBadge && (
                    <span className="text-[10px] bg-[#168A4A] text-[#2B2A33] px-2 py-0.5 rounded-full font-black">
                      ซิงค์ขึ้นจอครูแล้ว!
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-bold text-zinc-500 mt-1">
                  ✨ แต่งตัวละครด้านล่างได้เลย! ชุดของคุณจะโชว์บนจอโปรเจกเตอร์ครูแบบสดๆ
                </p>
              </div>
            </div>

            {/* Dress-up Category Tabs & Item Grid */}
            <div className="gag-card bg-white text-[#2B2A33] p-3 flex-1 flex flex-col justify-between">
              {/* 4 Category Tabs */}
              <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                <button
                  type="button"
                  onClick={() => setDressUpTab('base')}
                  className={`py-2 px-1 rounded-xl font-black text-xs border-2 border-[#2B2A33] cursor-pointer transition-all ${
                    dressUpTab === 'base'
                      ? 'bg-[#FFD45A] text-[#2B2A33] shadow-[0_3px_0_#2B2A33] -translate-y-0.5'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  🧑 ตัวละคร
                </button>
                <button
                  type="button"
                  onClick={() => setDressUpTab('hat')}
                  className={`py-2 px-1 rounded-xl font-black text-xs border-2 border-[#2B2A33] cursor-pointer transition-all ${
                    dressUpTab === 'hat'
                      ? 'bg-[#D93348] text-white shadow-[0_3px_0_#2B2A33] -translate-y-0.5'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  👑 หมวก
                </button>
                <button
                  type="button"
                  onClick={() => setDressUpTab('glasses')}
                  className={`py-2 px-1 rounded-xl font-black text-xs border-2 border-[#2B2A33] cursor-pointer transition-all ${
                    dressUpTab === 'glasses'
                      ? 'bg-[#1B6FE0] text-white shadow-[0_3px_0_#2B2A33] -translate-y-0.5'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  🕶️ แว่น/หน้า
                </button>
                <button
                  type="button"
                  onClick={() => setDressUpTab('accessory')}
                  className={`py-2 px-1 rounded-xl font-black text-xs border-2 border-[#2B2A33] cursor-pointer transition-all ${
                    dressUpTab === 'accessory'
                      ? 'bg-[#168A4A] text-[#2B2A33] shadow-[0_3px_0_#2B2A33] -translate-y-0.5'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  🎈 พร็อพ
                </button>
              </div>

              {/* Options Grid */}
              <div className="my-auto">
                {dressUpTab === 'base' && (
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_PRESETS.map((av) => {
                      const active = avatarConfig.baseId === av.id;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => updateDressUp({ baseId: av.id })}
                          className={`p-2 rounded-2xl border-3 border-[#2B2A33] flex flex-col items-center gap-1 cursor-pointer transition-all ${
                            active
                              ? 'bg-amber-200 shadow-[0_4px_0_#2B2A33] -translate-y-0.5'
                              : 'bg-zinc-50 hover:bg-zinc-100'
                          }`}
                        >
                          <ChubbyCartoonAvatar
                            customConfig={{ ...avatarConfig, baseId: av.id }}
                            size={44}
                          />
                          <span className="text-[11px] font-black truncate w-full text-center">
                            {av.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {dressUpTab === 'hat' && (
                  <div className="grid grid-cols-4 gap-2">
                    {HAT_OPTIONS.map((item) => {
                      const active = avatarConfig.hat === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            updateDressUp({ hat: item.id as HatStyle })
                          }
                          className={`p-2.5 rounded-2xl border-3 border-[#2B2A33] flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                            active
                              ? 'bg-rose-200 shadow-[0_4px_0_#2B2A33] -translate-y-0.5'
                              : 'bg-zinc-50 hover:bg-zinc-100'
                          }`}
                        >
                          <span className="text-2xl">{item.emoji}</span>
                          <span className="text-[11px] font-black truncate w-full text-center">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {dressUpTab === 'glasses' && (
                  <div className="grid grid-cols-4 gap-2">
                    {GLASSES_OPTIONS.map((item) => {
                      const active = avatarConfig.glasses === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            updateDressUp({ glasses: item.id as GlassesStyle })
                          }
                          className={`p-2.5 rounded-2xl border-3 border-[#2B2A33] flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                            active
                              ? 'bg-sky-200 shadow-[0_4px_0_#2B2A33] -translate-y-0.5'
                              : 'bg-zinc-50 hover:bg-zinc-100'
                          }`}
                        >
                          <span className="text-2xl">{item.emoji}</span>
                          <span className="text-[11px] font-black truncate w-full text-center">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {dressUpTab === 'accessory' && (
                  <div className="grid grid-cols-4 gap-2">
                    {ACCESSORY_OPTIONS.map((item) => {
                      const active = avatarConfig.accessory === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            updateDressUp({
                              accessory: item.id as AccessoryStyle,
                            })
                          }
                          className={`p-2.5 rounded-2xl border-3 border-[#2B2A33] flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                            active
                              ? 'bg-emerald-200 shadow-[0_4px_0_#2B2A33] -translate-y-0.5'
                              : 'bg-zinc-50 hover:bg-zinc-100'
                          }`}
                        >
                          <span className="text-2xl">{item.emoji}</span>
                          <span className="text-[11px] font-black truncate w-full text-center">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-2 border-t-2 border-dashed border-zinc-200 flex items-center justify-between text-xs font-bold text-zinc-500">
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#1B6FE0]" />
                  เพื่อนในห้องตอนนี้: {sortedPlayers.length || 1} คน
                </span>
                <button
                  type="button"
                  onClick={handleExitGame}
                  className="text-rose-600 hover:text-rose-800 underline font-black cursor-pointer text-xs"
                >
                  ออกจากห้องนี้ / เปลี่ยน PIN
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PHASE: QUESTION (4 GIANT GEOMETRIC BUTTONS) ==================== */}
        {currentPhase === 'QUESTION' && room && (
          <div className="flex-1 flex flex-col justify-between gap-3">
            {/* Compact Question Bar */}
            <div className="bg-zinc-900 border-3 border-black rounded-2xl px-4 py-2.5 flex items-center justify-between">
              <span className="text-xs font-black text-[#FFD45A]">
                ข้อที่ {room.questionIndex + 1} / {room.totalQuestions}
              </span>
              <span className="text-xs font-bold text-zinc-300 truncate max-w-[220px]">
                ดูโจทย์บนจอครู แล้วกดปุ่มสีให้ไว!
              </span>
            </div>

            {effectiveAnswer === null ? (
              <div className="grid grid-cols-2 gap-3.5 flex-1 min-h-[380px]">
                {COLOR_CONFIGS.map((cfg, idx) => {
                  const optImg = room.optionImages?.[idx];
                  return (
                    <button
                      key={cfg.index}
                      onClick={() => handleTapAnswer(idx)}
                      className={`${cfg.btnClass} min-h-[88px] rounded-3xl flex flex-col items-center justify-center gap-2 p-4 cursor-pointer active:scale-95 transition-transform touch-manipulation`}
                    >
                      {optImg ? (
                        <img
                          src={optImg}
                          alt={cfg.nameTh}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 object-contain rounded-2xl bg-white/95 p-1 border-3 border-[#2B2A33] shadow-sm"
                        />
                      ) : (
                        <GeometricShapeIcon index={idx} size={74} />
                      )}
                      <span className="font-black font-gag text-xl">
                        {cfg.nameTh}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center bg-zinc-900 rounded-3xl border-4 border-black p-6">
                <div className="mb-3">
                  <ChubbyCartoonAvatar
                    customConfig={avatarConfig}
                    size={96}
                    className="animate-mascot-bop"
                  />
                </div>
                <div className="bg-[#FFD45A] text-[#2B2A33] font-black text-base px-4 py-1.5 rounded-full border-3 border-black mb-2">
                  ส่งคำตอบเรียบร้อย! ⚡ ({COLOR_CONFIGS[effectiveAnswer]?.nameTh})
                </div>
                <p className="text-sm font-bold text-zinc-300">
                  รอลุ้นผลเฉลยพร้อมเพื่อนๆ บนจอครู...
                </p>
              </div>
            )}
          </div>
        )}

        {/* ==================== PHASE: REVEAL ==================== */}
        {currentPhase === 'REVEAL' && room && (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
            {effectiveAnswer === room.correctIndex ? (
              <div className="w-full py-8 px-5 rounded-3xl bg-[#168A4A] border-4 border-black shadow-[0_8px_0_#000]">
                <CheckCircle2 className="w-20 h-20 mx-auto text-white mb-2 drop-shadow" />
                <div className="font-black font-gag text-3xl text-white">
                  ถูกต้องนะคร้าบ! 🎉
                </div>
                <div className="mt-3 inline-block bg-black/25 px-5 py-2 rounded-full font-mono font-black text-2xl text-[#FFD45A]">
                  +{myPlayer.lastPoints.toLocaleString()} แต้ม
                </div>
                {myPlayer.streak > 1 && (
                  <div className="mt-3 text-sm font-black text-white flex items-center justify-center gap-1">
                    <Flame className="w-5 h-5 fill-amber-300 text-amber-300" />
                    ตอบถูกติดกัน {myPlayer.streak} ข้อรวด!
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full py-8 px-5 rounded-3xl bg-[#D93348] border-4 border-black shadow-[0_8px_0_#000]">
                <XCircle className="w-20 h-20 mx-auto text-white mb-2 drop-shadow" />
                <div className="font-black font-gag text-3xl text-white">
                  {effectiveAnswer === null
                    ? 'หมดเวลาซะก่อน! ⏰'
                    : 'อ๊ากก! ผิดซะแล้ว 💥'}
                </div>
                <div className="mt-2 text-sm font-bold text-rose-100">
                  คำตอบที่ถูกคือ {COLOR_CONFIGS[room.correctIndex]?.symbol}{' '}
                  {COLOR_CONFIGS[room.correctIndex]?.nameTh}
                </div>
              </div>
            )}

            <div className="mt-5 bg-zinc-900 border-3 border-black rounded-2xl px-5 py-3 text-sm font-black text-indigo-200">
              ตอนนี้คุณอยู่อันดับที่{' '}
              <span className="text-[#FFD45A] text-lg">#{myRank || '-'}</span>{' '}
              ของห้อง
            </div>
          </div>
        )}

        {/* ==================== PHASE: PODIUM ==================== */}
        {currentPhase === 'PODIUM' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
            <div className="gag-card bg-[#FFD45A] text-[#2B2A33] p-6 w-full">
              <Trophy className="w-16 h-16 mx-auto mb-2 text-amber-900" />
              <div className="mb-2 flex justify-center">
                <ChubbyCartoonAvatar
                  customConfig={avatarConfig}
                  size={92}
                  mood="WINNER"
                  className="animate-mascot-bop"
                />
              </div>
              <div className="text-xs font-black uppercase tracking-wider text-amber-900">
                จบการแข่งขัน! อันดับของคุณคือ
              </div>
              <div className="text-5xl font-black font-gag my-1">
                อันดับ #{myRank || 1}
              </div>
              <div className="text-xl font-mono font-black bg-white/95 inline-block px-4 py-1 rounded-full border-2 border-[#2B2A33] mt-1">
                {myPlayer.score.toLocaleString()} คะแนน
              </div>
              {onExit && (
                <button
                  type="button"
                  onClick={handleExitGame}
                  className="mt-4 w-full py-3 rounded-2xl bg-[#2B2A33] hover:bg-black text-white font-black text-base border-3 border-black shadow-[0_4px_0_#000] active:translate-y-0.5 cursor-pointer flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" /> กลับสู่หน้าหลัก
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
