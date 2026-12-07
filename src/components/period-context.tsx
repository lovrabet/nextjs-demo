// Reporting period context: provided by AppShell and read by business pages via usePeriod.
"use client";

import { createContext, useContext } from "react";

export type PeriodContextValue = {
  period: string;
  comparePeriod: string;
  setPeriod: (value: string) => void;
};

export const PeriodContext = createContext<PeriodContextValue | null>(null);

// Read the period context; throw immediately if used outside AppShell to surface misuse early.
export function usePeriod() {
  const value = useContext(PeriodContext);
  if (!value) throw new Error("usePeriod must be used inside AppShell");
  return value;
}
