"use client";

import type { MediaAsset, Playlist } from "@prisma/client";
import { Moon, Pause, Phone, Play, RefreshCw, RotateCcw, Square, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "./api";

export function CommandPanel({
  deviceId,
  media,
  playlists,
  nightModeActive,
  nightModeOverride,
  nightModeStartMinutes,
  nightModeEndMinutes,
  onStartCall
}: {
  deviceId: string | null;
  media: MediaAsset[];
  playlists: Playlist[];
  nightModeActive: boolean;
  nightModeOverride: boolean;
  nightModeStartMinutes: number;
  nightModeEndMinutes: number;
  onStartCall: () => void;
}) {
  const choices = useMemo(() => [
    ...media.filter((item) => item.activeVersionId).map((item) => ({ value: `media:${item.id}`, label: item.title })),
    ...playlists.map((item) => ({ value: `playlist:${item.id}`, label: `${item.title} (playlist)` }))
  ], [media, playlists]);
  const [target, setTarget] = useState(choices[0]?.value ?? "");
  const [message, setMessage] = useState("");
  const [pendingOverride, setPendingOverride] = useState<boolean | null>(null);
  const [nightStart, setNightStart] = useState(minutesToInput(nightModeStartMinutes));
  const [nightEnd, setNightEnd] = useState(minutesToInput(nightModeEndMinutes));
  const effectiveOverride = pendingOverride ?? nightModeOverride;

  useEffect(() => {
    if (pendingOverride === nightModeOverride) setPendingOverride(null);
  }, [nightModeOverride, pendingOverride]);

  useEffect(() => {
    setNightStart(minutesToInput(nightModeStartMinutes));
    setNightEnd(minutesToInput(nightModeEndMinutes));
  }, [nightModeStartMinutes, nightModeEndMinutes]);

  async function command(type: string, payload: Record<string, unknown> = {}) {
    if (!deviceId) {
      setMessage("Connect the tablet first in Setup.");
      return false;
    }
    setMessage("Sending...");
    try {
      await apiFetch(`/api/devices/${deviceId}/commands`, {
        method: "POST",
        headers: { "idempotency-key": `${type}-${Date.now()}` },
        body: JSON.stringify({ type, payload })
      });
      setMessage("Sent to Grandma's tablet.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Command failed");
      return false;
    }
  }

  async function toggleNightOverride() {
    const enabled = !effectiveOverride;
    if (await command("SET_NIGHT_MODE_OVERRIDE", { enabled })) setPendingOverride(enabled);
  }

  async function saveNightSchedule() {
    const startMinutes = inputToMinutes(nightStart);
    const endMinutes = inputToMinutes(nightEnd);
    if (startMinutes === endMinutes) {
      setMessage("Night screen start and end times must be different.");
      return;
    }
    await command("SET_NIGHT_MODE_SCHEDULE", { startMinutes, endMinutes });
  }

  function playSelected() {
    const [kind, id] = target.split(":");
    if (!id) return setMessage("Add a video, audio message, or song first.");
    void command(kind === "playlist" ? "PLAY_PLAYLIST_NOW" : "PLAY_MEDIA_NOW", kind === "playlist" ? { playlistId: id } : { mediaAssetId: id });
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold">Quick actions</h2>
      <p className="mt-1 text-sm text-[#66736b]">Call Grandma or send something to the tablet.</p>

      <button
        type="button"
        onClick={onStartCall}
        disabled={!deviceId}
        className="mt-5 flex min-h-16 w-full items-center justify-center gap-3 rounded-md bg-[#256a5b] px-5 py-4 text-lg font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Phone size={24} /> Call Grandma
      </button>

      <div className="mt-5">
        <label htmlFor="play-now" className="text-sm font-semibold">Play something now</label>
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
          <select id="play-now" value={target} onChange={(event) => setTarget(event.target.value)} className="min-h-12 rounded-md border border-[#cfd9d1] bg-white px-3">
            {choices.length === 0 ? <option value="">No media added yet</option> : null}
            {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
          <button type="button" onClick={playSelected} disabled={!target || !deviceId} className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-[#1c241f] px-5 font-semibold text-white disabled:opacity-45">
            <Play size={19} /> Play now
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-[#e4ebe5] pt-4">
        <Control icon={<Pause size={18} />} label="Pause" onClick={() => command("PAUSE")} disabled={!deviceId} />
        <Control icon={<RotateCcw size={18} />} label="Resume" onClick={() => command("RESUME")} disabled={!deviceId} />
        <Control icon={<Square size={17} />} label="Stop" onClick={() => command("STOP")} disabled={!deviceId} danger />
        <Control icon={<RefreshCw size={18} />} label="Sync" onClick={() => command("SYNC_NOW")} disabled={!deviceId} />
        <Control
          icon={effectiveOverride ? <Moon size={18} /> : <Sun size={18} />}
          label={effectiveOverride ? "Resume night screen" : "Wake tablet"}
          onClick={() => void toggleNightOverride()}
          disabled={!deviceId}
        />
      </div>

      <div className="mt-4 rounded-md border border-[#dbe4dc] bg-[#f8faf8] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Night screen schedule</p>
            <p className="text-xs text-[#66736b]">Taipei time. Wake tablet temporarily overrides this schedule.</p>
          </div>
          <span className="text-xs font-semibold text-[#66736b]">{nightModeActive && !effectiveOverride ? "Screen currently dark" : "Screen currently visible"}</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="grid gap-1 text-xs font-semibold text-[#4e5d54]">
            Turn off at
            <input type="time" value={nightStart} onChange={(event) => setNightStart(event.target.value)} className="min-h-11 rounded-md border border-[#cfd9d1] bg-white px-3 text-base text-[#1c241f]" />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#4e5d54]">
            Turn on at
            <input type="time" value={nightEnd} onChange={(event) => setNightEnd(event.target.value)} className="min-h-11 rounded-md border border-[#cfd9d1] bg-white px-3 text-base text-[#1c241f]" />
          </label>
          <button type="button" onClick={() => void saveNightSchedule()} disabled={!deviceId} className="min-h-11 rounded-md border border-[#256a5b] bg-white px-4 text-sm font-semibold text-[#16493f] disabled:opacity-40">Save times</button>
        </div>
      </div>
      {message ? <p role="status" className="mt-4 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}

function minutesToInput(minutes: number) {
  const normalized = Math.max(0, Math.min(1439, minutes));
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function inputToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function Control({ icon, label, onClick, disabled, danger = false }: { icon: React.ReactNode; label: string; onClick: () => void; disabled: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-11 items-center gap-2 rounded-md border px-4 text-sm font-semibold disabled:opacity-40 ${danger ? "border-red-200 text-[#b42318]" : "border-[#cfd9d1]"}`}>
      {icon} {label}
    </button>
  );
}
