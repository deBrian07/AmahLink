"use client";

import type { Device, DeviceMediaState, MediaAsset, MediaVersion, Playlist, Schedule } from "@prisma/client";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { apiFetch } from "./api";
import { CallPanel } from "./CallPanel";
import { CommandPanel } from "./CommandPanel";
import { MediaLibrary } from "./MediaLibrary";
import { MediaUploader } from "./MediaUploader";
import { PairingPanel } from "./PairingPanel";
import { SchedulePanel } from "./SchedulePanel";

type MediaItem = MediaAsset & { activeVersion: MediaVersion | null; versions: MediaVersion[]; schedules: Array<{ id: string }> };
type ScheduleItem = Schedule & { mediaAsset: MediaAsset | null; playlist: Playlist | null };

export function DashboardClient({
  devices,
  media,
  states,
  schedules,
  playlists
}: {
  devices: Device[];
  media: MediaItem[];
  states: DeviceMediaState[];
  schedules: ScheduleItem[];
  playlists: Playlist[];
}) {
  const [calling, setCalling] = useState(false);
  const device = devices[0] ?? null;
  const reload = () => window.location.reload();
  const firstVideo = media.find((item) => item.type === "VIDEO" && item.activeVersionId);
  const firstAudio = media.find((item) => item.type === "AUDIO" && item.activeVersionId);
  const firstMusic = media.find((item) => item.type === "MUSIC" && item.activeVersionId);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST", body: "{}" });
    window.location.href = "/login";
  }

  return (
    <>
      <div className="flex justify-end">
        <button type="button" onClick={logout} className="flex items-center gap-2 rounded-md border border-[#cfd9d1] bg-white px-3 py-2 text-sm font-semibold">
          <LogOut size={16} /> Sign out
        </button>
      </div>
      <div className="dashboard-grid mt-4">
        <div className="grid gap-4">
          <CommandPanel
            deviceId={device?.id ?? null}
            firstVideoId={firstVideo?.id}
            firstAudioId={firstAudio?.id}
            firstMusicId={firstMusic?.id}
            firstPlaylistId={playlists[0]?.id}
            onStartCall={() => setCalling(true)}
          />
          <CallPanel deviceId={device?.id ?? null} active={calling} onClose={() => setCalling(false)} />
          <MediaUploader onUploaded={reload} />
          <MediaLibrary media={media} states={states} onChanged={reload} />
        </div>
        <aside className="grid content-start gap-4">
          <PairingPanel />
          <SchedulePanel devices={devices} media={media} playlists={playlists} schedules={schedules} onChanged={reload} />
        </aside>
      </div>
    </>
  );
}
