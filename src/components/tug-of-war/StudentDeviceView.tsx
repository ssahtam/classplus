import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  QuizQuestion,
  StudentPlayer,
  TeamId,
  canJoinTeam
} from '@/lib/tug-of-war/rules';
import { Monitor, Shuffle, UserCheck, ArrowLeft, CheckCircle } from 'lucide-react';
import { useBackNav } from '@/hooks/useBackNav';

interface StudentDeviceViewProps {
  roomPin: string;
  redTeamName: string;
  blueTeamName: string;
  players: StudentPlayer[];
  maxPerTeam: number;
  gamePhase?: 'title' | 'playing' | 'paused' | 'gameover';
  currentQuestion?: QuizQuestion | null;
  roundNumber: number;
  onJoinTeam: (studentName: string, team: TeamId, studentId?: string) => { ok: boolean; player?: StudentPlayer; error?: string };
  onAnswer: (team: TeamId, choiceIndex: number) => void;
  onExitStudentView: () => void;
  isEmbeddedInSplit?: boolean;
  isStudentPortal?: boolean;
}

const CRAYON_BUTTONS = [
  { label: 'A', bg: 'bg-[#D93348] hover:bg-[#D93348] text-white', badge: 'bg-white text-[#2B2A33]' },
  { label: 'B', bg: 'bg-[#1B6FE0] hover:bg-[#1B6FE0] text-white', badge: 'bg-white text-[#2B2A33]' },
  { label: 'C', bg: 'bg-[#F2A516] hover:bg-[#EAB308] text-[#2B2A33]', badge: 'bg-[#2B2A33] text-[#F2A516]' },
  { label: 'D', bg: 'bg-[#168A4A] hover:bg-[#059669] text-white', badge: 'bg-white text-[#2B2A33]' }
];

