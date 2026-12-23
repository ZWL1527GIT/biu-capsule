import { describe, expect, it, vi } from "vitest";
import { resolveFfmpegPath } from "../electron/ffmpeg-path";

describe("FFmpeg executable paths", () => {
  const packaged = { platform: "win32", arch: "x64", resourcesRoot: "D:\\Biu-Test\\resources" } as const;
  it("prefers an accessible explicit executable, then the external packaged copy", () => {
    const custom = "E:\\Tools\\ffmpeg.exe";
    const external = "D:\\Biu-Test\\resources\\electron\\ffmpeg\\ffmpeg.exe";
    expect(resolveFfmpegPath({ ...packaged, configuredPath: custom }, file => [custom,external].includes(file))).toBe(custom);
    expect(resolveFfmpegPath({ ...packaged, configuredPath: custom }, file => file===external)).toBe(external);
  });
  it("allows unpacked fallback and project-root development copy, not inside app.asar", () => {
    const unpacked = "D:\\Biu-Test\\resources\\app.asar.unpacked\\electron\\ffmpeg\\ffmpeg.exe";
    expect(resolveFfmpegPath(packaged, (file, bundled) => bundled && file===unpacked)).toBe(unpacked);
    const check=vi.fn((file: string) => file==="D:\\Source\\Biu\\electron\\ffmpeg\\ffmpeg.exe");
    expect(resolveFfmpegPath({
      ...packaged, developmentRoot:"D:\\Source\\Biu",
      configuredPath:"D:\\Biu-Test\\resources\\app.asar\\electron\\ffmpeg\\ffmpeg.exe",
    }, check)).toBe("D:\\Source\\Biu\\electron\\ffmpeg\\ffmpeg.exe");
    expect(check).toHaveBeenCalledTimes(1);
  });
  it("retains normal system PATH fallback, only absolute entries, and reports absent packages", () => {
    const candidate = "C:\\ffmpeg\\bin\\ffmpeg.exe";
    expect(resolveFfmpegPath({ ...packaged, searchPath:"relative;C:\\ffmpeg\\bin" }, f => f===candidate)).toBe(candidate);
    expect(resolveFfmpegPath(packaged, () => false)).toBeUndefined();
  });
  it("selects the architecture-specific bundled macOS name", () => {
    const candidate = "/Applications/Biu.app/Contents/Resources/electron/ffmpeg/ffmpeg-mac-arm64";
    expect(resolveFfmpegPath({
      platform:"darwin", arch:"arm64", resourcesRoot:"/Applications/Biu.app/Contents/Resources",
    }, f => f===candidate)).toBe(candidate);
  });
});
