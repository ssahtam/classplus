"use client";
// 📌 หน้าที่: ล็อกอินครู ธีม Watercolor (PHASE-1, แบบที่อนุมัติ: Claude Design "ล็อกอิน · เดสก์ท็อป/มือถือ")
// - ตรรกะเดิม: Supabase รหัสผ่าน + Google OAuth + Remember Me + redirectTo — ไม่เปลี่ยน
// - สีน้ำเป็นพื้นหลังตกแต่งเท่านั้น (aria-hidden, pointer-events: none)

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ClassPlusMark } from "@/components/brand/ClassPlusMark";
import {
  clearGuestMode,
  getThaiAuthErrorMessage,
  REMEMBER_ME_STORAGE_KEY,
  REMEMBERED_EMAIL_KEY,
  SESSION_LAST_ACTIVE_KEY,
} from "@/lib/auth-helpers";

const heading = "font-[family-name:var(--font-prompt)]";
const field =
  "h-[52px] w-full rounded-xl border border-[var(--wc-border)] bg-white px-3.5 text-base text-[var(--wc-text-primary)] outline-none placeholder:text-[var(--wc-text-muted)] focus:border-[var(--wc-primary)] focus:shadow-[0_0_0_4px_rgba(61,90,214,.15)] md:h-12";
