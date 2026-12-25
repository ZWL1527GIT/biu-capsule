import { ipcMain } from "electron";
import log from "electron-log";
import { parseFile } from "music-metadata";
import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";

import { appSettingsStore } from "../store";
import { verifyLocalDuplicates } from "./local-duplicates";
import { findDuplicateCandidates } from "../../src/pages/local-music/duplicates";

import { channel } from "./channel";

const exts = new Set([".mp3", ".flac", ".wav", ".m4a", ".aac", ".ogg", ".wma", ".aiff"]);

const fileId = (file: string) => crypto.createHash("md5").update(file.toLowerCase(), "utf8").digest("hex");

async function walk(dir: string, list: string[]) {
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const full = path.join(dir, entry.name);
      const ext = path.extname(entry.name).toLowerCase();
      if (exts.has(ext)) {
        list.push(full);
      }
    }
  } catch (err) {
    log.error("[local-music] walk error:", err);
  }
}

function toSafeTitle(filePath: string, metaTitle?: string) {
  if (metaTitle && metaTitle.trim()) return metaTitle.trim();
  return path.parse(filePath).name;
}

function isErrnoException(value: unknown): value is NodeJS.ErrnoException {
  return typeof value === "object" && value !== null && "code" in value;
}

export function registerLocalMusicHandlers() {
  const snapshots = new Map<number, LocalMusicItem[]>();
  const busy = new Set<number>();
  ipcMain.handle(channel.localMusic.duplicates, async event => {
    const id = event.sender.id;
    if (busy.has(id)) throw new Error("正在查重");
    const items = snapshots.get(id);
    if (!items) throw new Error("请先扫描音乐目录");
    busy.add(id);
    try {
      const candidates = findDuplicateCandidates(items);
      const dirs = appSettingsStore.get("appSettings")?.localMusicDirs ?? [];
      return await verifyLocalDuplicates(items.filter(item => candidates.has(item.id)), dirs);
    } finally {
      busy.delete(id);
    }
  });
  ipcMain.handle(channel.localMusic.scan, async (event, dirs: string[], fileIds?: string[], forLibrary = false) => {
    const result: LocalMusicItem[] = [];
    const sender = event.sender.id;
    // Only the library page owns the duplicate-check snapshot. A late scan cannot replace a newer one.
    const capture = forLibrary === true && fileIds === undefined;
    if (capture) {
      if (!snapshots.has(sender)) event.sender.once("destroyed", () => snapshots.delete(sender));
      snapshots.set(sender, result);
    }
    const seen = new Set<string>();
    if (!Array.isArray(dirs) || !dirs.length) return result;
    if (fileIds !== undefined && (!Array.isArray(fileIds) ||
      !fileIds.every(id => typeof id === "string" && /^[a-f0-9]{32}$/i.test(id)))) return result;
    const wanted = fileIds && new Set(fileIds);
    if (wanted?.size === 0) return result;
    try {
      for (const dir of dirs) {
        if (capture && snapshots.get(sender) !== result) return [];
        const files: string[] = [];
        await walk(dir, files);
        // Only direct, regular children are scanned. Filter before doing per-file filesystem I/O.
        const root = wanted ? await fsp.realpath(dir).catch(() => undefined) : undefined;
        for (const file of files) {
          try {
            if (capture && snapshots.get(sender) !== result) return [];
            if (wanted && root && !wanted.has(fileId(path.join(root, path.basename(file))))) continue;
            let canonicalPath = file;
            try {
              canonicalPath = await fsp.realpath(file);
            } catch (err) {
              log.error("[local-music] realpath error:", file, err);
            }
            const id = fileId(canonicalPath);
            // A saved playlist needs metadata only for its own files, even in a large directory.
            if (seen.has(id) || (wanted && !wanted.has(id))) continue;
            const stat = await fsp.stat(file);
            const meta = await parseFile(file).catch(() => null);
            const duration =
              meta?.format?.duration && Number.isFinite(meta.format.duration) ? meta.format.duration : undefined;
            const format = (path.extname(file).slice(1) || "").toLowerCase();
            seen.add(id);
            result.push({
              id,
              path: file,
              dir,
              title: toSafeTitle(file, meta?.common?.title),
              size: stat.size,
              format,
              duration,
              createdTime: stat.birthtimeMs || stat.mtimeMs,
            });
            if (wanted) {
              wanted.delete(id);
              if (!wanted.size) return result;
            }
          } catch (err) {
            log.error("[local-music] parse file error:", file, err);
          }
        }
      }
    } catch (err) {
      log.error("[local-music] scan error:", err);
    }
    return result;
  });

  ipcMain.handle(channel.localMusic.deleteFile, async (_, filePath: string) => {
    if (!filePath) return false;
    try {
      const stat = await fsp.stat(filePath);
      if (!stat.isFile()) return false;
      await fsp.unlink(filePath);
      return true;
    } catch (err) {
      if (isErrnoException(err) && err.code === "ENOENT") return false;
      log.error("[local-music] delete file error:", filePath, err);
      return false;
    }
  });
}
