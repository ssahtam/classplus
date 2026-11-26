// 📌 หน้าที่: หน้าแรก Class+ — ธีม Watercolor (PHASE-1 แทน ComicLandingHero เดิม)
// อ่านสถานะล็อกอินฝั่ง server: ครูที่ล็อกอินอยู่เห็นปุ่ม "ไปที่หน้าวันนี้" แทน "เข้าสู่ระบบ / เริ่มใช้ฟรี"
// (เดิมหน้าแรกดูเหมือนยังไม่ล็อกอินเสมอ → ครูที่ล็อกอินค้างกดการ์ดแล้วเข้าฟีเจอร์ได้เลย ดูเหมือนข้ามการล็อกอิน)
import WatercolorLanding from "@/components/landing/WatercolorLanding";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let signedIn = false;
  let accountLabel = "";
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
    const meta = (data.user?.user_metadata ?? {}) as { full_name?: string; name?: string; display_name?: string };
    accountLabel = meta.display_name || meta.full_name || meta.name || data.user?.email || "";
  } catch {
    signedIn = false;
  }
  return <WatercolorLanding signedIn={signedIn} accountLabel={accountLabel} />;
}
