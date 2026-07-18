"use client";

import type { MediaType } from "@prisma/client";
import { Camera, Check, Mic, RotateCcw, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch, sha256Hex, uploadToStorage, withRetry } from "./api";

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
  const [recorderKind, setRecorderKind] = useState<"VIDEO" | "AUDIO" | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);
  const discardRecordingRef = useRef(false);
  const captureGenerationRef = useRef(0);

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
  }

  function closeRecorder() {
    captureGenerationRef.current += 1;
    discardRecordingRef.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    liveStream?.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;
    setLiveStream(null);
    setRecording(false);
    setPreparing(false);
    setRecorderKind(null);
    clearRecording();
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
      await uploadToStorage(presign.uploadUrl, presign.headers, file, () => setMessage("Storage connection interrupted. Retrying..."));
      setMessage("Verifying upload...");
      const sha256 = await sha256Hex(file);
      await withRetry(() => apiFetch("/api/uploads/complete", {
          method: "POST",
          body: JSON.stringify({ uploadId: presign.uploadId, title, sha256 })
        }), { onRetry: () => setMessage("Finishing upload. Retrying...") });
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
      setRecorderKind(null);
      onUploaded();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function prepareRecorder(kind: "VIDEO" | "AUDIO") {
    if (!title.trim()) {
      setMessage("Enter a title first.");
      return;
    }
    if (!("MediaRecorder" in window) || !navigator.mediaDevices?.getUserMedia) {
      setMessage("This browser cannot record directly. Use file upload instead.");
      return;
    }
    const generation = ++captureGenerationRef.current;
    let stream: MediaStream | null = null;
    try {
      clearRecording();
      setMediaType(kind);
      setRecorderKind(kind);
      setPreparing(true);
      setMessage("");
      const acquiredStream = await navigator.mediaDevices.getUserMedia({ video: kind === "VIDEO", audio: true });
      if (captureGenerationRef.current !== generation) {
        acquiredStream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = acquiredStream;
      setLiveStream(acquiredStream);
      setPreparing(false);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setLiveStream(null);
      setPreparing(false);
      setMessage(error instanceof Error ? error.message : "Camera or microphone access failed.");
    }
  }

  function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (!liveStream || !recorderKind) return;

    discardRecordingRef.current = false;
    chunksRef.current = [];
    const kind = recorderKind;
    const stream = liveStream;
    const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported(mimeByType[kind]) ? mimeByType[kind] : undefined });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setLiveStream(null);
      setRecording(false);
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        return;
      }
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeByType[kind] });
      setRecordedBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
      setMessage("Preview your recording, then save it.");
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
    setMessage("Recording...");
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
        <button type="button" disabled={busy} onClick={() => void prepareRecorder("VIDEO")} className="flex items-center gap-2 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white disabled:opacity-50">
          <Camera size={18} /> Record video
        </button>
        <button type="button" disabled={busy} onClick={() => void prepareRecorder("AUDIO")} className="flex items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold disabled:opacity-50">
          <Mic size={18} /> Record audio
        </button>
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
      {message ? <p className="mt-3 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
      {recorderKind ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4" role="dialog" aria-modal="true" aria-label={`Record ${recorderKind === "VIDEO" ? "video" : "audio"}`}>
          <div className="w-full max-w-2xl rounded-lg bg-white p-4 shadow-xl sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">{recorderKind === "VIDEO" ? "Record video" : "Record audio"}</h3>
              <button type="button" onClick={closeRecorder} disabled={busy} className="grid h-10 w-10 place-items-center rounded-md border border-[#dbe4dc] disabled:opacity-40" title="Close recorder" aria-label="Close recorder">
                <X size={20} />
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-md bg-[#101512]">
              {previewUrl ? (
                recorderKind === "VIDEO"
                  ? <video className="aspect-video max-h-[55vh] w-full bg-black object-contain" controls playsInline src={previewUrl} />
                  : <div className="grid min-h-52 place-items-center bg-[#f3f7f3] p-6"><audio className="w-full" controls src={previewUrl} /></div>
              ) : recorderKind === "VIDEO" ? (
                <video ref={livePreviewRef} className="aspect-video max-h-[55vh] w-full bg-black object-contain" autoPlay muted playsInline />
              ) : (
                <AudioWave active={recording} />
              )}
            </div>

            {!previewUrl ? (
              <div className="mt-5 grid justify-items-center gap-2">
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={preparing || !liveStream}
                  className="grid h-20 w-20 place-items-center rounded-full border-4 border-[#f7c5c1] bg-[#c83227] shadow-sm disabled:opacity-40"
                  title={recording ? "Stop recording" : "Start recording"}
                  aria-label={recording ? "Stop recording" : "Start recording"}
                >
                  <span className={recording ? "h-7 w-7 rounded-sm bg-white" : "h-10 w-10 rounded-full bg-white"} />
                </button>
                <p className="text-sm font-semibold">{preparing ? "Preparing..." : recording ? "Recording - press to stop" : "Press to record"}</p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" disabled={busy || !recordedBlob} onClick={() => {
                  if (!recordedBlob) return;
                  const mimeType = recordedBlob.type || mimeByType[mediaType];
                  void upload(recordedBlob, `${title || "recording"}.${recordingExtension(mimeType, mediaType)}`, mimeType);
                }} className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-[#256a5b] px-4 font-semibold text-white disabled:opacity-50">
                  <Check size={18} /> {busy ? "Saving..." : "Save"}
                </button>
                <button type="button" disabled={busy} onClick={() => void prepareRecorder(recorderKind)} className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-[#cfd9d1] bg-white px-4 font-semibold disabled:opacity-40">
                  <RotateCcw size={18} /> Re-record
                </button>
              </div>
            )}
            {message ? <p role="status" className="mt-3 text-center text-sm text-[#66736b]">{message}</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function AudioWave({ active }: { active: boolean }) {
  return (
    <div className="flex min-h-52 items-center justify-center gap-2 px-6" aria-hidden="true">
      {Array.from({ length: 15 }, (_, index) => (
        <span
          key={index}
          className={`audio-wave-bar w-2 rounded-full bg-white ${active ? "is-active" : ""}`}
          style={{ height: `${22 + ((index * 17) % 58)}px`, animationDelay: `${index * -70}ms` }}
        />
      ))}
    </div>
  );
}
