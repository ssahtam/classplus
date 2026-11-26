"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState, useEffect, useCallback } from "react";

export interface BackNavInfo {
  href: string;
  label: string;
  isFromClassroom: boolean;
  isFromShowcase: boolean;
  handleBack: (e?: React.MouseEvent) => void;
}

/**
 * useBackNav
 * Context-aware back navigation hook for tools, games, and activities.
 * Automatically checks:
 * 1. URL search param (?from=classroom, ?from=tools, ?from=showcase)
 * 2. Client-side document.referrer (/classroom, /showcase, /tools)
 * Defaults to `/dashboard/tools` with label "คลังเครื่องมือ".
 */
export function useBackNav(
  defaultHref = "/dashboard/tools",
  defaultLabel = "คลังเครื่องมือ"
): BackNavInfo {
  const router = useRouter();

  // Safely attempt useSearchParams
  let searchParamsFromHook: ReturnType<typeof useSearchParams> | null = null;
  try {
    searchParamsFromHook = useSearchParams();
  } catch {
    // Graceful fallback outside suspense
  }

  const [clientReferrer, setClientReferrer] = useState("");

  useEffect(() => {
    if (typeof document !== "undefined" && document.referrer) {
      setClientReferrer(document.referrer);
    }
  }, []);

  const nav = useMemo(() => {
    let fromParam: string | null = null;
    if (searchParamsFromHook) {
      fromParam = searchParamsFromHook.get("from");
    } else if (typeof window !== "undefined") {
      try {
        fromParam = new URLSearchParams(window.location.search).get("from");
      } catch {}
    }

    if (fromParam === "classroom" || clientReferrer.includes("/dashboard/classroom")) {
      return {
        href: "/dashboard/classroom",
        label: "กลับห้องเรียน",
        isFromClassroom: true,
        isFromShowcase: false,
      };
    }

    if (fromParam === "showcase" || clientReferrer.includes("/showcase")) {
      return {
        href: "/showcase",
        label: "หน้าพอร์ตเกม",
        isFromClassroom: false,
        isFromShowcase: true,
      };
    }

    if (fromParam === "tools" || clientReferrer.includes("/dashboard/tools")) {
      return {
        href: "/dashboard/tools",
        label: "คลังเครื่องมือ",
        isFromClassroom: false,
        isFromShowcase: false,
      };
    }

    return {
      href: defaultHref,
      label: defaultLabel,
      isFromClassroom: false,
      isFromShowcase: false,
    };
  }, [searchParamsFromHook, clientReferrer, defaultHref, defaultLabel]);

  const handleBack = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.preventDefault();
      router.push(nav.href);
    },
    [router, nav.href]
  );

  return {
    ...nav,
    handleBack,
  };
}
