"use client";

// 📌 หน้าที่: แสดง DocModel เป็นเอกสาร A4 (SYSTEM-11 / R6) — ใช้ทั้งตัวอย่างบนจอและหน้าพิมพ์/บันทึก PDF (ค่าเดียวกับไฟล์ XLSX/DOCX)
// - พิมพ์: render ผ่าน portal ใต้ <body> แล้ว @media print ซ่อนทุกอย่างนอกเอกสาร (ไม่มี sidebar/ปุ่ม/หน้าต่าง)
// - หัวตารางซ้ำทุกหน้า (thead) · แถวไม่ตัดกลาง · ตารางกว้างแบ่งเป็นชุดวันที่ ชื่อซ้ำทุกชุด · ฟอนต์ Sarabun ตาม DESIGN_SYSTEM
import { createPortal } from "react-dom";
import { splitWideTable, type CellValue, type DocModel, type DocTable } from "@/lib/routine-check/export-model";

const cellText = (v: CellValue) => (v === null || v === undefined ? "" : v instanceof Date ? v.toLocaleDateString("th-TH") : String(v));

function DocTableView({ t }: { t: DocTable }) {
  const total = t.columns.reduce((n, c) => n + c.width, 0);
  return (
    <table className="doc-table">
      <colgroup>
        {t.columns.map((c) => (
          <col key={c.key} style={{ width: `${(c.width / total) * 100}%` }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {t.columns.map((c) => (
            <th key={c.key} className={c.key.startsWith("d:") ? "d" : undefined}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.map((r, i) => (
          <tr key={i}>
            {t.columns.map((c) => (
              <td key={c.key} className={`${c.align ? `a-${c.align}` : ""}${c.key.startsWith("d:") ? " d" : ""}` || undefined}>
                {cellText(r[c.key] ?? null)}
              </td>
            ))}
          </tr>
        ))}
        {(t.footRows ?? []).map((r, i) => (
          <tr key={`f${i}`} className="foot">
            {t.columns.map((c) => (
              <td key={c.key} className={`${c.align ? `a-${c.align}` : ""}${c.key.startsWith("d:") ? " d" : ""}` || undefined}>
                {cellText(r[c.key] ?? null)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ExportDocument({ model }: { model: DocModel }) {
  const landscape = model.orientation === "landscape";
  return (
    <article className={`doc-sheet ${landscape ? "landscape" : "portrait"}`} data-export-document={model.form}>
      <h1>{model.title}</h1>
      <dl className="doc-head">
        {model.headerLines.map(([k, v]) => (
          <div key={k}>
            <dt>{k}:</dt>
            <dd>{v || "...................................................."}</dd>
          </div>
        ))}
      </dl>
      {model.sections.map((s, i) => (
        <section key={i} className="doc-section">
          <h2>{s.title}</h2>
          {s.badges.map((b) => (
            <p key={b} className={`doc-badge ${b.startsWith("ร่าง") ? "draft" : ""}`}>
              {b}
            </p>
          ))}
          {s.notes.map((n, j) => (
            <p key={j} className="doc-note">
              {n}
            </p>
          ))}
          {s.table &&
            (landscape ? splitWideTable(s.table, 14) : [s.table]).map((part, j, all) => (
              <div key={j} className="doc-table-wrap">
                {all.length > 1 && <p className="doc-chunk">ชุดที่ {j + 1}/{all.length}</p>}
                <DocTableView t={part} />
              </div>
            ))}
        </section>
      ))}
      <section className="doc-legend">
        <h2>คำอธิบาย</h2>
        {model.legend.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {model.footnotes.map((f) => (
          <p key={f} className="doc-foot">
            {f}
          </p>
        ))}
      </section>
      <section className="doc-sign">
        {model.signatures.map((role) => (
          <div key={role}>
            <p>ลงชื่อ ........................................................ {role}</p>
            <p>(........................................................)</p>
            <p>วันที่ ........ / ........ / ........</p>
          </div>
        ))}
      </section>
    </article>
  );
}

export const DOC_CSS = `
.doc-sheet{font-family:var(--font-sarabun,'Sarabun'),'TH Sarabun New','Leelawadee UI',sans-serif;color:#0f172a;background:#fff;font-size:14pt;line-height:1.35}
.doc-sheet h1{font-size:18pt;font-weight:700;text-align:center;margin:0 0 8pt}
.doc-sheet h2{font-size:15pt;font-weight:700;margin:10pt 0 4pt;break-after:avoid;page-break-after:avoid}
.doc-head{display:grid;gap:1pt;margin:0 0 6pt}.doc-head div{display:flex;gap:4pt}.doc-head dt{font-weight:700;white-space:nowrap}.doc-head dd{margin:0;overflow-wrap:anywhere}
.doc-note,.doc-badge,.doc-chunk,.doc-legend p{margin:1pt 0;overflow-wrap:anywhere;break-after:avoid}
.doc-badge{font-weight:700;display:inline-block;padding:0 4pt;border:1px solid #94a3b8}.doc-badge.draft{background:#fef3c7}
.doc-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12pt;margin:4pt 0 8pt}
.doc-sheet.portrait .doc-table{font-size:13pt}
.doc-table th,.doc-table td{border:1px solid #94a3b8;padding:1pt 3pt;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}
.doc-table th{background:#f1f5f9;font-weight:700;text-align:center}
.doc-table tr{break-inside:avoid;page-break-inside:avoid}
.doc-table thead{display:table-header-group}
.doc-table .a-center{text-align:center}.doc-table .a-right{text-align:right;font-variant-numeric:tabular-nums}
.doc-table tr.foot td{font-weight:700;background:#f8fafc}
.doc-table .d{white-space:nowrap;font-size:10.5pt;padding-left:1pt;padding-right:1pt;text-align:center}
.doc-foot{font-size:11pt;color:#334155}
.doc-legend{break-inside:avoid}
.doc-sign{display:flex;flex-wrap:wrap;gap:24pt;margin-top:16pt;break-inside:avoid}.doc-sign p{margin:4pt 0}
`;

/** หน้าพิมพ์: portal ใต้ body + ซ่อนทุกอย่างนอกเอกสารเมื่อพิมพ์ · บนจอซ่อนไว้ */
export function PrintPortal({ model }: { model: DocModel }) {
  if (typeof document === "undefined") return null;
  const size = model.orientation === "landscape" ? "A4 landscape" : "A4 portrait";
  return createPortal(
    <div data-print-root className="print-root">
      <style>{`
${DOC_CSS}
.print-root{display:none}
@media print{
  @page{size:${size};margin:12mm 10mm 14mm;@bottom-right{content:"${model.title.replace(/"/g, "")} · หน้า " counter(page) " / " counter(pages);font-size:10pt;color:#475569}}
  body>*:not([data-print-root]){display:none !important}
  html,body{background:#fff !important}
  .print-root{display:block !important}
}`}</style>
      <ExportDocument model={model} />
    </div>,
    document.body
  );
}
