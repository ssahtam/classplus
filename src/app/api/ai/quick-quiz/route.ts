import { NextResponse } from "next/server";
import { queryGeminiBrain } from "@/lib/gemini-brain";
import { cleanAndRepairJson } from "@/lib/thai-curriculum-brain";
import type { QuizQuestion, QuizSet } from "@/lib/puffyquiz/quizSets";

// คลังข้อสอบสำรองฉุกเฉิน (0-Delay Fallback Matrix) สำหรับกรณีเน็ตหลุดหรือ API ขัดข้อง
const FALLBACK_BANK: Record<string, Array<{ q: string; opts: [string, string, string, string]; ans: number; exp: string }>> = {
  math: [
    { q: "ผลลัพธ์ของ 125 + 375 มีค่าเท่ากับเท่าใด?", opts: ["450", "500", "550", "600"], ans: 1, exp: "125 + 375 = 500" },
    { q: "ผลคูณของ 15 × 8 มีค่าเท่ากับเท่าใด?", opts: ["110", "115", "120", "125"], ans: 2, exp: "15 × 8 = 120" },
    { q: "เศษส่วน 3/4 คิดเป็นร้อยละเท่าใด?", opts: ["25%", "50%", "75%", "100%"], ans: 2, exp: "3/4 = 0.75 = ร้อยละ 75" },
    { q: "มุมฉากมีขนาดกี่องศา?", opts: ["45 องศา", "90 องศา", "180 องศา", "360 องศา"], ans: 1, exp: "มุมฉากมีขนาดเท่ากับ 90 องศาพอดี" },
    { q: "ซื้อดินสอ 5 แท่ง ราคาแท่งละ 8 บาท ต้องจ่ายเงินกี่บาท?", opts: ["35 บาท", "40 บาท", "45 บาท", "50 บาท"], ans: 1, exp: "5 × 8 = 40 บาท" },
    { q: "ผลลัพธ์ของ (50 ÷ 5) + 12 เท่ากับข้อใด?", opts: ["18", "20", "22", "24"], ans: 2, exp: "(50 ÷ 5) = 10, แล้ว 10 + 12 = 22" },
    { q: "รูปสามเหลี่ยมมีมุมภายในรวมกันได้กี่องศา?", opts: ["90 องศา", "180 องศา", "270 องศา", "360 องศา"], ans: 1, exp: "มุมภายในรูปสามเหลี่ยมรวมกันได้ 180 องศา" },
    { q: "ข้อใดเป็นจำนวนเฉพาะ (Prime Number)?", opts: ["9", "15", "17", "21"], ans: 2, exp: "17 มีเฉพาะ 1 และ 17 ที่หารลงตัว จึงเป็นจำนวนเฉพาะ" },
    { q: "1 กิโลกรัม มีกี่กรัม?", opts: ["100 กรัม", "500 กรัม", "1,000 กรัม", "10,000 กรัม"], ans: 2, exp: "1 กิโลกรัม เท่ากับ 1,000 กรัม" },
    { q: "นาฬิกาบอกเวลา 14:30 น. เข็มสั้นชี้ระหว่างตัวเลขใด?", opts: ["1 กับ 2", "2 กับ 3", "3 กับ 4", "4 กับ 5"], ans: 1, exp: "14:30 น. คือ บ่ายสองโมงครึ่ง เข็มสั้นจะอยู่กึ่งกลางระหว่างเลข 2 กับ 3" },
  ],
  science: [
    { q: "สัตว์ในข้อใดเป็นสัตว์เลี้ยงลูกด้วยนมที่ออกลูกเป็นตัวและอาศัยอยู่ในน้ำ?", opts: ["ปลาฉลาม", "ปลาวาฬ (วาฬ)", "ปลากัด", "ม้าน้ำ"], ans: 1, exp: "วาฬเป็นสัตว์เลี้ยงลูกด้วยนม ไม่ใช่ปลา และหายใจด้วยปอด" },
    { q: "กระบวนการสร้างอาหารของพืชสีเขียวเรียกว่าอะไร?", opts: ["การหายใจ", "การสังเคราะห์ด้วยแสง", "การคายน้ำ", "การดูดซึม"], ans: 1, exp: "พืชสร้างอาหารด้วยกระบวนการสังเคราะห์ด้วยแสง (Photosynthesis)" },
    { q: "ดาวเคราะห์ดวงใดในระบบสุริยะอยู่ใกล้ดวงอาทิตย์มากที่สุด?", opts: ["ดาวพุธ", "ดาวศุกร์", "โลก", "ดาวอังคาร"], ans: 0, exp: "ดาวพุธ (Mercury) เป็นดาวเคราะห์วงในที่อยู่ใกล้ดวงอาทิตย์มากที่สุด" },
    { q: "แก๊สใดที่มีสัดส่วนมากที่สุดในบรรยากาศของโลก?", opts: ["ออกซิเจน", "คาร์บอนไดออกไซด์", "ไนโตรเจน", "ฮีเลียม"], ans: 2, exp: "แก๊สไนโตรเจนมีสัดส่วนประมาณ 78% ของบรรยากาศโลก" },
    { q: "น้ำบริสุทธิ์มีจุดเดือดที่อุณหภูมิกี่องศาเซลเซียส ณ ความดันบรรยากาศปกติ?", opts: ["0 °C", "50 °C", "100 °C", "200 °C"], ans: 2, exp: "จุดเดือดของน้ำบริสุทธิ์คือ 100 องศาเซลเซียส" },
    { q: "ผู้ผลิต (Producer) ในห่วงโซ่อาหารมักหมายถึงสิ่งมีชีวิตชนิดใด?", opts: ["พืชสีเขียว", "สัตว์กินพืช", "สัตว์กินเนื้อ", "เห็ดรา"], ans: 0, exp: "พืชสีเขียวสร้างอาหารเองได้จึงจัดเป็นผู้ผลิตในห่วงโซ่อาหาร" },
    { q: "พลังงานแสงอาทิตย์จัดเป็นพลังงานประเภทใด?", opts: ["พลังงานสิ้นเปลือง", "พลังงานหมุนเวียน", "พลังงานฟอสซิล", "พลังงานนิวเคลียร์"], ans: 1, exp: "พลังงานแสงอาทิตย์เป็นพลังงานหมุนเวียน (Renewable energy) ที่ใช้ไม่มีวันหมด" },
    { q: "ส่วนใดของเซลล์ทำหน้าที่เป็นศูนย์กลางควบคุมการทำงานและการถ่ายทอดทางพันธุกรรม?", opts: ["นิวเคลียส", "ไซโทพลาซึม", "ผนังเซลล์", "คลอโรพลาสต์"], ans: 0, exp: "นิวเคลียส (Nucleus) บรรจุสารพันธุกรรมและควบคุมการทำงานของเซลล์" },
    { q: "สารที่มีสถานะเป็นของแข็ง มีคุณสมบัติเด่นตามข้อใด?", opts: ["รูปร่างและปริมาตรคงที่", "รูปร่างเปลี่ยนตามภาชนะ", "บีบอัดให้เล็กลงได้ง่ายมาก", "แพร่กระจายเต็มภาชนะเสมอ"], ans: 0, exp: "ของแข็งมีแรงยึดเหนี่ยวระหว่างอนุภาคสูง รูปร่างและปริมาตรจึงคงที่แน่นอน" },
    { q: "อวัยวะใดทำหน้าที่สูบฉีดเลือดไปเลี้ยงส่วนต่างๆ ของร่างกาย?", opts: ["ปอด", "หัวใจ", "ตับ", "ไต"], ans: 1, exp: "หัวใจทำหน้าที่สูบฉีดโลหิตผ่านระบบหลอดเลือดไปยังอวัยวะทั่วร่างกาย" },
  ],
  english: [
    { q: "What is the English word for 'ผลไม้'?", opts: ["Vegetable", "Fruit", "Meat", "Drink"], ans: 1, exp: "Fruit แปลว่า ผลไม้" },
    { q: "Which animal is known as 'The King of the Jungle'?", opts: ["Elephant", "Tiger", "Lion", "Giraffe"], ans: 2, exp: "Lion (สิงโต) มักได้รับการขนานนามว่าเป็นเจ้าป่า" },
    { q: "What is the opposite word of 'HOT'?", opts: ["Warm", "Cold", "Dry", "Wet"], ans: 1, exp: "Hot (ร้อน) คำตรงข้ามคือ Cold (หนาว/เย็น)" },
    { q: "Choose the correct day: What day comes after Tuesday?", opts: ["Monday", "Wednesday", "Thursday", "Friday"], ans: 1, exp: "วันพุธ (Wednesday) มาต่อจากวันอังคาร (Tuesday)" },
    { q: "How many months are there in one year?", opts: ["7 months", "10 months", "12 months", "24 months"], ans: 2, exp: "1 ปี มี 12 เดือน (Twelve months)" },
    { q: "Complete the sentence: 'A bird can ______ in the sky.'", opts: ["swim", "run", "fly", "crawl"], ans: 2, exp: "นกสามารถบิน (fly) บนท้องฟ้าได้" },
    { q: "What color do you get when you mix Red and Yellow?", opts: ["Green", "Purple", "Orange", "Black"], ans: 2, exp: "แดงผสมเหลืองจะได้สีส้ม (Orange)" },
    { q: "Which word is a verb (คำกริยา)?", opts: ["Happy", "Table", "Eat", "Quickly"], ans: 2, exp: "Eat (กิน) เป็นคำกริยาแสดงการกระทำ" },
    { q: "What is the plural of 'Child' (เด็กหนึ่งคน)?", opts: ["Childs", "Children", "Childes", "Childies"], ans: 1, exp: "พหูพจน์ของ Child คือ Children (เด็กหลายคน)" },
    { q: "Where do you go to borrow books?", opts: ["Bakery", "Library", "Hospital", "Cinema"], ans: 1, exp: "Library (ห้องสมุด) คือสถานที่สำหรับยืมและอ่านหนังสือ" },
  ],
};

