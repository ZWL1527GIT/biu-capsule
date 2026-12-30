import { useEffect, useRef, useState } from "react";
import { batchSize, createImport, importPreview, runBatch, type ImportTask } from "./hydrate";
import { readDraft, startDraft, updateDraft } from "./import-draft";
import { MAX_BYTES, parsePlaylist } from "./transfer";

type Preview = ReturnType<typeof importPreview> & { scan: LocalMusicItem[] };
const storageWarning = "无法保存最新进度，本次仍可导入。离开后可能需要重新选择备份或补全部分资料。";

export function useImport(scanSongs: () => Promise<LocalMusicItem[]>) {
  const [draft, setDraft] = useState<ImportTask>();
  const [preview, setPreview] = useState<Preview>();
  const [working, setWorking] = useState(true);
  const [progress, setProgress] = useState<{ count: number; total: number }>();
  const [status, setStatus] = useState("");
  const [warning, setWarning] = useState("");
  const current = useRef<AbortController | undefined>(undefined);
  const saved = useRef(false);
  const storedId = useRef<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void readDraft().then(task => {
      if (!active || !task) return;
      saved.current = true;
      storedId.current = task.id;
      setDraft(task);
    }).catch(() => {
      if (active) setWarning("无法读取上次的导入记录，可以重新选择备份。");
    }).finally(() => { if (active) setWorking(false); });
    return () => {
      active = false;
      current.current?.abort();
      current.current = undefined;
    };
  }, []);

  async function process(task: ImportTask, controller: AbortController, mode: "next" | "retry" | "preview") {
    let scan = preview?.scan;
    if (!scan || task !== draft) {
      setStatus("正在匹配本地歌曲…");
      scan = task.songs.some(song => song.kind === "local") ? await scanSongs() : [];
    }
    if (current.current !== controller) return;
    const retry = mode === "retry";
    const total = Math.min(batchSize, task.lookups.filter(item => retry ? item.result?.failed : !item.result).length);
    setStatus("");
    if (mode !== "preview" && total) {
      setProgress({ count: 0, total });
      await runBatch(task, retry, controller.signal, async (lookup, count) => {
        if (saved.current) {
          try { await updateDraft(task.id, lookup); }
          catch {
            saved.current = false;
            if (current.current === controller) setWarning(storageWarning);
          }
        }
        if (current.current === controller) setProgress({ count, total });
      });
    }
    if (current.current !== controller) return;
    setPreview({ ...importPreview(task), scan });
    if (controller.signal.aborted) setStatus("已暂停。可继续补全，也可以直接导入现有资料。");
  }

  async function begin(mode: "next" | "retry" | "preview", file?: File) {
    if (working || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setWorking(true);
    setStatus("");
    try {
      let task = draft;
      if (file) {
        if (file.size > MAX_BYTES) throw new Error("文件不能超过 2 MB。");
        const { songs, invalid } = parsePlaylist(await file.text());
        if (current.current !== controller) return;
        if (!songs.length) throw new Error("备份中没有有效的歌曲，请检查文件。");
        if (draft && !window.confirm("替换当前导入预览和已保存的补全进度？已加入的歌曲和本地歌单不受影响。")) return;
        task = createImport(songs, invalid);
        setPreview(undefined);
        setDraft(task);
        try {
          await startDraft(task);
          storedId.current = task.id;
          saved.current = true;
          setWarning("");
        } catch {
          saved.current = false;
          setWarning(storageWarning);
        }
      }
      if (task && current.current === controller) await process(task, controller, mode);
    } catch (error) {
      if (current.current === controller) setStatus(error instanceof SyntaxError ? "文件不是有效的 JSON。"
        : error instanceof Error ? error.message : "读取备份失败，请重试。");
    } finally {
      if (current.current === controller) {
        current.current = undefined;
        setProgress(undefined);
        setWorking(false);
      }
    }
  }

  function refreshMatches(scan: LocalMusicItem[]) {
    setPreview(previous => previous && { ...previous, scan });
    setStatus("本地文件匹配结果已变化，预览已更新。请核对后重新确认。");
  }

  function finish() {
    const id = storedId.current;
    if (id) {
      storedId.current = undefined;
      void updateDraft(id).catch(() => {
        if (!storedId.current) setWarning("未能清除本机导入进度。再次进入时请核对记录，避免重复导入。");
      });
    }
    saved.current = false;
    setWarning("");
    setDraft(undefined);
    setPreview(undefined);
    setStatus("");
  }

  return { status, setStatus, preview, draft, warning, working, progress, begin, finish, refreshMatches,
    pause: () => current.current?.abort() };
}
