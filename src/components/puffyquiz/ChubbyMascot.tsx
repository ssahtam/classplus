'use client';
import React from 'react';

export interface ColorOptionConfig {
  index: number;
  nameTh: string;
  shapeNameTh: string;
  symbol: string;
  btnClass: string;
  bgHex: string;
  borderHex: string;
  textClass: string;
  badgeBg: string;
  shortcutLeft: string;
  shortcutRight: string;
}

export const COLOR_CONFIGS: ColorOptionConfig[] = [
  {
    index: 0,
    nameTh: 'สีแดง',
    shapeNameTh: 'สามเหลี่ยม',
    symbol: '▲',
    btnClass: 'puffy-btn puffy-red',
    bgHex: '#D93348',
    borderHex: '#A3202F',
    textClass: 'text-white',
    badgeBg: 'bg-[#D93348]',
    shortcutLeft: 'A',
    shortcutRight: 'J',
  },
  {
    index: 1,
    nameTh: 'สีน้ำเงิน',
    shapeNameTh: 'ข้าวหลามตัด',
    symbol: '◆',
    btnClass: 'puffy-btn puffy-blue',
    bgHex: '#1B6FE0',
    borderHex: '#11489A',
    textClass: 'text-white',
    badgeBg: 'bg-[#1B6FE0]',
    shortcutLeft: 'S',
    shortcutRight: 'K',
  },
  {
    index: 2,
    nameTh: 'สีเหลือง',
    shapeNameTh: 'วงกลม',
    symbol: '●',
    btnClass: 'puffy-btn puffy-yellow',
    bgHex: '#F2A516',
    borderHex: '#B87800',
    textClass: 'text-[#2B2A33]',
    badgeBg: 'bg-[#F2A516]',
    shortcutLeft: 'D',
    shortcutRight: 'L',
  },
  {
    index: 3,
    nameTh: 'สีเขียว',
    shapeNameTh: 'สี่เหลี่ยม',
    symbol: '■',
    btnClass: 'puffy-btn puffy-green',
    bgHex: '#168A4A',
    borderHex: '#0E5E32',
    textClass: 'text-white',
    badgeBg: 'bg-[#168A4A]',
    shortcutLeft: 'F',
    shortcutRight: ';',
  },
];

export const GeometricShapeIcon: React.FC<{
  index: number;
  size?: number;
  className?: string;
}> = ({ index, size = 44, className = '' }) => {
  switch (index) {
    case 0: // Triangle ▲
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          className={`shrink-0 overflow-visible shape-icon-anim ${className}`}
          aria-hidden="true"
        >
          <path
            d="M32 8 L58 54 Q60 58 55 58 L9 58 Q4 58 6 54 Z"
            fill="#FFFFFF"
            stroke="#2B2A33"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M31 17 L20 38"
            stroke="#D93348"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      );
    case 1: // Diamond ◆
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          className={`shrink-0 overflow-visible ${className}`}
          aria-hidden="true"
        >
          <path
            d="M32 6 L58 32 L32 58 L6 32 Z"
            fill="#FFFFFF"
            stroke="#2B2A33"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M32 15 L19 28"
            stroke="#1B6FE0"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      );
    case 2: // Circle ●
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          className={`shrink-0 overflow-visible ${className}`}
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="24"
            fill="#FFFFFF"
            stroke="#2B2A33"
            strokeWidth="5"
          />
          <path
            d="M20 22 A14 14 0 0 1 34 16"
            fill="none"
            stroke="#F2A516"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.65"
          />
        </svg>
      );
    default: // Square ■
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          className={`shrink-0 overflow-visible ${className}`}
          aria-hidden="true"
        >
          <rect
            x="10"
            y="10"
            width="44"
            height="44"
            rx="9"
            fill="#FFFFFF"
            stroke="#2B2A33"
            strokeWidth="5"
          />
          <path
            d="M19 19 L33 19"
            stroke="#168A4A"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.6"
          />
        </svg>
      );
  }
};

