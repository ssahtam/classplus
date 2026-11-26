// 📌 หน้าที่: ระบบจัดหน้าและสั่งพิมพ์ใบงาน A4 คุณภาพสูง (Studio Print & Batch Class Print Engine)
// รองรับ:
// 1. พิมพ์ใบงานเดี่ยว (สีสันสดใส หรือ ขาวดำประหยัดหมึก/สำหรับระบายสี)
// 2. พิมพ์ใบงานระบุชื่อนักเรียนครบทั้งห้องอัตโนมัติ (Batch Class Print)
// 3. พิมพ์ชุดหนังสือแบบฝึกหัด (หน้าปก + ใบกิจกรรม + ใบเกียรติบัตรท้ายเล่ม + เฉลยครู)

import {
  type WorksheetData,
  getSubjectName,
  getLevelLabel,
  formatGradeDisplay,
  getDifficultyLabel,
  cleanChoiceText,
} from "./worksheet-engine";
import {
  type StudioWorksheetTemplate,
  type StudioCustomizationConfig,
  STUDIO_BORDERS,
  STUDIO_MASCOTS,
} from "./worksheet-studio-data";
import {
  getWorksheetVectorSvgString,
  getThaiCoinSvgString,
} from "@/components/worksheet/WorksheetVectorIllustrations";
import {
  getColoringPageSvg,
  getSymmetryGridSvg,
} from "./worksheet-coloring-pages";
import {
  buildISpyLayout,
  getClipartName,
  getClipartToken,
} from "./worksheet-clipart";

export interface BatchPrintStudent {
  name: string;
  number: number;
  roomName?: string;
}

const CHOICE_LABELS = ["ก", "ข", "ค", "ง"];

function renderClockSvg(hour: number = 8, minute: number = 0): string {
  const hAngle = ((hour % 12) + minute / 60) * 30;
  const mAngle = minute * 6;
  const hRad = ((hAngle - 90) * Math.PI) / 180;
  const mRad = ((mAngle - 90) * Math.PI) / 180;
  const hx = 50 + Math.cos(hRad) * 22;
  const hy = 50 + Math.sin(hRad) * 22;
  const mx = 50 + Math.cos(mRad) * 32;
  const my = 50 + Math.sin(mRad) * 32;

  return `<svg viewBox="0 0 100 100" width="90" height="90" xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="44" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
    <text x="50" y="18" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">12</text>
    <text x="85" y="54" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">3</text>
    <text x="50" y="90" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">6</text>
    <text x="15" y="54" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">9</text>
    <line x1="50" y1="50" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
    <line x1="50" y1="50" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="#475569" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="50" cy="50" r="3.5" fill="#0f172a"/>
  </svg>`;
}

