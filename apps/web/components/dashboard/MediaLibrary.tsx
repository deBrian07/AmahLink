"use client";

import type { DeviceMediaState, MediaAsset, MediaVersion } from "@prisma/client";
import { ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatBytes } from "@/lib/device-status";
import { apiFetch, sha256Hex, uploadToStorage, withRetry } from "./api";

type MediaItem = MediaAsset & {
  activeVersion: MediaVersion | null;
  versions: MediaVersion[];
  schedules: Array<{ id: string }>;
};
export function MediaLibrary({ media, states, onChanged }: { media: MediaItem[]; states: DeviceMediaState[]; onChanged: () => void }) {
  const groups = [
    { id: "VIDEO", label: "Videos", items: media.filter((item) => item.type === "VIDEO") },
    { id: "AUDIO", label: "Audio", items: media.filter((item) => item.type === "AUDIO") },
    { id: "MUSIC", label: "Music", items: media.filter((item) => item.type === "MUSIC") },
    { id: "IMAGE", label: "Photos", items: media.filter((item) => item.type === "IMAGE") }
  ] as const;
  const [activeGroup, setActiveGroup] = useState<(typeof groups)[number]["id"]>(groups.find((group) => group.items.length > 0)?.id ?? "VIDEO");
  const selected = groups.find((group) => group.id === activeGroup) ?? groups[0];
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Media library</h2>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Media types">
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={activeGroup === group.id}
            onClick={() => setActiveGroup(group.id)}
            className={`min-h-11 rounded-md border px-3 text-sm font-semibold ${activeGroup === group.id ? "border-[#256a5b] bg-[#e8f4ef] text-[#16493f]" : "border-[#cfd9d1] bg-white"}`}
          >
            {group.label} <span className="text-xs opacity-70">{group.items.length}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-2">
        {selected.items.length === 0 ? <p className="rounded-md bg-[#f8faf8] px-4 py-5 text-center text-sm text-[#66736b]">No {selected.label.toLowerCase()} yet.</p> : null}
        {selected.items.map((item) => (
          <LibraryItem key={item.id} item={item} state={states.find((state) => state.mediaVersionId === item.activeVersionId)} onChanged={onChanged} />
        ))}
      </div>
    </section>
  );
}

function LibraryItem({ item, state, onChanged }: { item: MediaItem; state?: DeviceMediaState; onChanged: () => void }) {
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false);
  async function preview() {
    const data = await apiFetch<{ previewUrl: string }>(`/api/media/${item.id}/preview-url`);
    window.open(data.previewUrl, "_blank", "noopener,noreferrer");
  }
  async function replace(file: File) {
    setMessage("Uploading replacement...");
    const presign = await apiFetch<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>(`/api/media/${item.id}/replace`, {
      method: "POST",
      body: JSON.stringify({ title: item.title, fileName: file.name, mimeType: file.type, sizeBytes: file.size })
    });
    await uploadToStorage(presign.uploadUrl, presign.headers, file, () => setMessage("Storage connection interrupted. Retrying..."));
    const sha256 = await sha256Hex(file);
    await withRetry(() => apiFetch("/api/uploads/complete", {
        method: "POST",
        body: JSON.stringify({ uploadId: presign.uploadId, sha256 })
      }), { onRetry: () => setMessage("Finishing replacement. Retrying...") });
    setMessage("Replacement saved. Tablet will download it on next sync.");
    onChanged();
  }
  async function remove() {
    const scheduleNote = item.schedules.length > 0 ? ` This will also remove ${item.schedules.length} schedule${item.schedules.length === 1 ? "" : "s"}.` : "";
    if (!confirm(`Delete “${item.title}”?${scheduleNote}`)) return;
    setDeleting(true);
    setMessage("");
    try {
      await apiFetch(`/api/media/${item.id}`, { method: "DELETE" });
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Delete failed");
      setDeleting(false);
    }
  }
  const isLocal = item.activeVersion?.deliveryMethod === "LOCAL_USB";
  return (
    <article className="rounded-md border border-[#e4ebe5] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold">{item.title}</h4>
          <p className="mt-1 text-sm text-[#66736b]">
            {isLocal ? "Stored on tablet" : item.activeVersion ? formatBytes(item.activeVersion.sizeBytes) : "No file"}
            {item.schedules.length > 0 ? ` · ${item.schedules.length} scheduled` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isLocal ? (
            <>
              <button type="button" onClick={preview} disabled={!item.activeVersion} className="rounded-md border border-[#cfd9d1] p-2 disabled:opacity-40" title="Preview" aria-label={`Preview ${item.title}`}>
                <ExternalLink size={18} />
              </button>
              <label className="cursor-pointer rounded-md border border-[#cfd9d1] p-2" title="Replace">
                <RefreshCw size={18} />
                <input hidden type="file" onChange={(event) => event.target.files?.[0] && replace(event.target.files[0]).catch((error) => setMessage(error.message))} />
              </label>
            </>
          ) : null}
          <button type="button" onClick={remove} disabled={deleting} className="flex min-h-10 items-center gap-2 rounded-md border border-red-200 px-3 text-sm font-semibold text-[#b42318] disabled:opacity-40">
            <Trash2 size={17} /> {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
      {state?.status === "FAILED" ? <p className="mt-2 text-xs font-medium text-[#b42318]">Tablet download failed</p> : null}
      {message ? <p className="mt-2 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </article>
  );
}
