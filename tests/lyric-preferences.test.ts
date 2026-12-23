import { describe, expect, it } from "vitest";
import { patchLyricPreferences, readLyricPreferences, translatedLine } from "../src/components/current-lyric/preferences";
import { parseTimedLyrics } from "../src/components/timed-lyrics-3d/timing";

describe("source-backed per-track lyric preferences", () => {
  it("uses plain text and zero offset by default", () => expect(readLyricPreferences()).toEqual({ offset: 0, displayMode: "plain" }));
  it("preserves enhanced timing, translation, font and other tracks when updating", () => {
    const original = { lyrics: "[00:01.00]<00:01.00>Hello <00:01.50>world", tLyrics: "[00:01.00]你好", fontSize: 24 };
    const tracks = { one: original, two: { offset: 500 } };
    const updated = { ...tracks, one: patchLyricPreferences(tracks.one, { offset: -200, displayMode: "bilingual" }) };
    expect(updated.two).toBe(tracks.two);
    expect(updated.one.lyrics).toBe(original.lyrics);
    expect(updated.one.tLyrics).toBe(original.tLyrics);
    expect(updated.one.fontSize).toBe(24);
    expect(parseTimedLyrics(updated.one.lyrics)[0].words).toHaveLength(2);
    expect(readLyricPreferences(updated.one)).toEqual({ offset: -200, displayMode: "bilingual" });
  });
  it("never invents translation or drifts a stale translation into another line", () => {
    expect(translatedLine({ tLyrics: "[00:01.00]真实译文" }, 1000)).toBe("真实译文");
    expect(translatedLine({ tLyrics: "[00:01.00]真实译文" }, 2000)).toBe("");
    expect(translatedLine({}, 1000)).toBe("");
    expect(translatedLine({ tLyrics: "untimed" }, 1000)).toBe("");
  });
  it("normalizes corrupt and extreme offsets and retains mode during offset edits", () => {
    expect(readLyricPreferences({ offset: NaN }).offset).toBe(0);
    expect(patchLyricPreferences({ displayMode: "bilingual" }, { offset: 999999 })).toMatchObject({ offset: 60000, displayMode: "bilingual" });
  });
});
