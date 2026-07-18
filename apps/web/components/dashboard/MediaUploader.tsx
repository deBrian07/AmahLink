"use client";

import type { MediaType } from "@prisma/client";
import { Camera, Check, FolderOpen, Mic, RotateCcw, Upload, X } from "lucide-react";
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

  async function storeUpload(file: Blob, fileName: string, mimeType: string, uploadType: MediaType, uploadTitle: string) {
    const presign = await apiFetch<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>("/api/uploads/presign", {
      method: "POST",
      body: JSON.stringify({ title: uploadTitle, mediaType: uploadType, fileName, mimeType, sizeBytes: file.size })
    });
    await uploadToStorage(presign.uploadUrl, presign.headers, file, () => setMessage("Storage connection interrupted. Retrying..."));
    const sha256 = await sha256Hex(file);
    const completed = await withRetry(() => apiFetch<{ mediaAsset: { id: string } }>("/api/uploads/complete", {
      method: "POST",
      body: JSON.stringify({ uploadId: presign.uploadId, title: uploadTitle, sha256 })
    }), { onRetry: () => setMessage("Finishing upload. Retrying...") });
    return { mediaAssetId: completed.mediaAsset.id, uploadId: presign.uploadId };
  }

  async function requestTabletSync(idempotencyKey: string) {
    if (!deviceId) return;
    try {
      await apiFetch(`/api/devices/${deviceId}/commands`, {
        method: "POST",
        headers: { "idempotency-key": idempotencyKey },
        body: JSON.stringify({ type: "SYNC_NOW", payload: {} })
      });
    } catch {
      // The tablet also polls automatically, so a missed immediate command is recoverable.
    }
  }

  async function uploadRecording(file: Blob, fileName: string, mimeType: string, uploadType: MediaType) {
    if (!title.trim()) {
      setMessage("Enter a title first.");
      return;
    }
    setBusy(true);
    setMessage("Preparing upload...");
    try {
      setMessage("Uploading directly to storage...");
      const uploaded = await storeUpload(file, fileName, mimeType, uploadType, title.trim());
      await requestTabletSync(`upload-sync-${uploaded.uploadId}`);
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

  async function uploadMusicFiles(selectedFiles: File[], folderTitle?: string) {
    const files = selectedFiles
      .filter(isSupportedMusicFile)
      .sort((left, right) => musicPath(left).localeCompare(musicPath(right), undefined, { numeric: true, sensitivity: "base" }));
    if (files.length === 0) {
      setMessage("Choose MP3, M4A, AAC, WAV, or WebM audio files.");
      return;
    }
    setBusy(true);
    try {
      const mediaAssetIds: string[] = [];
      let lastUploadId = "";
      for (const [index, file] of files.entries()) {
        setMessage(`Uploading ${index + 1} of ${files.length}: ${file.name}`);
        const uploaded = await storeUpload(file, file.name, musicMimeType(file), "MUSIC", musicTitle(file));
        mediaAssetIds.push(uploaded.mediaAssetId);
        lastUploadId = uploaded.uploadId;
      }
      if (folderTitle) {
        setMessage("Creating playlist...");
        await apiFetch("/api/playlists/import", {
          method: "POST",
          body: JSON.stringify({ title: folderTitle, mediaAssetIds })
        });
      }
      await requestTabletSync(`music-upload-sync-${lastUploadId}`);
      setMessage(folderTitle ? `${folderTitle} uploaded as a ${files.length}-song playlist.` : `${files[0].name} uploaded.`);
      onUploaded();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Music upload failed");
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
      <label className="mt-4 grid gap-1 text-sm font-semibold text-[#4e5d54]">
        Recording title
        <input className="w-full rounded-md border border-[#cfd9d1] px-3 py-3 font-normal text-[#1c241f]" placeholder="For example Goodnight Message" value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => void prepareRecorder("VIDEO")} className="flex items-center gap-2 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white disabled:opacity-50">
          <Camera size={18} /> Record video
        </button>
        <button type="button" disabled={busy} onClick={() => void prepareRecorder("AUDIO")} className="flex items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold disabled:opacity-50">
          <Mic size={18} /> Record audio
        </button>
        <label className={`flex items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold ${busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
          <Upload size={18} /> Upload song
          <input
            hidden
            type="file"
            disabled={busy}
            accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/webm,audio/x-m4a,.mp3,.m4a,.aac,.wav,.webm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadMusicFiles([file]);
              event.currentTarget.value = "";
            }}
          />
        </label>
        <label className={`flex items-center gap-2 rounded-md border border-[#cfd9d1] px-4 py-3 font-semibold ${busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
          <FolderOpen size={18} /> Upload folder
          <input
            hidden
            type="file"
            multiple
            disabled={busy}
            accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/webm,audio/x-m4a,.mp3,.m4a,.aac,.wav,.webm"
            ref={(input) => {
              input?.setAttribute("webkitdirectory", "");
              input?.setAttribute("directory", "");
            }}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              const folderTitle = files[0]?.webkitRelativePath.split("/")[0] || "Music folder";
              if (files.length > 0) void uploadMusicFiles(files, folderTitle);
              event.currentTarget.value = "";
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
                  if (!recordedBlob || !recorderKind) return;
                  const mimeType = recordedBlob.type || mimeByType[recorderKind];
                  void uploadRecording(recordedBlob, `${title || "recording"}.${recordingExtension(mimeType, recorderKind)}`, mimeType, recorderKind);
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

function musicMimeType(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const canonical = ({
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    wav: "audio/wav",
    webm: "audio/webm"
  } as Record<string, string>)[extension ?? ""];
  return (canonical ?? file.type) || "application/octet-stream";
}

function musicPath(file: File) {
  return file.webkitRelativePath || file.name;
}

function musicTitle(file: File) {
  return file.name.replace(/\.[^.]+$/, "").trim() || "Untitled song";
}

function isSupportedMusicFile(file: File) {
  return /\.(mp3|m4a|aac|wav|webm)$/i.test(file.name);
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
