// 📌 หน้าที่: Layout หลักของ Dashboard — ตรวจสอบ Auth บังคับเข้าสู่ระบบ + แสดง Sidebar + แถบสถานะ
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { GoogleProfileSetupModal } from "@/components/auth/GoogleProfileSetupModal";
import { signOutAction } from "@/app/actions/auth";
import { AuthIdentityProvider } from "@/lib/auth-identity";
import { shouldShowAdminNav } from "@/lib/navigation/admin-visibility";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const isDevSession =
    process.env.NODE_ENV !== "production" &&
    cookieStore.get("dev_session")?.value === "true";

  const supabase = await createClient();
  const {
    data: { user: realUser },
  } = await supabase.auth.getUser();

  // dev เท่านั้น: เลือกรหัสบัญชีจำลองผ่าน cookie dev_user_id เพื่อทดสอบการแยกข้อมูลข้ามบัญชี
  const devUserIdCookie = cookieStore.get("dev_user_id")?.value || "";
  const devUserId = /^[A-Za-z0-9_-]{1,64}$/.test(devUserIdCookie) ? devUserIdCookie : "dev-user-id";

  const user =
    realUser ||
    (isDevSession
      ? ({
          id: devUserId,
          email: "teacher@classplus.app",
        } as unknown as import("@supabase/supabase-js").User)
      : null);

  // 🔒 บังคับสมัครสมาชิกและเข้าสู่ระบบก่อนเข้า Dashboard ทุกกรณี (ไม่มีบัญชีทดลองแล้ว)
  if (!user) {
    redirect("/login");
  }

  // เมนูผู้ดูแล: แสดงเฉพาะผู้ใช้ Supabase จริงที่อีเมลอยู่ใน ADMIN_EMAILS (กฎเดียวกับ middleware)
  // dev session ไม่นับ · นี่คือการแสดงผลเท่านั้น middleware/API ยังตรวจสิทธิ์เองทุกคำขอ
  const navVisibility = {
    platformAdmin: shouldShowAdminNav(realUser?.email, process.env.ADMIN_EMAILS),
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      {/* โมดอลแนะนำตั้งค่าชื่อและโรงเรียนเมื่อเข้าด้วย Google ครั้งแรก */}
      <GoogleProfileSetupModal />

      <AuthIdentityProvider userId={user.id}>
        <DashboardShell
          userEmail={user.email ?? "คุณครู"}
          signOutAction={signOutAction}
          navVisibility={navVisibility}
        >
          {children}
        </DashboardShell>
      </AuthIdentityProvider>
    </div>
  );
}
