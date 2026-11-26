// 📌 หน้าที่: สั่นจอแบบ trauma (game feel) — สั่นเฉพาะ transform ของ element ที่ส่งมา ไม่ยุ่งตรรกะเกม
// trauma สะสมได้ ลดลงตามเวลาจริง · ความแรง = trauma² · ปิดเองเมื่อผู้ใช้ตั้ง reduced-motion
import { useCallback, useEffect, useRef } from "react";
import { prefersReducedMotion } from "./arcade";

export function useTrauma<T extends HTMLElement>(opts: { maxOffset?: number; maxRoll?: number; decay?: number } = {}) {
  const ref = useRef<T | null>(null);
  const state = useRef({ trauma: 0, t: 0, last: 0, raf: null as number | null });
  const { maxOffset = 14, maxRoll = 2.2, decay = 1.6 } = opts;

  const shake = useCallback(
    (amount: number) => {
      if (prefersReducedMotion()) return;
      const st = state.current;
      st.trauma = Math.min(1, st.trauma + amount);
      if (st.raf !== null) return;
      st.last = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - st.last) / 1000);
        st.last = now;
        st.trauma = Math.max(0, st.trauma - decay * dt);
        st.t += dt * 30;
        const s = st.trauma * st.trauma;
        const el = ref.current;
        if (el) {
          el.style.translate = s > 0 ? `${maxOffset * s * Math.sin(st.t * 1.7)}px ${maxOffset * 0.7 * s * Math.sin(st.t * 2.3)}px` : "";
          el.style.rotate = s > 0 ? `${maxRoll * s * Math.sin(st.t * 1.1)}deg` : "";
        }
        st.raf = st.trauma > 0 ? requestAnimationFrame(frame) : null;
      };
      st.raf = requestAnimationFrame(frame);
    },
    [decay, maxOffset, maxRoll]
  );

  useEffect(() => {
    const st = state.current;
    return () => {
      if (st.raf !== null) cancelAnimationFrame(st.raf);
    };
  }, []);

  return { ref, shake };
}
