// 📌 หน้าที่: ภาพระบายสีลายเส้นขาวดำ (Coloring Pages Line-Art) สำหรับใบงานสร้างสรรค์
// วาดเป็น SVG ทั้งหมด → คมชัดทุกขนาด พิมพ์ A4 ไม่แตก ถ่ายเอกสารได้ และทุกพื้นที่เป็นรูปปิดให้เด็กระบายสีได้จริง
// ใช้ได้ทั้งบนหน้าเว็บ (dangerouslySetInnerHTML) และหน้าต่างพิมพ์ A4 (string HTML)

const S = `stroke="#1e293b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
const S3 = `stroke="#1e293b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
const W = `fill="#ffffff"`;
const N = `fill="none"`;

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = ((i * 36 - 90) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(rad) * rr).toFixed(1)},${(cy + Math.sin(rad) * rr).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}" ${W} ${S3}/>`;
}

function flower(cx: number, cy: number, r: number, stemTo: number): string {
  const petals = Array.from({ length: 6 })
    .map((_, i) => {
      const a = (i * 60 * Math.PI) / 180;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r * 0.75).toFixed(1)}" ${W} ${S3}/>`;
    })
    .join("");
  return `
    <path d="M${cx} ${cy + r} L${cx} ${stemTo}" ${N} ${S}/>
    <path d="M${cx} ${(cy + stemTo) / 2 + 10} q-22 -6 -26 -24 q20 0 26 18 z" ${W} ${S3}/>
    <path d="M${cx} ${(cy + stemTo) / 2 + 22} q22 -6 26 -24 q-20 0 -26 18 z" ${W} ${S3}/>
    ${petals}
    <circle cx="${cx}" cy="${cy}" r="${(r * 0.7).toFixed(1)}" ${W} ${S3}/>
  `;
}

function cloud(x: number, y: number, s: number = 1): string {
  return `<path d="M${x} ${y} q0 -${18 * s} ${20 * s} -${18 * s} q6 -${16 * s} ${26 * s} -${12 * s} q16 -${8 * s} ${26 * s} ${10 * s} q${18 * s} 0 ${18 * s} ${20 * s} z" ${W} ${S3}/>`;
}

