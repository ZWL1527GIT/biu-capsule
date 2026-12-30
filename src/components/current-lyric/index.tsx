import { useEffect, useMemo, useRef, useState } from "react";

import type { TaskbarLayout } from "@shared/taskbar-layout";
import { PanelLines } from "./panel-lines";
import { TaskbarLine } from "./taskbar-line";

import { usePlayList } from "@/store/play-list";
import { usePlayProgress } from "@/store/play-progress";
import { StoreNameMap } from "@shared/store";

import { loadLyricLines } from "../lyrics/get-lyrics";
import { TimedLyrics3D, parseTimedLyrics, type TimedLyricLine } from "../timed-lyrics-3d";
import { cueIndexAt } from "../timed-lyrics-3d/timing";

import { useLyricChanges } from "./changes";
import { readLyricPreferences, type LyricCacheEntry } from "./preferences";
export { LyricPreferenceControls } from "./preferences-control";

export type LyricTrack = { bvid?: string; aid?: string; cid?: string; variant?: "flat" | "3d" | "capsule" | "taskbar" | "panel"; revision?: number; fallbackTitle?: string };

type SyncedLyricProps = LyricTrack & {
  onRetry?: () => void;
  onSeek?: (seconds: number) => void;
  layout?: TaskbarLayout;
};

type LyricSnapshot = {
  lyrics: TimedLyricLine[];
  cacheEntry?: LyricCacheEntry;
  failed?: boolean;
};

// A queue entry can switch to a different part without changing its playId.
// Reset before the first paint of a new source, never on a preference update.
export function SyncedLyric(props: SyncedLyricProps) {
  const { bvid, aid, cid } = props;
  return <TrackLyrics key={JSON.stringify([bvid, aid, cid])} {...props} />;
}

function TrackLyrics({ bvid, aid, cid, variant = "flat", revision = 0, fallbackTitle, onRetry, layout, onSeek }: SyncedLyricProps) {
  const cacheRevision = useLyricChanges(bvid, cid);
  const currentTime = usePlayProgress(s => s.currentTime);
  const cidNumber = Number(cid);
  const validCid = Number.isFinite(cidNumber) && cidNumber > 0;
  const [snapshot, setSnapshot] = useState<LyricSnapshot>();
  const source = useRef<{
    cacheEntry?: LyricCacheEntry;
    revision: number;
    lines: Promise<TimedLyricLine[]>;
  } | undefined>(undefined);

  useEffect(() => {
    if (!validCid) return;
    let canceled = false;
    setSnapshot(current => current?.failed ? undefined : current);

    const load = async () => {
      try {
        const store = await window.electron.getStore(StoreNameMap.LyricsCache).catch(() => null);
        if (canceled) return;
        // A transient IPC failure is different from the user clearing the entry.
        const previous = source.current;
        const cacheEntry = store === null ? previous?.cacheEntry : store?.[`${bvid}-${cid}`];
        // Offset, font and translation edits share the same parsed lines or in-flight
        // subtitle request. An explicit retry always starts a fresh request.
        const lines = previous && previous.revision === revision && previous.cacheEntry?.lyrics === cacheEntry?.lyrics
          ? previous.lines
          : loadLyricLines(cidNumber, bvid, aid, cacheEntry?.lyrics);
        source.current = { cacheEntry, revision, lines };
        const lyrics = await lines;
        if (!canceled) setSnapshot({ lyrics, cacheEntry });
      } catch {
        if (canceled) return;
        source.current = undefined;
        setSnapshot({ lyrics: [], failed: true });
      }
    };

    void load();
    return () => {
      canceled = true;
    };
  }, [aid, bvid, cid, cidNumber, validCid, revision, cacheRevision]);

  const { lyrics = [], cacheEntry, failed } = snapshot ?? {};
  const loading = validCid && !snapshot;
  const { offset, displayMode } = readLyricPreferences(cacheEntry);
  const currentMs = Math.round(currentTime * 1000) + offset;

  const showTranslation = variant === "taskbar"
    ? layout?.text === "bilingual" || layout?.text === "translated"
    : displayMode === "bilingual" || (variant === "panel" && (layout?.text === "bilingual" || layout?.text === "translated"));
  const translations = useMemo(() => {
    if (!showTranslation) return;
    const lines = new Map<number, TimedLyricLine>();
    for (const line of parseTimedLyrics(cacheEntry?.tLyrics)) {
      if (!lines.has(line.time)) lines.set(line.time, line);
    }
    return lines;
  }, [showTranslation, cacheEntry?.tLyrics]);
  if (failed && onRetry) return <button type="button" onClick={onRetry}>歌词加载失败，点击重试</button>;
  if (failed) return <span role="status" className="text-xs opacity-70">歌词加载失败</span>;
  if (variant === "panel") {
    if (!lyrics.length) return <span role="status" className={loading ? "lyric-loading" : undefined}>{loading ? "正在加载歌词…" : "当前歌曲暂无歌词"}</span>;
    return <PanelLines lyrics={lyrics} now={currentMs} offset={offset}
      translations={translations} layout={layout} onSeek={onSeek} />;
  }
  if (variant === "3d") {
    if (!lyrics.length) return <p role="status" className={loading ? "focus-empty lyric-loading" : "focus-empty"}>{loading ? "正在加载歌词…" : "当前歌曲暂无歌词"}</p>;
    return <TimedLyrics3D lines={lyrics} currentTime={currentTime} offsetMs={offset}
      translations={translations} onSeek={onSeek} />;
  }

  const index = cueIndexAt(lyrics, currentMs);
  const activeText = lyrics[index];
  const translation = activeText ? translations?.get(activeText.time) : undefined;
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
            <span key={index} aria-hidden="true" data-reached={word.time <= currentMs}>{word.text}</span>
          ))}
        </span>
      ) : activeText.text}</div>
      {variant !== "capsule" && translation && <div className="truncate opacity-70">{translation.text}</div>}
    </div>
  );
}

const CurrentLyric = () => {
  const playItem = usePlayList(s => s.getPlayItem());
  return <SyncedLyric key={playItem?.id} bvid={playItem?.bvid} aid={playItem?.aid} cid={playItem?.cid} />;
};

export default CurrentLyric;
