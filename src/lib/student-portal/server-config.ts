import { createClient } from "@supabase/supabase-js";

export const studentSessionCookie = "classplus_student_session";

export function studentPortalEnabled() {
  const ref = "txiessghglusnvjsgnpo";
  return process.env.STUDENT_PORTAL_REF === ref &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === `https://${ref}.supabase.co` &&
    Boolean(process.env.STUDENT_PORTAL_SERVER_KEY);
}

export function studentPortalDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.STUDENT_PORTAL_SERVER_KEY;
  if (!key || !url || !studentPortalEnabled()) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
