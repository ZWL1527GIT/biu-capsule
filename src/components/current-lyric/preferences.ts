import { parseTimedLyrics } from "../timed-lyrics-3d/timing";

export type LyricDisplayMode = "plain" | "bilingual";
export type LyricPreferences = { offset: number; displayMode: LyricDisplayMode };
export type LyricCacheEntry = MusicLyrics & { displayMode?: LyricDisplayMode };
export const normalizeOffset = (value: number) => Number.isFinite(value) ? Math.max(-60000, Math.min(60000, Math.round(value))) : 0;
export function readLyricPreferences(entry?: LyricCacheEntry): LyricPreferences {
  return { offset: normalizeOffset(entry?.offset ?? 0), displayMode: entry?.displayMode === "bilingual" ? "bilingual" : "plain" };
}
export function patchLyricPreferences(entry: LyricCacheEntry | undefined, patch: Partial<LyricPreferences>): LyricCacheEntry {
  const current = readLyricPreferences(entry);
  return { ...entry, ...current, ...patch, offset: normalizeOffset(patch.offset ?? current.offset), displayMode: patch.displayMode === "bilingual" ? "bilingual" : patch.displayMode === "plain" ? "plain" : current.displayMode };
}
/** Only pair explicit source translation at the exact original line timestamp. */
export function translatedLine(entry: LyricCacheEntry | undefined, time?: number): string {
  if (time === undefined) return "";
  return parseTimedLyrics(entry?.tLyrics).find(line => line.time === time)?.text ?? "";
}
