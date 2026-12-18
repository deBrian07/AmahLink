"use client";

import { Activity, Footprints, HeartPulse, Moon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "./api";

type HeartReading = { at: string; bpm: number };
type SleepStage = "awake" | "rem" | "light" | "deep" | "asleep" | "unknown";
type SleepSession = {
  start: string;
  end: string;
  stages: { start: string; end: string; stage: SleepStage }[];
};
type WellnessSnapshot = {
  receivedAt: string;
  heartRate: HeartReading[];
  sleep: SleepSession[];
  steps: number | null;
};

const hour = 60 * 60 * 1000;
function wellnessFormatters(timeZone: string | undefined) {
  return {
    dateTime: new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone }),
    shortDate: new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone }),
    clock: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone })
  };
}
const stages = {
  awake: { label: "Awake", color: "#be6e50" },
  rem: { label: "REM", color: "#8e74cf" },
  light: { label: "Light", color: "#6054aa" },
  deep: { label: "Deep", color: "#382e72" },
  asleep: { label: "Asleep", color: "#487c93" },
  unknown: { label: "Unknown", color: "#7c778a" }
} satisfies Record<SleepStage, { label: string; color: string }>;

export function WellnessPanel({ timeZone }: { timeZone?: string }) {
  const formatters = useMemo(() => wellnessFormatters(timeZone), [timeZone]);
  const [snapshot, setSnapshot] = useState<WellnessSnapshot | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;

    async function refresh() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const result = await apiFetch<{ snapshot: WellnessSnapshot | null }>("/api/wellness", {
          cache: "no-store",
          signal: controller.signal
        });
        if (!controller.signal.aborted) {
          setSnapshot(result.snapshot);
          setStatus("ready");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      } finally {
        pending = false;
      }
    }

    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return (
    <section aria-labelledby="health-title" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#dbe4dc] bg-[#edf4ed] px-5 py-5 sm:px-7 sm:py-6">
        <div>
          <h2 id="health-title" className="text-2xl font-semibold tracking-tight text-[#16493f] sm:text-3xl">Health</h2>
          <p className="mt-1 text-sm text-[#466258]">Heart rate, sleep and activity from the bedside tablet.{timeZone ? ` Times in ${timeZone}.` : ""}</p>
        </div>
        {snapshot && (
          <p className="flex items-center gap-2 text-sm text-[#466258]">
            <Activity aria-hidden="true" size={16} />
            Last upload <time dateTime={snapshot.receivedAt}>{formatters.dateTime.format(new Date(snapshot.receivedAt))}</time>
          </p>
        )}
      </header>

      {status === "error" && (
        <p role="status" className="rounded-lg border border-[#ead9bb] bg-[#fff7e9] px-4 py-3 text-sm text-[#704d2a]">
          {snapshot ? "Health update unavailable. Showing the last data loaded." : "Health data couldn’t load. AmahLink will retry automatically."}
        </p>
      )}
      {status === "loading" && <p role="status" className="text-sm text-[#66736b]">Loading health data…</p>}
      {status === "ready" && !snapshot && <p className="text-sm text-[#66736b]">Waiting for the bedside tablet to upload its first readings.</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.16fr]">
        <HeartCard readings={snapshot?.heartRate ?? []} formatters={formatters} />
        <SleepCard sessions={snapshot?.sleep ?? []} formatters={formatters} />
      </div>
      {snapshot?.steps != null && (
        <section aria-labelledby="steps-title" className="flex items-center gap-4 rounded-2xl border border-[#dbe4dc] bg-white p-5 shadow-sm">
          <span className="rounded-xl bg-[#e9f2eb] p-2.5 text-[#256a5b]"><Footprints aria-hidden="true" size={20} /></span>
          <div>
            <h3 id="steps-title" className="font-semibold">Steps</h3>
            <p className="text-sm text-[#66736b]">Reported at last upload</p>
          </div>
          <p className="ml-auto text-2xl font-semibold tabular-nums">{snapshot.steps.toLocaleString()}</p>
        </section>
      )}
    </section>
  );
}

