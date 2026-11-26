import React, { useState } from 'react';
import { QuestionPack, QuizQuestion, validateQuestionDraft } from '@/lib/tug-of-war/rules';
import { Plus, Pencil, Trash2, Check, X, RotateCcw } from 'lucide-react';

interface QuestionBankModalProps {
  isOpen: boolean;
  packs: QuestionPack[];
  activePackId: string;
  onSelectPack: (packId: string) => void;
  onCreatePack?: (title: string) => void;
  onDeletePack?: (packId: string) => void;
  onSaveQuestion: (packId: string, question: QuizQuestion) => void;
  onDeleteQuestion: (packId: string, questionId: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const CHOICE_LABELS = ['A', 'B', 'C', 'D'] as const;
const CHOICE_COLORS = [
  'bg-[#D93348] text-white',
  'bg-[#1B6FE0] text-white',
  'bg-[#F59E0B] text-[#2B2A33]',
  'bg-[#168A4A] text-white'
];

export const QuestionBankModal: React.FC<QuestionBankModalProps> = ({
  isOpen,
  packs,
  activePackId,
  onSelectPack,
  onCreatePack,
  onDeletePack,
  onSaveQuestion,
  onDeleteQuestion,
  onResetDefaults,
  onClose
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [questionText, setQuestionText] = useState('');
  const [choices, setChoices] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreatingPack, setIsCreatingPack] = useState(false);
  const [newPackTitle, setNewPackTitle] = useState('');

  if (!isOpen) return null;

  const currentPack = packs.find((p) => p.id === activePackId) || packs[0];

  const startNewQuestion = () => {
    setEditingId('NEW');
    setQuestionText('');
    setChoices(['', '', '', '']);
    setCorrectIndex(0);
    setErrorMsg(null);
  };

  const startEditQuestion = (q: QuizQuestion) => {
    setEditingId(q.id);
    setQuestionText(q.question);
    setChoices([...q.choices] as [string, string, string, string]);
    setCorrectIndex(q.correctIndex);
    setErrorMsg(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setErrorMsg(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateQuestionDraft({
      question: questionText,
      choices,
      correctIndex
    });

    if (!validation.valid) {
      setErrorMsg(validation.error || 'ข้อมูลไม่ครบถ้วน');
      return;
    }

    const savedQuestion: QuizQuestion = {
      id: editingId === 'NEW' || !editingId ? `q-${Date.now()}` : editingId,
      question: questionText.trim(),
      choices: [
        choices[0].trim(),
        choices[1].trim(),
        choices[2].trim(),
        choices[3].trim()
      ],
      correctIndex
    };

    onSaveQuestion(currentPack.id, savedQuestion);
    setEditingId(null);
    setErrorMsg(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-bank-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 pointer-events-auto"
    >
      <div className="comic-border w-full max-w-4xl max-h-[88vh] bg-[#FFFBEB] rounded-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#F2A516] border-b-[3px] border-[#2B2A33] flex items-center justify-between gap-4">
          <div>
            <h2
              id="question-bank-modal-title"
              className="font-[family-name:var(--font-prompt)] font-bold text-xl sm:text-2xl text-[#2B2A33]"
            >
              คลังคำถามคุณครู (Question Bank Manager)
            </h2>
            <p className="text-xs sm:text-sm text-[#43302B]">
              เลือกชุดข้อสอบ เพิ่ม หรือแก้ไขคำถามสำหรับแข่งชักเย่อในห้องเรียนได้ทันที
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetDefaults}
              className="comic-button px-3 py-2 rounded-xl bg-white hover:bg-[#FFE7A3] text-xs font-bold text-[#2B2A33] flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>คืนค่าเริ่มต้น</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างคลังคำถาม (Close Question Bank)"
              className="comic-button w-10 h-10 rounded-xl bg-[#D93348] text-white flex items-center justify-center hover:bg-[#D93348]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Pack Tabs & Actions */}
        <div className="px-6 py-3 bg-[#FEF3C7] border-b-[3px] border-[#2B2A33] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {packs.map((pack) => {
              const active = pack.id === currentPack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    onSelectPack(pack.id);
                    setEditingId(null);
                    setErrorMsg(null);
                    setIsCreatingPack(false);
                  }}
                  className={`comic-button px-3.5 py-1.5 rounded-xl font-[family-name:var(--font-prompt)] font-bold text-sm transition-colors ${
                    active
                      ? 'bg-[#2B2A33] text-[#F2A516]'
                      : 'bg-white text-[#2B2A33] hover:bg-[#FFE7A3]'
                  }`}
                >
                  {pack.title} ({pack.questions.length})
                </button>
              );
            })}

            {/* Create New Pack Button */}
            {onCreatePack && !isCreatingPack && (
              <button
                type="button"
                onClick={() => {
                  setIsCreatingPack(true);
                  setNewPackTitle('');
                }}
                className="comic-button px-3 py-1.5 rounded-xl bg-amber-200 hover:bg-amber-300 text-xs font-bold text-[#2B2A33] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ สร้างชุดใหม่</span>
              </button>
            )}

            {/* Inline New Pack Form */}
            {isCreatingPack && (
              <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border-2 border-[#2B2A33]">
                <input
                  type="text"
                  placeholder="ชื่อชุดคำถามใหม่..."
                  value={newPackTitle}
                  onChange={(e) => setNewPackTitle(e.target.value)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-300 w-36"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newPackTitle.trim()) {
                      onCreatePack?.(newPackTitle.trim());
                      setIsCreatingPack(false);
                      setNewPackTitle('');
                    }
                  }}
                  className="comic-button px-2.5 py-1 bg-[#168A4A] text-white text-xs font-bold rounded-lg"
                >
                  สร้าง
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingPack(false)}
                  className="px-2 py-1 text-xs text-slate-500 font-bold"
                >
                  ยกเลิก
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onDeletePack && (
              <button
                type="button"
                onClick={() => {
                  if (packs.length <= 1) {
                    if (window.confirm('ชุดคำถามนี้เป็นชุดสุดท้าย ต้องการล้างและเริ่มชุดใหม่หรือไม่?')) {
                      onResetDefaults();
                    }
                    return;
                  }
                  if (!window.confirm(`คุณแน่ใจว่าต้องการลบชุดคำถาม "${currentPack.title}" หรือไม่?\n(ชุดคำถามนี้จะถูกลบออกจากระบบ)`)) return;
                  onDeletePack(currentPack.id);
                }}
                className="comic-button px-3 py-2 rounded-xl bg-[#FEE2E2] hover:bg-[#FECACA] text-xs font-bold text-[#A3202F] flex items-center gap-1 cursor-pointer"
                title="ลบชุดคำถามนี้"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ลบชุดนี้</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (window.confirm('ต้องการคืนค่าชุดคำถามมาตรฐานทั้งหมดใช่หรือไม่?')) {
                  onResetDefaults();
                }
              }}
              className="px-2 py-1 text-xs text-slate-500 font-bold hover:text-slate-800 underline cursor-pointer"
              title="คืนค่าชุดคำถามมาตรฐานตัวอย่าง"
            >
              คืนค่าชุดเริ่มต้น
            </button>

            <button
              type="button"
              onClick={startNewQuestion}
              className="comic-button px-4 py-2 rounded-xl bg-[#168A4A] hover:bg-[#059669] text-white font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มคำถามใหม่ (Add Question)</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {/* Add / Edit Question Form */}
          {editingId !== null && (
            <form
              onSubmit={handleSubmitForm}
              className="comic-border-sm bg-white p-4 rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-[family-name:var(--font-prompt)] font-bold text-base text-[#2B2A33]">
                  {editingId === 'NEW' ? 'เพิ่มคำถามใหม่ลงในหมวด ' + currentPack.title : 'แก้ไขคำถาม'}
                </h3>
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="text-xs font-bold text-[#6B7280] hover:text-[#2B2A33]"
                >
                  ยกเลิก
                </button>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-lg bg-[#FEE2E2] border-2 border-[#D93348] text-xs font-bold text-[#A3202F]"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="question-input"
                  className="block text-xs font-bold text-[#2B2A33] mb-1"
                >
                  โจทย์คำถาม (Question)
                </label>
                <input
                  id="question-input"
                  type="text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="พิมพ์โจทย์คำถามที่นี่..."
                  className="w-full px-3 py-2 rounded-lg border-2 border-[#2B2A33] bg-[#FFFBEB] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CHOICE_LABELS.map((label, idx) => (
                  <div key={label} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectIndex(idx)}
                      aria-label={`ตั้งข้อ ${label} เป็นคำตอบที่ถูกต้อง`}
                      className={`w-9 h-9 rounded-lg border-2 border-[#2B2A33] font-mono font-bold text-sm flex items-center justify-center shrink-0 cursor-pointer ${
                        correctIndex === idx
                          ? 'bg-[#168A4A] text-white ring-2 ring-[#2B2A33]'
                          : 'bg-[#F3F4F6] text-[#2B2A33]'
                      }`}
                    >
                      {label}
                    </button>
                    <input
                      type="text"
                      aria-label={`ตัวเลือก ${label}`}
                      value={choices[idx]}
                      onChange={(e) => {
                        const next = [...choices] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setChoices(next);
                      }}
                      placeholder={`ตัวเลือก ${label}...`}
                      className="w-full px-3 py-1.5 rounded-lg border-2 border-[#2B2A33] text-sm focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-[#574133]">
                  คลิกปุ่มตัวอักษร A, B, C หรือ D ด้านหน้าช่องเพื่อเลือกคำตอบที่ถูกต้อง (สีเขียว = เฉลย)
                </span>
                <button
                  type="submit"
                  className="comic-button px-5 py-2 rounded-xl bg-[#1B6FE0] hover:bg-[#11489A] text-white font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>บันทึกคำถาม (Save Question)</span>
                </button>
              </div>
            </form>
          )}

          {/* Question List */}
          <div className="space-y-2.5">
            {currentPack.questions.map((q, index) => (
              <div
                key={q.id}
                className="comic-border-sm bg-white px-4 py-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono font-bold text-xs text-[#6B7280] tabular-nums">
                      #{index + 1}
                    </span>
                    <p className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base text-[#2B2A33]">
                      {q.question}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {q.choices.map((c, cIdx) => {
                      const isCorrect = cIdx === q.correctIndex;
                      return (
                        <div
                          key={cIdx}
                          className={`px-2.5 py-1 rounded-lg border border-[#2B2A33] text-xs font-medium flex items-center gap-1.5 truncate ${
                            isCorrect
                              ? 'bg-[#D1FAE5] text-[#065F46] font-bold'
                              : 'bg-[#F9FAFB] text-[#374151]'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${CHOICE_COLORS[cIdx]}`}
                          >
                            {CHOICE_LABELS[cIdx]}
                          </span>
                          <span className="truncate">{c}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => startEditQuestion(q)}
                    aria-label={`แก้ไขคำถามข้อที่ ${index + 1}`}
                    className="comic-button px-3 py-1.5 rounded-lg bg-[#FFE7A3] hover:bg-[#FFD45A] text-xs font-bold text-[#2B2A33] flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>แก้ไข</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentPack.questions.length <= 1) {
                        if (window.confirm('คำถามนี้เป็นข้อสุดท้าย ต้องการล้างข้อความเริ่มใหม่หรือไม่?')) {
                          startEditQuestion({ ...q, question: '', choices: ['', '', '', ''], correctIndex: 0 });
                        }
                        return;
                      }
                      if (window.confirm(`ต้องการลบคำถามข้อที่ ${index + 1} ใช่หรือไม่?`)) {
                        onDeleteQuestion(currentPack.id, q.id);
                      }
                    }}
                    aria-label={`ลบคำถามข้อที่ ${index + 1}`}
                    className="comic-button px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-xs font-bold text-[#A3202F] flex items-center gap-1 cursor-pointer"
                    title="ลบคำถามข้อนี้"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบข้อนี้</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
