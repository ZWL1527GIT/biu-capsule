import { getWebInterfaceView, type WebInterfaceViewData, type Page } from "@/service/web-interface-view";
import { getAudioSongInfo } from "@/service/audio-song-info";
import { cleanSong, type PortableSong } from "./transfer";

export function videoPart(data: WebInterfaceViewData, page: Page, fallbackTitle: string) {
  return {
    kind: "video" as const,
    bvid: data.bvid,
    cid: String(page.cid),
    title: data.title || fallbackTitle,
    aid: String(data.aid),
    cover: data.pic,
    ownerName: data.owner?.name,
    ownerMid: data.owner?.mid,
    hasMultiPart: data.pages.length > 1,
    pageIndex: page.page,
    pageTitle: page.part || data.title,
    pageCover: page.first_frame || data.pic,
    totalPage: data.pages.length,
    duration: page.duration,
  };
}

export const batchSize = 100;
export interface Lookup {
  key: string;
  indices: number[];
  result?: LookupResult;
}
export type LookupResult = { failed: true; attempts: number } | { failed: false; rows: (PortableSong | null)[] };

export interface ImportTask {
  id: string;
  songs: PortableSong[];
  invalid: number;
  lookups: Lookup[];
}

export function createImport(songs: PortableSong[], invalid = 0, id: string = crypto.randomUUID()): ImportTask {
  const byResource = new Map<string, Lookup>();
  songs.forEach((song, index) => {
    if (song.kind === "local") return;
    const needsPart = song.kind === "video" && (!song.cid || !song.pageTitle || !song.totalPage || !song.pageIndex);
    if (!needsPart && song.ownerName && song.cover && song.duration !== undefined) return;
    const key = song.kind === "video" ? song.bvid : "au:" + song.sid;
    const lookup = byResource.get(key) ?? { key, indices: [] as number[] };
    lookup.indices.push(index);
    byResource.set(key, lookup);
  });
  return { id, songs, invalid, lookups: [...byResource.values()] };
}

function failure(lookup: Lookup): LookupResult {
  return { failed: true, attempts: lookup.result?.failed ? lookup.result.attempts + 1 : 1 };
}

async function fetchResource(task: ImportTask, lookup: Lookup, signal?: AbortSignal): Promise<LookupResult> {
  const first = task.songs[lookup.indices[0]];
  const failed = failure(lookup);
  if (first.kind === "video") {
    const response = await getWebInterfaceView({ bvid: first.bvid }, signal);
    const data = response?.code === 0 ? response.data : undefined;
    if (!data?.pages?.length || data.bvid !== first.bvid) return failed;
    const pages = new Map(data.pages.map(page => [String(page.cid), page]));
    const rows = lookup.indices.map(index => {
      const song = task.songs[index];
      if (song.kind !== "video") return null;
      const onlyPage = data.pages.length === 1 && (data.videos === undefined || data.videos === 1);
      const page = song.cid ? pages.get(song.cid) : onlyPage ? data.pages[0] : undefined;
      if (!page || !Number.isSafeInteger(page.cid) || page.cid <= 0) return null;
      return cleanSong({ ...song, ...videoPart(data, page, song.title), bvid: song.bvid }) ?? null;
    });
    return { failed: false, rows };
  }
  if (first.kind === "audio") {
    const response = await getAudioSongInfo({ sid: first.sid }, signal);
    const data = response?.code === 0 ? response.data : undefined;
    if (!data || (data.id !== undefined && data.id !== first.sid)) return failed;
    const rows = lookup.indices.map(index => {
      const song = task.songs[index];
      return cleanSong({ ...song, title: data.title || song.title, cover: data.cover,
        ownerName: data.author, ownerMid: data.uid, duration: data.duration }) ?? null;
    });
    return { failed: false, rows };
  }
  return failed;
}

export function importPreview(task: ImportTask) {
  const songs = task.songs.slice();
  const warnings = new Set<string>();
  let remaining = 0;
  let failed = 0;
  let manual = 0;
  for (const { key, indices, result } of task.lookups) {
    if (!result) { remaining++; continue; }
    if (result.failed) {
      failed++;
      warnings.add(key + "：请求失败或资料不可用，已保留备份资料。");
      continue;
    }
    indices.forEach((index, i) => {
      const row = result.rows[i];
      if (row) { songs[index] = row; return; }
      const original = songs[index];
      manual++;
      warnings.add(key + (original.kind === "video" && original.cid
        ? "：未找到分集 CID " + original.cid + "，已保留原标识。"
        : "：无法确定准确分集，导入后请手动确认。"));
    });
  }
  if (remaining) warnings.add("还有 " + remaining + " 个资源尚未尝试，可继续补全。");
  return { songs, warnings: [...warnings], remaining, failed, manual, invalid: task.invalid };
}

// Each lookup owns all incomplete rows for one resource, even if they aren't adjacent.
export async function runBatch(task: ImportTask, retry: boolean, signal?: AbortSignal,
  onResult?: (lookup: Lookup, processed: number, total: number) => Promise<void>) {
  const eligible = task.lookups.filter(item => retry ? item.result?.failed : !item.result);
  if (retry) {
    // Even permanently unavailable entries must not starve later failures.
    const attempts = (item: Lookup) => item.result?.failed ? item.result.attempts : 0;
    eligible.sort((a, b) => attempts(a) - attempts(b));
  }
  const batch = eligible.slice(0, batchSize);
  for (const [index, lookup] of batch.entries()) {
    if (signal?.aborted) return;
    const result = await fetchResource(task, lookup, signal).catch(() => failure(lookup));
    if (signal?.aborted) return;
    lookup.result = result;
    await onResult?.(lookup, index + 1, batch.length);
  }
}

export async function hydratePlaylist(songs: PortableSong[]) {
  const task = createImport(songs);
  await runBatch(task, false);
  return importPreview(task);
}
