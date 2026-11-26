"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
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
import { getThaiAuthErrorMessage, clearGuestMode } from "@/lib/auth-helpers";
import { setTeacherProfile } from "@/lib/teacher-profile";

const passwordChecks = [
  { label: "อย่างน้อย 8 ตัวอักษร", test: (value: string) => value.length >= 8 },
  { label: "มีตัวพิมพ์เล็กและตัวพิมพ์ใหญ่", test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value) },
  { label: "มีตัวเลข", test: (value: string) => /\d/.test(value) },
  { label: "มีอักขระพิเศษ", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

export default function RegisterPage() {
  const [prefix, setPrefix] = useState("ครู");
  const [fullName, setFullName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [teachingArea, setTeachingArea] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    // ตรวจสอบว่าหากมี Session อยู่แล้ว ให้พาไปยัง Dashboard ทันที
    const checkExistingSession = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          router.replace("/dashboard");
        }
      } catch {
        /* ignore */
      }
    };
    void checkExistingSession();
  }, [router, supabase]);

  const passedChecks = passwordChecks.filter((check) => check.test(password)).length;
  const strengthLabel = ["ยังไม่ปลอดภัย", "ควรเพิ่มความปลอดภัย", "พอใช้", "แข็งแรง", "แข็งแรงมาก"][passedChecks];
  const strengthColor = ["bg-red-400", "bg-orange-400", "bg-amber-400", "bg-lime-500", "bg-green-500"][passedChecks];

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password !== confirmPassword) {
      setError("รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง");
      return;
    }
    if (passedChecks < 3) {
      setError("กรุณาตั้งรหัสผ่านให้ปลอดภัยขึ้น โดยผ่านเกณฑ์อย่างน้อย 3 ข้อ");
      return;
    }

    setLoading(true);
    try {
      clearGuestMode();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            role: "teacher",
            teacher_prefix: prefix,
            full_name: fullName.trim(),
            school_name: schoolName.trim(),
            teaching_area: teachingArea.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });

      if (signUpError) {
        setError(getThaiAuthErrorMessage(signUpError));
        return;
      }

      // บันทึกโปรไฟล์คุณครูลงเครื่องทันที
      // DOC-6D: บันทึกเฉพาะช่องที่ความหมายตรงกัน ("ระดับชั้น / กลุ่มสาระที่สอน" ไม่ใช่สังกัด)
      setTeacherProfile({
        displayName: `${prefix}${fullName.trim()}`,
        fullName: fullName.trim(),
        schoolName: schoolName.trim(),
      });

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
      } else {
        setSuccess("สมัครสมาชิกเรียบร้อยแล้ว! กรุณาตรวจสอบกล่องจดหมายอีเมลของคุณเพื่อยืนยันบัญชีก่อนเข้าสู่ระบบ");
      }
    } catch (authError) {
      setError(getThaiAuthErrorMessage(authError));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setLoading(true);
    setError(null);
    try {
      clearGuestMode();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });

      if (oauthError) {
        setError(getThaiAuthErrorMessage(oauthError));
        setLoading(false);
      }
    } catch (authError) {
      setError(getThaiAuthErrorMessage(authError));
      setLoading(false);
    }
  };

  return (
    <AuthPageShell wide>
      <AuthPageHeading
        title="สมัครสมาชิกคุณครู 🌱"
        description="สร้างบัญชีสำหรับจัดการห้องเรียนและเตรียมกิจกรรมการสอนของคุณ"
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

      <form onSubmit={handleRegister} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="teacher-full-name" className="mb-2 block text-sm font-semibold text-[#46564a]">
              คำนำหน้าและชื่อ-นามสกุล
            </label>
            <div className="flex gap-2">
              <select
                aria-label="คำนำหน้า"
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                className={`${authInputClassName} w-32 shrink-0`}
              >
                <option>ครู</option>
                <option>นาย</option>
                <option>นาง</option>
                <option>นางสาว</option>
                <option>ดร.</option>
              </select>
              <input
                id="teacher-full-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className={authInputClassName}
                placeholder="สมศรี มีสุข"
              />
            </div>
          </div>

          <div>
            <label htmlFor="school-name" className="mb-2 block text-sm font-semibold text-[#46564a]">
              โรงเรียน / สถานศึกษา
            </label>
            <input
              id="school-name"
              type="text"
              required
              value={schoolName}
              onChange={(event) => setSchoolName(event.target.value)}
              className={authInputClassName}
              placeholder="โรงเรียนของคุณ"
            />
          </div>

          <div>
            <label htmlFor="teaching-area" className="mb-2 block text-sm font-semibold text-[#46564a]">
              ระดับชั้น / กลุ่มสาระที่สอน
            </label>
            <input
              id="teaching-area"
              type="text"
              required
              value={teachingArea}
              onChange={(event) => setTeachingArea(event.target.value)}
              className={authInputClassName}
              placeholder="เช่น ป.4 หรือ วิทยาศาสตร์"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="teacher-email" className="mb-2 block text-sm font-semibold text-[#46564a]">
              อีเมล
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

          <div>
            <label htmlFor="teacher-password" className="mb-2 block text-sm font-semibold text-[#46564a]">
              รหัสผ่าน
            </label>
            <input
              id="teacher-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={authInputClassName}
              placeholder="ตั้งรหัสผ่านที่ปลอดภัย"
            />
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-xs text-[#788477]">
                <span>ความปลอดภัยของรหัสผ่าน</span>
                <span>{strengthLabel}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#edf0e9]">
                <div
                  className={`h-full rounded-full transition-all ${strengthColor}`}
                  style={{ width: `${(passedChecks / passwordChecks.length) * 100}%` }}
                />
              </div>
              <ul className="mt-2 grid gap-1 text-xs text-[#788477]">
                {passwordChecks.map((check) => (
                  <li key={check.label} className={check.test(password) ? "text-[#4e9562]" : ""}>
                    {check.test(password) ? "✓" : "○"} {check.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold text-[#46564a]">
              ยืนยันรหัสผ่าน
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
            {confirmPassword && (
              <p className={`mt-2 text-xs ${password === confirmPassword ? "text-[#4e9562]" : "text-red-600"}`}>
                {password === confirmPassword ? "รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
              </p>
            )}
          </div>
        </div>

        <button type="submit" disabled={loading} className={authButtonClassName}>
          {loading ? "กำลังสร้างบัญชี..." : "สมัครสมาชิกคุณครู"}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-[#a0a99e]">
        <span className="h-px flex-1 bg-[#edf0e9]" />
        หรือสมัครด้วย
        <span className="h-px flex-1 bg-[#edf0e9]" />
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogleSignUp}
        className="w-full rounded-2xl border border-[#e4e9df] bg-white px-5 py-3.5 font-semibold text-[#46564a] transition hover:border-[#c7d9c7] hover:bg-[#f8fbf7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#dff1e1] disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-center gap-2.5 cursor-pointer"
      >
        <span>🌐</span>
        <span>สมัครสมาชิกด้วย Google</span>
      </button>

      <div className="mt-3 text-center">
        <p className="text-[11px] text-slate-500">
          💡 หากกด Google แล้วพบว่า Provider ยังไม่เปิด สามารถกรอกฟอร์ม{" "}
          <strong className="text-emerald-800">อีเมลและรหัสผ่าน</strong> ด้านบนเพื่อสมัครได้ทันที
        </p>
      </div>

      <div className="mt-7 border-t border-[#edf0e9] pt-5 text-center">
        <p className="text-sm text-[#7c887e]">มีบัญชีอยู่แล้ว?</p>
        <Link href="/login" className={`mt-1 inline-block rounded-lg px-2 py-1 text-sm ${authLinkClassName}`}>
          เข้าสู่ระบบ
        </Link>
      </div>
    </AuthPageShell>
  );
}
