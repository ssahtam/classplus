"use server";

import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function signOutAction() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    /* ignore */
  }
  try {
    const cookieStore = await cookies();
    cookieStore.delete("guest_mode");
    cookieStore.delete("vip_active");
    cookieStore.delete("master_admin");
    cookieStore.delete("classplus_admin_session");
  } catch {
    /* ignore */
  }
  redirect("/login");
}
