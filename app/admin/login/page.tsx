"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "Login failed");
    router.replace("/admin");
    router.refresh();
  }

  return (
    <main className="admin-bg center">
      <form className="card login" onSubmit={submit}>
        <img src="/logo.avif" alt="Go Kite Tours" className="brand-logo" />
        <div className="big-emoji">🎄</div>
        <h1>Admin login</h1>
        <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        <button className="btn btn-red" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}
