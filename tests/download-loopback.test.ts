// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawnSync } from "node:child_process";

const fixture = vi.hoisted(() => ({ url: "", dir: "", output: "", exe: "" }));
vi.mock("electron", () => ({ app: { getAppPath: () => process.cwd(), getPath: () => fixture.output } }));
vi.mock("electron-is-dev", () => ({ default: true }));
vi.mock("electron-log", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("../electron/store", () => ({ mediaDownloadsStore: { store: {} }, appSettingsStore: {
  get: (key: string) => key === "appSettings" ? { ffmpegPath: fixture.exe } : key === "appSettings.downloadPath" ? fixture.output : undefined,
} }));
vi.mock("../electron/ipc/api/audio-stream-url", () => ({
  getAudioWebStreamUrl: async () => ({ data: { type: 0, cdns: [fixture.url] } }),
}));
vi.mock("../electron/ipc/api/dash-url", () => ({ getDashurl: () => { throw new Error("unexpected remote request"); } }));
vi.mock("../electron/ipc/api/web-interface-view", () => ({ getWebInterfaceView: () => { throw new Error("unexpected remote request"); } }));

// 0.25 seconds of generated mono silence, encoded with FFmpeg anullsrc to fragmented MP4 (AAC).
const audio = Buffer.from("AAAAIGZ0eXBpc29tAAACAGlzb21pc282aXNvMm1wNDEAAAK8bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAAAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAb90cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAFbbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAACsRAAAAABVxAAAAAAALWhkbHIAAAAAAAAAAHNvdW4AAAAAAAAAAAAAAABTb3VuZEhhbmRsZXIAAAABBm1pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAAynN0YmwAAAB+c3RzZAAAAAAAAAABAAAAbm1wNGEAAAAAAAAAAQAAAAAAAAAAAAEAEAAAAACsRAAAAAAANmVzZHMAAAAAA4CAgCUAAQAEgICAF0AVAAAAAAENiAABDYgFgICABRIIVuUABoCAgAECAAAAFGJ0cnQAAAAAAAENiAABDYgAAAAQc3R0cwAAAAAAAAAAAAAAEHN0c2MAAAAAAAAAAAAAABRzdHN6AAAAAAAAAAAAAAAAAAAAEHN0Y28AAAAAAAAAAAAAAChtdmV4AAAAIHRyZXgAAAAAAAAAAQAAAAEAAAAAAAAAAAAAAAAAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYxLjcuMTAzAAAAzG1vb2YAAAAQbWZoZAAAAAAAAAABAAAAtHRyYWYAAAAkdGZoZAAAADkAAAABAAAAAAAAAtwAAAQAAAAAFQIAAAAAAAAUdGZkdAEAAAAAAAAAAAAAAAAAAHR0cnVuAAADAQAAAAwAAADUAAAEAAAAABUAAAQAAAAABAAABAAAAAAEAAAEAAAAAAQAAAQAAAAABAAABAAAAAAEAAAEAAAAAAQAAAQAAAAABAAABAAAAAAEAAAEAAAAAAQAAAQAAAAABAAAAxEAAAAEAAAASW1kYXTeAgBMYXZjNjEuMTkuMTAxAAIwQA4BGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwAAAENtZnJhAAAAK3RmcmEBAAAAAAAAAQAAAAAAAAABAAAAAAAAAAAAAAAAAAAC3AEBAQAAABBtZnJvAAAAAAAAAEM=", "base64");
const requests: string[] = [];
const server = createServer((req, res) => {
  if (req.url !== "/audio") { res.writeHead(404).end(); return; }
  requests.push(req.method + " " + (req.headers.range ?? ""));
  if (req.method === "HEAD") {
    res.writeHead(200, { "Content-Length": audio.length, "Accept-Ranges": "bytes" }).end();
  } else if (req.method === "GET" && req.headers.range === `bytes=0-${audio.length - 1}`) {
    res.writeHead(206, { "Content-Length": audio.length, "Content-Range": `bytes 0-${audio.length - 1}/${audio.length}` }).end(audio);
  } else res.writeHead(416).end();
});
let Queue: typeof import("../electron/ipc/download/download-queue").DownloadQueue;
const supported = process.platform === "win32" || !!process.env.BIU_TEST_FFMPEG;

beforeAll(async () => {
  if (!supported) return;
  fixture.dir = fs.mkdtempSync(path.join(os.tmpdir(), "biu-loopback-test-"));
  fixture.output = path.join(fixture.dir, "output");
  fixture.exe = process.env.BIU_TEST_FFMPEG || path.resolve("electron/ffmpeg/ffmpeg.exe");
  vi.spyOn(os, "tmpdir").mockReturnValue(fixture.dir);
  ({ DownloadQueue: Queue } = await import("../electron/ipc/download/download-queue"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Missing loopback port");
  fixture.url = `http://127.0.0.1:${addr.port}/audio`;
});

afterAll(async () => {
  if (server.listening) {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
  if (fixture.dir) fs.rmSync(fixture.dir, { recursive: true, force: true });
});

it.skipIf(!supported)("downloads via real HTTP, recovers local postprocess failure without a second fetch, and preserves existing output", async () => {
  // Block the output path without touching the backend or the verified transferred data.
  fs.writeFileSync(fixture.output, "blocking test file");
  const queue = new Queue(() => null);
  queue.addTask({ outputFileType: "audio", title: "offline", sid: 42 });
  const row = () => queue.getTaskList()[0];
  await vi.waitFor(() => expect(row()).toMatchObject({ status: "failed", downloadProgress: 100, mergeProgress: 100, totalBytes: audio.length, savePath: undefined }), 1500);
  expect(requests).toEqual(["HEAD ", `GET bytes=0-${audio.length - 1}`]);
  expect(fs.readFileSync(fixture.output, "utf8")).toBe("blocking test file");
  fs.unlinkSync(fixture.output);
  fs.mkdirSync(fixture.output);
  const existing = path.join(fixture.output, "offline.m4a");
  fs.writeFileSync(existing, "existing file");
  expect(queue.retryTasks([row().id])).toEqual({ queued: 1, skipped: 0, failed: 0 });
  await vi.waitFor(() => expect(row()).toMatchObject({
    status: "completed", downloadProgress: 100, mergeProgress: 100, convertProgress: 100,
    totalBytes: audio.length, audioFormat: "source", error: undefined,
  }), 10000);
  expect(requests).toHaveLength(2);
  expect(fs.readFileSync(existing, "utf8")).toBe("existing file");
  const output = row().savePath!;
  expect(path.basename(output)).toBe("offline (1).m4a");
  expect(fs.readFileSync(output).subarray(4, 8).toString()).toBe("ftyp");
  const parsed = spawnSync(fixture.exe, ["-hide_banner", "-i", output], { encoding:"utf8", windowsHide:true });
  expect(parsed.stderr).toMatch(/Audio: aac/);
  expect(fs.existsSync(path.join(fixture.dir, "biu-temp-downloader", row().id))).toBe(false);
});

it.skipIf(process.platform !== "win32" || !!process.env.BIU_TEST_FFMPEG)("rejects missing MP3 encoder before requesting media", async () => {
  const expected = requests.length;
  const queue = new Queue(() => null);
  queue.addTask({ outputFileType:"audio", audioFormat:"mp3", title:"blocked-mp3", sid:42 });
  await vi.waitFor(() => expect(queue.getTaskList()[0]).toMatchObject({
    status:"failed", error: expect.stringContaining("libmp3lame"), downloadProgress:0,
  }));
  expect(requests).toHaveLength(expected);
});

it.skipIf(!process.env.BIU_TEST_FFMPEG)("downloads loopback audio directly to MP3 without overwriting", async () => {
  const queue = new Queue(() => null);
  fs.mkdirSync(fixture.output, {recursive:true});
  const existing=path.join(fixture.output,'mp3-fixture.mp3');
  fs.writeFileSync(existing,'keep');
  queue.addTask({outputFileType:'audio',audioFormat:'mp3',title:'mp3-fixture',sid:42});
  await vi.waitFor(()=>expect(queue.getTaskList()[0].status).toBe('completed'),10000);
  const output=queue.getTaskList()[0].savePath!;
  expect(path.basename(output)).toBe('mp3-fixture (1).mp3');
  expect(fs.readFileSync(existing,'utf8')).toBe('keep');
  const parsed=spawnSync(fixture.exe,['-hide_banner','-i',output],{encoding:'utf8',windowsHide:true});
  expect(parsed.stderr).toMatch(/Audio: mp3/);
  expect(parsed.stderr).toMatch(/320 kb\/s/);
});