function renderActivitySectionsHtml(
  ws: WorksheetData,
  tpl: StudioWorksheetTemplate | null,
  showTeacherKey: boolean,
  bwLineArt: boolean = false
): string {
  let sectionsHtml = "";

  // 0. Creative Visual Activities Section (ใบงานศิลปะ วาดภาพต่อเติม จินตนาการ และการ์ตูน สไตล์ Canva / Eduora)
  if (tpl?.creativeItems && tpl.creativeItems.length > 0) {
    sectionsHtml += `
      <div class="activity-block">
        ${tpl.creativeItems
          .map((ci, idx) => {
            let innerHtml = "";

            if (ci.subtype === "coloring-page") {
              const promptsPills = (ci.prompts || [])
                .map(
                  (p) =>
                    `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:#fffbeb;border:1px solid #fde68a;font-size:11px;font-weight:700;color:#92400e;margin-right:6px;">✏️ ${p}</span>`
                )
                .join("");
              innerHtml = `
                <div style="width:100%;height:270px;border:2px dashed #94a3b8;border-radius:14px;display:flex;align-items:center;justify-content:center;padding:10px;overflow:hidden;background:#ffffff;margin-bottom:8px;">
                  ${getColoringPageSvg(ci.clipart || "butterfly")}
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:6px;">
                  <div style="font-size:11px;font-weight:bold;color:#334155;">
                    🎨 จานสีแนะนำ: 
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#facc15;margin-left:6px;vertical-align:middle;"></span> เหลือง
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#f472b6;margin-left:6px;vertical-align:middle;"></span> ชมพู
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#38bdf8;margin-left:6px;vertical-align:middle;"></span> ฟ้า
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#4ade80;margin-left:6px;vertical-align:middle;"></span> เขียว
                  </div>
                  <div style="font-size:11px;font-weight:bold;color:#d97706;">ดาวความตั้งใจ: ⭐ ⭐ ⭐</div>
                </div>
                ${promptsPills ? `<div>${promptsPills}</div>` : ""}
              `;
            } else if (ci.subtype === "finish-half") {
              innerHtml = `
                <div style="width:100%;height:230px;border-radius:12px;overflow:hidden;background:#fff;margin-bottom:6px;">
                  ${getSymmetryGridSvg(ci.clipart || "butterfly", showTeacherKey)}
                </div>
                <div style="display:flex;justify-content:space-between;font-size:10px;color:#64748b;padding:0 4px;">
                  <span>💡 คำแนะนำ: นับช่องตารางจากเส้นสมมาตรสีแดงออกไป แล้วจุดนำสายตาก่อนลากเส้น</span>
                  <span style="font-weight:bold;color:#1e293b;">เกณฑ์: สมมาตรซ้าย-ขวา ⭐⭐⭐</span>
                </div>
              `;
            } else if (ci.subtype === "draw-prompt" && ci.prompts) {
              const cols = ci.prompts.length === 1 ? "1fr" : "1fr 1fr";
              innerHtml = `
                <div style="display:grid;grid-template-columns:${cols};gap:10px;">
                  ${ci.prompts
                    .map((p, pi) => {
                      const starterKey = ci.clipartList?.[pi] || ci.clipart || "dog";
                      return `
                        <div style="border:2px dashed #94a3b8;border-radius:12px;padding:10px;min-height:140px;display:flex;flex-direction:column;justify-content:space-between;background:#ffffff;">
                          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                            <span style="font-size:11px;font-weight:800;background:#fffbeb;border:1px solid #fde68a;padding:2px 8px;border-radius:6px;color:#78350f;">กรอบที่ ${pi + 1}: ${p}</span>
                            <span>${getWorksheetVectorSvgString(getClipartToken(starterKey), 36, bwLineArt)}</span>
                          </div>
                          <div style="text-align:center;font-size:11px;color:#94a3b8;padding:16px 0;">
                            ${showTeacherKey ? `<strong class="key-text">✓ ${ci.answer}</strong>` : "✏️ พื้นที่วาดภาพและระบายสีตามจินตนาการ 🎨"}
                          </div>
                          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#475569;border-top:1px dotted #cbd5e1;padding-top:4px;">
                            <span>ชื่อผลงาน: ...........................................</span>
                            <span style="font-size:9px;color:#cbd5e1;">⭐⭐⭐</span>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `;
            } else if (ci.subtype === "story-panels" && ci.prompts) {
              const themes = [
                { bg: "#fffbeb", border: "#fde68a", color: "#78350f", badge: "① จุดเริ่มต้น" },
                { bg: "#f0f9ff", border: "#bae6fd", color: "#0c4a6e", badge: "② ดำเนินเรื่อง" },
                { bg: "#fff1f2", border: "#fecdd3", color: "#881337", badge: "③ จุดตื่นเต้น" },
                { bg: "#f0fdf4", border: "#bbf7d0", color: "#14532d", badge: "④ ตอนจบ" },
              ];
              innerHtml = `
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                  ${ci.prompts
                    .map((p, pi) => {
                      const starterKey = ci.clipartList?.[pi] || ci.clipart || "rabbit";
                      const th = themes[pi % 4];
                      const cleanP = p.replace(/^(ต้นเรื่อง|ต่อมา|แล้ว|ตอนจบ):\s*/, "");
                      return `
                        <div style="border:2px solid ${th.border};border-radius:12px;overflow:hidden;background:#fff;">
                          <div style="background:${th.bg};color:${th.color};padding:5px 8px;font-size:11px;font-weight:800;display:flex;align-items:center;gap:6px;border-bottom:1px solid ${th.border};">
                            <span style="font-size:9.5px;background:#fff;padding:1px 6px;border-radius:99px;border:1px solid ${th.border};font-weight:900;flex-shrink:0;">${th.badge}</span>
                            <span style="font-size:10.5px;font-weight:bold;color:#1e293b;">${cleanP}</span>
                          </div>
                          <div style="height:105px;padding:8px;display:flex;align-items:flex-end;justify-content:space-between;background:#fbfcfd;border-bottom:1px dashed #e2e8f0;">
                            <div style="display:flex;align-items:flex-end;gap:6px;">
                              ${getWorksheetVectorSvgString(getClipartToken(starterKey), 42, bwLineArt)}
                              <span style="font-size:9.5px;padding:2px 6px;border:1px solid #cbd5e1;border-radius:8px 8px 8px 0;background:#fff;">💬 ".........."</span>
                            </div>
                            <span style="font-size:10px;color:#94a3b8;">(วาดฉากและตัวละคร)</span>
                          </div>
                          <div style="padding:6px 10px;font-size:11px;">
                            <div style="font-size:9.5px;font-weight:bold;color:#94a3b8;margin-bottom:2px;">คำบรรยาย:</div>
                            <div style="border-bottom:1px dotted #94a3b8;height:16px;color:#047857;font-weight:bold;">${showTeacherKey && pi === 0 ? "ตัวอย่าง: กระต่ายออกเดินทาง..." : ""}</div>
                            <div style="border-bottom:1px dotted #94a3b8;height:16px;"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `;
            } else if (ci.subtype === "ispy-count" && ci.clipartList && ci.counts) {
              const items = buildISpyLayout(ci.clipartList, ci.counts, ci.seed || 42);
              const scatterHtml = items
                .map(
                  (it) =>
                    `<div style="position:absolute;left:${it.x}%;top:${it.y}%;transform:translate(-50%,-50%) rotate(${it.rotate}deg) scale(${it.scale});">${getWorksheetVectorSvgString(it.token, 44, bwLineArt)}</div>`
                )
                .join("");
              const tallyHtml = ci.clipartList
                .map(
                  (animalKey, ai) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border:2px solid #e2e8f0;border-radius:12px;background:#ffffff;">
                      <div style="display:flex;align-items:center;gap:6px;">
                        ${getWorksheetVectorSvgString(getClipartToken(animalKey), 28, bwLineArt)}
                        <span style="font-size:11px;font-weight:800;color:#1e293b;">${getClipartName(animalKey)}</span>
                      </div>
                      <div style="width:30px;height:30px;border:2px dashed #94a3b8;border-radius:8px;background:#f8fafc;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#047857;">
                        ${showTeacherKey ? ci.counts?.[ai] : ""}
                      </div>
                    </div>
                  `
                )
                .join("");
              innerHtml = `
                <div style="position:relative;width:100%;height:240px;border:2px solid #fde68a;border-radius:14px;background:#fffdf5;overflow:hidden;margin-bottom:10px;">
                  <div style="position:absolute;top:6px;left:10px;opacity:0.25;font-size:12px;">☁️ ☁️</div>
                  <div style="position:absolute;top:6px;right:10px;opacity:0.25;font-size:12px;">✨ 🔍 ✨</div>
                  <div style="position:absolute;bottom:6px;left:10px;opacity:0.25;font-size:12px;">🌿 🌿</div>
                  <div style="position:absolute;bottom:6px;right:10px;opacity:0.25;font-size:12px;">🌿 🌿</div>
                  ${scatterHtml}
                </div>
                <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px;">
                  ${tallyHtml}
                </div>
              `;
            } else if (ci.subtype === "imagine-write") {
              const linesHtml = Array.from({ length: ci.writingLines || 4 })
                .map(
                  (_, li) =>
                    `<div style="border-bottom:1px dotted #64748b;height:22px;font-size:11px;color:#047857;font-weight:700;">${
                      showTeacherKey && li === 0 ? ci.answer : ""
                    }</div>`
                )
                .join("");
              innerHtml = `
                <div style="display:grid;grid-template-columns:5fr 7fr;gap:12px;">
                  <div style="border:2px dashed #94a3b8;border-radius:10px;padding:10px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;background:#f8fafc;min-height:130px;">
                    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
                      <span style="font-size:10px;font-weight:700;color:#64748b;">กรอบวาดภาพประกอบ</span>
                      ${getWorksheetVectorSvgString(getClipartToken(ci.clipart || "elephant"), 32, bwLineArt)}
                    </div>
                    <span style="font-size:11px;color:#94a3b8;">วาดภาพและระบายสีที่นี่</span>
                    <span style="font-size:10px;color:#94a3b8;">🎨 ✏️</span>
                  </div>
                  <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#fff;">
                    <div style="font-size:12px;font-weight:700;margin-bottom:6px;">${ci.prompts?.[0] || "เรื่องราวของฉัน:"}</div>
                    ${linesHtml}
                  </div>
                </div>
              `;
            }

            return `
              <div class="vmath-card" style="margin-bottom:12px;">
                <div class="vmath-prompt">กิจกรรมที่ ${idx + 1}: ${ci.instruction}</div>
                ${innerHtml}
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  // 1. Tracing Section (คัดลายมือตามรอยประ + ภาพวาดเวกเตอร์)
  if (tpl?.tracingItems && tpl.tracingItems.length > 0) {
    sectionsHtml += `
      <div class="activity-block">
        <div class="section-heading">ตอนที่ 1: ฝึกคัดลายมือตามรอยเส้นประในบรรทัดมาตรฐานและอ่านออกเสียง</div>
        <div class="tracing-list">
          ${tpl.tracingItems
            .map((item) => {
              const repeats = Array.from({ length: item.practiceCount || 4 })
                .map(
                  () => `<span class="trace-char">${item.char}</span>`
                )
                .join("");
              return `
                <div class="tracing-row">
                  <div class="tracing-lead">
                    <span class="tracing-emoji">${getWorksheetVectorSvgString(`${item.emoji} ${item.word}`, 38, bwLineArt)}</span>
                    <div>
                      <div class="tracing-solid">${item.char}</div>
                      <div class="tracing-word">${item.word}</div>
                    </div>
                  </div>
                  <div class="tracing-lines">
                    ${repeats}
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  // 2. Visual Math Section (คณิตคิดด้วยภาพเวกเตอร์)
  if (tpl?.visualMathItems && tpl.visualMathItems.length > 0) {
    sectionsHtml += `
      <div class="activity-block">
        <div class="section-heading">ตอนที่ 1: คณิตคิดด้วยภาพเวกเตอร์ (นับภาพและเติมคำตอบ)</div>
        <div class="vmath-list">
          ${tpl.visualMathItems
            .map((m, idx) => {
              if (m.subtype === "add-pic") {
                const picsA = Array.from({ length: m.countA })
                  .map(() => getWorksheetVectorSvgString(m.emojiA, 28, bwLineArt))
                  .join(" ");
                const picsB = Array.from({ length: m.countB || 0 })
                  .map(() => getWorksheetVectorSvgString(m.emojiB || m.emojiA, 28, bwLineArt))
                  .join(" ");
                return `
                  <div class="vmath-card">
                    <div class="vmath-prompt">ข้อ ${idx + 1}. ${m.prompt}</div>
                    <div class="vmath-equation">
                      <div class="vmath-group">${picsA}<div class="vmath-sub">(${m.countA})</div></div>
                      <div class="vmath-op">${m.operator || "+"}</div>
                      <div class="vmath-group">${picsB}<div class="vmath-sub">(${m.countB || 0})</div></div>
                      <div class="vmath-op">=</div>
                      <div class="vmath-ans-box">${showTeacherKey ? `<span class="key-text">${m.answer}</span>` : ""}</div>
                      <span class="vmath-unit">${m.unit}</span>
                    </div>
                  </div>
                `;
              }
              if (m.subtype === "ten-frame") {
                const cells = Array.from({ length: 10 })
                  .map(
                    (_, ci) =>
                      `<div class="tf-cell">${
                        ci < m.countA ? getWorksheetVectorSvgString(m.emojiA, 22, bwLineArt) : ""
                      }</div>`
                  )
                  .join("");
                return `
                  <div class="vmath-card">
                    <div class="vmath-prompt">ข้อ ${idx + 1}. ${m.prompt}</div>
                    <div class="tf-wrap">
                      <div class="tf-grid">${cells}</div>
                      <div class="tf-ans">
                        ต้องเติมอีก: <span class="vmath-ans-box">${showTeacherKey ? `<span class="key-text">${m.answer}</span>` : ""}</span> ${m.unit}
                      </div>
                    </div>
                  </div>
                `;
              }
              if (m.subtype === "number-bond") {
                return `
                  <div class="vmath-card">
                    <div class="vmath-prompt">ข้อ ${idx + 1}. ${m.prompt}</div>
                    <div class="nb-wrap">
                      <div class="nb-whole">${m.countA}</div>
                      <div class="nb-arrows">↙ &nbsp;&nbsp;&nbsp; ↘</div>
                      <div class="nb-parts">
                        <div class="nb-part">${m.countB}</div>
                        <div class="nb-part nb-blank">${showTeacherKey ? `<span class="key-text">${m.answer}</span>` : ""}</div>
                      </div>
                    </div>
                  </div>
                `;
              }
              if (m.subtype === "clock") {
                return `
                  <div class="vmath-card">
                    <div class="vmath-prompt">ข้อ ${idx + 1}. ${m.prompt}</div>
                    <div class="tf-wrap">
                      ${renderClockSvg(m.clockHour || 8, m.clockMinute || 0)}
                      <div class="tf-ans">
                        เวลา: <span class="vmath-ans-box">${showTeacherKey ? `<span class="key-text">${m.answer}</span>` : ""}</span> ${m.unit}
                      </div>
                    </div>
                  </div>
                `;
              }
              if (m.subtype === "money") {
                const coinsHtml = (m.coinList || [10, 5, 2, 1])
                  .map((coin) => getThaiCoinSvgString(coin, 36, bwLineArt))
                  .join(" ");
                return `
                  <div class="vmath-card">
                    <div class="vmath-prompt">ข้อ ${idx + 1}. ${m.prompt}</div>
                    <div class="tf-wrap" style="gap:12px;">
                      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">${coinsHtml}</div>
                      <div class="tf-ans">
                        รวมเงิน: <span class="vmath-ans-box">${showTeacherKey ? `<span class="key-text">${m.answer}</span>` : ""}</span> ${m.unit}
                      </div>
                    </div>
                  </div>
                `;
              }
              return "";
            })
            .join("")}
        </div>
      </div>
    `;
  }

  // 3. Matching Section (โยงเส้นจับคู่ภาพเวกเตอร์ สไตล์ Eduora)
  if (tpl?.matchingPairs && tpl.matchingPairs.length > 0) {
    const rightSide = [...tpl.matchingPairs].reverse();
    sectionsHtml += `
      <div class="activity-block">
        <div class="section-heading">ตอนที่ 1: โยงเส้นจับคู่ภาพทางซ้ายกับคำศัพท์ทางขวาให้ถูกต้อง</div>
        <div class="matching-grid">
          ${tpl.matchingPairs
            .map((left, idx) => {
              const right = rightSide[idx];
              return `
                <div class="matching-row">
                  <div class="match-left">
                    <span class="match-icon">${getWorksheetVectorSvgString(`${left.leftIcon} ${left.leftText}`, 30, bwLineArt)}</span>
                    <span class="match-text">${left.leftText}</span>
                    <span class="match-node-purple">●</span>
                  </div>
                  <div class="match-gap">
                    ${showTeacherKey ? `<span class="key-small font-bold" style="color:#047857;">────── คู่กับ: ${left.rightText} ──────➔</span>` : "· · · · · · ·"}
                  </div>
                  <div class="match-right">
                    <span class="match-node-teal">●</span>
                    <div style="flex:1;">
                      <div class="match-text">${right.rightText}</div>
                      ${right.rightHint ? `<div class="match-hint">${right.rightHint}</div>` : ""}
                    </div>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  // 4. Word Bank Section (เติมคำจากคลังคำพร้อมภาพเวกเตอร์)
  if (tpl?.wordBankList && tpl.wordBankItems && tpl.wordBankItems.length > 0) {
    sectionsHtml += `
      <div class="activity-block">
        <div class="section-heading">ตอนที่ 1: เลือกคำที่กำหนดให้ในคลังคำ เติมลงในช่องว่างให้ถูกต้อง</div>
        <div class="word-bank-box">
          ${tpl.wordBankList.map((w) => `<span class="wb-pill">${w}</span>`).join("")}
        </div>
        <div class="wb-sentences">
          ${tpl.wordBankItems
            .map(
              (item) => `
              <div class="wb-line">
                <span class="wb-emoji">${getWorksheetVectorSvgString(`${item.hintEmoji} ${item.blankAnswer}`, 24, bwLineArt)}</span>
                <span>${item.sentenceBefore}</span>
                <span class="wb-blank">${showTeacherKey ? `<strong class="key-text">${item.blankAnswer}</strong>` : ".........................................."}</span>
                <span>${item.sentenceAfter}</span>
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  // 5. Brain & Coloring Section (เชาวน์ปัญญา ซูโดกุภาพเวกเตอร์ & ระบายสี)
  if (tpl?.brainPuzzles && tpl.brainPuzzles.length > 0) {
    sectionsHtml += `
      <div class="activity-block">
        <div class="section-heading">ตอนที่ 1: กิจกรรมเชาวน์ปัญญา มิติสัมพันธ์ และระบายสี</div>
        ${tpl.brainPuzzles
          .map((pz, idx) => {
            if (pz.subtype === "sudoku-4x4" && pz.grid) {
              return `
                <div class="vmath-card">
                  <div class="vmath-prompt">ข้อ ${idx + 1}. ${pz.instruction}</div>
                  <table class="sudoku-table">
                    ${pz.grid
                      .map(
                        (row) => `
                        <tr>
                          ${row
                            .map(
                              (cell) =>
                                `<td class="${cell === "?" ? "sudoku-blank" : ""}">${
                                  cell === "?"
                                    ? showTeacherKey
                                      ? getWorksheetVectorSvgString(pz.answer, 28, bwLineArt)
                                      : ""
                                    : getWorksheetVectorSvgString(cell, 28, bwLineArt)
                                }</td>`
                            )
                            .join("")}
                        </tr>
                      `
                      )
                      .join("")}
                  </table>
                  ${showTeacherKey ? `<div class="ans-box"><strong>เฉลย:</strong> ${pz.answer}</div>` : ""}
                </div>
              `;
            }
            if (pz.subtype === "pattern" && pz.sequence) {
              return `
                <div class="vmath-card">
                  <div class="vmath-prompt">ข้อ ${idx + 1}. ${pz.instruction}</div>
                  <div class="pattern-row">
                    ${pz.sequence
                      .map(
                        (s) =>
                          `<div class="pattern-box ${s === "?" ? "pattern-blank" : ""}">${
                            s === "?"
                              ? showTeacherKey
                                ? getWorksheetVectorSvgString(pz.answer, 24, bwLineArt)
                                : "?"
                              : getWorksheetVectorSvgString(s, 24, bwLineArt)
                          }</div>`
                      )
                      .join(`<span class="pattern-arrow">→</span>`)}
                  </div>
                </div>
              `;
            }
            if (pz.subtype === "color-count") {
              const shapes = Array.from({ length: 10 })
                .map(() => `<span class="color-shape">${getWorksheetVectorSvgString(pz.colorEmoji || "star", 32, true)}</span>`)
                .join(" ");
              return `
                <div class="vmath-card">
                  <div class="vmath-prompt">ข้อ ${idx + 1}. ${pz.instruction}</div>
                  <div class="color-shapes-row">${shapes}</div>
                </div>
              `;
            }
            return "";
          })
          .join("")}
      </div>
    `;
  }

  // 6. Standard Multiple Choice Questions (ข้อสอบปรนัย / ทบทวนท้ายใบงาน - ไม่แสดงในใบงานศิลปะสร้างสรรค์)
  if (tpl?.activityType !== "creative" && ws.questions && ws.questions.length > 0) {
    const hasVisualPartAbove = Boolean(sectionsHtml);
    sectionsHtml += `
      <div class="activity-block">
        ${
          hasVisualPartAbove
            ? `<div class="section-heading">📝 ตอนที่ 2: คำถามทบทวนความเข้าใจ (กากบาทหรือวงกลมข้อที่ถูกต้องที่สุด)</div>`
            : ""
        }
        ${ws.questions
          .map(
            (q, idx) => `
          <div class="question">
            <div class="q-num">ข้อที่ ${idx + 1}. ${q.questionText}</div>
            ${
              q.svgContent
                ? `<div class="q-image-wrap" style="text-align: ${q.imageAlign || "center"};">${q.svgContent}</div>`
                : ""
            }
            ${
              q.imageUrl
                ? `<div class="q-image-wrap" style="text-align: ${q.imageAlign || "center"};"><img src="${q.imageUrl}" style="max-height: 165px; max-width: 100%; border-radius: 6px; border: 1px solid #ddd;" /></div>`
                : ""
            }
            <div class="choices">
              ${q.choices
                .map(
                  (c, ci) => `
                <div class="choice-item">
                  <span class="choice-circle">${CHOICE_LABELS[ci]}</span> ${cleanChoiceText(c)}
                  ${
                    showTeacherKey && CHOICE_LABELS[ci] === q.correctAnswer
                      ? '<span class="correct-badge"> ✓ (เฉลย)</span>'
                      : ""
                  }
                </div>
              `
                )
                .join("")}
            </div>
            ${
              showTeacherKey
                ? `<div class="ans-box"><strong>💡 คำอธิบาย:</strong> ${q.explanation}</div>`
                : ""
            }
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  return sectionsHtml;
}

export function openStudioPrintWindow(options: {
  worksheet: WorksheetData;
  template?: StudioWorksheetTemplate | null;
  config: StudioCustomizationConfig;
  mode: "student" | "teacher" | "batch-class";
  students?: BatchPrintStudent[];
}) {
  const { worksheet: ws, template: tpl = null, config, mode, students = [] } = options;

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("กรุณาอนุญาตป็อปอัปในเบราว์เซอร์เพื่อพิมพ์ใบงาน");
    return;
  }

  const borderMeta = STUDIO_BORDERS.find((b) => b.id === config.borderStyle) ?? STUDIO_BORDERS[0];
  const mascotMeta = STUDIO_MASCOTS.find((m) => m.id === config.mascotId);
  const mascotUrl = mascotMeta?.img ? `${window.location.origin}${mascotMeta.img}` : "";
  const schoolLogoUrl = config.schoolLogoUrl
    ? config.schoolLogoUrl.startsWith("data:") || config.schoolLogoUrl.startsWith("http")
      ? config.schoolLogoUrl
      : `${window.location.origin}${config.schoolLogoUrl}`
    : "";

  const effectiveTitle = config.customTitle?.trim() || ws.title;
  const subjectName = getSubjectName(ws.subject) || ws.subject || "บูรณาการ";
  const levelLabel = getLevelLabel(ws.level);
  const gradeDisplay = formatGradeDisplay(ws.level, ws.grade);
  const diffLabel = getDifficultyLabel(ws.difficulty);
  const stdBadge = tpl?.standardCode || ws.standardCode || "ตามตัวชี้วัดหลักสูตรแกนกลาง";

  const recipientList: BatchPrintStudent[] =
    mode === "batch-class" && students.length > 0
      ? students
      : [{ name: "", number: 0, roomName: "" }];

  const renderSingleStudentPage = (student: BatchPrintStudent, isTeacherPage: boolean) => {
    const pageTitle = isTeacherPage ? `${effectiveTitle} (ใบเฉลยสำหรับครู)` : effectiveTitle;
    const studentNameFill = student.name
      ? `<strong style="color:#1e1b4b; font-size:14pt;">${student.name}</strong>`
      : "...............................................................";
    const studentNoFill = student.number
      ? `<strong style="color:#1e1b4b; font-size:14pt;">${student.number}</strong>`
      : "..........";
    const roomFill = student.roomName
      ? `<strong style="color:#1e1b4b;">${student.roomName}</strong>`
      : `${gradeDisplay}`;

    return `
      <div class="sheet-page">
        <!-- Eduora Style Slogan & Header Capsule -->
        <div class="top-slogan-bar">
          <div class="slogan-left">
            <span class="slogan-bar-pill"></span>
            <strong>${config.schoolName ? `${config.schoolName} • ` : ""}เรียนรู้วันละนิด เก่งขึ้นทุกวัน</strong>
            <span style="color:#cbd5e1; margin: 0 4px;">|</span>
            <span style="color:#64748b; font-size: 9.5pt;">Class+ Minimal Worksheet Studio</span>
          </div>
          <div class="slogan-badge">
            แผ่นที่ 1/1 · ${stdBadge}
          </div>
        </div>

        ${
          isTeacherPage
            ? `
          <div class="teacher-key-banner">
            ✓ แผ่นเฉลยสำหรับครูผู้สอน (Teacher Answer Key & Pedagogy Guide)
          </div>
        `
            : ""
        }

        <div class="header">
          <div style="display: flex; align-items: flex-start; gap: 12px; flex: 1;">
            ${
              schoolLogoUrl
                ? `<div style="flex-shrink: 0;"><img src="${schoolLogoUrl}" alt="school logo" style="width: 56px; height: 56px; object-fit: contain; border-radius: 10px;" /></div>`
                : ""
            }
            <div class="header-left" style="flex: 1;">
              ${config.schoolName ? `<div class="school-name">${config.schoolName}</div>` : ""}
              <div class="title">${pageTitle}</div>
              <div class="subtitle">
                กลุ่มสาระการเรียนรู้${subjectName} • ระดับชั้น${levelLabel} (${gradeDisplay}) • ระดับ${diffLabel}
              </div>
              ${
                config.customHeaderSubtext?.trim()
                  ? `<div style="font-size: 11.5pt; font-weight: 700; color: #334155; margin-top: 2px;">${config.customHeaderSubtext.trim()}</div>`
                  : ""
              }
              <div class="badge-row">
                ${config.showStandardBadge ? `<span class="std-badge">ตัวชี้วัด: ${stdBadge}</span>` : ""}
                ${config.teacherName ? `<span class="std-badge">ครูผู้สอน: ${config.teacherName}</span>` : ""}
                <span class="std-badge">คะแนนเต็ม ${ws.totalPoints} คะแนน</span>
              </div>
            </div>
          </div>
          ${
            mascotUrl
              ? `<div class="header-mascot"><img src="${mascotUrl}" alt="mascot" /></div>`
              : ""
          }
        </div>

        ${
          !isTeacherPage
            ? `
          <div class="info-box">
            <span>ชื่อ-นามสกุล: ${studentNameFill}</span>
            <span>เลขที่: ${studentNoFill}</span>
            <span>ชั้น: ${roomFill}</span>
            ${config.showScoreBox ? `<span class="score-pill">คะแนน: ......... / ${ws.totalPoints}</span>` : ""}
          </div>
        `
            : ""
        }

        ${
          config.customInstruction
            ? `<div class="instruction-bar"><strong>คำชี้แจง:</strong> ${config.customInstruction}</div>`
            : ""
        }

        <div class="content">
          ${renderActivitySectionsHtml(ws, tpl, isTeacherPage, config.colorMode === "bw")}
        </div>

        <!-- Eduora Signature Creative & Reflection Zone (แสดงเฉพาะใบงานวิชาการที่ยังไม่มีพื้นที่วาดภาพ) -->
        ${
          tpl?.activityType !== "creative"
            ? `
        <div class="creative-zone-box">
          <div class="cz-header">
            <div class="cz-title">
              <span class="cz-icon">💡</span>
              <strong>พื้นที่ความคิดสร้างสรรค์ (Creative & Reflection Zone)</strong>
              <span class="cz-sub">• วาดต่อเติม ระบายสี หรือเล่าเรื่องราวต่อ</span>
            </div>
            <span class="cz-badge">สำหรับนักเรียน</span>
          </div>
          <div class="cz-canvas">
            <span>✏️ พื้นที่สำหรับนักเรียน: วาดภาพประกอบ ระบายสี หรือเขียนข้อความตามจินตนาการ</span>
          </div>
          ${mascotUrl ? `<img src="${mascotUrl}" class="cz-mascot" alt="mascot" />` : ""}
        </div>
        `
            : ""
        }

        ${
          config.customExtraNote?.trim()
            ? `<div style="margin-top: 10px; padding: 8px 12px; border: 1.5px dashed #64748b; border-radius: 10px; background: #f8fafc; font-size: 12pt; color: #1e293b; white-space: pre-wrap;"><strong>บันทึก / กิจกรรมเพิ่มเติม:</strong> ${config.customExtraNote.trim()}</div>`
            : ""
        }

        <div class="footer-note" style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
          <span>🌱 ${config.encouragementNote ? `${config.encouragementNote}` : ""}</span>
          ${config.customFooterRight ? `<span style="font-size: 10.5pt; color: #64748b;">${config.customFooterRight}</span>` : `<span style="font-size: 10.5pt; color: #64748b;">Class+ Worksheet Studio • หน้า 1/1</span>`}
        </div>
      </div>
    `;
  };

  // Optional Cover Page
  const coverPageHtml = config.includeCoverPage
    ? `
      <div class="sheet-page cover-page">
        <div class="cover-inner">
          ${
            schoolLogoUrl
              ? `<img src="${schoolLogoUrl}" style="width: 90px; height: 90px; object-fit: contain; margin: 0 auto 10px;" />`
              : `<div style="font-size: 42pt; margin-bottom: 10px;">📚 ✨ 🎨</div>`
          }
          ${config.schoolName ? `<div style="font-size: 18pt; font-weight: bold; color: #475569; margin-bottom: 8px;">${config.schoolName}</div>` : ""}
          <h1 style="font-size: 28pt; font-weight: 900; color: #1e293b; margin: 12px 0;">ชุดใบกิจกรรมพัฒนาทักษะการเรียนรู้</h1>
          <div style="font-size: 20pt; font-weight: bold; color: #d97706; margin-bottom: 16px;">${effectiveTitle}</div>
          <div style="font-size: 15pt; color: #334155; margin-bottom: 24px;">
            กลุ่มสาระการเรียนรู้${subjectName} • ระดับชั้น${levelLabel} (${gradeDisplay})<br/>
            มาตรฐาน/ตัวชี้วัด: ${stdBadge}
            ${config.customHeaderSubtext?.trim() ? `<br/>${config.customHeaderSubtext.trim()}` : ""}
          </div>
          ${mascotUrl ? `<img src="${mascotUrl}" style="width: 130px; height: 130px; object-fit: contain; margin: 16px auto;" />` : ""}
          <div class="cover-student-box">
            <div>ชื่อ-นามสกุลนักเรียน: ....................................................................................</div>
            <div style="margin-top: 12px;">ชั้น: ............................ เลขที่: .................... ปีการศึกษา: ........................</div>
            ${config.teacherName ? `<div style="margin-top: 12px;">ครูผู้สอน: ${config.teacherName}</div>` : ""}
          </div>
        </div>
      </div>
    `
    : "";

  // Optional Certificate Page
  const certificatePageHtml = config.includeCertificate
    ? `
      <div class="sheet-page cert-page">
        <div class="cert-inner">
          ${
            schoolLogoUrl
              ? `<img src="${schoolLogoUrl}" style="width: 80px; height: 80px; object-fit: contain; margin: 0 auto 8px;" />`
              : `<div style="font-size: 44pt;">🏆 🌟 🎖️</div>`
          }
          <h1 style="font-size: 28pt; font-weight: 900; color: #b45309; margin: 10px 0;">เกียรติบัตรคนเก่ง (Star Achievement)</h1>
          <p style="font-size: 16pt; color: #475569;">ขอมอบเกียรติบัตรฉบับนี้เพื่อแสดงว่า</p>
          <div style="font-size: 22pt; font-weight: bold; color: #1e293b; border-bottom: 2px dotted #94a3b8; display: inline-block; min-width: 340px; padding: 8px 20px; margin: 16px 0;">
            ${recipientList.length === 1 && recipientList[0].name ? recipientList[0].name : "........................................................................."}
          </div>
          <p style="font-size: 16pt; color: #334155; line-height: 1.7;">
            ได้ผ่านการฝึกฝนและทำชุดใบกิจกรรม <strong>“${effectiveTitle}”</strong><br/>
            กลุ่มสาระการเรียนรู้${subjectName} (${gradeDisplay}) ด้วยความตั้งใจและมุ่งมั่นอย่างยอดเยี่ยม!
          </p>
          <div style="margin: 28px 0; font-size: 26pt; letter-spacing: 8px;">⭐⭐⭐⭐⭐</div>
          <div style="display: flex; justify-content: space-around; margin-top: 40px; font-size: 14pt;">
            <div>
              <div>ลงชื่อ .......................................................</div>
              <div style="margin-top: 6px;">(${config.teacherName || "ครูผู้สอนประจำวิชา"})</div>
            </div>
            <div>
              <div>วันที่ ......... / ......................... / .............</div>
              <div style="margin-top: 6px;">${config.schoolName || "สถานศึกษา"}</div>
            </div>
          </div>
        </div>
      </div>
    `
    : "";

  const studentPagesHtml =
    mode === "teacher"
      ? renderSingleStudentPage({ name: "", number: 0 }, true)
      : recipientList.map((st) => renderSingleStudentPage(st, false)).join("");

  const teacherKeyAppendHtml =
    mode !== "teacher" && config.includeAnswerKey
      ? renderSingleStudentPage({ name: "", number: 0 }, true)
      : "";

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <title>${ws.title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page { size: A4; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
      font-size: ${config.fontScale === "large" ? "15.5pt" : "14pt"};
      line-height: 1.45;
      color: #0f172a;
      margin: 0;
      padding: 0;
      ${config.colorMode === "bw" ? "filter: grayscale(100%) contrast(115%);" : ""}
    }
    .sheet-page {
      border: ${borderMeta.cssBorder};
      border-radius: 18px;
      padding: 16px 20px;
      margin-bottom: 16px;
      page-break-after: always;
      background: #ffffff;
      position: relative;
    }
    .sheet-page:last-child {
      page-break-after: auto;
    }
    .top-slogan-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 6px;
      margin-bottom: 10px;
      font-size: 10.5pt;
      color: #475569;
    }
    .slogan-left { display: flex; align-items: center; }
    .slogan-bar-pill {
      display: inline-block;
      width: 4px;
      height: 14px;
      border-radius: 99px;
      background: #10b981;
      margin-right: 8px;
    }
    .slogan-badge {
      font-size: 9.5pt;
      font-weight: 700;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      padding: 1px 8px;
      border-radius: 99px;
      color: #334155;
    }
    .teacher-key-banner {
      background: #059669;
      color: #ffffff;
      padding: 6px 14px;
      border-radius: 8px;
      font-weight: 800;
      font-size: 11pt;
      margin-bottom: 10px;
    }
    .corner-banner {
      text-align: center;
      font-size: 11pt;
      font-weight: bold;
      color: #64748b;
      margin-bottom: 8px;
      letter-spacing: 1px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #cbd5e1;
      padding-bottom: 10px;
      margin-bottom: 12px;
      gap: 12px;
    }
    .school-name {
      font-size: 12pt;
      font-weight: 700;
      color: #475569;
    }
    .title {
      font-size: 17pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
    }
    .subtitle {
      font-size: 12pt;
      color: #334155;
      margin-top: 3px;
    }
    .badge-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    .std-badge {
      font-size: 10.5pt;
      font-weight: 700;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      padding: 2px 8px;
      border-radius: 99px;
      color: #1e293b;
    }
    .header-mascot img {
      width: 68px;
      height: 68px;
      object-fit: contain;
    }
    .info-box {
      border: 1.5px solid #475569;
      background: #f8fafc;
      padding: 8px 12px;
      margin-bottom: 12px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      font-size: 12.5pt;
      border-radius: 10px;
      gap: 8px;
    }
    .score-pill {
      font-weight: 800;
      border: 1.5px solid #0f172a;
      padding: 2px 10px;
      border-radius: 8px;
      background: #fff;
    }
    .instruction-bar {
      font-size: 12pt;
      background: #fffbeb;
      border: 1px solid #fde68a;
      padding: 6px 12px;
      border-radius: 8px;
      margin-bottom: 14px;
    }
    .section-heading {
      font-size: 13.5pt;
      font-weight: 800;
      background: #f1f5f9;
      padding: 6px 12px;
      border-left: 4px solid #f59e0b;
      border-radius: 6px;
      margin: 12px 0 10px 0;
    }
    /* Tracing Styles */
    .tracing-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .tracing-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      padding: 8px 14px;
      page-break-inside: avoid;
    }
    .tracing-lead {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 170px;
      border-right: 1.5px dashed #cbd5e1;
      padding-right: 12px;
    }
    .tracing-emoji { font-size: 28pt; }
    .tracing-solid { font-size: 24pt; font-weight: 800; line-height: 1; }
    .tracing-word { font-size: 11pt; color: #475569; }
    .tracing-lines {
      flex: 1;
      display: flex;
      justify-content: space-around;
      align-items: center;
      background: repeating-linear-gradient(to bottom, transparent 0px, transparent 18px, #e2e8f0 19px);
      padding: 4px 10px;
    }
    .trace-char {
      font-size: 28pt;
      font-weight: 700;
      color: #94a3b8;
      letter-spacing: 2px;
      border-bottom: 1.5px dotted #64748b;
      padding: 0 8px;
    }
    /* Visual Math Styles */
    .vmath-card {
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      padding: 10px 14px;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .vmath-prompt { font-weight: 700; margin-bottom: 8px; }
    .vmath-equation {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      flex-wrap: wrap;
      font-size: 20pt;
    }
    .vmath-group {
      border: 1px dashed #94a3b8;
      border-radius: 10px;
      padding: 6px 12px;
      text-align: center;
      background: #f8fafc;
    }
    .vmath-sub { font-size: 10pt; color: #64748b; }
    .vmath-op { font-size: 22pt; font-weight: 800; }
    .vmath-ans-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 58px;
      height: 44px;
      border: 2px solid #0f172a;
      border-radius: 10px;
      background: #fff;
      font-size: 16pt;
      font-weight: 800;
      vertical-align: middle;
    }
    .vmath-unit { font-size: 13pt; font-weight: 700; }
    .tf-wrap { display: flex; align-items: center; justify-content: space-around; gap: 16px; flex-wrap: wrap; }
    .tf-grid {
      display: grid;
      grid-template-columns: repeat(5, 38px);
      grid-template-rows: repeat(2, 38px);
      border: 2px solid #0f172a;
    }
    .tf-cell {
      border: 1px solid #475569;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16pt;
    }
    .nb-wrap { text-align: center; margin: 6px 0; }
    .nb-whole {
      width: 48px; height: 48px; border-radius: 99px; border: 2.5px solid #0f172a;
      display: inline-flex; align-items: center; justify-content: center; font-size: 16pt; font-weight: 800;
    }
    .nb-parts { display: flex; justify-content: center; gap: 36px; }
    .nb-part {
      width: 46px; height: 46px; border-radius: 99px; border: 2px solid #0f172a;
      display: flex; align-items: center; justify-content: center; font-size: 15pt; font-weight: 700;
    }
    .nb-blank { border-style: dashed; }
    /* Matching Styles */
    .matching-grid { display: flex; flex-direction: column; gap: 12px; margin: 10px 0; }
    .matching-row { display: flex; align-items: center; justify-content: space-between; page-break-inside: avoid; }
    .match-left, .match-right {
      width: 38%;
      border: 1.5px solid #475569;
      border-radius: 12px;
      padding: 8px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #f8fafc;
    }
    .match-right { justify-content: flex-start; gap: 12px; }
    .match-icon { font-size: 22pt; }
    .match-text { font-weight: 700; font-size: 13pt; }
    .match-hint { font-size: 10.5pt; color: #64748b; }
    .match-dot { font-size: 16pt; color: #0f172a; }
    .match-node-purple {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 99px;
      border: 2px solid #7c3aed;
      background: #f5f3ff;
      color: #7c3aed;
      font-size: 9pt;
      font-weight: bold;
      flex-shrink: 0;
    }
    .match-node-teal {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 99px;
      border: 2px solid #0d9488;
      background: #f0fdfa;
      color: #0d9488;
      font-size: 9pt;
      font-weight: bold;
      flex-shrink: 0;
    }
    .match-gap { flex: 1; text-align: center; font-size: 10pt; color: #047857; }
    /* Word Bank Styles */
    .word-bank-box {
      border: 2px dashed #475569;
      border-radius: 12px;
      padding: 10px;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-bottom: 14px;
      background: #f8fafc;
    }
    .wb-pill {
      border: 1.5px solid #0f172a;
      border-radius: 99px;
      padding: 3px 14px;
      font-weight: 700;
      background: #fff;
    }
    .wb-line {
      margin-bottom: 12px;
      font-size: 14pt;
      page-break-inside: avoid;
    }
    .wb-emoji { font-size: 16pt; margin-right: 6px; }
    /* Brain & Sudoku */
    .sudoku-table {
      border-collapse: collapse;
      margin: 8px auto;
    }
    .sudoku-table td {
      width: 48px;
      height: 48px;
      border: 2px solid #0f172a;
      text-align: center;
      font-size: 20pt;
    }
    .pattern-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin: 8px 0;
    }
    .pattern-box {
      width: 46px; height: 46px; border: 1.5px solid #0f172a; border-radius: 10px;
      display: flex; align-items: center; justify-content: center; font-size: 20pt;
    }
    .pattern-blank { border: 2px dashed #0f172a; font-weight: 800; }
    .color-shapes-row {
      font-size: 30pt;
      text-align: center;
      letter-spacing: 6px;
      margin: 8px 0;
    }
    /* Multiple Choice */
    .question { margin-bottom: 14px; page-break-inside: avoid; }
    .q-num { font-weight: 700; margin-bottom: 4px; }
    .q-image-wrap { margin: 6px 0 10px 0; }
    .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; margin-left: 16px; }
    .choice-item { padding: 2px 0; display: flex; align-items: center; gap: 6px; }
    .choice-circle {
      display: inline-flex; align-items: center; justify-content: center;
      width: 22px; height: 22px; border: 1.5px solid #334155; border-radius: 99px;
      font-size: 11pt; font-weight: 700; flex-shrink: 0;
    }
    .ans-box {
      background: #f1f5f9; border-left: 4px solid #4f46e5;
      padding: 6px 10px; margin-top: 6px; margin-left: 16px; font-size: 11.5pt; border-radius: 4px;
    }
    .correct-badge, .key-text { font-weight: 800; color: #047857; }
    .creative-zone-box {
      border: 2px dashed #94a3b8;
      border-radius: 14px;
      background: #f8fafc;
      padding: 10px 14px;
      margin-top: 14px;
      position: relative;
      page-break-inside: avoid;
    }
    .cz-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .cz-title { font-size: 11pt; color: #1e293b; }
    .cz-icon { margin-right: 4px; }
    .cz-sub { font-size: 9.5pt; color: #64748b; font-weight: normal; margin-left: 4px; }
    .cz-badge {
      font-size: 9pt;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 1px 8px;
      border-radius: 99px;
      color: #475569;
    }
    .cz-canvas {
      height: 90px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10pt;
      color: #94a3b8;
    }
    .cz-mascot {
      position: absolute;
      right: 14px;
      bottom: 10px;
      width: 52px;
      height: 52px;
      object-fit: contain;
    }
    .footer-note {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1.5px dashed #cbd5e1;
      text-align: center;
      font-size: 11.5pt;
      font-weight: 600;
      color: #475569;
    }
    .cover-page, .cert-page {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 255mm;
      text-align: center;
    }
    .cover-student-box {
      margin-top: 30px;
      border: 2px solid #334155;
      border-radius: 16px;
      padding: 20px;
      font-size: 14pt;
      text-align: left;
      background: #f8fafc;
    }
  </style>
</head>
<body>
  ${coverPageHtml}
  ${studentPagesHtml}
  ${certificatePageHtml}
  ${teacherKeyAppendHtml}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`;

  printWindow.document.write(html);
  printWindow.document.close();
}
