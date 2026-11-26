/**
 * 📌 Class+ Anti-Spam & Action Throttling Engine
 * ป้องกันการกดปุ่มรัว (Double-tap / Macro / Spam) ในเกมแบบมัลติเพลเยอร์
 * ควบคุมความถี่ให้อยู่ในระดับที่เสถียร (เช่น ไม่เกิน 4 คำขอต่อวินาทีต่ออุปกรณ์)
 */

interface RateLimitRecord {
  timestamps: number[];
}

const actionLimitMap = new Map<string, RateLimitRecord>();
const PRUNE_INTERVAL_MS = 60 * 1000;
let lastPrune = Date.now();

function pruneExpiredRecords(windowMs: number) {
  const now = Date.now();
  if (now - lastPrune < PRUNE_INTERVAL_MS) return;
  lastPrune = now;

  for (const [key, record] of actionLimitMap.entries()) {
    record.timestamps = record.timestamps.filter((t) => now - t < windowMs);
    if (record.timestamps.length === 0) {
      actionLimitMap.delete(key);
    }
  }
}

/**
 * ตรวจสอบความถี่ของคำขอ (Sliding Window Rate Limiter)
 * @param key Identifier เช่น `${pin}:${clientIp}` หรือ `${pin}:${studentName}`
 * @param maxRequests จำนวนคำขอสูงสุดที่อนุญาตในช่วงเวลา (ค่าเริ่มต้น 5)
 * @param windowMs ช่วงเวลาในการตรวจสอบ มิลลิวินาที (ค่าเริ่มต้น 1000ms = 1 วินาที)
 */
export function checkActionRateLimit(
  key: string,
  maxRequests = 5,
  windowMs = 1000
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  pruneExpiredRecords(windowMs);

  let record = actionLimitMap.get(key);
  if (!record) {
    record = { timestamps: [] };
    actionLimitMap.set(key, record);
  }

  // กรองเฉพาะ timestamp ภายใน window ล่าสุด
  record.timestamps = record.timestamps.filter((t) => now - t < windowMs);

  if (record.timestamps.length >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
    };
  }

  record.timestamps.push(now);
  return {
    allowed: true,
    remaining: maxRequests - record.timestamps.length,
  };
}
