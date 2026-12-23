// @vitest-environment node
import { afterAll, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const { transfer, convert } = vi.hoisted(() => ({ transfer: vi.fn(), convert: vi.fn() }));
vi.mock("electron-log", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("electron", () => ({ app: { getPath: vi.fn() } }));
vi.mock("../electron/store", () => ({ appSettingsStore: { get: vi.fn() } }));
vi.mock("../electron/utils", () => ({ sanitizeFilename: (s: string) => s, fixFfmpegPath: () => "fixture" }));
vi.mock("../electron/network/user-agent", () => ({ UserAgent: "fixture" }));
vi.mock("../electron/ipc/api/audio-stream-url", () => ({ getAudioWebStreamUrl: transfer }));
vi.mock("../electron/ipc/api/dash-url", () => ({ getDashurl: transfer }));
vi.mock("../electron/ipc/download/utils", () => ({ ensureDir: async (p: string) => fs.mkdirSync(p, { recursive: true }), isUrlValid: () => false, removeDirOrFile: async (p:string) => fs.rmSync(p,{recursive:true,force:true}) }));
vi.mock("../electron/ipc/download/ffmpeg-processor", () => ({ convert, ensureAudioEncoder: async () => {} }));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "biu-checkpoint-test-"));
vi.spyOn(os,"tmpdir").mockReturnValue(dir);
const { DownloadCore } = await import("../electron/ipc/download/download-core");
const { mergedPaths, readMergedCheckpoint, saveMergedCheckpoint } = await import("../electron/ipc/download/merged-checkpoint");
const root = path.join(dir,"biu-temp-downloader");
afterAll(() => fs.rmSync(dir,{recursive:true,force:true}));

function task() {
  return new DownloadCore({ id:randomUUID(), title:"fixture", saveDir:dir, sid:42, status:"waiting", outputFileType:"audio", audioTotalBytes:4 });
}
async function merged() {
  const core = task(), paths = mergedPaths(root,core)!;
  core.tempDir = paths.dir; core.audioTempPath = paths.audio;
  fs.mkdirSync(paths.dir,{recursive:true});
  fs.writeFileSync(path.join(paths.dir,"audio.part1"), "test");
  core.chunks = [{type:"audio",name:"audio.part1",start:0,end:3,done:true}];
  await (core as any).mergeChunks();
  expect(fs.existsSync(paths.marker)).toBe(true);
  return {core,paths};
}
it("retries failed processing from verified local streams without acquiring URLs, then cleans checkpoint", async () => {
  const {core,paths}=await merged();
  convert.mockRejectedValueOnce(new Error("processing failed"));
  await core.start();
  expect(core.status).toBe("failed");
  expect(fs.readFileSync(paths.audio,"utf8")).toBe("test");
  convert.mockImplementationOnce(async ({audioTempPath,outputPath}) => {
    expect(fs.readFileSync(audioTempPath,"utf8")).toBe("test");
    return outputPath;
  });
  const restored = new DownloadCore({ id:core.id, title:core.title, sid:core.sid, saveDir:dir, outputFileType:"audio", audioTotalBytes:4, status:"waiting" });
  await restored.start();
  expect(restored.status).toBe("completed");
  expect(transfer).not.toHaveBeenCalled();
  expect(fs.existsSync(paths.dir)).toBe(false);
});
it.each(["missing marker","truncated input","different task metadata"])("falls back to regular acquisition for %s", async mode => {
  const {core,paths}=await merged();
  if (mode === "missing marker") fs.unlinkSync(paths.marker);
  else if (mode === "truncated input") fs.writeFileSync(paths.audio,"bad");
  else core.sid=43;
  transfer.mockRejectedValueOnce(new Error("fixture network stopped"));
  await core.start();
  expect(transfer).toHaveBeenCalledTimes(1);
  expect(convert).not.toHaveBeenCalled();
  expect(core.error).toBe("fixture network stopped");
});
it("explicit cancel removes only this task's checked files; siblings remain", async () => {
  const first=await merged(), second=await merged();
  await first.core.cancel();
  expect(fs.existsSync(first.paths.dir)).toBe(false);
  expect(fs.existsSync(second.paths.marker)).toBe(true);
});

it("an already-aborted retry does not acquire streams, convert, or erase its checkpoint", async () => {
  const {core,paths}=await merged();
  core.abortSignal=AbortSignal.abort();
  await core.start();
  expect(convert).not.toHaveBeenCalled();
  expect(transfer).not.toHaveBeenCalled();
  expect(fs.existsSync(paths.marker)).toBe(true);
});
it("canceling a never-started task never erases the shared downloader root", async () => {
  const active=await merged();
  await task().cancel();
  expect(fs.existsSync(active.paths.marker)).toBe(true);
});

it("video checkpoints require both expected streams, but also support genuinely silent video", () => {
  const spec = {id:randomUUID(), outputFileType:"video" as const, audioTotalBytes:3, videoTotalBytes:5};
  const paths=mergedPaths(root,spec)!;
  fs.mkdirSync(paths.dir,{recursive:true});
  fs.writeFileSync(paths.audio,"aac"); fs.writeFileSync(paths.video,"video");
  saveMergedCheckpoint(root,spec);
  expect(readMergedCheckpoint(root,spec)).toEqual(paths);
  fs.unlinkSync(paths.audio);
  expect(readMergedCheckpoint(root,spec)).toBeUndefined();
  const silent = {...spec,audioTotalBytes:0};
  saveMergedCheckpoint(root,silent);
  expect(readMergedCheckpoint(root,silent)).toEqual(paths);
});
