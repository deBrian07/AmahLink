"use client";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import { apiFetch } from "./api";

export function PairingPanel() {
  const [tabletCode, setTabletCode] = useState("");
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [message, setMessage] = useState("");

  async function claimCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Pairing tablet...");
    try {
      await apiFetch("/api/pairing/claim", {
        method: "POST",
        body: JSON.stringify({ pairingCode: tabletCode, deviceName: "Grandma's Bedside Tablet", location: "Hospital bedside" })
      });
      setMessage("Tablet paired. The dashboard will refresh.");
      window.setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Pairing failed");
    }
  }

  async function createCode() {
    setMessage("Creating pairing code...");
    try {
      const data = await apiFetch<{ pairingCode: string; expiresAt: string }>("/api/pairing/create", {
        method: "POST",
        body: JSON.stringify({ deviceName: "Grandma's Bedside Tablet", location: "Hospital bedside", deviceType: "BEDSIDE_TABLET" })
      });
      setCode(data.pairingCode);
      setExpiresAt(data.expiresAt);
      setMessage("Enter this code on the tablet within 10 minutes.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create code");
    }
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Pair tablet</h2>
      <p className="mt-2 text-sm text-[#66736b]">Enter the six-digit code shown on the Android tablet.</p>
      <form onSubmit={claimCode} className="mt-4 grid gap-3">
        <input
          className="rounded-md border border-[#cfd9d1] px-3 py-3 text-2xl font-semibold tracking-[0.18em]"
          inputMode="numeric"
          maxLength={6}
          value={tabletCode}
          onChange={(event) => setTabletCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="000000"
        />
        <button type="submit" className="rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white">Pair tablet</button>
      </form>
      <p className="mt-5 text-sm text-[#66736b]">Fallback: create a code here if you need to pair from tablet settings manually.</p>
      <button type="button" onClick={createCode} className="mt-4 flex items-center gap-2 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white">
        <KeyRound size={18} /> Create pairing code
      </button>
      {code ? <p className="mt-4 text-5xl font-bold tracking-[0.18em]">{code}</p> : null}
      {expiresAt ? <p className="mt-2 text-sm text-[#66736b]">Expires {new Date(expiresAt).toLocaleTimeString()}</p> : null}
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}
