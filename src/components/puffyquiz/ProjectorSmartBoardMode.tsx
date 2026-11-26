'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Volume2,
  VolumeX,
  Eye,
  BarChart3,
  ArrowRight,
  RotateCcw,
  Users,
  Zap,
  Trophy,
  Play,
  Pause,
  CheckCircle2,
  XCircle,
  Sparkles,
  Home,
  ZoomIn,
  X,
} from 'lucide-react';
import { QuizSet } from '@/lib/puffyquiz/quizSets';
import { COLOR_CONFIGS, GeometricShapeIcon, ChubbyCartoonAvatar } from './ChubbyMascot';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';

interface ProjectorSmartBoardModeProps {
  quizSet: QuizSet;
  initialSubMode?: 'CLASS_HANDS' | 'SMARTBOARD_DUEL';
  onExit: () => void;
}

interface DuelAnswer {
  choiceIndex: number;
  reactionMs: number;
  points: number;
  isCorrect: boolean;
}

export const ProjectorSmartBoardMode: React.FC<ProjectorSmartBoardModeProps> = ({
  quizSet,
  initialSubMode = 'SMARTBOARD_DUEL',
  onExit,
}) => {
  const [subMode, setSubMode] = useState<'CLASS_HANDS' | 'SMARTBOARD_DUEL'>(initialSubMode);
  const [qIndex, setQIndex] = useState<number>(0);
  const [phase, setPhase] = useState<'QUESTION' | 'REVEAL' | 'PODIUM'>('QUESTION');
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const currentQuestion = quizSet.questions[qIndex] || quizSet.questions[0];

  // Timer state
  const [timeLeft, setTimeLeft] = useState<number>(currentQuestion.timeLimitSec);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const questionStartRef = useRef<number>(Date.now());
  const timeLeftRef = useRef<number>(currentQuestion.timeLimitSec);

  // Sub-mode A: Class Hand-Raise Vote Tallies [Red, Blue, Yellow, Green]
  const [classVotes, setClassVotes] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const [selectedClassChoice, setSelectedClassChoice] = useState<number | null>(null);
  const [classTotalScore, setClassTotalScore] = useState<number>(0);
  const [classStreak, setClassStreak] = useState<number>(0);

  // Sub-mode B: Smart Board 2-Player Speed Duel State
  const [teamLeftName, setTeamLeftName] = useState<string>('ทีมแก้มป่องแดง (ฝั่งซ้าย)');
  const [teamRightName, setTeamRightName] = useState<string>('ทีมพุงกลมฟ้า (ฝั่งขวา)');
  const [leftScore, setLeftScore] = useState<number>(0);
  const [rightScore, setRightScore] = useState<number>(0);
  const [leftStreak, setLeftStreak] = useState<number>(0);
  const [rightStreak, setRightStreak] = useState<number>(0);
  const [leftAnswer, setLeftAnswer] = useState<DuelAnswer | null>(null);
  const [rightAnswer, setRightAnswer] = useState<DuelAnswer | null>(null);
  const [firstBuzzSide, setFirstBuzzSide] = useState<'LEFT' | 'RIGHT' | null>(null);

  const [isMuted, setIsMuted] = useState<boolean>(soundEngine.getMuted());

  const triggerConfetti = useCallback(() => {
    confetti({
      particleCount: 70,
      spread: 75,
      origin: { y: 0.6 },
    });
  }, []);

  // Reset question state when qIndex changes
  const startQuestion = useCallback(
    (index: number) => {
      const q = quizSet.questions[index];
      if (!q) return;
      setQIndex(index);
      setPhase('QUESTION');
      setTimeLeft(q.timeLimitSec);
      timeLeftRef.current = q.timeLimitSec;
      setTimerPaused(false);
      questionStartRef.current = Date.now();
      setClassVotes([0, 0, 0, 0]);
      setSelectedClassChoice(null);
      setLeftAnswer(null);
      setRightAnswer(null);
      setFirstBuzzSide(null);
      setZoomedImage(null);

      soundEngine.startCountdownMusic(() => timeLeftRef.current / Math.max(1, q.timeLimitSec));
    },
    [quizSet.questions]
  );

  useEffect(() => {
    startQuestion(0);
    return () => {
      soundEngine.stopBgm();
    };
  }, [startQuestion]);

  // Reveal Answer Handler
  const handleRevealAnswer = useCallback(
    (autoFromDuel?: { left?: DuelAnswer | null; right?: DuelAnswer | null }) => {
      if (phase === 'REVEAL') return;
      soundEngine.stopBgm();
      setPhase('REVEAL');

      const lAns = autoFromDuel?.left !== undefined ? autoFromDuel.left : leftAnswer;
      const rAns = autoFromDuel?.right !== undefined ? autoFromDuel.right : rightAnswer;

      if (subMode === 'CLASS_HANDS') {
        const sum = classVotes.reduce((a, b) => a + b, 0);
        if (selectedClassChoice !== null) {
          if (selectedClassChoice === currentQuestion.correctIndex) {
            soundEngine.playCorrect();
            triggerConfetti();
            setClassStreak((s) => s + 1);
            setClassTotalScore((sc) => sc + 1000 + classStreak * 100);
          } else {
            soundEngine.playWrong();
            setClassStreak(0);
          }
        } else if (sum > 0) {
          const correctVotes = classVotes[currentQuestion.correctIndex];
          if (correctVotes > 0) {
            soundEngine.playCorrect();
            triggerConfetti();
            setClassTotalScore((sc) => sc + correctVotes * 250);
          } else {
            soundEngine.playWrong();
          }
        } else {
          soundEngine.playCorrect();
          triggerConfetti();
        }
      } else {
        const anyCorrect = (lAns && lAns.isCorrect) || (rAns && rAns.isCorrect);
        if (anyCorrect) {
          soundEngine.playCorrect();
          triggerConfetti();
        } else {
          soundEngine.playWrong();
        }
      }
    },
    [
      phase,
      leftAnswer,
      rightAnswer,
      subMode,
      classVotes,
      selectedClassChoice,
      currentQuestion.correctIndex,
      classStreak,
      triggerConfetti,
    ]
  );

  // Countdown tick effect
  useEffect(() => {
    if (phase !== 'QUESTION' || timerPaused) return;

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
  }, [phase, timerPaused, handleRevealAnswer]);

  // Handle Smart Board Duel Player Press (Left or Right student representative)
  const handleDuelPress = useCallback(
    (side: 'LEFT' | 'RIGHT', choiceIndex: number) => {
      if (phase !== 'QUESTION') return;
      if (side === 'LEFT' && leftAnswer !== null) return;
      if (side === 'RIGHT' && rightAnswer !== null) return;

      const elapsedMs = Math.max(120, Date.now() - questionStartRef.current);
      const maxMs = currentQuestion.timeLimitSec * 1000;
      const isCorrect = choiceIndex === currentQuestion.correctIndex;

      const speedRatio = Math.max(0, Math.min(1, 1 - elapsedMs / (maxMs * 1.15)));
      const basePoints = isCorrect ? Math.round(500 + 500 * speedRatio) : 0;

      soundEngine.playBuzzer(side);

      if (!firstBuzzSide) {
        setFirstBuzzSide(side);
      }

      setClassVotes((prev) => {
        const next: [number, number, number, number] = [...prev] as [
          number,
          number,
          number,
          number,
        ];
        next[choiceIndex] += 1;
        return next;
      });

      if (side === 'LEFT') {
        const newStreak = isCorrect ? leftStreak + 1 : 0;
        const comboBonus = isCorrect ? Math.min(400, (newStreak - 1) * 100) : 0;
        const speedFirstBonus = isCorrect && !firstBuzzSide ? 150 : 0;
        const totalPts = basePoints + comboBonus + speedFirstBonus;

        const ansObj: DuelAnswer = {
          choiceIndex,
          reactionMs: elapsedMs,
          points: totalPts,
          isCorrect,
        };
        setLeftAnswer(ansObj);
        setLeftStreak(newStreak);
        if (totalPts > 0) setLeftScore((s) => s + totalPts);

        if (rightAnswer !== null) {
          window.setTimeout(() => {
            handleRevealAnswer({ left: ansObj, right: rightAnswer });
          }, 450);
        }
      } else {
        const newStreak = isCorrect ? rightStreak + 1 : 0;
        const comboBonus = isCorrect ? Math.min(400, (newStreak - 1) * 100) : 0;
        const speedFirstBonus = isCorrect && !firstBuzzSide ? 150 : 0;
        const totalPts = basePoints + comboBonus + speedFirstBonus;

        const ansObj: DuelAnswer = {
          choiceIndex,
          reactionMs: elapsedMs,
          points: totalPts,
          isCorrect,
        };
        setRightAnswer(ansObj);
        setRightStreak(newStreak);
        if (totalPts > 0) setRightScore((s) => s + totalPts);

        if (leftAnswer !== null) {
          window.setTimeout(() => {
            handleRevealAnswer({ left: leftAnswer, right: ansObj });
          }, 450);
        }
      }
    },
    [
      phase,
      leftAnswer,
      rightAnswer,
      currentQuestion.timeLimitSec,
      currentQuestion.correctIndex,
      firstBuzzSide,
      leftStreak,
      rightStreak,
      handleRevealAnswer,
    ]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toUpperCase();

      if (subMode === 'SMARTBOARD_DUEL' && phase === 'QUESTION') {
        const leftIdx = COLOR_CONFIGS.findIndex((c) => c.shortcutLeft === key);
        if (leftIdx !== -1) {
          e.preventDefault();
          handleDuelPress('LEFT', leftIdx);
          return;
        }
        const rightIdx = COLOR_CONFIGS.findIndex((c) => c.shortcutRight === key);
        if (rightIdx !== -1) {
          e.preventDefault();
          handleDuelPress('RIGHT', rightIdx);
          return;
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'QUESTION') {
          handleRevealAnswer();
        } else if (phase === 'REVEAL') {
          if (qIndex + 1 < quizSet.questions.length) {
            startQuestion(qIndex + 1);
          } else {
            setPhase('PODIUM');
            soundEngine.startPodiumMusic();
            triggerConfetti();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    subMode,
    phase,
    handleDuelPress,
    handleRevealAnswer,
    qIndex,
    quizSet.questions.length,
    startQuestion,
    triggerConfetti,
  ]);

  const handleClassVoteClick = (choiceIdx: number) => {
    soundEngine.playPop(choiceIdx);
    setSelectedClassChoice(choiceIdx);
    setClassVotes((prev) => {
      const next: [number, number, number, number] = [...prev] as [number, number, number, number];
      next[choiceIdx] += 1;
      return next;
    });
  };

  const handleNextOrPodium = () => {
    soundEngine.playPop(1);
    if (qIndex + 1 < quizSet.questions.length) {
      startQuestion(qIndex + 1);
    } else {
      setPhase('PODIUM');
      soundEngine.startPodiumMusic();
      triggerConfetti();
    }
  };

  const handleRestartQuiz = () => {
    setLeftScore(0);
    setRightScore(0);
    setLeftStreak(0);
    setRightStreak(0);
    setClassTotalScore(0);
    setClassStreak(0);
    startQuestion(0);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const totalVotesCast = classVotes.reduce((a, b) => a + b, 0);

  // PODIUM SCREEN (End of Quiz)
  if (phase === 'PODIUM') {
    const leftWins = leftScore >= rightScore;
    return (
      <div className="min-h-screen bg-gag-arena-dark text-white p-4 md:p-8 flex flex-col justify-between">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
          <button
            onClick={() => {
              soundEngine.stopBgm();
              onExit();
            }}
            className="gag-btn-neutral bg-white text-[#2B2A33] px-4 py-2.5 rounded-xl font-extrabold text-sm flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" />
            กลับหน้าหลัก
          </button>

          <div className="text-center">
            <h1 className="text-2xl md:text-4xl font-black font-gag text-[#FFD45A]">
              โพเดียมฉลองแชมป์หน้าห้องเรียน!
            </h1>
            <p className="text-xs md:text-sm text-indigo-200">
              {quizSet.title} · จบครบ {quizSet.questions.length} ข้อ
            </p>
          </div>

          <button
            onClick={toggleMute}
            className="gag-btn-neutral bg-[#FFD45A] text-[#2B2A33] px-4 py-2.5 rounded-xl font-extrabold text-sm flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {isMuted ? 'ปิดเสียง' : 'เพลงฉลอง'}
          </button>
        </div>

        <div className="max-w-4xl w-full mx-auto my-8">
          {subMode === 'SMARTBOARD_DUEL' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
              <div className="gag-card bg-[#FFD45A] text-[#2B2A33] p-6 md:p-8 text-center relative">
                <div className="inline-flex items-center gap-2 bg-[#2B2A33] text-[#FFD45A] px-4 py-1 rounded-xl font-black text-sm mb-3">
                  <Trophy className="w-4 h-4" />
                  แชมป์สายฟ้าฟาด อันดับ 1
                </div>
                <div className="flex justify-center my-2">
                  <ChubbyCartoonAvatar
                    avatarId={leftWins ? 0 : 2}
                    size={120}
                    mood="WINNER"
                    className="animate-mascot-bop"
                  />
                </div>
                <h2 className="text-2xl md:text-3xl font-black font-gag">
                  {leftWins ? teamLeftName : teamRightName}
                </h2>
                <div className="text-4xl md:text-5xl font-black font-mono tabular-nums mt-2 text-[#A3202F]">
                  {(leftWins ? leftScore : rightScore).toLocaleString()} แต้ม
                </div>
              </div>

              <div className="gag-card bg-white text-[#2B2A33] p-6 text-center">
                <div className="inline-flex items-center gap-2 bg-zinc-200 text-zinc-800 px-3 py-1 rounded-xl font-bold text-xs mb-3">
                  รองแชมป์จอมอึด อันดับ 2
                </div>
                <div className="flex justify-center my-2">
                  <ChubbyCartoonAvatar avatarId={leftWins ? 2 : 0} size={96} mood="NORMAL" />
                </div>
                <h2 className="text-xl md:text-2xl font-black font-gag">
                  {leftWins ? teamRightName : teamLeftName}
                </h2>
                <div className="text-3xl font-black font-mono tabular-nums mt-2 text-[#1B6FE0]">
                  {(leftWins ? rightScore : leftScore).toLocaleString()} แต้ม
                </div>
              </div>
            </div>
          ) : (
            <div className="gag-card bg-[#FFD45A] text-[#2B2A33] p-8 text-center">
              <div className="flex justify-center mb-3">
                <ChubbyCartoonAvatar
                  avatarId={0}
                  size={125}
                  mood="WINNER"
                  className="animate-mascot-bop"
                />
              </div>
              <h2 className="text-3xl font-black font-gag mb-2">ยอดเยี่ยมมากทุกคนในห้องเรียน!</h2>
              <p className="text-base font-bold text-zinc-800 mb-4">
                คะแนนรวมพลังยกมือตอบทั้งห้องเรียน
              </p>
              <div className="text-5xl font-black font-mono tabular-nums text-[#A3202F]">
                {classTotalScore.toLocaleString()} แต้ม
              </div>
            </div>
          )}
        </div>

        <div className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={handleRestartQuiz}
            className="gag-btn-neutral bg-[#168A4A] text-white px-7 py-3.5 rounded-2xl font-black text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-5 h-5" />
            เล่นซ้ำอีกรอบ
          </button>
          <button
            onClick={() => soundEngine.playApplause()}
            className="gag-btn-neutral bg-[#D93348] text-white px-6 py-3.5 rounded-2xl font-black text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-5 h-5" />
            กดเสียงปรบมือฉลอง!
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gag-halftone flex flex-col justify-between p-3 md:p-5">
      {/* Top Control Strip */}
      <div className="max-w-[1400px] w-full mx-auto gag-card px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-3 mb-4">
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
          <div className="hidden sm:block">
            <div className="text-xs font-bold text-zinc-500">
              โหมดจอโปรเจกเตอร์ / Smart Board · ข้อที่ {qIndex + 1}/{quizSet.questions.length}
            </div>
            <div className="text-base font-black font-gag text-[#2B2A33] truncate max-w-[260px] md:max-w-[380px]">
              {quizSet.title}
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-zinc-100 rounded-xl border-2 border-[#2B2A33]">
          <button
            onClick={() => {
              soundEngine.playPop(0);
              setSubMode('SMARTBOARD_DUEL');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              subMode === 'SMARTBOARD_DUEL'
                ? 'bg-[#D93348] text-white border-2 border-[#2B2A33]'
                : 'text-zinc-700 hover:text-black'
            }`}
          >
            <Zap className="w-4 h-4" />
            แข่งกดไว 2 ฝั่ง
          </button>
          <button
            onClick={() => {
              soundEngine.playPop(2);
              setSubMode('CLASS_HANDS');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              subMode === 'CLASS_HANDS'
                ? 'bg-[#1B6FE0] text-white border-2 border-[#2B2A33]'
                : 'text-zinc-700 hover:text-black'
            }`}
          >
            <Users className="w-4 h-4" />
            ยกมือตอบทั้งห้อง
          </button>
        </div>

        {/* Teacher Sound Effects & Timer Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => soundEngine.playDrumroll()}
            className="gag-btn-neutral bg-[#FFD45A] text-[#2B2A33] px-3 py-2 rounded-xl font-extrabold text-xs whitespace-nowrap shrink-0"
            title="เสียงรัวกลองลุ้นคำตอบ"
          >
            🥁 รัวกลอง
          </button>
          <button
            onClick={() => soundEngine.playGagBoing()}
            className="gag-btn-neutral bg-amber-100 text-[#2B2A33] px-3 py-2 rounded-xl font-extrabold text-xs whitespace-nowrap shrink-0"
            title="เสียงตลกแก๊กการ์ตูน"
          >
            🤪 เสียงแก๊ก
          </button>
          <button
            onClick={() => setTimerPaused((p) => !p)}
            className="gag-btn-neutral bg-white text-[#2B2A33] px-3 py-2 rounded-xl font-extrabold text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            {timerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {timerPaused ? 'เดินเวลา' : 'หยุดเวลา'}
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

      {/* Center Question & Arena Stage */}
      <div className="max-w-[1400px] w-full mx-auto flex-1 flex flex-col justify-between gap-4">
        {/* Question Banner with Timer, Optional Question Image, and Teacher Reveal CTA */}
        <div className="gag-card bg-white p-5 md:p-6 relative">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Countdown Bubble */}
            <div className="flex items-center gap-3 shrink-0">
              <div
                className={`w-16 h-16 md:w-20 md:h-20 rounded-2xl border-4 border-[#2B2A33] flex flex-col items-center justify-center font-mono tabular-nums shadow-[0_4px_0_#2B2A33] ${
                  timeLeft <= 5 && phase === 'QUESTION'
                    ? 'bg-[#D93348] text-white animate-bounce'
                    : 'bg-[#FFD45A] text-[#2B2A33]'
                }`}
              >
                <span className="text-2xl md:text-3xl font-black leading-none">{timeLeft}</span>
                <span className="text-[10px] font-bold">วินาที</span>
              </div>
              <ChubbyCartoonAvatar
                avatarId={qIndex % 8}
                size={64}
                mood={phase === 'REVEAL' ? 'WINNER' : timeLeft <= 5 ? 'SHOCKED' : 'DUEL'}
                className="animate-mascot-bop hidden sm:block"
              />
            </div>

            {/* Question Text + Optional Question Image */}
            <div className="flex-1 flex flex-col md:flex-row items-center justify-center gap-4 px-2">
              {currentQuestion.questionImage && (
                <button
                  type="button"
                  onClick={() => setZoomedImage(currentQuestion.questionImage || null)}
                  className="group relative rounded-2xl border-4 border-[#2B2A33] bg-[#FAF7F2] p-1.5 shadow-[0_4px_0_#2B2A33] shrink-0 hover:scale-105 transition-transform"
                  title="คลิกเพื่อขยายรูปภาพเต็มจอ"
                >
                  <img
                    src={currentQuestion.questionImage}
                    alt={currentQuestion.question}
                    referrerPolicy="no-referrer"
                    className="h-24 md:h-32 w-auto max-w-[220px] object-contain rounded-xl"
                  />
                  <span className="absolute bottom-1 right-1 bg-black/75 text-white p-1 rounded-lg opacity-80 group-hover:opacity-100">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>
              )}

              <div className="text-center md:text-left">
                <div className="text-xs font-extrabold text-zinc-500 mb-1">
                  ข้อที่ {qIndex + 1} / {quizSet.questions.length}
                </div>
                <h2 className="text-2xl md:text-4xl font-black font-gag text-[#2B2A33] leading-snug text-balance">
                  {currentQuestion.question}
                </h2>
              </div>
            </div>

            {/* Teacher Primary Action */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 shrink-0">
              {phase === 'QUESTION' ? (
                <button
                  onClick={() => handleRevealAnswer()}
                  className="gag-btn-neutral bg-[#168A4A] text-white px-5 py-3.5 rounded-2xl font-black text-base md:text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-5 h-5" />
                  เฉลยคำตอบ
                </button>
              ) : (
                <button
                  onClick={handleNextOrPodium}
                  className="gag-btn-neutral bg-[#1B6FE0] text-white px-6 py-3.5 rounded-2xl font-black text-base md:text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>
                    {qIndex + 1 < quizSet.questions.length ? 'ข้อถัดไป' : 'ดูโพเดียม'}
                  </span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Instant Answer Summary Bar Graph & Explanation when Revealed */}
          {phase === 'REVEAL' && (
            <div className="mt-6 pt-5 border-t-4 border-dashed border-zinc-200 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 bg-emerald-50 border-4 border-[#2B2A33] rounded-2xl p-4 md:p-5 shadow-[0_5px_0_#2B2A33] flex items-center gap-4">
                {currentQuestion.optionImages?.[currentQuestion.correctIndex] && (
                  <img
                    src={currentQuestion.optionImages[currentQuestion.correctIndex]}
                    alt="รูปคำตอบที่ถูกต้อง"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-contain rounded-xl border-3 border-[#2B2A33] bg-white shrink-0"
                  />
                )}
                <div>
                  <div className="flex items-center gap-2.5 text-emerald-800 font-black text-lg md:text-xl mb-1.5">
                    <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-600" />
                    <span>
                      คำตอบที่ถูกต้องคือ: {COLOR_CONFIGS[currentQuestion.correctIndex].symbol}{' '}
                      {currentQuestion.options[currentQuestion.correctIndex]}
                    </span>
                  </div>
                  <p className="text-sm md:text-base font-semibold text-zinc-700 leading-relaxed">
                    💡 <strong>เกร็ดความรู้:</strong> {currentQuestion.explanation}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 bg-zinc-50 border-4 border-[#2B2A33] rounded-2xl p-4 shadow-[0_5px_0_#2B2A33]">
                <div className="flex items-center justify-between text-xs font-extrabold text-zinc-600 mb-3">
                  <span className="flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" />
                    กราฟสรุปคำตอบของนักเรียน
                  </span>
                  <span className="font-mono tabular-nums">รวม {totalVotesCast} คำตอบ</span>
                </div>
                <div className="grid grid-cols-4 gap-3 items-end h-28 pt-4 px-2">
                  {COLOR_CONFIGS.map((cfg, idx) => {
                    const count = classVotes[idx];
                    const pct = totalVotesCast > 0 ? Math.round((count / totalVotesCast) * 100) : 0;
                    const barHeightPx =
                      totalVotesCast > 0
                        ? Math.max(14, Math.round((count / totalVotesCast) * 72))
                        : 14;
                    const isCorrect = idx === currentQuestion.correctIndex;
                    return (
                      <div key={cfg.index} className="flex flex-col items-center">
                        <span className="text-xs font-black font-mono tabular-nums mb-1">
                          {count} ({pct}%)
                        </span>
                        <div
                          style={{ height: `${barHeightPx}px`, backgroundColor: cfg.bgHex }}
                          className={`w-full rounded-t-xl border-3 border-[#2B2A33] transition-all ${
                            isCorrect ? 'ring-4 ring-[#FFD45A]' : 'opacity-70'
                          }`}
                        />
                        <div className="mt-1.5 flex items-center gap-1 text-xs font-black">
                          <span>{cfg.symbol}</span>
                          {isCorrect && <span className="text-emerald-600">✔</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SUB-MODE A: WHOLE-CLASS HAND RAISE / 4 GIANT CHOICES WITH OPTIONAL IMAGES */}
        {subMode === 'CLASS_HANDS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 flex-1">
            {COLOR_CONFIGS.map((cfg, idx) => {
              const isCorrect = idx === currentQuestion.correctIndex;
              const dimmed = phase === 'REVEAL' && !isCorrect;
              const highlighted = phase === 'REVEAL' && isCorrect;
              const optImg = currentQuestion.optionImages?.[idx];

              return (
                <button
                  key={cfg.index}
                  onClick={() => handleClassVoteClick(idx)}
                  className={`${cfg.btnClass} p-5 md:p-6 flex items-center justify-between gap-4 text-left ${
                    dimmed ? 'opacity-40 scale-[0.98]' : ''
                  } ${highlighted ? 'ring-8 ring-[#FFD45A] scale-[1.01]' : ''}`}
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-black/15 border-3 border-[#2B2A33] flex items-center justify-center shrink-0">
                      <GeometricShapeIcon index={idx} size={42} />
                    </div>

                    {optImg && (
                      <img
                        src={optImg}
                        alt={currentQuestion.options[idx]}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 md:w-24 md:h-24 object-contain rounded-2xl bg-white border-3 border-[#2B2A33] p-1 shrink-0"
                      />
                    )}

                    <div className="min-w-0">
                      <div className="text-xl md:text-3xl font-black font-gag leading-tight break-words">
                        {currentQuestion.options[idx]}
                      </div>
                    </div>
                  </div>

                  {/* Vote Tally Counter on Right */}
                  <div className="px-3.5 py-2 rounded-xl bg-black/25 border-2 border-[#2B2A33] text-white font-mono tabular-nums font-black text-base md:text-lg shrink-0">
                    +1 ({classVotes[idx]})
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* SUB-MODE B: SMART BOARD 2-PLAYER SPEED DUEL WITH OPTION IMAGES */}
        {subMode === 'SMARTBOARD_DUEL' && (
          <div className="flex flex-col gap-4 flex-1">
            {/* Reference bar of the 4 choices + their images */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {COLOR_CONFIGS.map((cfg, idx) => {
                const isCorrect = idx === currentQuestion.correctIndex;
                const dimmed = phase === 'REVEAL' && !isCorrect;
                const optImg = currentQuestion.optionImages?.[idx];
                return (
                  <div
                    key={cfg.index}
                    style={{ backgroundColor: cfg.bgHex }}
                    className={`gag-card-sm p-3 flex items-center gap-3 ${cfg.textClass} ${
                      dimmed ? 'opacity-40' : ''
                    } ${phase === 'REVEAL' && isCorrect ? 'ring-4 ring-[#FFD45A]' : ''}`}
                  >
                    <GeometricShapeIcon index={idx} size={32} />
                    {optImg && (
                      <img
                        src={optImg}
                        alt={currentQuestion.options[idx]}
                        referrerPolicy="no-referrer"
                        onClick={() => setZoomedImage(optImg)}
                        className="w-12 h-12 object-contain rounded-xl bg-white border-2 border-[#2B2A33] p-0.5 shrink-0 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm md:text-base font-black leading-snug break-words">
                        {currentQuestion.options[idx]}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Split-Screen Left Representative vs Right Representative Touch Pads */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1">
              {/* LEFT REPRESENTATIVE STATION */}
              <div className="gag-card bg-[#FFF5F5] p-4 md:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b-3 border-[#2B2A33]">
                  <div className="flex items-center gap-3 min-w-0">
                    <ChubbyCartoonAvatar
                      avatarId={0}
                      size={52}
                      mood={
                        phase === 'REVEAL' && leftAnswer?.isCorrect
                          ? 'WINNER'
                          : leftAnswer && !leftAnswer.isCorrect && phase === 'REVEAL'
                          ? 'SHOCKED'
                          : 'DUEL'
                      }
                    />
                    <input
                      type="text"
                      value={teamLeftName}
                      onChange={(e) => setTeamLeftName(e.target.value)}
                      aria-label="ชื่อทีมฝั่งซ้าย"
                      className="font-black font-gag text-lg md:text-xl bg-transparent border-b-2 border-dashed border-zinc-400 focus:border-[#2B2A33] focus:outline-none text-[#2B2A33] min-w-0 w-full"
                    />
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-2xl md:text-3xl font-black font-mono tabular-nums text-[#D93348]">
                      {leftScore.toLocaleString()}
                    </div>
                    {leftStreak > 0 && (
                      <div className="text-xs font-extrabold text-zinc-600">🔥 x{leftStreak}</div>
                    )}
                  </div>
                </div>

                {leftAnswer && (
                  <div
                    className={`mb-3 px-4 py-2.5 rounded-xl border-3 border-[#2B2A33] font-extrabold text-sm flex items-center justify-between ${
                      phase === 'REVEAL'
                        ? leftAnswer.isCorrect
                          ? 'bg-[#168A4A] text-white'
                          : 'bg-[#D93348] text-white'
                        : 'bg-[#FFD45A] text-[#2B2A33]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {phase === 'REVEAL' ? (
                        leftAnswer.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-5 h-5" />
                            ตอบถูก! เลือก {COLOR_CONFIGS[leftAnswer.choiceIndex].symbol} (+
                            {leftAnswer.points} แต้ม)
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5" />
                            ผิดจ้า! เลือก {COLOR_CONFIGS[leftAnswer.choiceIndex].symbol}
                          </>
                        )
                      ) : (
                        <>⚡ ล็อกคำตอบแล้ว! รอเฉลยพร้อมกัน...</>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-xs bg-black/20 px-2.5 py-1 rounded-lg">
                      {(leftAnswer.reactionMs / 1000).toFixed(2)} วินาที
                      {firstBuzzSide === 'LEFT' ? ' · ไวสุด!' : ''}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3.5 flex-1">
                  {COLOR_CONFIGS.map((cfg, idx) => {
                    const isPicked = leftAnswer?.choiceIndex === idx;
                    const optImg = currentQuestion.optionImages?.[idx];
                    return (
                      <button
                        key={cfg.index}
                        disabled={phase !== 'QUESTION' || leftAnswer !== null}
                        onClick={() => handleDuelPress('LEFT', idx)}
                        className={`${cfg.btnClass} p-3.5 md:p-4 flex flex-col items-center justify-center gap-1.5 min-h-[116px] ${
                          leftAnswer !== null && !isPicked ? 'opacity-45' : ''
                        } ${isPicked ? 'ring-4 ring-[#2B2A33] scale-[1.02]' : ''}`}
                      >
                        <div className="flex items-center gap-2">
                          <GeometricShapeIcon index={idx} size={36} />
                          {optImg && (
                            <img
                              src={optImg}
                              alt={currentQuestion.options[idx]}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 object-contain rounded-lg bg-white border-2 border-[#2B2A33] p-0.5"
                            />
                          )}
                        </div>
                        <div className="text-sm md:text-base font-black text-center line-clamp-2">
                          {currentQuestion.options[idx]}
                        </div>
                        <span className="text-[11px] font-mono font-bold opacity-85">
                          ปุ่มลัด [{cfg.shortcutLeft}]
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT REPRESENTATIVE STATION */}
              <div className="gag-card bg-[#F0F7FF] p-4 md:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b-3 border-[#2B2A33]">
                  <div className="flex items-center gap-3 min-w-0">
                    <ChubbyCartoonAvatar
                      avatarId={2}
                      size={52}
                      mood={
                        phase === 'REVEAL' && rightAnswer?.isCorrect
                          ? 'WINNER'
                          : rightAnswer && !rightAnswer.isCorrect && phase === 'REVEAL'
                          ? 'SHOCKED'
                          : 'DUEL'
                      }
                    />
                    <input
                      type="text"
                      value={teamRightName}
                      onChange={(e) => setTeamRightName(e.target.value)}
                      aria-label="ชื่อทีมฝั่งขวา"
                      className="font-black font-gag text-lg md:text-xl bg-transparent border-b-2 border-dashed border-zinc-400 focus:border-[#2B2A33] focus:outline-none text-[#2B2A33] min-w-0 w-full"
                    />
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-2xl md:text-3xl font-black font-mono tabular-nums text-[#1B6FE0]">
                      {rightScore.toLocaleString()}
                    </div>
                    {rightStreak > 0 && (
                      <div className="text-xs font-extrabold text-zinc-600">🔥 x{rightStreak}</div>
                    )}
                  </div>
                </div>

                {rightAnswer && (
                  <div
                    className={`mb-3 px-4 py-2.5 rounded-xl border-3 border-[#2B2A33] font-extrabold text-sm flex items-center justify-between ${
                      phase === 'REVEAL'
                        ? rightAnswer.isCorrect
                          ? 'bg-[#168A4A] text-white'
                          : 'bg-[#D93348] text-white'
                        : 'bg-[#FFD45A] text-[#2B2A33]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {phase === 'REVEAL' ? (
                        rightAnswer.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-5 h-5" />
                            ตอบถูก! เลือก {COLOR_CONFIGS[rightAnswer.choiceIndex].symbol} (+
                            {rightAnswer.points} แต้ม)
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5" />
                            ผิดจ้า! เลือก {COLOR_CONFIGS[rightAnswer.choiceIndex].symbol}
                          </>
                        )
                      ) : (
                        <>⚡ ล็อกคำตอบแล้ว! รอเฉลยพร้อมกัน...</>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-xs bg-black/20 px-2.5 py-1 rounded-lg">
                      {(rightAnswer.reactionMs / 1000).toFixed(2)} วินาที
                      {firstBuzzSide === 'RIGHT' ? ' · ไวสุด!' : ''}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3.5 flex-1">
                  {COLOR_CONFIGS.map((cfg, idx) => {
                    const isPicked = rightAnswer?.choiceIndex === idx;
                    const optImg = currentQuestion.optionImages?.[idx];
                    return (
                      <button
                        key={cfg.index}
                        disabled={phase !== 'QUESTION' || rightAnswer !== null}
                        onClick={() => handleDuelPress('RIGHT', idx)}
                        className={`${cfg.btnClass} p-3.5 md:p-4 flex flex-col items-center justify-center gap-1.5 min-h-[116px] ${
                          rightAnswer !== null && !isPicked ? 'opacity-45' : ''
                        } ${isPicked ? 'ring-4 ring-[#2B2A33] scale-[1.02]' : ''}`}
                      >
                        <div className="flex items-center gap-2">
                          <GeometricShapeIcon index={idx} size={36} />
                          {optImg && (
                            <img
                              src={optImg}
                              alt={currentQuestion.options[idx]}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 object-contain rounded-lg bg-white border-2 border-[#2B2A33] p-0.5"
                            />
                          )}
                        </div>
                        <div className="text-sm md:text-base font-black text-center line-clamp-2">
                          {currentQuestion.options[idx]}
                        </div>
                        <span className="text-[11px] font-mono font-bold opacity-85">
                          ปุ่มลัด [{cfg.shortcutRight}]
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Image Zoom Lightbox Modal */}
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
