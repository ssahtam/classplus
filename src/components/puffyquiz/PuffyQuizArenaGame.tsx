'use client';
// 📌 หน้าที่: ควิซสด 4 สี — หน้ารวม (เลือกชุดคำถาม → เลือกวิธีเล่น) + สลับไปจอครู/จอนักเรียน/จอเดียว
// ธีมอาร์เคดบนกระดาษสีน้ำ (PHASE-G5) · ตรรกะห้อง/คะแนนอยู่ใน TeacherHostScreen / StudentPlayerScreen (ไม่แตะ)
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useBackNav } from '@/hooks/useBackNav';
import { arcadeBtn, arcadeSize, stageIconBtn } from '@/components/arcade/arcade';
import {
  Monitor,
  Smartphone,
  Zap,
  Users,
  Volume2,
  VolumeX,
  Edit3,
  Download,
  Play,
  Columns,
  HelpCircle,
  X,
  Plus,
  Trash2,
} from 'lucide-react';
import { DEFAULT_QUIZ_SETS, QuizSet } from '@/lib/puffyquiz/quizSets';
import {
  getUnifiedCustomQuizSets,
  saveUnifiedQuizSet,
  deleteUnifiedQuizSet,
  createEmptyQuizSet,
  getAllMergedQuizSets,
  restoreDefaultQuizSets,
} from '@/lib/shared-game-quizzes';
import { QuickAIQuizModal } from '@/components/tools/QuickAIQuizModal';
import {
  ChubbyCartoonAvatar,
} from './ChubbyMascot';
import { ProjectorSmartBoardMode } from './ProjectorSmartBoardMode';
import { DualScreenMode } from './DualScreenMode';
import { TeacherHostScreen } from './TeacherHostScreen';
import { StudentPlayerScreen } from './StudentPlayerScreen';
import { QuizEditorModal } from './QuizEditorModal';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';
import { downloadStandaloneHtml } from '@/lib/puffyquiz/exportSingleHtml';

type ActiveScreen =
  | { type: 'HOME' }
  | { type: 'PROJECTOR_MODE'; subMode: 'CLASS_HANDS' | 'SMARTBOARD_DUEL' }
  | { type: 'TEACHER_HOST'; pin?: string }
  | { type: 'STUDENT_PLAYER'; pin?: string }
  | {
      type: 'DUAL_SCREEN_MODE';
      role: 'SPLIT' | 'TEACHER_ONLY' | 'STUDENT_ONLY';
      pin?: string;
    };

const STORAGE_KEY = 'puffyquiz_custom_sets_v2';

export interface PuffyQuizArenaGameProps {
  initialView?: 'teacher' | 'student' | 'smartboard' | 'split' | 'home';
  initialPin?: string;
}

