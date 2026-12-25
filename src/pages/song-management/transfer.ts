import { localFileUrl } from "@/common/utils/local-file";
import type { PlayData } from "@/store/play-list";

export const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SONGS = 5000;
const FORMAT = "biu-playlist";
type PublicMetadata = Pick<
  PlayData,
  | "aid"
  | "cover"
  | "ownerName"
  | "ownerMid"
  | "duration"
  | "hasMultiPart"
  | "pageTitle"
  | "pageCover"
  | "pageIndex"
  | "totalPage"
>;
export type PortableSong =
  | ({ kind: "video"; title: string; bvid: string; cid?: string } & PublicMetadata)
  | ({ kind: "audio"; title: string; sid: number } & PublicMetadata)
  | { kind: "local"; title: string; fileName: string; size: number };
const baseName = (path: string) => path.split(/[/\\]/).at(-1) ?? "";
const normalizedName = (name: string) => name.normalize("NFC").toLowerCase();
const validName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 255 &&
  !/[/\\:\u0000-\u001f]/.test(value) &&
  value !== "." &&
  value !== "..";
const validNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

// Only public image hosts; never persist playback URLs, tokens, credentials or local paths.
function publicImage(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const url = new URL(value.startsWith("//") ? `https:${value}` : value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !/(^|\.)(hdslb\.com|biliimg\.com)$/.test(url.hostname) ||
      !/\.(jpg|jpeg|png|webp|avif|gif)(@.*)?$/i.test(url.pathname)
    )
      return;
    return `https://${url.hostname}${url.pathname}`;
  } catch {
    return;
  }
}
function metadata(row: Record<string, unknown>): PublicMetadata {
  const result: PublicMetadata = {};
  for (const field of ["ownerName", "pageTitle"] as const) {
    if (typeof row[field] === "string") result[field] = row[field].replace(/[\u0000-\u001f]/g, "").slice(0, 250);
  }
  for (const field of ["ownerMid", "pageIndex", "totalPage"] as const) {
    if (validNumber(row[field])) result[field] = row[field];
  }
  if (typeof row.duration === "number" && Number.isFinite(row.duration) && row.duration >= 0)
    result.duration = row.duration;
  if (typeof row.aid === "string" && /^[1-9][0-9]{0,19}$/.test(row.aid)) result.aid = row.aid;
  if (typeof row.hasMultiPart === "boolean") result.hasMultiPart = row.hasMultiPart;
  if (result.totalPage) result.hasMultiPart = result.totalPage > 1;
  for (const field of ["cover", "pageCover"] as const) {
    const image = publicImage(row[field]);
    if (image) result[field] = image;
  }
  return result;
}
export function canonicalLink(song: PortableSong) {
  if (song.kind === "video")
    return `https://www.bilibili.com/video/${song.bvid}${song.pageIndex ? `?p=${song.pageIndex}` : ""}`;
  if (song.kind === "audio") return `https://www.bilibili.com/audio/au${song.sid}`;
}

export function cleanSong(value: unknown): PortableSong | undefined {
  if (!value || typeof value !== "object") return;
  const row = value as Record<string, unknown>;
  const title =
    typeof row.title === "string"
      ? row.title
          .replace(/[\u0000-\u001f]/g, "")
          .trim()
          .slice(0, 250)
      : "";
  if (!title) return;
  if (row.kind === "video" && typeof row.bvid === "string" && /^BV[A-Za-z0-9]{10}$/.test(row.bvid)) {
    const cid = typeof row.cid === "string" && /^[1-9][0-9]{0,19}$/.test(row.cid) ? row.cid : undefined;
    if (row.cid !== undefined && cid === undefined) return;
    return { kind: "video", title, bvid: row.bvid, cid, ...metadata(row) };
  }
  if (row.kind === "audio" && validNumber(row.sid)) return { kind: "audio", title, sid: row.sid, ...metadata(row) };
  if (row.kind === "local" && validName(row.fileName) && validNumber(row.size)) {
    return { kind: "local", title, fileName: row.fileName, size: row.size };
  }
}

export function parsePlaylist(text: string) {
  const parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  const data = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  if (data?.format !== FORMAT || (data?.version !== 1 && data?.version !== 2) || !Array.isArray(data.songs)) {
    throw new Error("不是受支持的 Biu 播放列表备份（格式 v1/v2）。");
  }
  if (data.songs.length > MAX_SONGS) throw new Error("备份超过 5000 首，不能导入。");
  const songs = data.songs.flatMap((row: unknown) => cleanSong(row) ?? []);
  return { songs, invalid: data.songs.length - songs.length };
}

