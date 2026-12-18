"use client";

import type { Device, DeviceMediaState, MediaAsset, MediaVersion } from "@prisma/client";
import { Battery, BedDouble, CheckCircle2, ChevronDown, CircleAlert, DoorOpen, HardDrive, Moon, PlugZap, Sun, Tablet, Volume2, Wifi } from "lucide-react";
import { useEffect, useState } from "react";
import { formatBytes, onlineState, relativeTime } from "@/lib/device-status";

export type DeviceWithState = Device & {
  currentMedia: Pick<MediaAsset, "id" | "title" | "type"> | null;
  mediaStates: Array<DeviceMediaState & { mediaVersion: MediaVersion & { mediaAsset: MediaAsset } }>;
};

export function StatusCard({ device }: { device: DeviceWithState | null }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const refreshTime = () => setNow(Date.now());
    refreshTime();
    const interval = window.setInterval(refreshTime, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  if (!device) {
    return (
      <section className="rounded-lg border border-[#dbe4dc] bg-white p-6">
        <h2 className="text-xl font-semibold">Connect Grandma's tablet</h2>
        <p className="mt-2 text-[#66736b]">Open Setup and enter the six-digit number shown on the tablet.</p>
      </section>
    );
  }
  const state = now === null
    ? { label: "Checking...", tone: "warning" as const }
    : onlineState(device.lastSeenAt, now);
  const age = (value: Date | string | null | undefined) => now === null ? "Checking..." : relativeTime(value, now);
  const failed = device.mediaStates.filter((item) => item.status === "FAILED").length;
  const pending = device.mediaStates.filter((item) => ["PENDING", "DOWNLOADING", "VERIFYING"].includes(item.status)).length;
  const ready = failed === 0 && pending === 0;
  const presence = device.presenceState === "IN_BED"
    ? { label: "Grandma is in bed", detail: "Current bedside status", icon: <BedDouble size={32} />, style: "bg-emerald-50 text-emerald-900 border-emerald-200" }
    : device.presenceState === "AWAY"
      ? { label: "Grandma is away from bed", detail: "Current bedside status", icon: <DoorOpen size={32} />, style: "bg-amber-50 text-amber-900 border-amber-200" }
      : { label: "Bed status not marked yet", detail: "Ask the nurse to tap one button on the tablet", icon: <CircleAlert size={32} />, style: "bg-[#f4f6f2] text-[#39433d] border-[#dbe4dc]" };
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Grandma's tablet</h2>
          <p className="mt-1 text-sm text-[#66736b]">{device.location}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${state.tone === "online" ? "bg-emerald-100 text-emerald-800" : state.tone === "warning" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>
          {state.label}
        </span>
      </div>

      <div className={`mt-5 flex items-center gap-4 rounded-lg border p-4 ${presence.style}`}>
        <div className="shrink-0">{presence.icon}</div>
        <div>
          <p className="text-lg font-semibold">{presence.label}</p>
          <p className="text-sm opacity-75">{presence.detail}{device.presenceUpdatedAt ? ` · ${age(device.presenceUpdatedAt)}` : ""}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Summary label="Battery" value={device.batteryPercent === null ? "Unknown" : `${device.batteryPercent}%${device.isCharging ? " · Charging" : ""}`} />
        <Summary label="Playing now" value={device.currentMedia?.title ?? "Nothing"} />
        <Summary label="Media" value={ready ? "All ready" : `${pending} pending, ${failed} failed`} danger={failed > 0} />
      </div>

      <div className={`mt-4 flex items-center gap-3 rounded-lg border p-3 ${device.nightModeActive ? "border-slate-300 bg-slate-100 text-slate-900" : device.nightModeOverride ? "border-amber-200 bg-amber-50 text-amber-900" : "border-[#dbe4dc] bg-[#f4f6f2] text-[#39433d]"}`}>
        {device.nightModeActive ? <Moon size={20} /> : <Sun size={20} />}
        <div>
          <p className="font-semibold">{device.nightModeActive ? "Night screen is on" : device.nightModeOverride ? "Night screen temporarily off" : "Night screen scheduled"}</p>
          <p className="text-sm opacity-75">{device.nightModeActive ? "Display is black; calls, Wi-Fi, schedules, and sync stay active." : device.nightModeOverride ? `The nurse buttons are visible until ${formatTime(device.nightModeEndMinutes)} or until you resume night screen.` : `Every day from ${formatTime(device.nightModeStartMinutes)} to ${formatTime(device.nightModeEndMinutes)} (${device.timezone ?? "tablet local time"}).`}</p>
        </div>
      </div>

      <details className="group mt-4 border-t border-[#e4ebe5] pt-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[#4e5d54]">
          Tablet details
          <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Metric icon={<Wifi size={18} />} label="Last connection" value={age(device.lastSeenAt)} />
          <Metric icon={<CheckCircle2 size={18} />} label="Last synchronization" value={age(device.lastSuccessfulSyncAt)} />
          <Metric icon={<Battery size={18} />} label="Battery" value={device.batteryPercent === null ? "Unknown" : `${device.batteryPercent}%`} />
          <Metric icon={<PlugZap size={18} />} label="Charging" value={device.isCharging ? "Yes" : "No"} />
          <Metric icon={<HardDrive size={18} />} label="Storage remaining" value={`${formatBytes(device.availableStorageBytes)} / ${formatBytes(device.totalStorageBytes)}`} />
          <Metric icon={<Tablet size={18} />} label="App version" value={device.appVersion ?? "Unknown"} />
          <Metric icon={<Volume2 size={18} />} label="System volume" value={`${Math.round(device.currentVolume * 100)}%`} />
          <Metric icon={<Sun size={18} />} label="Screen brightness" value={`${Math.round(device.screenBrightness * 100)}%`} />
        </div>
      </details>
    </section>
  );
}

function formatTime(minutes: number) {
  const normalized = Math.max(0, Math.min(1439, minutes));
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function Summary({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-md bg-[#f4f6f2] px-4 py-3">
      <p className="text-xs font-medium text-[#66736b]">{label}</p>
      <p className={`mt-1 font-semibold ${danger ? "text-[#b42318]" : ""}`}>{value}</p>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-3 rounded-md border border-[#e4ebe5] p-3">
      <div className="mt-0.5 text-[#256a5b]">{icon}</div>
      <div>
        <p className="text-xs uppercase tracking-wide text-[#66736b]">{label}</p>
        <p className="mt-1 font-medium">{value}</p>
      </div>
    </div>
  );
}
