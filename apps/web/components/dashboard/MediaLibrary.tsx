"use client";

import type { DeviceMediaState, MediaAsset, MediaVersion, Playlist } from "@prisma/client";
import { ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatBytes } from "@/lib/device-status";
import { apiFetch, sha256Hex } from "./api";

type MediaItem = MediaAsset & {
  activeVersion: MediaVersion | null;
  versions: MediaVersion[];
  schedules: Array<{ id: string }>;
};
type PlaylistItem = Playlist & { items: Array<{ id: string; mediaAsset: MediaAsset & { activeVersion: MediaVersion | null } }> };

export function MediaLibrary({ media, playlists, states, onChanged }: { media: MediaItem[]; playlists: PlaylistItem[]; states: DeviceMediaState[]; onChanged: () => void }) {
  const visibleMedia = media.filter((item) => item.activeVersion?.deliveryMethod !== "LOCAL_USB");
  const groups = {
    Videos: visibleMedia.filter((item) => item.type === "VIDEO"),
    "Audio messages": visibleMedia.filter((item) => item.type === "AUDIO"),
    Music: visibleMedia.filter((item) => item.type === "MUSIC"),
    Photos: visibleMedia.filter((item) => item.type === "IMAGE")
  };
  return (
    <section className="rounded-lg border border-[#dbe4dc] bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Media library</h2>
      <div className="mt-4 grid gap-5">
        {playlists.length > 0 ? (
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[#66736b]">Playlists</h3>
            <div className="mt-2 grid gap-2">
              {playlists.map((playlist) => (
                <div key={playlist.id} className="flex items-center justify-between gap-3 rounded-md border border-[#e4ebe5] px-4 py-3">
                  <p className="font-semibold">{playlist.title}</p>
                  <p className="shrink-0 text-sm text-[#66736b]">{playlist.items.length} tracks</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {Object.entries(groups).map(([label, items]) => (
          <div key={label}>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[#66736b]">{label}</h3>
            <div className="mt-2 grid gap-3">
              {items.length === 0 ? <p className="text-sm text-[#66736b]">No items yet.</p> : null}
              {items.map((item) => (
                <LibraryItem key={item.id} item={item} state={states.find((state) => state.mediaVersionId === item.activeVersionId)} onChanged={onChanged} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LibraryItem({ item, state, onChanged }: { item: MediaItem; state?: DeviceMediaState; onChanged: () => void }) {
  const [message, setMessage] = useState("");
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
    const put = await fetch(presign.uploadUrl, { method: "PUT", headers: presign.headers, body: file });
    if (!put.ok) throw new Error(`Storage upload failed: ${put.status}`);
    await apiFetch("/api/uploads/complete", {
      method: "POST",
      body: JSON.stringify({ uploadId: presign.uploadId, sha256: await sha256Hex(file) })
    });
    setMessage("Replacement saved. Tablet will download it on next sync.");
    onChanged();
  }
  async function remove() {
    if (!confirm(`Delete ${item.title}?`)) return;
    await apiFetch(`/api/media/${item.id}`, { method: "DELETE" });
    onChanged();
  }
  return (
    <article className="rounded-md border border-[#e4ebe5] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold">{item.title}</h4>
          <p className="mt-1 text-sm text-[#66736b]">
            {item.type} · Version {item.activeVersion?.versionNumber ?? "none"} · {item.activeVersion ? formatBytes(item.activeVersion.sizeBytes) : "No file"} · {item.schedules.length} schedules
          </p>
          <p className="mt-1 text-sm font-medium">{state?.status === "READY" ? "Tablet: Downloaded and verified" : state ? `Tablet: ${state.status}` : "Tablet: Not downloaded yet"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={preview} disabled={!item.activeVersion || item.activeVersion.deliveryMethod === "LOCAL_USB"} className="rounded-md border border-[#cfd9d1] p-2 disabled:opacity-40" title={item.activeVersion?.deliveryMethod === "LOCAL_USB" ? "Stored only on tablet" : "Preview"}>
            <ExternalLink size={18} />
          </button>
          <label className="cursor-pointer rounded-md border border-[#cfd9d1] p-2" title="Replace">
            <RefreshCw size={18} />
            <input hidden type="file" onChange={(event) => event.target.files?.[0] && replace(event.target.files[0]).catch((error) => setMessage(error.message))} />
          </label>
          <button type="button" onClick={remove} className="rounded-md border border-[#cfd9d1] p-2 text-[#b42318]" title="Delete">
            <Trash2 size={18} />
          </button>
        </div>
      </div>
      {item.versions.length > 1 ? <p className="mt-2 text-xs text-[#66736b]">Previous: Version {item.versions[1]?.versionNumber}</p> : null}
      {message ? <p className="mt-2 rounded-md bg-[#f3f7f3] px-3 py-2 text-sm">{message}</p> : null}
    </article>
  );
}
