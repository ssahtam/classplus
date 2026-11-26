import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getServerSubscriptionForUser,
  upsertServerSubscriptionForUser,
  checkAndClaimLicenseKeyOnServer,
} from "@/lib/subscriptionServerStore";
import { verifyClassPlusLicenseKey } from "@/lib/license-server";
import { VALID_PROMO_CODES, SubscriptionPlanId } from "@/lib/subscription-types";

export async function GET(req: NextRequest) {
  try {
    let userKey = req.nextUrl.searchParams.get("userKey") || "";
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        userKey = user.email.toLowerCase();
      } else if (user?.id && !userKey) {
        userKey = user.id;
      }

      // Check Supabase user_metadata if server store doesn't have it yet
      if (userKey && !getServerSubscriptionForUser(userKey) && user?.user_metadata?.classplus_subscription) {
        const metaSub = user.user_metadata.classplus_subscription;
        if (metaSub?.expiresAt && metaSub?.planId) {
          upsertServerSubscriptionForUser({
            userKey,
            planId: metaSub.planId,
            planName: metaSub.planName || "Class+ PRO",
            activatedAt: metaSub.activatedAt || new Date().toISOString(),
            expiresAt: metaSub.expiresAt,
            redeemedCode: metaSub.redeemedCode,
            redeemedHistory: Array.isArray(metaSub.redeemedHistory) ? metaSub.redeemedHistory : [],
            updatedAt: new Date().toISOString(),
          });
        }
      }
    } catch {
      /* ignore auth lookup error in guest mode */
    }

    if (!userKey) {
      return NextResponse.json({ ok: true, subscription: null });
    }

    const record = getServerSubscriptionForUser(userKey);
    return NextResponse.json({ ok: true, subscription: record });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to fetch subscription" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action || "sync";

    let userKey = String(body?.userKey || "").trim().toLowerCase();
    let authedUser: any = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        authedUser = user;
        userKey = (user.email || user.id).toLowerCase();
      }
    } catch {
      /* ignore */
    }

    if (action === "redeem") {
      const code = String(body?.code || "").trim().toUpperCase();
      if (!code) {
        return NextResponse.json(
          { ok: false, error: "กรุณาระบุโค้ดหรือรหัส License Key" },
          { status: 400 }
        );
      }

      let promo = VALID_PROMO_CODES[code];
      if (!promo) {
        const verified = verifyClassPlusLicenseKey(code);
        if (verified.valid && verified.days && verified.planId && verified.planName) {
          promo = {
            code,
            days: verified.days,
            planId: verified.planId,
            planName: verified.planName,
            description: `รหัส License Key แท้ (${verified.planName})`,
            badge: "🔑 License Key",
          };
        }
      }

      if (!promo) {
        return NextResponse.json(
          { ok: false, error: `ไม่พบโค้ดหรือรหัส License Key "${code}"` },
          { status: 404 }
        );
      }

      const claimCheck = checkAndClaimLicenseKeyOnServer(
        code,
        userKey || "guest",
        promo.planId
      );
      if (!claimCheck.ok) {
        return NextResponse.json(
          { ok: false, error: claimCheck.error },
          { status: 409 }
        );
      }

      const existing = userKey ? getServerSubscriptionForUser(userKey) : null;
      if (existing?.redeemedHistory?.includes(code)) {
        return NextResponse.json(
          { ok: false, error: `บัญชีนี้เคยใช้โค้ด "${code}" ไปแล้ว` },
          { status: 409 }
        );
      }

      let baseTime = Date.now();
      if (existing?.expiresAt) {
        const expMs = new Date(existing.expiresAt).getTime();
        if (expMs > baseTime) baseTime = expMs;
      }

      const newExpiresAt = new Date(baseTime + promo.days * 24 * 60 * 60 * 1000).toISOString();
      const history = Array.from(new Set([...(existing?.redeemedHistory || []), code]));

      const saved = upsertServerSubscriptionForUser({
        userKey: userKey || "guest",
        planId: promo.planId,
        planName: promo.planName,
        activatedAt: new Date().toISOString(),
        expiresAt: newExpiresAt,
        redeemedCode: code,
        redeemedHistory: history,
        updatedAt: new Date().toISOString(),
      });

      if (authedUser) {
        try {
          const supabase = await createClient();
          await supabase.auth.updateUser({
            data: { classplus_subscription: saved },
          });
        } catch {
          /* ignore metadata sync error */
        }
      }

      return NextResponse.json({
        ok: true,
        subscription: saved,
        daysAdded: promo.days,
      });
    }

    // Default action: sync client subscription state to server
    const sub = body?.subscription;
    if (!sub || !sub.planId || !sub.expiresAt) {
      return NextResponse.json({ ok: false, error: "Invalid subscription payload" }, { status: 400 });
    }

    if (sub.redeemedCode) {
      const claim = checkAndClaimLicenseKeyOnServer(
        String(sub.redeemedCode),
        userKey || "guest",
        sub.planId as SubscriptionPlanId
      );
      if (!claim.ok) {
        return NextResponse.json({ ok: false, error: claim.error }, { status: 409 });
      }
    }

    const saved = upsertServerSubscriptionForUser({
      userKey: userKey || "guest",
      planId: sub.planId as SubscriptionPlanId,
      planName: String(sub.planName || "Class+ PRO"),
      activatedAt: String(sub.activatedAt || new Date().toISOString()),
      expiresAt: String(sub.expiresAt),
      redeemedCode: sub.redeemedCode ? String(sub.redeemedCode) : undefined,
      redeemedHistory: Array.isArray(sub.redeemedHistory) ? sub.redeemedHistory : [],
      updatedAt: new Date().toISOString(),
    });

    if (authedUser) {
      try {
        const supabase = await createClient();
        await supabase.auth.updateUser({
          data: { classplus_subscription: saved },
        });
      } catch {
        /* ignore */
      }
    }

    return NextResponse.json({ ok: true, subscription: saved });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Subscription sync failed" },
      { status: 500 }
    );
  }
}
