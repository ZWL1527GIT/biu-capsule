import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@heroui/react";
import { usePlayList, type PlayData } from "@/store/play-list";
import { useSettings } from "@/store/settings";
import SaveDialog from "./local-collection/save-dialog";
import { batchSize } from "./hydrate";
import { useImport } from "./use-import";
import { downloadPlaylist, planPlaylist, serializePlaylist, type PortableSong } from "./transfer";

async function scanSongs() {
  const dirs = useSettings.getState().localMusicDirs;
  if (!dirs?.length) return [];
  const scan = await window.electron.scanLocalMusic(dirs);
  if (JSON.stringify(dirs) !== JSON.stringify(useSettings.getState().localMusicDirs)) {
    throw new Error("扫描期间音乐目录已变化，请重试。");
  }
  return scan;
}

function MatchedFiles({ songs, files }: { songs: PortableSong[]; files: LocalMusicItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(50);
  const matches = useMemo(() => {
    if (!expanded) return [];
    const paths = new Map(files.map(file => [file.id, file.path]));
    const plan = planPlaylist(songs.filter(song => song.kind === "local"), [], files);
    return plan.additions.map(row => ({ id: row.id, title: row.title, path: paths.get(row.id) }));
  }, [expanded, files, songs]);
  return (
    <details className="text-default-600 text-sm" onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary className="cursor-pointer">查看匹配的本地文件位置</summary>
      <ul className="max-h-40 overflow-y-auto break-all">
        {!matches.length && <li>没有匹配的本地文件</li>}
        {matches.slice(0, limit).map(row => <li key={row.id}>{row.title} · {row.path}</li>)}
        {matches.length > limit && <li><Button variant="light" size="sm" onPress={() => setLimit(n => n + 50)}>显示更多</Button></li>}
      </ul>
    </details>
  );
}

export function PlaylistTransfer({ list }: { list: PlayData[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [saveRows, setSaveRows] = useState<PlayData[]>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const { status, setStatus, preview, draft, warning, working, progress, begin, finish, refreshMatches, pause } = useImport(scanSongs);
  const [writing, setBusy] = useState(false);
  const busy = working || writing;
  const result = useMemo(() => preview && !working ? planPlaylist(preview.songs, list, preview.scan) : undefined,
    [list, preview, working]);

  async function verifiedFiles() {
    if (!preview) return;
    const local = preview.songs.filter(song => song.kind === "local");
    if (!local.length) return [];
    const scan = await scanSongs();
    if (!mounted.current) return;
    // Ask again if the path-based identity of a matched file changed.
    const signature = (files: LocalMusicItem[]) => {
      const plan = planPlaylist(local, [], files);
      return JSON.stringify([plan.additions.map(row => row.id), plan.unresolved]);
    };
    if (signature(scan) !== signature(preview.scan)) {
      refreshMatches(scan);
      return;
    }
    return scan;
  }

  async function append() {
    if (!preview || busy) return;
    setBusy(true);
    try {
      const scan = await verifiedFiles();
      if (!scan || !mounted.current) return;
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
      if (!count && !repaired) {
        setStatus("队列已有这些歌曲或本地文件暂不可用，导入记录已保留。");
        return;
      }
      finish();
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
      const files = await verifiedFiles();
      if (!files || !mounted.current) return;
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
      if (!mounted.current) return;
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

  return (
    <>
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
            if (f && !busy) void begin("next", f);
          }}
        />
        <p className="text-default-500 text-xs">
          每批最多查询 {batchSize} 个视频或音频，同一视频只查一次。仅在本机保留最近一次未完成的导入，确认或取消后清除。
        </p>
        {warning && <p role="alert" className="text-warning-700 text-sm">{warning}</p>}
        {status && <p role="status">{status}</p>}
        {progress && (
          <div className="flex flex-wrap items-center gap-3">
            <progress className="min-w-20 flex-1 accent-primary" aria-label="本批补全进度" value={progress.count} max={progress.total} />
            <span className="text-sm tabular-nums" role="status">本批已查询 {progress.count} / {progress.total}</span>
            <Button size="sm" variant="flat" onPress={pause}>暂停补全</Button>
          </div>
        )}
        {draft && !preview && !working && (
          <div className="bg-default-100 space-y-2 rounded-lg p-3 text-sm">
            <p>上次导入 · {draft.songs.length} 首，已查询 {draft.lookups.filter(item => item.result).length} / {draft.lookups.length} 个资源</p>
            <p className="text-default-500 truncate">{draft.songs.slice(0, 3).map(song => song.title).join("、")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" color="primary" variant="flat" isDisabled={busy} onPress={() => void begin("preview")}>恢复预览</Button>
              <Button size="sm" variant="light" isDisabled={busy} onPress={() => {
                if (window.confirm("丢弃这次未完成的导入进度？不会删除备份文件。")) finish();
              }}>丢弃记录</Button>
            </div>
          </div>
        )}
        {preview && result && (
          <div aria-label="播放列表导入预览" className="space-y-2 rounded border p-3">
            {draft && draft.lookups.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span role="status">已查询 {draft.lookups.length - preview.remaining} / {draft.lookups.length} 个资源 · 失败 {preview.failed} 个 · 分集待核对 {preview.manual} 首</span>
                {preview.remaining > 0 && <Button size="sm" color="primary" variant="flat" isDisabled={busy}
                  onPress={() => void begin("next")}>继续补全 {Math.min(batchSize, preview.remaining)} 个</Button>}
                {preview.failed > 0 && <Button size="sm" variant="flat" isDisabled={busy}
                  onPress={() => void begin("retry")}>仅重试失败项 · {Math.min(batchSize, preview.failed)} 个</Button>}
              </div>
            )}
            {preview.warnings.length > 0 && (
              <details className="text-warning-700 text-sm">
                <summary className="cursor-pointer">部分资料未补全，缺少 CID 的歌曲需手动选择分集</summary>
                <ul className="max-h-40 overflow-y-auto">
                  {preview.warnings.slice(0, 100).map(w => <li key={w}>{w}</li>)}
                </ul>
                {preview.warnings.length > 100 && <p>仅显示前 100 条提示。</p>}
              </details>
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
            {preview.songs.some(song => song.kind === "local") && (
              <MatchedFiles songs={preview.songs} files={preview.scan} />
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
              <Button variant="bordered" isDisabled={busy} onPress={finish}>
                取消导入
              </Button>
            </div>
          </div>
        )}
      </section>
      {saveRows && <SaveDialog rows={saveRows} onClose={() => setSaveRows(undefined)}
        onSaved={() => { finish(); setStatus("已保存到本地歌单，未更改播放队列。"); }} />}
    </>
  );
}