export type HatStyle =
  | 'DEFAULT'
  | 'NONE'
  | 'KIDCAP'
  | 'CROWN'
  | 'VIKING'
  | 'CHEF'
  | 'WIZARD'
  | 'AFRO'
  | 'HEADBAND';

export type GlassesStyle =
  | 'NONE'
  | 'THUG_SHADES'
  | 'STAR_GLASSES'
  | 'NERD_GLASSES'
  | 'HEART_EYES'
  | 'PIRATE_PATCH'
  | 'HERO_MASK';

export type AccessoryStyle =
  | 'NONE'
  | 'BOWTIE'
  | 'GOLD_CHAIN'
  | 'LOLLIPOP'
  | 'MUSTACHE'
  | 'PACIFIER'
  | 'BLUSH_HEARTS';

export interface CustomAvatarConfig {
  baseId: number;
  hat: HatStyle;
  glasses: GlassesStyle;
  accessory: AccessoryStyle;
}

export const HAT_OPTIONS: { id: HatStyle; label: string; emoji: string }[] = [
  { id: 'DEFAULT', label: 'ค่าเริ่มต้น', emoji: '✨' },
  { id: 'KIDCAP', label: 'หมวกคอปเตอร์', emoji: '🧢' },
  { id: 'CROWN', label: 'มงกุฎราชา', emoji: '👑' },
  { id: 'VIKING', label: 'หมวกไวกิ้ง', emoji: '🪖' },
  { id: 'WIZARD', label: 'หมวกพ่อมด', emoji: '🧙' },
  { id: 'CHEF', label: 'หมวกเชฟ', emoji: '👨‍🍳' },
  { id: 'AFRO', label: 'ผมแอฟโฟร่', emoji: '🦱' },
  { id: 'HEADBAND', label: 'ผ้าคาดหัวสู้ๆ', emoji: '🎌' },
];

export const GLASSES_OPTIONS: { id: GlassesStyle; label: string; emoji: string }[] = [
  { id: 'NONE', label: 'ไม่ใส่แว่น', emoji: '👀' },
  { id: 'THUG_SHADES', label: 'แว่นดำสุดเท่', emoji: '😎' },
  { id: 'STAR_GLASSES', label: 'แว่นซุปตาร์ดาว', emoji: '🤩' },
  { id: 'NERD_GLASSES', label: 'แว่นเด็กเนิร์ด', emoji: '🤓' },
  { id: 'HEART_EYES', label: 'แว่นเลิฟหัวใจ', emoji: '😍' },
  { id: 'PIRATE_PATCH', label: 'โจรสลัดตาเดียว', emoji: '🏴‍☠️' },
  { id: 'HERO_MASK', label: 'หน้ากากฮีโร่', emoji: '🦸' },
];

export const ACCESSORY_OPTIONS: { id: AccessoryStyle; label: string; emoji: string }[] = [
  { id: 'NONE', label: 'ไม่มีพร็อพ', emoji: '➖' },
  { id: 'BOWTIE', label: 'หูกระต่ายแดง', emoji: '🎀' },
  { id: 'MUSTACHE', label: 'หนวดคุณลุง', emoji: '🥸' },
  { id: 'LOLLIPOP', label: 'อมยิ้มสายรุ้ง', emoji: '🍭' },
  { id: 'PACIFIER', label: 'จุกนมเบบี๋', emoji: '👶' },
  { id: 'GOLD_CHAIN', label: 'สร้อยทองแร็ป', emoji: '⛓️' },
  { id: 'BLUSH_HEARTS', label: 'แก้มหัวใจวิ้ง', emoji: '💖' },
];

export function createRandomAvatarConfig(): CustomAvatarConfig {
  const randomItem = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    baseId: Math.floor(Math.random() * 8),
    hat: randomItem(HAT_OPTIONS).id,
    glasses: randomItem(GLASSES_OPTIONS).id,
    accessory: randomItem(ACCESSORY_OPTIONS).id,
  };
}

