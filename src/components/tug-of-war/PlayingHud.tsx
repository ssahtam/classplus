import React from 'react';
import {
  PlayMode,
  TugGameState,
  QuizQuestion,
  QuestionPack,
  TeamId
} from '@/lib/tug-of-war/rules';
import {
  Volume2,
  VolumeX,
  Pause,
  RotateCcw,
  HelpCircle,
  Monitor,
  Smartphone,
  Users,
  QrCode
} from 'lucide-react';

interface PlayingHudProps {
  gameState: TugGameState;
  currentPack: QuestionPack;
  currentQuestion: QuizQuestion;
  playMode: PlayMode;
  onSelectPlayMode: (mode: PlayMode) => void;
  roomPin: string;
  playerCount: number;
  onAnswer: (team: TeamId, choiceIndex: number) => void;
  onSetActiveTeam: (team: TeamId) => void;
  onOpenTeamLobby: () => void;
  onOpenHowToPlay: () => void;
  onPause: () => void;
  onRestart: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const CRAYON_STYLES = [
  {
    label: 'A',
    bg: 'bg-[#D93348] hover:bg-[#D93348] text-white',
    badgeBg: 'bg-white text-[#2B2A33]'
  },
  {
    label: 'B',
    bg: 'bg-[#1B6FE0] hover:bg-[#1B6FE0] text-white',
    badgeBg: 'bg-white text-[#2B2A33]'
  },
  {
    label: 'C',
    bg: 'bg-[#F2A516] hover:bg-[#EAB308] text-[#2B2A33]',
    badgeBg: 'bg-[#2B2A33] text-[#F2A516]'
  },
  {
    label: 'D',
    bg: 'bg-[#168A4A] hover:bg-[#059669] text-white',
    badgeBg: 'bg-white text-[#2B2A33]'
  }
];

export const PlayingHud: React.FC<PlayingHudProps> = ({
  gameState,
  currentPack,
  currentQuestion,
  playMode,
  onSelectPlayMode,
  roomPin,
  playerCount,
  onAnswer,
  onSetActiveTeam,
  onOpenTeamLobby,
  onOpenHowToPlay,
  onPause,
  onRestart,
  muted,
  onToggleMute
}) => {
  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-2">
        {/* TOP UTILITY & MODE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
          {/* Left: Game Mode Switcher */}
          <div
            role="group"
            aria-label="เลือกโหมดการเล่น"
            className="comic-border-sm bg-[#FFFBEB] p-1 rounded-xl flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => onSelectPlayMode('projector')}
              aria-pressed={playMode === 'projector'}
              className={`px-2.5 py-1 rounded-lg font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'projector'
                  ? 'bg-[#F2A516] text-[#2B2A33] border border-[#2B2A33]'
                  : 'text-[#574133] hover:bg-[#FEF3C7]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>จอโปรเจกเตอร์</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectPlayMode('device');
                onOpenTeamLobby();
              }}
              aria-pressed={playMode === 'device'}
              className={`px-2.5 py-1 rounded-lg font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'device'
                  ? 'bg-[#1B6FE0] text-white border border-[#2B2A33]'
                  : 'text-[#574133] hover:bg-[#FEF3C7]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>เชื่อมต่ออุปกรณ์</span>
            </button>

            {playMode === 'device' && (
              <button
                type="button"
                onClick={onOpenTeamLobby}
                className="px-2 py-1 rounded-lg bg-[#DBEAFE] text-[#1E40AF] font-mono font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>PIN {roomPin}</span>
              </button>
            )}
          </div>

          {/* Center Scoreboard Pill */}
          <div className="comic-border-sm bg-[#FFFBEB] px-3 py-1 rounded-xl flex items-center gap-3 font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm">
            <span className="text-[#D93348] truncate max-w-[110px]">
              🔴 {gameState.redTeam.name}:{' '}
              <strong data-testid="red-score" className="font-mono tabular-nums">
                {Math.round(gameState.redTeam.score)}
              </strong>
            </span>
            <span className="text-[#D97706] font-mono text-xs tabular-nums">
              ธง {Math.round(gameState.flagPosition)}%
            </span>
            <span className="text-[#1B6FE0] truncate max-w-[110px]">
              🔵 {gameState.blueTeam.name}:{' '}
              <strong data-testid="blue-score" className="font-mono tabular-nums">
                {Math.round(gameState.blueTeam.score)}
              </strong>
            </span>
          </div>

          {/* Right: วิธีเล่น, จัดทีม, เสียง, พักเกม, เริ่มใหม่ */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenTeamLobby}
              className="comic-button px-2.5 py-1.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] font-[family-name:var(--font-prompt)] font-bold text-xs text-[#2B2A33] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ทีม ({playerCount})</span>
            </button>

            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="comic-button px-2.5 py-1.5 rounded-xl bg-[#FFE7A3] hover:bg-[#FFD45A] font-[family-name:var(--font-prompt)] font-bold text-xs text-[#2B2A33] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>❓ วิธีเล่น</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
              className="comic-button w-8 h-8 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] flex items-center justify-center text-[#2B2A33] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="พักการแข่งขัน"
              className="comic-button w-8 h-8 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] flex items-center justify-center text-[#2B2A33] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="เริ่มเกมใหม่"
              className="comic-button w-8 h-8 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] flex items-center justify-center text-[#2B2A33] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CLEAN QUESTION CARD & RESPONSIVE 2x2 / VERTICAL CRAYON BUTTONS */}
        {gameState.phase !== 'gameover' && (
          <div className="w-full max-w-3xl mx-auto comic-border bg-[#FFFBEB] rounded-2xl px-3.5 py-2.5 sm:px-5 sm:py-3 pointer-events-auto">
            {/* Compact Header: Question Number + Active Team Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 text-xs font-[family-name:var(--font-prompt)] font-bold text-[#2B2A33]">
                <span className="bg-[#F2A516] px-2.5 py-0.5 rounded-lg border-2 border-[#2B2A33]">
                  ข้อที่ {gameState.roundNumber}
                </span>
                <span className="text-[#574133] truncate max-w-[160px] sm:max-w-xs">
                  {currentPack.title}
                </span>
              </div>

              {/* 1-Click Team Switcher for Projector / Smartboard Mode */}
              <div
                role="group"
                aria-label="เลือกทีมที่จะกดตอบ"
                className="flex items-center gap-1 bg-[#FEF3C7] p-1 rounded-xl border-2 border-[#2B2A33]"
              >
                <span className="text-[11px] font-[family-name:var(--font-prompt)] font-bold text-[#574133] px-1">
                  ทีมที่ตอบ:
                </span>
                <button
                  type="button"
                  onClick={() => onSetActiveTeam('red')}
                  aria-pressed={gameState.activeTeamTurn === 'red'}
                  className={`px-2.5 py-0.5 rounded-lg text-xs font-[family-name:var(--font-prompt)] font-bold transition-colors cursor-pointer truncate max-w-[110px] ${
                    gameState.activeTeamTurn === 'red'
                      ? 'bg-[#D93348] text-white border border-[#2B2A33]'
                      : 'text-[#991B1B] hover:bg-[#FEE2E2]'
                  }`}
                >
                  🔴 {gameState.redTeam.name}
                </button>
                <button
                  type="button"
                  onClick={() => onSetActiveTeam('blue')}
                  aria-pressed={gameState.activeTeamTurn === 'blue'}
                  className={`px-2.5 py-0.5 rounded-lg text-xs font-[family-name:var(--font-prompt)] font-bold transition-colors cursor-pointer truncate max-w-[110px] ${
                    gameState.activeTeamTurn === 'blue'
                      ? 'bg-[#1B6FE0] text-white border border-[#2B2A33]'
                      : 'text-[#1E40AF] hover:bg-[#DBEAFE]'
                  }`}
                >
                  🔵 {gameState.blueTeam.name}
                </button>
              </div>
            </div>

            {/* Question Text (Zero overflow with line-clamp-2) */}
            <h2
              data-testid="quiz-question-text"
              className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-lg text-[#2B2A33] text-center line-clamp-2 py-0.5"
            >
              {currentQuestion.question}
            </h2>

            {/* Responsive Answer Grid:
                - Mobile (< 640px): Vertical stack (grid-cols-1)
                - iPad / Tablet & Desktop (>= 640px): 2x2 Grid (sm:grid-cols-2) */}
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
              {currentQuestion.choices.map((choiceText, idx) => {
                const crayon = CRAYON_STYLES[idx];
                return (
                  <button
                    key={crayon.label}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onAnswer(gameState.activeTeamTurn, idx);
                    }}
                    className={`comic-button min-h-[48px] sm:min-h-[56px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-left cursor-pointer ${crayon.bg}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border-2 border-[#2B2A33] font-mono font-extrabold text-sm sm:text-base flex items-center justify-center shrink-0 ${crayon.badgeBg}`}
                    >
                      {crayon.label}
                    </span>
                    <span className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base truncate flex-1">
                      {choiceText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div />
    </div>
  );
};