const PAGES: Record<string, { viewBox: string; body: string }> = {
  // ─── ผีเสื้อแสนสวย (สมมาตร) ───
  butterfly: {
    viewBox: "0 0 400 300",
    body: (() => {
      const wing = `
        <path d="M196 120 C150 40, 60 20, 40 70 C25 110, 70 150, 196 150 Z" ${W} ${S}/>
        <path d="M196 155 C120 150, 60 175, 75 230 C88 270, 150 270, 196 175 Z" ${W} ${S}/>
        <circle cx="100" cy="85" r="20" ${W} ${S3}/>
        <circle cx="100" cy="85" r="8" ${W} ${S3}/>
        <circle cx="150" cy="115" r="11" ${W} ${S3}/>
        <circle cx="65" cy="120" r="9" ${W} ${S3}/>
        <path d="M110 200 q20 -20 45 -5 q-10 30 -45 5 z" ${W} ${S3}/>
        <circle cx="105" cy="240" r="9" ${W} ${S3}/>
      `;
      return `
        ${wing}
        <g transform="translate(400,0) scale(-1,1)">${wing}</g>
        <ellipse cx="200" cy="165" rx="12" ry="65" ${W} ${S}/>
        <circle cx="200" cy="92" r="20" ${W} ${S}/>
        <circle cx="193" cy="89" r="3" fill="#1e293b"/>
        <circle cx="207" cy="89" r="3" fill="#1e293b"/>
        <path d="M193 99 q7 6 14 0" ${N} ${S3}/>
        <path d="M193 74 C185 50, 170 40, 160 45" ${N} ${S3}/>
        <path d="M207 74 C215 50, 230 40, 240 45" ${N} ${S3}/>
        <circle cx="157" cy="45" r="6" ${W} ${S3}/>
        <circle cx="243" cy="45" r="6" ${W} ${S3}/>
        <path d="M190 140 h20 M190 165 h20 M190 190 h20" ${N} ${S3}/>
      `;
    })(),
  },

  // ─── บ้านแสนสุข (สมมาตร ใช้กับกิจกรรมวาดอีกครึ่งได้) ───
  house: {
    viewBox: "0 0 400 300",
    body: `
      ${cloud(40, 60)}
      <g transform="translate(400,0) scale(-1,1)">${cloud(40, 60)}</g>
      <path d="M20 270 Q200 255 380 270" ${N} ${S}/>
      <rect x="120" y="140" width="160" height="125" ${W} ${S}/>
      <path d="M100 145 L200 60 L300 145 Z" ${W} ${S}/>
      <circle cx="200" cy="110" r="16" ${W} ${S3}/>
      <path d="M200 94 v32 M184 110 h32" ${N} ${S3}/>
      <path d="M180 265 v-60 a20 20 0 0 1 40 0 v60" ${W} ${S}/>
      <circle cx="211" cy="235" r="3" fill="#1e293b"/>
      <rect x="135" y="165" width="32" height="32" ${W} ${S3}/>
      <path d="M151 165 v32 M135 181 h32" ${N} ${S3}/>
      <rect x="233" y="165" width="32" height="32" ${W} ${S3}/>
      <path d="M249 165 v32 M233 181 h32" ${N} ${S3}/>
      ${flower(70, 215, 13, 268)}
      ${flower(330, 215, 13, 268)}
    `,
  },

  // ─── โลกใต้ทะเล ───
  ocean: {
    viewBox: "0 0 400 300",
    body: `
      <path d="M0 255 Q50 240 100 255 T200 255 T300 255 T400 255" ${N} ${S}/>
      <path d="M40 255 C30 220, 55 200, 40 170 C30 150, 50 135, 45 120" ${N} ${S}/>
      <path d="M60 255 C70 225, 50 205, 65 180" ${N} ${S}/>
      <path d="M355 255 C345 215, 370 195, 355 160 C348 145, 362 130, 358 115" ${N} ${S}/>
      <path d="M150 40 l0 0" ${N} ${S}/>
      <!-- ปลาตัวใหญ่ -->
      <path d="M215 120 L250 95 L248 120 L250 145 Z" ${W} ${S}/>
      <ellipse cx="160" cy="120" rx="60" ry="40" ${W} ${S}/>
      <circle cx="128" cy="110" r="9" ${W} ${S3}/>
      <circle cx="130" cy="110" r="3.5" fill="#1e293b"/>
      <path d="M112 132 q8 6 16 0" ${N} ${S3}/>
      <path d="M160 82 q15 -20 35 -10 q-10 12 -15 18" ${W} ${S3}/>
      <path d="M165 95 q12 25 0 50 M185 92 q12 28 0 56" ${N} ${S3}/>
      <!-- เต่า -->
      <path d="M240 225 A45 35 0 0 1 330 225 Z" ${W} ${S}/>
      <path d="M262 225 l12 -22 l22 0 l12 22 M285 191 l0 12" ${N} ${S3}/>
      <circle cx="345" cy="212" r="15" ${W} ${S}/>
      <circle cx="349" cy="208" r="3" fill="#1e293b"/>
      <rect x="250" y="223" width="16" height="16" rx="6" ${W} ${S3}/>
      <rect x="305" y="223" width="16" height="16" rx="6" ${W} ${S3}/>
      <!-- ปลาดาว -->
      ${star(110, 240, 22)}
      <!-- ฟองอากาศ -->
      <circle cx="100" cy="70" r="8" ${W} ${S3}/>
      <circle cx="88" cy="45" r="5" ${W} ${S3}/>
      <circle cx="105" cy="25" r="10" ${W} ${S3}/>
      <!-- ปลาตัวเล็ก -->
      <path d="M330 60 L345 50 L345 70 Z" ${W} ${S3}/>
      <ellipse cx="312" cy="60" rx="20" ry="12" ${W} ${S3}/>
      <circle cx="303" cy="57" r="2.5" fill="#1e293b"/>
    `,
  },

  // ─── ผจญภัยอวกาศ ───
  space: {
    viewBox: "0 0 400 300",
    body: `
      ${star(40, 40, 14)}
      ${star(120, 250, 10)}
      ${star(360, 250, 14)}
      ${star(250, 30, 9)}
      ${star(60, 180, 9)}
      <!-- ดวงจันทร์ -->
      <path d="M95 60 A38 38 0 1 0 140 120 A30 30 0 1 1 95 60 Z" ${W} ${S}/>
      <!-- ดาวเคราะห์มีวงแหวน -->
      <circle cx="320" cy="95" r="45" ${W} ${S}/>
      <ellipse cx="320" cy="95" rx="78" ry="18" transform="rotate(-18 320 95)" ${N} ${S}/>
      <path d="M290 80 q30 -10 60 5 M285 105 q35 8 70 -2" ${N} ${S3}/>
      <!-- จรวด -->
      <g transform="rotate(20 200 170)">
        <path d="M200 60 C235 95, 235 175, 225 215 L175 215 C165 175, 165 95, 200 60 Z" ${W} ${S}/>
        <circle cx="200" cy="130" r="18" ${W} ${S}/>
        <circle cx="200" cy="130" r="9" ${W} ${S3}/>
        <path d="M175 180 L150 225 L178 215 Z" ${W} ${S}/>
        <path d="M225 180 L250 225 L222 215 Z" ${W} ${S}/>
        <path d="M183 215 Q200 265 217 215 Z" ${W} ${S}/>
        <path d="M191 215 Q200 245 209 215" ${N} ${S3}/>
        <path d="M180 92 h40" ${N} ${S3}/>
      </g>
    `,
  },

  // ─── สวนดอกไม้ ───
  garden: {
    viewBox: "0 0 400 300",
    body: `
      <path d="M0 270 Q200 255 400 270" ${N} ${S}/>
      <path d="M10 270 l8 -22 l8 22 M380 270 l8 -22 l8 22 M150 270 l6 -16 l6 16 M260 270 l6 -16 l6 16" ${N} ${S3}/>
      ${flower(80, 120, 22, 268)}
      ${flower(200, 80, 26, 268)}
      ${flower(320, 140, 20, 268)}
      <!-- เต่าทอง -->
      <ellipse cx="300" cy="55" rx="28" ry="22" ${W} ${S}/>
      <path d="M300 33 v44" ${N} ${S3}/>
      <circle cx="288" cy="50" r="5" ${W} ${S3}/>
      <circle cx="312" cy="50" r="5" ${W} ${S3}/>
      <circle cx="290" cy="66" r="4" ${W} ${S3}/>
      <circle cx="310" cy="66" r="4" ${W} ${S3}/>
      <circle cx="300" cy="30" r="10" ${W} ${S3}/>
      <path d="M295 21 l-6 -10 M305 21 l6 -10" ${N} ${S3}/>
      <!-- หอยทาก -->
      <path d="M120 262 C120 240, 165 240, 175 262 Z" ${W} ${S}/>
      <circle cx="145" cy="238" r="24" ${W} ${S}/>
      <path d="M145 238 m-12 0 a12 12 0 1 0 24 0 a6 6 0 1 0 -12 0" ${N} ${S3}/>
      <path d="M172 250 l12 -22 M178 254 l16 -18" ${N} ${S3}/>
      <circle cx="184" cy="226" r="3.5" fill="#1e293b"/>
      <circle cx="195" cy="234" r="3.5" fill="#1e293b"/>
      <!-- ดวงอาทิตย์ -->
      <circle cx="40" cy="40" r="20" ${W} ${S}/>
      <path d="M40 8 v-6 M40 72 v6 M8 40 h-6 M72 40 h6 M17 17 l-5 -5 M63 63 l5 5 M63 17 l5 -5 M17 63 l-5 5" ${N} ${S3}/>
    `,
  },

  // ─── ช้างน้อยเล่นน้ำ ───
  elephant: {
    viewBox: "0 0 400 300",
    body: `
      <path d="M20 270 Q200 258 380 270" ${N} ${S}/>
      <ellipse cx="300" cy="268" rx="70" ry="12" ${W} ${S3}/>
      <!-- ลำตัว -->
      <path d="M120 150 C120 110, 250 100, 265 150 C280 200, 260 240, 240 245 L240 268 L212 268 L212 245 L170 245 L170 268 L142 268 L142 240 C120 225, 115 190, 120 150 Z" ${W} ${S}/>
      <!-- หู -->
      <path d="M250 120 C215 95, 200 160, 230 185 C255 200, 285 165, 250 120 Z" ${W} ${S}/>
      <!-- หัว -->
      <circle cx="275" cy="140" r="42" ${W} ${S}/>
      <circle cx="285" cy="128" r="5" fill="#1e293b"/>
      <path d="M300 152 q8 4 12 -2" ${N} ${S3}/>
      <!-- งวง ชูพ่นน้ำ -->
      <path d="M305 160 C330 165, 340 140, 345 110 C348 95, 360 92, 362 105 C362 140, 345 185, 300 178" ${W} ${S}/>
      <path d="M352 95 C350 60, 330 40, 300 35 M356 92 C365 60, 385 50, 395 60 M354 93 C355 70, 345 55, 340 45" ${N} ${S3}/>
      <path d="M296 30 q-6 10 0 14 q6 -4 0 -14 z M340 40 q-6 10 0 14 q6 -4 0 -14 z M392 55 q-6 10 0 14 q6 -4 0 -14 z" ${W} ${S3}/>
      <!-- หาง -->
      <path d="M122 165 C100 170, 95 190, 100 200" ${N} ${S3}/>
      <!-- ลายผ้าคลุม -->
      <path d="M160 125 C175 165, 215 165, 225 120" ${W} ${S3}/>
      ${star(192, 140, 10)}
    `,
  },

  // ─── จรวดสมมาตร (สำหรับกิจกรรมวาดภาพสมมาตร Symmetry) ───
  rocket: {
    viewBox: "0 0 400 300",
    body: `
      <!-- ปลายจรวดและลำตัว อยู่ตรงกลาง x=200 เป๊ะ -->
      <path d="M200 48 C242 90, 242 175, 230 220 L170 220 C158 175, 158 90, 200 48 Z" ${W} ${S}/>
      <path d="M172 95 H228" ${N} ${S3}/>
      <circle cx="200" cy="142" r="22" ${W} ${S}/>
      <circle cx="200" cy="142" r="11" ${W} ${S3}/>
      <!-- ปีกซ้าย/ขวา -->
      <path d="M170 175 L132 230 L170 220 Z" ${W} ${S}/>
      <path d="M230 175 L268 230 L230 220 Z" ${W} ${S}/>
      <!-- เปลวไฟขับดัน -->
      <path d="M180 220 Q200 268 220 220 Z" ${W} ${S}/>
      <path d="M188 220 Q200 250 212 220" ${N} ${S3}/>
    `,
  },
};

