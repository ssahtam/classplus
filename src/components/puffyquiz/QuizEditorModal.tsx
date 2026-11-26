'use client';
import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Save,
  Check,
  ImagePlus,
  Sparkles,
  Link as LinkIcon,
} from 'lucide-react';
import {
  QuizSet,
  QuizQuestion,
  PRESET_CARTOON_IMAGES,
  compressImageFileToDataUrl,
} from '@/lib/puffyquiz/quizSets';
import { COLOR_CONFIGS } from './ChubbyMascot';
import { soundEngine } from '@/lib/puffyquiz/soundEngine';

interface QuizEditorModalProps {
  initialQuiz: QuizSet;
  onSave: (updatedQuiz: QuizSet) => void;
  onClose: () => void;
}

type StickerTarget =
  | { type: 'QUESTION'; qIdx: number }
  | { type: 'OPTION'; qIdx: number; optIdx: number };

export const QuizEditorModal: React.FC<QuizEditorModalProps> = ({
  initialQuiz,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(initialQuiz.title);
  const [category, setCategory] = useState(initialQuiz.category);
  const [description, setDescription] = useState(initialQuiz.description);
  const [questions, setQuestions] = useState<QuizQuestion[]>(initialQuiz.questions);

  // Active sticker picker or URL input target
  const [stickerPickerTarget, setStickerPickerTarget] = useState<StickerTarget | null>(null);
  const [urlInputTarget, setUrlInputTarget] = useState<StickerTarget | null>(null);
  const [tempUrlValue, setTempUrlValue] = useState<string>('');

  const handleUpdateQuestion = (
    idx: number,
    field: keyof QuizQuestion,
    value:
      | string
      | number
      | undefined
      | [string, string, string, string]
      | [string | undefined, string | undefined, string | undefined, string | undefined]
  ) => {
    setQuestions((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleOptionChange = (qIdx: number, optIdx: number, val: string) => {
    setQuestions((prev) => {
      const next = [...prev];
      const newOpts = [...next[qIdx].options] as [string, string, string, string];
      newOpts[optIdx] = val;
      next[qIdx] = { ...next[qIdx], options: newOpts };
      return next;
    });
  };

  const handleOptionImageChange = (qIdx: number, optIdx: number, imgUrl: string | undefined) => {
    setQuestions((prev) => {
      const next = [...prev];
      const existing = next[qIdx].optionImages || [undefined, undefined, undefined, undefined];
      const newImgs = [...existing] as [
        string | undefined,
        string | undefined,
        string | undefined,
        string | undefined,
      ];
      newImgs[optIdx] = imgUrl;
      next[qIdx] = { ...next[qIdx], optionImages: newImgs };
      return next;
    });
  };

  const handleUploadQuestionImage = async (qIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 680);
      soundEngine.playPop(1);
      handleUpdateQuestion(qIdx, 'questionImage', dataUrl);
    } catch {
      // ignore error
    }
    e.target.value = '';
  };

  const handleUploadOptionImage = async (
    qIdx: number,
    optIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 480);
      soundEngine.playPop(optIdx);
      handleOptionImageChange(qIdx, optIdx, dataUrl);
    } catch {
      // ignore error
    }
    e.target.value = '';
  };

  const applyImageToTarget = (target: StickerTarget, url: string) => {
    if (!url.trim()) return;
    soundEngine.playPop(2);
    if (target.type === 'QUESTION') {
      handleUpdateQuestion(target.qIdx, 'questionImage', url.trim());
    } else {
      handleOptionImageChange(target.qIdx, target.optIdx, url.trim());
    }
    setStickerPickerTarget(null);
    setUrlInputTarget(null);
    setTempUrlValue('');
  };

  const handleAddQuestion = () => {
    soundEngine.playPop(1);
    setQuestions((prev) => [
      ...prev,
      {
        id: 'q_' + Date.now(),
        question: `คำถามข้อที่ ${prev.length + 1} คืออะไรเอ่ย?`,
        questionImage: undefined,
        options: [
          'ตัวเลือกสีแดง ▲',
          'ตัวเลือกสีน้ำเงิน ◆',
          'ตัวเลือกสีเหลือง ●',
          'ตัวเลือกสีเขียว ■',
        ],
        optionImages: [undefined, undefined, undefined, undefined],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: 'คำอธิบายเฉลยเพิ่มเติมสำหรับครูอธิบายหน้าชั้นเรียน',
      },
    ]);
  };

  const handleRemoveQuestion = (idx: number) => {
    if (questions.length <= 1) {
      if (confirm('คุณต้องการล้างข้อความในคำถามข้อนี้ใช่หรือไม่?')) {
        soundEngine.playPop(0);
        setQuestions([
          {
            id: 'q_' + Date.now(),
            question: '',
            options: ['', '', '', ''],
            correctIndex: 0,
            timeLimitSec: 15,
            explanation: '',
          },
        ]);
      }
      return;
    }
    if (confirm(`คุณต้องการลบคำถามข้อที่ ${idx + 1} ใช่หรือไม่?`)) {
      soundEngine.playPop(0);
      setQuestions((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playCorrect();
    onSave({
      ...initialQuiz,
      title: title.trim() || 'ชุดคำถาม PuffyQuiz',
      category: category.trim() || 'ทั่วไป',
      description: description.trim() || 'ชุดคำถามสร้างเองสำหรับห้องเรียน',
      questions,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 md:p-6 overflow-y-auto">
      <div className="gag-card bg-[#FAF7F2] max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#FFD45A] px-6 py-4 border-b-4 border-[#2B2A33] flex items-center justify-between">
          <div>
            <h2 className="text-xl md:text-2xl font-black font-gag text-[#2B2A33]">
              ✏️ แก้ไข / สร้างชุดคำถาม & เพิ่มรูปภาพประกอบ
            </h2>
            <p className="text-xs font-bold text-zinc-800">
              เพิ่มรูปภาพได้ทั้งในตัวโจทย์และในตัวเลือกคำตอบทั้ง 4 สี (อัปโหลดจากเครื่อง, วางลิงก์รูป, หรือเลือกสติกเกอร์การ์ตูน)
            </p>
          </div>
          <button
            onClick={onClose}
            className="gag-btn-neutral bg-white p-2 rounded-xl text-[#2B2A33]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="p-5 md:p-6 overflow-y-auto space-y-6 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-extrabold text-zinc-700 mb-1">
                ชื่อชุดคำถาม (แสดงหน้าห้อง)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-3 border-[#2B2A33] font-extrabold text-sm bg-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-zinc-700 mb-1">
                วิชา / ระดับชั้น
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-3 border-[#2B2A33] font-extrabold text-sm bg-white"
              />
            </div>
          </div>

          {/* Questions List Header */}
          <div className="flex items-center justify-between pb-1">
            <span className="text-sm font-black text-[#2B2A33]">
              รายการคำถาม ({questions.length} ข้อ)
            </span>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="gag-btn-neutral bg-[#10B981] hover:bg-[#059669] text-white px-3.5 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>+ เพิ่มคำถามล่วงหน้า</span>
            </button>
          </div>
          {/* Questions List */}
          <div className="space-y-5">
            {questions.map((q, qIdx) => (
              <div key={q.id} className="gag-card-sm bg-white p-4 md:p-5 space-y-4">
                {/* Question Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-zinc-100">
                  <span className="font-black font-gag text-lg text-[#2B2A33]">
                    คำถามข้อที่ {qIdx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-zinc-600">เวลา (วินาที):</label>
                    <input
                      type="number"
                      min={5}
                      max={90}
                      value={q.timeLimitSec}
                      onChange={(e) =>
                        handleUpdateQuestion(qIdx, 'timeLimitSec', Number(e.target.value) || 15)
                      }
                      className="w-16 px-2 py-1 rounded-lg border-2 border-[#2B2A33] font-mono font-bold text-xs text-center"
                    />
                    <button
                        type="button"
                        onClick={() => handleRemoveQuestion(qIdx)}
                        className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 border-2 border-[#2B2A33] font-extrabold text-xs flex items-center gap-1 cursor-pointer"
                        title="ลบคำถามข้อนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบข้อนี้</span>
                      </button>
                  </div>
                </div>

                {/* Question Text + Question Image Upload Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-8 space-y-2">
                    <label className="block text-xs font-extrabold text-zinc-600">
                      ตัวโจทย์คำถาม
                    </label>
                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => handleUpdateQuestion(qIdx, 'question', e.target.value)}
                      placeholder="พิมพ์โจทย์คำถาม..."
                      className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#2B2A33] font-bold text-sm bg-zinc-50"
                      required
                    />

                    {/* Question Image Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="cursor-pointer gag-btn-neutral bg-[#FFD45A] text-[#2B2A33] px-3 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>อัปโหลดรูปโจทย์</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadQuestionImage(qIdx, e)}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setStickerPickerTarget(
                            stickerPickerTarget?.type === 'QUESTION' &&
                              stickerPickerTarget.qIdx === qIdx
                              ? null
                              : { type: 'QUESTION', qIdx }
                          )
                        }
                        className="gag-btn-neutral bg-amber-100 text-[#2B2A33] px-3 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        สติกเกอร์การ์ตูน
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUrlInputTarget({ type: 'QUESTION', qIdx });
                          setTempUrlValue(q.questionImage || '');
                        }}
                        className="gag-btn-neutral bg-zinc-100 text-[#2B2A33] px-3 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        วางลิงก์รูป
                      </button>

                      {q.questionImage && (
                        <button
                          type="button"
                          onClick={() => handleUpdateQuestion(qIdx, 'questionImage', undefined)}
                          className="px-2.5 py-1.5 rounded-xl bg-red-100 text-red-700 border-2 border-[#2B2A33] font-extrabold text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบรูปโจทย์
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Question Image Preview Box */}
                  <div className="lg:col-span-4">
                    {q.questionImage ? (
                      <div className="relative rounded-2xl border-3 border-[#2B2A33] bg-zinc-50 p-2 flex flex-col items-center">
                        <img
                          src={q.questionImage}
                          alt={`รูปประกอบโจทย์ข้อที่ ${qIdx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-28 w-auto object-contain rounded-xl"
                        />
                        <span className="text-[11px] font-bold text-emerald-700 mt-1">
                          ✔ มีรูปประกอบโจทย์แล้ว
                        </span>
                      </div>
                    ) : (
                      <div className="h-28 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 flex flex-col items-center justify-center text-zinc-400 text-xs font-bold p-3 text-center">
                        <ImagePlus className="w-6 h-6 mb-1 opacity-60" />
                        <span>ยังไม่มีรูปประกอบโจทย์ (ไม่บังคับ)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Inline URL Input Bar if active for this question */}
                {urlInputTarget && urlInputTarget.qIdx === qIdx && (
                  <div className="p-3 rounded-xl bg-sky-50 border-2 border-[#2B2A33] flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#2B2A33]">
                      🔗 วาง URL รูปภาพสำหรับ{' '}
                      {urlInputTarget.type === 'QUESTION'
                        ? 'ตัวโจทย์'
                        : `ตัวเลือก ${COLOR_CONFIGS[urlInputTarget.optIdx].nameTh}`}
                      :
                    </span>
                    <input
                      type="url"
                      value={tempUrlValue}
                      onChange={(e) => setTempUrlValue(e.target.value)}
                      placeholder="https://example.com/image.png"
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border-2 border-[#2B2A33] bg-white text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => applyImageToTarget(urlInputTarget, tempUrlValue)}
                      className="px-3 py-1.5 rounded-lg bg-[#168A4A] text-white border-2 border-[#2B2A33] font-black text-xs"
                    >
                      ตกลง
                    </button>
                    <button
                      type="button"
                      onClick={() => setUrlInputTarget(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border-2 border-[#2B2A33] font-bold text-xs"
                    >
                      ปิด
                    </button>
                  </div>
                )}

                {/* Inline Cartoon Sticker Picker if active for this question */}
                {stickerPickerTarget && stickerPickerTarget.qIdx === qIdx && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border-3 border-[#2B2A33] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#2B2A33]">
                        🎨 เลือกสติกเกอร์การ์ตูนใส่ใน{' '}
                        {stickerPickerTarget.type === 'QUESTION'
                          ? 'ตัวโจทย์'
                          : `ตัวเลือก ${COLOR_CONFIGS[stickerPickerTarget.optIdx].nameTh}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStickerPickerTarget(null)}
                        className="text-xs font-bold text-zinc-600 underline"
                      >
                        ปิดถาดสติกเกอร์
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
                      {PRESET_CARTOON_IMAGES.map((preset) => (
                        <button
                          type="button"
                          key={preset.id}
                          onClick={() => applyImageToTarget(stickerPickerTarget, preset.url)}
                          className="p-1.5 rounded-xl bg-white border-2 border-[#2B2A33] hover:bg-[#FFD45A] transition-colors flex flex-col items-center gap-1"
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-14 h-11 object-contain rounded"
                          />
                          <span className="text-[10px] font-bold truncate max-w-full">
                            {preset.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4 Color Options + Per-Option Image Upload & Preview */}
                <div>
                  <label className="block text-xs font-extrabold text-zinc-600 mb-2">
                    ตัวเลือกคำตอบ 4 สีเรขาคณิต (คลิกปุ่มสีหน้าข้อเพื่อตั้งเป็นคำตอบที่ถูกต้อง ✔ และเพิ่มรูปในแต่ละช้อยส์ได้)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {COLOR_CONFIGS.map((cfg, optIdx) => {
                      const isCorrect = q.correctIndex === optIdx;
                      const optImg = q.optionImages?.[optIdx];
                      return (
                        <div
                          key={cfg.index}
                          className={`p-3 rounded-xl border-2 border-[#2B2A33] flex flex-col gap-2.5 ${
                            isCorrect ? 'bg-emerald-50 ring-2 ring-[#168A4A]' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuestion(qIdx, 'correctIndex', optIdx)}
                              style={{ backgroundColor: cfg.bgHex }}
                              className={`w-9 h-9 rounded-lg border-2 border-[#2B2A33] flex items-center justify-center shrink-0 font-black ${cfg.textClass}`}
                              title="คลิกตั้งเป็นข้อที่ถูกต้อง"
                            >
                              {isCorrect ? <Check className="w-5 h-5" /> : cfg.symbol}
                            </button>
                            <input
                              type="text"
                              value={q.options[optIdx]}
                              onChange={(e) => handleOptionChange(qIdx, optIdx, e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs md:text-sm font-bold bg-white focus:outline-none focus:border-[#2B2A33]"
                              placeholder={`พิมพ์คำตอบ ${cfg.nameTh}...`}
                              required
                            />
                          </div>

                          {/* Option Image Controls & Thumbnail */}
                          <div className="flex items-center justify-between gap-2 pl-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 border border-[#2B2A33] text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0">
                                <ImagePlus className="w-3 h-3" />
                                <span>อัปโหลดรูปช้อยส์</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleUploadOptionImage(qIdx, optIdx, e)}
                                  className="hidden"
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  setStickerPickerTarget({
                                    type: 'OPTION',
                                    qIdx,
                                    optIdx,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 border border-[#2B2A33] text-[11px] font-extrabold whitespace-nowrap shrink-0"
                              >
                                🎨 สติกเกอร์
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setUrlInputTarget({ type: 'OPTION', qIdx, optIdx });
                                  setTempUrlValue(optImg || '');
                                }}
                                className="px-2 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 border border-[#2B2A33] text-[11px] font-extrabold whitespace-nowrap shrink-0"
                              >
                                🔗 ลิงก์
                              </button>

                              {optImg && (
                                <button
                                  type="button"
                                  onClick={() => handleOptionImageChange(qIdx, optIdx, undefined)}
                                  className="px-2 py-1 rounded-lg bg-red-100 text-red-700 border border-[#2B2A33] text-[11px] font-extrabold whitespace-nowrap shrink-0"
                                >
                                  ลบรูป
                                </button>
                              )}
                            </div>

                            {/* Option Image Thumbnail */}
                            {optImg && (
                              <img
                                src={optImg}
                                alt={`รูปตัวเลือก ${cfg.nameTh}`}
                                referrerPolicy="no-referrer"
                                className="w-12 h-10 object-contain rounded-lg border-2 border-[#2B2A33] bg-white shrink-0"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Explanation */}
                <div>
                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) => handleUpdateQuestion(qIdx, 'explanation', e.target.value)}
                    placeholder="คำอธิบายเฉลยท้ายข้อ..."
                    className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-700"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddQuestion}
            className="w-full py-3 rounded-xl border-3 border-dashed border-[#2B2A33] bg-amber-50 hover:bg-amber-100 font-black text-sm flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            เพิ่มคำถามข้อใหม่
          </button>

          {/* Footer Save */}
          <div className="pt-4 border-t-3 border-zinc-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="gag-btn-neutral bg-white px-5 py-2.5 rounded-xl font-extrabold text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="gag-btn-neutral bg-[#168A4A] text-white px-6 py-2.5 rounded-xl font-black text-sm flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              บันทึกชุดคำถาม & รูปภาพ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
