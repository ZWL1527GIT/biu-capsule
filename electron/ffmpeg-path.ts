import fs from "node:fs";
import path from "node:path";

interface RuntimePaths {
  platform: NodeJS.Platform;
  arch: string;
  developmentRoot?: string;
  resourcesRoot?: string;
  configuredPath?: string;
  environmentPath?: string;
  searchPath?: string;
}

export function resolveFfmpegPath(
  runtime: RuntimePaths,
  accessible = (file: string, bundled: boolean) => isExecutable(file, bundled, runtime.platform),
) {
  const win = runtime.platform === "win32";
  const paths = win ? path.win32 : path.posix;
  const command = win ? "ffmpeg.exe" : "ffmpeg";
  const bundledName = runtime.platform === "darwin"
    ? runtime.arch === "arm64" ? "ffmpeg-mac-arm64" : "ffmpeg-mac-x64"
    : runtime.platform === "linux" ? "ffmpeg-linux" : command;
  const roots = runtime.developmentRoot ? [runtime.developmentRoot] : runtime.resourcesRoot
    ? [runtime.resourcesRoot, paths.join(runtime.resourcesRoot, "app.asar.unpacked")] : [];
  const system = runtime.platform === "darwin" || runtime.platform === "linux"
    ? ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg", "/snap/bin/ffmpeg"] : [];
  const candidates = [
    { file: runtime.configuredPath, bundled: false },
    { file: runtime.environmentPath, bundled: false },
    ...system.map(file => ({ file, bundled: false })),
    ...roots.map(root => ({ file: paths.join(root, "electron", "ffmpeg", bundledName), bundled: true })),
    ...(runtime.searchPath?.split(paths.delimiter) ?? [])
      .filter(root => paths.isAbsolute(root))
      .map(root => ({ file: paths.join(root, command), bundled: false })),
  ];
  return candidates.find(({ file, bundled }) => typeof file === "string" &&
    paths.isAbsolute(file) && !file.split(/[\\/]/).some(part => /\.asar$/i.test(part)) &&
    accessible(file, bundled))?.file;
}

function isExecutable(file: string, bundled: boolean, platform: NodeJS.Platform) {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (platform === "win32") return true;
    try {
      fs.accessSync(file, fs.constants.X_OK);
    } catch {
      if (!bundled) return false;
      fs.chmodSync(file, 0o755);
      fs.accessSync(file, fs.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}
