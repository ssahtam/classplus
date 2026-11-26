"use client";
import { createContext, useContext } from "react";
const Mode = createContext(false);
export const usePortalMode = () => useContext(Mode);
export function PortalMode({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  return <Mode.Provider value={enabled}>{children}</Mode.Provider>;
}
