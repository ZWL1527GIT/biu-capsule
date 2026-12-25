export interface CleanupSong {
  id: string;
  title: string;
  bvid?: string;
  cid?: string;
  source?: string;
  type?: string;
  pageTitle?: string;
  pageIndex?: number;
  linked?: boolean;
  importNeedsSelection?: boolean;
}
export interface CleanupResult {
  id: string;
  title: string;
  status: "missing" | "valid" | "unknown" | "skipped";
  retryable?: boolean;
  reason: string;
}
export function classify(code: unknown): Pick<CleanupResult, "status" | "reason"> {
  if (code === 0) return { status: "valid", reason: "可用" };
  if (code === -404) return { status: "missing", reason: "接口明确返回视频不存在（-404）" };
  return { status: "unknown", reason: "无法确认，保留（可能为权限、验证或网络问题）" };
}
type Verdict = Omit<CleanupResult, "id" | "title">;

export function skipReason(song: CleanupSong) {
  if (song.source === "local") return "本地文件，未检查";
  if (song.linked) return "已关联本地音源，保留";
  if (song.type === "audio") return "纯音频，未检查";
  if (!song.bvid || !/^BV[0-9A-Za-z]{10}$/.test(song.bvid)) return "视频标识不完整，保留";
}

export function videoVerdict(song: CleanupSong, code: number, cids: Set<string>): Verdict {
  if (code === 0) {
    if (!song.cid || song.importNeedsSelection) return { status: "unknown", reason: "视频存在，分集待确认" };
    if (!cids.has(song.cid)) return { status: "unknown", reason: "视频存在，未找到原分集，保留" };
    return { status: "valid", reason: "已核对分集" };
  }
  if (code === -403 || code === 62002 || code === 62012) {
    return { status: "unknown", reason: "权限受限或视频不可见，保留" };
  }
  const result = classify(code);
  return result.status === "unknown" ? { ...result, retryable: true } : result;
}

export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function removable(rows: CleanupResult[], currentId?: string) {
  return rows.filter(row => row.status === "missing" && row.id !== currentId);
}

// Include identity, source and video so an old scan cannot remove a replaced row.
export function playlistSignature(songs: CleanupSong[]) {
  return JSON.stringify(songs.map(song => [song.id, song.source, song.bvid, song.cid, song.title, song.type, song.pageTitle, song.pageIndex, !!song.linked, !!song.importNeedsSelection]));
}
