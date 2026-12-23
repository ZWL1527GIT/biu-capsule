import ffmpeg from "fluent-ffmpeg";
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import path from "node:path";

import { fixFfmpegPath } from "../../utils";

export async function ensureAudioEncoder(audioFormat?: AudioDownloadFormat) {
  if (audioFormat !== "mp3") return;
  const executable = fixFfmpegPath();
  if (!executable) throw new Error("未找到 FFmpeg，请在系统设置中指定有效路径。");
  const { stdout } = await promisify(execFile)(executable, ["-hide_banner", "-encoders"], { windowsHide: true, timeout: 10000 });
  if (!/\blibmp3lame\b/.test(stdout)) throw new Error("当前 FFmpeg 不含 MP3 编码器 libmp3lame。请在系统设置中选择完整版 FFmpeg，或将下载音频格式改为保留原格式。");
}

interface ConvertOptions {
  outputFileType: MediaDownloadOutputFileType;
  audioFormat?: AudioDownloadFormat;
  /** 有些视频可能没有音频 */
  audioTempPath?: string;
  videoTempPath?: string;
  outputPath: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

const getAvailableOutputPath = (outputPath: string) => {
  if (!fs.existsSync(outputPath)) return outputPath;

  const parsed = path.parse(outputPath);
  const name = parsed.ext ? parsed.name : parsed.base;
  const ext = parsed.ext;

  for (let i = 1; i < 10000; i += 1) {
    const next = path.join(parsed.dir, `${name} (${i})${ext}`);
    if (!fs.existsSync(next)) return next;
  }

  throw new Error("Cannot find available output path");
};

export const convert = async ({
  audioTempPath,
  videoTempPath,
  outputPath,
  outputFileType,
  audioFormat = "source",
  onProgress,
  signal,
}: ConvertOptions): Promise<string> => {
  if (!fixFfmpegPath()) throw new Error("未找到 FFmpeg，请在设置 → 系统 → FFmpeg 路径选择有效的 ffmpeg.exe 后重试。");
  if (signal?.aborted) throw new Error("Aborted");
  if (outputFileType === "audio") await ensureAudioEncoder(audioFormat);
  if (outputFileType === "audio" && audioFormat === "mp3" && path.extname(outputPath).toLowerCase() !== ".mp3") {
    throw new Error("MP3 输出必须使用 .mp3 扩展名");
  }
  // Never expose partial output as a completed song or overwrite an existing file.
  const stagingPath = path.join(path.dirname(outputPath), `.biu-${randomUUID()}${path.extname(outputPath)}`);
  return new Promise((resolve, reject) => {
    const command = ffmpeg();

    const abort = () => command.kill("SIGKILL");
    signal?.addEventListener("abort", abort, { once: true });
    const cleanup = () => {
      signal?.removeEventListener("abort", abort);
      if (fs.existsSync(stagingPath)) fs.unlinkSync(stagingPath);
    };

    if (outputFileType === "video") {
      if (!videoTempPath) {
        cleanup(); return reject(new Error("Video conversion requires video temp path"));
      }

      command.input(videoTempPath);

      if (audioTempPath) {
        // ffmpeg -i video -i audio -c:v copy -c:a copy -shortest output
        command.input(audioTempPath);
        command.outputOptions(["-c:v copy", "-c:a copy", "-shortest"]);
      } else {
        // ffmpeg -i video -c:v copy output
        command.outputOptions(["-c:v copy"]);
      }
    } else {
      if (!audioTempPath) {
        cleanup(); return reject(new Error("Audio conversion requires audio temp path"));
      }
      // ffmpeg -i audio -c:a copy output
      command.input(audioTempPath);
      command.outputOptions(audioFormat === "mp3"
        ? ["-map 0:a:0", "-vn", "-c:a libmp3lame", "-b:a 320k", "-ar 44100", "-f mp3"]
        : ["-map 0:a:0", "-vn", "-c:a copy"]);
    }

    command.on("progress", progress => {
      if (onProgress && progress.percent) {
        onProgress(Math.round(progress.percent));
      }
    });

    command.on("error", err => {
      cleanup();
      reject(signal?.aborted ? new Error("Aborted") : /libmp3lame|Unknown encoder/i.test(err.message)
        ? new Error("当前 FFmpeg 不支持 MP3 编码器 libmp3lame，请选择包含该编码器的 FFmpeg，或改为保留原格式。") : err);
    });

    command.on("end", () => {
      try {
        if (signal?.aborted) throw new Error("Aborted");
        if (!fs.statSync(stagingPath).size) throw new Error("音频处理未生成有效文件，请重试");
        let finalOutputPath = getAvailableOutputPath(outputPath);
        for (;;) {
          try { fs.copyFileSync(stagingPath, finalOutputPath, fs.constants.COPYFILE_EXCL); break; }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
            finalOutputPath = getAvailableOutputPath(outputPath);
          }
        }
        cleanup();
        resolve(finalOutputPath);
      } catch (error) { cleanup(); reject(error); }
    });

    command.save(stagingPath);
  });
};
