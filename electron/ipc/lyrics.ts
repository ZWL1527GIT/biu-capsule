import { ipcMain } from "electron";

import { getLyricsByLrclib } from "./api/lrclib-lyric";
import { getLyricsByNetease, getSongByNetease } from "./api/netease-lyric";
import { channel } from "./channel";

export function registerLyricsHandlers() {
  ipcMain.handle(channel.lyrics.searchNeteaseSongs, async (_, params: Parameters<typeof getSongByNetease>[0]) => {
    return getSongByNetease(params);
  });

  ipcMain.handle(channel.lyrics.getNeteaseLyrics, async (_, params: Parameters<typeof getLyricsByNetease>[0]) => {
    return getLyricsByNetease(params);
  });

  ipcMain.handle(channel.lyrics.searchLrclib, async (_, params: Parameters<typeof getLyricsByLrclib>[0]) => {
    return getLyricsByLrclib(params);
  });
}