export const COLORING_PAGE_KEYS = Object.keys(PAGES);

export function hasColoringSvg(key?: string): boolean {
  return !!key && key in PAGES;
}

/** คืนค่า SVG string ของภาพระบายสี (กว้างเต็มคอนเทนเนอร์) */
export function getColoringPageSvg(key: string, extraAttrs: string = ""): string {
  const page = PAGES[key] ?? PAGES.butterfly;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${page.viewBox}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" ${extraAttrs}>${page.body}</svg>`;
}

let symUid = 0;

/**
 * เอนจินวาดภาพสมมาตรแบบตารางกริด (Symmetry Grid Engine)
 * มาตรฐานเดียวกับ Teachers Pay Teachers & Canva:
 * - ตัดครึ่งทางคณิตศาสตร์ด้วย SVG clipPath ที่ x=200 เป๊ะ 100% ไม่เพี้ยน
 * - ตารางกริดนับช่อง 10 คอลัมน์ x 8 แถว
 * - ตัวเลขนับช่องสะท้อนกระจกเงา (5 4 3 2 1 | 1 2 3 4 5)
 * - เส้นสมมาตรสีแดงเด่นชัดตรงกลาง
 * - แผ่นเฉลยครูแสดงลายเส้นฝั่งขวาสีเขียวมรกต
 */
