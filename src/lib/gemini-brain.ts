// 📌 หน้าที่: บริการ Google Gemini AI Core Engine สำหรับระบบ Class+
// ออกแบบสำหรับ Multi-Tenant และ Production Deployment:
// 1. Zero-Client-Key: ผู้ใช้ไม่ต้องใส่หรือมี API Key ส่วนตัว ระบบใช้ Server Key จากระบบส่วนกลาง 100%
// 2. Multi-Tenant In-Memory LRU/TTL Response Cache: แคชคำตอบเพื่อลดโควตา API เมื่อมีครูหลายคนขอหัวข้อเดียวกัน
// 3. Concurrency Limiter & Request Queue: ป้องกัน Rate Limit (429) เมื่อมีครูเรียกพร้อมกันจำนวนมาก
// 4. Cascade Failover & Jittered Retry: สลับโมเดลอัตโนมัติ (Flash-Lite -> 3.8-Flash -> 2.5-Flash-Lite)
// 5. Zero-Crash Fallback: ส่งต่อให้ระบบจำลองหลักสูตรเมื่อ API ภายนอกขัดข้อง

import { GoogleGenAI } from "@google/genai";
import { cleanAndRepairJson } from "./thai-curriculum-brain";
import crypto from "crypto";

// ─────────────────────────────────────────────────────────────
// 1. IN-MEMORY MULTI-TENANT LRU / TTL RESPONSE CACHE
// ─────────────────────────────────────────────────────────────
interface CacheEntry {
  data: unknown;
  model?: string;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 500;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 ชั่วโมง

const g = globalThis as unknown as { __classplusAiCache?: Map<string, CacheEntry> };
if (!g.__classplusAiCache) {
  g.__classplusAiCache = new Map<string, CacheEntry>();
}
const aiResponseCache = g.__classplusAiCache;

function computeCacheKey(prefix: string, systemPrompt: string, userPrompt: string, extra = ""): string {
  const hash = crypto
    .createHash("sha256")
    .update(`${systemPrompt}:::${userPrompt}:::${extra}`)
    .digest("hex")
    .slice(0, 32);
  return `${prefix}:${hash}`;
}

function getEntryFromCache(key: string): CacheEntry | null {
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  return entry;
}

function setInCache(key: string, data: unknown, model?: string): void {
  // Evict oldest if exceeding limit
  if (aiResponseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = aiResponseCache.keys().next().value;
    if (firstKey) aiResponseCache.delete(firstKey);
  }
  aiResponseCache.set(key, {
    data,
    model,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

// ─────────────────────────────────────────────────────────────
// 2. CONCURRENCY LIMITER (ป้องกัน 429 เมื่อครูหลายคนกดพร้อมกัน)
// ─────────────────────────────────────────────────────────────
const MAX_CONCURRENT_AI_CALLS = 4;
let activeAiCalls = 0;
const aiCallQueue: Array<() => void> = [];

async function acquireAiSlot(): Promise<void> {
  if (activeAiCalls < MAX_CONCURRENT_AI_CALLS) {
    activeAiCalls++;
    return;
  }
  return new Promise<void>((resolve) => {
    aiCallQueue.push(() => {
      activeAiCalls++;
      resolve();
    });
  });
}

function releaseAiSlot(): void {
  activeAiCalls--;
  if (aiCallQueue.length > 0 && activeAiCalls < MAX_CONCURRENT_AI_CALLS) {
    const next = aiCallQueue.shift();
    if (next) next();
  }
}

// ─────────────────────────────────────────────────────────────
// 3. SECURE SERVER-SIDE GEMINI CLIENT
// ─────────────────────────────────────────────────────────────
function getGeminiClient(customApiKey?: string): GoogleGenAI | null {
  // ผู้ใช้งานปลายทางห้ามใส่คีย์เอง ระบบจะใช้คีย์ส่วนกลางจาก environment variable
  const apiKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    customApiKey?.trim() ||
    "";

  if (!apiKey || apiKey.length < 10) {
    return null;
  }

  return new GoogleGenAI({ apiKey });
}

// Helper: หน่วงเวลาสุ่ม (Jitter) ป้องกันการรุมยิงซ้ำที่เวลาเดียวกัน
function sleepWithJitter(baseMs = 300, jitterMs = 200): Promise<void> {
  const delay = baseMs + Math.floor(Math.random() * jitterMs);
  return new Promise((resolve) => setTimeout(resolve, delay));
}

// Helper: กำหนด Timeout ต่อการเรียก 1 ครั้ง ป้องกันระบบค้าง
function withTimeout<T>(promise: Promise<T>, timeoutMs = 18000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`AI_TIMEOUT_EXCEEDED (${timeoutMs}ms)`)), timeoutMs)
    ),
  ]);
}

/**
 * ⚡ queryGeminiBrain
 * เรียก Google Gemini พร้อมระบบ Cache, Concurrency Throttle, Jittered Retry และ Failover Models
 */
export async function queryGeminiBrain(
  systemPrompt: string,
  userPrompt: string,
  modelName = "gemini-flash-lite-latest",
  customApiKey?: string,
  fileAttachment?: { base64Data: string; mimeType: string }
): Promise<unknown | null> {
  const result = await queryGeminiBrainDetailed(systemPrompt, userPrompt, modelName, customApiKey, fileAttachment);
  return result ? result.data : null;
}

export interface GeminiBrainResult {
  data: unknown;
  /** ชื่อโมเดลที่ตอบกลับจริงหลัง cascade (อาจไม่ใช่โมเดลที่ขอ) */
  model: string;
  cached: boolean;
}

