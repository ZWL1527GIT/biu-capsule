import { app } from "electron";
import isDev from "electron-is-dev";
import log from "electron-log";
import ffmpeg from "fluent-ffmpeg";
import path from "node:path";

import { ELECTRON_ICON_BASE_PATH } from "@shared/path";

import { resolveFfmpegPath } from "./ffmpeg-path";
import { appSettingsStore } from "./store";

export const IconBase = isDev ? process.cwd() : process.resourcesPath;

export const getUserDataPath = () => {
  return isDev ? path.join(app.getPath("appData"), `biu-dev`) : app.getPath("userData");
};

export const getWindowIcon = () =>
  process.platform === "darwin"
    ? undefined
    : path.resolve(
        IconBase,
        ELECTRON_ICON_BASE_PATH,
        process.platform === "win32" ? (isDev ? "dev.ico" : "logo.ico") : "logo.png",
      );

export const fixFfmpegPath = () => {
  let configuredPath: string | undefined;
  try {
    configuredPath = appSettingsStore.get("appSettings")?.ffmpegPath;
  } catch (err) {
    log.error("Error reading ffmpeg path from settings:", err);
  }
  const file = resolveFfmpegPath({
    platform: process.platform,
    arch: process.arch,
    developmentRoot: isDev ? app.getAppPath() : undefined,
    resourcesRoot: isDev ? undefined : process.resourcesPath,
    configuredPath,
    environmentPath: process.env.FFMPEG_PATH,
    searchPath: process.env.PATH,
  });
  if (file) ffmpeg.setFfmpegPath(file);
  return file;
};

const entities = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
  nbsp: " ",
};

/**
 * 将包含 HTML 和特殊字符的字符串转换为合法的文件名
 */
export function sanitizeFilename(input?: string, replacement = "_") {
  if (!input) return "";

  const decoded = input.replace(/&([a-z0-9]+|#[0-9]{1,6}|#x[0-9a-f]{1,6});/gi, (match, entity) => {
    return entities[entity.toLowerCase()] || match;
  });

  const noHtml = decoded.replace(/<[^>]+>/g, "");

  // 替换 Windows/Linux 文件名非法字符
  // 非法集：\ / : * ? " < > | 以及控制字符
  // eslint-disable-next-line no-control-regex
  const illegalRe = /[\\/:*?"<>|\x00-\x1f\x80-\x9f]/g;
  const sanitized = noHtml.replace(illegalRe, replacement);

  return sanitized.replace(/\s+/g, " ").trim().replace(/\.$/, "").slice(0, 255); // 截断长度，防止文件名过长
}
