"use client";

import { KeyRound, Unplug } from "lucide-react";
import { useState } from "react";
import { apiFetch } from "./api";

export function PairingPanel({ device, timeZone }: { timeZone?: string; device: { id: string; name: string } | null }) {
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

  async function unpair() {
    if (!device) return;
    if (!window.confirm(`Unpair ${device.name}? Use this only when replacing the tablet.`)) return;
    setMessage("Unpairing tablet...");
    try {
      await apiFetch(`/api/devices/${device.id}/unpair`, { method: "POST", body: "{}" });
      setMessage("Tablet unpaired. You can now connect the replacement.");
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to unpair tablet");
    }
  }

  if (device) {
    return (
      <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold">Connected tablet</h2>
        <p className="mt-2 font-medium">{device.name}</p>
        <p className="mt-1 text-sm text-[#66736b]">Unpair only when replacing this tablet. Existing schedules will move to the next bedside tablet you connect.</p>
        <button type="button" onClick={unpair} className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-md border border-red-200 px-4 font-semibold text-[#b42318]">
          <Unplug size={18} /> Unpair tablet
        </button>
        {message ? <p role="status" className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
      </section>
    );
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
      {expiresAt ? <p className="mt-2 text-sm text-[#66736b]">Expires {new Date(expiresAt).toLocaleTimeString(undefined, { timeZone, hour: "numeric", minute: "2-digit" })}</p> : null}
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}
