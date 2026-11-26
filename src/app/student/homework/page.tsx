"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ReturnedGrade } from "@/lib/student-portal/grade";

type Task = {
  grade: ReturnedGrade | null;
  id: string;
  title: string;
  instructions: string;
  date: string;
  time: string;
  maxScore: number;
  version: number;
  receivedAt: string | null;
  answer: string | null;
};
type AnswerBase = { version: number; prior: string | null };
type View = {
  student: {
    student_id: string;
    classroom_id: string;
    student_name: string;
    room_name: string;
  };
  assignments: Task[];
};
const field =
  "w-full rounded-xl border border-stone-400 bg-white px-3 py-2.5 text-slate-900";
const primary =
  "rounded-xl bg-indigo-800 px-4 py-2.5 font-bold text-white disabled:opacity-60";

const thaiDeadline = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "medium",
});

function normalizeDigits(value: string) {
  return value.replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - "๐".charCodeAt(0)));
}

function dueDate(task: Task) {
  const date = new Date(task.date + "T12:00:00+07:00");
  return Number.isFinite(date.getTime()) ? thaiDeadline.format(date) : "วันที่ยังไม่ระบุ";
}

function submissionStatus(task: Task) {
  if (!task.receivedAt) return "รอส่ง";
  if (!task.grade) return "ส่งแล้ว";
  return task.grade.receipt === task.receivedAt
    ? "ครูตรวจแล้ว"
    : "ส่งฉบับแก้ไขแล้ว · ดูผลตรวจครั้งก่อน";
}

