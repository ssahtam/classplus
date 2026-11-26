// 📌 หน้าที่: Proxy หลัก ดักเส้นทาง URL เพื่อป้องกันไม่ให้คนยังไม่ล็อกอินเข้าหน้าแดชบอร์ด
import { type NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|glb|gltf|mp3|wav|mp4)$).*)",
  ],
};
