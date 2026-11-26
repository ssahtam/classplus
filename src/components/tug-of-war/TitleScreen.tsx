import React from 'react';
import {
  PlayMode,
  QuestionPack,
  DEFAULT_RED_TEAM_NAME,
  DEFAULT_BLUE_TEAM_NAME
} from '@/lib/tug-of-war/rules';
import {
  BookOpen,
  HelpCircle,
  Monitor,
  Play,
  QrCode,
  Smartphone,
  Users,
  Zap,
  Volume2,
  VolumeX
} from 'lucide-react';

interface TitleScreenProps {
  packs: QuestionPack[];
  selectedPackId: string;
  onSelectPack: (packId: string) => void;
  playMode: PlayMode;
  onSelectPlayMode: (mode: PlayMode) => void;
  roomPin: string;
  playerCount: number;
  redTeamName: string;
  blueTeamName: string;
  onChangeRedTeamName: (name: string) => void;
  onChangeBlueTeamName: (name: string) => void;
  onStartGame: () => void;
  onOpenQuestionBank: () => void;
  onOpenQuickQuiz?: () => void;
  onOpenTeamLobby: () => void;
  onOpenHowToPlay: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  packs,
  selectedPackId,
  onSelectPack,
  playMode,
  onSelectPlayMode,
  roomPin,
  playerCount,
  redTeamName,
  blueTeamName,
  onChangeRedTeamName,
  onChangeBlueTeamName,
  onStartGame,
  onOpenQuestionBank,
  onOpenQuickQuiz,
  onOpenTeamLobby,
  onOpenHowToPlay,
  muted,
  onToggleMute
}) => {
  const displayRedName = redTeamName.trim() || DEFAULT_RED_TEAM_NAME;
  const displayBlueName = blueTeamName.trim() || DEFAULT_BLUE_TEAM_NAME;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-start px-3 sm:px-6 pt-3 pb-4">
      {/* Clean Top Bar: Game Mode Switcher + Quick Tools */}
      <div className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        {/* Game Mode Switcher */}
        <div
          role="group"
          aria-label="เลือกโหมดการเล่น"
          className="comic-border-sm bg-[#FFFBEB] p-1 rounded-xl flex items-center gap-1"
        >
          <button
            type="button"
            onClick={() => onSelectPlayMode('projector')}
            aria-pressed={playMode === 'projector'}
            className={`px-3 py-1.5 rounded-lg font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              playMode === 'projector'
                ? 'bg-[#F2A516] text-[#2B2A33] border-2 border-[#2B2A33]'
                : 'text-[#574133] hover:bg-[#FEF3C7]'
            }`}
          >
            <Monitor className="w-4 h-4 shrink-0" />
            <span>โหมดจอโปรเจกเตอร์</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPlayMode('device');
              onOpenTeamLobby();
            }}
            aria-pressed={playMode === 'device'}
            className={`px-3 py-1.5 rounded-lg font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              playMode === 'device'
                ? 'bg-[#1B6FE0] text-white border-2 border-[#2B2A33]'
                : 'text-[#574133] hover:bg-[#FEF3C7]'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>โหมดเชื่อมต่ออุปกรณ์</span>
          </button>
        </div>

        {/* Right Action Buttons: จัดทีม, คลังคำถาม, วิธีเล่น, เสียง */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenTeamLobby}
            className="comic-button px-3 py-1.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>จัดทีม ({playerCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuestionBank}
            aria-label="คลังคำถาม"
            className="comic-button px-3 py-1.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FFE7A3] font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>คลังคำถาม</span>
          </button>

          {onOpenQuickQuiz && (
            <button
              type="button"
              onClick={onOpenQuickQuiz}
              className="comic-button px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 font-[family-name:var(--font-prompt)] font-black text-xs sm:text-sm text-amber-950 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm active:scale-95"
              title="สร้างโจทย์ควิซด่วนด้วย AI ใน 5 วินาที"
            >
              <Zap className="w-4 h-4 fill-amber-950 text-amber-950 shrink-0" />
              <span>⚡ AI 5 วิ</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="comic-button px-3 py-1.5 rounded-xl bg-[#FFE7A3] hover:bg-[#FFD45A] font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>❓ วิธีเล่น</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'เปิดเสียง (Unmute)' : 'ปิดเสียง (Mute)'}
            className="comic-button w-9 h-9 rounded-xl bg-[#FFFBEB] flex items-center justify-center text-[#2B2A33] hover:bg-[#FFE7A3] cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Center Clean Title & Controls */}
      <div className="mx-auto w-full max-w-3xl flex flex-col items-center text-center mt-1 pointer-events-auto">
        {/* Bespoke Inline SVG Title Lockup */}
        <svg
          viewBox="0 0 780 140"
          className="w-full max-w-[560px] h-auto drop-shadow-[4px_4px_0px_#261A13] select-none"
          role="img"
          aria-label="Class+ ชักเย่อตอบคำถาม 2 ทีม"
        >
          <path
            d="M 45 18 Q 390 4 735 18 L 755 82 Q 390 98 25 82 Z"
            fill="#FACC15"
            stroke="#261A13"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M 15 28 L 48 18 L 40 82 L 10 70 Z"
            fill="#EF4444"
            stroke="#261A13"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M 765 28 L 732 18 L 740 82 L 770 70 Z"
            fill="#2563EB"
            stroke="#261A13"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <rect
            x="85"
            y="80"
            width="610"
            height="44"
            rx="14"
            fill="#FFFBEB"
            stroke="#261A13"
            strokeWidth="4.5"
          />
          <text
            x="390"
            y="60"
            textAnchor="middle"
            fill="#261A13"
            fontFamily="'Mali', 'Plus Jakarta Sans', sans-serif"
            fontWeight="800"
            fontSize="35"
            letterSpacing="1"
          >
            CLASS+ TUG-OF-WAR
          </text>
          <text
            x="390"
            y="109"
            textAnchor="middle"
            fill="#DC2626"
            fontFamily="'Mali', sans-serif"
            fontWeight="700"
            fontSize="20"
          >
            {`ศึกชักเย่อตอบคำถาม · ${displayRedName} VS ${displayBlueName}`}
          </text>
        </svg>

        {/* Clean 2-Column Team Name Inputs */}
        <div className="mt-1.5 grid grid-cols-2 gap-2.5 w-full max-w-lg">
          <div className="comic-border-sm bg-[#FEE2E2] px-2.5 py-1.5 rounded-xl flex items-center gap-2">
            <label
              htmlFor="red-team-name-input"
              className="font-[family-name:var(--font-prompt)] font-bold text-xs text-[#991B1B] shrink-0"
            >
              🔴 ชื่อทีม:
            </label>
            <input
              id="red-team-name-input"
              type="text"
              maxLength={16}
              value={redTeamName}
              onChange={(e) => onChangeRedTeamName(e.target.value)}
              placeholder={DEFAULT_RED_TEAM_NAME}
              className="w-full min-w-0 px-2 py-1 rounded-lg border-2 border-[#2B2A33] bg-white font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] focus:outline-none"
            />
          </div>

          <div className="comic-border-sm bg-[#DBEAFE] px-2.5 py-1.5 rounded-xl flex items-center gap-2">
            <label
              htmlFor="blue-team-name-input"
              className="font-[family-name:var(--font-prompt)] font-bold text-xs text-[#1E40AF] shrink-0"
            >
              🔵 ชื่อทีม:
            </label>
            <input
              id="blue-team-name-input"
              type="text"
              maxLength={16}
              value={blueTeamName}
              onChange={(e) => onChangeBlueTeamName(e.target.value)}
              placeholder={DEFAULT_BLUE_TEAM_NAME}
              className="w-full min-w-0 px-2 py-1 rounded-lg border-2 border-[#2B2A33] bg-white font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] focus:outline-none"
            />
          </div>
        </div>

        {/* Pack Selector Header with Quick Question Bank CTA */}
        <div className="mt-2.5 flex items-center justify-between w-full max-w-4xl px-1">
          <span className="text-xs font-bold text-[#574133] font-[family-name:var(--font-prompt)] flex items-center gap-1">
            <span>📚 หมวดคำถาม ({packs.length} ชุด):</span>
          </span>
          <button
            type="button"
            onClick={onOpenQuestionBank}
            className="comic-button px-3 py-1 rounded-xl bg-[#FFE600] hover:bg-[#FFD700] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-xs flex items-center gap-1 cursor-pointer shadow-xs"
            title="เปิดคลังคำถามเพื่อเพิ่มโจทย์ใหม่ ลบข้อเก่า หรือแก้ไขคำถาม"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>📖 จัดการคลังคำถาม (เพิ่ม/ลบโจทย์)</span>
          </button>
        </div>

        {/* Clean 4-Pack Selector (Title Only - Zero Text Overflow) */}
        <div
          role="radiogroup"
          aria-label="เลือกหมวดหมู่คำถาม (Question Pack)"
          className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-4xl"
        >
          {packs.map((pack) => {
            const isSelected = pack.id === selectedPackId;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => onSelectPack(pack.id)}
                aria-pressed={isSelected}
                className={`comic-button px-3 py-2 rounded-xl flex items-center justify-between gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-[#F2A516] text-[#2B2A33] -translate-y-0.5'
                    : 'bg-[#FFFBEB] text-[#2B2A33] hover:bg-[#FEF9C3]'
                }`}
              >
                <span className="font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm truncate">
                  {pack.title}
                </span>
                <span className="text-[11px] font-[family-name:var(--font-prompt)] font-bold tabular-nums shrink-0 bg-white px-1.5 py-0.5 rounded border border-[#2B2A33]">
                  {pack.questions.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary CTA Row */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartGame();
            }}
            className="comic-button px-8 py-2.5 rounded-2xl bg-[#D93348] hover:bg-[#D93348] text-white font-[family-name:var(--font-prompt)] font-bold text-base sm:text-xl flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current shrink-0" />
            <span>เริ่มเกมเลย!</span>
          </button>

          <button
            type="button"
            onClick={onOpenTeamLobby}
            className="comic-button px-5 py-2.5 rounded-2xl bg-[#1B6FE0] hover:bg-[#1B6FE0] text-white font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <QrCode className="w-5 h-5 shrink-0" />
            <span>PIN: {roomPin} (สแกนเข้าทีม / {playerCount} คน)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
