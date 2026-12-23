import { useEffect, useMemo, useState } from "react";

import type { WebPlayerParams } from "@/service/web-player";

import { usePlayList } from "@/store/play-list";
import { usePlayProgress } from "@/store/play-progress";
import { StoreNameMap } from "@shared/store";

import { getLyricsByBili } from "../lyrics/get-lyrics";
import { TimedLyrics3D, parseTimedLyrics, type TimedLyricLine } from "../timed-lyrics-3d";

import { readLyricPreferences, translatedLine, type LyricCacheEntry } from "./preferences";
export { LyricPreferenceControls } from "./preferences-control";

type LyricLine = TimedLyricLine;
export type LyricTrack = { bvid?: string; aid?: string; cid?: string; variant?: "flat" | "3d" | "capsule" | "taskbar"; revision?: number; fallbackTitle?: string };

/**
 * 底部播放条里的单行歌词：只显示当前正在唱的一行，随播放切换。
 * 复用全屏播放器的歌词获取逻辑与本地缓存（含用户设置的 offset）。
 */
export const SyncedLyric = ({ bvid, aid, cid, variant = "flat", revision = 0, fallbackTitle }: LyricTrack) => {
  const currentTime = usePlayProgress(s => s.currentTime);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(Boolean(cid));
  const [failed, setFailed] = useState(false);
  const [cacheEntry, setCacheEntry] = useState<LyricCacheEntry>();

  useEffect(() => {
    let canceled = false;
    setLyrics([]);
    setFailed(false);
    setOffset(0);
    setCacheEntry(undefined);

    const cidNumber = Number(cid);
    const validCid = Boolean(cid && Number.isFinite(cidNumber) && cidNumber > 0);
    setLoading(validCid);
    if (!validCid) return;

    const load = async () => {
      try {
        const store = await window.electron.getStore(StoreNameMap.LyricsCache).catch(() => null);
        const cached = store && typeof store === "object" ? store[`${bvid}-${cid}`] : null;
        if (canceled) return;

        setCacheEntry(cached ?? undefined);
        setOffset(readLyricPreferences(cached ?? undefined).offset);
        const cachedLines = parseTimedLyrics(cached?.lyrics);
        if (cachedLines.length) {
          setLyrics(cachedLines);
          return;
        }

        const params: WebPlayerParams = { cid: cidNumber };
        if (bvid) params.bvid = bvid;
        const aidNumber = Number(aid);
        if (Number.isFinite(aidNumber) && aidNumber > 0) params.aid = aidNumber;

        const body = await getLyricsByBili(params);
        if (canceled) return;
        if (body?.length) setLyrics(body);
      } catch {
        if (!canceled) setFailed(true);
      } finally {
        if (!canceled) setLoading(false);
      }
    };

    void load();
    return () => {
      canceled = true;
    };
  }, [aid, bvid, cid, revision]);

  const activeText = useMemo(() => {
    if (!lyrics.length) return undefined;
    const currentMs = currentTime * 1000 + offset;
    for (let i = lyrics.length - 1; i >= 0; i -= 1) {
      if (currentMs >= lyrics[i].time) return lyrics[i];
    }
    return undefined;
  }, [currentTime, lyrics, offset]);

  const translation = useMemo(() => readLyricPreferences(cacheEntry).displayMode === "bilingual" ? translatedLine(cacheEntry, activeText?.time) : "", [cacheEntry, activeText?.time]);
  if (failed) return <span role="status" className="text-xs opacity-70">歌词加载失败</span>;
  if (variant === "3d")
    return <div className="w-full"><TimedLyrics3D lines={lyrics} currentTime={currentTime} offsetMs={offset} className="text-primary w-full" />{translation && <div className="truncate text-center text-xs opacity-70" title={translation}>{translation}</div>}</div>;

  if (!activeText && variant === "taskbar") return <span className="taskbar-inline-no-lyric">{loading ? "正在加载歌词" : lyrics.length ? "等待歌词开始" : "当前歌曲暂无歌词"}</span>;
  if (!activeText) return variant === "capsule" ? <div className="taskbar-capsule-fallback truncate">{fallbackTitle}</div> : <div className="h-4 w-full" />;

  return (
    <div className="text-primary w-full max-w-full text-center text-xs" title={activeText.text}>
      <div className="truncate">{(variant === "capsule" || variant === "taskbar") && activeText.words ? (
        <span className="taskbar-capsule-word-line" aria-label={activeText.text}>
          {activeText.words.map((word, index) => (
            <span key={index} aria-hidden="true" data-reached={word.time <= currentTime * 1000 + offset}>{word.text}</span>
          ))}
        </span>
      ) : activeText.text}</div>
      {variant !== "capsule" && translation && <div className="truncate opacity-70">{translation}</div>}
    </div>
  );
};

const CurrentLyric = () => {
  const playItem = usePlayList(s => s.getPlayItem());
  return <SyncedLyric key={playItem?.id} bvid={playItem?.bvid} aid={playItem?.aid} cid={playItem?.cid} />;
};

export default CurrentLyric;
