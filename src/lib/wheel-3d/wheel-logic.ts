export type WheelMode = 'students' | 'challenges';

export interface WheelItem {
  id: string;
  label: string;
  color: string;
  badgeColor: string;
  avatarIndex: number;
  removed?: boolean;
}

export interface SpinPhysicsState {
  angle: number; // Current wheel rotation in radians (clockwise positive)
  angularVelocity: number; // Current angular speed in rad/s
  isSpinning: boolean;
  tickerAngle: number; // Deflection angle of the top pointer peg in radians
  tickerVelocity: number; // Angular velocity of the pointer peg
  lastSegmentIndex: number; // Last segment index under the top pointer
  spinTimeElapsed: number; // Duration since spin started
}

export const CLAY_PALETTE = [
  { fill: '#FF7EB6', badge: '#E04D8D', name: 'Bubblegum Clay' },
  { fill: '#FFB347', badge: '#E08A1E', name: 'Tangerine Clay' },
  { fill: '#FFE066', badge: '#D9B310', name: 'Buttercup Clay' },
  { fill: '#6EE7B7', badge: '#059669', name: 'Minty Clay' },
  { fill: '#60A5FA', badge: '#2563EB', name: 'Skyberry Clay' },
  { fill: '#A78BFA', badge: '#7C3AED', name: 'Lavender Clay' },
  { fill: '#F472B6', badge: '#DB2777', name: 'Coral Rose Clay' },
  { fill: '#38BDF8', badge: '#0284C7', name: 'Ocean Breeze Clay' },
];

export const DEFAULT_STUDENTS: string[] = [
  'น้องภูมิ (Phoom)',
  'น้องมินนี่ (Minnie)',
  'น้องต้นกล้า (Tonkla)',
  'น้องแพรวา (Praewa)',
  'น้องเจเจ (JJ)',
  'น้องออมสิน (Aomsin)',
  'น้องปั้นจั่น (Panjan)',
  'น้องใบเฟิร์น (Baifern)',
  'น้องออกัส (August)',
  'น้องข้าวหอม (Khaohom)',
  'น้องคอปเตอร์ (Copter)',
  'น้องยี่หวา (Yiwa)',
];

export const DEFAULT_CHALLENGES: string[] = [
  'เต้นท่าไก่ย่าง 10 วินาที',
  'บอกข้อดีของเพื่อนข้างๆ 1 ข้อ',
  'ท่องสูตรคูณแม่ 7 ถอยหลัง',
  'ทำเสียงสัตว์ที่ชอบที่สุด 3 ชนิด',
  'รับคะแนนพิเศษ +2 คะแนนฟรี!',
  'ร้องเพลงฮิตติดหู 1 ท่อน',
  'ใบ้คำจากหมวดอาหารให้เพื่อนทาย',
  'โพสท่าซูเปอร์ฮีโร่สุดเท่ค้างไว้ 5 วิ',
];

export function buildWheelItems(lines: string[]): WheelItem[] {
  const cleaned = lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return cleaned.map((label, idx) => {
    const palette = CLAY_PALETTE[idx % CLAY_PALETTE.length];
    return {
      id: `item-${idx}-${encodeURIComponent(label)}`,
      label,
      color: palette.fill,
      badgeColor: palette.badge,
      avatarIndex: idx % 8,
      removed: false,
    };
  });
}

