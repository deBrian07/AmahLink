"use client";

import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "./api";

function endCallSession(callId: string, endReason: string) {
  return apiFetch(`/api/calls/${callId}/end`, { method: "POST", body: JSON.stringify({ endReason }) });
}

export function CallPanel({ deviceId, onClose }: { deviceId: string; onClose: () => void }) {
  const [status, setStatus] = useState("Starting call...");
  const [ending, setEnding] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const callIdRef = useRef<string | null>(null);
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteVideo = useRef<HTMLVideoElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let statusTimer: number | undefined;
    let currentCallId: string | null = null;
    closingRef.current = false;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Video && remoteVideo.current) track.attach(remoteVideo.current);
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach());
    room.on(RoomEvent.Reconnecting, () => setStatus("Reconnecting..."));
    room.on(RoomEvent.Reconnected, () => setStatus("Connected"));
    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled && !closingRef.current) {
        closingRef.current = true;
        setStatus("Call ended");
        if (currentCallId) {
          void endCallSession(currentCallId, "browser disconnected").catch(() => {}).finally(onClose);
        } else {
          onClose();
        }
      }
    });

    async function start() {
      setStatus("Starting call...");
      const created = await apiFetch<{ call: { id: string } }>("/api/calls", {
        method: "POST",
        body: JSON.stringify({ deviceId })
      });
      if (cancelled) {
        await endCallSession(created.call.id, "dashboard closed while starting");
        return;
      }
      currentCallId = created.call.id;
      callIdRef.current = currentCallId;

      const join = await apiFetch<{ url: string; token: string }>(`/api/calls/${created.call.id}/token`, {
        method: "POST",
        body: "{}"
      });
      if (cancelled || closingRef.current) return;
      await room.connect(join.url, join.token);
      if (cancelled || closingRef.current) {
        await room.disconnect();
        return;
      }
      await room.localParticipant.enableCameraAndMicrophone();
      if (cancelled || closingRef.current) {
        await room.disconnect();
        return;
      }
      const camera = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
      if (camera && localVideo.current) camera.attach(localVideo.current);
      setStatus("Ringing tablet...");

      const pollStatus = async () => {
        if (cancelled || closingRef.current) return;
        try {
          const data = await apiFetch<{ call: { status: string } }>(`/api/calls/${created.call.id}`);
          if (cancelled || closingRef.current) return;
          if (data.call.status === "ACTIVE" && room.state === ConnectionState.Connected) setStatus("Connected");
          if (data.call.status === "ENDED" || data.call.status === "FAILED" || data.call.status === "MISSED") {
            closingRef.current = true;
            room.disconnect();
            onClose();
            return;
          }
        } catch {
          // The next poll can recover a temporary dashboard connection failure.
        } finally {
          if (!cancelled) statusTimer = window.setTimeout(pollStatus, 2_000);
        }
      };
      void pollStatus();
    }

    void Promise.resolve().then(() => {
      if (!cancelled) return start();
    }).catch((error) => {
      if (cancelled || closingRef.current) return;
      closingRef.current = true;
      setStatus(error instanceof Error ? error.message : "Call failed");
      if (currentCallId) {
        void endCallSession(currentCallId, "browser failed to join LiveKit").catch(() => {});
      }
      room.disconnect();
    });
    return () => {
      cancelled = true;
      closingRef.current = true;
      if (statusTimer) window.clearTimeout(statusTimer);
      room.localParticipant.trackPublications.forEach((publication) => publication.track?.detach());
      room.disconnect();
      roomRef.current = null;
    };
  }, [deviceId, onClose]);

  async function endCall() {
    if (ending) return;
    setEnding(true);
    try {
      if (callIdRef.current) await endCallSession(callIdRef.current, "dashboard ended");
    } catch {
      setStatus("Couldn't end the call. Try again.");
      setEnding(false);
      return;
    }
    closingRef.current = true;
    roomRef.current?.disconnect();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="call-title"
      onCancel={(event) => {
        event.preventDefault();
        void endCall();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-xl border border-[#dbe4dc] bg-white p-4 shadow-2xl backdrop:bg-black/55 sm:p-5"
    >
      <header className="flex items-center justify-between gap-4">
        <div>
          <h2 id="call-title" className="text-lg font-semibold">Call Grandma</h2>
          <p role="status" className="text-sm text-[#66736b]">{status}</p>
        </div>
        <button type="button" onClick={endCall} disabled={ending} className="flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-[#b42318] px-3 font-semibold text-white disabled:opacity-60">
          <PhoneOff size={17} aria-hidden="true" /> {ending ? "Ending…" : "End call"}
        </button>
      </header>
      <div className="relative mt-4 overflow-hidden rounded-lg bg-black">
        <video ref={remoteVideo} autoPlay playsInline className="aspect-video w-full object-contain" />
        <video ref={localVideo} autoPlay muted playsInline className="absolute right-2 bottom-2 aspect-video w-1/4 rounded-md border border-white/30 bg-black object-cover shadow-lg" />
      </div>
    </dialog>
  );
}
