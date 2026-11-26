"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminCodesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/admin/payments?tab=codes");
  }, [router]);

  return (
    <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-900 border-t-transparent" />
        <p className="text-xs font-black text-slate-700">กำลังเปิดหน้าจัดการโค้ดและ License Key...</p>
      </div>
    </div>
  );
}
