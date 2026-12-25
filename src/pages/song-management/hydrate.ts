import { getWebInterfaceView, type WebInterfaceViewData, type Page } from "@/service/web-interface-view";
import { getAudioSongInfo } from "@/service/audio-song-info";
import { parsePlaylist, type PortableSong } from "./transfer";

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

// Called only after the user selects a backup. Never fetch arbitrary URLs from that file.
// Per-import cache, bounded sequential requests; a 100-page video costs one request.
export async function hydratePlaylist(songs: PortableSong[]) {
  const videos = new Map<string, Awaited<ReturnType<typeof getWebInterfaceView>> | undefined>();
  const audios = new Map<number, Awaited<ReturnType<typeof getAudioSongInfo>> | undefined>();
  const warnings = new Set<string>();
  const hydrated: PortableSong[] = [];
  let requests = 0;
  for (const song of songs) {
    let row = song;
    if (
      song.kind === "video" &&
      (!song.cid ||
        !song.pageTitle ||
        !song.totalPage ||
        !song.pageIndex ||
        !song.ownerName ||
        !song.cover ||
        song.duration === undefined)
    ) {
      if (!videos.has(song.bvid)) {
        let data;
        if (requests < 100) {
          requests++;
          try {
            data = await getWebInterfaceView({ bvid: song.bvid });
          } catch {
            /* retain IDs and snapshot */
          }
        }
        videos.set(song.bvid, data);
      }
      const response = videos.get(song.bvid);
      const data = response?.code === 0 ? response.data : undefined;
      // CID is authoritative. Missing CID can be resolved only for a single-page video.
      const page = song.cid
        ? data?.pages?.find(p => String(p.cid) === song.cid)
        : data?.pages?.length === 1
          ? data.pages[0]
          : undefined;
      if (data && page && Number.isSafeInteger(page.cid) && page.cid > 0 && (!data.bvid || data.bvid === song.bvid)) {
        row = { ...song, ...videoPart(data, page, song.title), bvid: song.bvid };
      } else {
        warnings.add(
          `${song.bvid}：未能补全${song.cid ? `分集 CID ${song.cid}` : "准确分集（无 CID，不会自动播放第一集）"}，保留备份资料。`,
        );
      }
    } else if (song.kind === "audio" && (!song.ownerName || !song.cover || song.duration === undefined)) {
      if (!audios.has(song.sid)) {
        let data;
        if (requests < 100) {
          requests++;
          try {
            data = await getAudioSongInfo({ sid: song.sid });
          } catch {
            /* keep original */
          }
        }
        audios.set(song.sid, data);
      }
      const response = audios.get(song.sid);
      const data = response?.code === 0 ? response.data : undefined;
      if (data)
        row = {
          ...song,
          title: data.title || song.title,
          cover: data.cover,
          ownerName: data.author,
          ownerMid: data.uid,
          duration: data.duration,
        };
      else warnings.add(`音频 ${song.sid}：未能补全资料，保留备份资料。`);
    }
    hydrated.push(row);
  }
  if (requests >= 100) warnings.add("本次最多补全 100 个视频/音频，其余保留备份资料，可分批导入。");
  // Sanitize network metadata with the same public-field whitelist as file input.
  return {
    songs: parsePlaylist(JSON.stringify({ format: "biu-playlist", version: 2, songs: hydrated })).songs,
    warnings: [...warnings],
  };
}