export default function PuffyQuizArenaGame({
  initialView,
  initialPin,
}: PuffyQuizArenaGameProps = {}) {
  const [quizSets, setQuizSets] = useState<QuizSet[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_QUIZ_SETS;
    try {
      const custom = getUnifiedCustomQuizSets();
      // Also migrate from legacy storage key if exists
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed.forEach((s) => {
            if (!DEFAULT_QUIZ_SETS.some((d) => d.id === s.id) && !custom.some((c) => c.id === s.id)) {
              saveUnifiedQuizSet(s);
              custom.push(s);
            }
          });
        }
      }
      return [...custom, ...DEFAULT_QUIZ_SETS.filter((d) => !custom.some((c) => c.id === d.id))];
    } catch {
      return DEFAULT_QUIZ_SETS;
    }
  });

  const [selectedQuizId, setSelectedQuizId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get('quiz');
      if (qParam) return qParam;
    }
    return DEFAULT_QUIZ_SETS[0].id;
  });

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>(() => {
    let urlPin: string | undefined = undefined;
    let urlView: string | null = null;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      urlView = params.get('view') || params.get('mode');
      urlPin = params.get('pin') || undefined;
    }
    const resolvedPin = urlPin || initialPin;
    const view = urlView || initialView;

    if (view === 'student' || view === 'play') {
      return { type: 'STUDENT_PLAYER', pin: resolvedPin };
    }
    if (view === 'teacher' || view === 'host') {
      return { type: 'TEACHER_HOST', pin: resolvedPin };
    }
    if (view === 'smartboard') {
      return { type: 'PROJECTOR_MODE', subMode: 'SMARTBOARD_DUEL' };
    }
    if (view === 'split') {
      return { type: 'DUAL_SCREEN_MODE', role: 'SPLIT', pin: resolvedPin };
    }
    return { type: 'HOME' };
  });

  const backNav = useBackNav();
  const [editingQuiz, setEditingQuiz] = useState<QuizSet | null>(null);
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);
  const [isOpenQuickQuizModal, setIsOpenQuickQuizModal] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(soundEngine.getMuted());
  const [activeAudioDemo, setActiveAudioDemo] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view') || params.get('mode') || initialView;
    const pin = params.get('pin') || initialPin;
    if (view === 'teacher' || view === 'host') {
      setActiveScreen({ type: 'TEACHER_HOST', pin });
    } else if (view === 'student' || view === 'play') {
      setActiveScreen({ type: 'STUDENT_PLAYER', pin });
    } else if (view === 'smartboard') {
      setActiveScreen({ type: 'PROJECTOR_MODE', subMode: 'SMARTBOARD_DUEL' });
    } else if (view === 'split') {
      setActiveScreen({ type: 'DUAL_SCREEN_MODE', role: 'SPLIT', pin });
    }
  }, [initialView, initialPin]);

  const selectedQuiz =
    quizSets.find((q) => q.id === selectedQuizId) || quizSets[0];

  const handleSaveEditedQuiz = (updated: QuizSet) => {
    saveUnifiedQuizSet(updated);
    setQuizSets((prev) => {
      const exists = prev.some((q) => q.id === updated.id);
      return exists ? prev.map((q) => (q.id === updated.id ? updated : q)) : [updated, ...prev];
    });
    setSelectedQuizId(updated.id);
    setEditingQuiz(null);
  };

  const handleDeleteQuizSet = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const target = quizSets.find((q) => q.id === id);
    const title = target ? `"${target.title}"` : 'ชุดคำถามนี้';
    if (!window.confirm(`คุณต้องการลบชุดคำถาม ${title} ใช่หรือไม่?\n(ชุดคำถามจะถูกลบออกจากระบบ)`)) return;
    soundEngine.playPop(0);
    deleteUnifiedQuizSet(id);
    setQuizSets((prev) => {
      const next = prev.filter((q) => q.id !== id);
      if (selectedQuizId === id && next.length > 0) {
        setSelectedQuizId(next[0].id);
      }
      return next;
    });
  };


  useEffect(() => {
    if (activeScreen.type !== 'HOME' || editingQuiz || showHowToPlay)
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        return;
      if (e.code === 'Enter') {
        e.preventDefault();
        soundEngine.playPop(0);
        setActiveScreen({ type: 'PROJECTOR_MODE', subMode: 'SMARTBOARD_DUEL' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeScreen.type, editingQuiz, showHowToPlay]);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
    if (next) setActiveAudioDemo(null);
  };

  if (activeScreen.type === 'PROJECTOR_MODE') {
    return (
      <ProjectorSmartBoardMode
        quizSet={selectedQuiz}
        initialSubMode={activeScreen.subMode}
        onExit={() => {
          soundEngine.stopBgm();
          setActiveAudioDemo(null);
          setActiveScreen({ type: 'HOME' });
        }}
      />
    );
  }

  if (activeScreen.type === 'TEACHER_HOST') {
    return (
      <TeacherHostScreen
        quizSet={selectedQuiz}
        initialPin={activeScreen.pin}
        onExit={() => {
          soundEngine.stopBgm();
          setActiveAudioDemo(null);
          setActiveScreen({ type: 'HOME' });
        }}
      />
    );
  }

  if (activeScreen.type === 'STUDENT_PLAYER') {
    return (
      <StudentPlayerScreen
        initialPin={activeScreen.pin}
        onExit={() => {
          soundEngine.stopBgm();
          setActiveAudioDemo(null);
          setActiveScreen({ type: 'HOME' });
        }}
      />
    );
  }

  if (activeScreen.type === 'DUAL_SCREEN_MODE') {
    return (
      <DualScreenMode
        quizSet={selectedQuiz}
        initialRole={activeScreen.role}
        initialPin={activeScreen.pin}
        onExit={() => {
          soundEngine.stopBgm();
          setActiveAudioDemo(null);
          setActiveScreen({ type: 'HOME' });
        }}
      />
    );
  }

  const SHAPES: Array<{ s: string; bg: string; fg: string; label: string }> = [
    { s: '▲', bg: '#D93348', fg: '#FFFFFF', label: 'สามเหลี่ยมแดง' },
    { s: '◆', bg: '#1B6FE0', fg: '#FFFFFF', label: 'เพชรน้ำเงิน' },
    { s: '●', bg: '#F2A516', fg: '#2B2A33', label: 'วงกลมเหลือง' },
    { s: '■', bg: '#168A4A', fg: '#FFFFFF', label: 'สี่เหลี่ยมเขียว' },
  ];

  return (
    <div data-live-quiz-hub className="relative min-h-[100dvh] overflow-x-hidden bg-[var(--wc-paper)] pb-16 text-[#2B2A33]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wc-wash -left-[10vw] -top-[14vh] h-[55vh] w-[50vw]" style={{ background: 'var(--wc-wash-blue)', opacity: 0.5, filter: 'blur(40px)' }} />
        <div className="wc-wash -right-[12vw] top-[30vh] h-[60vh] w-[45vw]" style={{ background: 'var(--wc-wash-butter)', opacity: 0.5, filter: 'blur(44px)' }} />
        <div className="wc-wash -bottom-[20vh] left-[15vw] h-[45vh] w-[55vw]" style={{ background: 'var(--wc-wash-peach)', opacity: 0.4, filter: 'blur(44px)' }} />
      </div>

      {/* ─── แถบหัวอาร์เคด ─── */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#2B2A33] bg-white/95 px-3 py-2 backdrop-blur-md sm:px-4">
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <Link href={backNav.href} title={backNav.label} className={`${stageIconBtn} no-underline`}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{backNav.label}</span>
          </Link>
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-xl border-[3px] border-[#2B2A33] bg-[#2B2A33] shadow-[0_3px_0_#2B2A33]">
            {SHAPES.map((x) => (
              <span key={x.s} className="grid place-items-center text-[10px] leading-none" style={{ background: x.bg, color: x.fg }}>{x.s}</span>
            ))}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 truncate text-base font-extrabold leading-tight sm:text-lg font-[family-name:var(--font-prompt)]">ควิซสด 4 สี</h1>
            <p className="m-0 hidden truncate text-xs text-[var(--wc-text-secondary)] sm:block">ครูฉายโจทย์ นักเรียนกดตอบด้วยปุ่ม ▲ ◆ ● ■ ตอบเร็วได้คะแนนมาก</p>
          </div>
          <button type="button" onClick={() => setShowHowToPlay(true)} className={stageIconBtn}>
            <HelpCircle className="h-4 w-4" />
            <span className="hidden sm:inline">วิธีเล่น</span>
          </button>
          <button type="button" onClick={toggleMute} className={stageIconBtn} aria-label={isMuted ? 'เปิดเสียง' : 'ปิดเสียง'} title={isMuted ? 'เปิดเสียง' : 'ปิดเสียง'}>
            {isMuted ? <VolumeX className="h-4 w-4 text-[#D93348]" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-8 px-4 py-6 sm:py-8">
        {/* ─── 1. ชุดคำถาม ─── */}
        <section aria-labelledby="quiz-sets-title" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="m-0 text-sm font-bold text-[var(--wc-primary)]">ขั้นที่ 1</p>
              <h2 id="quiz-sets-title" className="m-0 text-2xl font-extrabold font-[family-name:var(--font-prompt)]">
                เลือกชุดคำถาม <span className="text-base font-semibold text-[var(--wc-text-secondary)] tabular-nums">({quizSets.length} ชุด)</span>
              </h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={() => setIsOpenQuickQuizModal(true)} className={`${arcadeBtn.yellow} min-h-11 px-4 text-sm`}>
                <Zap className="h-4 w-4" />
                AI สร้างโจทย์ด่วน
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playPop(0);
                  setEditingQuiz(createEmptyQuizSet());
                }}
                className={`${arcadeBtn.green} min-h-11 px-4 text-sm`}
              >
                <Plus className="h-4 w-4 stroke-[3]" />
                สร้างชุดใหม่
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quizSets.map((qSet) => {
              const isSelected = qSet.id === selectedQuiz.id;
              const isDefault = DEFAULT_QUIZ_SETS.some((d) => d.id === qSet.id);
              return (
                <article
                  key={qSet.id}
                  data-quiz-set={qSet.id}
                  className={`flex flex-col overflow-hidden rounded-[20px] border-[3px] border-[#2B2A33] transition-transform ${
                    isSelected ? '-translate-y-1 bg-[#FFF3CF] shadow-[0_7px_0_#2B2A33]' : 'bg-white shadow-[0_4px_0_#2B2A33]'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      soundEngine.playPop(qSet.avatarId);
                      setSelectedQuizId(qSet.id);
                    }}
                    className="flex flex-1 cursor-pointer flex-col gap-2 p-4 text-left"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <ChubbyCartoonAvatar avatarId={qSet.avatarId} size={44} />
                      <span className="flex flex-col items-end gap-1">
                        <span className="rounded-full border-2 border-[#2B2A33] bg-white px-2 py-0.5 text-xs font-bold tabular-nums">{qSet.questions.length} ข้อ</span>
                        {!isDefault && <span className="text-xs font-bold text-[#168A4A]">สร้างเอง</span>}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-base font-extrabold leading-snug font-[family-name:var(--font-prompt)]">{qSet.title}</span>
                    {isSelected && <span className="text-sm font-bold text-[#D93348]">✔ ใช้ชุดนี้</span>}
                  </button>
                  <div className="flex border-t-2 border-[#2B2A33]/15 text-sm font-semibold">
                    <button type="button" onClick={() => setEditingQuiz(qSet)} className="min-h-11 flex-1 cursor-pointer hover:bg-[#FFF8E6]">
                      <Edit3 className="mr-1 inline h-3.5 w-3.5" />
                      แก้ไข
                    </button>
                    <button type="button" onClick={(e) => handleDeleteQuizSet(qSet.id, e)} className="min-h-11 flex-1 cursor-pointer border-l-2 border-[#2B2A33]/15 text-[#BE3048] hover:bg-[#FBE5E8]">
                      <Trash2 className="mr-1 inline h-3.5 w-3.5" />
                      ลบ
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <button
              type="button"
              onClick={() => {
                soundEngine.playPop(3);
                downloadStandaloneHtml(selectedQuiz);
              }}
              className="cursor-pointer font-semibold text-[var(--wc-primary)] underline-offset-4 hover:underline"
            >
              <Download className="mr-1 inline h-4 w-4" />
              ดาวน์โหลดชุดนี้เป็นไฟล์เล่นออฟไลน์ (.html)
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm('ต้องการคืนค่าชุดคำถามเริ่มต้นทั้งหมดใช่หรือไม่?')) {
                  restoreDefaultQuizSets();
                  const all = getAllMergedQuizSets();
                  setQuizSets(all);
                  if (all.length > 0) setSelectedQuizId(all[0].id);
                }
              }}
              className="cursor-pointer font-semibold text-[var(--wc-text-secondary)] underline-offset-4 hover:underline"
            >
              คืนค่าชุดคำถามเริ่มต้น
            </button>
          </div>
        </section>

        {/* ─── 2. วิธีเล่น ─── */}
        <section aria-labelledby="play-mode-title" className="space-y-4">
          <div>
            <p className="m-0 text-sm font-bold text-[var(--wc-primary)]">ขั้นที่ 2</p>
            <h2 id="play-mode-title" className="m-0 text-2xl font-extrabold font-[family-name:var(--font-prompt)]">เลือกวิธีเล่น</h2>
            <p className="m-0 mt-1 text-sm text-[var(--wc-text-secondary)]">
              ชุดที่เลือก: <b className="text-[#2B2A33]">{selectedQuiz.title}</b> ({selectedQuiz.questions.length} ข้อ)
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            {/* แนะนำ: มือถือนักเรียน */}
            <div className="flex flex-col gap-4 rounded-[26px] border-[3px] border-[#2B2A33] bg-white p-5 shadow-[0_7px_0_#2B2A33] sm:p-6">
              <div className="flex items-start gap-4">
                <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-[3px] border-[#2B2A33] bg-[#1B6FE0] text-white shadow-[0_4px_0_#2B2A33]">
                  <Smartphone className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                  <span className="inline-block rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] px-2.5 py-0.5 text-xs font-bold">แนะนำ</span>
                  <h3 className="m-0 mt-1 text-xl font-extrabold font-[family-name:var(--font-prompt)]">นักเรียนตอบด้วยมือถือ</h3>
                  <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--wc-text-secondary)]">
                    ครูเปิดห้องได้รหัส PIN ฉายขึ้นจอ นักเรียนสแกน QR หรือพิมพ์ PIN ที่หน้าเข้าเกม แต่งตัวละครแล้วกดปุ่ม 4 สีตอบ ไม่ต้องสมัคร
                  </p>
                </div>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop(1);
                    setActiveScreen({ type: 'TEACHER_HOST' });
                  }}
                  className={`${arcadeBtn.blue} ${arcadeSize.lg}`}
                >
                  <Play className="h-5 w-5 fill-current" />
                  เปิดห้องเกม ได้รหัส PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop(2);
                    setActiveScreen({ type: 'DUAL_SCREEN_MODE', role: 'SPLIT' });
                  }}
                  className="min-h-11 cursor-pointer rounded-xl px-2 text-sm font-semibold text-[var(--wc-primary)] underline-offset-4 hover:underline"
                >
                  <Columns className="mr-1 inline h-4 w-4" />
                  ลองดูจอครูกับจอนักเรียนคู่กัน
                </button>
              </div>
            </div>

            {/* จอเดียวหน้าห้อง */}
            <div className="flex flex-col gap-4 rounded-[26px] border-[3px] border-[#2B2A33] bg-white p-5 shadow-[0_7px_0_#2B2A33] sm:p-6">
              <div className="flex items-start gap-4">
                <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-[3px] border-[#2B2A33] bg-[#D93348] text-white shadow-[0_4px_0_#2B2A33]">
                  <Monitor className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                  <h3 className="m-0 text-xl font-extrabold font-[family-name:var(--font-prompt)]">จอเดียวหน้าห้อง</h3>
                  <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--wc-text-secondary)]">ไม่ต้องใช้มือถือ เล่นบนจอโปรเจกเตอร์หรือจอสัมผัส</p>
                </div>
              </div>
              <div className="mt-auto grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop(0);
                    setActiveScreen({ type: 'PROJECTOR_MODE', subMode: 'SMARTBOARD_DUEL' });
                  }}
                  className={`${arcadeBtn.red} min-h-14 px-4 text-base`}
                >
                  <Zap className="h-4 w-4" />
                  แข่งกดไว 2 ฝั่ง
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop(2);
                    setActiveScreen({ type: 'PROJECTOR_MODE', subMode: 'CLASS_HANDS' });
                  }}
                  className={`${arcadeBtn.paper} min-h-14 px-4 text-base`}
                >
                  <Users className="h-4 w-4" />
                  ยกมือตอบทั้งห้อง
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ─── วิธีเล่น ─── */}
      {showHowToPlay && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#2B2A33]/50 p-4" onClick={() => setShowHowToPlay(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="howto-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[28px] border-[3px] border-[#2B2A33] bg-white shadow-[0_10px_0_#2B2A33]"
          >
            <div className="flex items-center justify-between gap-3 border-b-[3px] border-[#2B2A33] bg-[#FFD45A] px-5 py-3">
              <h2 id="howto-title" className="m-0 text-lg font-extrabold font-[family-name:var(--font-prompt)]">วิธีเล่นควิซสด 4 สี</h2>
              <button type="button" onClick={() => setShowHowToPlay(false)} className={stageIconBtn} aria-label="ปิด">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-sm leading-relaxed">
              <ol className="m-0 list-none space-y-3 p-0">
                {[
                  ['เลือกชุดคำถาม', 'ใช้ชุดสำเร็จรูป สร้างเอง หรือให้ AI สร้างโจทย์จากหัวข้อ ใส่รูปในโจทย์และตัวเลือกได้'],
                  ['เปิดห้องเกม', 'ได้รหัส PIN และ QR ฉายขึ้นจอ นักเรียนเข้าที่หน้าเข้าเกมด้วยมือถือ ไม่ต้องสมัคร'],
                  ['เริ่มทีละข้อ', 'นักเรียนกดปุ่มสีตามตัวเลือก ตอบถูกและเร็วได้คะแนนมาก ครูเฉลยแล้วไปข้อถัดไป'],
                  ['จบเกม', 'ดูโพเดียม 3 อันดับ และบันทึกคะแนนลง ปพ.5 เมื่อผู้เล่นผูกกับรายชื่อห้อง'],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3 rounded-2xl border-2 border-[#2B2A33]/15 p-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2B2A33] font-bold text-white tabular-nums">{i + 1}</span>
                    <span>
                      <b className="block">{t}</b>
                      <span className="text-[var(--wc-text-secondary)]">{d}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="rounded-2xl bg-[var(--wc-paper)] p-3">
                <b className="block">แข่งกดไว 2 ฝั่ง (จอเดียว)</b>
                <span className="text-[var(--wc-text-secondary)]">
                  ฝั่งซ้ายกด <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> ฝั่งขวากด <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>;</kbd> ตาม ▲ ◆ ● ■ · ครูกด <kbd>Spacebar</kbd> เพื่อเฉลย / ไปข้อถัดไป
                </span>
              </div>
              <button type="button" onClick={() => setShowHowToPlay(false)} className={`${arcadeBtn.green} ${arcadeSize.md} w-full`}>
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickAIQuizModal
        isOpen={isOpenQuickQuizModal}
        onClose={() => setIsOpenQuickQuizModal(false)}
        onSelectQuizSet={(set) => {
          saveUnifiedQuizSet(set);
          setQuizSets(getAllMergedQuizSets());
          setSelectedQuizId(set.id);
          setIsOpenQuickQuizModal(false);
        }}
      />

      {editingQuiz && (
        <QuizEditorModal
          initialQuiz={editingQuiz}
          onSave={handleSaveEditedQuiz}
          onClose={() => setEditingQuiz(null)}
        />
      )}
    </div>
  );
}