export interface AvatarPreset {
  id: number;
  name: string;
  skinColor: string;
  cheekColor: string;
  hatColor: string;
  earType: 'KIDCAP' | 'CAT' | 'BEAR' | 'FROG' | 'MOCHI' | 'SHIBA' | 'BUNNY' | 'DARUMA';
  expression: 'CHEEKY' | 'LAUGH' | 'SMUG' | 'DERP' | 'STAR' | 'TONGUE' | 'WINK' | 'EXCITED';
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 0, name: 'ทาโร่แก้มป่อง', skinColor: '#FFE2C6', cheekColor: '#FF6B81', hatColor: '#D93348', earType: 'KIDCAP', expression: 'TONGUE' },
  { id: 1, name: 'โมจิพุงกลม', skinColor: '#FFF5EB', cheekColor: '#FF7F96', hatColor: '#F2A516', earType: 'MOCHI', expression: 'CHEEKY' },
  { id: 2, name: 'เหมียวซ่าหน้ามึน', skinColor: '#FFEAA7', cheekColor: '#FF6B81', hatColor: '#1B6FE0', earType: 'CAT', expression: 'SMUG' },
  { id: 3, name: 'กบเขียวตาโต', skinColor: '#A3F7B5', cheekColor: '#FF7675', hatColor: '#168A4A', earType: 'FROG', expression: 'DERP' },
  { id: 4, name: 'หมีตุ้ยนุ้ย', skinColor: '#F3C69F', cheekColor: '#FF5252', hatColor: '#FF9F43', earType: 'BEAR', expression: 'LAUGH' },
  { id: 5, name: 'ชิบะแก้มย้วย', skinColor: '#FFD180', cheekColor: '#FF6B81', hatColor: '#D93348', earType: 'SHIBA', expression: 'WINK' },
  { id: 6, name: 'ต่ายน้อยจอมป่วน', skinColor: '#FDEEF4', cheekColor: '#FF6B81', hatColor: '#A29BFE', earType: 'BUNNY', expression: 'STAR' },
  { id: 7, name: 'ดารุมะจอมพลัง', skinColor: '#FF7675', cheekColor: '#FFD45A', hatColor: '#D63031', earType: 'DARUMA', expression: 'EXCITED' },
];

