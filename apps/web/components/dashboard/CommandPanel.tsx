"use client";

import type { MediaAsset, Playlist } from "@prisma/client";
import { BedDouble, DoorOpen, Folder, Moon, Pause, Phone, Play, RefreshCw, Square, Sun, Volume2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { buildPlaybackFolders } from "@/lib/playback-folders";
import { apiFetch } from "./api";

type PlaylistChoice = Playlist & { items?: Array<{ id: string; mediaAsset: MediaAsset }> };

export function CommandPanel({
  deviceId,
  tabletTimeZone,
  media,
  playlists,
  nightModeActive,
  nightModeOverride,
  nightModeStartMinutes,
  nightModeEndMinutes,
  currentVolume,
  screenBrightness,
  volumeScheduleEnabled,
  volumeScheduleStartMinutes,
  volumeScheduleEndMinutes,
  volumeScheduleLevel,
  volumeScheduleActive,
  presenceState,
  onStartCall
}: {
  deviceId: string | null;
  tabletTimeZone?: string;
  media: MediaAsset[];
  playlists: PlaylistChoice[];
  nightModeActive: boolean;
  nightModeOverride: boolean;
  nightModeStartMinutes: number;
  nightModeEndMinutes: number;
  currentVolume: number;
  screenBrightness: number;
  volumeScheduleEnabled: boolean;
  volumeScheduleStartMinutes: number;
  volumeScheduleEndMinutes: number;
  volumeScheduleLevel: number;
  volumeScheduleActive: boolean;
  presenceState: "UNKNOWN" | "IN_BED" | "AWAY";
  onStartCall: () => void;
}) {
  const folders = useMemo(() => buildPlaybackFolders(media, playlists), [media, playlists]);
  const [folderId, setFolderId] = useState(folders[0]?.id ?? "");
  const selectedFolder = folders.find((folder) => folder.id === folderId) ?? folders[0];
  const [target, setTarget] = useState(selectedFolder?.files[0]?.value ?? "");
  const [playlistMode, setPlaylistMode] = useState<"ORDERED" | "SHUFFLE">("ORDERED");
  const [playbackPaused, setPlaybackPaused] = useState(false);
  const [message, setMessage] = useState("");
  const [pendingOverride, setPendingOverride] = useState<boolean | null>(null);
  const [nightStart, setNightStart] = useState(minutesToInput(nightModeStartMinutes));
  const [nightEnd, setNightEnd] = useState(minutesToInput(nightModeEndMinutes));
  const [volume, setVolume] = useState(Math.round(currentVolume * 100));
  const [brightness, setBrightness] = useState(Math.round(screenBrightness * 100));
  const [scheduledVolumeEnabled, setScheduledVolumeEnabled] = useState(volumeScheduleEnabled);
  const [scheduledVolumeStart, setScheduledVolumeStart] = useState(minutesToInput(volumeScheduleStartMinutes));
  const [scheduledVolumeEnd, setScheduledVolumeEnd] = useState(minutesToInput(volumeScheduleEndMinutes));
  const [scheduledVolume, setScheduledVolume] = useState(Math.round(volumeScheduleLevel * 100));
  const effectiveOverride = pendingOverride ?? nightModeOverride;

  useEffect(() => {
    if (!folders.some((folder) => folder.id === folderId)) setFolderId(folders[0]?.id ?? "");
  }, [folderId, folders]);

  useEffect(() => {
    if (!selectedFolder?.files.some((file) => file.value === target)) setTarget(selectedFolder?.files[0]?.value ?? "");
  }, [selectedFolder, target]);

  useEffect(() => {
    if (pendingOverride === nightModeOverride) setPendingOverride(null);
  }, [nightModeOverride, pendingOverride]);

  useEffect(() => {
    setNightStart(minutesToInput(nightModeStartMinutes));
    setNightEnd(minutesToInput(nightModeEndMinutes));
  }, [nightModeStartMinutes, nightModeEndMinutes]);

  useEffect(() => setVolume(Math.round(currentVolume * 100)), [currentVolume]);
  useEffect(() => setBrightness(Math.round(screenBrightness * 100)), [screenBrightness]);
  useEffect(() => {
    setScheduledVolumeEnabled(volumeScheduleEnabled);
    setScheduledVolumeStart(minutesToInput(volumeScheduleStartMinutes));
    setScheduledVolumeEnd(minutesToInput(volumeScheduleEndMinutes));
    setScheduledVolume(Math.round(volumeScheduleLevel * 100));
  }, [volumeScheduleEnabled, volumeScheduleStartMinutes, volumeScheduleEndMinutes, volumeScheduleLevel]);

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

  async function saveVolumeSchedule() {
    const startMinutes = inputToMinutes(scheduledVolumeStart);
    const endMinutes = inputToMinutes(scheduledVolumeEnd);
    if (startMinutes === endMinutes) {
      setMessage("Daily volume start and end times must be different.");
      return;
    }
    await command("SET_VOLUME_SCHEDULE", {
      enabled: scheduledVolumeEnabled,
      startMinutes,
      endMinutes,
      volume: scheduledVolume / 100
    });
  }

  async function playSelected() {
    const [kind, id] = target.split(":");
    if (!id) return setMessage("Add a video, audio message, or song first.");
    if (await command(kind === "playlist" ? "PLAY_PLAYLIST_NOW" : "PLAY_MEDIA_NOW", kind === "playlist" ? { playlistId: id, shuffle: playlistMode === "SHUFFLE" } : { mediaAssetId: id })) {
      setPlaybackPaused(false);
    }
  }

  async function togglePlayback() {
    const nextPaused = !playbackPaused;
    if (await command(nextPaused ? "PAUSE" : "RESUME")) setPlaybackPaused(nextPaused);
  }

  async function stopPlayback() {
    if (await command("STOP")) setPlaybackPaused(false);
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold">Quick actions</h2>
      <p className="mt-1 text-sm text-[#66736b]">Call Grandma or send something to the tablet.</p>

      <button
        type="button"
        onClick={onStartCall}
        disabled={!deviceId || presenceState !== "IN_BED"}
        className="mt-5 flex min-h-16 w-full items-center justify-center gap-3 rounded-md bg-[#256a5b] px-5 py-4 text-lg font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Phone size={24} /> Call Grandma
      </button>

      <div className="mt-4 border-t border-[#e4ebe5] pt-4">
        <p className="text-sm font-semibold">Bed status</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <PresenceControl
            icon={<BedDouble size={20} />}
            label="In bed"
            selected={presenceState === "IN_BED"}
            disabled={!deviceId}
            onClick={() => void command("SET_PRESENCE", { presenceState: "IN_BED" })}
          />
          <PresenceControl
            icon={<DoorOpen size={20} />}
            label="Away"
            selected={presenceState === "AWAY"}
            disabled={!deviceId}
            onClick={() => void command("SET_PRESENCE", { presenceState: "AWAY" })}
          />
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor="play-now" className="text-sm font-semibold">Play something now</label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-semibold text-[#66736b]">
            Folder
            <span className="relative">
              <Folder size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#66736b]" />
              <select id="play-now" value={selectedFolder?.id ?? ""} onChange={(event) => {
                const nextFolder = folders.find((folder) => folder.id === event.target.value);
                setFolderId(event.target.value);
                setTarget(nextFolder?.files[0]?.value ?? "");
                if (nextFolder?.playlistId) setPlaylistMode(nextFolder.defaultShuffle ? "SHUFFLE" : "ORDERED");
              }} className="min-h-12 w-full rounded-md border border-[#cfd9d1] bg-white pl-10 pr-3 text-base text-[#1c241f]">
                {folders.length === 0 ? <option value="">No media added yet</option> : null}
                {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.label}</option>)}
              </select>
            </span>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#66736b]">
            File
            <select value={target} onChange={(event) => setTarget(event.target.value)} disabled={!selectedFolder} className="min-h-12 rounded-md border border-[#cfd9d1] bg-white px-3 text-base text-[#1c241f] disabled:opacity-45">
              {!selectedFolder ? <option value="">Choose a folder first</option> : null}
              {selectedFolder?.files.map((file) => <option key={file.value} value={file.value}>{file.label}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-2">
          <button type="button" onClick={() => void playSelected()} disabled={!target || !deviceId || presenceState !== "IN_BED"} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#1c241f] px-5 font-semibold text-white disabled:opacity-45">
            <Play size={19} /> Play now
          </button>
        </div>
        {target.startsWith("playlist:") ? (
          <div className="mt-2 grid grid-cols-2 gap-2" aria-label="Playlist order">
            <button type="button" aria-pressed={playlistMode === "ORDERED"} onClick={() => setPlaylistMode("ORDERED")} className={`min-h-10 rounded-md border px-3 text-sm font-semibold ${playlistMode === "ORDERED" ? "border-[#256a5b] bg-[#e8f4ef] text-[#16493f]" : "border-[#cfd9d1] bg-white"}`}>Play in order</button>
            <button type="button" aria-pressed={playlistMode === "SHUFFLE"} onClick={() => setPlaylistMode("SHUFFLE")} className={`min-h-10 rounded-md border px-3 text-sm font-semibold ${playlistMode === "SHUFFLE" ? "border-[#256a5b] bg-[#e8f4ef] text-[#16493f]" : "border-[#cfd9d1] bg-white"}`}>Shuffle</button>
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-[#e4ebe5] pt-4">
        <Control icon={playbackPaused ? <Play size={18} /> : <Pause size={18} />} label={playbackPaused ? "Resume" : "Pause"} onClick={() => void togglePlayback()} disabled={!deviceId} />
        <Control icon={<Square size={17} />} label="Stop" onClick={() => void stopPlayback()} disabled={!deviceId} danger />
        <Control icon={<RefreshCw size={18} />} label="Sync" onClick={() => command("SYNC_NOW")} disabled={!deviceId} />
        <Control
          icon={effectiveOverride ? <Moon size={18} /> : <Sun size={18} />}
          label={effectiveOverride ? "Resume night screen" : "Wake tablet"}
          onClick={() => void toggleNightOverride()}
          disabled={!deviceId}
        />
      </div>

      <div className="mt-4 rounded-md border border-[#dbe4dc] bg-[#f8faf8] p-4">
        <p className="text-sm font-semibold">Tablet controls</p>
        <p className="mt-1 text-xs text-[#66736b]">Changes the tablet itself, including calls and media.</p>
        <div className="mt-3 grid gap-4">
          <SystemSlider
            icon={<Volume2 size={19} />}
            label="Volume"
            value={volume}
            minimum={0}
            onChange={setVolume}
            onApply={() => void command("SET_VOLUME", { volume: volume / 100 })}
            disabled={!deviceId}
          />
          <SystemSlider
            icon={<Sun size={19} />}
            label="Brightness"
            value={brightness}
            minimum={5}
            onChange={setBrightness}
            onApply={() => void command("SET_BRIGHTNESS", { brightness: brightness / 100 })}
            disabled={!deviceId}
          />
        </div>
        <details className="group mt-3 border-t border-[#dbe4dc] pt-3">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-sm font-semibold">
            Daily volume schedule
            <span className="text-xs font-medium text-[#66736b]">{volumeScheduleActive ? "Active now" : volumeScheduleEnabled ? "Enabled" : "Off"}</span>
          </summary>
          <div className="mt-3 grid gap-3">
            <label className="flex min-h-10 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={scheduledVolumeEnabled} onChange={(event) => setScheduledVolumeEnabled(event.target.checked)} className="h-5 w-5 accent-[#256a5b]" />
              Use a set volume each day
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-[#4e5d54]">
                From
                <input type="time" value={scheduledVolumeStart} onChange={(event) => setScheduledVolumeStart(event.target.value)} className="min-h-11 rounded-md border border-[#cfd9d1] bg-white px-3 text-base text-[#1c241f]" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-[#4e5d54]">
                Until
                <input type="time" value={scheduledVolumeEnd} onChange={(event) => setScheduledVolumeEnd(event.target.value)} className="min-h-11 rounded-md border border-[#cfd9d1] bg-white px-3 text-base text-[#1c241f]" />
              </label>
            </div>
            <SystemSlider icon={<Volume2 size={19} />} label="Volume" value={scheduledVolume} minimum={0} onChange={setScheduledVolume} onApply={() => void saveVolumeSchedule()} disabled={!deviceId} applyLabel="Save" />
            <p className="text-xs text-[#66736b]">Uses {tabletTimeZone ?? "the tablet’s local time"}. The previous volume returns when this time ends.</p>
          </div>
        </details>
      </div>

      <div className="mt-4 rounded-md border border-[#dbe4dc] bg-[#f8faf8] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Night screen schedule</p>
            <p className="text-xs text-[#66736b]">Uses {tabletTimeZone ?? "the tablet’s local time"}. Wake tablet temporarily overrides this schedule.</p>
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

function PresenceControl({ icon, label, selected, disabled, onClick }: {
  icon: React.ReactNode;
  label: string;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-md border px-3 text-sm font-semibold disabled:opacity-40 ${selected ? "border-[#256a5b] bg-[#e8f4ef] text-[#16493f]" : "border-[#cfd9d1] bg-white"}`}
    >
      {icon} {label}
    </button>
  );
}

function SystemSlider({ icon, label, value, minimum, onChange, onApply, disabled, applyLabel = "Apply" }: {
  icon: React.ReactNode;
  label: string;
  value: number;
  minimum: number;
  onChange: (value: number) => void;
  onApply: () => void;
  disabled: boolean;
  applyLabel?: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[7.5rem_1fr_3.5rem_auto] sm:items-center">
      <label htmlFor={`system-${label.toLowerCase()}`} className="flex items-center gap-2 text-sm font-semibold">
        {icon} {label}
      </label>
      <input
        id={`system-${label.toLowerCase()}`}
        type="range"
        min={minimum}
        max={100}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled}
        className="h-10 w-full accent-[#256a5b] disabled:opacity-40"
      />
      <output className="text-sm font-semibold tabular-nums">{value}%</output>
      <button type="button" onClick={onApply} disabled={disabled} className="min-h-10 rounded-md border border-[#256a5b] bg-white px-4 text-sm font-semibold text-[#16493f] disabled:opacity-40">
        {applyLabel}
      </button>
    </div>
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
