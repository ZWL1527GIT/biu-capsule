import { expect, it, vi } from "vitest";
import type { PlayData } from "@/store/play-list";
import { planBatchDownload } from "../src/components/playlist-panel/batch-download";

const video = { id: "v1", type: "mv", title: "Video", bvid: "BV1234567890", cid: "11" } as const;
const audio = { id: "random-queue-identifier", type: "audio", title: "Audio", sid: 42 } as const;
const local = { id: "local", type: "audio", source: "local", title: "Local file" } as const;

it("uses selected BVID + exact CID or true SID, dedupes by format, and skips local files", async () => {
  const resolve = vi.fn(async () => 999);
  const rows = [video, { ...video, id:"another", cid:"12" }, video, audio, local];
  const result = await planBatchDownload(rows, "audio", [{
    title: "Already there", outputFileType: "audio", bvid: video.bvid, cid: 11,
  }], resolve);
  expect(result.tasks).toMatchObject([{ bvid: video.bvid, cid: "12" }, { sid: "42" }]);
  expect(result.skipped).toEqual({ local: 1, incompatible: 0, unresolved: 0, duplicate: 2 });
  expect(resolve).not.toHaveBeenCalled();
  const videoResult = await planBatchDownload(rows, "video", [], resolve);
  expect(videoResult.tasks.map(x=>x.cid)).toEqual(["11", "12"]);
  expect(videoResult.skipped.incompatible).toBe(1);
});

it("fails closed on unknown/ambiguous parts and validates source identifiers", async () => {
  const first = { ...video, bvid: "BVAa34567890", cid: undefined };
  const second = { ...video, bvid: "BVAb34567890", cid: undefined };
  const third = { ...video, bvid: "BVAc34567890", cid: "invalid" };
  const rows: PlayData[] = [first, first, second, third, { ...audio, sid: -5 }, { ...video, bvid: "invalid" }];
  const resolve = vi.fn(async (bvid: string) => bvid === first.bvid ? 12 : undefined);
  const result = await planBatchDownload(rows, "audio", [], resolve);
  expect(result.tasks).toMatchObject([{ bvid: first.bvid, cid: "12" }]);
  expect(result.skipped).toEqual({ local: 0, incompatible: 0, unresolved: 4, duplicate: 1 });
  expect(resolve.mock.calls).toEqual([[first.bvid], [second.bvid]]);
});

it("does not add anything for no selection or for a fully queued selection", async () => {
  const resolve = vi.fn(async () => 999);
  expect(await planBatchDownload([], "audio", [], resolve)).toMatchObject({tasks:[]});
  const duplicate = await planBatchDownload([audio], "audio", [{ outputFileType:"audio", title:"Already queued",sid:"42" }], resolve);
  expect(duplicate).toMatchObject({tasks:[],skipped:{duplicate:1}});
});

it("MP3 and source tasks have distinct identity while repeated same-format selections dedupe", async () => {
  const source = { outputFileType: "audio" as const, title: audio.title, sid: audio.sid };
  const mp3 = { ...source, audioFormat: "mp3" as const };
  const result = await planBatchDownload([audio, audio], "audio", [source], async () => undefined, "mp3");
  expect(result.tasks).toMatchObject([{ sid: "42", audioFormat: "mp3" }]);
  expect(result.skipped.duplicate).toBe(1);
  expect((await planBatchDownload([audio], "audio", [mp3], async () => undefined, "mp3")).tasks).toEqual([]);
  expect((await planBatchDownload([audio], "audio", [mp3], async () => undefined)).tasks).toHaveLength(1);
});
