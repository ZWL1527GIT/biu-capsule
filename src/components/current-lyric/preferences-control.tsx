import { useEffect, useState } from "react";
import { StoreNameMap } from "@shared/store";
import { parseTimedLyrics } from "../timed-lyrics-3d/timing";
import { notifyLyricsChanged, useLyricChanges } from "./changes";
import { patchLyricPreferences, readLyricPreferences, type LyricCacheEntry, type LyricPreferences } from "./preferences";

/** Call onChange after successful save to refresh SyncedLyric's revision. */
export function LyricPreferenceControls({ bvid, cid, revision = 0, onChange }: { bvid?: string; cid?: string; revision?: number; onChange?: () => void }) {
  const cacheRevision = useLyricChanges(bvid, cid);
  const key = bvid && cid ? `${bvid}-${cid}` : "";
  const [entry, setEntry] = useState<LyricCacheEntry>();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let canceled = false;
    setEntry(undefined); setReady(false); setError("");
    if (key) void window.electron.getStore(StoreNameMap.LyricsCache).then(store => {
      if (!canceled) { setEntry(store?.[key]); setReady(true); }
    }).catch(() => { if (!canceled) setError("歌词设置读取失败"); });
    return () => { canceled = true; };
  }, [key, revision, cacheRevision]);
  const preferences = readLyricPreferences(entry);
  const hasTranslation = parseTimedLyrics(entry?.tLyrics).length > 0;
  const save = async (patch: Partial<LyricPreferences>) => {
    if (!key || !ready || saving) return;
    setSaving(true); setError("");
    try {
      const store = await window.electron.getStore(StoreNameMap.LyricsCache);
      const updated = patchLyricPreferences(store?.[key], patch);
      await window.electron.setStore(StoreNameMap.LyricsCache, { [key]: updated });
      notifyLyricsChanged(key);
      setEntry(updated); onChange?.();
    } catch { setError("歌词设置保存失败"); }
    finally { setSaving(false); }
  };
  return <fieldset disabled={!ready || saving} className="flex flex-wrap items-center gap-2 text-xs">
    <legend>当前歌曲歌词设置</legend>
    <label>显示 <select aria-label="歌词显示模式" value={preferences.displayMode} onChange={e => void save({ displayMode: e.target.value === "bilingual" ? "bilingual" : "plain" })}>
      <option value="plain">原文</option><option value="bilingual" disabled={!hasTranslation}>双语{!hasTranslation ? "（来源无译文）" : ""}</option>
    </select></label>
    <button type="button" onClick={() => void save({ offset: preferences.offset - 100 })}>延后 0.1 秒</button>
    <output aria-label="当前歌曲歌词偏移">{preferences.offset} ms</output>
    <button type="button" onClick={() => void save({ offset: preferences.offset + 100 })}>提前 0.1 秒</button>
    <button type="button" onClick={() => void save({ offset: 0 })}>重置偏移</button>
    <span>音译：当前来源未提供</span>
    {error && <span role="alert">{error}</span>}
  </fieldset>;
}
