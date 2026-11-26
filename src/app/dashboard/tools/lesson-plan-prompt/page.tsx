// 📌 หน้าที่: URL เดิมของคลังคำสั่งแผนการสอน — รวมเข้ากับ AI แผนการสอนหลักแล้ว (CLEAN-0: redirect ทันทีฝั่ง server)
import { redirect } from "next/navigation";

export default function LessonPlanPromptRedirectPage() {
  redirect("/dashboard/ai-lesson-plan");
}
