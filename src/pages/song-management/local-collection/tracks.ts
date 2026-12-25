import { type PlayData, usePlayList } from "@/store/play-list";
import { useSettings } from "@/store/settings";
import { localFileUrl } from "@/common/utils/local-file";
import { cleanSong, type PortableSong } from "../transfer";

type Online = Exclude<PortableSong, { kind: "local" }>;
export type SavedTrack =
  | { kind: "local"; fileId: string; title: string }
  | (Online & { pending?: boolean });

export function trackKey(song: SavedTrack) {
  if (song.kind === "local") return "file:" + song.fileId;
  if (song.kind === "audio") return "audio:" + song.sid;
  return song.bvid + ":" + (song.cid ?? (song.pending ? "pending" : "video"));
}

export function displayTitle(song: SavedTrack) {
  if (song.kind !== "video") return song.title;
  const part = song.pageIndex && song.hasMultiPart ? "P" + song.pageIndex + " · " : "";
  return part + (song.pageTitle || song.title);
}

// Share the backup whitelist. A queue entry can include expiring stream URLs and local paths.
export function snapshotTrack(row: PlayData): SavedTrack {
  if (row.source === "local") {
    if (!/^[a-f0-9]{32}$/i.test(row.id)) throw new Error("本地歌曲标识不完整，请从本地音乐重新添加。");
    return { kind: "local", fileId: row.id, title: row.title };
  }
  const song = cleanSong({ ...row, kind: row.type === "mv" ? "video" : "audio" });
  if (!song || song.kind === "local") throw new Error("歌曲缺少有效标识，未保存：" + row.title);
  // A legacy import without a CID must remain pending after a round trip.
  if (song.kind === "video" && !song.cid && row.importNeedsSelection) return { ...song, pending: true };
  return song;
}

export function mergeTracks(current: SavedTrack[], incoming: SavedTrack[]) {
  const keys = new Set(current.map(trackKey));
  const additions = incoming.filter(song => {
    const key = trackKey(song);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  return additions.length ? [...current, ...additions] : current;
}

export async function resolveTracks(songs: SavedTrack[]) {
  const dirs = useSettings.getState().localMusicDirs ?? [];
  const requested = songs.flatMap(song => song.kind === "local" ? [song.fileId] : []);
  const files = requested.length && dirs.length
    ? await window.electron.scanLocalMusic(dirs, requested) : [];
  if (requested.length && JSON.stringify(dirs) !== JSON.stringify(useSettings.getState().localMusicDirs ?? [])) {
    throw new Error("本地音乐目录已变化，请重试。");
  }
  const byId = new Map(files.map(file => [file.id, file]));
  const rows: PlayData[] = [];
  const missing: SavedTrack[] = [];
  for (const song of songs) {
    if (song.kind === "local") {
      const file = byId.get(song.fileId);
      if (!file) { missing.push(song); continue; }
      rows.push({ source: "local", type: "audio", id: file.id, title: song.title,
        duration: file.duration, audioUrl: localFileUrl(file.path) });
      continue;
    }
    const clean = cleanSong(song);
    if (!clean || clean.kind === "local") throw new Error("歌单包含无法识别的歌曲，未修改队列。");
    const { kind, ...data } = clean;
    rows.push({
      ...data, id: crypto.randomUUID(), type: kind === "video" ? "mv" : "audio",
      importNeedsSelection: kind === "video" && song.pending === true,
    });
  }
  return { rows, missing, files };
}

// Appending never selects a new current track, even if the queue was empty.
export function appendTracks(rows: PlayData[]) {
  const state = usePlayList.getState();
  const keyOf = (row: PlayData) => {
    if (row.source === "local") return "file:" + row.id;
    if (row.type === "audio") return "audio:" + row.sid;
    return row.bvid + ":" + (row.cid ?? (row.importNeedsSelection ? "pending" : "video"));
  };
  const keys = new Set(state.list.map(keyOf));
  const additions = rows.filter(row => {
    const key = keyOf(row);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  if (additions.length) usePlayList.setState({ list: [...state.list, ...additions] });
  return additions.length;
}
