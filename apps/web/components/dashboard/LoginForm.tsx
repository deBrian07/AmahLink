"use client";

import { useState } from "react";
import { apiFetch } from "./api";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-16 flex w-full max-w-md flex-col gap-5 rounded-lg border border-[#dbe4dc] bg-white p-6 shadow-sm">
      <div>
        <p className="text-sm font-medium text-[#256a5b]">AmahLink</p>
        <h1 className="mt-2 text-2xl font-semibold">Family dashboard</h1>
        <p className="mt-2 text-sm text-[#66736b]">Private access for Grandma's bedside tablet.</p>
      </div>
      <label className="grid gap-2 text-sm font-medium">
        Email
        <input className="rounded-md border border-[#cfd9d1] px-3 py-3" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Password
        <input className="rounded-md border border-[#cfd9d1] px-3 py-3" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
      </label>
      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={busy} className="rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white disabled:opacity-60">
        {busy ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
