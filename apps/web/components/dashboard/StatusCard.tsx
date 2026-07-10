import type { Device, DeviceMediaState, MediaAsset, MediaVersion } from "@prisma/client";
import { Battery, CheckCircle2, CircleAlert, HardDrive, PlugZap, Tablet, Wifi } from "lucide-react";
import { formatBytes, onlineState, relativeTime } from "@/lib/device-status";

type DeviceWithState = Device & {
  currentMedia: Pick<MediaAsset, "id" | "title" | "type"> | null;
  mediaStates: Array<DeviceMediaState & { mediaVersion: MediaVersion & { mediaAsset: MediaAsset } }>;
};

export function StatusCard({ device }: { device: DeviceWithState | null }) {
  if (!device) {
    return (
      <section className="rounded-lg border border-[#dbe4dc] bg-white p-5">
        <h2 className="text-xl font-semibold">Grandma's Bedside Tablet</h2>
        <p className="mt-3 text-[#66736b]">No tablet is paired yet. Create a pairing code below and enter it on the Android tablet.</p>
      </section>
    );
  }
  const state = onlineState(device.lastSeenAt);
  const failed = device.mediaStates.filter((item) => item.status === "FAILED").length;
  const pending = device.mediaStates.filter((item) => ["PENDING", "DOWNLOADING", "VERIFYING"].includes(item.status)).length;
  const ready = failed === 0 && pending === 0;
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#256a5b]">{device.location}</p>
          <h2 className="mt-1 text-2xl font-semibold">{device.name}</h2>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${state.tone === "online" ? "bg-emerald-100 text-emerald-800" : state.tone === "warning" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>
          {state.label}
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Metric icon={<Wifi size={18} />} label="Last connection" value={relativeTime(device.lastSeenAt)} />
        <Metric icon={<CheckCircle2 size={18} />} label="Last synchronization" value={relativeTime(device.lastSuccessfulSyncAt)} />
        <Metric icon={<Battery size={18} />} label="Battery" value={device.batteryPercent === null ? "Unknown" : `${device.batteryPercent}%`} />
        <Metric icon={<PlugZap size={18} />} label="Charging" value={device.isCharging ? "Yes" : "No"} />
        <Metric icon={<HardDrive size={18} />} label="Storage remaining" value={`${formatBytes(device.availableStorageBytes)} / ${formatBytes(device.totalStorageBytes)}`} />
        <Metric icon={<Tablet size={18} />} label="Application version" value={device.appVersion ?? "Unknown"} />
      </div>

      <div className="mt-5 rounded-md bg-[#f3f7f3] p-4">
        <p className="text-sm text-[#66736b]">Current media</p>
        <p className="mt-1 font-semibold">{device.currentMedia?.title ?? "None"}</p>
        <p className="mt-3 text-sm text-[#66736b]">Media status</p>
        <p className="mt-1 font-semibold">{ready ? "Everything downloaded" : `${pending} pending, ${failed} failed`}</p>
      </div>
    </section>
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
