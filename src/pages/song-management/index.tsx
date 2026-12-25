import { useRef, useState } from "react";
import { Button } from "@heroui/react";
import { QueueUndo, removeFromQueue } from "@/components/playlist-panel/queue-undo";
import { LocalSourceList } from "@/components/local-source";
import { linkedFile, useLocalSources } from "@/store/local-source";
import LibraryCleanup from "@/components/library-cleanup";
import { playlistSignature } from "@/components/library-cleanup/model";
import ScrollContainer from "@/components/scroll-container";
import { usePlayList, type PlayData } from "@/store/play-list";
import { useSettings } from "@/store/settings";
import { downloadPlaylist, MAX_BYTES, parsePlaylist, planPlaylist, serializePlaylist, type PortableSong } from "./transfer";

import SaveDialog from "./local-collection/save-dialog";
import LocalCollections from "./local-collection";
import PartRepair from "./part-repair";
import { hydratePlaylist } from "./hydrate";

async function scanSongs() {
  const dirs = useSettings.getState().localMusicDirs;
  return dirs?.length ? window.electron.scanLocalMusic(dirs) : [];
}

export default function SongManagement() {
  const input = useRef<HTMLInputElement>(null);
  const list = usePlayList(state => state.list);
  const links = useLocalSources(state => state.links);
  const currentId = usePlayList(state => state.playId);
  const [saveRows, setSaveRows] = useState<PlayData[]>();
  const [repair, setRepair] = useState<PlayData>();
  const pending = list.filter(row => row.importNeedsSelection && row.type === "mv" && row.bvid && !row.cid && row.source !== "local");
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
        `已添加 ${count} 首，跳过 ${skipped} 首，补全已有歌曲资料 ${repaired} 首。未切换当前播放。${preview.warnings.length ? "部分资料未补全。缺少分集编号的歌曲可在下方选择分集。" : ""}`,
      );
    } catch {
      setStatus("导入失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  async function saveBackup() {
    if (!preview || busy) return;
    setBusy(true);
    try {
      const files = preview.songs.some(song => song.kind === "local") ? await scanSongs() : [];
      // Match against the backup itself, not the current queue: the same track can belong to both.
      const plan = planPlaylist(preview.songs, [], files);
      const skipped = preview.invalid + plan.unresolved.length + plan.duplicate;
      if (!plan.additions.length) {
        setStatus("备份中没有可保存到本地歌单的歌曲。");
        return;
      }
      if (skipped && !window.confirm(`可保存 ${plan.additions.length} 首。将跳过无效 ${preview.invalid} 首、未匹配 ${plan.unresolved.length} 首和重复 ${plan.duplicate} 首。继续选择目标歌单？`)) return;
      setSaveRows(plan.additions);
    } catch {
      setStatus("未能读取本地音乐目录，请重试。");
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
      downloadPlaylist(text);
      setStatus(`已导出 ${exported} 首${omitted ? `，跳过 ${omitted} 首无可移植信息的歌曲` : ""}。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "导出失败。");
    } finally {
      setBusy(false);
    }
  }

  async function remove(ids: string[], expectedSignature: string) {
    const state = usePlayList.getState();
    const live = state.list.map(song => ({ ...song, linked: Boolean(linkedFile(song)) }));
    if (playlistSignature(live) !== expectedSignature) return [];
    const wanted = new Set(ids);
    const removed = live.filter(song =>
      song.source !== "local" && !song.linked && song.id !== state.playId && wanted.has(song.id),
    ).map(song => song.id);
    if (removed.length) removeFromQueue(removed);
    return removed;
  }

  return (
    <ScrollContainer className="h-full">
      <main className="mx-auto max-w-3xl space-y-6 p-5">
        <h1 className="text-xl font-semibold">歌曲管理</h1>
        <LocalCollections queue={list} />
        <section aria-labelledby="song-transfer-title" className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold" id="song-transfer-title">
            歌单备份与导入
          </h2>
          <p>
            导入时可加入队列或另存为本地歌单。备份只包含歌曲标识、分集和公开资料，不含音频或电脑路径。本地歌曲按文件名和大小重新匹配，重名且大小一致的文件会跳过。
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
                加入队列时可添加 {result.additions.length}，重复 {result.duplicate}（可补全已有资料 {result.updates.length}{" "}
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
              <div className="flex flex-wrap gap-3">
                <Button variant="flat" color="primary" isDisabled={busy || !preview.songs.length} onPress={() => void saveBackup()}>
                  保存到本地歌单
                </Button>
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
        {saveRows && <SaveDialog rows={saveRows} onClose={() => setSaveRows(undefined)}
          onSaved={() => { setPreview(undefined); setStatus("已保存到本地歌单，未更改播放队列。"); }} />}
        {pending.length > 0 && (
          <section className="space-y-3 rounded-lg border p-4" aria-label="待确认分集">
            <h2 className="font-semibold">待确认分集 · {pending.length}</h2>
            <p className="text-default-500 text-sm">备份缺少分集编号，播放和下载会跳过这些歌曲。确认分集后保留原来的队列位置。</p>
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {pending.map(row => (
                <li key={row.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate" title={row.title}>{row.title}</span>
                  <Button size="sm" variant="flat" color="primary" isDisabled={busy} onPress={() => setRepair(row)}>
                    选择分集
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {repair && <PartRepair item={repair} onClose={() => setRepair(undefined)} />}
        <LocalSourceList />
        <QueueUndo />
        <LibraryCleanup songs={list.map(song => ({ ...song, linked: Boolean(linkedFile(song, links)) }))} currentId={currentId} onRemove={remove} />
      </main>
    </ScrollContainer>
  );
}
