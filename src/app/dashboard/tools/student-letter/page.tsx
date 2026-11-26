"use client";
// 📌 หน้าที่: หนังสือลาและขออนุญาตของนักเรียน (ผู้ปกครองยื่น) — PHASE-1 แบบ Documents (ผู้ใช้อนุมัติ)
// - ฟอร์มซ้าย · พรีวิว A4 ขวา (Sarabun 16pt) · พิมพ์/PDF และ Word ใช้เนื้อหาชุดเดียว (`lib/student-letter/letter.ts`)
// - เลือกนักเรียนจากห้องจริงของบัญชี (Roster contract) แล้วเติมชื่อ/ชั้น/เลขที่ให้ — แก้ต่อได้ ไม่มีข้อมูลตัวอย่าง
// - ไม่บันทึกลงตารางเช็คชื่อ (ผู้ใช้เลือกยังไม่ทำ) · ร่างเก็บในเครื่องนี้เท่านั้น
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileDown, Printer, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { listStudents, type RosterRoom, type RosterStudent } from "@/lib/roster";
import { useActiveRoom } from "@/lib/room-context/use-active-room";
import { thaiToday } from "@/lib/room-context/active-room";
import { buildLetter, KIND_LABEL, type LetterInput, type LetterKind } from "@/lib/student-letter/letter";
import { buildLetterDocx } from "@/lib/student-letter/letter-docx";
import { trackResearch } from "@/lib/research/client";

const DRAFT_KEY = "classplus_student_letter_draft_v2";
const FONTS = ["TH Sarabun New", "Sarabun", "TH Sarabun IT๙", "TH Sarabun PSK"] as const;
type LetterFont = (typeof FONTS)[number];
const SHEET_W = 595; // px = 210 มม. (1 มม. ≈ 2.83 px) · ตัวอักษร 16pt = 16px ที่สเกลนี้

const heading = "font-[family-name:var(--font-prompt)]";
const field =
  "h-11 w-full rounded-xl border border-[var(--wc-border)] bg-white px-3 text-[15px] text-[var(--wc-text-primary)] outline-none focus:border-[var(--wc-primary)] focus:shadow-[0_0_0_4px_rgba(61,90,214,.15)] disabled:bg-[var(--wc-paper-grain)]";
const label = "text-sm font-semibold text-[var(--wc-text-secondary)]";
const hint = "text-xs text-[var(--wc-text-muted)]";
const btn =
  "wc-btn inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-50";

const supabase = createClient();

function emptyForm(): LetterInput {
  const today = thaiToday();
  return {
    kind: "sick",
    studentName: "",
    className: "",
    studentNo: "",
    startDate: today,
    endDate: today,
    timeFrom: "",
    timeTo: "",
    reason: "",
    recipient: "",
    guardianName: "",
    guardianRelation: "ผู้ปกครอง",
    writtenAt: "",
    writtenDate: today,
    thaiDigits: false,
  };
}

const REASON_HINT: Record<LetterKind, string> = {
  sick: "เช่น มีไข้ ปวดศีรษะ แพทย์ให้พักผ่อนที่บ้าน",
  personal: "เช่น ต้องไปร่วมงานบวชของญาติที่ต่างจังหวัด",
  permission: "เช่น ไปพบทันตแพทย์ตามนัด",
};

