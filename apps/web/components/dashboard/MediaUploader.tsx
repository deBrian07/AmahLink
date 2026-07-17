"use client";

import type { MediaType } from "@prisma/client";
import { Camera, Check, Mic, RotateCcw, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch, sha256Hex } from "./api";

const mimeByType: Record<MediaType, string> = {
  VIDEO: "video/webm",
  AUDIO: "audio/webm",
  MUSIC: "audio/webm",
  IMAGE: "image/png"
};

function recordingExtension(mimeType: string, mediaType: MediaType) {
  if (mimeType.includes("mp4")) return mediaType === "VIDEO" ? "mp4" : "m4a";
  return "webm";
}

export function MediaUploader({ deviceId, onUploaded }: { deviceId: string | null; onUploaded: () => void }) {
  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("VIDEO");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [recording, setRecording] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (livePreviewRef.current) livePreviewRef.current.srcObject = liveStream;
  }, [liveStream]);

  useEffect(() => () => {
    liveStream?.getTracks().forEach((track) => track.stop());
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [liveStream, previewUrl]);

  function clearRecording() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedBlob(null);
    setMessage("");
  }

  async function upload(file: Blob, fileName: string, mimeType: string) {
    if (!title.trim()) {
      setMessage("Enter a title first.");
      return;
    }
    setBusy(true);
    setMessage("Preparing upload...");
    try {
      const presign = await apiFetch<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>("/api/uploads/presign", {
        method: "POST",
        body: JSON.stringify({ title, mediaType, fileName, mimeType, sizeBytes: file.size })
      });
      setMessage("Uploading directly to storage...");
      const put = await fetch(presign.uploadUrl, { method: "PUT", headers: presign.headers, body: file });
      if (!put.ok) throw new Error(`Storage upload failed: ${put.status}`);
      setMessage("Verifying upload...");
      await apiFetch("/api/uploads/complete", {
        method: "POST",
        body: JSON.stringify({ uploadId: presign.uploadId, title, sha256: await sha256Hex(file) })
      });
      if (deviceId) {
        try {
          await apiFetch(`/api/devices/${deviceId}/commands`, {
            method: "POST",
            headers: { "idempotency-key": `upload-sync-${presign.uploadId}` },
            body: JSON.stringify({ type: "SYNC_NOW", payload: {} })
          });
        } catch {
          // The tablet also polls automatically, so a missed immediate command is recoverable.
        }
      }
      setMessage("Saved. Tablet sync requested.");
      setTitle("");
      setRecordedBlob(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onUploaded();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function startRecording(kind: "VIDEO" | "AUDIO") {
    if (!("MediaRecorder" in window) || !navigator.mediaDevices?.getUserMedia) {
      setMessage("This browser cannot record directly. Use file upload instead.");
      return;
    }
    let stream: MediaStream | null = null;
    try {
      clearRecording();
      setMediaType(kind);
      const acquiredStream = await navigator.mediaDevices.getUserMedia({ video: kind === "VIDEO", audio: true });
      stream = acquiredStream;
      setLiveStream(acquiredStream);
      chunksRef.current = [];
      const recorder = new MediaRecorder(acquiredStream, { mimeType: MediaRecorder.isTypeSupported(mimeByType[kind]) ? mimeByType[kind] : undefined });
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        acquiredStream.getTracks().forEach((track) => track.stop());
        setLiveStream(null);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeByType[kind] });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        setRecording(false);
        setMessage("Preview your recording, then save it.");
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setMessage("Recording now...");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setLiveStream(null);
      setMessage(error instanceof Error ? error.message : "Camera or microphone access failed.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Record or upload</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input className="rounded-md border border-[#cfd9d1] px-3 py-3" placeholder="Title, for example Goodnight Message" value={title} onChange={(event) => setTitle(event.target.value)} />
        <select disabled={busy || recording} className="rounded-md border border-[#cfd9d1] px-3 py-3 disabled:opacity-50" value={mediaType} onChange={(event) => setMediaType(event.target.value as MediaType)}>
          <option value="VIDEO">Video</option>
          <option value="AUDIO">Audio message</option>
          <option value="MUSIC">Music</option>
          <option value="IMAGE">Photo</option>
        </select>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy || recording} onClick={() => startRecording("VIDEO")} className="flex items-center gap-2 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white disabled:opacity-50">
          <Camera size={18} /> Record video
        </button>
        <button type="button" disabled={busy || recording} onClick={() => startRecording("AUDIO")} className="flex items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold disabled:opacity-50">
          <Mic size={18} /> Record audio
        </button>
        {recording ? (
          <button type="button" onClick={stopRecording} className="flex items-center gap-2 rounded-md bg-[#b42318] px-4 py-3 font-semibold text-white">
            <X size={18} /> Stop
          </button>
        ) : null}
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold">
          <Upload size={18} /> Upload file
          <input
            hidden
            type="file"
            accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/webm,image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file, file.name, file.type || "application/octet-stream");
            }}
          />
        </label>
      </div>
      {recording && mediaType === "VIDEO" ? (
        <div className="mt-4 overflow-hidden rounded-md bg-black">
          <video ref={livePreviewRef} className="max-h-80 w-full object-contain" autoPlay muted playsInline />
        </div>
      ) : null}
      {previewUrl ? (
        <div className="mt-4 rounded-md border border-[#dbe4dc] bg-[#f8faf8] p-3">
          <p className="mb-3 text-sm font-semibold">Preview recording</p>
          {mediaType === "VIDEO" ? <video className="max-h-80 w-full rounded-md bg-black" controls playsInline src={previewUrl} /> : <audio className="w-full" controls src={previewUrl} />}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || !recordedBlob} onClick={() => {
              if (!recordedBlob) return;
              const mimeType = recordedBlob.type || mimeByType[mediaType];
              void upload(recordedBlob, `${title || "recording"}.${recordingExtension(mimeType, mediaType)}`, mimeType);
            }} className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#256a5b] px-4 font-semibold text-white disabled:opacity-50">
              <Check size={18} /> Save
            </button>
            <button type="button" onClick={() => { clearRecording(); void startRecording(mediaType === "VIDEO" ? "VIDEO" : "AUDIO"); }} className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-[#cfd9d1] bg-white px-4 font-semibold">
              <RotateCcw size={18} /> Re-record
            </button>
          </div>
        </div>
      ) : null}
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}
