import type { PlayData } from "@/store/play-list";

export function canonicalDownloadNumber(value: unknown): string | undefined {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? String(value) : undefined;
  if (typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value)) return value;
}

const validBvid = (value: unknown): value is string =>
  typeof value === "string" && /^BV[A-Za-z0-9]{10}$/.test(value);

function taskIdentity(task: MediaDownloadInfo) {
  const format = task.outputFileType === "audio" && task.audioFormat === "mp3" ? ":mp3" : "";
  const cid = canonicalDownloadNumber(task.cid);
  const sid = canonicalDownloadNumber(task.sid);
  if (validBvid(task.bvid) && cid) return `${task.outputFileType}${format}:bv:${task.bvid}:${cid}`;
  if (!task.bvid && sid && task.outputFileType === "audio") return `audio${format}:sid:${sid}`;
}

/** Resolve missing CIDs only if a video is verified to contain one part. Never let the main queue expand a BVID. */
export async function planBatchDownload(
  selected: PlayData[],
  outputFileType: MediaDownloadOutputFileType,
  existing: MediaDownloadInfo[],
  resolveOnlyPart: (bvid: string) => Promise<unknown>,
  audioFormat: AudioDownloadFormat = "source",
) {
  const used = new Set(existing.flatMap(task => taskIdentity(task) ?? []));
  const explicit = new Set(selected.flatMap(item =>
    item.source !== "local" && item.type === "mv" && validBvid(item.bvid) && canonicalDownloadNumber(item.cid) ? [item.bvid] : []));
  const resolved = new Map<string, string | undefined>();
  const tasks: MediaDownloadInfo[] = [];
  const skipped = { local: 0, incompatible: 0, unresolved: 0, duplicate: 0 };
  for (const item of selected) {
    if (item.source === "local") { skipped.local++; continue; }
    if (item.importNeedsSelection) { skipped.unresolved++; continue; }
    const task: MediaDownloadInfo = { outputFileType, audioFormat: outputFileType === "audio" ? audioFormat : "source", title: item.pageTitle || item.title, cover: item.pageCover || item.cover };
    if (item.type === "audio") {
      if (outputFileType !== "audio") { skipped.incompatible++; continue; }
      task.sid = canonicalDownloadNumber(item.sid);
    } else if (validBvid(item.bvid)) {
      const bvid = item.bvid;
      let cid = canonicalDownloadNumber(item.cid);
      if (!cid && !item.cid && !item.hasMultiPart && !explicit.has(bvid)) {
        if (!resolved.has(bvid)) resolved.set(bvid, canonicalDownloadNumber(await resolveOnlyPart(bvid).catch(() => undefined)));
        cid = resolved.get(bvid);
      }
      task.bvid = bvid; task.cid = cid;
    }
    const key = taskIdentity(task);
    if (!key) { skipped.unresolved++; continue; }
    if (used.has(key)) { skipped.duplicate++; continue; }
    used.add(key);
    tasks.push(task);
  }
  return { tasks, skipped };
}
