import { dialog, ipcMain, shell } from "electron";

import type { IpcHandlerProps } from "./types";

import { channel } from "./channel";
import { DownloadQueue } from "./download/download-queue";

import { appSettingsStore } from "../store";
import { ensureAudioEncoder } from "./download/ffmpeg-processor";

export async function prepareDownloads(tasks: MediaDownloadInfo[]): Promise<MediaDownloadInfo[]> {
  const preferred = appSettingsStore.get("appSettings.downloadAudioFormat") === "mp3" ? "mp3" : "source";
  const resolved = tasks.map(task => ({ ...task, audioFormat: task.outputFileType === "audio" ? task.audioFormat ?? preferred : "source" as AudioDownloadFormat }));
  if (resolved.some(task => task.outputFileType === "audio" && task.audioFormat === "mp3")) {
    try { await ensureAudioEncoder("mp3"); }
    catch (error) {
      await dialog.showMessageBox({ type: "warning", title: "无法开始 MP3 下载", message: "当前 FFmpeg 无法转换 MP3，本批任务尚未加入队列。",
        detail: "请在设置 → 系统中选择支持 libmp3lame 的完整版 FFmpeg，或将音频格式改为保留原格式后重新发起下载。" });
      throw error;
    }
  }
  return resolved;
}

import fs from "node:fs";
import path from "node:path";
export function revealDownload(task?: MediaDownloadTask) {
  if (!task || task.status !== "completed" || !task.savePath) throw new Error("任务尚未完成，无法定位文件");
  if (!path.isAbsolute(task.savePath) || !fs.existsSync(task.savePath) || !fs.statSync(task.savePath).isFile())
    throw new Error("文件已移动或删除，请检查下载目录");
  shell.showItemInFolder(task.savePath);
  return true;
}
let downloadQueue: DownloadQueue;

export function registerDownloadHandlers({ getMainWindow }: IpcHandlerProps) {
  downloadQueue = new DownloadQueue(getMainWindow);

  ipcMain.handle(channel.download.reveal, (_, id: string) => revealDownload(downloadQueue.getTaskList().find(task => task.id === id)));

  ipcMain.handle(channel.download.getList, async () => {
    return downloadQueue.getTaskList();
  });

  ipcMain.handle(channel.download.add, async (_, task: MediaDownloadTask) => {
    return downloadQueue.addTask((await prepareDownloads([task]))[0]);
  });

  ipcMain.handle(channel.download.addList, async (_, tasks: MediaDownloadTask[]) => {
    return downloadQueue.addTasks(await prepareDownloads(tasks));
  });

  ipcMain.handle(channel.download.pause, async (_, id: string) => {
    downloadQueue.pauseTask(id);
  });

  ipcMain.handle(channel.download.resume, async (_, id: string) => {
    downloadQueue.resumeTask(id);
  });

  ipcMain.handle(channel.download.cancel, async (_, id: string) => {
    await downloadQueue.cancelTask(id);
  });

  ipcMain.handle(channel.download.retry, async (_, ids: string | string[], audioFormat?: AudioDownloadFormat) => {
    if (audioFormat !== undefined && audioFormat !== "source" && audioFormat !== "mp3") throw new Error("Invalid audio format");
    const requested = typeof ids === "string" ? [ids] : ids;
    if (!Array.isArray(requested) || !requested.every(id => typeof id === "string")) {
      throw new Error("无效的下载任务编号");
    }
    const selected = new Set(requested);
    await prepareDownloads(downloadQueue.getTaskList()
      .filter(task => selected.has(task.id) && task.status === "failed" && (!audioFormat || task.outputFileType === "audio"))
      .map(task => ({ ...task, audioFormat: audioFormat ?? task.audioFormat ?? "source" })));
    return downloadQueue.retryTasks(requested, audioFormat);
  });

  ipcMain.handle(channel.download.clear, async () => {
    await downloadQueue.clearTasks();
  });
}

export function quitAndSaveTasks() {
  downloadQueue.quitAndSave();
}
