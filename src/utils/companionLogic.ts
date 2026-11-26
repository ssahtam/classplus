export interface GazeOffset {
  pupilX: number;
  pupilY: number;
  faceX: number;
  faceY: number;
  angleDeg: number;
}

/**
 * Calculates 2D eye pupil and subtle head/face tracking offsets using Math.atan2
 * from a reference center point (anchorX, anchorY) to the current mouse position (mouseX, mouseY).
 */
export function calculateGazeOffset(
  mouseX: number,
  mouseY: number,
  anchorX: number,
  anchorY: number,
  maxPupilRadius = 7.5,
  maxFaceShift = 4.5
): GazeOffset {
  const dx = mouseX - anchorX;
  const dy = mouseY - anchorY;
  const distance = Math.hypot(dx, dy);

  if (distance < 1) {
    return { pupilX: 0, pupilY: 0, faceX: 0, faceY: 0, angleDeg: 0 };
  }

  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;

  // Smoothly scale factor based on distance so small movements near center don't jitter
  const factor = Math.min(distance / 220, 1);

  const pupilX = Number((Math.cos(angleRad) * maxPupilRadius * factor).toFixed(2));
  const pupilY = Number((Math.sin(angleRad) * maxPupilRadius * factor).toFixed(2));

  const faceX = Number((Math.cos(angleRad) * maxFaceShift * factor).toFixed(2));
  const faceY = Number((Math.sin(angleRad) * maxFaceShift * factor).toFixed(2));

  return {
    pupilX,
    pupilY,
    faceX,
    faceY,
    angleDeg: Number(angleDeg.toFixed(1)),
  };
}

/**
 * Cycles to the next quote index deterministically.
 */
export function getNextQuoteIndex(currentIndex: number, totalQuotes: number): number {
  if (totalQuotes <= 0) return 0;
  return (currentIndex + 1) % totalQuotes;
}

/**
 * Calculates percentage discount saved between full price and promo price.
 */
export function calculateDiscountPercent(promoPrice: number, fullPrice: number): number {
  if (fullPrice <= 0 || promoPrice >= fullPrice) return 0;
  return Math.round(((fullPrice - promoPrice) / fullPrice) * 100);
}

/**
 * Validates teacher login credentials or school code.
 */
export function validateLoginForm(emailOrPhone: string, password: string): {
  valid: boolean;
  error?: string;
} {
  const trimmedUser = emailOrPhone.trim();
  const trimmedPass = password.trim();

  if (!trimmedUser) {
    return { valid: false, error: 'กรุณากรอกอีเมลหรือเบอร์โทรศัพท์ของคุณครู' };
  }
  if (trimmedUser.length < 4) {
    return { valid: false, error: 'รูปแบบอีเมลหรือเบอร์โทรศัพท์สั้นเกินไป' };
  }
  if (!trimmedPass || trimmedPass.length < 4) {
    return { valid: false, error: 'กรุณากรอกรหัสผ่านอย่างน้อย 4 ตัวอักษร' };
  }
  return { valid: true };
}
