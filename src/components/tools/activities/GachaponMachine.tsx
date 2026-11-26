"use client";
// 📌 หน้าที่: ตู้กาชาปองรางวัล (PHASE-G3 กล่องรางวัล) — หมุนก้าน แคปซูลกลิ้งออก แตะเปิด ลุ้นรางวัล
// - รายชื่อจากห้องจริง (props.students) ไม่มีนักเรียนตัวอย่าง · รางวัลแก้ได้ เก็บร่างตามบัญชี/ห้อง (draftKey)
// - รางวัล "+N ดาว" ให้ดาวผ่าน onAwardStudent (ใบรับจาก /api/classroom/points) ลองซ้ำใช้ mutationId เดิม
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dices, Gift, Maximize2, Minimize2, Star, Volume2, VolumeX } from "lucide-react";
import { ArcadeStage } from "@/components/arcade/ArcadeStage";
import { ARCADE_SLICES, arcadeBtn, arcadeSize, stageIconBtn, prefersReducedMotion } from "@/components/arcade/arcade";
import { useTrauma } from "@/components/arcade/useTrauma";
import { isAudioMuted, setGlobalMuted } from "./activityAudio";

interface GachaStudent {
  id: string;
  name: string;
  number?: number;
}

type Phase = "idle" | "turning" | "dropped" | "opened";

const REWARD_PRESETS: Array<{ id: string; label: string; items: string[] }> = [
  { id: "stars", label: "คำชม & พลังบวก", items: ["ครูชมหน้าห้อง", "เพื่อนปรบมือให้", "ได้สติกเกอร์", "ได้ยืนโพสท่าฮีโร่", "เป็นหัวหน้าทีมรอบหน้า", "แจ็กพอต! เลือกรางวัลเอง"] },
  {
    id: "class",
    label: "สิทธิพิเศษในห้อง",
    items: ["เลือกที่นั่งเองหนึ่งวัน", "เป็นผู้ช่วยครูหนึ่งคาบ", "ได้เลือกเพลงช่วงพัก", "ยกเว้นการบ้าน 1 ข้อ", "ได้สติกเกอร์พิเศษ", "ได้ยืนพักก่อนเพื่อน 1 นาที"],
  },
  {
    id: "fun",
    label: "ภารกิจสนุก",
    items: ["เต้นท่าเด็ด 5 วินาที", "ชมเพื่อน 3 คน", "เล่ามุกตลก 1 มุก", "ทำท่าซูเปอร์ฮีโร่", "ร้องเพลง 1 ท่อน", "ปรบมือให้ทั้งห้อง!"],
  },
];

const SFX = {
  tick: "/sounds/circus-wheel/tick.wav",
  whoosh: "/sounds/circus-wheel/whoosh.mp3",
  pop: "/sounds/circus-wheel/pointer-pop.mp3",
  reveal: "/sounds/circus-wheel/reveal.wav",
  win: "/sounds/circus-wheel/victory.mp3",
  kaching: "/sounds/circus-wheel/kaching.mp3",
};

/** "+3 ดาว" → 3 (ใช้ให้ดาวจริง) */
export function starsInReward(text: string): number | null {
  const m = /\+\s*(\d{1,2})\s*ดาว/.exec(text);
  return m ? Number(m[1]) : null;
}

function readDraft(key: string | null | undefined): string {
  if (!key || typeof window === "undefined") return REWARD_PRESETS[0].items.join("\n");
  try {
    return window.localStorage.getItem(key) ?? REWARD_PRESETS[0].items.join("\n");
  } catch {
    return REWARD_PRESETS[0].items.join("\n");
  }
}

// แคปซูลกองที่ก้นโดม (ตำแหน่งคงที่ ไม่สุ่มตอน render): 3 แถว 6/5/4 เม็ด
const DOME_CAPS = [6, 5, 4].flatMap((count, row) =>
  Array.from({ length: count }, (_, i) => {
    const idx = row * 6 + i;
    return {
      x: 8 + row * 6.5 + i * (84 - row * 13) / count,
      y: 66 - row * 15,
      c: ARCADE_SLICES[(idx * 3) % ARCADE_SLICES.length].fill,
      r: (idx * 47) % 360,
    };
  })
);