export function serializePlaylist(list: PlayData[], localFiles: LocalMusicItem[]) {
  if (list.length > MAX_SONGS) throw new Error("播放列表超过 5000 首，不能导出。");
  const locals = new Map(localFiles.map(file => [file.id, file]));
  const songs = list.flatMap(item => {
    const file = locals.get(item.id);
    const row =
      item.source === "local"
        ? file && { kind: "local", title: item.title, fileName: baseName(file.path), size: file.size }
        : item.type === "mv"
          ? {
              ...metadata(item as unknown as Record<string, unknown>),
              kind: "video",
              title: item.title,
              cid: item.cid,
              bvid: item.bvid,
            }
          : {
              ...metadata(item as unknown as Record<string, unknown>),
              kind: "audio",
              title: item.title,
              sid: item.sid,
            };
    return cleanSong(row) ?? [];
  });
  const text = JSON.stringify(
    { format: FORMAT, version: 2, songs: songs.map(song => ({ ...song, url: canonicalLink(song) })) },
    null,
    2,
  );
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error("备份超过 2 MB，不能导出。");
  return { text, exported: songs.length, omitted: list.length - songs.length };
}

export function downloadPlaylist(text: string, name?: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  const suffix = name?.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 48);
  link.download = suffix ? `biu-${suffix}-v2.json` : "biu-playlist-v2.json";
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export function planPlaylist(songs: PortableSong[], list: PlayData[], localFiles: LocalMusicItem[]) {
  const byVideo = new Map<string, Set<string | undefined>>();
  const byAudio = new Set<number>();
  const byId = new Set(list.map(item => item.id));
  const findLocal = new Map<string, Map<string, LocalMusicItem>>();
  const key = (name: string, size: number) => `${normalizedName(name)}|${size}`;
  for (const file of localFiles) {
    const k = key(baseName(file.path), file.size);
    if (!findLocal.has(k)) findLocal.set(k, new Map());
    findLocal.get(k)!.set(file.id, file);
  }
  for (const item of list) {
    if (item.source === "local") continue;
    if (item.type === "mv" && item.bvid) {
      if (!byVideo.has(item.bvid)) byVideo.set(item.bvid, new Set());
      byVideo.get(item.bvid)!.add(item.cid);
    } else if (item.sid !== undefined) byAudio.add(item.sid);
  }
  const additions: PlayData[] = [];
  const updates = new Map<string, PlayData>();
  const repairMetadata = (song: PortableSong, existing?: PlayData) => {
    if (!existing) return;
    const publicFields = metadata(song as unknown as Record<string, unknown>);
    const patch: Partial<PlayData> = {};
    for (const [key, value] of Object.entries(publicFields)) {
      if (
        value !== undefined &&
        (existing[key as keyof PlayData] === undefined || existing[key as keyof PlayData] === "")
      )
        Object.assign(patch, { [key]: value });
    }
    if (Object.keys(patch).length) updates.set(existing.id, { ...existing, ...patch });
  };
  const unresolved: { title: string; reason: "missing" | "ambiguous" }[] = [];
  let duplicate = 0;
  for (const song of songs) {
    if (song.kind === "local") {
      const matches = findLocal.get(key(song.fileName, song.size));
      if (!matches || matches.size !== 1) {
        unresolved.push({ title: song.title, reason: matches ? "ambiguous" : "missing" });
        continue;
      }
      const file = matches.values().next().value!;
      if (byId.has(file.id)) {
        duplicate++;
        continue;
      }
      byId.add(file.id);
      additions.push({
        id: file.id,
        type: "audio",
        source: "local",
        title: song.title,
        audioUrl: localFileUrl(file.path),
        duration: file.duration,
      });
    } else if (song.kind === "video") {
      if (!byVideo.has(song.bvid)) byVideo.set(song.bvid, new Set());
      const parts = byVideo.get(song.bvid)!;
      if (parts.has(song.cid)) {
        duplicate++;
        repairMetadata(
          song,
          list.find(
            item => item.source !== "local" && item.type === "mv" && item.bvid === song.bvid && item.cid === song.cid,
          ),
        );
        continue;
      }
      parts.add(song.cid);
      additions.push({
        id: `import:video:${song.bvid}:${song.cid ?? "first"}`,
        ...metadata(song as unknown as Record<string, unknown>),
        type: "mv",
        title: song.title,
        bvid: song.bvid,
        cid: song.cid,
        importNeedsSelection: !song.cid,
      });
    } else {
      if (byAudio.has(song.sid)) {
        duplicate++;
        repairMetadata(
          song,
          list.find(item => item.source !== "local" && item.sid === song.sid),
        );
        continue;
      }
      byAudio.add(song.sid);
      additions.push({
        id: `import:audio:${song.sid}`,
        ...metadata(song as unknown as Record<string, unknown>),
        type: "audio",
        title: song.title,
        sid: song.sid,
      });
    }
  }
  return { additions, duplicate, unresolved, updates: [...updates.values()] };
}
