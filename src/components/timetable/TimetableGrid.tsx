"use client";
// 📌 หน้าที่: ตารางสอน (แถว = วัน, คอลัมน์ = คาบ) ใช้ทั้งบนจอ (กดช่องเพื่อแก้) และตอนพิมพ์ A4
import { breakAfter, DAY_LABEL, slotKey, type Slot, type TimetableDoc, type Weekday } from "@/lib/timetable/model";

const KIND_STYLE: Record<Slot["kind"], string> = {
  teach: "bg-[#E8EDFC] border-[#C9D3F7] text-[#22348A]",
  activity: "bg-[#E4F4EA] border-[#BFE3CC] text-[#14532D]",
  other: "bg-[#F1ECE3] border-[#DCD3C5] text-[#55535F]",
};

export function TimetableGrid({
  doc,
  onCell,
  highlight,
}: {
  doc: TimetableDoc;
  onCell?: (day: Weekday, periodId: string) => void;
  highlight?: { day: Weekday; periodId: string } | null;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--wc-border)] bg-white print:overflow-visible print:rounded-none print:border-0">
      <table className="w-full min-w-[760px] table-fixed border-collapse text-sm print:min-w-0 print:text-[11pt]" data-timetable-grid>
        <thead>
          <tr className="bg-[var(--wc-paper-grain)] print:bg-white">
            <th className="sticky left-0 z-10 w-20 border-b border-r border-[var(--wc-border)] bg-[var(--wc-paper-grain)] px-2 py-2 text-left text-xs font-semibold text-[var(--wc-text-muted)] print:static print:border print:border-black print:bg-white print:text-black">
              วัน / คาบ
            </th>
            {doc.periods.map((p, i) => (
              <PeriodHead key={p.id} index={i} doc={doc} />
            ))}
          </tr>
        </thead>
        <tbody>
          {doc.days.map((day) => (
            <tr key={day}>
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-r border-[var(--wc-border)] bg-white px-2 py-2 text-left text-sm font-semibold text-[var(--wc-text-primary)] print:static print:border print:border-black"
              >
                {DAY_LABEL[day]}
              </th>
              {doc.periods.map((p, i) => {
                const s = doc.slots[slotKey(day, p.id)];
                const brk = breakAfter(doc.periods, i);
                const hl = highlight?.day === day && highlight.periodId === p.id;
                const content = s ? (
                  <span className={`flex h-full min-h-[52px] flex-col justify-center rounded-lg border px-1.5 py-1 text-left leading-tight print:min-h-0 print:border-0 print:bg-white print:p-0 print:text-black ${KIND_STYLE[s.kind]} ${hl ? "ring-2 ring-[var(--wc-primary)]" : ""}`}>
                    {s.code && <span className="block text-[11px] font-semibold opacity-80 print:text-[9pt]">{s.code}</span>}
                    <span className="block text-[13px] font-semibold print:text-[10pt]">{s.subject}</span>
                    {(s.roomLabel || s.place) && (
                      <span className="block text-[11px] opacity-80 print:text-[9pt]">{[s.roomLabel, s.place].filter(Boolean).join(" · ")}</span>
                    )}
                  </span>
                ) : (
                  <span className={`flex min-h-[52px] items-center justify-center rounded-lg border border-dashed border-[var(--wc-border)] text-lg text-[var(--wc-text-muted)] print:hidden ${hl ? "ring-2 ring-[var(--wc-primary)]" : ""}`} aria-hidden="true">
                    +
                  </span>
                );
                return [
                  <td key={p.id} className="border-b border-[var(--wc-border)] p-1 align-top print:border print:border-black print:p-1">
                    {onCell ? (
                      <button
                        type="button"
                        onClick={() => onCell(day, p.id)}
                        className="block w-full cursor-pointer text-left"
                        aria-label={`${DAY_LABEL[day]} คาบ ${i + 1}${s ? ` ${s.subject}` : " ว่าง"} — แก้ไข`}
                        data-slot={slotKey(day, p.id)}
                      >
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </td>,
                  brk && day === doc.days[0] ? (
                    <td
                      key={`${p.id}-break`}
                      rowSpan={doc.days.length}
                      className="w-8 border-b border-[var(--wc-border)] bg-[var(--wc-paper-grain)] p-0 text-center align-middle text-xs text-[var(--wc-text-muted)] print:border print:border-black print:bg-white print:text-black"
                    >
                      <span className="inline-block [writing-mode:vertical-rl]">พักกลางวัน</span>
                    </td>
                  ) : null,
                ];
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PeriodHead({ index, doc }: { index: number; doc: TimetableDoc }) {
  const p = doc.periods[index];
  const brk = breakAfter(doc.periods, index);
  return (
    <>
      <th className="border-b border-[var(--wc-border)] px-1 py-2 text-center text-xs font-semibold text-[var(--wc-text-secondary)] print:border print:border-black print:text-black">
        <span className="block">คาบ {index + 1}</span>
        <span className="block font-normal tabular-nums text-[var(--wc-text-muted)] print:text-black">
          {p.start}–{p.end}
        </span>
      </th>
      {brk && (
        <th className="w-8 border-b border-[var(--wc-border)] px-0 py-2 text-center text-[10px] font-normal tabular-nums text-[var(--wc-text-muted)] print:border print:border-black print:text-black">
          {brk.start}
        </th>
      )}
    </>
  );
}
