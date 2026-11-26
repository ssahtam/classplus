import React from 'react';
import { TugGameState } from '@/lib/tug-of-war/rules';
import { Trophy, Play, RotateCcw, Home, BookOpen } from 'lucide-react';

interface StatusModalProps {
  gameState: TugGameState;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onOpenQuestionBank: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  gameState,
  onResume,
  onRestart,
  onBackToTitle,
  onOpenQuestionBank
}) => {
  if (gameState.phase !== 'paused' && gameState.phase !== 'gameover') {
    return null;
  }

  const isVictory = gameState.phase === 'gameover';
  const winningTeam =
    gameState.winner === 'red' ? gameState.redTeam : gameState.blueTeam;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      className={`fixed inset-0 z-40 flex justify-center p-4 pointer-events-auto ${
        isVictory ? 'items-start pt-20 bg-transparent' : 'items-center bg-black/40'
      }`}
    >
      <div className="comic-border w-full max-w-lg bg-[#FFFBEB] rounded-2xl p-5 text-center space-y-4">
        {isVictory ? (
          <>
            <div
              className={`mx-auto w-16 h-16 rounded-2xl comic-border-sm flex items-center justify-center ${
                gameState.winner === 'red' ? 'bg-[#D93348] text-[#F2A516]' : 'bg-[#1B6FE0] text-[#F2A516]'
              }`}
            >
              <Trophy className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
                VICTORY DANCE! · ศึกชักเย่อ Class+
              </p>
              <h2
                id="status-modal-title"
                className="font-[family-name:var(--font-prompt)] font-bold text-2xl sm:text-3xl text-[#2B2A33]"
              >
                {winningTeam.name} ชนะเลิศ!!
              </h2>
              <p className="text-sm font-medium text-[#574133]">
                ดึงธงเหลืองเข้าเส้นชัย พร้อมโชว์ท่าเต้นฉลองชัยชนะสุดฮา!
              </p>
            </div>

            {/* 3 Tabular-Nums Mastery Stat Tiles */}
            <div className="grid grid-cols-3 gap-3">
              <div className="comic-border-sm bg-white p-3 rounded-xl">
                <p className="text-[11px] font-bold text-[#6B7280] uppercase">คะแนนผู้ชนะ</p>
                <p className="font-mono font-bold text-xl text-[#2B2A33] tabular-nums mt-0.5">
                  {Math.round(winningTeam.score)}
                </p>
              </div>
              <div className="comic-border-sm bg-white p-3 rounded-xl">
                <p className="text-[11px] font-bold text-[#6B7280] uppercase">ตอบถูก (แดง - ฟ้า)</p>
                <p className="font-mono font-bold text-xl text-[#2B2A33] tabular-nums mt-0.5">
                  {gameState.redTeam.correctCount} - {gameState.blueTeam.correctCount}
                </p>
              </div>
              <div className="comic-border-sm bg-white p-3 rounded-xl">
                <p className="text-[11px] font-bold text-[#6B7280] uppercase">คอมโบสูงสุด</p>
                <p className="font-mono font-bold text-xl text-[#2B2A33] tabular-nums mt-0.5">
                  {Math.max(gameState.redTeam.maxStreak, gameState.blueTeam.maxStreak)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="comic-button px-6 py-3 rounded-xl bg-[#D93348] hover:bg-[#D93348] text-white font-[family-name:var(--font-prompt)] font-bold text-base flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                <span>เล่นอีกครั้ง (Play Again)</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBackToTitle();
                }}
                className="comic-button px-5 py-3 rounded-xl bg-white hover:bg-[#FFE7A3] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-base flex items-center gap-2 cursor-pointer"
              >
                <Home className="w-5 h-5" />
                <span>หน้าแรก (Title)</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
                GAME PAUSED · พักการแข่งขันชั่วคราว
              </p>
              <h2
                id="status-modal-title"
                className="font-[family-name:var(--font-prompt)] font-bold text-2xl sm:text-3xl text-[#2B2A33]"
              >
                พักเบรกดื่มนม
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="comic-border-sm bg-[#FEE2E2] p-3 rounded-xl">
                <p className="text-xs font-bold text-[#991B1B]">{gameState.redTeam.name}</p>
                <p className="font-mono font-bold text-xl text-[#2B2A33] tabular-nums mt-0.5">
                  {Math.round(gameState.redTeam.score)} คะแนน
                </p>
              </div>
              <div className="comic-border-sm bg-[#DBEAFE] p-3 rounded-xl">
                <p className="text-xs font-bold text-[#1E40AF]">{gameState.blueTeam.name}</p>
                <p className="font-mono font-bold text-xl text-[#2B2A33] tabular-nums mt-0.5">
                  {Math.round(gameState.blueTeam.score)} คะแนน
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="comic-button w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#168A4A] hover:bg-[#059669] text-white font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>เล่นต่อ (Resume)</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenQuestionBank();
                }}
                className="comic-button w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#FFE7A3] hover:bg-[#FFD45A] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" />
                <span>คลังคำถาม</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="comic-button w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>เริ่มใหม่</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBackToTitle();
                }}
                className="comic-button w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Home className="w-4 h-4" />
                <span>หน้าแรก</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
