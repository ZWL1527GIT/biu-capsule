import { create } from "zustand";
import { localFileUrl } from "@/common/utils/local-file";
import { useSettings } from "./settings";
import type { PlayData } from "./play-list";

const storageKey = "biu-local-sources-v1";
export interface LinkedFile {
  id: string;
  size: number;
  name: string;
  title: string;
}

type SourceMap = Record<string, LinkedFile>;
const validKey = /^(?:mv:BV[A-Za-z0-9]{10}:[1-9]\d{0,19}|audio:[1-9]\d{0,19})$/;
const validFile = (file: LinkedFile) => file && typeof file.id === "string" && /^[0-9a-f]{32}$/.test(file.id)
  && Number.isSafeInteger(file.size) && file.size > 0 && typeof file.name === "string" && typeof file.title === "string";

export function sourceKey(item: PlayData) {
  if (item.source === "local" || item.importNeedsSelection) return;
  const key = item.type === "mv" ? `mv:${item.bvid}:${item.cid}` : "audio:" + item.sid;
  return validKey.test(key) ? key : undefined;
}

function readSources(): SourceMap {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const result: SourceMap = {};
    for (const [key, file] of Object.entries(data as SourceMap)) {
      if (!validKey.test(key) || !validFile(file)) continue;
      const { id, name, size, title } = file;
      result[key] = { id, name, size, title };
    }
    return result;
  } catch { return {}; }
}

export interface LinkTarget { key: string; title: string }
export const useLocalSources = create<{ links: SourceMap; playingId?: string; target?: LinkTarget }>(() => ({ links: readSources() }));

export function setLocalSource(key: string, title: string, file?: LocalMusicItem) {
  if (!validKey.test(key)) throw new Error("请先确认准确的歌曲或分集。");
  const links = { ...useLocalSources.getState().links };
  if (file) {
    const link = { id: file.id, size: file.size, name: file.path.split(/[\\/]/).at(-1) ?? "", title };
    if (!validFile(link)) throw new Error("本地文件信息不完整，请重新扫描。");
    links[key] = link;
  } else delete links[key];
  try { localStorage.setItem(storageKey, JSON.stringify(links)); }
  catch { throw new Error("无法写入关联记录，原关联已保留。"); }
  useLocalSources.setState({ links });
}

export function linkedFile(item: PlayData, links = useLocalSources.getState().links) {
  const key = sourceKey(item);
  return key ? links[key] : undefined;
}

// Never turn persisted text into a file URL. Only trust a fresh result from the configured music directories.
export async function resolveLinkedSource(item: PlayData, saved: LinkedFile) {
  // The queue is restored synchronously, but the music directories arrive via IPC.
  if (!useSettings.persist.hasHydrated()) {
    await new Promise<void>(resolve => {
      const finish = () => {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      };
      const timer = setTimeout(finish, 3000);
      const unsubscribe = useSettings.persist.onFinishHydration(finish);
    });
  }
  if (saved !== linkedFile(item)) return;
  const dirs = useSettings.getState().localMusicDirs;
  if (!dirs?.length) return;
  const files = await window.electron.scanLocalMusic(dirs, [saved.id]);
  if (saved !== linkedFile(item) || JSON.stringify(dirs) !== JSON.stringify(useSettings.getState().localMusicDirs)) return;
  const file = files.find(candidate => candidate.id === saved.id && candidate.size === saved.size);
  return file ? localFileUrl(file.path) : undefined;
}
