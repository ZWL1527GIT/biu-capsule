import { describe, expect, it } from "vitest";
import type { PlayData } from "@/store/play-list";
import { parsePlaylist, planPlaylist, serializePlaylist } from "../src/pages/song-management/transfer";

const video = { id: "queued", type: "mv", bvid: "BV1234567890", cid: "12", title: "Part" } as const;
const audio = { id: "online", type: "audio", sid: 42, title: "Audio" } as const;
const local = {
  id: "local-old",
  type: "audio",
  source: "local",
  title: "Local",
  audioUrl: "file:///D:/secret/a.m4a",
} as const;
const scanned = {
  id: local.id,
  title: "Local",
  path: "D:\\secret\\a.m4a",
  dir: "D:\\secret",
  size: 3000,
  format: "m4a",
};
const moved = { ...scanned, id: "local-new", path: "E:\\Music\\A.M4A" };
const envelope = (songs: unknown[]) => JSON.stringify({ format: "biu-playlist", version: 1, songs });

describe("portable Biu playlist", () => {
  it("exports allowlisted references, not stored paths, cache URLs, credentials or binary content", () => {
    const rows: PlayData[] = [{ ...video, audioUrl: "https://test.invalid/cache?secret=private" }, audio, local];
    const result = serializePlaylist(rows, [scanned]);
    expect(result.exported).toBe(3);
    expect(result.text).not.toMatch(/file:|private|local-old|secret/);
    expect(parsePlaylist(result.text).songs).toEqual([
      { kind: "video", title: "Part", bvid: video.bvid, cid: "12" },
      { kind: "audio", title: "Audio", sid: 42 },
      { kind: "local", title: "Local", fileName: "a.m4a", size: 3000 },
    ]);
  });
  it("dedupes current/staged songs by media ID, preserving different explicit video pages", () => {
    const third = { kind: "video", bvid: video.bvid, cid: "13", title: "Different page" };
    const { songs } = parsePlaylist(
      envelope([
        { kind: "video", bvid: video.bvid, cid: "12", title: "Previously added" },
        third,
        third,
        { kind: "audio", sid: 42, title: "Existing" },
      ]),
    );
    expect(planPlaylist(songs, [video, audio], [])).toMatchObject({
      duplicate: 3,
      additions: [{ title: "Different page", cid: "13" }],
      unresolved: [],
    });
  });
  it("matches moved local files by normalized basename and size; refuses missing or ambiguous matches", () => {
    const { songs } = parsePlaylist(serializePlaylist([local], [scanned]).text);
    const { additions } = planPlaylist(songs, [], [moved]);
    expect(additions).toMatchObject([{ id: "local-new", audioUrl: "file:///E:/Music/A.M4A" }]);
    expect(planPlaylist(songs, additions, [moved]).duplicate).toBe(1);
    expect(planPlaylist(songs, [], [{ ...moved, size: 10 }]).unresolved).toMatchObject([{ reason: "missing" }]);
    expect(planPlaylist(songs, [], [moved, scanned]).unresolved).toMatchObject([{ reason: "ambiguous" }]);
  });
  it("rejects version mismatch, invalid records and untrusted local paths, never imports playback URLs", () => {
    expect(() => parsePlaylist('{"format":"biu-playlist","version":3,"songs":[]}')).toThrow();
    expect(
      parsePlaylist(
        envelope([
          { kind: "local", title: "Bad", fileName: "../bad.mp3", size: 2 },
          { kind: "audio", title: "Bad", sid: 0 },
          { kind: "video", title: "Good", bvid: video.bvid, audioUrl: "file:///private" },
        ]),
      ),
    ).toEqual({ invalid: 2, songs: [{ kind: "video", title: "Good", bvid: video.bvid, cid: undefined }] });
  });
});