export default function StudentLetterPage() {
  const [form, setForm] = useState<LetterInput>(emptyForm);
  const [font, setFont] = useState<LetterFont>("TH Sarabun New");
  const [studentId, setStudentId] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const set = <K extends keyof LetterInput>(key: K, value: LetterInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  // ─── ห้อง/นักเรียนจริงของบัญชี ───
  const roomCtx = useActiveRoom<RosterRoom>();
  const sel = roomCtx.selection;
  const rooms = sel.status === "selected" || sel.status === "unselected" || sel.status === "forbidden" || sel.status === "empty" ? sel.rooms : [];
  const room = sel.status === "selected" ? sel.room : null;
  const [loaded, setLoaded] = useState<{ roomId: string; students: RosterStudent[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!room || !roomCtx.userId) return;
    let alive = true;
    void listStudents(supabase, [room.id], { expectedUserId: roomCtx.userId }).then((r) => {
      if (!alive) return;
      const ok = r.status === "ready" || r.status === "empty";
      setLoaded({
        roomId: room.id,
        students: ok ? [...r.data].filter((s) => s.roomId === room.id).sort((a, b) => a.number - b.number) : [],
        error: ok ? null : r.message || "โหลดรายชื่อนักเรียนไม่สำเร็จ",
      });
    });
    return () => {
      alive = false;
    };
  }, [room, roomCtx.userId]);
  const students = room && loaded?.roomId === room.id ? loaded.students : [];
  const studentsLoading = Boolean(room) && loaded?.roomId !== room?.id;
  const studentsError = room && loaded?.roomId === room.id ? loaded.error : null;

  const pickStudent = (id: string) => {
    setStudentId(id);
    const s = students.find((x) => x.id === id);
    if (!s || !room) return;
    setForm((f) => ({ ...f, studentName: s.name, className: room.roomName, studentNo: String(s.number) }));
  };

  // ─── ฟอนต์ Sarabun สำหรับพรีวิว: ใส่ <link> ธรรมดาหลัง mount ───
  // เดิมใช้ <link precedence> ของ React 19 → React รอโหลด และถ้าโหลดไม่ได้ (เน็ตโรงเรียนบล็อก/ออฟไลน์) จะโยน Event ออกมาเป็น error (audit O3)
  // โหลดไม่ได้ก็แค่ใช้ฟอนต์สำรองใน sheetFont
  useEffect(() => {
    const href = "https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap";
    if (document.querySelector(`link[data-letter-font]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.letterFont = "sarabun";
    link.onerror = () => link.remove();
    document.head.appendChild(link);
  }, []);

  // ─── ร่างในเครื่อง (อ่านหลัง mount, เขียนเมื่อแก้) ───
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const d = JSON.parse(raw) as { form?: Partial<LetterInput>; font?: LetterFont };
          if (d.form) setForm((f) => ({ ...f, ...d.form }));
          if (d.font && FONTS.includes(d.font)) setFont(d.font);
        }
      } catch {
        /* ร่างเสีย = เริ่มใหม่ */
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, font }));
    } catch {
      /* เต็ม/ปิด storage — ไม่บล็อกการใช้งาน */
    }
  }, [form, font, hydrated]);

  const content = useMemo(() => buildLetter(form), [form]);
  const rangeError = form.kind !== "permission" && form.startDate && form.endDate && form.endDate < form.startDate;

  // ─── พรีวิวย่อขนาดตามความกว้างจอ (ขนาดจริงตอนพิมพ์) ───
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, (entry.contentRect.width - 2) / SHEET_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const downloadDocx = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const blob = await buildLetterDocx(content, font);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${KIND_LABEL[form.kind]}_${form.studentName.trim() || "นักเรียน"}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      trackResearch("document_exported", { kind: "leave_letter_docx" }); // สถิติวิจัย (ไม่ส่งชื่อ/เนื้อหา)
    } catch {
      setExportError("สร้างไฟล์ Word ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ปุ่มพิมพ์ / บันทึก PDF");
    } finally {
      setExporting(false);
    }
  };

  const reset = () => {
    if (!window.confirm("ล้างข้อมูลในฟอร์มทั้งหมด?")) return;
    setForm(emptyForm());
    setStudentId("");
  };

  const sheetFont = `"${font}", "TH Sarabun New", "Sarabun", serif`;

  return (
    <div className="student-letter relative min-h-screen overflow-hidden bg-[var(--wc-paper)] text-[var(--wc-text-primary)]">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body, .student-letter { background: #fff !important; }
          .letter-sheet { transform: none !important; width: 210mm !important; min-height: 297mm !important;
            padding: 25mm 20mm 20mm 30mm !important; box-shadow: none !important; font-size: 16pt !important; }
        }
      `}</style>
      <div aria-hidden="true" className="wc-wash -left-[170px] -top-[110px] h-[300px] w-[460px]" style={{ background: "var(--wc-wash-sage)", opacity: 0.5 }} />

      <div className="relative z-[1] mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8 print:m-0 print:block print:max-w-none print:p-0">
        <header className="flex flex-wrap items-center gap-2.5 print:hidden">
          <div className="min-w-0 flex-[1_1_280px]">
            <Link href="/dashboard/documents" className="inline-flex items-center gap-1 text-sm text-[var(--wc-text-muted)] no-underline hover:text-[var(--wc-primary)]">
              <ArrowLeft className="h-3.5 w-3.5" />
              เอกสาร
            </Link>
            <h1 className={`m-0 text-2xl font-bold sm:text-[28px] ${heading}`}>หนังสือลาและขออนุญาต</h1>
            <p className="m-0 text-sm text-[var(--wc-text-muted)]">กรอกด้านซ้าย เห็นหน้า A4 ทันที · พิมพ์ออกมาตรงตามพรีวิว</p>
          </div>
          <button type="button" onClick={reset} className={btn}>
            <RotateCcw className="h-4 w-4" />
            ล้างฟอร์ม
          </button>
          <button type="button" onClick={() => void downloadDocx()} disabled={exporting} className={btn} title="ดาวน์โหลดเป็นไฟล์ Microsoft Word (.docx)">
            <FileDown className="h-4 w-4" />
            {exporting ? "กำลังสร้างไฟล์…" : "ดาวน์โหลด .docx"}
          </button>
          <button
            type="button"
            onClick={() => {
              trackResearch("document_exported", { kind: "leave_letter_print" }); // สถิติวิจัย
              window.print();
            }}
            className="wc-btn inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)]"
            title="พิมพ์หรือบันทึกเป็น PDF ขนาด A4"
          >
            <Printer className="h-4 w-4" />
            พิมพ์ / บันทึก PDF
          </button>
        </header>
        {exportError && (
          <p role="alert" className="m-0 rounded-xl bg-[var(--wc-danger-soft)] px-4 py-3 text-sm text-[var(--wc-danger)] print:hidden">{exportError}</p>
        )}

        <div className="flex flex-wrap items-start gap-6 print:block">
          {/* ─── ฟอร์ม ─── */}
          <form
            onSubmit={(e) => e.preventDefault()}
            aria-label="ข้อมูลหนังสือ"
            className="flex w-full flex-col gap-3.5 rounded-[20px] border border-[var(--wc-border)] bg-white p-5 shadow-[0_4px_16px_rgba(91,74,50,.06)] print:hidden lg:max-w-[460px] lg:flex-[1_1_380px]"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="sl-kind" className={label}>ประเภทหนังสือ</label>
              <select id="sl-kind" className={field} value={form.kind} onChange={(e) => set("kind", e.target.value as LetterKind)}>
                <option value="sick">ใบลาป่วย (นักเรียน)</option>
                <option value="personal">ใบลากิจ (นักเรียน)</option>
                <option value="permission">ขออนุญาตออกนอกบริเวณโรงเรียน</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-room" className={label}>ห้อง</label>
                <select
                  id="sl-room"
                  className={field}
                  value={room?.id ?? ""}
                  disabled={rooms.length === 0}
                  onChange={(e) => {
                    setStudentId("");
                    roomCtx.select(e.target.value);
                  }}
                >
                  <option value="">{sel.status === "loading" ? "กำลังโหลดห้อง…" : rooms.length ? "— เลือกห้อง —" : "ไม่มีห้องในบัญชี"}</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.roomName} · {r.subjectName}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-student" className={label}>นักเรียน</label>
                <select id="sl-student" className={field} value={studentId} disabled={!room || studentsLoading || students.length === 0} onChange={(e) => pickStudent(e.target.value)}>
                  <option value="">{studentsLoading ? "กำลังโหลดรายชื่อ…" : room ? (students.length ? "— เลือกนักเรียน —" : "ห้องนี้ยังไม่มีนักเรียน") : "เลือกห้องก่อน"}</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>เลขที่ {s.number} · {s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className={`m-0 ${hint}`}>{studentsError ? <span className="text-[var(--wc-danger)]">{studentsError}</span> : "เลือกแล้วเติมชื่อ ชั้น เลขที่ ให้อัตโนมัติ — แก้ในช่องด้านล่างได้"}</p>

            <div className="grid grid-cols-[minmax(0,1fr)_88px_72px] gap-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-name" className={label}>ชื่อ-สกุลนักเรียน</label>
                <input id="sl-name" className={field} value={form.studentName} onChange={(e) => set("studentName", e.target.value)} placeholder="เด็กชาย/เด็กหญิง …" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-class" className={label}>ชั้น</label>
                <input id="sl-class" className={field} value={form.className} onChange={(e) => set("className", e.target.value)} placeholder="ม.2/1" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-no" className={label}>เลขที่</label>
                <input id="sl-no" className={`${field} tabular-nums`} inputMode="numeric" value={form.studentNo} onChange={(e) => set("studentNo", e.target.value)} />
              </div>
            </div>

            {form.kind === "permission" ? (
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-d1" className={label}>วันที่</label>
                  <input id="sl-d1" type="date" className={field} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-t1" className={label}>ออกเวลา</label>
                  <input id="sl-t1" type="time" className={field} value={form.timeFrom} onChange={(e) => set("timeFrom", e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-t2" className={label}>กลับเวลา</label>
                  <input id="sl-t2" type="time" className={field} value={form.timeTo} onChange={(e) => set("timeTo", e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-d1" className={label}>ลาตั้งแต่วันที่</label>
                  <input id="sl-d1" type="date" className={field} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-d2" className={label}>ถึงวันที่</label>
                  <input id="sl-d2" type="date" className={field} value={form.endDate} min={form.startDate} onChange={(e) => set("endDate", e.target.value)} aria-invalid={Boolean(rangeError)} />
                </div>
              </div>
            )}
            {rangeError && <p role="alert" className="m-0 text-sm text-[var(--wc-danger)]">วันที่สิ้นสุดต้องไม่ก่อนวันเริ่มลา</p>}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sl-why" className={label}>{form.kind === "permission" ? "ออกไปเพื่อ" : "เหตุผลการลา"}</label>
              <textarea id="sl-why" className={`${field} h-[84px] py-2.5`} value={form.reason} onChange={(e) => set("reason", e.target.value)} placeholder={REASON_HINT[form.kind]} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sl-to" className={label}>เรียน</label>
              <input id="sl-to" className={field} value={form.recipient} onChange={(e) => set("recipient", e.target.value)} placeholder={content.recipient} />
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-pa" className={label}>ผู้ปกครองผู้ยื่น</label>
                <input id="sl-pa" className={field} value={form.guardianName} onChange={(e) => set("guardianName", e.target.value)} placeholder="ชื่อ-สกุล ผู้ปกครอง" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-rel" className={label}>เกี่ยวข้องเป็น</label>
                <select id="sl-rel" className={field} value={form.guardianRelation} onChange={(e) => set("guardianRelation", e.target.value)}>
                  {["ผู้ปกครอง", "บิดา", "มารดา", "ปู่", "ย่า", "ตา", "ยาย", "พี่", "ญาติ"].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className={`m-0 ${hint}`}>เว้นช่องลายเซ็นไว้ให้เซ็นด้วยมือ</p>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-at" className={label}>เขียนที่</label>
                <input id="sl-at" className={field} value={form.writtenAt} onChange={(e) => set("writtenAt", e.target.value)} placeholder="บ้านเลขที่ …" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sl-date" className={label}>วันที่เขียน</label>
                <input id="sl-date" type="date" className={field} value={form.writtenDate} onChange={(e) => set("writtenDate", e.target.value)} />
              </div>
            </div>

            <details className="rounded-xl border border-[var(--wc-border)] px-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">ตัวอักษรเอกสาร</summary>
              <div className="flex flex-col gap-3 pb-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sl-font" className={label}>ฟอนต์ (16 pt)</label>
                  <select id="sl-font" className={field} value={font} onChange={(e) => setFont(e.target.value as LetterFont)}>
                    {FONTS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                  <span className={hint}>TH Sarabun ต้องติดตั้งในเครื่องที่พิมพ์ ถ้าไม่มีจะใช้ Sarabun แทน</span>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--wc-text-secondary)]">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--wc-primary)]" checked={form.thaiDigits} onChange={(e) => set("thaiDigits", e.target.checked)} />
                  ใช้เลขไทย (๑ ๒ ๓)
                </label>
              </div>
            </details>
          </form>

          {/* ─── พรีวิว A4 ─── */}
          <section aria-label="พรีวิวกระดาษ A4" className="flex w-full min-w-0 justify-center rounded-[20px] bg-[var(--wc-paper-grain)] p-3 sm:p-7 lg:flex-[999_1_560px] print:block print:rounded-none print:bg-white print:p-0">
            <div ref={boxRef} className="w-full max-w-[595px] print:!h-auto print:max-w-none" style={{ height: Math.ceil(842 * scale) }}>
              <article
                data-letter-sheet
                className="letter-sheet bg-white text-black shadow-[0_6px_24px_rgba(43,42,51,.12)]"
                style={{
                  width: SHEET_W,
                  minHeight: 842,
                  padding: "71px 57px 57px 85px",
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                  fontFamily: sheetFont,
                  fontSize: 16,
                  lineHeight: 1.5,
                }}
              >
                <div style={{ textAlign: "center", fontWeight: 700, fontSize: "1.25em", marginBottom: "1.1em" }}>{content.title}</div>
                <div style={{ textAlign: "right" }}>{content.writtenAt}</div>
                <div style={{ textAlign: "right", marginBottom: "0.9em" }}>{content.dateLine}</div>
                <div><b>เรื่อง</b> {content.subject}</div>
                <div style={{ marginBottom: "0.6em" }}><b>เรียน</b> {content.recipient}</div>
                <p style={{ margin: 0, textIndent: "2.5em", textAlign: "justify" }}>{content.body}</p>
                <p style={{ margin: "0.6em 0 0", textIndent: "2.5em" }}>{content.closing}</p>
                <div style={{ marginTop: "2.5em", marginLeft: "46%", textAlign: "center" }}>
                  ขอแสดงความนับถือ
                  <br />
                  <br />
                  ลงชื่อ ...........................................
                  <br />
                  {content.signer}
                  <br />
                  {content.signerRole}
                </div>
                <div style={{ marginTop: "2.5em", borderTop: "1px dashed #999", paddingTop: "0.75em", fontSize: "0.94em" }}>
                  {content.teacherNote}
                  <br />
                  {content.teacherSign}
                </div>
              </article>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