export const ChubbyCartoonAvatar: React.FC<{
  avatarId?: number;
  customConfig?: CustomAvatarConfig;
  size?: number;
  mood?: 'NORMAL' | 'WINNER' | 'SHOCKED' | 'DUEL';
  className?: string;
}> = ({ avatarId = 0, customConfig, size = 72, mood = 'NORMAL', className = '' }) => {
  const effectiveBaseId = customConfig ? customConfig.baseId : avatarId;
  const preset = AVATAR_PRESETS[Math.abs(effectiveBaseId) % AVATAR_PRESETS.length];
  const hat: HatStyle = customConfig?.hat || 'DEFAULT';
  const glasses: GlassesStyle = customConfig?.glasses || 'NONE';
  const accessory: AccessoryStyle = customConfig?.accessory || 'NONE';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`shrink-0 overflow-visible select-none ${className}`}
      role="img"
      aria-label={preset.name}
    >
      {/* Afro behind head if hat === 'AFRO' */}
      {hat === 'AFRO' && (
        <g>
          <circle cx="35" cy="30" r="22" fill="#A29BFE" stroke="#2B2A33" strokeWidth="5" />
          <circle cx="85" cy="30" r="22" fill="#FF6B81" stroke="#2B2A33" strokeWidth="5" />
          <circle cx="60" cy="20" r="25" fill="#FFD45A" stroke="#2B2A33" strokeWidth="5" />
        </g>
      )}

      {/* Ears behind head */}
      {preset.earType === 'CAT' && (
        <g>
          <path d="M22 44 L16 14 L46 26 Z" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" strokeLinejoin="round" />
          <path d="M98 44 L104 14 L74 26 Z" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" strokeLinejoin="round" />
          <path d="M25 36 L22 21 L39 28 Z" fill={preset.cheekColor} />
          <path d="M95 36 L98 21 L81 28 Z" fill={preset.cheekColor} />
        </g>
      )}

      {preset.earType === 'BEAR' && (
        <g>
          <circle cx="24" cy="26" r="14" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
          <circle cx="24" cy="26" r="6" fill={preset.cheekColor} />
          <circle cx="96" cy="26" r="14" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
          <circle cx="96" cy="26" r="6" fill={preset.cheekColor} />
        </g>
      )}

      {preset.earType === 'FROG' && (
        <g>
          <circle cx="34" cy="22" r="13" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
          <circle cx="86" cy="22" r="13" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
        </g>
      )}

      {preset.earType === 'BUNNY' && (
        <g>
          <ellipse cx="40" cy="18" rx="9" ry="18" transform="rotate(-10 40 18)" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
          <ellipse cx="40" cy="18" rx="4" ry="11" transform="rotate(-10 40 18)" fill={preset.cheekColor} />
          <ellipse cx="80" cy="18" rx="9" ry="18" transform="rotate(10 80 18)" fill={preset.skinColor} stroke="#2B2A33" strokeWidth="5" />
          <ellipse cx="80" cy="18" rx="4" ry="11" transform="rotate(10 80 18)" fill={preset.cheekColor} />
        </g>
      )}

      {preset.earType === 'SHIBA' && (
        <g>
          <path d="M20 42 L14 14 L46 24 Z" fill="#F2A516" stroke="#2B2A33" strokeWidth="5" strokeLinejoin="round" />
          <path d="M100 42 L106 14 L74 24 Z" fill="#F2A516" stroke="#2B2A33" strokeWidth="5" strokeLinejoin="round" />
        </g>
      )}

      {/* Chubby Pear-Shaped Gag Cartoon Head with Extra Puffy Cheeks */}
      <path
        d="M60 20
           C88 20, 102 38, 104 60
           C112 72, 112 96, 92 104
           C78 109, 42 109, 28 104
           C8 96, 8 72, 16 60
           C18 38, 32 20, 60 20 Z"
        fill={preset.skinColor}
        stroke="#2B2A33"
        strokeWidth="5.5"
        strokeLinejoin="round"
      />

      {/* Big Puffy Rosy Gag-Manga Cheeks */}
      <ellipse cx="26" cy="77" rx="13" ry="9.5" fill={preset.cheekColor} stroke="#2B2A33" strokeWidth="3" />
      <ellipse cx="23" cy="74" rx="4" ry="2.2" fill="#FFFFFF" opacity="0.75" />
      <ellipse cx="94" cy="77" rx="13" ry="9.5" fill={preset.cheekColor} stroke="#2B2A33" strokeWidth="3" />
      <ellipse cx="91" cy="74" rx="4" ry="2.2" fill="#FFFFFF" opacity="0.75" />

      {/* Blush Hearts Accessory */}
      {accessory === 'BLUSH_HEARTS' && (
        <g>
          <path d="M26 82 C20 76, 18 70, 23 68 C26 67, 26 71, 26 71 C26 71, 26 67, 29 68 C34 70, 32 76, 26 82 Z" fill="#FF2E63" stroke="#2B2A33" strokeWidth="2" />
          <path d="M94 82 C88 76, 86 70, 91 68 C94 67, 94 71, 94 71 C94 71, 94 67, 97 68 C102 70, 100 76, 94 82 Z" fill="#FF2E63" stroke="#2B2A33" strokeWidth="2" />
        </g>
      )}

      {/* Thick Expressive Gag Eyebrows */}
      {mood === 'DUEL' ? (
        <g>
          <path d="M32 45 L50 53" stroke="#2B2A33" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M88 45 L70 53" stroke="#2B2A33" strokeWidth="5.5" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d="M33 46 Q41 40 49 46" fill="none" stroke="#2B2A33" strokeWidth="5" strokeLinecap="round" />
          <path d="M71 46 Q79 40 87 46" fill="none" stroke="#2B2A33" strokeWidth="5" strokeLinecap="round" />
        </g>
      )}

      {/* Eyes (underneath glasses) */}
      {mood === 'SHOCKED' ? (
        <g>
          <circle cx="42" cy="59" r="9" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="4.5" />
          <circle cx="42" cy="59" r="3" fill="#2B2A33" />
          <circle cx="78" cy="59" r="9" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="4.5" />
          <circle cx="78" cy="59" r="3" fill="#2B2A33" />
          <path d="M104 38 C100 48, 110 52, 108 42 Z" fill="#2F80EC" stroke="#2B2A33" strokeWidth="3" />
        </g>
      ) : preset.expression === 'LAUGH' || mood === 'WINNER' ? (
        <g>
          <path d="M33 60 Q42 50 51 60" fill="none" stroke="#2B2A33" strokeWidth="5" strokeLinecap="round" />
          <path d="M69 60 Q78 50 87 60" fill="none" stroke="#2B2A33" strokeWidth="5" strokeLinecap="round" />
        </g>
      ) : preset.expression === 'WINK' ? (
        <g>
          <circle cx="42" cy="59" r="7.5" fill="#2B2A33" />
          <circle cx="40" cy="56" r="2.8" fill="#FFFFFF" />
          <path d="M69 59 L85 55 L71 63" fill="none" stroke="#2B2A33" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <g>
          <circle cx="42" cy="59" r="8" fill="#2B2A33" />
          <circle cx="39.5" cy="56.5" r="3" fill="#FFFFFF" />
          <circle cx="78" cy="59" r="8" fill="#2B2A33" />
          <circle cx="75.5" cy="56.5" r="3" fill="#FFFFFF" />
        </g>
      )}

      {/* ============================================================
          DRESS-UP LAYER 2: GLASSES & MASKS
          ============================================================ */}
      {glasses === 'THUG_SHADES' && (
        <g>
          <rect x="22" y="50" width="32" height="17" rx="3" fill="#2B2A33" stroke="#2B2A33" strokeWidth="3" />
          <rect x="66" y="50" width="32" height="17" rx="3" fill="#2B2A33" stroke="#2B2A33" strokeWidth="3" />
          <line x1="54" y1="55" x2="66" y2="55" stroke="#2B2A33" strokeWidth="5" />
          <line x1="16" y1="53" x2="22" y2="55" stroke="#2B2A33" strokeWidth="4" />
          <line x1="98" y1="55" x2="104" y2="53" stroke="#2B2A33" strokeWidth="4" />
          {/* 8-bit white pixel shine */}
          <rect x="27" y="53" width="6" height="4" fill="#FFFFFF" />
          <rect x="33" y="57" width="6" height="4" fill="#FFFFFF" />
          <rect x="71" y="53" width="6" height="4" fill="#FFFFFF" />
          <rect x="77" y="57" width="6" height="4" fill="#FFFFFF" />
        </g>
      )}

      {glasses === 'STAR_GLASSES' && (
        <g>
          <polygon points="40,42 44,52 55,52 46,59 49,69 40,63 31,69 34,59 25,52 36,52" fill="#FFD45A" stroke="#2B2A33" strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="80,42 84,52 95,52 86,59 89,69 80,63 71,69 74,59 65,52 76,52" fill="#FFD45A" stroke="#2B2A33" strokeWidth="3.5" strokeLinejoin="round" />
          <line x1="52" y1="56" x2="68" y2="56" stroke="#2B2A33" strokeWidth="4" />
        </g>
      )}

      {glasses === 'NERD_GLASSES' && (
        <g>
          <circle cx="41" cy="58" r="14" fill="rgba(255,255,255,0.65)" stroke="#2B2A33" strokeWidth="4.5" />
          <circle cx="79" cy="58" r="14" fill="rgba(255,255,255,0.65)" stroke="#2B2A33" strokeWidth="4.5" />
          <rect x="54" y="54" width="12" height="7" rx="2" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="3" />
          <circle cx="41" cy="58" r="6" fill="none" stroke="#1B6FE0" strokeWidth="2.5" strokeDasharray="6 3" />
          <circle cx="79" cy="58" r="6" fill="none" stroke="#1B6FE0" strokeWidth="2.5" strokeDasharray="6 3" />
        </g>
      )}

      {glasses === 'HEART_EYES' && (
        <g>
          <path d="M41 69 C28 59, 25 48, 34 45 C39 43, 41 49, 41 49 C41 49, 43 43, 48 45 C57 48, 54 59, 41 69 Z" fill="#D93348" stroke="#2B2A33" strokeWidth="3.5" />
          <path d="M79 69 C66 59, 63 48, 72 45 C77 43, 79 49, 79 49 C79 49, 81 43, 86 45 C95 48, 92 59, 79 69 Z" fill="#D93348" stroke="#2B2A33" strokeWidth="3.5" />
        </g>
      )}

      {glasses === 'PIRATE_PATCH' && (
        <g>
          <line x1="20" y1="44" x2="100" y2="66" stroke="#2B2A33" strokeWidth="4.5" />
          <circle cx="42" cy="58" r="13" fill="#2B2A33" stroke="#2B2A33" strokeWidth="3" />
          <path d="M37 54 L47 62 M47 54 L37 62" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {glasses === 'HERO_MASK' && (
        <g>
          <path d="M18 52 Q40 42 60 54 Q80 42 102 52 Q98 69 78 67 Q60 63 42 67 Q22 69 18 52 Z" fill="#1B6FE0" stroke="#2B2A33" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="42" cy="58" r="6" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="3" />
          <circle cx="78" cy="58" r="6" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="3" />
        </g>
      )}

      {/* Cute Button Nose */}
      <ellipse cx="60" cy="65" rx="3.5" ry="2.5" fill="#2B2A33" />

      {/* Cheeky Gag Mouth */}
      {mood === 'SHOCKED' ? (
        <ellipse cx="60" cy="83" rx="9" ry="11" fill="#D93348" stroke="#2B2A33" strokeWidth="4.5" />
      ) : preset.expression === 'TONGUE' || preset.expression === 'CHEEKY' ? (
        <g>
          <path
            d="M44 74 Q60 82 76 74"
            fill="none"
            stroke="#2B2A33"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M53 77 C53 93, 69 93, 69 77 Z"
            fill="#E8475B"
            stroke="#2B2A33"
            strokeWidth="4"
          />
          <line x1="61" y1="78" x2="61" y2="86" stroke="#2B2A33" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path
            d="M43 74 Q51 83 60 75 Q69 83 77 74 Z"
            fill="#D93348"
            stroke="#2B2A33"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* ============================================================
          DRESS-UP LAYER 3: PROPS & ACCESSORIES
          ============================================================ */}
      {accessory === 'MUSTACHE' && (
        <path
          d="M60 70 C50 64, 34 70, 30 78 C42 80, 54 75, 60 72 C66 75, 78 80, 90 78 C86 70, 70 64, 60 70 Z"
          fill="#2B2A33"
          stroke="#2B2A33"
          strokeWidth="2"
        />
      )}

      {accessory === 'PACIFIER' && (
        <g>
          <ellipse cx="60" cy="81" rx="13" ry="9" fill="#2F80EC" stroke="#2B2A33" strokeWidth="4" />
          <circle cx="60" cy="81" r="5" fill="#FFD45A" stroke="#2B2A33" strokeWidth="3.5" />
          <path d="M51 84 A10 10 0 0 0 69 84" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}

      {accessory === 'LOLLIPOP' && (
        <g>
          <line x1="72" y1="80" x2="105" y2="96" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <line x1="72" y1="80" x2="105" y2="96" stroke="#2B2A33" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="105" cy="96" r="12" fill="#D93348" stroke="#2B2A33" strokeWidth="4" />
          <path d="M100 92 A6 6 0 0 1 110 96" fill="none" stroke="#FFD45A" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}

      {accessory === 'BOWTIE' && (
        <g>
          <polygon points="60,105 38,95 38,115" fill="#D93348" stroke="#2B2A33" strokeWidth="4" strokeLinejoin="round" />
          <polygon points="60,105 82,95 82,115" fill="#D93348" stroke="#2B2A33" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="60" cy="105" r="6" fill="#FFD45A" stroke="#2B2A33" strokeWidth="3.5" />
        </g>
      )}

      {accessory === 'GOLD_CHAIN' && (
        <path
          d="M32 100 Q60 118 88 100"
          fill="none"
          stroke="#FFD45A"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="8 4"
        />
      )}

      {/* ============================================================
          DRESS-UP LAYER 1: HATS & HEADWEAR
          ============================================================ */}
      {(mood === 'WINNER' || hat === 'CROWN') && (
        <path
          d="M32 24 L40 5 L60 18 L80 5 L88 24 Z"
          fill="#FFD45A"
          stroke="#2B2A33"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      )}

      {((hat === 'DEFAULT' && preset.earType === 'KIDCAP' && mood !== 'WINNER') ||
        hat === 'KIDCAP') && (
        <g>
          <path
            d="M24 38 C28 14, 92 14, 96 38 Z"
            fill={preset.hatColor}
            stroke="#2B2A33"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M84 32 L110 37 C112 42, 96 44, 76 38 Z"
            fill="#F2A516"
            stroke="#2B2A33"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <line x1="60" y1="18" x2="60" y2="9" stroke="#2B2A33" strokeWidth="4.5" strokeLinecap="round" />
          <ellipse cx="60" cy="8" rx="16" ry="4" fill="#1B6FE0" stroke="#2B2A33" strokeWidth="3.5" />
        </g>
      )}

      {hat === 'DEFAULT' && preset.earType === 'MOCHI' && mood !== 'WINNER' && (
        <g>
          <circle cx="60" cy="15" r="8" fill="#FF9F43" stroke="#2B2A33" strokeWidth="4" />
          <path d="M65 12 C75 4, 84 12, 72 18 Z" fill="#168A4A" stroke="#2B2A33" strokeWidth="3.5" />
        </g>
      )}

      {hat === 'VIKING' && (
        <g>
          <path d="M26 34 C10 24, 8 8, 22 6 C20 18, 26 24, 34 26 Z" fill="#FAF7F2" stroke="#2B2A33" strokeWidth="4.5" strokeLinejoin="round" />
          <path d="M94 34 C110 24, 112 8, 98 6 C100 18, 94 24, 86 26 Z" fill="#FAF7F2" stroke="#2B2A33" strokeWidth="4.5" strokeLinejoin="round" />
          <path d="M26 36 C30 14, 90 14, 94 36 Z" fill="#94A3B8" stroke="#2B2A33" strokeWidth="5" strokeLinejoin="round" />
          <rect x="24" y="32" width="72" height="7" rx="3" fill="#F2A516" stroke="#2B2A33" strokeWidth="3.5" />
        </g>
      )}

      {hat === 'WIZARD' && (
        <g>
          <path d="M60 2 L86 34 L34 34 Z" fill="#6C5CE7" stroke="#2B2A33" strokeWidth="4.5" strokeLinejoin="round" />
          <ellipse cx="60" cy="34" rx="40" ry="7" fill="#6C5CE7" stroke="#2B2A33" strokeWidth="4.5" />
          <circle cx="60" cy="22" r="4" fill="#FFD45A" />
        </g>
      )}

      {hat === 'CHEF' && (
        <g>
          <path
            d="M34 32 C22 22, 30 6, 46 12 C52 2, 68 2, 74 12 C90 6, 98 22, 86 32 Z"
            fill="#FFFFFF"
            stroke="#2B2A33"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <rect x="34" y="28" width="52" height="8" rx="2" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="4" />
        </g>
      )}

      {hat === 'HEADBAND' && (
        <g>
          <path d="M20 36 Q60 28 100 36 L98 44 Q60 36 22 44 Z" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="60" cy="36" r="5" fill="#D93348" />
        </g>
      )}

      {/* Chubby Dimple Lines under cheeks */}
      <path d="M22 90 Q27 94 33 91" fill="none" stroke="#2B2A33" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M98 90 Q93 94 87 91" fill="none" stroke="#2B2A33" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
};
