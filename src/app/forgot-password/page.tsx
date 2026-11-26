"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AuthPageHeading,
  AuthPageShell,
  authButtonClassName,
  authInputClassName,
  authLinkClassName,
} from "@/components/auth/auth-page-shell";
import { createClient } from "@/lib/supabase/client";
import { getThaiAuthErrorMessage } from "@/lib/auth-helpers";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  const handleResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=/update-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (resetError) {
        setError(getThaiAuthErrorMessage(resetError));
      } else {
        setSuccess("ส่งลิงก์ตั้งรหัสผ่านใหม่แล้ว กรุณาตรวจสอบกล่องจดหมายและโฟลเดอร์สแปมของคุณ");
      }
    } catch (requestError) {
      setError(getThaiAuthErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell>
      <AuthPageHeading
        title="ลืมรหัสผ่าน? 🔐"
        description="กรอกอีเมลที่ใช้สมัคร เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้คุณ"
      />

      {error && (
        <div role="alert" className="mb-5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="mb-5 rounded-2xl border border-green-100 bg-green-50 px-4 py-3 text-sm leading-6 text-green-800">
          {success}
        </div>
      )}

      <form onSubmit={handleResetRequest} className="space-y-5">
        <div>
          <label htmlFor="teacher-email" className="mb-2 block text-sm font-semibold text-[#46564a]">
            อีเมลคุณครู
          </label>
          <input
            id="teacher-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={authInputClassName}
            placeholder="teacher@school.ac.th"
          />
        </div>
        <button type="submit" disabled={loading} className={authButtonClassName}>
          {loading ? "กำลังส่งลิงก์..." : "ส่งลิงก์รีเซ็ตรหัสผ่าน"}
        </button>
      </form>

      <p className="mt-7 border-t border-[#edf0e9] pt-5 text-center">
        <Link href="/login" className={`rounded-lg px-2 py-1 text-sm ${authLinkClassName}`}>
          ← กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </p>
    </AuthPageShell>
  );
}
