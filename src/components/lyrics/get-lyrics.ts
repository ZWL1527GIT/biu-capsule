import { getLyric } from "@/service/ai-lyrics";
import { getWebPlayerInfo, type WebPlayerParams } from "@/service/web-player";
import { parseTimedLyrics, type TimedLyricLine } from "../timed-lyrics-3d/timing";

export async function loadLyricLines(cid: number, bvid?: string, aid?: string, raw?: string): Promise<TimedLyricLine[]> {
  const lines = parseTimedLyrics(raw);
  if (lines.length) return lines;
  const params: WebPlayerParams = { cid };
  if (bvid) params.bvid = bvid;
  const aidNumber = Number(aid);
  if (Number.isFinite(aidNumber) && aidNumber > 0) params.aid = aidNumber;
  return (await getLyricsByBili(params)) ?? [];
}

export async function getLyricsByBili(params: WebPlayerParams) {
  const res = await getWebPlayerInfo(params);
  if (!res || res.code !== 0) throw new Error("Subtitle request failed");
  const subTitleUrl =
    res?.data?.subtitle?.subtitles?.[0]?.subtitle_url || res?.data?.subtitle?.subtitles?.[0]?.subtitle_url_v2;

  if (subTitleUrl) {
    const getLyricsRes = await getLyric(subTitleUrl);
    return (
      getLyricsRes?.body
        ?.map(item => {
          const raw = item.content ?? "";
          const cleaned = raw.replace(/^[♪♫]+|[♪♫]+$/g, "").trim();
          return {
            time: Math.max(0, Math.round((item.from ?? 0) * 1000)),
            text: cleaned,
          };
        })
        .filter(item => item.text)
        .toSorted((a, b) => a.time - b.time) ?? []
    );
  }

  return null;
}
