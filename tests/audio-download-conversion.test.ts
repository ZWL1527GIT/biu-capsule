// @vitest-environment node
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ffmpeg from "fluent-ffmpeg";
import { convert, ensureAudioEncoder } from "../electron/ipc/download/ffmpeg-processor";

vi.mock("../electron/utils", () => ({ fixFfmpegPath: () => {
  const executable = process.env.BIU_TEST_FFMPEG || path.resolve("electron/ffmpeg/ffmpeg.exe");
  ffmpeg.setFfmpegPath(executable); return executable;
} }));
it.skipIf(process.platform !== "win32" || Boolean(process.env.BIU_TEST_FFMPEG))(
  "bundled remux build accepts source mode but rejects MP3 before transfer",
  async () => {
    await expect(ensureAudioEncoder("source")).resolves.toBeUndefined();
    await expect(ensureAudioEncoder("mp3")).rejects.toThrow(/libmp3lame/);
  },
);

describe.skipIf(!process.env.BIU_TEST_FFMPEG)("real FFmpeg conversion (set BIU_TEST_FFMPEG)", () => {
  let dir: string;
  const exe = process.env.BIU_TEST_FFMPEG || path.resolve("electron/ffmpeg/ffmpeg.exe");
  const run = (...args: string[]) => {
    const result = spawnSync(exe, ["-hide_banner", "-nostdin", ...args], { encoding: "utf8", windowsHide: true });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stderr;
  };
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "biu-conversion-test-"));
    run("-f", "lavfi", "-i", "sine=frequency=440:duration=0.5", "-c:a", "aac", path.join(dir,"input.m4a"));
    run("-f", "lavfi", "-i", "sine=frequency=880:duration=0.5", "-c:a", "flac", path.join(dir,"input.flac"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  it.each(["m4a", "flac"])("production converter transcodes %s to genuine 320kbps MP3", async ext => {
    const input = path.join(dir, `input.${ext}`), before = fs.readFileSync(input);
    const output = await convert({ outputFileType:"audio", audioFormat:"mp3", audioTempPath:input, outputPath:path.join(dir, `${ext}.mp3`) });
    const inspection = run("-i", output, "-f", "null", "-");
    expect(inspection).toMatch(/Audio: mp3[^\n]*320 kb\/s/);
    expect(fs.readFileSync(input)).toEqual(before);
    expect(path.extname(output)).toBe(".mp3");
  });
  it.each(["m4a", "flac"])("source mode preserves encoded %s audio without reencoding", async ext => {
    const input = path.join(dir, `input.${ext}`);
    const output = await convert({ outputFileType:"audio", audioTempPath:input, outputPath:path.join(dir, `copy.${ext}`) });
    const hash = (file:string) => spawnSync(exe,["-v","error","-i",file,"-map","0:a:0","-c:a","copy","-f","hash","-hash","sha256","-"],{encoding:"utf8",windowsHide:true}).stdout.trim();
    expect(hash(output)).toMatch(/^SHA256=/);
    expect(hash(output)).toBe(hash(input));
  });
  it("never overwrites existing outputs, including simultaneous same-name conversions", async () => {
    const output = path.join(dir,"existing.mp3"); fs.writeFileSync(output,"keep-existing");
    const options = {outputFileType:"audio" as const,audioFormat:"mp3" as const,audioTempPath:path.join(dir,"input.m4a"),outputPath:output};
    const files = await Promise.all([convert(options),convert(options)]);
    expect(new Set(files).size).toBe(2);
    expect(fs.readFileSync(output,"utf8")).toBe("keep-existing");
  });
  it("failed conversion preserves source/existing file and leaves no partial output", async () => {
    const input = path.join(dir,"broken.m4a"), output = path.join(dir,"broken.mp3");
    fs.writeFileSync(input,"not audio"); fs.writeFileSync(output,"existing");
    await expect(convert({outputFileType:"audio",audioFormat:"mp3",audioTempPath:input,outputPath:output})).rejects.toThrow();
    expect(fs.readFileSync(input,"utf8")).toBe("not audio");
    expect(fs.readFileSync(output,"utf8")).toBe("existing");
    expect(fs.readdirSync(dir).filter(x=>x.startsWith(".biu-"))).toEqual([]);
  });
  it("rejects cancelled and mismatched-extension conversions without creating files", async () => {
    const input = path.join(dir,"input.m4a");
    await expect(convert({outputFileType:"audio",audioFormat:"mp3",audioTempPath:input,outputPath:path.join(dir,"bad.m4a")})).rejects.toThrow(".mp3");
    await expect(convert({outputFileType:"audio",audioFormat:"mp3",audioTempPath:input,outputPath:path.join(dir,"aborted.mp3"),signal:AbortSignal.abort()})).rejects.toThrow("Aborted");
    expect(fs.existsSync(path.join(dir,"aborted.mp3"))).toBe(false);
  });
});
