import { describe, expect, it } from "vitest";
import { buildPlaybackFolders, type PlayableMedia, type PlayablePlaylist } from "../lib/playback-folders";

const media: PlayableMedia[] = [
  { id: "video-1", title: "Goodnight", type: "VIDEO", activeVersionId: "version-1" },
  { id: "audio-1", title: "Hello Amah", type: "AUDIO", activeVersionId: "version-2" },
  { id: "song-1", title: "Song one", type: "MUSIC", activeVersionId: "version-3" },
  { id: "song-2", title: "Song two", type: "MUSIC", activeVersionId: "version-4" },
  { id: "photo-1", title: "Family photo", type: "IMAGE", activeVersionId: "version-5" },
  { id: "missing", title: "Still uploading", type: "AUDIO", activeVersionId: null }
];

const playlists: PlayablePlaylist[] = [{
  id: "opera",
  title: "Opera",
  shuffle: false,
  items: [
    { id: "item-1", mediaAsset: media[2]! },
    { id: "item-2", mediaAsset: media[3]! }
  ]
}];

describe("buildPlaybackFolders", () => {
  it("shows folders before their files and keeps whole-folder playback", () => {
    const folders = buildPlaybackFolders(media, playlists);

    expect(folders[0]).toMatchObject({ id: "playlist:opera", label: "Opera" });
    expect(folders[0]?.files).toEqual([
      { value: "playlist:opera", label: "Play entire folder (2)" },
      { value: "media:song-1", label: "Song one" },
      { value: "media:song-2", label: "Song two" }
    ]);
  });

  it("does not duplicate playlist tracks or show photos and incomplete uploads", () => {
    const folders = buildPlaybackFolders(media, playlists);
    const values = folders.flatMap((folder) => folder.files.map((file) => file.value));

    expect(folders.map((folder) => folder.label)).toEqual(["Opera", "Videos", "Audio messages"]);
    expect(values.filter((value) => value === "media:song-1")).toHaveLength(1);
    expect(values).not.toContain("media:photo-1");
    expect(values).not.toContain("media:missing");
  });
});
