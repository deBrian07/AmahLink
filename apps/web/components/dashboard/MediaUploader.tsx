"use client";

import type { MediaType } from "@prisma/client";
import { Camera, Mic, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { apiFetch, sha256Hex } from "./api";

const mimeByType: Record<MediaType, string> = {
  VIDEO: "video/webm",
  AUDIO: "audio/webm",
  MUSIC: "audio/webm",
  IMAGE: "image/png"
};

export function MediaUploader({ onUploaded }: { onUploaded: () => void }) {
  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("VIDEO");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [recording, setRecording] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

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
      setMessage("Saved.");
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
    setMediaType(kind);
    const stream = await navigator.mediaDevices.getUserMedia({ video: kind === "VIDEO", audio: true });
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported(mimeByType[kind]) ? mimeByType[kind] : undefined });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeByType[kind] });
      setRecordedBlob(blob);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setRecording(false);
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
    setMessage("Recording...");
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Record or upload</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input className="rounded-md border border-[#cfd9d1] px-3 py-3" placeholder="Title, for example Goodnight Message" value={title} onChange={(event) => setTitle(event.target.value)} />
        <select className="rounded-md border border-[#cfd9d1] px-3 py-3" value={mediaType} onChange={(event) => setMediaType(event.target.value as MediaType)}>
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
      {previewUrl ? (
        <div className="mt-4 rounded-md bg-black p-2">
          {mediaType === "VIDEO" ? <video className="max-h-72 w-full" controls src={previewUrl} /> : <audio className="w-full" controls src={previewUrl} />}
          <div className="mt-3 flex gap-3">
            <button type="button" disabled={busy || !recordedBlob} onClick={() => recordedBlob && upload(recordedBlob, `${title || "recording"}.${mediaType === "VIDEO" ? "webm" : "webm"}`, recordedBlob.type || mimeByType[mediaType])} className="rounded-md bg-white px-4 py-2 font-semibold text-black">
              Save recording
            </button>
            <button type="button" onClick={() => { setRecordedBlob(null); setPreviewUrl(null); }} className="rounded-md border border-white/50 px-4 py-2 font-semibold text-white">
              Re-record
            </button>
          </div>
        </div>
      ) : null}
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </section>
  );
}