export const StudentDeviceView: React.FC<StudentDeviceViewProps> = ({
  roomPin,
  redTeamName,
  blueTeamName,
  players,
  maxPerTeam,
  gamePhase = 'title',
  currentQuestion,
  roundNumber,
  onJoinTeam,
  onAnswer,
  onExitStudentView,
  isEmbeddedInSplit = false,
  isStudentPortal = false
}) => {
  const backNav = useBackNav();
  const [deviceId] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      let id = localStorage.getItem('classplus_tug_device_id');
      if (!id) {
        id = `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        localStorage.setItem('classplus_tug_device_id', id);
      }
      return id;
    } catch {
      return `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
  });

  const [myName, setMyName] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return sessionStorage.getItem('classplus_tug_name') || '';
    } catch {
      return '';
    }
  });
  const [joinedTeam, setJoinedTeam] = useState<TeamId | null>(null);
  const [answeredChoice, setAnsweredChoice] = useState<number | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auto-restore team if found in players list
  useEffect(() => {
    if (joinedTeam) return;
    try {
      const savedName = sessionStorage.getItem('classplus_tug_name')?.trim().toLowerCase();
      const savedTeam = sessionStorage.getItem('classplus_tug_team') as TeamId | null;
      if (savedName && savedTeam && (savedTeam === 'red' || savedTeam === 'blue')) {
        const found = players.find(
          (p) => p.name.trim().toLowerCase() === savedName && p.team === savedTeam
        );
        if (found) {
          setJoinedTeam(savedTeam);
        }
      }
    } catch {}
  }, [players, joinedTeam]);

  // Reset answered status on round change
  useEffect(() => {
    setAnsweredChoice(null);
    setCooldown(false);
  }, [roundNumber, currentQuestion?.id]);

  const redCount = players.filter((p) => p.team === 'red').length;
  const blueCount = players.filter((p) => p.team === 'blue').length;
  const isRedFull = !canJoinTeam(players, 'red', maxPerTeam);
  const isBlueFull = !canJoinTeam(players, 'blue', maxPerTeam);

  const handleSelectTeam = (team: TeamId) => {
    setErrorMsg(null);
    const clean = myName.trim() || `นักเรียน ${players.length + 1}`;
    const res = onJoinTeam(clean, team, deviceId);
    if (!res.ok) {
      setErrorMsg(res.error || 'ทีมเต็มแล้ว');
      return;
    }
    setMyName(clean);
    setJoinedTeam(team);
    setErrorMsg(null);
    try {
      sessionStorage.setItem('classplus_tug_name', clean);
      sessionStorage.setItem('classplus_tug_team', team);
    } catch {}
  };

  const handleAutoAssign = () => {
    setErrorMsg(null);
    if (isRedFull && isBlueFull) {
      setErrorMsg('ทั้งสองทีมเต็มแล้ว กรุณาแจ้งคุณครู');
      return;
    }
    const targetTeam: TeamId =
      isRedFull ? 'blue' : isBlueFull ? 'red' : redCount <= blueCount ? 'red' : 'blue';
    handleSelectTeam(targetTeam);
  };

  return (
    <div
      className={`${
        isEmbeddedInSplit ? 'relative h-full w-full' : 'fixed inset-0'
      } z-30 bg-[#FAF7F2] flex flex-col justify-between p-3 sm:p-5 pointer-events-auto overflow-y-auto`}
    >
      {/* Top Bar */}
      <div className="w-full max-w-3xl mx-auto flex items-center justify-between gap-2 shrink-0">
        <div className="comic-border-sm bg-[#F2A516] px-3 py-1.5 rounded-xl font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33]">
          📱 จอนักเรียน · PIN {roomPin}
        </div>

        <div className="flex items-center gap-1.5">
          {isEmbeddedInSplit ? (
            <button
              type="button"
              onClick={onExitStudentView}
              className="comic-button px-3 py-1.5 rounded-xl bg-white hover:bg-[#FFE7A3] font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] flex items-center gap-1.5 cursor-pointer shadow-xs border border-amber-300"
            >
              <Monitor className="w-4 h-4" />
              <span>ปิดจอนักเรียน</span>
            </button>
          ) : (
            <Link
              href="/play"
              onClick={() => {
                try {
                  sessionStorage.removeItem('classplus_tug_team');
                  sessionStorage.removeItem('classplus_tug_name');
                  if (roomPin && deviceId) {
                    fetch(`/api/rooms/tug/${roomPin}/action`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ type: 'REMOVE_STUDENT', studentId: deviceId }),
                      keepalive: true
                    }).catch(() => {});
                  }
                } catch {}
              }}
              className="comic-button px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs border border-rose-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ออกจากห้อง</span>
            </Link>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="w-full max-w-3xl mx-auto my-auto py-4">
        {!joinedTeam ? (
          <div className="comic-border bg-[#FFFBEB] p-5 sm:p-6 rounded-2xl max-w-md mx-auto space-y-4 text-center">
            <h2 className="font-[family-name:var(--font-prompt)] font-bold text-xl sm:text-2xl text-[#2B2A33]">
              เลือกทีมเพื่อเข้าแข่งขัน!
            </h2>

            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-2 rounded-xl bg-[#FEE2E2] border-2 border-[#D93348] font-[family-name:var(--font-prompt)] font-bold text-xs text-[#A3202F]"
              >
                {errorMsg}
              </div>
            )}

            <input
              type="text"
              value={myName}
              maxLength={18}
              onChange={(e) => setMyName(e.target.value)}
              placeholder="พิมพ์ชื่อของคุณ..."
              className="w-full px-4 py-3 rounded-xl border-[3px] border-[#2B2A33] bg-white font-[family-name:var(--font-prompt)] font-bold text-base text-center text-[#2B2A33] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isRedFull}
                onClick={() => handleSelectTeam('red')}
                className="comic-button py-4 px-4 rounded-2xl bg-[#D93348] hover:bg-[#D93348] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] text-white font-[family-name:var(--font-prompt)] font-bold text-base flex flex-col items-center gap-1 cursor-pointer"
              >
                <span className="truncate max-w-full">🔴 {redTeamName}</span>
                <span className="text-xs font-mono">
                  {isRedFull ? 'เต็มแล้ว (Full)' : `${redCount}/${maxPerTeam} คน`}
                </span>
              </button>

              <button
                type="button"
                disabled={isBlueFull}
                onClick={() => handleSelectTeam('blue')}
                className="comic-button py-4 px-4 rounded-2xl bg-[#1B6FE0] hover:bg-[#11489A] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] text-white font-[family-name:var(--font-prompt)] font-bold text-base flex flex-col items-center gap-1 cursor-pointer"
              >
                <span className="truncate max-w-full">🔵 {blueTeamName}</span>
                <span className="text-xs font-mono">
                  {isBlueFull ? 'เต็มแล้ว (Full)' : `${blueCount}/${maxPerTeam} คน`}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleAutoAssign}
              className="comic-button w-full py-3 rounded-xl bg-[#7B57D1] hover:bg-[#6A46C0] text-white font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              <span>สุ่มเข้าทีมที่ว่างอัตโนมัติ</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Student Team Banner */}
            <div
              className={`comic-border-sm px-4 py-2.5 rounded-2xl flex items-center justify-between ${
                joinedTeam === 'red'
                  ? 'bg-[#D93348] text-white'
                  : 'bg-[#1B6FE0] text-white'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <UserCheck className="w-5 h-5 shrink-0" />
                <span className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base truncate">
                  {myName} · อยู่{joinedTeam === 'red' ? redTeamName : blueTeamName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setJoinedTeam(null);
                  try {
                    sessionStorage.removeItem('classplus_tug_team');
                  } catch {}
                }}
                className="px-2.5 py-1 rounded-lg bg-white text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs border border-[#2B2A33] shrink-0 cursor-pointer"
              >
                เปลี่ยนทีม
              </button>
            </div>

            {gamePhase !== 'playing' || !currentQuestion ? (
              <div className="comic-border bg-[#FFFBEB] p-6 rounded-2xl text-center space-y-3">
                <div className="text-4xl animate-bounce">🪢</div>
                <h3 className="font-[family-name:var(--font-prompt)] font-bold text-xl text-[#2B2A33]">
                  {gamePhase === 'paused'
                    ? 'คุณครูพักเกมชั่วคราว...'
                    : gamePhase === 'gameover'
                    ? 'จบการแข่งขันแล้ว! 🏆'
                    : 'เข้าสู่ทีมเรียบร้อยแล้ว!'}
                </h3>
                <p className="font-[family-name:var(--font-prompt)] text-sm text-slate-600">
                  {gamePhase === 'paused'
                    ? 'กรุณารอคุณครูกดเล่นต่อจากจอโปรเจกเตอร์'
                    : gamePhase === 'gameover'
                    ? 'รอคุณครูสรุปคะแนนหรือเริ่มรอบใหม่'
                    : 'รอคุณครูกดเริ่มเกม หรือรอข้อถัดไปจากจอโปรเจกเตอร์...'}
                </p>
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100 border-2 border-amber-300 text-xs font-bold text-amber-900">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>เชื่อมต่อห้องสด PIN {roomPin} สำเร็จ</span>
                </div>
              </div>
            ) : (
              <>
                {/* Question Card */}
                <div className="comic-border bg-[#FFFBEB] p-4 sm:p-5 rounded-2xl text-center">
                  <div className="flex items-center justify-between mb-2">
                    <span className="inline-block px-3 py-0.5 rounded-lg bg-[#F2A516] border-2 border-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs text-[#2B2A33]">
                      ข้อที่ {roundNumber}
                    </span>
                    {answeredChoice !== null && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500 text-white font-[family-name:var(--font-prompt)] font-bold text-xs">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>ส่งคำตอบแล้ว!</span>
                      </span>
                    )}
                  </div>
                  <h2 className="font-[family-name:var(--font-prompt)] font-bold text-lg sm:text-2xl text-[#2B2A33] line-clamp-2">
                    {currentQuestion.question}
                  </h2>
                  <p className="mt-1 text-xs font-bold text-amber-800">
                    👀 ดูโจทย์เต็มและสถานะเชือกดึงที่จอโปรเจกเตอร์
                  </p>
                </div>

                {/* Responsive Answer Pad */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  {currentQuestion.choices.map((choiceText, idx) => {
                    const btn = CRAYON_BUTTONS[idx];
                    const isSelected = answeredChoice === idx;
                    return (
                      <button
                        key={btn.label}
                        type="button"
                        disabled={cooldown}
                        onClick={() => {
                          if (cooldown || !joinedTeam) return;
                          setCooldown(true);
                          setAnsweredChoice(idx);
                          onAnswer(joinedTeam, idx);

                          // Auto-reset feedback after 750ms so students can answer in multiple tug rounds
                          window.setTimeout(() => {
                            setCooldown(false);
                            setAnsweredChoice(null);
                          }, 750);
                        }}
                        className={`comic-button min-h-[68px] sm:min-h-[96px] px-4 py-3 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer transition-transform ${btn.bg} ${
                          isSelected ? 'ring-4 ring-amber-300 scale-[0.98]' : ''
                        } ${cooldown ? 'opacity-85' : ''}`}
                      >
                        <span
                          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl border-2 border-[#2B2A33] font-mono font-extrabold text-lg sm:text-xl flex items-center justify-center shrink-0 ${btn.badge}`}
                        >
                          {isSelected ? '✓' : btn.label}
                        </span>
                        <span className="font-[family-name:var(--font-prompt)] font-bold text-base sm:text-xl line-clamp-2 flex-1">
                          {choiceText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div />
    </div>
  );
};
