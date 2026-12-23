export interface CleanupSong {
  id: string;
  title: string;
  bvid?: string;
  source?: string;
}
export interface CleanupResult {
  id: string;
  title: string;
  status: "missing" | "valid" | "unknown";
  reason: string;
}
export function classify(code: unknown): Pick<CleanupResult, "status" | "reason"> {
  if (code === 0) return { status: "valid", reason: "可用" };
  if (code === -404) return { status: "missing", reason: "接口明确返回视频不存在（-404）" };
  return { status: "unknown", reason: "无法确认，保留（可能为权限、验证或网络问题）" };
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
  return JSON.stringify(songs.map(song => [song.id, song.source, song.bvid, song.title]));
}