function HeartCard({ readings, formatters }: { readings: HeartReading[]; formatters: ReturnType<typeof wellnessFormatters> }) {
  const { dateTime, shortDate, clock } = formatters;
  const ordered = [...readings].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const latest = ordered.at(-1);
  const end = latest ? Date.parse(latest.at) : 0;
  const start = end - 24 * hour;
  const buckets: ({ low: number; high: number } | undefined)[] = Array.from({ length: 24 });
  let low = Infinity;
  let high = -Infinity;

  for (const reading of ordered) {
    const time = Date.parse(reading.at);
    if (time < start) continue;
    const index = Math.min(23, Math.floor((time - start) / hour));
    const bucket = buckets[index];
    buckets[index] = bucket
      ? { low: Math.min(bucket.low, reading.bpm), high: Math.max(bucket.high, reading.bpm) }
      : { low: reading.bpm, high: reading.bpm };
    low = Math.min(low, reading.bpm);
    high = Math.max(high, reading.bpm);
  }

  const gridStep = Math.max(10, Math.ceil((high - low) / 30) * 10);
  const floor = Math.max(0, Math.floor((low - gridStep / 2) / gridStep) * gridStep);
  const ceiling = floor + gridStep * Math.max(2, Math.ceil((high + gridStep / 2 - floor) / gridStep));
  const midpoint = Math.round((floor + ceiling) / 2);
  const height = ceiling - floor;
  const heartLabel = latest ? `Hourly ranges, from ${low} to ${high} beats per minute. A gap means no readings.` : "";

  return (
    <section aria-labelledby="heart-title" className="min-w-0 rounded-2xl border border-[#dbe4dc] bg-white p-5 shadow-sm sm:p-6">
      <h3 id="heart-title" className="flex items-center gap-3 text-lg font-semibold">
        <span className="rounded-xl bg-[#f8eae8] p-2.5 text-[#a94651]"><HeartPulse aria-hidden="true" size={20} /></span>
        Heart rate
      </h3>
      {latest ? (
        <>
          <div className="my-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-4xl font-semibold tracking-tight text-[#8f3543] tabular-nums">{latest.bpm} <span className="text-base font-medium">bpm</span></p>
              <p className="mt-1 text-sm text-[#66736b]">Latest · <time dateTime={latest.at}>{dateTime.format(new Date(latest.at))}</time></p>
            </div>
            <div className="text-sm text-[#66736b]"><span className="font-semibold text-[#443034]">{low}–{high} bpm</span><br />24-hour range</div>
          </div>
          <figure className="rounded-xl bg-[#fdf6f5] p-3 sm:p-4">
            <div role="img" aria-label={heartLabel} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
              <div className="flex flex-col justify-between text-right text-xs text-[#795962]"><span>{ceiling}</span><span>{midpoint}</span><span>{floor}</span></div>
              <div className="relative grid h-40 grid-cols-[repeat(24,minmax(0,1fr))] border-y border-[#eed7d9]">
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#eed7d9]" />
                {buckets.map((bucket, index) => (
                  <div key={index} className="relative" aria-hidden="true">
                    {bucket && (
                      <span
                        title={`${clock.format(start + index * hour)} · ${bucket.low}–${bucket.high} bpm`}
                        className="absolute inset-x-[22%] min-h-1 rounded-full bg-[#bc5364]"
                        style={{ bottom: `${(bucket.low - floor) * 100 / height}%`, height: `${(bucket.high - bucket.low) * 100 / height}%` }}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
            <figcaption className="ml-10 mt-2 flex justify-between gap-2 text-xs text-[#795962]">
              <span>{shortDate.format(start)} · {clock.format(start)}</span><span>{clock.format(end)}</span>
            </figcaption>
          </figure>
        </>
      ) : <p className="my-6 rounded-xl bg-[#fdf6f5] px-4 py-7 text-sm text-[#795962]">No heart-rate readings yet.</p>}
    </section>
  );
}

function SleepCard({ sessions, formatters }: { sessions: SleepSession[]; formatters: ReturnType<typeof wellnessFormatters> }) {
  const { dateTime, shortDate, clock } = formatters;
  const [selected, setSelected] = useState<string | null>(null);
  const ordered = [...sessions].sort((a, b) => Date.parse(b.end) - Date.parse(a.end));
  const session = ordered.find((item) => item.start === selected) ?? ordered[0];
  const start = session ? Date.parse(session.start) : 0;
  const end = session ? Date.parse(session.end) : 0;
  const length = end - start;
  const lanes = (Object.keys(stages) as SleepStage[]).map((key) => {
    const intervals = (session?.stages ?? []).flatMap((segment) => {
      if (segment.stage !== key) return [];
      const from = Math.max(start, Date.parse(segment.start));
      const to = Math.min(end, Date.parse(segment.end));
      return from < to ? [{ from, to }] : [];
    });
    return { ...stages[key], intervals, duration: intervals.reduce((sum, interval) => sum + interval.to - interval.from, 0) };
  }).filter((lane) => lane.intervals.length > 0);
  const sleepLabel = lanes.map((lane) => `${lane.label}, ${duration(lane.duration)}`).join(". ");

  return (
    <section aria-labelledby="sleep-title" className="min-w-0 rounded-2xl border border-[#dbe4dc] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="sleep-title" className="flex items-center gap-3 text-lg font-semibold">
          <span className="rounded-xl bg-[#efe9fa] p-2.5 text-[#574483]"><Moon aria-hidden="true" size={20} /></span>
          Sleep
        </h3>
        {ordered.length > 1 && (
          <select aria-label="Sleep session" value={session?.start ?? ""} onChange={(event) => setSelected(event.target.value)} className="max-w-full rounded-lg border border-[#e5ddef] bg-[#faf7fd] px-2 py-1.5 text-sm text-[#574483]">
            {ordered.map((item) => <option key={item.start} value={item.start}>{shortDate.format(new Date(item.end))} · {clock.format(new Date(item.end))}</option>)}
          </select>
        )}
      </div>
      {session ? (
        <>
          <div className="my-5">
            <p className="text-4xl font-semibold tracking-tight text-[#4d3d76] tabular-nums">{duration(length)}</p>
            <p className="mt-1 text-sm text-[#66736b]">Session length · ended <time dateTime={session.end}>{dateTime.format(end)}</time></p>
          </div>
          {lanes.length ? (
            <figure className="rounded-xl bg-[#f8f5fc] p-3 sm:p-4">
              <div role="img" aria-label={`Sleep stage timeline. ${sleepLabel}`} className="grid gap-1">
                {lanes.map((lane) => (
                  <div key={lane.label} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-2 text-xs text-[#574967]">
                    <span className="font-medium">{lane.label}</span>
                    <div className="relative h-8 rounded-sm bg-[#eee8f6]">
                      {lane.intervals.map(({ from, to }, index) => (
                        <span
                          key={index}
                          aria-hidden="true"
                          title={`${lane.label} · ${clock.format(from)}–${clock.format(to)}`}
                          className="absolute inset-y-1 min-w-px rounded-sm"
                          style={{ left: `${(from - start) * 100 / length}%`, width: `${(to - from) * 100 / length}%`, backgroundColor: lane.color }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <figcaption className="ml-[3.75rem] mt-2 flex justify-between gap-2 text-xs text-[#574967]">
                <span>{clock.format(start)}</span><span>{clock.format(start + length / 2)}</span><span>{clock.format(end)}</span>
              </figcaption>
            </figure>
          ) : <p className="rounded-xl bg-[#f8f5fc] px-4 py-5 text-sm text-[#574967]">This session has no stage details.</p>}
        </>
      ) : <p className="my-6 rounded-xl bg-[#f8f5fc] px-4 py-7 text-sm text-[#574967]">No sleep sessions yet.</p>}
    </section>
  );
}

function duration(milliseconds: number) {
  const totalMinutes = Math.floor(milliseconds / 60_000);
  if (totalMinutes === 0) return "Less than 1 min";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}
