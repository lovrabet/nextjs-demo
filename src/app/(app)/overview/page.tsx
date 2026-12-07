// Company overview page: fetches the workspace and growth quality BFFs in parallel and aggregates the core metrics.
"use client";

import { useEffect, useState } from "react";
import { usePeriod } from "@/components/period-context";
import type { GrowthQuality, RetailWorkspace } from "@/lib/lovrabet/catalog";

type Metric = { value: number | null; unit: string; definition: string; complete: boolean };
// Fixed display order of the KPI cards.
const order = ["netSalesCent", "companyGrowthBps", "sameStoreGrowthBps", "grossProfitCent", "profitCent", "openTaskCount"];

// Format a metric by unit: cents to yuan, basis points to percent, everything else with thousands separators.
function formatMetric(name: string, metric?: Metric) {
  if (!metric || metric.value === null) return "—";
  if (metric.unit === "cent") return `¥ ${(metric.value / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (metric.unit === "bps") return `${metric.value > 0 ? "+" : ""}${(metric.value / 100).toFixed(1)}%`;
  return metric.value.toLocaleString("en-US");
}

export default function OverviewPage() {
  const { period, comparePeriod } = usePeriod();
  const [workspace, setWorkspace] = useState<RetailWorkspace | null>(null);
  const [growth, setGrowth] = useState<GrowthQuality | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Refetch when the period changes; use an active flag to avoid setting state after unmount.
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/bff/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period, comparePeriod, view: "company", section: "overview" }),
      }),
      fetch("/api/bff/growth-quality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period, comparePeriod, currency: "CNY" }),
      }),
    ]).then(async ([workspaceResponse, growthResponse]) => {
      const workspacePayload = await workspaceResponse.json();
      const growthPayload = await growthResponse.json();
      if (!workspaceResponse.ok) throw new Error(workspacePayload?.error?.message || "Failed to load workspace data");
      if (!growthResponse.ok) throw new Error(growthPayload?.error?.message || "Failed to load growth quality data");
      if (active) {
        setWorkspace(workspacePayload.data);
        setGrowth(growthPayload.data);
        setError(null);
      }
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Failed to load data");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [period, comparePeriod]);

  const metrics = workspace?.metrics ?? {};
  const coverage = workspace?.coverage;

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">COMPANY PERFORMANCE · {period}</p>
          <h1>Company Overview</h1>
          <p>Reads omnichannel operating data with the current Lovrabet user&apos;s permissions. Changing the period also updates growth quality and the workspace.</p>
        </div>
        <div className={`coverage-pill${coverage?.complete ? " complete" : ""}`}>
          <span className="status-dot" aria-hidden="true" />
          {coverage?.complete ? "Data coverage complete" : loading ? "Syncing" : "Coverage not confirmed"}
        </div>
      </header>

      {error ? <div className="page-error" role="alert">{error}</div> : null}

      <section className="kpi-strip" aria-label="Core operating metrics">
        {order.map((name, index) => {
          const metric = metrics[name];
          return (
            <article className={`kpi-card tone-${index % 3}`} key={name}>
              <p>{name}</p>
              <strong>{loading ? "…" : formatMetric(name, metric)}</strong>
              <span>{metric?.definition ?? "Metric unavailable"}</span>
            </article>
          );
        })}
      </section>

      <div className="overview-grid">
        <section className="data-panel">
          <div className="panel-title-row">
            <div><p className="eyebrow">METRIC REGISTER</p><h2>Core metric details</h2></div>
            <span>{Object.keys(metrics).length} items</span>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Core metric details">
            <table>
              <thead><tr><th>Metric</th><th className="numeric">Value</th><th>Definition</th></tr></thead>
              <tbody>
                {Object.entries(metrics).map(([name, metric]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td className="numeric">{formatMetric(name, metric)}</td>
                    <td className="muted-cell">{metric.definition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="side-panel">
          <p className="eyebrow">GROWTH SIGNAL</p>
          <h2>Growth Quality</h2>
          <p className="side-lede">Scene 01 · Omnichannel net sales and same-store quality</p>
          <dl className="fact-list">
            {growth ? Object.entries(growth.metrics).slice(0, 5).map(([name, metric]) => (
              <div key={name}><dt>{name}</dt><dd>{formatMetric(name, metric)}</dd></div>
            )) : <div><dt>Status</dt><dd>{loading ? "Loading" : "No data"}</dd></div>}
          </dl>
        </aside>
      </div>
    </>
  );
}
