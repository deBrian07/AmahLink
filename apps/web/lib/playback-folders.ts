export type PlayableMedia = {
  id: string;
  title: string;
  type: "VIDEO" | "AUDIO" | "MUSIC" | "IMAGE";
  activeVersionId: string | null;
};

export type PlayablePlaylist = {
  id: string;
  title: string;
  shuffle: boolean;
  items?: Array<{
    id: string;
    mediaAsset: PlayableMedia;
  }>;
};

export type PlaybackFolder = {
  id: string;
  label: string;
  playlistId?: string;
  defaultShuffle?: boolean;
  files: Array<{ value: string; label: string }>;
};

export function buildPlaybackFolders(media: PlayableMedia[], playlists: PlayablePlaylist[]): PlaybackFolder[] {
  const playlistMediaIds = new Set(playlists.flatMap((playlist) => playlist.items?.map((item) => item.mediaAsset.id) ?? []));
  const folders: PlaybackFolder[] = playlists
    .map((playlist) => {
      const tracks = (playlist.items ?? [])
        .filter((item) => item.mediaAsset.activeVersionId && item.mediaAsset.type !== "IMAGE")
        .map((item) => ({ value: `media:${item.mediaAsset.id}`, label: item.mediaAsset.title }));
      return {
        id: `playlist:${playlist.id}`,
        label: playlist.title,
        playlistId: playlist.id,
        defaultShuffle: playlist.shuffle,
        files: tracks.length > 0
          ? [{ value: `playlist:${playlist.id}`, label: `Play entire folder (${tracks.length})` }, ...tracks]
          : []
      };
    })
    .filter((folder) => folder.files.length > 0);

  const looseMedia = media.filter((item) => item.activeVersionId && item.type !== "IMAGE" && !playlistMediaIds.has(item.id));
  const groups: Array<{ id: string; label: string; type: PlayableMedia["type"] }> = [
    { id: "videos", label: "Videos", type: "VIDEO" },
    { id: "audio", label: "Audio messages", type: "AUDIO" },
    { id: "music", label: "Music", type: "MUSIC" }
  ];

  return [
    ...folders,
    ...groups.map((group) => ({
      id: group.id,
      label: group.label,
      files: looseMedia
        .filter((item) => item.type === group.type)
        .map((item) => ({ value: `media:${item.id}`, label: item.title }))
    })).filter((folder) => folder.files.length > 0)
  ];
}
