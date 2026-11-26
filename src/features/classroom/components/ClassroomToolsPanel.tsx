"use client";
// 📌 หน้าที่: แผง "เครื่องมือห้องนี้" ด้านขวาของห้องเรียน (PHASE-1 แบบ ClassroomTable) — รวมทางลัดเป็นกลุ่มพับได้
// ทุกปุ่มเรียก callback เดิมของหน้า (ไม่มีตรรกะบันทึกในไฟล์นี้)
import Link from "next/link";
import type { ReactNode } from "react";
import { sound } from "@/lib/sound";
import { CLASSROOM_CATEGORIES, type ClassroomCategoryKey } from "./ClassroomSidebarNav";
import type { ClassroomViewMode } from "@/features/classroom/page-parts/types";

export interface ClassroomToolsPanelProps {
  isHomeroom: boolean;
  activeCategory: ClassroomCategoryKey;
  viewMode: ClassroomViewMode;
  pendingLeaveCount: number;
  onSelectCategory: (category: ClassroomCategoryKey) => void;
  onViewModeChange: (mode: ClassroomViewMode) => void;
  onOpenQr: () => void;
  onOpenLeaveReview: () => void;
  onCopyLineSummary: () => void;
  onAddStudent: () => void;
  onImportStudents: () => void;
  onOpenPhotoStudio: () => void;
  onPickRandom: () => void;
  onToggleTimer: () => void;
  onOpenActivityHub: () => void;
  onExportReport: () => void;
  onPrint: () => void;
  onOpenGradebook: () => void;
  onOpenClassSettings: () => void;
  onOpenSchedule: () => void;
  onOpenBackup: () => void;
}

const item =
  "flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 text-left text-sm text-[var(--wc-text-secondary)] no-underline hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)]";
const itemActive = "bg-[var(--wc-primary-wash)] font-semibold text-[var(--wc-primary)] hover:bg-[var(--wc-primary-wash)] hover:text-[var(--wc-primary)]";

function Group({ title, open, children, last }: { title: string; open?: boolean; children: ReactNode; last?: boolean }) {
  return (
    <details open={open} className={`group ${last ? "" : "border-b border-[var(--wc-paper-grain)] pb-1.5"}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-[var(--wc-text-muted)] transition-transform group-open:rotate-90">▸</span>
      </summary>
      <div className="flex flex-col gap-0.5 pb-1">{children}</div>
    </details>
  );
}

function Action({ onClick, children, active, title }: { onClick: () => void; children: ReactNode; active?: boolean; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active === undefined ? undefined : active}
      onClick={() => {
        sound.playPop();
        onClick();
      }}
      className={`${item} ${active ? itemActive : ""}`}
    >
      {children}
    </button>
  );
}

export function ClassroomToolsPanel(p: ClassroomToolsPanelProps) {
  const records = CLASSROOM_CATEGORIES.filter((c) => c.key !== "overview" && c.key !== "attendance" && c.key !== "assembly");
  const otherViews: Array<{ mode: ClassroomViewMode; label: string }> = [
    { mode: "grid", label: "การ์ดนักเรียน" },
    { mode: "teams", label: "แข่งทีม" },
    { mode: "mascot_stage", label: "เวทีตัวละคร 3D" },
  ];
  return (
    <aside
      aria-label="เครื่องมือห้องนี้"
      data-classroom-tools
      className="flex w-full flex-col gap-1 rounded-[20px] border border-[var(--wc-border)] bg-white p-4 shadow-[0_4px_16px_rgba(91,74,50,.06)] print:hidden xl:sticky xl:top-[88px] xl:w-[272px] xl:shrink-0"
    >
      <h2 className="m-0 mb-1.5 text-[17px] font-semibold font-[family-name:var(--font-prompt)]">เครื่องมือห้องนี้</h2>

      <Group title="เช็คชื่อ" open>
        <Action onClick={() => p.onSelectCategory("attendance")} active={p.activeCategory === "attendance"}>เช็คชื่อรายวิชา</Action>
        <Action onClick={() => p.onSelectCategory("assembly")} active={p.activeCategory === "assembly"}>เข้าแถวเช้า</Action>
        <Action onClick={p.onOpenQr}>QR ให้นักเรียนสแกนเช็คชื่อ</Action>
        <Action onClick={p.onOpenLeaveReview}>
          ตรวจใบลาออนไลน์
          {p.pendingLeaveCount > 0 && (
            <span className="ml-auto rounded-full bg-[var(--wc-danger-soft)] px-2 text-xs font-semibold text-[var(--wc-danger)] tabular-nums">{p.pendingLeaveCount}</span>
          )}
        </Action>
        <Action onClick={p.onCopyLineSummary} title="คัดลอกสรุปยอดเข้าแถวส่งกลุ่ม LINE (ข้อมูลตารางเดิม)">ส่งสรุปยอดเข้า LINE · ตารางเดิม</Action>
      </Group>

      <Group title="บันทึกอื่น ๆ" open>
        {records.map((c) => (
          <Action key={c.key} onClick={() => p.onSelectCategory(c.key)} active={p.activeCategory === c.key}>
            {c.label}
          </Action>
        ))}
      </Group>

      <Group title="สอนหน้าชั้น">
        <Action onClick={p.onPickRandom}>สุ่มชื่อ</Action>
        <Action onClick={p.onToggleTimer}>จับเวลา</Action>
        <Action onClick={p.onOpenActivityHub}>คลังกิจกรรมและเกม</Action>
        {otherViews.map((v) => (
          <Action key={v.mode} onClick={() => p.onViewModeChange(v.mode)} active={p.viewMode === v.mode}>
            {v.label}
          </Action>
        ))}
      </Group>

      <Group title="นักเรียน">
        <Action onClick={p.onAddStudent}>เพิ่มนักเรียน</Action>
        <Action onClick={p.onImportStudents}>นำเข้ารายชื่อจาก Excel</Action>
        <Action onClick={p.onOpenPhotoStudio}>รูปนักเรียน</Action>
      </Group>

      <Group title="เอกสาร">
        <Action onClick={p.onExportReport}>รายงานการเข้าเรียน / ส่งออก Excel</Action>
        <Action onClick={p.onPrint}>พิมพ์หน้านี้ (A4)</Action>
        <Action onClick={p.onOpenGradebook}>สมุดคะแนน ปพ.5</Action>
      </Group>

      <Group title="ตั้งค่าห้อง" last>
        <Action onClick={p.onOpenClassSettings}>ชื่อห้องและวิชา</Action>
        <Action onClick={p.onOpenSchedule}>ตารางสอนรายสัปดาห์</Action>
        <Link href="/dashboard/profile" className={item}>ข้อมูลครูและลายเซ็น</Link>
        <Action onClick={p.onOpenBackup}>สำรองข้อมูล</Action>
      </Group>
    </aside>
  );
}