export function parseMultilineItems(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Given the wheel's clockwise rotation angle `wheelAngle` (in radians)
 * and `segmentCount` active segments, computes which segment index (`0` to `segmentCount - 1`)
 * is currently positioned under the top pointer (`12 o'clock`).
 *
 * Segment `i` spans `[i * sliceAngle, (i + 1) * sliceAngle)` in the wheel's local frame
 * measured clockwise from 12 o'clock when `wheelAngle = 0`.
 * When the wheel rotates clockwise by `wheelAngle`, the angle on the wheel currently
 * at 12 o'clock is `(-wheelAngle) mod 2π`.
 */
export function getWinningSegmentIndex(wheelAngle: number, segmentCount: number): number {
  if (segmentCount <= 0) return -1;
  const twoPi = Math.PI * 2;
  const sliceAngle = twoPi / segmentCount;
  const normalizedPointerAngle = (((-wheelAngle) % twoPi) + twoPi) % twoPi;
  const index = Math.floor(normalizedPointerAngle / sliceAngle);
  return Math.min(segmentCount - 1, Math.max(0, index));
}

/**
 * Advances the wheel physics and top pointer peg spring simulation by `dt` seconds.
 * Returns updated state and whether a segment peg just struck the ticker (`didTick`).
 */
export function stepWheelPhysics(
  state: SpinPhysicsState,
  segmentCount: number,
  dt: number
): { nextState: SpinPhysicsState; didTick: boolean; justStopped: boolean } {
  const clampedDt = Math.min(Math.max(dt, 0), 0.35);
  if (segmentCount <= 0) {
    return {
      nextState: { ...state, isSpinning: false, angularVelocity: 0 },
      didTick: false,
      justStopped: false,
    };
  }

  let { angle, angularVelocity, isSpinning, tickerAngle, tickerVelocity, lastSegmentIndex, spinTimeElapsed } = state;
  let didTick = false;
  let justStopped = false;

  if (isSpinning) {
    spinTimeElapsed += clampedDt;
    angle += angularVelocity * clampedDt;

    // Realistic viscous + dry coulomb friction deceleration (~3.5-4.5s total spin duration)
    const viscousDrag = 0.85; // proportional decay
    const dryFriction = 0.65; // constant slow-down near the end
    angularVelocity *= Math.exp(-viscousDrag * clampedDt);
    angularVelocity = Math.max(0, angularVelocity - dryFriction * clampedDt);

    const currentSegment = getWinningSegmentIndex(angle, segmentCount);
    if (lastSegmentIndex !== -1 && currentSegment !== lastSegmentIndex) {
      didTick = true;
      // Deflect the pointer peg based on wheel speed
      const impulse = Math.min(0.65, 0.22 + angularVelocity * 0.045);
      tickerAngle = -impulse;
      tickerVelocity = -impulse * 4.5;
      // Subtle energy loss when hitting a peg at very low speed
      if (angularVelocity < 1.5) {
        angularVelocity *= 0.92;
      }
    }
    lastSegmentIndex = currentSegment;

    if (angularVelocity <= 0.08) {
      angularVelocity = 0;
      isSpinning = false;
      justStopped = true;
    }
  } else {
    lastSegmentIndex = getWinningSegmentIndex(angle, segmentCount);
  }

  // Second-order spring-damper physics for the playful top pointer peg
  const stiffness = 210;
  const damping = 14;
  const springForce = -stiffness * tickerAngle - damping * tickerVelocity;
  tickerVelocity += springForce * clampedDt;
  tickerAngle += tickerVelocity * clampedDt;

  // Clamp peg deflection to physical bounds
  if (tickerAngle < -0.78) {
    tickerAngle = -0.78;
    tickerVelocity *= -0.3;
  } else if (tickerAngle > 0.35) {
    tickerAngle = 0.35;
    tickerVelocity *= -0.3;
  }

  return {
    nextState: {
      angle,
      angularVelocity,
      isSpinning,
      tickerAngle,
      tickerVelocity,
      lastSegmentIndex,
      spinTimeElapsed,
    },
    didTick,
    justStopped,
  };
}

/**
 * Computes an initial spin angular velocity (rad/s) given a normalized power factor [0..1]
 * so the wheel spins multiple full turns with natural variability.
 */
export function createSpinImpulse(seedRandom: number = Math.random()): number {
  const clamped = Math.min(1, Math.max(0, seedRandom));
  return 11.5 + clamped * 6.5; // ~11.5 to 18.0 rad/s (roughly 4 to 7 full revolutions)
}