/**
 * ⚡ queryGeminiBrainDetailed (DOC-6)
 * เหมือน queryGeminiBrain แต่คืนชื่อโมเดลที่ใช้จริง เพื่อให้ป้ายกำกับใน UI ตรงกับเส้นทางที่ใช้จริง
 */
export async function queryGeminiBrainDetailed(
  systemPrompt: string,
  userPrompt: string,
  modelName = "gemini-flash-lite-latest",
  customApiKey?: string,
  fileAttachment?: { base64Data: string; mimeType: string }
): Promise<GeminiBrainResult | null> {
  // 1. ตรวจสอบในแคชก่อน (ถ้าไม่มีไฟล์แนบ)
  const cacheKey = !fileAttachment
    ? computeCacheKey("gemini_text", systemPrompt, userPrompt, modelName)
    : null;

  if (cacheKey) {
    const cached = getEntryFromCache(cacheKey);
    if (cached && cached.data) {
      return { data: cached.data, model: cached.model || modelName, cached: true };
    }
  }

  const ai = getGeminiClient(customApiKey);
  if (!ai) {
    console.warn("Gemini API Key is not configured on server.");
    return null;
  }

  const tryModels = [
    modelName,
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-2.5-flash-lite",
  ];
  const uniqueModels = Array.from(new Set(tryModels));

  await acquireAiSlot();

  try {
    for (let i = 0; i < uniqueModels.length; i++) {
      const currentModel = uniqueModels[i];
      try {
        const contents = fileAttachment
          ? [
              {
                role: "user",
                parts: [
                  {
                    inlineData: {
                      data: fileAttachment.base64Data,
                      mimeType: fileAttachment.mimeType,
                    },
                  },
                  {
                    text: userPrompt,
                  },
                ],
              },
            ]
          : userPrompt;

        const response = await withTimeout(
          ai.models.generateContent({
            model: currentModel,
            contents,
            config: {
              systemInstruction: systemPrompt,
              responseMimeType: "application/json",
              temperature: 0.7,
            },
          }),
          18000
        );

        const text = response?.text;
        if (text) {
          const parsed = cleanAndRepairJson(text);
          if (parsed && typeof parsed === "object") {
            if (cacheKey) setInCache(cacheKey, parsed, currentModel);
            return { data: parsed, model: currentModel, cached: false };
          }
        }
      } catch (error: any) {
        console.warn(
          `Gemini [${currentModel}] attempt failed (${error?.message || error}), cascading...`
        );
        // ถ้ายืมโควตาหรือ Rate Limit ให้รอ Jitter สั้นๆ ก่อนสลับโมเดลถัดไป
        if (i < uniqueModels.length - 1) {
          await sleepWithJitter(250, 200);
        }
      }
    }
  } finally {
    releaseAiSlot();
  }

  console.warn("All Gemini model cascades exhausted, falling back to secondary brain.");
  return null;
}

/**
 * ⚡ analyzeDocumentWithGemini
 * วิเคราะห์คู่มือครู/ชีท/เอกสาร PDF หรือรูปภาพ
 */
export async function analyzeDocumentWithGemini(
  base64Data: string,
  mimeType: string,
  promptText: string,
  customApiKey?: string
): Promise<any | null> {
  const ai = getGeminiClient(customApiKey);
  if (!ai) return null;

  const tryModels = [
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-2.5-flash-lite",
  ];

  await acquireAiSlot();

  try {
    for (let i = 0; i < tryModels.length; i++) {
      const currentModel = tryModels[i];
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: currentModel,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    inlineData: {
                      data: base64Data,
                      mimeType,
                    },
                  },
                  {
                    text: `${promptText}\n\nกรุณาสกัดข้อมูลหลักสูตร ตัวชี้วัด สาระสำคัญ ข้อเท็จจริง และเนื้อหาสำคัญจากเอกสารนี้ แล้วสรุปออกมาเป็น JSON ภาษาไทย`,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: "application/json",
            },
          }),
          20000
        );

        const text = response?.text;
        if (!text) continue;

        const parsed = cleanAndRepairJson(text);
        if (parsed) return parsed;
      } catch (error: any) {
        console.warn(`Gemini document analysis with [${currentModel}] failed:`, error?.message || error);
        if (i < tryModels.length - 1) {
          await sleepWithJitter(300, 200);
        }
      }
    }
  } finally {
    releaseAiSlot();
  }

  return null;
}

/**
 * ⚡ analyzeImageWithGeminiVision
 * วิเคราะห์ภาพถ่ายกระดาษคำตอบ / การบ้าน (OMR Vision & Homework Grading)
 */
export async function analyzeImageWithGeminiVision(
  base64Data: string,
  mimeType: string,
  promptText: string,
  customApiKey?: string
): Promise<any | null> {
  const ai = getGeminiClient(customApiKey);
  if (!ai) return null;

  const tryModels = [
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-2.5-flash-lite",
  ];

  await acquireAiSlot();

  try {
    for (let i = 0; i < tryModels.length; i++) {
      const currentModel = tryModels[i];
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: currentModel,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    inlineData: {
                      data: base64Data,
                      mimeType,
                    },
                  },
                  {
                    text: promptText,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: "application/json",
              temperature: 0.2, // ต่ำเพื่อความแม่นยำในการตรวจคำตอบ
            },
          }),
          18000
        );

        const text = response?.text;
        if (!text) continue;

        const parsed = cleanAndRepairJson(text);
        if (parsed) return parsed;
      } catch (error: any) {
        console.warn(`Gemini Vision analysis with [${currentModel}] failed:`, error?.message || error);
        if (i < tryModels.length - 1) {
          await sleepWithJitter(250, 200);
        }
      }
    }
  } finally {
    releaseAiSlot();
  }

  return null;
}
