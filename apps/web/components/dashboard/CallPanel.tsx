"use client";

import { PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "./api";

type Signal = { id: string; sequence: number; signalType: string; payloadJson: Record<string, unknown> };

export function CallPanel({ deviceId, active, onClose }: { deviceId: string | null; active: boolean; onClose: () => void }) {
  const [callId, setCallId] = useState<string | null>(null);
  const [status, setStatus] = useState("Ready");
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteVideo = useRef<HTMLVideoElement | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const lastSeq = useRef(0);

  useEffect(() => {
    if (!active || !deviceId) return;
    let cancelled = false;
    let pollTimer: number | undefined;
    async function start() {
      setStatus("Starting call...");
      const data = await apiFetch<{ call: { id: string }; rtcConfig: RTCConfiguration }>("/api/calls", {
        method: "POST",
        body: JSON.stringify({ deviceId })
      });
      if (cancelled) return;
      setCallId(data.call.id);
      lastSeq.current = 0;
      pendingIce.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (localVideo.current) localVideo.current.srcObject = stream;
      const peer = new RTCPeerConnection(data.rtcConfig);
      peerRef.current = peer;
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      peer.ontrack = (event) => {
        if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0];
      };
      peer.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(data.call.id, "ice", event.candidate.toJSON());
        }
      };
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendSignal(data.call.id, "offer", offer);
      setStatus("Ringing tablet...");
      const pollContinuously = async () => {
        if (cancelled) return;
        try {
          await poll(data.call.id);
        } catch (error) {
          if (!cancelled) setStatus(error instanceof Error ? `Reconnecting: ${error.message}` : "Reconnecting...");
        } finally {
          if (!cancelled) pollTimer = window.setTimeout(pollContinuously, 1000);
        }
      };
      void pollContinuously();
    }
    start().catch((error) => setStatus(error instanceof Error ? error.message : "Call failed"));
    return () => {
      cancelled = true;
      if (pollTimer) window.clearTimeout(pollTimer);
      peerRef.current?.getSenders().forEach((sender) => sender.track?.stop());
      peerRef.current?.close();
    };
  }, [active, deviceId]);

  async function sendSignal(id: string, signalType: string, payload: unknown) {
    await apiFetch(`/api/calls/${id}/signals`, {
      method: "POST",
      body: JSON.stringify({ sender: "dashboard", recipient: "tablet", signalType, payload })
    });
  }

  async function poll(id: string) {
    const data = await apiFetch<{ signals: Signal[] }>(`/api/calls/${id}/signals?recipient=dashboard&since=${lastSeq.current}`);
    for (const signal of data.signals) {
      lastSeq.current = Math.max(lastSeq.current, signal.sequence);
      if (signal.signalType === "answer") {
        await peerRef.current?.setRemoteDescription(signal.payloadJson as unknown as RTCSessionDescriptionInit);
        for (const candidate of pendingIce.current) await peerRef.current?.addIceCandidate(candidate);
        pendingIce.current = [];
        setStatus("Connected");
      }
      if (signal.signalType === "ice") {
        const candidate = signal.payloadJson as unknown as RTCIceCandidateInit;
        if (peerRef.current?.remoteDescription) await peerRef.current.addIceCandidate(candidate);
        else pendingIce.current.push(candidate);
      }
      if (signal.signalType === "end") {
        setStatus("Call ended");
        onClose();
      }
    }
  }

  async function endCall() {
    if (callId) {
      await apiFetch(`/api/calls/${callId}/end`, { method: "POST", body: JSON.stringify({ endReason: "dashboard ended" }) });
    }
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