export function getSymmetryGridSvg(
  key: string,
  showSolution: boolean = false,
  extraAttrs: string = ""
): string {
  const page = PAGES[key] ?? PAGES.butterfly;
  const uid = `sym_${++symUid}`;

  // ตารางกริด 10 คอลัมน์ (คอลัมน์ละ 36px) = 360px จาก x=20 ถึง x=380
  // แถว 8 แถว (แถวละ 30px) = 240px จาก y=38 ถึง y=278
  const gridLines: string[] = [];
  const xCols = [56, 92, 128, 164, 236, 272, 308, 344];
  for (const x of xCols) {
    gridLines.push(`<line x1="${x}" y1="38" x2="${x}" y2="278" stroke="#e2e8f0" stroke-width="1.2"/>`);
  }
  for (let y = 38; y <= 278; y += 30) {
    gridLines.push(`<line x1="20" y1="${y}" x2="380" y2="${y}" stroke="#e2e8f0" stroke-width="1.2"/>`);
  }

  // ตัวเลขนับช่องสะท้อนกระจกเงาครบทั้ง 10 คอลัมน์ (5 4 3 2 1 | 1 2 3 4 5)
  // ซ้าย: 5 4 3 2 1
  // ขวา: 1 2 3 4 5
  const colLabels = [
    { x: 38, label: "5", color: "#64748b" },
    { x: 74, label: "4", color: "#64748b" },
    { x: 110, label: "3", color: "#64748b" },
    { x: 146, label: "2", color: "#64748b" },
    { x: 182, label: "1", color: "#64748b" },
    { x: 218, label: "1", color: "#0284c7" },
    { x: 254, label: "2", color: "#0284c7" },
    { x: 290, label: "3", color: "#0284c7" },
    { x: 326, label: "4", color: "#0284c7" },
    { x: 362, label: "5", color: "#0284c7" },
  ];
  const colLabelsSvg = colLabels
    .map(
      (c) =>
        `<text x="${c.x}" y="32" text-anchor="middle" font-size="10" font-weight="800" fill="${c.color}">${c.label}</text>`
    )
    .join("");

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 290" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" ${extraAttrs}>
      <defs>
        <!-- ตัดฝั่งซ้าย: x ตั้งแต่ 0 ถึง 200 -->
        <clipPath id="clip_l_${uid}">
          <rect x="0" y="0" width="200" height="300"/>
        </clipPath>
        <!-- ตัดฝั่งขวา: x ตั้งแต่ 200 ถึง 400 -->
        <clipPath id="clip_r_${uid}">
          <rect x="200" y="0" width="200" height="300"/>
        </clipPath>
      </defs>

      <!-- แถบกำกับด้านบน: แยกบรรทัดชัดเจน ไม่ทับตัวเลขนับช่อง -->
      <text x="24" y="16" font-size="11" font-weight="800" fill="#475569">← ภาพต้นแบบฝั่งซ้าย</text>
      <rect x="156" y="5" width="88" height="18" rx="9" fill="#fee2e2" stroke="#f87171" stroke-width="1"/>
      <text x="200" y="17" text-anchor="middle" font-size="9" font-weight="800" fill="#dc2626">เส้นสมมาตร</text>
      <text x="376" y="16" text-anchor="end" font-size="11" font-weight="800" fill="#0284c7">วาดต่อฝั่งขวา ✏️</text>

      <!-- กรอบนอกตารางกริด -->
      <rect x="20" y="38" width="360" height="240" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" rx="6"/>

      <!-- พื้นหลังฝั่งซ้ายนวลตาเพื่อแยกโซนต้นแบบ -->
      <path d="M20 38 H200 V278 H20 Z" fill="#f8fafc" />

      <!-- เส้นตารางกริดและตัวเลขนับช่อง 5 4 3 2 1 | 1 2 3 4 5 -->
      ${gridLines.join("")}
      ${colLabelsSvg}

      <!-- ภาพต้นแบบฝั่งซ้าย (แสดงสมบูรณ์ที่ x=0..200) -->
      <g clip-path="url(#clip_l_${uid})">
        ${page.body}
      </g>

      <!-- เฉลยฝั่งขวาสำหรับครู (ถ้าเปิดโหมดเฉลย) -->
      ${
        showSolution
          ? `
            <g clip-path="url(#clip_r_${uid})" opacity="0.9">
              ${page.body}
            </g>
            <rect x="260" y="248" width="112" height="22" rx="6" fill="#ecfdf5" stroke="#10b981" stroke-width="1.2"/>
            <text x="316" y="263" text-anchor="middle" font-size="10" font-weight="bold" fill="#047857">✓ เฉลยเส้นสมมาตร</text>
          `
          : ""
      }

      <!-- เส้นสมมาตรสีแดงตรงกลาง (เด่นชัด ไม่เบี้ยว) -->
      <line x1="200" y1="24" x2="200" y2="280" stroke="#ef4444" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>
    </svg>
  `;
}
