"use client";

import { useEffect, useState } from "react";
import { usePeriod } from "@/components/period-context";
import type { GrowthQuality } from "@/lib/lovrabet/catalog";

type Metric = GrowthQuality["metrics"][string];

function display(metric: Metric) {
  if (metric.value === null) return "—";
  if (metric.unit === "cent") return `¥ ${(metric.value / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (metric.unit === "bps") return `${metric.value > 0 ? "+" : ""}${(metric.value / 100).toFixed(1)}%`;
  return metric.value.toLocaleString("en-US");
}

export default function GrowthPage() {
  const { period, comparePeriod } = usePeriod();
  const [data, setData] = useState<GrowthQuality | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/bff/growth-quality", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ period, comparePeriod, currency: "CNY" }),
    }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Failed to load growth quality");
      if (active) {
        setData(payload.data);
        setError(null);
      }
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Failed to load growth quality");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [period, comparePeriod]);

  return (
    <>
      <header className="page-heading">
        <div><p className="eyebrow">SCENE 01 · GROWTH QUALITY</p><h1>Growth Quality</h1><p>Break down operating quality from omnichannel net sales, same-store growth, and the profit bridge. Rule versions are fixed by the Backend Function.</p></div>
        <div className={`coverage-pill${data?.coverage.complete ? " complete" : ""}`}><span className="status-dot" aria-hidden="true" />{loading ? "Analyzing" : data?.coverage.complete ? "Data coverage complete" : "Coverage incomplete"}</div>
      </header>
      {error ? <div className="page-error" role="alert">{error}</div> : null}
      <section className="metric-ledger">
        {data ? Object.entries(data.metrics).map(([name, metric], index) => (
          <article className={`ledger-row${metric.complete ? "" : " incomplete"}`} key={name}>
            <span className="ledger-index">{String(index + 1).padStart(2, "0")}</span>
            <div><h2>{name}</h2><p>{metric.definition}</p></div>
            <strong>{loading ? "…" : display(metric)}</strong>
            <span className="ledger-unit">{metric.unit}</span>
          </article>
        )) : <p className="status-message">{loading ? "Calculating growth quality…" : "No metrics"}</p>}
      </section>
      {data ? (
        <details className="json-panel">
          <summary>View full Backend Function response</summary>
          <pre tabIndex={0}>{JSON.stringify(data, null, 2)}</pre>
        </details>
      ) : null}
    </>
  );
}
