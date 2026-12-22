import { describe, expect, it } from "vitest";
import { activeLyric, parseTimedLyrics } from "./timing";

describe("authentic lyric timing", () => {
  it("uses actual timestamps and endpoint, retaining spaces", () => {
    const [line] = parseTimedLyrics("[00:01.00]<00:01.10>Hello <00:02.200>world<00:03.00>");
    expect(line.text).toBe("Hello world");
    expect(line.words).toEqual([
      { time: 1100, text: "Hello " },
      { time: 2200, text: "world" },
      { time: 3000, text: "" },
    ]);
  });
  it("does not invent word timing for line lyrics or repeated line tags", () => {
    expect(parseTimedLyrics("[00:01]ordinary")[0].words).toBeUndefined();
    expect(parseTimedLyrics("[00:01][00:04]<00:01>same")[1].words).toBeUndefined();
  });
  it("rejects backward and pre-line word times, strips markup on fallback", () => {
    for (const raw of ["[00:02]<00:01>A", "[00:01]<00:02>A<00:01>B"]) {
      const [line] = parseTimedLyrics(raw);
      expect(line.words).toBeUndefined();
      expect(line.text).not.toContain("<");
    }
  });
  it("handles missing lyrics, seeks, exact boundaries and offsets without timers", () => {
    expect(parseTimedLyrics(null)).toEqual([]);
    expect(parseTimedLyrics("[ar:author]\nplain text")).toEqual([]);
    const lines = parseTimedLyrics("[00:03]B\n[00:01]A");
    expect(activeLyric(lines, 999)).toBeUndefined();
    expect(activeLyric(lines, 3000)?.text).toBe("B");
    expect(activeLyric(lines, 1000)?.text).toBe("A");
    expect(activeLyric(lines, NaN)).toBeUndefined();
  });
});
