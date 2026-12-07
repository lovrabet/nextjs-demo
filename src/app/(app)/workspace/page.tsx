"use client";

import { useEffect, useState } from "react";
import { usePeriod } from "@/components/period-context";
import type { RetailWorkspace } from "@/lib/lovrabet/catalog";

function display(metric: RetailWorkspace["metrics"][string]) {
  if (metric.value === null) return "—";
  if (metric.unit === "cent") return `¥ ${(metric.value / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (metric.unit === "bps") return `${metric.value > 0 ? "+" : ""}${(metric.value / 100).toFixed(1)}%`;
  return metric.value.toLocaleString("en-US");
}

export default function WorkspacePage() {
  const { period, comparePeriod } = usePeriod();
  const [data, setData] = useState<RetailWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/bff/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ period, comparePeriod, view: "company", section: "overview" }),
    }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Failed to load the workspace");
      if (active) {
        setData(payload.data);
        setError(null);
      }
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Failed to load the workspace");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [period, comparePeriod]);

  return (
    <>
      <header className="page-heading">
        <div><p className="eyebrow">OPERATING WORKSPACE</p><h1>Operations Workspace</h1><p>Period performance, tasks, and coverage from a headquarters perspective. This page is read-only and never triggers writes or workflow actions.</p></div>
        <div className="heading-stat"><strong>{period}</strong><span>Reporting period</span></div>
      </header>
      {error ? <div className="page-error" role="alert">{error}</div> : null}
      {data ? (
        <div className="workspace-layout">
          <section className="data-panel">
            <div className="panel-title-row"><div><p className="eyebrow">PERFORMANCE</p><h2>Operating metrics</h2></div><span>{Object.keys(data.metrics).length} items</span></div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Workspace metrics">
              <table><thead><tr><th>Metric</th><th className="numeric">Value</th><th>Unit</th><th>Definition</th></tr></thead>
                <tbody>{Object.entries(data.metrics).map(([name, metric]) => (
                  <tr key={name}><th scope="row">{name}</th><td className="numeric">{display(metric)}</td><td>{metric.unit}</td><td className="muted-cell">{metric.definition}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </section>
          <aside className="side-panel">
            <p className="eyebrow">DATA COVERAGE</p><h2>Data coverage</h2>
            <div className={`coverage-score${data.coverage.complete ? " complete" : ""}`}>{data.coverage.complete ? "Complete" : "Incomplete"}</div>
            <dl className="fact-list">
              <div><dt>Missing</dt><dd>{data.coverage.missing.length || "None"}</dd></div>
              <div><dt>Partial</dt><dd>{data.coverage.partial.length || "None"}</dd></div>
            </dl>
            <ul className="coverage-notes">{data.coverage.notes.map((note) => <li key={note}>{note}</li>)}</ul>
          </aside>
        </div>
      ) : <p className="status-message">{loading ? "Loading the workspace…" : "No data"}</p>}
      {data ? <details className="json-panel"><summary>View full workspace response</summary><pre tabIndex={0}>{JSON.stringify(data, null, 2)}</pre></details> : null}
    </>
  );
}
