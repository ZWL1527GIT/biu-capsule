// @vitest-environment node
import { expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";

const { start, getVideoPages, store } = vi.hoisted(() => ({ start: vi.fn(), getVideoPages: vi.fn(), store: {} as Record<string, MediaDownloadTask> }));
vi.mock("../electron/store", () => ({ mediaDownloadsStore: { store }, appSettingsStore: {} }));
vi.mock("../electron/ipc/download/utils", () => ({ getVideoPages }));
vi.mock("../electron/ipc/download/download-core", () => ({ DownloadCore: class extends EventEmitter {
  constructor(task: MediaDownloadTask) { super(); Object.assign(this, task); }
  start = () => start(this);
  resume = () => start(this);
} }));
import { DownloadQueue } from "../electron/ipc/download/download-queue";

const task = (id: string, status: MediaDownloadStatus): MediaDownloadTask => ({
  id, status, outputFileType: "audio", audioFormat: "mp3", title: id, downloadProgress: 100, mergeProgress: 100,
});
it("queues only unique current failed IDs and preserves successful transfer state and format", async () => {
  Object.assign(store, { a: task("a","failed"), b: task("b","failed"), c: task("c","downloading"), d: task("d","completed"), e: task("e","waiting") });
  const queue = new DownloadQueue(() => null);
  expect(queue.retryTasks(["a","a","b","c","d","e","absent"])).toEqual({ queued:2, skipped:5, failed:0 });
  expect(queue.retryTasks(["a","b"])).toEqual({ queued:0, skipped:2, failed:0 });
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
  expect(start.mock.calls.map(([row]) => row.id)).toEqual(["a","b"]);
  expect(start.mock.calls[0][0]).toMatchObject({ audioFormat:"mp3", downloadProgress:100, mergeProgress:100 });
});
it("page lookup failure returns to failed state, without automatically retrying", async () => {
  store.missing = { ...task("missing", "failed"), bvid:"BV1234567890" };
  getVideoPages.mockRejectedValueOnce(new Error("verification required"));
  const queue = new DownloadQueue(() => null);
  expect(queue.retryTasks(["missing"]).queued).toBe(1);
  await vi.waitFor(() => expect(queue.getTaskList().find(row => row.id === "missing")).toMatchObject({ status:"failed", error:"verification required" }));
  expect(getVideoPages).toHaveBeenCalledTimes(1);
  expect(start).not.toHaveBeenCalled();
});

it("explicit source retry changes failed audio only and skips a matching active target", async () => {
  Object.assign(store, {
    x: {...task("x","failed"), bvid:"BV1234567890",cid:1},
    y: {...task("y","failed"), bvid:"BV1234567890",cid:2},
    z: {...task("z","waiting"), bvid:"BV1234567890",cid:2,audioFormat:"source"},
    v: {...task("v","failed"),outputFileType:"video"}
  });
  const queue = new DownloadQueue(() => null);
  expect(queue.retryTasks(["x","x","y","v"],"source")).toEqual({queued:1,skipped:3,failed:0});
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(start.mock.calls[0][0]).toMatchObject({id:"x",audioFormat:"source"});
  expect(queue.getTaskList().find(t=>t.id==="y")?.audioFormat).toBe("mp3");
});

it("restores paused tasks without auto downloading and ignores repeated resume clicks",async()=>{
 store.paused=task("paused","downloadPaused");
 const queue=new DownloadQueue(()=>null);
 expect(start).not.toHaveBeenCalled();
 queue.resumeTask("paused");queue.resumeTask("paused");
 await vi.waitFor(()=>expect(start).toHaveBeenCalledTimes(1));
});
it("resume lookup failures are reported instead of becoming unhandled rejections",async()=>{
 store.resumeMissing={...task("resumeMissing","downloadPaused"),bvid:"BV1234567890"};
 getVideoPages.mockRejectedValueOnce(new Error("offline fixture"));
 const queue=new DownloadQueue(()=>null);
 queue.resumeTask("resumeMissing");
 await vi.waitFor(()=>expect(queue.getTaskList().find(t=>t.id==="resumeMissing")).toMatchObject({status:"failed",error:"offline fixture"}));
 expect(start).not.toHaveBeenCalled();
});
