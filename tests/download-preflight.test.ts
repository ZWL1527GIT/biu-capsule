// @vitest-environment node
import { expect, it, vi } from "vitest";
const { encoder, warning, get } = vi.hoisted(() => ({ encoder:vi.fn(), warning:vi.fn(), get:vi.fn() }));
vi.mock("electron",()=>({ipcMain:{},dialog:{showMessageBox:warning},shell:{showItemInFolder:vi.fn()}}));
vi.mock("../electron/store",()=>({appSettingsStore:{get}}));
vi.mock("../electron/ipc/download/download-queue",()=>({DownloadQueue:class{}}));
vi.mock("../electron/ipc/download/ffmpeg-processor",()=>({ensureAudioEncoder:encoder}));
import { prepareDownloads } from "../electron/ipc/download";
it("checks a whole MP3 batch once and rejects before queue admission",async()=>{
 get.mockReturnValue("mp3"); encoder.mockRejectedValueOnce(new Error("missing encoder"));
 await expect(prepareDownloads(Array.from({length:100},()=>({outputFileType:"audio",title:"fixture"})))).rejects.toThrow("missing encoder");
 expect(encoder).toHaveBeenCalledTimes(1); expect(warning).toHaveBeenCalledTimes(1);
});
it("freezes the checked format and leaves explicit source and video unaffected",async()=>{
 get.mockReturnValue("mp3");
 expect((await prepareDownloads([{outputFileType:"audio",title:"fixture",audioFormat:"source"},{outputFileType:"video",title:"video"}])).map(t=>t.audioFormat)).toEqual(["source","source"]);
 expect(encoder).not.toHaveBeenCalled();
 const rows=await prepareDownloads([{outputFileType:"audio",title:"fixture"}]); expect(rows[0].audioFormat).toBe("mp3");
 expect(encoder).toHaveBeenCalledTimes(1);
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { shell } from "electron";
import { revealDownload } from "../electron/ipc/download";
it("reveals only an existing completed file, not missing files or incomplete tasks",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"biu-reveal-"));
 const file=path.join(dir,"fixture.m4a"); fs.writeFileSync(file,"fixture");
 try {
  const task={id:"fixture",title:"fixture",outputFileType:"audio",status:"completed",savePath:file} as MediaDownloadTask;
  expect(revealDownload(task)).toBe(true); expect(shell.showItemInFolder).toHaveBeenCalledWith(file);
  expect(()=>revealDownload({...task,status:"failed"})).toThrow();
  fs.unlinkSync(file); expect(()=>revealDownload(task)).toThrow();
  expect(shell.showItemInFolder).toHaveBeenCalledTimes(1);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
