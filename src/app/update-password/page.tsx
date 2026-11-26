"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AuthPageHeading,
  AuthPageShell,
  authButtonClassName,
  authInputClassName,
  authLinkClassName,
} from "@/components/auth/auth-page-shell";
import { createClient } from "@/lib/supabase/client";
import { getThaiAuthErrorMessage } from "@/lib/auth-helpers";

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const handleUpdatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (password.length < 8) {
      setError("รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (password !== confirmPassword) {
      setError("รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง");
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(getThaiAuthErrorMessage(updateError));
      } else {
        setSuccess("ตั้งรหัสผ่านใหม่สำเร็จ! กำลังพาคุณไปยังหน้าเข้าสู่ระบบ");
        await supabase.auth.signOut();
        window.setTimeout(() => router.push("/login"), 1200);
      }
    } catch (updateError) {
      setError(getThaiAuthErrorMessage(updateError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell>
      <AuthPageHeading
        title="ตั้งรหัสผ่านใหม่ 🔑"
        description="เลือกรหัสผ่านใหม่ที่คุณจำได้และคาดเดาได้ยาก"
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
      <form onSubmit={handleUpdatePassword} className="space-y-5">
        <div>
          <label htmlFor="new-password" className="mb-2 block text-sm font-semibold text-[#46564a]">
            รหัสผ่านใหม่
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={authInputClassName}
            placeholder="อย่างน้อย 8 ตัวอักษร"
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold text-[#46564a]">
            ยืนยันรหัสผ่านใหม่
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className={authInputClassName}
            placeholder="กรอกรหัสผ่านอีกครั้ง"
          />
        </div>
        <button type="submit" disabled={loading} className={authButtonClassName}>
          {loading ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
        </button>
      </form>
      <p className="mt-7 border-t border-[#edf0e9] pt-5 text-center">
        <Link href="/login" className={`rounded-lg px-2 py-1 text-sm ${authLinkClassName}`}>
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </p>
    </AuthPageShell>
  );
}