function Capsule({ color, size = 64, open = false }: { color: string; size?: number; open?: boolean }) {
  return (
    <div className="relative" style={{ width: size, height: size }} aria-hidden="true">
      <motion.div
        className="absolute inset-x-0 top-0 h-1/2 rounded-t-full border-[3px] border-b-[1.5px] border-[#2B2A33]"
        style={{ background: color }}
        animate={open ? { y: -size * 0.6, rotate: -28, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <span className="absolute left-[20%] top-[24%] h-[30%] w-[22%] rounded-full bg-white/70" />
      </motion.div>
      <motion.div
        className="absolute inset-x-0 bottom-0 h-1/2 rounded-b-full border-[3px] border-t-[1.5px] border-[#2B2A33] bg-white"
        animate={open ? { y: size * 0.4, rotate: 20, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      />
    </div>
  );
}

export function GachaponMachine({
  isOpen,
  onClose,
  students = [],
  onAwardStudent,
  draftKey,
  roomControls,
  embedded = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  students?: GachaStudent[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId?: string) => Promise<boolean | void> | void;
  draftKey?: string | null;
  roomControls?: React.ReactNode;
  embedded?: boolean;
}) {
  const [rewardsText, setRewardsText] = useState(() => readDraft(draftKey));
  const rewards = useMemo(() => rewardsText.split("\n").map((s) => s.trim()).filter(Boolean), [rewardsText]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [prize, setPrize] = useState<string | null>(null);
  const [capColor, setCapColor] = useState(ARCADE_SLICES[0].fill);
  const [studentId, setStudentId] = useState("");
  const [muted, setMuted] = useState(() => isAudioMuted());
  const [fullscreen, setFullscreen] = useState(false);
  const [awarding, setAwarding] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const pending = useRef<{ studentId: string; delta: number; mutationId: string } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const timers = useRef<number[]>([]);
  const { ref: machineRef, shake } = useTrauma<HTMLDivElement>({ maxOffset: 14, maxRoll: 2.4 });
  const student = students.find((s) => s.id === studentId) ?? null;
  const stars = prize ? starsInReward(prize) : null;

  useEffect(() => {
    if (!draftKey) return;
    try {
      window.localStorage.setItem(draftKey, rewardsText);
    } catch {
      /* เล่นต่อในหน่วยความจำได้ */
    }
  }, [draftKey, rewardsText]);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);

  const play = useCallback(
    (name: keyof typeof SFX, volume = 0.6) => {
      if (muted || isAudioMuted()) return;
      try {
        const a = new Audio(SFX[name]);
        a.volume = volume;
        void a.play().catch(() => {});
      } catch {
        /* เบราว์เซอร์บล็อกเสียง */
      }
    },
    [muted]
  );

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const turn = useCallback(() => {
    if (phase === "turning" || rewards.length === 0) return;
    setFeedback(null);
    pending.current = null;
    setPrize(rewards[Math.floor(Math.random() * rewards.length)]);
    setCapColor(ARCADE_SLICES[Math.floor(Math.random() * ARCADE_SLICES.length)].fill);
    setPhase("turning");
    play("whoosh", 0.5);
    shake(0.3);
    const fast = prefersReducedMotion();
    for (let i = 0; i < 6; i++) later(fast ? 0 : 160 * i, () => play("tick", 0.35));
    later(fast ? 200 : 1250, () => {
      setPhase("dropped");
      play("pop", 0.7);
      shake(0.45);
    });
  }, [phase, rewards, play, shake]);

  const openCapsule = useCallback(() => {
    if (phase !== "dropped") return;
    setPhase("opened");
    play("reveal", 0.7);
    later(380, () => {
      play("win", 0.6);
      shake(0.8);
      const colors = ARCADE_SLICES.slice(0, 4).map((c) => c.fill).concat("#FFFFFF");
      confetti({ particleCount: 130, spread: 100, startVelocity: 46, origin: { y: 0.55 }, colors, zIndex: 100030 });
    });
  }, [phase, play, shake]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT")) return;
      if (e.code !== "Space") return;
      e.preventDefault();
      if (phase === "dropped") openCapsule();
      else turn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, phase, openCapsule, turn]);

  const award = async () => {
    if (!student || !stars || !onAwardStudent || awarding) return;
    const old = pending.current;
    const mutationId = old && old.studentId === student.id && old.delta === stars ? old.mutationId : crypto.randomUUID();
    pending.current = { studentId: student.id, delta: stars, mutationId };
    setAwarding(true);
    try {
      const ok = await onAwardStudent(student.id, stars, `ตู้กาชาปอง: ${prize}`, mutationId);
      if (ok === false) throw new Error("unconfirmed");
      pending.current = null;
      setFeedback({ ok: true, text: `บันทึกแล้ว +${stars} ดาว ให้ ${student.name}` });
      play("kaching", 0.8);
    } catch {
      setFeedback({ ok: false, text: "ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง" });
    } finally {
      setAwarding(false);
    }
  };

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
      setFullscreen(true);
    } else {
      void document.exitFullscreen?.().catch(() => {});
      setFullscreen(false);
    }
  };

  const applyPreset = (items: string[]) => {
    if (rewardsText.trim() && rewardsText.trim() !== items.join("\n") && !window.confirm("แทนที่รายการรางวัลด้วยชุดนี้?")) return;
    setRewardsText(items.join("\n"));
  };

  if (!isOpen) return null;

  return (
    <ArcadeStage
      stageRef={stageRef}
      embedded={embedded}
      tone="berry"
      title="ตู้กาชาปองรางวัล"
      badge={`${rewards.length} รางวัล`}
      subtitle="หมุนก้าน แคปซูลกลิ้งออก แตะเปิดลุ้นรางวัล — กด Spacebar ได้"
      icon={<span aria-hidden="true">🎁</span>}
      actions={
        <>
          <button
            type="button"
            className={stageIconBtn}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setGlobalMuted(next);
            }}
            aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"}
            title={muted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" className={stageIconBtn} onClick={toggleFullscreen} aria-label="ขยายเต็มจอ" title="ขยายเต็มจอ">
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          {!embedded && (
            <button type="button" className={`${stageIconBtn} !bg-[#FBE5E8]`} onClick={onClose} aria-label="ปิด">
              ✕
            </button>
          )}
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ─── ตู้ ─── */}
        <div className="flex flex-col items-center justify-start gap-4 pt-2 lg:justify-center lg:pt-0">
          <div ref={machineRef} className="relative w-[min(82vw,360px)] select-none" data-gacha-phase={phase}>
            {/* โดมแก้ว */}
            <div className="relative mx-auto aspect-square w-[88%] overflow-hidden rounded-full border-[5px] border-[#2B2A33] bg-[radial-gradient(circle_at_32%_28%,#FFFFFF_0%,#EAF3FF_45%,#CFE0F7_100%)] shadow-[inset_0_-14px_0_rgba(43,42,51,.12)]">
              {DOME_CAPS.map((c, i) => (
                <motion.div
                  key={i}
                  className="absolute"
                  style={{ left: `${c.x}%`, top: `${c.y}%`, rotate: c.r }}
                  animate={phase === "turning" ? { x: [0, 8, -10, 6, 0], y: [0, -16, 6, -8, 0], rotate: [c.r, c.r + 90, c.r - 40, c.r + 30, c.r] } : { x: 0, y: 0 }}
                  transition={{ duration: 0.55, repeat: phase === "turning" ? Infinity : 0, delay: (i % 5) * 0.05 }}
                >
                  <Capsule color={c.c} size={44} />
                </motion.div>
              ))}
              <div className="pointer-events-none absolute left-[14%] top-[10%] h-[22%] w-[18%] rounded-full bg-white/80 blur-[2px]" />
            </div>
            {/* ตัวตู้ */}
            <div className="relative -mt-5 rounded-[28px] border-[5px] border-[#2B2A33] bg-gradient-to-b from-[#F0566A] to-[#C42A40] px-5 pb-6 pt-8 shadow-[0_10px_0_#2B2A33]">
              <div className="mx-auto mb-3 w-fit rounded-xl border-[3px] border-[#2B2A33] bg-[#FFD45A] px-4 py-1 text-center text-lg font-extrabold font-[family-name:var(--font-prompt)]">
                กาชาปอง ★
              </div>
              <div className="flex items-center justify-between gap-3">
                {/* ช่องรับแคปซูล */}
                <div className="relative grid h-24 w-28 place-items-center rounded-2xl border-[4px] border-[#2B2A33] bg-[#2B2A33]/85">
                  <AnimatePresence>
                    {(phase === "dropped" || phase === "opened") && (
                      <motion.button
                        type="button"
                        key="cap"
                        onClick={openCapsule}
                        aria-label="แตะเพื่อเปิดแคปซูล"
                        initial={{ y: -90, rotate: -180, scale: 0.6 }}
                        animate={{ y: [-90, 8, -14, 0], rotate: 0, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.7, times: [0, 0.55, 0.78, 1] }}
                        className="cursor-pointer"
                      >
                        <Capsule color={capColor} size={66} open={phase === "opened"} />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
                {/* ก้านหมุน */}
                <motion.button
                  type="button"
                  onClick={turn}
                  disabled={phase === "turning" || rewards.length === 0}
                  aria-label="หมุนก้านตู้กาชาปอง"
                  title="หมุนก้าน (Spacebar)"
                  animate={phase === "turning" ? { rotate: 720 } : { rotate: 0 }}
                  transition={phase === "turning" ? { duration: 1.2, ease: [0.3, 0.1, 0.2, 1] } : { duration: 0 }}
                  className="relative grid h-24 w-24 cursor-pointer place-items-center rounded-full border-[5px] border-[#2B2A33] bg-[#FFD45A] shadow-[0_6px_0_#2B2A33] disabled:cursor-wait"
                >
                  <span className="absolute h-4 w-[78%] rounded-full border-[3px] border-[#2B2A33] bg-white" />
                  <span className="absolute h-7 w-7 rounded-full border-[3px] border-[#2B2A33] bg-[#D93348]" />
                </motion.button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {phase === "dropped" ? (
              <button type="button" onClick={openCapsule} className={`${arcadeBtn.yellow} ${arcadeSize.xl}`}>
                <Gift className="h-6 w-6" />
                เปิดแคปซูล! (Spacebar)
              </button>
            ) : (
              <button type="button" onClick={turn} disabled={phase === "turning" || rewards.length === 0} className={`${arcadeBtn.red} ${arcadeSize.xl}`}>
                <Dices className="h-6 w-6" />
                {phase === "turning" ? "กำลังหมุน…" : rewards.length === 0 ? "ใส่รางวัลก่อน" : "หมุนกาชาปอง! (Spacebar)"}
              </button>
            )}
          </div>
        </div>

        {/* ─── แผงตั้งค่า ─── */}
        <aside className="flex flex-col gap-3 rounded-[22px] border-[3px] border-[#2B2A33] bg-white p-4 shadow-[0_6px_0_#2B2A33]">
          <span className="text-base font-extrabold font-[family-name:var(--font-prompt)]">ใครได้หมุน</span>
          {roomControls}
          <div className="flex gap-2">
            <select
              aria-label="นักเรียนที่หมุนกาชาปอง"
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                setFeedback(null);
                pending.current = null;
              }}
              disabled={students.length === 0}
              className="h-11 min-w-0 flex-1 rounded-xl border-2 border-[var(--wc-border)] bg-white px-2.5 text-sm font-semibold outline-none focus:border-[var(--wc-primary)]"
            >
              <option value="">{students.length ? "— ไม่ระบุ (เล่นทั้งห้อง) —" : "ยังไม่มีรายชื่อห้อง"}</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.number ? `${s.number}. ` : ""}
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={students.length === 0}
              onClick={() => {
                const s = students[Math.floor(Math.random() * students.length)];
                if (s) setStudentId(s.id);
              }}
              className={`${arcadeBtn.yellow} min-h-11 px-3 text-sm`}
            >
              สุ่มคน
            </button>
          </div>

          <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">ชุดรางวัลสำเร็จรูป</span>
          <div className="flex flex-wrap gap-1.5">
            {REWARD_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.items)}
                className="min-h-9 cursor-pointer rounded-full border-2 border-[#2B2A33] bg-[var(--wc-paper)] px-3 text-sm font-semibold hover:bg-[#FFF3CF]"
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">รางวัลในตู้ (1 บรรทัด = 1 แคปซูล)</span>
            <textarea
              value={rewardsText}
              onChange={(e) => setRewardsText(e.target.value)}
              rows={7}
              className="w-full resize-none rounded-2xl border-2 border-[var(--wc-border)] bg-[var(--wc-paper)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--wc-primary)] focus:bg-white"
            />
          </label>
        </aside>
      </div>

      {/* ─── ผลรางวัล ─── */}
      <AnimatePresence>
        {phase === "opened" && prize && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-center justify-center bg-[rgba(43,42,51,.5)] p-4 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-label="รางวัลจากตู้กาชาปอง"
              initial={{ scale: 0.3, rotate: 8, y: 50 }}
              animate={{ scale: 1, rotate: 0, y: 0 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 15, delay: 0.25 }}
              className="relative w-full max-w-md overflow-hidden rounded-[28px] border-4 border-[#2B2A33] bg-white p-6 text-center shadow-[0_10px_0_#2B2A33]"
            >
              <div aria-hidden="true" className="wc-wash -left-14 -top-14 h-44 w-60" style={{ background: "var(--wc-wash-lilac)", opacity: 0.7 }} />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] px-3.5 py-1 text-sm font-extrabold font-[family-name:var(--font-prompt)]">
                  {student ? `${student.name} ได้รับ…` : "รางวัลคือ…"}
                </span>
                <motion.p
                  initial={{ scale: 0.2, opacity: 0 }}
                  animate={{ scale: [0.2, 1.2, 0.95, 1], opacity: 1 }}
                  transition={{ duration: 0.7, times: [0, 0.45, 0.75, 1], delay: 0.35 }}
                  className="my-5 break-words text-4xl font-extrabold leading-tight font-[family-name:var(--font-prompt)]"
                  style={{ textShadow: "3px 3px 0 #FFD45A" }}
                >
                  {prize}
                </motion.p>
                {stars && onAwardStudent && (
                  <div className="mb-4 flex flex-col items-center gap-2">
                    {student ? (
                      <button type="button" onClick={() => void award()} disabled={awarding} className={`${arcadeBtn.green} ${arcadeSize.lg}`}>
                        <Star className="h-5 w-5" />
                        {awarding ? "กำลังบันทึก…" : `ให้ +${stars} ดาว แก่ ${student.name}`}
                      </button>
                    ) : (
                      <p className="m-0 text-sm text-[var(--wc-text-secondary)]">เลือก “ใครได้หมุน” เพื่อบันทึกดาวเข้าห้องเรียน</p>
                    )}
                    {feedback && (
                      <p role={feedback.ok ? "status" : "alert"} className={`m-0 text-sm font-bold ${feedback.ok ? "text-[var(--wc-success)]" : "text-[var(--wc-danger)]"}`}>
                        {feedback.text}
                      </p>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPhase("idle");
                    setPrize(null);
                  }}
                  className={`${arcadeBtn.red} ${arcadeSize.lg} w-full`}
                >
                  หมุนแคปซูลต่อไป 🔄
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ArcadeStage>
  );
}