function getCuratedFallback(topic: string, count: number): QuizQuestion[] {
  const t = topic.toLowerCase();
  let pool = FALLBACK_BANK.math;
  if (t.includes("วิทย์") || t.includes("sci") || t.includes("สัตว์") || t.includes("พืช") || t.includes("ดาว")) {
    pool = FALLBACK_BANK.science;
  } else if (t.includes("eng") || t.includes("อังกฤษ") || t.includes("ศัพท์") || t.includes("vocab")) {
    pool = FALLBACK_BANK.english;
  }

  // Shuffle and slice to requested count
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, Math.min(count, pool.length));

  return selected.map((item, idx) => ({
    id: `fb_q_${idx + 1}_${Date.now()}`,
    question: item.q,
    options: item.opts,
    correctIndex: item.ans,
    timeLimitSec: 15,
    explanation: item.exp,
  }));
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const topic = (body.topic || "").trim();
    const count = Number(body.count) || 10;
    const gradeLevel = (body.gradeLevel || "ประถมศึกษา").trim();

    if (!topic) {
      return NextResponse.json(
        { error: "MISSING_TOPIC", message: "กรุณาระบุหัวข้อหรือวิชาที่ต้องการออกโจทย์" },
        { status: 400 }
      );
    }

    const systemPrompt = `คุณคือ AI ผู้ช่วยครูไทยมืออาชีพ มีความเชี่ยวชาญการออกข้อสอบแบบ 4 ตัวเลือก (ปรนัย) 
ตามมาตรฐานหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน (สพฐ.)
หน้าที่: สร้างข้อสอบสำหรับกิจกรรมตอบคำถามสดในห้องเรียน (Kahoot / Live Quiz Style)
- ข้อสอบต้องกระชับ เข้าใจง่าย ตรงประเด็น เหมาะสมกับระดับชั้น
- มี 4 ตัวเลือกที่ชัดเจน และมีคำตอบที่ถูกต้องเพียงข้อเดียวเท่านั้น
- ส่งออกข้อมูลเป็น JSON เท่านั้น ห้ามมีข้อความเกริ่นนำหรือ Markdown อื่น`;

    const userPrompt = `กรุณาสร้างชุดข้อสอบปรนัยจำนวน ${count} ข้อ
หัวข้อ/วิชา: "${topic}"
ระดับชั้น: "${gradeLevel}"

โครงสร้าง JSON ที่ต้องส่งกลับ:
{
  "title": "ชื่อชุดข้อสอบสั้นๆ น่าสนใจ (ภาษาไทย)",
  "category": "หมวดหมู่วิชา เช่น คณิตศาสตร์ · ป.4",
  "description": "คำอธิบายสั้นๆ เกี่ยวกับชุดข้อสอบนี้",
  "questions": [
    {
      "question": "โจทย์คำถาม",
      "options": ["ตัวเลือกที่ 1 (▲ แดง)", "ตัวเลือกที่ 2 (◆ น้ำเงิน)", "ตัวเลือกที่ 3 (● เหลือง)", "ตัวเลือกที่ 4 (■ เขียว)"],
      "correctIndex": 0, // ดัชนีข้อที่ถูกต้อง (0, 1, 2, หรือ 3)
      "timeLimitSec": 15, // เวลาตอบ (10-20 วินาที)
      "explanation": "คำอธิบายสั้นๆ ว่าทำไมข้อนี้จึงถูกต้อง"
    }
  ]
}`;

    let parsedResult: any = null;

    try {
      // เรียกใช้ Google Gemini Brain พร้อม Concurrency Limiter & Multi-Tenant Cache
      const aiResponse = await queryGeminiBrain(
        systemPrompt,
        userPrompt,
        "gemini-flash-lite-latest"
      );

      if (aiResponse) {
        const text = typeof aiResponse === "string" ? aiResponse : JSON.stringify(aiResponse);
        parsedResult = cleanAndRepairJson(text);
      }
    } catch (aiErr) {
      console.warn("AI generation error or timeout, switching to curriculum fallback:", aiErr);
    }

    // หาก AI สำเร็จและได้ชุดคำถามครบถ้วน
    if (parsedResult && Array.isArray(parsedResult.questions) && parsedResult.questions.length > 0) {
      const questions: QuizQuestion[] = parsedResult.questions.map((q: any, idx: number) => ({
        id: `ai_q_${idx + 1}_${Date.now()}`,
        question: q.question,
        options: Array.isArray(q.options) && q.options.length === 4 ? q.options : ["ก", "ข", "ค", "ง"],
        correctIndex: typeof q.correctIndex === "number" && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
        timeLimitSec: q.timeLimitSec || 15,
        explanation: q.explanation || "คำตอบที่ถูกต้องตามหลักสูตร",
      }));

      const quizSet: QuizSet = {
        id: `ai-quiz-${Date.now()}`,
        title: parsedResult.title || `ควิซด่วน: ${topic}`,
        category: parsedResult.category || `${topic} · ${gradeLevel}`,
        description: parsedResult.description || `ชุดข้อสอบด่วนสร้างด้วย AI ภายใน 5 วินาที`,
        avatarId: Math.floor(Math.random() * 6) + 1,
        questions,
      };

      return NextResponse.json({
        success: true,
        source: "gemini-ai",
        quizSet,
      });
    }

    // Fallback Matrix ฉุกเฉิน เมื่อ API ภายนอกขัดข้อง รับประกันผลลัพธ์ภายใน 0.1 วินาที
    const fallbackQuestions = getCuratedFallback(topic, count);
    const fallbackSet: QuizSet = {
      id: `fallback-quiz-${Date.now()}`,
      title: `ควิซด่วน: ${topic}`,
      category: `${topic} · ${gradeLevel}`,
      description: `ชุดโจทย์แบบฝึกหัดมาตรฐาน สพฐ. พร้อมเริ่มเกมทันที`,
      avatarId: 1,
      questions: fallbackQuestions,
    };

    return NextResponse.json({
      success: true,
      source: "curriculum-fallback",
      quizSet: fallbackSet,
    });
  } catch (err: any) {
    console.error("Quick quiz endpoint error:", err);
    return NextResponse.json(
      { error: "SERVER_ERROR", message: err?.message || "เกิดข้อผิดพลาดในการสร้างข้อสอบ" },
      { status: 500 }
    );
  }
}
