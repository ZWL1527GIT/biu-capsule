import fs from "node:fs";
import path from "node:path";

type MergedSpec = {
  id: string;
  outputFileType: MediaDownloadOutputFileType;
  audioFormat?: AudioDownloadFormat;
  audioTotalBytes: number;
  videoTotalBytes: number;
  bvid?: string;
  cid?: string | number;
  sid?: string | number;
};

export function mergedPaths(root: string, task: MergedSpec) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(task.id)) return;
  const dir = path.join(root, task.id);
  return { dir, marker: path.join(dir, "merged-ready.json"), audio: path.join(dir, "audio.m4s"), video: path.join(dir, "video.m4s") };
}

function checked(root: string, task: MergedSpec) {
  const paths = mergedPaths(root, task);
  if (!paths || !fs.lstatSync(root).isDirectory() || !fs.lstatSync(paths.dir).isDirectory()) return;
  const { audioTotalBytes: audio, videoTotalBytes: video } = task;
  if (![audio, video].every(n => Number.isSafeInteger(n) && n >= 0)) return;
  if (task.outputFileType === "audio" ? audio <= 0 || video !== 0 : video <= 0) return;
  for (const [file, bytes] of [[paths.audio, audio], [paths.video, video]] as const) {
    if (!bytes) continue;
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size !== bytes) return;
  }
  const manifest = JSON.stringify([1, task.id, task.outputFileType, task.audioFormat ?? "source", task.bvid, task.cid, task.sid, audio, video]);
  return { paths, manifest };
}

export function saveMergedCheckpoint(root: string, task: MergedSpec) {
  const state = checked(root, task);
  if (!state) return;
  const temp = state.paths.marker + ".tmp";
  fs.writeFileSync(temp, state.manifest, { flag: "wx" });
  fs.renameSync(temp, state.paths.marker);
}

export function readMergedCheckpoint(root: string, task: MergedSpec) {
  try {
    const state = checked(root, task);
    if (!state) return;
    const stat = fs.lstatSync(state.paths.marker);
    if (!stat.isFile() || stat.size !== Buffer.byteLength(state.manifest)) return;
    if (fs.readFileSync(state.paths.marker, "utf8") === state.manifest) return state.paths;
  } catch { /* legacy/missing/corrupt data must not be reused */ }
}

export function discardMergedStreams(root: string, task: MergedSpec) {
  const p = mergedPaths(root, task);
  if (!p || !fs.existsSync(p.dir)) return;
  if (!fs.lstatSync(root).isDirectory() || !fs.lstatSync(p.dir).isDirectory()) {
    throw new Error("Invalid download temporary directory");
  }
  for (const file of [p.marker, p.marker + ".tmp", p.audio, p.video]) fs.rmSync(file, { force: true });
}
