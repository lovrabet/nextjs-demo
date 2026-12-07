// Shared shell for the business area: fixed sidebar navigation plus a top bar (global period switch / account area).
"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PeriodContext } from "./period-context";

// Sidebar navigation items: href is the route, label is the text, mark is the square abbreviation badge.
const navigation = [
  { href: "/overview", label: "Overview", mark: "O" },
  { href: "/products", label: "Products", mark: "P" },
  { href: "/growth", label: "Growth Quality", mark: "G" },
  { href: "/workspace", label: "Workspace", mark: "W" },
];

type AppShellProps = {
  user: { username: string };
  children: ReactNode;
};

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  // The reporting period and comparison period live in URL query params so state survives refreshes and sharing.
  const period = searchParams.get("period") || "2026-10";
  const comparePeriod = searchParams.get("compare") || "2026-09";

  // Update a period query param (keeping the rest) to trigger a data refetch on each page.
  function updatePeriod(key: "period" | "compare", value: string) {
    const next = new URLSearchParams(searchParams.toString());
    next.set(key, value);
    router.replace(`${pathname}?${next.toString()}`);
  }

  // Sign out: call the logout endpoint to clear the server cookie, then return to the login page.
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", headers: { origin: window.location.origin } });
    router.replace("/login");
    router.refresh();
  }

  return (
    // Share the current reporting period with business pages through context instead of prop drilling.
    <PeriodContext.Provider value={{
      period,
      comparePeriod,
      setPeriod: (value) => updatePeriod("period", value),
    }}>
      <div className="app-frame">
        {/* Sidebar: brand, navigation, and the signed-in user */}
        <aside className={`sidebar${menuOpen ? " is-open" : ""}`}>
          <div className="brand-block">
            <div className="brand-symbol" aria-hidden="true">YR</div>
            <div>
              <strong>Yuntoo Retail</strong>
              <span>RETAIL OPERATIONS</span>
            </div>
          </div>

          <nav className="side-nav" aria-label="Business menu">
            <p className="nav-section-label">Operations</p>
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={`${item.href}?period=${period}&compare=${comparePeriod}`}
                className={pathname === item.href ? "active" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <span className="nav-mark" aria-hidden="true">{item.mark}</span>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="sidebar-foot">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <strong>{user.username}</strong>
              <span>Connected app-93ad65ae</span>
            </div>
          </div>
        </aside>

        <div className="app-main">
          {/* Top bar: mobile menu toggle, global period switch, and account area */}
          <header className="topbar">
            <button
              className="menu-toggle"
              type="button"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              Menu
            </button>
            <div className="period-controls" aria-label="Global reporting period">
              <label>
                <span>Reporting period</span>
                <input
                  type="month"
                  value={period}
                  onChange={(event) => updatePeriod("period", event.target.value)}
                />
              </label>
              <span className="period-arrow" aria-hidden="true">→</span>
              <label>
                <span>Comparison period</span>
                <input
                  type="month"
                  value={comparePeriod}
                  onChange={(event) => updatePeriod("compare", event.target.value)}
                />
              </label>
            </div>
            <div className="account-block">
              <div className="account-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
              <div>
                <strong>{user.username}</strong>
                <span>User AK verified</span>
              </div>
              <button className="text-button" type="button" onClick={() => void logout()}>Sign out</button>
            </div>
          </header>
          <main className="page-content">{children}</main>
        </div>
      </div>
    </PeriodContext.Provider>
  );
}
