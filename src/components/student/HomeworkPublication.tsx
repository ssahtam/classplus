"use client";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ReturnedGrade } from "@/lib/student-portal/grade";

type Mark = { score: number | null; feedback?: string; submittedAt?: string };
type Content = {
  title: string;
  instructions: string;
  date: string;
  time: string;
  maxScore: number;
};
export type PublishedAnswer = {
  grade: ReturnedGrade | null;
  studentId: string;
  name: string;
  number: number;
  answer: string;
  receivedAt: string;
  status: "late" | "on_time";
};
type Publication = Content & {
  version: number;
  withdrawn: boolean;
  answers: PublishedAnswer[];
};

function matchesContent(publication: Publication, content: Content) {
  return (Object.keys(content) as (keyof Content)[]).every(key => publication[key] === content[key]);
}

export function HomeworkPublication({
  room,
  id,
  content,
  onAnswers,
  onDeleteDraft,
  marks,
}: {
  room: string;
  id: string;
  content: Content;
  onDeleteDraft: () => void;
  marks?: Record<string, Mark>;
  onAnswers: (answers: PublishedAnswer[]) => void;
}) {
  const url =
    "/api/student/homework/publication?" + new URLSearchParams({ room, id });
  const [roomPin, setRoomPin] = useState("");
  const params = new URLSearchParams({ task: id, room });
  if (roomPin) params.set("pin", roomPin);
  const studentPath = "/student/homework?" + params;
  const [published, setPublished] = useState<Publication | null | undefined>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const mounted = useRef(false);
  const load = useCallback(() => {
    const seq = ++request.current;
    return fetch(url, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        const publication: Publication | null = data.publication;
        if (data.enabled !== true || (publication !== null &&
          (!Number.isInteger(publication?.version) || !Array.isArray(publication?.answers)))) throw new Error();
        if (!mounted.current || seq !== request.current) return;
        setRoomPin(typeof data.pin === "string" && /^(?:[0-9]{4}|[0-9]{6})$/.test(data.pin) ? data.pin : "");
        setPublished(publication);
        if (publication) onAnswers(publication.answers);
        return publication;
      })
      .catch(() => {
        if (!mounted.current || seq !== request.current) return;
        setPublished(undefined);
        setMessage("อ่านฉบับที่เผยแพร่ไม่ได้ กรุณาโหลดอีกครั้ง");
      });
  }, [url, onAnswers]);
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);
  const same = published && matchesContent(published, content);
  async function returnGrade(answer: PublishedAnswer, mark: Mark) {
    if (!published || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student: answer.studentId,
          receipt: answer.receivedAt,
          version: published.version,
          gradeVersion: answer.grade?.version ?? 0,
          score: mark.score,
          feedback: mark.feedback ?? "",
        }),
      });
      if (res.status === 409) {
        if (await load() !== undefined) setMessage("งาน คำตอบ หรือคะแนนเปลี่ยนแล้ว ตรวจฉบับล่าสุดก่อนคืนคะแนน");
        return;
      }
      if (!res.ok) throw new Error();
      const { version } = await res.json();
      const latest = await load();
      if (latest === undefined) return;
      const current = latest?.answers.find(a => a.studentId === answer.studentId);
      const grade = current?.grade;
      if (!grade || version !== (answer.grade?.version ?? 0) + 1 || grade.version !== version ||
          current?.receivedAt !== answer.receivedAt || grade.receipt !== answer.receivedAt ||
          grade.maxScore !== published.maxScore || grade.score !== mark.score || grade.feedback !== (mark.feedback ?? "")) {
        setMessage("ผลล่าสุดไม่ตรงกับคะแนนที่ส่ง กรุณาตรวจคำตอบและคะแนนอีกครั้ง");
        return;
      }
      setMessage("คืนคะแนนให้ " + answer.name + " แล้ว");
    } catch {
      setPublished(undefined);
      setMessage("ยังยืนยันการคืนคะแนนไม่ได้ โหลดฉบับล่าสุดเพื่อตรวจอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }
  async function updatePublication(withdraw: boolean) {
    if (published === undefined || busy) return;
    if (
      withdraw &&
      !window.confirm(
        "ถอนงานจากห้องนักเรียน? คำตอบที่ได้รับจะยังอยู่ และคุณครูเปิดงานอีกครั้งได้",
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(url, {
        method: withdraw ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          withdraw
            ? { expected: published?.version }
            : { ...content, expected: published?.version ?? 0 },
        ),
      });
      if (res.status === 409) {
        if (await load() !== undefined) setMessage("มีฉบับใหม่แล้ว ตรวจรายละเอียดก่อนทำรายการอีกครั้ง");
        return;
      }
      if (!res.ok) throw new Error();
      const { version } = await res.json();
      const latest = await load();
      if (latest === undefined) return;
      if (!latest || version !== (published?.version ?? 0) + 1 || latest.version !== version ||
          latest.withdrawn !== withdraw || (!withdraw && !matchesContent(latest, content))) {
        setMessage("สถานะงานเปลี่ยนแล้ว กรุณาตรวจฉบับล่าสุดอีกครั้ง");
        return;
      }
      setMessage(withdraw ? "ถอนงานแล้ว" : "เผยแพร่แล้ว");
    } catch {
      setMessage(
        "ยังยืนยันการเปลี่ยนแปลงไม่ได้ โหลดฉบับล่าสุดเพื่อตรวจอีกครั้ง",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2 rounded-xl border border-indigo-200 bg-white p-3 text-sm">
      <h3 className="font-bold">การบ้านในห้องนักเรียน</h3>
      {published && !same && (
        <details>
          <summary>ดูโจทย์ฉบับที่บันทึกไว้</summary>
          <p className="whitespace-pre-wrap">
            {published.title} · {published.date} {published.time} ·{" "}
            {published.maxScore} คะแนน{"\n"}
            {published.instructions}
          </p>
        </details>
      )}
      {published?.withdrawn && <p>ถอนงานแล้ว · คำตอบเดิมยังอยู่</p>}
      {published === null && (
        <button
          type="button"
          className="underline"
          disabled={busy}
          onClick={onDeleteDraft}
        >
          ลบฉบับร่าง
        </button>
      )}
      {(!same || published?.withdrawn) && published !== undefined && (
        <button
          className="rounded-lg bg-indigo-800 px-3 py-2 text-white"
          disabled={busy}
          onClick={() => updatePublication(false)}
        >
          {published?.withdrawn
            ? "เผยแพร่งานนี้อีกครั้ง"
            : published
              ? "เผยแพร่ฉบับแก้ไข"
              : "เผยแพร่ให้นักเรียน"}
        </button>
      )}
      {published && (
        <>
          {!published.withdrawn && (
            <>
              <a
                className="block underline"
                href={studentPath}
                target="_blank"
                rel="noreferrer"
              >
                เปิดลิงก์งานสำหรับนักเรียน
              </a>
              <button
                type="button"
                className="underline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      new URL(studentPath, window.location.origin).href,
                    );
                    setMessage("คัดลอกลิงก์แล้ว");
                  } catch {
                    setMessage(
                      "คัดลอกอัตโนมัติไม่ได้ กดค้างหรือคลิกขวาที่ลิงก์เพื่อคัดลอก",
                    );
                  }
                }}
              >
                คัดลอกลิงก์ให้นักเรียน
              </button>
              <button
                type="button"
                className="underline"
                disabled={busy}
                onClick={() => updatePublication(true)}
              >
                ถอนงานจากห้องนักเรียน
              </button>
            </>
          )}
          <details>
            <summary>คำตอบและการคืนคะแนน ({published.answers.length})</summary>
            {published.answers.map((a) => {
              const mark = marks?.[a.studentId];
              const canReturn =
                !published.withdrawn &&
                published.maxScore === content.maxScore &&
                mark &&
                mark.submittedAt === a.receivedAt &&
                mark.score != null &&
                Number.isFinite(mark.score) &&
                mark.score >= 0 &&
                mark.score <= published.maxScore &&
                (mark.feedback ?? "").length <= 4000;
              const returned =
                a.grade?.receipt === a.receivedAt &&
                a.grade?.score === mark?.score &&
                a.grade?.maxScore === published.maxScore &&
                a.grade?.feedback === (mark?.feedback ?? "");
              return (
                <div className="space-y-1 border-t py-2" key={a.studentId}>
                  <strong>
                    {a.number}. {a.name}
                  </strong>
                  <p className="whitespace-pre-wrap">{a.answer}</p>
                  {a.grade && (
                    <p className="whitespace-pre-wrap">
                      คืนแล้ว {a.grade.score} / {a.grade.maxScore} คะแนน
                      {a.grade.receipt !== a.receivedAt && " (คำตอบครั้งก่อน)"}
                      {a.grade.feedback && " · " + a.grade.feedback}
                    </p>
                  )}
                  {canReturn && !returned && (
                    <div>
                      {mark.feedback && (
                        <p className="whitespace-pre-wrap">
                          คำแนะนำที่จะส่ง · {mark.feedback}
                        </p>
                      )}
                      <button
                        type="button"
                        className="underline"
                        disabled={busy}
                        onClick={() => returnGrade(a, mark)}
                      >
                        คืน {mark.score} / {published.maxScore} คะแนนให้{" "}
                        {a.name}
                      </button>
                    </div>
                  )}
                  {!published.withdrawn && !canReturn && !a.grade && (
                    <p>กรอกคะแนนในช่องตรวจงานของนักเรียนก่อนคืนผล</p>
                  )}
                </div>
              );
            })}
          </details>
        </>
      )}
      <button
        className="underline"
        disabled={busy}
        onClick={() => {
          setMessage("");
          void load();
        }}
      >
        โหลดฉบับล่าสุด
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
