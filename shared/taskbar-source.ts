export interface ExternalTrack {
  sourceId: string;
  title: string;
  artist: string;
  status: string;
  isCurrent?: boolean;
}
export type TaskbarSourceAction = "scan" | "disable" | "select";
export interface TaskbarSourceState {
  state: "off" | "scanning" | "ready" | "error";
  selected: string;
  reason?: string;
  sessions: ExternalTrack[];
  track?: ExternalTrack;
}

export function sourceName(sourceId: string) {
  const app = sourceId.replaceAll(String.fromCharCode(92), "/").split("/").pop()?.replace(/\.exe$/i, "") ?? sourceId;
  if (/spotify/i.test(app)) return "Spotify";
  if (/qqmusic/i.test(app)) return "QQ 音乐";
  if (/cloudmusic|netease/i.test(app)) return "网易云音乐";
  if (/foobar2000/i.test(app)) return "foobar2000";
  if (/apple.?music/i.test(app)) return "Apple Music";
  return app.split("_")[0] || app;
}

export function playbackName(status: string) {
  switch (status.toLowerCase()) {
    case "playing": return "播放中";
    case "paused": return "暂停";
    case "stopped": case "closed": return "停止";
    case "changing": return "切换中";
    default: return "状态未知";
  }
}
