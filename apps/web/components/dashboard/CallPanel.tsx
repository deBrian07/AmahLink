"use client";

import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "./api";

export function CallPanel({ deviceId, active, onClose }: { deviceId: string | null; active: boolean; onClose: () => void }) {
  const [callId, setCallId] = useState<string | null>(null);
  const [status, setStatus] = useState("Ready");
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteVideo = useRef<HTMLVideoElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    if (!active || !deviceId) return;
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
          void apiFetch(`/api/calls/${currentCallId}/end`, {
            method: "POST",
            body: JSON.stringify({ endReason: "browser disconnected" })
          }).finally(onClose);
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
      if (cancelled) return;
      currentCallId = created.call.id;
      setCallId(created.call.id);

      const join = await apiFetch<{ url: string; token: string }>(`/api/calls/${created.call.id}/token`, {
        method: "POST",
        body: "{}"
      });
      if (cancelled) return;
      await room.connect(join.url, join.token);
      await room.localParticipant.enableCameraAndMicrophone();
      const camera = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
      if (camera && localVideo.current) camera.attach(localVideo.current);
      setStatus("Ringing tablet...");

      const pollStatus = async () => {
        if (cancelled) return;
        try {
          const data = await apiFetch<{ call: { status: string } }>(`/api/calls/${created.call.id}`);
          if (data.call.status === "ACTIVE" && room.state === ConnectionState.Connected) setStatus("Connected");
          if (data.call.status === "ENDED" || data.call.status === "FAILED" || data.call.status === "MISSED") {
            closingRef.current = true;
            room.disconnect();
            onClose();
            return;
          }
        } finally {
          if (!cancelled) statusTimer = window.setTimeout(pollStatus, 2_000);
        }
      };
      void pollStatus();
    }

    start().catch((error) => {
      setStatus(error instanceof Error ? error.message : "Call failed");
      if (currentCallId) {
        void apiFetch(`/api/calls/${currentCallId}/end`, {
          method: "POST",
          body: JSON.stringify({ endReason: "browser failed to join LiveKit" })
        });
      }
      closingRef.current = true;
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
  }, [active, deviceId, onClose]);

  async function endCall() {
    closingRef.current = true;
    if (callId) {
      await apiFetch(`/api/calls/${callId}/end`, { method: "POST", body: JSON.stringify({ endReason: "dashboard ended" }) });
    }
    roomRef.current?.disconnect();
    onClose();
  }

  if (!active) return null;
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Call Grandma</h2>
          <p className="text-sm text-[#66736b]">{status}</p>
        </div>
        <button type="button" onClick={endCall} className="flex items-center gap-2 rounded-md bg-[#b42318] px-4 py-3 font-semibold text-white">
          <PhoneOff size={18} /> End
        </button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <video ref={remoteVideo} autoPlay playsInline className="aspect-video w-full rounded-md bg-black object-cover" />
        <video ref={localVideo} autoPlay muted playsInline className="aspect-video w-full rounded-md bg-black object-cover" />
      </div>
    </section>
  );
}
