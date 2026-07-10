"use client";

import { Pause, Phone, Play, RefreshCw, Square, Volume2 } from "lucide-react";
import { useState } from "react";
import { apiFetch } from "./api";

export function CommandPanel({
  deviceId,
  firstVideoId,
  firstAudioId,
  firstMusicId,
  firstPlaylistId,
  onStartCall
}: {
  deviceId: string | null;
  firstVideoId?: string;
  firstAudioId?: string;
  firstMusicId?: string;
  firstPlaylistId?: string;
  onStartCall: () => void;
}) {
  const [message, setMessage] = useState("");

  async function command(type: string, payload: Record<string, unknown> = {}) {
    if (!deviceId) return setMessage("Pair a tablet first.");
    setMessage("Sending...");
    try {
      await apiFetch(`/api/devices/${deviceId}/commands`, {
        method: "POST",
        headers: { "idempotency-key": `${type}-${Date.now()}` },
        body: JSON.stringify({ type, payload })
      });
      setMessage("Command sent.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Command failed");
    }
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Remote controls</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Button icon={<Phone size={20} />} label="Call Grandma" onClick={onStartCall} primary />
        <Button icon={<Play size={20} />} label="Play Video Now" onClick={() => command("PLAY_MEDIA_NOW", { mediaAssetId: firstVideoId })} disabled={!firstVideoId} />
        <Button icon={<Volume2 size={20} />} label="Play Audio Now" onClick={() => command("PLAY_MEDIA_NOW", { mediaAssetId: firstAudioId })} disabled={!firstAudioId} />
        <Button icon={<Play size={20} />} label="Play Music" onClick={() => firstPlaylistId ? command("PLAY_PLAYLIST_NOW", { playlistId: firstPlaylistId }) : command("PLAY_MEDIA_NOW", { mediaAssetId: firstMusicId })} disabled={!firstMusicId && !firstPlaylistId} />
        <Button icon={<Pause size={20} />} label="Pause" onClick={() => command("PAUSE")} />
        <Button icon={<Square size={20} />} label="Stop" onClick={() => command("STOP")} />
        <Button icon={<RefreshCw size={20} />} label="Sync Tablet" onClick={() => command("SYNC_NOW")} />
      </div>
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}

function Button({ icon, label, onClick, primary = false, disabled = false }: { icon: React.ReactNode; label: string; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-14 items-center justify-center gap-2 rounded-md px-4 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${primary ? "bg-[#256a5b] text-white" : "border border-[#cfd9d1] bg-white text-[#1c241f]"}`}
    >
      {icon}
      {label}
    </button>
  );
}
