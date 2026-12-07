"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Product } from "@/lib/lovrabet/catalog";

type Paging = { currentPage: number; pageSize: number; totalCount: number | null };
type DetailState = { loading: boolean; data: Product | null; error: string | null };

export default function ProductsPage() {
  const [filters, setFilters] = useState({ q: "", category: "", status: "" });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [paging, setPaging] = useState<Paging>({ currentPage: 1, pageSize: 20, totalCount: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailState>({ loading: false, data: null, error: null });

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ currentPage: String(page), pageSize: "20" });
    if (applied.q) query.set("q", applied.q);
    if (applied.category) query.set("category", applied.category);
    if (applied.status) query.set("status", applied.status);
    fetch(`/api/datasets/products?${query}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error?.message || "Failed to load products");
        if (active) {
          setProducts(payload.data.tableData);
          setPaging(payload.data.paging);
          setError(null);
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Failed to load products");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, applied]);

  function search(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setApplied(filters);
  }

  async function openDetail(id: number) {
    setDetail({ loading: true, data: null, error: null });
    try {
      const response = await fetch(`/api/datasets/products/${id}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Failed to load product detail");
      setDetail({ loading: false, data: payload.data, error: null });
    } catch (cause) {
      setDetail({ loading: false, data: null, error: cause instanceof Error ? cause.message : "Failed to load product detail" });
    }
  }

  const totalPages = paging.totalCount ? Math.ceil(paging.totalCount / paging.pageSize) : null;

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PRODUCT MASTER</p>
          <h1>Products</h1>
          <p>Browse the product records the current user can access. Filtering and paging run through the Lovrabet Instant API.</p>
        </div>
        <div className="heading-stat"><strong>{paging.totalCount ?? "—"}</strong><span>Total products</span></div>
      </header>

      <form className="filter-bar" onSubmit={search}>
        <label className="field compact"><span>Keyword</span><input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} placeholder="Product name" /></label>
        <label className="field compact"><span>Category</span><select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}><option value="">All categories</option><option value="aroma">Fragrance</option><option value="care">Care</option><option value="gift">Gift</option><option value="accessory">Accessories</option></select></label>
        <label className="field compact"><span>Status</span><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option value="active">Active</option><option value="trial">Trial</option><option value="discontinued">Discontinued</option></select></label>
        <button className="button button-accent" type="submit">Filter products</button>
        <button className="button button-ghost" type="button" onClick={() => { const cleared = { q: "", category: "", status: "" }; setFilters(cleared); setApplied(cleared); setPage(1); }}>Reset</button>
      </form>

      {error ? <div className="page-error" role="alert">{error}</div> : null}

      <section className="data-panel product-panel">
        <div className="panel-title-row"><div><p className="eyebrow">CATALOG</p><h2>Product list</h2></div><span>{loading ? "Loading" : `Page ${paging.currentPage}`}</span></div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Product list">
          <table>
            <thead><tr><th>Product</th><th>Category</th><th>Unit</th><th className="numeric">List price</th><th>Status</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <th scope="row"><strong>{product.name}</strong><span className="cell-sub">{product.record_key}</span></th>
                  <td>{product.category}</td>
                  <td>{product.unit}</td>
                  <td className="numeric">¥ {(product.list_price_cent / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                  <td><span className={`status-badge status-${product.status}`}>{product.status}</span></td>
                  <td><button className="text-button" type="button" onClick={() => void openDetail(product.id)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !products.length ? <p className="empty-state">No products match your filters.</p> : null}
        </div>
        <div className="pagination">
          <button className="button button-ghost" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span>Page {page}{totalPages ? ` / ${totalPages}` : ""}</span>
          <button className="button button-ghost" type="button" disabled={loading || (totalPages !== null && page >= totalPages)} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div>
      </section>

      {detail.data || detail.loading || detail.error ? (
        <div className="drawer-backdrop" role="presentation" onClick={() => setDetail({ loading: false, data: null, error: null })}>
          <aside className="detail-drawer" role="dialog" aria-modal="true" aria-label="Product detail" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-heading"><div><p className="eyebrow">PRODUCT DETAIL</p><h2>{detail.data?.name ?? "Product detail"}</h2></div><button className="text-button" type="button" onClick={() => setDetail({ loading: false, data: null, error: null })}>Close</button></div>
            {detail.loading ? <p className="status-message">Loading product detail…</p> : null}
            {detail.error ? <p className="form-error" role="alert">{detail.error}</p> : null}
            {detail.data ? (
              <dl className="detail-list">
                <div><dt>Business key</dt><dd>{detail.data.record_key}</dd></div>
                <div><dt>Category</dt><dd>{detail.data.category}</dd></div>
                <div><dt>Status</dt><dd>{detail.data.status}</dd></div>
                <div><dt>Unit</dt><dd>{detail.data.unit}</dd></div>
                <div><dt>Case pack</dt><dd>{detail.data.case_pack_qty}</dd></div>
                <div><dt>Unit cost</dt><dd>¥ {(detail.data.unit_cost_cent / 100).toFixed(2)}</dd></div>
                <div><dt>List price</dt><dd>¥ {(detail.data.list_price_cent / 100).toFixed(2)}</dd></div>
                <div><dt>Shelf life</dt><dd>{detail.data.shelf_life_days ? `${detail.data.shelf_life_days} days` : "—"}</dd></div>
              </dl>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
