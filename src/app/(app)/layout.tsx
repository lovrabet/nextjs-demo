import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentSession } from "@/lib/session.server";

// Business area layout: centralizes the auth check, redirecting to login when signed out; otherwise wraps pages in the shell.
export default async function BusinessLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  return (
    // AppShell uses useSearchParams internally, so it must be wrapped in Suspense to support static rendering.
    <Suspense fallback={<div className="app-loading">Loading operations system…</div>}>
      <AppShell user={{ username: session.displayName }}>{children}</AppShell>
    </Suspense>
  );
}
