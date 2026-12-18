"use client";

import type { Device, MediaAsset, Playlist, Schedule } from "@prisma/client";
import { CalendarPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { apiFetch } from "./api";

export function SchedulePanel({ devices, media, playlists, schedules, onChanged }: { devices: Device[]; media: MediaAsset[]; playlists: Playlist[]; schedules: Array<Schedule & { mediaAsset: MediaAsset | null; playlist: Playlist | null }>; onChanged: () => void }) {
  const [title, setTitle] = useState("Dad's Goodnight Message");
  const [time, setTime] = useState("20:30");
  const [target, setTarget] = useState(media[0]?.id ? `media:${media[0].id}` : playlists[0]?.id ? `playlist:${playlists[0].id}` : "");
  const [message, setMessage] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const device = devices[0];
  const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: device?.timezone ?? undefined });

  async function createSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!device) return setMessage("Pair a tablet first.");
    if (!target) return setMessage("Add media first.");
    const [kind, id] = target.split(":");
    try {
      await apiFetch("/api/schedules", {
        method: "POST",
        body: JSON.stringify({
          title,
          deviceId: device.id,
          mediaAssetId: kind === "media" ? id : undefined,
          playlistId: kind === "playlist" ? id : undefined,
          scheduleType: "DAILY",
          localTime: time,
          timezone: device.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
          daysOfWeek: [],
          enabled: true,
          volume: 0.8,
          repeatCount: 1,
          latePlaybackMinutes: 30,
          priority: 50
        })
      });
      setMessage("Schedule created.");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create schedule.");
    }
  }

  async function deleteSchedule(schedule: Schedule) {
    if (!confirm(`Delete ${schedule.title}?`)) return;
    setDeletingId(schedule.id);
    setMessage("");
    try {
      await apiFetch(`/api/schedules/${schedule.id}`, { method: "DELETE" });
      setMessage("Schedule deleted.");
      onChanged();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Schedules</h2>
      <form onSubmit={createSchedule} className="mt-4 grid gap-3">
        <input className="rounded-md border border-[#cfd9d1] px-3 py-3" value={title} onChange={(event) => setTitle(event.target.value)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="rounded-md border border-[#cfd9d1] px-3 py-3" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          <select className="rounded-md border border-[#cfd9d1] px-3 py-3" value={target} onChange={(event) => setTarget(event.target.value)}>
            {media.map((item) => (
              <option key={item.id} value={`media:${item.id}`}>{item.title}</option>
            ))}
            {playlists.map((item) => (
              <option key={item.id} value={`playlist:${item.id}`}>{item.title}</option>
            ))}
          </select>
        </div>
        <p className="text-sm text-[#66736b]">New schedules use {device?.timezone ?? "your browser’s time zone until the tablet reports its time zone"}.</p>
        <button className="flex items-center justify-center gap-2 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white">
          <CalendarPlus size={18} /> Add daily schedule
        </button>
      </form>
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
      <div className="mt-5 grid gap-3">
        {schedules.length === 0 ? <p className="text-sm text-[#66736b]">No schedules yet.</p> : null}
        {schedules.map((schedule) => (
          <div key={schedule.id} className="flex items-center justify-between gap-3 rounded-md border border-[#e4ebe5] p-3">
            <div>
              <p className="font-semibold">{schedule.title}</p>
              <p className="text-sm text-[#66736b]">{schedule.scheduleType === "ONE_TIME" && schedule.oneTimeAt ? <time dateTime={new Date(schedule.oneTimeAt).toISOString()}>{dateTime.format(new Date(schedule.oneTimeAt))}</time> : `${schedule.localTime} ${schedule.timezone}`} · {schedule.mediaAsset?.title ?? schedule.playlist?.title}</p>
            </div>
            <button
              type="button"
              onClick={() => void deleteSchedule(schedule)}
              disabled={deletingId === schedule.id}
              className="grid size-11 shrink-0 place-items-center rounded-md border border-red-200 text-[#b42318] disabled:opacity-40"
              title="Delete schedule"
              aria-label={`Delete ${schedule.title}`}
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