const link =
  "text-sm font-semibold text-[var(--wc-primary)] hover:text-[var(--wc-primary-hover)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wc-primary)]";
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[rgba(61,90,214,.2)]";

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.4h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8.1z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.1 7.1l3.6 2.8C6.6 7.4 9.1 5.4 12 5.4z" />
    </svg>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    // 1. ตรวจสอบว่ามี Session อยู่แล้วหรือไม่ ถ้ามีให้พาไป Dashboard ทันที
    // (เว้นแต่จะอยู่ในโหมด Guest หรือตั้งใจมาหน้า login)
    let cancelled = false;
    const init = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const params = new URLSearchParams(window.location.search);
          const redirectTo = params.get("redirectTo");
          const targetUrl = redirectTo && redirectTo.startsWith("/") ? redirectTo : "/dashboard";
          router.replace(targetUrl);
          return;
        }
      } catch {
        /* ignore */
      }
      if (cancelled) return;

      // 2. ดึงค่า error จาก query params และ remembered email
      const params = new URLSearchParams(window.location.search);
      const callbackError = params.get("error");
      if (callbackError) {
        window.history.replaceState({}, "", "/login");
        setError(getThaiAuthErrorMessage(callbackError));
      }

      try {
        const rememberedEmail = window.localStorage.getItem(REMEMBERED_EMAIL_KEY);
        if (rememberedEmail) setEmail((current) => current || rememberedEmail);
        const storedRemember = window.localStorage.getItem(REMEMBER_ME_STORAGE_KEY);
        if (storedRemember !== null) {
          setRememberMe(storedRemember === "true");
        }
      } catch {
        /* ignore */
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [router, supabase]);

  // เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      clearGuestMode();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(getThaiAuthErrorMessage(signInError));
        return;
      }

      // บันทึกสถานะ Remember Me และเวลาเริ่มต้นเซสชัน
      try {
        localStorage.setItem(REMEMBER_ME_STORAGE_KEY, String(rememberMe));
        localStorage.setItem(SESSION_LAST_ACTIVE_KEY, Date.now().toString());
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        /* ignore */
      }

      const params = new URLSearchParams(window.location.search);
      const redirectTo = params.get("redirectTo");
      const targetUrl = redirectTo && redirectTo.startsWith("/") ? redirectTo : "/dashboard";
      router.push(targetUrl);
      router.refresh();
    } catch (authError) {
      setError(getThaiAuthErrorMessage(authError));
    } finally {
      setLoading(false);
    }
  };

  // เข้าสู่ระบบด้วย Google OAuth
  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      clearGuestMode();
      try {
        localStorage.setItem(REMEMBER_ME_STORAGE_KEY, String(rememberMe));
        localStorage.setItem(SESSION_LAST_ACTIVE_KEY, Date.now().toString());
      } catch {
        /* ignore */
      }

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
    <main className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-[var(--wc-paper)] text-[var(--wc-text-primary)] md:flex-row md:flex-wrap">
      <div aria-hidden="true" className="wc-wash -right-[120px] -top-[60px] h-[220px] w-[320px] md:-left-[180px] md:-top-[80px] md:right-auto md:h-[420px] md:w-[620px]" style={{ background: "var(--wc-wash-blue)", opacity: 0.6 }} />
      <div aria-hidden="true" className="wc-wash -bottom-[70px] -left-[130px] h-[210px] w-[300px] md:-bottom-[140px] md:left-[200px] md:h-[380px] md:w-[560px]" style={{ background: "var(--wc-wash-peach)", opacity: 0.55 }} />
      <div aria-hidden="true" className="wc-wash -right-[160px] top-[120px] hidden h-[320px] w-[480px] md:block" style={{ background: "var(--wc-wash-lilac)", opacity: 0.5 }} />

      <section className="relative z-[1] flex flex-col gap-4 px-4 pb-4 pt-6 md:flex-[1_1_480px] md:justify-center md:gap-5 md:px-16 md:py-14">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 self-start text-[var(--wc-text-primary)] no-underline">
          <ClassPlusMark size={40} />
          <span className={`text-[22px] font-bold md:text-2xl ${heading}`}>Class+</span>
        </Link>
        <h1 className={`m-0 mt-2 max-w-[480px] text-[30px] font-bold leading-[1.25] md:mt-0 md:text-[44px] md:leading-[1.2] ${heading}`}>
          ยินดีต้อนรับกลับมา คุณครู
        </h1>
        <p className="m-0 hidden max-w-[460px] text-lg leading-relaxed text-[var(--wc-text-secondary)] md:block">
          ห้องเรียน การเช็คชื่อ และเอกสารของคุณรออยู่ ข้อมูลซิงก์ทุกเครื่องที่ล็อกอิน
        </p>
        <ul className="m-0 hidden list-none flex-col gap-2.5 p-0 text-[15px] text-[var(--wc-text-secondary)] md:flex">
          <li>✓ เช็คชื่อต่อจากเครื่องไหนก็ได้</li>
          <li>✓ เอกสาร ปพ.5 และแผนการสอนเก็บไว้ให้</li>
          <li>✓ ข้อมูลนักเรียนเห็นเฉพาะครูเจ้าของห้อง</li>
        </ul>
      </section>

      <section className="relative z-[1] flex flex-col items-center gap-4 px-4 pb-8 md:flex-[1_1_440px] md:justify-center md:px-6 md:py-10">
        <form
          onSubmit={handleLogin}
          aria-labelledby="login-title"
          className="flex w-full max-w-[440px] flex-col gap-3.5 rounded-[22px] border border-[var(--wc-border)] bg-white p-5 shadow-[0_8px_24px_rgba(91,74,50,.08)] md:gap-4 md:rounded-[24px] md:p-8 md:shadow-[0_8px_28px_rgba(91,74,50,.09)]"
        >
          <h2 id="login-title" className={`sr-only m-0 text-[26px] font-bold md:not-sr-only ${heading}`}>เข้าสู่ระบบ</h2>

          {error && (
            <div role="alert" className="rounded-xl border border-[var(--wc-danger-soft)] bg-[var(--wc-danger-soft)] px-4 py-3 text-sm leading-6 text-[var(--wc-danger)]">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className={`wc-btn flex h-[52px] cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-[var(--wc-border)] bg-white text-base font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing} ${heading}`}
          >
            <GoogleMark />
            เข้าสู่ระบบด้วย Google
          </button>

          <div className="flex items-center gap-3 text-[13px] text-[var(--wc-text-muted)]">
            <span className="h-px flex-1 bg-[var(--wc-border)]" />
            หรือใช้อีเมล
            <span className="h-px flex-1 bg-[var(--wc-border)]" />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="teacher-email" className="text-sm font-semibold text-[var(--wc-text-secondary)]">อีเมล</label>
            <input
              id="teacher-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={field}
              placeholder="teacher@school.ac.th"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center">
              <label htmlFor="teacher-password" className="flex-1 text-sm font-semibold text-[var(--wc-text-secondary)]">รหัสผ่าน</label>
              <Link href="/forgot-password" className={`hidden md:inline ${link}`}>ลืมรหัสผ่าน?</Link>
            </div>
            <input
              id="teacher-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
              placeholder="กรอกรหัสผ่าน"
            />
          </div>

          <div className="flex items-center">
            <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2.5 text-sm text-[var(--wc-text-secondary)]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className="h-5 w-5 accent-[var(--wc-primary)]"
              />
              <span className="md:hidden">จดจำฉัน</span>
              <span className="hidden md:inline">จดจำการเข้าสู่ระบบบนอุปกรณ์นี้</span>
            </label>
            <Link href="/forgot-password" className={`py-3 md:hidden ${link}`}>ลืมรหัสผ่าน?</Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`wc-btn h-[54px] cursor-pointer rounded-[14px] border-0 bg-[var(--wc-primary)] text-[17px] font-semibold text-white hover:bg-[var(--wc-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 md:h-[52px] ${focusRing} ${heading}`}
          >
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
          </button>

          <p className="m-0 text-center text-[15px] text-[var(--wc-text-secondary)]">
            เป็นคุณครูใหม่? <Link href="/register" className={link}>สมัครใช้ฟรี</Link>
          </p>
          <p className="m-0 hidden border-t border-[var(--wc-border)] pt-3 text-center text-sm text-[var(--wc-text-muted)] md:block">
            นักเรียนไม่ต้องล็อกอิน <Link href="/play" className={link}>เข้าเกมด้วยรหัส PIN</Link>
          </p>
        </form>

        <Link
          href="/play"
          className="flex min-h-[52px] w-full max-w-[440px] items-center justify-center rounded-[14px] border border-[var(--wc-border)] bg-[rgba(245,226,161,.5)] font-semibold text-[var(--wc-text-primary)] no-underline md:hidden"
        >
          นักเรียน: เข้าเกมด้วยรหัส PIN
        </Link>
      </section>
    </main>
  );
}