function Answer({
  task,
  student,
  refresh,
  onReceipt,
  text,
  base,
  onEdit,
}: {
  text: string;
  base: AnswerBase;
  onEdit: (value: string, base: AnswerBase) => void;
  task: Task;
  student: View["student"];
  refresh: () => Promise<void>;
  onReceipt: (id: string, answer: string, receivedAt: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const stale = base.version !== task.version || task.receivedAt !== base.prior;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || stale || !text.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/student/homework", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: task.id,
          answer: text,
          version: base.version,
          prior: base.prior,
          student: student.student_id,
          room: student.classroom_id,
        }),
      });
      if (res.status === 401) {
        await refresh();
        return;
      }
      if (res.status === 409) {
        await refresh();
        setMessage("โจทย์หรือคำตอบเปลี่ยนแล้ว ตรวจฉบับล่าสุดก่อนส่งอีกครั้ง");
        return;
      }
      if (!res.ok) throw new Error();
      const { receivedAt } = await res.json();
      if (
        typeof receivedAt !== "string" ||
        !Number.isFinite(Date.parse(receivedAt))
      )
        throw new Error();
      onReceipt(task.id, text, receivedAt);
      setMessage("รับคำตอบแล้ว");
      await refresh();
    } catch {
      setMessage("ยังยืนยันการส่งไม่ได้ คำตอบยังอยู่ในช่องนี้");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="space-y-3 rounded-2xl border border-stone-300 bg-white p-5">
      <h2 className="text-xl font-bold">{task.title}</h2>
      <p className="text-sm">
        ส่งภายใน{" "}
        {dueDate(task)}{" "}
        เวลา {task.time} น. · {task.maxScore} คะแนน
      </p>
      {task.grade && (
        <section className="rounded-xl bg-indigo-50 p-3">
          <h3 className="font-bold">
            {task.grade.receipt === task.receivedAt
              ? "ผลตรวจจากครู"
              : "ผลตรวจของคำตอบครั้งก่อน"}
          </h3>
          <p>
            {task.grade.score} / {task.grade.maxScore} คะแนน
          </p>
          {task.grade.feedback && (
            <p className="whitespace-pre-wrap">{task.grade.feedback}</p>
          )}
        </section>
      )}
      {task.instructions && (
        <p className="whitespace-pre-wrap">{task.instructions}</p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="student-homework-answer" className="block font-semibold">คำตอบ</label>
          <textarea
            id="student-homework-answer"
            className={field}
            required
            maxLength={20000}
            value={text}
            onChange={(e) => onEdit(e.target.value, base)}
            rows={3}
            disabled={busy}
          />
        </div>
        {task.receivedAt !== base.prior && (
          <p className="whitespace-pre-wrap">
            คำตอบล่าสุดที่ระบบรับไว้ · {task.answer}
          </p>
        )}
        {stale ? (
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={(event) => {
              event.preventDefault();
              onEdit(text, { version: task.version, prior: task.receivedAt });
              setMessage("ตรวจฉบับล่าสุดแล้ว กดส่งเพื่อใช้คำตอบในช่องนี้");
            }}
          >
            ตรวจฉบับล่าสุดแล้ว
          </button>
        ) : (
          <button className={primary} disabled={busy || !text.trim()}>
            {busy ? "กำลังส่ง…" : task.receivedAt ? "ส่งฉบับแก้ไข" : "ส่งคำตอบ"}
          </button>
        )}
        {task.receivedAt && (
          <p className="text-sm">
            รับเมื่อ{" "}
            {new Date(task.receivedAt).toLocaleString("th-TH", {
              timeZone: "Asia/Bangkok",
            })}
          </p>
        )}
        {message && <p role="status">{message}</p>}
      </form>
    </article>
  );
}

export default function StudentHomeworkPage() {
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "login" | "ready" | "error">(
    "loading",
  );
  const query = useSearchParams();
  const target = query.get("task") || query.get("assignId") || "";
  const linkedRoom = query.get("room");
  const roomMatches = !linkedRoom || linkedRoom === view?.student.classroom_id;
  const [draft, setDraft] = useState<{
    student: string;
    room: string;
    task: string;
    text: string;
    base: AnswerBase;
  } | null>(null);
  const activeDraft =
    draft &&
    draft.student === view?.student.student_id &&
    draft.room === view.student.classroom_id &&
    draft.task === target &&
    roomMatches
      ? draft
      : null;
  const linkedPin = query.get("pin") ?? "";
  const [pin, setPin] = useState(
    /^(\d{4}|\d{6})$/.test(linkedPin) ? linkedPin : "",
  );
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const refresh = useCallback(() => {
    const seq = ++request.current;
    return fetch("/api/student/homework", { cache: "no-store" })
      .then(async (res) => {
        if (seq !== request.current) return;
        if (res.status === 401) {
          setView(null);
          setState("login");
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!data.student?.student_id || !Array.isArray(data.assignments))
          throw new Error();
        if (seq === request.current) {
          setDraft((current) =>
            current &&
            current.student === data.student.student_id &&
            current.room === data.student.classroom_id
              ? current
              : null,
          );
          setView(data);
          setState("ready");
        }
      })
      .catch(() => {
        if (seq === request.current) setState("error");
      });
  }, []);
  useEffect(() => {
    const cancel = () => {
      request.current += 1;
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      cancel();
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  async function session(login: boolean) {
    if (busy) return;
    const entered = normalizeDigits(code.trim()).toUpperCase();
    const groups = entered.match(/^([0-9A-F]{4})(?:-|\s+)?([0-9A-F]{4})(?:-|\s+)?([0-9A-F]{4})$/);
    if (login && !groups) {
      setMessage("ตรวจรูปแบบรหัสส่วนตัวจากครู ให้ครบ 12 ตัว เช่น ABCD-1234-EF56");
      return;
    }
    setMessage("");
    setBusy(true);
    request.current++;
    try {
      const res = await fetch("/api/student/session", {
        method: login ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: login ? JSON.stringify({ pin, code: groups?.slice(1).join("-") }) : undefined,
      });
      if (!res.ok) {
        setMessage(
          res.status === 401
            ? "ตรวจ PIN ห้องและรหัสส่วนตัวอีกครั้ง"
            : res.status === 429
              ? "กรุณารอสักครู่แล้วลองใหม่"
              : login
                ? "ยังเข้าไม่ได้ ลองอีกครั้งได้"
                : "ยังออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
        );
        return;
      }
      if ((await res.json()).ok !== true) throw new Error();
      setCode("");
      if (login) await refresh();
      else {
        request.current++;
        setDraft(null);
        setView(null);
        setPin("");
        setState("login");
      }
    } catch {
      setMessage("เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen bg-[#faf6eb] px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-xl space-y-5">
        <header className="border-b-2 border-indigo-900 pb-4">
          <p className="font-black text-indigo-800">Class+</p>
          <h1 className="text-3xl font-black">การบ้านของฉัน</h1>
        </header>
        {state === "loading" && <p role="status">กำลังเปิดห้องเรียน…</p>}
        {state === "error" && (
          <div role="alert" className="space-y-3">
            <p>เปิดการบ้านไม่ได้ กรุณาตรวจการเชื่อมต่อ</p>
            <button className={primary} disabled={busy} onClick={refresh}>
              ลองอีกครั้ง
            </button>
            {view && (
              <button className="ml-4 underline" disabled={busy} onClick={() => session(false)}>
                ออกจากระบบ
              </button>
            )}
          </div>
        )}
        {state === "login" && (
          <form
            className="space-y-4 rounded-2xl border border-stone-300 bg-white p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void session(true);
            }}
          >
            {draft && <p role="status">เข้าด้วยรหัสนักเรียนเดิมเพื่อเขียนคำตอบต่อ</p>}
            <label className="block font-bold">
              PIN ห้อง
              <input
                className={field}
                required
                inputMode="numeric"
                pattern="([0-9]{4}|[0-9]{6})"
                value={pin}
                onChange={(e) => setPin(normalizeDigits(e.target.value.trim()))}
              />
            </label>
            <label className="block font-bold">
              รหัสส่วนตัวจากครู
              <input
                className={field}
                type="password"
                autoComplete="off"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button className={primary} disabled={busy}>
              {busy ? "กำลังเข้าห้อง…" : "เข้าห้องเรียน"}
            </button>
          </form>
        )}
        {view && (
          <div hidden={state !== "ready"} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>
                <strong>{view.student.student_name}</strong> ·{" "}
                {view.student.room_name}
              </p>
              <button
                className="underline"
                disabled={busy}
                onClick={() => session(false)}
              >
                ออกจากระบบ
              </button>
            </div>
            {target && (
              <>
                <a href="/student/homework" className="underline">
                  ดูงานทั้งหมดในห้อง
                </a>
                {(!roomMatches ||
                  !view.assignments.some((task) => task.id === target)) && (
                  <p>ไม่พบงานจากลิงก์นี้ในห้องของคุณ</p>
                )}
              </>
            )}
            {activeDraft &&
              !view.assignments.some((task) => task.id === target) && (
                <label className="block">
                  งานนี้ปิดรับแล้ว คัดลอกคำตอบที่พิมพ์ไว้ได้ก่อนออกจากหน้า
                  <textarea
                    className={field}
                    readOnly
                    value={activeDraft.text}
                  />
                </label>
              )}
            {!target && view.assignments.length === 0 && (
              <p>ครูยังไม่ได้เผยแพร่การบ้านในห้องนี้</p>
            )}
            {!target &&
              view.assignments.map((task) => (
                <a
                  key={task.id}
                  className="block rounded-xl border border-stone-300 bg-white p-4"
                  href={
                    "/student/homework?" +
                    new URLSearchParams({
                      task: task.id,
                      room: view.student.classroom_id,
                    })
                  }
                >
                  <strong>{task.title}</strong>
                  <span className="mt-1 block text-sm">
                    {submissionStatus(task)} · ส่งภายใน {dueDate(task)}{" "}
                    เวลา {task.time} น.
                  </span>
                </a>
              ))}
            {view.assignments
              .filter((task) => roomMatches && task.id === target)
              .map((task) => (
                <Answer
                  key={JSON.stringify([
                    view.student.classroom_id,
                    view.student.student_id,
                    task.id,
                  ])}
                  student={view.student}
                  task={task}
                  text={activeDraft?.text ?? task.answer ?? ""}
                  base={activeDraft?.base ?? {version: task.version, prior: task.receivedAt}}
                  onEdit={(text, base) =>
                    setDraft({
                      student: view.student.student_id,
                      room: view.student.classroom_id,
                      task: task.id,
                      text,
                      base,
                    })
                  }
                  refresh={refresh}
                  onReceipt={(id, answer, receivedAt) => {
                    setDraft((current) =>
                      current?.student === view.student.student_id &&
                      current.room === view.student.classroom_id &&
                      current.task === id &&
                      current.text === answer
                        ? null
                        : current,
                    );
                    setView((current) =>
                      current?.student.student_id === view.student.student_id &&
                      current.student.classroom_id === view.student.classroom_id
                        ? {
                            ...current,
                            assignments: current.assignments.map((a) =>
                              a.id === id ? { ...a, answer, receivedAt } : a,
                            ),
                          }
                        : current,
                    );
                  }}
                />
              ))}
          </div>
        )}
        {message && <p role="alert">{message}</p>}
      </div>
    </main>
  );
}
