// Login form: submits the Lovrabet account plus personal User AK; the server verifies they belong to the same user.
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function LoginForm() {
  const router = useRouter();
  const [account, setAccount] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Submit the login request; on success clear the AK and navigate to the company overview.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, accessKey }),
      });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message || "Sign-in failed. Please check your account and User AK");
      setAccessKey("");
      router.replace("/overview");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again later");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-story">
        <div className="login-brand">
          <div className="brand-symbol" aria-hidden="true">YR</div>
          <span>Yuntoo Retail · RETAIL OPERATIONS</span>
        </div>
        <div className="login-story-copy">
          <p className="login-kicker">Lovrabet Enterprise Intelligence System</p>
          <h1>Turn operating data into<br />actions you can take every day.</h1>
          <p>Connect enterprise data, operating rules, and frontline execution. Sign in to reach the unified overview, products, growth quality, and workspace.</p>
        </div>
        <dl className="login-facts">
          <div><dt>Business foundation</dt><dd>Lovrabet Runtime</dd></div>
          <div><dt>Identity verification</dt><dd>Account matched against your User AK</dd></div>
          <div><dt>Data scope</dt><dd>Validated in real time against your permissions</dd></div>
        </dl>
      </section>

      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-form-wrap">
          <p className="eyebrow">SECURE ACCESS</p>
          <h2 id="login-title">Sign in to the operations system</h2>
          <p className="login-intro">Enter your Lovrabet account and personal User AK. The identity center confirms they belong to the same user.</p>
          <form className="login-form" onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span>Account</span>
              <input
                autoComplete="username"
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                placeholder="e.g. demo-user"
                required
              />
            </label>
            <label className="field">
              <span>User AK</span>
              <input
                type="password"
                autoComplete="off"
                value={accessKey}
                onChange={(event) => setAccessKey(event.target.value)}
                placeholder="Enter your User AK"
                required
                minLength={20}
              />
            </label>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="button button-accent login-submit" type="submit" disabled={loading || !account.trim() || !accessKey.trim()}>
              {loading ? "Verifying identity…" : "Verify and enter"}
            </button>
          </form>
          <p className="login-security">Your AK is submitted only with this request and stored server-side as an encrypted HttpOnly session after verification.</p>
        </div>
      </section>
    </main>
  );
}
