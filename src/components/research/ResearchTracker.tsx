"use client";
// 📌 หน้าที่: ตัวเก็บสถิติวิจัยในทุกหน้า /dashboard — อ่านความยินยอม, นับการเปิดหน้าตามหมวดเมนู, ชวนตอบ SUS หลังใช้ครบ 14 วัน
// ไม่ยินยอม / ระบบยังไม่เปิด → ไม่ทำอะไรและไม่แสดงอะไร
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuthUserId } from "@/lib/auth-identity";
import { initResearch, trackResearch, useResearch, hasAnsweredSus } from "@/lib/research/client";
import { researchSectionFor, SUS_AFTER_DAYS } from "@/lib/research/config";
import { SusSurveyModal } from "./SusSurveyModal";

const SNOOZE_KEY = "classplus_research_sus_snooze";

export function ResearchTracker() {
  const userId = useAuthUserId();
  const pathname = usePathname() || "/dashboard";
  const research = useResearch();
  const [askSus, setAskSus] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);

  useEffect(() => {
    void initResearch(userId);
  }, [userId]);

  const section = researchSectionFor(pathname);
  useEffect(() => {
    if (research.status === "active") trackResearch("page_view", { section });
  }, [section, research.status]);

  // ชวนตอบ SUS: ยินยอมมาแล้ว ≥ 14 วัน, ยังไม่ตอบ, ไม่ได้กด "ไว้ทีหลัง" ใน 3 วันที่ผ่านมา
  const decidedAt = research.row?.decided_at;
  useEffect(() => {
    if (research.status !== "active" || !decidedAt) return;
    if (Date.now() - new Date(decidedAt).getTime() < SUS_AFTER_DAYS * 864e5) return;
    try {
      const snooze = Number(localStorage.getItem(SNOOZE_KEY) || 0);
      if (Date.now() < snooze) return;
    } catch {
      /* ไม่มี storage ก็ถามได้ */
    }
    let alive = true;
    void hasAnsweredSus().then((answered) => {
      if (alive && answered === false) setAskSus(true);
    });
    return () => {
      alive = false;
    };
  }, [research.status, decidedAt]);

  if (!askSus) return null;
  const later = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + 3 * 864e5));
    } catch {
      /* ignore */
    }
    setAskSus(false);
  };

  return (
    <>
      {!surveyOpen && (
        <div
          role="dialog"
          aria-label="ชวนตอบแบบสอบถาม"
          data-testid="sus-invite"
          className="fixed bottom-24 right-4 z-[60] w-[min(340px,calc(100vw-32px))] rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-lg md:bottom-6"
        >
          <p className="text-sm font-semibold text-[var(--wc-text-primary)]">ช่วยตอบแบบสอบถาม 10 ข้อ (ประมาณ 2 นาที)</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--wc-text-secondary)]">
            ความเห็นของคุณครูช่วยพัฒนา Class+ และใช้ในงานวิจัยโครงงาน แบบไม่ระบุตัวตน
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setSurveyOpen(true)}
              className="min-h-10 flex-1 rounded-xl bg-[var(--wc-primary)] px-3 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)]"
            >
              ตอบเลย
            </button>
            <button
              type="button"
              onClick={later}
              className="min-h-10 rounded-xl border border-[var(--wc-border)] px-3 text-sm font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
            >
              ไว้ทีหลัง
            </button>
          </div>
        </div>
      )}
      {surveyOpen && (
        <SusSurveyModal
          onClose={(done) => {
            setSurveyOpen(false);
            if (done) setAskSus(false);
            else later();
          }}
        />
      )}
    </>
  );
}
