"use client";

import type { DeviceMediaState, MediaAsset, MediaVersion, Playlist, Schedule } from "@prisma/client";
import { CalendarDays, HeartPulse, Home, Library, LogOut, Settings } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./api";
import { CallPanel } from "./CallPanel";
import { CommandPanel } from "./CommandPanel";
import { MediaLibrary } from "./MediaLibrary";
import { MediaUploader } from "./MediaUploader";
import { PairingPanel } from "./PairingPanel";
import { SchedulePanel } from "./SchedulePanel";
import { StatusCard, type DeviceWithState } from "./StatusCard";
import { WellnessPanel } from "./WellnessPanel";

type MediaItem = MediaAsset & { activeVersion: MediaVersion | null; versions: MediaVersion[]; schedules: Array<{ id: string }> };
type ScheduleItem = Schedule & { mediaAsset: MediaAsset | null; playlist: Playlist | null };
type PlaylistItem = Playlist & { items: Array<{ id: string; mediaAsset: MediaAsset & { activeVersion: MediaVersion | null } }> };
type View = "home" | "health" | "media" | "schedules" | "setup";

const navigation: Array<{ id: View; label: string; icon: React.ReactNode }> = [
  { id: "home", label: "Home", icon: <Home size={20} /> },
  { id: "health", label: "Health", icon: <HeartPulse size={20} /> },
  { id: "media", label: "Media", icon: <Library size={20} /> },
  { id: "schedules", label: "Schedules", icon: <CalendarDays size={20} /> },
  { id: "setup", label: "Setup", icon: <Settings size={20} /> }
];

export function DashboardClient({
  devices,
  media,
  states,
  schedules,
  playlists,
  userEmail
}: {
  devices: DeviceWithState[];
  media: MediaItem[];
  states: DeviceMediaState[];
  schedules: ScheduleItem[];
  playlists: PlaylistItem[];
  userEmail: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("home");
  const [callingDeviceId, setCallingDeviceId] = useState<string | null>(null);
  const closeCall = useCallback(() => setCallingDeviceId(null), []);
  const device = devices[0] ?? null;
  const tabletTimeZone = device?.timezone ?? undefined;
  const reload = () => router.refresh();

  useEffect(() => {
    if (callingDeviceId) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = window.setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [callingDeviceId, router]);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST", body: "{}" });
    window.location.href = "/login";
  }

  return (
    <>
      <header className="border-b border-[#dbe4dc] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <p className="text-sm font-semibold text-[#256a5b]">AmahLink</p>
            <h1 className="text-xl font-semibold sm:text-2xl">Grandma</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[#66736b] sm:inline">{userEmail}</span>
            <button type="button" onClick={logout} className="flex min-h-10 items-center gap-2 rounded-md border border-[#cfd9d1] bg-white px-3 text-sm font-semibold" title="Sign out">
              <LogOut size={17} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <nav className="border-b border-[#dbe4dc] bg-white" aria-label="Dashboard sections">
        <div className="mx-auto grid max-w-6xl grid-cols-5 px-2 sm:flex sm:px-6">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              aria-label={item.label}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 border-b-2 px-1 text-xs font-semibold sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${view === item.id ? "border-[#256a5b] text-[#16493f]" : "border-transparent text-[#66736b]"}`}
            >
              {item.icon}<span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
        {view === "home" ? (
          <div className="grid gap-5 lg:grid-cols-[1.08fr_0.92fr]">
            <StatusCard device={device} />
            <div className="grid content-start gap-5">
              <CommandPanel
                deviceId={device?.id ?? null}
                tabletTimeZone={tabletTimeZone}
                media={media}
                playlists={playlists}
                nightModeActive={device?.nightModeActive ?? false}
                nightModeOverride={device?.nightModeOverride ?? false}
                nightModeStartMinutes={device?.nightModeStartMinutes ?? 1200}
                nightModeEndMinutes={device?.nightModeEndMinutes ?? 525}
                currentVolume={device?.currentVolume ?? 0.8}
                screenBrightness={device?.screenBrightness ?? 0.7}
                volumeScheduleEnabled={device?.volumeScheduleEnabled ?? false}
                volumeScheduleStartMinutes={device?.volumeScheduleStartMinutes ?? 525}
                volumeScheduleEndMinutes={device?.volumeScheduleEndMinutes ?? 1200}
                volumeScheduleLevel={device?.volumeScheduleLevel ?? 0.8}
                volumeScheduleActive={device?.volumeScheduleActive ?? false}
                presenceState={device?.presenceState ?? "UNKNOWN"}
                onStartCall={() => setCallingDeviceId(device?.id ?? null)}
              />
              <UpcomingSchedules schedules={schedules} timeZone={tabletTimeZone} onOpen={() => setView("schedules")} />
            </div>
          </div>
        ) : null}

        {view === "health" ? <WellnessPanel timeZone={tabletTimeZone} /> : null}

        {view === "media" ? (
          <div className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr]">
            <MediaUploader deviceId={device?.id ?? null} onUploaded={reload} />
            <MediaLibrary media={media} states={states} onChanged={reload} />
          </div>
        ) : null}

        {view === "schedules" ? <div className="mx-auto max-w-3xl"><SchedulePanel devices={devices} media={media} playlists={playlists} schedules={schedules} onChanged={reload} /></div> : null}

        {view === "setup" ? (
          <div className="mx-auto max-w-2xl">
            <PairingPanel timeZone={tabletTimeZone} device={device ? { id: device.id, name: device.name } : null} />
            <p className="mt-5 text-center text-sm text-[#66736b]">Signed in as {userEmail}</p>
          </div>
        ) : null}
      </div>
      {callingDeviceId && <CallPanel deviceId={callingDeviceId} onClose={closeCall} />}
    </>
  );
}

function UpcomingSchedules({ schedules, timeZone, onOpen }: { schedules: ScheduleItem[]; timeZone?: string; onOpen: () => void }) {
  const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone });
  const active = schedules.filter((schedule) => schedule.enabled).slice(0, 3);
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Coming up</h2>
        <button type="button" onClick={onOpen} className="text-sm font-semibold text-[#256a5b]">View schedules</button>
      </div>
      <div className="mt-3 grid gap-2">
        {active.length === 0 ? <p className="text-sm text-[#66736b]">Nothing scheduled yet.</p> : null}
        {active.map((schedule) => (
          <div key={schedule.id} className="flex items-center justify-between gap-3 border-t border-[#edf1ed] py-3 first:border-0">
            <p className="font-medium">{schedule.title}</p>
            <p className="shrink-0 text-sm text-[#66736b]">{schedule.oneTimeAt && schedule.scheduleType === "ONE_TIME" ? <time dateTime={new Date(schedule.oneTimeAt).toISOString()} suppressHydrationWarning>{dateTime.format(new Date(schedule.oneTimeAt))}</time> : schedule.localTime ?? "One time"}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
