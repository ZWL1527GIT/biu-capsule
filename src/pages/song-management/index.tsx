import { useRef, useState } from "react";
import { Button } from "@heroui/react";
import LibraryCleanup from "@/components/library-cleanup";
import { playlistSignature } from "@/components/library-cleanup/model";
import ScrollContainer from "@/components/scroll-container";
import { usePlayList } from "@/store/play-list";
import { useSettings } from "@/store/settings";
import { MAX_BYTES, parsePlaylist, planPlaylist, serializePlaylist, type PortableSong } from "./transfer";

import { hydratePlaylist } from "./hydrate";

async function scanSongs() {
  const dirs = useSettings.getState().localMusicDirs;
  return dirs?.length ? window.electron.scanLocalMusic(dirs) : [];
}

export default function SongManagement() {
  const input = useRef<HTMLInputElement>(null);
  const list = usePlayList(state => state.list);
  const currentId = usePlayList(state => state.playId);
  const [preview, setPreview] = useState<{
    songs: PortableSong[];
    invalid: number;
    scan: LocalMusicItem[];
    warnings: string[];
  }>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const result = preview && planPlaylist(preview.songs, list, preview.scan);

  async function open(file?: File) {
    if (!file) return;
    setPreview(undefined);
    setBusy(true);
    setStatus("");
    try {
      if (file.size > MAX_BYTES) throw new Error("文件不能超过 2 MB。");
      const parsed = parsePlaylist(await file.text());
      const scan = parsed.songs.some(song => song.kind === "local") ? await scanSongs() : [];
      setStatus("正在补全缺失的视频资料（最多 100 个，按 BVID 去重）…");
      const hydrated = await hydratePlaylist(parsed.songs);
      setPreview({ ...parsed, ...hydrated, scan });
      setStatus("");
    } catch (error) {
      setStatus(
        error instanceof SyntaxError
          ? "文件不是有效的 JSON。"
          : error instanceof Error
            ? error.message
            : "无法读取备份。",
      );
    } finally {
      setBusy(false);
    }
  }

  async function append() {
    if (!preview) return;
    setBusy(true);
    try {
      const scan = preview.songs.some(song => song.kind === "local") ? await scanSongs() : [];
      let count = 0;
      let skipped = 0;
      let repaired = 0;
      usePlayList.setState(state => {
        const plan = planPlaylist(preview.songs, state.list, scan);
        count = plan.additions.length;
        skipped = plan.duplicate + plan.unresolved.length + preview.invalid;
        const patches = new Map(plan.updates.map(item => [item.id, item]));
        repaired = patches.size;
        return count || repaired
          ? { list: [...state.list.map(item => patches.get(item.id) || item), ...plan.additions] }
          : state;
      });
      setPreview(undefined);
      setStatus(
        `已添加 ${count} 首，跳过 ${skipped} 首，补全已有歌曲资料 ${repaired} 首。未切换当前播放。${preview.warnings.length ? "部分资料未补全；缺少 CID 的条目不会自动播放第一集，请联网后重新导入完整备份。" : ""}`,
      );
    } catch {
      setStatus("导入失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setStatus("");
    try {
      const snapshot = usePlayList.getState().list;
      const scan = snapshot.some(song => song.source === "local") ? await scanSongs() : [];
      const { text, exported, omitted } = serializePlaylist(snapshot, scan);
      if (!exported) {
        setStatus("当前没有可以导出的歌曲。");
        return;
      }
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "biu-playlist-v2.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`已导出 ${exported} 首${omitted ? `，跳过 ${omitted} 首无可移植信息的歌曲` : ""}。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "导出失败。");
    } finally {
      setBusy(false);
    }
  }

  async function remove(ids: string[], expectedSignature: string) {
    const wanted = new Set(ids);
    const removed: string[] = [];
    usePlayList.setState(state => {
      if (playlistSignature(state.list) !== expectedSignature) return state;
      const kept = state.list.filter(song => {
        if (song.source === "local" || song.id === state.playId || !wanted.has(song.id)) return true;
        removed.push(song.id);
        return false;
      });
      return removed.length
        ? { list: kept, nextId: state.nextId && removed.includes(state.nextId) ? undefined : state.nextId }
        : state;
    });
    return removed;
  }

  return (
    <ScrollContainer className="h-full">
      <main className="mx-auto max-w-3xl space-y-6 p-5">
        <h1 className="text-xl font-semibold">歌曲管理</h1>
        <section aria-labelledby="song-transfer-title" className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold" id="song-transfer-title">
            备份与导入当前播放列表
          </h2>
          <p>
            只处理当前播放列表。备份保留视频链接、准确分集与公开标题/封面/作者资料，不含音频或电脑路径；本地歌曲需要先加入本机音乐目录，将按文件名和大小重新匹配。
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="bordered" isDisabled={busy || !list.length} onPress={() => void download()}>
              导出播放列表
            </Button>
            <Button variant="bordered" isDisabled={busy} onPress={() => input.current?.click()}>
              选择播放列表备份
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            hidden
            accept=".json,application/json"
            aria-label="播放列表备份文件"
            onChange={event => {
              const f = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void open(f);
            }}
          />
          {status && <p role="status">{status}</p>}
          {preview && result && (
            <div aria-label="播放列表导入预览" className="space-y-2 rounded border p-3">
              {preview.warnings.length > 0 && (
                <div role="status" className="text-warning-700">
                  <p>
                    有 {preview.warnings.length} 项资料未能补全；有 CID 的条目保留准确分集，无 CID 的条目暂不可播放。
                  </p>
                  <ul>
                    {preview.warnings.slice(0, 10).map(w => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p>
                可添加 {result.additions.length}，重复 {result.duplicate}（可补全已有资料 {result.updates.length}{" "}
                首），未匹配 {result.unresolved.length}，格式错误 {preview.invalid}。
              </p>
              {result.additions.length > 0 && (
                <ul aria-label="将添加的歌曲">
                  {result.additions.slice(0, 16).map(song => (
                    <li key={song.id}>{song.pageTitle || song.title}</li>
                  ))}
                </ul>
              )}
              {result.unresolved.length > 0 && (
                <ul aria-label="未匹配的本地歌曲">
                  {result.unresolved.slice(0, 8).map((song, i) => (
                    <li key={i}>
                      {song.title}：{song.reason === "ambiguous" ? "有多个同名同大小文件" : "本机目录找不到此文件"}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-3">
                <Button
                  variant="bordered"
                  isDisabled={busy || (!result.additions.length && !result.updates.length)}
                  onPress={() => void append()}
                >
                  确认添加到播放列表
                </Button>
                <Button variant="bordered" isDisabled={busy} onPress={() => setPreview(undefined)}>
                  取消导入
                </Button>
              </div>
            </div>
          )}
        </section>
        <LibraryCleanup songs={list} currentId={currentId} onRemove={remove} />
      </main>
    </ScrollContainer>
  );
}
