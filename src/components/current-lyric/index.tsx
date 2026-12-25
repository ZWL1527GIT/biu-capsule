import { useEffect, useMemo, useState } from "react";

import type { TaskbarLayout } from "@shared/taskbar-layout";
import { TaskbarLine } from "./taskbar-line";
import type { WebPlayerParams } from "@/service/web-player";

import { usePlayList } from "@/store/play-list";
import { usePlayProgress } from "@/store/play-progress";
import { StoreNameMap } from "@shared/store";

import { getLyricsByBili } from "../lyrics/get-lyrics";
import { TimedLyrics3D, parseTimedLyrics, type TimedLyricLine } from "../timed-lyrics-3d";

import { useLyricChanges } from "./changes";
import { readLyricPreferences, type LyricCacheEntry } from "./preferences";
export { LyricPreferenceControls } from "./preferences-control";

type LyricLine = TimedLyricLine;
export type LyricTrack = { bvid?: string; aid?: string; cid?: string; variant?: "flat" | "3d" | "capsule" | "taskbar" | "panel"; revision?: number; fallbackTitle?: string };

/**
 * 底部播放条里的单行歌词：只显示当前正在唱的一行，随播放切换。
 * 复用全屏播放器的歌词获取逻辑与本地缓存（含用户设置的 offset）。
 */
export const SyncedLyric = ({ bvid, aid, cid, variant = "flat", revision = 0, fallbackTitle, onRetry, layout }: LyricTrack & {
  onRetry?: () => void;
  layout?: TaskbarLayout;
}) => {
  const cacheRevision = useLyricChanges(bvid, cid);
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
  }, [aid, bvid, cid, revision, cacheRevision]);

  const currentMs = currentTime * 1000 + offset;
  const index = lyrics.findLastIndex(line => currentMs >= line.time);
  const activeText = lyrics[index];

  const showTranslation = variant === "taskbar"
    ? layout?.text === "bilingual" || layout?.text === "translated"
    : readLyricPreferences(cacheEntry).displayMode === "bilingual" || (variant === "panel" && layout?.text === "bilingual");
  const translations = useMemo(() => {
    if (!showTranslation) return;
    const lines = new Map<number, string>();
    for (const line of parseTimedLyrics(cacheEntry?.tLyrics)) {
      if (!lines.has(line.time)) lines.set(line.time, line.text);
    }
    return lines;
  }, [showTranslation, cacheEntry?.tLyrics]);
  const translation = activeText ? translations?.get(activeText.time) ?? "" : "";
  if (failed && onRetry) return <button type="button" onClick={onRetry}>歌词加载失败，点击重试</button>;
  if (failed) return <span role="status" className="text-xs opacity-70">歌词加载失败</span>;
  if (variant === "panel") {
    if (!lyrics.length) return <span role="status">{loading ? "正在加载歌词…" : "当前歌曲暂无歌词"}</span>;
    // Retain each line's DOM node while it moves past center. A seek outside this
    // five-line window mounts the destination directly, without playing catch-up.
    const center = Math.max(0, index);
    return (
      <div className="panel-lyrics" data-translated={Boolean(translation)}>
        {[-2, -1, 0, 1, 2].map(distance => {
          const position = center + distance;
          const line = lyrics[position];
          if (!line) return null;
          const active = distance === 0;
          const wordIndex = active ? line.words?.findLastIndex(word => word.time <= currentMs) ?? -1 : -1;
          return (
            <div key={position} className="panel-line" data-distance={distance}
              aria-hidden={Math.abs(distance) > 1} title={line.text}>
              <span className="panel-current-text" aria-label={line.text}>
                {line.words?.length ? line.words.map((word, i) => (
                  <span key={i} aria-hidden="true" data-state={i === wordIndex ? "active" : i < wordIndex ? "past" : "future"}>
                    {word.text}
                  </span>
                )) : line.text}
              </span>
              {active && translation && <small>{translation}</small>}
            </div>
          );
        })}
      </div>
    );
  }
  if (variant === "3d")
    return <div className="w-full"><TimedLyrics3D lines={lyrics} currentTime={currentTime} offsetMs={offset} className="text-primary w-full" />{translation && <div className="truncate text-center text-xs opacity-70" title={translation}>{translation}</div>}</div>;

  if (variant === "taskbar") {
    if (activeText) {
      return <TaskbarLine key={index} line={activeText} now={currentMs} end={lyrics[index + 1]?.time}
        translation={translation} mode={layout?.text ?? "original"} scroll={layout?.scroll ?? true} />;
    }
    const status = loading ? "正在加载歌词" : lyrics.length ? "等待歌词开始" : "当前歌曲暂无歌词";
    return <span className="taskbar-inline-no-lyric" title={status}>{fallbackTitle || status}</span>;
  }
  if (!activeText) return variant === "capsule" ? <div className="taskbar-capsule-fallback truncate">{fallbackTitle}</div> : <div className="h-4 w-full" />;

  return (
    <div className="text-primary w-full max-w-full text-center text-xs" title={activeText.text}>
      <div className="truncate">{variant === "capsule" && activeText.words ? (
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
