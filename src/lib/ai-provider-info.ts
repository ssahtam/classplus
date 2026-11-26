// 📌 หน้าที่: ข้อมูลผู้ให้บริการ AI ของระบบสร้างแผนการสอนที่ "ตรงกับเส้นทางที่ใช้จริง" ใน /api/ai-lesson-plan
// DOC-6: ใช้ร่วมกันทั้ง UI (ป้าย/คำอธิบาย) และ route (ชื่อ provider/model ที่ตอบกลับจริง รวมกรณี fallback)

export type AiModelProvider = "gemini" | "deepseek" | "pollinations" | "qwen" | "typhoon";

/** โมเดล Pollinations ที่ route ใช้จริงสำหรับแต่ละโหมด */
export const POLLINATIONS_MODEL_FOR: Record<AiModelProvider, string> = {
  gemini: "openai",
  deepseek: "deepseek",
  pollinations: "openai",
  qwen: "qwen-coder",
  typhoon: "openai",
};

export const GEMINI_PRIMARY_MODEL = "gemini-flash-lite-latest";

export interface AiProviderInfo {
  label: string;
  /** เส้นทางที่ route ใช้จริง */
  route: string;
  /** ข้อความเรื่อง API key/ค่าใช้จ่ายที่ตรงความจริง */
  access: string;
}

export const AI_PROVIDER_INFO: Record<AiModelProvider, AiProviderInfo> = {
  gemini: {
    label: "Google Gemini Flash-Lite",
    route: `Google Gemini (${GEMINI_PRIMARY_MODEL} และสลับรุ่น Gemini อัตโนมัติเมื่อรุ่นแรกไม่ตอบ) หาก Gemini ไม่พร้อมหรือไม่ได้ตั้งค่าคีย์ส่วนกลาง ระบบจะสลับไปใช้ Pollinations (openai) และแจ้งให้ทราบ`,
    access: "ครูไม่ต้องใส่ API Key — ใช้คีย์ส่วนกลางของระบบ (ผู้ดูแลตั้งค่า)",
  },
  deepseek: {
    label: "DeepSeek ผ่าน Pollinations",
    route: "บริการสาธารณะ Pollinations (โมเดล deepseek) หากไม่ตอบจะสลับไปใช้ Pollinations (openai) และแจ้งให้ทราบ",
    access: "ไม่ต้องใช้ API Key · บริการสาธารณะภายนอก ไม่รับประกันความพร้อมใช้งาน",
  },
  pollinations: {
    label: "Pollinations (openai)",
    route: "บริการสาธารณะ Pollinations (โมเดล openai)",
    access: "ไม่ต้องใช้ API Key · บริการสาธารณะภายนอก ไม่รับประกันความพร้อมใช้งาน",
  },
  qwen: {
    label: "Qwen Coder ผ่าน Pollinations",
    route: "บริการสาธารณะ Pollinations (โมเดล qwen-coder) หากไม่ตอบจะสลับไปใช้ Pollinations (openai)",
    access: "ไม่ต้องใช้ API Key · บริการสาธารณะภายนอก",
  },
  typhoon: {
    label: "โหมดสำนวนไทยทางการ (ไม่ใช่โมเดล Typhoon)",
    route: "ใช้ Google Gemini พร้อมคำสั่งเน้นสำนวนไทย หากไม่พร้อมสลับไป Pollinations (openai)",
    access: "ครูไม่ต้องใส่ API Key",
  },
};

export function normalizeAiProvider(value: unknown): AiModelProvider {
  return typeof value === "string" && value in AI_PROVIDER_INFO ? (value as AiModelProvider) : "gemini";
}

/** ป้ายแสดงเส้นทางที่ตอบกลับจริง เช่น "Google Gemini (gemini-3.8-flash)" หรือ "Pollinations (openai)" */
export function describeActualAiEngine(provider: string | undefined, model: string | undefined): string {
  const m = (model || "").trim() || "ไม่ทราบรุ่น";
  if (provider === "gemini") return `Google Gemini (${m})`;
  if (provider === "pollinations") return `Pollinations (${m})`;
  return `${provider || "ไม่ทราบผู้ให้บริการ"} (${m})`;
}
